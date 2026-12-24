/**
 * world.js — geometry queries shared by the player, guards, bullets and camera:
 * circle collision, line of sight, ray casts, and A* navigation on a grid.
 */

export class World {
  constructor() {
    /** Boxes: {x0,y0,z0,x1,y1,z1, move, sight, door?} */
    this.boxes = [];
    this.foliage = [];   // {x, z, r}: crouch inside to hide
  }

  add(x0, y0, z0, x1, y1, z1, move = true, sight = true) {
    const b = { x0: Math.min(x0, x1), y0, z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1, z1: Math.max(z0, z1), move, sight, open: false };
    this.boxes.push(b);
    return b;
  }

  /** Push a circle out of every solid box. */
  resolve(p, r) {
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (const b of this.boxes) {
        if (!b.move) continue;
        const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1));
        const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2), k = (r - d) / d;
          p.x += dx * k; p.z += dz * k;
        } else { // centre is inside the box: leave by the nearest face
          const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, u = b.z1 - p.z, m = Math.min(l, rr, t, u);
          if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r;
          else if (m === t) p.z = b.z0 - r; else p.z = b.z1 + r;
        }
      }
      if (!hit) break;
    }
  }

  /** Nearest hit fraction along a segment (0..1), or 1 if clear. */
  cast(ax, ay, az, bx, by, bz, pad = 0) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    let best = 1;
    for (const b of this.boxes) {
      if (!b.sight || b.open) continue;
      let t0 = 0, t1 = best;
      if (Math.abs(dx) < 1e-9) { if (ax < b.x0 - pad || ax > b.x1 + pad) continue; }
      else {
        let u = (b.x0 - pad - ax) / dx, v = (b.x1 + pad - ax) / dx; if (u > v) { const w = u; u = v; v = w; }
        if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) continue;
      }
      if (Math.abs(dz) < 1e-9) { if (az < b.z0 - pad || az > b.z1 + pad) continue; }
      else {
        let u = (b.z0 - pad - az) / dz, v = (b.z1 + pad - az) / dz; if (u > v) { const w = u; u = v; v = w; }
        if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) continue;
      }
      if (Math.abs(dy) < 1e-9) { if (ay < b.y0 - pad || ay > b.y1 + pad) continue; }
      else {
        let u = (b.y0 - pad - ay) / dy, v = (b.y1 + pad - ay) / dy; if (u > v) { const w = u; u = v; v = w; }
        if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) continue;
      }
      best = t0;
    }
    return best;
  }

  clear(ax, ay, az, bx, by, bz) { return this.cast(ax, ay, az, bx, by, bz) >= 1; }

  inFoliage(x, z) {
    for (const f of this.foliage) if ((x - f.x) ** 2 + (z - f.z) ** 2 < f.r * f.r) return true;
    return false;
  }
}

const CELL = 0.5;

export class Nav {
  constructor(world, x0, z0, x1, z1, radius = 0.36) {
    this.x0 = x0; this.z0 = z0;
    this.w = Math.ceil((x1 - x0) / CELL); this.h = Math.ceil((z1 - z0) / CELL);
    const n = this.w * this.h;
    this.solid = new Uint8Array(n);
    for (const b of world.boxes) {
      if (!b.move) continue;
      const i0 = Math.max(0, this.ix(b.x0 - radius)), i1 = Math.min(this.w - 1, this.ix(b.x1 + radius));
      const j0 = Math.max(0, this.iz(b.z0 - radius)), j1 = Math.min(this.h - 1, this.iz(b.z1 + radius));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = this.cx(i), z = this.cz(j);
        const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1));
        if (dx * dx + dz * dz < radius * radius) this.solid[j * this.w + i] = 1;
      }
    }
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.mark = new Uint32Array(n); this.run = 0;
  }
  ix(x) { return Math.floor((x - this.x0) / CELL); }
  iz(z) { return Math.floor((z - this.z0) / CELL); }
  cx(i) { return this.x0 + (i + 0.5) * CELL; }
  cz(j) { return this.z0 + (j + 0.5) * CELL; }
  free(i, j) { return i >= 0 && j >= 0 && i < this.w && j < this.h && !this.solid[j * this.w + i]; }

  /** Closest walkable cell index to a point, or -1. */
  snap(x, z) {
    const i = this.ix(x), j = this.iz(z);
    if (this.free(i, j)) return j * this.w + i;
    for (let r = 1; r < 8; r++) {
      let best = -1, bd = 1e9;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !this.free(i + di, j + dj)) continue;
        const d = (this.cx(i + di) - x) ** 2 + (this.cz(j + dj) - z) ** 2;
        if (d < bd) { bd = d; best = (j + dj) * this.w + i + di; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  lineFree(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL * 0.4));
    for (let k = 0; k <= n; k++) {
      const t = n ? k / n : 0;
      if (!this.free(this.ix(ax + (bx - ax) * t), this.iz(az + (bz - az) * t))) return false;
    }
    return true;
  }

  /** A* with string pulling. Returns [{x,z}...] or null when unreachable. */
  path(ax, az, bx, bz) {
    const s = this.snap(ax, az), e = this.snap(bx, bz);
    if (s < 0 || e < 0) return null;
    const w = this.w, run = ++this.run, ei = e % w, ej = (e / w) | 0;
    const heap = [], score = [];
    const push = (n, f) => {
      let i = heap.length; heap.push(n); score.push(f);
      while (i) { const p = (i - 1) >> 1; if (score[p] <= f) break; heap[i] = heap[p]; score[i] = score[p]; i = p; }
      heap[i] = n; score[i] = f;
    };
    const pop = () => {
      const top = heap[0], n = heap.pop(), f = score.pop(), len = heap.length;
      if (len) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1; if (c >= len) break;
          if (c + 1 < len && score[c + 1] < score[c]) c++;
          if (score[c] >= f) break;
          heap[i] = heap[c]; score[i] = score[c]; i = c;
        }
        heap[i] = n; score[i] = f;
      }
      return top;
    };
    const H = (i, j) => { const a = Math.abs(i - ei), b = Math.abs(j - ej); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    this.g[s] = 0; this.from[s] = -1; this.mark[s] = run; push(s, H(s % w, (s / w) | 0));
    let found = s === e;
    const closed = new Set();
    while (heap.length) {
      const c = pop();
      if (c === e) { found = true; break; }
      if (closed.has(c)) continue; closed.add(c);
      const ci = c % w, cj = (c / w) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj || !this.free(ci + di, cj + dj)) continue;
        if (di && dj && (!this.free(ci + di, cj) || !this.free(ci, cj + dj))) continue;
        const n = c + di + dj * w, g = this.g[c] + (di && dj ? 1.414 : 1);
        if (this.mark[n] === run && this.g[n] <= g) continue;
        this.mark[n] = run; this.g[n] = g; this.from[n] = c; push(n, g + H(ci + di, cj + dj));
      }
    }
    if (!found) return null;
    const pts = [];
    for (let c = e; c >= 0; c = this.from[c]) pts.push({ x: this.cx(c % w), z: this.cz((c / w) | 0) });
    pts.reverse();
    if (this.free(this.ix(bx), this.iz(bz))) pts.push({ x: bx, z: bz });
    const out = []; let a = { x: ax, z: az }, i = 0;
    while (i < pts.length) {
      let k = Math.min(pts.length - 1, i + 60);
      while (k > i && !this.lineFree(a.x, a.z, pts[k].x, pts[k].z)) k--;
      out.push(pts[k]); a = pts[k]; i = k + 1;
    }
    return out;
  }
}
