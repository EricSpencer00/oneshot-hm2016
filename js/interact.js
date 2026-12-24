/** interact.js — everything Wren can do to the world with E, F and G. */
import { OUTFITS } from './config.js';

export class Interact {
  constructor(game) { this.game = game; this.reset(); }

  reset() {
    const g = this.game, take = (id) => () => { g.items.add(id); g.audio.pick(); };
    /** {x,z,r,label,when?,time,crime,done} */
    this.things = [
      { id: 'bloom', x: 13.7, z: -16.8, r: 1.9, label: 'Cut a nightcap bloom', time: 1, when: () => !g.items.has('bloom') && !g.teaPoisoned, done: () => { take('bloom')(); g.ui.toast('Nightcap bloom: tasteless in tea.'); } },
      { id: 'tea', x: -7.3, z: -13.2, r: 1.5, label: 'Steep the bloom in the teapot', time: 1.6, crime: true, when: () => g.items.has('bloom') && !g.teaPoisoned, done: () => { g.items.delete('bloom'); g.teaPoisoned = true; g.audio.pick(); g.ui.toast('The tea is ready for Vray.'); } },
      { id: 'winch', x: -7.6, z: 5.4, r: 1.2, label: 'Release the chandelier winch', time: 1.2, crime: true, when: () => g.level.ch.state === 'up', done: () => g.level.dropChandelier() },
      { id: 'ledger', x: -0.3, z: -15.9, r: 1.5, label: "Take Vray's ledger", time: 1.8, crime: true, when: () => !g.items.has('ledger'), done: () => { take('ledger')(); g.ui.toast('Ledger recovered.'); } },
      { id: 'key', x: -19.3, z: -14.6, r: 1.4, label: 'Take the boat key', time: 0.4, when: () => !g.items.has('key'), done: () => { take('key')(); g.ui.toast('Boat key taken. The jetty is on the north shore.'); } },
      { id: 'apron', x: -34.3, z: 13.8, r: 1.4, label: "Wear the gardener's apron", time: 1, when: () => g.player.outfit !== 'gardener', done: () => this.change('gardener') },
      { id: 'livery', x: -33.1, z: -12.2, r: 1.7, label: 'Wear the steward livery from the line', time: 1, when: () => g.player.outfit !== 'steward', done: () => this.change('steward') },
      { id: 'uniform', x: -18.7, z: -16.7, r: 1.4, label: 'Wear a spare warden uniform', time: 1, when: () => g.player.outfit !== 'warden', done: () => this.change('warden') },
      { id: 'breaker', x: -20.6, z: -9, r: 1.3, label: 'Cut the house lamps', time: 0.8, crime: true, when: () => g.level.power, done: () => { g.level.setPower(false); g.audio.power(); g.ui.toast('House lamps out. A warden will come to fix it.'); g.stealth.noise(-21, -9, 60, 'dark'); } },
      { id: 'gate', x: 0, z: 31, r: 1.9, label: 'Leave by the front gate', time: 0.6, when: () => g.phase === 'escape', done: () => g.win('the front gate') },
      { id: 'boat', x: -6.8, z: -29, r: 1.7, label: () => (g.items.has('key') ? 'Row away' : 'The boat is locked. The key is in the wardroom'), time: 0.8, blocked: () => !g.items.has('key'), when: () => g.phase === 'escape' || !g.items.has('key'), done: () => g.win('the lake') },
    ];
    for (const b of g.level.blends) this.things.push({ id: 'blend', x: b.x, z: b.z, r: 1.1, label: b.name, time: 0, when: () => b.outfits.includes(g.player.outfit) && !g.player.blend && !g.stealth.hostile(), done: () => { g.player.x = b.x; g.player.z = b.z; g.player.blend = b; } });
    this.best = {};
  }

  change(outfit) {
    const g = this.game, watched = g.npcs.some((n) => n.up && n.canSee && (n.role === 'warden' || n.dist(g.player) < 8));
    g.player.wear(outfit); if (watched) { g.stealth.compromised.add(outfit); g.ui.toast('Someone saw you change. That outfit is no use now.', true); } else g.ui.toast(`Now wearing: ${OUTFITS[outfit].name}`);
    g.ui.refreshCard();
  }

