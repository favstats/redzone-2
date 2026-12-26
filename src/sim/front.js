// The campaign along the strip: take a zone, open the way, get through the passage, keep what you hold.
// Also everything that falls from the sky, because that is how anything arrives out here.
import { TAU, clamp } from './util.js';
import { Level, Field, THEMES, H } from './level.js';
import { BOSSES, COMPANIONS } from './data.js';

export const FALL = { pod: 1.35, crate: 2.3, weapon: 2.3, ally: 1.9, boss: 2.7, beacon: 1.7 };
const PACKS = { // what one red pod can carry: [type, how many at wave 1, extra per wave, most]
  zombie: [['zombie', 3, 0.22, 6]], charger: [['charger', 2, 0.16, 4]], brute: [['brute', 1, 0.08, 2], ['zombie', 1, 0.1, 2]], spitter: [['spitter', 2, 0.12, 3]],
  warden: [['warden', 1, 0.10, 3], ['zombie', 1, 0.1, 2]], bloater: [['bloater', 2, 0.14, 4]], howler: [['howler', 1, 0, 1], ['zombie', 2, 0.15, 4]],
  harrier: [['harrier', 2, 0.14, 4]], lancer: [['lancer', 1, 0.10, 3]], swarm: [['minion', 5, 0.3, 9]],
};

