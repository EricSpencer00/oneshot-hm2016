/** weapons.js — two pistols, aimed ray casts, and short-lived visual effects. */
import * as THREE from 'three';
import { WEAPONS } from './config.js';

export class Weapons {
  constructor(game) { this.game = game; this.reset(); }
  reset() { this.owned = { whisper: { id: 'whisper', mag: WEAPONS.whisper.mag, reserve: WEAPONS.whisper.reserve } }; this.held = null; this.cool = 0; this.loading = 0; this.marbles = 3; }
  give(id) { const d = WEAPONS[id]; if (this.owned[id]) this.owned[id].reserve += 3; else this.owned[id] = { id, mag: d.mag, reserve: d.reserve }; }
  hold(id) { if (id && !this.owned[id]) return; this.held = id && this.held?.id !== id ? this.owned[id] : null; this.loading = 0; this.game.audio.click(); }
  reload() { const h = this.held; if (!h || this.loading > 0 || !h.reserve || h.mag === WEAPONS[h.id].mag) return; this.loading = WEAPONS[h.id].reload; this.game.audio.reload(); }

  update(dt) {
    this.cool -= dt; const h = this.held;
    if (h && this.loading > 0 && (this.loading -= dt) <= 0) { const n = Math.min(h.reserve, WEAPONS[h.id].mag - h.mag); h.mag += n; h.reserve -= n; }
  }

  /** Where the camera is looking: {x,y,z, npc, head}. */
  trace(ox, oy, oz, dx, dy, dz, max = 80) {
    let t = max * this.game.level.world.cast(ox, oy, oz, ox + dx * max, oy + dy * max, oz + dz * max), npc = null, head = false;
    for (const n of this.game.npcs) {
      if (!n.up) continue; const cr = n.state === 'cower' ? 0.3 : 0;
      for (const [y, r, h] of [[1.63 - cr, 0.17, true], [1.3 - cr, 0.25], [1.02 - cr, 0.25], [0.65, 0.22], [0.3, 0.2]]) {
        const cx = n.x - ox, cy = y - oy, cz = n.z - oz, b = cx * dx + cy * dy + cz * dz; if (b < 0) continue; const q = r * r - (cx * cx + cy * cy + cz * cz - b * b); if (q < 0) continue; const u = b - Math.sqrt(q); if (u > 0 && u < t) { t = u; npc = n; head = !!h; }
      }
    }
    return { x: ox + dx * t, y: oy + dy * t, z: oz + dz * t, t, npc, head };
  }

  fire() {
    const h = this.held, g = this.game, p = g.player; if (!h || this.cool > 0 || this.loading > 0 || p.act || p.drag) return false; const d = WEAPONS[h.id];
    if (!h.mag) { g.audio.empty(); this.cool = 0.3; this.reload(); return false; }
    h.mag--; this.cool = d.rate; p.shotT = 0; p.crimeT = 1.2; g.stats.shots++;
    const dir = new THREE.Vector3((Math.random() - 0.5) * d.spread * 2, (Math.random() - 0.5) * d.spread * 2, -1).normalize().applyEuler(g.camera.rotation), c = g.camera.position;
    // Begin past the player so nothing between the camera and Wren stops the round.
    const skip = Math.max(0, p.dist * 0.95), aim = this.trace(c.x + dir.x * skip, c.y + dir.y * skip, c.z + dir.z * skip, dir.x, dir.y, dir.z);
    const m = { x: p.x + Math.sin(p.heading) * 0.35, y: p.crouch ? 0.98 : 1.38, z: p.z + Math.cos(p.heading) * 0.35 }, vx = aim.x - m.x, vy = aim.y - m.y, vz = aim.z - m.z, l = Math.hypot(vx, vy, vz) || 1;
    const hit = this.trace(m.x, m.y, m.z, vx / l, vy / l, vz / l, l + 0.6);
    g.effects.shot(m, hit); g.audio.shot(h.id === 'whisper', 0); p.shake = h.id === 'whisper' ? 0.4 : 1; p.pitch += h.id === 'whisper' ? 0.008 : 0.025;
    if (hit.npc) { hit.npc.hurt(d.damage, hit.head); g.effects.puff(hit, '#a03040'); g.ui.hitMarker(hit.head); }
    // lanterns and the chandelier chain can be shot out
    const near = (x, y, z, r) => { const t = Math.max(0, Math.min(hit.t, ((x - m.x) * vx + (y - m.y) * vy + (z - m.z) * vz) / l)); return Math.hypot(m.x + vx / l * t - x, m.y + vy / l * t - y, m.z + vz / l * t - z) < r; };
    for (const q of g.level.lamps) if (q.on && q.glow && near(q.x, q.y, q.z, 0.28)) { q.on = false; g.effects.puff(q, '#ffd9a0'); g.audio.glass(); }
    if (near(0, 5.4, 0, 0.35) || near(0, 4.6, 0, 0.35)) g.level.dropChandelier();
    g.stealth.noise(p.x, p.z, d.noise, h.id === 'whisper' ? 'tick' : 'shot'); if (!hit.npc) g.stealth.noise(hit.x, hit.z, 6, 'tick'); return true;
  }

