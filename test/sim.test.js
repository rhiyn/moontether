import test from 'node:test';
import assert from 'node:assert/strict';
import { Level, Body, Pip, Band, stepBody, solid, mods, DT, MID, touches, CIRCUIT_TIME, sphere, H } from '../src/core.js';
import { growTo, ext } from '../src/gen.js';
import { Bot } from './bot.js';

const top = c => c.y + c.hy;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Runs a bot up a tower. Falling puts it back on the last platform it stood on.
export function climb(seed, worlds = 5, tier = 0, log) {
  const L = new Level(); growTo(L, seed, worlds, tier);
  const b = new Body(0, 0.1, 0), pip = new Pip(), band = new Band(), link = { other: pip, band }, bot = new Bot(L);
  for (const c of L.cols) if (c.gate) c.until = 1e9;
  const goal = L.biomes[worlds].cols[0]; let t = 0, falls = {}, safe = L.biomes[0].cols[0], cols = [], n = 0, best = 0, stuckAt = 0;
  while (t < 60 * 14) {
    const M = mods([], L.biomes[Math.min(worlds - 1, Math.max(0, L.biomes.findLastIndex(q => b.y > q.y0 - 2)))].omen, tier);
    if (n++ % 6 === 0) L.near(b.x, b.y + 1, b.z, 13, cols);
    L.pose(t, b.y - 25, b.y + 25);
    const inp = bot.think(b, pip, t, M, DT);
    if (inp.toss) pip.toss(b, ...inp.toss);
    pip.step(b, L, t, DT, M, cols);
    const links = pip.st === 'stuck' ? [Object.assign(link, { len: pip.len })] : [];
    if (!links.length) { band.fresh = true; link.taut = false; }
    stepBody(b, inp, L, t, DT, M, links, cols);
    assert.ok(Number.isFinite(b.x + b.y + b.z), 'position went NaN');
    if (b.ground) { if (b.ground.hold && t - b.ground.hit > 5) b.ground.hit = t; if (b.ground !== safe && !b.ground.hold && b.ground.phase === undefined && b.ground.bridge === undefined && b.ground.kind !== 'spire') safe = b.ground; }
    for (const q of L.biomes.flatMap(x => Math.abs(x.y0 - b.y) < 80 ? x.circuits : [])) if (touches(q.a, [b, pip], []) && touches(q.b, [b, pip], [])) for (const id of q.ids) L.byId.get(id).until = t + CIRCUIT_TIME;
    const R = bot.R.r;
    if (bot.i > best) { best = bot.i; stuckAt = t; }
    if (b.y < top(safe) - 9 || t - stuckAt > 25) {
      const key = R[Math.min(bot.i, R.length - 1)]; const k = `${R[Math.max(0, Math.min(bot.i, R.length - 1) - 1)].c.look}>${key.how}/${key.c.look}`; falls[k] = (falls[k] || 0) + 1;
      if (log && t - stuckAt > 25) log(`stuck t=${t.toFixed(0)} at ${bot.i} ${k} gap=${key.gap?.toFixed(2)} dh=${key.dh?.toFixed(2)} y=${b.y.toFixed(1)} from=${R[bot.i - 1].c.look}`);
      if (log) log(`fell t=${t.toFixed(1)} ${k} i=${bot.i} y=${b.y.toFixed(1)} xz=${b.x.toFixed(1)},${b.z.toFixed(1)} safe=${safe.look}@${top(safe).toFixed(1)} ${safe.x.toFixed(1)},${safe.z.toFixed(1)} next=${key.c.look}@${top(key.c).toFixed(1)} ${key.c.x.toFixed(1)},${key.c.z.toFixed(1)}`);
      b.place(safe.x, top(safe) + 0.1, safe.z); pip.release(); bot.i = 0; stuckAt = t;
      if (Object.values(falls).reduce((a, q) => a + q, 0) > 60) return { ok: false, t, falls, y: b.y };
    }
    if (b.ground === goal) return { ok: true, t, falls };
    t += DT;
  }
  return { ok: false, t, falls, y: b.y };
}

