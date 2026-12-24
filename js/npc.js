/**
 * npc.js — everyone on the estate except the player.
 * States: patrol, curious, investigate, escort, report, combat, search, body, cower, down.
 */
import { BALANCE as B, BARKS, CAST } from './config.js';
import { Character } from './character.js';

const pick = (a) => a[(Math.random() * a.length) | 0];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Npc {
  constructor(game, def, i) {
    this.game = game; this.def = def; this.id = def.id; this.role = def.role; this.name = def.name; this.enforce = def.enforce || [];
    this.outfit = def.role === 'target' ? null : def.role; this.captain = this.enforce.length > 0;
    const s = def.stops ? def.stops[0] : def.at; this.x = s[0]; this.z = s[1]; this.heading = (def.stops && s[3]) || 0;
    this.hp = def.role === 'target' ? 90 : 100; this.up = true; this.dead = false; this.hiddenBody = false; this.known = false; this.stripped = false; this.hasGun = def.role === 'warden';
    this.att = 0; this.why = null; this.canSee = false; this.state = 'patrol'; this.t = 0; this.stop = 0; this.wait = s[2] || 0; this.path = null; this.speed = 0;
    this.cool = 1; this.radio = 0; this.poi = null; this.repath = Math.random(); this.tick = i * 0.013; this.said = -99; this.accident = false; this.stuck = 0;
    this.body = new Character(game.scene, this.outfit || 'guest', def.role === 'guest' ? +def.id.slice(1) : i, def.role);
    this.body.place(this.x, this.z, this.heading);
  }

  get following() { return this.def.follow && this.game.target.up; }
  dist(p) { return Math.hypot(p.x - this.x, p.z - this.z); }
  say(line, force) { const t = this.game.time; if (!force && t - this.said < 3) return; this.said = t; this.game.ui.bark(this, Array.isArray(line) ? pick(line) : line); }

  enter(state, poi) {
    if (!this.up) return; if (this.role !== 'warden' && (state === 'combat' || state === 'search')) return;
    if (state === 'combat' && this.state !== 'combat') { this.radio = B.radioDelay; this.cool = 0.7; }
    if (state === 'patrol') { this.att = 0; this.why = null; this.arrived = false; }
    this.state = state; this.t = 0; this.path = null; this.there = false; this.warned = false; this.kneel = 0; this.spot = null; this.lost = 0; if (poi) this.poi = { x: poi.x, z: poi.z };
  }

  // ---- movement --------------------------------------------------------------------------
  face(x, z, dt, rate = 7) { this.turn(Math.atan2(x - this.x, z - this.z), dt, rate); }
  turn(h, dt, rate = 7) { this.heading += wrap(h - this.heading) * Math.min(1, dt * rate); }

  /** Walk toward a point along a nav path. Returns true on arrival. */
  go(x, z, speed, dt, near = 0.45) {
    if (Math.hypot(x - this.x, z - this.z) < near) { this.speed = 0; this.path = null; return true; }
    this.repath -= dt;
    if (!this.path || (this.repath <= 0 && Math.hypot(this.goal.x - x, this.goal.z - z) > 1) || this.stuck > 1) {
      this.path = this.game.level.nav.path(this.x, this.z, x, z) || []; this.goal = { x, z }; this.repath = 0.6; this.stuck = 0;
      if (!this.path.length) { this.speed = 0; return true; }
    }
    let w = this.path[0]; while (w && Math.hypot(w.x - this.x, w.z - this.z) < 0.3) { this.path.shift(); w = this.path[0]; }
    if (!w) { this.speed = 0; this.path = null; return true; }
    const d = Math.hypot(w.x - this.x, w.z - this.z), vx = (w.x - this.x) / d, vz = (w.z - this.z) / d; let sx = 0, sz = 0;
    for (const n of this.game.npcs) if (n !== this && n.up) { const ex = this.x - n.x, ez = this.z - n.z, e = ex * ex + ez * ez; if (e < 0.5 && e > 1e-4) { const f = (0.7 - Math.sqrt(e)) * 1.6; sx += ex * f + ez * f; sz += ez * f - ex * f; } }
    const ox = this.x, oz = this.z; this.x += (vx + sx) * speed * dt; this.z += (vz + sz) * speed * dt; this.game.level.world.resolve(this, 0.28);
    const moved = Math.hypot(this.x - ox, this.z - oz) / Math.max(dt, 1e-4); this.stuck = moved < speed * 0.25 ? this.stuck + dt : 0;
    this.speed = speed; this.turn(Math.atan2(vx, vz), dt, 8); return false;
  }

  // ---- senses ----------------------------------------------------------------------------
  hear(x, z, kind, sent) {
    if (this.state === 'combat' || this.state === 'escort') return false;
    const loud = kind === 'shot' || kind === 'crash';
    if (loud) {
      if (this.role === 'warden') { if (this.following) return false; this.say(BARKS.noise); this.enter('investigate', { x, z }); this.urgent = true; return true; }
      if (this.role === 'target') { if (kind === 'shot') this.flee(); return false; }
      this.panic({ x, z }, kind === 'shot'); return false;
    }
    if (this.role === 'guest' || this.role === 'target' || this.following) { if (this.state === 'patrol') this.look = { x, z, t: 2 }; return false; }
    if (sent >= (kind === 'dark' ? 1 : 2) || this.state === 'search' || (kind === 'dark' && this.role !== 'warden')) return false;
    this.say(kind === 'dark' ? BARKS.dark : BARKS.noise, true); this.enter('investigate', { x, z }); this.urgent = false; this.fix = kind === 'dark'; return true;
  }

  panic(from, run) {
    if (this.state === 'cower' || this.state === 'report' || !this.up) return;
    this.say(BARKS.panic); this.enter('cower', from); this.runTo = null;
    if (run !== false) { const d = this.dist(from) || 1; this.runTo = this.game.level.nav.path(this.x, this.z, Math.max(-33, Math.min(33, this.x + (this.x - from.x) / d * 9)), Math.max(-6, Math.min(30, this.z + (this.z - from.z) / d * 9))); this.runTo = this.runTo && this.runTo.at(-1); }
  }

  /** The target runs for the wardroom and stays until things calm down. */
  flee() { if (this.role !== 'target' || !this.up || this.state === 'refuge') return; this.say('Okoro! Wardroom, now!', true); this.enter('refuge'); }

  sense(dt) {
    const g = this.game, S = g.stealth, a = S.assess(this);
    if (a.rate > 0) {
      if (this.role === 'guest' && (a.reason === 'trespass' || a.reason === 'odd')) a.rate = 0;
      this.att = Math.min(a.reason === 'odd' ? Math.max(this.att, 0.6) : 1, this.att + a.rate * dt); if (a.rate) this.why = a.reason; if (a.rate) this.seenAt = { x: g.player.x, z: g.player.z };
    } else if (this.state === 'patrol' || this.state === 'curious' || this.state === 'investigate' || this.state === 'search') this.att = Math.max(0, this.att - B.decay * dt * (this.canSee ? 1.6 : 1));
    // bodies on the floor
    for (const n of g.npcs) {
      if (n.up || n.hiddenBody || n.known || n.fellInLake || n === this) continue; const d = this.dist(n); if (d > 13) continue;
      const c = ((n.x - this.x) * Math.sin(this.heading) + (n.z - this.z) * Math.cos(this.heading)) / (d || 1);
      if (c > 0.35 && g.level.world.clear(this.x, 1.6, this.z, n.x, 0.35, n.z)) { this.foundBody(n); break; }
    }
    if (this.att >= 1 && a.rate > 0) this.react(a.reason);
    else if (this.att > 0.32 && this.state === 'patrol' && !this.following) { this.enter('curious', this.seenAt); if (this.role !== 'target') this.say(BARKS.curious); }
  }

  react(why) {
    const S = this.game.stealth, st = this.state; if (st === 'combat' || st === 'escort' || st === 'report' || st === 'refuge' || (st === 'cower' && this.role !== 'warden')) return;
    if (this.role === 'warden') {
      if (why === 'trespass' && S.zone.level < 2) { this.say(BARKS.escort, true); this.enter('escort'); this.game.audio.sting(0); return; }
      this.say(why === 'recognised' ? BARKS.recognised : BARKS.combat, true); this.enter('combat'); this.game.audio.sting(1);
    } else if (this.role === 'target') { if (why !== 'trespass') this.flee(); else { this.say('Okoro. Who let this person in?', true); const o = this.game.npcs.find((n) => n.following); if (o && !['combat', 'escort'].includes(o.state)) o.enter('combat'); this.flee(); } }
    else if (why === 'violence' || why === 'hostile') { this.say(BARKS.panic, true); this.report(); }
    else if (this.role !== 'guest') { this.say(why === 'recognised' ? "You're not one of mine." : BARKS.staff, true); this.report(); }
  }

  /** Civilians fetch the nearest warden. */
  report() {
    const w = this.game.npcs.filter((n) => n.role === 'warden' && n.up && !n.following).sort((a, b) => this.dist(a) - this.dist(b))[0];
    if (!w) return this.panic(this.seenAt || this); this.reportTo = w; this.reportWhy = this.why; this.enter('report', this.seenAt || this);
  }

  foundBody(n) {
    const g = this.game; if (this.state === 'combat') return; n.known = true;
    if (n.accident) { this.say(BARKS.accident, true); if (this.role !== 'warden') this.panic(n, false); return; }
    g.stats.bodiesFound++; this.say(n.dead ? BARKS.dead : BARKS.body, true); g.audio.sting(1);
    if (this.role === 'warden') { this.finding = n; this.enter('body', n); }
    else if (this.role === 'target') this.flee(); else { this.seenAt = { x: n.x, z: n.z }; this.why = 'violence'; this.report(); this.finding = n; }
  }

  // ---- brain -----------------------------------------------------------------------------
  update(dt) {
    const g = this.game, S = g.stealth, p = g.player;
    if (!this.up) { this.body.place(this.x, this.z, this.heading); this.body.animate(dt, { speed: 0, down: true }); this.body.root.visible = !this.hiddenBody && !this.fellInLake; return; }
    this.speed = 0; this.cool -= dt; this.t += dt; this.sense(dt);
    if (this.up) THINK[this.state].call(this, dt, p, S);
    const st = this.state, armed = st === 'combat' || (st === 'search' && this.role === 'warden');
    const working = st === 'patrol' && !this.speed && (this.role === 'gardener' || (this.role === 'steward' && !this.def.tray && this.id !== 'break'));
    this.body.place(this.x, this.z, this.heading);
    this.body.animate(dt, { speed: this.speed, aim: st === 'combat' && this.canSee, gun: armed, work: working, crouch: st === 'cower' && !this.speed, tray: this.def.tray && st === 'patrol', drink: st === 'patrol' && !this.speed && (this.role === 'guest' || this.drinking), look: st === 'investigate' && !this.speed ? Math.sin(this.t * 1.6) * 0.8 : 0 });
  }

  patrol(dt) {
    const g = this.game, stops = this.def.stops; this.drinking = false;
    if (this.look) { this.look.t -= dt; this.face(this.look.x, this.look.z, dt, 4); if (this.look.t <= 0) this.look = null; return; }
    if (this.def.follow) {
      const v = g.target; if (!v.up) { this.goPost(dt); return; }
      const s = v.currentStop, solo = v.state === 'patrol' && s && s[4].solo && v.arrivedNear;
      if (solo) { if (this.go(...this.def.solo, 1.8, dt)) this.turn(0, dt, 3); return; }
      const d = this.dist(v); if (d > 2.1) this.go(v.x, v.z, d > 5 ? 3.4 : 1.9, dt, 1.9); else this.turn(v.heading + Math.sin(this.t * 0.5) * 1.2, dt, 2); return;
    }
    const s = stops[this.stop]; this.currentStop = s; this.arrivedNear = Math.hypot(s[0] - this.x, s[1] - this.z) < 4.5;
    if (!this.arrived) {
      if (!this.go(s[0], s[1], this.role === 'warden' ? 1.55 : 1.35, dt, 0.3)) return;
      this.arrived = true; this.wait = s[2] * (0.9 + Math.random() * 0.2); if (s[4].say) this.say(s[4].say, true); if (this.role === 'target') g.onTargetStop(s[4]);
    }
    this.turn(s[3] + (this.role === 'warden' ? Math.sin(this.t * 0.55) * 0.75 : 0), dt, 3); this.drinking = !!s[4].tea;
    if (s[4].tea && g.teaPoisoned && this.wait < s[2] - 4) { this.say('This tea is... wrong.', true); this.fell('poison'); return; }
    if ((this.wait -= dt) <= 0) { if (stops.length > 1) { this.stop = (this.stop + 1) % stops.length; this.arrived = false; } else this.wait = 30; }
  }
  goPost(dt) { if (this.go(-12.5, -14.5, 1.6, dt)) this.turn(0, dt, 2); }

  curious(dt) { const q = this.seenAt || this.poi; if (q) this.face(q.x, q.z, dt, 5); if (this.t > 2 && this.att > 0.6 && this.role === 'warden') this.enter('investigate', q); else if (this.att < 0.12 && this.t > 1.5) this.enter('patrol'); }

  investigate(dt, p, S) {
    if (!this.there) { if (!this.go(this.poi.x, this.poi.z, this.urgent ? 3.6 : 1.9, dt, 0.9)) return; this.there = true; this.t = 0; if (this.fix && !this.game.level.power) { this.game.level.setPower(true); this.game.audio.click(); } this.fix = false; }
    this.turn(this.heading + Math.sin(this.t * 1.3) * 1.2, dt, 1.6);
    if (this.t > 5) { this.there = false; if (this.urgent) { this.urgent = false; S.search(this.poi, 14); } else this.enter('patrol'); }
  }

  escort(dt, p, S) {
    if (!S.trespassing() && !p.crime()) { this.say(BARKS.thanks, true); this.enter('patrol'); return; }
    if (S.zone.level > 1 || p.crime() || this.t > B.escortGrace || S.hostile()) { if (this.canSee) { this.say(BARKS.combat, true); this.enter('combat'); } else this.enter('investigate', this.seenAt); return; }
    if (this.t > B.escortGrace * 0.55 && !this.warned) { this.warned = true; this.say(BARKS.escort2, true); }
    if (!this.canSee && this.t > 2.5) { this.warned = false; this.enter('investigate', this.seenAt); return; }
    if (this.dist(p) > 2.3) this.go(p.x, p.z, 2.4, dt, 2.1); this.face(p.x, p.z, dt);
  }

  combat(dt, p, S) {
    const g = this.game; if (!p.alive || p.gone) { this.enter('patrol'); return; }
    const sees = this.canSee && !!S.reason(this), d = this.dist(p);
    if (sees) { this.seenAt = { x: p.x, z: p.z }; this.lost = 0; this.att = 1; } else this.lost = (this.lost || 0) + dt;
    if (S.level < 2) { this.radio -= dt; if (this.radio <= 0) { this.say(BARKS.radio, true); S.raise(this.seenAt || p, this); } }
    if (sees) {
      if (d > 13) this.go(p.x, p.z, 3.9, dt, 11);
      else { const side = Math.sin(this.t * 0.7 + this.tick * 90) > 0 ? 1 : -1, q = { x: this.x + Math.cos(this.heading) * side * dt * 1.1, z: this.z - Math.sin(this.heading) * side * dt * 1.1 }; g.level.world.resolve(q, 0.3); this.x = q.x; this.z = q.z; this.speed = 1.1; }
      this.face(p.x, p.z, dt, 10); if (this.cool <= 0 && d < 20) this.shoot(p, d, S);
    } else {
      const q = (S.level === 2 && S.last) || this.seenAt || p;
      if (this.go(q.x, q.z, 4.1, dt, 1)) this.turn(this.heading + 1.4, dt, 1.8);
      if (S.level < 2 && this.lost > B.loseSight) { S.compromised.add(p.outfit); S.search(this.seenAt || this, 26); }
    }
  }
  shoot(p, d, S) {
    this.cool = 0.85 + Math.random() * 0.6; const g = this.game;
    let hit = 0.78 - d * 0.028; if (p.speed > 3) hit *= 0.6; if (p.crouch) hit *= 0.75; hit *= 0.6 + 0.4 * S.light;
    const ok = Math.random() < hit; g.effects.shot({ x: this.x + Math.sin(this.heading) * 0.6, y: 1.36, z: this.z + Math.cos(this.heading) * 0.6 }, { x: p.x + (ok ? 0 : Math.random() - 0.5) * 2, y: ok ? 1.1 : 1.9, z: p.z }); g.audio.shot(false, d);
    if (ok) p.hurt(13, this);
  }

  search(dt, p, S) {
    if (this.following) { this.state = 'patrol'; return; }
    if (this.t < 0.1 && this.searchSlot === 0) this.say(BARKS.search);
    if (!this.spot) { const a = this.searchSlot * 2.4 + Math.random() * 1.4, r = 2 + Math.random() * 10, nav = this.game.level.nav, c = nav.snap(S.last.x + Math.cos(a) * r, S.last.z + Math.sin(a) * r); this.spot = c < 0 ? { ...S.last } : { x: nav.cx(c % nav.w), z: nav.cz((c / nav.w) | 0) }; this.pause = 1.6; }
    if (this.go(this.spot.x, this.spot.z, 2.7, dt, 0.7)) { this.turn(this.heading + 1.5, dt, 1.7); if ((this.pause -= dt) <= 0) this.spot = null; }
  }

  attendBody(dt) { const n = this.finding; if (this.go(n.x, n.z, 3.2, dt, 1.1)) { this.face(n.x, n.z, dt); this.speed = 0; if (this.t > 1.5 && !this.kneel) { this.kneel = this.t; } if (this.kneel && this.t - this.kneel > 2.6) { this.kneel = 0; this.finding = null; if (!n.dead && !n.up) n.wake(); if (n.stripped) this.game.stealth.compromised.add(n.outfit); if (n.stripped) this.game.ui.toast('Wardens now know that outfit is stolen.'); this.game.stealth.search(n, 32); } } }

  fetchWarden(dt) {
    const w = this.reportTo; if (!w.up) { this.report(); return; }
    if (this.dist(w) > 12 && this.t < 25 || this.dist(w) > 2.4) { this.go(w.x, w.z, 3.4, dt, 2); return; }
    this.say(BARKS.report, true); if (!['combat', 'body'].includes(w.state)) { if (this.finding) { w.finding = this.finding; w.enter('body', this.finding); this.finding = null; } else { if (this.reportWhy !== 'trespass') this.game.stealth.compromised.add(this.game.player.outfit); w.enter('investigate', this.poi); w.urgent = this.reportWhy !== 'trespass'; } } this.enter('patrol');
  }

  cower(dt, p, S) { if (this.runTo && !this.go(this.runTo.x, this.runTo.z, 3.8, dt, 0.8)) return; this.runTo = null; if (this.t > 22 && S.level === 0) this.enter('patrol'); }

  refuge(dt, p, S) { if (this.go(-17.8, -11, 4, dt, 0.6)) { this.turn(0.6, dt, 3); if (this.t > 30 && S.level === 0) { this.arrived = false; this.enter('patrol'); this.say('Enough hiding. I have guests.', true); } } }

  // ---- fate ------------------------------------------------------------------------------
  hurt(dmg, head) { if (!this.up) return; this.hp -= head ? 200 : dmg; if (this.hp <= 0) this.fell('shot'); else { this.seenAt = { x: this.game.player.x, z: this.game.player.z }; this.att = 1; if (this.role === 'warden') this.enter('combat'); else if (this.role === 'target') this.flee(); else this.panic(this.game.player); } }

  /** cause: subdued | shot | poison | chandelier | lake | elimination */
  fell(cause) {
    if (!this.up) return; this.up = false; this.state = 'down'; this.att = 0; this.canSee = false; this.dead = cause !== 'subdued'; this.accident = ['poison', 'chandelier', 'lake'].includes(cause); this.fellInLake = cause === 'lake'; this.game.onDown(this, cause);
  }
  wake() { this.up = true; this.dead = false; this.known = false; this.hp = 60; this.arrived = false; this.enter(this.role === 'warden' ? 'search' : 'patrol'); if (this.stripped && this.role === 'warden') this.hasGun = true; this.searchSlot = 1; }
}
/** State -> behaviour. A table, because `body` is also the name of the figure. */
const P = Npc.prototype;
const THINK = { patrol: P.patrol, curious: P.curious, investigate: P.investigate, escort: P.escort, combat: P.combat, search: P.search, body: P.attendBody, report: P.fetchWarden, cower: P.cower, refuge: P.refuge };

export const spawnCast = (game) => CAST.map((d, i) => new Npc(game, d, i));
