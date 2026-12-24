/** main.js — owns the mission state machine, the loop, input and rendering. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Level } from './level.js';
import { Player } from './player.js';
import { spawnCast } from './npc.js';
import { Stealth } from './stealth.js';
import { Weapons, Effects } from './weapons.js';
import { Interact } from './interact.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';

const FLOW = { menu: ['playing'], playing: ['paused', 'ended'], paused: ['playing', 'menu'], ended: ['playing'] };
const CAUSES = { shot: 'Shot', poison: 'Poisoned tea', chandelier: 'Crushed by the chandelier', lake: 'Fell into the lake', elimination: 'Eliminated by hand' };

const Grade = {
  uniforms: { tDiffuse: { value: null }, hush: { value: 0 }, hurt: { value: 0 }, t: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float hush,hurt,t; varying vec2 u;
    void main(){ vec3 c=texture2D(tDiffuse,u).rgb; vec2 q=u-.5; float v=smoothstep(.95,.25,length(q*vec2(1.05,1.)));
    float l=dot(c,vec3(.25,.65,.1)); c=mix(vec3(l),c,1.42); c=pow(max(c,0.),vec3(1.14)); c=mix(c,vec3(l)*vec3(.55,.75,1.1),hush*.78); c*=mix(.5-hush*.2,1.,v); c+=vec3(.25,0.,0.)*hurt*(1.-v);
    c+=(fract(sin(dot(u*900.+t,vec2(12.99,78.23)))*43758.5)-.5)*.003; gl_FragColor=vec4(max(c,0.),1.); }`,
};

class Game {
  constructor() {
    this.state = 'menu'; this.time = 0; this.phase = 'hunt'; this.hush = false; this.input = {};
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.9;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(60, 1, 0.08, 400); this.camera.rotation.order = 'YXZ';
    this.audio = new Audio(); this.level = new Level(this.scene); this.effects = new Effects(this); this.buildEnv();
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.55, 1.1); this.composer.addPass(this.bloom); this.composer.addPass(this.grade = new ShaderPass(Grade)); this.composer.addPass(new OutputPass());
    this.quality = localStorage.getItem('moth-quality') || 'high'; this.sens = +(localStorage.getItem('moth-sens') || 1);
    this.setup(); this.ui = new UI(this); this.ui.reset(); this.bind(); this.applyQuality(); this.ui.screen('menu'); document.body.classList.add('ready');
    this.clock = performance.now(); this.manual = new URLSearchParams(location.search).has('manual'); if (!this.manual) requestAnimationFrame((t) => this.frame(t));
  }

  buildEnv() { // soft reflections from a tiny room of warm and cool panels
    const s = new THREE.Scene(); s.background = new THREE.Color('#0d1226'); const add = (c, i, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    add('#ffb866', 4, 6, 2, 0, 3, 2); add('#ffb866', 3, -6, 1, 3, 2, 2); add('#8fa8ff', 2.5, 0, 8, -3, 6, 6); add('#2a2030', 1, 0, -6, 0, 20, 20);
    const g = new THREE.PMREMGenerator(this.renderer); this.scene.environment = g.fromScene(s, 0.035).texture; this.scene.environmentIntensity = 0.35; g.dispose();
  }

  /** Fresh mission state. The level geometry is kept. */
  setup() {
    if (this.player) { this.player.body.dispose(); for (const n of this.npcs) n.body.dispose(); this.effects.reset(); this.level.reset(); }
    this.time = 0; this.phase = 'hunt'; this.cause = null; this.teaPoisoned = false; this.items = new Set(); this.hush = false; this.hushK = 0; this.scanT = 0;
    this.stats = { alarms: 0, bodiesFound: 0, killed: 0, subdued: 0, shots: 0, hidden: 0, disguises: new Set(['guest']) };
    if (this.weapons) this.weapons.reset(); else this.weapons = new Weapons(this);
    this.player = new Player(this); this.stealth = new Stealth(this); this.npcs = spawnCast(this); this.target = this.npcs.find((n) => n.role === 'target'); this.interact = new Interact(this); this.audio.tension(0);
  }

  go(state) { if (!FLOW[this.state].includes(state)) return false; this.state = state; return true; }
  play() { if (this.state === 'ended' || (this.state === 'menu' && this.dirty)) { this.setup(); this.ui.reset(); } if (!this.go('playing')) return; this.dirty = true; this.audio.start(); this.ui.screen(null); this.input = {}; this.lock(); }
  pause() { if (this.go('paused')) { this.input = {}; this.hush = false; this.audio.pause(true); this.ui.screen('pause'); document.exitPointerLock?.(); } }
  resume() { if (this.state === 'paused') this.play(); }
  toMenu() { if (this.go('menu')) this.ui.screen('menu'); }
  lock() { try { const p = this.renderer.domElement.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* drag to look still works */ } }
  finish(won, how) { if (!this.go('ended')) return; this.audio.tension(0); won ? this.audio.success() : this.audio.fail(); setTimeout(() => { document.exitPointerLock?.(); this.ui.result(won, how); }, this.manual ? 0 : won ? 700 : 1700); }
  win(how) { if (this.stealth.level === 2) { this.ui.toast('Not with wardens on your heels.', true); return; } this.finish(true, how); }
  lose() { this.finish(false); }

  rating() {
    const s = this.stats; if (!s.killed && !s.alarms && !s.bodiesFound && !s.subdued && ['poison', 'chandelier', 'lake'].includes(this.causeKey)) return { name: 'Moonless', line: 'An accident, and nobody will ever say otherwise.' };
    if (!s.killed && !s.alarms && !s.bodiesFound) return { name: 'Unlit', line: 'No alarm, no witness, no trace.' }; if (!s.killed && s.alarms < 2) return { name: 'Quiet wings', line: 'They know someone came. They cannot say who.' };
    return s.killed < 3 ? { name: 'Singed', line: 'Too close to the lamp, but out.' } : { name: 'Open flame', line: 'The whole valley heard it.' };
  }

  onDown(n, cause) {
    if (n.role === 'target') { this.cause = CAUSES[cause]; this.causeKey = cause; this.phase = 'escape'; this.ui.toast('Silas Vray is dead. Leave the estate.'); this.audio.success(); } else if (n.dead) this.stats.killed++; else this.stats.subdued++;
    if (n.role !== 'target' && n.dead && !n.accident) this.player.crimeT = Math.max(this.player.crimeT, 0.6);
  }
  onTargetStop() { this.ui.flash = 1; }

  /** Advances the simulation by dt. Rendering is separate, so tests can run it quickly. */
  step(dt) {
    this.time += dt; const p = this.player; this.level.updateDoors(dt, [p, ...this.npcs.filter((n) => n.up)]); this.weapons.update(dt); p.update(dt, this.input); if (this.input.fire && !this.input.fired) { this.input.fired = true; this.weapons.fire(); }
    for (const n of this.npcs) { if (n.pinned > this.time - 0.1) { n.speed = 0; n.body.animate(dt, { speed: 0 }); continue; } n.update(dt); }
    this.stealth.update(dt); this.effects.update(dt);
    if (this.level.update(dt, this.time, p)) { this.audio.crash(); p.shake = 1.5; this.effects.puff({ x: 0, y: 0.5, z: 0 }, '#ffe2b0', 40); for (const n of this.npcs) if (n.up && Math.hypot(n.x, n.z) < 1.9) n.fell('chandelier'); if (Math.hypot(p.x, p.z) < 1.8) p.hurt(80, { x: 0, z: 0 }); this.stealth.noise(0, 0, 30, 'crash'); }
    this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 0.08; this.interact.scan(); }
    const hk = this.hush && p.speed < 3.2; this.hushK += ((hk ? 1 : 0) - this.hushK) * Math.min(1, dt * 7); for (const n of this.npcs) n.body.setHush(hk && !n.hiddenBody, n.role === 'target' ? '#ffb02e' : !n.up ? '#8a8590' : n.enforce.includes(p.outfit) ? '#ffffff' : n.role === 'warden' ? '#7f9bff' : '#7fd8c4');
  }

  frame(t) {
    requestAnimationFrame((q) => this.frame(q)); const dt = Math.min(0.05, (t - this.clock) / 1000 || 0); this.clock = t;
    if (this.state === 'playing' || this.state === 'ended') { this.step(dt); this.audio.update(); if (this.state === 'playing') this.ui.update(dt); } else if (this.state === 'menu') this.menuShot(t / 1000, dt); else return;
    this.render(dt);
  }
  menuShot(t, dt) { const a = Math.sin(t * 0.05) * 0.35; this.camera.position.set(Math.sin(a) * 14 - 1, 2.3, 30); this.camera.lookAt(-7, 3.4, 4); this.level.update(dt, t, { x: 0, z: 14 }); for (const n of this.npcs) { n.body.place(n.x, n.z, n.heading); n.body.animate(dt, { speed: 0, drink: n.role === 'guest' }); } this.player.body.place(1.6, 24.6, 2.9); this.player.body.animate(dt, { speed: 0 }); }
  render() { const u = this.grade.uniforms; u.hush.value = this.state === 'playing' ? this.hushK : 0; u.hurt.value = Math.max(0, 1 - this.player.hurtT); u.t.value = this.time % 10; this.level.skyMesh.position.copy(this.camera.position); this.quality === 'low' ? this.renderer.render(this.scene, this.camera) : this.composer.render(); }

  applyQuality() {
    const q = this.quality, low = q === 'low', r = Math.min(devicePixelRatio || 1, low ? 1 : q === 'medium' ? 1.25 : 2); this.renderer.setPixelRatio(r); this.composer.setPixelRatio(r); this.renderer.setSize(innerWidth, innerHeight, false); this.composer.setSize(innerWidth, innerHeight);
    const size = low ? 1024 : 2048, m = this.level.moon.shadow; if (m.mapSize.x !== size) { m.mapSize.set(size, size); m.map?.dispose(); m.map = null; } this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.ui.resize(); localStorage.setItem('moth-quality', q);
  }

  bind() {
    const I = () => this.input, on = (id, f) => document.getElementById(id).addEventListener('click', () => { this.audio.click(); f(); }), keys = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
    on('start', () => this.play()); on('resume', () => this.resume()); on('again', () => this.play()); on('restart', () => { this.state = 'ended'; this.audio.pause(false); this.play(); }); on('quit', () => this.toMenu());
    const q = document.getElementById('quality'), s = document.getElementById('sens'); q.value = this.quality; s.value = this.sens; q.onchange = () => { this.quality = q.value; this.applyQuality(); this.render(); }; s.oninput = () => { this.sens = +s.value; localStorage.setItem('moth-sens', s.value); };
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyM') { this.audio.mute(); return; } if (this.state !== 'playing') return; if (keys[e.code]) { I()[keys[e.code]] = true; if (e.code.startsWith('Arrow')) e.preventDefault(); return; }
      if (e.code === 'Tab' || e.code === 'KeyV') { e.preventDefault(); this.hush = true; return; } if (e.repeat) return; const p = this.player;
      switch (e.code) {
        case 'KeyC': if (!p.drag) p.crouch = !p.crouch; break; case 'KeyE': this.interact.press('E'); break; case 'KeyF': this.interact.press('F'); break; case 'KeyG': this.interact.press('G'); break;
        case 'KeyQ': this.weapons.throwMarble(); break; case 'KeyR': this.weapons.reload(); break; case 'Digit1': this.weapons.hold('whisper'); break; case 'Digit2': this.weapons.hold('howler'); break; case 'KeyH': this.weapons.hold(null); break; case 'KeyP': case 'Escape': this.pause(); break;
      }
    });
    addEventListener('keyup', (e) => { if (keys[e.code]) I()[keys[e.code]] = false; if (e.code === 'Tab' || e.code === 'KeyV') this.hush = false; });
    const cv = this.renderer.domElement; let drag = false; cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('mousedown', (e) => { if (this.state !== 'playing') return; if (!document.pointerLockElement) { this.lock(); drag = true; } if (e.button === 2) I().aim = true; if (e.button === 0) { I().fire = true; I().fired = false; } });
    addEventListener('mouseup', (e) => { drag = false; if (e.button === 2) I().aim = false; if (e.button === 0) I().fire = false; });
    addEventListener('mousemove', (e) => { if (this.state !== 'playing' || (!document.pointerLockElement && !drag)) return; const k = 0.0022 * this.sens * (I().aim ? 0.6 : 1), p = this.player; p.yaw -= e.movementX * k; p.pitch = Math.max(-1.15, Math.min(0.95, p.pitch - e.movementY * k)); });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.state === 'playing') this.pause(); }); addEventListener('blur', () => { if (this.state === 'playing' && !this.manual) this.pause(); }); addEventListener('resize', () => { this.applyQuality(); });
  }
}

try { window.game = new Game(); } catch (e) { console.error(e); document.getElementById('fault').hidden = false; document.getElementById('faultText').textContent = 'The game could not start. It needs a browser with WebGL 2.'; }
