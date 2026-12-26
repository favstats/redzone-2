// The living Zone. A real fluid simulation over the whole arena carries fog, smoke and heat; a
// second thin film carries blood downhill into the puddles; one volume pass lights both.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { HX, HZ, U, NOISE_GLSL } from './kit.js';
import { PX, PZ } from './world.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const F = (v) => v.toFixed(4);
const pass = (uniforms, fs, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra });
const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.round(w), Math.round(h), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, ...o });
class Pair { constructor(w, h, o) { this.a = target(w, h, o); this.b = target(w, h, o); } get t() { return this.a.texture; } flip() { [this.a, this.b] = [this.b, this.a]; } dispose() { this.a.dispose(); this.b.dispose(); } }
const over = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const SIZE = `const vec2 SZ = vec2(${F(PX)}, ${F(PZ)});`;
// The grids are loops in x. off(u) is how far a column lies from the centre of the window, in world units.
const LOOP = 'uniform vec2 uWin; float off(float u){ return (fract(u - uWin.y + 0.5) - 0.5) * SZ.x; }';
const wrapX = (x) => x - PX * Math.floor(x / PX + 0.5);

// Soft capsules stamped into a grid: a body is a dot, a bullet is a line, a blast is a radial dot.
class Stamps {
  constructor(cap, mode) {
    this.cap = cap; this.n = 0; const g = (this.g = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.A = at('iA'); this.B = at('iB'); this.C = at('iC');
    const body = mode === 'vel'
      ? 'vec2 v = vB.y > 0.5 ? (vP - vA.xy) / vB.x * vC.x * 1.6 : vC.xy; gl_FragColor = vec4(v * w * vC.w, vC.z * w, w * vC.w);'
      : mode === 'dye' ? 'gl_FragColor = vec4(vC.rgb * w, vC.a * w);'
      : 'float n = fbm(vP * 2.3 + vB.z) * 0.65 + fbm(vP * 7.0 + vB.z) * 0.35; float a = smoothstep(0.36, 0.60, w * 0.9 + (n - 0.5) * 0.75) * vC.a; gl_FragColor = vec4(vC.rgb * a, a);';
    this.m = new THREE.ShaderMaterial({ ...over, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 iA, iB, iC; varying vec2 vP; varying vec4 vA, vB, vC; ${SIZE} void main(){ vA = iA; vB = iB; vC = iC; vec2 d = iA.zw - iA.xy; float l = length(d); d = l > 0.001 ? d / l : vec2(1.0, 0.0); vec2 c = (iA.xy + iA.zw) * 0.5; vP = c + d * position.x * (l * 0.5 + iB.x) + vec2(-d.y, d.x) * position.y * iB.x; gl_Position = vec4(vP / SZ * 2.0, 0.0, 1.0); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vA, vB, vC; ${mode === 'film' ? NOISE_GLSL : ''} void main(){ vec2 pa = vP - vA.xy, ba = vA.zw - vA.xy; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0); float d = length(pa - ba * h) / vB.x; if (d > 1.0) discard; float w = exp(-d * d * 3.6) * (1.0 - smoothstep(0.75, 1.0, d)); ${body} }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
  }
  add(ax, az, bx, bz, r, c, radial = 0) { if (Math.abs((ax + bx) / 2 - U.uWin.value.x) > PX / 2 - 1) return; const m = (ax + bx) / 2, w = wrapX(m), k = w - m, e = Math.abs(bx - ax) / 2 + r; this.put(ax + k, az, bx + k, bz, r, c, radial); if (Math.abs(w) + e > PX / 2) { const q = k - Math.sign(w) * PX; this.put(ax + q, az, bx + q, bz, r, c, radial); } }
  put(ax, az, bx, bz, r, c, radial) {
    if (this.n >= this.cap) return; const o = this.n++ * 4, A = this.A.array, B = this.B.array, C = this.C.array;
    A[o] = ax; A[o + 1] = az; A[o + 2] = bx; A[o + 3] = bz; B[o] = r; B[o + 1] = radial; B[o + 2] = Math.random() * 40; C[o] = c[0]; C[o + 1] = c[1]; C[o + 2] = c[2]; C[o + 3] = c[3];
  }
  draw(r, cam, rt) { this.g.instanceCount = this.n; for (const a of [this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } r.setRenderTarget(rt); if (this.n) r.render(this.scene, cam); this.n = 0; }
}

// A small tiling block of 3D noise, so the volume never has to compute any.
function noiseBlock(N = 40) {
  const d = new Uint8Array(N ** 3), lat = (P, s) => { const a = new Float32Array(P ** 3); let q = s; for (let i = 0; i < a.length; i++) a[i] = ((q = Math.imul(q ^ (q >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296; return (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), g = (a1, b1, c1) => a[((c1 % P) * P + (b1 % P)) * P + (a1 % P)], m = (p, r, t) => p + (r - p) * t; return m(m(m(g(i, j, k), g(i + 1, j, k), u), m(g(i, j + 1, k), g(i + 1, j + 1, k), u), v), m(m(g(i, j, k + 1), g(i + 1, j, k + 1), u), m(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), v), w); }; };
  const O = [[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]].map(([P, a], i) => [lat(P, 11 + i * 7), P / N, a]);
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { let s = 0; for (const [f, k, a] of O) s += f(x * k, y * k, z * k) * a; d[i] = Math.max(0, Math.min(255, (s - 0.22) / 0.56 * 255)); }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export class Fluid {
  constructor(renderer, { grid = 6, dye = 12, film = 16, jacobi = 14 } = {}) {
    this.r = renderer; this.jacobi = jacobi; const w = Math.round(PX * grid), h = Math.round(PZ * grid), W = Math.round(PX * dye), H = Math.round(PZ * dye);
    this.vel = new Pair(w, h); this.pre = new Pair(w, h, { format: THREE.RedFormat }); this.div = target(w, h, { format: THREE.RedFormat }); this.curl = target(w, h, { format: THREE.RedFormat }); this.dye = new Pair(W, H); this.film = new Pair(PX * film, PZ * film); this.lit = target(w, h);
    this.quad = new FullScreenQuad(null); this.cam = new THREE.Camera(); this.sv = new Stamps(420, 'vel'); this.sd = new Stamps(520, 'dye'); this.sb = new Stamps(260, 'film');
    const px = { value: new THREE.Vector2(1 / w, 1 / h) }, pd = { value: new THREE.Vector2(1 / W, 1 / H) }, cell = 1 / grid; this.t = 0; this.wind = new THREE.Vector2(0.35, 0.1);
    this.u = { t: { value: null }, tV: { value: null }, tP: { value: null }, tC: { value: null }, tD: { value: null }, px, pd, dt: { value: 0 }, uTime: { value: 0 }, wind: { value: this.wind }, uFill: { value: 0.1 }, uRain: U.uRain, tB: { value: null }, tB2: { value: null }, uB1: { value: new THREE.Vector2(0, 1) }, uB2: { value: new THREE.Vector2(0, 1) }, uWin: U.uWin, pf: { value: new THREE.Vector2(1 / Math.round(PX * film), 1 / Math.round(PZ * film)) }, uBase: { value: new THREE.Color() } };
    const G = `varying vec2 vUv; uniform sampler2D t, tV, tP, tC, tD, tB; uniform vec2 px, pd, pf, wind; uniform float dt, uTime, uFill, uRain; ${SIZE} ${LOOP}`, mk = (fs) => pass(this.u, G + fs);
    this.mVel = mk('void main(){ vec2 v = texture2D(tV, vUv).xy; vec4 q = texture2D(tV, vUv - v * dt / SZ); vec2 e = vec2(SZ.x * 0.5 - abs(off(vUv.x)), min(vUv.y, 1.0 - vUv.y) * SZ.y); float wall = smoothstep(0.0, 0.8, min(e.x, e.y)); gl_FragColor = vec4(q.xy * exp(-dt * 0.75) * wall, q.z * exp(-dt * 14.0), 1.0); }');
    this.mCurl = mk('void main(){ gl_FragColor = vec4(texture2D(tV, vUv + vec2(px.x, 0.0)).y - texture2D(tV, vUv - vec2(px.x, 0.0)).y - texture2D(tV, vUv + vec2(0.0, px.y)).x + texture2D(tV, vUv - vec2(0.0, px.y)).x); }');
    this.mForce = mk(`void main(){ vec4 v = texture2D(tV, vUv); float c = texture2D(tC, vUv).r; vec2 g = vec2(abs(texture2D(tC, vUv + vec2(px.x, 0.0)).r) - abs(texture2D(tC, vUv - vec2(px.x, 0.0)).r), abs(texture2D(tC, vUv + vec2(0.0, px.y)).r) - abs(texture2D(tC, vUv - vec2(0.0, px.y)).r)); float l = length(g); g = l > 0.0001 ? g / l : vec2(0.0); v.xy += vec2(g.y, -g.x) * c * dt * 9.0; float hot = texture2D(tD, vUv).b; v.xy += vec2(sin(vUv.y * 190.0 + uTime * 9.0), cos(vUv.x * 230.0 - uTime * 8.0)) * hot * dt * 9.0; gl_FragColor = vec4(clamp(v.xy, -26.0, 26.0), v.zw); }`);
    this.mDiv = mk(`void main(){ float d = (texture2D(tV, vUv + vec2(px.x, 0.0)).x - texture2D(tV, vUv - vec2(px.x, 0.0)).x + texture2D(tV, vUv + vec2(0.0, px.y)).y - texture2D(tV, vUv - vec2(0.0, px.y)).y) * ${F(0.5 / cell)}; gl_FragColor = vec4(d - texture2D(tV, vUv).z); }`);
    this.mJac = mk(`void main(){ float s = texture2D(tP, vUv + vec2(px.x, 0.0)).r + texture2D(tP, vUv - vec2(px.x, 0.0)).r + texture2D(tP, vUv + vec2(0.0, px.y)).r + texture2D(tP, vUv - vec2(0.0, px.y)).r; gl_FragColor = vec4((s - texture2D(tC, vUv).r * ${F(cell * cell)}) * 0.25); }`);
    this.mGrad = mk(`void main(){ vec4 v = texture2D(tV, vUv); v.xy -= vec2(texture2D(tP, vUv + vec2(px.x, 0.0)).r - texture2D(tP, vUv - vec2(px.x, 0.0)).r, texture2D(tP, vUv + vec2(0.0, px.y)).r - texture2D(tP, vUv - vec2(0.0, px.y)).r) * ${F(0.5 / cell)}; gl_FragColor = v; }`);
    // red: how much fog is left here (1 = undisturbed), green: soot, blue: heat
    this.mDye = mk('void main(){ vec2 v = texture2D(tV, vUv).xy + wind; vec4 d = texture2D(tD, vUv - v * dt / SZ); d.r += (1.0 - d.r) * (1.0 - exp(-dt * uFill)); d.g *= exp(-dt * 0.42); d.b *= exp(-dt * 2.6); gl_FragColor = d; }');
    // Blood: slides toward low ground, faster in rain; clouds out in standing water; slowly dries.
    this.mFilm = mk(`uniform sampler2D tB2; uniform vec2 uB1, uB2; float hgt(vec2 u){ float x = uWin.x + off(u.x), y = 0.5 - (u.y - 0.5) * SZ.y / 52.0; vec2 a = vec2((x - uB1.x) / uB1.y, y); return a.x > 0.0 && a.x < 1.0 ? textureLod(tB, a, 0.0).z : textureLod(tB2, vec2((x - uB2.x) / uB2.y, y), 0.0).z; }
      void main(){ vec2 e = vec2(0.32) / SZ; float h = hgt(vUv); vec2 g = vec2(hgt(vUv + vec2(e.x, 0.0)) - hgt(vUv - vec2(e.x, 0.0)), hgt(vUv + vec2(0.0, e.y)) - hgt(vUv - vec2(0.0, e.y))); vec4 c = texture2D(t, vUv); float pud = smoothstep(0.52, 0.60, h);
        vec2 v = g * 7.0 * smoothstep(0.15, 0.7, c.a + 0.15) * (0.10 + uRain * 1.3) * (1.0 - pud * 0.8); v += texture2D(tV, vUv).xy * 0.05 * pud; vec4 q = texture2D(t, vUv - v * dt / SZ);
        vec4 b = (texture2D(t, vUv + vec2(pf.x, 0.0)) + texture2D(t, vUv - vec2(pf.x, 0.0)) + texture2D(t, vUv + vec2(0.0, pf.y)) + texture2D(t, vUv - vec2(0.0, pf.y))) * 0.25; q = mix(q, b, clamp(dt * (0.12 + pud * 5.0), 0.0, 0.6)); q *= exp(-dt * (0.010 + uRain * 0.022 + pud * 0.03)); gl_FragColor = q; }`);
    this.L = Array.from({ length: 8 }, () => new THREE.Vector4()); this.LC = Array.from({ length: 8 }, () => new THREE.Vector4()); this.FL = Array.from({ length: 4 }, () => new THREE.Vector4());
    this.lu = { px, tD: this.u.tD, uL: { value: this.L }, uLC: { value: this.LC }, uF: { value: this.FL }, uFC: { value: new THREE.Color() }, uFW: { value: new THREE.Vector4() }, uAmb: { value: new THREE.Color() }, uWin: U.uWin };
    this.mLit = pass(this.lu, `varying vec2 vUv; uniform sampler2D tD; uniform vec4 uL[8], uLC[8], uF[4]; uniform vec3 uFC, uAmb; uniform vec4 uFW; ${SIZE} ${LOOP} void main(){ vec2 p = vec2(uWin.x + off(vUv.x), (vUv.y - 0.5) * SZ.y); vec3 c = uAmb; for (int i = 0; i < 8; i++) { if (uLC[i].w <= 0.0) continue; vec3 d = vec3(uL[i].xy - p, uL[i].z - 0.7); float q = dot(d, d), k = 1.0 - smoothstep(0.0, uL[i].w * uL[i].w, q); c += uLC[i].rgb * k * k / (0.9 + q); } for (int i = 0; i < 4; i++) { vec2 d = (p - uF[i].xy); float along = dot(d, uF[i].zw), side = abs(dot(d, vec2(-uF[i].w, uF[i].z))); c += uFC * uFW[i] * smoothstep(1.0, 0.25, side / (1.2 + along * 0.36)) * smoothstep(0.0, 3.0, along) * exp(-along * 0.085); } float hot = texture2D(tD, vUv).b; c += vec3(3.4, 0.95, 0.20) * hot; gl_FragColor = vec4(c, 1.0); }`);
    for (const rt of [this.vel, this.pre, this.dye, this.film]) for (const q of [rt.a, rt.b]) this.clearTo(q, rt === this.dye ? 0xff0000 : 0, 0);
    this.noise = noiseBlock(); this.on = true;
  }
  clearTo(rt, c, a) { const r = this.r, o = r.getRenderTarget(), oa = r.getClearAlpha(), oc = r.getClearColor(new THREE.Color()); r.setRenderTarget(rt); r.setClearColor(new THREE.Color().setRGB((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255), a); r.clear(); r.setClearColor(oc, oa); r.setRenderTarget(o); }
  reset() { for (const q of [this.film.a, this.film.b, this.vel.a, this.vel.b]) this.clearTo(q, 0, 0); for (const q of [this.dye.a, this.dye.b]) this.clearTo(q, 0xff0000, 0); this.sv.n = this.sd.n = this.sb.n = 0; }

  // The window follows the camera. Columns that come into it start clean.
  scroll(ranges) {
    const r = this.r, o = r.getRenderTarget(), al = r.getClearAlpha(), cl = r.getClearColor(new THREE.Color());
    for (const [p, c] of [[this.vel, 0], [this.pre, 0], [this.dye, 0xff0000], [this.film, 0]]) for (const t of [p.a, p.b]) for (const [u0, u1] of ranges) { t.scissorTest = true; t.scissor.set(Math.floor(u0 * t.width), 0, Math.ceil((u1 - u0) * t.width) + 1, t.height); r.setRenderTarget(t); r.setClearColor(new THREE.Color().setRGB((c >> 16) / 255, 0, 0), 0); r.clear(); t.scissorTest = false; }
    r.setClearColor(cl, al); r.setRenderTarget(o);
  }

  // ---------------------------------------------------------------- what the world does to it
  push(ax, az, bx, bz, r, vx, vz, k) { this.sv.add(ax, az, bx, bz, r, [vx, vz, 0, k]); }
  burst(x, z, r, speed, src) { this.sv.add(x, z, x, z, r, [speed, 0, src, 0.85], 1); }
  puff(x, z, r, fog, soot, heat, clear = 0, bx = x, bz = z) { this.sd.add(x, z, bx, bz, r, [fog, soot, heat, clear]); }
  bleed(x, z, r, c, a = 0.8, bx = x, bz = z) { this.sb.add(x, z, bx, bz, r, [c[0], c[1], c[2], a]); }

  run(m, rt) { this.quad.material = m; this.r.setRenderTarget(rt); this.quad.render(this.r); }
  step(dt) {
    if (dt <= 0) return; this.acc = (this.acc || 0) + dt; if (this.acc < 1 / 80) return; dt = this.acc; this.acc = 0; // fast displays share one step between two frames
    const r = this.r, u = this.u, o = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; dt = Math.min(dt, 1 / 30); this.t += dt; u.dt.value = dt; u.uTime.value = this.t;
    u.tV.value = this.vel.t; u.tD.value = this.dye.t; this.run(this.mVel, this.vel.b); this.vel.flip(); this.sv.draw(r, this.cam, this.vel.a);
    u.tV.value = this.vel.t; this.run(this.mCurl, this.curl); u.tC.value = this.curl.texture; this.run(this.mForce, this.vel.b); this.vel.flip();
    u.tV.value = this.vel.t; this.run(this.mDiv, this.div); u.tC.value = this.div.texture; for (let i = 0; i < this.jacobi; i++) { u.tP.value = this.pre.t; this.run(this.mJac, this.pre.b); this.pre.flip(); }
    u.tP.value = this.pre.t; this.run(this.mGrad, this.vel.b); this.vel.flip(); u.tV.value = this.vel.t; this.run(this.mDye, this.dye.b); this.dye.flip(); this.sd.draw(r, this.cam, this.dye.a); u.tD.value = this.dye.t;
    this.fdt = (this.fdt || 0) + dt; if (this.fdt > 1 / 20) { u.dt.value = this.fdt; this.fdt = 0; u.t.value = this.film.t; this.run(this.mFilm, this.film.b); this.film.flip(); } if (this.sb.n) this.sb.draw(r, this.cam, this.film.a);
    r.setRenderTarget(o); r.autoClear = ac;
  }
  light() { const o = this.r.getRenderTarget(); this.u.tD.value = this.dye.t; this.run(this.mLit, this.lit); this.r.setRenderTarget(o); }
  dispose() { for (const q of [this.vel, this.pre, this.dye, this.film, this.div, this.curl, this.lit, this.noise]) q.dispose(); }
}

// Marches the camera ray through the fog layer at reduced resolution. Local light comes from the
// fluid's own light grid; the torch is sampled per step with its shadow map, so bodies cut the beam.
export class Volume {
  constructor(fluid, steps = 11) {
    this.fl = fluid; this.u = {
      tDepth: { value: null }, tDye: { value: null }, tLit: { value: null }, tVel: { value: null }, tN: { value: fluid.noise }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uTime: U.uTime, uFog: { value: 0.1 }, uFogC: { value: new THREE.Color() },
      uTorchP: { value: new THREE.Vector3() }, uTorchD: { value: new THREE.Vector3(1, 0, 0) }, uTorchC: { value: new THREE.Color(0, 0, 0) }, uTorchM: { value: new THREE.Matrix4() }, tShadow: { value: null }, uCone: { value: new THREE.Vector2(0.9, 0.95) }, uSh: { value: 0 }, uWind: { value: fluid.wind }, uTall: { value: 1 }, uWin: U.uWin, uEye: { value: new THREE.Vector4(0, 0, 0, 0) },
      uFlashP: { value: new THREE.Vector4(0, 4, 0, 1) }, uFlashC: { value: new THREE.Color(0, 0, 0) }, uFlashM: { value: new THREE.Matrix4() }, tFlash: { value: null }, uFs: { value: 0 },
    };
    const mk = (sh) => pass(this.u, /* glsl */ `precision highp sampler3D; precision highp sampler2DShadow; varying vec2 vUv; uniform highp sampler2D tDepth; uniform sampler2D tDye, tLit, tVel; uniform sampler3D tN; uniform mat4 uInv, uTorchM, uFlashM; uniform vec3 uCam, uFogC, uTorchP, uTorchD, uTorchC, uFlashC; uniform vec4 uFlashP; uniform vec2 uCone, uWind, uWin; uniform vec4 uEye; uniform float uTime, uFog, uSh, uFs, uTall;
      ${sh ? 'uniform sampler2DShadow tShadow, tFlash;' : ''} ${SIZE}
      void main(){ float z = texture2D(tDepth, vUv).r; vec4 w = uInv * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0); vec3 hit = w.xyz / w.w, ray = hit - uCam; float tMax = length(ray); vec3 rd = ray / tMax; tMax = min(tMax, 46.0);
        float top = 3.1, t0 = 0.0, t1 = tMax; if (abs(rd.y) > 0.0001) { float a = (top - uCam.y) / rd.y, b = -uCam.y / rd.y; t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b)); }
        if (t1 <= t0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        float ds = (t1 - t0) / float(STEPS), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 acc = vec3(0.0); float tr = 1.0;
        for (int i = 0; i < STEPS; i++) { vec3 p = uCam + rd * (t0 + (float(i) + j) * ds); vec2 uv = p.xz / SZ + 0.5; vec2 od = max(vec2(abs(p.x - uWin.x), abs(p.z)) - SZ * 0.5 + vec2(1.5, 0.0), 0.0); float outside = min(1.0, length(od) * 0.5); vec4 d = mix(texture2D(tDye, uv), vec4(1.0, 0.0, 0.0, 0.0), outside);
          vec2 vl = texture2D(tVel, uv).xy * (1.0 - outside); p.xz -= vl * min(0.16, 0.6 / (0.001 + length(vl))); vec3 np = vec3(p.x - uWind.x * uTime, p.y * 1.4 - uTime * 0.10, p.z - uWind.y * uTime) * 0.085; float n = texture(tN, np).r * 0.56 + texture(tN, np * 2.9 + 0.3).r * 0.28 + texture(tN, np * 8.3 + 0.7).r * 0.16; p.xz += vl * min(0.16, 0.6 / (0.001 + length(vl))); float y = max(p.y, 0.0);
          float edge = smoothstep(${F(HX - 2)}, ${F(HX + 5)}, -p.x) + smoothstep(${F(HZ - 2)}, ${F(HZ + 5)}, abs(p.z)); vec2 ed = p.xz - uEye.xy; float clearing = 1.0 - uEye.w * exp(-dot(ed, ed) / (uEye.z * uEye.z)); // thinner where the fight is
          float fog = uFog * clearing * (1.0 + edge * 1.3) * d.r * smoothstep(0.33, 0.70, n + (d.r - 1.0) * 0.26) * exp(-y * uTall) * smoothstep(top, top - 0.9, y);
          float soot = min(d.g, 3.0) * smoothstep(0.12, 0.75, n + min(d.g, 1.6) * 0.22) * exp(-y * 0.55) * smoothstep(top, top - 1.1, y) * 0.62; float ext = fog + soot; if (ext < 0.0015) continue;
          vec3 L = texture2D(tLit, uv).rgb * (0.55 + 0.45 * exp(-y * 0.5));
          vec3 td = p - uTorchP; float tl = length(td); float ca = dot(td / max(tl, 0.001), uTorchD); float cone = smoothstep(uCone.x, uCone.y, ca);
          if (cone > 0.0) { float s = 1.0; ${sh ? 'if (uSh > 0.5) { vec4 q = uTorchM * vec4(p, 1.0); q.xyz /= q.w; s = texture(tShadow, vec3(q.xy, q.z - 0.0015)); }' : ''} L += uTorchC * cone * s / (1.0 + tl * tl * 0.10); }
          ${sh ? 'if (uFs > 0.5) { vec3 fd = p - uFlashP.xyz; float q2 = dot(fd, fd); vec4 q = uFlashM * vec4(p, 1.0); q.xyz /= q.w; float s = q.w > 0.0 && abs(q.x - 0.5) < 0.5 && abs(q.y - 0.5) < 0.5 ? texture(tFlash, vec3(q.xy, q.z - 0.002)) : 1.0; float k = 1.0 - smoothstep(0.0, uFlashP.w * uFlashP.w, q2); L += uFlashC * s * k * k / (1.0 + q2); }' : ''}
          vec3 alb = (uFogC * fog + vec3(0.075, 0.068, 0.066) * soot) / ext; float a = 1.0 - exp(-ext * ds); acc += tr * a * alb * L; tr *= 1.0 - a; if (tr < 0.03) break; }
        gl_FragColor = vec4(acc, tr); }`, { defines: { STEPS: steps } });
    this.m = mk(true); this.quad = new FullScreenQuad(this.m); this.rt = null;
    this.blank = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); this.blank.compareFunction = THREE.LessEqualCompare; this.blank.needsUpdate = true;
  }
  size(w, h) { this.rt?.dispose(); this.rt = target(Math.max(2, w), Math.max(2, h)); }
  render(r, cam, depth) { const u = this.u; u.tDepth.value = depth; u.tDye.value = this.fl.dye.t; u.tLit.value = this.fl.lit.texture; u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uCam.value.setFromMatrixPosition(cam.matrixWorld); r.setRenderTarget(this.rt); this.quad.render(r); }
}
