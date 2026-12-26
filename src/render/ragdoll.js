// Bodies with weight. When something dies its pose is handed, part by part, to small rigid bodies
// joined at the same pivots the animation used. Position-based solver, a few substeps, no
// allocations per frame; bodies that settle go to sleep and cost nothing.
import * as THREE from 'three';
import { mesh, ico, cyl, jitter } from './kit.js';

export const stumpDef = () => ({ nodes: [{ name: 's', geo: mesh((b) => { b.add(jitter(ico(0.085, 1), 0.05, 4), '#3d0a08', { ro: 0.28, flat: true }); b.add(jitter(ico(0.05, 1), 0.03, 9), '#6a1410', { ro: 0.25, p: [0.03, 0.045, 0.01], flat: true }); b.add(cyl(0.022, 0.026, 0.12, 6), '#b8a988', { ro: 0.6, p: [-0.01, 0.07, 0] }); }) }] });

const G = 15, SUB = 4, V3 = THREE.Vector3, _p = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _m = new THREE.Matrix4(), _c = new V3(), _h = new V3();
const R = (a, b) => a + Math.random() * (b - a);
const LIMP = { head: 0.8, tail: 1.4, sac: 0.5 }; // how far a joint may swing from the pose it died in

class Body {
  constructor(part, i, mat, hide) {
    this.i = i; this.name = part.name; mat.decompose(_p, _q, _s); const bb = part.m.geometry.boundingBox || (part.m.geometry.computeBoundingBox(), part.m.geometry.boundingBox); bb.getCenter(_c).multiply(_s); bb.getSize(_h).multiply(_s).multiplyScalar(0.5);
    this.cx = _c.x; this.cy = _c.y; this.cz = _c.z; this.hx = Math.max(0.03, _h.x * 0.78); this.hy = Math.max(0.03, _h.y * 0.86); this.hz = Math.max(0.03, _h.z * 0.78); this.s = _s.clone(); this.r = Math.hypot(this.hx, this.hy, this.hz);
    this.vol = this.hx * this.hy * this.hz; const m = Math.max(0.35, Math.min(30, this.vol * 260)); this.im = 1 / m; this.ii = 1 / (0.30 * m * this.r * this.r);
    this.qx = _q.x; this.qy = _q.y; this.qz = _q.z; this.qw = _q.w; const o = this.rot(this.cx, this.cy, this.cz, T0); this.x = _p.x + o[0]; this.y = _p.y + o[1]; this.z = _p.z + o[2]; this.ox = _p.x; this.oy = _p.y; this.oz = _p.z; // o*: the pivot
    this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0; this.px = this.py = this.pz = this.sx = this.sy = this.sz = this.sw = 0; this.hit = 0; this.par = null; this.loose = false; this.a = null; this.mat = new THREE.Matrix4(); this.sync();
  }
  rot(x, y, z, o) { const { qx, qy, qz, qw } = this, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); o[0] = x + qw * tx + qy * tz - qz * ty; o[1] = y + qw * ty + qz * tx - qx * tz; o[2] = z + qw * tz + qx * ty - qy * tx; return o; }
  inv(x, y, z, o) { this.qx = -this.qx; this.qy = -this.qy; this.qz = -this.qz; this.rot(x, y, z, o); this.qx = -this.qx; this.qy = -this.qy; this.qz = -this.qz; return o; }
  spin(x, y, z) { const { qx, qy, qz, qw } = this; let a = qx + 0.5 * (x * qw + y * qz - z * qy), b = qy + 0.5 * (y * qw + z * qx - x * qz), c = qz + 0.5 * (z * qw + x * qy - y * qx), d = qw - 0.5 * (x * qx + y * qy + z * qz); const l = 1 / Math.sqrt(a * a + b * b + c * c + d * d); this.qx = a * l; this.qy = b * l; this.qz = c * l; this.qw = d * l; }
  sync() { const o = this.rot(this.cx, this.cy, this.cz, T0); this.mat.compose(_p.set(this.x - o[0], this.y - o[1], this.z - o[2]), _q.set(this.qx, this.qy, this.qz, this.qw), this.s); }
}
const T0 = [0, 0, 0], T1 = [0, 0, 0], T2 = [0, 0, 0];

