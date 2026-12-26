// Procedural modelling kit: primitives merged into single meshes with baked colour, emission and
// roughness, plus an instanced "rig" that redraws every actor from game state each frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ARENA } from '../sim/data.js';
import { sculpt } from './sdf.js';

export const S = 1 / 32;
export const HX = (ARENA.w / 2) * S, HZ = (ARENA.h / 2) * S;
export const wx = (x) => (x - ARENA.w / 2) * S;
export const wz = (y) => (y - ARENA.h / 2) * S;

// Shared uniforms, referenced (not copied) by every custom material.
export const U = {
  uTime: { value: 0 },
  uRim: { value: new THREE.Color('#5c1a22') },
  uWet: { value: 0.45 },
  uRain: { value: 0 },
  uWind: { value: 1 },
  uWin: { value: new THREE.Vector2(0, 0.5) }, // centre of the ground's memory: world x, texture u
};

// Fog is thick and red outside the perimeter and thin inside it. fogNear = density beyond the
// walls, fogFar = density of the haze over the arena.
export const FOG_GLSL = /* glsl */ `
float zoneFog(vec3 wp, float dist, float outer, float haze) {
  vec2 q = max(vec2(-wp.x - ${(HX + 1).toFixed(2)}, abs(wp.z) - ${(HZ + 0.5).toFixed(2)}), 0.0);
  float edge = length(q);
  float o = 1.0 - exp(-pow(edge * outer, 1.25));
  o *= mix(1.0, 0.55, smoothstep(0.0, 16.0, wp.y));
  float h = 1.0 - exp(-dist * haze * exp(-max(wp.y, 0.0) * 0.35));
  float along = smoothstep(46.0, 74.0, abs(wp.x - cameraPosition.x)); // the strip itself fades out ahead and behind
  return clamp(1.0 - (1.0 - o) * (1.0 - h) * (1.0 - along), 0.0, 1.0);
}`;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogWorld; varying float vFogDist;\n#endif';
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogWorld = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
  vFogDist = length(mvPosition.xyz);
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;
  varying vec3 vFogWorld; varying float vFogDist;
  ${FOG_GLSL}
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, zoneFog(vFogWorld, vFogDist, fogNear, fogFar));
#endif`;

// Lamps that do not reach a pixel cost nothing there.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(/RE_Direct\( directLight,/g, 'if ( directLight.visible ) RE_Direct( directLight,');

