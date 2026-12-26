// Per-wave pressure on the player: node test/curve.mjs
import { Game } from '../src/sim/game.js'; import { bot, rng } from './bot.js';
const seed = Number(process.argv[2] || 1), g = new Game({ random: rng(seed * 31) }); g.start(); const k = {}, h = {};
g.on((t, d) => { if (t === 'kill') k[g.wave] = (k[g.wave] || 0) + 1; if (t === 'hurt') h[g.wave] = (h[g.wave] || 0) + d.dmg; });
for (let t = 0; t < 1200 && g.wave < 19; t += 1 / 60) { g.player.hp = Math.max(g.player.hp, 60); bot(g); g.input.aimX += Math.sin(t * 7) * 40; g.input.aimY += Math.cos(t * 5) * 40; g.update(1 / 60); }
console.log(JSON.stringify({ k, h }));
