// Sculpted bodies: the Captain, the infected and the companions. +Z is forward, +X is the left hand.
import * as THREE from 'three';
import { mesh, box, cyl, cone, sph, ico, caps, tor, ext, taper, jitter } from './kit.js';
import { L } from './sdf.js';
import { GUNS } from './models.js';
const TEAL = '#4fd8c4', HOT = '#ff4a1e', sin = Math.sin, cos = Math.cos, PI = Math.PI;

// ------------------------------------------------------------------ Captain Favnon Peng
// Captain Favnon Peng in emperor plate: a segmented black carapace, a scarred bone breast, a burnt
// amber throat, a hooked steel beak for a visor, fin blades on both arms and webbed ice boots.
const EMP = { shell: '#161c22', shell2: '#0b0e11', edge: '#36414b', bone: '#ddd2b8', bone2: '#b3a88f', amber: '#ff8f0a', amber2: '#c25c00', steel: '#6a757e' };
const PLATE = { ro: 0.50, me: 0.42, vary: 0.10 }, HORN = { ro: 0.66, me: 0.0, vary: 0.12 }, GOLD = { ro: 0.50, me: 0.30, vary: 0.10, sat: 0.95 };
// One armour plate cut from an egg: azimuth a0..a1 (0 = front), elevation e0..e1, with thickness and a chamfered rim.
function plate({ c = [0, 0, 0], s, a0, a1, e0, e1, r = 1, th = 0.10, ch = 0.035, egg = 0.10, nu = 8, nv = 5 }) {
  if (a1 < a0) [a0, a1] = [a1, a0];
  const pos = [], idx = [], at = (u, v, k) => { const a = a0 + (a1 - a0) * u, e = e0 + (e1 - e0) * v, q = (r - k) * (1 - egg * sin(e)); pos.push(c[0] + sin(a) * cos(e) * s[0] * q, c[1] + sin(e) * s[1] * (r - k), c[2] + cos(a) * cos(e) * s[2] * q); };
  const N = nu + 2, M = nv + 2, su = ch / Math.max(0.2, Math.abs(a1 - a0)), sv = ch / Math.max(0.2, Math.abs(e1 - e0)), U = [0, ...Array.from({ length: nu }, (_, i) => su + (1 - 2 * su) * i / (nu - 1)), 1], V = [0, ...Array.from({ length: nv }, (_, i) => sv + (1 - 2 * sv) * i / (nv - 1)), 1];
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) at(U[i], V[j], i === 0 || j === 0 || i === N - 1 || j === M - 1 ? 0.03 : 0);
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < N - 1; i++) { const k = j * N + i; idx.push(k, k + 1, k + N, k + 1, k + N + 1, k + N); }
  const ring = []; for (let i = 0; i < N; i++) ring.push([U[i], 0]); for (let j = 1; j < M; j++) ring.push([1, V[j]]); for (let i = N - 2; i >= 0; i--) ring.push([U[i], 1]); for (let j = M - 2; j > 0; j--) ring.push([0, V[j]]);
  const b0 = pos.length / 3; for (const [u, v] of ring) { at(u, v, 0.03); at(u, v, th); } for (let i = 0; i < ring.length; i++) { const k = b0 + i * 2, n = b0 + ((i + 1) % ring.length) * 2; idx.push(k, k + 1, n, n, k + 1, n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g;
}
// A loft through diamond cross sections [x half width, top, bottom, z], faceted: the beak and the claws.
function beak(sec) {
  const pos = [], tri = (...p) => p.forEach((q) => pos.push(...q)), R = sec.map(([w, t, b, z, m = (t + b) / 2]) => [[0, t, z], [w, m, z], [0, b, z], [-w, m, z]]);
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < 4; k++) { const A = R[i][k], B = R[i][(k + 1) % 4], C = R[i + 1][k], D = R[i + 1][(k + 1) % 4]; tri(A, C, B); tri(B, C, D); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g;
}
const emperorHead = (b) => {
  const { shell, shell2, bone, amber, amber2, edge, steel } = EMP, c = [0, 0.135, -0.02], s = [0.132, 0.150, 0.158], hp = (o) => plate({ c, s, egg: 0.02, th: 0.14, ...o });
  b.add(sph(0.122, 16, 12), shell2, { p: c, s: [1, 1.12, 1.16], ro: 0.7 }).add(cyl(0.115, 0.15, 0.12, 14), shell2, { p: [0, 0.005, -0.01], ro: 0.85 });
  for (const q of [1, -1]) b.add(hp({ a0: q * 0.10, a1: q * 1.12, e0: 0.42, e1: 1.42 }), shell, PLATE).add(hp({ a0: q * 1.18, a1: q * 3.02, e0: 0.46, e1: 1.42 }), shell, PLATE).add(hp({ a0: q * 1.95, a1: q * 3.02, e0: -0.75, e1: 0.40 }), shell, PLATE)
    .add(hp({ a0: q * 1.08, a1: q * 1.86, e0: -0.55, e1: 0.36, r: 1.035 }), amber, GOLD).add(hp({ a0: q * 0.62, a1: q * 1.05, e0: -0.80, e1: -0.10, r: 0.99 }), shell, PLATE).add(hp({ a0: q * 0.72, a1: q * 1.5, e0: -1.05, e1: -0.62, r: 1.02 }), amber2, GOLD);
  // brow, eyes, crest
  b.pair(box(0.105, 0.030, 0.072, 0.010), shell, { p: [0.066, 0.192, 0.108], r: [0.30, 0.50, -0.36], ...PLATE }).pair(box(0.082, 0.034, 0.03, 0.004), '#030506', { p: [0.066, 0.158, 0.118], r: [0.05, 0.55, -0.30], ro: 0.1 }).pair(box(0.066, 0.0125, 0.012, 0.003), TEAL, { p: [0.068, 0.159, 0.134], r: [0.05, 0.55, -0.32], e: TEAL, ei: 5.5 });
  b.add(ext([[-0.13, 0.012], [-0.03, 0.055], [0.09, 0.05], [0.19, 0.085], [0.12, 0.012], [0.13, -0.03], [-0.10, -0.03]], 0.022, 0.007), edge, { p: [0, 0.272, -0.01], r: [0, PI / 2, 0], ...PLATE });
  // the beak: hooked upper blade, amber lower jaw
  b.add(beak([[0.082, 0.182, 0.085, 0.095, 0.112], [0.064, 0.176, 0.082, 0.165, 0.106], [0.044, 0.158, 0.076, 0.235, 0.096], [0.028, 0.128, 0.060, 0.300, 0.082], [0.012, 0.088, 0.036, 0.340, 0.058], [0.001, 0.034, 0.014, 0.352, 0.022]]), shell, { ...PLATE, ro: 0.42, me: 0.55 })
    .add(beak([[0.070, 0.088, 0.030, 0.085, 0.072], [0.050, 0.082, 0.032, 0.170, 0.068], [0.028, 0.072, 0.040, 0.240, 0.060], [0.002, 0.056, 0.048, 0.292, 0.052]]), amber, GOLD).pair(box(0.004, 0.006, 0.12, 0), amber, { p: [0.050, 0.118, 0.215], r: [0.10, -0.22, 0], ...GOLD }).pair(sph(0.007, 6, 5), '#030506', { p: [0.034, 0.146, 0.215], s: [0.6, 0.7, 2] });
  b.add(tor(0.145, 0.026, 8, 24), shell, { p: [0, -0.022, -0.005], r: [PI / 2 - 0.10, 0, 0], ...PLATE }).pair(cyl(0.020, 0.024, 0.04, 8), steel, { p: [0.10, 0.02, 0.085], r: [PI / 2 - 0.1, 0, -0.7], me: 0.8, ro: 0.4 });
};
// One arm: suit sleeve, three feather plates on the shoulder, gauntlet, and the fin that trails off the elbow.
const flipper = (b, s, sh, el, ha) => {
  const { shell, shell2, bone, bone2, edge, amber, steel } = EMP, v = (k, y = 0) => [0, 1, 2].map((i) => el[i] + (ha[i] - el[i]) * k + (i === 1 ? y : 0)), d = [ha[0] - el[0], ha[1] - el[1], ha[2] - el[2]], L2 = Math.hypot(...d), rot = [-Math.asin(d[1] / L2), Math.atan2(d[0], d[2]), 0];
  b.body([L(sh, el, 0.074, 0.058, shell2), L(el, ha, 0.060, 0.044, shell2), L(ha, [ha[0], ha[1] + 0.005, ha[2] + 0.05], 0.050, 0.042, shell2)], { h: 0.022, n: 0.012, nf: 14, k: 0.02, ro: 0.88 });
  const c = [sh[0] + 0.010 * s, sh[1] - 0.045, sh[2]], pl = (e0, e1, r, col, o) => b.add(plate({ c, s: [0.142, 0.135, 0.140], a0: s * (PI / 2 - 1.22), a1: s * (PI / 2 + 1.22), e0, e1, r, egg: -0.05, th: 0.16, nu: 9, nv: 4 }), col, o);
  pl(-0.62, -0.06, 0.95, shell2, PLATE); pl(-0.16, 0.42, 1.06, shell, PLATE); pl(0.34, 1.25, 1.17, shell, PLATE); pl(0.30, 0.345, 1.185, bone, HORN);
  b.add(box(0.108, 0.098, L2 * 0.62, 0.022), shell, { p: v(0.46), r: rot, ...PLATE }).add(box(0.118, 0.108, 0.028, 0.012), edge, { p: v(0.75), r: rot, ...PLATE }).add(box(0.060, 0.012, L2 * 0.44, 0.004), bone2, { p: v(0.46, 0.055), r: rot, ...HORN }).add(box(0.010, 0.014, L2 * 0.40, 0.003), TEAL, { p: [v(0.46)[0] + 0.057 * s, v(0.46)[1] + 0.012, v(0.46)[2]], r: rot, e: TEAL, ei: 2.2 });
  // fin blade: swept back, bone edge underneath
  const fin = (k, w) => ext([[0.10, 0.045 * k], [-0.02, 0.070 * k], [-0.20, 0.050 * k], [-0.36, -0.020], [-0.44, -0.115], [-0.33, -0.105 * k], [-0.17, -0.092 * k], [0.00, -0.072 * k], [0.10, -0.045 * k]], w, 0.008), yaw = rot[1] - PI / 2 + 0.28 * s;
  b.add(fin(1, 0.030), shell, { p: [el[0] + 0.055 * s, el[1], el[2] + 0.02], r: [0, yaw, 0.14], ...PLATE }).add(fin(1.13, 0.010), bone, { p: [el[0] + 0.055 * s, el[1] - 0.012, el[2] + 0.02], r: [0, yaw, 0.14], ...HORN }).add(fin(0.55, 0.052), shell2, { p: [el[0] + 0.055 * s, el[1] + 0.004, el[2] + 0.03], r: [0, yaw, 0.14], ...PLATE });
  for (let i = 0; i < 3; i++) b.add(box(0.024, 0.018, 0.036, 0.005), steel, { p: [ha[0] + (i - 1) * 0.029, ha[1] + 0.044, ha[2] + 0.03], me: 0.8, ro: 0.4 });
};
const ARM_R = [[0.285, 0.475, -0.01], [0.335, 0.27, 0.13], [0.17, 0.3, 0.4]], ARM_L = [[-0.285, 0.475, -0.01], [-0.315, 0.25, 0.19], [0.08, 0.27, 0.6]];
export function playerDef() {
  const { shell, shell2, edge, bone, bone2, amber, amber2, steel } = EMP;
  const leg = (s) => mesh((b) => { // short, thick and planted
    b.body([L([0, 0.02, 0], [0.012 * s, -0.24, 0.02], 0.135, 0.108, shell2), L([0.012 * s, -0.24, 0.02], [0, -0.46, 0.02], 0.108, 0.086, shell2), L([0, -0.46, 0.02], [0, -0.80, 0.0], 0.088, 0.078, shell2)], { h: 0.026, n: 0.014, nf: 15, k: 0.03, ro: 0.92 });
    const q = (cy, sx, sy, sz, a0, a1, e0, e1, col, o, r = 1) => b.add(plate({ c: [0.01 * s, cy, 0.01], s: [sx, sy, sz], a0, a1, e0, e1, r, egg: 0, th: 0.16, nu: 7, nv: 4 }), col, o);
    q(-0.12, 0.158, 0.24, 0.165, s * -0.45, s * 1.0, -0.75, 0.55, shell, PLATE); q(-0.12, 0.158, 0.24, 0.165, s * 1.08, s * 2.4, -0.75, 0.55, shell, PLATE);
    q(-0.44, 0.115, 0.095, 0.130, -0.95, 0.95, -0.9, 0.9, edge, PLATE, 1.05);
    q(-0.66, 0.122, 0.22, 0.125, -0.62, 0.62, -0.85, 0.72, bone, HORN, 1.05); q(-0.66, 0.122, 0.22, 0.125, 0.70, 2.2, -0.85, 0.72, shell, PLATE); q(-0.66, 0.122, 0.22, 0.125, -2.2, -0.70, -0.85, 0.72, shell, PLATE);
    // webbed boot: a black sole plate, amber web, steel claws
    const web = [[-0.075, -0.10], [-0.085, 0.02], [-0.155, 0.17], [-0.075, 0.185], [0, 0.245], [0.075, 0.185], [0.155, 0.17], [0.085, 0.02], [0.075, -0.10]].map(([x, z]) => [x, -z]);
    b.add(ext(web, 0.050, 0.012), shell2, { p: [0, -0.895, 0.0], r: [-PI / 2, 0, 0], ro: 0.8 }).add(ext(web.map(([x, z]) => [x * 0.90, z * 0.92]), 0.020, 0.010), amber, { p: [0, -0.855, 0.004], r: [-PI / 2, 0, 0], ...GOLD });
    b.add(beak([[0.080, -0.775, -0.865, -0.095], [0.085, -0.770, -0.865, -0.01], [0.062, -0.808, -0.865, 0.085], [0.022, -0.845, -0.866, 0.165]]), shell, PLATE);
    for (const a of [-0.62, 0, 0.62]) b.add(box(0.042, 0.034, 0.10, 0.012), shell, { p: [sin(a) * 0.155, -0.850, 0.035 + cos(a) * 0.135], r: [0.16, a, 0], ...PLATE }).add(beak([[0.018, -0.832, -0.884, 0], [0.013, -0.838, -0.888, 0.045], [0.001, -0.892, -0.900, 0.088]].map(([w, t, u, z]) => [w, t + 0.855, u + 0.855, z])), steel, { p: [sin(a) * 0.215, -0.855, 0.035 + cos(a) * 0.185], r: [0, a, 0], me: 0.8, ro: 0.35 });
    b.add(tor(0.092, 0.016, 6, 18), edge, { p: [0, -0.80, 0], r: [PI / 2, 0, 0], ...PLATE });
  });
  // Dress-coat tails in plate, a rudder between them, a skirt of short feathers.
  const tails = mesh((b) => {
    b.add(cyl(0.20, 0.185, 0.16, 18), shell2, { p: [0, 0.0, 0], s: [1.12, 1, 0.96], ro: 0.88 });
    for (const s of [-1, 1]) b.add(ext([[-0.062, 0.06], [0.062, 0.06], [0.074, -0.16], [0.052, -0.36], [0.012, -0.53], [-0.040, -0.37], [-0.066, -0.16]], 0.020, 0.010), shell, { p: [0.098 * s, 0.0, -0.205], r: [0.36, PI, 0.10 * s], ...PLATE }).add(ext([[-0.004, 0.04], [0.004, 0.04], [0.006, -0.34], [0, -0.44], [-0.006, -0.34]], 0.028, 0.002), bone, { p: [0.100 * s, 0.0, -0.206], r: [0.36, PI, 0.10 * s], ...HORN });
    b.add(ext([[-0.05, 0.05], [0.05, 0.05], [0.058, -0.12], [0, -0.24], [-0.058, -0.12]], 0.026, 0.012), edge, { p: [0, -0.01, -0.195], r: [0.62, 0, 0], ...PLATE });
    const sk = (a, l, col) => b.add(ext([[-0.070, 0], [0.070, 0], [0.064, -l * 0.7], [0, -l], [-0.064, -l * 0.7]], 0.018, 0.010), col, { p: [sin(a) * 0.236, 0.045, cos(a) * 0.205], r: [-0.18, a, 0], ...PLATE });
    for (const a of [0.92, 1.50, 2.06]) { sk(a, 0.21, a > 1.2 && a < 1.8 ? edge : shell); sk(-a, 0.21, a > 1.2 && a < 1.8 ? edge : shell); } sk(0.34, 0.16, shell2); sk(-0.34, 0.16, shell2);
  });
  const torso = mesh((b) => {
    const c = [0, 0.275, 0.0], s = [0.268, 0.375, 0.236], P = (o) => plate({ c, s, ...o });
    b.add(sph(1, 22, 16), shell2, { p: c, s: [0.246, 0.355, 0.214], ro: 0.9 }).add(cyl(0.150, 0.205, 0.14, 16), shell2, { p: [0, 0.565, -0.005], ro: 0.9 });
    // breast: four courses that ride over one another like a lobster's tail
    b.add(P({ a0: -0.66, a1: 0.66, e0: -1.02, e1: -0.60, r: 1.00 }), bone2, HORN).add(P({ a0: -0.78, a1: 0.78, e0: -0.66, e1: -0.20, r: 1.045 }), bone, HORN).add(P({ a0: -0.82, a1: 0.82, e0: -0.26, e1: 0.20, r: 1.085 }), bone, HORN).add(P({ a0: -0.76, a1: 0.76, e0: 0.14, e1: 0.56, r: 1.115 }), bone, HORN).add(P({ a0: -0.70, a1: 0.70, e0: 0.52, e1: 0.92, r: 1.135 }), amber2, GOLD).add(P({ a0: -0.95, a1: 0.95, e0: 0.86, e1: 1.18, r: 1.185 }), amber, GOLD);
    // carapace: flanks, shoulder yoke, back
    for (const q of [1, -1]) b.add(P({ a0: q * 0.88, a1: q * 1.86, e0: -1.02, e1: -0.40, r: 1.03 }), shell, PLATE).add(P({ a0: q * 0.90, a1: q * 1.86, e0: -0.36, e1: 0.26, r: 1.06 }), shell, PLATE).add(P({ a0: q * 0.86, a1: q * 1.90, e0: 0.30, e1: 0.98, r: 1.08 }), shell, PLATE)
      .add(P({ a0: q * 1.93, a1: q * 2.82, e0: -1.02, e1: -0.30, r: 1.05 }), shell, PLATE).add(P({ a0: q * 1.93, a1: q * 2.82, e0: -0.26, e1: 0.40, r: 1.10 }), shell, PLATE).add(P({ a0: q * 1.96, a1: q * 2.82, e0: 0.44, e1: 1.08, r: 1.12 }), shell, PLATE)
      .add(P({ a0: q * 0.835, a1: q * 0.875, e0: -0.92, e1: 0.92, r: 1.075, nu: 2 }), edge, PLATE);
    for (let i = 0; i < 5; i++) b.add(P({ a0: PI - 0.27 + i * 0.012, a1: PI + 0.27 - i * 0.012, e0: -0.98 + i * 0.42, e1: -0.60 + i * 0.42, r: 1.12 + i * 0.012, nv: 3 }), i % 2 ? edge : shell, PLATE);
    // slide jets, spine light, belt, scars
    for (const q of [1, -1]) b.add(cyl(0.044, 0.056, 0.20, 12), steel, { p: [0.118 * q, 0.330, -0.272], r: [0.16, 0, 0.10 * q], me: 0.8, ro: 0.42 }).add(cyl(0.058, 0.040, 0.06, 12), shell2, { p: [0.128 * q, 0.205, -0.292], r: [0.16, 0, 0.10 * q], me: 0.6, ro: 0.4 }).add(cone(0.046, 0.07, 12), edge, { p: [0.106 * q, 0.462, -0.250], r: [0.16, 0, 0.10 * q], ...PLATE }).add(cyl(0.034, 0.034, 0.008, 10), TEAL, { p: [0.1305 * q, 0.176, -0.297], r: [0.16, 0, 0.10 * q], e: TEAL, ei: 1.2 });
    b.add(box(0.014, 0.17, 0.012, 0.003), TEAL, { p: [0, 0.345, -0.292], r: [0.05, 0, 0], e: TEAL, ei: 3.0 });
    b.add(cyl(0.222, 0.218, 0.052, 20), '#22262a', { p: [0, 0.0, 0.0], s: [1.08, 1, 0.94], ro: 0.8 }).add(ext([[-0.058, 0.024], [0, 0.044], [0.058, 0.024], [0.040, -0.034], [0, -0.058], [-0.040, -0.034]], 0.024, 0.010), amber, { p: [0, 0.0, 0.214], ...GOLD });
    for (const [x, a] of [[0.13, 0.6], [-0.13, -0.6]]) b.add(box(0.085, 0.095, 0.055, 0.014), '#2a2e2f', { p: [x, -0.02, 0.185], r: [0, a, 0], ro: 0.9 });
    for (const [p, w] of [[[[-0.12, 0.345, 0.246], [-0.03, 0.285, 0.266], [0.07, 0.235, 0.258]], 0.007], [[[0.10, 0.43, 0.214], [0.06, 0.375, 0.240], [0.035, 0.335, 0.250]], 0.006], [[[-0.05, 0.16, 0.238], [0.0, 0.125, 0.236], [0.06, 0.105, 0.226]], 0.005]]) b.add(taper(p, w, w * 0.4, 8, 4), '#241a14', { ro: 1 });
  });
  const arms = mesh((b) => { flipper(b, 1, ...ARM_R); flipper(b, -1, ...ARM_L); });
  return {
    nodes: [{ name: 'hips', p: [0, 0.80, 0] }, { name: 'tails', parent: 'hips', geo: tails }, { name: 'legL', parent: 'hips', p: [-0.125, 0, 0], geo: leg(-1) }, { name: 'legR', parent: 'hips', p: [0.125, 0, 0], geo: leg(1) }, { name: 'torso', p: [0, 0.84, 0], geo: torso }, { name: 'head', parent: 'torso', p: [0, 0.655, 0.01], geo: mesh(emperorHead) }, { name: 'arms', parent: 'torso', geo: arms }, ...GUNS.map((g, i) => ({ name: 'gun' + i, parent: 'arms', p: [0.12, 0.34, 0.42], geo: mesh(g) }))],
    pose(n, s, t) {
      const run = Math.min(1, s.speed / 230), sw = sin(s.walk) * 0.72 * run, k = s.slide || 0, w = sin(s.walk) * 0.075 * run * (1 - k); // a roll in the gait: heavy, never silly
      n.torso.scale.set(1.13, 1.08, 1.13); n.head.scale.set(1.06, 1.06, 1.06); n.legL.scale.set(1.1, 0.87, 1.1); n.legR.scale.set(1.1, 0.87, 1.1); n.tails.scale.set(1.13, 1, 1.13);
      n.hips.rotation.y = s.legYaw; n.hips.rotation.z = w; n.tails.rotation.x = 0.02 + run * 0.16 * Math.max(0, s.fwd) + sin(s.walk * 2) * 0.03 * run; n.legL.rotation.x = sw + 0.06; n.legR.rotation.x = -sw - 0.04; n.legL.rotation.z = -0.05; n.legR.rotation.z = 0.05; n.legL.rotation.y = -0.16; n.legR.rotation.y = 0.16;
      n.hips.position.y += Math.abs(cos(s.walk)) * 0.045 * run - 0.02; n.torso.position.y += Math.abs(cos(s.walk)) * 0.045 * run + sin(t * 2.2) * 0.006 - 0.02;
      n.torso.rotation.set(0.08 + 0.13 * run * s.fwd - s.recoil * 0.06, 0.1, -0.09 * run * s.side - w * 0.8); n.head.rotation.set(-n.torso.rotation.x * 0.7 + 0.05, -0.1, 0.03 + w * 0.6);
      n.arms.position.z -= s.recoil * 0.1; n.arms.rotation.x = s.reload > 0 ? 0.35 * sin(Math.min(1, s.reload) * PI) : -s.recoil * 0.07;
      if (k > 0) { // the dash: down on the breastplate and away
        const q = 1 - k; n.torso.position.y = n.torso.position.y * q + 0.31 * k; n.torso.position.z -= 0.30 * k; n.torso.rotation.x += 1.32 * k; n.torso.rotation.z *= q; n.head.rotation.x -= 0.78 * k; n.hips.position.y = n.hips.position.y * q + 0.31 * k; n.hips.position.z -= 0.36 * k; n.hips.rotation.y *= q;
        n.legL.rotation.x = n.legL.rotation.x * q + 1.46 * k; n.legR.rotation.x = n.legR.rotation.x * q + 1.46 * k; n.legL.rotation.z -= 0.16 * k; n.legR.rotation.z += 0.16 * k; n.tails.rotation.x += 1.2 * k; n.arms.rotation.x -= 0.25 * k;
      }
      for (let i = 0; i < 8; i++) n['gun' + i].visible = i === s.weapon; n['gun' + s.weapon].rotation.set(-n.torso.rotation.x * (1 - k) - 1.2 * k, -0.1, s.reload > 0 ? sin(s.reload * PI) * 0.7 : 0);
    },
  };
}
// What you see of yourself in first person: both armoured flippers and the gun between them.
export function eyesDef() {
  return { nodes: [{ name: 'arms', geo: mesh((b) => { flipper(b, 1, [0.34, 0.26, -0.16], [0.36, 0.16, 0.10], [0.155, 0.27, 0.42]); flipper(b, -1, [-0.34, 0.24, -0.14], [-0.30, 0.13, 0.20], [0.075, 0.245, 0.62]); }) }, ...GUNS.map((g, i) => ({ name: 'gun' + i, parent: 'arms', p: [0.12, 0.34, 0.42], geo: mesh(g) }))], pose(n, s) { for (let i = 0; i < 8; i++) n['gun' + i].visible = i === s.weapon; } };
}

// ------------------------------------------------------------------ the infected
const SKIN = '#7d7468', RAW = '#6a1f1c', DARK = '#2a1a19', BONE = '#b3a68a', RAG = '#2f2d30', RAG2 = '#3f382f', GROW = '#5e141b', WET = 0.5;
const claws = (b, list, c = '#8c8068') => list.forEach((p) => b.add(taper(p[0], p[1], 0.003, 8, 5), c, { ro: 0.4 }));

export function zombieDef() {
  const leg = (s) => mesh((b) => b.body([L([0, 0, 0], [0.01 * s, -0.4, 0.035], 0.098, 0.066, RAG), L([0.01 * s, -0.4, 0.035], [0, -0.6, -0.01], 0.062, 0.058, s > 0 ? RAG : SKIN), L([0, -0.6, -0.01], [0, -0.8, -0.015], 0.046, 0.034, SKIN), L([0, -0.845, -0.02], [0.02 * s, -0.86, 0.13], 0.04, 0.03, DARK)], { h: 0.03, n: 0.05, nf: 11, k: 0.025, mott: [RAW, 9, 0.6] }));
  return {
    nodes: [
      { name: 'legL', p: [-0.1, 0.88, 0], geo: leg(-1) }, { name: 'legR', p: [0.1, 0.88, 0], geo: leg(1) },
      { name: 'torso', p: [0, 0.88, 0], geo: mesh((b) => {
        const ribs = []; for (let i = 0; i < 4; i++) ribs.push(L([0.03, 0.3 + i * 0.052, 0.175 - i * 0.006], [0.165, 0.335 + i * 0.05, 0.05], 0.013, 0.012, '#2a0606', { cut: true, pair: true, k: 0.01 }));
        b.body([L([0, 0, 0], [0, 0.06, 0], 0.125, 0.115, RAG, { s: [1.15, 1, 0.85] }), L([0, 0.1, 0], [0, 0.24, -0.01], 0.09, 0.09, RAW, { s: [1.1, 1, 0.8], ro: WET }), L([0, 0.3, 0.0], [0, 0.47, -0.02], 0.135, 0.15, SKIN, { s: [1.12, 1, 0.92] }), L([-0.19, 0.51, -0.02], [0.19, 0.53, -0.03], 0.062, 0.07, SKIN), L([0, 0.5, -0.03], [0.01, 0.64, 0.08], 0.066, 0.046, SKIN), L([0, 0.52, -0.13], [0, 0.14, -0.08], 0.036, 0.03, BONE), L([0.13, 0.5, -0.1], [0.2, 0.6, -0.16], 0.07, 0.04, GROW, { ro: WET }), L([-0.06, 0.36, -0.14], [-0.1, 0.44, -0.22], 0.05, 0.025, GROW, { ro: WET }), ...ribs, L([-0.07, 0.2, 0.09], [0.03, 0.16, 0.1], 0.035, 0.03, '#1c0404', { cut: true })], { h: 0.024, n: 0.028, nf: 12, k: 0.045, mott: [RAW, 7, 0.75], ro: 0.66 });
        // Torn shirt hanging off one shoulder, and Zone growth breaking through the back.
        b.add(jitter(ext([[-0.02, 0.1], [0.2, 0.12], [0.22, -0.14], [0.14, -0.2], [0.09, -0.12], [0.03, -0.22], [-0.03, -0.08]], 0.02, 0.004), 0.02), RAG2, { p: [0.0, 0.43, 0.145], r: [-0.12, 0.2, 0], ro: 1, flat: true });
        claws(b, [[[[0.14, 0.52, -0.12], [0.22, 0.72, -0.24], [0.17, 0.88, -0.24]], 0.03], [[[0.05, 0.42, -0.14], [0.06, 0.55, -0.34], [0.02, 0.72, -0.42]], 0.026], [[[-0.1, 0.45, -0.13], [-0.16, 0.6, -0.28], [-0.13, 0.7, -0.3]], 0.022]], '#5e1019');
      }) },
      { name: 'head', parent: 'torso', p: [0.01, 0.65, 0.1], geo: mesh((b) => b
        .body([L([0, 0.1, -0.01], [0, 0.09, 0.0], 0.095, 0.095, SKIN, { s: [0.9, 1.05, 1.08] }), L([0, 0.06, 0.05], [0, 0.0, 0.07], 0.058, 0.045, SKIN), L([0.012, -0.045, 0.045], [0.018, -0.07, 0.085], 0.04, 0.026, RAW, { ro: WET }), L([0.05, 0.145, -0.03], null, 0.06, 0.06, RAW, { ro: WET }), L([0.037, 0.082, 0.108], null, 0.028, 0.028, '#0c0303', { cut: true, pair: true, k: 0.012 }), L([-0.03, -0.012, 0.115], [0.034, -0.016, 0.115], 0.02, 0.02, '#150303', { cut: true, k: 0.01 }), L([0, 0.035, 0.13], null, 0.016, 0.016, '#150303', { cut: true, k: 0.008 })], { h: 0.0165, n: 0.014, nf: 20, k: 0.03, mott: [RAW, 14, 0.6], ro: 0.62 })
        .pair(sph(0.011, 6, 5), HOT, { p: [0.036, 0.08, 0.088], e: '#ff4a14', ei: 11 }).add(box(0.05, 0.012, 0.01, 0.002), BONE, { p: [0.003, 0.002, 0.108], ro: 0.5 })) },
      { name: 'armL', parent: 'torso', p: [-0.215, 0.5, -0.02], geo: mesh((b) => { b.body([L([0, 0, 0], [-0.02, -0.27, -0.01], 0.056, 0.04, SKIN), L([-0.02, -0.27, -0.01], [-0.01, -0.52, 0.05], 0.042, 0.027, SKIN), L([-0.01, -0.54, 0.055], [0, -0.6, 0.08], 0.034, 0.03, RAW, { ro: WET })], { h: 0.025, n: 0.025, nf: 13, k: 0.02, mott: [RAW, 10, 0.7], ro: 0.66 }); claws(b, [-0.025, 0, 0.025].map((x) => [[[x, -0.62, 0.09], [x * 1.4, -0.68, 0.12], [x * 1.5, -0.73, 0.1]], 0.012])); }) },
      { name: 'armR', parent: 'torso', p: [0.225, 0.52, -0.02], geo: mesh((b) => { b.body([L([0, 0, 0], [0.03, -0.29, -0.01], 0.075, 0.056, SKIN), L([0.03, -0.29, -0.01], [0.02, -0.58, 0.07], 0.07, 0.058, RAW, { ro: WET }), L([0.02, -0.58, 0.07], [0.02, -0.68, 0.11], 0.062, 0.05, GROW, { ro: WET })], { h: 0.027, n: 0.045, nf: 11, k: 0.025, mott: [RAW, 9, 0.7], ro: 0.6 }); claws(b, [-0.05, 0, 0.05].map((x, i) => [[[0.02 + x, -0.68, 0.11], [0.02 + x * 1.5, -0.86, 0.2], [0.02 + x * 1.3, -1.04 - (i === 1 ? 0.08 : 0), 0.14]], 0.026])); }) },
    ],
    pose(n, s, t) {
      const w = s.walk, lurch = sin(w); n.legL.rotation.x = lurch * 0.6; n.legR.rotation.x = -lurch * 0.42 - 0.08; n.torso.position.y -= 0.02 + Math.max(0, lurch) * 0.04;
      n.torso.rotation.set(0.34 + s.atk * 0.35 + sin(w * 2) * 0.03, lurch * 0.16, lurch * 0.1 + 0.06); n.head.rotation.set(-0.28 + sin(t * 3 + s.seed) * 0.05, sin(t * 1.3 + s.seed) * 0.22, 0.22 * sin(s.seed * 3) + sin(t * 0.9 + s.seed * 2) * 0.12);
      n.armL.rotation.set(-0.85 - lurch * 0.3 - s.atk * 1.1, 0, -0.14); n.armR.rotation.set(-0.3 + lurch * 0.35 - s.atk * 1.9, 0, 0.12);
    },
  };
}

export function spitterDef() {
  const S1 = '#5d5a45', S2 = '#38362a', SAC = '#5f5a30', AC = '#8f8f28';
  const leg = (sx, sz) => mesh((b) => { b.body([L([0, 0, 0], [0.22 * sx, 0.2, 0.17 * sz], 0.062, 0.042, S1), L([0.22 * sx, 0.2, 0.17 * sz], [0.38 * sx, -0.14, 0.3 * sz], 0.044, 0.028, S2), L([0.38 * sx, -0.14, 0.3 * sz], [0.42 * sx, -0.44, 0.35 * sz], 0.028, 0.012, S2)], { h: 0.026, n: 0.03, nf: 14, k: 0.02, mott: [RAW, 9, 0.5] }); });
  return {
    nodes: [
      { name: 'body', p: [0, 0.5, 0], geo: mesh((b) => b.body([L([0, 0, 0.12], [0, 0.02, -0.14], 0.17, 0.19, S1), L([0, 0.1, 0.12], [0, 0.14, -0.2], 0.05, 0.05, BONE), L([0.13, 0, 0.14], [0.17, 0.02, 0.15], 0.08, 0.06, S2, { pair: true })], { h: 0.028, n: 0.05, nf: 10, k: 0.05, mott: [RAW, 8, 0.6], ro: 0.6 })) },
      { name: 'sac', parent: 'body', p: [0, 0.2, -0.26], geo: mesh((b) => b.body([L([0, 0, 0], null, 0.23, 0.23, SAC, { ro: 0.22, e: AC, ei: 0.10 }), L([0.13, 0.1, -0.05], null, 0.13, 0.13, SAC, { ro: 0.22, e: AC, ei: 0.2 }), L([-0.12, 0.05, -0.12], null, 0.14, 0.14, SAC, { ro: 0.22, e: AC, ei: 0.13 }), L([0.02, -0.06, -0.18], null, 0.13, 0.13, SAC, { ro: 0.22 }), L([-0.2, -0.05, 0.1], [0.05, 0.22, -0.02], 0.025, 0.02, S2, { k: 0.02 }), L([0.05, 0.22, -0.02], [0.1, 0.02, -0.24], 0.02, 0.018, S2, { k: 0.02 })], { h: 0.03, n: 0.04, nf: 11, k: 0.03, mott: ['#4a3a20', 7, 0.7] })) },
      { name: 'head', parent: 'body', p: [0, 0.06, 0.26], geo: mesh((b) => { b.body([L([0, -0.04, -0.1], [0, 0.1, 0.1], 0.1, 0.07, S1), L([0, 0.13, 0.14], [0, 0.12, 0.26], 0.085, 0.06, S1), L([0, 0.05, 0.14], [0, 0.03, 0.25], 0.05, 0.035, RAW, { ro: WET }), L([0, 0.085, 0.24], [0, 0.085, 0.36], 0.042, 0.05, '#1a0a04', { cut: true }), L([0.055, 0.17, 0.215], null, 0.024, 0.024, '#0c0303', { cut: true, pair: true })], { h: 0.021, n: 0.025, nf: 15, k: 0.03, mott: [RAW, 10, 0.6], ro: 0.55 }).add(sph(0.034, 7, 6), AC, { p: [0, 0.085, 0.22], e: AC, ei: 2.4 }).pair(sph(0.01, 6, 5), HOT, { p: [0.055, 0.168, 0.207], e: HOT, ei: 9 }); claws(b, [-0.04, -0.014, 0.014, 0.04].map((x) => [[[x, 0.13, 0.29], [x, 0.09, 0.32], [x * 0.9, 0.06, 0.31]], 0.009])); }) },
      { name: 'l0', p: [-0.12, 0.48, 0.14], geo: leg(-1, 1) }, { name: 'l1', p: [0.12, 0.48, 0.14], geo: leg(1, 1) }, { name: 'l2', p: [-0.12, 0.48, -0.14], geo: leg(-1, -1) }, { name: 'l3', p: [0.12, 0.48, -0.14], geo: leg(1, -1) },
    ],
    pose(n, s, t) { const w = s.walk * 1.4, p = 1 + sin(t * 3 + s.seed) * 0.05 - s.atk * 0.2; n.sac.scale.set(p, p, p); n.body.position.y += sin(t * 2.3 + s.seed) * 0.02; n.body.rotation.x = -s.atk * 0.25; n.head.rotation.x = s.atk * 0.6 + sin(t * 2 + s.seed) * 0.1; [0, 1, 2, 3].forEach((i) => { const f = w + (i === 1 || i === 2 ? PI : 0); n['l' + i].rotation.y = sin(f) * 0.35; n['l' + i].rotation.z = Math.max(0, cos(f)) * (i % 2 ? 0.3 : -0.3); }); },
  };
}

export function chargerDef() {
  const H = '#4a3a36', H2 = '#2c2122';
  const fore = (s) => mesh((b) => { b.body([L([0, 0.04, 0], [0.01 * s, -0.24, -0.03], 0.1, 0.055, H), L([0.01 * s, -0.24, -0.03], [0, -0.52, 0.03], 0.052, 0.03, RAW, { ro: WET }), L([0, -0.56, 0.03], [0, -0.58, 0.09], 0.04, 0.034, H2)], { h: 0.027, n: 0.035, nf: 11, k: 0.025, mott: [RAW, 8, 0.6], ro: 0.6 }); claws(b, [-0.03, 0, 0.03].map((x) => [[[x, -0.57, 0.1], [x * 1.3, -0.57, 0.17], [x * 1.4, -0.61, 0.2]], 0.014])); });
  const hind = (s) => mesh((b) => { b.body([L([0, 0.02, 0], [0.01 * s, -0.22, 0.1], 0.105, 0.06, H), L([0.01 * s, -0.22, 0.1], [0, -0.4, -0.09], 0.052, 0.03, RAW, { ro: WET }), L([0, -0.4, -0.09], [0, -0.57, 0.0], 0.03, 0.03, H2), L([0, -0.58, 0.02], [0, -0.59, 0.07], 0.034, 0.03, H2)], { h: 0.027, n: 0.035, nf: 11, k: 0.025, mott: [RAW, 8, 0.6], ro: 0.6 }); claws(b, [-0.025, 0.025].map((x) => [[[x, -0.585, 0.08], [x * 1.3, -0.59, 0.14], [x * 1.3, -0.62, 0.16]], 0.012])); });
  return {
    nodes: [
      { name: 'body', p: [0, 0.66, 0], geo: mesh((b) => {
        const ribs = []; for (let i = 0; i < 4; i++) ribs.push(L([0.07, -0.13, 0.12 - i * 0.075], [0.2, 0.04, 0.1 - i * 0.075], 0.013, 0.012, '#240505', { cut: true, pair: true, k: 0.01 }));
        b.body([L([0, 0.04, 0.32], [0, 0.03, 0.02], 0.2, 0.16, H), L([0, 0.03, 0.0], [0, 0.05, -0.32], 0.13, 0.11, RAW, { ro: WET }), L([0, 0.03, -0.38], null, 0.14, 0.14, H), L([0.12, 0.05, 0.34], [0.13, -0.08, 0.34], 0.11, 0.08, H, { pair: true }), L([0, 0.12, 0.38], [0, 0.1, 0.56], 0.13, 0.1, H), L([0, 0.21, 0.3], [0, 0.14, -0.4], 0.04, 0.03, BONE), ...ribs], { h: 0.028, n: 0.04, nf: 10, k: 0.05, mott: [RAW, 7, 0.7], ro: 0.6 });
        for (let i = 0; i < 6; i++) b.add(taper([[0, 0.2 - i * 0.012, 0.36 - i * 0.14], [0, 0.4 - i * 0.03, 0.26 - i * 0.14], [0.01, 0.48 - i * 0.045, 0.13 - i * 0.14]], 0.034, 0.004, 7, 5), i % 2 ? '#8c8068' : GROW, { ro: 0.45, e: i % 2 ? null : '#ff2a10', ei: 0.06 });
      }) },
      { name: 'head', parent: 'body', p: [0, 0.1, 0.58], geo: mesh((b) => { b.body([L([0, 0.02, 0], [0, 0.03, 0.08], 0.115, 0.1, H), L([0, 0.05, 0.06], [0, -0.01, 0.3], 0.085, 0.05, BONE, { ro: 0.55 }), L([0, -0.07, 0.05], [0, -0.09, 0.25], 0.055, 0.03, RAW, { ro: WET }), L([0.07, 0.065, 0.145], null, 0.026, 0.026, '#0c0303', { cut: true, pair: true }), L([0.022, 0.015, 0.335], null, 0.014, 0.014, '#0c0303', { cut: true, pair: true, k: 0.006 }), L([0, -0.048, 0.18], [0, -0.05, 0.4], 0.018, 0.022, '#180404', { cut: true })], { h: 0.02, n: 0.02, nf: 14, k: 0.03, mott: [RAW, 10, 0.45], ro: 0.6 }).pair(sph(0.012, 6, 5), HOT, { p: [0.066, 0.063, 0.133], e: HOT, ei: 10 }); for (const s of [-1, 1]) claws(b, [[[[0.075 * s, 0.07, 0.04], [0.22 * s, 0.09, 0.12], [0.25 * s, 0.08, 0.34]], 0.042], [[[0.05 * s, -0.08, 0.2], [0.09 * s, -0.02, 0.28], [0.08 * s, 0.06, 0.32]], 0.018]], '#a09478'); }) },
      { name: 'tail', parent: 'body', p: [0, 0.06, -0.48], geo: mesh((b) => b.add(taper([[0, 0, 0], [0, 0.05, -0.2], [0, -0.05, -0.5]], 0.045, 0.006, 10, 6), H2, { ro: 0.7 })) },
      ...[['FL', -0.15, 0.36], ['FR', 0.15, 0.36], ['BL', -0.12, -0.4], ['BR', 0.12, -0.4]].map(([name, x, z]) => ({ name, p: [x, 0.62, z], geo: (z > 0 ? fore : hind)(Math.sign(x)) })),
    ],
    pose(n, s, t) { const w = s.walk * 0.9, g = s.lunge ? 1.25 : 0.7; n.FL.rotation.x = sin(w) * g; n.FR.rotation.x = sin(w + 0.5) * g; n.BL.rotation.x = sin(w + PI) * g; n.BR.rotation.x = sin(w + PI + 0.5) * g; n.body.rotation.x = sin(w) * 0.08 + (s.wind ? 0.2 : 0); n.body.position.y += Math.abs(sin(w)) * 0.05 - (s.wind ? 0.12 : 0); n.head.rotation.x = 0.2 + (s.wind ? 0.3 : 0) - s.atk * 0.6; n.tail.rotation.y = sin(t * 4 + s.seed) * 0.4; },
  };
}

export function minionDef() {
  const legs = [0, 1, 2, 3, 4, 5];
  return {
    nodes: [{ name: 'body', p: [0, 0.36, 0], geo: mesh((b) => { b.body([L([0, 0, 0.06], [0, 0.03, -0.14], 0.15, 0.13, '#43302e'), L([0, 0.0, 0.18], [0, -0.03, 0.26], 0.085, 0.05, RAW, { ro: WET }), L([0.05, 0.05, 0.22], null, 0.018, 0.018, '#0c0303', { cut: true, pair: true })], { h: 0.026, n: 0.05, nf: 12, k: 0.04, mott: [RAW, 9, 0.7], ro: 0.55 }).pair(sph(0.012, 6, 5), HOT, { p: [0.05, 0.05, 0.212], e: HOT, ei: 9 }); claws(b, [[[[0, 0.1, 0], [0, 0.26, -0.08], [0, 0.32, -0.2]], 0.03], [[[0.07, 0.08, -0.08], [0.12, 0.2, -0.16], [0.13, 0.24, -0.26]], 0.024], [[[-0.07, 0.08, -0.08], [-0.12, 0.2, -0.16], [-0.13, 0.24, -0.26]], 0.024], [[[0.05, -0.03, 0.26], [0.07, -0.05, 0.36], [0.02, -0.06, 0.42]], 0.02], [[[-0.05, -0.03, 0.26], [-0.07, -0.05, 0.36], [-0.02, -0.06, 0.42]], 0.02]]); }) },
      ...legs.map((i) => { const a = (i / 6) * PI * 2 + 0.5; return { name: 'l' + i, p: [cos(a) * 0.12, 0.35, sin(a) * 0.12], geo: mesh((b) => b.add(taper([[0, 0, 0], [cos(a) * 0.2, 0.16, sin(a) * 0.2], [cos(a) * 0.36, -0.33, sin(a) * 0.36]], 0.036, 0.006, 8, 5), '#2c1e1d', { ro: 0.5 })) }; })],
    pose(n, s) { legs.forEach((i) => { n['l' + i].rotation.y = sin(s.walk * 1.6 + i * PI) * 0.4; }); n.body.position.y += Math.abs(sin(s.walk)) * 0.04 + s.atk * 0.18; },
  };
}

export function bossDef() {
  const F = '#6e6156', F2 = '#4a3d38';
  const leg = (s) => mesh((b) => { b.body([L([0, 0, 0], [0.04 * s, -0.7, 0.1], 0.38, 0.25, F2), L([0.04 * s, -0.7, 0.1], [0, -1.35, -0.04], 0.26, 0.17, F), L([0, -1.48, 0], [0, -1.52, 0.3], 0.18, 0.13, F2)], { h: 0.07, n: 0.14, nf: 4, k: 0.09, mott: [RAW, 3, 0.7], ro: 0.62 }); claws(b, [-0.12, 0, 0.12].map((x) => [[[x, -1.52, 0.34], [x * 1.3, -1.5, 0.52], [x * 1.4, -1.6, 0.62]], 0.05])); });
  return {
    nodes: [
      { name: 'legL', p: [-0.42, 1.62, 0], geo: leg(-1) }, { name: 'legR', p: [0.42, 1.62, 0], geo: leg(1) },
      { name: 'torso', p: [0, 1.6, 0], geo: mesh((b) => {
        const ribs = []; for (let i = 0; i < 5; i++) ribs.push(L([0.12, 0.72 + i * 0.17, 0.86 - i * 0.02], [0.74, 0.88 + i * 0.17, 0.26], 0.045, 0.04, '#240505', { cut: true, pair: true, k: 0.04 }));
        b.body([L([0, 0, 0], [0, 0.25, 0], 0.46, 0.5, F2, { s: [1.15, 1, 0.9] }), L([0, 0.35, 0.05], [0, 0.65, 0.05], 0.48, 0.52, RAW, { ro: WET }), L([0, 0.85, 0], [0, 1.35, -0.1], 0.7, 0.72, F, { s: [1.15, 1, 0.95] }), L([-0.85, 1.4, -0.1], [0.9, 1.5, -0.15], 0.36, 0.42, F), L([0, 1.45, -0.3], [0, 1.65, 0.3], 0.44, 0.28, F), L([0, 1.6, -0.6], [0, 0.3, -0.45], 0.16, 0.12, BONE), L([0.7, 1.55, -0.45], [0.95, 1.95, -0.7], 0.32, 0.16, GROW, { ro: WET }), L([-0.4, 1.4, -0.65], [-0.5, 1.7, -1.0], 0.26, 0.1, GROW, { ro: WET }), ...ribs, L([-0.1, 0.55, 0.6], [0.2, 0.4, 0.62], 0.2, 0.16, '#1c0404', { cut: true, k: 0.06 })], { h: 0.062, n: 0.15, nf: 3.6, k: 0.16, mott: [RAW, 2.6, 0.8], ro: 0.62 });
        b.add(ico(0.13, 1), HOT, { p: [0.05, 0.5, 0.46], e: '#ff3510', ei: 4 });
        claws(b, [[[[0.5, 1.6, -0.4], [0.7, 2.2, -0.9], [0.55, 2.7, -1.1]], 0.13], [[[-0.45, 1.6, -0.45], [-0.6, 2.3, -1.0], [-0.4, 2.9, -1.3]], 0.15], [[[0, 1.5, -0.65], [0.05, 2.0, -1.4], [-0.05, 2.5, -1.8]], 0.13], [[[0.2, 0.9, -0.6], [0.3, 1.1, -1.3], [0.2, 1.4, -1.6]], 0.1], [[[-0.95, 1.6, -0.1], [-1.4, 1.95, -0.2], [-1.5, 2.3, -0.1]], 0.11]], '#6d1a20');
      }) },
      { name: 'head', parent: 'torso', p: [0, 1.62, 0.5], geo: mesh((b) => { b.body([L([0, 0.15, 0], [0, 0.12, 0.1], 0.28, 0.26, F), L([0, 0.02, 0.16], [0, -0.05, 0.3], 0.2, 0.14, BONE, { ro: 0.55 }), L([0, -0.2, 0.1], [0, -0.3, 0.28], 0.17, 0.1, RAW, { ro: WET }), L([0.11, 0.12, 0.34], null, 0.075, 0.075, '#0c0303', { cut: true, pair: true, k: 0.03 }), L([-0.12, -0.14, 0.36], [0.12, -0.14, 0.36], 0.065, 0.065, '#150303', { cut: true, k: 0.02 })], { h: 0.04, n: 0.06, nf: 7, k: 0.08, mott: [RAW, 5, 0.6], ro: 0.6 }).pair(sph(0.03, 7, 5), HOT, { p: [0.11, 0.12, 0.29], e: '#ff4a14', ei: 11 }); claws(b, [...[-0.1, -0.03, 0.04, 0.11].map((x) => [[[x, -0.08, 0.36], [x, -0.16, 0.4], [x, -0.22, 0.37]], 0.022]), [[[0.2, 0.3, 0], [0.5, 0.5, 0.05], [0.55, 0.85, 0.2]], 0.08], [[[-0.2, 0.3, 0], [-0.45, 0.45, 0.05], [-0.42, 0.7, 0.2]], 0.075]], '#a09478'); }) },
      { name: 'armL', parent: 'torso', p: [-1.02, 1.35, 0], geo: mesh((b) => { b.body([L([0, 0, 0], [-0.1, -0.75, 0], 0.32, 0.22, F), L([-0.1, -0.75, 0], [0, -1.5, 0.15], 0.23, 0.17, F), L([0, -1.55, 0.16], [0, -1.75, 0.25], 0.2, 0.16, RAW, { ro: WET })], { h: 0.066, n: 0.12, nf: 4, k: 0.08, mott: [RAW, 3, 0.75], ro: 0.62 }); claws(b, [-0.12, 0, 0.12].map((x) => [[[x, -1.8, 0.28], [x * 1.4, -2.0, 0.42], [x * 1.3, -2.15, 0.36]], 0.055])); }) },
      { name: 'armR', parent: 'torso', p: [1.08, 1.4, 0], geo: mesh((b) => { b.body([L([0, 0, 0], [0.12, -0.8, 0], 0.42, 0.32, F), L([0.12, -0.8, 0], [0.05, -1.55, 0.18], 0.38, 0.36, RAW, { ro: WET }), L([0.05, -1.55, 0.18], [0.05, -1.8, 0.3], 0.36, 0.3, GROW, { ro: WET })], { h: 0.066, n: 0.16, nf: 3.6, k: 0.1, mott: [RAW, 3, 0.8], ro: 0.58 }); claws(b, [-0.26, 0, 0.26].map((x) => [[[0.05 + x, -1.85, 0.3], [0.05 + x * 1.4, -2.3, 0.6], [0.05 + x * 1.2, -2.75, 0.5]], 0.12])); }) },
    ],
    pose(n, s, t) { const w = s.walk; n.legL.rotation.x = sin(w) * 0.5; n.legR.rotation.x = -sin(w) * 0.5; n.torso.position.y += Math.abs(cos(w)) * 0.1; n.torso.rotation.set(0.26 + s.atk * 0.3 + (s.phase === 2 ? 0.22 : 0), sin(w) * 0.12, sin(w) * 0.06); n.head.rotation.set(-0.12, sin(t * 1.2) * 0.25, 0); n.armL.rotation.set(-0.35 - sin(w) * 0.4 - s.atk * 1.3, 0, -0.14); n.armR.rotation.set(-0.3 + sin(w) * 0.4 - s.atk * 2, 0, 0.16); },
  };
}

// ------------------------------------------------------------------ companions: working animals in issued gear
function quadruped(o) {
  const { c, belly, dark, H = 0.62, len = 0.62, g = 1, lg = 1, neck = [0.16, 0.17], hd = 1, sn = 1, ear, tail, bear = false, muzzle } = o;
  const y0 = H - 0.12 * g, zf = len * 0.42, zb = -len * 0.5, leg = y0 - 0.02;
  const fore = (s) => mesh((b) => b.body([L([0, 0.03, 0], [0.005 * s, -leg * 0.42, -0.025], 0.074 * lg, 0.046 * lg, c), L([0.005 * s, -leg * 0.42, -0.025], [0, -leg * 0.9, 0.01], 0.043 * lg, 0.029 * lg, dark), L([0, -leg * 0.95, 0.015], [0, -leg * 0.965, 0.055 * lg], 0.036 * lg, 0.03 * lg, dark, { s: [1.1, 0.8, 1] })], { h: 0.021, n: 0.012, nf: 18, k: 0.03, fur: true, ro: 0.85, tuft: 0.024 * g, flow: [0, -1, -0.2] }));
  const hind = (s) => mesh((b) => b.body(bear
    ? [L([0, 0.03, 0], [0, -leg * 0.45, 0.04], 0.12 * lg, 0.075 * lg, c), L([0, -leg * 0.45, 0.04], [0, -leg * 0.9, -0.02], 0.07 * lg, 0.05 * lg, dark), L([0, -leg * 0.95, 0], [0, -leg * 0.96, 0.08], 0.045 * lg, 0.04 * lg, dark, { s: [1.1, 0.8, 1] })]
    : [L([0, 0.02, 0], [0.008 * s, -leg * 0.38, 0.06], 0.09 * lg, 0.052 * lg, c), L([0.008 * s, -leg * 0.38, 0.06], [0, -leg * 0.64, -0.07], 0.044 * lg, 0.027 * lg, dark), L([0, -leg * 0.64, -0.07], [0, -leg * 0.92, -0.03], 0.028 * lg, 0.026 * lg, dark), L([0, -leg * 0.955, -0.02], [0, -leg * 0.965, 0.03], 0.033 * lg, 0.028 * lg, dark, { s: [1.1, 0.8, 1] })], { h: 0.021, n: 0.012, nf: 18, k: 0.03, fur: true, ro: 0.85, tuft: 0.024 * g, flow: [0, -1, -0.2] }));
  const hp = [0, neck[0] + 0.02, zf + neck[1]];
  return {
    nodes: [
      { name: 'body', p: [0, y0 + 0.02, 0], geo: mesh((b) => {
        const a = [L([0, 0.0, zf * 0.7], [0, 0.02, 0], 0.158 * g, 0.142 * g, c, { s: [0.88, 1.08, 1] }), L([0, 0.025, 0], [0, 0.05, zb * 0.7], 0.135 * g, 0.105 * g, c, { s: [0.88, 1, 1] }), L([0, 0.03, zb * 0.85], null, 0.12 * g, 0.12 * g, c), L([0, 0.05, zf * 0.9], [0, neck[0], zf + neck[1] * 0.85], 0.115 * g, 0.078 * hd * (bear ? 1.4 : 1), c), L([0, -0.07 * g, zf * 0.95], [0, -0.09 * g, 0], 0.08 * g, 0.07 * g, belly), L([0.085 * g, -0.01, zf * 0.85], [0.09 * g, -0.12, zf * 0.9], 0.08 * g, 0.06 * g, c, { pair: true }), L([0.07 * g, 0.02, zb * 0.85], [0.085 * g, -0.09, zb * 0.8], 0.095 * g, 0.07 * g, c, { pair: true })];
        if (bear) a.push(L([0, 0.13 * g, zf * 0.7], null, 0.11 * g, 0.11 * g, c)); if (o.ruff) a.push(L([0, 0.05, zf * 1.05], [0, 0.0, zf * 1.1], 0.12 * g * (1 + o.ruff), 0.11 * g, belly));
        b.body(a, { h: 0.024 * Math.max(1, g * 0.85), n: o.ruff ? 0.03 : 0.018, nf: 15, k: 0.05, fur: true, ro: 0.88, mott: [dark, 5, 0.6], tuft: 0.048 * Math.sqrt(g) * (o.ruff || bear ? 1.35 : 1), dens: 2 });
        const top = 0.13 * g + (bear ? 0.08 : 0); // harness, rifle on a low mount
        b.body([L([0, 0.006, zf * 0.42], [0, 0.02, zb * 0.12], 0.156 * g, 0.144 * g, '#2f332c', { s: [0.93, 1.1, 0.35] })], { h: 0.024, n: 0.008, ao: 0.4, ro: 0.92 }).add(tor(0.118 * g * (bear ? 1.1 : 1), 0.014, 5, 20), '#3a3427', { p: [0, neck[0] * 0.45, zf + 0.02], r: [0.75, 0, 0], ro: 0.9 }).add(box(0.13 * g, 0.03, 0.2, 0.01), '#3d413b', { p: [0, top + 0.02, -0.01], me: 0.4 }).add(box(0.045, 0.055, 0.2, 0.01), '#1d2022', { p: [0, top + 0.06, 0.0], me: 0.6, ro: 0.5 }).add(cyl(0.011, 0.012, 0.2, 7), '#121415', { p: [0, top + 0.065, 0.19], r: [PI / 2, 0, 0], me: 0.8, ro: 0.4 }).pair(box(0.05, 0.08, 0.12, 0.015), '#45463a', { p: [0.135 * g, 0.02, -0.02], ro: 0.95 }).pair(box(0.006, 0.012, 0.05, 0), TEAL, { p: [0.163 * g, 0.045, -0.02], e: TEAL, ei: 3.5 });
      }) },
      { name: 'head', parent: 'body', p: hp, geo: mesh((b) => {
        const S = hd, q = (v) => v.map((x) => x * S), sz = 0.2 * sn, m = muzzle || belly;
        const p = [L(q([0, 0.02, -0.03]), q([0, 0.035, 0.03]), 0.083 * S, 0.08 * S, c), L(q([0, 0.02, 0.07]), q([0, -0.008, 0.07 + sz * 0.62]), 0.056 * S, 0.031 * S, c, { s: [0.95, 0.95, 1] }), L(q([0, -0.028, 0.05]), q([0, -0.036, 0.055 + sz * 0.55]), 0.036 * S, 0.02 * S, m), L(q([0.045, -0.005, 0.04]), null, 0.05 * S, 0.05 * S, m, { pair: true }), L(q([0, 0.002, 0.082 + sz * 0.68]), null, 0.017 * S, 0.017 * S, '#0f0d0c', { ro: 0.35, sharp: 1, k: 0.008 }), L(q([0.036, 0.047, 0.088]), null, 0.017 * S, 0.017 * S, '#120c0a', { cut: true, pair: true, k: 0.01 }), L(q([0.018, 0.064, 0.104]), q([0.056, 0.062, 0.07]), 0.013 * S, 0.012 * S, dark, { pair: true, k: 0.012 }), L(q([0.036, 0.03, 0.098]), q([0.05, 0.034, 0.07]), 0.01 * S, 0.009 * S, c, { pair: true, k: 0.012 }), L(q([0, -0.019, 0.1]), q([0, -0.021, 0.16 + sz * 0.5]), 0.006 * S, 0.006 * S, '#0f0a09', { cut: true, k: 0.004 })];
        const e = ear; if (e.round) p.push(L(q([0.07, 0.095, -0.02]), null, 0.035 * S, 0.035 * S, c, { pair: true, s: [1, 1, 0.6], k: 0.015 })); else if (e.flop) p.push(L(q([0.066, 0.075, -0.01]), q([0.092, -0.02, 0.005]), 0.03 * S, 0.024 * S, dark, { pair: true, s: [0.6, 1, 1], k: 0.012 })); else p.push(L(q([0.048, 0.08, -0.015]), q([0.05 + e.t, 0.08 + e.h, -0.03]), e.w * S, 0.007 * S, c, { pair: true, s: [1, 1, 0.55], k: 0.012 }), L(q([0.052, 0.1, 0.012]), q([0.052 + e.t * 0.85, 0.08 + e.h * 0.8, 0.0]), e.w * 0.62 * S, 0.004 * S, '#4a2f2a', { cut: true, pair: true, s: [1, 1, 0.7], k: 0.008 }));
        b.body(p, { h: 0.0135 * Math.max(1, S), n: 0.006, nf: 26, k: 0.022, fur: true, ro: 0.85, mott: [dark, 9, 0.35], tuft: 0.011 * S, dens: 1 }).pair(sph(0.0085 * S, 8, 6), o.eye || '#7a4a18', { p: q([0.034, 0.045, 0.082]), ro: 0.3 });
      }) },
      { name: 'tail', parent: 'body', p: [0, 0.07, zb - 0.06 * g], geo: mesh((b) => { const T = tail; b.body([L([0, 0, 0.03], [0, T.d * 0.5, -T.l * 0.5], T.r * 0.7, T.r, c), L([0, T.d * 0.5, -T.l * 0.5], [0, T.d, -T.l], T.r, T.r * 0.35, T.tip || c)], { h: 0.022, n: T.r > 0.05 ? 0.03 : 0.012, nf: 16, k: 0.02, fur: true, ro: 0.9, tuft: 0.05 + T.r * 0.6, dens: 2 }); }) },
      ...[['FL', -1, zf * 0.85], ['FR', 1, zf * 0.85], ['BL', -1, zb * 0.85], ['BR', 1, zb * 0.85]].map(([name, s, z]) => ({ name, p: [0.088 * g * s, leg + 0.0, z], geo: (z > 0 ? fore : hind)(s) })),
    ],
    pose(n, s, t) {
      const run = Math.min(1, s.speed / 90), w = s.walk, a = 0.7 * run; n.FL.rotation.x = sin(w) * a; n.BR.rotation.x = sin(w + 0.3) * a; n.FR.rotation.x = sin(w + PI) * a; n.BL.rotation.x = sin(w + PI + 0.3) * a;
      n.body.position.y += Math.abs(sin(w)) * 0.035 * run + sin(t * 2.1 + s.seed) * 0.004; n.body.rotation.x = sin(w * 2) * 0.04 * run - s.atk * 0.04; n.head.rotation.set(0.06 + 0.12 * run + sin(t * 1.1 + s.seed) * 0.04, sin(t * 0.5 + s.seed) * 0.22 * (1 - run), 0); n.tail.rotation.set(-0.1, sin(t * 2.2 + s.seed) * (0.12 + 0.2 * run), 0);
    },
  };
}

function bird(o) {
  const { c, belly, dark, headC, owl } = o;
  const wing = (s) => mesh((b) => {
    b.body([L([0, 0, 0.05], [0.34 * s, 0.05, 0.09], 0.05, 0.034, c, { s: [1, 0.6, 1] }), L([0.34 * s, 0.05, 0.09], [0.66 * s, 0.02, -0.0], 0.034, 0.018, c, { s: [1, 0.6, 1] })], { h: 0.022, n: 0.012, nf: 18, k: 0.02, fur: true, ro: 0.88 });
    for (let i = 0; i < 13; i++) { const u = i / 12, x = 0.05 + u * 0.6, l = 0.24 + u * 0.1 + (u > 0.62 ? (u - 0.62) * 0.55 : 0), a = u > 0.55 ? (u - 0.55) * 2.6 : 0; b.add(ext([[-0.028, 0], [0.028, 0], [0.034, -l * 0.7], [0.006, -l], [-0.026, -l * 0.8]], 0.006, 0.002), i % 2 ? dark : c, { p: [x * s, 0.03 - (i % 2) * 0.006 + u * 0.01, 0.06 - u * 0.05], r: [-PI / 2, 0, a * s], ro: 0.9 }); }
  });
  return {
    nodes: [
      { name: 'body', p: [0, 1.6, 0], geo: mesh((b) => b.body([L([0, 0.02, 0.12], [0, -0.01, -0.12], 0.115, 0.085, c), L([0, -0.04, 0.12], [0, -0.05, -0.04], 0.1, 0.075, belly), L([0, 0.05, 0.18], [0, 0.08, 0.25], 0.08, 0.07, headC || c)], { h: 0.022, n: 0.018, nf: 18, k: 0.04, fur: true, ro: 0.9, mott: [dark, 11, 0.6], tuft: 0.036, dens: 2 })
        .add(box(0.09, 0.035, 0.13, 0.01), '#2b2f2b', { p: [0, 0.12, -0.0], me: 0.4 }).add(cyl(0.009, 0.01, 0.2, 7), '#121415', { p: [0, -0.15, 0.1], r: [PI / 2, 0, 0], me: 0.8 }).add(box(0.012, 0.008, 0.05, 0), TEAL, { p: [0, 0.14, 0.0], e: TEAL, ei: 3.5 }).pair(taper([[0.05, -0.1, -0.06], [0.055, -0.19, -0.08], [0.055, -0.22, -0.02]], 0.017, 0.008, 6, 5), '#7a6426')) },
      { name: 'head', parent: 'body', p: [0, 0.1, 0.26], geo: mesh((b) => { const r = owl ? 0.098 : 0.068; b.body([L([0, 0.03, 0], [0, 0.04, 0.02], r, r, headC || c, { s: [1.02, 1, 1] }), ...(owl ? [L([0.04, 0.04, 0.075], null, 0.045, 0.045, belly, { pair: true, s: [1, 1, 0.45] }), L([0.06, 0.12, 0.0], [0.09, 0.185, -0.015], 0.024, 0.005, dark, { pair: true, k: 0.01 })] : [L([0.026, 0.066, 0.045], [0.04, 0.062, 0.02], 0.014, 0.012, dark, { pair: true, k: 0.008 })]), L([owl ? 0.036 : 0.036, 0.046, owl ? 0.1 : 0.058], null, owl ? 0.018 : 0.012, 0.012, '#0b0807', { cut: true, pair: true, k: 0.006 })], { h: 0.0125, n: 0.008, nf: 26, k: 0.02, fur: true, ro: 0.9, mott: [dark, 14, 0.45], tuft: 0.012 }).pair(sph(owl ? 0.011 : 0.0075, 8, 6), '#a8741a', { p: [0.036, 0.046, owl ? 0.095 : 0.053], ro: 0.3 }).add(taper(owl ? [[0, 0.03, 0.09], [0, 0.015, 0.125], [0, -0.012, 0.128]] : [[0, 0.035, 0.05], [0, 0.036, 0.105], [0, 0.0, 0.135]], owl ? 0.014 : 0.024, 0.003, 8, 6), owl ? '#4a4334' : '#b08a2c', { ro: 0.4 }); }) },
      { name: 'wingL', parent: 'body', p: [-0.085, 0.05, 0.06], geo: wing(-1) }, { name: 'wingR', parent: 'body', p: [0.085, 0.05, 0.06], geo: wing(1) },
      { name: 'tail', parent: 'body', p: [0, 0, -0.16], geo: mesh((b) => { for (let i = -2; i <= 2; i++) b.add(ext([[-0.024, 0], [0.024, 0], [0.032, -0.22], [0, -0.25], [-0.03, -0.22]], 0.006, 0.002), owl || i % 2 ? dark : headC || c, { p: [i * 0.018, 0.004 * Math.abs(i), 0], r: [-PI / 2, 0, -i * 0.13], ro: 0.9 }); }) },
    ],
    pose(n, s, t) { const f = sin(t * (owl ? 6 : 5) + s.seed), g = f * 0.42; n.body.position.y += sin(t * 1.7 + s.seed) * 0.08 - f * 0.04; n.body.rotation.set(0.05 + Math.min(1, s.speed / 120) * 0.22, 0, -s.turn * 0.4); n.wingL.rotation.z = -g - 0.12; n.wingR.rotation.z = g + 0.12; n.head.rotation.x = -n.body.rotation.x; n.tail.rotation.x = f * 0.08; },
  };
}

// A Navy medic dolphin in a hover cradle: rotor pods, plasma packs, scanner.
function dolphin() {
  const c = '#56646c', belly = '#a3abab', dark = '#353f46', MED = '#58d8a4';
  const fin = (s) => mesh((b) => b.add(ext([[0, 0.06], [0.24 * s, -0.12], [0.2 * s, -0.17], [0, -0.07]], 0.018, 0.008), dark, { r: [-PI / 2, 0, 0], ro: 0.35 }));
  return {
    nodes: [
      { name: 'body', p: [0, 1.15, 0], geo: mesh((b) => { b.body([L([0, 0, 0.3], [0, 0.015, 0.02], 0.125, 0.165, c), L([0, 0.015, 0.02], [0, 0.02, -0.34], 0.165, 0.1, c), L([0, 0.0, 0.36], [0, -0.012, 0.47], 0.1, 0.06, c), L([0, -0.03, 0.46], [0, -0.04, 0.6], 0.036, 0.022, c), L([0, -0.052, 0.44], [0, -0.056, 0.57], 0.026, 0.017, belly), L([0, -0.07, 0.28], [0, -0.08, -0.12], 0.1, 0.1, belly), L([0, 0.15, -0.0], [0, 0.29, -0.13], 0.04, 0.01, dark, { s: [0.5, 1, 1] }), L([0.028, -0.043, 0.46], [0.012, -0.046, 0.62], 0.004, 0.004, '#10110f', { cut: true, pair: true, k: 0.003 }), L([0.092, 0.012, 0.37], null, 0.013, 0.013, '#0b0c0c', { cut: true, pair: true, k: 0.006 })], { h: 0.021, n: 0.004, k: 0.04, ro: 0.36, mott: [dark, 4, 0.5] })
        .pair(sph(0.009, 7, 5), '#0a0908', { p: [0.09, 0.012, 0.37], ro: 0.08 }).add(tor(0.182, 0.017, 6, 24), '#4b4c42', { p: [0, 0.01, 0.1], me: 0.4, ro: 0.6 }).add(tor(0.165, 0.015, 6, 24), '#4b4c42', { p: [0, 0.015, -0.14], me: 0.4, ro: 0.6 }).pair(box(0.035, 0.035, 0.34, 0.008), '#33372f', { p: [0.19, 0.0, -0.02], me: 0.5 })
        .pair(box(0.075, 0.13, 0.15, 0.02), '#8d8674', { p: [0.215, -0.075, -0.02], ro: 0.8 }).pair(box(0.01, 0.075, 0.024, 0), MED, { p: [0.256, -0.075, -0.02], e: MED, ei: 1.8 }).pair(box(0.01, 0.024, 0.075, 0), MED, { p: [0.256, -0.075, -0.02], e: MED, ei: 1.8 }).pair(box(0.2, 0.02, 0.03, 0.005), '#33372f', { p: [0.27, 0.06, 0.08] }); }) },
      ...[['rotL', -0.38], ['rotR', 0.38]].map(([name, x]) => ({ name, parent: 'body', p: [x, 0.08, 0.08], geo: mesh((b) => { b.add(tor(0.13, 0.014, 6, 22), '#3b3f38', { r: [PI / 2, 0, 0], me: 0.4 }).add(cyl(0.025, 0.03, 0.05, 8), '#1c1f1e'); for (let i = 0; i < 3; i++) b.add(box(0.24, 0.005, 0.022, 0), '#15171a', { r: [0.12, (i / 3) * PI, 0] }); }) })),
      { name: 'finL', parent: 'body', p: [-0.12, -0.06, 0.2], geo: fin(-1) }, { name: 'finR', parent: 'body', p: [0.12, -0.06, 0.2], geo: fin(1) },
      { name: 'tail', parent: 'body', p: [0, 0.02, -0.33], geo: mesh((b) => b.body([L([0, 0, 0.03], [0, 0.0, -0.3], 0.1, 0.034, c)], { h: 0.022, k: 0.02, ro: 0.36, mott: [dark, 4, 0.5] })) }, { name: 'fluke', parent: 'tail', p: [0, 0, -0.3], geo: mesh((b) => b.add(ext([[0, 0.06], [0.22, -0.08], [0.235, -0.15], [0, -0.075], [-0.235, -0.15], [-0.22, -0.08]], 0.02, 0.008), dark, { r: [-PI / 2, 0, 0], ro: 0.35 })) },
    ],
    pose(n, s, t) { const k = 1 + Math.min(1.2, s.speed / 80), f = sin(t * 2.6 * k + s.seed); n.body.position.y += sin(t * 1.6 + s.seed) * 0.07; n.body.rotation.set(0.06 + Math.min(1, s.speed / 100) * 0.12 + f * 0.03, 0, -s.turn * 0.5); n.tail.rotation.x = -f * 0.2; n.fluke.rotation.x = -sin(t * 2.6 * k + s.seed - 0.9) * 0.3; n.finL.rotation.z = 0.35; n.finR.rotation.z = -0.35; n.rotL.rotation.y = t * 38; n.rotR.rotation.y = -t * 38; },
  };
}

export const companionDefs = {
  dog: () => quadruped({ c: '#5a4630', belly: '#8a6c45', dark: '#1f1a16', H: 0.64, len: 0.62, neck: [0.17, 0.15], ear: { h: 0.085, w: 0.03, t: 0.012 }, tail: { l: 0.4, d: -0.24, r: 0.045 } }),
  wolf: () => quadruped({ c: '#5f6468', belly: '#94968f', dark: '#2c2f33', H: 0.74, len: 0.7, g: 1.1, lg: 1.05, hd: 1.12, sn: 1.1, neck: [0.13, 0.19], ruff: 0.18, ear: { h: 0.075, w: 0.03, t: 0.012 }, tail: { l: 0.44, d: -0.26, r: 0.062, tip: '#2c2f33' }, eye: '#b08a30' }),
  bear: () => quadruped({ c: '#4a3424', belly: '#5c412c', dark: '#2a1d15', H: 0.94, len: 0.92, g: 1.95, lg: 1.75, hd: 1.75, sn: 0.92, neck: [0.1, 0.27], bear: true, muzzle: '#7a5a3c', ear: { round: 1 }, tail: { l: 0.09, d: -0.03, r: 0.045 }, eye: '#1c110a' }),
  fox: () => quadruped({ c: '#9c4a1e', belly: '#b8a88e', dark: '#2a1a14', H: 0.46, len: 0.52, g: 0.72, lg: 0.62, hd: 0.86, sn: 1.05, neck: [0.11, 0.13], ear: { h: 0.105, w: 0.034, t: 0.02 }, tail: { l: 0.5, d: -0.12, r: 0.075, tip: '#b8a88e' }, eye: '#b0761c' }),
  fennec: () => quadruped({ c: '#b08c5c', belly: '#c9b793', dark: '#6e5232', H: 0.36, len: 0.4, g: 0.6, lg: 0.5, hd: 0.8, sn: 0.72, neck: [0.09, 0.1], ear: { h: 0.23, w: 0.05, t: 0.075 }, tail: { l: 0.34, d: -0.1, r: 0.05, tip: '#2a1d15' }, eye: '#2a180c' }),
  eagle: () => bird({ c: '#3f2c1c', belly: '#4f3823', dark: '#1f150e', headC: '#b9b2a2' }), owl: () => bird({ c: '#6a5c48', belly: '#a3967c', dark: '#342b20', owl: true }), dolphin,
};
