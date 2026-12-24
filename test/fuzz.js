// Random play all over the tower, looking for anything that should never happen: node test/fuzz.js <first seed> <last seed>
import { room } from './room.js';
import { rng, sphere, solid, RELICS, R, H, clamp } from '../src/core.js';
export function fuzz(seed, sec = 25) {
  const rnd = rng(seed * 7919 + 3), n = 1 + seed % 4, r = room(n, 0.02 + rnd() * 0.12), bad = {}, a = Array(n).fill(0), still = Array(n).fill(0), deep = Array(n).fill(0), last = [];
  const note = (k, x) => { bad[k] ??= x; };
  r.games[0].start({ seed: 'fuzz' + seed, tier: seed % 10, mode: seed % 3 ? 'climb' : 'endless' }); r.run(0.4);
  const rel = Object.keys(RELICS).filter(() => rnd() < 0.3); for (const g of r.games) g.run.relics.push(...rel);
  for (let k = 0; k < 5; k++) {
    const h = r.games[0]; if (h.run.over) break;
    const at = Math.floor(rnd() * 5); for (const g of r.games) { while (g.level.biomes.at(-1).idx < Math.min(at + 1, g.last)) { g.run.at += 2; g.grow(); } g.run.at = 0; }
    const W = h.level.biomes[at], c = W.route[Math.floor(rnd() * W.route.length)], p = h.level.byId.get(c.id); for (const g of r.games) { g.run.tide = p.y - 15; g.run.gate = 9; for (const q of g.level.cols) if (q.gate) q.until = 1e9; g.b.place(p.x, p.y + p.hy + 0.1 + g.me, p.z); }
    r.run(sec / 5, (i, g, t) => {
      const b = g.b; if (rnd() < 0.04) a[i] = rnd() * 6.283;
      if (![b.x, b.y, b.z, b.vx, b.vy, b.vz, b.stam].every(Number.isFinite)) note('NaN', t);
      const d = Math.max(0, ...g.cols.filter(q => q.kind !== 'bar' && solid(q, g.run.t)).map(q => sphere(q, b.x, b.y + H / 2, b.z, R)));
      deep[i] = d > 0.3 ? deep[i] + 1 : 0; if (deep[i] > 60) note('inside a platform', `${g.me} ${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)}`);
      const free = !b.ground && !b.grip && !b.taut && Math.abs(b.vy) < 0.5; still[i] = free ? still[i] + 1 : 0; if (still[i] > 90) note('stuck in the air', `touch ${b.touch?.c.look} at ${b.y.toFixed(1)}`);
      if (Math.hypot(b.x, b.z) > 120) note('flung', Math.hypot(b.x, b.z));
      return { x: Math.cos(a[i]), z: Math.sin(a[i]), press: rnd() < 0.06, jump: rnd() < 0.7, reel: rnd() < 0.35, grip: rnd() < 0.2, toss: rnd() < 0.05, dash: rnd() < 0.05, aim: { x: Math.cos(a[i]) * 0.6, y: 0.8, z: Math.sin(a[i]) * 0.6 } };
    });
  }
  r.run(1); const [h, ...cs] = r.games;
  for (const c of cs) { for (const k of ['glow', 'falls', 'at', 'gate', 'dust', 'slain']) if (h.run[k] !== c.run[k]) note('out of step', `${k} ${h.run[k]} / ${c.run[k]}`); if (!!h.run.over !== !!c.run.over) note('out of step', 'over'); }
  return { n, bad };
}
if (process.argv[2]) { const all = {}; for (let s = +process.argv[2]; s < +process.argv[3]; s++) { let q; try { q = fuzz(s); } catch (e) { q = { n: 1 + s % 4, bad: { crash: e.stack.split('\n').slice(0, 3).join(' ') } }; } for (const k in q.bad) (all[k] ||= []).push(`seed ${s}, ${q.n}p: ${q.bad[k]}`); } console.log('seeds', process.argv[2], 'to', process.argv[3], Object.keys(all).length ? all : 'clean'); }
