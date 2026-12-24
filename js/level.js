/**
 * level.js — Lanternmere, a lakeside estate. Builds geometry, colliders, doors, lamps and props.
 * Static geometry is merged into one mesh per material to keep draw calls low.
 */
import * as THREE from 'three';
import { World, Nav } from './world.js';
import { makeMaterials, rnd } from './textures.js';

const H = 4.2, HALL = 6.4, T = 0.15;

class Batch {
  constructor(mats) { this.mats = mats; this.b = {}; }
  get(k) { return this.b[k] || (this.b[k] = { p: [], n: [], u: [] }); }
  quad(k, a, b, c, d, n, uv) {
    const o = this.get(k);
    for (const i of [0, 1, 2, 0, 2, 3]) { const v = [a, b, c, d][i]; o.p.push(...v); o.n.push(...n); o.u.push(...uv[i]); }
  }
  /** Axis aligned box with world-scaled UVs. m: material key or per-face {px,nx,py,ny,pz,nz,all} (null skips a face). */
  box(m, x0, y0, z0, x1, y1, z1) {
    const key = (f) => (typeof m === 'string' ? m : f in m ? m[f] : m.all);
    const face = (f, a, b, c, d, n, U, V) => {
      const k = key(f); if (!k) return;
      const fit = this.mats[k].userData.fit, s = this.mats[k].userData.scale || 1;
      const uv = fit ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [a, b, c, d].map((v) => [v[U] / s, v[V] / s]);
      this.quad(k, a, b, c, d, n, uv);
    };
    face('px', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], 2, 1);
    face('nx', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], 2, 1);
    face('py', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], 0, 2);
    face('ny', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], 0, 2);
    face('pz', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], 0, 1);
    face('nz', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], 0, 1);
  }
  geo(k, g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    const h = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m), o = this.get(k);
    for (const [d, a] of [['p', 'position'], ['n', 'normal'], ['u', 'uv']]) { const arr = h.attributes[a].array; for (let i = 0; i < arr.length; i++) o[d].push(arr[i]); }
  }
  flush(group) {
    for (const [k, o] of Object.entries(this.b)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
      const mesh = new THREE.Mesh(g, this.mats[k]);
      const clear = this.mats[k].transparent || k === 'glow';
      mesh.castShadow = !clear; mesh.receiveShadow = !clear; mesh.name = k;
      group.add(mesh);
    }
  }
}

const cyl = (r, h, n = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
/** A pointed, slightly folded leaf standing on the origin. */
const leafGeo = (w, h) => { const g = new THREE.PlaneGeometry(1, 1, 2, 5).translate(0, 0.5, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = Math.sin(Math.PI * Math.min(1, y * 0.86 + 0.12)) * w; p.setXYZ(i, x * k, y * h, -Math.abs(x) * k * 0.45 + y * y * h * 0.32); } g.computeVertexNormals(); return g; };
const LEAF = leafGeo(1, 1);
const sph = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b);

