// The whole game, with no rendering, DOM or audio. Everything visible or audible is announced
// through emit(), so the same code runs in the browser and in the headless tests.
import {
  ARENA, PREP_TIME, WEAPONS, TURRETS, SKILLS, ACHIEVEMENTS, PICKUP_COLORS,
  COMPANIONS, SAY, BOSSES,
} from './data.js';

import { TAU, clamp, lerp, damp, angleDiff } from './util.js';
import { Front } from './front.js';
import { THEMES } from './level.js';
export { TAU, clamp, lerp, damp, angleDiff };

const MAX_ALLIES = 3;
const MAX_PICKUPS = 40;
export const MAX_TURRETS = 8;
const W = ARENA.w, H = ARENA.h;

function segPointDist2(ax, ay, bx, by, px, py) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  const cx = ax + dx * t - px, cy = ay + dy * t - py;
  return cx * cx + cy * cy;
}

export class Game {
  constructor({ random = Math.random, progress = null, plain = false } = {}) {
    this.plain = plain; // one open arena without the strip, for tests and practice
    this.random = random;
    this.listeners = [];
    this.nextId = 1;
    this.progress = {
      skillPoints: 0,
      skills: Object.fromEntries(SKILLS.map((s) => [s.id, 0])),
      achievements: [],
      ...(progress || {}),
    };
    this.input = { mx: 0, my: 0, aimX: W / 2 + 100, aimY: H / 2, fire: false, sprint: false };
    this.playing = false;
    this.night = false;
    this.time = 0;
    this.reset();
  }

  on(fn) { this.listeners.push(fn); }
  emit(type, data = {}) { for (const fn of this.listeners) fn(type, data); }
  rand(a = 0, b = 1) { return a + this.random() * (b - a); }
  pick(list) { return list[Math.floor(this.random() * list.length)]; }
  chance(perSecond, dt) { return this.random() < perSecond * dt; }
  msg(text, cat = 'info') { this.emit('msg', { text, cat }); }
  say(owner, text, { life = 2, color = null, scale = 1 } = {}) { this.emit('say', { owner, text, life, color, scale }); }

  reset() {
    this.wave = 1; this.waveTime = 0; this.score = 0; this.kills = 0; this.runTime = 0;
    this.combo = 0; this.maxCombo = 0; this.comboMark = 0;
    this.powerT = 0; this.slowT = 0; this.boostT = 0;
    this.weather = 'clear'; this.weatherT = 0; this.weatherNext = this.rand(30, 60);
    this.lightningT = 5; this.supplyT = 0; this.over = false;
    this.enemies = []; this.bullets = []; this.pickups = []; this.turrets = []; this.barricades = [];
    this.vines = []; this.mines = []; this.allies = []; this.platforms = []; this.hazards = []; this.graves = [];
    this.weapons = WEAPONS.map((w, i) => ({ ...w, mag: w.magSize, fireT: 0, unlocked: i === 0 }));
    this.player = {
      isPlayer: true, id: 0, x: W / 2, y: H / 2, r: 16, vx: 0, vy: 0, kx: 0, ky: 0, angle: 0,
      hp: 100, hpMax: 100, stam: 100, stamMax: 100, speed: 230,
      inv: 0, dashCD: 0, dashT: 0, dashAng: 0, dashBuffer: 0, weapon: 0, reloadT: 0, reloadDur: 1,
      turrets: 3, barricades: 5, vines: 3, mines: 2, platformCD: 0, turretType: 0, specialCD: 0,
      walk: 0, recoil: 0, hurtT: 0, slow: 1, sprinting: false,
    };
    this.initFront();
    this.applySkills();
    this.player.hp = this.player.hpMax;
    this.player.stam = this.player.stamMax;
  }

  start() {
    this.reset();
    this.playing = true;
    this.emit('start');
    this.msg('Wave 1', 'wave');
  }

  // ---------------------------------------------------------------- progression
  applySkills() {
    const s = this.progress.skills, p = this.player;
    const oldMax = p.hpMax;
    p.hpMax = 100 + s.health * 20;
    if (p.hpMax > oldMax) p.hp += p.hpMax - oldMax;
    p.speed = 230 * (1 + s.speed * 0.1);
    p.stamMax = 100 + s.stamina * 25;
    this.damageMul = 1 + s.damage * 0.15;
    this.reloadMul = 1 / (1 + s.reload * 0.2);
    this.pickupRange = 200 + s.pickupRange * 50;
  }

  upgrade(id) {
    const pr = this.progress;
    if (!(id in pr.skills) || pr.skillPoints <= 0 || pr.skills[id] >= 5) return false;
    pr.skillPoints--;
    pr.skills[id]++;
    this.applySkills();
    this.emit('upgrade', { id });
    this.emit('progress');
    return true;
  }

  grantPoint(reason) {
    if (Object.values(this.progress.skills).reduce((a, b) => a + b, 0) + this.progress.skillPoints >= 30) return;
    this.progress.skillPoints++;
    this.emit('skillpoint', { reason });
    this.emit('progress');
  }

  checkAchievements() {
    for (const a of ACHIEVEMENTS) {
      if (!this.progress.achievements.includes(a.id) && a.test(this)) {
        this.progress.achievements.push(a.id);
        this.emit('achievement', a);
        this.grantPoint('achievement');
        this.emit('progress');
      }
    }
  }

  // ---------------------------------------------------------------- player commands
  get weapon() { return this.weapons[this.player.weapon]; }

  selectWeapon(i) {
    const w = this.weapons[i], p = this.player;
    if (!this.playing || !w || !w.unlocked || i === p.weapon) return;
    p.weapon = i;
    p.reloadT = 0;
    w.fireT = Math.max(w.fireT, 0.12);
    this.emit('switch', { w, i });
    if (this.random() < 0.35) this.say(p, this.pick(SAY.weapon));
  }

  cycleWeapon(dir) {
    const n = this.weapons.length;
    for (let k = 1; k < n; k++) {
      const i = (this.player.weapon + dir * k + n * k) % n;
      if (this.weapons[i].unlocked) return this.selectWeapon(i);
    }
  }

  cycleTurret() {
    if (!this.playing) return;
    this.player.turretType = (this.player.turretType + 1) % TURRETS.length;
    const t = TURRETS[this.player.turretType];
    this.emit('turretType', { t });
    this.msg(`${t.name} turret selected, costs ${t.cost}`, 'build');
  }

  dash() { this.player.dashBuffer = 0.15; }

  reload() {
    const p = this.player, w = this.weapon;
    if (!this.playing || p.reloadT > 0 || w.mag >= w.magSize || w.reserve <= 0) return;
    p.reloadDur = p.reloadT = w.reload * this.reloadMul;
    this.emit('reload', { w, dur: p.reloadDur });
    if (this.random() < 0.4) this.say(p, this.pick(SAY.reload), { life: 1.4 });
  }

  denied(text) { this.msg(text, 'denied'); this.emit('denied'); return false; }

  crowded(list, x, y, gap) { return list.some((o) => Math.hypot(o.x - x, o.y - y) < gap); }