export class Ragdolls {
  constructor(cap) { this.cap = cap; this.list = []; this.time = 0; this.boxes = []; }
  clear() { this.list.length = 0; }
  // rig must hold the pose to capture (Rig.place). opts: vx, vz carry; ang, pow the blow; blast {x,z,r}; tear 0..1 chance per limb.
  spawn(rig, o) {
    const bodies = [], byNode = new Map();
    rig.parts.forEach((p, i) => { if (!rig.shown(p.o)) return; const b = new Body(p, i, p.o.matrixWorld); bodies.push(b); byNode.set(p.o, b); });
    if (!bodies.length) return null; let main = null; const up = (n) => { for (let q = n.parent; q && q !== rig.root; q = q.parent) if (byNode.has(q)) return byNode.get(q); return null; };
    for (const [n, b] of byNode) { b.par = up(n); if (!b.par && (!main || b.vol > main.vol)) main = b; }
    const d = { rig, bodies, main, t: 0, calm: 0, sleep: false, fade: 0, burn: o.burn || 0, life: o.life || Infinity, col: o.col, tint: o.tint || 0.62, cuts: [], pool: 0, bled: 0, keep: !!o.keep };
    for (const b of bodies) {
      if (b === main) continue; b.par ||= main; if (/orbit|staff|^gun/.test(b.name)) { b.loose = true; continue; }
      const j = b.par; b.a = [...j.inv(b.ox - j.x, b.oy - j.y, b.oz - j.z, T1), ...b.inv(b.ox - b.x, b.oy - b.y, b.oz - b.z, T2)]; b.lim = (LIMP[b.name] ?? 1.15) * (o.loose || 1); b.rel = relq(j, b); if (Math.random() < (o.tear || 0)) this.cut(d, b);
    }
    const c = Math.cos(o.ang || 0), s = Math.sin(o.ang || 0), k = o.pow || 1;
    for (const b of bodies) {
      const high = Math.min(1.4, b.y / Math.max(0.6, main.y)); b.vx = (o.vx || 0) + c * k * 2.5 * high * R(0.8, 1.2); b.vz = (o.vz || 0) + s * k * 2.5 * high * R(0.8, 1.2); b.vy = k * R(0.2, 0.9); b.wx = s * k * 2.2 + R(-1.5, 1.5); b.wz = -c * k * 2.2 + R(-1.5, 1.5); b.wy = R(-2, 2);
      if (b.loose) { b.vx += c * k * R(0.5, 3) + R(-1.6, 1.6); b.vz += s * k * R(0.5, 3) + R(-1.6, 1.6); b.vy += R(1.6, 4.2); b.wx += R(-9, 9); b.wy += R(-9, 9); b.wz += R(-9, 9); }
    }
    this.list.push(d); if (o.blast) this.push(o.blast.x, o.blast.z, o.blast.r, 8.5, d); return d;
  }
  cut(d, b) { if (b.loose || !b.a) return; b.loose = true; const A = b.a; if (d.col && b.vol > 0.0004) { d.cuts.push({ b: b.par, x: A[0], y: A[1], z: A[2], k: 1 }, { b, x: A[3], y: A[4], z: A[5], k: -1 }); } }
  // A limb torn off something that is still walking.
  limb(rig, names, o) {
    const keep = rig.shown; rig.shown = (n) => { for (let q = n; q && q !== rig.root; q = q.parent) { if (!q.visible) return false; if (q === rig.n[names]) return true; } return false; };
    const d = this.spawn(rig, o); rig.shown = keep; if (!d) return null; d.minor = true; const b = d.main, v = b.inv(b.ox - b.x, b.oy - b.y, b.oz - b.z, T1); if (d.col) d.cuts.push({ b, x: v[0], y: v[1], z: v[2], k: -1 }); b.vy += 3; b.wx += R(-10, 10); b.wz += R(-10, 10); return d;
  }
  push(x, z, r, power, only = null) {
    for (const d of only ? [only] : this.list) { const q = Math.hypot(d.main.x - x, d.main.z - z); if (q > r * 1.25) continue; d.sleep = false; d.calm = 0;
      for (const b of d.bodies) { const dx = b.x - x, dz = b.z - z, l = Math.hypot(dx, dz) || 0.1, k = Math.max(0.12, 1 - l / (r * 1.3)) * power * R(0.75, 1.2); b.vx += dx / l * k; b.vz += dz / l * k; b.vy += k * 0.62; b.wx += R(-1, 1) * k; b.wy += R(-0.6, 0.6) * k; b.wz += R(-1, 1) * k; }
      if (power > 5) for (const b of d.bodies) if (b !== d.main && !b.loose && Math.random() < 0.30) this.cut(d, b); }
  }
  // Boots and paws shove what they step on.
  nudge(x, z, r, vx, vz) { if (vx * vx + vz * vz < 1) return; for (const d of this.list) { if (Math.abs(d.main.x - x) > 3 || Math.abs(d.main.z - z) > 3) continue; for (const b of d.bodies) { const dx = b.x - x, dz = b.z - z; if (dx * dx + dz * dz > r * r || b.y > 1.2) continue; b.vx += (vx * 0.55 - b.vx) * 0.25 * Math.min(1, b.im * 3); b.vz += (vz * 0.55 - b.vz) * 0.25 * Math.min(1, b.im * 3); d.sleep = false; d.calm = 0; } } }

