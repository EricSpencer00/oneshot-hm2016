/** Drives the real page with keyboard and mouse: menu, movement, crouch, pause, resume, restart, end screen. */
const { chromium } = require('playwright');
const URL = (process.env.URL || 'http://localhost:8123/index.html').replace('?manual', ''), out = process.env.SHOTS;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 640, height: 360 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const ok = (c, m) => { console.log(`${c ? 'pass' : 'FAIL'}  ${m}`); if (!c) process.exitCode = 1; }, ev = (f) => p.evaluate(f), wait = (f) => p.waitForFunction(f, null, { timeout: 15000 }).then(() => true, () => false);
  await p.addInitScript(() => localStorage.setItem('moth-quality', 'low')); await p.goto(URL); await p.waitForFunction('window.game', null, { timeout: 30000 });
  await p.click('#start'); ok(await wait("game.state==='playing'"), 'start button begins the mission');
  await p.keyboard.down('KeyW'); ok(await wait('game.player.z < 26'), 'W walks toward the house'); await p.keyboard.up('KeyW');
  await p.keyboard.press('KeyC'); ok(await wait('game.player.crouch'), 'C crouches'); await p.keyboard.press('KeyC');
  const y = await ev('game.player.yaw'); /* headless pointer lock cancels each synthetic move with a recentring one, so send the event itself */ await ev("document.getElementById('view').dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 100 }))"); ok(await ev(`game.player.yaw < ${y}`), 'mouse turns the camera');
  await p.keyboard.press('Digit1'); ok(await wait("game.weapons.held?.id === 'whisper'"), '1 draws the Whisper'); await p.keyboard.press('KeyH');
  await p.keyboard.press('KeyP'); ok(await wait("game.state==='paused'"), 'P pauses'); const t = await ev('game.time'); await p.waitForTimeout(400); ok(await ev(`game.time === ${t}`), 'time stops while paused'); if (out) await p.screenshot({ path: `${out}/pause.png` });
  await p.click('#resume'); ok(await wait("game.state==='playing'"), 'resume');
  await p.keyboard.press('KeyP'); await p.click('#quit'); ok(await wait("game.state==='menu'"), 'leave to title'); await p.click('#start'); ok(await wait("game.state==='playing' && game.time < 5"), 'a new night starts fresh');
  await ev("game.target.fell('poison'); game.win('the lake')"); ok(await wait("document.getElementById('end').classList.contains('on')"), 'end screen'); if (out) await p.screenshot({ path: `${out}/end.png` });
  await p.click('#again'); ok(await wait("game.state==='playing' && game.target.up"), 'play again');
  console.log('draw calls', await ev('game.renderer.info.render.calls'), 'triangles', await ev('game.renderer.info.render.triangles')); ok(!errs.length, 'no console errors ' + errs.join('; ')); await b.close();
})();
