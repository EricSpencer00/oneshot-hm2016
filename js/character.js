/** character.js — jointed figures built from primitives, posed procedurally every frame. */
import * as THREE from 'three';

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
const hushMats = {};
const hush = (c) => hushMats[c] || (hushMats[c] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false, fog: false }));

function merge(list) {
  const p = [], n = [], c = [], col = new THREE.Color();
  for (const [g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]] of list) {
    const h = (g.index ? g.toNonIndexed() : g).clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...s)));
    col.set(color); const a = h.attributes.position.array, b = h.attributes.normal.array;
    for (let i = 0; i < a.length; i += 3) { p.push(a[i], a[i + 1], a[i + 2]); n.push(b[i], b[i + 1], b[i + 2]); c.push(col.r, col.g, col.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12), sp = (r) => new THREE.SphereGeometry(r, 16, 12), bx = (x, y, z) => new THREE.BoxGeometry(x, y, z), cy = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);

const SKIN = ['#e8b796', '#c98d66', '#8f5a3c', '#5f3b2a', '#dca37c'], HAIR = ['#241a17', '#5a3621', '#a56a35', '#8d8b8a', '#13151c'];
const GOWNS = ['#7c2f56', '#2c5a80', '#b0772e', '#3f7058', '#6b3f86', '#a8443c', '#d8c7a4'];

/** Outfit palettes. */
function look(outfit, i, role) {
  if (role === 'target') return { top: '#e9e2cf', leg: '#d8cfba', shoe: '#5a3621', trim: '#c78b2f', coat: 0.36, sash: '#8c2338', skin: '#dca37c', hair: '#b9b4ab', beard: true };
  const base = { skin: SKIN[i % 5], hair: HAIR[(i * 3) % 5] };
  if (outfit === 'steward') return { ...base, top: '#f0ece1', vest: '#256a69', leg: '#1e2a33', shoe: '#15191d', trim: '#d2a556', apron: '#1b4a4c' };
  if (outfit === 'gardener') return { ...base, top: '#b98a4a', leg: '#4a5a3c', shoe: '#4a3020', trim: '#7a4a2c', apron: '#5d7a45', hat: 'straw' };
  if (outfit === 'warden') return { ...base, top: '#2b3768', leg: '#20294d', shoe: '#101319', trim: '#d9b25a', belt: '#14161c', hat: 'kepi', coat: 0.2 };
  const g = GOWNS[i % GOWNS.length];
  return i % 2 ? { ...base, top: g, leg: '#20222c', shoe: '#15151a', trim: '#e8dcc4', coat: 0.24 } : { ...base, top: g, leg: g, shoe: '#2a1a1a', trim: '#e8c98a', gown: true, bun: true };
}
/** The player, Wren: short copper hair, long plum coat, moth-wing collar. */
const WREN = { skin: '#c98d66', hair: '#7a3f28' };