// The same value noise as NOISE_GLSL, read from two small textures: one fetch instead of eight hashes.
const lattice = (n, d) => { const a = new Uint8Array(n ** d); let s = 90210; for (let i = 0; i < a.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; a[i] = s >>> 24; } const t = d === 3 ? new THREE.Data3DTexture(a, n, n, n) : new THREE.DataTexture(a, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (d === 3) t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
export const NU = { tN2: { value: null }, tN3: { value: null } };
if (typeof document !== 'undefined') { NU.tN2.value = lattice(256, 2); NU.tN3.value = lattice(32, 3); }
export const FAST_NOISE = /* glsl */ `
uniform sampler2D tN2; uniform mediump sampler3D tN3;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n + 17.1)); }
float vnoise(vec2 p){ vec2 i = floor(p), f = p - i; return textureLod(tN2, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).r; }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= 0.5; } return s + 0.016; }
float n3(vec3 p){ vec3 i = floor(p), f = p - i; return textureLod(tN3, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 32.0, 0.0).r; }
`;

export const NOISE_GLSL = /* glsl */ `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n + 17.1)); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= 0.5; } return s; }
float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z); }
`;

// blood: how much dried blood and gore clings to the surface (0..1)
export function makeActorMaterial(params = {}, { blood = 0.12, wear = 1, rim = '#9aa4a0', edge = 0 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...params });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; Object.assign(sh.uniforms, NU);
    sh.uniforms.uRim = U.uRim;
    sh.uniforms.uWet = U.uWet; sh.uniforms.uBlood = { value: blood }; sh.uniforms.uWear = { value: wear }; sh.uniforms.uRimC = { value: new THREE.Color(rim) }; sh.uniforms.uEdge = { value: edge };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aEmit; attribute vec2 aMR;
        varying vec3 vEmit; varying vec2 vMR; varying vec3 vObj; varying vec4 vFx; varying vec4 vTint;
        #ifdef USE_INSTANCING
          attribute vec4 iFx; attribute vec4 iTint;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vEmit = aEmit; vMR = aMR; vObj = position;
        #ifdef USE_INSTANCING
          vFx = iFx; vTint = iTint;
        #else
          vFx = vec4(0.0); vTint = vec4(1.0);
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uWet, uBlood, uWear, uEdge; uniform vec3 uRim, uRimC; float gH, gGrime, gScr, gBl;
        varying vec3 vEmit; varying vec2 vMR; varying vec3 vObj; varying vec4 vFx; varying vec4 vTint;
        ${FAST_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= vTint.rgb;
        float dn = 0.0;
        if (vFx.z > 0.0) { dn = n3(vObj * 5.0 + 3.0) * 0.7 + n3(vObj * 13.0) * 0.3; if (dn < vFx.z) discard; }
        // Grit: layered grime, chipped edges, scratches on metal and dried blood, all from object space.
        float g1 = n3(vObj * 5.0 + 1.7), g2 = n3(vObj * 17.0), g3 = n3(vObj * 52.0);
        gGrime = smoothstep(0.30, 0.72, g1 * 0.55 + g2 * 0.45);
        gScr = vMR.x > 0.15 ? smoothstep(0.70, 0.80, n3(vObj * vec3(70.0, 11.0, 26.0))) * smoothstep(0.4, 0.6, g1) : 0.0;
        gBl = smoothstep(0.60, 0.66, n3(vObj * 3.6 + 21.0) * 0.72 + g2 * 0.28) * uBlood;
        float lum = max(vEmit.r, max(vEmit.g, vEmit.b)) > 0.05 ? 0.0 : uWear;
        diffuseColor.rgb *= mix(1.0, mix(0.48, 1.12, gGrime) * (0.82 + g3 * 0.40), lum);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.040, 0.030), (1.0 - gGrime) * 0.42 * lum);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.41, 0.39), gScr * 0.35 * lum);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.008, 0.007), gBl * lum);
        float fur = step(1.0, vMR.y); float st = 0.0;
        if (fur > 0.5) { vec3 fp = vObj + (g1 - 0.5) * 0.10; st = n3(fp * vec3(95.0, 34.0, 26.0)) * 0.6 + n3(fp * vec3(190.0, 60.0, 48.0)) * 0.4; diffuseColor.rgb *= 0.55 + st * 0.9; }
        gH = fur * st * 0.0055 + (1.0 - fur * 0.85) * (1.0 - 0.75 * min(1.0, vMR.x * 1.6)) * (g1 * 0.030 + g2 * 0.016 + g3 * 0.007) * lum;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.54, 0.74), vFx.w * 0.5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * (vMR.y - step(1.0, vMR.y)) * mix(1.25, 0.88, gGrime) - gScr * 0.25 - uWet * 0.16, 0.08, 1.0); roughnessFactor = mix(roughnessFactor, 0.34, gBl);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vMR.x * mix(0.35, 1.0, gGrime) * (1.0 - gBl);')
      .replace('#include <normal_fragment_maps>', `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); vec3 gr = sign(dt) * (dFdx(gH) * r1 + dFdy(gH) * r2); normal = normalize(abs(dt) * normal - gr * 0.8); }`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += vEmit * vTint.a;
        if (vFx.y > 0.0) { float b = n3(vObj * 4.0 + vec3(0.0, -uTime * 3.0, 0.0)); totalEmissiveRadiance += vec3(1.5, 0.36, 0.05) * smoothstep(0.5, 0.85, b) * vFx.y; }
        if (vFx.z > 0.0) totalEmissiveRadiance += vec3(1.6, 0.22, 0.06) * (1.0 - smoothstep(0.0, 0.06, dn - vFx.z)) * step(0.02, vFx.z);`)
      .replace('#include <opaque_fragment>', `
        float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
        outgoingLight += (uRim * 0.35 + uRimC * 0.42) * rimF * (0.35 + 0.65 * max(0.0, (inverse(mat3(viewMatrix)) * normal).y));
        // The living carry a thin outline of light in their side's colour; the dead lose it, and their colour.
        if (uEdge > 0.0) { float live = min(vTint.a, 1.0); outgoingLight += uRimC * uEdge * live * smoothstep(0.30, 0.85, rimF); outgoingLight = mix(vec3(dot(outgoingLight, vec3(0.30, 0.55, 0.15))) * 0.62, outgoingLight, 0.35 + 0.65 * live); }
        outgoingLight += (outgoingLight * 1.5 + vec3(0.20, 0.05, 0.03) * (0.4 + rimF * 2.4)) * vFx.x; // a hit lights the body up but keeps its shape and wounds
        #include <opaque_fragment>`);
  };
  return mat;
}