export const Front = {
  initFront() {
    this.level = new Level(() => this.random(), { plain: this.plain });
    this.level.ahead(0);
    this.sec = this.level.sections[0]; this.sec.state = 'fight'; this.fight = this.sec; this.reached = 0; this.held = 0;
    this.drops = []; this.beacons = []; this.fuses = []; this.zoneWall = null; this.raid = null; this.raidW = 0; this.podT = 0; this.crateT = 40; this.pressT = 0;
    this.walk = new Field(this.level); this.walkBig = new Field(this.level, true); this.home = new Field(this.level); this.fieldT = 0;
  },

  // ---------------------------------------------------------------- the sky
  drop(kind, x, y, load = {}, side = 'friend') {
    const d = { id: this.nextId++, kind, x, y, t: 0, dur: FALL[kind], side, load, r: kind === 'boss' ? 150 : kind === 'pod' ? 62 : 46 };
    this.drops.push(d); this.emit('drop', { d, x, y }); return d;
  },
  updateDrops(dt) {
    for (const d of this.drops) { d.t += dt; if (d.t >= d.dur) { d.dead = true; this.land(d); } }
    this.drops = this.drops.filter((d) => !d.dead);
    for (const k of this.pickups) if (k.air > 0 && (k.air -= dt) <= 0) { k.air = 0; k.t = 0.3; this.emit('packLand', { x: k.x, y: k.y, k }); }
  },
  land(d) {
    this.emit('land', { d, x: d.x, y: d.y }); const { load } = d;
    // Anything underneath gets hurt; that includes the Zone's own when a friendly crate comes down.
    const hard = d.kind === 'boss' ? [150, 40, 90] : d.kind === 'pod' ? [62, 14, 0] : [48, 0, 60];
    for (const e of this.enemies) { const q = Math.hypot(e.x - d.x, e.y - d.y); if (!e.dead && !e.bossType && q < hard[0] + e.r && hard[2]) this.hitEnemy(e, hard[2], { ang: Math.atan2(e.y - d.y, e.x - d.x), knock: 500, fromPlayer: true }); }
    const p = this.player, pd = Math.hypot(p.x - d.x, p.y - d.y); if (hard[1] && pd < hard[0]) this.damagePlayer(hard[1], Math.atan2(p.y - d.y, p.x - d.x), { knock: 300 });
    if (d.kind === 'pod') load.pack.forEach((type, i, a) => { const q = (i / a.length) * TAU + d.id, r = a.length > 1 ? 26 + a.length * 3 : 0; const e = this.recruit(type, d.x + Math.cos(q) * r, d.y + Math.sin(q) * r); e.stun = 0.35; if (load.raid !== undefined) e.raid = load.raid; if (load.goal) e.goal = load.goal; });
    else if (d.kind === 'boss') this.wakeBoss(load.boss, d.x, d.y);
    else if (d.kind === 'ally') this.spawnAlly(load.type, d.x, d.y);
    else if (d.kind === 'weapon') this.dropWeapon(d.x, d.y);
    else if (d.kind === 'crate') for (const t of load.items) this.addPickup(t, d.x + this.rand(-30, 30), d.y + this.rand(-30, 30));
    else if (d.kind === 'beacon') this.plantBeacon(load.sec, d.x, d.y);
  },
  // A clear place to come down: in this section, in view, not on top of anyone.
  landing(sec, { min = 240, max = 640, pad = 34, near = this.player, dir = -1 } = {}) {
    let best = null, bs = -1e9;
    for (let i = 0; i < 26; i++) {
      const x = this.rand(sec.x0 + 90, sec.x1 - 90), y = this.rand(80, H - 80); if (!this.level.free(x, y, pad)) continue;
      const d = Math.hypot(x - near.x, y - near.y); let s = -Math.max(0, min - d) * 3 - Math.max(0, d - max) + this.rand(0, 60);
      if (dir >= 0) { const c = [[0, -1], [1, 0], [0, 1], [-1, 0]][dir]; s += ((x - near.x) * c[0] + (y - near.y) * c[1]) * 0.35; }
      for (const o of this.drops) if (Math.hypot(o.x - x, o.y - y) < o.r + 80) s -= 400;
      if (s > bs) { bs = s; best = [x, y]; }
    }
    return best || [clamp(near.x + this.rand(-1, 1) * min, sec.x0 + 90, sec.x1 - 90), clamp(near.y + this.rand(-1, 1) * min, 90, H - 90)];
  },
  packFor(name) { const out = []; for (const [t, n, k, m] of PACKS[name]) { let c = Math.min(m, n + this.wave * k); c = Math.floor(c) + (this.random() < c % 1 ? 1 : 0); for (let i = 0; i < c; i++) out.push(t); } return out; },
  choosePack(sec) {
    const own = THEMES[sec.theme].packs; if (this.plain) return this.pick(['zombie', 'zombie', 'charger', 'brute', 'spitter']);
    // The further in, the more the zones' populations mix.
    if (this.random() < Math.min(0.6, this.wave * 0.035)) return this.pick(Object.keys(PACKS));
    return this.pick(own);
  },
  sendPod(sec, opts = {}, load = {}) { const [x, y] = this.landing(sec, opts); return this.drop('pod', x, y, { pack: this.packFor(opts.pack || this.choosePack(sec)), ...load }, 'foe'); },
  get cap() { return Math.min(46, 9 + this.wave * 2.4); },
  get crowd() { let n = 0; for (const e of this.enemies) if (e.raid === undefined) n++; for (const d of this.drops) if (d.kind === 'pod' && d.load.raid === undefined) n += d.load.pack.length; return n; },
  pressure(dt, sec, rate, cap, opts) { if (this.crowd < cap && this.chance(rate, dt)) this.sendPod(sec, opts); },
  supply(x, y, items) { return this.drop('crate', x, y, { items }); },
  supplyNear(items, d = 130) { const [x, y] = this.landing(this.sec, { min: d * 0.7, max: d * 1.6 }); return this.supply(x, y, items); },
  luckyItems(n) { const out = [], low = this.weapons.filter((w) => w.unlocked).every((w) => w.mag + w.reserve < w.magSize * 4); for (let i = 0; i < n; i++) { const r = this.random(); out.push(low && !i ? 'ammo' : r < 0.36 ? 'med' : r < 0.62 ? 'ammo' : r < 0.72 ? 'stam' : r < 0.82 ? 'barricade' : r < 0.9 ? 'mine' : r < 0.95 ? 'spike' : 'turret'); } return out; },

  // ---------------------------------------------------------------- moving along the strip
  updateFront(dt) {
    const p = this.player, L = this.level;
    if ((this.fieldT -= dt) <= 0) { this.fieldT = 0.15; this.walk.aim(p.x, p.y); if (this.enemies.some((e) => e.bossType)) this.walkBig.aim(p.x, p.y); if (this.raid) { const b = this.beacons.find((q) => q.sec === this.raid.i); if (b) this.home.aim(b.x, b.y); } this.assignPress(); }
    const s = L.at(p.x);
    if (s !== this.sec) { this.sec = s; this.emit('section', { s }); }
    if (s.i > this.reached && p.x > s.x0 + 40) { this.reached = s.i; L.ahead(s.i); this.enter(s); }
    if (s.type === 'pass') this.runPassage(s, dt);
    else if (s.state === 'lost') this.retake(s, dt);
    if (this.zoneWall) this.moveWall(dt);
    this.updateBeacons(dt); this.updateBarrels(dt); this.updateFuses(dt);
    // A trickle while you travel, so quiet ground never feels safe for long.
    if (!this.plain && !this.fight && s.state === 'held') this.pressure(dt, s, 0.03, 6);
  },
  enter(s) {
    if (s.type === 'zone') {
      s.state = 'fight'; this.fight = s; this.waveTime = 0; this.emit('zone', { s, name: THEMES[s.theme].name }); this.msg(THEMES[s.theme].name, 'zone');
      if (this.zoneWall) this.zoneWall.stop = true;
      this.startWave();
    } else {
      s.state = 'run'; this.emit('passage', { s });
      if (s.goal.chase) { this.zoneWall = { x: s.x0 - 420, v: 118, sec: s.i, stop: false, t: 0 }; this.emit('zoneWall', {}); }
      if (s.goal.ambush) { s.goal.left = 3 + Math.min(4, Math.floor(this.wave / 3)); s.goal.total = s.goal.left; s.goal.started = 0; }
    }
  },
  runPassage(s, dt) {
    const g = s.goal, p = this.player; if (s.state !== 'run') return;
    if (g.chase) { this.pressure(dt, s, 0.30, 5 + this.wave * 0.8, { min: 260, max: 520, dir: 1, pack: this.pick(['zombie', 'swarm', 'charger']) }); if (p.x > s.x1 - 160) this.finish(s); g.p = clamp((p.x - s.x0) / (s.x1 - s.x0), 0, 1); return; }
    if (g.ambush) {
      if (!g.started) { if (p.x > s.x0 + (s.x1 - s.x0) * 0.3) { g.started = 1; g.t = 0; this.emit('goal', { s, start: true }); } return; }
      g.t -= dt; if (g.left > 0 && g.t <= 0 && this.crowd < this.cap) { g.t = 1.5; g.left--; this.sendPod(s, { min: 230, max: 470 }, { goal: s.i }); }
      const alive = this.enemies.reduce((n, e) => n + (e.goal === s.i ? 1 : 0), 0) + this.drops.filter((d) => d.load.goal === s.i).length; g.p = clamp(1 - (g.left + alive * 0.18) / g.total, 0, 1); if (!g.left && !alive) this.finish(s); return;
    }
    const d = Math.hypot(p.x - g.x, p.y - g.y); g.p = g.p || 0;
    if (g.plant) { // set the charge, then live until it blows
      if (!g.armed) { g.hold = d < g.r ? (g.hold || 0) + dt : 0; if (g.hold > g.plant) { g.armed = 1; this.emit('goal', { s, start: true }); this.emit('place', { kind: 'charge', x: g.x, y: g.y }); } return; }
      g.p = Math.min(1, g.p + dt / g.need); this.pressure(dt, s, 0.42, this.cap * 0.8, { min: 230, max: 520 });
      if (g.p >= 1) { this.explosion(s.x1 - 20, s.gateY, 210, 160, '#ff9a4a', 0.7, true); this.finish(s); }
      return;
    }
    // Rings: progress only while you stand your ground inside.
    const inside = d < g.r; g.inside = inside;
    if (inside) { if (!g.p && !g.started) { g.started = 1; this.emit('goal', { s, start: true }); } g.p = Math.min(1, g.p + dt / g.need); } else if (g.started) g.p = Math.max(0, g.p - dt / g.need * 0.15);
    if (g.started) this.pressure(dt, s, 0.46, this.cap * 0.8, { min: 230, max: 520, near: g });
    if (g.p >= 1) { const n = g.next?.shift(); this.emit('ringDone', { s, x: g.x, y: g.y, more: !!n }); if (n) { g.done = [...(g.done || []), { x: g.x, y: g.y }]; Object.assign(g, n, { p: 0, started: 0 }); } else this.finish(s); }
  },
  finish(s) {
    s.state = 'done'; s.goal.p = 1; if (s.gap) this.level.lower(s); if (!s.open) this.level.unlock(s); this.emit('opened', { s, x: s.gap ? (s.gap.x0 + s.gap.x1) / 2 : s.x1, y: s.gap ? s.gap.decks[0].y : s.gateY });
    if (!s.goal.chase) this.supplyNear(this.luckyItems(2));
  },
  moveWall(dt) { // the Zone itself, coming up behind you
    const w = this.zoneWall, s = this.level.sections[w.sec], p = this.player; w.t += dt;
    const v = w.v + Math.max(0, p.x - w.x - 620) * 0.35; if (!w.stop) w.x = Math.min(s.x1, w.x + v * dt); else { w.fade = (w.fade || 0) + dt; if (w.fade > 2.5) { this.zoneWall = null; return; } }
    if (!w.stop && p.x < w.x) { p.hp -= 16 * dt; p.hurtT = Math.max(p.hurtT, 0.12); this.emit('inZone', {}); }
  },

  // ---------------------------------------------------------------- waves belong to a zone
  updateWave(dt) {
    const z = this.fight; if (!z) return; const p = this.player; if (p.x < z.x0 - 60 || p.x > z.x1 + 60) return;
    const before = this.waveTime, prep = this.prep, dir = this.waveDirection; this.waveTime += dt;
    if (before <= prep && this.waveTime > prep) { this.emit('assault', { wave: this.wave, dir }); this.podT = 0; }
    if (this.waveTime > prep && this.waveTime < this.waveEnd - 3) {
      this.podT -= dt; if (this.podT <= 0 && this.crowd < this.cap) { this.podT = Math.max(0.55, 2.4 - this.wave * 0.11) * this.rand(0.7, 1.3); this.sendPod(z, { min: 230, max: 560, dir: this.random() < 0.7 ? dir : -1 }); }
    }
    if (this.waveTime <= this.waveEnd) return;
    if (this.enemies.some((e) => e.bossType) || this.drops.some((d) => d.kind === 'boss')) { this.waveTime = this.waveEnd; this.pressure(dt, z, 0.25, this.cap * 0.5, { min: 260 }); return; }
    this.endWave(z);
  },
  endWave(z) {
    const p = this.player, bonus = this.wave * 50 + this.allies.length * 100; this.score += bonus; this.wave++; this.waveTime = 0; z.done = (z.done || 0) + 1;
    // One guaranteed weapon on most early waves; the original's 0.3% drop rate hid the arsenal.
    if (this.wave <= 9 && this.lockedWeapons().length) { const [x, y] = this.landing(z, { min: 90, max: 220 }); this.drop('weapon', x, y); } else this.supplyNear(this.luckyItems(2));
    if (this.wave % 2 === 0) { p.turrets++; p.barricades++; p.mines++; p.vines++; }
    if (this.wave % 3 === 0) this.grantPoint('wave');
    const nightWas = this.night; if (this.random() < 0.5) this.night = !this.night;
    this.emit('wave', { wave: this.wave, bonus, night: this.night, nightChanged: nightWas !== this.night });
    const n = Math.min(1 + Math.floor(this.wave / 3), 3) - this.allies.length - this.drops.filter((d) => d.kind === 'ally').length;
    for (let i = 0; i < n; i++) { const [x, y] = this.landing(z, { min: 90, max: 260 }); const out = this.drops.filter((d) => d.kind === 'ally').map((d) => d.load.type), free = Object.keys(COMPANIONS).filter((t) => !this.allies.some((a) => a.type === t) && !out.includes(t)); if (free.length) this.drop('ally', x, y, { type: this.pick(free) }); }
    if (z.done >= z.quota) this.holdZone(z); else this.startWave();
  },
  startWave() {
    const z = this.fight; this.msg(`Wave ${this.wave}`, 'wave');
    for (const kind of this.bossesForWave(this.wave)) this.spawnBoss(kind);
    // While you fight here, something may come down on ground you already took.
    const mine = this.beacons.filter((b) => b.hp > 0); if (!this.raid && mine.length && !this.plain && this.wave >= (this.raidW || 4) && this.random() < 0.6) {
      const b = mine[mine.length - 1 - Math.floor(this.random() * Math.min(2, mine.length))], s = this.level.sections[b.sec]; if (s !== z) { s.state = 'raid'; this.raidW = this.wave + 3; this.raid = { i: b.sec, pods: 2 + Math.floor(this.wave / 4), t: 9 }; this.emit('raid', { s }); this.msg(`${THEMES[s.theme].name} is under attack`, 'raid'); }
    }
  },
  holdZone(z) {
    z.state = 'held'; this.fight = null; this.held++; this.level.unlock(z); this.emit('opened', { s: z, x: z.x1, y: z.gateY }); this.emit('zoneHeld', { s: z });
    this.drop('beacon', z.cx, z.cy, { sec: z.i }); this.score += 250 * this.held;
  },

  // ---------------------------------------------------------------- ground you hold
  plantBeacon(sec, x, y) {
    this.beacons = this.beacons.filter((b) => b.sec !== sec); const b = { id: this.nextId++, kind: 'beacon', sec, x, y, r: 24, hp: 420, maxHp: 420, hurtT: 0, angle: 0, fireT: 1, recoil: 0, born: this.time, color: '#58d8c6' };
    this.beacons.push(b); this.emit('beacon', { b, x, y }); return b;
  },
  updateBeacons(dt) {
    for (const b of this.beacons) {
      b.hurtT = Math.max(0, b.hurtT - dt * 4); b.recoil *= Math.exp(-12 * dt); b.fireT -= dt; if (b.hp <= 0) continue; if (!this.raid) b.hp = Math.min(b.maxHp, b.hp + 4 * dt);
      const e = this.nearestEnemy(b.x, b.y, 300, true); b.target = e; if (!e) { b.angle += dt * 0.5; continue; }
      b.angle = Math.atan2(e.y - b.y, e.x - b.x); if (b.fireT <= 0) { b.fireT = 0.42; b.recoil = 1; this.addBullet(b.x + Math.cos(b.angle) * 20, b.y + Math.sin(b.angle) * 20, b.angle, 900, { width: 2.4, color: '#9af5e6', tracer: 32, maxLife: 0.6, damage: 13 + this.wave, knock: 60, from: 'turret' }); }
    }
    const live = this.beacons.filter((b) => b.hp > 0).length;
    if (live && (this.crateT -= dt * (0.55 + live * 0.45)) <= 0) { this.crateT = 46; this.supplyNear(this.luckyItems(1 + (live > 2 ? 1 : 0))); }
    const r = this.raid; if (!r) return; const s = this.level.sections[r.i], b = this.beacons.find((q) => q.sec === r.i);
    if (r.pods > 0 && (r.t -= dt) <= 0) { r.pods--; r.t = 6; this.sendPod(s, { near: b || { x: s.cx, y: s.cy }, min: 330, max: 620, pack: this.pick(['zombie', 'charger', 'brute', 'zombie']) }, { raid: r.i }); }
    if (b && b.hp <= 0) { this.beacons = this.beacons.filter((q) => q !== b); s.state = 'lost'; this.raid = null; s.retake = 0; this.held--; for (const e of this.enemies) delete e.raid; for (const d of this.drops) delete d.load.raid; this.emit('zoneLost', { s }); this.msg(`${THEMES[s.theme].name} is lost`, 'raid'); return; }
    if (!r.pods && !this.enemies.some((e) => e.raid === r.i) && !this.drops.some((d) => d.load.raid === r.i)) { s.state = 'held'; this.raid = null; this.score += 300; this.emit('raidOver', { s }); this.supplyNear(this.luckyItems(2)); }
  },
  retake(s, dt) {
    const p = this.player; if (Math.hypot(p.x - s.cx, p.y - s.cy) < 120) { s.retake += dt / 6; if (s.retake >= 1) { s.state = 'held'; s.retake = 0; this.held++; this.drop('beacon', s.cx, s.cy, { sec: s.i }); this.emit('zoneHeld', { s, again: true }); } } else s.retake = Math.max(0, s.retake - dt * 0.1);
  },

  // ---------------------------------------------------------------- things that go off
  updateBarrels() {
    const near = this.level.sections.filter((s) => s.barrels.length && s.i >= this.sec.i - 1 && s.i <= this.sec.i + 1);
    for (const s of near) for (const b of s.barrels) if (b.kind === 'egg' && b.hp > 0 && Math.hypot(b.x - this.player.x, b.y - this.player.y) < 105) this.breakBarrel(b, true);
    for (const s of near) if (s.barrels.some((b) => b.hp <= 0)) s.barrels = s.barrels.filter((b) => b.hp > 0);
  },
  hurtBarrel(b, n) { if (b.hp > 0 && (b.hp -= n) <= 0) this.breakBarrel(b, false); },
  breakBarrel(b, hatch) {
    b.hp = 0; this.emit('barrel', { b, x: b.x, y: b.y, hatch });
    if (b.kind === 'egg') { if (hatch && this.enemies.length < 70) for (let i = 0; i < 2; i++) this.recruit('minion', b.x + this.rand(-14, 14), b.y + this.rand(-14, 14)); } else this.fuses.push({ x: b.x, y: b.y, t: 0.09, r: 118, foe: 95, you: 26, color: '#ff9a4a' });
  },
  updateFuses(dt) { for (const f of this.fuses.slice()) if ((f.t -= dt) <= 0) { f.dead = true; this.blast(f); } this.fuses = this.fuses.filter((f) => !f.dead); },
  // A blast that does not take sides.
  blast({ x, y, r, foe, you, color, gas }) {
    const hit = (o) => Math.hypot(o.x - x, o.y - y) < r + (o.r || 0) * 0.6, p = this.player;
    this.explosion(x, y, r, foe, color, 0.6, true, gas); if (hit(p)) this.damagePlayer(Math.round(you), Math.atan2(p.y - y, p.x - x), { knock: 260 });
    for (const a of this.allies.slice()) if (!a.dead && hit(a)) this.hurtAlly(a, you * 0.7); for (const t of [...this.turrets, ...this.beacons]) if (hit(t)) this.hurtStructure(t, you);
  },

  // Only a few may press the attack at once. The rest circle, so a crowd stays a set of figures
  // you can tell apart instead of a pile on top of you.
  assignPress() {
    const p = this.player, list = []; for (const e of this.enemies) { e.press = true; if (!e.bossType && !e.fly && !RANGED[e.type] && e.raid === undefined) { e._d = Math.hypot(e.x - p.x, e.y - p.y) - (e.wasPress ? 30 : 0); if (e._d < 420) list.push(e); } }
    list.sort((a, b) => a._d - b._d); const n = 6 + Math.floor(this.wave / 3); list.forEach((e, i) => { e.press = e.wasPress = i < n; });
  },
  wakeBoss(kind, x, y) {
    this.fieldT = 0; const def = BOSSES[kind], scale = 1 + Math.max(0, this.wave - 15) * 0.1;
    const boss = this.makeEnemy(kind, x, y, { bossType: kind, r: def.r, speed: def.speed, hp: Math.round(def.hp * scale), dmg: def.dmg, phase: 3, phaseT: 0, regenT: 0, cast: 0, hurtSayT: 0 });
    this.emit('boss', { e: boss, name: def.name, color: def.color }); this.say(boss, this.pick(def.intro), { life: 4, color: '#ff5a48', scale: 1.4 }); this.msg(def.name, 'boss'); return boss;
  },
};
export const RANGED = { spitter: 1, lancer: 1, howler: 1, harrier: 1 };
