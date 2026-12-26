// Sector 7: baked concrete, puddles with real reflections, crimson overgrowth, perimeter, sky.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { HX, HZ, U, NU, FAST_NOISE, NOISE_GLSL, FOG_GLSL, makeActorMaterial, Mesher, box, cyl, cone, sph, ico, tor, taper, jitter } from './kit.js';

const BX = 84, BZ = 64; // world size covered by the ground bake
export const PX = HX * 2 + 6, PZ = HZ * 2 + 6; // area covered by painted markings and splats

function rng(seed) { let s = seed; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296; }

// Worn paint on the concrete: R = bone, G = red, B = amber.
function paintCanvas() {
  const k = 72, c = document.createElement('canvas');
  c.width = Math.round(PX * k); c.height = Math.round(PZ * k);
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.translate(c.width / 2, c.height / 2); g.scale(k, k);
  g.globalCompositeOperation = 'lighter';
  const font = (w, s) => { g.font = `${w} ${s}px "Saira Extra Condensed", "Arial Narrow", sans-serif`; };
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // The Red Zone ring from the first game.
  g.strokeStyle = '#0f0'; g.lineWidth = 0.34; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.stroke();
  g.lineWidth = 0.07; g.beginPath(); g.arc(0, 0, 9.5, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 8.5, 0, 7); g.stroke();
  for (let i = 0; i < 72; i++) { g.save(); g.rotate((i / 72) * Math.PI * 2); g.fillStyle = '#0f0'; g.fillRect(9.62, -0.03, i % 6 ? 0.22 : 0.5, 0.06); g.restore(); }
  g.fillStyle = '#f00'; font(800, 7.5); g.fillText('7', 0, 0.45);
  font(700, 1.05); g.fillText('SECTOR', -3.6, -0.1); g.fillText('SEVEN', 3.5, -0.1);
  g.lineWidth = 0.08; g.strokeStyle = '#f00'; g.beginPath(); g.arc(0, 0, 5.4, 0, 7); g.stroke();
  // Perimeter hazard line.
  g.save(); g.strokeStyle = '#00f'; g.lineWidth = 0.42; g.setLineDash([0.7, 0.5]); g.strokeRect(-HX + 0.4, -HZ + 0.4, HX * 2 - 0.8, HZ * 2 - 0.8); g.restore();
  g.strokeStyle = '#f00'; g.lineWidth = 0.07; g.strokeRect(-HX + 1.05, -HZ + 1.05, HX * 2 - 2.1, HZ * 2 - 2.1);
  // Gate names and arrows.
  [['NORTH', 0, -HZ + 3, 0], ['SOUTH', 0, HZ - 3, 0], ['WEST', -HX + 4.4, 0, 0], ['EAST', HX - 4.4, 0, 0]].forEach(([t, x, y]) => { g.fillStyle = '#f00'; font(800, 2.2); g.fillText(t, x, y); });
  g.fillStyle = '#00f';
  [[0, -HZ + 5.1, 0], [0, HZ - 5.1, Math.PI], [-HX + 8, 0, -Math.PI / 2], [HX - 8, 0, Math.PI / 2]].forEach(([x, y, r]) => { g.save(); g.translate(x, y); g.rotate(r); g.beginPath(); g.moveTo(0, -0.6); g.lineTo(0.7, 0.3); g.lineTo(0.25, 0.3); g.lineTo(0.25, 0.8); g.lineTo(-0.25, 0.8); g.lineTo(-0.25, 0.3); g.lineTo(-0.7, 0.3); g.fill(); g.restore(); });
  // Bays with numbers.
  g.strokeStyle = '#f00'; g.lineWidth = 0.09;
  [[-17, -9], [17, -9], [-17, 9], [17, 9]].forEach(([x, y], i) => { for (const sx of [-1, 1]) for (const sy of [-1, 1]) { g.beginPath(); g.moveTo(x + sx * 3, y + sy * 1.4); g.lineTo(x + sx * 3, y + sy * 2.2); g.lineTo(x + sx * 2.2, y + sy * 2.2); g.stroke(); } g.fillStyle = '#f00'; font(700, 1.7); g.fillText('0' + (i + 1), x, y + 0.1); });
  return c;
}

const quadVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
function bakeGround(renderer, size) {
  const paint = new THREE.CanvasTexture(paintCanvas());
  paint.colorSpace = THREE.NoColorSpace; paint.anisotropy = 4;
  const w = size, h = Math.round((size * BZ) / BX);
  const mk = () => new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const A = mk(), B = mk();
  const common = /* glsl */ `
    varying vec2 vUv; uniform sampler2D tPaint;
    ${NOISE_GLSL}
    vec2 world(){ return vec2((vUv.x - 0.5) * ${BX.toFixed(1)}, (0.5 - vUv.y) * ${BZ.toFixed(1)}); }
    float outside(vec2 p){ vec2 q = abs(p) - vec2(${HX.toFixed(2)}, ${HZ.toFixed(2)}); float d = max(q.x, q.y); return d + (fbm(p * 0.45) - 0.5) * 4.0 + (fbm(p * 2.0) - 0.5) * 1.2; }
    float vor(vec2 p){ vec2 n = floor(p), f = fract(p); float a = 8.0, b = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j); vec2 r = g + h22(n + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
    vec2 slab(vec2 p){ return vec2(p.x + 1.7 * step(1.0, mod(floor(p.y / 4.6), 2.0)), p.y); }
    float seam(vec2 p){ vec2 s = abs(fract(slab(p) / vec2(5.6, 4.6)) - 0.5) * vec2(5.6, 4.6); float d = min(2.8 - s.x, 2.3 - s.y); return smoothstep(0.0, 0.035, d - 0.008); }
    float cracks(vec2 p){ float m = smoothstep(0.52, 0.72, fbm(p * 0.22 + 9.0)); vec2 q = p + (vec2(fbm(p * 1.5), fbm(p * 1.5 + 7.0)) - 0.5) * 1.1; float c = 1.0 - smoothstep(0.0, 0.035, vor(q * 0.75)); float c2 = 1.0 - smoothstep(0.0, 0.05, vor(q * 2.1 + 4.0)); return max(c * m, c2 * m * smoothstep(0.62, 0.78, fbm(p * 0.22 + 9.0)) * 0.8); }
    float height(vec2 p, float o){ float conc = seam(p) * 0.05 - cracks(p) * 0.05 + (fbm(p * 5.0) - 0.5) * 0.018 + (vnoise(p * 34.0) - 0.5) * 0.005 + (fbm(p * 0.25) - 0.5) * 0.12;
      float soil = (fbm(p * 1.3) - 0.5) * 0.5 + (fbm(p * 7.0) - 0.5) * 0.12 + 0.05; return mix(conc, soil, o); }`;
  const matA = new THREE.ShaderMaterial({ uniforms: { tPaint: { value: paint } }, vertexShader: quadVert, fragmentShader: common + /* glsl */ `
    void main(){
      vec2 p = world(); float o = smoothstep(0.2, 1.4, outside(p));
      vec2 id = floor(slab(p) / vec2(5.6, 4.6)); float tone = h21(id + 3.0);
      float g1 = fbm(p * 0.35), g2 = fbm(p * 2.6 + 5.0), g3 = vnoise(p * 46.0);
      vec3 conc = mix(vec3(0.150, 0.166, 0.172), vec3(0.235, 0.240, 0.232), g1 * 0.75 + tone * 0.35);
      conc *= 0.78 + g2 * 0.44; conc *= 0.93 + g3 * 0.14;
      conc = mix(conc, vec3(0.115, 0.088, 0.075), smoothstep(0.55, 0.85, fbm(p * 0.8 + 21.0)) * 0.55); // rust and oil
      float rough = 0.78 + (g2 - 0.5) * 0.3;
      vec2 puv = p / vec2(${PX.toFixed(2)}, ${PZ.toFixed(2)}) + 0.5; vec3 paintS = vec3(0.0);
      if (puv.x > 0.0 && puv.x < 1.0 && puv.y > 0.0 && puv.y < 1.0) paintS = texture2D(tPaint, vec2(puv.x, 1.0 - puv.y)).rgb;
      float wear = smoothstep(0.30, 0.52, fbm(p * 3.1 + 40.0) * 0.62 + vnoise(p * 17.0) * 0.38);
      paintS *= wear;
      conc = mix(conc, vec3(0.50, 0.48, 0.42), paintS.r * 0.62); conc = mix(conc, vec3(0.46, 0.045, 0.035), paintS.g * 0.85); conc = mix(conc, vec3(0.60, 0.33, 0.055), paintS.b * 0.78);
      rough = mix(rough, 0.55, max(paintS.r, max(paintS.g, paintS.b)) * 0.7);
      // Years of fighting: old scorch, drag marks, dried pools, chipped slab edges.
      conc = mix(conc, vec3(0.020, 0.018, 0.017), smoothstep(0.60, 0.80, fbm(p * 0.34 + 140.0)) * 0.80);
      conc = mix(conc, vec3(0.060, 0.010, 0.009), smoothstep(0.63, 0.70, fbm(p * 0.62 + 77.0) * 0.8 + vnoise(p * 6.0) * 0.2) * 0.75);
      float tr = 1.0 - smoothstep(0.0, 0.30, abs(abs(p.y * 0.94 + p.x * 0.34 + 3.0 + sin(p.x * 0.16) * 1.6) - 0.85)) + 1.0 - smoothstep(0.0, 0.26, abs(abs(p.x * 0.9 - p.y * 0.42 - 9.0 + sin(p.y * 0.2) * 1.4) - 0.8));
      conc *= 1.0 - clamp(tr, 0.0, 1.0) * smoothstep(0.32, 0.6, fbm(p * 1.1 + 33.0)) * (0.35 + 0.35 * step(0.5, fract(p.x * 5.0 + p.y * 3.0)));
      conc = mix(conc, vec3(0.20, 0.19, 0.17), (1.0 - smoothstep(0.0, 0.32, 0.32 * seam(p))) * 0.0);
      conc *= 0.78; conc *= mix(0.40, 1.0, seam(p)); conc *= 1.0 - cracks(p) * 0.80;
      float s = fbm(p * 1.7 + 3.0);
      vec3 soil = mix(vec3(0.052, 0.017, 0.018), vec3(0.150, 0.045, 0.040), s) * (0.7 + 0.6 * fbm(p * 8.0));
      float ex = smoothstep(${(BX / 2 - 9).toFixed(1)}, ${(BX / 2 - 1).toFixed(1)}, abs(p.x)), ez = smoothstep(${(BZ / 2 - 9).toFixed(1)}, ${(BZ / 2 - 1).toFixed(1)}, abs(p.y));
      soil = mix(soil, vec3(0.085, 0.027, 0.026), max(ex, ez));
      vec3 c = mix(conc, soil, o); c = mix(c, c * 0.55, smoothstep(-0.5, 0.4, outside(p)) * (1.0 - o));
      gl_FragColor = vec4(sqrt(c), mix(rough, 0.95, o));
    }` });
  const matB = new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: common + /* glsl */ `
    void main(){
      vec2 p = world(); float od = outside(p), o = smoothstep(0.2, 1.4, od); float e = 0.024;
      float h0 = height(p, o), hx = height(p + vec2(e, 0.0), o), hz = height(p + vec2(0.0, e), o);
      vec2 d = clamp(vec2(hx - h0, hz - h0) / e * 0.55, -1.0, 1.0);
      float pud = fbm(p * 0.21 + 60.0) * 0.72 + fbm(p * 0.9 + 12.0) * 0.28 - (seam(p) - 1.0) * 0.06; pud *= 1.0 - o * 0.85;
      vec2 q = p + (vec2(fbm(p * 0.8), fbm(p * 0.8 + 9.0)) - 0.5) * 3.0;
      float v = (1.0 - smoothstep(0.0, 0.07, vor(q * 0.42))) + 0.6 * (1.0 - smoothstep(0.0, 0.09, vor(q * 1.1 + 3.0)));
      v *= smoothstep(-5.5, 0.8, od) * (0.45 + 0.55 * smoothstep(0.42, 0.62, fbm(p * 0.3 + 80.0)));
      gl_FragColor = vec4(d * 0.5 + 0.5, pud, clamp(v, 0.0, 1.0));
    }` });
  const q = new FullScreenQuad(matA), old = renderer.getRenderTarget();
  renderer.setRenderTarget(A); q.render(renderer);
  q.material = matB; renderer.setRenderTarget(B); q.render(renderer);
  renderer.setRenderTarget(old);
  const an = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  A.texture.anisotropy = B.texture.anisotropy = an;
  matA.dispose(); matB.dispose(); paint.dispose(); q.dispose();
  return { A, B };
}

