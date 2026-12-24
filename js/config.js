/**
 * config.js — all tunable data for the mission: outfits, zones, cast, balance.
 * Coordinates are metres. +x is east, +z is south (toward the front gate).
 */

export const TITLE = 'The Moth Hour';

export const OUTFITS = {
  guest:    { name: 'Evening coat',     note: 'Welcome in the gala rooms and front garden' },
  steward:  { name: 'Steward livery',   note: 'Opens the kitchen, service yard and corridor' },
  gardener: { name: "Gardener's apron", note: 'Opens the gardens, yard and glasshouse' },
  warden:   { name: 'Warden uniform',   note: 'Opens every room. Captains know their own' },
};

/** Zones are tested in order; the first match wins. level 1 = you are asked to leave, 2 = attacked on sight. */
export const ZONES = [
  { id: 'hall',      name: 'Grand Hall',     r: [-8, -6, 8, 6],      allow: ['guest', 'steward', 'gardener', 'warden'], level: 0 },
  { id: 'library',   name: 'Library',        r: [8, -6, 20, 6],      allow: ['guest', 'steward', 'gardener', 'warden'], level: 0 },
  { id: 'kitchen',   name: 'Kitchen',        r: [-20, -6, -8, 6],    allow: ['steward', 'warden'], level: 1 },
  { id: 'corridor',  name: 'Long Corridor',  r: [-20, -9, 20, -6],   allow: ['steward', 'warden'], level: 1 },
  { id: 'wardroom',  name: 'Wardroom',       r: [-20, -18, -10, -9], allow: ['warden'], level: 2 },
  { id: 'study',     name: "Vray's Study",   r: [-10, -18, 4, -9],   allow: ['warden'], level: 2 },
  { id: 'terrace',   name: 'Lake Terrace',   r: [-10, -24, 4, -18],  allow: ['warden'], level: 2 },
  { id: 'glass',     name: 'Glasshouse',     r: [4, -24, 24, -9],    allow: ['gardener', 'warden'], level: 1 },
  { id: 'shore',     name: 'North Shore',    r: [-36, -34, -5, -18], allow: ['warden'], level: 2 },
  { id: 'yard',      name: 'Service Yard',   r: [-36, -18, -20, 32], allow: ['steward', 'gardener', 'warden'], level: 1 },
  { id: 'east',      name: 'East Garden',    r: [20, -24, 36, 32],   allow: ['gardener', 'warden'], level: 1 },
  { id: 'front',     name: 'Front Garden',   r: [-20, 6, 20, 32],    allow: ['guest', 'steward', 'gardener', 'warden'], level: 0 },
];

export function zoneAt(x, z) {
  for (const q of ZONES) if (x >= q.r[0] && x < q.r[2] && z >= q.r[1] && z < q.r[3]) return q;
  return ZONES[ZONES.length - 1];
}

export const BALANCE = {
  walk: 2.3, run: 4.9, crouch: 1.35, drag: 1.1,
  fovCos: Math.cos(1.05),          // ~120 degree cone, edges count for less
  fovCore: Math.cos(0.5),
  decay: 0.24,
  range: { hostile: 24, violence: 22, trespass: 17, recognised: 8, odd: 10 },
  rate:  { hostile: 2.2, violence: 3.2, trespass: 0.62, recognised: 0.55, odd: 0.2 },
  escortGrace: 9, radioDelay: 2.4, loseSight: 6, searchTime: 28,
};

export const WEAPONS = {
  whisper: { name: 'Whisper', kind: 'Quiet pistol', mag: 8, reserve: 16, damage: 60, rate: 0.34, reload: 1.3, noise: 8, spread: 0.006 },
  howler:  { name: 'Howler',  kind: 'Warden revolver', mag: 6, reserve: 6, damage: 90, rate: 0.55, reload: 1.8, noise: 60, spread: 0.012 },
};

