/**
 * Plays the mission's mechanics headlessly by stepping the simulation (no rendering, so it is quick).
 * Usage: python3 -m http.server 8123 &  then  node tests/scenarios.js [name-filter]
 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://localhost:8123/index.html?manual';

// Runs in the page before each scenario.
const helpers = () => {
  const g = window.game;
  window.T = {
    run(s, until) { for (let i = 0; i < s * 30; i++) { g.step(1 / 30); if (until && until()) return i / 30; } return until ? -1 : s; },
    at(x, z, yaw = 0) { Object.assign(g.player, { x, z, vx: 0, vz: 0, yaw }); },
    npc: (id) => g.npcs.find((n) => n.id === id),
    only(...ids) { for (const n of g.npcs) if (!ids.includes(n.id)) { n.x = 34; n.z = 30; n.up = false; n.hiddenBody = true; } },
    put(n, x, z, h) { Object.assign(n, { x, z, heading: h, path: null, arrived: true, wait: 99 }); n.def = { ...n.def, stops: [[x, z, 99, h, {}]] }; n.stop = 0; },
    ok(c, m) { if (!c) throw new Error(m); },
  };
};

const S = {
  'cast completes its rounds': () => { const seen = {}; for (const n of game.npcs) seen[n.id] = new Set(); T.at(-17.6, 28.4); game.player.crouch = true; T.run(330, () => { for (const n of game.npcs) if (n.arrived) seen[n.id].add(n.stop); }); const bad = game.npcs.filter((n) => n.def.stops && seen[n.id].size < n.def.stops.length).map((n) => `${n.id} ${seen[n.id].size}/${n.def.stops.length} at ${n.x.toFixed(1)},${n.z.toFixed(1)}`); T.ok(!bad.length, bad.join('; ')); T.ok(game.stealth.level === 0, 'alarm with nobody seen'); },
  'guest is ignored in public rooms': () => { T.at(3, 3); T.run(20); T.ok(game.stealth.level === 0 && game.npcs.every((n) => n.att < 0.1), 'drew attention'); },
  'trespass is escorted, leaving ends it': () => { T.only('front', 'vray'); const w = T.npc('front'); T.put(w, 24, 14, Math.PI / 2); T.at(29.5, 14); T.ok(T.run(8, () => w.state === 'escort') >= 0, 'no escort: ' + w.state); T.at(15, 14); T.run(1); T.ok(w.state === 'patrol', 'still ' + w.state); },
  'overstaying turns hostile and radios in': () => { T.only('front', 'vray'); const w = T.npc('front'); T.put(w, 24, 14, Math.PI / 2); T.at(29.5, 14); T.run(8, () => w.state === 'escort'); game.player.hp = 1e6; T.ok(T.run(14, () => w.state === 'combat') >= 0, w.state); T.ok(T.run(5, () => game.stealth.level === 2) >= 0, 'no radio'); T.ok(game.stealth.compromised.has('guest'), 'outfit not known'); T.ok(T.npc('vray').state === 'refuge', 'target did not flee'); },
  'escape, search and calm': () => { T.only('front', 'gate', 'vray'); const w = T.npc('front'); T.put(w, 0, 12, 0); T.at(0, 24); game.stealth.raise({ x: 0, z: 24 }, null); T.at(-34, 27); game.player.crouch = true; T.ok(T.run(20, () => game.stealth.level === 1) >= 0, 'never lost sight'); T.ok(T.run(70, () => game.stealth.level === 0) >= 0, 'search never ends'); T.ok(w.state === 'patrol', w.state); },
  'warden fire is lethal in the open': () => { T.only('front', 'gate', 'vray'); T.put(T.npc('front'), 0, 12, 0); T.at(3.2, 21); game.player.outfit = 'guest'; game.stealth.raise({ x: 3, z: 21 }, null); T.ok(T.run(45, () => !game.player.alive) > 1, 'survived, hp ' + game.player.hp); T.ok(game.state === 'ended', game.state); },
  'warden disguise fools wardens, not captains': () => { T.only('yard', 'corr', 'vray'); game.player.wear('warden'); T.put(T.npc('yard'), -12, -11, 0); T.put(T.npc('corr'), 30, 28, 0); T.at(-14, -14.4 + 6 - 1.6, 0); T.at(-12, -10); T.run(5); T.ok(T.npc('yard').att === 0, 'plain warden suspicious'); const c = T.npc('corr'); T.put(c, 0, -7.5, Math.PI / 2); T.at(4, -7.5); T.ok(T.run(9, () => c.state === 'combat') >= 0, 'captain fooled, att ' + c.att); },
  'subdue, take clothes, drag, hide': () => { const b = T.npc('break'); T.only('break', 'vray'); T.put(b, -23.6, -8.2, 0); T.at(-23.6, -9.3, Math.PI); T.run(0.3); game.interact.press('F'); T.run(1.6); T.ok(!b.up && !b.dead, 'not subdued'); game.interact.press('E'); T.run(1.6); T.ok(game.player.outfit === 'steward', game.player.outfit); game.interact.press('G'); T.run(0.6); T.ok(game.player.drag === b, 'not dragging'); T.at(-23.2, -9.4, 0); T.run(0.2); game.interact.press('E'); T.run(1.4); T.ok(b.hiddenBody, 'not hidden'); T.ok(game.stealth.level === 0, 'alarm'); },
  'cannot subdue from the front': () => { const b = T.npc('hedge'); T.only('hedge', 'vray'); T.put(b, 29, 9.6, 0); T.at(29, 10.7, 0); T.run(0.2); T.ok(!game.interact.scan().F, 'offered F'); },
  'found body wakes and exposes the outfit': () => { T.only('yard', 'break', 'vray'); const b = T.npc('break'), w = T.npc('yard'); T.put(b, -28, 0, 0); b.fell('subdued'); b.stripped = true; T.at(-34, 27); game.player.crouch = true; T.put(w, -28, 6, Math.PI); T.ok(T.run(12, () => b.up) >= 0, 'not woken, ' + w.state); T.ok(game.stealth.compromised.has('steward'), 'outfit not exposed'); T.ok(game.stealth.level === 1, 'no search'); T.ok(game.stats.bodiesFound === 1, 'count'); },
  'marble lures a guard': () => { T.only('yard', 'vray'); const w = T.npc('yard'); T.put(w, -28, 0, 0); T.at(-34, 27); game.effects.marble({ x: -24, y: 1.5, z: -4 }, { x: 0, y: 0, z: 0, length: () => 0 }); T.ok(T.run(3, () => w.state === 'investigate') >= 0, w.state); T.ok(T.run(20, () => w.state === 'patrol') >= 0, 'never returns'); },
  'breaker darkens the house until repaired': () => { T.only('yard', 'vray'); T.put(T.npc('yard'), -28, -14, -Math.PI / 2); T.at(14, 0); const a = game.level.exposure(14, 0); T.at(-21, -9, -Math.PI / 2); game.player.outfit = 'gardener'; game.interact.press('E'); T.run(1); T.ok(!game.level.power, 'still on'); const b = game.level.exposure(14, 0); T.ok(b < a * 0.5, `${a} -> ${b}`); T.at(-34, 27); T.ok(T.run(30, () => game.level.power) >= 0, 'not repaired'); },
  'ferns hide a crouching player': () => { T.only('front', 'vray'); const w = T.npc('front'); T.put(w, 34.3, 20, Math.PI); T.at(34, 13); game.player.crouch = true; T.run(6); T.ok(w.att < 0.05, 'seen ' + w.att); game.player.crouch = false; T.run(1.5); T.ok(w.att > 0.05, 'invisible while standing'); },
  'walls block sight and doors open': () => { const W = game.level.world; T.ok(!W.clear(0, 1.6, -4, 0, 1.6, -8), 'saw through closed door'); T.only('vray'); T.at(0, -5); T.run(1); T.ok(W.clear(0, 1.6, -4, 0, 1.6, -8), 'door stayed shut'); T.ok(!W.clear(-9, 1.6, -4, -7, 1.6, -4), 'saw through wall'); },
  'poisoned tea': () => { T.at(13.7, -15.6); T.only('vray', 'okoro'); T.run(0.2); game.interact.press('E'); T.run(1.4); T.ok(game.items.has('bloom'), 'no bloom'); T.at(-7.3, -14.2, Math.PI); game.interact.press('E'); T.run(2); T.ok(game.teaPoisoned, 'not poisoned'); T.at(-34, 27); T.ok(T.run(160, () => !game.target.up) >= 0, 'alive'); T.ok(game.causeKey === 'poison' && game.phase === 'escape', game.causeKey); T.at(0, 30.5, Math.PI); T.run(0.2); game.interact.press('E'); T.run(1.5); T.ok(game.state === 'ended', game.state); T.ok(game.rating().name === 'Moonless', game.rating().name); },
  'chandelier': () => { T.at(-6.7, 5.4, Math.PI / 2); T.only('vray', 'okoro'); T.run(0.2); game.interact.press('E'); T.run(3); T.ok(game.causeKey === 'chandelier', 'cause ' + game.causeKey); },
  'lake': () => { const v = game.target; T.only('vray', 'okoro'); v.stop = 3; v.arrived = false; v.x = -3; v.z = -20; T.npc('okoro').x = -1; T.npc('okoro').z = -16; T.at(-34, 27); T.run(7); T.ok(v.arrived, 'not at rail'); T.at(-3, -22, 0); T.run(0.1); game.interact.press('F'); T.run(1); T.ok(game.causeKey === 'lake', 'cause ' + game.causeKey); },
  'shooting from the camera hits the target': () => { T.only('vray'); T.at(0, 5, 0); T.put(game.target, 0, -2, Math.PI); game.weapons.hold('whisper'); game.input.aim = true; T.run(1.2); const c = game.camera.position, v = game.target; game.player.yaw = Math.atan2(c.x - v.x, c.z - v.z); game.player.pitch = Math.atan2(1.63 - c.y, Math.hypot(c.x - v.x, c.z - v.z)); T.run(0.1); for (let i = 0; i < 4 && v.up; i++) { game.input.fire = true; game.input.fired = false; T.run(0.4); } T.ok(!v.up && game.causeKey === 'shot', 'missed'); },
  'boat needs its key': () => { game.target.fell('elimination'); T.only('vray'); T.at(-7, -29, 0); T.run(0.2); game.interact.press('E'); T.run(1); T.ok(game.state === 'playing', 'left without key'); T.at(-18.8, -14.6, Math.PI / 2); game.interact.press('E'); T.run(0.6); T.ok(game.items.has('key'), 'no key'); T.at(-7, -29, -Math.PI / 2); game.interact.press('E'); T.run(1); T.ok(game.state === 'ended', game.state); },
  'every interaction spot is reachable': () => { const nav = game.level.nav, bad = []; const spots = [...game.interact.things, ...game.level.containers.map((c) => ({ ...c, r: 1.9 }))]; for (const t of spots) { const p = nav.path(0, 27, t.x, t.z), e = p && p.at(-1); if (!e || Math.hypot(e.x - t.x, e.z - t.z) > t.r - 0.1) bad.push(t.id + ' ' + (t.name || '')); } T.ok(!bad.length, bad.join(', ')); },
  'restart leaks nothing': () => { const n = game.scene.children.length; for (let i = 0; i < 3; i++) { game.state = 'ended'; game.play(); T.run(0.5); } T.ok(game.scene.children.length === n, `${n} -> ${game.scene.children.length}`); T.ok(game.items.size === 0 && game.stealth.level === 0, 'state carried over'); },
};

(async () => {
  const names = Object.keys(S).filter((n) => n.includes(process.argv[2] || '')), browser = await chromium.launch(); let failed = 0;
  const worker = async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } }); const errors = []; page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
    await page.goto(URL); await page.waitForFunction('window.game', { timeout: 40000 });
    while (names.length) {
      const name = names.shift(), t = Date.now(); let err = null;
      try { await page.evaluate(helpers); await page.evaluate(`game.state='ended'; game.play(); (${S[name]})()`); } catch (e) { err = e.message.split('\n').slice(0, 3).join(' '); }
      if (errors.length) err = (err || '') + errors.splice(0).join(); if (err) failed++; console.log(`${err ? 'FAIL' : 'pass'}  ${name} (${Date.now() - t} ms)${err ? '\n      ' + err : ''}`);
    }
  };
  await Promise.all([worker(), worker(), worker()]); await browser.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
})();
