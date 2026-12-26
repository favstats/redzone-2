import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, angleDiff } from '../src/sim/game.js';
import { WEAPONS, TURRETS, ARENA, COMPANIONS, ACHIEVEMENTS } from '../src/sim/data.js';
import { bot, rng } from './bot.js';

const DT = 1 / 60;
function game(seed = 1, progress) { const g = new Game({ random: rng(seed), progress, plain: true }); g.start(); g.events = {}; g.on((t) => { g.events[t] = (g.events[t] || 0) + 1; }); return g; }
function run(g, sec, each) { for (let t = 0; t < sec && g.playing; t += DT) { each?.(g); g.update(DT); check(g); } }
function check(g) {
  for (const list of [[g.player], g.enemies, g.allies, g.bullets, g.pickups, g.turrets])
    for (const o of list) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), `bad position ${JSON.stringify(o)}`);
  for (const e of g.enemies) assert.ok(Number.isFinite(e.hp) && Number.isFinite(e.angle));
  assert.ok(g.player.x >= 0 && g.player.x <= ARENA.w && g.player.y >= 0 && g.player.y <= ARENA.h);
  assert.ok(Number.isFinite(g.score) && Number.isFinite(g.player.hp));
}
test('first 20 seconds are calm, then the assault starts', () => {
  const g = game(); run(g, 19.9); assert.equal(g.enemies.length, 0); run(g, 6); assert.ok(g.enemies.length > 0); assert.equal(g.events.assault, 1);
});

test('every weapon kills, spends ammo and reloads', () => {
  for (let i = 0; i < WEAPONS.length; i++) {
    const g = game(i + 5); g.weapons[i].unlocked = true; g.selectWeapon(i);
    const p = g.player, w = g.weapon;
    for (let n = 0; n < 60 && !g.kills; n++) {
      if (!g.enemies.length) g.makeEnemy('zombie', p.x + 150, p.y, { r: 16, speed: 0, hp: 60, dmg: 0 });
      g.input.aimX = p.x + 150; g.input.aimY = g.enemies[0].y; g.input.fire = true; run(g, 0.5);
    }
    assert.ok(g.kills >= 1, `${w.name} never killed`);
    const had = w.mag + w.reserve; w.mag = 0; g.pickups.length = 0; g.enemies.length = 0; g.input.fire = false; const res = w.reserve;
    run(g, w.reload + 0.2); assert.ok(w.mag > 0 && w.reserve < res, `${w.name} did not auto-reload (${had})`);
  }
});

test('knockback pushes enemies away from the shooter', () => {
  const g = game(); const e = g.makeEnemy('zombie', 1000, 520, { r: 16, speed: 0, hp: 9999, dmg: 0 });
  g.input.aimX = 1000; g.input.aimY = 520; g.input.fire = true; run(g, 1); assert.ok(e.x > 1005, `x=${e.x}`);
});

test('spitters can hurt the player and barricades block spit', () => {
  const g = game(); g.makeEnemy('spitter', 950, 520, { r: 13, speed: 1, hp: 999, dmg: 10 }); run(g, 4); assert.ok(g.player.hp < 100);
  const h = game(); h.input.aimX = 1000; h.input.aimY = 520; h.placeBarricade(); h.makeEnemy('spitter', 960, 520, { r: 13, speed: 0.001, hp: 999, dmg: 10 }); run(h, 4);
  assert.equal(h.player.hp, 100); assert.ok(h.barricades[0].hp < 300);
});

test('barricades, vines and mines cannot be stacked on one spot', () => {
  const g = game(), p = g.player; p.barricades = p.vines = p.mines = 3;
  for (const [f, k] of [['placeBarricade', 'barricades'], ['placeVines', 'vines'], ['placeMine', 'mines']]) { assert.ok(g[f]()); assert.equal(g[f](), false); assert.equal(p[k], 2, 'a refused item is not spent'); p.x += 120; assert.ok(g[f]()); p.x -= 120; }
});

test('all turret types place, pay their cost and kill', () => {
  TURRETS.forEach((t, i) => {
    const g = game(i); g.player.turrets = 5; g.player.turretType = i; assert.ok(g.placeTurret()); assert.equal(g.player.turrets, 5 - t.cost);
    assert.equal(g.placeTurret(), false, 'cannot stack turrets');
    g.makeEnemy('zombie', g.player.x + 90, g.player.y, { r: 16, speed: 0, hp: 60, dmg: 0 }); run(g, 15); assert.ok(g.kills >= 1, t.name);
  });
});