  throwMarble() {
    const g = this.game, p = g.player; if (!this.marbles || p.act || p.drag) return; this.marbles--; const d = new THREE.Vector3(0, 0.12, -1).applyEuler(g.camera.rotation); g.effects.marble({ x: p.x + d.x * 0.5, y: 1.5, z: p.z + d.z * 0.5 }, d.multiplyScalar(11)); g.audio.whoosh();
  }
}

export class Effects {
  constructor(game) {
    this.game = game; this.items = []; this.marbles = []; const s = game.scene; this.flash = new THREE.PointLight('#ffcf80', 0, 9); s.add(this.flash);
    this.dot = new THREE.SphereGeometry(1, 8, 6); this.marbleMat = new THREE.MeshStandardMaterial({ color: '#8ff0e0', emissive: '#37c9b4', emissiveIntensity: 1.6, roughness: 0.1 });
  }
  add(mesh, life, tick) { this.game.scene.add(mesh); this.items.push({ mesh, life, max: life, tick }); }
  shot(a, b) {
    const A = new THREE.Vector3(a.x, a.y, a.z), v = new THREE.Vector3(b.x, b.y, b.z).sub(A), l = v.length(); if (l < 0.05) return; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, l, 5).translate(0, l / 2, 0), new THREE.MeshBasicMaterial({ color: '#ffe2a8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(A); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
    this.add(m, 0.09, (q, k) => { q.material.opacity = k; }); this.flash.position.copy(A); this.flash.intensity = 26; this.puff(b, '#c9bda8', 5);
  }
  puff(p, color, n = 9) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(this.dot, new THREE.MeshBasicMaterial({ color, transparent: true })); const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(3); m.position.set(p.x, p.y, p.z); m.scale.setScalar(0.015 + Math.random() * 0.025); this.add(m, 0.45, (q, k, dt) => { v.y -= 7 * dt; q.position.addScaledVector(v, dt); q.material.opacity = k; }); } }
  marble(p, v) { const m = new THREE.Mesh(this.dot, this.marbleMat); m.scale.setScalar(0.045); m.position.set(p.x, p.y, p.z); this.game.scene.add(m); this.marbles.push({ m, v, hit: false, rest: 0 }); }
  update(dt) {
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 280); const W = this.game.level.world;
    this.items = this.items.filter((i) => { i.life -= dt; if (i.life <= 0) { this.game.scene.remove(i.mesh); if (i.mesh.geometry !== this.dot) i.mesh.geometry.dispose(); i.mesh.material.dispose(); return false; } i.tick(i.mesh, i.life / i.max, dt); return true; });
    for (const b of this.marbles) {
      if (b.rest > 0.2) continue; const p = b.m.position; b.v.y -= 11 * dt; const nx = p.x + b.v.x * dt, nz = p.z + b.v.z * dt, ny = p.y + b.v.y * dt; let bang = false;
      if (W.cast(p.x, p.y, p.z, nx, p.y, p.z, 0.03) < 1) { b.v.x *= -0.35; bang = true; } else p.x = nx; if (W.cast(p.x, p.y, p.z, p.x, p.y, nz, 0.03) < 1) { b.v.z *= -0.35; bang = true; } else p.z = nz;
      if (ny < 0.06) { p.y = 0.06; b.v.y = Math.abs(b.v.y) * 0.4; b.v.x *= 0.6; b.v.z *= 0.6; bang = true; if (b.v.length() < 0.6) b.rest += 0.3; } else p.y = ny;
      if (bang && !b.hit) { b.hit = true; this.game.audio.marble(); this.game.stealth.noise(p.x, p.z, 11, 'marble'); }
    }
  }
  reset() { for (const i of this.items) this.game.scene.remove(i.mesh); for (const b of this.marbles) this.game.scene.remove(b.m); this.items = []; this.marbles = []; }
}
