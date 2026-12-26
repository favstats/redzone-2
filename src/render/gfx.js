// Renderer, quality levels, camera and the post chain (own bloom, grade, vignette, grain).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const QUALITY = {
  low: { label: 'Low', ratio: 1, shadow: 1024, bake: 1536, grass: 2600, lights: 3, msaa: 0, refl: 0, bloom: 4, particles: 0.45, flood: false, fluid: null, dead: 10 },
  medium: { label: 'Medium', ratio: 1.25, shadow: 1536, bake: 2560, grass: 6000, lights: 5, msaa: 0, refl: 0, bloom: 5, particles: 0.75, flood: true, fluid: { grid: 5, dye: 8, film: 12, jacobi: 10 }, vol: 0.34, steps: 8, dead: 18 },
  high: { label: 'High', ratio: 1.5, shadow: 2048, bake: 4096, grass: 11000, lights: 8, msaa: 0, refl: 0.5, bloom: 6, particles: 1, flood: true, fluid: { grid: 6, dye: 12, film: 16, jacobi: 14 }, vol: 0.42, steps: 10, dead: 30 },
  ultra: { label: 'Ultra', ratio: 2, shadow: 3072, bake: 4096, grass: 13000, lights: 8, msaa: 4, refl: 0.6, bloom: 6, particles: 1, flood: true, fluid: { grid: 8, dye: 16, film: 20, jacobi: 18 }, vol: 0.5, steps: 14, dead: 46 },
};