export class World {
  constructor(renderer, scene, quality) {
    this.renderer = renderer; this.scene = scene;
    this.group = new THREE.Group(); scene.add(this.group);
    this.bake = bakeGround(renderer, Math.min(quality.bake, renderer.capabilities.maxTextureSize));
    this.gu = {
      tA: { value: this.bake.A.texture }, tB: { value: this.bake.B.texture }, tSplat: { value: null }, tRefl: { value: null },
      uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uVein: { value: 1 }, tFilm: { value: null }, uFilm: { value: 0 },
    };
    this.gu.tVel = { value: null }; this.buildGround(); this.buildSky(); this.buildProps(); this.buildGrass(quality.grass); this.buildLights(quality); this.buildReflection();
    this.mood = 0; this.applyMood(0);
  }

  buildGround() {
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.gu, NU, { uTime: U.uTime, uWet: U.uWet, uRain: U.uRain });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying vec4 vRC; uniform mat4 uReflM;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 gw = modelMatrix * vec4(position, 1.0); vGW = gw.xyz; vRC = uReflM * gw;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vGW; varying vec4 vRC;
        uniform sampler2D tA, tB, tSplat, tRefl, tFilm; uniform float uTime, uWet, uRain, uReflOn, uVein, uFilm; float gFilm; vec2 gFd;
        ${FAST_NOISE}
        vec2 ripples(vec2 p, float t){ vec2 s = vec2(0.0); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 1.7 : 2.6) + float(k) * 7.3; vec2 id = floor(q), f = fract(q) - 0.5; vec2 r = h22(id + floor(t + h21(id)) * 3.1); vec2 c = f - (r - 0.5) * 0.5; float a = fract(t + h21(id)); float d = length(c); float w = sin((d - a * 0.5) * 42.0) * exp(-abs(d - a * 0.5) * 16.0) * (1.0 - a); s += (d > 0.001 ? c / d : vec2(0.0)) * w; } return s; }
        float gPud; vec2 gD; float gVein;`)
        .replace('#include <map_fragment>', `
          vec2 guv = vec2(vGW.x / ${BX.toFixed(1)} + 0.5, 0.5 - vGW.z / ${BZ.toFixed(1)});
          vec4 gA = texture2D(tA, guv), gB = texture2D(tB, guv);
          vec3 alb = gA.rgb * gA.rgb; gD = (gB.xy - 0.5) * 2.0; gVein = gB.w;
          float det = vnoise(vGW.xz * 90.0) * 0.6 + vnoise(vGW.xz * 41.0) * 0.4; alb *= 0.86 + det * 0.28;
          vec2 suv = vec2(vGW.x / ${PX.toFixed(2)} + 0.5, 0.5 - vGW.z / ${PZ.toFixed(2)});
          vec4 sp = vec4(0.0);
          if (suv.x > 0.0 && suv.x < 1.0 && suv.y > 0.0 && suv.y < 1.0) sp = texture2D(tSplat, suv);
          alb = alb * (1.0 - clamp(sp.a, 0.0, 1.0)) + sp.rgb;
          float lvl = 0.655 - uWet * 0.135;
          gPud = smoothstep(lvl, lvl + 0.055, gB.z);
          float damp1 = smoothstep(lvl - 0.16, lvl, gB.z);
          alb *= mix(1.0, 0.86, uWet) * mix(1.0, 0.74, damp1) * mix(1.0, 0.70, gPud);
          gFilm = 0.0; gFd = vec2(0.0);
          if (uFilm > 0.5 && suv.x > 0.0 && suv.x < 1.0 && suv.y > 0.0 && suv.y < 1.0) { vec2 fu = vec2(suv.x, 1.0 - suv.y); vec4 fl = texture2D(tFilm, fu); if (fl.a > 0.01) { gFilm = smoothstep(0.10, 0.42, fl.a); vec2 e = vec2(0.055 / ${PX.toFixed(2)}, 0.055 / ${PZ.toFixed(2)}); gFd = vec2(texture2D(tFilm, fu + vec2(e.x, 0.0)).a - fl.a, texture2D(tFilm, fu + vec2(0.0, e.y)).a - fl.a); vec3 fc = fl.rgb / max(fl.a, 0.05); alb = mix(alb, fc * mix(1.0, 0.62, smoothstep(0.3, 1.0, fl.a)), gFilm * mix(0.94, 0.80, gPud)); } }
          diffuseColor.rgb = alb;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = gA.a; roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.62, max(uWet * 0.7, damp1)); roughnessFactor = mix(max(roughnessFactor, 0.42), 0.09, smoothstep(0.86, 1.0, gPud)); roughnessFactor = mix(roughnessFactor, 0.32, clamp(sp.a, 0.0, 1.0) * 0.6); roughnessFactor = mix(roughnessFactor, 0.17, gFilm * (1.0 - gPud));`)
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
    const g = new THREE.PlaneGeometry(220, 190); g.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(g, mat); this.ground.receiveShadow = true; this.ground.renderOrder = 5; this.group.add(this.ground);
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

  buildProps() {
    const R = rng(77), rr = (a, b) => a + R() * (b - a), b = new Mesher();
    const CON = '#7d7c74', CON2 = '#5b5c58', ST = '#46525a', DK = '#262c31', RED = '#ff3a22', SOD = '#ffb35c';
    // Perimeter: jersey walls and fence posts, broken where the Zone pushed through.
    const edge = (x0, z0, x1, z1, skip) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 2.5), a = Math.atan2(x1 - x0, z1 - z0);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, r = R();
        if (Math.abs(t - 0.5) < 0.09 || r < skip) { if (r < skip * 0.6) for (let k = 0; k < 4; k++) b.add(jitter(ico(rr(0.12, 0.34), 0), 0.12, i * 5 + k), CON2, { p: [x + rr(-1, 1), 0.1, z + rr(-1, 1)], flat: true, ro: 1 }); continue; }
        const tilt = r > 0.86 ? rr(-0.3, 0.3) : rr(-0.03, 0.03), ya = a + rr(-0.05, 0.05) + (r > 0.9 ? rr(-0.5, 0.5) : 0);
        b.add(box(0.62, 0.36, 2.35, 0.05), CON, { p: [x, 0.18, z], r: [0, ya, tilt], ro: 0.95 }).add(box(0.32, 0.8, 2.35, 0.05), CON, { p: [x, 0.7, z], r: [0, ya, tilt], ro: 0.95 });
        if (i % 3 === 0) b.add(box(0.34, 0.16, 2.36, 0), i % 2 ? '#a3241c' : '#c98a20', { p: [x, 0.92, z], r: [0, ya, tilt], ro: 0.8 });
        if (i % 4 === 1) b.add(cyl(0.05, 0.05, 2.5, 6), ST, { p: [x, 1.7, z], r: [tilt * 0.6, 0, tilt * 0.6], me: 0.7, ro: 0.5 }).add(sph(0.075, 7, 6), RED, { p: [x, 2.98, z], e: RED, ei: 5 });
      }
    };
    const ox = HX + 2.6, oz = HZ + 2.4;
    edge(-ox, -oz, ox, -oz, 0.12); edge(-ox, oz, ox, oz, 0.3); edge(-ox, -oz, -ox, oz, 0.2); edge(ox, -oz, ox, oz, 0.2);

    // Flood towers.
    this.towers = [[-HX - 1.6, -HZ - 1.2], [HX + 1.6, -HZ - 1.2], [-HX - 1.6, HZ + 1.6], [HX + 1.6, HZ + 1.6]];
    this.towers.forEach(([x, z]) => {
      for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) b.add(cyl(0.06, 0.08, 7.6, 6), ST, { p: [x + dx * 0.75, 3.8, z + dz * 0.75], r: [dz * -0.05, 0, dx * 0.05], me: 0.7, ro: 0.45 });
      for (let i = 0; i < 5; i++) { b.add(box(0.8, 0.05, 0.05, 0), ST, { p: [x, 0.9 + i * 1.5, z + 0.36], r: [0, 0, i % 2 ? 0.7 : -0.7], me: 0.6 }).add(box(0.05, 0.05, 0.8, 0), ST, { p: [x + 0.36, 0.9 + i * 1.5, z], r: [i % 2 ? 0.7 : -0.7, 0, 0], me: 0.6 }); }
      const ya = Math.atan2(-x, -z); b.add(box(1.7, 0.95, 0.26, 0.05), DK, { p: [x, 7.9, z], r: [0.6, ya, 0], me: 0.5 });
      for (let i = 0; i < 6; i++) { const lx = ((i % 3) - 1) * 0.5, ly = i < 3 ? 0.2 : -0.2; const p = new THREE.Vector3(lx, ly, 0.17).applyEuler(new THREE.Euler(0.6, ya, 0, 'YXZ')); b.add(cyl(0.18, 0.18, 0.06, 10), SOD, { p: [x + p.x, 7.9 + p.y, z + p.z], r: [Math.PI / 2, 0, 0], e: '#ffd9a0', ei: 5 }); }
    });

    // Sector 7 command block to the north.
    const nz = -HZ - 9.5;
    b.add(box(26, 7, 7, 0.1), '#4a5257', { p: [0, 3.5, nz], ro: 0.9 }).add(box(15, 4, 5.5, 0.1), '#3e464b', { p: [-1, 9, nz - 0.4], ro: 0.9 }).add(box(7, 3, 4, 0.1), '#4a5257', { p: [-3, 12.4, nz - 0.6], ro: 0.9 })
      .add(box(26.6, 0.5, 7.6, 0.05), DK, { p: [0, 7.1, nz] }).add(box(15.5, 0.4, 6, 0.05), DK, { p: [-1, 11.1, nz - 0.4] });
    for (let i = 0; i < 16; i++) { const lit = R(), win = (x, y, z, on) => { for (let q = 0; q < 6; q++) b.add(box(0.3, 0.3, 0.05, 0), '#0e1113', { p: [x + ((q % 3) - 1) * 0.34, y + (q < 3 ? 0.17 : -0.17), z], ro: 0.25, e: on && R() > 0.3 ? '#c9843a' : null, ei: rr(0.25, 1.1) }); b.add(box(1.16, 0.08, 0.16, 0.01), '#2b3033', { p: [x, y - 0.4, z] }); }; win(-12 + i * 1.6, 5.4, nz + 3.5, lit > 0.68); if (i < 9) win(-7.4 + i * 1.6, 9.4, nz + 2.38, R() > 0.75); }
    for (let i = 0; i < 7; i++) b.add(box(0.5, 7, 0.5, 0.05), '#596268', { p: [-12.6 + i * 4.2, 3.5, nz + 3.6], ro: 0.9 });
    b.add(box(4.6, 3.6, 0.3, 0.05), DK, { p: [9.2, 1.8, nz + 3.55], me: 0.5 }); for (let i = 0; i < 6; i++) b.add(box(4.4, 0.07, 0.1, 0), i % 2 ? '#c98a20' : '#1a1a1a', { p: [9.2, 0.5 + i * 0.6, nz + 3.75] });
    b.add(cyl(0.08, 0.14, 11, 6), ST, { p: [5.4, 16.4, nz - 1], me: 0.7 }).add(sph(0.22, 8, 6), RED, { p: [5.4, 22, nz - 1], e: RED, ei: 9 });
    b.add(new THREE.SphereGeometry(2, 18, 8, 0, Math.PI * 2, 0, 1.1), '#8c9498', { p: [2.6, 11.8, nz], r: [-2.4, 0.4, 0], ro: 0.6 }).add(cyl(0.12, 0.2, 2, 8), ST, { p: [2.6, 11.4, nz] });
    b.add(cyl(1.3, 1.6, 15, 14), '#59524c', { p: [-18.5, 7.5, nz - 3], ro: 0.95 }).add(cyl(1.1, 1.3, 12, 14), '#59524c', { p: [-22.5, 6, nz - 1.4], ro: 0.95 }).add(tor(1.36, 0.16, 6, 20), '#a3241c', { p: [-18.5, 13.6, nz - 3], r: [Math.PI / 2, 0, 0] });
    b.add(cyl(3.2, 3.2, 5.4, 20), '#666e70', { p: [19.5, 2.7, nz - 0.5], me: 0.3, ro: 0.6 }).add(sph(3.2, 20, 8), '#666e70', { p: [19.5, 5.4, nz - 0.5], s: [1, 0.35, 1], me: 0.3, ro: 0.6 }).add(tor(3.22, 0.09, 5, 28), '#c98a20', { p: [19.5, 4, nz - 0.5], r: [Math.PI / 2, 0, 0] });

    // Containers, crates and wrecks along the flanks.
    const cont = (x, y, z, a, col) => { b.add(box(2.4, 2.5, 6, 0.05), col, { p: [x, y + 1.25, z], r: [0, a, 0], me: 0.25, ro: 0.65 }); for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const o = new THREE.Vector3(s * 1.22, 0, -2.75 + i * 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); b.add(box(0.07, 2.2, 0.2, 0), col, { p: [x + o.x, y + 1.25, z + o.z], r: [0, a, 0], me: 0.25, ro: 0.65 }); } };
    cont(-HX - 7, 0, -8, 0.1, '#8c3a26'); cont(-HX - 7.2, 2.5, -8.4, 0.02, '#34565c'); cont(-HX - 9.8, 0, -7.4, -0.05, '#7c6a34'); cont(-HX - 6.8, 0, 5.4, 1.35, '#34565c');
    cont(HX + 7, 0, -9, -0.08, '#34565c'); cont(HX + 7.3, 2.5, -8.6, 0.12, '#7c6a34'); cont(HX + 7.2, 0, 7, -0.6, '#8c3a26'); cont(HX + 10.6, 0, -2.4, 1.7, '#5c5f52');
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.add(cyl(0.34, 0.34, 17, 12), i === 1 ? '#8c3a26' : ST, { p: [s * (HX + 4.6 + i * 0.05), 0.4 + i * 0.7, -1.5 + s * 1.5], r: [Math.PI / 2, 0, 0], me: 0.5, ro: 0.5 });
    for (let i = 0; i < 26; i++) { const s = R() < 0.5 ? -1 : 1, x = s * rr(HX + 3.6, HX + 8), z = rr(-HZ, HZ); R() < 0.5 ? b.add(box(rr(0.6, 1.1), rr(0.6, 1), rr(0.6, 1.1), 0.04), R() < 0.5 ? '#6b5a35' : '#4c5a52', { p: [x, 0.4, z], r: [0, R() * 3, 0], ro: 0.85 }) : b.add(cyl(0.32, 0.32, 0.95, 12), R() < 0.4 ? '#a3241c' : '#4d5a60', { p: [x, 0.47, z], me: 0.4, ro: 0.55 }); }

    // The dead city beyond, mostly swallowed by fog.
    for (let i = 0; i < 46; i++) { const a = rr(-1.35, 1.35), d = rr(44, 82), x = Math.sin(a) * d * 1.25, z = -Math.cos(a) * d - 4, h = rr(9, 34), w = rr(4, 9); b.add(box(w, h, rr(4, 8), 0), '#231a20', { p: [x, h / 2, z], r: [0, rr(-0.3, 0.3), rr(-0.03, 0.03)], ro: 1 }); if (R() < 0.6) b.add(box(w * 0.55, h * 0.25, 3, 0), '#1d151b', { p: [x + rr(-1, 1), h * 1.1, z], ro: 1 }); for (let k = 0; k < 5; k++) if (R() < 0.45) b.add(box(rr(0.3, 1.1), 0.35, 0.1, 0), RED, { p: [x + rr(-w * 0.4, w * 0.4), rr(h * 0.3, h * 0.95), z + 4.05], e: R() < 0.8 ? '#a3301a' : '#b0803c', ei: rr(0.3, 1) }); }

    // Corruption: tendrils over the walls and red crystal.
    for (let i = 0; i < 30; i++) {
      const side = i % 4, along = rr(-0.95, 0.95), ho = side < 2, s = side % 2 ? 1 : -1;
      const x = ho ? along * HX : s * (HX + rr(2, 4)), z = ho ? s * (HZ + rr(2, 3.6)) : along * HZ, f = rr(0.6, 1.3) * (ho && s > 0 ? 0.55 : 1);
      const ix = ho ? rr(-0.8, 0.8) : -s, iz = ho ? -s : rr(-0.8, 0.8);
      const pts = [[x - ix * 1.6, -0.3, z - iz * 1.6], [x - ix * 0.8, 1.6 * f, z - iz * 0.8], [x + ix * 0.4, 2.5 * f, z + iz * 0.4], [x + ix * 1.6 * f, 1.6 * f, z + iz * 1.6 * f], [x + ix * 2.1 * f, 0.7 * f, z + iz * 2.1 * f]];
      b.add(jitter(taper(pts, 0.26 * f, 0.012, 18, 7), 0.05 * f, i), '#3a1218', { ro: 0.5 });
      for (let k = 0; k < 3; k++) b.add(cone(0.17 * f, rr(0.6, 1.5) * f, 5), '#6d1219', { p: [x + rr(-1.2, 1.2), 0.35 * f, z + rr(-0.6, 0.6)], r: [rr(-0.5, 0.5), rr(0, 3), rr(-0.5, 0.5)], e: '#ff1e1e', ei: 0.22, flat: true, ro: 0.25 });
    }
    const m = new THREE.Mesh(b.build(), makeActorMaterial()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); this.props = m;

    // Rubble, casings, scrap and cable across the playfield; all of it too low to block anything.
    for (let i = 0; i < 230; i++) { const x = rr(-HX + 0.6, HX - 0.6), z = rr(-HZ + 0.6, HZ - 0.6), k = R(); if (k < 0.62) { const n = 1 + (R() * 4 | 0); for (let q = 0; q < n; q++) { const z2 = rr(0.04, 0.15); b.add(jitter(ico(z2, 0), z2 * 0.5, i + q), CON2, { p: [x + rr(-0.5, 0.5), z2 * 0.3, z + rr(-0.5, 0.5)], r: [R() * 3, R() * 3, 0], flat: true, ro: 1 }); } } else if (k < 0.8) b.add(box(rr(0.2, 0.7), 0.025, rr(0.1, 0.4), 0), R() < 0.5 ? '#4a3a30' : ST, { p: [x, 0.03, z], r: [rr(-0.06, 0.06), R() * 6, rr(-0.06, 0.06)], me: 0.5, ro: 0.7 }); else if (k < 0.93) b.add(taper([[x, 0.02, z], [x + rr(-0.6, 0.6), 0.05, z + rr(0.2, 0.7)], [x + rr(-1, 1), 0.02, z + rr(0.8, 1.6)]], 0.022, 0.018, 8, 5), '#17181a', { ro: 0.8 }); else b.add(box(rr(0.25, 0.4), 0.006, rr(0.2, 0.3), 0), '#8f887a', { p: [x, 0.02, z], r: [0, R() * 6, 0], ro: 1 }); }

    // Illuminated sign.
    const c = document.createElement('canvas'); c.width = 1024; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 200); g.fillStyle = '#fff'; g.font = '800 200px "Saira Extra Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SECTOR 7', 512, 110);
    const tex = new THREE.CanvasTexture(c); this.signMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(5, 2.6, 1.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.15), this.signMat); sign.position.set(-1, 9.4 + 2.9, nz + 2.6); this.group.add(sign);

    // Light shafts from the flood towers.
    this.shaftMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0.1 }, uTime: U.uTime, c: { value: new THREE.Color('#ffc27a') } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float k, uTime; uniform vec3 c; ${NOISE_GLSL} void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 2.2) * pow(max(vUv.y, 0.0), 1.6); a *= 0.75 + 0.5 * vnoise(vUv * vec2(9.0, 3.0) + uTime * 0.12); gl_FragColor = vec4(c * a * k, 1.0); }` });
    this.towers.forEach(([x, z]) => { const from = new THREE.Vector3(x, 7.8, z), to = new THREE.Vector3(x * 0.52, 0, z * 0.46), L = from.distanceTo(to); const g2 = new THREE.CylinderGeometry(0.55, 3.6, L, 28, 1, true); const s = new THREE.Mesh(g2, this.shaftMat); s.position.copy(from).lerp(to, 0.5); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize()); s.renderOrder = 5; this.group.add(s); });
  }

  buildGrass(count) {
    const blades = 6, seg = 3, pos = [], nor = [], tip = [], idx = [], R = rng(5);
    for (let i = 0; i < blades; i++) {
      const a = R() * 6.28, d = R() * 0.24, h = 0.45 + R() * 0.75, w = 0.028 + R() * 0.02, lean = 0.12 + R() * 0.35, la = R() * 6.28, bx = Math.cos(a) * d, bz = Math.sin(a) * d, base = pos.length / 3;
      for (let k = 0; k <= seg; k++) { const t = k / seg, ww = w * (1 - t * 0.92), x = bx + Math.cos(la) * lean * t * t, z = bz + Math.sin(la) * lean * t * t; for (const s of [-1, 1]) { pos.push(x + Math.sin(la) * ww * s, h * t, z - Math.cos(la) * ww * s); nor.push(Math.cos(la) * 0.4, 0.85, Math.sin(la) * 0.4); tip.push(t); } if (k < seg) { const q = base + k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1)); g.setIndex(idx);
    this.push = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) };
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime: U.uTime, uWind: U.uWind, uPush: this.push, tVel: this.gu.tVel, uFilm: this.gu.uFilm });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTip; varying float vTip; varying float vHue; uniform float uTime, uWind, uFilm; uniform vec4 uPush[8]; uniform sampler2D tVel;')
        .replace('#include <project_vertex>', `vec4 gw = instanceMatrix * vec4(transformed, 1.0); vec2 o = instanceMatrix[3].xz; vTip = aTip; vHue = fract(sin(dot(o, vec2(12.9, 78.2))) * 43758.5);
          float t2 = aTip * aTip; float gust = sin(o.x * 0.35 + o.y * 0.22 - uTime * 1.6) * 0.5 + 0.5;
          gw.x += (sin(uTime * 2.3 + o.x * 1.7 + o.y) * 0.07 + gust * 0.24) * t2 * uWind; gw.z += (cos(uTime * 1.9 + o.y * 1.3) * 0.06 + gust * 0.07) * t2 * uWind;
          for (int i = 0; i < 8; i++) { vec2 d = gw.xz - uPush[i].xy; float l = length(d); float f = (1.0 - smoothstep(0.0, uPush[i].z, l)) * uPush[i].w; gw.xz += (l > 0.001 ? d / l : vec2(0.0)) * f * t2; gw.y -= f * t2 * 0.45; }
          if (uFilm > 0.5) { vec2 fu = clamp(o / vec2(${PX.toFixed(2)}, ${PZ.toFixed(2)}) + 0.5, 0.005, 0.995); vec2 fv = texture2D(tVel, fu).xy; float fs = length(fv); if (fs > 0.05) { float b = min(fs * 0.10, 0.85) * t2; gw.xz += fv / fs * b; gw.y -= b * 0.55; } }
          vec4 mvPosition = modelViewMatrix * gw; gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTip; varying float vHue;')
        .replace('#include <color_fragment>', 'vec3 gc = mix(vec3(0.030, 0.006, 0.010), mix(vec3(0.42, 0.028, 0.040), vec3(0.60, 0.085, 0.045), vHue), vTip * vTip * 0.9 + vTip * 0.1); diffuseColor.rgb = gc;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(0.30, 0.015, 0.02) * vTip * vTip * vTip * (0.35 + vHue * 0.6);');
    };
    const cells = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    let n = 0, guard = 0;
    const noise = (x, z) => 0.5 + 0.25 * Math.sin(x * 0.55 + Math.sin(z * 0.4) * 2) + 0.25 * Math.sin(z * 0.62 + Math.sin(x * 0.33 + 2) * 2);
    while (n < count && guard++ < count * 40) {
      const x = (R() * 2 - 1) * (HX + 15), z = (R() * 2 - 1) * (HZ + 12), d = Math.max(Math.abs(x) - HX, Math.abs(z) - HZ), k = noise(x, z);
      if (d < -1.7 || (d < 0.3 && R() > 0.10 * (k > 0.6 ? 3 : 0.15)) || R() > 0.25 + k * 0.9 || (z < -HZ - 5.4 && Math.abs(x) < 13.5)) continue;
      const s = (0.55 + R() * 0.7 + k * 0.4) * (z > HZ ? 0.72 : 1) * (d < 0.3 ? 0.55 : 1);
      M.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, R() * 6.28), new THREE.Vector3(s, s, s)); n++; const key = Math.floor((x + 60) / 14) * 100 + Math.floor((z + 60) / 12); let c = cells.get(key); if (!c) cells.set(key, (c = [])); c.push(...M.elements);
    }
    // Planted in tiles, so only the grass in view is ever drawn.
    this.grass = new THREE.Group(); this.group.add(this.grass);
    for (const c of cells.values()) { const m = new THREE.InstancedMesh(g, mat, c.length / 16); m.instanceMatrix.array.set(c); m.receiveShadow = true; m.computeBoundingSphere(); m.boundingSphere.radius += 1.5; this.grass.add(m); }
  }

  buildLights(q) {
    this.hemi = new THREE.HemisphereLight('#6a7f95', '#3a1a1c', 1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffb08a', 2); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(q.shadow, q.shadow); s.camera.left = -25; s.camera.right = 25; s.camera.top = 21; s.camera.bottom = -21; s.camera.near = 1; s.camera.far = 80; s.bias = -0.0006; s.normalBias = 0.035; s.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    this.floods = this.towers.map(([x, z]) => { const l = new THREE.SpotLight('#ffbd78', 0, 46, 0.62, 0.85, 1.1); l.position.set(x, 7.8, z); l.target.position.set(x * 0.42, 0, z * 0.36); this.scene.add(l, l.target); return l; });
    this.scene.fog = new THREE.Fog('#5a1a1e', 0.11, 0.004);
    // Small generated environment so metal and wet armour have something to reflect.
    const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'varying vec3 d; void main(){ vec3 c = mix(vec3(0.30,0.12,0.10), vec3(0.22,0.28,0.33), smoothstep(-0.05,0.55,d.y)); c = mix(vec3(0.05,0.035,0.04), c, smoothstep(-0.25,0.0,d.y)); gl_FragColor = vec4(c,1.0); }' })));
    for (const [x, z] of [[-20, -14], [20, -14], [-20, 14], [20, 14]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6, 3.4) })); l.position.set(x, 16, z); es.add(l); }
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
  }

  // 0 = red dusk, 1 = night
  applyMood(k, flash = 0, fogAmt = 0, rain = 0) {
    const mix = (c, a, b) => c.set(a).lerp(this._t ||= new THREE.Color(), 0) && c.lerp((this._t2 ||= new THREE.Color()).set(b), k);
    mix(this.sun.color, '#f3cdb0', '#b2c9e6'); this.sun.intensity = (3.9 - 2.4 * k) * (1 - rain * 0.35) + flash * 5; if (flash > 0) this.sun.color.lerp(this._t2.set('#dfeaff'), Math.min(1, flash));
    mix(this.hemi.color, '#7f929c', '#40566c'); mix(this.hemi.groundColor, '#33201f', '#1a1116'); this.hemi.intensity = 0.8 + 0.35 * k + flash * 1.4;
    for (const l of this.floods) l.intensity = 240 - 125 * k; this.shaftMat.uniforms.k.value = 0.035 + 0.085 * k + fogAmt * 0.09 + rain * 0.03;
    const f = this.scene.fog; mix(f.color, '#6b2125', '#2c0c15'); f.color.lerp(this._t2.set(k > 0.5 ? '#6a6d80' : '#7a5a5c'), fogAmt * 0.45); if (flash > 0) f.color.lerp(this._t2.set('#8a90b0'), flash * 0.3);
    f.near = 0.105 + fogAmt * 0.05; f.far = 0.0024 + fogAmt * (0.009 - 0.004 * k) + rain * 0.0012;
    mix(this.sky.top.value, '#46545b', '#40586a'); mix(this.sky.mid.value, '#6b4a45', '#3a3038'); mix(this.sky.low.value, '#a8492f', '#5a1a20');
    mix(U.uRim.value, '#7a5a48', '#4a5a72'); this.scene.environmentIntensity = 0.55 - 0.27 * k; this.gu.uVein.value = 0.7 + 0.6 * k; this.signMat.color.setRGB(5, 2.6, 1.1).multiplyScalar(0.8 + 0.3 * k);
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