// Someone standing behind something solid shows through it as a flat, open-weave shape.
export function makeGhostMaterial(color) {
  return new THREE.ShaderMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false, transparent: true, blending: THREE.NoBlending, fog: false, uniforms: { c: { value: new THREE.Color(color) } },
    vertexShader: 'attribute vec4 iFx, iTint; varying float vD; void main(){ vD = iTint.a < 0.4 ? 1.0 : iFx.z; vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vec4 p = projectionMatrix * m, q = projectionMatrix * (m + vec4(0.0, 0.0, 1.5, 0.0)); gl_Position = vec4(p.xy, q.z / q.w * p.w, p.w); }',
    fragmentShader: 'uniform vec3 c; varying float vD; void main(){ if (vD > 0.4 || mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 3.0) > 1.5) discard; gl_FragColor = vec4(c, 1.0); }' });
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();

export const box = (w, h, d, r = 0.04) => (r > 0 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d));
export const cyl = (rt, rb, h, n = 12) => new THREE.CylinderGeometry(rt, rb, h, n);
export const cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
export const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
export const caps = (r, l, n = 10) => new THREE.CapsuleGeometry(r, l, 4, n);
export const tor = (R, r, a = 6, b = 20) => new THREE.TorusGeometry(R, r, a, b);
export const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n);
export function ext(pts, depth, bevel = 0.01) {
  const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}
// Tapered tube through points: horns, tendrils, tails.
export function taper(points, r0, r1, seg = 12, sides = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, seg, 1, sides, false);
  const pos = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    const r = r0 + (r1 - r0) * (i / seg);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}
export function jitter(geo, amt, seed = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position;
  const h = (x, y, z, k) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 51.3 + seed * 17.7) * 43758.5453; return n - Math.floor(n) - 0.5; };
  for (let i = 0; i < p.count; i++) {
    const x = Math.round(p.getX(i) * 1e3) / 1e3, y = Math.round(p.getY(i) * 1e3) / 1e3, z = Math.round(p.getZ(i) * 1e3) / 1e3;
    p.setXYZ(i, x + h(x, y, z, 1) * amt, y + h(x, y, z, 2) * amt, z + h(x, y, z, 3) * amt);
  }
  g.computeVertexNormals();
  return g;
}

export function grade(color, k = 0.66) {
  const c = new THREE.Color(color), g = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
  return c.setRGB((g + (c.r - g) * k) * 1.12, (g + (c.g - g) * k) * 1.1, (g + (c.b - g) * k) * 1.06);
}

