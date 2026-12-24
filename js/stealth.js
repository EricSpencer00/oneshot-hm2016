/**
 * stealth.js — what each onlooker makes of the player, and the estate-wide alarm.
 * Suspicion always has a reason (trespass, recognised, violence, hostile, odd) so guards can respond in kind.
 */
import { BALANCE as B, BARKS, zoneAt } from './config.js';

export class Stealth {
  constructor(game) { this.game = game; this.reset(); }
  reset() {
    this.level = 0;                 // 0 calm, 1 searching, 2 combat
    this.compromised = new Set();   // outfits the wardens are looking for
    this.last = null;               // last reported player position
    this.timer = 0; this.wary = false; this.light = 1; this.lightT = 0;
  }

  get zone() { return zoneAt(this.game.player.x, this.game.player.z); }
  trespassing() { return !this.zone.allow.includes(this.game.player.outfit); }
  hostile() { return this.compromised.has(this.game.player.outfit); }

  /** HUD summary of the player's standing. */
  status() {
    const p = this.game.player;
    if (this.level === 2) return { key: 'combat', text: 'Hunted' };
    if (this.hostile()) return { key: 'hostile', text: 'Outfit known' };
    if (p.crime()) return { key: 'hostile', text: 'Acting illegally' };
    if (this.trespassing()) return this.zone.level > 1 ? { key: 'hostile', text: 'Hostile area' } : { key: 'trespass', text: 'Trespassing' };
    if (this.level === 1) return { key: 'trespass', text: 'Wardens searching' };
    return { key: 'ok', text: p.blend ? 'Blending in' : 'Unremarkable' };
  }

  /** The reason this NPC would object to the player right now, if any. */
  reason(npc) {
    const p = this.game.player, known = this.hostile();
    if (p.crime()) return 'violence';
    if (known && (npc.role === 'warden' || npc.role === 'target')) return 'hostile';
    if (p.blend && this.level < 2) return null;
    if (this.trespassing()) return 'trespass';
    if (npc.enforce.includes(p.outfit)) return 'recognised';
    if (p.crouch && !this.zone.level && !p.hiddenIn) return 'odd';
    return null;
  }

  /** Can the NPC see the player? Returns 0..1 view quality. */
  sees(npc) {
    const p = this.game.player; if (!p.alive || p.gone) return 0;
    const dx = p.x - npc.x, dz = p.z - npc.z, d = Math.hypot(dx, dz);
    if (d > B.range.hostile + (this.wary ? 3 : 0)) return 0;
    const c = d > 0.01 ? (dx * Math.sin(npc.heading) + dz * Math.cos(npc.heading)) / d : 1, chasing = npc.state === 'combat';
    if (c < (chasing ? -0.2 : B.fovCos)) return 0;
    if (p.hiddenIn && d > 2.2) return 0;
    const w = this.game.level.world, head = p.crouch ? 1.05 : 1.6, chest = p.crouch ? 0.6 : 1.1;
    const a = w.clear(npc.x, 1.62, npc.z, p.x, head, p.z), b = w.clear(npc.x, 1.62, npc.z, p.x, chest, p.z);
    if (!a && !b) return 0;
    return (a && b ? 1 : 0.6) * (c > B.fovCore ? 1 : 0.55);
  }

  /** Suspicion gained per second by this NPC. */
  assess(npc) {
    const q = this.sees(npc); npc.canSee = q > 0;
    if (!q) return { rate: 0, reason: null };
    const why = this.reason(npc); if (!why) return { rate: 0, reason: null };
    const p = this.game.player, d = Math.hypot(p.x - npc.x, p.z - npc.z), range = B.range[why] * (this.wary ? 1.2 : 1);
    if (d > range) return { rate: 0, reason: null };
    let r = B.rate[why] * q * Math.max(0.15, 1.35 - d / range) * (0.35 + 0.65 * this.light);
    if (why === 'trespass' && this.zone.level > 1) r *= 1.5;
    if (p.crouch && why !== 'odd') r *= 0.65; if (p.speed > 3) r *= 1.35; if (d < 2.5 && why !== 'odd') r *= 1.6;
    return { rate: r, reason: why };
  }

  /** A warden finished radioing in, or the wardens already share a channel. */
  raise(pos, npc) {
    if (this.level < 2) { this.game.stats.alarms++; this.game.audio.alarm(); }
    this.level = 2; this.last = { x: pos.x, z: pos.z }; this.timer = B.loseSight; this.compromised.add(this.game.player.outfit);
    this.game.audio.tension(2);
    for (const n of this.game.npcs) if (n !== npc && n.role === 'warden' && n.up && Math.hypot(n.x - pos.x, n.z - pos.z) < 34) n.enter('combat');
    this.game.target.flee();
  }

  /** Start or refresh a coordinated search around a point. */
  search(pos, radius = 30) {
    if (this.level < 1) this.level = 1;
    this.last = { x: pos.x, z: pos.z }; this.timer = B.searchTime; this.wary = true; this.game.audio.tension(1);
    let k = 0;
    for (const n of this.game.npcs) if (n.role === 'warden' && n.up && Math.hypot(n.x - pos.x, n.z - pos.z) < radius) { n.searchSlot = k++; n.enter('search'); }
  }

  /** A noise: anyone in earshot reacts. Walls muffle it. */
  noise(x, z, radius, kind) {
    const g = this.game, near = [];
    for (const n of g.npcs) {
      if (!n.up) continue; let d = Math.hypot(n.x - x, n.z - z); if (d > radius) continue;
      if (d > 1 && !g.level.world.clear(n.x, 1.6, n.z, x, 1.2, z)) d *= 1.5;
      if (d <= radius) near.push([d, n]);
    }
    near.sort((a, b) => a[0] - b[0]); let sent = 0;
    for (const [, n] of near) sent += n.hear(x, z, kind, sent) ? 1 : 0;
  }

  update(dt) {
    const g = this.game, p = g.player;
    if ((this.lightT -= dt) <= 0) { this.lightT = 0.15; this.light = g.level.exposure(p.x, p.z, p.crouch ? 0.7 : 1.3); }
    // a dark house keeps calling for a warden until one reaches the breaker
    if (g.level.power) this.darkT = 25; else if ((this.darkT -= dt) <= 0) { this.darkT = 25; this.noise(-21, -9, 60, 'dark'); }
    if (this.level === 2) {
      if (g.npcs.some((n) => n.role === 'warden' && n.up && n.state === 'combat' && n.canSee && this.reason(n))) { this.timer = B.loseSight; this.last = { x: p.x, z: p.z }; }
      else if ((this.timer -= dt) <= 0) { this.level = 1; this.search(this.last, 40); g.ui.toast('You slipped away. Wardens are searching.'); }
    } else if (this.level === 1 && (this.timer -= dt) <= 0) {
      this.level = 0; g.audio.tension(0); const n = g.npcs.find((q) => q.role === 'warden' && q.up && q.state === 'search'); if (n) n.say(BARKS.clear);
      for (const q of g.npcs) if (q.state === 'search' || q.state === 'cower') q.enter('patrol');
    }
  }
}