if (process.argv[2] !== 'report') {
  test('worlds are identical from the same seed and differ between seeds', () => {
    const make = s => { const L = new Level(); growTo(L, s, 5, 3); return JSON.stringify(L.biomes); };
    assert.equal(make('a'), make('a')); assert.notEqual(make('a'), make('b'));
  });
  test('every jump on the route is inside jumping range, over 400 seeds', () => {
    for (let s = 0; s < 400; s++) {
      const L = new Level(), tier = s % 10; growTo(L, 'gap' + s, 5, tier);
      for (const [bi, b] of L.biomes.slice(0, 5).entries()) {
        const chain = [b.cols[0], ...b.route.map(r => L.byId.get(r.id)), L.biomes[bi + 1].cols[0]];
        for (let i = 1; i < chain.length; i++) {
          const p = chain[i - 1], c = chain[i], how = b.route[i - 1]?.how ?? 'jump';
          const base = q => (q.mv && q.mv.k !== 'spin' ? q.mv : q), px = base(p), cx = base(c);
          const dx = cx.x - px.x, dz = cx.z - px.z, d = Math.hypot(dx, dz), gap = d - ext(p, dx / d, dz / d) - ext(c, dx / d, dz / d);
          if (how === 'jump') { assert.ok(gap < 4.3, `seed ${s} world ${bi} step ${i}: gap ${gap.toFixed(2)}`); if (!c.mv && !p.mv) assert.ok(top(c) - top(p) < 1.75, `seed ${s} world ${bi} step ${i}: rise ${(top(c) - top(p)).toFixed(2)}`); }
          assert.ok(gap < 6, `seed ${s}: ${how} gap ${gap}`);
        }
      }
    }
  });
  test('no platform hangs in the headroom of the route, over 200 seeds', () => {
    let bad = 0, n = 0;
    for (let s = 0; s < 200; s++) {
      const L = new Level(); growTo(L, 'head' + s, 5, s % 10);
      const cols = L.cols.filter(c => c.kind !== 'bar');
      for (const c of cols) if (!c.mv && c.kind === 'plat') { n++; const q = cols.find(q => q !== c && !q.mv && q.y > c.y && q.y - q.hy < top(c) + 2.4 && sphere(q, c.x, Math.max(top(c) + 0.7, q.y - q.hy), c.z, 0.5)); if (q) bad++; }
    }
    assert.ok(bad / n < 0.0005, `${bad} of ${n} platforms have something in the way`);
  });
  test('a hanging partner is held by a gripping one, and drags a careless one', () => {
    const L = new Level(); L.add({ cols: [{ id: 1, t: 'b', x: 0, y: -0.5, z: 0, hx: 4, hy: 0.5, hz: 4, yaw: 0, cs: 1, sn: 0 }], vents: [] });
    const M = mods();
    for (const grip of [true, false]) {
      const a = new Body(3, 0, 0), b = new Body(5.2, -1, 0), la = { other: b, band: new Band() }, lb = { other: a, band: new Band() };
      const still = { x: 0, z: 0 };
      for (let i = 0, t = 0; i < 480; i++, t += DT) { stepBody(a, { ...still, grip }, L, t, DT, M, [la], L.cols); stepBody(b, still, L, t, DT, M, [lb], L.cols); }
      if (grip) { assert.ok(a.y > -0.1, 'anchor stayed up'); assert.ok(b.y < -3 && b.y > -8, `partner hangs, y=${b.y}`); assert.ok(lb.band.len < 7.4, `chain held, len=${lb.band.len}`); }
      else assert.ok(Number.isFinite(b.y) && dist(a, b) < 9, 'pair stays linked');
    }
  });
  test('reeling hauls a hanging partner up over the edge', () => {
    const L = new Level(); L.add({ cols: [{ id: 1, t: 'b', x: 0, y: -0.5, z: 0, hx: 4, hy: 0.5, hz: 4, yaw: 0, cs: 1, sn: 0 }], vents: [] });
    const M = mods(), a = new Body(1.5, 0, 0), b = new Body(5, -2, 0), la = { other: b, band: new Band() }, lb = { other: a, band: new Band() };
    let up = false;
    for (let i = 0, t = 0; i < 720 && !up; i++, t += DT) { stepBody(a, { x: 0, z: 0, grip: true, reel: true }, L, t, DT, M, [la], L.cols); stepBody(b, { x: 0, z: 0 }, L, t, DT, M, [lb], L.cols); up = !!b.ground && b.y > -0.1; }
    assert.ok(up, `partner reached the top, y=${b.y}`);
  });
  test('a bot can climb to the moon on 4 different towers (test/report.sh runs 24)', () => {
    for (let s = 0; s < 4; s++) { const r = climb('climb' + s, 5, s % 3 * 2); assert.ok(r.ok, `seed ${s}: ${JSON.stringify(r)}`); }
  });
}
if (process.argv[2] === 'report') { // node test/sim.test.js report <first seed> <last seed>
  const all = {}, a = +process.argv[3], z = +process.argv[4]; let ok = 0;
  for (let s = a; s < z; s++) { const r = climb('climb' + s, 5, s % 3 * 2, m => process.argv[5] && console.log(s, m)); ok += r.ok; for (const k in r.falls) all[k] = (all[k] || 0) + r.falls[k]; if (!r.ok) console.log(s, 'FAILED', r.t.toFixed(0) + 's', 'y=' + r.y?.toFixed(0)); else console.log(s, 'ok', r.t.toFixed(0) + 's'); }
  console.log(`${ok}/${z - a}`, JSON.stringify(all));
}
