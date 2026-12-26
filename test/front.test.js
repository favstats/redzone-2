import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Level, Field, PASSAGES, THEMES, insideWall, segWall } from '../src/sim/level.js';
import { rng } from './bot.js';

const DT = 1 / 60;
const fresh = (seed = 3) => { const g = new Game({ random: rng(seed) }); g.seen = {}; g.on((t) => { g.seen[t] = (g.seen[t] || 0) + 1; }); g.start(); g.player.hp = g.player.hpMax = 1e6; return g; };
const run = (g, sec, each) => { for (let t = 0; t < sec; t += DT) { each?.(t); g.update(DT); } };
const toPassage = (kind) => { for (let seed = 1; seed < 400; seed++) { const g = fresh(seed); const s = g.level.sections.find((q) => q.kind === kind && q.i === 1); if (!s) continue; g.level.unlock(g.level.sections[0]); g.level.sections[0].state = 'held'; g.fight = null; g.player.x = s.x0 + 60; g.player.y = s.inY; run(g, 0.1); assert.equal(s.state, 'run'); return [g, s]; } throw new Error(kind); };

test('two hundred random strips can all be walked from end to end', () => {
  const kinds = new Set(), themes = new Set(), blocks = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const L = new Level(rng(seed * 7)); L.ahead(6); for (const s of L.sections) { kinds.add(s.kind); themes.add(s.theme); s.blocks.forEach((b) => blocks.add(b)); L.unlock(s); if (s.gap) L.lower(s); }
    let prev = null; for (const s of L.sections) { if (s.kind) { assert.notEqual(s.kind, prev, 'no passage twice in a row'); prev = s.kind; } }
    const f = new Field(L, false, 2400); for (const s of L.sections.slice(1)) { f.aim(s.x1 - 90, s.gateY); assert.ok(f.reach(s.x0 + 60, s.inY), `seed ${seed} section ${s.i} ${s.kind || s.theme}`); }
    assert.ok(L.free(800, 520, 100), 'the first zone has an open middle');
  }
  for (const k of PASSAGES) assert.ok(kinds.has(k), k); for (const t of Object.keys(THEMES)) assert.ok(themes.has(t), t); assert.ok(blocks.size >= 14, [...blocks].join());
});
test('the same seed builds the same strip, another seed a different one', () => {
  const map = (s) => { const L = new Level(rng(s)); L.ahead(6); return JSON.stringify(L.sections.map((q) => q.walls.map((w) => [w.kind, w.x | 0, w.y | 0]))); };
  assert.equal(map(5), map(5)); assert.notEqual(map(5), map(6));
});
test('walls stop bodies and bullets, low cover lets your shots over but stops theirs', () => {
  const w = { kind: 'container', x: 0, y: 0, w: 100, h: 40, a: 0.4 }; assert.ok(insideWall(w, 0, 0)); assert.ok(segWall(w, -200, 0, 200, 0) > 0.2); assert.equal(segWall(w, -200, 100, 200, 100), -1);
  const g = new Game({ random: rng(1), plain: true }); g.start(); const L = g.level, s = L.sections[0], put = (o) => { s.walls.push(o); L.rebuild(s); };
  put({ kind: 'container', x: 900, y: 520, w: 40, h: 200, a: 0 }); g.input.mx = 1; for (let t = 0; t < 3; t += DT) g.update(DT); assert.ok(g.player.x < 865 && g.player.x > 850, `x ${g.player.x}`); g.input.mx = 0;
  const e = g.makeEnemy('zombie', 980, 520, { r: 16, speed: 0, hp: 500, dmg: 0 }); g.input.aimX = 980; g.input.aimY = 520; g.input.fire = true; for (let t = 0; t < 1; t += DT) g.update(DT); assert.equal(e.hp, 500);
  s.walls[s.walls.length - 1].low = 1; for (let t = 0; t < 1; t += DT) g.update(DT); assert.ok(e.hp < 500); assert.ok(L.hit(980, 520, 800, 520, 0, 1), 'their shots are stopped');
});
test('nothing just appears: enemies, bosses, companions and supplies come down first', () => {
  const g = fresh(9); let bad = 0; const landed = new Set(); g.on((t, d) => { if (t === 'land') landed.add(d.d.kind); if (t === 'spawn' && !g._landing) bad++; }); const land = g.land; g.land = function (d) { this._landing = true; land.call(this, d); this._landing = false; };
  run(g, 45, () => { g.input.fire = false; }); assert.ok(g.enemies.length > 3); assert.equal(bad, 0); assert.ok(landed.has('pod'));
  for (const [k, l] of [['boss', { boss: 'boss' }], ['ally', { type: 'bear' }], ['weapon', {}], ['crate', { items: ['med', 'ammo'] }]]) g.drop(k, g.player.x + 300, 520, l); const n = g.pickups.length; run(g, 3); for (const k of ['boss', 'ally', 'weapon', 'crate']) assert.ok(landed.has(k), k); assert.ok(g.pickups.length > n); assert.ok(g.enemies.some((e) => e.bossType)); assert.ok(g.allies.some((a) => a.type === 'bear'));
});
test('a zone is held after its waves, the gate opens and a beacon comes down', () => {
  const g = fresh(12); assert.ok(!g.level.walkable(1500, 520, 1700, 520)); let t = 0; for (; t < 200 && g.fight; t += DT) { g.enemies.length = 0; g.update(DT); } assert.equal(g.wave, 3); assert.equal(g.level.sections[0].state, 'held'); assert.equal(g.held, 1); assert.ok(g.level.sections[0].gate.off); run(g, 2); assert.equal(g.beacons.length, 1);
  const w = g.wave; run(g, 60, () => { g.enemies.length = 0; }); assert.equal(g.wave, w, 'no waves while you travel');
});
test('the bridge only comes down if you hold the winch', () => {
  const [g, s] = toPassage('bridge'), cx = (s.gap.x0 + s.gap.x1) / 2, dy = s.gap.decks[0].y; assert.ok(!g.level.walkable(s.gap.x0 - 40, dy, s.gap.x1 + 40, dy)); run(g, 10); assert.equal(s.goal.p || 0, 0, 'does nothing from afar');
  g.player.x = s.goal.x; g.player.y = s.goal.y; const keep = () => { g.player.x = s.goal.x; g.player.y = s.goal.y; g.enemies.length = 0; }; run(g, 10, keep); assert.ok(s.goal.p > 0.3 && s.state === 'run'); assert.ok(g.seen.drop > 0, 'they come for you'); run(g, 14, keep); assert.equal(s.state, 'done'); assert.ok(g.level.walkable(s.gap.x0 - 40, dy, s.gap.x1 + 40, dy)); assert.ok(!g.level.free(cx, dy < 520 ? 900 : 120, 5), 'the rest is still a drop');
});
test('breach, relays, ambush and chase each open in their own way', () => {
  { const [g, s] = toPassage('breach'); run(g, 24, () => { g.player.x = s.goal.x - (s.goal.armed ? 380 : 0); g.player.y = s.goal.y; g.enemies.length = 0; }); assert.equal(s.state, 'done'); assert.ok(s.gate.off); }
  { const [g, s] = toPassage('relays'); run(g, 22, () => { g.player.x = s.goal.x; g.player.y = s.goal.y; g.enemies.length = 0; }); assert.equal(s.state, 'done'); assert.equal(g.seen.ringDone, 2); }
  { const [g, s] = toPassage('ambush'); g.player.x = s.x0 + (s.x1 - s.x0) * 0.45; g.player.y = 520; run(g, 3); assert.equal(s.state, 'run'); run(g, 25, () => { for (const e of g.enemies.slice()) g.hitEnemy(e, 1e5); }); assert.equal(s.state, 'done'); }
  { const [g, s] = toPassage('chase'); run(g, 12); assert.ok(g.player.hp < 1e6 - 20, 'standing still in the Zone hurts'); g.player.x = s.x1 - 100; g.player.y = s.gateY; run(g, 0.2); assert.equal(s.state, 'done'); g.player.x = s.x1 + 80; run(g, 4); assert.equal(g.zoneWall, null); }
});
test('held ground can be attacked, lost and taken back', () => {
  const g = fresh(21), L = g.level, z = L.sections[0]; L.unlock(z); z.state = 'held'; g.held = 1; g.fight = null; g.plantBeacon(0, z.cx, z.cy); L.unlock(L.sections[1]); g.player.x = L.sections[2].x0 + 200; g.player.y = 520; run(g, 0.1);
  g.raid = { i: 0, pods: 1, t: 0 }; z.state = 'raid'; run(g, 3); g.hurtStructure(g.beacons[0], 9999); run(g, 0.1); assert.equal(z.state, 'lost'); assert.equal(g.held, 0);
  g.enemies.length = 0; g.player.x = z.cx; g.player.y = z.cy; run(g, 9, () => { g.player.x = z.cx; g.player.y = z.cy; g.enemies.length = 0; }); assert.equal(z.state, 'held'); assert.equal(g.beacons.length, 1);
});
test('the new enemies do what they are for', () => {
  const g = new Game({ random: rng(4), plain: true }); g.start(); g.player.hp = g.player.hpMax = 1e6; const p = g.player, seen = {}; g.on((t, d) => { seen[t] = (seen[t] || 0) + 1; });
  const w = g.recruit('warden', p.x + 200, p.y); w.angle = Math.PI; const hp = w.hp; g.input.aimX = w.x; g.input.aimY = w.y; g.input.fire = true; run(g, 0.8); assert.equal(w.hp, hp, 'shield takes it from the front'); assert.ok(seen.shieldHit); w.shield = 1; run(g, 1); assert.ok(seen.shieldBreak); g.input.fire = false; g.enemies.length = 0; g.waveTime = 0;
  const b = g.recruit('bloater', p.x + 90, p.y), z = g.makeEnemy('zombie', p.x + 70, p.y + 40, { r: 16, speed: 0, hp: 30, dmg: 0 }); const h0 = p.hp; run(g, 3); assert.ok(b.dead && z.dead, 'bursts and takes others along'); assert.ok(p.hp < h0); g.enemies.length = 0; g.waveTime = 0;
  g.recruit('lancer', p.x + 350, p.y); run(g, 6); assert.ok(seen.aim && seen.enemyShot); g.enemies.length = 0; g.waveTime = 0;
  g.recruit('harrier', p.x + 260, p.y); seen.enemyShot = 0; run(g, 5); assert.ok(seen.enemyShot >= 3); g.enemies.length = 0; g.waveTime = 0;
  g.recruit('howler', p.x + 300, p.y); const f = g.recruit('zombie', p.x + 330, p.y); let rage = 0; run(g, 9, () => { rage = Math.max(rage, f.rageT || 0); }); assert.ok(seen.howl && rage > 3);
});
test('a crowd leaves room: only a few press at once', () => {
  const g = new Game({ random: rng(8), plain: true }); g.start(); const p = g.player; p.hp = p.hpMax = 1e7; for (let i = 0; i < 40; i++) g.recruit('zombie', p.x + Math.cos(i) * 300, p.y + Math.sin(i) * 300); run(g, 12); const close = g.enemies.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 90).length; assert.ok(close <= 9, `${close} on top of the player`);
});