  /** Works out the single best action for each key. */
  scan() {
    const g = this.game, p = g.player, out = {}; this.best = out; if (!p.alive || p.act) return out;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), score = (x, z) => { const d = Math.hypot(x - p.x, z - p.z); return d - (d > 0.3 ? ((x - p.x) * fx + (z - p.z) * fz) / d * 0.5 : 0.5); };
    const reach = (x, z) => g.level.world.clear(p.x, 1.7, p.z, x + (p.x - x) * 0.25, 1.7, z + (p.z - z) * 0.25);
    if (p.drag) {
      const c = g.level.containers.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.9);
      if (c) out.E = c.used < c.cap ? { label: `Hide body: ${c.name}`, time: 1, crime: true, done: () => { const b = p.drag; p.drag = null; b.hiddenBody = true; c.used++; g.stats.hidden++; g.audio.cloth(); } } : { label: `${c.name} is full`, blocked: true };
      out.G = { label: 'Let go', time: 0, done: () => { p.drag = null; } }; return out;
    }
    let best = 9; for (const t of this.things) { if (Math.hypot(t.x - p.x, t.z - p.z) > t.r || (t.when && !t.when()) || !reach(t.x, t.z)) continue; const s = score(t.x, t.z); if (s < best) { best = s; out.E = { ...t, label: typeof t.label === 'function' ? t.label() : t.label, blocked: t.blocked && t.blocked() }; } }
    let bd = 9; for (const n of g.npcs) {
      const d = n.dist(p); if (d > 1.7 || n.hiddenBody || n.fellInLake || !g.level.world.clear(p.x, 1.2, p.z, n.x, 1.2, n.z)) continue; const s = score(n.x, n.z);
      if (n.up) { if (s < bd) { bd = s; this.melee(n, d, out); } }
      else {
        if (n.outfit && n.role !== 'guest' && n.outfit !== p.outfit && s < best) { best = s; out.E = { label: `Take clothes: ${OUTFITS[n.outfit].name}`, time: 1.2, crime: true, done: () => { n.stripped = true; this.change(n.outfit); } }; }
        else if (n.hasGun && s < best) { best = s; out.E = { label: 'Take the Howler', time: 0.3, crime: true, done: () => { n.hasGun = false; g.weapons.give('howler'); g.audio.pick(); g.ui.toast('Howler taken. Loud.'); } }; }
        out.G = { label: 'Drag body', time: 0.3, crime: true, done: () => { p.drag = n; p.crouch = false; g.weapons.held = null; } };
      }
    }
    return out;
  }

  melee(n, d, out) {
    const g = this.game, p = g.player, behind = ((p.x - n.x) * Math.sin(n.heading) + (p.z - n.z) * Math.cos(n.heading)) / (d || 1) < 0.15; if (d > 1.45) return;
    const s = n.currentStop, rail = n.role === 'target' && n.state === 'patrol' && n.arrived && s[4].rail;
    if (rail && behind) { out.F = { label: 'Push over the balustrade', time: 0.5, quiet: true, crime: true, done: () => { if (n.up && n.dist(p) < 2.2) { n.fell('lake'); g.audio.splash(); g.stealth.noise(n.x, n.z, 7, 'tick'); } } }; return; }
    if (n.state === 'combat' && !behind) { out.F = { label: 'Not from the front', blocked: true }; return; } if (!behind) return;
    const kill = n.role === 'target';
    out.F = { label: kill ? 'Eliminate quietly' : `Subdue ${n.name}`, time: 1.1, crime: true, face: Math.atan2(n.x - p.x, n.z - p.z), hold: n, done: () => { if (!n.up || n.dist(p) > 2) return; n.fell(kill ? 'elimination' : 'subdued'); g.audio.thud(); g.stealth.noise(n.x, n.z, 4, 'thud'); } };
  }

  press(key) {
    const g = this.game, p = g.player; if (key === 'E' && p.blend) { p.blend = null; return; } const a = this.scan()[key]; if (!a || a.blocked) { if (a) g.audio.empty(); return; }
    if (!a.time) { a.done(); return; }
    const o = a.hold; p.act = { t: 0, time: a.time, crime: a.crime, label: a.label, face: a.face ?? (a.x !== undefined ? Math.atan2(a.x - p.x, a.z - p.z) : undefined), done: a.done, quiet: a.quiet, tick: o ? () => { o.pinned = g.time; } : null };
  }
}