export class Level {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group(); scene.add(this.group);
    this.mats = makeMaterials();
    this.world = new World();
    this.batch = new Batch(this.mats);
    this.doors = []; this.lamps = []; this.containers = []; this.blends = [];
    this.power = true;
    this.ground(); this.house(); this.glasshouse(); this.furniture(); this.front(); this.yard(); this.east(); this.shore();
    this.batch.flush(this.group);
    this.sky(); this.water(); this.trees(); this.moths(); this.chandelier(); this.lights();
    this.nav = new Nav(this.world, -36, -34, 36, 32);
  }

  // ---- building blocks -------------------------------------------------------------------
  solid(m, x0, y0, z0, x1, y1, z1, sight = true) { this.batch.box(m, x0, y0, z0, x1, y1, z1); return this.world.add(x0, y0, z0, x1, y1, z1, true, sight); }

  /**
   * Wall along an axis with openings. axis 'x': runs in x at z=at. faces: [negative side, positive side] materials.
   * opening: [centre, width, 'door' | 'arch' | 'window' | 'glassdoor']
   */
  wall(axis, at, from, to, faces, openings = [], h = H, base = 0) {
    const [neg, pos] = faces, mat = axis === 'x' ? { nz: neg, pz: pos, all: 'trim' } : { nx: neg, px: pos, all: 'trim' };
    const put = (a, b, y0, y1, m = mat) => { if (b - a < 0.01 || y1 - y0 < 0.01) return; a -= 0.004; b += 0.004; /* overlap hides seams */ if (axis === 'x') this.batch.box(m, a, y0, at - T, b, y1, at + T); else this.batch.box(m, at - T, y0, a, at + T, y1, b); };
    const col = (a, b, y0, y1, mv, si) => (axis === 'x' ? this.world.add(a, y0, at - T, b, y1, at + T, mv, si) : this.world.add(at - T, y0, a, at + T, y1, b, mv, si));
    let cur = from;
    for (const [c, w, kind] of [...openings].sort((p, q) => p[0] - q[0])) {
      const a = c - w / 2, b = c + w / 2;
      put(cur, a, base, h); col(cur, a, base, h, true, true);
      if (kind === 'window') {
        put(a, b, base, 1); put(a, b, 2.8, h); col(a, b, base, 1, false, true); col(a, b, 2.8, h, false, true); col(a, b, 0, h, true, false);
        if (axis === 'x') { this.batch.box('window', a, 1, at - 0.02, b, 2.8, at + 0.02); this.batch.box('trim', c - 0.04, 1, at - 0.06, c + 0.04, 2.8, at + 0.06); this.batch.box('trim', a, 1.9, at - 0.05, b, 1.96, at + 0.05); this.batch.box('trim', a - 0.1, 0.92, at - 0.24, b + 0.1, 1, at + 0.24); }
        else { this.batch.box('window', at - 0.02, 1, a, at + 0.02, 2.8, b); this.batch.box('trim', at - 0.06, 1, c - 0.04, at + 0.06, 2.8, c + 0.04); this.batch.box('trim', at - 0.05, 1.9, a, at + 0.05, 1.96, b); this.batch.box('trim', at - 0.24, 0.92, a - 0.1, at + 0.24, 1, b + 0.1); }
      } else {
        const top = kind === 'arch' ? 3.1 : 2.45;
        put(a, b, top, h); col(a, b, top, h, false, true);
        const fr = (p, q) => (axis === 'x' ? this.batch.box('wood', p, 0, at - T - 0.05, q, top + 0.12, at + T + 0.05) : this.batch.box('wood', at - T - 0.05, 0, p, at + T + 0.05, top + 0.12, q));
        fr(a - 0.1, a + 0.02); fr(b - 0.02, b + 0.1);
        if (axis === 'x') this.batch.box('wood', a - 0.1, top, at - T - 0.05, b + 0.1, top + 0.12, at + T + 0.05); else this.batch.box('wood', at - T - 0.05, top, a - 0.1, at + T + 0.05, top + 0.12, b + 0.1);
        if (kind !== 'arch') this.door(axis, at, a, b, top, kind === 'glassdoor');
      }
      cur = b;
    }
    put(cur, to, base, h); col(cur, to, base, h, true, true);
  }

  /** Door that swings when anyone is near. Closed doors block sight but never movement. */
  door(axis, at, a, b, top, glass) {
    const leaves = [], w = b - a, n = w > 1.8 ? 2 : 1, lw = w / n;
    for (let i = 0; i < n; i++) {
      const pivot = new THREE.Group(), g = new THREE.BoxGeometry(lw - 0.03, top - 0.04, 0.06);
      const mesh = new THREE.Mesh(g, glass ? this.mats.glass : this.mats.paint); mesh.castShadow = !glass; mesh.receiveShadow = true;
      const side = i === 0 ? 1 : -1; mesh.position.set(side * lw / 2, top / 2, 0);
      const knob = new THREE.Mesh(sph(0.05), this.mats.brass); knob.position.set(side * (lw - 0.14), 1.05, 0.07); const k2 = knob.clone(); k2.position.z = -0.07;
      for (const y of [0.7, 1.75]) if (!glass) { const p = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.6, 0.7, 0.075), this.mats.teal); p.position.set(side * lw / 2, y, 0); pivot.add(p); }
      pivot.add(mesh, knob, k2);
      const e = i === 0 ? a : b;
      if (axis === 'x') pivot.position.set(e, 0, at); else { pivot.position.set(at, 0, e); pivot.rotation.y = -Math.PI / 2; }
      pivot.userData = { base: pivot.rotation.y, side }; this.group.add(pivot); leaves.push(pivot);
    }
    const c = (a + b) / 2;
    const box = axis === 'x' ? this.world.add(a, 0, at - 0.05, b, top, at + 0.05, false, !glass) : this.world.add(at - 0.05, 0, a, at + 0.05, top, b, false, !glass);
    this.doors.push({ x: axis === 'x' ? c : at, z: axis === 'x' ? at : c, axis, leaves, box, open: 0, dir: 1, r: 1.3 + w / 4 });
  }

  updateDoors(dt, actors) {
    for (const d of this.doors) {
      let near = null;
      for (const p of actors) if ((p.x - d.x) ** 2 + (p.z - d.z) ** 2 < d.r * d.r) { near = p; break; }
      if (near && d.open < 0.02) d.dir = (d.axis === 'x' ? near.z - d.z : -(near.x - d.x)) > 0 ? 1 : -1;
      const was = d.open;
      d.open = Math.max(0, Math.min(1, d.open + (near ? dt * 3.6 : -dt * 1.8)));
      d.box.open = d.open > 0.35;
      if (was !== d.open) for (const l of d.leaves) l.rotation.y = l.userData.base + l.userData.side * d.dir * d.open * 1.5;
    }
  }

  lamp(x, y, z, range = 9, power = 16, color = '#ffc68e', house = false) { const l = { x, y, z, range, power, color, house, on: true, glow: null, lx: x, ly: y, lz: z }; this.lamps.push(l); return l; }
  bulb(l, r = 0.12) { const m = new THREE.Mesh(sph(r, 12, 8), this.mats.glow.clone()); m.position.set(l.x, l.y, l.z); this.group.add(m); l.glow = m; }

  hedge(x0, z0, x1, z1, h) { this.solid('leaf', x0, 0, z0, x1, h, z1); for (let i = 0, n = Math.max(1, ((x1 - x0) + (z1 - z0)) * 0.9 | 0); i < n; i++) this.batch.geo('leaf', new THREE.IcosahedronGeometry(0.3 + rnd() * 0.16, 1), x0 + rnd() * (x1 - x0), h - 0.12, z0 + rnd() * (z1 - z0), rnd() * 3); }
  fern(x, z, r) {
    this.world.foliage.push({ x, z, r });
    for (let i = 0; i < r * r * 9; i++) {
      const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r * 0.95, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
      for (let k = 0; k < 4; k++) this.batch.geo('frond', LEAF, cx, 0, cz, k * 1.57 + a, 0.2 + rnd() * 0.4, 0, [0.2, 0.9 + rnd() * 0.45, 1]);
    }
  }
  post(x, z) { // garden lantern
    this.batch.geo('iron', cyl(0.05, 2.7, 8), x, 1.35, z); this.batch.geo('iron', cyl(0.16, 0.25, 8, 0.08), x, 0.12, z);
    this.batch.geo('iron', new THREE.ConeGeometry(0.26, 0.22, 6), x, 3.12, z); this.batch.geo('iron', cyl(0.14, 0.05, 6), x, 2.7, z);
    this.world.add(x - 0.12, 0, z - 0.12, x + 0.12, 2.6, z + 0.12, true, false); this.bulb(this.lamp(x, 2.88, z, 11, 20), 0.14);
  }
  sconce(x, z, nx, nz, y = 2.5) { this.batch.geo('brass', cyl(0.04, 0.26, 8), x + nx * 0.18, y - 0.12, z + nz * 0.18); this.batch.geo('brass', cyl(0.11, 0.05, 10), x + nx * 0.18, y - 0.02, z + nz * 0.18); const l = this.lamp(x + nx * 0.22, y + 0.08, z + nz * 0.22, 8.5, 13, '#ffc58c', true); l.lx += nx * 0.75; l.lz += nz * 0.75; l.ly += 0.2; this.bulb(l, 0.08); }
  crate(x, z, s = 1, ry = 0) { this.batch.geo('wood', new THREE.BoxGeometry(s, s, s), x, s / 2, z, ry); this.world.add(x - s / 2, 0, z - s / 2, x + s / 2, s, z + s / 2); }
  container(id, name, x, z, w, d, h, mat, ex, ez) {
    this.solid(mat, x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2); this.batch.box('brass', x - w / 2 - 0.02, h * 0.62, z - d / 2 - 0.02, x + w / 2 + 0.02, h * 0.62 + 0.04, z + d / 2 + 0.02);
    this.batch.box('trim', x - w / 2 - 0.04, h, z - d / 2 - 0.04, x + w / 2 + 0.04, h + 0.05, z + d / 2 + 0.04); this.containers.push({ id, name, x: ex, z: ez, used: 0, cap: 2 });
  }
  table(x, z, r = 0.55, cloth = true) {
    if (cloth) this.batch.geo('cloth', cyl(r * 1.06, 1, 20, r), x, 0.5, z); else { this.batch.geo('wood', cyl(r, 0.05, 20), x, 0.76, z); this.batch.geo('brass', cyl(0.05, 0.75, 8), x, 0.38, z); }
    this.world.add(x - r * 0.8, 0, z - r * 0.8, x + r * 0.8, cloth ? 1 : 0.8, z + r * 0.8);
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + x, y = cloth ? 1 : 0.79; this.batch.geo('steel', cyl(0.035, 0.14, 8, 0.045), x + Math.cos(a) * r * 0.6, y + 0.07, z + Math.sin(a) * r * 0.6); }
  }
  chair(x, z, ry, mat = 'velvet') {
    const c = Math.cos(ry), s = Math.sin(ry), P = (g, m, lx, y, lz) => this.batch.geo(m, g, x + lx * c + lz * s, y, z - lx * s + lz * c, ry);
    P(new THREE.BoxGeometry(0.5, 0.1, 0.5), mat, 0, 0.46, 0); P(new THREE.BoxGeometry(0.5, 0.62, 0.08), mat, 0, 0.82, -0.23);
    for (const a of [-0.2, 0.2]) for (const b of [-0.2, 0.2]) P(cyl(0.025, 0.42, 6), 'wood', a, 0.21, b);
    this.world.add(x - 0.25, 0, z - 0.25, x + 0.25, 0.9, z + 0.25, true, false);
  }

  // ---- areas -----------------------------------------------------------------------------
  ground() {
    const b = this.batch, f = (m, x0, z0, x1, z1, y = 0) => b.box({ py: m, all: null }, x0, y - 0.1, z0, x1, y, z1);
    f('grass', -60, -18, -20, 60); f('grass', 20, -24.3, 60, 60); f('grass', -20, 6, 20, 60); f('grass', -60, -34.5, -12, -18);
    f('paver', -3, 6, 3, 40, 0.02); f('paver', -20, 10.6, 20, 13.4, 0.015); f('paver', -34, -4, -20, 6, 0.02); f('paver', -29.5, -24, -26.5, 14, 0.012);
    f('paver', 20, 13, 34, 15, 0.015); f('paver', -10, -24, 4, -18, 0.02); f('paver', 24, -17, 34, -15, 0.012);
    b.geo('paver', new THREE.CircleGeometry(6, 40), 0, 0.03, 17, 0, -Math.PI / 2);
    f('checker', -20, -6, -8, 6, 0.02); f('parquet', -8, -6, 20, 6, 0.02); f('parquet', -20, -9, 20, -6, 0.02); f('wood', -20, -18, -10, -9, 0.02); f('parquet', -10, -18, 4, -9, 0.02);
    // perimeter
    this.solid('brick', -36.4, 0, -18, -36, 3.2, 32.4); this.solid('brick', 36, 0, -24.4, 36.4, 3.2, 32.4);
    this.solid('brick', -36, 0, 32, -2, 3.2, 32.4); this.solid('brick', 2, 0, 32, 36, 3.2, 32.4);
    for (const x of [-2.4, 2.4]) { this.solid('stone', x - 0.5, 0, 31.7, x + 0.5, 3.8, 32.7); b.geo('trim', sph(0.42), x, 4.15, 32.2); }
    for (let i = -7; i <= 7; i++) b.geo('iron', cyl(0.03, 2.9, 6), i * 0.27, 1.45, 32.3);
    b.box('iron', -2, 0.4, 32.26, 2, 0.48, 32.34); b.box('iron', -2, 2.6, 32.26, 2, 2.68, 32.34); this.world.add(-2, 0, 32.1, 2, 3, 32.5, true, false);
  }

  house() {
    const W = (...a) => this.wall(...a), w = 'window', d = 'door';
    // east-west walls
    W('x', 6, -20, -8, ['tile', 'stone'], [[-16, 1.6, w], [-12, 1.6, w]]);
    W('x', 6, -8, 8, ['redwall', 'stone'], [[-5.2, 1.8, w], [0, 2.8, 'arch'], [5.2, 1.8, w]], HALL);
    W('x', 6, 8, 20, ['damask', 'stone'], [[12, 1.8, w], [16, 1.8, w]]);
    W('x', -6, -20, -8, ['damask', 'tile'], [[-14, 1.3, d]]);
    W('x', -6, -8, 8, ['damask', 'redwall'], [[0, 2, d]], HALL);
    W('x', -6, 8, 20, ['damask', 'damask'], [[14, 1.3, d]]);
    W('x', -9, -20, -10, ['plaster', 'damask'], [[-15, 1.3, d]]);
    W('x', -9, -10, 4, ['redwall', 'damask'], [[-3, 1.3, d]]);
    W('x', -9, 4, 20, ['brick', 'damask'], [[12, 1.6, 'glassdoor']]);
    W('x', -18, -20, -10, ['stone', 'plaster'], [[-15, 1.6, w]]);
    W('x', -18, -10, 4, ['stone', 'redwall'], [[-7.4, 1.8, w], [-3, 2, 'glassdoor'], [1.4, 1.8, w]]);
    // north-south walls
    W('z', -20, -18, -9, ['stone', 'plaster'], [[-13, 1.6, w]]); W('z', -20, -9, -6, ['stone', 'damask']); W('z', -20, -6, 6, ['stone', 'tile'], [[-3, 1.6, w], [2, 1.3, d]]);
    W('z', -8, -6, 6, ['tile', 'redwall'], [[1, 1.3, d]], HALL); W('z', 8, -6, 6, ['redwall', 'damask'], [[0, 2.4, 'arch']], HALL);
    W('z', 20, -6, 6, ['damask', 'stone'], [[-3, 1.8, w], [3, 1.8, w]]); W('z', 20, -9, -6, ['damask', 'stone'], [[-7.5, 1.3, d]]);
    W('z', -10, -18, -9, ['plaster', 'redwall']); W('z', 4, -18, -9, ['redwall', 'brick']);
    // ceilings double as roof decks
    const deck = (x0, z0, x1, z1, y) => { this.batch.box({ ny: 'plaster', all: 'trim' }, x0, y, z0, x1, y + 0.25, z1); this.world.add(x0, y, z0, x1, y + 0.25, z1, false, true); };
    deck(-20.4, -6, -8, 6.4, H); deck(8, -6, 20.4, 6.4, H); deck(-20.4, -9, 20.4, -6, H); deck(-20.4, -18.4, 4.2, -9, H); deck(-8.4, -6.4, 8.4, 6.5, HALL);
    // hipped slate roofs
    const hip = (x0, z0, x1, z1, y, h) => {
      const ix = Math.min((x1 - x0), (z1 - z0)) / 2 * 0.98, a = [x0, y, z0], b = [x1, y, z0], c = [x1, y, z1], d2 = [x0, y, z1], wide = x1 - x0 >= z1 - z0;
      const p = wide ? [x0 + ix, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z0 + ix], q = wide ? [x1 - ix, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z1 - ix];
      const f = (...v) => { const A = new THREE.Vector3(...v[0]), n = new THREE.Vector3(...v[1]).sub(A).cross(new THREE.Vector3(...v[2]).sub(A)).normalize(); const along = Math.abs(n.x) > Math.abs(n.z) ? 2 : 0; const uv = v.map((t) => [t[along] / 2.4, t[1] / 1.6]); while (v.length < 4) { v.push(v[2]); uv.push(uv[2]); } this.batch.quad('slate', ...v, n.toArray(), uv); };
      if (wide) { f(d2, c, q, p); f(b, a, p, q); f(a, d2, p); f(c, b, q); } else { f(a, d2, q, p); f(c, b, p, q); f(b, a, p); f(d2, c, q); }
    };
    hip(-20.8, -6.4, -8.1, 6.8, H + 0.25, 2.2); hip(8.1, -9.4, 20.8, 6.8, H + 0.25, 2.2); hip(-8.8, -6.8, 8.8, 6.9, HALL + 0.25, 2.8); hip(-20.8, -18.8, 4.4, -6.4, H + 0.25, 2.4);
    for (const [x, z] of [[-17, -12], [16, -4], [-12, 2]]) this.batch.box('brick', x - 0.5, H, z - 0.4, x + 0.5, H + 3.4, z + 0.4);
    // portico
    for (const x of [-3, 3]) { this.batch.geo('trim', cyl(0.28, 3.6, 16, 0.23), x, 1.8, 8.2); this.batch.box('trim', x - 0.36, 0, 7.84, x + 0.36, 0.2, 8.56); this.batch.box('trim', x - 0.36, 3.45, 7.84, x + 0.36, 3.65, 8.56); this.world.add(x - 0.28, 0, 7.92, x + 0.28, 3.6, 8.48); }
    this.batch.box('trim', -3.6, 3.65, 6.1, 3.6, 4, 8.8); this.batch.box('stone', -8.2, 4.5, 6.1, 8.2, 4.7, 6.3);
    for (const x of [-2, 2]) this.sconce(x, 6.15, 0, 1);
    for (const [x, z, nx, nz] of [[-20.15, 3.6, -1, 0], [20.15, -5.6, 1, 0], [-9, -18.15, 0, -1], [3.2, -18.15, 0, -1], [-19, 6.15, 0, 1], [18.6, 6.15, 0, 1]]) this.sconce(x, z, nx, nz);
    // interior sconces
    for (const [x, z, nx, nz] of [[-7.85, -3.5, 1, 0], [7.85, -3.5, -1, 0], [-7.85, 4, 1, 0], [7.85, 4, -1, 0], [10, -5.85, 0, 1], [18, -5.85, 0, 1], [14, 5.85, 0, -1], [-18, -5.85, 0, 1], [-10, -5.85, 0, 1], [-14, 5.85, 0, -1],
      [-10, -6.15, 0, -1], [6, -6.15, 0, -1], [18, -8.85, 0, 1], [-18, -8.85, 0, 1], [-12, -17.85, 0, 1], [-18.5, -9.15, 0, -1], [-9.85, -11, 1, 0], [3.85, -13, -1, 0]]) this.sconce(x, z, nx, nz);
    // wainscot and rugs
    const rug = (x0, z0, x1, z1) => this.batch.box({ py: 'rug', all: 'velvet' }, x0, 0.02, z0, x1, 0.04, z1);
    rug(-3, -3, 3, 3); rug(11, -2.4, 17, 2.4); rug(-6, -15.6, 0, -11.4); rug(-19, -8.1, -8, -6.9); rug(-7, -8.1, 7, -6.9); rug(8, -8.1, 19, -6.9);
  }

  glasshouse() {
    const b = this.batch; b.box({ py: 'paver', all: null }, 4, -0.1, -24, 24, 0.02, -9);
    const pane = (axis, at, from, to, doors = []) => {
      const n = Math.round((to - from) / 2), st = (to - from) / n;
      for (let i = 0; i < n; i++) {
        const a = from + i * st, c = a + st, isDoor = doors.some((d) => d > a && d < c);
        const B = (m, p, q, y0, y1, t) => (axis === 'x' ? b.box(m, p, y0, at - t, q, y1, at + t) : b.box(m, at - t, y0, p, at + t, y1, q));
        const C = (y0, y1, mv, si) => (axis === 'x' ? this.world.add(a, y0, at - 0.12, c, y1, at + 0.12, mv, si) : this.world.add(at - 0.12, y0, a, at + 0.12, y1, c, mv, si));
        B('paint', a - 0.06, a + 0.06, 0, 3.6, 0.07); B('paint', a, c, 3.5, 3.62, 0.07);
        if (!isDoor) { B('stone', a, c, 0, 0.6, 0.12); B('glass', a, c, 0.6, 3.5, 0.02); B('paint', a, c, 2, 2.06, 0.04); C(0, 0.6, true, true); C(0.6, 3.6, true, false); }
      }
    };
    pane('x', -24, 4, 24); pane('x', -9, 20, 24); pane('z', 24, -24, -9, [-16.5]); pane('z', 4, -24, -18);
    // ribbed glass vault
    const seg = 10, z0 = -24, z1 = -9.1, R = 10, yc = 3.6;
    const pt = (i) => { const a = Math.PI * i / seg; return [14 - Math.cos(a) * R, yc + Math.sin(a) * 3.4]; };
    for (let i = 0; i < seg; i++) { const [xa, ya] = pt(i), [xb, yb] = pt(i + 1); b.quad('glass', [xa, ya, z1], [xb, yb, z1], [xb, yb, z0], [xa, ya, z0], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
    for (let k = 0; k <= 6; k++) b.geo('paint', new THREE.TorusGeometry(1, 0.007, 5, 24, Math.PI), 14, yc, z0 + (z1 - z0) * k / 6, 0, 0, 0, [R, 3.4, 10]);
    for (let i = 1; i < seg; i++) { const [x, y] = pt(i); b.box('paint', x - 0.03, y - 0.03, z0, x + 0.03, y + 0.03, z1); }
    // planting beds
    for (const [x0, zz0, x1, zz1] of [[6, -18.6, 11, -14.6], [16, -18.6, 21, -14.6], [10.5, -22.8, 17.5, -21.4], [5, -12.4, 6.6, -10]]) {
      this.solid({ py: 'soil', all: 'brick' }, x0, 0, zz0, x1, 0.55, zz1);
      for (let i = 0; i < (x1 - x0) * (zz1 - zz0) * 1.6; i++) this.palm(x0 + 0.4 + rnd() * (x1 - x0 - 0.8), 0.5, zz0 + 0.4 + rnd() * (zz1 - zz0 - 0.8), 0.6 + rnd() * 1.3);
      this.world.add(x0 + 0.5, 0.5, zz0 + 0.4, x1 - 0.5, 1.7, zz1 - 0.4, false, true);
    }
    for (let i = 0; i < 9; i++) { const x = 13 + (i % 3) * 0.7, z = -17.5 + ((i / 3) | 0) * 0.7; b.geo('terracotta', cyl(0.16, 0.3, 10, 0.2), x, 0.17, z); b.geo('frond', cyl(0.012, 0.6, 5), x, 0.6, z); for (let k = 0; k < 5; k++) b.geo('petal', LEAF, x, 0.88, z, k * 1.26, 0.9, 0, [0.12, 0.26, 0.26]); }
    this.world.add(12.8, 0, -17.7, 14.6, 0.9, -15.9, true, false); // nightcap blooms
    this.lamp(13.7, 1.3, -16.8, 7, 7, '#9a86ff');
    for (const [x, z] of [[9, -13], [19, -12], [14, -20.2]]) { b.geo('iron', cyl(0.015, 2.4, 5), x, 4.6, z); this.bulb(this.lamp(x, 3.3, z, 10, 13, '#ffc27a', true), 0.16); }
    this.container('chest', 'Compost chest', 22.8, -10.2, 1.6, 0.9, 1, 'wood', 22.6, -11.4);
    this.blends.push({ x: 11.8, z: -13.7, face: 0, outfits: ['gardener'], name: 'Tend the beds' });
  }
  palm(x, y, z, h) { for (let k = 0; k < 8; k++) this.batch.geo('frond', LEAF, x, y, z, k * 0.785 + x, 0.15 + rnd() * 0.85, 0, [0.24 * h, h * (0.9 + rnd() * 0.3), h]); }

  furniture() {
    const b = this.batch;
    // Grand hall: columns, bar, tables
    for (const x of [-5.6, 5.6]) for (const z of [-4.4, 4.4]) { b.geo('trim', cyl(0.27, HALL, 16, 0.23), x, HALL / 2, z); b.box('brass', x - 0.34, 0, z - 0.34, x + 0.34, 0.22, z + 0.34); this.world.add(x - 0.27, 0, z - 0.27, x + 0.27, HALL, z + 0.27); }
    this.table(-3.6, 4.4); this.table(4.2, 0.2); this.table(-5.4, -2); this.table(5.4, 2.9, 0.45);
    this.solid('wood', -4.8, 0, -4.8, -2, 1.1, -4.2); b.box('trim', -4.9, 1.1, -4.9, -1.9, 1.16, -4.1); for (let i = 0; i < 9; i++) b.geo(i % 2 ? 'paint' : 'brass', cyl(0.05, 0.3, 8, 0.03), -4.6 + i * 0.3, 1.31, -4.6);
    this.blends.push({ x: -3.4, z: -5.3, face: 0, outfits: ['steward'], name: 'Tend the bar', y: 0 });
    for (const [x, z, ry] of [[-7.8, 0.4 - 2.4, Math.PI / 2], [7.8, -2.3, -Math.PI / 2], [4, -5.8, 0]]) { b.geo('brass', new THREE.BoxGeometry(1.7, 1.2, 0.06), x, 3.4, z, ry); b.geo('rug', new THREE.BoxGeometry(1.5, 1, 0.08), x, 3.4, z, ry); }
    // chandelier winch
    b.box('iron', -7.84, 0.9, 5.2, -7.6, 1.5, 5.7); b.geo('brass', new THREE.TorusGeometry(0.17, 0.025, 6, 18), -7.55, 1.2, 5.45, Math.PI / 2); b.geo('iron', cyl(0.012, 5, 5), -7.7, 4, 5.45);
    // Library
    for (const [x0, x1] of [[8.4, 12.6], [15.4, 19.7]]) { this.solid({ pz: 'books', all: 'wood' }, x0, 0, -5.85, x1, 3.2, -5.4); }
    this.solid({ nx: 'books', all: 'wood' }, 19.4, 0, -1.6, 19.85, 3.2, 1.4);
    this.table(14, 0, 0.8, false); this.chair(12.6, 0.4, Math.PI / 2); this.chair(15.2, -1.4, -0.4); this.chair(18.2, 4.4, -2.4, 'teal'); this.chair(10, 4.4, 2.4, 'teal');
    // Kitchen
    this.solid('steel', -19.8, 0, 4.9, -9.4, 0.95, 5.8); this.solid('wood', -15.6, 0, -1.9, -11.4, 0.92, -0.7); b.box('trim', -15.7, 0.92, -2, -11.3, 0.98, -0.6); this.solid('dark', -19.8, 0, -5.8, -17.4, 1, -5);
    this.solid('steel', -9.4, 0, -5.8, -8.2, 2.2, -4.9);
    for (let i = 0; i < 6; i++) b.geo(i % 2 ? 'brass' : 'steel', cyl(0.13, 0.18, 12), -15.3 + i * 0.75, 1.07, -1.6 + (i % 2) * 0.6);
    this.container('pantry', 'Pantry cupboard', -18.9, -0.6, 1, 1.7, 2.1, 'paint', -17.8, -0.6);
    this.blends.push({ x: -13, z: -0.2, face: Math.PI, outfits: ['steward'], name: 'Polish glasses' });
    // Wardroom
    this.solid('iron', -19.8, 0, -17.8, -17.6, 2.1, -17.2); for (let i = 1; i < 4; i++) b.box('dark', -19.8 + i * 0.55 - 0.01, 0.1, -17.2, -19.8 + i * 0.55 + 0.01, 2, -17.18);
    this.table(-13, -12.4, 0.8, false); this.chair(-14.3, -12.4, Math.PI / 2, 'teal'); this.chair(-13, -11, Math.PI, 'teal'); this.container('locker', 'Wardroom locker', -10.8, -16.9, 1.1, 1.6, 2.1, 'iron', -12, -16.9);
    b.box('wood', -19.84, 1.2, -15.2, -19.78, 2.1, -14); // key board
    this.solid('wood', -11.2, 0, -10.4, -10.2, 0.45, -9.3);
    // Study
    this.solid('wood', -2, 0, -15.6, 1.4, 0.82, -14.4); b.box('trim', -2.08, 0.82, -15.68, 1.48, 0.88, -14.32); this.chair(-0.3, -16.3, 0); b.geo('brass', cyl(0.13, 0.05, 10), 1, 0.9, -15); b.geo('paint', new THREE.CylinderGeometry(0.08, 0.2, 0.2, 12), 1, 1.22, -15); this.bulb(this.lamp(1, 1.12, -15, 5, 6, '#ffc27a', true), 0.05);
    this.table(-7.3, -13.2, 0.5, false); b.geo('terracotta', sph(0.13), -7.3, 0.93, -13.2); b.geo('terracotta', cyl(0.02, 0.18, 6), -7.13, 0.98, -13.2, 0, 0, -0.8); this.chair(-7.3, -12.1, Math.PI, 'velvet');
    this.solid({ px: 'books', all: 'wood' }, -9.85, 0, -17.6, -9.45, 3.2, -14.4); this.solid({ nx: 'books', all: 'wood' }, 3.45, 0, -12, 3.85, 3.2, -9.4);
    this.container('wardrobe', 'Wardrobe', -8.2, -9.75, 1.7, 0.9, 2.2, 'wood', -8.2, -10.9);
  }

  front() {
    const b = this.batch;
    // moth fountain
    b.geo('stone', new THREE.TorusGeometry(2.3, 0.28, 8, 36), 0, 0.42, 17, 0, Math.PI / 2); b.geo('stone', cyl(2.45, 0.42, 36), 0, 0.2, 17); b.geo('stone', cyl(0.4, 1.7, 14, 0.25), 0, 1, 17); b.geo('stone', cyl(0.4, 0.2, 20, 1), 0, 1.9, 17);
    const wing = new THREE.Shape(); wing.moveTo(0, 0); wing.bezierCurveTo(0.2, 0.7, 0.9, 1, 1.15, 0.75); wing.bezierCurveTo(1.2, 0.4, 0.8, 0.1, 0.6, 0.02); wing.bezierCurveTo(0.8, -0.2, 0.6, -0.6, 0.35, -0.55); wing.bezierCurveTo(0.15, -0.4, 0.05, -0.2, 0, 0);
    const wingGeo = new THREE.ExtrudeGeometry(wing, { depth: 0.05, bevelEnabled: false, curveSegments: 10 }); b.geo('brass', wingGeo, 0.05, 2.65, 17, 0.4); b.geo('brass', wingGeo, -0.05, 2.65, 17.05, Math.PI - 0.4);
    b.geo('brass', new THREE.CapsuleGeometry(0.09, 0.7, 4, 10), 0, 2.5, 17); this.lamp(0, 1.2, 17, 9, 12, '#8fe0d0');
    for (const [x, z, w, d] of [[0, 17, 3.6, 5.2], [0, 17, 5.2, 3.6], [0, 17, 4.6, 4.6]]) this.world.add(x - w / 2, 0, z - d / 2, x + w / 2, 0.7, z + d / 2);
    this.world.add(-0.4, 0, 16.6, 0.4, 2.8, 17.4);
    for (const s of [-1, 1]) {
      this.hedge(s > 0 ? 3.6 : -7.2, 21.8, s > 0 ? 7.2 : -3.6, 22.6, 1.05); this.hedge(s > 0 ? 3.6 : -7.2, 26.6, s > 0 ? 7.2 : -3.6, 27.4, 1.05);
      this.hedge(s > 0 ? 11 : -17, 15.4, s > 0 ? 17 : -11, 16.2, 1.05); this.hedge(s > 0 ? 11 : -17, 21, s > 0 ? 17 : -11, 21.8, 1.05); this.hedge(s > 0 ? 5 : -7.6, 8, s > 0 ? 7.6 : -5, 8.8, 0.95);
      this.post(s * 4, 29.6); this.post(s * 4, 10); this.post(s * 13.5, 18.6); this.post(s * 13, 9.4);
      this.solid('wood', s * 8.6 - 0.9, 0, 18.2, s * 8.6 + 0.9, 0.46, 18.7, false); b.box('wood', s * 8.6 - 0.9, 0.5, 18.68, s * 8.6 + 0.9, 0.95, 18.74);
      this.fern(s * 17.6, 28.4, 1.9); this.fern(s * 16.6, 8.2, 1.4); this.fern(s * 9.6, 30, 1.3);
    }
    // yard and garden dividing hedges
    this.hedge(-20.5, 6.2, -19.7, 10.8, 2.6); this.hedge(-20.5, 13.2, -19.7, 32, 2.6); this.hedge(19.7, 6.2, 20.5, 12.8, 2.6); this.hedge(19.7, 15.2, 20.5, 32, 2.6);
    for (const [x, z0, z1] of [[-20.1, 10.8, 13.2], [20.1, 12.8, 15.2]]) for (const z of [z0, z1]) { b.geo('brass', cyl(0.05, 0.95, 8), x, 0.48, z + (z === z0 ? 0.3 : -0.3)); b.geo('brass', sph(0.08), x, 1, z + (z === z0 ? 0.3 : -0.3)); }
  }

  yard() {
    const b = this.batch;
    this.wall('x', -18, -36, -20, ['brick', 'brick'], [[-28, 2.4, 'arch']], 3.4);
    this.post(-24, 7); this.post(-30, -8); this.post(-24, 22); this.post(-31.6, 3.8 + 14.6);
    // potting shed
    const m = ['wood', 'wood']; this.wall('x', 10, -35, -29, m, [], 2.9); this.wall('x', 16, -35, -29, m, [[-32, 1.2, 'window']], 2.9); this.wall('z', -29, 10, 16, m, [[13, 1.3, 'arch']], 2.9 + 0.4); this.wall('z', -35, 10, 16, m, [], 2.9);
    b.box({ all: 'slate' }, -35.4, 2.95, 9.6, -28.6, 3.15, 16.4); this.world.add(-35.4, 2.95, 9.6, -28.6, 3.15, 16.4, false, true); b.box({ py: 'wood', all: null }, -35, 0, 10, -29, 0.03, 16);
    this.solid('wood', -34.8, 0, 10.3, -31, 0.9, 11); for (let i = 0; i < 5; i++) b.geo('terracotta', cyl(0.12, 0.26, 10, 0.17), -34.4 + i * 0.7, 1.03, 10.6); this.lamp(-32, 2.4, 13, 7, 9); this.bulb(this.lamps.at(-1), 0.1);
    b.box('wood', -34.84, 1.7, 13, -34.78, 1.8, 14.6);
    this.container('shedbox', 'Tool chest', -33.8, 15.1, 1.6, 0.9, 1, 'paint', -33.4, 14);
    // washing line, carts and crates
    for (const z of [-15.5, -9.5]) { b.geo('wood', cyl(0.06, 2.3, 8), -33.5, 1.15, z); } b.box('trim', -33.51, 2.2, -15.5, -33.49, 2.22, -9.5);
    for (let i = 0; i < 3; i++) { const z = -14.6 + i * 1.7; b.box('cloth', -33.52, 0.8, z, -33.48, 2.2, z + 1.4); this.world.add(-33.55, 0.6, z, -33.45, 2.2, z + 1.4, false, true); }
    this.container('cart', 'Laundry cart', -22, -9.5, 1.5, 1, 1.05, 'cloth', -23.4, -9.5);
    for (const [x, z, s] of [[-24.6, -14.6, 1.2], [-23.3, -14.8, 1.2], [-24.2, -13.3, 0.9], [-34.6, 5.4, 1.2], [-34.7, 6.8, 1], [-23, 17.4, 1.2], [-24.4, 17.8, 1], [-30.4, -1.2, 1.1], [-30.4, 0, 1.1]]) this.crate(x, z, s);
    this.crate(-23.3, -14.8, 1.2); b.geo('wood', new THREE.BoxGeometry(0.9, 0.9, 0.9), -24, 1.65, -14.7, 0.4);
    b.box('iron', -20.32, 1, -9.4, -20.14, 1.9, -8.7); b.geo('brass', sph(0.06), -20.36, 1.45, -9.05); // breaker
    this.fern(-34, 27, 1.8); this.fern(-22.4, 28, 1.6); this.fern(-34, -4.6, 1.5); this.fern(-22, 12.6 + 2.6, 0.9);
  }

  east() {
    this.wall('x', -24.15, 24, 36, ['brick', 'brick'], [], 3.2);
    for (const [a, c, d, e] of [[23, 5, 27, 5.8], [26.2, 5.8, 27, 11], [30.6, 2.4, 31.4, 9], [30.6, 11.6, 31.4, 17], [23.4, 17.4, 29, 18.2], [32.6, 20, 33.4, 24], [22.6, -1, 28, -0.2], [30, -6, 34, -5.2], [26, 23.6, 30.6, 24.4], [28.6, -13, 29.4, -9]]) this.hedge(a, c, d, e, 1.9);
    this.post(28.6, 7.6); this.post(32.8, 17.6); this.post(22.4, 20); this.post(31.4, -2); this.post(27, -17.8);
    // gazebo
    const gx = 27, gz = 28; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, x = gx + Math.cos(a) * 2.2, z = gz + Math.sin(a) * 2.2; this.batch.geo('trim', cyl(0.08, 2.7, 8), x, 1.35, z); this.world.add(x - 0.09, 0, z - 0.09, x + 0.09, 2.7, z + 0.09); }
    this.batch.geo('slate', new THREE.ConeGeometry(2.8, 1.5, 6), gx, 3.4, gz, Math.PI / 6); this.batch.geo('paver', cyl(2.5, 0.06, 6), gx, 0.03, gz, Math.PI / 6);
    this.container('mulch', 'Mulch bin', 34.6, 9, 1.4, 1.8, 1.1, 'wood', 33.3, 9);
    this.fern(34, 13, 1.5); this.fern(22.6, 9.6, 1.5); this.fern(34, -12, 1.8); this.fern(22.4, 28.6, 1.6); this.fern(25, 1.4 + 1, 1.2); this.fern(26, -21.6, 1.3);
    this.blends.push({ x: 24.6, z: 6.5, face: Math.PI, outfits: ['gardener'], name: 'Trim the hedge' });
  }

  shore() {
    const b = this.batch;
    // balustrades and rails
    const rail = (x0, z0, x1, z1) => { const w = Math.hypot(x1 - x0, z1 - z0), n = Math.round(w / 0.45); for (let i = 0; i <= n; i++) b.geo('trim', cyl(0.07, 0.75, 8, 0.045), x0 + (x1 - x0) * i / n, 0.42, z0 + (z1 - z0) * i / n); this.solid('trim', Math.min(x0, x1) - 0.13, 0.8, Math.min(z0, z1) - 0.13, Math.max(x0, x1) + 0.13, 0.95, Math.max(z0, z1) + 0.13, false); };
    rail(-10, -24, 4, -24); rail(-10, -24, -10, -22.2); rail(-10, -19.8, -10, -18); rail(-12, -34, -12, -30.4); rail(-12, -27.6, -12, -24); rail(-12, -24, -10, -24); rail(-36, -34, -12, -34);
    b.box('stone', -36, -2, -34.6, -11.8, 0, -34.2); b.box('stone', -12.2, -2, -34.5, -11.8, 0, -24); b.box('stone', -12, -2, -24.4, 60, 0, -24);
    this.world.add(-36.4, 0, -34, -36, 3, -18); 
    // jetty and rowing boat
    b.box('wood', -12, -0.1, -30.3, -6, 0.05, -27.7); this.world.add(-12, 0, -30.6, -5.8, 0.6, -30.2, true, false); this.world.add(-12, 0, -27.8, -5.8, 0.6, -27.4, true, false); this.world.add(-6.1, 0, -30.6, -5.7, 0.6, -27.4, true, false);
    for (const x of [-11, -8.5, -6.1]) for (const z of [-30.2, -27.8]) b.geo('bark', cyl(0.09, 2, 8), x, -0.2, z);
    const hull = new THREE.SphereGeometry(1, 18, 10, 0, 6.29, Math.PI / 2, Math.PI / 2); b.geo('paint', hull, -4.9, 0.25, -29, 0, 0, 0, [0.75, 0.55, 1.9]); b.box('wood', -5.5, 0.12, -29.7, -4.3, 0.18, -29.4); b.box('wood', -5.5, 0.12, -28.6, -4.3, 0.18, -28.3); b.geo('trim', new THREE.TorusGeometry(1, 0.035, 6, 26), -4.9, 0.25, -29, 0, Math.PI / 2, 0, [0.75, 1.9, 1]);
    this.post(-13, -31); this.post(-13, -25); this.post(-32, -19.6);
    // boathouse
    const m = ['wood', 'wood']; this.wall('x', -32, -33, -25, m, [], 3); this.wall('x', -25, -33, -25, m, [[-29, 1.8, 'arch']], 3.4); this.wall('z', -33, -32, -25, m, [], 3); this.wall('z', -25, -32, -25, m, [[-28.5, 1.4, 'window']], 3);
    b.box('slate', -33.4, 3.02, -32.4, -24.6, 3.2, -24.8); this.world.add(-33.4, 3.02, -32.4, -24.6, 3.2, -24.8, false, true); this.bulb(this.lamp(-29, 2.5, -28.5, 8, 9), 0.1); this.crate(-32, -31, 1.1); this.crate(-31.8, -29.7, 0.9);
    this.container('sail', 'Sail locker', -26, -31, 1.2, 1.4, 1.2, 'cloth', -27.2, -31);
    this.fern(-34.4, -24, 1.4); this.fern(-22, -32, 1.5); this.fern(-22, -19.8, 1.2); this.fern(-13.8, -20.4, 1.3);
    this.post(-9.2, -23.2); this.post(3.2, -23.2);
  }

  // ---- dynamic scenery -------------------------------------------------------------------
  chandelier() {
    const g = new THREE.Group(), M = this.mats, add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    const ring = add(new THREE.TorusGeometry(1.15, 0.05, 8, 36), M.brass, 0, 0, 0); ring.rotation.x = Math.PI / 2; const r2 = add(new THREE.TorusGeometry(0.65, 0.04, 8, 28), M.brass, 0, 0.45, 0); r2.rotation.x = Math.PI / 2;
    add(cyl(0.09, 0.9, 10, 0.05), M.brass, 0, 0.3, 0); this.chGlow = [];
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; this.chGlow.push(add(sph(0.08, 8, 6), M.glow, Math.cos(a) * 1.15, 0.15, Math.sin(a) * 1.15)); if (i % 2) add(new THREE.OctahedronGeometry(0.09), M.steel, Math.cos(a) * 0.9, -0.2, Math.sin(a) * 0.9); }
    this.chChain = add(cyl(0.02, 1.7, 5), M.iron, 0, 1.4, 0);
    g.position.set(0, 4.2, 0); this.group.add(g); this.ch = { g, state: 'up', v: 0 }; this.chLamp = this.lamp(0, 4, 0, 13, 30, '#ffd3a0', true);
  }
  dropChandelier() { if (this.ch.state === 'up') { this.ch.state = 'falling'; this.ch.v = 0; this.chChain.visible = false; return true; } return false; }

  lights() {
    this.moon = new THREE.DirectionalLight('#9db8ff', 1.5); this.moon.castShadow = true; this.moon.shadow.mapSize.set(2048, 2048);
    const c = this.moon.shadow.camera; c.left = c.bottom = -26; c.right = c.top = 26; c.near = 1; c.far = 110; this.moon.shadow.bias = -0.0006; this.moon.shadow.normalBias = 0.04;
    this.scene.add(this.moon, this.moon.target); this.scene.add(new THREE.HemisphereLight('#6d86c4', '#4a3c2c', 0.85));
    /** A fixed pool of lights follows the lamps closest to the player. */
    this.pool = Array.from({ length: 10 }, () => { const l = new THREE.PointLight('#ffb866', 0, 10, 1.6); l.userData = { lamp: null }; this.scene.add(l); return l; });
  }
  lampOn(l) { return l.on && (this.power || !l.house); }
  setPower(on) { this.power = on; }

  /** How lit a point is, 0 (dark) to 1 (bright). Used by stealth and by the HUD. */
  exposure(x, z, y = 1.2) {
    let v = 0.14;
    for (const l of this.lamps) {
      if (!this.lampOn(l)) continue; const dx = l.x - x, dz = l.z - z, d = Math.hypot(dx, dz, l.y - y);
      if (d < l.range && this.world.clear(x, y, z, l.x, l.y - 0.05, l.z)) v += (1 - d / l.range) ** 1.2 * Math.min(1.6, l.power / 17);
    }
    return Math.min(1, v);
  }

  update(dt, t, focus) {
    // moon shadow frustum follows the player in texel-sized steps
    const s = 52 / 2048 * 8, fx = Math.round(focus.x / s) * s, fz = Math.round(focus.z / s) * s;
    this.moon.position.set(fx - 26, 46, fz + 30); this.moon.target.position.set(fx, 0, fz);
    this.poolT = (this.poolT || 0) - dt;
    if (this.poolT <= 0) {
      this.poolT = 0.25;
      const want = this.lamps.filter((l) => this.lampOn(l)).sort((a, b) => ((a.x - focus.x) ** 2 + (a.z - focus.z) ** 2 - a.power * 2) - ((b.x - focus.x) ** 2 + (b.z - focus.z) ** 2 - b.power * 2)).slice(0, this.pool.length);
      const free = want.filter((l) => !this.pool.some((p) => p.userData.lamp === l));
      for (const p of this.pool) if (!want.includes(p.userData.lamp)) p.userData.next = free.pop() || null; else p.userData.next = p.userData.lamp;
    }
    for (const p of this.pool) {
      const u = p.userData;
      if (u.lamp !== u.next) { p.intensity -= dt * 60; if (p.intensity <= 0 || !u.lamp) { p.intensity = 0; u.lamp = u.next; if (u.lamp) { p.position.set(u.lamp.lx, u.lamp.ly, u.lamp.lz); p.color.set(u.lamp.color); p.distance = u.lamp.range * 1.35; } } }
      else if (u.lamp) { const target = this.lampOn(u.lamp) ? u.lamp.power * (1 + Math.sin(t * 7 + u.lamp.x * 3) * 0.03) : 0; p.intensity += (target - p.intensity) * Math.min(1, dt * 6); }
    }
    for (const l of this.lamps) if (l.glow) l.glow.material.emissiveIntensity = this.lampOn(l) ? 3.2 : 0.02;
    const lit = this.lampOn(this.chLamp); for (const g of this.chGlow) g.visible = lit;
    const c = this.ch; let landed = false;
    if (c.state === 'falling') { c.v += 16 * dt; c.g.position.y -= c.v * dt; if (c.g.position.y < 0.35) { c.g.position.y = 0.35; c.g.rotation.z = 0.16; c.state = 'down'; this.chLamp.on = false; landed = true; } }
    this.waterMat.uniforms.t.value = t; this.motes.material.uniforms.t.value = t;
    return landed;
  }

  reset() {
    this.power = true; for (const l of this.lamps) l.on = true; for (const c of this.containers) c.used = 0;
    this.ch.state = 'up'; this.ch.g.position.y = 4.2; this.ch.g.rotation.z = 0; this.chChain.visible = true;
  }

  sky() {
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
        void main(){ vec3 n=normalize(d); float y=max(n.y,0.);
        vec3 c=mix(vec3(.13,.10,.23),vec3(.010,.018,.062),pow(y,.45)); c+=vec3(.30,.13,.09)*exp(-y*11.);
        vec3 q=floor(n*120.), o=fract(n*120.)-.5; float s=step(.991,h(q))*smoothstep(.28,.0,length(o)); c+=s*smoothstep(.05,.35,y)*vec3(.9,.95,1.15)*(.3+h(q+3.));
        vec3 m=normalize(vec3(-.45,.52,-.75)); float a=dot(n,m); c+=vec3(6.,5.6,4.6)*smoothstep(.9986,.9990,a); c+=vec3(.20,.22,.32)*pow(max(a,0.),90.); 
        float hill=.055+.03*sin(atan(n.x,n.z)*5.)+.018*sin(atan(n.x,n.z)*13.+1.); c=mix(vec3(.045,.05,.09),c,smoothstep(hill-.003,hill+.003,n.y)); gl_FragColor=vec4(c,1.); }` });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(300, 40, 20), mat); this.scene.add(this.skyMesh);
    this.scene.fog = new THREE.FogExp2('#1c1d33', 0.011);
  }
  water() {
    this.waterMat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: `uniform float t; varying vec3 w; 
        void main(){ vec2 p=w.xz; vec2 g=vec2(cos(p.x*1.3+t*.8+sin(p.y*.7))+.6*cos(p.x*3.1-p.y*2.+t*1.3), cos(p.y*2.2+t*.6+sin(p.x*.9))+.6*cos(p.y*4.7+p.x+t*1.6))*.045;
        vec3 n=normalize(vec3(g.x,1.,g.y)), v=normalize(cameraPosition-w), r=reflect(-v,n); float f=pow(1.-max(dot(n,v),0.),3.);
        vec3 c=mix(vec3(.012,.035,.055),vec3(.13,.13,.22),f); vec3 m=normalize(vec3(-.45,.52,-.75)); c+=vec3(.9,.88,.8)*pow(max(dot(r,m),0.),220.)*1.6; c+=vec3(.8,.42,.14)*exp(-abs(w.z+24.)*.35)*(.25+.35*sin(p.x*2.+g.x*30.))*.35;
        float fog=1.-exp(-pow(length(cameraPosition-w)*.011,2.)); gl_FragColor=vec4(mix(c,vec3(.10,.09,.16),fog),1.); }` });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 260), this.waterMat); m.rotation.x = -Math.PI / 2; m.position.set(60, -0.5, -154); this.scene.add(m);
    const w2 = new THREE.Mesh(new THREE.PlaneGeometry(200, 250), this.waterMat); w2.rotation.x = -Math.PI / 2; w2.position.set(-160 + 20, -0.5, -159.5); this.scene.add(w2);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), this.waterMat); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.52, 17); this.scene.add(pool);
  }
  trees() {
    const spots = []; let guard = 0;
    while (spots.length < 120 && guard++ < 2000) { const x = -58 + rnd() * 116, z = -16 + rnd() * 76; if (Math.abs(x) < 38.5 && z < 35) continue; if (Math.abs(x) < 5 && z > 30) continue; spots.push([x, z, 1.1 + rnd() * 0.9]); }
    for (const s of [[-17, 25, 0.9], [17, 25, 0.9], [-14, 28.6, 0.8], [14, 28.6, 0.8], [-34, 23, 0.9], [34, 2, 0.9], [-24, 26, 0.8], [33.5, 29.5, 0.9]]) { spots.push(s); }
    const trunk = new THREE.InstancedMesh(cyl(0.2, 1.8, 7, 0.13).translate(0, 0.9, 0), this.mats.bark, spots.length);
    const cone = [[1.5, 2.6, 2.4], [1.15, 2.3, 3.8], [0.75, 1.9, 5.1]].map(([r, h, y]) => new THREE.InstancedMesh(new THREE.ConeGeometry(r, h, 9).translate(0, y, 0), this.mats.leaf, spots.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    spots.forEach(([x, z, s], i) => { m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, x * 7), new THREE.Vector3(s, s, s)); trunk.setMatrixAt(i, m); cone.forEach((c) => c.setMatrixAt(i, m)); if (Math.abs(x) < 36 && z < 32) this.world.add(x - 0.25, 0, z - 0.25, x + 0.25, 3, z + 0.25); });
    for (const o of [trunk, ...cone]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.group.add(o); }
  }
  /** Moths circling every lantern. */
  moths() {
    const n = this.lamps.length * 7, pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { const l = this.lamps[(i / 7) | 0]; pos.set([l.x, l.y, l.z], i * 3); ph[i] = rnd() * 100; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'attribute float ph; uniform float t; varying float a; void main(){ float r=.35+.55*fract(ph*.37); float w=t*(.8+fract(ph)*1.5)+ph; vec3 p=position+vec3(cos(w)*r,sin(w*1.7+ph)*.3,sin(w*1.1)*r); vec4 v=modelViewMatrix*vec4(p,1.); a=.5+.5*sin(t*23.+ph); gl_PointSize=min(7.,42./-v.z); gl_Position=projectionMatrix*v; }',
      fragmentShader: 'varying float a; void main(){ vec2 c=gl_PointCoord-.5; float w=smoothstep(.5,.1,length(c*vec2(1.,1.6+a*1.5))); gl_FragColor=vec4(vec3(1.,.82,.55)*w*.8,w); }' }));
    this.motes.frustumCulled = false; this.scene.add(this.motes);
  }
}