// Collects primitives into one geometry. o: p position, r rotation, s scale, e emissive colour,
// ei emissive strength, ro roughness, me metalness, flat facets.
// Real fur: a blade on every other vertex of a sculpted body, combed along `flow`.
function tufts(g, { tuft: len, flow = [0, -0.45, -1], dens = 1 }) {
  const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, pos = [], nor = [], col = [], mr = [], idx = [], n = P.count; let s = 7; const R = () => ((s = Math.imul(s, 48271) >>> 0) % 65521) / 65521;
  for (let i = 0; i < n; i++) for (let q = 0; q < Math.ceil(dens); q++) {
    if (R() > dens / Math.ceil(dens)) continue; const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), f = flow.map((v) => v + (R() - 0.5) * 0.7), d = f[0] * nx + f[1] * ny + f[2] * nz, t = [f[0] - nx * d, f[1] - ny * d, f[2] - nz * d], tl = Math.hypot(...t) || 1, L = len * (0.55 + R() * 0.8), w = 0.0048 + len * 0.045, x = P.getX(i) + (R() - 0.5) * 0.02, y = P.getY(i) + (R() - 0.5) * 0.02, z = P.getZ(i) + (R() - 0.5) * 0.02;
    const sx = (ny * t[2] - nz * t[1]) / tl, sy = (nz * t[0] - nx * t[2]) / tl, sz = (nx * t[1] - ny * t[0]) / tl, k = 0.62 + R() * 0.5, b = pos.length / 3, c = [C.getX(i), C.getY(i), C.getZ(i)];
    pos.push(x - sx * w, y - sy * w, z - sz * w, x + sx * w, y + sy * w, z + sz * w, x + (t[0] / tl) * L + nx * L * 0.2, y + (t[1] / tl) * L + ny * L * 0.2, z + (t[2] / tl) * L + nz * L * 0.2);
    for (let v = 0; v < 3; v++) { nor.push(nx, ny, nz); mr.push(0, 0.9); const m = v < 2 ? k * 0.55 : k * 1.05; col.push(c[0] * m, c[1] * m, c[2] * m); } idx.push(b, b + 1, b + 2, b, b + 2, b + 1);
  }
  const o = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); o.setAttribute('position', F(pos, 3)); o.setAttribute('normal', F(nor, 3)); o.setAttribute('color', F(col, 3)); o.setAttribute('aEmit', F(new Float32Array(pos.length), 3)); o.setAttribute('aMR', F(mr, 2)); o.setIndex(idx); return o;
}
export class Mesher {
  constructor() { this.list = []; }
  add(geo, color, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const s = o.s ?? 1;
    _m.compose(_p.set(...(o.p || [0, 0, 0])), _q.setFromEuler(_e.set(...(o.r || [0, 0, 0]))), Array.isArray(s) ? _s.set(...s) : _s.set(s, s, s));
    g.applyMatrix4(_m);
    if (o.flat) g.computeVertexNormals();
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3), em = new Float32Array(n * 3), mr = new Float32Array(n * 2);
    // The palette is pulled toward dirt and steel here, once, so no single part can look like a toy.
    const c = grade(color, o.sat), e = o.e ? new THREE.Color(o.e).multiplyScalar((o.ei ?? 2) * 0.62) : null;
    // A little per-facet value variation keeps large flat shapes from looking plastic.
    const vary = o.vary ?? 0.05;
    for (let i = 0; i < n; i++) {
      const t = Math.floor(i / 3), f = 1 + ((((t * 9301 + 49297) % 233280) / 233280) - 0.5) * 2 * vary * (o.flat ? 2 : 0.4);
      col[i * 3] = c.r * f; col[i * 3 + 1] = c.g * f; col[i * 3 + 2] = c.b * f;
      if (e) { em[i * 3] = e.r; em[i * 3 + 1] = e.g; em[i * 3 + 2] = e.b; }
      mr[i * 2] = o.me ?? 0; mr[i * 2 + 1] = o.ro ?? 0.7;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', g.attributes.position);
    out.setAttribute('normal', g.attributes.normal);
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('aEmit', new THREE.BufferAttribute(em, 3));
    out.setAttribute('aMR', new THREE.BufferAttribute(mr, 2));
    this.list.push(out);
    return this;
  }
  // A sculpted volume, see sdf.js. at/rot place it like any other primitive.
  body(prims, o = {}) {
    const g = sculpt(prims, grade, o);
    if (o.at || o.rot) g.applyMatrix4(_m.compose(_p.set(...(o.at || [0, 0, 0])), _q.setFromEuler(_e.set(...(o.rot || [0, 0, 0]))), _s.set(1, 1, 1)));
    this.list.push(g); if (o.tuft) this.list.push(tufts(g, o)); return this;
  }
  // The same primitive mirrored to -x.
  pair(geo, color, o = {}) {
    this.add(geo, color, o);
    const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0];
    return this.add(geo, color, { ...o, p: [-p[0], p[1], p[2]], r: [r[0], -r[1], -r[2]] });
  }
  build() { for (const q of this.list) if (!q.index) q.setIndex([...Array(q.attributes.position.count).keys()]); const g = mergeGeometries(this.list, false); this.list = []; g.computeBoundingSphere(); return g; }
}
// In stub mode a model definition only yields its skeleton; workers fill in the geometry.
export const bake = { stub: false };
export const mesh = (fn) => { if (bake.stub) return {}; const b = new Mesher(); fn(b); return b.build(); };

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
// Coarser copies of a model for shadows, puddles and distant shots. They reuse the same vertices:
// points that fall in one grid cell are merged and the triangles that collapse are dropped, and
// the extra triangle lists sit behind the full one in the index buffer.
export function addLods(geo, on = true) {
  if (geo.userData.lods) return geo.userData.lods;
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, n = P.length / 3, src = geo.index ? geo.index.array : Uint32Array.from({ length: n }, (_, i) => i);
  if (!on) return (geo.userData.lods = Array(3).fill([0, src.length])); // hand-built props are light already
  geo.computeBoundingSphere(); const R = geo.boundingSphere.radius, lists = [src], map = new Uint32Array(n);
  for (const [abs, rel, facing] of [[0.058, 22, 0], [0.14, 9, 0]]) {
    const c = 1 / Math.min(abs, R / rel), cells = new Map(), seen = new Set(), out = [];
    for (let i = 0; i < n; i++) { const j = i * 3; let k = ((Math.floor(P[j] * c) + 512) * 1024 + Math.floor(P[j + 1] * c) + 512) * 1024 + Math.floor(P[j + 2] * c) + 512; k = k * 8 + (facing ? (N[j] > 0) + (N[j + 1] > 0) * 2 + (N[j + 2] > 0) * 4 : 0); const f = cells.get(k); if (f === undefined) { cells.set(k, i); map[i] = i; } else map[i] = f; }
    for (let i = 0; i < src.length; i += 3) { const a = map[src[i]], b = map[src[i + 1]], d = map[src[i + 2]]; if (a === b || b === d || a === d) continue; const lo = Math.min(a, b, d), hi = Math.max(a, b, d), key = (lo * n + (a + b + d - lo - hi)) * 64 + hi % 64; if (seen.has(key)) continue; seen.add(key); out.push(a, b, d); }
    lists.push(out);
  }
  const all = new Uint32Array(lists[0].length + lists[1].length + lists[2].length), ranges = []; let at = 0;
  for (const l of lists) { all.set(l, at); ranges.push([at, l.length]); at += l.length; }
  geo.setIndex(new THREE.BufferAttribute(all, 1)); return (geo.userData.lods = ranges);
}

