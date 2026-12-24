/** player.js — Wren: movement, camera, actions in progress, health. */
import * as THREE from 'three';
import { BALANCE as B } from './config.js';
import { Character } from './character.js';

export class Player {
  constructor(game) {
    this.game = game; this.body = new Character(game.scene, 'guest', 0, 'player');
    this.x = 0; this.z = 27.5; this.yaw = 0; this.pitch = -0.12; this.heading = Math.PI; this.vx = 0; this.vz = 0; this.speed = 0;
    this.hp = 100; this.alive = true; this.gone = false; this.outfit = 'guest'; this.crouch = false; this.hurtT = 99; this.stepT = 0;
    this.act = null; this.drag = null; this.blend = null; this.hiddenIn = false; this.shotT = 9; this.crimeT = 0; this.eye = 1.55; this.dist = 3.3; this.bob = 0; this.shake = 0;
    this.camPos = new THREE.Vector3(0, 2.4, 31);
  }

  /** Anything a bystander would call the wardens about. */
  crime() {
    if (this.drag || this.crimeT > 0 || (this.act && this.act.crime)) return true;
    const w = this.game.weapons.held; return !!w && !(this.outfit === 'warden' && w.id === 'howler' && this.shotT > 3);
  }

  wear(outfit) { this.outfit = outfit; this.body.build(outfit); this.game.stats.disguises.add(outfit); this.game.audio.cloth(); }

  update(dt, input) {
    const g = this.game, W = g.level.world; this.hurtT += dt; this.shotT += dt; this.crimeT = Math.max(0, this.crimeT - dt); this.shake = Math.max(0, this.shake - dt * 3);
    if (!this.alive) { this.speed = 0; this.body.animate(dt, { speed: 0, down: true }); this.camera(dt, false); return; }
    if (this.hurtT > 8 && this.hp < 60) this.hp = Math.min(60, this.hp + dt * 6);
    const aim = input.aim && !!g.weapons.held && !this.drag && !this.act;
    let mx = 0, mz = 0; if (input.f) mz -= 1; if (input.b) mz += 1; if (input.l) mx -= 1; if (input.r) mx += 1;
    const moving = mx || mz; if (moving && this.blend) this.blend = null;
    if (this.act) { mx = mz = 0; }
    const top = this.drag ? B.drag : this.crouch ? B.crouch : aim ? 1.5 : input.run ? B.run : B.walk; if (input.run && moving && this.crouch && !this.drag) this.crouch = false;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), l = Math.hypot(mx, mz) || 1; const tx = (mx * c + mz * s) / l * top, tz = (-mx * s + mz * c) / l * top, k = Math.min(1, dt * 10);
    this.vx += ((mx || mz ? tx : 0) - this.vx) * k; this.vz += ((mx || mz ? tz : 0) - this.vz) * k;
    const n = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vz) * dt / 0.12)), ox = this.x, oz = this.z; for (let i = 0; i < n; i++) { this.x += this.vx * dt / n; this.z += this.vz * dt / n; W.resolve(this, 0.3); }
    this.speed = Math.hypot(this.x - ox, this.z - oz) / Math.max(dt, 1e-4); if (this.speed > 7) this.speed = top;
    const want = aim ? this.yaw + Math.PI : this.act && this.act.face !== undefined ? this.act.face : this.blend ? this.blend.face : this.speed > 0.25 ? Math.atan2(this.vx, this.vz) + (this.drag ? Math.PI : 0) : this.heading;
    this.heading += Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading)) * Math.min(1, dt * (aim ? 18 : 9));
    this.hiddenIn = this.crouch && W.inFoliage(this.x, this.z);
    // a body's origin is at its feet, so at this distance the shoulders reach Wren's hands
    if (this.drag) { const d = this.drag, bx = this.x + Math.sin(this.heading) * 2.25, bz = this.z + Math.cos(this.heading) * 2.25; d.x += (bx - d.x) * k; d.z += (bz - d.z) * k; W.resolve(d, 0.2); d.heading = this.heading; }
    if (this.act) { this.act.t += dt; if (this.act.tick) this.act.tick(); if (this.act && this.act.t >= this.act.time) { const a = this.act; this.act = null; a.done(); } }
    if (this.speed > 0.4) { this.stepT -= dt * this.speed; if (this.stepT <= 0) { this.stepT = this.speed > 3 ? 1.5 : 1.05; g.audio.step(this.crouch ? 0.15 : this.speed > 3 ? 1 : 0.45); if (this.speed > 3.3) g.stealth.noise(this.x, this.z, 5.5, 'step'); } }
    this.body.place(this.x, this.z, this.heading); this.body.root.visible = this.dist > 0.75;
    this.body.animate(dt, { speed: this.speed, crouch: this.crouch, aim, pitch: this.pitch, gun: !!g.weapons.held && !this.drag, work: !!this.blend || (this.act && !this.act.quiet), carry: !!this.drag });
    this.camera(dt, aim);
  }

  camera(dt, aim) {
    const W = this.game.level.world, cam = this.game.camera, k = Math.min(1, dt * 9);
    this.eye += ((this.crouch ? 1.1 : 1.6) - this.eye) * k; const side = aim ? 0.48 : 0.4, want = aim ? 1.65 : this.crouch ? 2.9 : 3.3;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // shoulder pivot, then pull back until something is in the way
    const st = Math.max(0.05, W.cast(this.x, this.eye, this.z, this.x + cy * side, this.eye, this.z - sy * side, 0.12)), px = this.x + cy * side * st, pz = this.z - sy * side * st, py = this.eye + 0.12;
    const t = W.cast(px, py, pz, px + sy * cp * want, py - sp * want, pz + cy * cp * want, 0.14), d = Math.max(0.25, want * t - 0.05); this.dist += (d - this.dist) * (d < this.dist ? 1 : Math.min(1, dt * 5));
    cam.position.set(px + sy * cp * this.dist, Math.max(0.25, py - sp * this.dist), pz + cy * cp * this.dist); const sh = this.shake * 0.02;
    cam.rotation.set(this.pitch + (Math.random() - 0.5) * sh, this.yaw + (Math.random() - 0.5) * sh, 0, 'YXZ'); const f = aim ? 46 : this.speed > 3.4 ? 66 : 60; if (Math.abs(cam.fov - f) > 0.05) { cam.fov += (f - cam.fov) * k; cam.updateProjectionMatrix(); }
  }

  hurt(d, from) {
    if (!this.alive) return; this.hp -= d; this.hurtT = 0; this.shake = 1; if (this.act) this.act = null; this.blend = null; this.game.audio.hurt(); this.game.ui.hurt(from);
    if (this.hp <= 0) { this.hp = 0; this.alive = false; if (this.drag) this.drag = null; this.game.lose(); }
  }
}
