// Every actor in the game, built from primitives. All models face +Z and stand on y = 0.
// Colour rule: teal light is always friendly, red-orange light is always hostile.
import { mesh, box, cyl, cone, sph, ico, caps, tor, lathe, ext, taper, jitter } from './kit.js';

const TEAL = '#4df5dc', HOT = '#ff4a22', AMBER = '#ffb648';
const sin = Math.sin, cos = Math.cos, PI = Math.PI;

// ------------------------------------------------------------------ guns
export const GUNS = [
  // pistol
  (b) => b.add(box(0.09, 0.13, 0.36), '#2b3036', { p: [0, 0.03, 0.12], me: 0.7, ro: 0.4 }).add(box(0.075, 0.2, 0.1), '#1d2125', { p: [0, -0.1, 0], r: [0.25, 0, 0] }).add(box(0.03, 0.02, 0.2), TEAL, { p: [0, 0.105, 0.12], e: TEAL, ei: 0.63 }),
  // smg
  (b) => b.add(box(0.11, 0.16, 0.5), '#39434a', { p: [0, 0.02, 0.18], me: 0.6, ro: 0.45 }).add(cyl(0.03, 0.03, 0.2, 8), '#15181b', { p: [0, 0.03, 0.5], r: [PI / 2, 0, 0], me: 0.8 }).add(box(0.06, 0.28, 0.1), '#1d2125', { p: [0, -0.18, 0.22] }).add(box(0.02, 0.03, 0.3), '#8fd0ff', { p: [0.06, 0.05, 0.18], e: '#8fd0ff', ei: 0.63 }),
  // shotgun
  (b) => b.pair(cyl(0.035, 0.035, 0.7, 8), '#2a2e31', { p: [0.036, 0.05, 0.42], r: [PI / 2, 0, 0], me: 0.8, ro: 0.35 }).add(box(0.12, 0.12, 0.3), '#7a4a26', { p: [0, -0.01, 0.36], ro: 0.6 }).add(box(0.11, 0.16, 0.3), '#33383c', { p: [0, 0.02, 0.06], me: 0.6 }).add(box(0.08, 0.14, 0.28), '#7a4a26', { p: [0, -0.04, -0.2] }),
  // marksman
  (b) => b.add(box(0.1, 0.14, 0.62), '#454b50', { p: [0, 0.02, 0.2], me: 0.5, ro: 0.45 }).add(cyl(0.024, 0.024, 0.5, 8), '#17191b', { p: [0, 0.04, 0.72], r: [PI / 2, 0, 0], me: 0.8 }).add(cyl(0.045, 0.045, 0.24, 10), '#17191b', { p: [0, 0.16, 0.16], r: [PI / 2, 0, 0] }).add(sph(0.04, 8, 6), '#ffb0cc', { p: [0, 0.16, 0.28], e: '#ff9abe', ei: 0.84 }).add(box(0.05, 0.2, 0.08), '#1d2125', { p: [0, -0.14, 0.18] }),
  // lmg
  (b) => b.add(box(0.17, 0.2, 0.62), '#4b5548', { p: [0, 0.02, 0.18], me: 0.5, ro: 0.5 }).add(cyl(0.045, 0.045, 0.46, 8), '#17191b', { p: [0, 0.05, 0.66], r: [PI / 2, 0, 0], me: 0.8 }).add(box(0.22, 0.2, 0.2), '#2c332a', { p: [0.04, -0.17, 0.16] }).add(box(0.03, 0.04, 0.4), '#d2f59c', { p: [0.09, 0.08, 0.16], e: '#d2f59c', ei: 0.5 }),
  // sniper
  (b) => b.add(box(0.1, 0.15, 0.6), '#3b3947', { p: [0, 0, 0.12], me: 0.6, ro: 0.4 }).add(cyl(0.026, 0.03, 0.86, 8), '#15161b', { p: [0, 0.03, 0.82], r: [PI / 2, 0, 0], me: 0.9, ro: 0.3 }).add(box(0.09, 0.07, 0.13), '#15161b', { p: [0, 0.03, 1.24] }).add(cyl(0.055, 0.045, 0.34, 10), '#15161b', { p: [0, 0.16, 0.12], r: [PI / 2, 0, 0] }).add(sph(0.05, 8, 6), '#c9b8ff', { p: [0, 0.16, 0.28], e: '#b69cff', ei: 1.3 }),
  // grenade launcher
  (b) => b.add(cyl(0.12, 0.12, 0.26, 12), '#4a3b34', { p: [0, 0, 0.12], r: [PI / 2, 0, 0], me: 0.5 }).add(cyl(0.075, 0.085, 0.4, 12), '#26282b', { p: [0, 0.03, 0.42], r: [PI / 2, 0, 0], me: 0.7 }).add(tor(0.08, 0.016), HOT, { p: [0, 0.03, 0.6], e: '#ff9a4a', ei: 0.84 }).add(box(0.08, 0.13, 0.3), '#33383c', { p: [0, -0.02, -0.14] }),
  // flamethrower
  (b) => b.add(cyl(0.05, 0.05, 0.62, 10), '#5b5f62', { p: [0, 0.03, 0.34], r: [PI / 2, 0, 0], me: 0.8, ro: 0.35 }).add(cyl(0.085, 0.055, 0.14, 10), '#1c1d1e', { p: [0, 0.03, 0.68], r: [PI / 2, 0, 0] }).add(caps(0.09, 0.2), '#b5361f', { p: [0, -0.12, 0.14], r: [PI / 2, 0, 0], ro: 0.4 }).add(sph(0.035, 8, 6), '#ff9a4a', { p: [0, -0.02, 0.74], e: '#ff7a22', ei: 2.1 }),
];

