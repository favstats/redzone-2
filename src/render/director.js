// The camera as one unbroken take: menu to fight, boss entrances, the kill, and the end.
// It only ever decides where to look and how fast time runs; the rules never know it exists.
import * as THREE from 'three';
import { S, wx, wz } from './kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cl = (v) => Math.max(0, Math.min(1, v)), ease = (v) => { v = cl(v); return v * v * v * (v * (v * 6 - 15) + 10); };
const bez = (o, a, b, c, d, t) => { const u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t; return o.set(a.x * k0 + b.x * k1 + c.x * k2 + d.x * k3, a.y * k0 + b.y * k1 + c.y * k2 + d.y * k3, a.z * k0 + b.z * k1 + c.z * k2 + d.z * k3); };
export const SPOT = { X: 6.2, Z: -3.6, x: 6.2 / S + 800, y: -3.6 / S + 520 }; // where the Captain stands on the title screen

const height = (e) => e.r * S * (e.bossType === 'titan' ? 4.4 : 3.3);
export class Director {
  constructor() { this.a = V(); this.b = V(); this.p0 = V(); this.l0 = V(); this.pos = V(); this.look = V(); this.clear(); }
  clear() { this.cut = null; this.lastAt = -99; this.lastKills = 0; this.over = 0; }
  get kind() { return this.cut?.kind; }
  // How fast the simulation should run right now.
  get rate() { const c = this.cut; if (!c) return 1; if (c.kind === 'boss') return 1 - 0.93 * this.w; if (c.kind === 'kill') return c.t < 1.5 ? 0.26 : 0.26 + 0.74 * cl((c.t - 1.5) / 0.4); if (c.kind === 'last') return c.t < 0.75 ? 0.32 : 0.32 + 0.68 * cl((c.t - 0.75) / 0.3); return 1; }
  get w() { const c = this.cut; return c ? ease(c.t / c.in) * (1 - ease((c.t - c.dur + c.out) / c.out)) : 0; }
  intro(cam, look) { this.cut = { kind: 'intro', t: 0, dur: 2.9, in: 1, out: 1 }; this.p0.copy(cam); this.l0.copy(look); }
  // Walks round the boss for a clear view first, as close to the Captain's side as it can get.
  boss(e, player, sight) {
    const x = wx(e.x), z = wz(e.y), h = height(e), D = 3.2 + h * 1.42, side = Math.random() < 0.5 ? -1 : 1, c = (this.cut = { kind: 'boss', e, t: 0, dur: 3.7, in: 0.85, out: 0.9, side, yaw: Math.atan2(player.z - z, player.x - x), y: 1.0, D });
    if (sight) { const b = sight.angle(x, z, h, D, c.yaw, [side * 1.45, side * 0.9, side * 0.4]); c.yaw = b.yaw; c.y = b.y; c.D = b.D; }
  }
  kill(x, z, h) { this.cut = { kind: 'kill', x, z, h, t: 0, dur: 2.1, in: 0.4, out: 0.8 }; }
  last(x, z, now, kills) { if (this.cut || now - this.lastAt < 25 || kills - this.lastKills < 12) return; this.lastAt = now; this.lastKills = kills; this.cut = { kind: 'last', x, z, h: 1, t: 0, dur: 1.25, in: 0.3, out: 0.55 }; }
  skip() { const c = this.cut; if (c && c.t > 0.25 && (c.kind === 'boss' || c.kind === 'intro')) c.fast = true; }
  step(raw) { const c = this.cut; if (!c) return; c.t += raw * (c.fast ? 4.5 : 1); if (c.t >= c.dur) this.cut = null; }
  // Returns true when it has written this frame's camera into pos and look.
  frame(gfx, player) {
    const c = this.cut; if (!c) return false; const g = gfx.goalPos, l = gfx.goalLook;
    if (c.kind === 'intro') {
      const { X, Z } = SPOT, k = ease(c.t / c.dur); bez(this.pos, this.p0, this.a.set(X + 0.6, 1.15, Z + 4.4), this.b.set(X + 3.2, 7.5, Z + 7.5), g, k); const m = ease(c.t / 1.1); this.look.copy(this.l0).lerp(this.a.set(X, 1.55, Z), m).lerp(l, ease((c.t - 0.7) / (c.dur - 0.7))); return true;
    }
    const w = this.w;
    if (c.kind === 'boss') {
      const e = c.e, x = wx(e.x), z = wz(e.y), h = height(e), dx = Math.cos(c.yaw), dz = Math.sin(c.yaw), s = c.side * (1.9 - c.t * 0.55); this.a.set(x + dx * c.D - dz * s, c.y + c.t * 0.12, z + dz * c.D + dx * s); this.b.set(x, h * 0.54, z);
    } else { const dx = player.x - c.x, dz = player.z - c.z, q = Math.hypot(dx, dz) || 1, D = c.kind === 'kill' ? 8 + c.h * 3.6 : 9; this.a.set(c.x + dx / q * D * 0.6, c.kind === 'kill' ? 5 + c.h * 2 : 8, c.z + D * 0.85); this.b.set(c.x, 0.6, c.z); }
    const k = w * (c.kind === 'boss' ? 1 : c.kind === 'kill' ? 0.62 : 0.30); this.pos.copy(g).lerp(this.a, k); this.look.copy(l).lerp(this.b, k); return true;
  }
  // After the Captain falls the camera lets go: up, back and slowly round.
  death(raw, x, z) { const t = (this.over += raw), k = ease(t / 9), a = 0.9 + t * 0.085, r = 4.6 + k * 9.5, y = 2.4 + k * 9.0; this.pos.set(x + Math.sin(a) * r, y, z + Math.cos(a) * r); const s = r * 0.24 * ease((t - 1.4) / 2.5); this.look.set(x - Math.cos(a) * s, 0.3, z + Math.sin(a) * s); }
}
