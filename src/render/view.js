// Draws the simulation. Reads game state every frame and turns announced events into effects.
import * as THREE from 'three';
import SculptWorker from './worker.js?worker&inline';
import { bake, Rig, makeActorMaterial, wx, wz, S, HX, HZ, U } from './kit.js';
import * as M0 from './models.js';
import * as B from './bodies.js';
import * as K from './hulks.js';
import { World } from './world.js';
import { Gfx, QUALITY } from './gfx.js';
import { Fluid, Volume } from './fluid.js';
import { Ragdolls, stumpDef } from './ragdoll.js';
import { Director, SPOT } from './director.js';
import { Particles, Streaks, GroundFx, Decals, Overlay, Atmosphere, G, GLOW, SMOKE, SPARK, FIRE, CHUNK, rgb } from './fx.js';
import { ARENA, COMPANIONS } from '../sim/data.js';

const M = { ...M0, ...B, ...K };
const R = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const yawOf = (ang) => Math.PI / 2 - ang;
const damp = (r, dt) => 1 - Math.exp(-r * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const hdr = (c, k) => { const v = rgb(c); return [v[0] * k, v[1] * k, v[2] * k]; };
const BLOOD = [0.055, 0.004, 0.004], OIL = [0.012, 0.011, 0.011], ACID = [0.10, 0.13, 0.015], VIOLET = [0.05, 0.012, 0.08];
const SCALE = { zombie: 17, undead: 15, brute: 20, spitter: 13.5, charger: 16, minion: 12, boss: 40, necromancer: 40, titan: 50 };
const SIZE = { zombie: 1.02, undead: 0.95, brute: 1.12, spitter: 1.0, charger: 1.0, minion: 1.05, boss: 1.12, necromancer: 1.12, titan: 1.28 };
const goreOf = (type) => (type === 'brute' ? OIL : type === 'spitter' ? ACID : type === 'titan' ? OIL : type === 'undead' || type === 'necromancer' ? VIOLET : BLOOD);
const TORCH = new THREE.Color('#dfe8ee'), MUZ = new THREE.Color();
const TEAL = rgb('#58d8c6'), RED = rgb('#e2402a'), BONE = rgb('#d8ccb0'), AMBER = rgb('#e8a23c');

// Splits the sculpting over a few workers. Resolves false where workers are not allowed.
function sculptInWorkers(names, make, defs, tick) {
  return new Promise((resolve) => {
    let n = 0, left = names.length, over = false; const pool = [], end = (ok) => { if (over) return; over = true; clearTimeout(guard); pool.forEach((w) => w.terminate()); resolve(ok); }; let guard = setTimeout(() => end(false), 4000);
    const next = (w) => { if (n < names.length) w.postMessage({ id: n, name: names[n++] }); };
    try {
      for (let i = 0; i < Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1)); i++) { const w = new SculptWorker(); pool.push(w); w.onerror = (e) => { e.preventDefault?.(); end(false); }; w.onmessage = ({ data }) => {
        if (over) return; clearTimeout(guard); guard = setTimeout(() => end(false), 9000); bake.stub = true; const d = make(names[data.id]); bake.stub = false;
        d.nodes.forEach((q, j) => { const o = data.geos[j]; if (!o) { delete q.geo; return; } const g = new THREE.BufferGeometry(); for (const k in o.a) g.setAttribute(k, new THREE.BufferAttribute(o.a[k][0], o.a[k][1])); if (o.i) g.setIndex(new THREE.BufferAttribute(o.i, 1)); q.geo = g; });
        defs[names[data.id]] = d; tick(); if (--left) next(w); else end(true); }; next(w); }
    } catch { end(false); }
  });
}

