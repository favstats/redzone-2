// Can the camera see it? Rough solid shapes are enough: every wall has a footprint and a height.
import { insideWall } from '../sim/level.js';
import { S, wx, wz, HZ } from './kit.js';

const TALL = { container: 2.6, wreck: 2.6, bags: 1.1, pillar: 4.2, silo: 4.6, pipes: 1.2, tent: 2.6, ambulance: 2.5, boat: 3.8, crate: 1.8, wagon: 3.7, edge: 3.5, gate: 4.4 }, ROUND = { rock: 2.0, crystal: 3.0, root: 2.4 };
export const tall = (w) => (w.top ? 5.2 : w.kind === 'crate' && w.low ? 1.1 : TALL[w.kind] ?? (ROUND[w.kind] || 2.5) * (w.r || 40) * S);

// `posts` are loose bodies in the way: { x, z, r, h } in world units; a `big` one hides everything behind it.
export class Sight {
  constructor(level, posts = []) { this.level = level; this.posts = posts; }
  solid(x, y, z, pad = 0) { const px = x / S + 800, py = z / S + 520; for (const w of this.list || this.level.near(px)) if (y < tall(w) && insideWall(w, px, py, pad / S)) return true; return false; }
  // 0 = clear, 1 = something solid between the two points, a little for each body in between.
  blocked(ax, ay, az, bx, by, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.45); let soft = 0; const hit = this.posts.length ? new Set() : null;
    for (let i = 0; i < n; i++) { const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t; if (this.solid(x, y, z, 0.15)) return 1; for (const p of this.posts) if (y < p.h && !hit.has(p) && Math.hypot(x - p.x, z - p.z) < p.r) { if (p.big) return 1; hit.add(p); soft += 0.3; } }
    return Math.min(0.9, soft);
  }
  // The best place to film something `h` tall at (x, z) from about `D` away, starting from the bearing `yaw`.
  // `path` gives the camera's sideways drift at the start, middle and end of the shot.
  angle(x, z, h, D, yaw, path) {
    let best = null; const west = wx(0) + 1, wide = h * 0.3, tries = []; const px = x / S + 800, py = z / S + 520, reach = (D + 4) / S; this.list = null; const set = new Set(); for (let q = px - reach; q <= px + reach + 200; q += 200) for (const w of this.level.near(q)) if (Math.hypot(w.x - px, w.y - py) < reach + (w.r || Math.hypot(w.w, w.h) / 2)) set.add(w); this.list = [...set];
    for (const y of [1.0, 2.4, 4.6]) for (const far of [1, 0.78]) for (let i = 0; i < 17; i++) { const off = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 0.2; tries.push({ yaw: yaw + off, y, D: D * far, cost: Math.abs(off) * 0.7 + (y - 1) * 0.35 + (1 - far) * 1.5 }); }
    const until = performance.now() + 10; tries.sort((a, b) => a.cost - b.cost); // nicest first, so a clear one ends the search
    for (const t of tries) {
      if (best && (t.cost >= best.cost || performance.now() > until)) break; const c = Math.cos(t.yaw), s = Math.sin(t.yaw), y = t.y;
      for (const q of path) {
        const cx = x + c * t.D - s * q, cz = z + s * t.D + c * q, see = (tx, ty, tz, k) => { if (!best || t.cost < best.cost) t.cost += this.blocked(cx, y, cz, tx, ty, tz) * k; };
        if (Math.abs(cz) > HZ - 0.4 || cx < west) t.cost += 4; if (this.solid(cx, y - 0.6, cz, 1.3)) t.cost += 5; see(x, h * 0.82, z, 6); see(x, h * 0.45, z, 3); see(x - s * wide, h * 0.6, z + c * wide, 1.5); see(x + s * wide, h * 0.6, z - c * wide, 1.5);
      }
      if (!best || t.cost < best.cost) best = t;
    }
    return best;
  }
}