test('mines, vines, platform and all specials work', () => {
  const g = game(); g.placeMine(); g.player.x += 200; g.makeEnemy('zombie', 800, 480, { r: 16, speed: 30, hp: 10, dmg: 0 }); run(g, 3); assert.equal(g.mines.length, 0); assert.equal(g.kills, 1);
  const v = game(); v.placeVines(); const e = v.makeEnemy('zombie', 830, 520, { r: 16, speed: 40, hp: 500, dmg: 0 }); run(v, 0.2); assert.ok(e.stun > 1 && e.slowT > 3 && e.hp < 500);
  const h = game(); const a = h.spawnAlly('bear'); a.hp = 40; h.placePlatform(); run(h, 8); assert.ok(a.hp > 80, `bear ${a.hp}`); run(h, 11); assert.equal(h.placePlatform(), false); h.wave = 1; h.waveTime = 0; run(h, 19); assert.equal(h.platforms.length, 1); h.waveTime = 0; run(h, 9); assert.equal(h.platforms.length, 0);
  const s = game(3); const seen = new Set(); s.on((t, d) => { if (t === 'special') seen.add(d.kind); }); for (let i = 0; i < 60; i++) { s.player.specialCD = 0; s.special(); } assert.equal(seen.size, 4);
});

test('each companion escorts, fights, can die, and the dolphin revives it', () => {
  for (const type of Object.keys(COMPANIONS)) {
    const g = game(9); const a = g.spawnAlly(type); g.player.x = 300; run(g, 14); assert.ok(Math.hypot(a.x - 300, a.y - g.player.y) < 160, `${type} lags behind`);
    g.waveTime = 0; g.makeEnemy('zombie', g.player.x + 130, g.player.y, { r: 16, speed: 0.01, hp: 60, dmg: 0 }); run(g, 15); assert.ok(g.kills >= 1, `${type} never killed`);
    g.allies.length = 0; const b = g.spawnAlly(type); g.hurtAlly(b, 9999); g.update(DT); assert.equal(g.allies.length, 0); assert.equal(g.graves.length, 1);
    if (type !== 'dolphin') { g.waveTime = 0; g.enemies.length = 0; g.spawnAlly('dolphin'); run(g, 12); assert.equal(g.events.revive, 1, type); assert.equal(g.graves.length, 0); }
  }
});

test('skills change the numbers they claim to', () => {
  const g = game(1, { skillPoints: 6, skills: { health: 0, speed: 0, damage: 0, reload: 0, stamina: 0, pickupRange: 0 }, achievements: [] });
  for (const s of ['health', 'speed', 'damage', 'reload', 'stamina', 'pickupRange']) assert.ok(g.upgrade(s)); assert.equal(g.upgrade('health'), false);
  assert.equal(g.player.hpMax, 120); assert.equal(g.player.hp, 120); assert.equal(Math.round(g.player.speed), 253); assert.equal(g.damageMul, 1.15); assert.ok(g.reloadMul < 1); assert.equal(g.player.stamMax, 125); assert.equal(g.pickupRange, 250);
});

test('timed effects wear off', () => {
  const g = game(); g.boostT = 12; g.slowT = 6; g.spawnHazard('ice'); Object.assign(g.hazards[0], { x: g.player.x, y: g.player.y }); run(g, 3); assert.equal(g.player.slow, 0.5); run(g, 16); assert.equal(g.player.slow, 1); assert.equal(g.boostT, 0); assert.ok(g.slowT <= 0);
});

test('bosses fight and die, with every special seen', () => {
  for (const [wave, kind, ev] of [[5, 'boss', 'bossPhase'], [10, 'necromancer', 'summon'], [15, 'titan', 'quake']]) {
    const g = game(wave); g.wave = wave; g.waveTime = 0; const b = g.wakeBoss(kind, 1000, 520);
    for (let t = 0; t < 14; t += DT) { g.player.hp = 100; g.update(DT); check(g); }
    assert.ok(g.events[ev] >= 1, `${kind} never did ${ev}`); const sp = g.progress.skillPoints; g.hitEnemy(b, 1e6, { fromPlayer: true }); g.update(DT);
    assert.equal(g.events.bossDown, 1); assert.ok(g.progress.skillPoints > sp); assert.ok(g.drops.some((d) => d.kind === 'weapon')); g.enemies.length = 0; g.player.x = 200; run(g, 3); assert.ok(g.pickups.some((k) => k.type === 'weapon'));
  }
});

test('running dry never soft-locks', () => {
  const g = game(); g.weapon.mag = 0; g.weapon.reserve = 0; run(g, 5); assert.ok(g.pickups.some((k) => k.type === 'ammo') || g.weapon.mag + g.weapon.reserve > 0);
});

test('power mode triggers at 100 combo and ends', () => {
  const g = game(); for (let i = 0; i < 100; i++) g.hitEnemy(g.makeEnemy('minion', 100, 100, { r: 10, speed: 0, hp: 1, dmg: 0 }), 5, { fromPlayer: true });
  assert.ok(g.powerT > 0); g.enemies.length = 0; run(g, 13); assert.ok(g.powerT <= 0); assert.ok(g.progress.achievements.includes('combo_100'));
});

test('angleDiff wraps', () => { assert.ok(Math.abs(angleDiff(3, -3) - (Math.PI * 2 - 6)) < 1e-9); });
