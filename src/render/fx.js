// Effects. Everything here is instanced: a few draw calls no matter how busy the fight gets.
import * as THREE from 'three';
import { HX, HZ, U, NOISE_GLSL } from './kit.js';
import { PX, PZ } from './world.js';

const quad = (sx = 1, sy = 1) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5 * sx, -0.5 * sy, 0, 0.5 * sx, -0.5 * sy, 0, 0.5 * sx, 0.5 * sy, 0, -0.5 * sx, 0.5 * sy, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const inst = (g, name, n, cap) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
const PREMUL = { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
function flush(g, attrs, n) { g.instanceCount = n; for (const a of attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
const tmp = new THREE.Color();
export const rgb = (c) => { tmp.set(c); return [tmp.r, tmp.g, tmp.b]; };

export const GLOW = 0, SMOKE = 1, SPARK = 2, FIRE = 3, CHUNK = 4;

// ------------------------------------------------------------------ particles
export class Particles {
  constructor(scene, cap) {
    this.cap = cap; this.n = 0; this.scale = 1;
    // x y z vx vy vz life max s0 s1 r g b a kind add drag grav rot spin seed
    this.K = 21; this.d = new Float32Array(cap * this.K);
    const g = (this.g = quad());
    this.aP = inst(g, 'iP', 4, cap); this.aC = inst(g, 'iC', 4, cap); this.aV = inst(g, 'iV', 4, cap); this.aX = inst(g, 'iX', 4, cap);
    const m = new THREE.ShaderMaterial({ ...PREMUL, uniforms: { uTime: U.uTime },
      vertexShader: /* glsl */ `attribute vec4 iP, iC, iV, iX; varying vec2 vUv; varying vec4 vC; varying vec4 vX; varying float vK;
        void main(){ vUv = position.xy * 2.0; vC = iC; vX = iX; vK = iV.w; vec4 mv = viewMatrix * vec4(iP.xyz, 1.0);
          if (iV.w > 1.5 && iV.w < 2.5) { vec3 v = mat3(viewMatrix) * iV.xyz; float l = length(v.xy); vec2 d = l > 0.001 ? v.xy / l : vec2(0.0, 1.0); mv.xy += d * position.y * (iP.w + l * 0.05) + vec2(-d.y, d.x) * position.x * iP.w; }
          else { float c = cos(iX.y), s = sin(iX.y); mv.xy += mat2(c, s, -s, c) * position.xy * iP.w; }
          mv.z += 0.35; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec4 vC; varying vec4 vX; varying float vK; uniform float uTime; ${NOISE_GLSL}
        void main(){ float r = length(vUv); vec3 c = vC.rgb; float a;
          if (vK < 0.5) { a = exp(-r * r * 4.5) * (1.0 - smoothstep(0.8, 1.0, r)); }
          else if (vK < 1.5) { float n = fbm(vUv * 1.4 + vX.w * 40.0 + vX.z * 0.4); a = (1.0 - smoothstep(0.25, 1.0, r + (n - 0.45) * 0.9)) * 0.9; c *= 0.7 + n * 0.7; }
          else if (vK < 2.5) { a = (1.0 - smoothstep(0.1, 1.0, abs(vUv.x))) * (1.0 - smoothstep(0.2, 1.0, abs(vUv.y))); }
          else if (vK < 3.5) { float n = fbm(vUv * 1.7 + vec2(vX.w * 30.0, vX.w * 11.0 - uTime * 1.6)); float t = vX.z; a = 1.0 - smoothstep(0.3 - t * 0.25, 0.95 - t * 0.35, r + (n - 0.45) * 1.1); vec3 hot = vec3(5.0, 3.2, 1.3), mid = vec3(3.4, 0.85, 0.12), cool = vec3(0.45, 0.05, 0.02); float h = t + r * 0.45 + (n - 0.5) * 0.5; c = vC.rgb * (h < 0.45 ? mix(hot, mid, h / 0.45) : mix(mid, cool, clamp((h - 0.45) / 0.6, 0.0, 1.0))); }
          else { vec2 q = abs(vUv); a = 1.0 - step(0.72 + 0.2 * sin(vX.w * 90.0 + atan(vUv.y, vUv.x) * 3.0), max(q.x, q.y)); c *= 0.75 + 0.4 * vUv.y; }
          a *= vC.a; if (a < 0.003) discard; gl_FragColor = vec4(c * a, a * (1.0 - vX.x)); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, c, a, kind, add = 0, drag = 0, grav = 0, spin = 0) {
    if (this.n >= this.cap) return;
    const d = this.d, i = this.n++ * this.K;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = vx; d[i + 4] = vy; d[i + 5] = vz; d[i + 6] = 0; d[i + 7] = life; d[i + 8] = s0; d[i + 9] = s1;
    d[i + 10] = c[0]; d[i + 11] = c[1]; d[i + 12] = c[2]; d[i + 13] = a; d[i + 14] = kind; d[i + 15] = add; d[i + 16] = drag; d[i + 17] = grav; d[i + 18] = Math.random() * 6.28; d[i + 19] = spin; d[i + 20] = Math.random();
  }
  // How many to emit for a nominal count at the current quality.
  q(n) { const v = n * this.scale; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); }
  update(dt) {
    const d = this.d, K = this.K, P = this.aP.array, C = this.aC.array, V = this.aV.array, X = this.aX.array;
    for (let k = 0; k < this.n; k++) {
      let i = k * K; d[i + 6] += dt;
      if (d[i + 6] >= d[i + 7]) { this.n--; if (k < this.n) d.copyWithin(i, this.n * K, this.n * K + K); k--; continue; }
      const f = Math.exp(-d[i + 16] * dt); d[i + 3] *= f; d[i + 4] = d[i + 4] * f - d[i + 17] * dt; d[i + 5] *= f;
      d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt; d[i + 18] += d[i + 19] * dt;
      if (d[i + 17] > 0 && d[i + 1] < 0.05) { d[i + 1] = 0.05; d[i + 4] *= -0.35; d[i + 3] *= 0.6; d[i + 5] *= 0.6; d[i + 19] *= 0.5; }
      const t = d[i + 6] / d[i + 7], o = k * 4;
      P[o] = d[i]; P[o + 1] = d[i + 1]; P[o + 2] = d[i + 2]; P[o + 3] = d[i + 8] + (d[i + 9] - d[i + 8]) * (1 - (1 - t) * (1 - t));
      C[o] = d[i + 10]; C[o + 1] = d[i + 11]; C[o + 2] = d[i + 12]; const kd = d[i + 14]; C[o + 3] = d[i + 13] * (kd === CHUNK ? (t > 0.75 ? (1 - t) * 4 : 1) : kd === SMOKE ? Math.min(1, t * 8) * (1 - t) : 1 - t * t);
      V[o] = d[i + 3]; V[o + 1] = d[i + 4]; V[o + 2] = d[i + 5]; V[o + 3] = kd; X[o] = d[i + 15]; X[o + 1] = d[i + 18]; X[o + 2] = t; X[o + 3] = d[i + 20];
    }
    flush(this.g, [this.aP, this.aC, this.aV, this.aX], this.n);
  }
}

// ------------------------------------------------------------------ tracers, beams and bolts
export class Streaks {
  constructor(scene, cap = 1400) {
    this.cap = cap; this.n = 0; const g = (this.g = quad());
    this.aA = inst(g, 'iA', 4, cap); this.aB = inst(g, 'iB', 4, cap); this.aC = inst(g, 'iC', 4, cap);
    const m = new THREE.ShaderMaterial({ ...PREMUL,
      vertexShader: `attribute vec4 iA, iB, iC; varying vec2 vUv; varying vec4 vC; varying float vT;
        void main(){ vUv = position.xy + 0.5; vC = iC; vT = iB.w; vec4 a = viewMatrix * vec4(iA.xyz, 1.0), b = viewMatrix * vec4(iB.xyz, 1.0); vec2 d = b.xy - a.xy; float l = length(d); d = l > 0.0001 ? d / l : vec2(1.0, 0.0); vec2 n = vec2(-d.y, d.x); vec4 p = mix(a, b, vUv.y); p.xy += n * position.x * iA.w + d * position.y * iA.w * 0.6; p.z += 0.2; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC; varying float vT; void main(){ float x = abs(vUv.x - 0.5) * 2.0; float core = 1.0 - smoothstep(0.0, 0.42, x), glow = pow(1.0 - x, 2.0) * 0.4; float along = mix(1.0, pow(vUv.y, 1.6), vT) * (1.0 - smoothstep(0.94, 1.0, vUv.y) * vT); vec3 c = mix(vC.rgb, vec3(max(max(vC.r, vC.g), vC.b)), core * 0.55); float a = (core + glow) * along; gl_FragColor = vec4(c * a * vC.a, 0.0); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  // taper 1 = bright head fading to the tail, 0 = even
  add(ax, ay, az, bx, by, bz, w, c, k, taper = 1) {
    if (this.n >= this.cap) return; const o = this.n++ * 4, A = this.aA.array, B = this.aB.array, C = this.aC.array;
    A[o] = ax; A[o + 1] = ay; A[o + 2] = az; A[o + 3] = w; B[o] = bx; B[o + 1] = by; B[o + 2] = bz; B[o + 3] = taper; C[o] = c[0]; C[o + 1] = c[1]; C[o + 2] = c[2]; C[o + 3] = k;
  }
  end() { flush(this.g, [this.aA, this.aB, this.aC], this.n); }
}

// ------------------------------------------------------------------ marks lying on the ground
export const G = { SHADOW: 0, RING: 1, WARN: 2, HEAL: 3, LAVA: 4, ICE: 5, WIND: 6, RANGE: 7, GLOW: 8, RETICLE: 9, HOLD: 10 };
export class GroundFx {
  constructor(scene, cap = 420) {
    this.cap = cap; this.n = 0; const g = (this.g = quad());
    this.aP = inst(g, 'iP', 4, cap); this.aC = inst(g, 'iC', 4, cap); this.aK = inst(g, 'iK', 4, cap);
    const m = new THREE.ShaderMaterial({ ...PREMUL, uniforms: { uTime: U.uTime }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `attribute vec4 iP, iC, iK; varying vec2 vUv; varying vec4 vC, vK; varying vec2 vW; void main(){ vUv = position.xy * 2.0; vC = iC; vK = iK; float c = cos(iP.w), s = sin(iP.w); vec2 q = mat2(c, s, -s, c) * vUv; vec3 w = vec3(iP.x + q.x * iP.z, 0.025 + iK.x * 0.001, iP.y + q.y * iP.z * (iK.x > 9.5 ? 1.0 : iK.w)); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec4 vC, vK; varying vec2 vW; uniform float uTime; ${NOISE_GLSL}
        void main(){ float r = length(vUv), k = vK.x, t = vK.y; if (r > 1.0) discard; float ang = atan(vUv.y, vUv.x); vec3 c = vC.rgb; float a = 0.0, solid = 0.0;
          if (k < 0.5) { a = pow(1.0 - smoothstep(0.0, 1.0, r), 1.5); gl_FragColor = vec4(0.0, 0.0, 0.0, a * vC.a); return; }
          else if (k < 1.5) { float n = fbm(vW * 2.6 + vK.z), q = r + (n - 0.5) * 0.09; float edge = smoothstep(0.86, 0.93, q) * (1.0 - smoothstep(0.945, 0.965, q)); float wake = smoothstep(0.35, 0.92, q) * (1.0 - smoothstep(0.92, 0.97, q)) * smoothstep(0.42, 0.75, n); a = (edge * 0.75 + wake * 0.4) * (1.0 - t) * (1.0 - t); }
          else if (k < 2.5) { float ring = smoothstep(0.93, 0.955, r) * (1.0 - smoothstep(0.985, 1.0, r)); float fill = 1.0 - smoothstep(t - 0.02, t, r); float st = step(0.5, fract((vUv.x + vUv.y) * 5.0 - uTime * 0.6)); a = ring + fill * 0.4 + 0.08 + st * 0.1; solid = 0.25; }
          else if (k < 3.5) { float ring = smoothstep(0.94, 0.965, r) * (1.0 - smoothstep(0.985, 1.0, r)); float p = fract(uTime * 0.45); float wave = smoothstep(p - 0.12, p, r) * (1.0 - smoothstep(p, p + 0.01, r)) * (1.0 - p); vec2 g = abs(fract(vUv * 4.0) - 0.5); float cr = step(max(min(g.x, g.y), 0.0), 0.05) * step(max(g.x, g.y), 0.17); a = ring * 0.9 + wave * 0.5 + cr * 0.3 * (1.0 - r) + 0.05; }
          else if (k < 4.5) { float n = fbm(vW * 1.6 + vec2(uTime * 0.12, uTime * 0.07)); float n2 = fbm(vW * 3.4 - uTime * 0.1 + n * 2.0); float edge = r + (n2 - 0.5) * 0.35; float m = 1.0 - smoothstep(0.78, 0.86, edge); float crust = smoothstep(0.42, 0.56, n2); vec3 hot = 0.5 * mix(vec3(4.4, 1.5, 0.22), vec3(1.7, 0.22, 0.03), n); c = mix(hot, vec3(0.05, 0.025, 0.02), crust); c += vec3(2.6, 0.6, 0.1) * (1.0 - smoothstep(0.0, 0.08, abs(edge - 0.82))); gl_FragColor = vec4(c * m * vC.a, m * vC.a * 0.96); return; }
          else if (k < 5.5) { float n = fbm(vW * 1.3), e = r + (fbm(vW * 4.0) - 0.5) * 0.3; float m = 1.0 - smoothstep(0.8, 0.88, e); float cr = 1.0 - smoothstep(0.0, 0.035, abs(fbm(vW * 2.1 + 5.0) - 0.5)); float cr2 = 1.0 - smoothstep(0.0, 0.03, abs(fbm(vW * 4.3 + 25.0) - 0.48)); c = mix(vec3(0.030, 0.050, 0.062), vec3(0.12, 0.17, 0.195), n * n * 1.6) + (cr * 0.20 + cr2 * 0.09) * vec3(0.8, 0.95, 1.0) + vec3(0.16, 0.21, 0.23) * smoothstep(0.60, 0.84, e) * vnoise(vW * 22.0); gl_FragColor = vec4(c * m * vC.a, m * vC.a * 0.86); return; }
          else if (k < 6.5) { float sw = sin(ang * 3.0 + r * 9.0 - uTime * 7.0) * 0.5 + 0.5; float n = fbm(vec2(ang * 2.0 + r * 4.0 - uTime * 2.4, r * 5.0)); a = smoothstep(0.35, 0.9, sw * n * 1.9) * (1.0 - smoothstep(0.75, 1.0, r)) * smoothstep(0.05, 0.3, r) * 0.7 + smoothstep(0.95, 0.97, r) * (1.0 - smoothstep(0.985, 1.0, r)) * 0.5; solid = 0.25; }
          else if (k < 7.5) { float d = step(0.5, fract(ang * 9.549 + uTime * 0.3)); a = smoothstep(0.975, 0.985, r) * (1.0 - smoothstep(0.993, 1.0, r)) * d + 0.02; }
          else if (k < 8.5) { a = pow(1.0 - r, 2.0); }
          else if (k > 9.5) { float w = 0.05 / max(vK.w, 0.01), ring = smoothstep(0.985 - w, 0.99 - w * 0.6, r) * (1.0 - smoothstep(0.99, 1.0, r)); float arc = step(ang / 6.28318 + 0.5, t); float tick = step(0.80, fract(ang * 5.72958)); a = ring * mix(0.20 + tick * 0.25, 1.0, arc) + (1.0 - smoothstep(t - 0.01, t, r)) * 0.05 * step(0.001, t) + pow(r, 6.0) * 0.07; }
          else { float ring = smoothstep(0.80, 0.86, r) * (1.0 - smoothstep(0.93, 1.0, r)); float gap = step(0.30, abs(fract(ang / 1.5708 + 0.5) - 0.5)); float w = step(ang / 6.28318 + 0.5, t); a = ring * mix(0.25, 1.0, max(w, 0.0)) * mix(1.0, gap, vK.z); }
          a *= vC.a; gl_FragColor = vec4(c * a, a * solid); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(kind, x, z, r, c, a, t = 0, { rot = 0, extra = 0, squash = 1 } = {}) {
    if (this.n >= this.cap) return; const o = this.n++ * 4, P = this.aP.array, C = this.aC.array, K = this.aK.array;
    P[o] = x; P[o + 1] = z; P[o + 2] = r; P[o + 3] = rot; C[o] = c[0]; C[o + 1] = c[1]; C[o + 2] = c[2]; C[o + 3] = a; K[o] = kind; K[o + 1] = t; K[o + 2] = extra; K[o + 3] = kind === 10 ? Math.max(1, r * 0.6) : squash;
  }
  end() { flush(this.g, [this.aP, this.aC, this.aK], this.n); }
}

// ------------------------------------------------------------------ blood and scorch, painted into the ground
export class Decals {
  constructor(renderer, density = 30) {
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(Math.round(PX * density), Math.round(PZ * density), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.cap = 320; this.n = 0; this.fadeT = 0;
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-PX / 2, PX / 2, PZ / 2, -PZ / 2, -1, 1);
    const g = (this.g = quad()); this.aS = inst(g, 'iS', 4, this.cap); this.aC = inst(g, 'iC', 4, this.cap); this.aK = inst(g, 'iK', 4, this.cap);
    const m = new THREE.ShaderMaterial({ ...PREMUL, depthTest: false,
      vertexShader: 'attribute vec4 iS, iC, iK; varying vec2 vUv; varying vec4 vC, vK; void main(){ vUv = position.xy * 2.0; vC = iC; vK = iK; float c = cos(iS.w), s = sin(iS.w); vec2 q = mat2(c, s, -s, c) * (position.xy * vec2(iK.z, 1.0)) * iS.z * 2.0; gl_Position = projectionMatrix * vec4(iS.x + q.x, -(iS.y + q.y), 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; varying vec4 vC, vK; ${NOISE_GLSL}
        void main(){ float r = length(vUv), a; vec3 c = vC.rgb; float s = vK.y * 57.0;
          if (vK.x < 0.5) { float n = fbm(vUv * 2.2 + s); a = 1.0 - smoothstep(0.34, 0.42, r * 0.9 + (n - 0.5) * 0.95); vec2 q = vUv * 4.5 + s, id = floor(q); vec2 o = h22(id) - 0.5; float d = length(fract(q) - 0.5 - o * 0.6); a = max(a, (1.0 - smoothstep(0.06, 0.13, d - h21(id + 3.0) * 0.12)) * step(r, 0.95) * step(0.45, h21(id + 9.0))); c *= 0.7 + n * 0.6; }
          else if (vK.x < 1.5) { float n = fbm(vUv * 3.0 + s); float ray = fbm(vec2(atan(vUv.y, vUv.x) * 3.0, s)); a = (1.0 - smoothstep(0.15, 0.95, r + (n - 0.5) * 0.5 + (ray - 0.5) * 0.7)); }
          else { a = 1.0 - smoothstep(0.55, 1.0, r); }
          a *= vC.a; gl_FragColor = vec4(c * a, a); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    this.fade = new THREE.Mesh(new THREE.PlaneGeometry(PX, PZ), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.075, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.fade.renderOrder = -1; this.scene.add(this.fade);
    this.clear();
  }
  clear() { const o = this.r.getRenderTarget(), a = this.r.getClearAlpha(), c = this.r.getClearColor(new THREE.Color()); this.r.setRenderTarget(this.rt); this.r.setClearColor(0, 0); this.r.clear(); this.r.setClearColor(c, a); this.r.setRenderTarget(o); this.n = 0; }
  // The texture is a loop: x wraps, and whatever scrolls out of the window is wiped before it comes round.
  add(x, z, size, c, a, kind = 0, rot = Math.random() * 6.28, stretch = 1) { if (Math.abs(x - U.uWin.value.x) > PX / 2 - 1) return; x -= PX * Math.floor(x / PX + 0.5); const seed = Math.random(); this.put(x, z, size, c, a, kind, rot, stretch, seed); const e = size * 1.5 * stretch; if (Math.abs(x) + e > PX / 2) this.put(x - Math.sign(x) * PX, z, size, c, a, kind, rot, stretch, seed); }
  wipe(u0, u1) { const w = this.rt.width, r = this.r, o = r.getRenderTarget(), al = r.getClearAlpha(), cl = r.getClearColor(new THREE.Color()); this.rt.scissorTest = true; this.rt.scissor.set(Math.floor(u0 * w), 0, Math.ceil((u1 - u0) * w) + 1, this.rt.height); r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.setClearColor(cl, al); this.rt.scissorTest = false; r.setRenderTarget(o); }
  put(x, z, size, c, a, kind, rot, stretch, seed) {
    if (this.n >= this.cap) return; const o = this.n++ * 4, S = this.aS.array, C = this.aC.array, K = this.aK.array;
    S[o] = x; S[o + 1] = z; S[o + 2] = size; S[o + 3] = rot; C[o] = c[0]; C[o + 1] = c[1]; C[o + 2] = c[2]; C[o + 3] = a; K[o] = kind; K[o + 1] = seed; K[o + 2] = stretch;
  }
  update(dt) {
    this.fadeT += dt; const fade = this.fadeT > 2; if (!this.n && !fade) return; if (fade) this.fadeT = 0;
    flush(this.g, [this.aS, this.aC, this.aK], this.n); this.mesh.visible = this.n > 0; this.fade.visible = fade;
    const r = this.r, o = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(o); r.autoClear = ac; this.n = 0;
  }
}

// ------------------------------------------------------------------ crisp overlay: bars and numbers, drawn after post
export class Overlay {
  constructor() {
    this.scene = new THREE.Scene(); this.nums = []; this.showNumbers = true;
    const bg = (this.bg = quad()); this.capB = 160; this.nb = 0; this.bP = inst(bg, 'iP', 4, this.capB); this.bC = inst(bg, 'iC', 4, this.capB); this.bV = inst(bg, 'iV', 4, this.capB);
    const bar = new THREE.Mesh(bg, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'attribute vec4 iP, iC, iV; varying vec2 vP; varying vec4 vC, vV; void main(){ vC = iC; vV = iV; vP = position.xy * vec2(iP.w, iV.y); vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); mv.xy += vP; gl_Position = projectionMatrix * mv; vP += vec2(iP.w, iV.y) * 0.5; }',
      fragmentShader: 'varying vec2 vP; varying vec4 vC, vV; void main(){ vec2 sz = vV.zy; float b = vV.y * 0.2; float x = vP.x / sz.x; vec3 c = vec3(0.05, 0.035, 0.04); float a = 0.78; if (vP.x > b && vP.x < sz.x - b && vP.y > b && vP.y < sz.y - b) { float f = (vP.x - b) / (sz.x - 2.0 * b); if (f < vV.x) { c = vC.rgb * (0.82 + 0.3 * vP.y / sz.y); a = 1.0; } else { c = vec3(0.16, 0.12, 0.12); } } gl_FragColor = vec4(c, a * vC.a); }' }));
    bar.frustumCulled = false; this.scene.add(bar);
    this.chars = '0123456789+-!'; const cw = 64, ch = 96, c = document.createElement('canvas'); c.width = cw * this.chars.length; c.height = ch; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, ch); x.font = '800 84px "Saira Extra Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    [...this.chars].forEach((s, i) => { x.save(); x.beginPath(); x.rect(i * cw, 0, cw, ch); x.clip(); x.strokeStyle = '#0f0'; x.lineWidth = 13; x.strokeText(s, i * cw + cw / 2, ch / 2 + 5); x.fillStyle = '#ff0'; x.fillText(s, i * cw + cw / 2, ch / 2 + 5); x.restore(); });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace;
    const ng = (this.ng = quad()); this.capN = 700; this.nP = inst(ng, 'iP', 4, this.capN); this.nC = inst(ng, 'iC', 4, this.capN); this.nO = inst(ng, 'iO', 4, this.capN);
    const num = new THREE.Mesh(ng, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: tex }, n: { value: this.chars.length } },
      vertexShader: 'attribute vec4 iP, iC, iO; uniform float n; varying vec2 vUv; varying vec4 vC; void main(){ vC = iC; vUv = vec2((position.x + 0.5 + iO.z) / n, position.y + 0.5); vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); mv.xy += vec2(position.x * 0.667 + iO.x, position.y + iO.y) * iP.w; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; varying vec4 vC; void main(){ vec4 s = texture2D(t, vUv); float a = s.g * vC.a; if (a < 0.02) discard; gl_FragColor = vec4(mix(vec3(0.06, 0.03, 0.03), vC.rgb, s.r), a); }' }));
    num.frustumCulled = false; num.renderOrder = 2; this.scene.add(num);
  }
  begin() { this.nb = 0; }
  bar(x, y, z, w, h, frac, c, a = 1) { if (this.nb >= this.capB) return; const o = this.nb++ * 4; this.bP.array.set([x, y, z, w], o); this.bC.array.set([c[0], c[1], c[2], a], o); this.bV.array.set([frac, h, w, 0], o); }
  number(x, y, z, text, c, size = 0.5) { if (!this.showNumbers) return; if (this.nums.length > 130) this.nums.shift(); this.nums.push({ x: x + (Math.random() - 0.5) * 0.5, y, z, vx: (Math.random() - 0.5) * 1.6, vy: 3.4, t: 0, text: String(text), c, size }); }
  end(dt) {
    flush(this.bg, [this.bP, this.bC, this.bV], this.nb);
    let n = 0; const P = this.nP.array, C = this.nC.array, O = this.nO.array;
    this.nums = this.nums.filter((q) => (q.t += dt) < 0.85);
    for (const q of this.nums) {
      q.vy -= 7 * dt; q.x += q.vx * dt; q.y += q.vy * dt; const pop = q.t < 0.09 ? 0.5 + q.t * 10 : 1.4 - Math.min(0.4, (q.t - 0.09) * 4), s = q.size * pop, a = q.t > 0.55 ? 1 - (q.t - 0.55) / 0.3 : 1, L = q.text.length;
      for (let i = 0; i < L && n < this.capN; i++) { const g = this.chars.indexOf(q.text[i]); if (g < 0) continue; const o = n++ * 4; P[o] = q.x; P[o + 1] = q.y; P[o + 2] = q.z; P[o + 3] = s; C[o] = q.c[0]; C[o + 1] = q.c[1]; C[o + 2] = q.c[2]; C[o + 3] = a; O[o] = (i - (L - 1) / 2) * 0.46; O[o + 1] = 0; O[o + 2] = g; }
    }
    flush(this.ng, [this.nP, this.nC, this.nO], n);
  }
}

// ------------------------------------------------------------------ rain, motes and ground mist, animated on the GPU
export class Atmosphere {
  constructor(scene) {
    this.u = { uTime: U.uTime, uRain: U.uRain, uC: { value: new THREE.Vector3() }, uMist: { value: 0 }, uMistC: { value: new THREE.Color() }, uMote: { value: 1 }, uTorchP: { value: new THREE.Vector3() }, uTorchD: { value: new THREE.Vector3(1, 0, 0) }, uTorchC: { value: new THREE.Color(0, 0, 0) }, uCone: { value: new THREE.Vector2(0.9, 0.95) }, uFlP: { value: new THREE.Vector3() }, uFlC: { value: new THREE.Color(0, 0, 0) } };
    const g = quad(), n = 1500, s = inst(g, 'iS', 4, n); for (let i = 0; i < n * 4; i++) s.array[i] = Math.random(); g.instanceCount = n;
    const rain = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMUL, uniforms: this.u,
      vertexShader: `attribute vec4 iS; uniform float uTime, uRain; uniform vec3 uC, uTorchP, uTorchD, uTorchC, uFlP, uFlC; uniform vec2 uCone; varying float vA; varying vec2 vUv; varying vec3 vL; void main(){ vUv = position.xy; vec3 b = vec3(46.0, 17.0, 34.0); vec3 v = vec3(-3.2, -25.0 - iS.w * 7.0, 1.0); vec3 p = iS.xyz * b + v * uTime; p = mod(p - uC, b) - b * 0.5 + uC; p.y = mod(iS.y * b.y + v.y * uTime, b.y); vA = step(iS.w, uRain) * uRain; vec3 td = p - uTorchP; float tl = length(td); vL = uTorchC * smoothstep(uCone.x, uCone.y, dot(td / tl, uTorchD)) * 2.2 / (1.0 + tl * tl * 0.06); vec3 fd = p - uFlP; vL += uFlC * 2.0 / (1.0 + dot(fd, fd) * 0.35); vec4 m = viewMatrix * vec4(p, 1.0); vec3 d = normalize(mat3(viewMatrix) * v); vec2 k = normalize(d.xy + vec2(0.0001)); m.xyz += d * position.y * 0.85; m.xy += vec2(-k.y, k.x) * position.x * 0.03; gl_Position = vA > 0.0 ? projectionMatrix * m : vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: 'varying float vA; varying vec2 vUv; varying vec3 vL; void main(){ float a = (1.0 - abs(vUv.x) * 2.0) * (1.0 - smoothstep(0.0, 0.5, abs(vUv.y))) * vA * 0.42; gl_FragColor = vec4((vec3(0.62, 0.72, 0.85) + min(vL, vec3(7.0))) * a, a * 0.25); }' }));
    rain.frustumCulled = false; rain.renderOrder = 22; scene.add(rain);
    const g2 = quad(), n2 = 260, s2 = inst(g2, 'iS', 4, n2); for (let i = 0; i < n2 * 4; i++) s2.array[i] = Math.random(); g2.instanceCount = n2;
    const mote = new THREE.Mesh(g2, new THREE.ShaderMaterial({ ...PREMUL, uniforms: this.u,
      vertexShader: 'attribute vec4 iS; uniform float uTime, uMote; uniform vec3 uC; varying vec2 vUv; varying float vA; void main(){ vUv = position.xy * 2.0; vec3 b = vec3(50.0, 8.0, 38.0); vec3 p = iS.xyz * b + vec3(0.5 + iS.w * 0.5, 0.16 + iS.x * 0.25, 0.2) * uTime + vec3(sin(uTime * 0.7 + iS.w * 40.0), 0.0, cos(uTime * 0.6 + iS.x * 40.0)) * 0.7; p.xz = mod(p.xz - uC.xz, b.xz) - b.xz * 0.5 + uC.xz; p.y = mod(p.y, b.y); vA = (0.35 + 0.65 * abs(sin(uTime * (0.6 + iS.w) + iS.y * 30.0))) * uMote * (1.0 - smoothstep(5.0, 8.0, p.y)) * smoothstep(0.0, 0.8, p.y); vec4 m = viewMatrix * vec4(p, 1.0); m.xy += position.xy * (0.05 + iS.w * 0.08); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec2 vUv; varying float vA; void main(){ float a = exp(-dot(vUv, vUv) * 4.0) * vA; gl_FragColor = vec4(vec3(2.6, 0.55, 0.28) * a, 0.0); }' }));
    mote.frustumCulled = false; mote.renderOrder = 19; scene.add(mote);
    this.mist = [0.6, 1.9].map((y, i) => { const p = new THREE.PlaneGeometry(HX * 2 + 40, HZ * 2 + 34); p.rotateX(-Math.PI / 2); const m = new THREE.Mesh(p, new THREE.ShaderMaterial({ ...PREMUL, uniforms: { ...this.u, k: { value: i } },
      vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vP; uniform float uTime, uMist, k; uniform vec3 uMistC; ${NOISE_GLSL} void main(){ float ez = abs(vP.z) - ${HZ.toFixed(1)}; float edge = smoothstep(-2.0, 4.0, ez) * (1.0 - smoothstep(6.0, 14.0, ez)); if (uMist * 0.42 + edge * 0.34 < 0.004) discard; vec2 q = vP.xz * 0.11 + vec2(uTime * 0.035 * (1.0 + k * 0.4), k * 13.0 + uTime * 0.01); float n = vnoise(q) * 0.55 + vnoise(q * 2.3 + 4.0) * 0.28 + vnoise(q * 5.1) * 0.14; float a = smoothstep(0.36, 0.78, n) * (uMist * 0.42 + edge * 0.34); gl_FragColor = vec4(uMistC * a, a); }` })); m.position.y = y; m.renderOrder = 6 + i; scene.add(m); return m; });
    this.meshes = [rain, mote, ...this.mist];
  }
}
