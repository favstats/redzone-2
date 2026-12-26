// A boss entrance is only worth stopping for if you can see the boss.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Level, H } from '../src/sim/level.js';
import { Sight } from '../src/render/sight.js';
import { S, wx, wz } from '../src/render/kit.js';

const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('the camera finds a clear view of the boss almost anywhere', () => {
  let n = 0, clear = 0, before = 0, slow = [];
  for (let seed = 1; seed <= 30; seed++) {
    const R = rng(seed), L = new Level(R); L.ahead(8);
    for (const s of L.sections) for (let k = 0; k < 3; k++) {
      let b, p, tries = 0; const spot = () => ({ x: s.x0 + 150 + R() * (s.x1 - s.x0 - 300), y: 150 + R() * (H - 300) });
      do b = spot(); while (!L.free(b.x, b.y, 60) && ++tries < 200); do p = spot(); while (!L.free(p.x, p.y, 24) && ++tries < 400); if (tries >= 400) continue;
      const x = wx(b.x), z = wz(b.y), h = 40 * S * 3.3, D = 3.2 + h * 1.42, yaw = Math.atan2(wz(p.y) - z, wx(p.x) - x), sight = new Sight(L), t0 = performance.now(), a = sight.angle(x, z, h, D, yaw, [1.45, 0.9, 0.4]); slow.push(performance.now() - t0);
      const see = (q, y, d) => { const cx = x + Math.cos(q) * d - Math.sin(q) * 0.9, cz = z + Math.sin(q) * d + Math.cos(q) * 0.9; return !sight.solid(cx, y, cz, 0.3) && !sight.blocked(cx, y, cz, x, h * 0.82, z) && !sight.blocked(cx, y, cz, x, h * 0.45, z); };
      n++; if (see(a.yaw, a.y, a.D)) clear++; if (see(yaw, 1, D)) before++;
    }
  }
  slow.sort((a, b) => a - b); console.log(`clear view: ${(clear / n * 100).toFixed(1)}% of ${n} (straight at the Captain: ${(before / n * 100).toFixed(1)}%), search ${slow[slow.length >> 1].toFixed(2)} ms, worst of a hundred ${slow[Math.floor(slow.length * 0.99)].toFixed(1)}, worst ${slow[slow.length - 1].toFixed(1)}`);
  assert.ok(clear / n > 0.97);
});