// Colour without alpha in 32 bits instead of 64: half the memory traffic for every full-size picture.
export const HDR = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };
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
    this.f = { tS: { value: null }, tB: { value: null }, uBloom: { value: 0.11 }, uTime: { value: 0 }, uHurt: { value: 0 }, uFlash: { value: 0 }, uPower: { value: 0 }, uSlow: { value: 0 }, uLow: { value: 0 }, uFade: { value: 0 }, uExp: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uNight: { value: 0 }, uAA: { value: q.msaa ? 0 : 1 } };
    this.final = pass(this.f, /* glsl */ `uniform sampler2D tS, tB; uniform float uBloom, uTime, uHurt, uFlash, uPower, uSlow, uLow, uFade, uExp, uNight, uAA; uniform vec2 uRes; varying vec2 vUv;
      vec3 aces(vec3 v){ v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), 0.0, 1.0); }
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      // Edge smoothing: finds the direction of an edge from the brightness around it and blends along it.
      float lu(vec3 c){ float l = dot(c, vec3(0.30, 0.59, 0.11)); return sqrt(l / (l + 0.6)); }
      vec3 smoothEdge(vec2 uv){ vec2 p = 1.0 / uRes; vec3 m = texture2D(tS, uv).rgb; float a = lu(texture2D(tS, uv + p * vec2(-0.5, -0.5)).rgb), b = lu(texture2D(tS, uv + p * vec2(0.5, -0.5)).rgb), e = lu(texture2D(tS, uv + p * vec2(-0.5, 0.5)).rgb), f = lu(texture2D(tS, uv + p * vec2(0.5, 0.5)).rgb), c = lu(m);
        float lo = min(c, min(min(a, b), min(e, f))), hi = max(c, max(max(a, b), max(e, f))); if (hi - lo < max(0.030, hi * 0.10)) return m; vec2 d = vec2(-((a + b) - (e + f)), (a + e) - (b + f)); d = clamp(d / (min(abs(d.x), abs(d.y)) + max((a + b + e + f) * 0.03, 0.008)), -7.0, 7.0) * p;
        vec3 q = 0.5 * (texture2D(tS, uv + d * -0.1667).rgb + texture2D(tS, uv + d * 0.1667).rgb), r = q * 0.5 + 0.25 * (texture2D(tS, uv - d * 0.5).rgb + texture2D(tS, uv + d * 0.5).rgb); float l = lu(r); return l < lo || l > hi ? q : r; }
      void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d); vec2 ca = d * r2 * (0.010 + uHurt * 0.03 + uSlow * 0.012);
        vec3 c = uAA > 0.5 ? smoothEdge(vUv) : texture2D(tS, vUv).rgb; if (dot(ca, ca) * uRes.x * uRes.x > 0.2) { c.r = mix(c.r, texture2D(tS, vUv - ca).r, 0.8); c.b = mix(c.b, texture2D(tS, vUv + ca).b, 0.8); } c += texture2D(tB, vUv).rgb * uBloom; c *= uExp * 1.28;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 0.80 - uLow * 0.45); c = mix(c * vec3(0.93, 1.0, 1.04), c * vec3(1.05, 0.99, 0.93), smoothstep(0.02, 0.7, l)); c = mix(c, l * vec3(0.7, 1.0, 1.25) * 1.05, uSlow * 0.45);
        c *= 1.0 - smoothstep(0.12, 0.62, r2) * 0.62; c = aces(c);
        c = pow(c, vec3(1.0 / 2.2)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.42); c += (1.0 - c) * vec3(0.016, 0.010, 0.020) * (1.0 - l);
        float edge = smoothstep(0.10, 0.52, r2); c = mix(c, vec3(0.78, 0.05, 0.03), smoothstep(0.24, 0.56, r2) * clamp(uHurt, 0.0, 1.0) * 0.7); c = mix(c, vec3(0.55, 0.02, 0.02), edge * uLow * (0.34 + 0.16 * sin(uTime * 5.5))); c += vec3(0.55, 0.30, 0.06) * edge * uPower * (0.55 + 0.2 * sin(uTime * 9.0));
        c = mix(c, vec3(1.0, 0.98, 0.94), uFlash); c += (hash(vUv * uRes + fract(uTime) * 61.7) - 0.5) * (0.075 - 0.045 * min(l, 1.0)); c *= 1.0 - uFade; gl_FragColor = vec4(c, 1.0); }`);
    this.mips = []; this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    // Lays the lit fog over the picture; taps from the wrong side of an edge are ignored.
    this.mixM = pass({ tS: { value: null }, tV: { value: null }, tD: { value: null }, vp: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2(1, 260) } }, `uniform sampler2D tS, tV; uniform highp sampler2D tD; uniform vec2 vp, nf; varying vec2 vUv; float lin(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
      void main(){ float c = lin(texture2D(tD, vUv).r); vec2 b = (floor(vUv / vp - 0.5) + 0.5) * vp, f = (vUv - b) / vp; vec4 s = vec4(0.0); float k = 0.0; for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 o = vec2(x, y), u = b + o * vp; float w = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y) + 0.02; w /= 0.06 + abs(lin(texture2D(tD, u).r) - c); s += texture2D(tV, u) * w; k += w; } s /= k; gl_FragColor = vec4(texture2D(tS, vUv).rgb * s.a + s.rgb, 1.0); }`);
    this.vol = null;
    // Camera rig
    this.focus = new THREE.Vector3(); this.pos = new THREE.Vector3(0, 24, 20); this.look = new THREE.Vector3(); this.trauma = 0; this.kick = new THREE.Vector2(); this.shakeK = 1; this.zoom = 1; this.t = 0;
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1); this.hitV = new THREE.Vector3();
  }
  resize(w, h) {
    this.w = w; this.h = h; const r = Math.min(window.devicePixelRatio || 1, this.q.ratio) * this.scale; this.r.setPixelRatio(r); this.r.setSize(w, h, false);
    const W = (this.W = Math.max(2, Math.floor(w * r))), H = (this.H = Math.max(2, Math.floor(h * r)));
    this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(W, H, { ...HDR, samples: this.q.msaa, depthTexture: this.vol ? new THREE.DepthTexture(W, H, THREE.UnsignedIntType) : null }); this.hdr?.dispose(); this.hdr = this.vol ? new THREE.WebGLRenderTarget(W, H, { ...HDR, depthBuffer: false }) : null; this.vol?.size(W * this.q.vol, H * this.q.vol); this.mips.forEach((m) => m.dispose()); this.mips = [];
    let mw = W, mh = H; for (let i = 0; i < this.q.bloom; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { ...HDR, depthBuffer: false })); }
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
  track(px, pz, ax, az, dt, x0, x1, HZ, pitch = 0.89) {
    const lead = 0.2, wide = Math.max(1, 1.5 / Math.max(0.6, this.cam.aspect)), D = 25.5 * this.zoom * Math.min(1.5, wide), cl = THREE.MathUtils.clamp;
    const fx = cl(px + cl((ax - px) * lead, -4.5, 4.5), x0 + 8.5, x1 - 8.5), fz = cl(pz + cl((az - pz) * lead, -3.2, 3.2), -HZ + 5.5, HZ - 5);
    const k = 1 - Math.exp(-6.5 * dt); this.focus.x += (fx - this.focus.x) * k; this.focus.z += (fz - this.focus.z) * k; this.focus.y = 0;
    const p = (this.pitch = (this.pitch ?? pitch) + (pitch - (this.pitch ?? pitch)) * (1 - Math.exp(-1.1 * dt))); this.goalPos = (this.goalPos || new THREE.Vector3()).set(this.focus.x, Math.sin(p) * D, this.focus.z + Math.cos(p) * D); this.goalLook = (this.goalLook || new THREE.Vector3()).set(this.focus.x, 0.4 + (0.89 - p) * 4, this.focus.z);
  }
  // Slides from the tactical view into the Captain's eyes. k 0..1, yaw in model terms, tilt up positive.
  eyes(k, x, y, z, yaw, tilt) {
    const g = this.goalPos, l = this.goalLook, dx = l.x - g.x, dy = l.y - g.y, dz = l.z - g.z, y0 = Math.atan2(dx, dz), t0 = Math.atan2(dy, Math.hypot(dx, dz)), turn = Math.atan2(Math.sin(yaw - y0), Math.cos(yaw - y0)), a = y0 + turn * k, t = t0 + (tilt - t0) * k;
    g.set(g.x + (x - g.x) * k, g.y + (y - g.y) * k, g.z + (z - g.z) * k); l.set(g.x + Math.sin(a) * Math.cos(t) * 9, g.y + Math.sin(t) * 9, g.z + Math.cos(a) * Math.cos(t) * 9);
  }
  lens(fov, near) { const c = this.cam; if (Math.abs(c.fov - fov) < 0.01 && Math.abs(c.near - near) < 0.0005) return; c.fov = fov; c.near = near; c.updateProjectionMatrix(); this.mixM.uniforms.nf.value.set(near, c.far); }
  place(pos, look, dt, rate = 0) {
    const k = rate ? 1 - Math.exp(-rate * dt) : 1; this.pos.lerp(pos, k); this.look.lerp(look, k); this.t += dt; this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.trauma * this.trauma * this.shakeK, t = this.t * 31, n = (a) => Math.sin(t * 1.13 + a) * 0.6 + Math.sin(t * 2.37 + a * 3.1) * 0.4; this.kick.multiplyScalar(Math.exp(-14 * dt));
    this.cam.position.set(this.pos.x + n(1) * s * 0.75 - this.kick.x * this.shakeK, this.pos.y + n(5) * s * 0.55, this.pos.z + n(9) * s * 0.75 - this.kick.y * this.shakeK); this.cam.up.set(n(13) * s * 0.03, 1, 0);
    this.cam.lookAt(this.look.x + n(1) * s * 0.4 - this.kick.x * this.shakeK, this.look.y, this.look.z + n(9) * s * 0.4 - this.kick.y * this.shakeK); this.cam.updateMatrixWorld();
  }
  aim(nx, ny) { this.ray.setFromCamera({ x: nx, y: ny }, this.cam); return this.ray.ray.intersectPlane(this.plane, this.hitV) ? this.hitV : null; }
  render(overlay) {
    const r = this.r; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    const lit = this.vol?.on ? this.hdr.texture : this.rt.texture; if (this.vol?.on) { const u = this.mixM.uniforms; this.vol.render(r, this.cam, this.rt.depthTexture); u.tS.value = this.rt.texture; u.tV.value = this.vol.rt.texture; u.tD.value = this.rt.depthTexture; u.vp.value.set(1 / this.vol.rt.width, 1 / this.vol.rt.height); this.quad.material = this.mixM; r.setRenderTarget(this.hdr); this.quad.render(r); }
    let src = lit, sw = this.W, sh = this.H; this.quad.material = this.down;
    this.mips.forEach((m, i) => { this.bu.t.value = src; this.bu.px.value.set(1 / sw, 1 / sh); this.bu.first.value = i ? 0 : 1; r.setRenderTarget(m); this.quad.render(r); src = m.texture; sw = m.width; sh = m.height; });
    const ac = r.autoClear; r.autoClear = false; this.quad.material = this.upM; for (let i = this.mips.length - 1; i > 0; i--) { this.upM.uniforms.t.value = this.mips[i].texture; this.upM.uniforms.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.upM.uniforms.k.value = 0.92; r.setRenderTarget(this.mips[i - 1]); this.quad.render(r); }
    this.f.tS.value = lit; this.f.tB.value = this.mips[0].texture; r.setRenderTarget(null); this.quad.material = this.final; this.quad.render(r); if (overlay) r.render(overlay, this.cam); r.autoClear = ac;
  }
}
