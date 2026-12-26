// Draws the strip's moving parts: what falls from the sky, what you have to hold, what you already
// hold, and the way on. Teal is yours, red is theirs; every arrival marks its spot before it lands.
import * as THREE from 'three';
import { wx, wz, S, HZ, U, NOISE_GLSL } from './kit.js';
import { G, GLOW, SMOKE, FIRE, SPARK, rgb } from './fx.js';

const R = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const TEAL = rgb('#58d8c6'), RED = rgb('#e2402a'), BONE = rgb('#d8ccb0'), AMBER = rgb('#e8a23c'), FOE = [1.0, 0.30, 0.14];
const yawOf = (a) => Math.PI / 2 - a, cl = (v) => Math.max(0, Math.min(1, v)), ss = (v) => { v = cl(v); return v * v * (3 - 2 * v); };

export class Frontline {
  constructor(view) {
    this.v = view; this.clear();
    // The Zone itself, rolling up the strip behind you.
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { uTime: U.uTime, k: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vP; uniform float uTime, k; ${NOISE_GLSL} void main(){ vec2 q = vec2(vP.z * 0.10 + vP.x * 0.02, vP.y * 0.13 - uTime * 0.16); float n = fbm(q + fbm(q * 1.7 + uTime * 0.11) * 1.4); float top = 1.0 - smoothstep(0.25, 1.0, vUv.y + (n - 0.5) * 0.7); float side = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x); float a = smoothstep(0.22, 0.62, n) * top * side * k; float vein = pow(1.0 - abs(fbm(q * 2.4 + 7.0) * 2.0 - 1.0), 14.0); vec3 c = mix(vec3(0.030, 0.006, 0.008), vec3(0.20, 0.030, 0.020), n * n) + vec3(1.9, 0.26, 0.09) * vein * (1.0 - vUv.y) * 0.9; gl_FragColor = vec4(c, a * 0.72); }` });
    this.wall = [0, 1, 2].map((i) => { const g = new THREE.PlaneGeometry(HZ * 2 + 36, 17); g.translate(0, 8.4, 0); g.rotateY(-Math.PI / 2); const o = new THREE.Mesh(g, m); o.visible = false; o.renderOrder = 17 + i; o.frustumCulled = false; view.scene.add(o); return o; }); this.wallM = m; this.wallK = 0;
  }
  clear() { this.husks = []; this.later = []; }
  after(t, f) { this.later.push({ t, f }); }
  hush(x, z) { const p = this.v.eye || { x: 0, z: 0 }; return 1 / (1 + Math.max(0, Math.hypot(x - p.x, z - p.z) - 5) * 0.13); } // far away things shake less

  // Things you build come down too: hard, fast, and right where you asked.
  fall(born, now, h = 15) { const k = cl((now - born) / 0.34); return (1 - k * k) * h; }
  slam(x, z, r, col = [0.15, 0.14, 0.13]) {
    const v = this.v, h = this.hush(x, z); v.smoke(x, 0.1, z, 7 + r * 5, col, 0.8 + r * 0.3, 0.42, 0.6); v.debris(x, z, 5 + r * 4, [0.1, 0.09, 0.085], 3 + r, 0.1); v.sparks(x, 0.2, z, 6, [3.4, 2.2, 1.0], null, 7); v.ring(x, z, 1.2 + r, BONE, 0.32, 0.4); v.fluid?.burst(x, z, 1.4 + r, 9, 0); v.gfx.shake((0.10 + r * 0.10) * h);
  }
  event(t, d) {
    const v = this.v, X = d.x !== undefined ? wx(d.x) : 0, Z = d.y !== undefined ? wz(d.y) : 0;
    if (t === 'land') {
      const h = this.hush(X, Z), k = d.d.kind;
      if (k === 'pod' || k === 'boss') {
        const big = k === 'boss' ? 2.7 : 1; this.husks.push({ rig: 'pod', x: X, z: Z, s: big, yaw: d.d.id * 1.7, t: 0, life: k === 'boss' ? 3.8 : 1.1 });
        v.fluid?.burst(X, Z, 3.6 * big, 15, 8); v.fluid?.puff(X, Z, 1.8 * big, 0, 0.9, 0.35, 0.9); v.smoke(X, 0.3, Z, 10 * big, [0.075, 0.062, 0.058], 1.4 * big, 0.6, 1.2); v.debris(X, Z, 16 * big, [0.09, 0.08, 0.075], 8 + big * 2, 0.2); v.sparks(X, 0.4, Z, 22 * big, [4.4, 1.6, 0.5], null, 12); v.ring(X, Z, 4.2 * big, FOE, 0.42, 0.6);
        v.light(X, 1.6, Z, '#ff6a34', 60 * big, 11 * big, 0.36); v.decals.add(X, Z, 1.7 * big, [0.012, 0.010, 0.010], 0.8, 1); v.gfx.shake((k === 'boss' ? 0.9 : 0.34) * h);
      } else if (k === 'beacon') { this.slam(X, Z, 2.4); v.ring(X, Z, 9, TEAL, 0.9, 0.7); v.light(X, 3, Z, '#58d8c6', 60, 16, 0.6); }
      else { this.husks.push({ rig: 'chute', x: X, z: Z, s: 1, yaw: d.d.id, t: 0, life: 1.3 }); if (k !== 'ally') this.husks.push({ rig: 'crate', x: X, z: Z, s: 0.9, yaw: d.d.id * 2.1, t: 0, life: 7 }); v.smoke(X, 0.1, Z, 7, [0.15, 0.14, 0.13], 0.8, 0.34, 0.5); v.debris(X, Z, 4, [0.1, 0.09, 0.085], 3, 0.1); v.ring(X, Z, 2.2, TEAL, 0.5, 0.6); }
    } else if (t === 'packLand') v.smoke(X, 0.1, Z, 3, [0.15, 0.14, 0.13], 0.5, 0.26, 0.5);
    else if (t === 'place') { const r = { turret: 1.1, barricade: 1.2, platform: 0.8 }[d.kind] || 0.4; if (d.kind === 'charge') this.slam(X, Z, 0.2); else this.after(0.34, () => this.slam(X, Z, r)); }
    else if (t === 'opened') { v.ring(X, Z, 7, TEAL, 0.9, 0.7); v.light(X, 2.5, Z, '#58d8c6', 40, 14, 0.8); }
    else if (t === 'ringDone') { v.ring(X, Z, 6.5, TEAL, 0.8, 0.7); v.motes(X, Z, 16, [0.5, 2.2, 1.9]); }
    else if (t === 'zoneLost' || t === 'raid') v.gfx.shake(0.12);
    else if (t === 'barrel') { if (d.b.kind === 'egg') { v.gore(X, 0.6, Z, 16, [0.09, 0.03, 0.01]); v.debris(X, Z, 6, [0.2, 0.05, 0.03], 4); } else v.sparks(X, 0.8, Z, 12, [4.4, 2, 0.6]); }
    else if (t === 'wallHit') { if (d.flame) return; const c = d.acid || d.shadow; if (c) v.gore(X, 0.9, Z, 4, d.shadow ? [0.08, 0.02, 0.12] : [0.14, 0.18, 0.02], null, 0.6); else { v.sparks(X, 1.1, Z, 4, [3.6, 2.2, 1.0], (d.ang ?? 0) + Math.PI, 7, 1.1); if (Math.random() < 0.5) v.smoke(X, 1, Z, 1, [0.16, 0.15, 0.14], 0.3, 0.3, 0.3); if (Math.random() < 0.3) v.debris(X, Z, 1, [0.14, 0.13, 0.12], 3, 1); } }
    else if (t === 'zoneHeld') v.motes(X, Z, 6, [0.5, 2.2, 1.9]);
  }

  draw(g, dt, t, raw = dt) {
    const v = this.v, gr = v.ground, st = v.streaks, P = v.parts, L = g.level, now = g.time, cx = v.gfx.focus.x, seen = (x) => Math.abs(x - cx) < 44;
    this.later = this.later.filter((q) => { if ((q.t -= dt) > 0) return true; q.f(); return false; });

    // Falling
    for (const d of g.drops) {
      const x = wx(d.x), z = wz(d.y), left = d.dur - d.t, k = d.t / d.dur; if (!seen(x)) continue; const foe = d.side === 'foe', hard = foe || d.kind === 'beacon', r = d.r * S;
      if (foe) { gr.add(G.WARN, x, z, r * (0.9 + 0.1 * ss(d.t * 6)), FOE, 0.75 * ss(d.t * 5), k); st.add(x, 0, z, x, 7 * ss(d.t * 4), z, 0.05, FOE, 0.35 * (1 - k), 0); if (d.kind === 'boss') { gr.add(G.SHADOW, x, z, r * 1.3 * k, BONE, 0.75 * k); if (Math.random() < dt * 24) v.debris(x + R(-r, r), z + R(-r, r), 1, [0.1, 0.09, 0.085], 1.6 * k, 0.05); } }
      else { gr.add(G.HOLD, x, z, 0.9 + (1 - k) * 0.8, TEAL, 0.65 * ss(d.t * 4), 1); gr.add(G.GLOW, x, z, 2.0, TEAL, 0.22 * ss(d.t * 4)); }
      if (hard) {
        const T = d.kind === 'boss' ? 0.75 : 0.55, big = d.kind === 'boss' ? 2.7 : 1; if (left > T) { const q = ss(1 - (left - T) / 0.5); if (q > 0) v.light(x, 4, z, foe ? '#ff5a2a' : '#58d8c6', 10 * q, 9); continue; }
        const q = left / T, sx = ((d.id * 37) % 13) - 6, X = x + sx * q, Y = 40 * q, Z = z - 24 * q, c = foe ? [5, 1.5, 0.45] : [0.8, 3.4, 3.0], l = Math.min(1, q + 0.42) - q; (foe ? v.rig.pod : v.rig.beacon).add(X, Y, Z, d.id * 1.7, big, foe ? { open: 0 } : { yaw: 0, recoil: 0 }, t, null, null);
        st.add(X + sx * l, Y + 40 * l + 1, Z - 24 * l, X, Y + 0.6, Z, 0.75 * big, c, 0.85); st.add(X + sx * l * 0.6, Y + 24 * l + 1, Z - 14.4 * l, X, Y + 0.6, Z, 1.6 * big, [c[0] * 0.3, c[1] * 0.25, c[2] * 0.25], 0.5);
        for (let i = 0; i < 2 * big; i++) P.add(X + R(-0.4, 0.4) * big, Y + 1.5, Z + R(-0.4, 0.4) * big, R(-0.5, 0.5), R(1, 3), R(-0.5, 0.5), R(0.4, 0.9), 0.6 * big, 1.6 * big, [0.05, 0.045, 0.045], 0.5, SMOKE, 0, 1); v.light(X, Math.min(Y + 1, 6), Z, foe ? '#ff6a34' : '#58d8c6', 34 * big * (1 - q * 0.6), 15); continue;
      }
      const q = 1 - k, y = 21 * q ** 1.45, sway = Math.sin(t * 1.6 + d.id) * q * 1.1, X = x + sway, Z = z + Math.cos(t * 1.3 + d.id) * q * 0.7; if (y > 19) continue; v.rig.chute.add(X, y + 0.5, Z, d.id, 1, { seed: d.id % 9, fold: 0 }, t, null, null); gr.add(G.SHADOW, x, z, 1.8 * (1 - q * 0.5), BONE, 0.45 * k);
      if (d.kind === 'ally' && v.rig.ally[d.load.type]) v.rig.ally[d.load.type].add(X, y, Z, d.id, 1.12, { walk: t * 5, speed: 40, atk: 0, seed: d.id, turn: 0 }, t, null, null); else v.rig.crate.add(X, y, Z, d.id * 2.1 + t * 0.4 * q, 0.9, null, t, null, null);
      if (Math.random() < dt * 30) P.add(X, y, Z, R(-0.3, 0.3), R(0.2, 0.9), R(-0.3, 0.3), R(0.5, 1), 0.12, 0.03, [0.4, 2.2, 1.9], 0.8, GLOW, 1, 1); v.light(X, y + 0.6, Z, '#58d8c6', 9, 8);
    }
    // Spent shells run on real time, so a slowed-down entrance never waits for its own lid to open.
    const run = dt > 0 ? raw : 0; this.husks = this.husks.filter((h) => { const was = h.t; h.t += run; if (h.rig === 'pod' && was < h.life && h.t >= h.life && seen(h.x)) { v.smoke(h.x, 0.1, h.z, 5 * h.s, [0.10, 0.09, 0.085], 1.0 * h.s, 0.4, 0.8); v.debris(h.x, h.z, 5 * h.s, [0.09, 0.08, 0.075], 2.5, 0.1); } return h.t < h.life + (h.rig === 'pod' ? 0.7 : 1.6); });
    for (const h of this.husks) { if (!seen(h.x)) continue; const pod = h.rig === 'pod', o = Math.max(0, h.t - h.life) / (pod ? 0.7 : 1.6);
      if (h.rig === 'chute') { if (o < 1) v.rig.chute.add(h.x + h.t * 0.7, 0.4 - h.t * 0.5, h.z, h.yaw, 1, { seed: h.yaw % 9, fold: ss(h.t / 0.9) }, t, [0, 0, cl(h.t / 1.6 - 0.2), 0], null); continue; }
      const q = cl(h.t / 0.34), open = pod ? 1 - (1 - q) ** 3 + Math.sin(q * Math.PI) * 0.12 : 0; v.rig[h.rig].add(h.x, pod ? (-0.12 - 0.34 * ss(q) - o * o * 0.75) * h.s : -o * 1.9 * h.s, h.z, h.yaw, h.s, { open }, t, [0, 0, 0, 0], pod ? [0.5, 0.5, 0.52, Math.max(0, 1.5 - h.t * 1.4)] : null); gr.add(G.SHADOW, h.x, h.z, 1.5 * h.s, BONE, 0.55 * (1 - o)); if (pod && Math.random() < dt * 7) v.smoke(h.x, 0.6, h.z, 1, [0.045, 0.04, 0.04], 0.7 * h.s, 0.4, 1); }

    // Barrels and eggs
    for (let i = Math.max(0, g.sec.i - 1); i <= g.sec.i + 1 && i < L.sections.length; i++) {
      const s = L.sections[i]; for (const b of s.barrels) { const x = wx(b.x), z = wz(b.y); if (!seen(x) || b.hp <= 0) continue; v.rig[b.kind].add(x, 0, z, 0, 1, { seed: b.seed }, t, null, null); gr.add(G.SHADOW, x, z, 0.6, BONE, 0.55); if (b.kind === 'egg') gr.add(G.GLOW, x, z, 1.1, RED, 0.16); }
      this.gate(g, s, dt, t, seen); if (s.goal) this.goal(g, s, dt, t, seen);
      if (s.state === 'lost') { gr.add(G.HOLD, wx(s.cx), wz(s.cy), 120 * S, TEAL, 0.7, s.retake || 0); v.light(wx(s.cx), 2, wz(s.cy), '#58d8c6', 8, 9); }
    }
    for (const f of g.fuses) if (seen(wx(f.x))) v.light(wx(f.x), 1, wz(f.y), '#ffb060', 30, 8);
    for (const b of g.beacons) {
      const x = wx(b.x), z = wz(b.y); if (!seen(x) || b.hp <= 0) continue; v.rig.beacon.add(x, 0, z, 0, 1, { yaw: yawOf(b.angle), recoil: b.recoil }, t, [b.hurtT * 0.6, 0, 0, 0], null); gr.add(G.SHADOW, x, z, 1.5, BONE, 0.6); v.light(x, 4.0, z, '#58d8c6', 15, 13); if (g.raid?.i === b.sec) gr.add(G.RANGE, x, z, 300 * S, TEAL, 0.35); if (b.hp < b.maxHp) v.over.bar(x, 4.6, z, 1.6, 0.12, b.hp / b.maxHp, [0.30, 0.72, 0.66]);
    }
    this.rollingWall(g, dt, t);
  }

  // Two lamps on every gate say whether it is open. When it is, a slow run of lights leads through.
  gate(g, s, dt, t, seen) {
    const v = this.v, x = wx(s.gate.x), z = wz(s.gate.y), open = s.open; if (!seen(x) || g.plain) return; const c = open ? TEAL : AMBER, k = open ? 0.8 + 0.2 * Math.sin(t * 2.6) : 0.55;
    if (s.gate.kind !== 'rockfall') for (const q of [-1, 1]) { const Z = z + q * 3.95; v.streaks.add(x - 0.95, 2.5, Z, x - 0.95, 3.1, Z, 0.16, c.map((a) => a * 3), k, 0); v.light(x - 1.4, 2.9, Z, open ? '#58d8c6' : '#e8a23c', open ? 9 : 5, 7); }
    if (open && s.i === g.sec.i && !g.fight) for (let i = 0; i < 6; i++) { const q = (t * 0.32 + i / 6) % 1; v.ground.add(G.GLOW, x - 11 + q * 13, z, 0.42, TEAL, 0.75 * Math.sin(Math.PI * q)); }
  }
  goal(g, s, dt, t, seen) {
    const v = this.v, q = s.goal, gr = v.ground, live = s.state === 'run' || s.state === 'ahead'; for (const d of q.done || []) if (seen(wx(d.x))) v.rig.relay.add(wx(d.x), 0, wz(d.y), 0.4, 1, { p: 0 }, t, null, null); if (q.x === undefined) return; const x = wx(q.x), z = wz(q.y); if (!seen(x)) return;
    if (q.ring) v.rig.relay.add(x, 0, z, 0.4, 1, { p: live ? q.p || 0 : 0 }, t, null, null); if (!live) return; const r = q.r * S;
    if (q.plant) { if (!q.armed) gr.add(G.HOLD, x, z, r, AMBER, 0.75, cl((q.hold || 0) / q.plant)); else { v.rig.charge.add(x, 0, z, 0.5, 1.5, { p: q.p }, t, null, null); gr.add(G.HOLD, x, z, r, AMBER, 0.8, q.p); v.light(x, 1, z, '#ffb648', Math.sin(t * (4 + q.p * 26)) > -0.2 ? 14 : 2, 8); } }
    else { gr.add(G.HOLD, x, z, r, q.inside ? TEAL : BONE, q.inside ? 0.95 : 0.6, q.p || 0); v.light(x, 3.4, z, '#58d8c6', q.inside ? 22 : 10, 12); }
    v.streaks.add(x, 0, z, x, 9, z, 0.30, q.plant ? AMBER : TEAL, q.inside || q.armed ? 0.10 : 0.26, -0.0);
  }
  rollingWall(g, dt, t) {
    const w = g.zoneWall, v = this.v, k = w ? (w.stop ? Math.max(0, 1 - (w.fade || 0) / 2.5) : ss(w.t / 1.2)) : 0; this.wallM.uniforms.k.value = k; this.wall.forEach((o, i) => { o.visible = k > 0.01; if (w) o.position.x = wx(w.x) - i * 2.6 + Math.sin(t * 0.7 + i) * 0.5; }); if (!w || k <= 0) return;
    const x = wx(w.x); for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) { const z = R(-HZ, HZ); P_roll(v, x, z); } for (let i = 0; i < 3; i++) v.light(x + 1.5, 1.6, -9 + i * 9, '#e2402a', 26 * k, 13); if (v.fluid && dt > 0) { v.fluid.push(x - 1, -HZ, x - 1, HZ, 2.2, 7, 0, 0.3); v.fluid.puff(x - 1.5, -HZ, 2.4, dt * 1.2, dt * 0.8, 0, 0, x - 1.5, HZ); }
  }
}
function P_roll(v, x, z) { v.parts.add(x + R(-1, 1), R(0.2, 2), z, R(1.5, 4), R(0.3, 1.8), R(-1, 1), R(0.8, 1.7), 1, R(2, 3.4), [0.07, 0.014, 0.012], 0.6, SMOKE, 0, 1, -0.2, R(-0.5, 0.5)); if (Math.random() < 0.4) v.parts.add(x, R(0.1, 2.5), z, R(3, 8), R(0, 2), R(-1, 1), R(0.5, 1), 0.07, 0.02, [4, 0.8, 0.2], 1, SPARK, 1, 0.6); }
