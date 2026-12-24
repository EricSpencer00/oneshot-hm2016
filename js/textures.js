/** textures.js — every surface is painted at load time onto a canvas. No image files. */
import * as THREE from 'three';

let seed = 7;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function canvas(size, paint) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  paint(c.getContext('2d'), size);
  return c;
}
function speckle(g, s, n, colors, a, max = 2) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = a * rnd(); g.fillStyle = colors[(rnd() * colors.length) | 0];
    const r = 0.5 + rnd() * max; g.fillRect(rnd() * s, rnd() * s, r, r);
  }
  g.globalAlpha = 1;
}
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

const paints = {
  parquet(g, s) {
    const n = 4, u = s / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
      g.fillStyle = shade('#7a4a2c', 0.7 + rnd() * 0.45);
      if ((i + j) % 2) g.fillRect(i * u, j * u + k * u / 4, u - 1, u / 4 - 1); else g.fillRect(i * u + k * u / 4, j * u, u / 4 - 1, u - 1);
    }
    speckle(g, s, 3000, ['#000', '#c98'], 0.12);
  },
  checker(g, s) {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      g.fillStyle = shade((i + j) % 2 ? '#e4dccb' : '#29495a', 0.9 + rnd() * 0.12); g.fillRect(i * s / 4, j * s / 4, s / 4 - 1.5, s / 4 - 1.5);
    }
    speckle(g, s, 1500, ['#fff', '#000'], 0.08);
  },
  paver(g, s) {
    g.fillStyle = '#4a4a52'; g.fillRect(0, 0, s, s);
    for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) {
      const w = s / 4, h = s / 8; g.fillStyle = shade('#8d8a8c', 0.75 + rnd() * 0.4); g.fillRect(i * w + (j % 2) * w / 2 + 2, j * h + 2, w - 4, h - 4);
    }
    speckle(g, s, 5000, ['#000', '#fff', '#565'], 0.16);
  },
  stone(g, s) {
    g.fillStyle = '#8e8579'; g.fillRect(0, 0, s, s);
    for (let j = 0; j < 8; j++) { let x = -rnd() * 60; while (x < s) { const w = 50 + rnd() * 70; g.fillStyle = shade('#c0b09a', 0.78 + rnd() * 0.3); g.fillRect(x + 2, j * s / 8 + 2, w - 4, s / 8 - 4); x += w; } }
    speckle(g, s, 6000, ['#000', '#fff'], 0.12);
  },
  brick(g, s) {
    g.fillStyle = '#4d3f3c'; g.fillRect(0, 0, s, s);
    for (let j = 0; j < 16; j++) for (let i = -1; i < 7; i++) { const w = s / 6, h = s / 16; g.fillStyle = shade('#8a4f43', 0.7 + rnd() * 0.45); g.fillRect(i * w + (j % 2) * w / 2 + 1.5, j * h + 1.5, w - 3, h - 3); }
    speckle(g, s, 4000, ['#000', '#fff'], 0.1);
  },
  grass(g, s) {
    g.fillStyle = '#2e4a30'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) { g.strokeStyle = shade('#4d7645', 0.5 + rnd() * 0.8); g.globalAlpha = 0.5; const x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 5 - 2.5, y - 3 - rnd() * 5); g.stroke(); }
    g.globalAlpha = 1;
  },
  leaf(g, s) {
    g.fillStyle = '#16301f'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) { g.fillStyle = shade('#3f7248', 0.45 + rnd() * 0.9); g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 6, 3, rnd() * 6.3, 0, 6.3); g.fill(); }
  },
  damask(g, s) {
    g.fillStyle = '#1f4d4f'; g.fillRect(0, 0, s, s); g.strokeStyle = '#3d7b75'; g.fillStyle = '#2d6562'; g.lineWidth = 2;
    for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) { // moth motif wallpaper
      const x = (i + (j % 2 ? 0.5 : 0)) * s / 4 + s / 8, y = j * s / 4 + s / 8;
      for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + d * 28, y - 30, x + d * 26, y - 4); g.quadraticCurveTo(x + d * 14, y + 10, x + d * 12, y + 20); g.quadraticCurveTo(x + d * 2, y + 14, x, y); g.fill(); g.stroke(); }
    }
  },
  redwall(g, s) {
    g.fillStyle = '#6a2f35'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#74363b' : '#602a31'; g.fillRect(i * s / 8, 0, s / 8, s); g.fillStyle = '#b08a52'; g.globalAlpha = 0.4; g.fillRect(i * s / 8, 0, 1.5, s); g.globalAlpha = 1; }
  },
  tile(g, s) {
    g.fillStyle = '#9aa5a2'; g.fillRect(0, 0, s, s);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { g.fillStyle = shade('#dfe6df', 0.86 + rnd() * 0.14); g.fillRect(i * s / 8 + 1.5, j * s / 8 + 1.5, s / 8 - 3, s / 8 - 3); }
  },
  plaster(g, s) { g.fillStyle = '#d9cdb8'; g.fillRect(0, 0, s, s); speckle(g, s, 6000, ['#a89a80', '#fff'], 0.16, 4); },
  wood(g, s) {
    for (let i = 0; i < 8; i++) { g.fillStyle = shade('#6b4630', 0.75 + rnd() * 0.4); g.fillRect(i * s / 8, 0, s / 8 - 2, s); }
    g.strokeStyle = '#2b1a10'; for (let i = 0; i < 90; i++) { g.globalAlpha = 0.25; const x = rnd() * s; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, s / 3, x - 6, s * 0.66, x, s); g.stroke(); } g.globalAlpha = 1;
  },
  slate(g, s) {
    g.fillStyle = '#22252d'; g.fillRect(0, 0, s, s);
    for (let j = 0; j < 12; j++) for (let i = -1; i < 9; i++) { g.fillStyle = shade('#5a5350', 0.65 + rnd() * 0.5); g.fillRect(i * s / 8 + (j % 2) * s / 16 + 1, j * s / 12 + 1, s / 8 - 2, s / 12 - 2); }
  },
  rug(g, s) {
    g.fillStyle = '#51202c'; g.fillRect(0, 0, s, s); g.strokeStyle = '#d2a556';
    for (const [m, w] of [[10, 6], [24, 2], [40, 3]]) { g.lineWidth = w; g.strokeRect(m, m, s - 2 * m, s - 2 * m); }
    g.fillStyle = '#28575a'; for (let i = 0; i < 3; i++) { g.save(); g.translate(s / 2, s / 2); g.rotate(Math.PI / 4); const r = s * (0.24 - i * 0.07); g.fillStyle = ['#28575a', '#d2a556', '#51202c'][i]; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); }
    speckle(g, s, 9000, ['#000', '#fff'], 0.1);
  },
  books(g, s) {
    g.fillStyle = '#20130d'; g.fillRect(0, 0, s, s);
    for (let j = 0; j < 4; j++) { let x = 2; while (x < s - 6) { const w = 6 + rnd() * 12, h = s / 4 * (0.6 + rnd() * 0.3); g.fillStyle = shade(['#7c2f2f', '#2e5a5c', '#b58b45', '#3b3f63', '#5a6b3e', '#cdbf9f'][(rnd() * 6) | 0], 0.6 + rnd() * 0.5); g.fillRect(x, (j + 1) * s / 4 - h - 5, w - 1, h); x += w; } g.fillStyle = '#6b4630'; g.fillRect(0, (j + 1) * s / 4 - 5, s, 5); }
  },
};

