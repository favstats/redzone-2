import { TURRETS } from '../src/sim/data.js';
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// A reasonable human-ish player: kites, shoots the nearest thing, builds, grabs loot.
export function bot(g) {
  const p = g.player, i = g.input; let e = null, d = 1e9;
  for (const o of g.enemies) { const q = Math.hypot(o.x - p.x, o.y - p.y); if (q < d) { d = q; e = o; } }
  i.fire = !!e && d < 520; i.mx = i.my = 0; i.sprint = false;
  if (e) { i.aimX = e.x + e.vx * d / 900; i.aimY = e.y + e.vy * d / 900; }
  if (e && d < 170) { i.mx = (p.x - e.x) / d + (800 - p.x) / 700; i.my = (p.y - e.y) / d + (520 - p.y) / 450; i.sprint = d < 90; if (d < 60) g.dash(); }
  else { const k = g.pickups[0]; if (k) { const q = Math.hypot(k.x - p.x, k.y - p.y) || 1; i.mx = (k.x - p.x) / q; i.my = (k.y - p.y) / q; } }
  if (g.waveTime < 15 && p.turrets > 0 && g.random() < 0.02) { p.turretType = Math.min(4, Math.floor(g.random() * 5)); if (p.turrets >= TURRETS[p.turretType].cost) g.placeTurret(); }
  if (d < 220 && g.random() < 0.004) { g.placeBarricade(); g.placeVines(); g.placeMine(); }
  if (g.allies.some((a) => a.hp < a.maxHp * 0.6) && p.platformCD <= 0) g.placePlatform();
  if (d < 200 && p.specialCD <= 0) g.special();
}

