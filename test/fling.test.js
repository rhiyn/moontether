// Each side of a chain reacts to where the other one was a moment ago. That must never feed back into a slingshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { room, dist } from './room.js';
import { rng } from '../src/core.js';

// Players run, jump, grip and reel at random. Returns the fastest speed, longest chain and furthest drift seen.
export function flail(n, lag, hz, relics, seed, sec = 20) {
  const r = room(n, lag), rnd = rng(seed), a = Array(n).fill(0), w = { side: 0, fall: 0, gap: 0, out: 0 };
  r.games[0].start({ seed: 'fling' + seed, drift: true }); r.run(0.5); for (const g of r.games) g.run.relics.push(...relics);
  r.run(sec, (i, g) => {
    if (rnd() < 0.04) a[i] = rnd() * 6.283; const b = g.b, o = r.games[i + 1]?.b;
    w.side = Math.max(w.side, Math.hypot(b.vx, Math.max(0, b.vy), b.vz)); w.fall = Math.max(w.fall, -b.vy); w.out = Math.max(w.out, Math.hypot(b.x, b.z)); if (o && g.run.falls === r.games[i + 1].run.falls) w.gap = Math.max(w.gap, dist(b, o));
    return { x: Math.cos(a[i]), z: Math.sin(a[i]), press: rnd() < 0.05, jump: true, reel: rnd() < 0.3, grip: rnd() < 0.1 };
  }, 1 / hz);
  return w;
}
if (!process.argv[2]) for (const relics of [[], ['spring']]) for (const n of [2, 4]) test(`${n} players flailing on a laggy line never get flung${relics.length ? ' (stretchy chain)' : ''}`, () => {
  for (const [lag, hz] of [[0.04, 60], [0.2, 60], [0.1, 10]]) { const w = flail(n, lag, hz, relics, n * 10 + hz); assert.ok(w.side < 40 && w.fall < 45 && w.gap < 22 && w.out < 60, `lag ${lag}, ${hz} Hz: ${JSON.stringify(w)}`); }
});
// node test/fling.test.js 4 0 sweeps 4 players over seeds 0 and 1 and prints the worst case
else { const n = +process.argv[2], worst = {}; for (let s = +process.argv[3] || 0, e = s + 2; s < e; s++) for (const lag of [0.03, 0.12, 0.25]) for (const hz of [60, 10]) for (const re of [[], ['spring']]) { const w = flail(n, lag, hz, re, s * 97 + 5, 15); for (const k in w) worst[k] = Math.max(worst[k] || 0, w[k]); } console.log(n, JSON.stringify(worst)); }
if (!process.argv[2]) test('reeling in a friend while you both fall does not hang you in the air, spinning', () => {
  for (const [lag, hz] of [[0, 60], [0.05, 60], [0.15, 60], [0.05, 15], [0.15, 15]]) for (const who of [[0], [0, 1]]) for (const steer of [0, 1]) {
    const r = room(2, lag), [a, b] = r.games.map(g => g.b); r.games[0].start({ seed: 'spin', drift: true }); r.run(0.5); for (const g of r.games) g.rule = () => {};
    a.place(300, 400, 0); b.place(304, 402, 2); a.vx = 3; b.vz = -4; r.run(lag * 2 + 0.05); const y = a.y + b.y, way = () => Math.atan2(b.z - a.z, b.x - a.x); let turns = 0, was = way();
    r.run(3, i => { if (!i && dist(a, b) > 1.5) turns += Math.abs(Math.atan2(Math.sin(way() - was), Math.cos(way() - was))) / 6.283; was = way(); return { reel: who.includes(i), x: steer * (i ? 1 : -1) }; }, 1 / hz); const fell = (y - a.y - b.y) / 2;
    const got = `lag ${lag}, ${hz} Hz, reeling ${who}, steer ${steer}: fell ${fell.toFixed(0)} m of about 105, ${turns.toFixed(1)} turns, ${dist(a, b).toFixed(1)} m apart`;
    if (process.env.SHOW) console.log(got); assert.ok(fell > 88 && turns < 3 && dist(a, b) < 9, got);
  }
});
if (!process.argv[2]) test('one fall costs one glow, even when a late packet still shows the friend in the Hush', () => {
  for (const lag of [0.03, 0.1, 0.2]) {
    const r = room(2, lag), [h, c] = r.games; h.start({ seed: 'twice' }); r.run(0.6); h.run.tide = -18; r.run(0.4);
    c.b.place(0, -30, 0); r.run(1.5); assert.equal(h.run.falls, 1, `lag ${lag}`); assert.equal(h.run.glow, 2); assert.ok(c.b.y > -2, 'back at the lantern');
  }
});