/** name -> [paint, metres per repeat, material options] */
const SURFACES = {
  parquet: ['parquet', 2.4, { roughness: 0.42 }], checker: ['checker', 2.4, { roughness: 0.3 }],
  paver: ['paver', 2.6, { roughness: 0.85 }], stone: ['stone', 3, { roughness: 0.9 }], brick: ['brick', 2, { roughness: 0.95 }],
  grass: ['grass', 3, { roughness: 1 }], leaf: ['leaf', 1.6, { roughness: 0.95 }],
  damask: ['damask', 2.6, { roughness: 0.8 }], redwall: ['redwall', 2, { roughness: 0.8 }], tile: ['tile', 1.6, { roughness: 0.35 }],
  plaster: ['plaster', 3, { roughness: 0.95 }], wood: ['wood', 1.4, { roughness: 0.6 }], slate: ['slate', 2.4, { roughness: 0.6 }],
  books: ['books', 1.6, { roughness: 0.8 }],
};

export function makeMaterials() {
  const m = {};
  for (const [k, [paint, scale, opt]] of Object.entries(SURFACES)) {
    const t = new THREE.CanvasTexture(canvas(256 * (k === 'grass' || k === 'leaf' ? 1 : 2), (g, s) => { g.save(); g.scale(s / 256, s / 256); paints[paint](g, 256); g.restore(); }));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    m[k] = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.6, ...opt });
    m[k].userData.scale = scale;
  }
  const rug = new THREE.CanvasTexture(canvas(256, paints.rug)); rug.colorSpace = THREE.SRGBColorSpace; rug.anisotropy = 8;
  m.rug = new THREE.MeshStandardMaterial({ map: rug, roughness: 1 }); m.rug.userData.fit = true;
  const flat = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  Object.assign(m, {
    brass: flat('#c99a4a', 0.3, 0.9), iron: flat('#27323a', 0.5, 0.7), trim: flat('#e8dcc4', 0.7), dark: flat('#1c2126', 0.7),
    cloth: flat('#efe8da', 0.95), velvet: flat('#7b2c3c', 0.95), teal: flat('#256a69', 0.8), steel: flat('#aeb8bb', 0.32, 0.8),
    terracotta: flat('#a8583c', 0.9), bark: flat('#4a3628', 1), soil: flat('#2a1d16', 1), paint: flat('#2f6e62', 0.6),
    frond: flat('#4f8f57', 0.8, 0, { side: THREE.DoubleSide }), petal: flat('#d9d2ff', 0.6, 0, { emissive: '#7a68ff', emissiveIntensity: 1.3, side: THREE.DoubleSide }),
    glow: new THREE.MeshStandardMaterial({ color: '#ffdca0', emissive: '#ffb45a', emissiveIntensity: 3.2 }),
    window: new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ff9c40', emissiveIntensity: 0.18, transparent: true, opacity: 0.28, roughness: 0.1, depthWrite: false }),
    glass: new THREE.MeshStandardMaterial({ color: '#a9e6d6', transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }),
  });
  return m;
}
