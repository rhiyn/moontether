// node test/trace.js <seed> <tier> <from-look> <how>: prints the bot's first failed crossing of that kind
import { Level, Body, Pip, Band, stepBody, mods, DT } from '../src/core.js';
import { growTo } from '../src/gen.js';
import { Bot } from './bot.js';
const [, , seed, tier, from, how, y] = process.argv;
const L = new Level(); growTo(L, seed, 5, +tier); for (const c of L.cols) if (c.gate) c.until = 1e9;
const bot = new Bot(L), R = bot.route, i = R.findIndex((r, k) => k && R[k - 1].c.look === from && r.how === how && r.c.y > (y || 0)), p = R[Math.max(0, i - (+process.argv[7] || 2))].c, b = new Body(p.x, p.y + p.hy + 0.1, p.z), pip = new Pip(), band = new Band(), link = { other: pip, band }, cols = [];
console.log('route', R.slice(i - 2, i + 2).map(r => `${r.how}/${r.c.look} top=${(r.c.y + r.c.hy).toFixed(1)} r=${r.c.r ?? r.c.hx} gap=${r.gap?.toFixed(1)} dh=${r.dh?.toFixed(1)}`));
for (let t = 0, n = 0; t < 7; t += DT, n++) {
  const M = mods(); L.near(b.x, b.y + 1, b.z, 13, cols); L.pose(t, b.y - 25, b.y + 25);
  const inp = bot.think(b, pip, t, M, DT), T = R[bot.i].c; if (inp.toss) console.log('  TOSS', t.toFixed(2), pip.st, pip.charge, inp.toss.map(v=>v.toFixed(2)).join(' '), pip.toss(b, ...inp.toss)); const e = pip.step(b, L, t, DT, M, cols);
  const links = pip.st === 'stuck' ? [Object.assign(link, { len: pip.len })] : []; if (!links.length) { band.fresh = true; link.taut = false; }
  stepBody(b, inp, L, t, DT, M, links, cols);
  if (n % 12 === 0) console.log(t.toFixed(2), 'i', bot.i - i, 'h', (b.y - T.y - T.hy).toFixed(2), 'd', Math.hypot(b.x - T.x, b.z - T.z).toFixed(2), 'v', b.vx.toFixed(1), b.vy.toFixed(1), b.vz.toFixed(1), b.ground?.look || '-', b.grip ? 'GRIP' : '', 'pip', pip.st, 'stam', b.stam.toFixed(2), inp.reel ? 'reel' : '', b.ev.join()); 
  b.ev.length = 0;
}