export class Character {
  constructor(scene, outfit, index = 0, role = '') {
    this.scene = scene; this.index = index; this.role = role;
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner); scene.add(this.root);
    this.phase = index; this.fall = 0; this.pose = {}; this.sm = { speed: 0, crouch: 0, aim: 0, work: 0, carry: 0, drink: 0 };
    this.build(outfit);
  }

  build(outfit) {
    this.inner.clear(); this.outfit = outfit; this.ghost = [];
    let L = look(outfit, this.index, this.role);
    if (this.role === 'player') L = outfit === 'guest' ? { ...WREN, top: '#4b2a5c', leg: '#1d1c2b', shoe: '#17121a', trim: '#e0a24a', coat: 0.46, wing: true } : { ...L, ...WREN };
    const g = (geo, parent, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); parent.add(m); const h = new THREE.Mesh(geo, hush('#ffb45a')); h.visible = false; h.renderOrder = 20; m.add(h); this.ghost.push(h); return m; };
    this.hips = new THREE.Group(); this.hips.position.y = 0.92; this.inner.add(this.hips);
    // torso, origin at the hips
    const t = [[cap(0.155, 0.26), L.top, 0, 0.3, 0, 0, 0, 0, [1.14, 1, 0.78]], [sp(0.1), L.top, 0, 0.45, 0, 0, 0, 0, [2, 0.62, 0.95]], [cy(0.15, 0.165, 0.18), L.leg, 0, 0.03, 0, 0, 0, 0, [1.05, 1, 0.82]], [cy(0.055, 0.065, 0.12), L.skin, 0, 0.56, 0], [bx(0.028, 0.34, 0.02), L.trim, 0, 0.32, 0.122]];
    if (L.vest) t.push([cy(0.182, 0.178, 0.34), L.vest, 0, 0.27, -0.004, 0, 0, 0, [1, 1, 0.76]], [bx(0.1, 0.045, 0.03), L.trim, 0, 0.5, 0.125]);
    if (L.apron) t.push([bx(0.27, 0.42, 0.02), L.apron, 0, -0.08, 0.14], [cy(0.176, 0.176, 0.04), L.apron, 0, 0.12, 0, 0, 0, 0, [1.05, 1, 0.84]]);
    if (L.apron && !L.vest) t.push([bx(0.24, 0.26, 0.02), L.apron, 0, 0.27, 0.125], ...[-1, 1].map((s) => [bx(0.035, 0.44, 0.02), L.apron, 0, 0.32, -0.118, 0, 0, s * 0.5]));
    if (L.belt) t.push([cy(0.178, 0.178, 0.055), L.belt, 0, 0.11, 0, 0, 0, 0, [1.05, 1, 0.84]], [bx(0.06, 0.05, 0.02), L.trim, 0, 0.11, 0.152], [bx(0.09, 0.02, 0.12), L.trim, 0.19, 0.49, 0], [bx(0.09, 0.02, 0.12), L.trim, -0.19, 0.49, 0]);
    if (L.coat) t.push([new THREE.CylinderGeometry(0.165, 0.235, L.coat, 18, 1, true, 0.35, Math.PI * 2 - 0.7), L.top, 0, 0.05 - L.coat / 2 + 0.03, 0, 0, 0, 0, [1.08, 1, 0.86]]);
    if (L.sash) t.push([bx(0.07, 0.56, 0.02), L.sash, 0, 0.3, 0.13, 0, 0, 0.6], [sp(0.03), L.trim, -0.09, 0.4, 0.14]);
    if (L.gown) t.push([cy(0.16, 0.33, 0.82, 20), L.top, 0, -0.38, 0], [cy(0.17, 0.165, 0.05), L.trim, 0, 0.08, 0, 0, 0, 0, [1.03, 1, 0.8]]);
    if (L.wing) for (const s of [-1, 1]) t.push([bx(0.05, 0.17, 0.1), '#8d6a34', s * 0.07, 0.53, -0.02, 0, 0, s * -0.42]);
    this.torso = g(merge(t), this.hips, 0, 0, 0);
    // head
    const h = [[sp(0.115), L.skin, 0, 0.1, 0, 0, 0, 0, [0.9, 1.12, 0.98]], [sp(0.02), L.skin, 0, 0.09, 0.115], [sp(0.013), '#15121a', 0.04, 0.12, 0.104], [sp(0.013), '#15121a', -0.04, 0.12, 0.104], [new THREE.SphereGeometry(0.124, 16, 10, 0, 6.3, 0, 1.45), L.hair, 0, 0.115, -0.014, -0.28, 0, 0, [0.95, 1.12, 1.02]]];
    if (L.bun) h.push([sp(0.06), L.hair, 0, 0.18, -0.12]); if (L.beard) h.push([sp(0.075), L.hair, 0, 0.035, 0.05, 0, 0, 0, [0.95, 0.8, 0.9]]);
    if (this.role === 'player') h.push([sp(0.07), L.hair, 0.045, 0.19, 0.055, 0, 0, 0, [1.2, 0.6, 1]]);
    if (L.hat === 'straw') h.push([cy(0.24, 0.25, 0.015, 24), '#d9b56a', 0, 0.17, 0], [cy(0.1, 0.12, 0.1), '#d9b56a', 0, 0.22, 0], [cy(0.121, 0.122, 0.025), '#7b2c3c', 0, 0.185, 0]);
    if (L.hat === 'kepi') h.push([cy(0.112, 0.125, 0.11), L.top, 0, 0.225, -0.006], [cy(0.127, 0.127, 0.022), L.trim, 0, 0.18, -0.006], [bx(0.17, 0.012, 0.09), '#101319', 0, 0.172, 0.13, 0.25]);
    this.head = g(merge(h), this.torso, 0, 0.6, 0);
    const sleeve = L.vest || L.top, arm = (s) => {
      const u = g(merge([[cap(0.057, 0.22), L.vest ? L.top : sleeve, 0, -0.14, 0], [sp(0.063), L.vest ? L.top : sleeve, 0, 0, 0]]), this.torso, s * 0.196, 0.45, 0);
      const f = g(merge([[cap(0.05, 0.19), L.vest ? L.top : sleeve, 0, -0.1, 0], [sp(0.045), L.skin, 0, -0.27, 0, 0, 0, 0, [0.8, 1.2, 0.7]], [cy(0.053, 0.053, 0.025), L.trim, 0, -0.215, 0]]), u, 0, -0.28, 0); u.userData.f = f; return u;
    };
    this.armL = arm(1); this.armR = arm(-1);
    const leg = (s) => {
      const u = g(merge([[cap(0.082, 0.32), L.leg, 0, -0.2, 0]]), this.hips, s * 0.088, 0, 0);
      const f = g(merge([[cap(0.068, 0.32), L.leg, 0, -0.18, 0], [bx(0.09, 0.07, 0.23), L.shoe, 0, -0.43, 0.045]]), u, 0, -0.44, 0); u.userData.f = f; return u;
    };
    this.legL = leg(1); this.legR = leg(-1);
    // handheld props
    this.gun = new THREE.Mesh(merge([[bx(0.032, 0.05, 0.22), '#30363d', 0, 0, 0.07], [cy(0.017, 0.017, 0.13, 10), '#14171b', 0, 0.008, 0.24, Math.PI / 2], [bx(0.03, 0.11, 0.045), '#7a4a2c', 0, -0.06, -0.01]]), mat); this.gun.rotation.x = Math.PI / 2; this.gun.position.set(0, -0.31, 0); this.gun.visible = false; this.armR.userData.f.add(this.gun);
    this.tray = new THREE.Mesh(merge([[cy(0.2, 0.19, 0.02), '#c9d0d0', 0, 0, 0], ...[0, 1, 2, 3].map((k) => [cy(0.028, 0.02, 0.12), '#e8c98a', Math.cos(k * 1.57) * 0.1, 0.07, Math.sin(k * 1.57) * 0.1])]), mat); this.tray.position.set(0, -0.3, 0.05); this.tray.rotation.x = 1.57; this.tray.visible = false; this.armL.userData.f.add(this.tray);
    this.hushColor = null;
  }

  setHush(on, color = '#ffb45a') { if (this.hushOn === on && this.hushColor === color) return; this.hushOn = on; this.hushColor = color; for (const m of this.ghost) { m.visible = on; m.material = hush(color); } }

  /** a: {speed, crouch, aim, pitch, work, carry, drink, tray, down, look} */
  animate(dt, a) {
    const s = this.sm, k = Math.min(1, dt * 11), L = (n, v) => { s[n] += ((v || 0) - s[n]) * k; return s[n]; };
    const sp0 = L('speed', a.speed), cr = L('crouch', a.crouch ? 1 : 0), aim = L('aim', a.aim ? 1 : 0), wk = L('work', a.work ? 1 : 0), ca = L('carry', a.carry ? 1 : 0), dr = L('drink', a.drink ? 1 : 0);
    this.phase += dt * (2.2 + sp0 * 2.5) * (sp0 > 0.1 ? 1 : 0.4); const p = this.phase, mv = Math.min(1, sp0 / 1.6), run = Math.max(0, Math.min(1, (sp0 - 2.6) / 2));
    const sw = Math.sin(p) * mv * (0.5 + run * 0.4), breathe = Math.sin(p * (mv > 0.2 ? 0 : 1)) * 0.012;
    this.fall += ((a.down ? 1 : 0) - this.fall) * Math.min(1, dt * 7);
    this.inner.rotation.x = -this.fall * Math.PI / 2; this.inner.position.y = this.fall * 0.16;
    this.hips.position.y = 0.92 - cr * 0.3 + Math.abs(Math.cos(p)) * 0.035 * mv + run * 0.02;
    this.torso.rotation.set(cr * 0.72 + run * 0.18 + wk * 0.35 + ca * 0.45 + breathe, Math.sin(p) * 0.09 * mv, 0);
    this.head.rotation.set(-cr * 0.6 - run * 0.1 + (a.aim ? -(a.pitch || 0) * 0.5 : 0), a.look || 0, 0);
    const legs = (leg, q) => { leg.rotation.x = -cr * 0.95 - q; leg.userData.f.rotation.x = cr * 1.5 + Math.max(0, -q) * 1.1 + Math.max(0, q) * 0.15 + run * 0.35 * mv; };
    legs(this.legL, sw); legs(this.legR, -sw);
    const w = Math.sin(this.phase * 3) * 0.25;
    this.armL.rotation.set(sw * 0.9 * (1 - ca) - aim * (1.25 + (a.pitch || 0)) - wk * (1.1 + w) - ca * 0.75 - (a.tray ? 1.0 : 0), 0, 0.1 - aim * 0.45); this.armL.userData.f.rotation.x = -0.18 - run * 1.1 - aim * 0.3 - wk * 0.6 - (a.tray ? 0.57 : 0);
    this.armR.rotation.set(-sw * 0.9 * (1 - ca) * (1 - dr) - aim * (1.5 + (a.pitch || 0)) - wk * (1.1 - w) - ca * 0.75 - dr * 0.7, 0, -0.1 + aim * 0.1); this.armR.userData.f.rotation.x = (-0.18 - run * 1.1) * (1 - aim) - wk * 0.6 - dr * (1.5 + Math.max(0, Math.sin(p * 0.6)) * 0.5);
    this.gun.visible = !!a.gun; this.tray.visible = !!a.tray && !a.down;
  }

  place(x, z, heading) { this.root.position.set(x, 0, z); this.root.rotation.y = heading; }
  dispose() { this.scene.remove(this.root); this.root.traverse((o) => o.geometry && o.geometry.dispose()); }
}
