// Renderer, quality levels, camera and the post chain (own bloom, grade, vignette, grain).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const QUALITY = {
  low: { label: 'Low', ratio: 1, shadow: 1024, bake: 1536, grass: 2600, lights: 3, msaa: 0, refl: 0, bloom: 4, particles: 0.45, flood: false },
  medium: { label: 'Medium', ratio: 1.25, shadow: 1536, bake: 2560, grass: 6000, lights: 5, msaa: 4, refl: 0, bloom: 5, particles: 0.75, flood: true },
  high: { label: 'High', ratio: 1.5, shadow: 2048, bake: 4096, grass: 11000, lights: 8, msaa: 2, refl: 0.5, bloom: 6, particles: 1, flood: true },
  ultra: { label: 'Ultra', ratio: 2, shadow: 3072, bake: 4096, grass: 13000, lights: 8, msaa: 4, refl: 0.6, bloom: 6, particles: 1, flood: true },
};

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fs, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, ...extra });

export class Gfx {
  constructor(canvas, q) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.setClearColor(0x120608, 1);
    this.q = q; this.scale = 1; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(35, 1, 1, 260);
    this.quad = new FullScreenQuad(null);
    this.bu = { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } };
    this.down = pass(this.bu, `uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv;
      vec3 s(vec2 o){ return min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); } float l(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); } vec4 w(vec3 c){ float k = first > 0.5 ? 1.0 / (1.0 + l(c)) : 1.0; return vec4(c * k, k); }
      void main(){ vec4 a = w(s(vec2(-1, -1))) + w(s(vec2(1, -1))) + w(s(vec2(-1, 1))) + w(s(vec2(1, 1))); vec4 b = w(s(vec2(-2, -2))) + w(s(vec2(2, -2))) + w(s(vec2(-2, 2))) + w(s(vec2(2, 2))); vec4 d = w(s(vec2(-2, 0))) + w(s(vec2(2, 0))) + w(s(vec2(0, -2))) + w(s(vec2(0, 2))); vec4 e = w(s(vec2(0)));
        vec4 c = a * 0.125 + b * 0.03125 + d * 0.0625 + e * 0.125; vec3 o = c.rgb / max(c.a, 0.0001); if (first > 0.5) { float m = l(o); o *= smoothstep(0.75, 1.9, max(m, max(o.r, max(o.g, o.b)) * 0.72)); } gl_FragColor = vec4(o, 1.0); }`);
    this.upM = pass({ t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, `uniform sampler2D t; uniform vec2 px; uniform float k; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 4.0; c += (texture2D(t, vUv + px * vec2(1, 0)).rgb + texture2D(t, vUv - px * vec2(1, 0)).rgb + texture2D(t, vUv + px * vec2(0, 1)).rgb + texture2D(t, vUv - px * vec2(0, 1)).rgb) * 2.0; c += texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + px * vec2(1, -1)).rgb + texture2D(t, vUv + px * vec2(-1, 1)).rgb; gl_FragColor = vec4(c / 16.0 * k, 1.0); }`, { transparent: true, blending: THREE.AdditiveBlending });
    this.f = { tS: { value: null }, tB: { value: null }, uBloom: { value: 0.11 }, uTime: { value: 0 }, uHurt: { value: 0 }, uFlash: { value: 0 }, uPower: { value: 0 }, uSlow: { value: 0 }, uLow: { value: 0 }, uFade: { value: 0 }, uExp: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uNight: { value: 0 } };
    this.final = pass(this.f, /* glsl */ `uniform sampler2D tS, tB; uniform float uBloom, uTime, uHurt, uFlash, uPower, uSlow, uLow, uFade, uExp, uNight; uniform vec2 uRes; varying vec2 vUv;
      vec3 aces(vec3 v){ v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), 0.0, 1.0); }
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d); vec2 ca = d * r2 * (0.010 + uHurt * 0.03 + uSlow * 0.012);
        vec3 c = vec3(texture2D(tS, vUv - ca).r, texture2D(tS, vUv).g, texture2D(tS, vUv + ca).b); c += texture2D(tB, vUv).rgb * uBloom; c *= uExp * 1.28;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 0.80 - uLow * 0.45); c = mix(c * vec3(0.93, 1.0, 1.04), c * vec3(1.05, 0.99, 0.93), smoothstep(0.02, 0.7, l)); c = mix(c, l * vec3(0.7, 1.0, 1.25) * 1.05, uSlow * 0.45);
        c *= 1.0 - smoothstep(0.12, 0.62, r2) * 0.62; c = aces(c);
        c = pow(c, vec3(1.0 / 2.2)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.42); c += (1.0 - c) * vec3(0.016, 0.010, 0.020) * (1.0 - l);
        float edge = smoothstep(0.10, 0.52, r2); c = mix(c, vec3(0.78, 0.05, 0.03), edge * clamp(uHurt, 0.0, 1.0) * 0.8); c = mix(c, vec3(0.55, 0.02, 0.02), edge * uLow * (0.34 + 0.16 * sin(uTime * 5.5))); c += vec3(0.55, 0.30, 0.06) * edge * uPower * (0.55 + 0.2 * sin(uTime * 9.0));
        c = mix(c, vec3(1.0, 0.98, 0.94), uFlash); c += (hash(vUv * uRes + fract(uTime) * 61.7) - 0.5) * (0.075 - 0.045 * min(l, 1.0)); c *= 1.0 - uFade; gl_FragColor = vec4(c, 1.0); }`);
    this.mips = []; this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    // Camera rig
    this.focus = new THREE.Vector3(); this.pos = new THREE.Vector3(0, 24, 20); this.look = new THREE.Vector3(); this.trauma = 0; this.kick = new THREE.Vector2(); this.shakeK = 1; this.zoom = 1; this.t = 0;
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1); this.hitV = new THREE.Vector3();
  }
  resize(w, h) {
    this.w = w; this.h = h; const r = Math.min(window.devicePixelRatio || 1, this.q.ratio) * this.scale; this.r.setPixelRatio(r); this.r.setSize(w, h, false);
    const W = (this.W = Math.max(2, Math.floor(w * r))), H = (this.H = Math.max(2, Math.floor(h * r)));
    this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.q.msaa }); this.mips.forEach((m) => m.dispose()); this.mips = [];
    let mw = W, mh = H; for (let i = 0; i < this.q.bloom; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { type: THREE.HalfFloatType, depthBuffer: false })); }
    this.f.uRes.value.set(W, H); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.onResize?.(W, H);
  }
  // Dynamic resolution: drop quickly when frames run long, climb back slowly.
  adapt(ms) {
    this.ms = this.ms ? this.ms * 0.95 + ms * 0.05 : 16; this.at = (this.at || 0) + ms; if (this.at < 1500) return; const s = this.scale;
    if (this.ms > 19.5 && s > 0.5) this.scale = Math.max(0.5, s - 0.12); else if (this.ms < 17.2 && s < 1 && this.at > 9000) this.scale = Math.min(1, s + 0.08); else return;
    this.at = 0; this.resize(this.w, this.h);
  }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  // Third-person tactical camera: high, tilted, leading toward the aim point.
  track(px, pz, ax, az, dt, HX, HZ) {
    const lead = 0.2, wide = Math.max(1, 1.5 / Math.max(0.6, this.cam.aspect)), D = 25.5 * this.zoom * Math.min(1.5, wide);
    let fx = px + THREE.MathUtils.clamp((ax - px) * lead, -4.5, 4.5), fz = pz + THREE.MathUtils.clamp((az - pz) * lead, -3.2, 3.2);
    fx = THREE.MathUtils.clamp(fx, -HX + 8.5, HX - 8.5); fz = THREE.MathUtils.clamp(fz, -HZ + 5.5, HZ - 5);
    const k = 1 - Math.exp(-6.5 * dt); this.focus.x += (fx - this.focus.x) * k; this.focus.z += (fz - this.focus.z) * k; this.focus.y = 0;
    const p = 0.89; this.goalPos = (this.goalPos || new THREE.Vector3()).set(this.focus.x, Math.sin(p) * D, this.focus.z + Math.cos(p) * D); this.goalLook = (this.goalLook || new THREE.Vector3()).set(this.focus.x, 0.4, this.focus.z);
  }
  place(pos, look, dt, rate = 0) {
    const k = rate ? 1 - Math.exp(-rate * dt) : 1; this.pos.lerp(pos, k); this.look.lerp(look, k); this.t += dt; this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.trauma * this.trauma * this.shakeK, t = this.t * 31, n = (a) => Math.sin(t * 1.13 + a) * 0.6 + Math.sin(t * 2.37 + a * 3.1) * 0.4; this.kick.multiplyScalar(Math.exp(-14 * dt));
    this.cam.position.set(this.pos.x + n(1) * s * 0.75 - this.kick.x * this.shakeK, this.pos.y + n(5) * s * 0.55, this.pos.z + n(9) * s * 0.75 - this.kick.y * this.shakeK); this.cam.up.set(n(13) * s * 0.03, 1, 0);
    this.cam.lookAt(this.look.x + n(1) * s * 0.4 - this.kick.x * this.shakeK, this.look.y, this.look.z + n(9) * s * 0.4 - this.kick.y * this.shakeK); this.cam.updateMatrixWorld();
  }
  aim(nx, ny) { this.ray.setFromCamera({ x: nx, y: ny }, this.cam); return this.ray.ray.intersectPlane(this.plane, this.hitV) ? this.hitV : null; }
  render(overlay) {
    const r = this.r; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    let src = this.rt.texture, sw = this.W, sh = this.H; this.quad.material = this.down;
    this.mips.forEach((m, i) => { this.bu.t.value = src; this.bu.px.value.set(1 / sw, 1 / sh); this.bu.first.value = i ? 0 : 1; r.setRenderTarget(m); this.quad.render(r); src = m.texture; sw = m.width; sh = m.height; });
    const ac = r.autoClear; r.autoClear = false; this.quad.material = this.upM; for (let i = this.mips.length - 1; i > 0; i--) { this.upM.uniforms.t.value = this.mips[i].texture; this.upM.uniforms.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.upM.uniforms.k.value = 0.92; r.setRenderTarget(this.mips[i - 1]); this.quad.render(r); }
    this.f.tS.value = this.rt.texture; this.f.tB.value = this.mips[0].texture; r.setRenderTarget(null); this.quad.material = this.final; this.quad.render(r); if (overlay) r.render(overlay, this.cam); r.autoClear = ac;
  }
}
