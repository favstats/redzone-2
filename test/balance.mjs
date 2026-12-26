// Difficulty report: node test/balance.mjs [firstSeed] [count]. SLOP is how sloppy the bot's aim is, in px.
import { Game } from '../src/sim/game.js';
import { bot, rng } from './bot.js';
const [a = 1, n = 4] = process.argv.slice(2).map(Number); const slop = Number(process.env.SLOP ?? 40);
for (let s = a; s < a + n; s++) {
  const g = new Game({ random: rng(s * 31) }); g.start(); let hurt = 0; g.on((t, d) => { if (t === 'hurt') hurt += d.dmg; });
  for (let t = 0; t < 1300 && g.playing; t += 1 / 60) { bot(g); g.input.aimX += Math.sin(t * 7) * slop; g.input.aimY += Math.cos(t * 5) * slop; g.update(1 / 60); }
  console.log(`seed ${s} wave ${g.wave}${g.playing ? '+' : ''} kills ${g.kills} dmgTaken ${hurt} score ${g.score}`);
}