const FLESH = '#6b3a3a', BONE = '#d8c4a0', CLOTH = '#39323a';

// ------------------------------------------------------------------ structures
const STEEL = '#59656b', STEEL2 = '#2d363b', PLATE = '#9a927f';
function turretBase(b, ring) {
  b.add(cyl(0.5, 0.58, 0.12, 14), STEEL2, { p: [0, 0.06, 0], me: 0.5, ro: 0.5 }).add(tor(0.46, 0.03, 5, 28), ring, { p: [0, 0.125, 0], r: [PI / 2, 0, 0], e: ring, ei: 0.92 }).add(cyl(0.15, 0.22, 0.6, 10), STEEL, { p: [0, 0.4, 0], me: 0.6, ro: 0.4 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + 0.5; b.add(box(0.13, 0.12, 0.5, 0.03), PLATE, { p: [cos(a) * 0.4, 0.16, sin(a) * 0.4], r: [0.25, -a + PI / 2, 0], ro: 0.55 }); }
}
const barrel = (b, r, l, x = 0, y = 0, c = '#1c2226') => b.add(cyl(r, r * 1.1, l, 10), c, { p: [x, y, l / 2 + 0.2], r: [PI / 2, 0, 0], me: 0.8, ro: 0.3 });
export function turretDefs() {
  const heads = [
    { ring: '#6fd0ff', head: (b, k) => b.add(box(0.46, 0.34, 0.5, 0.08), PLATE, { ro: 0.5 }).add(box(0.26, 0.07, 0.03, 0.01), k, { p: [0, 0.08, 0.255], e: k, ei: 1.7 }).add(box(0.2, 0.22, 0.22), STEEL2, { p: [-0.31, 0, -0.04] }), gun: (b) => { barrel(b, 0.05, 0.46, 0.09, -0.04); barrel(b, 0.05, 0.46, -0.09, -0.04); } },
    { ring: '#ff8a50', head: (b, k) => b.add(box(0.7, 0.46, 0.6, 0.1), '#8a5a3c', { me: 0.3, ro: 0.5 }).pair(box(0.13, 0.42, 0.52, 0.04), STEEL2, { p: [0.4, 0, 0], me: 0.5 }).add(box(0.36, 0.07, 0.03, 0.01), k, { p: [0, 0.14, 0.305], e: k, ei: 1.7 }), gun: (b) => { barrel(b, 0.11, 0.56, 0, -0.04); b.add(cyl(0.16, 0.16, 0.16, 12), STEEL2, { p: [0, -0.04, 0.72], r: [PI / 2, 0, 0], me: 0.7 }); } },
    { ring: '#c79bff', head: (b, k) => b.add(box(0.28, 0.3, 0.62, 0.07), '#4d4766', { me: 0.3, ro: 0.45 }).add(cyl(0.07, 0.09, 0.32, 12), STEEL2, { p: [0, 0.24, 0.06], r: [PI / 2, 0, 0] }).add(sph(0.07, 9, 7), k, { p: [0, 0.24, 0.22], e: k, ei: 2.1 }), gun: (b) => { barrel(b, 0.036, 1.1); b.add(box(0.11, 0.09, 0.16, 0.02), STEEL2, { p: [0, 0, 1.3] }); } },
    { ring: '#ffc04a', head: (b, k) => b.add(box(0.6, 0.36, 0.46, 0.08), '#a8853c', { me: 0.2, ro: 0.55 }).add(cyl(0.18, 0.18, 0.4, 12), STEEL2, { p: [0, -0.05, -0.24], r: [0, 0, PI / 2], me: 0.5 }).add(box(0.4, 0.05, 0.03, 0.01), k, { p: [0, 0.12, 0.235], e: k, ei: 1.7 }), gun: (b) => [-0.18, -0.06, 0.06, 0.18].forEach((x) => barrel(b, 0.05, 0.3, x, -0.05)) },
    { ring: '#ff6a3a', head: (b, k) => b.add(box(0.36, 0.34, 0.44, 0.08), STEEL, { me: 0.5, ro: 0.45 }).pair(caps(0.12, 0.26), '#b5361f', { p: [0.27, 0.05, -0.08], ro: 0.35 }).add(sph(0.05, 8, 6), k, { p: [0, 0.2, 0.1], e: k, ei: 2.1 }), gun: (b) => { barrel(b, 0.06, 0.4); b.add(cyl(0.12, 0.07, 0.16, 12), STEEL2, { p: [0, 0, 0.66], r: [PI / 2, 0, 0], me: 0.7 }).add(sph(0.045, 8, 6), '#ffb03a', { p: [0, -0.06, 0.74], e: '#ff7a22', ei: 2.5 }); } },
  ];
  return heads.map((h) => ({
    nodes: [{ name: 'base', geo: mesh((b) => turretBase(b, h.ring)) }, { name: 'head', p: [0, 0.86, 0], geo: mesh((b) => h.head(b, h.ring)) }, { name: 'gun', parent: 'head', geo: mesh((b) => h.gun(b)) }],
    pose(n, s) { n.base.rotation.y = -s.yaw; n.head.rotation.x = -s.recoil * 0.08; n.gun.position.z -= s.recoil * 0.16; },
  }));
}

export const barricadeDef = () => ({ // long axis on Z so yaw matches the sim's angle
  nodes: [{ name: 'wall', geo: mesh((b) => {
    b.add(ext([[-0.42, 0], [0.42, 0], [0.34, 0.2], [0.16, 0.46], [0.13, 1.02], [-0.13, 1.02], [-0.16, 0.46], [-0.34, 0.2]], 3.05, 0.02), '#5b6163', { ro: 0.95 });
    for (let i = 0; i < 9; i++) b.add(box(0.29, 0.13, 0.17, 0), i % 2 ? '#1d2123' : '#4f7f78', { p: [0, 0.992, -1.36 + i * 0.34], ro: 0.6 });
    b.pair(caps(0.13, 0.4, 7), '#6a675c', { p: [0.36, 0.13, -0.7], r: [PI / 2, 0, 0], ro: 1 }).pair(caps(0.13, 0.4, 7), '#5f5c52', { p: [0.36, 0.13, 0.05], r: [PI / 2, 0, 0], ro: 1 }).pair(caps(0.13, 0.4, 7), '#6a675c', { p: [0.36, 0.13, 0.78], r: [PI / 2, 0, 0], ro: 1 });
    [-1.45, 1.45].forEach((z) => b.add(cyl(0.035, 0.04, 0.07, 8), '#58d8c6', { p: [0, 1.08, z], e: '#58d8c6', ei: 1.7 }));
  }) }],
  pose(n, s, t) { n.wall.rotation.x = sin(t * 60) * 0.015 * s.hurt; },
});

export const vinesDef = () => {
  const strand = (k) => mesh((b) => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + k * 0.7, q = 0.32 + ((i * 7 + k * 3) % 5) * 0.09, h = 0.5 + ((i * 3 + k) % 4) * 0.16;
      b.add(taper([[cos(a) * 0.1, 0, sin(a) * 0.1], [cos(a) * q, h * 0.7, sin(a) * q], [cos(a + 0.6) * (q + 0.22), h, sin(a + 0.6) * (q + 0.22)], [cos(a + 0.9) * (q + 0.36), h * 0.62, sin(a + 0.9) * (q + 0.36)]], 0.075, 0.015, 10, 6), i % 2 ? '#2f3f22' : '#46522c', { ro: 0.8 });
      for (let j = 0; j < 6; j++) { const u = 0.2 + j * 0.13; b.add(cone(0.022, 0.15, 4), '#8d8a5c', { p: [cos(a) * q * (0.4 + u), h * u * 1.1, sin(a) * q * (0.4 + u)], r: [j * 1.3, a + j, j * 2.1 + 0.6], ro: 0.6 }); };
    }
  });
  return { nodes: [{ name: 'a', geo: strand(0) }, { name: 'b', geo: strand(1) }], pose(n, s, t) { n.a.rotation.set(sin(t * 1.6 + s.seed) * 0.08, t * 0.12 + s.seed, 0); n.b.rotation.set(0, -t * 0.1 + s.seed * 2, sin(t * 1.9 + s.seed) * 0.1); const k = 1 + s.hurt * 0.18; n.a.scale.set(k, k, k); n.b.scale.set(k, k, k); } };
};

