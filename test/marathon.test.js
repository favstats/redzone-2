import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { insideWall } from '../src/sim/level.js';
import { bot, rng } from './bot.js';

const DT = 1 / 60;
for (const seed of [77, 4]) test(`invulnerable bot walks the strip through wave 13, seed ${seed}`, () => {
  const g = new Game({ random: rng(seed) }), seen = {}, kinds = new Set(), types = new Set(); g.on((t, d) => { seen[t] = (seen[t] || 0) + 1; if (t === 'opened') kinds.add(d.s.kind || 'zone'); if (t === 'spawn') types.add(d.e.type); }); g.start();
  let peak = 0, stuck = 0, last = '', T = 0, inWall = 0, where = '';
  for (; T < 1700 && g.wave < 13; T += DT) {
    g.player.hp = 100; bot(g); g.update(DT); peak = Math.max(peak, g.enemies.length);
    if ((T * 60 | 0) % 60 === 0) {
      const key = `${g.sec.i}/${g.wave}/${g.sec.goal ? Math.round((g.sec.goal.p || 0) * 20) + (g.sec.goal.next?.length || 0) : ''}`; if (key === last) stuck++; else stuck = 0; last = key; assert.ok(stuck < 240, `stuck at ${key} ${g.sec.kind || g.sec.theme} x=${g.player.x | 0} y=${g.player.y | 0} enemies ${g.enemies.length}`);
      for (const o of [g.player, ...g.enemies, ...g.allies, ...g.pickups, ...g.bullets]) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), JSON.stringify(o));
      if (g.level.near(g.player.x).some((w) => insideWall(w, g.player.x, g.player.y, 8))) { inWall++; where = JSON.stringify([g.player.x, g.player.y, g.sec.kind, g.level.near(g.player.x).filter((w) => insideWall(w, g.player.x, g.player.y, 8))]); }
    }
  }
  assert.equal(g.wave, 13, `wave ${g.wave} after ${T | 0}s`); assert.equal(inWall, 0, where); assert.ok(g.held >= 4 || seen.zoneLost, `held ${g.held}`);
  assert.ok(peak < 90, `peak ${peak}`); assert.ok(g.pickups.length <= 40 && g.bullets.length < 400); assert.ok(types.size >= 11, [...types].join()); assert.ok(kinds.size >= 5, [...kinds].join());
  if (process.env.V) console.log(seed, 'time', T | 0, 'peak', peak, [...kinds].join(), [...types].join(), JSON.stringify(seen));
});
