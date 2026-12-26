import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, angleDiff } from '../src/sim/game.js';
import { WEAPONS, TURRETS, ARENA, COMPANIONS, ACHIEVEMENTS } from '../src/sim/data.js';
import { bot, rng } from './bot.js';

const DT = 1 / 60;
function game(seed = 1, progress) { const g = new Game({ random: rng(seed), progress }); g.start(); g.events = {}; g.on((t) => { g.events[t] = (g.events[t] || 0) + 1; }); return g; }
function run(g, sec, each) { for (let t = 0; t < sec && g.playing; t += DT) { each?.(g); g.update(DT); check(g); } }
function check(g) {
  for (const list of [[g.player], g.enemies, g.allies, g.bullets, g.pickups, g.turrets])
    for (const o of list) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), `bad position ${JSON.stringify(o)}`);
  for (const e of g.enemies) assert.ok(Number.isFinite(e.hp) && Number.isFinite(e.angle));
  assert.ok(g.player.x >= 0 && g.player.x <= ARENA.w && g.player.y >= 0 && g.player.y <= ARENA.h);
  assert.ok(Number.isFinite(g.score) && Number.isFinite(g.player.hp));
}

test('invulnerable bot marathon through wave 17 stays sane', () => {
  const g = game(77); let peak = 0;
  for (let t = 0; t < 1500 && g.wave < 17; t += DT) { g.player.hp = 100; bot(g); g.update(DT); peak = Math.max(peak, g.enemies.length); if ((t * 60 | 0) % 30 === 0) check(g); }
  assert.equal(g.wave, 17); assert.ok(g.weapons.every((w) => w.unlocked)); assert.ok(peak < 110, `peak ${peak}`);
  assert.ok(g.pickups.length <= 60 && g.bullets.length < 400); assert.equal(ACHIEVEMENTS.length, 10);
});