export const mineDef = () => ({ nodes: [{ name: 'disc', geo: mesh((b) => { b.add(cyl(0.34, 0.42, 0.13, 14), STEEL2, { p: [0, 0.065, 0], me: 0.6, ro: 0.45 }).add(cyl(0.2, 0.24, 0.08, 12), '#e6a52a', { p: [0, 0.16, 0] }); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; b.add(cyl(0.022, 0.03, 0.11, 6), '#c7ccd0', { p: [cos(a) * 0.29, 0.17, sin(a) * 0.29], me: 0.8, ro: 0.3 }); } }) }, { name: 'light', geo: mesh((b) => b.add(sph(0.075, 9, 7), AMBER, { p: [0, 0.22, 0], e: '#ff9a1e', ei: 2.5 })) }], pose(n, s, t) { const k = 0.35 + 0.65 * Math.max(0, sin(t * 5 + s.seed)); n.light.scale.set(k, k, k); n.light.position.y = 0.22 * (1 - k); } });

export const platformDef = () => ({ nodes: [
  { name: 'pad', geo: mesh((b) => { b.add(cyl(0.72, 0.84, 0.12, 24), PLATE, { p: [0, 0.06, 0], ro: 0.5 }).add(cyl(0.5, 0.5, 0.14, 24), STEEL2, { p: [0, 0.065, 0], me: 0.4 }).add(tor(0.6, 0.028, 5, 32), '#4dffb0', { p: [0, 0.125, 0], r: [PI / 2, 0, 0], e: '#4dffb0', ei: 1.3 }); for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; b.add(box(0.12, 0.34, 0.12, 0.03), PLATE, { p: [cos(a) * 0.7, 0.17, sin(a) * 0.7] }).add(sph(0.045, 7, 6), '#4dffb0', { p: [cos(a) * 0.7, 0.37, sin(a) * 0.7], e: '#4dffb0', ei: 2.1 }); } }) },
  { name: 'cross', p: [0, 1.15, 0], geo: mesh((b) => b.add(box(0.14, 0.5, 0.1, 0.02), '#4dffb0', { e: '#4dffb0', ei: 1.1 }).add(box(0.5, 0.14, 0.1, 0.02), '#4dffb0', { e: '#4dffb0', ei: 1.1 })) }],
  pose(n, s, t) { n.cross.rotation.y = t * 1.4; n.cross.position.y += sin(t * 2.2) * 0.1; } });

