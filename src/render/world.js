// The strip: every section is a chunk with its own baked ground, scenery, grass and moving gate.
// Chunks are prepared a few milliseconds at a time, well ahead of the player, so nothing loads.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { HX, HZ, S, U, NU, wx, wz, FAST_NOISE, NOISE_GLSL, FOG_GLSL, makeActorMaterial, Mesher } from './kit.js';
import { LOOK, lookAt } from './theme.js';
import { rng, parts, towersOf } from './blocks.js';
import Mason from './worker.js?worker&inline';

const BZ = 52; // depth covered by the ground bake
export const PX = HX * 2 + 6, PZ = HZ * 2 + 6; // the moving window that remembers blood, soot and fog
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Worn paint on the ground: R = bone, G = red, B = amber.
function paintCanvas(s) {
  const X0 = wx(s.x0), W = (s.x1 - s.x0) * S, k = 40, c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(PZ * k);
  const g = c.getContext('2d'), R = rng(s.x0 + 61); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.translate(-X0, PZ / 2); g.globalCompositeOperation = 'lighter'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const BONE = '#f00', REDC = '#0f0', AMB = '#00f', text = (t, x, z, size, col = BONE, w = 800, r = 0) => { g.save(); g.translate(x, z); g.rotate(r); g.font = `${w} ${size}px "Saira Extra Condensed", "Arial Narrow", sans-serif`; g.fillStyle = col; g.fillText(t, 0, 0); g.restore(); };
  const line = (col, w, pts, dash = []) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); g.setLineDash([]); }, ring = (col, w, x, z, r) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, z, r, 0, 7); g.stroke(); };
  const chev = (x, z, q, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - q * 0.5, z - q); g.lineTo(x + q * 0.1, z - q); g.lineTo(x + q * 0.75, z); g.lineTo(x + q * 0.1, z + q); g.lineTo(x - q * 0.5, z + q); g.lineTo(x + q * 0.15, z); g.fill(); };
  const X1 = X0 + W, cx = (X0 + X1) / 2, gi = wz(s.inY), go = wz(s.gateY); line(BONE, 0.07, [[X0, -HZ + 1.05], [X1, -HZ + 1.05]]); line(BONE, 0.07, [[X0, HZ - 1.05], [X1, HZ - 1.05]]); line(AMB, 0.4, [[X0, -HZ + 0.4], [X1, -HZ + 0.4]], [0.7, 0.5]); line(AMB, 0.4, [[X0, HZ - 0.4], [X1, HZ - 0.4]], [0.7, 0.5]);
  for (let i = 0; i < 3; i++) chev(X1 - 6.4 + i * 1.5, go, 0.85, AMB);
  if (s.type === 'pass') { const n = Math.floor(W / 9); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; chev(X0 + W * t, gi + (go - gi) * t, 0.6, BONE); } if (s.goal && s.goal.ring) for (const q of [s.goal, ...(s.goal.next || [])]) { ring(BONE, 0.10, wx(q.x), wz(q.y), (q.r || s.goal.r) * S - 0.3); } if (s.gap) for (const d of s.gap.decks) for (const [x, q] of [[s.gap.x0, -1], [s.gap.x1, 1]]) line(AMB, 0.5, [[wx(x) + q * 1.2, wz(d.y) - d.w * S / 2], [wx(x) + q * 1.2, wz(d.y) + d.w * S / 2]], [0.5, 0.4]); return c; }
  if (s.theme === 'yard') {
    g.strokeStyle = REDC; ring(REDC, 0.34, cx, 0, 9); ring(REDC, 0.07, cx, 0, 9.5); ring(REDC, 0.07, cx, 0, 8.5); for (let i = 0; i < 72; i++) { g.save(); g.translate(cx, 0); g.rotate((i / 72) * Math.PI * 2); g.fillStyle = REDC; g.fillRect(9.62, -0.03, i % 6 ? 0.22 : 0.5, 0.06); g.restore(); } text('7', cx, 0.45, 7.5); text('SECTOR', cx - 3.6, -0.1, 1.05, BONE, 700); text('SEVEN', cx + 3.5, -0.1, 1.05, BONE, 700); ring(BONE, 0.08, cx, 0, 5.4);
    [[-17, -9], [17, -9], [-17, 9], [17, 9]].forEach(([x, z], i) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) line(BONE, 0.09, [[cx + x + sx * 3, z + sz * 1.4], [cx + x + sx * 3, z + sz * 2.2], [cx + x + sx * 2.2, z + sz * 2.2]]); text('0' + (i + 1), cx + x, z + 0.1, 1.7, BONE, 700); });
  } else if (s.theme === 'rail') {
    text('RAIL YARD', cx, 0.2, 5.4); for (const z of [-3.6, 3.6]) line(BONE, 0.12, [[cx - 11, z], [cx + 11, z]]); if (s.rail) { const z = wz(s.rail); for (const q of [-2.1, 2.1]) line(AMB, 0.26, [[X0 + 1, z + q], [X1 - 1, z + q]]); } for (let i = 0; i < 5; i++) text(String(i + 1), X0 + 6 + i * (W - 12) / 4, s.rail && wz(s.rail) > 0 ? 6.4 : -6.0, 1.8, BONE, 700);
  } else if (s.theme === 'ward') {
    g.fillStyle = REDC; g.fillRect(cx - 1.0, -3.4, 2, 6.8); g.fillRect(cx - 3.4, -1.0, 6.8, 2); ring(BONE, 0.2, cx, 0, 5.4); text('HOSPITAL', cx, 7.0, 1.6); for (const z of [-HZ + 2.2, HZ - 7.6]) for (let i = 0; i < 13; i++) { const x = X0 + 5 + i * (W - 10) / 12; if (Math.abs(x - cx) > 4) line(BONE, 0.11, [[x, z], [x + 0.8, z + 5.2]]); } text('EMERGENCY', X0 + 9, 0.1, 1.5, REDC, 700); chev(X0 + 14, 0, 0.6, REDC);
  } else if (s.theme === 'docks') {
    text('DOCKS', cx, 0.2, 5.8); for (let i = 0; i < 7; i++) { const x = X0 + 4 + i * (W - 8) / 6; line(AMB, 0.14, [[x, -HZ + 2], [x, -5.5]], [1.2, 0.8]); line(AMB, 0.14, [[x, 5.5], [x, HZ - 2]], [1.2, 0.8]); } if (s.gap) for (const x of [s.gap.x0 - 26, s.gap.x1 + 26]) line(AMB, 0.42, [[wx(x), -HZ + 1], [wx(x), HZ - 1]], [0.8, 0.5]);
  } else { text('SECTOR', cx - 0.4, -1.6, 2.3, BONE, 700); ring(REDC, 0.28, cx, 0, 6.2); ring(REDC, 0.10, cx, 0, 6.9); for (let i = 0; i < 5; i++) ring(REDC, 0.06, cx + (R() - 0.5) * W * 0.7, (R() - 0.5) * 20, 1 + R() * 2); }
  return c;
}

const quadVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// Lattice ids wrap far apart, so the pattern runs on without a seam however long the walk is.
const BAKE_NOISE = NOISE_GLSL.replace('float h21(vec2 p){ p = fract', 'float h21(vec2 p){ p = mod(p, 1531.0); p = fract');
const common = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tPaint; uniform vec4 uBox; uniform vec3 uA0, uB0, uA1, uB1; uniform vec4 uS0, uS1, uK0, uK1; uniform float uBlend, uWest;
  ${BAKE_NOISE}
  vec2 world(){ return vec2(uBox.x + vUv.x * uBox.y, (0.5 - vUv.y) * ${BZ.toFixed(1)}); }
  float side(vec2 p){ return clamp((vUv.x - 0.5) * 1.5 + 0.5 + (fbm(p * 0.35) - 0.5) * 0.9, 0.0, 1.0) * uBlend; } // passages turn from one place into the next
  float outside(vec2 p){ float d = max(abs(p.y) - ${HZ.toFixed(2)}, uWest - p.x); return d + (fbm(p * 0.45) - 0.5) * 4.0 + (fbm(p * 2.0) - 0.5) * 1.2; }
  float vor(vec2 p){ vec2 n = floor(p), f = fract(p); float a = 8.0, b = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j); vec2 r = g + h22(n + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
  vec2 slab(vec2 p, vec2 z){ return vec2(p.x + z.x * 0.3 * step(1.0, mod(floor(p.y / z.y), 2.0)), p.y); }
  float seam(vec2 p, vec2 z){ vec2 s = abs(fract(slab(p, z) / z) - 0.5) * z; float d = min(z.x * 0.5 - s.x, z.y * 0.5 - s.y); return smoothstep(0.0, 0.035, d - 0.008); }
  float cracks(vec2 p){ float m = smoothstep(0.52, 0.72, fbm(p * 0.22 + 9.0)); vec2 q = p + (vec2(fbm(p * 1.5), fbm(p * 1.5 + 7.0)) - 0.5) * 1.1; float c = 1.0 - smoothstep(0.0, 0.035, vor(q * 0.75)); float c2 = 1.0 - smoothstep(0.0, 0.05, vor(q * 2.1 + 4.0)); return max(c * m, c2 * m * smoothstep(0.62, 0.78, fbm(p * 0.22 + 9.0)) * 0.8); }
  float seams(vec2 p, vec4 K, vec4 Z){ float a = mix(seam(p, Z.xy), 1.0, clamp(K.x + K.y, 0.0, 1.0)); if (K.w > 0.5) { float f = abs(fract(p.x / 0.62) - 0.5) * 0.62; a = min(a, smoothstep(0.0, 0.03, 0.31 - f - 0.012)); } return a; } // K: soil, gravel, wet, plank
  float stones(vec2 p){ return smoothstep(0.02, 0.28, vor(p * 4.6)) * (0.55 + 0.45 * h21(floor(p * 4.6))); }
  float height(vec2 p, float o, float sd){ vec4 K = mix(uK0, uK1, step(0.5, sd)), Z = sd > 0.5 ? uS1 : uS0; float conc = seams(p, K, Z) * 0.05 - cracks(p) * 0.05 * (1.0 - K.y) + (fbm(p * 5.0) - 0.5) * 0.018 + (vnoise(p * 34.0) - 0.5) * 0.005 + (fbm(p * 0.25) - 0.5) * 0.12 + K.y * stones(p) * 0.07;
    float soil = (fbm(p * 1.3) - 0.5) * 0.5 + (fbm(p * 7.0) - 0.5) * 0.12 + 0.05; return mix(conc, soil, max(o, K.x * smoothstep(0.44, 0.60, fbm(p * 0.5 + 30.0)))); }`;
const FA = common + /* glsl */ `
  void main(){
    vec2 p = world(); float o = smoothstep(0.2, 1.4, outside(p)), sd = side(p), st = step(0.5, sd); vec4 K = mix(uK0, uK1, st), Z = st > 0.5 ? uS1 : uS0; o = max(o, K.x * smoothstep(0.44, 0.60, fbm(p * 0.5 + 30.0)) * 0.85);
    vec2 id = floor(slab(p, Z.xy) / Z.xy); float tone = h21(id + 3.0);
    float g1 = fbm(p * 0.35), g2 = fbm(p * 2.6 + 5.0), g3 = vnoise(p * 46.0);
    vec3 conc = mix(mix(uA0, uA1, sd), mix(uB0, uB1, sd), clamp(g1 * 0.75 + tone * 0.35, 0.0, 1.2));
    conc *= 0.84 + g2 * 0.32; conc *= 0.93 + g3 * 0.14; if (K.y > 0.0) conc *= mix(1.0, 0.80 + 0.32 * stones(p), K.y); if (K.w > 0.5) conc *= 0.86 + 0.28 * h21(vec2(floor(p.x / 0.62), floor(p.y / Z.y)));
    conc = mix(conc, vec3(0.105, 0.088, 0.075), smoothstep(0.58, 0.85, fbm(p * 0.8 + 21.0)) * 0.42); // rust and oil
    float rough = 0.78 + (g2 - 0.5) * 0.3;
    float pz = p.y / ${PZ.toFixed(2)} + 0.5; vec3 paintS = vec3(0.0); float px = (p.x - uBox.z) / uBox.w; if (px > 0.0 && px < 1.0 && pz > 0.0 && pz < 1.0) paintS = texture2D(tPaint, vec2(px, 1.0 - pz)).rgb;
    float wear = smoothstep(0.30, 0.52, fbm(p * 3.1 + 40.0) * 0.62 + vnoise(p * 17.0) * 0.38); paintS *= wear * (1.0 - o);
    conc = mix(conc, vec3(0.50, 0.48, 0.42), paintS.r * 0.40); conc = mix(conc, vec3(0.235, 0.165, 0.120), paintS.g * 0.55); conc = mix(conc, vec3(0.55, 0.33, 0.075), paintS.b * 0.66);
    rough = mix(rough, 0.55, max(paintS.r, max(paintS.g, paintS.b)) * 0.7);
    conc = mix(conc, vec3(0.034, 0.032, 0.031), smoothstep(0.66, 0.90, fbm(p * 0.34 + 140.0)) * 0.34); // old scorch and drag marks; kept quiet so that new blood means something
    float tr = 1.0 - smoothstep(0.0, 0.30, abs(abs(p.y * 0.94 + p.x * 0.10 + 3.0 + sin(p.x * 0.16) * 1.6) - 0.85));
    conc *= 1.0 - clamp(tr, 0.0, 1.0) * smoothstep(0.32, 0.6, fbm(p * 1.1 + 33.0)) * (0.30 + 0.30 * step(0.5, fract(p.x * 5.0 + p.y * 3.0)));
    conc *= 0.80; conc *= mix(0.45, 1.0, seams(p, K, Z)); conc *= 1.0 - cracks(p) * 0.72 * (1.0 - K.y);
    float s = fbm(p * 1.7 + 3.0); vec3 soil = mix(vec3(0.052, 0.024, 0.022), mix(vec3(0.118, 0.062, 0.054), vec3(0.094, 0.076, 0.084), K.x), s) * (0.7 + 0.6 * fbm(p * 8.0)); soil = mix(soil, vec3(0.085, 0.036, 0.032), smoothstep(${(BZ / 2 - 6).toFixed(1)}, ${(BZ / 2 - 0.6).toFixed(1)}, abs(p.y)));
    vec3 c = mix(conc, soil, o); c = mix(c, c * 0.55, smoothstep(-0.5, 0.4, outside(p)) * (1.0 - o)); gl_FragColor = vec4(sqrt(c), mix(rough, 0.95, o));
  }`;
const FB = common + /* glsl */ `
  void main(){
    vec2 p = world(); float od = outside(p), o = smoothstep(0.2, 1.4, od), sd = side(p); float e = 0.024; vec4 K = mix(uK0, uK1, sd), Z = sd > 0.5 ? uS1 : uS0;
    float h0 = height(p, o, sd), hx = height(p + vec2(e, 0.0), o, sd), hz = height(p + vec2(0.0, e), o, sd); vec2 d = clamp(vec2(hx - h0, hz - h0) / e * 0.55, -1.0, 1.0);
    float pud = fbm(p * 0.21 + 60.0) * 0.72 + fbm(p * 0.9 + 12.0) * 0.28 - (seams(p, K, Z) - 1.0) * 0.06 + K.z; pud *= 1.0 - o * 0.85;
    vec2 q = p + (vec2(fbm(p * 0.8), fbm(p * 0.8 + 9.0)) - 0.5) * 3.0; float v = (1.0 - smoothstep(0.0, 0.07, vor(q * 0.42))) + 0.6 * (1.0 - smoothstep(0.0, 0.09, vor(q * 1.1 + 3.0)));
    v *= max(smoothstep(-3.0, 0.8, od), K.x * smoothstep(0.42, 0.62, fbm(p * 0.2 + 15.0)) * 0.8) * (0.45 + 0.55 * smoothstep(0.42, 0.62, fbm(p * 0.3 + 80.0)));
    gl_FragColor = vec4(d * 0.5 + 0.5, pud, clamp(v, 0.0, 1.0));
  }`;

// The two bake shaders are heavy to compile, so one pair serves every section and stays alive.
function oven() { const u = {}; for (const k of ['tPaint', 'uBox', 'uA0', 'uB0', 'uA1', 'uB1', 'uS0', 'uS1', 'uK0', 'uK1', 'uBlend', 'uWest']) u[k] = { value: null }; const mats = [FA, FB].map((f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: quadVert, fragmentShader: f, depthTest: false, depthWrite: false })); return { u, mats, quad: new FullScreenQuad(mats[0]) }; }
// One section of ground, baked in tiles. `tile(i)` does a slice of the work.
class Ground {
  constructor(r, s, next, density, oven) {
    this.oven = oven;
    this.r = r; const L = LOOK[s.theme], N = LOOK[next], w0 = wx(s.x0), W = (s.x1 - s.x0) * S, pad = s.i === 0 ? 17 : 0; this.x = w0 - pad; this.w = W + pad; this.box = new THREE.Vector2(this.x, this.w);
    const max = r.capabilities.maxTextureSize, w = Math.min(max, Math.round(this.w * density)), h = Math.min(max, Math.round(BZ * density)), mk = () => { const t = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); t.texture.anisotropy = Math.min(4, r.capabilities.getMaxAnisotropy()); t.scissorTest = true; return t; };
    this.A = mk(); this.B = mk(); this.paint = new THREE.CanvasTexture(paintCanvas(s)); this.paint.colorSpace = THREE.NoColorSpace; this.paint.anisotropy = 4;
    const V3 = (a) => ({ value: new THREE.Vector3(...a) }), K = (l) => ({ value: new THREE.Vector4(l.soil, l.gravel, l.wet, l.plank) }), Sz = (l) => ({ value: new THREE.Vector4(l.slab[0], l.slab[1], 0, 0) }), u = { tPaint: { value: this.paint }, uBox: { value: new THREE.Vector4(this.x, this.w, w0, W) }, uA0: V3(L.a), uB0: V3(L.b), uA1: V3(N.a), uB1: V3(N.b), uS0: Sz(L), uS1: Sz(N), uK0: K(L), uK1: K(N), uBlend: { value: s.type === 'pass' ? 1 : 0 }, uWest: { value: s.i === 0 ? w0 : -1e6 } };
    this.u = u; this.nx = Math.ceil(w / 300); this.ny = Math.ceil(h / 600); this.tiles = this.nx * this.ny * 2; this.done = 0;
  }
  tile() {
    const n = this.nx * this.ny, k = this.done++, b = k >= n, i = k % n, rt = b ? this.B : this.A, w = Math.ceil(rt.width / this.nx), h = Math.ceil(rt.height / this.ny), r = this.r, old = r.getRenderTarget(), ac = r.autoClear, { u, mats, quad } = this.oven; for (const q in u) u[q].value = this.u[q].value;
    rt.scissor.set((i % this.nx) * w, Math.floor(i / this.nx) * h, w, h); rt.texture.generateMipmaps = i === n - 1; r.autoClear = false; r.setRenderTarget(rt); quad.material = mats[b ? 1 : 0]; quad.render(r); r.setRenderTarget(old); r.autoClear = ac;
    if (this.done >= this.tiles) this.paint.dispose();
  }
  dispose() { this.A.dispose(); this.B.dispose(); if (this.done < this.tiles) this.paint.dispose(); }
}

export class World {
  constructor(renderer, scene, quality) {
    this.renderer = renderer; this.scene = scene; this.q = quality; this.density = Math.min(46, quality.bake / 88);
    const G = () => { const g = new THREE.Group(); this.scene.add(g); return g; }; this.group = G(); this.ground = G(); this.grass = G(); this.props = G(); // ground and grass are left out of reflections
    this.gu = { tSplat: { value: null }, tRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uVein: { value: 1 }, tFilm: { value: null }, uFilm: { value: 0 }, tVel: { value: null }, uFp: { value: 0 } };
    this.mat = makeActorMaterial({}, { blood: 0.05, wear: 0.42, rim: '#5a6066' }); this.chunks = new Map(); this.jobs = []; this.oven = oven(); this.hire(); this.level = null; this.gx = 0; this.age = 0;
    this.grassKit(); this.buildSky(); this.buildShafts(); this.buildLights(quality); this.buildReflection(); this.signs = {}; this.applyMood(0);
  }

  // ---------------------------------------------------------------- chunks
  hire() {
    this.orders = new Map(); this.orderId = 0; const quit = () => { this.mason = null; for (const c of this.orders.values()) c.wait = 0; this.orders.clear(); };
    try { const w = (this.mason = new Mason()); w.onerror = (e) => { e.preventDefault?.(); quit(); }; w.onmessage = ({ data }) => { const c = this.orders.get(data.id); this.orders.delete(data.id); if (!c) return; c.wait = 0; c.sign = data.sign; c.geos = {}; for (const k in data.out) { const o = data.out[k]; if (!o) { c.geos[k] = null; continue; } const g = (c.geos[k] = new THREE.BufferGeometry()); g.setIndex(new THREE.BufferAttribute(o.i, 1)); for (const n in o.a) g.setAttribute(n, new THREE.BufferAttribute(o.a[n][0], o.a[n][1])); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(o.r[0], o.r[1], o.r[2]), o.r[3]); } }; } catch { quit(); }
  }
  order(c) { if (!this.mason) return; const id = ++this.orderId; try { this.mason.postMessage({ id, s: c.s }); this.orders.set(id, c); c.wait = performance.now() + 4000; } catch { c.wait = 0; } }
  setLevel(level, { bare = false, drop = false } = {}) { // a new run keeps whatever is identical, which is always the first yard
    for (const j of [...this.jobs]) this.drop(j.c.s.i); const had = this.chunks.size > 0; this.level = level; this.jobs = []; // (half-built sections start over)
    this.age = 0; this.bare = bare; this.dropIn = drop; for (const [k, c] of [...this.chunks]) if (c.key !== this.keyOf(level.sections[k])) this.drop(k); else { c.s = level.sections[k]; c.geos = null; c.wait = 0; this.dress(c); }
    this.want(0, true, had ? 1 : 2);
  }
  keyOf(s) { if (!s) return ''; const n = this.nextTheme(s); return [s.i, s.x0, s.x1, s.theme, n, s.kind, s.type, s.gateY, s.inY, s.gap ? s.gap.x0 : 0, s.i === 0 ? '' : s.walls.length].join(); }
  nextTheme(s) { if (s.type === 'zone') return s.theme; const n = this.level.sections[s.i + 1]; return n ? n.theme : s.theme; }
  drop(k) { const c = this.chunks.get(k); if (!c) return; this.chunks.delete(k); this.jobs = this.jobs.filter((j) => j.c !== c); c.bake.dispose(); for (const o of c.objs) { o.parent?.remove(o); if (!o.isInstancedMesh) o.geometry?.dispose(); else o.dispose(); if (o.userData.own) o.material.dispose(); } }
  // Everything near the camera exists; everything a little further on is being prepared.
  want(x, now = false, upTo = 2) {
    const lv = this.level; if (!lv) return; for (const [k, c] of this.chunks) if (!lv.sections[k] || wx(c.s.x1) < x - 74 || wx(c.s.x0) > x + 120) this.drop(k);
    for (const s of lv.sections) if (!this.chunks.has(s.i) && wx(s.x1) > x - 62 && wx(s.x0) < x + 100 && (s.type === 'zone' || lv.sections[s.i + 1] || lv.plain)) this.add(s);
    if (now) { let n = 0; for (const j of this.jobs) if (j.c.s.i < upTo) { j.f(); n++; } this.jobs = this.jobs.filter((j) => j.c.s.i >= upTo); }
  }
  add(s) {
    const c = { s, key: this.keyOf(s), objs: [], drops: [] }; this.chunks.set(s.i, c); this.order(c); const J = (f, need = false) => this.jobs.push({ c, f, need });
    c.bake = new Ground(this.renderer, s, this.nextTheme(s), this.density, this.oven); J(() => { this.groundMesh(c); }); for (let i = 0; i < c.bake.tiles; i++) J(() => { c.bake.tile(); if (c.bake.done >= c.bake.tiles) c.ground.visible = true; });
    J(() => this.mesh(c, 'edges'), true); J(() => { this.mesh(c, 'skyline'); if (c.sign) this.sign(c, c.sign); }, true); J(() => this.mesh(c, 'litter', this.props, false), true); this.dress(c, J); J(() => this.plant(c)); if (!s.plain) J(() => this.shafts(c));
  }
  // The parts that differ between two runs of the same yard.
  dress(c, J = (f, need = false) => this.jobs.push({ c, f, need })) {
    for (const o of c.drops) { o.parent?.remove(o); o.geometry.dispose(); c.objs.splice(c.objs.indexOf(o), 1); } c.drops = []; const s = c.s, tag = (o) => { if (o) c.drops.push(o); return o; };
    J(() => { c.walls = tag(this.mesh(c, 'walls')); if (c.walls && s.i === 0 && this.dropIn) { c.fall = 0; c.walls.position.y = 16; } }, true); J(() => tag(this.mesh(c, 'ends')), true);
    J(() => { const g = (c.gate = tag(this.mesh(c, 'gate'))); if (g) { g.position.set(wx(s.gate.x), 0, wz(s.gate.y)); c.sink = s.open ? 1 : 0; g.userData.moving = 1; } if (s.gap) { this.pit(c); c.decks = s.gap.decks.map((d, i) => { const m = tag(this.mesh(c, 'deck' + i)); m.position.set(wx(s.gap.x1), 0, wz(d.y)); m.userData.d = d; m.userData.a = d.down ? 0 : 1; m.userData.moving = 1; return m; }); } }, true);
  }
  mesh(c, name, parent = this.props, cast = true) {
    let g = c.geos?.[name]; if (g === undefined) { const b = new Mesher(), r = parts(c.s)[name](b); if (name === 'skyline') c.sign = r; g = b.list.length ? b.build() : null; } if (!g) return null;
    const m = new THREE.Mesh(g, this.mat); m.castShadow = cast; m.receiveShadow = true; parent.add(m); c.objs.push(m); return m;
  }
  // Runs until the budget for this frame is spent; hurries when the player is about to see a gap.
  work(ms) {
    const t = performance.now(); let n = 0;
    while (this.jobs.length && (n === 0 || performance.now() - t < ms)) { const k = this.jobs.findIndex((j) => !(j.need && j.c.wait > t)); if (k < 0) return; this.jobs.splice(k, 1)[0].f(); n++; if (n >= 3 && ms < 5) return; }
  }
  update(dt, raw, x, view) {
    this.gx = x; this.age += dt; this.want(x); if (this.jobs.length) { const s = this.jobs[0].c.s; this.work(wx(s.x0) < x + 34 && wx(s.x1) > x - 34 ? 9 : 2.2); }
    for (const c of this.chunks.values()) {
      if (c.walls && c.s.i === 0) c.walls.visible = !this.bare;
      const g = c.gate; if (g && c.s.open && c.sink < 1) { if (c.s.gate.kind === 'rockfall') { c.sink = 1; g.visible = false; } else { c.sink = Math.min(1, c.sink + dt / 1.5); g.position.y = -3.75 * c.sink * c.sink * (3 - 2 * c.sink) + (c.sink < 1 ? Math.sin(this.age * 70) * 0.012 : 0); if (Math.random() < 0.5) view?.smoke(g.position.x + (Math.random() - 0.5), 0.1, g.position.z + (Math.random() - 0.5) * 7, 1, [0.13, 0.12, 0.115], 0.7, 0.3, 0.4); } }
      if (g && c.s.open && c.sink >= 1 && c.s.gate.kind !== 'rockfall') g.position.y = -3.75; if (g) g.userData.off = c.sink >= 1;
      for (const m of c.decks || []) { const d = m.userData.d, a = m.userData.a; if (d.down && a > 0) { m.userData.v = (m.userData.v || 0) + dt * 0.75; m.userData.a = Math.max(0, a - m.userData.v * dt); if (m.userData.a === 0 && !m.userData.hit) { m.userData.hit = 1; view?.slam(m.position.x - (c.s.gap.x1 - c.s.gap.x0) * S, m.position.z, d.w * S); } } m.rotation.z = -m.userData.a * 1.22; }
      if (c.fall !== undefined && c.walls) { c.fall += dt; const q = Math.min(1, c.fall / 0.55); c.walls.position.y = (1 - q * q) * 16; if (q === 1) { delete c.fall; view?.settle(c.s); } }
    }
  }
  groundMesh(c) {
    const s = c.s, x0 = s.i === 0 ? -120 : wx(s.x0), x1 = wx(s.x1), g = new THREE.PlaneGeometry(x1 - x0, 190); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, 0); const m = new THREE.Mesh(g, this.groundMaterial(c)); m.receiveShadow = true; m.renderOrder = 5; m.visible = false; m.userData.own = 1; c.ground = m; this.ground.add(m); c.objs.push(m);
  }
  // What lies at the bottom of a gap: harbour water, or the Zone itself.
  deep(water) { return (this.pitM ||= {})[water] ||= new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime }, vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vP; uniform float uTime; ${NOISE_GLSL} void main(){ vec2 p = vP.xz; ${water ? 'float n = fbm(p * 0.9 + vec2(0.0, uTime * 0.25)), k = fbm(p * 2.3 - vec2(uTime * 0.12, uTime * 0.3) + n); vec3 c = mix(vec3(0.010, 0.016, 0.022), vec3(0.060, 0.085, 0.105), smoothstep(0.35, 0.8, k)) + vec3(0.30, 0.34, 0.36) * smoothstep(0.66, 0.74, k) * 0.5;' : 'float n = fbm(p * 0.5 + uTime * 0.03), k = fbm(p * 1.4 - uTime * 0.05 + n * 2.0); vec3 c = mix(vec3(0.02, 0.008, 0.008), vec3(0.55, 0.09, 0.04), smoothstep(0.42, 0.75, k) * 0.8) + vec3(1.8, 0.5, 0.12) * smoothstep(0.64, 0.72, k);'} gl_FragColor = vec4(c, 1.0); }` }); }
  pit(c) {
    const s = c.s, x0 = wx(s.gap.x0), x1 = wx(s.gap.x1); c.drops.push(this.mesh(c, 'pit', this.ground)); const g = new THREE.PlaneGeometry(x1 - x0 + 1, HZ * 2 + 34); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, -4.4, 0);
    const m = new THREE.Mesh(g, this.deep(s.theme === 'docks' && s.type === 'zone')); this.ground.add(m); c.objs.push(m); c.drops.push(m);
  }
  sign(c, at) {
    const name = { yard: 'SECTOR 7', rail: 'RAIL YARD', ward: 'HOSPITAL', docks: 'HARBOUR' }[c.s.theme]; if (!name) return; let m = this.signs[name]; if (!m) { const v = document.createElement('canvas'); v.width = 1024; v.height = 200; const g = v.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 200); g.fillStyle = '#fff'; g.font = '800 200px "Saira Extra Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 512, 110); m = this.signs[name] = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(v), color: new THREE.Color(LOOK[c.s.theme].flood).multiplyScalar(3.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); }
    const o = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.15), m); o.position.set(...at); this.props.add(o); c.objs.push(o);
  }

  groundMaterial(c) {
    const B = c.bake, own = { tA: { value: B.A.texture }, tB: { value: B.B.texture }, uBake: { value: B.box }, uGap: { value: c.s.gap ? new THREE.Vector2(wx(c.s.gap.x0), wx(c.s.gap.x1)) : new THREE.Vector2(1e6, -1e6) } };
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.gu, own, NU, { uTime: U.uTime, uWet: U.uWet, uRain: U.uRain, uWin: U.uWin });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying vec4 vRC; uniform mat4 uReflM;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 gw = modelMatrix * vec4(position, 1.0); vGW = gw.xyz; vRC = uReflM * gw;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vGW; varying vec4 vRC;
        uniform sampler2D tA, tB, tSplat, tRefl, tFilm; uniform float uTime, uWet, uRain, uReflOn, uVein, uFilm, uFp; uniform vec2 uBake, uGap, uWin; float gFilm; vec2 gFd;
        ${FAST_NOISE}
        vec2 ripples(vec2 p, float t){ vec2 s = vec2(0.0); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 1.7 : 2.6) + float(k) * 7.3; vec2 id = floor(q), f = fract(q) - 0.5; vec2 r = h22(id + floor(t + h21(id)) * 3.1); vec2 c = f - (r - 0.5) * 0.5; float a = fract(t + h21(id)); float d = length(c); float w = sin((d - a * 0.5) * 42.0) * exp(-abs(d - a * 0.5) * 16.0) * (1.0 - a); s += (d > 0.001 ? c / d : vec2(0.0)) * w; } return s; }
        float gPud; vec2 gD; float gVein;`)
        .replace('#include <map_fragment>', `
          { float gx = min(vGW.x - uGap.x, uGap.y - vGW.x); if (gx > 0.0 && gx > 0.10 + 0.5 * vnoise(vGW.xz * 1.3) + 0.22 * vnoise(vGW.xz * 5.1)) discard; }
          vec2 guv = vec2((vGW.x - uBake.x) / uBake.y, 0.5 - vGW.z / ${BZ.toFixed(1)});
          vec4 gA = texture2D(tA, guv), gB = texture2D(tB, guv);
          vec3 alb = gA.rgb * gA.rgb; gD = (gB.xy - 0.5) * 2.0; gVein = gB.w;
          float det = vnoise(vGW.xz * 90.0) * 0.6 + vnoise(vGW.xz * 41.0) * 0.4; alb *= 0.86 + det * 0.28;
          vec2 suv = vec2(vGW.x / ${PX.toFixed(2)} + 0.5, 0.5 - vGW.z / ${PZ.toFixed(2)});
          float win = smoothstep(0.0, 2.5, ${(PX / 2).toFixed(2)} - abs(vGW.x - uWin.x)) * step(abs(suv.y - 0.5), 0.5); // the window that remembers
          vec4 sp = win > 0.0 ? texture2D(tSplat, suv) * win : vec4(0.0);
          alb = alb * (1.0 - clamp(sp.a, 0.0, 1.0)) + sp.rgb;
          float lvl = 0.655 - uWet * 0.135;
          gPud = smoothstep(lvl, lvl + 0.055, gB.z);
          float damp1 = smoothstep(lvl - 0.16, lvl, gB.z);
          alb *= mix(1.0, 0.86, uWet) * mix(1.0, 0.74, damp1) * mix(1.0, 0.70, gPud);
          gFilm = 0.0; gFd = vec2(0.0);
          if (uFilm > 0.5 && win > 0.0) { vec2 fu = vec2(suv.x, 1.0 - suv.y); vec4 fl = texture2D(tFilm, fu) * win; if (fl.a > 0.01) { gFilm = smoothstep(0.10, 0.42, fl.a); vec2 e = vec2(0.055 / ${PX.toFixed(2)}, 0.055 / ${PZ.toFixed(2)}); gFd = vec2(texture2D(tFilm, fu + vec2(e.x, 0.0)).a - fl.a, texture2D(tFilm, fu + vec2(0.0, e.y)).a - fl.a); vec3 fc = fl.rgb / max(fl.a, 0.05); alb = mix(alb, fc * mix(1.0, 0.62, smoothstep(0.3, 1.0, fl.a)), gFilm * mix(0.94, 0.80, gPud)); } }
          diffuseColor.rgb = alb * (1.0 - 0.42 * uFp);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = gA.a; roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.62, max(uWet * 0.7, damp1)); roughnessFactor = mix(max(roughnessFactor, 0.42), 0.09, smoothstep(0.86, 1.0, gPud)); roughnessFactor = mix(roughnessFactor, 0.32, clamp(sp.a, 0.0, 1.0) * 0.6); roughnessFactor = mix(roughnessFactor, 0.17, gFilm * (1.0 - gPud)); roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.86), uFp * (1.0 - gPud) * (1.0 - gFilm));`)
        .replace('#include <normal_fragment_maps>', `
          vec2 gd = gD * (1.0 - gPud); gd += vec2(vnoise(vGW.xz * 60.0) - 0.5, vnoise(vGW.xz * 60.0 + 9.0) - 0.5) * 0.14 * (1.0 - gPud) * (1.0 - damp1 * 0.8); gd *= 1.0 - damp1 * 0.5;
          if (uRain > 0.01) gd += ripples(vGW.xz, uTime * 1.5) * gPud * uRain * 0.17;
          gd += vec2(sin(vGW.x * 3.0 + uTime * 1.1), cos(vGW.z * 3.4 + uTime * 0.9)) * 0.006 * gPud;
          gd = mix(gd, gd * 0.35, gFilm) + clamp(gFd * 3.2, -0.8, 0.8) * smoothstep(0.02, 0.25, gFilm);
          normal = normalize((viewMatrix * vec4(normalize(vec3(-gd.x, 1.0, -gd.y)), 0.0)).xyz);`)
        .replace('#include <emissivemap_fragment>', `
          float pulse = 0.55 + 0.45 * sin(uTime * 1.3 + fbm(vGW.xz * 0.3) * 12.0 - length(vGW.xz) * 0.35);
          totalEmissiveRadiance += vec3(1.5, 0.07, 0.045) * gVein * gVein * pulse * uVein;`)
        .replace('#include <opaque_fragment>', `
          if (uReflOn > 0.5) {
            vec2 rc = vRC.xy / vRC.w + gd * 0.09;
            float cosT = saturate(dot(normal, normalize(vViewPosition)));
            float fr = 0.20 + 0.75 * pow(1.0 - cosT, 2.2);
            vec3 sharp = min(texture2D(tRefl, rc).rgb, vec3(0.9));
            vec3 soft = min(texture2DLodEXT(tRefl, rc, 4.5).rgb, vec3(3.0));
            outgoingLight = mix(outgoingLight, min(outgoingLight, vec3(0.7)), gPud); // lamps glint in puddles without burning out
            outgoingLight = mix(outgoingLight, sharp, gPud * min(fr * 1.35, 0.85));
            outgoingLight = mix(outgoingLight, sharp * vec3(0.9, 0.5, 0.46), gFilm * (1.0 - gPud) * min(fr * 0.62, 0.5));
            outgoingLight += soft * fr * uWet * 0.34 * (1.0 - gPud) * (0.35 + damp1);
          }
          #include <opaque_fragment>`)
        .replace(/texture2DLodEXT/g, 'textureLod');
    };
    return mat;
  }

  buildSky() {
    this.sky = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() } };
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...this.sky, uTime: U.uTime },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; uniform vec3 top, mid, low; uniform float uTime; ${NOISE_GLSL}
        void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
          vec3 c = mix(low, mid, smoothstep(0.0, 0.22, h)); c = mix(c, top, smoothstep(0.15, 0.75, h));
          vec2 q = d.xz / (h + 0.22); float n = fbm(q * 1.3 + uTime * 0.012); float n2 = fbm(q * 3.0 - uTime * 0.02 + n);
          float cl = smoothstep(0.38, 0.85, n * 0.7 + n2 * 0.4); c = mix(c, mix(low * 1.35, top * 0.5, smoothstep(0.0, 0.5, h)), cl * 0.85 * smoothstep(0.0, 0.1, h));
          gl_FragColor = vec4(c, 1.0); }`,
    });
    const s = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 20), m); s.renderOrder = -10; s.frustumCulled = false; this.group.add(s); this.skyMesh = s;
  }

  // Light shafts from the flood towers.
  buildShafts() {
    this.shaftMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0.1 }, uTime: U.uTime, c: { value: new THREE.Color('#ffc27a') } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float k, uTime; uniform vec3 c; ${NOISE_GLSL} void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 2.2) * pow(max(vUv.y, 0.0), 1.6); a *= 0.75 + 0.5 * vnoise(vUv * vec2(9.0, 3.0) + uTime * 0.12); gl_FragColor = vec4(c * a * k, 1.0); }` });
  }
  shafts(c) { for (const [x, z, q] of towersOf(c.s)) { const from = new THREE.Vector3(x, 7.8, z), to = new THREE.Vector3(x + q * 12, 0, z * 0.46), L = from.distanceTo(to), o = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 3.6, L, 28, 1, true), this.shaftMat); o.position.copy(from).lerp(to, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize()); o.renderOrder = 5; this.props.add(o); c.objs.push(o); } }

  grassKit() {
    const blades = 6, seg = 3, pos = [], nor = [], tip = [], idx = [], R = rng(5);
    for (let i = 0; i < blades; i++) {
      const a = R() * 6.28, d = R() * 0.24, h = 0.45 + R() * 0.75, w = 0.028 + R() * 0.02, lean = 0.12 + R() * 0.35, la = R() * 6.28, bx = Math.cos(a) * d, bz = Math.sin(a) * d, base = pos.length / 3;
      for (let k = 0; k <= seg; k++) { const t = k / seg, ww = w * (1 - t * 0.92), x = bx + Math.cos(la) * lean * t * t, z = bz + Math.sin(la) * lean * t * t; for (const s of [-1, 1]) { pos.push(x + Math.sin(la) * ww * s, h * t, z - Math.cos(la) * ww * s); nor.push(Math.cos(la) * 0.4, 0.85, Math.sin(la) * 0.4); tip.push(t); } if (k < seg) { const q = base + k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1)); g.setIndex(idx);
    this.push = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) };
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime: U.uTime, uWind: U.uWind, uPush: this.push, tVel: this.gu.tVel, uFilm: this.gu.uFilm, uWin: U.uWin });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTip; varying float vTip; varying float vHue; uniform float uTime, uWind, uFilm; uniform vec4 uPush[8]; uniform vec2 uWin; uniform sampler2D tVel;')
        .replace('#include <project_vertex>', `vec4 gw = instanceMatrix * vec4(transformed, 1.0); vec2 o = instanceMatrix[3].xz; vTip = aTip; vHue = fract(sin(dot(o, vec2(12.9, 78.2))) * 43758.5);
          float t2 = aTip * aTip; float gust = sin(o.x * 0.35 + o.y * 0.22 - uTime * 1.6) * 0.5 + 0.5;
          gw.x += (sin(uTime * 2.3 + o.x * 1.7 + o.y) * 0.07 + gust * 0.24) * t2 * uWind; gw.z += (cos(uTime * 1.9 + o.y * 1.3) * 0.06 + gust * 0.07) * t2 * uWind;
          for (int i = 0; i < 8; i++) { vec2 d = gw.xz - uPush[i].xy; float l = length(d); float f = (1.0 - smoothstep(0.0, uPush[i].z, l)) * uPush[i].w; gw.xz += (l > 0.001 ? d / l : vec2(0.0)) * f * t2; gw.y -= f * t2 * 0.45; }
          if (uFilm > 0.5) { vec2 fu = o / vec2(${PX.toFixed(2)}, ${PZ.toFixed(2)}) + 0.5; fu.y = clamp(fu.y, 0.005, 0.995); vec2 fv = texture2D(tVel, fu).xy * step(abs(o.x - uWin.x), ${(PX / 2 - 1).toFixed(1)}); float fs = length(fv); if (fs > 0.05) { float b = min(fs * 0.10, 0.85) * t2; gw.xz += fv / fs * b; gw.y -= b * 0.55; } }
          vec4 mvPosition = modelViewMatrix * gw; gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTip; varying float vHue;')
        .replace('#include <color_fragment>', 'vec3 gc = mix(vec3(0.030, 0.006, 0.010), mix(vec3(0.42, 0.028, 0.040), vec3(0.60, 0.085, 0.045), vHue), vTip * vTip * 0.9 + vTip * 0.1); diffuseColor.rgb = gc;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(0.30, 0.015, 0.02) * vTip * vTip * vTip * (0.35 + vHue * 0.6);');
    };
    this.grassG = g; this.grassM = mat;
  }
  plant(c) { // in tiles, so only the grass in view is ever drawn
    const s = c.s, X0 = wx(s.x0) - (s.i === 0 ? 14 : 0), X1 = wx(s.x1), R = rng(s.x0 + 5), cells = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), dens = LOOK[s.theme].grass, count = this.q.grass * ((X1 - X0) / 78) * Math.min(1.2, dens); let n = 0, guard = 0;
    const noise = (x, z) => 0.5 + 0.25 * Math.sin(x * 0.55 + Math.sin(z * 0.4) * 2) + 0.25 * Math.sin(z * 0.62 + Math.sin(x * 0.33 + 2) * 2), W0 = s.i === 0 ? wx(s.x0) : -1e9;
    while (n < count && guard++ < count * 40) {
      const x = X0 + R() * (X1 - X0), z = (R() * 2 - 1) * (HZ + 12), d = Math.max(Math.abs(z) - HZ, W0 - x), k = noise(x, z); if (s.gap && x > wx(s.gap.x0) - 0.4 && x < wx(s.gap.x1) + 0.4) continue;
      if (d < -1.7 * dens || (d < 0.3 && R() > 0.08 * (k > 0.6 ? 3 : 0.15)) || R() > 0.25 + k * 0.9 || (z < -HZ - 5.4 && Math.abs(x - (X0 + X1) / 2) < 13.5)) continue;
      const v = (0.55 + R() * 0.7 + k * 0.4) * (z > HZ ? 0.72 : 1) * (d < 0.3 ? 0.55 : 1); M.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, R() * 6.28), new THREE.Vector3(v, v, v)); n++; const key = Math.floor((x - X0) / 14) * 100 + Math.floor((z + 60) / 12); let e = cells.get(key); if (!e) cells.set(key, (e = [])); e.push(...M.elements);
    }
    for (const e of cells.values()) { const m = new THREE.InstancedMesh(this.grassG, this.grassM, e.length / 16); m.instanceMatrix.array.set(e); m.receiveShadow = true; m.computeBoundingSphere(); m.boundingSphere.radius += 1.5; this.grass.add(m); c.objs.push(m); }
  }

  buildLights(q) {
    this.hemi = new THREE.HemisphereLight('#6a7f95', '#3a1a1c', 1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffb08a', 2); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(q.shadow, q.shadow); s.camera.left = -25; s.camera.right = 25; s.camera.top = 21; s.camera.bottom = -21; s.camera.near = 1; s.camera.far = 80; s.bias = -0.0006; s.normalBias = 0.035; s.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    this.floods = [0, 1, 2, 3].map(() => { const l = new THREE.SpotLight('#ffbd78', 0, 46, 0.62, 0.85, 1.1); l.position.set(0, 7.8, 0); this.scene.add(l, l.target); return l; });
    this.scene.fog = new THREE.Fog('#5a1a1e', 0.11, 0.004);
    // Small generated environment so metal and wet armour have something to reflect.
    const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'varying vec3 d; void main(){ vec3 c = mix(vec3(0.30,0.12,0.10), vec3(0.22,0.28,0.33), smoothstep(-0.05,0.55,d.y)); c = mix(vec3(0.05,0.035,0.04), c, smoothstep(-0.25,0.0,d.y)); gl_FragColor = vec4(c,1.0); }' })));
    for (const [x, z] of [[-20, -14], [20, -14], [-20, 14], [20, 14]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6, 3.4) })); l.position.set(x, 16, z); es.add(l); }
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
  }

  // The four lamps nearest the camera, easing out before they change place.
  aimFloods(x, k) {
    const all = []; for (const c of this.chunks.values()) if (!c.s.plain) for (const t of towersOf(c.s)) all.push(t); all.sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x));
    this.floods.forEach((l, i) => { const t = all[i]; if (!t) { l.intensity = 0; return; } const d = Math.abs(t[0] - x); l.position.set(t[0], 7.8, t[1]); l.target.position.set(t[0] + t[2] * 14, 0, t[1] * 0.36); l.color.copy(this.floodC); l.intensity = (230 - 105 * k) * clamp((36 - d) / 9, 0, 1); });
  }
  // 0 = dusk, 1 = night; the place itself decides the colours
  applyMood(k, flash = 0, fogAmt = 0, rain = 0) {
    const [na, nb, t] = lookAt(this.level, this.gx / S + 800), A = LOOK[na], B = LOOK[nb], c1 = (this._t ||= new THREE.Color()), c2 = (this._t2 ||= new THREE.Color()), pair = (o, p) => c2.set(o[p][0]).lerp(c1.set(o[p][1]), k), mix = (c, p) => { c.copy(pair(A, p)); if (t > 0) c.lerp(pair(B, p), t); return c; };
    mix(this.sun.color, 'sun'); this.sun.intensity = (4.1 - 2.4 * k) * (1 - rain * 0.35) + flash * 5; if (flash > 0) this.sun.color.lerp(c2.set('#dfeaff'), Math.min(1, flash));
    mix(this.hemi.color, 'hemi'); mix(this.hemi.groundColor, 'hg'); this.hemi.intensity = 0.95 + 0.35 * k + flash * 1.4; (this.floodC ||= new THREE.Color()).set(A.flood).lerp(c2.set(B.flood), t); this.aimFloods(this.gx, k); this.shaftMat.uniforms.k.value = 0.028 + 0.075 * k + fogAmt * 0.09 + rain * 0.03; this.shaftMat.uniforms.c.value.copy(this.floodC); (this.haze ||= new THREE.Color()).setRGB(...A.haze.map((v, i) => v + (B.haze[i] - v) * t));
    const f = this.scene.fog; mix(f.color, 'fog'); f.color.lerp(c2.set(k > 0.5 ? '#6a6d80' : '#7a6a6c'), fogAmt * 0.45); if (flash > 0) f.color.lerp(c2.set('#8a90b0'), flash * 0.3);
    f.near = 0.105 + fogAmt * 0.05; f.far = 0.0020 + fogAmt * (0.009 - 0.004 * k) + rain * 0.0012;
    mix(this.sky.top.value, 'top'); mix(this.sky.mid.value, 'mid'); mix(this.sky.low.value, 'low'); this.skyMesh.position.x = this.gx;
    U.uRim.value.set('#7a6656').lerp(c2.set('#4a5a72'), k); this.scene.environmentIntensity = 0.60 - 0.27 * k; this.gu.uVein.value = 0.35 + 0.35 * k;
  }

  buildReflection() {
    this.rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.vcam = new THREE.PerspectiveCamera(); this.gu.tRefl.value = this.rt.texture;
  }
  setReflectionSize(w, h) { this.rt.setSize(Math.max(2, w | 0), Math.max(2, h | 0)); }

  // Mirror the camera in the ground plane and render what the puddles see.
  renderReflection(camera, hide) {
    const vc = this.vcam, r = this.renderer;
    camera.updateMatrixWorld();
    const p = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), rot = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(p), up = new THREE.Vector3(0, 1, 0).applyMatrix4(rot);
    vc.position.set(p.x, -p.y, p.z); vc.up.set(up.x, -up.y, up.z).negate(); vc.lookAt(look.x, -look.y, look.z);
    vc.near = camera.near; vc.far = camera.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(camera.projectionMatrix);
    this.gu.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // Clip everything below the ground.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.02).applyMatrix4(vc.matrixWorldInverse), cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), P = vc.projectionMatrix.elements;
    const qv = new THREE.Vector4((Math.sign(cp.x) + P[8]) / P[0], (Math.sign(cp.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); cp.multiplyScalar(2 / cp.dot(qv)); P[2] = cp.x; P[6] = cp.y; P[10] = cp.z + 1; P[14] = cp.w;
    const vis = [this.ground, this.grass, ...hide].map((o) => [o, o.visible]); vis.forEach(([o]) => { o.visible = false; });
    const su = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const old = r.getRenderTarget();
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, vc); r.setRenderTarget(old);
    r.shadowMap.autoUpdate = su; vis.forEach(([o, v]) => { o.visible = v; });
  }

  follow(x, z) { // keep the shadow frustum on the action, snapped to texels so edges do not crawl
    const k = 50 / this.sun.shadow.mapSize.x, sx = Math.round(x / k) * k, sz = Math.round(z / k) * k;
    this.sun.position.set(sx - 13, 26, sz - 12); this.sun.target.position.set(sx, 0, sz);
  }
}