  placeTurret() {
    if (!this.playing) return false;
    const p = this.player, t = TURRETS[p.turretType];
    if (p.turrets < t.cost) return this.denied(`${t.name} turret needs ${t.cost}, you have ${p.turrets}`);
    if (this.turrets.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 40)) return this.denied('Too close to another turret');
    if (this.turrets.length >= 24 || this.turrets.filter((o) => Math.abs(o.x - p.x) < 1100).length >= MAX_TURRETS) return this.denied(`Turret network is full (${MAX_TURRETS} active)`);
    p.turrets -= t.cost;
    this.turrets.push({
      id: this.nextId++, kind: 'turret', type: p.turretType, x: p.x, y: p.y, r: 20, angle: p.angle, fireT: 0.4,
      fireDelay: t.fireDelay, range: t.range, damage: t.damage, speed: t.speed, color: t.color,
      hp: t.health, maxHp: t.health, recoil: 0, born: this.time, hurtT: 0,
    });
    this.emit('place', { kind: 'turret', x: p.x, y: p.y, color: t.color });
    this.say(p, this.pick(SAY.turret));
    return true;
  }

  placeBarricade() {
    if (!this.playing) return false;
    const p = this.player;
    if (p.barricades <= 0) return this.denied('No barricades left');
    const x = p.x + Math.cos(p.angle) * 42, y = clamp(p.y + Math.sin(p.angle) * 42, 20, H - 20);
    if (this.crowded(this.barricades, x, y, 26)) return this.denied('Too close to another barricade');
    p.barricades--;
    this.barricades.push({
      id: this.nextId++, kind: 'barricade', x, y, r: 50, width: 100, height: 25,
      angle: p.angle + Math.PI / 2, hp: 300, maxHp: 300, born: this.time, hurtT: 0,
    });
    this.emit('place', { kind: 'barricade', x, y, color: '#d99a5b' });
    this.say(p, this.pick(SAY.barricade));
    return true;
  }

  placeVines() {
    if (!this.playing) return false;
    const p = this.player;
    if (p.vines <= 0) return this.denied('No vines left');
    if (this.crowded(this.vines, p.x, p.y, 34)) return this.denied('Too close to other vines');
    p.vines--;
    this.vines.push({ id: this.nextId++, kind: 'vines', x: p.x, y: p.y, r: 25, damage: 15, hp: 150, maxHp: 150, lastHit: -9, born: this.time, hurtT: 0, seed: this.random() });
    this.emit('place', { kind: 'vines', x: p.x, y: p.y, color: '#8be04e' });
    this.say(p, this.pick(SAY.vines));
    return true;
  }

  placeMine() {
    if (!this.playing) return false;
    const p = this.player;
    if (p.mines <= 0) return this.denied('No mines left');
    if (this.crowded(this.mines, p.x, p.y, 24)) return this.denied('Too close to another mine');
    p.mines--;
    this.mines.push({ id: this.nextId++, kind: 'mine', x: p.x, y: p.y, r: 20, damage: 80, radius: 120, trigger: 30, born: this.time });
    this.emit('place', { kind: 'mine', x: p.x, y: p.y, color: '#ffa53d' });
    this.say(p, this.pick(SAY.mine));
    return true;
  }

  placePlatform() {
    if (!this.playing) return false;
    const p = this.player;
    if (p.platformCD > 0) return this.denied(`Healing platform ready in ${Math.ceil(p.platformCD)}s`);
    p.platformCD = 30;
    this.platforms.push({ id: this.nextId++, kind: 'platform', x: p.x, y: p.y, r: 60, rate: 8, duration: 45, t: 0, born: this.time });
    this.emit('place', { kind: 'platform', x: p.x, y: p.y, color: '#4dffb0' });
    this.say(p, this.pick(SAY.platform));
    return true;
  }

  special() {
    if (!this.playing) return false;
    const p = this.player;
    if (p.specialCD > 0) return this.denied(`Special ready in ${Math.ceil(p.specialCD)}s`);
    p.specialCD = 15;
    const kind = this.pick(['timeSlow', 'explosion', 'heal', 'turretBoost']);
    if (kind === 'timeSlow') {
      this.slowT = 6;
      for (const e of this.enemies) e.stun = Math.max(e.stun, e.bossType ? 0.6 : 2);
      this.msg('Time Slow activated!', 'special');
    } else if (kind === 'explosion') {
      this.explosion(p.x, p.y, 200, 100, '#ffaa00', 0.8, true);
      this.msg('Mega Explosion!', 'special');
    } else if (kind === 'heal') {
      p.hp = p.hpMax;
      for (const a of this.allies) a.hp = a.maxHp;
      this.msg('Full Heal!', 'special');
    } else {
      this.boostT = 12;
      this.msg('Turret Boost!', 'special');
    }
    this.emit('special', { kind, x: p.x, y: p.y });
    this.say(p, this.pick(SAY.special), { life: 2.5 });
    return true;
  }

  // ---------------------------------------------------------------- spawning
  get waveDirection() { return Math.floor((this.wave - 1) / 3) % 4; }

  // First wave of a run keeps the original's 20 calm seconds; after that the pauses are shorter,
  // because the walk between zones is a breather of its own.
  get prep() { return this.plain || this.wave === 1 ? PREP_TIME : this.fight?.done ? 8 : 6; }
  get waveEnd() { return this.prep + 18 + this.wave * 2.6; }

  makeEnemy(type, x, y, stats) {
    const e = {
      id: this.nextId++, type, x, y, vx: 0, vy: 0, kx: 0, ky: 0, angle: Math.atan2(this.player.y - y, this.player.x - x),
      cd: 0, stun: 0, slowT: 0, burnT: 0, burnDps: 0, iceT: 0, wob: this.rand(0, TAU), special: this.rand(0, 1.2),
      move: 0, moveT: 0, side: this.random() < 0.5 ? -1 : 1, walk: this.rand(0, TAU), atk: 0, flash: 0, wind: 0, lunge: 0,
      born: this.time, dead: false, ...stats,
    };
    e.hpMax = e.hp;
    this.enemies.push(e);
    this.emit('spawn', { e });
    return e;
  }

  // Numbers for one of the rank and file, scaled to the current wave.
  recruit(type, x, y) {
    const w = this.wave, R = (a, b) => this.rand(a, b), z = R(0, 12);
    const st = {
      zombie: { r: R(14, 19), speed: R(42, 56) + w * 0.3, hp: 50 + w * 8 + z, dmg: 12 + w * 2 },
      brute: { r: R(18, 22), speed: R(40, 55) + w * 0.3, hp: 120 + w * 12, dmg: 20 + w * 3 },
      spitter: { r: R(12, 15), speed: R(32, 42), hp: 40 + w * 6, dmg: 8 + w },
      charger: { r: R(14, 18), speed: R(80, 100), hp: 50 + w * 8 + z, dmg: 12 + w * 2 },
      bloater: { r: R(20, 23), speed: R(40, 48) + w * 0.4, hp: 70 + w * 9, dmg: 8 + w },
      warden: { r: 19, speed: 44 + w * 0.4, hp: 90 + w * 11, dmg: 18 + w * 2.4, shield: 110 + w * 14, shieldMax: 110 + w * 14 },
      harrier: { r: 14, speed: 120, hp: 42 + w * 5, dmg: 6 + w * 0.8, fly: true },
      lancer: { r: 15, speed: 46, hp: 56 + w * 6, dmg: 20 + w * 1.6, aim: 0 },
      howler: { r: 17, speed: 48, hp: 80 + w * 9, dmg: 10 + w },
      minion: { r: 12, speed: 74, hp: 26 + w * 2, dmg: 8 + w * 0.6 },
    }[type];
    return this.makeEnemy(type, x, y, st);
  }
  spawnEnemy(type) { const [x, y] = this.landing(this.sec); return this.recruit(type || this.pick(['zombie', 'brute', 'spitter', 'charger']), x, y); }

  spawnMinion(boss, type, n) {
    if (this.enemies.length > 80) return;
    for (let i = 0; i < n; i++) {
      const a = this.rand(0, TAU), d = boss.r + this.rand(15, 60);
      const x = boss.x + Math.cos(a) * d, y = clamp(boss.y + Math.sin(a) * d, 10, H - 10);
      if (type === 'undead') this.makeEnemy('undead', x, y, { r: 14, speed: 55, hp: 55 + this.wave * 3, dmg: 14 });
      else this.makeEnemy('minion', x, y, { r: 12, speed: 70, hp: 40, dmg: 10 });
    }
  }

  spawnBoss(kind) { // bosses come down hardest of all
    const [x, y] = this.landing(this.fight || this.sec, { min: 330, max: 460, pad: 70, dir: this.waveDirection });
    return this.drop('boss', x, y, { boss: kind }, 'foe');
  }

  // Bosses at 5, 10 and 15 as in the original, then every fifth wave, eventually in pairs.
  bossesForWave(w) {
    if (w === 5) return ['boss'];
    if (w === 10) return ['necromancer'];
    if (w === 15) return ['titan'];
    if (w > 15 && w % 5 === 0) {
      const order = ['boss', 'necromancer', 'titan'];
      const i = (w / 5 - 1) % 3;
      return w >= 25 ? order : [order[i], order[(i + 1) % 3]];
    }
    return [];
  }

  makeAlly(type, x, y, name) {
    const def = COMPANIONS[type];
    const hp = type === 'dolphin' ? 200 : type === 'bear' ? 120 : 80;
    const a = {
      id: this.nextId++, isAlly: true, type, name: name || def.name, def, x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: 16,
      speed: this.rand(80, 100), hp, maxHp: hp, fireT: this.rand(0, 0.4), fireDelay: 0.4, damage: 15, angle: 0,
      personality: def.personality, healCD: 0, reviveCD: 0, distressT: 0, orbit: this.rand(0, TAU), walk: 0, atk: 0, flash: 0,
      born: this.time, dead: false, mode: 'idle',
    };
    this.allies.push(a);
    return a;
  }

  spawnAlly(type, x, y) {
    if (this.allies.length >= MAX_ALLIES) return null;
    const have = this.allies.map((a) => a.type);
    const free = Object.keys(COMPANIONS).filter((t) => !have.includes(t));
    const kind = type || this.pick(free);
    if (!kind) return null;
    const ang = this.rand(0, TAU), d = this.rand(80, 150), p = this.player;
    const a = this.makeAlly(kind, x ?? p.x + Math.cos(ang) * d, y ?? clamp(p.y + Math.sin(ang) * d, 50, H - 50));
    this.emit('allyArrive', { a });
    this.say(a, this.pick(a.def.arrival), { life: 3 });
    this.msg(`${a.name} joined the fight!`, 'ally');
    return a;
  }

  // ---------------------------------------------------------------- pickups
  lockedWeapons() { return this.weapons.map((w, i) => i).filter((i) => !this.weapons[i].unlocked && !this.pickups.some((p) => p.weapon === i)); }

  addPickup(type, x, y, extra = {}) {
    const a = this.rand(0, TAU);
    this.pickups.push({
      id: this.nextId++, type, x, y: clamp(y, 15, H - 15), air: 0, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60,
      t: 0, spin: this.rand(0, TAU), color: PICKUP_COLORS[type], ...extra,
    });
    if (this.pickups.length > MAX_PICKUPS) {
      const i = this.pickups.findIndex((p) => p.type !== 'weapon');
      if (i >= 0) this.pickups.splice(i, 1);
    }
  }

  // Weapons arrive roughly in arsenal order, with a little variety.
  dropWeapon(x, y) {
    const locked = this.lockedWeapons();
    if (!locked.length) { this.addPickup('ammo', x, y); return; }
    const i = locked[Math.floor(this.random() * Math.min(2, locked.length))];
    this.addPickup('weapon', x, y, { weapon: i, color: WEAPONS[i].color });
  }

  // Kills call in small packs. Fewer than before and worth more, so the ground stays clear.
  dropPickup(x, y) {
    if (this.random() > 0.4) return;
    const n = this.pickups.length; this.rollPickup(x, y);
    if (this.pickups.length > n) { const k = this.pickups[this.pickups.length - 1]; k.air = 1.15; k.vx *= 0.3; k.vy *= 0.3; }
  }
  rollPickup(x, y) {
    const usable = this.weapons.filter((w) => w.unlocked);
    const low = usable.every((w) => w.mag + w.reserve < w.magSize * 3);
    let roll = this.random();
    if (low && this.random() < 0.45) roll = 0;
    if (roll < 0.15) this.addPickup('ammo', x, y);
    else if (roll < 0.6) this.addPickup('med', x, y);
    else if (roll < 0.83) this.addPickup('stam', x, y);
    else if (roll < 0.87) this.addPickup('turret', x, y);
    else if (roll < 0.92) this.addPickup('barricade', x, y);
    else if (roll < 0.95) this.addPickup('spike', x, y);
    else if (roll < 0.98) this.addPickup('mine', x, y);
    else if (roll < 0.99) this.addPickup('healingPlatform', x, y);
    else this.dropWeapon(x, y);
  }

  collect(k) {
    const p = this.player;
    switch (k.type) {
      case 'med': p.hp = Math.min(p.hpMax, p.hp + 34); break;
      case 'stam': p.stam = Math.min(p.stamMax, p.stam + 60); break;
      case 'ammo': {
        // Smart distribution: weapons that are running dry get topped up first.
        const own = this.weapons.filter((w) => w.unlocked);
        const low = own.filter((w) => w.reserve < w.magSize);
        for (const w of low.length ? low : own) w.reserve += Math.ceil(w.magSize * (low.length ? 2.4 : 1.2));
        break;
      }
      case 'turret': p.turrets++; break;
      case 'barricade': p.barricades++; break;
      case 'spike': p.vines++; break;
      case 'mine': p.mines++; break;
      case 'healingPlatform': p.platformCD = 0; this.msg('Healing platform ready', 'build'); break;
      case 'weapon': {
        const w = this.weapons[k.weapon];
        const fresh = !w.unlocked;
        w.unlocked = true;
        if (fresh) this.emit('unlock', { w, i: k.weapon });
        else w.reserve += w.magSize;
        this.selectWeapon(k.weapon);
        break;
      }
    }
    this.emit('pickup', { type: k.type, x: k.x, y: k.y, color: k.color });
  }

  // ---------------------------------------------------------------- combat
  damagePlayer(n, srcAng = null, opts = {}) {
    const p = this.player;
    if (p.inv > 0 || this.over) return false;
    p.hp -= n;
    p.inv = 0.25;
    p.hurtT = 0.3;
    if (srcAng !== null) { p.kx += Math.cos(srcAng) * (opts.knock || 120) * 2; p.ky += Math.sin(srcAng) * (opts.knock || 120) * 2; }
    this.emit('hurt', { dmg: n, x: p.x, y: p.y, ang: srcAng });
    return true;
  }

  hurtAlly(a, n) {
    if (a.dead) return;
    a.hp -= n;
    a.flash = 1;
    if (a.hp <= 0) return this.killAlly(a);
    if (this.time - a.distressT > 3) {
      a.distressT = this.time;
      this.say(a, `*${this.pick(a.def.distress)}* ${this.pick(SAY.distress)}`, { life: 2.5, color: '#ff7a6a' });
      this.msg(`${a.name} is under attack!`, 'warn');
      this.emit('allyHurt', { a });
    }
  }

  killAlly(a) {
    a.dead = true;
    a.hp = 0;
    this.emit('allyDown', { a });
    this.msg(this.pick(SAY.allyDown).replace('{n}', a.name), 'death');
    this.say({ x: a.x, y: a.y }, this.pick(SAY.dying), { life: 4, color: '#ff5a48', scale: 1.25 });
    this.graves.push({ id: this.nextId++, x: a.x, y: a.y, name: a.name, type: a.type, color: a.def.color, t: this.time });
    for (const s of this.allies) {
      if (s === a || s.dead) continue;
      this.say(s, this.pick(s.def.mourn).replace('{n}', a.name), { life: 4 });
    }
  }

  hitEnemy(e, dmg, { ang = 0, knock = 0, burn = 0, burnTime = 0, fromPlayer = false, crit = false, quiet = false, color = null } = {}) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = quiet ? Math.max(e.flash, 0.25) : 1;
    if (!e.bossType) {
      if (!quiet) e.stun = Math.max(e.stun, 0.1);
      const f = (knock / (e.type === 'brute' || e.type === 'warden' ? 32 : 18)) * 10;
      e.kx += Math.cos(ang) * f;
      e.ky += Math.sin(ang) * f;
    }
    if (burn > 0) { e.burnT = burnTime * (this.weather === 'rain' || this.weather === 'storm' ? 0.65 : 1); e.burnDps = burn; }
    if (!quiet) this.emit('hit', { e, dmg, x: e.x, y: e.y, ang, crit, color });
    if (e.bossType && e.hp > 0 && dmg > 10 && this.time - e.hurtSayT > 5 && this.random() < 0.3) {
      e.hurtSayT = this.time;
      this.say(e, this.pick(BOSSES[e.bossType].hurt), { life: 2, color: '#ff5a48', scale: 1.15 });
    }
    if (e.hp <= 0) this.killEnemy(e, ang, dmg, fromPlayer);
  }

  killEnemy(e, ang, dmg, fromPlayer) {
    e.dead = true;
    if (fromPlayer) {
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, Math.floor(this.combo));
      const mark = Math.floor(this.combo / 10);
      if (mark > this.comboMark) { this.comboMark = mark; this.emit('streak', { n: mark * 10, x: e.x, y: e.y }); }
      if (this.combo >= 100 && this.powerT <= 0) {
        this.powerT = 12;
        this.combo -= 50; // so the next activation has to be earned again
        this.comboMark = Math.floor(this.combo / 10);
        this.msg('Legendary power mode', 'power');
        this.emit('power', { on: true });
      }
    }
    const mult = fromPlayer ? 1 + this.combo * 0.2 : 1;
    this.score += Math.round((10 + Math.round(e.hpMax / 6)) * mult);
    this.kills++;
    this.emit('kill', { e, ang, dmg, fromPlayer });
    if (e.type === 'bloater') this.fuses.push({ x: e.x, y: e.y, t: 0.12, r: 105, foe: 95 + this.wave * 6, you: 16 + this.wave, color: '#b8c83a', gas: true });
    if (e.bossType) {
      this.say({ x: e.x, y: e.y }, this.pick(BOSSES[e.bossType].death), { life: 3, color: '#ff5a48', scale: 1.25 });
      this.emit('bossDown', { e });
      this.drop('weapon', e.x, e.y);
      this.supplyNear(['turret', 'turret', 'med', 'ammo'], 110);
      this.grantPoint('boss');
    } else if (e.type === 'minion' || e.type === 'undead') {
      if (this.random() < 0.4) this.dropPickup(e.x, e.y);
    } else this.dropPickup(e.x, e.y);
  }

  explosion(x, y, radius, dmg, color, falloff = 0.6, fromPlayer = false, gas = false) {
    this.emit('explosion', { x, y, r: radius, color, gas });
    for (const s of this.level.sections) if (s.barrels.length && x > s.x0 - radius && x < s.x1 + radius) for (const b of s.barrels) if (b.hp > 0 && Math.hypot(b.x - x, b.y - y) < radius) this.hurtBarrel(b, 99);
    for (const e of this.enemies.slice()) {
      if (e.dead) continue;
      const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy);
      if (d > radius + e.r) continue;
      const s = 1 - Math.min(1, d / (radius + e.r)) ** (falloff || 0.6);
      if (e.shield > 0) { e.shield -= dmg * s; if (e.shield <= 0) this.breakShield(e); }
      this.hitEnemy(e, Math.max(1, Math.round(dmg * s)), { ang: Math.atan2(dy, dx), knock: 1100 * s, fromPlayer });
      if (!e.bossType) e.stun = Math.max(e.stun, 0.3);
    }
  }

  fire(w) {
    const p = this.player;
    if (w.mag <= 0) { this.reload(); return; }
    const power = this.powerT > 0;
    w.fireT = w.fireDelay * (power ? 0.5 : 1);
    w.mag--;
    p.recoil = 1;
    const ang = p.angle;
    const mx = p.x + Math.cos(ang) * 26, my = p.y + Math.sin(ang) * 26;
    let dmg = w.damage * this.damageMul * (power ? 1.5 : 1);
    if (w.grenade) {
      const d = clamp(Math.hypot(this.input.aimX - p.x, this.input.aimY - p.y), 80, 360);
      this.bullets.push({
        id: this.nextId++, x: mx, y: my, px: mx, py: my, sx: mx, sy: my, tx: p.x + Math.cos(ang) * d, ty: p.y + Math.sin(ang) * d,
        vx: Math.cos(ang) * w.speed, vy: Math.sin(ang) * w.speed, life: 0, maxLife: Math.max(0.2, (d - 26) / w.speed), width: w.width,
        color: w.color, damage: dmg, splash: w.splash, splashFall: w.splashFall, grenade: true, from: 'player', z: 0,
      });
    } else {
      const pellets = power ? Math.max(w.pellets, 2) : w.pellets;
      for (let i = 0; i < pellets; i++) {
        const spread = w.spread + (pellets > w.pellets ? 0.04 : 0);
        const a = ang + this.rand(-spread, spread);
        const s = w.speed * (pellets > 1 ? this.rand(0.92, 1) : 1);
        this.addBullet(mx, my, a, s, {
          width: w.width, color: w.color, tracer: w.tracer, maxLife: w.flamethrower ? 0.95 : 1.2, damage: dmg, pierce: w.pierce,
          knock: w.knock, flame: !!w.flamethrower, burn: w.burnDamage || 0, burnTime: w.burnDuration || 0, from: 'player', weapon: w.id,
        });
      }
    }
    p.kx -= Math.cos(ang) * (70 + w.knock * 0.3) * 0.12;
    p.ky -= Math.sin(ang) * (70 + w.knock * 0.3) * 0.12;
    this.emit('fire', { x: mx, y: my, ang, w });
  }

  addBullet(x, y, ang, speed, o) {
    this.bullets.push({ id: this.nextId++, x, y, px: x, py: y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, ang, life: 0, pierce: 0, tracer: 25, seed: this.random(), hits: null, ...o });
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    if (!this.playing) { this.time += dt; return; }
    this.time += dt;
    this.runTime += dt;
    this.updateWeather(dt);
    this.updatePlayer(dt);
    const edt = this.slowT > 0 ? dt * 0.5 : dt;
    for (const e of this.enemies.slice()) if (!e.dead) this.updateEnemy(e, edt, dt);
    this.separate(this.enemies, dt);
    for (const t of this.turrets) this.updateTurret(t, dt);
    for (const a of this.allies.slice()) if (!a.dead) this.updateAlly(a, dt);
    this.separate(this.allies, dt);
    this.updateBullets(dt);
    this.updateStructures(dt);
    this.updateHazards(dt);
    this.updatePickups(dt);
    this.updateDrops(dt);
    this.updateFront(dt);
    this.updateWave(dt);

    this.enemies = this.enemies.filter((e) => !e.dead);
    this.allies = this.allies.filter((a) => !a.dead);
    this.bullets = this.bullets.filter((b) => !b.dead);
    this.pickups = this.pickups.filter((k) => !k.dead);

    if (this.combo > 0) {
      this.combo = Math.max(0, this.combo - dt * 1.2);
      if (this.combo === 0) this.comboMark = 0;
    }
    if (this.powerT > 0 && (this.powerT -= dt) <= 0) { this.msg('Power mode ended', 'info'); this.emit('power', { on: false }); }
    if (this.slowT > 0 && (this.slowT -= dt) <= 0) this.emit('slowEnd');
    this.boostT = Math.max(0, this.boostT - dt);
    this.checkAchievements();
    if (this.player.hp <= 0 && !this.over) {
      this.over = true;
      this.playing = false;
      this.player.hp = 0;
      this.emit('gameover', { wave: this.wave, score: this.score, kills: this.kills, maxCombo: this.maxCombo, time: this.runTime, held: this.held });
    }
  }

  updateWeather(dt) {
    this.weatherT += dt;
    if (this.weatherT > this.weatherNext) {
      this.weatherT = 0;
      this.weatherNext = this.rand(30, 60);
      const next = this.pick(['clear', 'rain', 'storm', 'fog'].filter((w) => w !== this.weather));
      this.weather = next;
      this.emit('weather', { weather: next });
      this.msg({ rain: 'Rain begins to fall...', storm: 'A storm approaches!', fog: 'Fog rolls in...', clear: 'Weather clears up!' }[next], 'weather');
    }
    if (this.weather === 'storm' && (this.lightningT -= dt) <= 0) {
      this.lightningT = this.rand(4, 9);
      // Some strikes hit the field, drawn to whatever is standing in it.
      if (this.enemies.length && this.random() < 0.5) {
        const e = this.pick(this.enemies);
        const x = e.x + this.rand(-20, 20), y = e.y + this.rand(-20, 20);
        this.emit('lightning', { x, y, strike: true });
        for (const o of this.enemies) {
          const d = Math.hypot(o.x - x, o.y - y);
          if (d < 70 + o.r) this.hitEnemy(o, 60, { ang: Math.atan2(o.y - y, o.x - x), knock: 200, color: '#cfe6ff' });
        }
      } else this.emit('lightning', { x: this.player.x + this.rand(-700, 700), y: -200, strike: false });
    }
  }

  updatePlayer(dt) {
    const p = this.player, inp = this.input;
    let ax = inp.mx, ay = inp.my;
    const len = Math.hypot(ax, ay);
    if (len > 1) { ax /= len; ay /= len; }
    const moving = len > 0.1;
    p.sprinting = inp.sprint && moving && p.stam > 0.4;
    const speed = p.speed * (p.sprinting ? 1.45 : 1) * p.slow;
    const k = damp(12, dt);
    p.vx = lerp(p.vx, ax * speed, k);
    p.vy = lerp(p.vy, ay * speed, k);
    p.stam = clamp(p.stam + (p.sprinting ? -35 : 22) * dt, 0, p.stamMax);
    // Running fully dry forces a short breather instead of sputtering.
    if (p.sprinting && p.stam <= 0.4) p.stam = 0;

    p.angle = Math.atan2(inp.aimY - p.y, inp.aimX - p.x);

    p.dashCD = Math.max(0, p.dashCD - dt);
    p.dashBuffer = Math.max(0, p.dashBuffer - dt);
    if (p.dashBuffer > 0 && p.dashCD <= 0 && p.stam >= 18) {
      p.dashBuffer = 0;
      p.stam -= 18;
      p.dashCD = 0.7;
      p.dashT = 0.16;
      p.inv = Math.max(p.inv, 0.28);
      p.dashAng = moving ? Math.atan2(ay, ax) : p.angle;
      for (const e of this.enemies) {
        if (e.bossType) continue;
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
        if (d < 60) { const a = Math.atan2(dy, dx); e.kx += Math.cos(a) * 330 * (1 - d / 60); e.ky += Math.sin(a) * 330 * (1 - d / 60); }
      }
      this.emit('dash', { x: p.x, y: p.y, ang: p.dashAng });
      if (this.random() < 0.3) this.say(p, this.pick(SAY.dash), { life: 1.2 });
    }
    let dvx = 0, dvy = 0;
    if (p.dashT > 0) {
      p.dashT -= dt;
      dvx = Math.cos(p.dashAng) * 720;
      dvy = Math.sin(p.dashAng) * 720;
    }
    const kd = Math.exp(-10 * dt);
    p.kx *= kd; p.ky *= kd;
    const ox = p.x, oy = p.y;
    p.x += (p.vx + p.kx + dvx) * dt;
    p.y = clamp(p.y + (p.vy + p.ky + dvy) * dt, p.r, H - p.r);
    this.level.push(p); this.level.push(p); p.y = clamp(p.y, p.r, H - p.r);
    p.walk += Math.hypot(p.x - ox, p.y - oy) * 0.055;
    p.inv = Math.max(0, p.inv - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.recoil *= Math.exp(-14 * dt);
    p.specialCD = Math.max(0, p.specialCD - dt);
    if (p.platformCD > 0 && (p.platformCD = Math.max(0, p.platformCD - dt)) === 0) this.msg('Healing platform ready', 'build');

    const w = this.weapon;
    for (const o of this.weapons) o.fireT = Math.max(0, o.fireT - dt);
    if (p.reloadT > 0) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) {
        p.reloadT = 0;
        const take = Math.min(w.magSize - w.mag, w.reserve);
        w.mag += take;
        w.reserve -= take;
        this.emit('reloaded', { w });
      }
    } else {
      if (inp.fire && w.fireT <= 0 && w.mag > 0) this.fire(w);
      if (w.mag <= 0) {
        if (w.reserve > 0) this.reload();
        else if (inp.fire && w.fireT <= 0) {
          w.fireT = 0.4;
          const alt = this.weapons.findIndex((o) => o.unlocked && o.mag + o.reserve > 0);
          if (alt >= 0) this.selectWeapon(alt);
          else this.emit('empty');
        }
      }
    }
    // Never leave the player with nothing to shoot.
    if (this.weapons.every((o) => !o.unlocked || o.mag + o.reserve <= 0)) {
      this.supplyT += dt;
      if (this.supplyT > 3 && !this.pickups.some((k) => k.type === 'ammo')) {
        this.supplyT = 0;
        const a = this.rand(0, TAU);
        this.addPickup('ammo', p.x + Math.cos(a) * 90, p.y + Math.sin(a) * 90, { supply: true, air: 1.15 });
        this.msg('Emergency ammo coming down', 'ammo');
      }
    } else this.supplyT = 0;
  }

  updateEnemy(e, dt, rdt) {
    const p = this.player;
    e.wob += dt * 3;
    e.stun = Math.max(0, e.stun - dt);
    e.slowT = Math.max(0, e.slowT - dt);
    e.iceT = Math.max(0, e.iceT - dt);
    e.cd -= dt;
    e.special += dt;
    e.atk = Math.max(0, e.atk - dt * 3);
    e.flash = Math.max(0, e.flash - rdt * 7);
    if (e.burnT > 0) {
      e.burnT -= dt;
      e.hp -= e.burnDps * dt;
      if (e.hp <= 0) { this.killEnemy(e, e.angle + Math.PI, 0, true); return; }
    }
    let goal = p, field = e.bossType ? this.walkBig : this.walk;
    if (e.raid !== undefined) { const b = this.beacons.find((q) => q.sec === e.raid); if (b && Math.hypot(p.x - e.x, p.y - e.y) > 260) { goal = b; field = this.home; } }
    if (e.rageT > 0) e.rageT -= dt;
    else if (e.type === 'brute') { // brutes go for the guns first
      let bd = Math.min(280, Math.hypot(p.x - e.x, p.y - e.y));
      for (const t of this.turrets) { const d = Math.hypot(t.x - e.x, t.y - e.y); if (t.hp > 0 && d < bd) { bd = d; goal = t; } }
    }
    const dx = goal.x - e.x, dy = goal.y - e.y, dist = Math.hypot(dx, dy) || 1;
    let nx = dx / dist, ny = dy / dist;
    // Straight at it when the way is clear, otherwise around whatever is in between.
    if (!e.fly && !this.plain) {
      if ((e.seeT = (e.seeT || 0) - dt) <= 0) { e.seeT = this.rand(0.2, 0.35); e.see = this.level.walkable(e.x, e.y, goal.x, goal.y, Math.min(e.r, 20)); }
      if (!e.see) { const w = field.dir(e.x, e.y); if (w) { nx = w[0]; ny = w[1]; } }
    } else e.see = true;
    let speed = e.speed * (1 + (this.wave - 1) * 0.008) * 1.3 * (e.rageT > 0 ? 1.4 : 1);
    if (e.slowT > 0) speed *= 0.5;
    if (e.iceT > 0) speed *= 0.5;
    let wx = 0, wy = 0, turn = 6, face = Math.atan2(dy, dx);

    if (e.stun <= 0) {
      wx = nx * speed; wy = ny * speed;
      if (e.bossType) [wx, wy, turn] = this.bossBrain(e, dt, dist, nx, ny, speed);
      else if (e.type === 'charger') {
        if (e.lunge > 0) {
          e.lunge -= dt;
          wx = Math.cos(e.lungeAng) * speed * 3; wy = Math.sin(e.lungeAng) * speed * 3;
          face = e.lungeAng; turn = 30;
        } else if (e.wind > 0) {
          e.wind -= dt;
          wx = -nx * speed * 0.25; wy = -ny * speed * 0.25;
          if (e.wind <= 0) { e.lunge = 0.45; e.lungeAng = Math.atan2(dy, dx); this.emit('lunge', { e }); }
        } else if (e.special > 2 && dist < 150 && e.see) { e.special = 0; e.wind = 0.35; }
        else this.wander(e, dt, nx, ny, speed, (x, y) => { wx = x; wy = y; });
      } else if (NEW[e.type] && goal === p) [wx, wy, turn, face] = this[NEW[e.type]](e, dt, dist, nx, ny, speed, face);
      else if (e.type === 'spitter' && dist < 230 && e.see) {
        if (e.special > 1.5) {
          e.special = 0;
          e.atk = 1;
          const a = Math.atan2(dy, dx);
          this.addBullet(e.x + Math.cos(a) * 15, e.y + Math.sin(a) * 15, a, 300, { width: 5, color: '#d6ff4a', tracer: 14, maxLife: 1.5, damage: e.dmg * 0.8, from: 'enemy', acid: true });
          this.emit('spit', { x: e.x, y: e.y, ang: a });
        }
        // Holds its distance and circles rather than walking into the guns.
        const want = dist < 130 ? -0.8 : dist > 170 ? 0.6 : 0;
        wx = (nx * want - ny * e.side * 0.8) * speed; wy = (ny * want + nx * e.side * 0.8) * speed;
      } else if (!e.press && dist < 260 && e.see) { // wait for an opening
        const want = dist < 150 ? -0.7 : dist > 205 ? 0.55 : 0; wx = (nx * want - ny * e.side * 0.6) * speed; wy = (ny * want + nx * e.side * 0.6) * speed;
      } else this.wander(e, dt, nx, ny, speed, (x, y) => { wx = x; wy = y; });
    }
    const k = damp(turn, dt);
    e.vx = lerp(e.vx, wx, k); e.vy = lerp(e.vy, wy, k);
    const kd = Math.exp(-10 * dt);
    e.kx *= kd; e.ky *= kd;
    const ox = e.x, oy = e.y;
    e.x += (e.vx + e.kx) * dt;
    e.y += (e.vy + e.ky) * dt;
    e.angle += angleDiff(e.angle, face) * damp(e.shield > 0 ? 2.6 : 8, dt);

    if (!e.fly) { if (!e.bossType || this.walkBig.reach(e.x, e.y)) this.level.push(e, e.bossType ? e.r * 0.6 : e.r * 0.85); this.enemyVsStructures(e, dt); if (e.dead) return; }
    e.y = clamp(e.y, e.r * 0.6, H - e.r * 0.6);
    e.walk += Math.hypot(e.x - ox, e.y - oy) * (1.1 / e.r);

    if (e.cd <= 0 && e.stun <= 0 && !e.fly) {
      if (Math.hypot(p.x - e.x, p.y - e.y) < e.r + p.r + 4) {
        e.cd = 0.6; e.atk = 1;
        this.damagePlayer(Math.round(e.dmg), Math.atan2(p.y - e.y, p.x - e.x), { knock: e.bossType ? 260 : 120 });
        this.emit('melee', { e });
      } else {
        const a = this.allies.find((o) => !o.dead && Math.hypot(o.x - e.x, o.y - e.y) < e.r + o.r + 3);
        if (a) { e.cd = 0.6; e.atk = 1; this.hurtAlly(a, Math.round(e.dmg * 0.7)); this.emit('melee', { e }); }
      }
    }
  }

  // The original's six approach patterns, each held for a moment so movement reads as intent instead of jitter.
  wander(e, dt, nx, ny, speed, set) {
    e.moveT -= dt;
    if (e.moveT <= 0) { e.move = Math.floor(this.random() * 6); e.moveT = this.rand(0.7, 1.8); if (this.random() < 0.5) e.side *= -1; }
    const s = e.side;
    let fx = 1, sx = 0;
    if (e.move === 1) { fx = 0.7; sx = 0.7 * s; }
    else if (e.move === 2) { fx = 0.85; sx = 0.6 * s; }
    else if (e.move === 3) { fx = 0.85; sx = 0.7 * Math.sign(Math.sin(e.wob * 1.2)); }
    else if (e.move === 4) { fx = 0.8 + 0.4 * Math.cos(e.wob); sx = 0.6 * Math.sin(e.wob); }
    else if (e.move === 5) { sx = Math.sin(e.wob) * (e.type === 'brute' ? 0.3 : 0.55); }
    set((nx * fx - ny * sx) * speed, (ny * fx + nx * sx) * speed);
  }

  bossBrain(e, dt, dist, nx, ny, speed) {
    e.phaseT += dt;
    if (e.bossType === 'boss') {
      e.regenT += dt;
      if (e.regenT > 3) { e.regenT = 0; e.hp = Math.min(e.hpMax, e.hp + 5); }
      if (e.phaseT > 4) {
        e.phaseT = 0;
        e.phase = (e.phase + 1) % 4;
        if (e.phase === 0) { this.spawnMinion(e, 'minion', 4); this.msg('Boss summons reinforcements!', 'warn'); }
        if (e.phase === 1) { e.speed = 90; e.dmg = 60; this.msg('Boss enters RAGE MODE!', 'warn'); }
        if (e.phase === 2) { e.speed = 120; e.dmg = 80; this.msg('Boss charges forward!', 'warn'); }
        if (e.phase === 3) { e.speed = 50; e.dmg = 50; }
        this.emit('bossPhase', { e, phase: e.phase });
      }
      return [nx * speed * 0.8, ny * speed * 0.8, e.phase === 2 ? 2.2 : 5];
    }
    if (e.bossType === 'necromancer') {
      const undead = this.enemies.reduce((n, o) => n + (o.type === 'undead' && !o.dead ? 1 : 0), 0);
      // The dead feed it only for so long; once the wave has run its course it can be worn down.
      if (undead && this.waveTime < this.waveEnd) e.hp = Math.min(e.hpMax, e.hp + 6 * dt);
      if (e.cast > 0) {
        e.cast -= dt;
        if (e.cast <= 0) {
          this.spawnMinion(e, 'undead', Math.min(4, 12 - undead));
          this.emit('summon', { e });
          this.msg('The Necromancer raises the dead!', 'warn');
        }
        return [0, 0, 6];
      }
      if (e.phaseT > 7 && undead < 10) { e.phaseT = 0; e.cast = 1; e.atk = 1; this.emit('cast', { e }); }
      if (e.special > 2.4 && dist < 520) {
        e.special = 0; e.atk = 1;
        const a = Math.atan2(ny, nx);
        for (const o of [-0.22, 0, 0.22]) this.addBullet(e.x + Math.cos(a) * 30, e.y + Math.sin(a) * 30, a + o, 250, { width: 7, color: '#c46bff', tracer: 18, maxLife: 2.4, damage: 16, from: 'enemy', shadow: true });
        this.emit('spit', { x: e.x, y: e.y, ang: a, shadow: true });
      }
      const want = dist < 180 ? -0.7 : dist > 260 ? 1 : 0;
      return [(nx * want - ny * e.side * 0.6) * speed, (ny * want + nx * e.side * 0.6) * speed, 3];
    }
    // Titan
    if (e.cast > 0) {
      e.cast -= dt;
      if (e.cast <= 0) {
        const R = 230;
        this.emit('quake', { x: e.x, y: e.y, r: R });
        const p = this.player;
        if (Math.hypot(p.x - e.x, p.y - e.y) < R) this.damagePlayer(45, Math.atan2(p.y - e.y, p.x - e.x), { knock: 380 });
        for (const a of this.allies.slice()) if (!a.dead && Math.hypot(a.x - e.x, a.y - e.y) < R) this.hurtAlly(a, 30);
        for (const t of this.turrets) if (Math.hypot(t.x - e.x, t.y - e.y) < R) this.hurtStructure(t, 50);
        for (const b of this.barricades) if (Math.hypot(b.x - e.x, b.y - e.y) < R) this.hurtStructure(b, 120);
      }
      return [0, 0, 10];
    }
    if (e.phaseT > 6 && dist < 300) { e.phaseT = 0; e.cast = 1.15; this.emit('quakeWind', { e, x: e.x, y: e.y, r: 230, t: 1.15 }); this.msg('The Titan raises its fists!', 'warn'); }
    return [nx * speed, ny * speed, 3];
  }

  hurtStructure(s, n) {
    if (s.hp <= 0) return;
    s.hp -= n;
    s.hurtT = 1;
    if (s.hp <= 0) this.emit('destroyed', { kind: s.kind, x: s.x, y: s.y, angle: s.angle, color: s.color });
    else this.emit('structHit', { kind: s.kind, x: s.x, y: s.y });
  }

  enemyVsStructures(e) {
    for (const b of this.barricades) {
      if (b.hp <= 0) continue;
      const rx = e.x - b.x, ry = e.y - b.y, near = e.r + (b.width + b.height) / 2;
      if (rx > near || rx < -near || ry > near || ry < -near) continue;
      const c = Math.cos(b.angle), s = Math.sin(b.angle);
      const lx = rx * c + ry * s, ly = -rx * s + ry * c;
      const qx = clamp(lx, -b.width / 2, b.width / 2), qy = clamp(ly, -b.height / 2, b.height / 2);
      let ox = lx - qx, oy = ly - qy, d = Math.hypot(ox, oy);
      if (d >= e.r) continue;
      if (d < 0.001) { ox = 0; oy = ly >= 0 ? 1 : -1; d = 1; e.x += (-s * oy) * (b.height / 2); e.y += (c * oy) * (b.height / 2); }
      const ux = ox / d, uy = oy / d;
      const wx = ux * c - uy * s, wy = ux * s + uy * c;
      e.x += wx * (e.r - Math.min(d, e.r));
      e.y += wy * (e.r - Math.min(d, e.r));
      if (e.cd <= 0) {
        e.cd = 0.6; e.atk = 1;
        this.hurtStructure(b, e.bossType ? 25 : e.type === 'brute' ? 8 : 4);
        if (!e.bossType) { e.stun = Math.max(e.stun, 0.3); e.kx += wx * 260; e.ky += wy * 260; e.moveT = 0; }
      }
    }
    for (const t of e.raid !== undefined ? [...this.turrets, ...this.beacons] : this.turrets) {
      if (t.hp <= 0) continue;
      const dx = e.x - t.x, dy = e.y - t.y, min = e.r + t.r;
      if (dx > min || dx < -min || dy > min || dy < -min) continue;
      const d = Math.hypot(dx, dy) || 1;
      if (d < min) {
        if (!e.bossType) { e.x += (dx / d) * (min - d) * 0.5; e.y += (dy / d) * (min - d) * 0.5; }
        if (e.cd <= 0) { e.cd = 0.6; e.atk = 1; this.hurtStructure(t, Math.round(e.dmg * 0.5)); }
      }
    }
    for (const v of this.vines) {
      if (v.hp <= 0 || e.dead) continue;
      const dx = e.x - v.x, dy = e.y - v.y, reach = v.r + e.r;
      if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
      const d = Math.hypot(dx, dy) || 1;
      if (d < reach && (e.vineT || 0) < this.time) {
        e.vineT = this.time + 0.6;
        e.slowT = 4;
        e.stun = Math.max(e.stun, e.bossType ? 0.2 : 2);
        if (this.time - v.lastHit > 0.5) { v.hp -= 8; v.lastHit = this.time; v.hurtT = 1; }
        this.emit('vineHit', { x: e.x, y: e.y });
        this.hitEnemy(e, v.damage, { ang: Math.atan2(dy, dx), knock: 540, color: '#8be04e' });
        if (v.hp <= 0) this.emit('destroyed', { kind: 'vines', x: v.x, y: v.y, color: '#8be04e' });
      }
    }
    for (const m of this.mines) {
      if (m.dead || e.dead) continue;
      if (Math.abs(m.x - e.x) < m.trigger + e.r && Math.hypot(m.x - e.x, m.y - e.y) < m.trigger + e.r && this.time - m.born > 0.6) {
        m.dead = true;
        this.explosion(m.x, m.y, m.radius, m.damage, '#ffaa00', 0.7);
      }
    }
  }

  separate(list, dt) {
    const k = Math.min(1, 10 * dt);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y, min = (a.r + b.r) * (a.isAlly ? 0.95 : 1.12), d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01, push = (min - d) * k;
        const ux = d2 ? dx / d : 1, uy = d2 ? dy / d : 0;
        const wa = b.r * b.r / (a.r * a.r + b.r * b.r);
        a.x -= ux * push * wa; a.y -= uy * push * wa;
        b.x += ux * push * (1 - wa); b.y += uy * push * (1 - wa);
      }
    }
  }

  nearestEnemy(x, y, range, see = false) {
    let best = null, bd = range;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y) - e.r * 0.5;
      if (d < bd && (!see || this.level.sections.length < 2 || !this.level.hit(x, y, e.x, e.y))) { bd = d; best = e; }
    }
    return best;
  }

  updateTurret(t, dt) {
    if (t.hp <= 0) return;
    const def = TURRETS[t.type], boost = this.boostT > 0;
    t.recoil *= Math.exp(-12 * dt);
    t.hurtT = Math.max(0, t.hurtT - dt * 4);
    t.fireT -= dt;
    if (this.time - t.born < 0.4) return; // still coming down
    const e = this.nearestEnemy(t.x, t.y, t.range, true);
    t.target = e;
    if (!e) { t.angle += Math.sin(this.time * 0.7 + t.id) * 0.4 * dt; return; }
    // Lead the target a little; the original's turrets missed anything that moved sideways.
    const lead = Math.min(0.5, Math.hypot(e.x - t.x, e.y - t.y) / t.speed);
    const want = Math.atan2(e.y + e.vy * lead - t.y, e.x + e.vx * lead - t.x);
    t.angle += angleDiff(t.angle, want) * damp(14, dt);
    if (t.fireT > 0 || Math.abs(angleDiff(t.angle, want)) > 0.25) return;
    t.fireT = t.fireDelay * (boost ? 0.3 : 1);
    t.recoil = 1;
    const dmg = t.damage * (boost ? 2 : 1), n = def.pellets || 1;
    for (let i = 0; i < n; i++) {
      const a = t.angle + (n > 1 ? this.rand(-0.3, 0.3) : 0);
      this.addBullet(t.x + Math.cos(a) * 25, t.y + Math.sin(a) * 25, a, t.speed, {
        width: t.type === 4 ? 6 : 3, color: t.color, tracer: 32, maxLife: def.life, damage: dmg, pierce: def.pierce || 0, knock: def.knock,
        flame: !!def.flamethrower, burn: def.burnDamage || 0, burnTime: def.burnDuration || 0, from: 'turret',
      });
    }
    this.emit('turretFire', { x: t.x + Math.cos(t.angle) * 28, y: t.y + Math.sin(t.angle) * 28, ang: t.angle, type: t.type, color: t.color });
  }

  updateAlly(a, dt) {
    const p = this.player, medic = a.type === 'dolphin', dog = a.type === 'dog';
    a.flash = Math.max(0, a.flash - dt * 6);
    a.atk = Math.max(0, a.atk - dt * 5);
    a.healCD = Math.max(0, a.healCD - dt);
    a.reviveCD = Math.max(0, a.reviveCD - dt);
    a.orbit += dt * 0.5;
    a.hp = Math.min(a.maxHp, a.hp + 0.6 * dt);
    const range = a.personality === 'precise' ? 280 : 200;
    const e = this.nearestEnemy(a.x, a.y, range, true);
    a.target = e;
    const slot = (this.allies.indexOf(a) / MAX_ALLIES) * TAU + a.orbit;
    let speed = a.speed * 1.25, fireDelay = a.fireDelay;
    // Default: loosely escort the player.
    let tx = p.x + Math.cos(slot) * 85, ty = p.y + Math.sin(slot) * 85, stop = 14, mode = 'escort';
    const pd = Math.hypot(p.x - a.x, p.y - a.y);

    if (a.personality === 'aggressive') { speed *= 1.35; fireDelay *= 0.7; }
    if (a.personality === 'steady') { speed *= 0.9; fireDelay *= 1.1; }
    if (a.personality === 'precise') fireDelay *= 1.4;
    if (a.personality === 'alert') { speed *= 1.45; fireDelay *= 0.85; }

    if (e && !dog && !medic && pd < 420) {
      const dx = e.x - a.x, dy = e.y - a.y, d = Math.hypot(dx, dy) || 1;
      const hold = { aggressive: 60, steady: 100, precise: 190, alert: 110 }[a.personality] || 100;
      mode = 'fight';
      if (a.personality === 'alert') { // the fennec kites in circles
        tx = a.x + (-dy / d) * 60 + (dx / d) * (d - hold); ty = a.y + (dx / d) * 60 + (dy / d) * (d - hold); stop = 2;
      } else if (Math.abs(d - (hold + e.r)) > 18) { tx = e.x - (dx / d) * (hold + e.r); ty = e.y - (dy / d) * (hold + e.r); stop = 6; } else { tx = a.x; ty = a.y; }
    }
    if (dog) {
      const threat = this.nearestEnemy(p.x, p.y, 150);
      if (threat) {
        const d = Math.hypot(threat.x - p.x, threat.y - p.y) || 1;
        // Put itself between the player and the threat.
        tx = p.x + ((threat.x - p.x) / d) * 48; ty = p.y + ((threat.y - p.y) / d) * 48; stop = 8; speed *= 1.7; mode = 'protect';
        if (this.chance(0.12, dt)) this.say(a, this.pick(SAY.protect), { life: 2.5 });
      } else {
        tx = p.x + Math.cos(slot) * 46; ty = p.y + Math.sin(slot) * 46; speed *= 1.6; mode = 'follow';
        if (this.chance(0.04, dt)) this.say(a, this.pick(SAY.follow));
      }
    }
    if (medic) {
      let hurt = null, worst = 0.7;
      for (const o of this.allies) if (!o.dead && o.hp / o.maxHp < worst && Math.hypot(o.x - a.x, o.y - a.y) < 320) { worst = o.hp / o.maxHp; hurt = o; }
      const grave = !hurt && this.allies.length < MAX_ALLIES && a.reviveCD <= 0
        ? this.graves.filter((g) => !this.allies.some((o) => o.type === g.type)).sort((g, h) => Math.hypot(g.x - a.x, g.y - a.y) - Math.hypot(h.x - a.x, h.y - a.y))[0] : null;
      if (hurt && a.healCD <= 0) {
        tx = hurt.x; ty = hurt.y; stop = 18; speed *= 1.4; mode = 'heal';
        if (Math.hypot(hurt.x - a.x, hurt.y - a.y) < 34) {
          hurt.hp = Math.min(hurt.maxHp, hurt.hp + (hurt === a ? 40 : 50));
          a.healCD = 8;
          this.emit('heal', { x: hurt.x, y: hurt.y, from: a });
          this.say(a, this.pick(SAY.medic), { color: '#4dffb0' });
          if (hurt !== a) this.say(hurt, this.pick(SAY.thanks), { color: '#4dffb0', scale: 0.9 });
        }
      } else if (grave) {
        tx = grave.x; ty = grave.y; stop = 14; speed *= 1.3; mode = 'revive';
        if (Math.hypot(grave.x - a.x, grave.y - a.y) < 30) {
          a.reviveCD = 15;
          this.graves.splice(this.graves.indexOf(grave), 1);
          const back = this.makeAlly(grave.type, grave.x, grave.y, grave.name);
          this.emit('revive', { a: back });
          this.say(a, this.pick(SAY.revive), { life: 3, color: '#7ff5ff', scale: 1.3 });
          this.say(back, this.pick(SAY.revived), { life: 3, color: '#7ff5ff' });
          this.msg(`${grave.name} has been revived!`, 'heal');
        }
      } else if (e && Math.hypot(e.x - a.x, e.y - a.y) < 120) {
        const d = Math.hypot(e.x - a.x, e.y - a.y) || 1;
        tx = a.x - ((e.x - a.x) / d) * 80; ty = a.y - ((e.y - a.y) / d) * 80; speed *= 1.3; mode = 'avoid';
        if (this.chance(0.1, dt)) this.say(a, this.pick(SAY.avoid), { color: '#ffc04a', scale: 0.9 });
      }
      if (pd < 130 && p.hp < p.hpMax && this.chance(0.3, dt)) {
        p.hp = Math.min(p.hpMax, p.hp + 5);
        this.emit('heal', { x: p.x, y: p.y, from: a, player: true });
        if (this.random() < 0.4) this.say(a, this.pick(SAY.medicPlayer), { life: 2.5 });
      }
    }
    if (mode !== 'heal' && mode !== 'revive' && a.hp < a.maxHp * 0.9) {
      const h = this.platforms.reduce((b, o) => (!b || Math.hypot(o.x - a.x, o.y - a.y) < Math.hypot(b.x - a.x, b.y - a.y) ? o : b), null);
      if (h) {
        tx = h.x + Math.cos(slot) * 22; ty = h.y + Math.sin(slot) * 22; stop = 8; mode = 'platform';
        if (this.chance(0.1, dt)) this.say(a, this.pick(SAY.beacon), { life: 1.5, color: '#4dffb0', scale: 0.9 });
      } else if (a.hp < a.maxHp * 0.3 && !dog) {
        tx = p.x + Math.cos(slot) * 35; ty = p.y + Math.sin(slot) * 35; mode = 'retreat'; speed *= 1.2;
        if (this.chance(0.3, dt)) this.say(a, this.pick(SAY.retreat), { color: '#ff7a6a', scale: 0.95 });
      }
    }
    a.mode = mode;
    // Keep up when the player runs off.
    if (mode === 'escort' || mode === 'follow') speed *= clamp(pd / 130, 0.8, 2.2);

    let dx = tx - a.x, dy = ty - a.y; const d = Math.hypot(dx, dy);
    if (!this.plain && d > 60) { if ((a.seeT = (a.seeT || 0) - dt) <= 0) { a.seeT = 0.25; a.see = this.level.walkable(a.x, a.y, tx, ty, 14); } if (!a.see) { const w = this.walk.dir(a.x, a.y); if (w) { dx = w[0] * d; dy = w[1] * d; } } }
    const want = d > stop ? speed * Math.min(1, (d - stop) / 25 + 0.15) : 0;
    const k = damp(7, dt);
    a.vx = lerp(a.vx, d > 0.01 ? (dx / d) * want : 0, k);
    a.vy = lerp(a.vy, d > 0.01 ? (dy / d) * want : 0, k);
    a.x += a.vx * dt;
    a.y = clamp(a.y + a.vy * dt, 20, H - 20); this.level.push(a, 13);
    if (pd > 1500) { a.x = p.x - 40; a.y = p.y; } // never left behind for good
    const v = Math.hypot(a.vx, a.vy);
    a.walk += v * dt * 0.09;
    const face = e ? Math.atan2(e.y - a.y, e.x - a.x) : v > 12 ? Math.atan2(a.vy, a.vx) : a.angle;
    a.angle += angleDiff(a.angle, face) * damp(10, dt);

    a.fireT -= dt;
    if (e && a.fireT <= 0) {
      a.fireT = medic ? fireDelay * 2.5 : fireDelay;
      a.atk = 1;
      const spd = { eagle: 1000, owl: 900, bear: 500, dolphin: 400 }[a.type] || 600;
      const dmg = { eagle: 25, owl: 22, bear: 20, dolphin: 8 }[a.type] || a.damage;
      const lead = Math.hypot(e.x - a.x, e.y - a.y) / spd;
      const ang = Math.atan2(e.y + e.vy * lead - a.y, e.x + e.vx * lead - a.x);
      const bx = a.x + Math.cos(ang) * 20, by = a.y + Math.sin(ang) * 20;
      this.addBullet(bx, by, ang, spd, { width: 2, color: '#9af5e6', tracer: 26, maxLife: 1.2, damage: dmg, knock: 60, from: 'ally' });
      this.emit('allyFire', { x: bx, y: by, ang, a });
      if (this.chance(0.5, 0.1)) this.say(a, this.pick(SAY.combat), { life: 1.8 });
    }
    if (this.chance(0.03, dt)) this.say(a, this.pick(this.random() < 0.6 ? a.def.motivational : a.def.comments), { life: 2.5 });
  }

  updateBullets(dt) {
    for (const b of this.bullets) {
      if (b.dead) continue;
      b.life += dt;
      b.px = b.x; b.py = b.y;
      if (b.grenade) {
        const t = clamp(b.life / b.maxLife, 0, 1);
        b.x = lerp(b.sx, b.tx, t); b.y = lerp(b.sy, b.ty, t);
        b.z = Math.sin(t * Math.PI) * 60 * Math.min(1, b.maxLife / 0.5);
        const bump = b.z < 24 && t > 0.1 && this.enemies.some((e) => !e.dead && Math.hypot(e.x - b.x, e.y - b.y) < e.r + 5);
        if (t >= 1 || bump) { b.dead = true; this.explosion(b.x, b.y, b.splash, b.damage, '#ff9a4a', b.splashFall, true); }
        continue;
      }
      // Bullets that hit an ice/wind pocket or slow-motion are untouched; only hostile fire is slowed.
      const f = b.from === 'enemy' && this.slowT > 0 ? 0.5 : 1;
      b.x += b.vx * dt * f; b.y += b.vy * dt * f;
      const wall = this.level.hit(b.px, b.py, b.x, b.y, 0, b.from === 'enemy' ? 1 : 0);
      if (wall) { b.x = b.px + (b.x - b.px) * wall.t; b.y = b.py + (b.y - b.py) * wall.t; }
      if (b.from !== 'enemy') for (const s of this.level.sections) { if (b.dead || !s.barrels.length || b.x < s.x0 - 40 || b.x > s.x1 + 40) continue; for (const q of s.barrels) if (q.hp > 0 && segPointDist2(b.px, b.py, b.x, b.y, q.x, q.y) < (q.r + 3) ** 2) { this.hurtBarrel(q, b.damage); if (b.pierce-- <= 0) { b.dead = true; break; } } }
      if (b.dead) continue;
      if (b.from === 'enemy') this.enemyBullet(b);
      else {
        for (const e of this.enemies) {
          if (e.dead || (b.hits && b.hits.includes(e.id))) continue;
          const rr = e.r + Math.max(2, b.width);
          if (segPointDist2(b.px, b.py, b.x, b.y, e.x, e.y) > rr * rr) continue;
          if (e.shield > 0 && !b.flame && Math.abs(angleDiff(e.angle, b.ang + Math.PI)) < 1.05) { this.hitShield(e, b); b.dead = true; break; }
          const crit = b.from === 'player' && !b.flame && this.random() < 0.08;
          const dmg = Math.round(b.damage * (crit ? 2 : 1) * 10) / 10;
          this.hitEnemy(e, dmg, { ang: b.ang, knock: b.knock, burn: b.burn, burnTime: b.burnTime, fromPlayer: b.from !== 'turret', crit, color: b.color });
          if (b.pierce-- <= 0) { b.dead = true; break; }
          (b.hits ||= []).push(e.id);
        }
      }
      if (wall && !b.dead) { b.dead = true; this.emit('wallHit', { x: b.x, y: b.y, ang: b.ang, kind: wall.w.kind, w: b.width, flame: b.flame, acid: b.acid, shadow: b.shadow, color: b.color, by: b.from }); }
      if (b.life > b.maxLife || b.y < -60 || b.y > H + 60) b.dead = true;
    }
  }

  enemyBullet(b) {
    const near = (o, r) => segPointDist2(b.px, b.py, b.x, b.y, o.x, o.y) < (r + b.width) ** 2;
    const splash = () => { b.dead = true; this.emit('splat', { x: b.x, y: b.y, color: b.color, shadow: b.shadow }); };
    for (const s of this.barricades) { // barricades are real cover
      if (s.hp <= 0) continue;
      const c = Math.cos(s.angle), n = Math.sin(s.angle), rx = b.x - s.x, ry = b.y - s.y;
      if (Math.abs(rx * c + ry * n) < s.width / 2 + 3 && Math.abs(-rx * n + ry * c) < s.height / 2 + 3) { this.hurtStructure(s, 2); return splash(); }
    }
    if (near(this.player, this.player.r * 0.8)) {
      if (this.damagePlayer(Math.max(1, Math.round(b.damage)), b.ang, { knock: 50 })) return splash();
      return;
    }
    for (const a of this.allies) if (!a.dead && near(a, a.r)) { this.hurtAlly(a, b.damage); return splash(); }
    for (const t of [...this.turrets, ...this.beacons]) if (t.hp > 0 && near(t, t.r)) { this.hurtStructure(t, b.damage); return splash(); }
  }

  updateStructures(dt) {
    for (const s of [...this.barricades, ...this.vines]) s.hurtT = Math.max(0, s.hurtT - dt * 4);
    for (const h of this.platforms) {
      h.t += dt;
      for (const a of this.allies) {
        if (a.dead || a.hp >= a.maxHp || Math.hypot(a.x - h.x, a.y - h.y) > h.r) continue;
        a.hp = Math.min(a.maxHp, a.hp + h.rate * dt);
        if (this.chance(2.5, dt)) this.emit('healTick', { x: a.x, y: a.y });
        if (this.chance(0.25, dt)) this.say(a, this.pick(SAY.platformHeal), { color: '#4dffb0' });
      }
      if (h.t >= h.duration) this.emit('destroyed', { kind: 'platform', x: h.x, y: h.y, color: '#4dffb0' });
    }
    this.platforms = this.platforms.filter((h) => h.t < h.duration);
    this.turrets = this.turrets.filter((t) => t.hp > 0);
    this.barricades = this.barricades.filter((b) => b.hp > 0);
    this.vines = this.vines.filter((v) => v.hp > 0);
    this.mines = this.mines.filter((m) => !m.dead);
  }

  spawnHazard(type) {
    const s = this.sec, kind = type || this.pick(THEMES[s.theme].hazards);
    let x, y, n = 0; do { x = this.rand(s.x0 + 140, s.x1 - 140); y = this.rand(140, H - 140); } while (!this.level.free(x, y, 60) && n++ < 12);
    const h = { id: this.nextId++, type: kind, x, y, r: 80, t: 0, life: 15 };
    this.hazards.push(h);
    this.emit('hazard', { h });
    this.msg(`${kind[0].toUpperCase()}${kind.slice(1)} hazard spreading`, 'info');
  }

  updateHazards(dt) {
    if (this.wave >= 5 && this.hazards.length < 3 && this.chance(0.06, dt)) this.spawnHazard();
    const p = this.player;
    p.slow = 1;
    for (const h of this.hazards) {
      h.t += dt;
      const armed = h.t > 1; // a second of warning before it bites
      if (!armed) continue;
      const pd = Math.hypot(p.x - h.x, p.y - h.y);
      if (pd < h.r) {
        if (h.type === 'lava') { p.hp -= 10 * dt; p.hurtT = Math.max(p.hurtT, 0.12); }
        else if (h.type === 'ice') p.slow = 0.5;
        else { const a = Math.atan2(p.y - h.y, p.x - h.x); p.x += Math.cos(a) * 200 * dt; p.y = clamp(p.y + Math.sin(a) * 200 * dt, p.r, H - p.r); this.level.push(p); }
      }
      for (const e of this.enemies) {
        const dx = e.x - h.x, dy = e.y - h.y, d = Math.hypot(dx, dy);
        if (e.dead || e.fly || d > h.r) continue;
        if (h.type === 'lava') this.hitEnemy(e, 20 * dt, { quiet: true });
        else if (h.type === 'ice') e.iceT = 0.2;
        else if (!e.bossType) { e.x += (dx / (d || 1)) * 200 * dt; e.y += (dy / (d || 1)) * 200 * dt; }
      }
    }
    this.hazards = this.hazards.filter((h) => h.t < h.life);
  }

  updatePickups(dt) {
    const p = this.player, still = Math.hypot(p.vx, p.vy) < p.speed * 0.1;
    for (const k of this.pickups) {
      if (k.dead) continue;
      k.spin += dt * 1.4;
      if (k.air > 0) { k.x += k.vx * dt; k.y += k.vy * dt; this.level.push(k, 12); continue; }
      k.t += dt;
      if (k.t > 40 && k.type !== 'weapon') { k.dead = true; continue; }
      const f = Math.exp(-5 * dt);
      k.vx *= f; k.vy *= f;
      const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy) || 1;
      if (k.t > 0.35 && d < this.pickupRange) {
        const pull = lerp(60, 330, (1 - d / this.pickupRange) ** 1.5);
        k.x += (dx / d) * pull * dt; k.y += (dy / d) * pull * dt;
      }
      k.x += k.vx * dt; k.y += k.vy * dt; if (d > 60) this.level.push(k, 10);
      if (k.t > 0.25 && d < (still ? 60 : p.r + 18)) { k.dead = true; this.collect(k); continue; }
      if (k.type !== 'med') continue;
      const a = this.allies.find((o) => !o.dead && o.hp < o.maxHp - 5 && Math.hypot(o.x - k.x, o.y - k.y) < o.r + 16);
      if (a) {
        k.dead = true;
        a.hp = Math.min(a.maxHp, a.hp + 20);
        this.emit('heal', { x: a.x, y: a.y, from: a });
        this.say(a, this.pick(SAY.allyMed), { color: '#4dffb0', scale: 0.9 });
      }
    }
  }

  // ---------------------------------------------------------------- the newer things in the Zone
  hitShield(e, b) {
    e.shield -= b.damage; e.shieldT = 1; this.emit('shieldHit', { e, x: b.x, y: b.y, ang: b.ang });
    if (e.shield <= 0) this.breakShield(e);
  }
  breakShield(e) { if (e.broke) return; e.broke = true; e.shield = 0; e.stun = Math.max(e.stun, 0.7); e.speed *= 1.65; this.emit('shieldBreak', { e, x: e.x, y: e.y }); }

  bloaterBrain(e, dt, dist, nx, ny, speed, face) { // waddles in and bursts
    if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) { e.dead = true; this.emit('kill', { e, ang: face, dmg: 90, fromPlayer: false }); this.fuses.push({ x: e.x, y: e.y, t: 0.01, r: 105, foe: 95 + this.wave * 6, you: 22 + this.wave * 1.5, color: '#b8c83a', gas: true }); } return [nx * speed * 0.3, ny * speed * 0.3, 8, face]; }
    if (dist < 62) { e.wind = 0.6; this.emit('windup', { e }); }
    return [nx * speed, ny * speed, 5, face];
  }
  harrierBrain(e, dt, dist, nx, ny, speed, face) { // hangs in the air, sweeps sideways, fires in bursts
    if (e.burst > 0) { e.gunT -= dt; if (e.gunT <= 0) { e.gunT = 0.13; e.burst--; e.atk = 1; const a = face + this.rand(-0.05, 0.05); this.addBullet(e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14, a, 420, { width: 3.4, color: '#ff6a3a', tracer: 22, maxLife: 1.3, damage: e.dmg, from: 'enemy', hot: true }); this.emit('enemyShot', { e, x: e.x, y: e.y, ang: a }); } return [0, 0, 5, face]; }
    if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) { e.burst = 3; e.gunT = 0; } return [0, 0, 6, face]; }
    if (e.special > 2.6 && dist < 430) { e.special = 0; e.wind = 0.55; if (this.random() < 0.6) e.side *= -1; }
    const want = dist < 190 ? -0.8 : dist > 270 ? 1 : 0; return [(nx * want - ny * e.side * 0.85) * speed, (ny * want + nx * e.side * 0.85) * speed, 2.4, face];
  }
  lancerBrain(e, dt, dist, nx, ny, speed, face) { // keeps far off, draws a line, then puts a spike down it
    if (e.aim > 0) {
      e.aim -= dt; if (e.aim > 0.32) e.aimAng = face; if (!e.see && e.aim > 0.32) { e.aim = 0; e.special = 1; }
      else if (e.aim <= 0) { e.aim = 0; e.atk = 1; e.special = 0; this.addBullet(e.x + Math.cos(e.aimAng) * 20, e.y + Math.sin(e.aimAng) * 20, e.aimAng, 1150, { width: 4, color: '#ff4a3a', tracer: 80, maxLife: 0.9, damage: e.dmg, from: 'enemy', hot: true }); this.emit('enemyShot', { e, x: e.x, y: e.y, ang: e.aimAng, big: true }); }
      return [0, 0, 9, e.aim > 0 && e.aim <= 0.32 ? e.aimAng : face];
    }
    if (e.special > 2.8 && dist < 640 && e.see) { e.aim = 1.25; e.aimAng = face; this.emit('aim', { e }); }
    const want = !e.see ? 1 : dist < 300 ? -0.9 : dist > 430 ? 0.8 : 0; return [(nx * want - ny * e.side * 0.35) * speed, (ny * want + nx * e.side * 0.35) * speed, 5, face];
  }
  howlerBrain(e, dt, dist, nx, ny, speed, face) { // hangs back and drives the others on
    if (e.cast > 0) { e.cast -= dt; if (e.cast <= 0) { this.emit('howl', { e, x: e.x, y: e.y, r: 340 }); for (const o of this.enemies) if (o !== e && !o.dead && !o.bossType && Math.hypot(o.x - e.x, o.y - e.y) < 340) { o.rageT = 4.5; o.press = o.wasPress = true; } } return [0, 0, 8, face]; }
    if (e.special > 6 && dist < 620) { e.special = 0; e.cast = 0.8; e.atk = 1; this.emit('windup', { e }); }
    const want = !e.see ? 0.9 : dist < 270 ? -0.9 : dist > 360 ? 0.8 : 0; return [(nx * want - ny * e.side * 0.4) * speed, (ny * want + nx * e.side * 0.4) * speed, 4, face];
  }
}
const NEW = { bloater: 'bloaterBrain', harrier: 'harrierBrain', lancer: 'lancerBrain', howler: 'howlerBrain' };
Object.defineProperties(Game.prototype, Object.getOwnPropertyDescriptors(Front));