export const graveDef = () => ({ nodes: [{ name: 'g', geo: mesh((b) => { b.add(jitter(sph(0.42, 9, 6), 0.05), '#3a2a26', { s: [1, 0.3, 1.25], p: [0, 0.02, 0.22], flat: true, ro: 1 }).add(ext([[-0.24, 0], [0.24, 0], [0.24, 0.5], [0.14, 0.66], [-0.14, 0.66], [-0.24, 0.5]], 0.12, 0.02), '#9a9a92', { p: [0, 0, -0.24], ro: 0.9 }); }) }, { name: 'glow', geo: mesh((b) => b.add(box(0.16, 0.05, 0.02, 0), TEAL, { p: [0, 0.4, -0.16], e: TEAL, ei: 1.3 }).add(box(0.05, 0.2, 0.02, 0), TEAL, { p: [0, 0.38, -0.16], e: TEAL, ei: 1.3 })) }] });

// ------------------------------------------------------------------ pickups
const spin = (n, s, t) => { n.i.rotation.y = s.spin; n.i.position.y = 0.55 + sin(t * 2.6 + s.seed) * 0.09; };
const item = (fn) => ({ nodes: [{ name: 'i', geo: mesh(fn) }], pose: spin });
export const pickupDefs = () => ({
  med: item((b) => b.add(box(0.46, 0.34, 0.24, 0.05), '#a39c8c', { ro: 0.7 }).add(box(0.1, 0.24, 0.27, 0.01), '#3df09a', { e: '#3df09a', ei: 1 }).add(box(0.24, 0.1, 0.27, 0.01), '#3df09a', { e: '#3df09a', ei: 1 })),
  stam: item((b) => { // stimulant injector: scuffed steel barrel, blue dose window, needle
    b.add(cyl(0.085, 0.085, 0.42, 12), '#6f757a', { me: 0.8, ro: 0.45 }).add(cyl(0.092, 0.092, 0.15, 12), '#2f6fb8', { p: [0, 0.02, 0], e: '#2f7fe0', ei: 0.55, ro: 0.25 }).add(cyl(0.13, 0.13, 0.04, 12), '#2a2c2e', { p: [0, 0.22, 0], ro: 0.6 }).add(cyl(0.035, 0.035, 0.14, 8), '#8a8f92', { p: [0, 0.3, 0], me: 0.8, ro: 0.4 }).add(cyl(0.1, 0.1, 0.035, 12), '#8f3a1e', { p: [0, 0.38, 0], ro: 0.6 }).add(cone(0.05, 0.1, 10), '#3b3e40', { p: [0, -0.25, 0], r: [PI, 0, 0], ro: 0.5 }).add(cyl(0.008, 0.008, 0.16, 5), '#c9ced2', { p: [0, -0.35, 0], me: 0.9, ro: 0.25 });
  }),
  ammo: item((b) => { b.add(box(0.46, 0.28, 0.3, 0.04), '#5a5a38', { p: [0, -0.06, 0], ro: 0.6 }).add(box(0.48, 0.05, 0.32, 0.01), '#ffc23d', { p: [0, 0.06, 0], e: '#ffb020', ei: 0.59 }); [-0.13, 0, 0.13].forEach((x) => b.add(cyl(0.045, 0.045, 0.2, 8), '#e6a838', { p: [x, 0.14, 0], me: 0.9, ro: 0.25 }).add(cone(0.045, 0.1, 8), '#c4622e', { p: [x, 0.29, 0], me: 0.8, ro: 0.3 })); }),
  turret: item((b) => b.add(cyl(0.2, 0.25, 0.1, 12), STEEL2, { p: [0, -0.2, 0], me: 0.5 }).add(box(0.24, 0.2, 0.26, 0.05), PLATE, { p: [0, 0.04, 0] }).add(cyl(0.035, 0.035, 0.26, 8), '#1c2226', { p: [0, 0.04, 0.24], r: [PI / 2, 0, 0] }).add(tor(0.22, 0.02, 5, 20), '#6fd0ff', { p: [0, -0.14, 0], r: [PI / 2, 0, 0], e: '#6fd0ff', ei: 1.3 })),
  barricade: item((b) => { b.add(box(0.6, 0.32, 0.16, 0.03), '#8d8a80'); for (let i = 0; i < 4; i++) b.add(box(0.1, 0.12, 0.18, 0), i % 2 ? '#1d1d1d' : '#ffb648', { p: [-0.21 + i * 0.14, 0.12, 0], e: i % 2 ? null : '#ffb648', ei: 0.34 }); }),
  spike: item((b) => b.add(sph(0.18, 10, 8), '#4a8a34', { s: [1, 1.2, 1] }).pair(taper([[0.08, 0.12, 0], [0.24, 0.26, 0], [0.32, 0.1, 0.04]], 0.05, 0.012, 7, 5), '#6fb848').add(sph(0.07, 8, 6), '#9cf060', { p: [0, 0.24, 0], e: '#8be04e', ei: 1.7 })),
  mine: item((b) => b.add(cyl(0.22, 0.27, 0.12, 12), STEEL2, { me: 0.6 }).add(cyl(0.13, 0.16, 0.08, 10), '#e6a52a', { p: [0, 0.09, 0] }).add(sph(0.06, 8, 6), '#ff9a1e', { p: [0, 0.15, 0], e: '#ff9a1e', ei: 2.1 })),
  healingPlatform: item((b) => b.add(cyl(0.26, 0.3, 0.08, 18), PLATE).add(tor(0.22, 0.025, 5, 24), '#4dffb0', { p: [0, 0.05, 0], r: [PI / 2, 0, 0], e: '#4dffb0', ei: 1.7 }).add(box(0.06, 0.2, 0.06, 0.01), '#4dffb0', { p: [0, 0.2, 0], e: '#4dffb0', ei: 1.3 }).add(box(0.2, 0.06, 0.06, 0.01), '#4dffb0', { p: [0, 0.2, 0], e: '#4dffb0', ei: 1.3 })),
});
export const weaponPickupDef = () => ({ nodes: GUNS.map((g, i) => ({ name: 'g' + i, geo: mesh(g) })), pose(n, s, t) { for (let i = 0; i < 8; i++) { const o = n['g' + i]; o.visible = i === s.weapon; o.rotation.set(0.15, s.spin, 0); o.position.y = 0.9 + sin(t * 2.4) * 0.1; o.scale.setScalar(1.7); } } });
export const shellDef = () => ({ nodes: [{ name: 'g', geo: mesh((b) => b.add(caps(0.11, 0.14), '#3f4a3a', { r: [PI / 2, 0, 0], me: 0.4 }).add(tor(0.115, 0.02, 5, 14), '#ff9a4a', { e: '#ff7a22', ei: 2.1 })) }], pose(n, s, t) { n.g.rotation.x = t * 14; } });