  step(dt, hooks) {
    if (dt <= 0) return; dt = Math.min(dt, 1 / 30); const h = dt / SUB, L = this.list; let full = 0; for (const d of L) if (!d.minor && !d.fade) full++;
    for (const d of L) { d.t += dt; if (d.t > d.life) d.fade = Math.max(d.fade, 0.001); if (!d.minor && !d.keep && full > this.cap && !d.fade) { d.fade = 0.001; full--; } if (d.minor && d.t > 25 && !d.fade) d.fade = 0.001; if (d.fade) d.fade += dt / 1.1; }
    if (L.some((d) => d.fade >= 1)) this.list = L.filter((d) => d.fade < 1);
    for (const d of this.list) { if (d.sleep) continue; for (let i = 0; i < SUB; i++) this.sub(d, h); let e = 0; for (const b of d.bodies) { b.sync(); e = Math.max(e, b.vx * b.vx + b.vy * b.vy + b.vz * b.vz + (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz) * b.r * b.r); } d.calm = e < 0.12 ? d.calm + dt : 0; if (d.calm > 0.5 || d.t > 9 && e < 1) { d.sleep = true; for (const b of d.bodies) b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; } hooks?.(d, dt, e); }
  }
  sub(d, h) {
    const B = d.bodies;
    for (const b of B) { b.vy -= G * h; let v = Math.hypot(b.vx, b.vy, b.vz); if (v > 16) { v = 16 / v; b.vx *= v; b.vy *= v; b.vz *= v; } v = Math.hypot(b.wx, b.wy, b.wz); if (v > 16) { v = 16 / v; b.wx *= v; b.wy *= v; b.wz *= v; } b.px = b.x; b.py = b.y; b.pz = b.z; b.sx = b.qx; b.sy = b.qy; b.sz = b.qz; b.sw = b.qw; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.spin(b.wx * h, b.wy * h, b.wz * h); b.hit = 0; }
    for (let it = 0; it < 2; it++) for (const b of B) if (b.a && !b.loose) { bend(b.par, b); joint(b.par, b, b.a); }
    for (const b of B) {
      if (b.y - b.r < 0.02) for (let k = 0; k < 8; k++) { const o = b.rot(k & 1 ? b.hx : -b.hx, k & 2 ? b.hy : -b.hy, k & 4 ? b.hz : -b.hz, T0), pen = 0.015 - (b.y + o[1]); if (pen <= 0) continue; const ax = -o[2], az = o[0], w = b.im + b.ii * (ax * ax + az * az), l = pen / w; b.y += l * b.im; b.spin(ax * l * b.ii, 0, az * l * b.ii); b.hit++; }
      for (const q of this.boxes) { if (b.y > q.h) continue; const dx = b.x - q.x, dz = b.z - q.z, u = dx * q.c + dz * q.s, v = -dx * q.s + dz * q.c, m = Math.min(b.r, 0.22), pu = q.l + m - Math.abs(u), pv = q.w + m - Math.abs(v); if (pu <= 0 || pv <= 0) continue; if (pv < pu) { const k = Math.sign(v) * pv; b.x -= q.s * k; b.z += q.c * k; } else { const k = Math.sign(u) * pu; b.x += q.c * k; b.z += q.s * k; } b.hit++; }
    }
    // Torsos rest on torsos, so a killing ground turns into a heap.
    const a = d.main; if (!d.minor) for (const o of this.list) { if (o === d || o.minor || o.fade > 0.3) continue; const b = o.main, dx = a.x - b.x, dy = (a.y - b.y) * 1.25, dz = a.z - b.z, r = (Math.min(a.r, 0.62) + Math.min(b.r, 0.62)) * 0.62, q = dx * dx + dy * dy + dz * dz; if (q >= r * r || q < 1e-6) continue; const l = Math.sqrt(q), k = (r - l) / l * 0.3; a.x += dx * k; a.y += Math.abs(dy) * k + 0.001; a.z += dz * k; a.hit++; }
    const ih = 1 / h;
    for (const b of B) {
      b.vx = (b.x - b.px) * ih; b.vy = (b.y - b.py) * ih; b.vz = (b.z - b.pz) * ih; // turn the change in orientation into spin
      const x = -b.sx, y = -b.sy, z = -b.sz, w = b.sw, { qx, qy, qz, qw } = b; let dx = qw * x + qx * w + qy * z - qz * y, dy = qw * y - qx * z + qy * w + qz * x, dz = qw * z + qx * y - qy * x + qz * w; const dw = qw * w - qx * x - qy * y - qz * z, k = (dw < 0 ? -2 : 2) * ih; b.wx = dx * k; b.wy = dy * k; b.wz = dz * k;
      const f = b.hit ? Math.exp(-h * (4 + b.hit * 1.3)) : 1 - h * 0.15, g = b.hit ? Math.exp(-h * 9) : 1 - h * 0.7; b.vx *= f; b.vz *= f; if (b.hit && b.vy > 0) b.vy *= 0.4; b.wx *= g; b.wy *= g; b.wz *= g;
    }
  }
  draw(stump, budget) {
    const fx = [0, 0, 0, 0], tint = [1, 1, 1, 0];
    for (const d of this.list) { const k = d.tint * (0.55 + 0.45 * Math.max(0, 1 - d.t / 2.5)) * (d.burn ? 1 - 0.6 * Math.min(1, d.t / 3) : 1); fx[0] = Math.max(0, 0.35 - d.t * 3); fx[1] = d.burn ? Math.max(0, 1 - d.t / 4) : 0; fx[2] = Math.min(1, d.fade); tint[0] = tint[1] = tint[2] = k; tint[3] = Math.max(0, 0.8 - d.t * 2.2);
      for (const b of d.bodies) d.rig.put(b.i, b.mat, fx, tint); tint[0] = tint[1] = tint[2] = 0.9; tint[3] = 1;
      for (const c of d.cuts) { const b = c.b, o = b.rot(c.x, c.y, c.z, T0), s = Math.min(2.6, 0.55 + b.s.x * 0.6) * (d.fade ? 1 - d.fade : 1); stump.put(0, _m.compose(_p.set(b.x + o[0], b.y + o[1], b.z + o[2]), _q.set(b.qx, b.qy, b.qz, b.qw), _s.set(s, s * c.k, s)), fx, tint); } }
  }
}
function relq(a, b) { const x = -a.qx, y = -a.qy, z = -a.qz, w = a.qw; return [w * b.qx + x * b.qw + y * b.qz - z * b.qy, w * b.qy - x * b.qz + y * b.qw + z * b.qx, w * b.qz + x * b.qy - y * b.qx + z * b.qw, w * b.qw - x * b.qx - y * b.qy - z * b.qz]; }
// Limits how far a limb may turn from the pose it died in.
function bend(a, b) {
  const r = relq(a, b), e = b.rel, x = -e[0], y = -e[1], z = -e[2], w = e[3]; let dx = r[3] * x + r[0] * w + r[1] * z - r[2] * y, dy = r[3] * y - r[0] * z + r[1] * w + r[2] * x, dz = r[3] * z + r[0] * y - r[1] * x + r[2] * w, dw = r[3] * w - r[0] * x - r[1] * y - r[2] * z; if (dw < 0) { dx = -dx; dy = -dy; dz = -dz; dw = -dw; }
  const s = Math.sqrt(dx * dx + dy * dy + dz * dz), an = 2 * Math.atan2(s, dw), over = an - b.lim; if (over <= 0 || s < 1e-5) return; const n = a.rot(dx / s, dy / s, dz / s, T0), k = Math.min(over, 0.5) * 0.6 / (a.ii + b.ii); a.spin(n[0] * k * a.ii, n[1] * k * a.ii, n[2] * k * a.ii); b.spin(-n[0] * k * b.ii, -n[1] * k * b.ii, -n[2] * k * b.ii);
}
function joint(a, b, A) {
  const p = a.rot(A[0], A[1], A[2], T0), q = b.rot(A[3], A[4], A[5], T1); let nx = a.x + p[0] - b.x - q[0], ny = a.y + p[1] - b.y - q[1], nz = a.z + p[2] - b.z - q[2]; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-6) return; nx /= l; ny /= l; nz /= l;
  const ax = p[1] * nz - p[2] * ny, ay = p[2] * nx - p[0] * nz, az = p[0] * ny - p[1] * nx, bx = q[1] * nz - q[2] * ny, by = q[2] * nx - q[0] * nz, bz = q[0] * ny - q[1] * nx, k = l / (a.im + b.im + a.ii * (ax * ax + ay * ay + az * az) + b.ii * (bx * bx + by * by + bz * bz));
  a.x -= nx * k * a.im; a.y -= ny * k * a.im; a.z -= nz * k * a.im; b.x += nx * k * b.im; b.y += ny * k * b.im; b.z += nz * k * b.im; const i = k * a.ii, j = k * b.ii; a.spin(-ax * i, -ay * i, -az * i); b.spin(bx * j, by * j, bz * j);
}
