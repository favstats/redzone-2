import { TURRETS } from '../src/sim/data.js';
import { Field } from '../src/sim/level.js';
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Where someone who understands the level would head next.
export function objective(g) {
  const s = g.sec, p = g.player;
  if (s.type === 'zone') { if (g.fight && g.fight !== s) return [g.fight.cx, g.fight.cy, 60]; if (s.state === 'held' || s.state === 'raid') return [s.x1 + 120, s.gateY, 30]; return s.state === 'lost' ? [s.x1 + 120, s.gateY, 30] : null; }
  const q = s.goal; if (s.state === 'done') return [s.x1 + 120, s.gateY, 30];
  if (q.chase) return [s.x1 + 120, s.gateY, 30]; if (q.ambush) return [s.x0 + (s.x1 - s.x0) * 0.42, 520, 60];
  if (q.plant && q.armed) return [q.x - 380, q.y, 90]; return [q.x, q.y, q.r * 0.4];
}
// A reasonable human-ish player: kites, shoots what it can see, builds, grabs loot, pushes on.
export function bot(g) {
  const p = g.player, i = g.input; let e = null, d = 1e9;
  for (const o of g.enemies) { const q = Math.hypot(o.x - p.x, o.y - p.y); if (q < d && (q < 90 || !g.level.hit(p.x, p.y, o.x, o.y))) { d = q; e = o; } }
  const boss = g.enemies.find((o) => o.bossType && Math.hypot(o.x - p.x, o.y - p.y) < 480 && !g.level.hit(p.x, p.y, o.x, o.y)); if (boss && d > 120) { e = boss; d = Math.hypot(e.x - p.x, e.y - p.y); }
  if (p.reloadT <= 0) { let b = p.weapon, v = -1; g.weapons.forEach((w, k) => { if (!w.unlocked || w.mag + w.reserve <= 0 || (w.flamethrower && d > 230)) return; const q = (w.damage * w.pellets) / w.fireDelay * (w.spread > 0.2 && d > 200 ? 0.4 : 1); if (q > v) { v = q; b = k; } }); if (b !== p.weapon) g.selectWeapon(b); }
  i.fire = !!e && d < 520; i.mx = i.my = 0; i.sprint = false;
  if (e) { i.aimX = e.x + e.vx * d / 900; i.aimY = e.y + e.vy * d / 900; }
  const go = objective(g), f = (g._bot ||= new Field(g.level, false, 2700)), to = (x, y) => { const q = Math.hypot(x - p.x, y - p.y) || 1; if (g.level.walkable(p.x, p.y, x, y, 16)) return [(x - p.x) / q, (y - p.y) / q]; f.aim(x, y); return f.dir(p.x, p.y) || [(x - p.x) / q, (y - p.y) / q]; };
  const run = g.zoneWall && !g.zoneWall.stop, c = go || (g.sec.type === 'zone' ? [g.sec.cx, g.sec.cy, 200] : null), far = c ? Math.hypot(c[0] - p.x, c[1] - p.y) : 0;
  let mx = 0, my = 0;
  if (c && far > c[2]) { [mx, my] = to(c[0], c[1]); } else { const k = g.pickups.find((q) => !q.air && Math.hypot(q.x - p.x, q.y - p.y) < 380 && Math.abs(q.x - p.x) < 380); if (k) [mx, my] = to(k.x, k.y); }
  if (e && d < 170 && !run) { const k = d < 110 ? 1.3 : 0.6; mx = mx * 0.7 + ((p.x - e.x) / d) * k; my = my * 0.7 + ((p.y - e.y) / d) * k; i.sprint = d < 90; if (d < 60) g.dash(); }
  for (const q of g.drops) if (q.side === 'foe') { const a = Math.hypot(p.x - q.x, p.y - q.y) || 1; if (a < q.r + 30) { mx += (p.x - q.x) / a * 2; my += (p.y - q.y) / a * 2; } }
  if (run) i.sprint = true; i.mx = mx; i.my = my;
  if (g.fight && g.waveTime < g.prep && p.turrets > 0 && g.random() < 0.02) { p.turretType = Math.min(4, Math.floor(g.random() * 5)); if (p.turrets >= TURRETS[p.turretType].cost) g.placeTurret(); }
  if (d < 220 && g.random() < 0.004) { g.placeBarricade(); g.placeVines(); g.placeMine(); }
  if (g.allies.some((a) => a.hp < a.maxHp * 0.6) && p.platformCD <= 0) g.placePlatform();
  if (d < 200 && p.specialCD <= 0) g.special();
}
