// Sculpting: bodies are described as blended volumes (tapered limbs, carved sockets, noise), then
// turned into meshes with surface nets. Crease shadowing is baked into the vertex colours.
import * as THREE from 'three';

const hash = (x, y, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 - 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const sm = (t) => t * t * (3 - 2 * t);
export function noise3(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash(X, Y, Z), hash(X + 1, Y, Z), u), L(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v), L(L(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), L(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v), w);
}

// Prims: L(a, b, r, r2, colour, opts) = tapered limb. opts: k blend, s [x,y,z] squash about a,
// cut (carve instead of add), pair (mirror to -x), ro, me, e/ei emission.
// Distance to the nearest edge between random cells: cracked plates for stone and slag.
function cracks(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = 9, b = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const u = X + i, v = Y + j, w = Z + k, dx = u + hash(u, v, w) - x, dy = v + hash(u + 57, v, w) - y, dz = w + hash(u, v + 91, w) - z, d = dx * dx + dy * dy + dz * dz; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.sqrt(b) - Math.sqrt(a); }
export const L = (a, b, r, r2, c, o = {}) => ({ a, b: b || a, r, r2: r2 ?? r, c, ...o });

export function sculpt(list, grade, { h = 0.03, k = 0.04, n = 0, nf = 9, ao = 1, mott = null, fur = false, ro = 0.75, floor = null, plates = 0, depth = 0.1 } = {}) {
  const P = [];
  for (const p of list) { P.push(p); if (p.pair) P.push({ ...p, a: [-p.a[0], p.a[1], p.a[2]], b: [-p.b[0], p.b[1], p.b[2]] }); }
  const prep = (p, i) => { const s = p.s || [1, 1, 1], x = (p.b[0] - p.a[0]) / s[0], y = (p.b[1] - p.a[1]) / s[1], z = (p.b[2] - p.a[2]) / s[2], l = x * x + y * y + z * z; return { ...p, i, q: p.k ?? (p.cut ? 0.015 : k), ax: p.a[0], ay: p.a[1], az: p.a[2], ix: 1 / s[0], iy: 1 / s[1], iz: 1 / s[2], bx: x, by: y, bz: z, il: l > 1e-9 ? 1 / l : 0, dr: p.r2 - p.r, m: Math.min(s[0], s[1], s[2]) }; };
  const adds = P.filter((p) => !p.cut).map(prep), cuts = P.filter((p) => p.cut).map(prep);
  const one = (p, x, y, z) => {
    x = (x - p.ax) * p.ix; y = (y - p.ay) * p.iy; z = (z - p.az) * p.iz; let t = (x * p.bx + y * p.by + z * p.bz) * p.il; t = t < 0 ? 0 : t > 1 ? 1 : t; x -= p.bx * t; y -= p.by * t; z -= p.bz * t;
    return (Math.sqrt(x * x + y * y + z * z) - p.r - p.dr * t) * p.m;
  };
  const f = (x, y, z, list = adds) => {
    let d = 1e3;
    for (let i = 0; i < list.length; i++) { const p = list[i], e = one(p, x, y, z), q = p.q, w = 0.5 + (0.5 * (e - d)) / q; d = w >= 1 ? d : w <= 0 ? e : e * (1 - w) + d * w - q * w * (1 - w); }
    for (let i = 0; i < cuts.length; i++) { const p = cuts[i], e = -one(p, x, y, z), q = p.q, w = 0.5 - (0.5 * (e - d)) / q; d = w >= 1 ? d : w <= 0 ? e : e * (1 - w) + d * w + q * w * (1 - w); }
    if (n && d < 0.12 && d > -0.12) d += (noise3(x * nf + 9, y * nf, z * nf) - 0.5) * n + (noise3(x * nf * 2.6, y * nf * 2.6, z * nf * 2.6 + 5) - 0.5) * n * 0.45;
    if (plates && d < 0.2 && d > -0.2) { const c = cracks(x * plates + noise3(x * 3, y * 3, z * 3) * 0.35, y * plates, z * plates); d += depth * (1 - Math.min(1, c / 0.2)) ** 1.5 - depth * 0.35; }
    return d;
  };
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of adds) for (const q of [p.a, p.b]) for (let i = 0; i < 3; i++) { const r = Math.max(p.r, p.r2) * (p.s ? Math.max(1, p.s[i]) : 1) + n + h * 2; lo[i] = Math.min(lo[i], q[i] - r); hi[i] = Math.max(hi[i], q[i] + r); }
  if (floor !== null) lo[1] = Math.max(lo[1], floor);
  const N = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = N, V = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  // Coarse pass first: blocks clearly inside or outside are never sampled in detail, and the rest
  // only look at the limbs close enough to matter.
  const B = 4, rad = B * h * 0.87, reach = rad * 1.35 + n + 0.01, bx = Math.ceil(nx / B), by = Math.ceil(ny / B), near = [], bid = (x, y, z) => ((x / B) | 0) + bx * (((y / B) | 0) + by * ((z / B) | 0)), ds = new Float32Array(adds.length);
  for (let z = 0; z < nz; z += B) for (let y = 0; y < ny; y += B) for (let x = 0; x < nx; x += B) {
    const px = lo[0] + (x + 1.5) * h, py = lo[1] + (y + 1.5) * h, pz = lo[2] + (z + 1.5) * h, c = f(px, py, pz), far = Math.abs(c) > reach; let list;
    if (!far) { let m = 1e3; adds.forEach((p, i) => { ds[i] = one(p, px, py, pz); m = Math.min(m, ds[i]); }); list = near[bid(x, y, z)] = adds.filter((p, i) => ds[i] < m + rad * 2 + 0.12 + (p.k ?? k)); }
    for (let c2 = z; c2 < Math.min(nz, z + B); c2 += 2) for (let b2 = y; b2 < Math.min(ny, y + B); b2 += 2) for (let a2 = x; a2 < Math.min(nx, x + B); a2 += 2) {
      let c1 = c, skip = far; if (!far) { c1 = f(lo[0] + (a2 + 0.5) * h, lo[1] + (b2 + 0.5) * h, lo[2] + (c2 + 0.5) * h, list); skip = Math.abs(c1) > h * 3.2 + n * 0.5; }
      for (let k2 = c2; k2 < Math.min(nz, c2 + 2); k2++) for (let j = b2; j < Math.min(ny, b2 + 2); j++) for (let i = a2; i < Math.min(nx, a2 + 2); i++) V[id(i, j, k2)] = skip ? c1 : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k2 * h, list);
    }
  }
  const vi = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], own = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], co = [], v = new Float32Array(8);
  for (let i = 0; i < 8; i++) co.push([i & 1, (i >> 1) & 1, i >> 2]);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let neg = 0; for (let q = 0; q < 8; q++) if ((v[q] = V[id(x + (q & 1), y + ((q >> 1) & 1), z + (q >> 2))]) < 0) neg++; if (!neg || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, c = 0; for (const [a, b] of E) { if (v[a] < 0 === v[b] < 0) continue; const t = v[a] / (v[a] - v[b]); sx += co[a][0] + (co[b][0] - co[a][0]) * t; sy += co[a][1] + (co[b][1] - co[a][1]) * t; sz += co[a][2] + (co[b][2] - co[a][2]) * t; c++; }
    vi[id(x, y, z)] = pos.length / 3; own.push(near[bid(x, y, z)] || adds); pos.push(lo[0] + (x + sx / c) * h, lo[1] + (y + sy / c) * h, lo[2] + (z + sz / c) * h);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = V[id(x, y, z)] < 0;
    if (s !== V[id(x + 1, y, z)] < 0) quad(vi[id(x, y - 1, z - 1)], vi[id(x, y, z - 1)], vi[id(x, y - 1, z)], vi[id(x, y, z)], !s);
    if (s !== V[id(x, y + 1, z)] < 0) quad(vi[id(x - 1, y, z - 1)], vi[id(x - 1, y, z)], vi[id(x, y, z - 1)], vi[id(x, y, z)], !s);
    if (s !== V[id(x, y, z + 1)] < 0) quad(vi[id(x - 1, y - 1, z)], vi[id(x, y - 1, z)], vi[id(x - 1, y, z)], vi[id(x, y, z)], !s);
  }
  // Normals and crease shadows read the volume that was just sampled.
  const at = (x, y, z) => { x = Math.max(0, Math.min(nx - 1.001, (x - lo[0]) / h)); y = Math.max(0, Math.min(ny - 1.001, (y - lo[1]) / h)); z = Math.max(0, Math.min(nz - 1.001, (z - lo[2]) / h)); const X = x | 0, Y = y | 0, Z = z | 0, u = x - X, v = y - Y, w = z - Z, i = X + nx * (Y + ny * Z), j = i + nx, k = i + nx * ny, q = k + nx; const a = V[i] + (V[i + 1] - V[i]) * u, b = V[j] + (V[j + 1] - V[j]) * u, c = V[k] + (V[k + 1] - V[k]) * u, d = V[q] + (V[q + 1] - V[q]) * u, e = a + (b - a) * v; return e + (c + (d - c) * v - e) * w; };
  const m = pos.length / 3, nor = new Float32Array(m * 3), col = new Float32Array(m * 3), em = new Float32Array(m * 3), mr = new Float32Array(m * 2), eps = h * 0.75, cols = adds.map((p) => grade(p.c)), ems = adds.map((p) => (p.e ? new THREE.Color(p.e).multiplyScalar((p.ei ?? 2) * 0.62) : null)), mc = mott && grade(mott[0]);
  for (let i = 0; i < m; i++) {
    const Q = own[i], x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let gx = at(x + eps, y, z) - at(x - eps, y, z), gy = at(x, y + eps, z) - at(x, y - eps, z), gz = at(x, y, z + eps) - at(x, y, z - eps); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; nor.set([gx, gy, gz], i * 3);
    let oc = 0; for (let q = 1; q < 4; q++) { const d = q * 0.04; oc += (d - at(x + gx * d, y + gy * d, z + gz * d)) / d / (q + 0.5); } const a = Math.max(0.18, 1 - Math.max(0, oc) * 0.62 * ao);
    let r = 0, g = 0, b = 0, w = 0, R = 0, M = 0, er = 0, eg = 0, eb = 0; for (const p of Q) { const j = p.i, q = Math.exp(-Math.max(-0.05, one(p, x, y, z)) * (p.sharp ? 220 : 70)); w += q; r += cols[j].r * q; g += cols[j].g * q; b += cols[j].b * q; R += (p.ro ?? ro) * q; M += (p.me ?? 0) * q; if (ems[j]) { er += ems[j].r * q; eg += ems[j].g * q; eb += ems[j].b * q; } }
    r /= w; g /= w; b /= w; if (mc) { const t = Math.max(0, Math.min(1, (noise3(x * mott[1] + 3, y * mott[1], z * mott[1]) - 0.5) * 4 + 0.5)) * mott[2]; r += (mc.r - r) * t; g += (mc.g - g) * t; b += (mc.b - b) * t; }
    for (const p of cuts) { if (!p.c) continue; const t = Math.max(0, 1 - Math.abs(one(p, x, y, z)) / 0.022), c2 = p._c || (p._c = grade(p.c)); r += (c2.r - r) * t; g += (c2.g - g) * t; b += (c2.b - b) * t; }
    col.set([r * a, g * a, b * a], i * 3); em.set([er / w, eg / w, eb / w], i * 3); mr[i * 2] = M / w; mr[i * 2 + 1] = Math.min(0.99, R / w) + (fur ? 1 : 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aEmit', new THREE.BufferAttribute(em, 3)); g.setAttribute('aMR', new THREE.BufferAttribute(mr, 2)); g.setIndex(idx); return g;
}