export class View {
  // Sculpting takes a moment, so models are built one per frame behind a progress bar.
  static async create(canvas, game, settings, onProgress = () => {}, ready = null) {
    const names = ['player', 'necromancer', 'titan', 'boss', 'bear', 'zombie', 'wolf', 'dog', 'brute', 'charger', 'spitter', 'fennec', 'fox', 'owl', 'eagle', 'dolphin', 'minion'], make = (n) => (M[n + 'Def'] || M.companionDefs[n])(), defs = ready || {}; let done = 0;
    const jobs = names, tick = () => onProgress(++done / (names.length + 1));
    if (!ready) { if (!(await sculptInWorkers(names, make, defs, tick))) for (const n of names) if (!defs[n]) { await new Promise((r) => setTimeout(r)); defs[n] = make(n); tick(); } }
    onProgress(jobs.length / (jobs.length + 1)); await new Promise((r) => setTimeout(r)); return new View(canvas, game, settings, defs);
  }
  constructor(canvas, game, settings, D) {
    this.defs = D; this.game = game; this.settings = settings; this.qName = settings.quality; const q = (this.q = QUALITY[settings.quality] || QUALITY.high);
    const gfx = (this.gfx = new Gfx(canvas, q)); this.scene = gfx.scene;
    this.world = new World(gfx.r, this.scene, q);
    if (!q.flood) for (const l of this.world.floods) { this.scene.remove(l, l.target); }
    this.parts = new Particles(this.scene, 4200); this.parts.scale = q.particles;
    this.streaks = new Streaks(this.scene); this.ground = new GroundFx(this.scene); this.decals = new Decals(gfx.r, q.bake > 3000 ? 34 : 24); this.world.gu.tSplat.value = this.decals.rt.texture;
    this.over = new Overlay(); this.air = new Atmosphere(this.scene);
    if (q.fluid && gfx.r.extensions.has('EXT_color_buffer_float')) { const f = (this.fluid = new Fluid(gfx.r, q.fluid)); f.u.tB.value = this.world.gu.tB.value; this.vol = gfx.vol = new Volume(f, q.steps); this.vol.on = true; this.world.gu.uFilm.value = 1; this.air.mist.forEach((m) => { m.visible = false; }); }
    gfx.onResize = (w, h) => { if (q.refl) this.world.setReflectionSize(w * q.refl, h * q.refl); }; this.world.gu.uReflOn.value = q.refl ? 1 : 0;
    const clean = makeActorMaterial({}, { blood: 0.3, rim: '#7fa8a2' }), gore = makeActorMaterial({}, { blood: 0.9, rim: '#c2452c' }), kit = makeActorMaterial({}, { blood: 0.15 });
    const rig = (d, n, m, o) => new Rig(this.scene, d, n, m, o), prop = { lod: false }; // props are light already
    this.rig = {
      player: rig(D.player, 3, clean), zombie: rig(D.zombie, 170, gore), brute: rig(D.brute, 90, makeActorMaterial({}, { blood: 0.28, rim: '#c2452c' })), spitter: rig(D.spitter, 90, gore), charger: rig(D.charger, 90, gore), minion: rig(D.minion, 110, gore), stump: rig(stumpDef(), 240, gore, prop),
      boss: rig(D.boss, 3, gore), necromancer: rig(D.necromancer, 3, kit), titan: rig(D.titan, 3, kit),
      barricade: rig(M.barricadeDef(), 60, clean, prop), vines: rig(M.vinesDef(), 60, kit, prop), mine: rig(M.mineDef(), 60, kit, prop), platform: rig(M.platformDef(), 8, kit, prop), grave: rig(M.graveDef(), 40, kit, prop), weaponPickup: rig(M.weaponPickupDef(), 12, kit, prop), shell: rig(M.shellDef(), 16, kit, prop),
    };
    this.rig.turret = M.turretDefs().map((d) => rig(d, 8, clean, prop)); this.rig.ally = Object.fromEntries(Object.keys(M.companionDefs).map((k) => [k, rig(D[k], 3, clean)])); this.rig.pickup = Object.fromEntries(Object.entries(M.pickupDefs()).map(([k, d]) => [k, rig(d, 62, kit, { cast: false, lod: false })]));
    this.rigs = [...Object.values(this.rig).filter((r) => r instanceof Rig), ...this.rig.turret, ...Object.values(this.rig.ally), ...Object.values(this.rig.pickup)];
    this.lights = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight('#fff', 0, 14, 1.8); this.scene.add(l); return l; }); this.want = [];
    this.torch = new THREE.SpotLight('#dfe8ee', 0, 24, 0.46, 0.7, 0.55); this.torch.castShadow = this.qName === 'high' || this.qName === 'ultra'; this.torch.shadow.mapSize.set(1024, 1024); this.torch.shadow.camera.near = 0.6; this.torch.shadow.camera.far = 24; this.torch.shadow.bias = -0.002; this.scene.add(this.torch, this.torch.target);
    // One roaming lamp above the brightest blast, so explosions throw real shadows outward.
    this.muz = 0; this.blast = null; if (this.torch.castShadow) { const l = (this.blast = new THREE.SpotLight('#ff9a4a', 0, 26, 1.24, 0.5, 1.5)); l.castShadow = true; l.shadow.mapSize.set(768, 768); l.shadow.camera.near = 0.3; l.shadow.camera.far = 26; l.shadow.bias = -0.003; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; this.scene.add(l, l.target); }
    this.reset(); this.mode = 'title'; this.titleT = 0; this.night = 0; this.rain = 0; this.fogK = 0; this.flash = 0; this.wet = 0.5; this.yawP = 0; this.legYaw = 0; this.runDir = 1; this.fps = { t: 0, n: 0, v: 60, slow: 0, fast: 0 };
    this.listen = (t, d) => this.event(t, d); game.on(this.listen); this.resize(); this.warm();
  }
  reset() { (this.rag ||= new Ragdolls(this.q.dead)).clear(); (this.dir ||= new Director()).clear(); this.lastBoom = null; this.captain = null; this.bolts = []; this.flashes = []; this.rings = []; this.shells = []; this.warns = []; this.shake = 0; this.stop = 0; this.over.nums = []; this.decals?.clear(); this.fluid?.reset(); this.parts.n = 0; this.dmgAcc = new Map(); }
  dispose() { const l = this.game.listeners, i = l.indexOf(this.listen); if (i >= 0) l.splice(i, 1); const r = this.gfx.r; this.fluid?.dispose(); this.gfx = { ...this.gfx }; r.dispose(); r.forceContextLoss(); this.gfx = null; }
  resize() { this.gfx.resize(window.innerWidth, window.innerHeight); }
  warm() { this.rigs.forEach((r) => r.warm()); this.gfx.r.compile(this.scene, this.gfx.cam); this.gfx.cam.position.set(0, 20, 20); this.gfx.cam.lookAt(0, 0, 0); this.gfx.render(this.over.scene); }

  // ---------------------------------------------------------------- effect recipes
  light(x, y, z, c, i, r = 12, life = 0) { if (life) this.flashes.push({ x, y, z, c, i, r, life, t: 0 }); else this.want.push({ x, y, z, c, i, r }); }
  gore(x, y, z, n, col, ang = null, pow = 1) {
    const p = this.parts;
    for (let i = p.q(n); i-- > 0;) { const a = ang === null ? R(6.28) : ang + R(-0.6, 0.6), v = R(1.5, 7) * pow; p.add(x, y + R(-0.2, 0.3), z, Math.cos(a) * v, R(0.5, 4.5) * pow, Math.sin(a) * v, R(0.35, 0.8), R(0.05, 0.13), 0.03, col.map((c) => c * 1.7), 0.95, SPARK, 0, 0.8, 16); }
    if (this.fluid && col !== OIL && n > 2) { const a = ang === null ? R(6.28) : ang, d = ang === null ? 0 : R(0.4, 1.4) * pow; this.fluid.bleed(x + Math.cos(a) * d * 0.3, z + Math.sin(a) * d * 0.3, R(0.16, 0.3) + n * 0.008, col, 0.75, x + Math.cos(a) * d, z + Math.sin(a) * d); this.fluid.push(x, z, x + Math.cos(a) * d, z + Math.sin(a) * d, 0.7, Math.cos(a) * 5 * pow, Math.sin(a) * 5 * pow, ang === null ? 0 : 0.5); }
    for (let i = p.q(n * 0.35); i-- > 0;) { const a = ang === null ? R(6.28) : ang + R(-0.5, 0.5), v = R(0.4, 2.4); p.add(x, y, z, Math.cos(a) * v, R(0.2, 1), Math.sin(a) * v, R(0.3, 0.65), 0.25, R(0.7, 1.3), col, 0.42, SMOKE, 0, 3, 0.8); }
  }
  sparks(x, y, z, n, c, ang = null, sp = 9, spread = 0.6) { const p = this.parts; for (let i = p.q(n); i-- > 0;) { const a = ang === null ? R(6.28) : ang + R(-spread, spread), v = R(0.3, 1) * sp; p.add(x, y, z, Math.cos(a) * v, R(0, 0.55) * sp, Math.sin(a) * v, R(0.12, 0.45), 0.035, 0.012, c, 1, SPARK, 1, 1.5, 14); } }
  smoke(x, y, z, n, c, s = 1, a = 0.35, up = 1) { const p = this.parts; for (let i = p.q(n); i-- > 0;) p.add(x + R(-0.4, 0.4) * s, y + R(0.3) * s, z + R(-0.4, 0.4) * s, R(-0.9, 0.9) * s, R(0.4, 1.6) * up, R(-0.9, 0.9) * s, R(0.7, 1.9), 0.5 * s, R(1.4, 2.8) * s, c, a, SMOKE, 0, 1.4, -0.3, R(-0.6, 0.6)); }
  debris(x, z, n, c, sp = 5, y = 0.6) { const p = this.parts; for (let i = p.q(n); i-- > 0;) { const a = R(6.28), v = R(0.3, 1) * sp; p.add(x, y, z, Math.cos(a) * v, R(1.5, sp), Math.sin(a) * v, R(0.7, 1.5), R(0.06, 0.2), 0.05, c, 1, CHUNK, 0, 0.5, 17, R(-12, 12)); } }
  ring(x, z, r, c, life = 0.4, a = 1) { this.rings.push({ x, z, r, c, life, a, t: 0 }); }
  bolt(ax, ay, az, bx, by, bz, c, life, w = 0.09, jag = 0.8, k = 1) { const pts = [[ax, ay, az]], n = 11; for (let i = 1; i < n; i++) { const t = i / n, j = jag * Math.sin(t * Math.PI); pts.push([ax + (bx - ax) * t + R(-j, j), ay + (by - ay) * t + R(-j, j) * 0.4, az + (bz - az) * t + R(-j, j)]); } pts.push([bx, by, bz]); this.bolts.push({ pts, c, life, t: 0, w, k }); }
  boom(x, z, r, c) {
    this.rag.push(x, z, r, 7.5); this.lastBoom = { x, z, r, t: this.game.time };
    const s = r / 3.4, p = this.parts, f = this.fluid; if (f) { f.burst(x, z, r * 1.15, 15, 24); f.puff(x, z, r * 0.95, 0, 0, 0, 0.98); f.puff(x, z, r * 0.7, 0, 1.5, 1.5); for (let i = 0; i < 5; i++) { const a = R(6.28), d = R(0.3, 0.7) * r; f.puff(x + Math.cos(a) * d, z + Math.sin(a) * d, r * 0.3, 0, 1.3, 0.4); } }
    for (let i = p.q(16 * s + 6); i-- > 0;) { const a = R(6.28), d = R(r * 0.42); p.add(x + Math.cos(a) * d * 0.5, 0.4 + R(0.6), z + Math.sin(a) * d * 0.5, Math.cos(a) * d * 1.9, R(0.6, 3.4), Math.sin(a) * d * 1.9, R(0.28, 0.62), 0.6 * s, R(1.3, 2.3) * s, [1, 1, 1], 0.95, FIRE, 0.7, 3.2, -0.6, R(-2, 2)); }
    this.smoke(x, 0.6, z, (f ? 6 : 13) * s + 4, [0.030, 0.026, 0.025], 1.15 * s, 0.62, 1.6); this.sparks(x, 0.5, z, 34 * s, [5, 2.1, 0.55], null, 15); this.debris(x, z, 14 * s, [0.075, 0.068, 0.062], 9);
    this.ring(x, z, r * 1.15, [1.0, 0.55, 0.26], 0.38, 0.55); this.light(x, 1.6, z, '#ff9a4a', 95 * s, 8 + r * 2.4, 0.42); this.decals.add(x, z, r * 0.62, [0.010, 0.008, 0.008], 0.86, 1); this.gfx.shake(0.32 * s + 0.12);
  }

  // ---------------------------------------------------------------- events
  event(t, d) {
    const p = this.parts, X = d.x !== undefined ? wx(d.x) : 0, Z = d.y !== undefined ? wz(d.y) : 0;
    switch (t) {
      case 'start': { const film = this.mode === 'title' && this.settings.cinematic; this.reset(); this.mode = 'play'; this.camBlend = 0; if (film) this.dir.intro(this.gfx.pos, this.gfx.look); break; }
      case 'boss': if (this.settings.cinematic && this.mode === 'play' && !this.dir.cut) this.dir.boss(d.e); break;
      case 'fire': {
        const c = Math.cos(d.ang), s = Math.sin(d.ang), id = d.w.id, x = X + c * 0.42, z = Z + s * 0.42, y = 1.28, k = d.w.kick; this.gfx.kick.x += c * k * 0.32; this.gfx.kick.y += s * k * 0.32; this.gfx.shake(k * 0.085); const f = this.fluid; if (f) { const j = 1.1 + k * 2.2; f.push(x, z, x + c * j, z + s * j, 0.34 + k * 0.4, c * (7 + k * 14), s * (7 + k * 14), 0.8); f.puff(x + c * 0.3, z + s * 0.3, 0.42 + k * 0.4, 0, id === 'flamer' ? 0.05 : 0.16 + k * 0.5, id === 'flamer' ? 0.2 : 0.12); } this.muz = Math.min(1, (id === 'flamer' ? 0.22 : 0.34) + k * 0.8); this.muzC = id === 'flamer' ? '#ff7a2a' : '#ffbe7a';
        if (id === 'flamer') { this.light(x + c, 1.2, z + s, '#ff7a2a', 13, 9, 0.12); break; }
        const col = id === 'grenade' ? [2.2, 0.9, 0.3] : [4.4, 2.5, 1.0]; p.add(x + c * 0.18, y, z + s * 0.18, 0, 0, 0, 0.05, 0.5 + k * 0.8, 0.3, col, 0.9, GLOW, 1); for (let i = 0; i < 3 + k * 5; i++) { const a = d.ang + R(-0.32, 0.32) * (i ? 1 : 0), v = R(7, 19) * (0.7 + k * 0.5); p.add(x, y, z, Math.cos(a) * v, R(-0.6, 0.9), Math.sin(a) * v, 0.055, 0.11 + k * 0.08, 0.03, col, 1, SPARK, 1, 6); }
        this.smoke(x + c * 0.3, y - 0.1, z + s * 0.3, 1 + k * 3, [0.17, 0.16, 0.15], 0.28 + k * 0.32, 0.14, 0.7); this.light(x + c * 0.5, 1.5, z + s * 0.5, '#ffb468', 15 + k * 32, 9, 0.07);
        if (id !== 'grenade') this.shells.push({ x: X, y: 1.25, z: Z, vx: -s * R(1.4, 2.8) + R(-0.4, 0.4), vy: R(1.8, 3.2), vz: c * R(1.4, 2.8) + R(-0.4, 0.4), a: R(6), t: 0, r: id === 'shotgun' ? [0.42, 0.07, 0.04] : [0.62, 0.40, 0.13] }); break;
      }
      case 'turretFire': { const c = Math.cos(d.ang), s = Math.sin(d.ang); if (d.type === 4) { this.light(X + c, 1, Z + s, '#ff7a2a', 10, 7, 0.14); break; } p.add(X, 0.95, Z, 0, 0, 0, 0.05, 0.55, 0.3, [3.6, 2.2, 1.0], 0.8, GLOW, 1); this.sparks(X, 0.95, Z, 4, [3.6, 2.0, 0.8], d.ang, 9, 0.3); this.light(X, 1.3, Z, d.color, 9, 7, 0.07); break; }
      case 'allyFire': p.add(X, 0.8, Z, 0, 0, 0, 0.05, 0.4, 0.2, [2.4, 2.0, 1.2], 0.7, GLOW, 1); this.light(X, 1, Z, '#ffcf9a', 5, 5, 0.06); break;
      case 'hit': { const e = d.e, g = goreOf(e.type), h = Math.min(2.4, e.r * S * 1.5 + 0.35); this.gore(X, h, Z, 3 + Math.min(12, d.dmg / 7), g, d.ang, d.crit ? 1.35 : 0.9); if (g === OIL) this.sparks(X, h, Z, 5, [4, 2.0, 0.7], d.ang + Math.PI, 7, 1); this.maim(e, d); if (Math.random() < 0.35) this.decals.add(X + Math.cos(d.ang) * R(0.3, 1.5), Z + Math.sin(d.ang) * R(0.3, 1.5), R(0.18, 0.55), g, 0.85, 0, -d.ang, 1.7); this.num(e, d); break; }
      case 'kill': this.kill(d); break;
      case 'explosion': this.boom(X, Z, d.r * S, d.color); break;
      case 'hurt': this.hurtFlash = Math.min(1, (this.hurtFlash || 0) + 0.25 + d.dmg / 60); this.gfx.shake(0.22 + d.dmg / 130); this.gore(X, 1.2, Z, 7, BLOOD, d.ang, 0.9); this.decals.add(X + R(-0.4, 0.4), Z + R(-0.4, 0.4), R(0.3, 0.6), BLOOD, 0.8); this.over.number(X, 2.5, Z, '-' + Math.round(d.dmg), [0.88, 0.22, 0.14], 0.5); break;
      case 'dash': this.fluid?.push(X, Z, X + Math.cos(d.ang) * 2.4, Z + Math.sin(d.ang) * 2.4, 1.1, Math.cos(d.ang) * 13, Math.sin(d.ang) * 13, 0.9); this.fluid?.puff(X, Z, 0.8, 0, 0, 0, 0.8, X + Math.cos(d.ang) * 2.4, Z + Math.sin(d.ang) * 2.4); this.smoke(X, 0.2, Z, 7, [0.13, 0.12, 0.115], 0.7, 0.3, 0.5); this.sparks(X, 0.1, Z, 6, [2.6, 1.6, 0.8], d.ang + Math.PI, 6); break;
      case 'place': this.smoke(X, 0.1, Z, 10, [0.15, 0.14, 0.13], 0.9, 0.36, 0.5); this.debris(X, Z, 6, [0.1, 0.09, 0.085], 3, 0.1); this.gfx.shake(d.kind === 'barricade' ? 0.18 : 0.1); break;
      case 'destroyed': { this.fluid?.burst(X, Z, 1.6, 6, 8); this.fluid?.puff(X, Z, 1, 0, 0.9, 0.15); const w = d.kind === 'vines'; this.smoke(X, 0.4, Z, 12, w ? [0.05, 0.07, 0.03] : [0.05, 0.048, 0.046], 1.1, 0.5); this.debris(X, Z, 18, w ? [0.05, 0.09, 0.03] : [0.14, 0.135, 0.125], 6); if (d.kind === 'turret') { this.sparks(X, 0.8, Z, 24, [4, 2.2, 0.8]); this.light(X, 1.2, Z, '#ff9a4a', 26, 9, 0.3); this.decals.add(X, Z, 0.9, [0.012, 0.011, 0.011], 0.8, 1); } break; }
      case 'structHit': if (Math.random() < 0.6) this.debris(X, Z, 3, [0.15, 0.145, 0.135], 3.4, 0.7); if (d.kind === 'turret') this.sparks(X, 0.8, Z, 5, [4, 2, 0.7]); break;
      case 'vineHit': this.gore(X, 0.6, Z, 5, BLOOD, null, 0.7); break;
      case 'splat': { const c = d.shadow ? VIOLET : ACID; this.gore(X, 0.8, Z, 9, c.map((v) => v * 1.6), null, 0.8); this.decals.add(X, Z, 0.6, c.map((v) => v * 0.7), 0.7); break; }
      case 'spit': { const c = d.shadow ? VIOLET : ACID; this.gore(X + Math.cos(d.ang) * 0.5, 1, Z + Math.sin(d.ang) * 0.5, 5, c.map((v) => v * 1.6), d.ang, 0.7); break; }
      case 'spawn': { const x = wx(d.e.x), z = wz(d.e.y); if (d.e.bossType) { this.smoke(x, 0.4, z, 30, [0.10, 0.02, 0.022], 2.2, 0.6); this.gfx.shake(0.6); } else if (Math.abs(x) < HX && Math.abs(z) < HZ) this.smoke(x, 0.1, z, 6, [0.07, 0.02, 0.05], 0.8, 0.5); break; }
      case 'lunge': { const x = wx(d.e.x), z = wz(d.e.y); this.smoke(x, 0.15, z, 5, [0.14, 0.12, 0.11], 0.7, 0.32, 0.5); break; }
      case 'pickup': this.sparks(X, 0.7, Z, 8, hdr(d.color, 2.2), null, 4); this.light(X, 1, Z, d.color, 6, 5, 0.16); break;
      case 'supply': this.ring(X, Z, 1.6, BONE, 0.5, 0.5); this.smoke(X, 0.1, Z, 6, [0.15, 0.14, 0.13], 0.7, 0.3); break;
      case 'heal': { this.motes(X, Z, 8, [0.5, 2.2, 1.2]); if (d.from && d.from.type === 'dolphin') this.bolt(wx(d.from.x), 1.2, wz(d.from.y), X, 1, Z, [0.35, 1.6, 1.0], 0.22, 0.07, 0.25); break; }
      case 'healTick': this.motes(X, Z, 2, [0.4, 1.8, 1.0]); break;
      case 'revive': { const x = wx(d.a.x), z = wz(d.a.y); this.motes(x, z, 22, [0.5, 2.4, 1.4]); this.ring(x, z, 2.2, [0.3, 1.2, 0.8], 0.6, 0.7); break; }
      case 'allyArrive': { const x = wx(d.a.x), z = wz(d.a.y); this.ring(x, z, 1.7, TEAL, 0.7, 0.55); this.smoke(x, 0.1, z, 6, [0.14, 0.14, 0.14], 0.7, 0.3); break; }
      case 'allyHurt': this.gore(wx(d.a.x), 0.7, wz(d.a.y), 5, BLOOD, null, 0.7); break;
      case 'allyDown': { const x = wx(d.a.x), z = wz(d.a.y); this.gore(x, 0.6, z, 20, BLOOD); this.decals.add(x, z, 0.9, BLOOD, 0.9); break; }
      case 'special': if (d.kind === 'timeSlow') { this.ring(X, Z, 16, [0.45, 0.8, 1.0], 0.9, 0.6); this.gfx.shake(0.2); } else if (d.kind === 'heal') { this.motes(X, Z, 26, [0.5, 2.4, 1.4]); this.ring(X, Z, 3.4, [0.3, 1.1, 0.7], 0.7, 0.7); } else if (d.kind === 'turretBoost') { for (const q of this.game.turrets) this.bolt(X, 1.2, Z, wx(q.x), 0.9, wz(q.y), [2.2, 1.5, 0.6], 0.35, 0.08); this.ring(X, Z, 6, AMBER, 0.6, 0.6); } break;
      case 'lightning': if (d.strike) { this.bolt(X + R(-5, 5), 24, Z - R(4, 9), X, 0, Z, [3.6, 4.2, 5.6], 0.24, 0.16, 1.6); this.bolt(X + R(-6, 6), 22, Z - R(4, 9), X, 0, Z, [1.8, 2.2, 3.4], 0.16, 0.08, 2.4); this.sparks(X, 0.2, Z, 26, [3, 3.6, 5]); this.light(X, 2.4, Z, '#cfe0ff', 120, 20, 0.22); this.decals.add(X, Z, 1.3, [0.010, 0.010, 0.011], 0.85, 1); this.gfx.shake(0.4); this.flash = 1; } else this.flash = 0.7; break;
      case 'quakeWind': this.warns.push({ e: d.e, x: X, z: Z, r: d.r * S, t: 0, dur: d.t }); break;
      case 'quake': this.fluid?.burst(X, Z, d.r * S * 1.2, 17, 12); this.fluid?.puff(X, Z, d.r * S, 0, 0.9, 0, 0.9); this.ring(X, Z, d.r * S * 1.2, [0.95, 0.5, 0.25], 0.55, 0.8); this.debris(X, Z, 46, [0.10, 0.09, 0.085], 12, 0.1); this.gfx.shake(0.85); for (let i = 0; i < 16; i++) { const a = R(6.28), q = R(d.r * S); this.smoke(X + Math.cos(a) * q, 0.1, Z + Math.sin(a) * q, 2, [0.13, 0.115, 0.105], 1.3, 0.5, 0.9); } this.decals.add(X, Z, d.r * S * 0.75, [0.014, 0.012, 0.011], 0.7, 1); break;
      case 'cast': { const x = wx(d.e.x), z = wz(d.e.y); this.ring(x, z, 5, [0.5, 0.2, 0.8], 0.8, 0.6); this.smoke(x, 0.2, z, 16, [0.045, 0.015, 0.07], 1.6, 0.6); this.light(x, 2, z, '#8a4ad8', 40, 14, 0.8); break; }
      case 'summon': case 'bossPhase': { const e = d.e, x = wx(e.x), z = wz(e.y); this.ring(x, z, 5, [0.9, 0.25, 0.14], 0.7, 0.7); this.gfx.shake(0.4); this.smoke(x, 0.3, z, 14, [0.07, 0.018, 0.018], 1.7, 0.55); break; }
      case 'hazard': this.gfx.shake(0.2); break;
      case 'power': if (d.on) { const q = this.game.player; this.ring(wx(q.x), wz(q.y), 5, AMBER, 0.6, 0.8); this.light(wx(q.x), 1.5, wz(q.y), '#ffb040', 40, 12, 0.4); } break;
      case 'wave': if (d.nightChanged) this.flash = Math.max(this.flash, 0.12); break;
      case 'gameover': { const q = this.game.player, x = wx(q.x), z = wz(q.y); this.gore(x, 1, z, 40, BLOOD); this.decals.add(x, z, 1.3, BLOOD, 0.95); this.gfx.shake(0.7); this.deadT = 0; for (const c of this.rag.list) if (c.life < 99 && Math.hypot(c.main.x - x, c.main.z - z) < 8) c.fade ||= 0.001; this.rig.player.place(x, 0, z, yawOf(q.angle), 1, { speed: 0, walk: q.walk, legYaw: this.legYaw, fwd: 1, side: 0, recoil: 0, reload: 0, weapon: q.weapon, dash: false }, this.t); const a = q.angle + Math.PI + R(-0.4, 0.4); this.captain = this.rag.spawn(this.rig.player, { ang: a, pow: 0.9, vx: q.vx * S * 0.5, vz: q.vy * S * 0.5, col: BLOOD, tint: 1.25, keep: true, blast: this.near(x, z) }); break; }
    }
  }
  num(e, d) { // merge rapid hits into one figure so automatic fire stays readable
    const a = this.dmgAcc.get(e.id); if (a && this.t - a.t < 0.14 && !d.crit) { a.v += d.dmg; return; }
    this.dmgAcc.set(e.id, { t: this.t, v: d.dmg, x: e.x, y: e.y, h: e.r * S * 2 + 1, crit: d.crit });
  }
  motes(x, z, n, c) { for (let i = this.parts.q(n); i-- > 0;) this.parts.add(x + R(-0.6, 0.6), R(0.2, 1.4), z + R(-0.6, 0.6), 0, R(0.6, 1.8), 0, R(0.5, 1.1), 0.1, 0.02, c, 0.9, GLOW, 1, 0.5); }
  kill({ e, ang, dmg }) {
    const x = wx(e.x), z = wz(e.y), g = goreOf(e.type), big = e.r * S, a = ang ?? R(6.28), pow = Math.min(1.7, 0.7 + dmg / 90);
    this.gore(x, big * 1.4 + 0.3, z, 16 + big * 14, g, a, pow); this.gore(x, big + 0.3, z, 8, g); this.decals.add(x + Math.cos(a) * 0.5, z + Math.sin(a) * 0.5, big * 1.5 + 0.35, g, 0.95); for (let i = 0; i < 3; i++) this.decals.add(x + Math.cos(a) * R(0.8, 2.8), z + Math.sin(a) * R(0.8, 2.8), R(0.2, 0.6), g, 0.9, 0, -a, 1.9);
    this.debris(x, z, 5 + big * 5, g === OIL ? [0.10, 0.10, 0.105] : [0.13, 0.03, 0.028], 5.5 * pow, big + 0.4);
    if (g === OIL) { this.sparks(x, 1, z, 26, [4, 2.1, 0.7]); this.light(x, 1.2, z, '#ff9a4a', 24, 8, 0.22); this.smoke(x, 0.6, z, 5, [0.02, 0.019, 0.02], 0.9, 0.6); }
    const film = this.settings.cinematic && this.mode === 'play'; if (film && !e.bossType && !this.game.enemies.some((q) => q !== e && !q.dead && q.hp > 0)) this.dir.last(x, z, this.game.time, this.game.kills);
    if (e.bossType) { this.stop = 0.12; if (film) this.dir.kill(x, z, big); else this.slowmo = 1.1; this.boom(x, z, 6, '#ff7a3a'); for (let i = 0; i < 10; i++) this.decals.add(x + R(-3, 3), z + R(-3, 3), R(0.6, 1.8), g, 0.9); }
    const rig = this.rig[e.type === 'undead' ? 'zombie' : e.type], o = e._f || {}, blast = this.near(x, z); rig.place(x, 0, z, yawOf(e.angle), this.sizeOf(e), { walk: e.walk, atk: 0, seed: e.id, cast: 0, wind: false, lunge: false, phase: e.phase }, this.t, e._gone);
    this.rag.spawn(rig, { ang: a, pow: blast ? 0.4 : pow * (e.bossType ? 0.5 : 1), vx: (o.vx || 0) * 0.5, vz: (o.vz || 0) * 0.5, blast, tear: e.bossType ? 0.12 : blast ? 0.34 : Math.min(0.30, dmg / 420), col: g, burn: e.burnT > 0 ? 1 : 0, tint: e.type === 'undead' ? 0.5 : 0.66, life: e.bossType ? 12 : Infinity, loose: e.bossType ? 1.9 : 1 });
  }
  // The explosion that is still going off around this point, if there is one.
  near(x, z) { const b = this.lastBoom; return b && this.game.time - b.t < 0.06 && Math.hypot(b.x - x, b.z - z) < b.r * 1.4 ? b : null; }
  // A heavy hit can take an arm or a leg-tip off something that keeps coming. For the eye only.
  maim(e, d) {
    if (e.dead || e.hp <= 0 || e.bossType || d.dmg < 26 || (e._gone && e._gone.length > 1) || Math.random() > d.dmg / 150) return; const from = { zombie: ['armL', 'armR'], undead: ['armL', 'armR', 'head'], brute: ['armL', 'armR'], minion: ['l0', 'l3', 'l4'], spitter: ['l1', 'l2'], charger: ['tail'] }[e.type]; if (!from) return;
    const n = from[(Math.random() * from.length) | 0], rig = this.rig[e.type === 'undead' ? 'zombie' : e.type]; if (!rig.n[n] || e._gone?.includes(n)) return; rig.place(wx(e.x), 0, wz(e.y), yawOf(e.angle), this.sizeOf(e), { walk: e.walk, atk: e.atk, seed: e.id, cast: 0 }, this.t, e._gone);
    const g = goreOf(e.type); this.rag.limb(rig, n, { ang: d.ang, pow: 1.3, col: g, tint: 0.66 }); (e._gone ||= []).push(n); this.gore(wx(e.x), 1.2, wz(e.y), 14, g, d.ang, 1.2);
  }
  // Bodies leave smears while they slide and pools where they stop.
  bleedOut(d, dt, energy) {
    if (d.col === OIL || !d.col) return; const f = this.fluid, m = d.main; d.bled -= dt; if (d.bled > 0) return; d.bled = 0.07;
    if (!f) { if (d.sleep && !d.pool) { d.pool = 1; this.decals.add(m.x, m.z, Math.min(1.5, m.r * 1.6), d.col, 0.85); } return; }
    for (const b of d.bodies) if (b.hit && (b === m || b.loose) && b.vx * b.vx + b.vz * b.vz > 0.8 && b.vol > 0.0005) f.bleed(b.x, b.z, Math.min(0.42, 0.10 + b.r * 0.35), d.col, 0.5, b.x - b.vx * 0.07, b.z - b.vz * 0.07);
    if (m.hit && energy < 3 && d.pool < 1) { d.pool += 0.07; const a = R(6.28); f.bleed(m.x + Math.cos(a) * d.pool * 0.4, m.z + Math.sin(a) * d.pool * 0.4, 0.16 + d.pool * Math.min(0.9, m.r * 0.8), d.col, 0.22); }
  }
  sizeOf(e) { return (e.r / SCALE[e.type]) * SIZE[e.type]; }

  // ---------------------------------------------------------------- per frame
  update(dt, raw, ctx = {}) {
    const g = this.game, t = (this.t = (this.t || 0) + dt), P = this.parts; U.uTime.value = t; this.want.length = 0;
    for (const r of this.rigs) r.begin(); this.streaks.begin(); this.ground.begin(); this.over.begin();
    const title = this.mode === 'title'; this.titleT += raw; if (dt > 0 || title) this.dir.step(raw);
    if (this.inspect) this.drawInspect(t, raw); else if (title) this.drawTitle(t, raw); else this.drawGame(g, dt, t, ctx);
    this.drawTransient(dt, t);
    if (this.fluid) this.stir(g, dt, title); for (const r of this.rigs) r.end(); this.streaks.end(); this.ground.end(); P.update(dt); this.decals.update(dt); this.over.showNumbers = this.settings.damageNumbers; this.over.end(dt);
    // Mood: weather and light ease in, they never switch.
    const wNight = title ? 0.62 : g.night || this.settings.nightMode ? 1 : 0, wr = title ? 0.55 : { rain: 0.7, storm: 1 }[g.weather] || 0, wf = title ? 0.25 : g.weather === 'fog' ? 1 : g.weather === 'storm' ? 0.25 : 0; const k = title && this.titleT < 0.5 ? 1 : damp(0.7, raw);
    this.night += (wNight - this.night) * k; this.rain += (wr - this.rain) * k; this.fogK += (wf - this.fogK) * k; this.wet += ((this.rain > 0.1 ? 1 : 0.42) - this.wet) * (title ? k : damp(0.16, raw)); this.flash = Math.max(0, this.flash - raw * 3.4);
    const fl = this.flash * (0.6 + 0.4 * Math.sin(t * 70)) * (this.settings.flash ? 1 : 0.25);
    this.over.scene.visible = !(this.dir.kind === 'boss' && this.dir.w > 0.25);
    this.world.applyMood(this.night, fl, this.vol ? this.fogK * 0.3 : this.fogK, this.rain); U.uRain.value = this.rain; U.uWet.value = this.wet; U.uWind.value = 1 + this.rain * 0.9; this.air.u.uMist.value = this.fogK; this.air.u.uMistC.value.copy(this.scene.fog.color).multiplyScalar(0.62); this.air.u.uMote.value = 0.5 * (1 - this.rain * 0.7);
    this.muz *= Math.exp(-22 * raw); if (this.muz > 0.02 && !title) { const k = this.muz * (this.settings.flash ? 1 : 0.35); this.torch.color.copy(TORCH).lerp(MUZ.set(this.muzC), Math.min(1, k * 3)); this.torch.intensity += 300 * k; } else this.torch.color.copy(TORCH);
    this.assignLights(raw); if (this.vol) this.lightFog(fl, title); const G2 = this.gfx; this.world.follow(G2.look.x, G2.look.z); this.air.u.uC.value.set(G2.look.x, 0, G2.look.z);
    const f = G2.f, set = (u, v, r) => { u.value += (v - u.value) * damp(r, raw); }; this.hurtFlash = Math.max(0, (this.hurtFlash || 0) - raw * 2.4); f.uTime.value = t; f.uHurt.value = title ? 0 : this.hurtFlash; f.uFlash.value = fl * 0.09; set(f.uPower, !title && g.powerT > 0 ? 1 : 0, 6); set(f.uSlow, !title && g.slowT > 0 ? 1 : 0, 6); set(f.uLow, !title && g.playing && g.player.hp < g.player.hpMax * 0.3 ? 1 : 0, 3); f.uNight.value = this.night; f.uExp.value = 1.1;
  }
  render() {
    const g = this.gfx, n = (this.tick = (this.tick || 0) + 1), sun = this.world.sun.shadow, torch = this.torch.shadow; g.r.info.reset();
    // One big shadow map per frame, in turns. By day the torch hardly casts, so it waits longer.
    sun.autoUpdate = torch.autoUpdate = false; if (n < 4 || n & 1) sun.needsUpdate = true; if (this.torch.castShadow && (n < 4 || (n & 1 ? 0 : this.night > 0.1 || this.muz > 0.03 || n % 8 === 0))) torch.needsUpdate = true;
    Rig.level = 2; if (this.q.refl && (this.odd = !this.odd)) this.world.renderReflection(g.cam, this.air.meshes.concat(this.ground.mesh)); Rig.level = g.cam.position.y > 12 ? 1 : 0; g.render(this.over.scene); }

  drawGame(g, dt, t, ctx) {
    const p = g.player, px = wx(p.x), pz = wz(p.y), gr = this.ground, fx = [0, 0, 0, 0], tint = [1.45, 1.45, 1.45, 1.2];
    const film = this.dir.cut, intro = film?.kind === 'intro' ? film.t : 9; this.yawP = yawOf(p.angle); if (intro < 0.9) this.yawP = -0.42 + wrap(this.yawP + 0.42) * intro / 0.9; if (intro < 2) this.drawPack(t, Math.max(0, 1 - intro / 1.3), intro); const sp = Math.hypot(p.vx, p.vy), dead = g.over; if (dead) this.deadT = (this.deadT || 0) + dt; else this.deadT = 0;
    if (sp > 20) { let d = wrap(yawOf(Math.atan2(p.vy, p.vx)) - this.yawP); this.runDir = Math.abs(d) > 1.75 ? -1 : 1; if (this.runDir < 0) d = wrap(d + Math.PI); this.legYaw += wrap(d - this.legYaw) * damp(12, dt); this.moveD = wrap(yawOf(Math.atan2(p.vy, p.vx)) - this.yawP); } else this.legYaw *= 1 - damp(8, dt);
    const fall = dead ? -1.5 * Math.min(1, this.deadT * 1.9) ** 2 : 0; fx[0] = dead ? Math.max(0, 0.5 - this.deadT * 4) : p.hurtT > 0 ? Math.min(0.5, p.hurtT * 2) : 0;
    if (!dead || !this.captain) this.rig.player.add(px, dead ? 0.1 : 0, pz, this.yawP, 1, { speed: dead ? 0 : sp, walk: p.walk * this.runDir, legYaw: this.legYaw, fwd: Math.cos(this.moveD || 0), side: Math.sin(this.moveD || 0), recoil: p.recoil, reload: p.reloadT > 0 ? 1 - p.reloadT / p.reloadDur : 0, weapon: intro < 1.2 ? 4 : p.weapon, dash: p.dashT > 0, fall }, t, fx, tint);
    gr.add(G.SHADOW, px, pz, 0.95, BONE, 0.55);
    if (!dead) { gr.add(G.RETICLE, px, pz, 0.92, g.powerT > 0 ? [1.1, 0.65, 0.2] : TEAL.map((v) => v * 0.75), 0.42, Math.max(0, 1 - p.dashCD / 1.2), { rot: -p.angle, extra: 1 }); this.torch.position.set(px + Math.cos(p.angle) * 0.5, 1.75, pz + Math.sin(p.angle) * 0.5); this.torch.target.position.set(px + Math.cos(p.angle) * 9, 0.25, pz + Math.sin(p.angle) * 9); this.torch.intensity = 10 + 80 * this.night; } else this.torch.intensity *= 0.92;
    if (sp > 150 && Math.random() < dt * 16) this.smoke(px, 0.05, pz, 1, [0.13, 0.12, 0.115], 0.35, 0.16, 0.3);
    if (p.dashT > 0) for (let i = 0; i < 2; i++) this.smoke(px + R(-0.3, 0.3), R(0.3, 1.3), pz + R(-0.3, 0.3), 1, [0.12, 0.13, 0.135], 0.5, 0.2, 0.2);

    for (const e of g.enemies) {
      const x = wx(e.x), z = wz(e.y), s = this.sizeOf(e), type = e.type === 'undead' ? 'zombie' : e.type, star = film?.kind === 'boss' && film.e === e ? film : null, rise = star ? Math.min(1, star.t / 1.0) : Math.min(1, (g.time - e.born) / (e.bossType ? 1.6 : 0.8)), roar = star ? Math.sin(Math.PI * Math.max(0, Math.min(1, (star.t - 1.15) / 1.3))) : 0;
      if (star) { star.walk = (star.walk || 0) + (ctx.raw || 0) * 3.2 * (1 - roar); if (star.t > 1.35 && !star.hit) { star.hit = 1; this.gfx.shake(0.75); this.fluid?.burst(x, z, 6.5, 12, 7); this.ring(x, z, 7, [0.9, 0.3, 0.16], 0.9, 0.5); for (let i = 0; i < 22; i++) { const q = R(6.28), v = R(1.2, 4.5); this.debris(x + Math.cos(q) * v, z + Math.sin(q) * v, 1, [0.10, 0.09, 0.085], 5, R(0.1, 1.6)); } } }
      fx[0] = Math.min(1, e.flash) * 0.42; fx[1] = e.burnT > 0 ? 1 : 0; fx[2] = rise < 1 ? (1 - rise) * 0.9 : 0; fx[3] = e.iceT > 0 ? 1 : e.stun > 0.35 && g.slowT > 0 ? 0.55 : 0; const u = e.type === 'undead', v = ((e.id * 37) % 17) / 17; tint[0] = u ? 0.62 : 0.8 + v * 0.35; tint[1] = u ? 0.6 : 0.82 + ((e.id * 13) % 11) / 40; tint[2] = u ? 0.78 : 0.86; tint[3] = 1;
      this.rig[type].add(x, 0, z, yawOf(e.angle), s, { walk: e.walk + (star?.walk || 0), atk: Math.max(e.atk, roar), wind: e.wind > 0, lunge: e.lunge > 0, seed: e.id, cast: Math.max(e.cast || 0, roar), phase: e.phase }, star ? t + star.t : t, fx, tint, e._gone); gr.add(G.SHADOW, x, z, e.r * S * 1.9, BONE, 0.6 * rise);
      if (e.burnT > 0) { if (Math.random() < dt * 26) P_fire(this.parts, x + R(-0.3, 0.3), R(0.4, 1.3) * s, z + R(-0.3, 0.3), 0.5 * s); if (Math.random() < 0.25) this.light(x, 1, z, '#ff7a2a', 5, 5); }
      if (e.wind > 0) { const a = Math.atan2(p.y - e.y, p.x - e.x); this.streaks.add(x, 0.12, z, x + Math.cos(a) * 5, 0.12, z + Math.sin(a) * 5, 0.22, [1.3, 0.25, 0.12], 0.6 * (0.5 + 0.5 * Math.sin(t * 40)), 0); }
      if (e.bossType) { this.light(x, 2.6, z, e.type === 'necromancer' ? '#8a4ad8' : '#ff5a2a', 16, 11); if (e.type === 'titan' && Math.random() < dt * 9) this.parts.add(x + R(-1, 1), R(1, 4), z + R(-1, 1), 0, 1.4, 0, 1.2, 0.09, 0.02, [4, 1.2, 0.2], 1, GLOW, 1); if (e.type === 'necromancer' && Math.random() < dt * 14) this.smoke(x + R(-1, 1), 0.1, z + R(-1, 1), 1, [0.035, 0.012, 0.055], 1.2, 0.5, 0.6); }
      else if (e.hp < e.hpMax) this.over.bar(x, e.r * S * 2.2 + 1.35 * s, z, 1.05, 0.11, Math.max(0, e.hp / e.hpMax), [0.74, 0.20, 0.13], 0.9);
    }
    const flyers = { eagle: 1, owl: 1, dolphin: 1 };
    for (const a of g.allies) {
      const x = wx(a.x), z = wz(a.y), yaw = yawOf(a.angle), v = Math.hypot(a.vx, a.vy), pr = (a._yaw ??= yaw); a._turn = (a._turn || 0) * 0.9 + wrap(yaw - pr) * 0.5; a._yaw = yaw; fx[0] = Math.min(1, a.flash || 0); fx[1] = fx[3] = 0; fx[2] = Math.max(0, 1 - (g.time - a.born) / 0.7) * 0.9;
      this.rig.ally[a.type].add(x, 0, z, yaw, 1.12, { walk: a.walk, speed: v, atk: a.atk, seed: a.id, turn: a._turn }, t, fx, null); gr.add(G.SHADOW, x, z, flyers[a.type] ? 0.75 : 0.95, BONE, flyers[a.type] ? 0.4 : 0.55); gr.add(G.RETICLE, x, z, 0.72, TEAL.map((q) => q * 0.5), 0.2, 1);
      this.over.bar(x, flyers[a.type] ? 2.35 : 1.6, z, 0.95, 0.1, a.hp / a.maxHp, [0.30, 0.72, 0.66], 0.9);
    }
    fx.fill(0);
    for (const q of g.turrets) { const x = wx(q.x), z = wz(q.y), y = yawOf(q.angle), b = Math.min(1, (g.time - q.born) / 0.35); fx[0] = q.hurtT * 0.7; this.rig.turret[q.type].add(x, (1 - b) * 1.4, z, y, 1, { yaw: y, recoil: q.recoil }, t, fx, g.boostT > 0 ? [1.25, 1.1, 0.8, 2] : null); gr.add(G.SHADOW, x, z, 1.1, BONE, 0.6); if (q.hp < q.maxHp) this.over.bar(x, 1.75, z, 1, 0.1, q.hp / q.maxHp, [0.72, 0.68, 0.58]); if (q.hp < q.maxHp * 0.4 && Math.random() < dt * 7) this.smoke(x, 0.9, z, 1, [0.03, 0.028, 0.028], 0.6, 0.5); if (Math.hypot(q.x - p.x, q.y - p.y) < 60) gr.add(G.RANGE, x, z, q.range * S, BONE, 0.32); }
    for (const q of g.barricades) { const x = wx(q.x), z = wz(q.y); fx[0] = 0; this.rig.barricade.add(x, 0, z, -q.angle + Math.PI / 2, 1, { hurt: q.hurtT || 0 }, t, fx, null); gr.add(G.SHADOW, x, z, 2.0, BONE, 0.5, 0, { rot: q.angle, squash: 1 }); if (q.hp < q.maxHp) this.over.bar(x, 1.7, z, 1.3, 0.1, q.hp / q.maxHp, [0.72, 0.68, 0.58]); }
    for (const q of g.vines) { this.rig.vines.add(wx(q.x), 0, wz(q.y), 0, 1.15, { seed: q.seed * 9, hurt: q.hurtT || 0 }, t, null, null); gr.add(G.SHADOW, wx(q.x), wz(q.y), 1.2, BONE, 0.6); }
    for (const q of g.mines) { this.rig.mine.add(wx(q.x), 0, wz(q.y), 0, 1, { seed: q.id }, t, null, null); }
    for (const q of g.platforms) { const x = wx(q.x), z = wz(q.y), a = Math.min(1, q.t * 2, (q.duration - q.t) * 0.8); this.rig.platform.add(x, 0, z, 0, 1, { seed: q.id }, t, null, null); gr.add(G.HEAL, x, z, q.r * S, [0.24, 0.72, 0.5], 0.62 * a); this.light(x, 1.4, z, '#6fe0b0', 7 * a, 7); }
    for (const q of g.graves) this.rig.grave.add(wx(q.x), 0, wz(q.y), 0.15, 1, null, t, null, null);
    for (const h of g.hazards) { const x = wx(h.x), z = wz(h.y), r = h.r * S; if (h.t < 1) { gr.add(G.WARN, x, z, r, [0.95, 0.36, 0.16], 0.8, h.t); continue; } const a = Math.min(1, (h.t - 1) * 2, (h.life - h.t)); if (h.type === 'lava') { gr.add(G.LAVA, x, z, r * 1.14, BONE, a); this.light(x, 0.9, z, '#ff5a1e', 24 * a, 10); if (Math.random() < dt * 12) this.parts.add(x + R(-r, r) * 0.6, 0.1, z + R(-r, r) * 0.6, 0, R(1, 2.6), 0, R(0.8, 1.6), 0.09, 0.02, [4, 1.1, 0.2], 1, GLOW, 1); } else if (h.type === 'ice') { gr.add(G.ICE, x, z, r * 1.12, BONE, a); if (Math.random() < dt * 5) this.smoke(x + R(-r, r) * 0.6, 0.1, z + R(-r, r) * 0.6, 1, [0.35, 0.42, 0.48], 1, 0.16, 0.3); } else { gr.add(G.WIND, x, z, r, [0.62, 0.62, 0.58], a * 0.8); if (Math.random() < dt * 22) { const q = R(6.28); this.parts.add(x + Math.cos(q) * 0.5, R(0.1, 1.6), z + Math.sin(q) * 0.5, Math.cos(q + 1) * 6, R(0.3), Math.sin(q + 1) * 6, 0.6, 0.05, 0.02, [0.4, 0.38, 0.34], 0.7, SPARK, 0, 1); } } }
    for (const k of g.pickups) { const x = wx(k.x), z = wz(k.y), c = rgb(k.color); if (k.type === 'weapon') { this.rig.weaponPickup.add(x, 0, z, 0, 1, { weapon: k.weapon, spin: k.spin }, t, null, null); this.streaks.add(x, 0, z, x, 5.5, z, 0.42, c, 0.34, -0.0); gr.add(G.GLOW, x, z, 1.5, c, 0.5); this.light(x, 1.2, z, k.color, 7, 6); } else { this.rig.pickup[k.type].add(x, 0, z, 0, 1, { spin: k.spin, seed: k.id }, t, null, null); gr.add(G.GLOW, x, z, 0.75, c, 0.30); } }

    // Bullets
    for (const b of g.bullets) {
      if (b.grenade) { const x = wx(b.x), z = wz(b.y), y = 0.5 + b.z * S * 1.5; this.rig.shell.add(x, y, z, yawOf(Math.atan2(b.vy, b.vx)), 1.2, null, t, null, null); gr.add(G.WARN, wx(b.tx), wz(b.ty), b.splash * S, [0.85, 0.42, 0.18], 0.30, b.life / b.maxLife); if (Math.random() < dt * 60) this.smoke(x, y, z, 1, [0.16, 0.15, 0.14], 0.3, 0.3, 0.3); continue; }
      const x = wx(b.x), z = wz(b.y), c = Math.cos(b.ang), s = Math.sin(b.ang);
      if (b.flame) { if (Math.random() < dt * 95 * this.parts.scale) { const f = b.life / b.maxLife; this.parts.add(x + R(-0.12, 0.12), 1.05 - f * 0.45 + R(-0.1, 0.1), z + R(-0.12, 0.12), c * 4 + R(-0.8, 0.8), R(0.1, 1.4), s * 4 + R(-0.8, 0.8), R(0.22, 0.42), 0.25 + f * 0.5, 0.75 + f * 1.3, [0.85, 0.85, 0.85], 0.8, FIRE, 0.75, 2.2, -1, R(-3, 3)); if (Math.random() < 0.12) this.smoke(x, 1.2, z, 1, [0.022, 0.02, 0.02], 0.8, 0.4, 1.4); } if (Math.random() < 0.10) this.light(x, 1, z, '#ff6a1e', 6, 7); continue; }
      if (b.acid || b.shadow) { const col = b.shadow ? [1.1, 0.4, 2.0] : [1.1, 1.35, 0.22]; this.parts.add(x, 0.95, z, 0, 0, 0, 0.05, 0.42, 0.36, col, 0.9, GLOW, 0.6); if (Math.random() < dt * 40) this.parts.add(x, 0.9, z, R(-0.5, 0.5), R(0.3), R(-0.5, 0.5), 0.5, 0.12, 0.04, col.map((v) => v * 0.4), 0.8, GLOW, 0.2, 1, 6); if (Math.random() < 0.3) this.light(x, 1, z, b.shadow ? '#8a4ad8' : '#b0c030', 4, 4); continue; }
      const len = Math.min(b.tracer * S * 1.45, b.life * Math.hypot(b.vx, b.vy) * S), y = b.from === 'player' ? 1.26 : b.from === 'ally' ? 0.85 : 0.95; this.streaks.add(x - c * len, y, z - s * len, x, y, z, b.width * 0.034, hdr(b.color, 2.6), 1);
    }
    for (const [id, a] of this.dmgAcc) if (this.t - a.t >= 0.14) { this.over.number(wx(a.x), a.h, wz(a.y), Math.max(1, Math.round(a.v)) + (a.crit ? '!' : ''), a.crit ? [0.95, 0.68, 0.26] : [0.86, 0.82, 0.72], a.crit ? 0.72 : 0.42); this.dmgAcc.delete(id); }
    // Grass bends away from bodies.
    const near = g.enemies.concat(g.allies).filter((e) => Math.abs(wx(e.x)) > HX - 3 || Math.abs(wz(e.y)) > HZ - 3).slice(0, 7); this.world.push.value.forEach((v, i) => { const e = i ? near[i - 1] : p; if (e) v.set(wx(e.x), wz(e.y), e.r * S * 2 + 0.5, 0.9); else v.w = 0; });
    const inp = g.input; this.gfx.zoom += ((ctx.zoom || 1) - this.gfx.zoom) * damp(3, dt); this.gfx.track(px, pz, wx(inp.aimX), wz(inp.aimY), Math.max(dt, 0.001), HX, HZ); this.gfx.shakeK = this.settings.shake ? 1 : 0;
    const raw = ctx.raw || dt, D = this.dir; if (dead && this.settings.cinematic) { const m = this.captain?.main; D.death(raw, m ? m.x : px, m ? m.z : pz); this.gfx.place(D.pos, D.look, raw, 2.4); return; }
    if (intro < 9 && !film.set) { film.set = 1; this.gfx.focus.set(px, 0, pz); this.gfx.track(px, pz, px, pz, 0.001, HX, HZ); }
    if (raw > 0 && D.frame(this.gfx, { x: px, z: pz })) { this.camBlend = 1; this.gfx.place(D.pos, D.look, raw, 0); return; }
    this.camBlend = Math.min(1, (this.camBlend || 0) + (ctx.raw || dt) * 0.8); this.gfx.place(this.gfx.goalPos, this.gfx.goalLook, ctx.raw || dt, this.camBlend < 1 ? 1.5 + this.camBlend * 7 : 0);
  }

  // The Captain and the pack hold a wet stretch of concrete while shapes move in the fog.
  drawPack(t, k, out = 0) {
    const X = SPOT.X, Z = SPOT.Z, fx = [0, 0, (1 - k) * 0.95, 0], add = (r, x, z, yaw, s, st, tint, f = fx) => { r.add(x, 0, z, yaw, s, st, t, f, tint); this.ground.add(G.SHADOW, x, z, 0.95 * s, BONE, f ? 0.6 * k : 0.6); };
    [['wolf', -1.7, 0.5, -0.5], ['dog', -0.75, 1.35, -0.2], ['bear', 2.2, -1.0, -0.6], ['fox', 1.25, 1.3, -0.5], ['fennec', 0.35, 1.75, -0.1], ['eagle', -2.3, -1.2, 0.5], ['owl', 1.0, -1.7, -0.5], ['dolphin', -3.5, 0.9, 0.5]].forEach(([n, x, z, y], i) => { const o = Math.max(0, out - i * 0.05), go = 5.2 * o * o; add(this.rig.ally[n], X + x + Math.sin(y * 0.8) * go, Z + z + Math.cos(y * 0.8) * go, y, 1.05, { walk: o * 7 + o * o * 4, speed: Math.min(1, o * 2) * 210, atk: 0, seed: i * 2.1, turn: 0 }, [0.6, 0.6, 0.62, 1], null); });
    if (k > 0) for (let i = 0; i < 9; i++) { const a = -2.5 + i * 0.42, d = 15 + ((i * 5) % 4) * 1.4, x = X + Math.sin(a) * d * 0.95 - 3, z = Z - 4 - Math.abs(Math.cos(a)) * d * 0.55; add(this.rig[['zombie', 'charger', 'zombie', 'brute', 'zombie', 'spitter'][i % 6]], x, z, Math.atan2(X - x, Z - z), 1.05, { walk: t * 1.2 + i, atk: 0, seed: i, wind: false, lunge: false }, [0.8, 0.8, 0.8, 1.2]); }
    this.light(X + 5.5, 4.4, Z + 4.4, '#ffcfa6', 34 * k, 15); this.light(X + 2.2, 4.6, Z - 3.4, '#a9c6d6', 210 * k, 12); this.light(X - 3.6, 3.6, Z - 3.0, '#d8492c', 120 * k, 11); this.light(X - 7.5, 1.6, Z - 3.6, '#c8301e', 90 * k, 14); this.light(X - 13, 2.2, Z - 3, '#c8301e', 80 * k, 14);
  }
  drawTitle(t, raw) {
    const add = (r, x, z, yaw, s, st, tint) => { r.add(x, 0, z, yaw, s, st, t, null, tint || null); this.ground.add(G.SHADOW, x, z, 0.95 * s, BONE, 0.6); };
    const X = SPOT.X, Z = SPOT.Z; add(this.rig.player, X, Z, -0.42 + Math.sin(t * 0.3) * 0.06, 1, { speed: 0, walk: 0, legYaw: 0.25, fwd: 1, side: 0, recoil: 0, reload: 0, weapon: 4, dash: false }, [0.62, 0.62, 0.64, 1]);
    this.drawPack(t, 1);
    this.torch.position.set(X - 0.4, 1.8, Z + 0.4); this.torch.target.position.set(X - 5, 0.2, Z + 7); this.torch.intensity = 0;
    this.camBlend = 0; const nx = Math.sin(t * 0.13) * 0.5, wide = this.gfx.cam.aspect < 1.2 ? 5 : 0; this.tp = (this.tp || new THREE.Vector3()).set(X - 2.9 + nx, 1.8, Z + 10.0 + wide); this.tl = (this.tl || new THREE.Vector3()).set(X - 2.4, 1.72, Z); this.gfx.place(this.tp, this.tl, raw, this.titleT < 0.1 ? 0 : 2.2); this.gfx.shakeK = 0;
  }

  // Development aid, reachable only through ?debug: view.inspect = [[rig, x, scale, state], ...]
  drawInspect(t, raw) {
    const i = this.inspect; for (const [r, x, s, st, yaw] of i.list) { r.add(x, 0, 4, yaw ?? -0.6, s, { speed: 0, walk: 0.6, legYaw: 0, fwd: 1, side: 0, recoil: 0, reload: 0, weapon: 4, atk: 0, seed: 1, turn: 0, cast: 0, spin: 0.5, yaw: 0, hurt: 0, ...st }, i.t ?? t, null, null); this.ground.add(G.SHADOW, x, 4, s, BONE, 0.6); }
    this.light(-3, 4, 9, '#ffe2c0', 60, 24); this.light(5, 3, 1, '#c8301e', 40, 16); this.torch.intensity = 0; this.gfx.shakeK = 0; this.gfx.place(new THREE.Vector3(...i.cam), new THREE.Vector3(...i.at), raw);
  }

  drawTransient(dt, t) {
    const g = this.game; if (this.mode !== 'title') { this.rag.boxes = g.barricades.map((q) => ({ x: wx(q.x), z: wz(q.y), c: Math.cos(q.angle), s: Math.sin(q.angle), l: 1.0, w: 0.3, h: 1.0 })).concat(g.turrets.map((q) => ({ x: wx(q.x), z: wz(q.y), c: 1, s: 0, l: 0.4, w: 0.4, h: 0.9 }))); const p = g.player; if (!g.over) this.rag.nudge(wx(p.x), wz(p.y), 0.55, p.vx * S, p.vy * S); for (const e of g.enemies) if (e.bossType && e._f?.vx !== undefined) this.rag.nudge(wx(e.x), wz(e.y), e.r * S, e._f.vx, e._f.vz); }
    this.rag.step(dt, (d, h, e) => this.bleedOut(d, h, e)); if (this.mode !== 'title') this.rag.draw(this.rig.stump);
    this.bolts = this.bolts.filter((b) => (b.t += dt) < b.life); for (const b of this.bolts) { const k = (1 - b.t / b.life) * b.k; for (let i = 1; i < b.pts.length; i++) this.streaks.add(...b.pts[i - 1], ...b.pts[i], b.w, b.c, k, 0); }
    this.rings = this.rings.filter((r) => (r.t += dt) < r.life); for (const r of this.rings) { const k = r.t / r.life; this.ground.add(G.RING, r.x, r.z, r.r * (1 - (1 - k) ** 3) + 0.05, r.c, r.a, k); }
    this.warns = this.warns.filter((w) => (w.t += dt) < w.dur && !w.e.dead); for (const w of this.warns) this.ground.add(G.WARN, wx(w.e.x), wz(w.e.y), w.r, [1.0, 0.28, 0.12], 0.95, w.t / w.dur);
    this.shells = this.shells.filter((s) => (s.t += dt) < 6); if (this.shells.length > 90) this.shells.splice(0, this.shells.length - 90);
    for (const s of this.shells) { if (s.y > 0.03 || s.vy > 0) { s.vy -= 15 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.a += 14 * dt; if (s.y < 0.03) { s.y = 0.03; s.vy = Math.abs(s.vy) > 1 ? -s.vy * 0.35 : 0; s.vx *= 0.5; s.vz *= 0.5; } } const c = Math.cos(s.a) * 0.055, q = Math.sin(s.a) * 0.055; this.streaks.add(s.x - c, s.y, s.z - q, s.x + c, s.y, s.z + q, 0.045, s.r, Math.min(1, 6 - s.t) * 0.8, 0); }
  }
  // Everything that moves drags the air with it; bullets and beams cut through it.
  stir(g, dt, title) {
    const f = this.fluid, k = Math.min(1, dt * 13); if (dt <= 0) return; f.wind.set(0.32 + this.rain * 0.7 + Math.sin(this.t * 0.21) * 0.2, 0.12 + Math.sin(this.t * 0.13) * 0.25); f.u.uFill.value = 0.10 + this.fogK * 0.07;
    const body = (x, z, vx, vz, r, m = 1) => { const v = Math.hypot(vx, vz); if (v < 0.15) return; f.push(x, z, x - vx * 0.1, z - vz * 0.1, r * 1.25, vx * 1.15 * m, vz * 1.15 * m, k); f.puff(x, z, r, 0, 0, 0, Math.min(0.5, dt * v * 0.85 * m), x - vx * 0.08, z - vz * 0.08); };
    if (!title) {
      const p = g.player; body(wx(p.x), wz(p.y), p.vx * S, p.vy * S, 0.75, 1.2);
      for (const e of g.enemies) { const x = wx(e.x), z = wz(e.y), o = e._f || (e._f = { x, z }), vx = (x - o.x) / dt, vz = (z - o.z) / dt; o.x = x; o.z = z; o.vx = Math.max(-9, Math.min(9, vx)); o.vz = Math.max(-9, Math.min(9, vz)); if (Math.abs(vx) + Math.abs(vz) < 40) body(x, z, vx, vz, e.r * S * 1.25 + 0.2, e.bossType ? 1.6 : 1); if (e.burnT > 0) f.puff(x, z, 0.6, 0, dt * 1.6, dt * 3); if (e.type === 'necromancer') f.puff(x, z, 2.4, dt * 1.4, 0, 0, 0); }
      for (const a of g.allies) body(wx(a.x), wz(a.y), a.vx * S, a.vy * S, 0.6);
      for (const b of g.bullets) { const x = wx(b.x), z = wz(b.y), vx = b.vx * S, vz = b.vy * S, L = Math.min(dt, b.life || dt), ax = x - vx * L, az = z - vz * L; if (b.grenade) continue; if (b.flame) { if (Math.random() < 0.5) { f.push(x, z, x, z, 0.7, vx * 0.7, vz * 0.7, 0.3); f.puff(x, z, 0.55, 0, dt * 1.1, dt * 4.5); } } else { const w = b.width ? 0.16 + b.width * 0.02 : 0.3; f.push(ax, az, x, z, w * 1.7, vx * 0.22, vz * 0.22, 0.45); f.puff(ax, az, w, 0, 0, 0, 0.55, x, z); } }
      for (const q of g.barricades) { const c = Math.cos(q.angle) * 0.9, s = Math.sin(q.angle) * 0.9, x = wx(q.x), z = wz(q.y); f.push(x - c, z - s, x + c, z + s, 0.55, 0, 0, 0.9); } for (const q of g.turrets) f.push(wx(q.x), wz(q.y), wx(q.x), wz(q.y), 0.6, 0, 0, 0.7);
      for (const h of g.hazards) if (h.t >= 1) { const x = wx(h.x), z = wz(h.y), r = h.r * S; if (h.type === 'lava') f.puff(x + R(-r, r) * 0.5, z + R(-r, r) * 0.5, r * 0.5, 0, dt * 1.1, dt * 2.2); else if (h.type === 'ice') f.puff(x, z, r, dt * 0.7, 0, 0); else for (let i = 0; i < 6; i++) { const a = i * 1.047 + this.t * 3; f.push(x + Math.cos(a) * r * 0.55, z + Math.sin(a) * r * 0.55, x + Math.cos(a) * r * 0.55, z + Math.sin(a) * r * 0.55, r * 0.5, -Math.sin(a) * 9, Math.cos(a) * 9, k * 0.7); } }
    }
    f.step(dt);
  }
  // Hands this frame's lamps to the fog.
  lightFog(fl, title) {
    const f = this.fluid, v = this.vol, u = v.u, n = this.night, T = this.torch; f.L.forEach((q, i) => { const l = this.lights[i]; if (!l || l.intensity <= 0) { f.LC[i].w = 0; return; } q.set(l.position.x, l.position.z, l.position.y, 0); const k = l.intensity * 0.085; f.LC[i].set(l.color.r * k, l.color.g * k, l.color.b * k, l.distance); });
    this.world.floods.forEach((l, i) => { const x = l.position.x, z = l.position.z, dx = l.target.position.x - x, dz = l.target.position.z - z, q = Math.hypot(dx, dz) || 1; f.FL[i].set(x, z, dx / q, dz / q); }); f.lu.uFC.value.set('#ffbd78').multiplyScalar(this.q.flood ? 1.1 - n * 0.35 : 0);
    const a = f.lu.uAmb.value; a.setRGB(0.62 - 0.48 * n, 0.52 - 0.37 * n, 0.50 - 0.30 * n); a.r += fl * 0.8; a.g += fl * 0.9; a.b += fl * 1.15;
    u.uFogC.value.setRGB(0.56 - 0.02 * n, 0.43 + 0.08 * n, 0.385 + 0.155 * n); u.uFog.value = title ? 0.34 : 0.62 + 0.30 * n + this.fogK * 2.3 + this.rain * 0.2; u.uTall.value = title ? 1.3 : 1.2 - this.fogK * 0.62;
    const d = u.uTorchD.value.copy(T.target.position).sub(T.position).normalize(); u.uTorchP.value.copy(T.position); u.uCone.value.set(Math.cos(T.angle), Math.cos(T.angle * 0.45)); u.uTorchC.value.copy(T.color).multiplyScalar(title ? 0 : T.intensity * 0.030 + this.night * 5.5);
    if (T.castShadow && T.shadow.map) { u.tShadow.value = T.shadow.map.depthTexture; u.uTorchM.value = T.shadow.matrix; u.uSh.value = 1; } else { u.tShadow.value = v.blank; u.uSh.value = 0; }
    const b = this.blast; if (b && b.intensity > 0.5 && b.shadow.map) { u.uFlashP.value.set(b.position.x, b.position.y, b.position.z, 11); u.uFlashC.value.copy(b.color).multiplyScalar(b.intensity * 0.028); u.uFlashM.value = b.shadow.matrix; u.tFlash.value = b.shadow.map.depthTexture; u.uFs.value = 1; } else { u.tFlash.value = v.blank; u.uFs.value = 0; }
    const r = this.air.u; r.uTorchP.value.copy(u.uTorchP.value); r.uTorchD.value.copy(d); r.uTorchC.value.copy(u.uTorchC.value); r.uCone.value.copy(u.uCone.value); const w = this.flashTop; if (w) { r.uFlP.value.set(w.x, w.y + 1, w.z); r.uFlC.value.set(w.c).multiplyScalar(w.i * 0.05); } else r.uFlC.value.set(0, 0, 0);
    f.light(); u.tVel.value = f.vel.t; this.world.gu.tFilm.value = f.film.t; this.world.gu.tVel.value = f.vel.t;
  }
  assignLights(dt) {
    this.flashes = this.flashes.filter((f) => (f.t += dt) < f.life); for (const f of this.flashes) this.want.push({ ...f, i: f.i * (1 - f.t / f.life) ** 1.5, flash: 1 });
    let top = null; for (const w of this.want) if (w.flash && w.i > 9 && w.r >= 7 && (!top || w.i > top.i)) top = w; this.flashTop = top; const b = this.blast; if (b) { if (top && top.i > 14) { b.position.set(top.x, Math.max(2.9, top.y + 1.5), top.z); b.target.position.set(top.x, 0, top.z + 0.01); b.color.set(top.c); b.intensity = top.i * 1.5 * (this.settings.flash ? 1 : 0.4); top.i *= 0.45; b.shadow.needsUpdate = true; } else b.intensity = 0; }
    const c = this.gfx.look; this.want.sort((a, b) => b.i / (30 + (b.x - c.x) ** 2 + (b.z - c.z) ** 2) - a.i / (30 + (a.x - c.x) ** 2 + (a.z - c.z) ** 2)); this.lights.forEach((l, i) => { const w = this.want[i]; if (!w) { l.intensity = 0; return; } l.position.set(w.x, w.y, w.z); l.color.set(w.c); l.intensity = w.i; l.distance = w.r; });
  }
  // Silhouettes of the real models, used as HUD icons.
  icons() {
    const r = this.gfx.r, W = 192, H = 96, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), sc = new THREE.Scene(), mat = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide }), cam = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, -20, 20), box = new THREE.Box3(), out = {};
    const shot = (name, def, rot, pose) => {
      const root = new THREE.Group(), n = {}, holder = new THREE.Group(); holder.add(root); for (const d of def.nodes) { const o = d.geo ? new THREE.Mesh(d.geo, mat) : new THREE.Object3D(); if (d.p) o.position.set(...d.p); (d.parent ? n[d.parent] : root).add(o); n[d.name] = o; } if (pose) pose(n); root.rotation.set(...rot); sc.add(holder); holder.updateMatrixWorld(true); box.setFromObject(holder);
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), k = Math.max(s.x / 1.9, s.y / 0.92) || 1; cam.left = c.x - k; cam.right = c.x + k; cam.top = c.y + k / 2; cam.bottom = c.y - k / 2; cam.position.set(0, 0, c.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const old = r.getClearAlpha(), oc = r.getClearColor(new THREE.Color()); r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(sc, cam); const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(null); r.setClearColor(oc, old); sc.remove(holder);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4; im.data[b] = im.data[b + 1] = im.data[b + 2] = 255; im.data[b + 3] = px[a + 3]; } g.putImageData(im, 0, 0); out[name] = cv.toDataURL();
    };
    const side = [0, Math.PI / 2, 0]; M.GUNS.forEach((_, i) => shot('gun' + i, { nodes: [M.weaponPickupDef().nodes[i]] }, side)); M.turretDefs().forEach((d, i) => shot('turret' + i, d, [0.25, 0.9, 0])); shot('barricade', M.barricadeDef(), [0.35, 1.1, 0]); shot('vines', M.vinesDef(), [0.4, 0, 0]); shot('mine', M.mineDef(), [0.6, 0, 0]); shot('platform', M.platformDef(), [0.6, 0.4, 0]); rt.dispose(); return out;
  }
  // Where a world point lands on screen, in CSS pixels.
  project(x, y, h) { const v = (this.pv ||= new THREE.Vector3()).set(wx(x), h, wz(y)).project(this.gfx.cam); return { x: (v.x * 0.5 + 0.5) * this.gfx.w, y: (0.5 - v.y * 0.5) * this.gfx.h, on: Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1 }; }
  aimAt(sx, sy) { const v = this.gfx.aim((sx / this.gfx.w) * 2 - 1, 1 - (sy / this.gfx.h) * 2); return v ? { x: v.x / S + ARENA.w / 2, y: v.z / S + ARENA.h / 2 } : null; }
}
function P_fire(p, x, y, z, s) { p.add(x, y, z, R(-0.3, 0.3), R(0.8, 2.2), R(-0.3, 0.3), R(0.3, 0.55), 0.35 * s, 0.9 * s, [0.8, 0.8, 0.8], 0.85, FIRE, 0.75, 1, -1, R(-3, 3)); }