export class Rig {
  static level = 0; // 0 full, 1 gameplay distance, 2 shadows and reflections
  // def.nodes: [{ name, parent?, p?, geo? }]; def.pose(nodes, state, t)
  constructor(scene, def, capacity, material, { cast = true, lod = true, ghost = null } = {}) {
    this.def = def;
    this.capacity = capacity;
    this.root = new THREE.Object3D();
    this.n = { root: this.root };
    this.rest = [];
    this.parts = [];
    for (const d of def.nodes) {
      const o = new THREE.Object3D();
      if (d.p) o.position.set(...d.p);
      (d.parent ? this.n[d.parent] : this.root).add(o);
      this.n[d.name] = o;
      this.rest.push([o, o.position.clone()]);
      if (!d.geo) continue;
      const m = new THREE.InstancedMesh(d.geo, material, capacity);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const fx = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
      const tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4).fill(1), 4).setUsage(THREE.DynamicDrawUsage);
      d.geo.setAttribute('iFx', fx);
      d.geo.setAttribute('iTint', tint);
      const lods = addLods(d.geo, lod), use = (l) => d.geo.setDrawRange(...lods[l]);
      m.onBeforeRender = () => use(Rig.level); m.onBeforeShadow = () => use(2);
      m.frustumCulled = false;
      m.castShadow = cast;
      m.receiveShadow = true;
      m.count = 0;
      scene.add(m);
      let gm = null; if (ghost) { gm = new THREE.InstancedMesh(d.geo, ghost, 1); gm.instanceMatrix = m.instanceMatrix; gm.onBeforeRender = () => use(Math.max(1, Rig.level)); gm.frustumCulled = false; gm.renderOrder = 30; gm.count = 0; gm.visible = false; scene.add(gm); }
      this.parts.push({ m, o, fx, tint, name: d.name, gm });
    }
  }
  begin() { for (const p of this.parts) p.m.count = 0; }
  // Sets the skeleton without drawing it. gone: names of parts this one has lost.
  place(x, y, z, yaw, scale, state, t, gone) {
    for (const [o, p] of this.rest) { o.position.copy(p); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.visible = true; }
    const r = this.root;
    r.position.set(x, y, z);
    r.rotation.set(state?.fall || 0, yaw, state?.roll || 0, 'YXZ');
    r.scale.set(scale, scale, scale);
    if (this.def.pose) this.def.pose(this.n, state, t);
    if (gone) for (const g of gone) this.n[g].visible = false;
    r.updateMatrixWorld(true);
  }
  shown(n) { for (; n && n !== this.root; n = n.parent) if (!n.visible) return false; return true; }
  add(x, y, z, yaw, scale, state, t, fx, tint, gone) { this.place(x, y, z, yaw, scale, state, t, gone); for (let i = 0; i < this.parts.length; i++) { const o = this.parts[i].o; if (o.visible && (!gone || this.shown(o))) this.put(i, o.matrixWorld, fx, tint); } }
  put(k, matrix, fx, tint) {
    const p = this.parts[k];
    if (p.m.count < this.capacity) {
      const i = p.m.count++;
      p.m.setMatrixAt(i, matrix);
      p.fx.setXYZW(i, fx ? fx[0] : 0, fx ? fx[1] : 0, fx ? fx[2] : 0, fx ? fx[3] : 0);
      p.tint.setXYZW(i, tint ? tint[0] : 1, tint ? tint[1] : 1, tint ? tint[2] : 1, tint ? tint[3] : 1);
    }
  }
  end() {
    for (const p of this.parts) {
      p.m.visible = p.m.count > 0; if (p.gm) { p.gm.count = p.m.count; p.gm.visible = p.m.visible; }
      if (p.m.visible) for (const a of [p.m.instanceMatrix, p.fx, p.tint]) { a.clearUpdateRanges(); a.addUpdateRange(0, p.m.count * a.itemSize); a.needsUpdate = true; }
    }
  }
  // Draw one collapsed instance so the shader compiles before the first real use.
  warm() { for (const p of this.parts) { p.m.count = 1; p.m.visible = true; p.m.setMatrixAt(0, HIDDEN); p.m.instanceMatrix.needsUpdate = true; } }
}