/** Stops: [x, z, waitSeconds, facing(radians, 0 = south, PI/2 = east), flags] */
const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2, S = 0;
export const CAST = [
  // Target and escort
  { id: 'vray', role: 'target', name: 'Silas Vray', stops: [
    [0, 0, 14, S, { say: 'Friends, drink! The lake is paying tonight.' }],
    [15.5, 1.5, 9, E, {}],
    [-6.2, -13.2, 12, W, { tea: true }],
    [-3, -23.1, 15, N, { rail: true, solo: true, say: 'Finally. Quiet.' }],
  ] },
  { id: 'okoro', role: 'warden', name: 'Captain Okoro', follow: 'vray', solo: [-1, -16.6], enforce: ['warden'], at: [1.6, 1.8] },
  // Wardens
  { id: 'gate', role: 'warden', name: 'Warden Pell', stops: [[3.2, 28.5, 12, W, {}], [3.2, 24, 8, N, {}]] },
  { id: 'front', role: 'warden', name: 'Warden Ives', stops: [[-9, 12, 5, S, {}], [-9, 25, 4, E, {}], [9, 25, 4, N, {}], [9, 12, 5, W, {}]] },
  { id: 'hall', role: 'warden', name: 'Warden Tamsin', stops: [[1.9, -5, 60, S, {}]] },
  { id: 'corr', role: 'warden', name: 'Captain Drest', enforce: ['warden', 'steward'], stops: [[17, -7.5, 6, E, {}], [-17, -7.5, 6, W, {}], [-15, -13.6, 8, N, {}]] },
  { id: 'yard', role: 'warden', name: 'Warden Quill', stops: [[-28, -14, 6, N, {}], [-23, 10, 5, S, {}], [-33, 19, 7, E, {}]] },
  { id: 'east', role: 'warden', name: 'Warden Bracken', stops: [[33, 26, 5, W, {}], [33, -4, 6, N, {}], [28, -20, 6, W, {}]] },
  { id: 'shore', role: 'warden', name: 'Warden Finch', stops: [[-15, -29, 9, E, {}], [-32, -21, 6, S, {}], [-22, -22, 5, E, {}]] },
  // Staff
  { id: 'head', role: 'steward', name: 'Head Steward Ansel', enforce: ['steward'], stops: [[-12.6, 3.4, 12, N, {}], [-10, -3.4, 9, W, {}]] },
  { id: 'tray', role: 'steward', name: 'Steward Lio', tray: true, stops: [[-10.4, 1, 5, W, {}], [-4.5, 3, 7, E, {}], [5, -3.2, 7, S, {}]] },
  { id: 'break', role: 'steward', name: 'Steward Bram', stops: [[-32.5, 2.5, 26, W, { say: 'Five minutes. Nobody will miss me.' }], [-22, 2, 4, E, {}], [-15.5, 1.4, 6, N, {}]] },
  { id: 'hedge', role: 'gardener', name: 'Gardener Odo', stops: [[29, 9.6, 22, E, {}], [23, 22, 8, S, {}]] },
  { id: 'rosa', role: 'gardener', name: 'Head Gardener Rosal', enforce: ['gardener'], stops: [[19.5, -20, 14, E, {}], [8, -20.6, 10, N, {}], [8, -12, 8, W, {}]] },
  // Guests
  { id: 'g1', role: 'guest', name: 'Guest', stops: [[-3.2, 2.6, 30, E, {}]] },
  { id: 'g2', role: 'guest', name: 'Guest', stops: [[-2, 3, 30, W, {}]] },
  { id: 'g3', role: 'guest', name: 'Guest', stops: [[4.4, 1.9, 20, S, {}], [5.4, -1.6, 20, W, {}]] },
  { id: 'g4', role: 'guest', name: 'Guest', stops: [[11, 3.6, 24, N, {}], [2.8, 10, 18, S, {}]] },
  { id: 'g5', role: 'guest', name: 'Guest', stops: [[-3.6, 15.5, 25, E, {}]] },
  { id: 'g6', role: 'guest', name: 'Guest', stops: [[-3.7, 16.8, 25, N, {}]] },
  { id: 'g7', role: 'guest', name: 'Guest', stops: [[-5.6, -2, 16, E, {}], [4.6, 13, 16, W, {}]] },
];

export const BARKS = {
  curious: ['Hm?', 'Something moved.', 'Who is that?'],
  noise: ['What was that?', 'I heard something. Taking a look.', 'Hello?'],
  escort: ['This part of the house is closed. Turn around, please.', "You're lost. Back the way you came."],
  escort2: ["I won't ask again. Out."],
  thanks: ['Good evening, then.', 'Mind the ropes next time.'],
  recognised: ["I know everyone on this roster. Not you."],
  combat: ['Intruder! Put it down!', 'There! By the light!'],
  radio: ['All wardens, intruder on the estate!'],
  search: ['Check the corners.', 'Lamps up. Look behind everything.'],
  clear: ['Nothing. Back to it.', 'All quiet again.'],
  body: ["There's someone down here!", 'Wake up! Who did this?'],
  dead: ["They're dead. Lock it down!"],
  accident: ['It just fell... oh no.', 'A dreadful accident!'],
  panic: ['Help! Wardens!', 'Somebody, please!'],
  report: ["There's a stranger back there. Go and look."],
  staff: ['Staff only through here.', 'You should not be in here.'],
  dark: ['Lamps are out. Someone see to the breaker.'],
};
