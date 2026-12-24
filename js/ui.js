/** ui.js — DOM panels plus one overlay canvas for attention arcs, markers and the reticle. */
import * as THREE from 'three';
import { OUTFITS, WEAPONS, ZONES } from './config.js';

const $ = (id) => document.getElementById(id);
const COL = { ok: '#8fd8c4', trespass: '#f0b455', hostile: '#ef6a5b', combat: '#ff4a4a' };

export class UI {
  constructor(game) {
    this.game = game; this.cv = $('overlay'); this.c = this.cv.getContext('2d'); this.map = $('map'); this.m = this.map.getContext('2d'); this.v = new THREE.Vector3(); this.barks = []; this.last = {}; this.hits = []; this.mark = 0;
    this.plan = this.drawPlan(); this.resize();
  }
  resize() { const r = Math.min(2, devicePixelRatio || 1); this.w = innerWidth; this.h = innerHeight; this.cv.width = this.w * r; this.cv.height = this.h * r; this.c.setTransform(r, 0, 0, r, 0, 0); }
  screen(name) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === name); $('hud').classList.toggle('on', name === null); this.cv.style.display = name === null ? '' : 'none'; const b = name && $(name).querySelector('button'); if (b) b.focus({ preventScroll: true }); }
  set(id, v) { if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } }

  toast(text, warn) { const d = document.createElement('div'); d.className = 'toast' + (warn ? ' warn' : ''); d.textContent = text; $('toasts').append(d); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => d.remove(), 4600); }
  bark(n, text) { if (n.dist(this.game.player) > 17) return; this.barks = this.barks.filter((b) => b.n !== n); this.barks.push({ n, text, t: 3.6 }); if (this.barks.length > 3) this.barks.shift(); }
  hurt(from) { this.hits.push({ x: from.x, z: from.z, t: 1.2 }); }
  hitMarker(head) { this.mark = head ? 0.35 : 0.2; }

  refreshCard() { const o = this.game.player.outfit; this.set('outfit', OUTFITS[o].name); this.set('outfitNote', OUTFITS[o].note); $('card').dataset.outfit = o; }

  update(dt) {
    const g = this.game, p = g.player, S = g.stealth, st = S.status();
    if (this.last.key !== st.key) { this.last.key = st.key; $('card').style.setProperty('--state', COL[st.key]); }
    this.refreshCard(); this.set('zone', S.zone.name); this.set('status', st.text); $('hp').style.transform = `scaleX(${Math.max(0, p.hp / 100)})`; $('light').style.transform = `scaleX(${S.light})`; this.set('lightText', p.hiddenIn ? 'Hidden' : S.light > 0.66 ? 'Bright' : S.light > 0.33 ? 'Dim' : 'Dark');
    const h = g.weapons.held; this.set('gun', h ? WEAPONS[h.id].name : 'Empty hands'); this.set('ammo', h ? (g.weapons.loading > 0 ? 'Reloading' : `${h.mag} / ${h.reserve}`) : ''); this.set('marbles', `${g.weapons.marbles}`);
    this.set('inv', [g.items.has('bloom') && 'Nightcap bloom', g.items.has('key') && 'Boat key', g.items.has('ledger') && 'Ledger'].filter(Boolean).join(' · '));
    this.set('goal', g.phase === 'hunt' ? 'Eliminate Silas Vray' : 'Leave the estate'); this.set('goal2', g.phase === 'hunt' ? (g.items.has('ledger') ? 'Ledger recovered' : "Optional: take the ledger from Vray's study") : g.stealth.level === 2 ? 'Shake off the wardens before leaving' : g.items.has('key') ? 'Front gate or rowing boat' : 'Front gate, or find the boat key');
    const a = p.act ? {} : g.interact.best; for (const k of ['E', 'F', 'G']) { const e = $('act' + k), q = k === 'E' && p.blend ? { label: 'Step away' } : a[k]; const v = q ? q.label : ''; if (this.last['a' + k] !== v) { this.last['a' + k] = v; e.hidden = !q; e.lastElementChild.textContent = v; } e.classList.toggle('off', !!(q && q.blocked)); }
    $('work').hidden = !p.act; if (p.act) { this.set('workText', p.act.label); $('workBar').style.transform = `scaleX(${Math.min(1, p.act.t / p.act.time)})`; }
    $('blood').style.opacity = Math.max(0, 0.75 - p.hurtT * 0.9, (45 - p.hp) / 80); this.overlay(dt); this.minimap();
  }

  project(x, y, z) { this.v.set(x, y, z).project(this.game.camera); return { x: (this.v.x * 0.5 + 0.5) * this.w, y: (-this.v.y * 0.5 + 0.5) * this.h, ok: this.v.z < 1 }; }

  overlay(dt) {
    const c = this.c, g = this.game, p = g.player, cx = this.w / 2, cy = this.h / 2; c.clearRect(0, 0, this.w, this.h); c.textAlign = 'center'; c.lineCap = 'round';
    // attention arcs: which way the onlooker is and how close they are to acting
    for (const n of g.npcs) {
      if (!n.up || n.att < 0.04) continue; const a = Math.atan2(n.x - p.x, n.z - p.z) - p.yaw, sa = Math.PI / 2 - a + 0, R = Math.min(170, this.h * 0.2), hot = n.state === 'combat' || n.att >= 1, w = 0.1 + n.att * 0.2, col = hot ? COL.combat : n.att > 0.55 ? COL.trespass : '#f6ead2';
      c.strokeStyle = 'rgba(12,12,24,.55)'; c.lineWidth = 9; c.beginPath(); c.arc(cx, cy, R, sa - 0.3, sa + 0.3); c.stroke(); c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, R, sa - w, sa + w); c.stroke();
    }
    this.hits = this.hits.filter((h) => (h.t -= dt) > 0); for (const h of this.hits) { const sa = Math.PI / 2 - (Math.atan2(h.x - p.x, h.z - p.z) - p.yaw); c.strokeStyle = `rgba(255,70,60,${h.t})`; c.lineWidth = 14; c.beginPath(); c.arc(cx, cy, this.h * 0.27, sa - 0.22, sa + 0.22); c.stroke(); }
    // people: enforcer marks, states, target
    for (const n of g.npcs) {
      if (!n.up) continue; const d = n.dist(p), foe = n.enforce.includes(p.outfit), T = n.role === 'target', busy = ['combat', 'search', 'investigate', 'escort', 'body', 'report'].includes(n.state); if (d > (T || g.hush ? 60 : 20) || !(T || foe || busy)) continue; const vis = g.hush || T || g.level.world.clear(g.camera.position.x, g.camera.position.y, g.camera.position.z, n.x, 1.8, n.z); if (!vis) continue;
      const q = this.project(n.x, 2.12, n.z); if (!q.ok) continue; c.globalAlpha = Math.max(0.45, 1 - d / 60);
      if (T) this.moth(c, q.x, q.y - 6, 9, '#ffc263'); else if (busy) { c.font = '700 22px Alegreya Sans, Trebuchet MS, sans-serif'; c.fillStyle = n.state === 'combat' ? COL.combat : COL.trespass; c.strokeStyle = 'rgba(10,10,20,.8)'; c.lineWidth = 4; const s = n.state === 'combat' ? '!' : '?'; c.strokeText(s, q.x, q.y); c.fillText(s, q.x, q.y); }
      else { c.strokeStyle = '#fff5df'; c.fillStyle = '#fff5df'; c.lineWidth = 2; c.beginPath(); c.ellipse(q.x, q.y - 4, 8, 4.6, 0, 0, 6.3); c.stroke(); c.beginPath(); c.arc(q.x, q.y - 4, 2.4, 0, 6.3); c.fill(); }
      c.globalAlpha = 1;
    }
    if (g.hush) for (const t of g.interact.things) { if (t.id === 'blend' || (t.when && !t.when())) continue; const q = this.project(t.x, 1.2, t.z), d = Math.hypot(t.x - p.x, t.z - p.z); if (q.ok && d < 30) { c.globalAlpha = 1 - d / 34; c.save(); c.translate(q.x, q.y); c.rotate(Math.PI / 4); c.strokeStyle = COL.ok; c.lineWidth = 2; c.strokeRect(-5, -5, 10, 10); c.restore(); c.globalAlpha = 1; } }
    // speech
    c.font = '600 17px Alegreya Sans, Trebuchet MS, sans-serif'; this.barks = this.barks.filter((b) => (b.t -= dt) > 0 && b.n.up); let y = this.h - 150; for (const b of [...this.barks].reverse()) { c.globalAlpha = Math.min(1, b.t); const nm = b.n.role === 'guest' ? 'Guest' : b.n.name, text = `${nm}: ${b.text}`; c.strokeStyle = 'rgba(10,10,22,.85)'; c.lineWidth = 5; c.strokeText(text, cx, y); c.fillStyle = b.n.role === 'warden' ? '#c9d4ff' : '#fff1d6'; c.fillText(text, cx, y); y -= 25; } c.globalAlpha = 1;
    // reticle
    this.mark = Math.max(0, this.mark - dt); if (g.weapons.held && p.alive) { const r = g.input.aim ? 7 : 13; c.strokeStyle = g.weapons.loading > 0 ? 'rgba(255,255,255,.35)' : '#fff5df'; c.lineWidth = 2; for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.094; c.beginPath(); c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.lineTo(cx + Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7)); c.stroke(); } if (this.mark) { c.strokeStyle = COL.combat; c.beginPath(); c.arc(cx, cy, 11, 0, 6.3); c.stroke(); } } else { c.fillStyle = 'rgba(255,245,223,.7)'; c.beginPath(); c.arc(cx, cy, 1.8, 0, 6.3); c.fill(); }
  }
  moth(c, x, y, s, col) { c.fillStyle = col; c.strokeStyle = 'rgba(12,10,20,.8)'; c.lineWidth = 2; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + d * s * 1.5, y - s * 1.5, x + d * s * 1.5, y - s * 0.1); c.quadraticCurveTo(x + d * s * 0.8, y + s * 0.3, x + d * s * 0.7, y + s); c.quadraticCurveTo(x, y + s * 0.6, x, y); c.stroke(); c.fill(); } }

  /** The plan is painted once from the same colliders the game uses, so it cannot drift from the level. */
  drawPlan() {
    const S = 8, cv = document.createElement('canvas'); cv.width = 74 * S; cv.height = 68 * S; const c = cv.getContext('2d'), R = (x0, z0, x1, z1, f) => { c.fillStyle = f; c.fillRect((x0 + 37) * S, (z0 + 35) * S, (x1 - x0) * S, (z1 - z0) * S); };
    R(-37, -35, 37, 33, '#10283a'); R(-36, -18, 36, 32, '#1f3630'); R(-36, -34, -12, -18, '#26392f'); for (const z of [...ZONES].reverse()) if (!['front', 'east', 'yard', 'shore'].includes(z.id)) R(...z.r, z.id === 'glass' ? '#2c5a50' : '#4a3d4c'); R(-3, 6, 3, 32, '#56535c'); R(-12, -30.2, -6, -27.8, '#6b5140');
    for (const f of this.game.level.world.foliage) { c.fillStyle = '#3f7a4d'; c.beginPath(); c.arc((f.x + 37) * S, (f.z + 35) * S, f.r * S, 0, 6.3); c.fill(); }
    for (const b of this.game.level.world.boxes) if (b.move && b.y1 > 0.5) R(b.x0, b.z0, b.x1, b.z1, b.y1 > 2 ? '#e0d3b8' : '#8d8578'); this.S = S; return cv;
  }
  minimap() {
    const c = this.m, g = this.game, p = g.player, W = this.map.width, k = 0.78 * (W / 200), S = this.S; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#10283a'; c.fillRect(0, 0, W, W); c.translate(W / 2, W / 2); c.rotate(p.yaw); c.scale(k, k); c.translate(-(p.x + 37) * S, -(p.z + 35) * S); c.drawImage(this.plan, 0, 0);
    const dot = (x, z, r, f) => { c.fillStyle = f; c.beginPath(); c.arc((x + 37) * S, (z + 35) * S, r, 0, 6.3); c.fill(); };
    if (g.stealth.level && g.stealth.last) { c.strokeStyle = COL.trespass; c.lineWidth = 3; c.setLineDash([8, 6]); c.beginPath(); c.arc((g.stealth.last.x + 37) * S, (g.stealth.last.z + 35) * S, 10 * S, 0, 6.3); c.stroke(); c.setLineDash([]); }
    for (const n of g.npcs) { if (n.hiddenBody || n.fellInLake) continue; const T = n.role === 'target'; if (!T && n.dist(p) > 24) continue; if (!n.up) { dot(n.x, n.z, 5, '#8a8590'); continue; } if (n.role === 'warden') { c.fillStyle = 'rgba(190,205,255,.2)'; c.beginPath(); c.moveTo((n.x + 37) * S, (n.z + 35) * S); c.arc((n.x + 37) * S, (n.z + 35) * S, 6 * S, Math.PI / 2 - n.heading - 0.6, Math.PI / 2 - n.heading + 0.6); c.fill(); } dot(n.x, n.z, T ? 9 : 6, T ? '#ffc263' : n.state === 'combat' ? COL.combat : n.role === 'warden' ? '#a9bbff' : '#d9d0c0'); }
    if (g.phase === 'escape') { dot(0, 31, 9, COL.ok); if (g.items.has('key')) dot(-7, -29, 9, COL.ok); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.translate(W / 2, W / 2); c.fillStyle = '#fff5df'; c.beginPath(); c.moveTo(0, -W * 0.05); c.lineTo(W * 0.033, W * 0.036); c.lineTo(0, W * 0.018); c.lineTo(-W * 0.033, W * 0.036); c.fill();
  }

  result(won, how) {
    const g = this.game, s = g.stats, r = g.rating(); $('endTitle').textContent = won ? r.name : 'The light found you'; $('endLine').textContent = won ? `${r.line} You left by ${how}.` : 'Wren did not leave Lanternmere.';
    const t = Math.floor(g.time), rows = [['Time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`], ['Vray', g.cause || 'Still breathing'], ['Ledger', g.items.has('ledger') ? 'Recovered' : 'Left behind'], ['Alarms raised', s.alarms], ['Bodies found', s.bodiesFound], ['Others harmed', `${s.killed} killed, ${s.subdued} subdued`], ['Outfits worn', s.disguises.size], ['Shots fired', s.shots]];
    $('endStats').replaceChildren(...rows.flatMap(([a, b]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; return [x, y]; })); $('end').classList.toggle('lost', !won); this.screen('end');
  }
  reset() { this.barks = []; this.hits = []; $('toasts').replaceChildren(); this.refreshCard(); }
}
