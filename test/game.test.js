// Whole sessions with 1 to 4 players over a fake network with lag, no browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { Bot } from './bot.js';
import { DT, Pip } from '../src/core.js';
import { room, idle, dist as d } from './room.js';

for (const n of [2, 3, 4]) test(`${n} players share one world, one chain order and one clock`, () => {
  const r = room(n); r.games[0].start({ seed: 'room' }); r.run(1.5);
  const [h] = r.games;
  for (const g of r.games) {
    assert.equal(g.run.seed, 'room'); assert.equal(g.chains().length, n - 1);
    assert.ok(Math.abs(g.run.t - h.run.t) < 0.15, `clock off by ${g.run.t - h.run.t}`);
    for (const id of h.order) assert.ok(d(g.players.get(id).b, h.players.get(id).b) < 0.3, 'positions agree');
  }
});
test('walking off a shrine with a gripping partner leaves you hanging, not falling', () => {
  const r = room(2); r.games[0].start({ seed: 'hang', drift: true }); r.run(1);
  r.run(4, i => (i === 0 ? { grip: true } : { x: 1 }));
  const [a, b] = r.games.map(g => g.b);
  assert.ok(a.y > -0.2, 'anchor holds'); assert.ok(d(a, b) < 9, `chain holds under lag, stretched to ${d(a, b).toFixed(1)}`);
});
test('losing the middle player joins the two ends', () => {
  const r = room(3); r.games[0].start({ seed: 'mid' }); r.run(0.5);
  for (const i of [0, 2]) r.games[i].removePlayer(1);
  r.run(0.5); assert.equal(r.games[0].chains().length, 1); assert.deepEqual([r.games[0].chains()[0].a, r.games[0].chains()[0].b], [0, 2]);
});
test('late joiners get the whole run, and stardust counts once', () => {
  const r = room(2); r.games[0].start({ seed: 'late' }); r.run(0.3);
  const [h, c] = r.games, id = h.level.biomes[0].motes[0].id;
  h.judge(0, { k: 'mote', id }); h.judge(1, { k: 'mote', id }); r.run(0.3);
  assert.equal(h.run.dust, 1); assert.equal(c.run.dust, 1);
  const g = new Game({ host: false }); g.me = 1; g.addPlayer(0, 'a'); g.addPlayer(1, 'b'); g.begin(JSON.parse(JSON.stringify(h.snapshot())));
  assert.ok(g.run.motes.has(id)); assert.equal(g.level.cols.length, h.level.cols.length);
});
test('the host ignores junk from clients', () => {
  const r = room(2); r.games[0].start({ seed: 'junk' }); r.run(0.2); const h = r.games[0], y = h.players.get(1).b.y;
  for (const ev of [null, 5, { k: 'over', win: true }, { k: 'relic', id: 'dawn' }, { k: 'mote', id: 'x' }, { k: 'crumble', id: 1e9 }, { k: 'toss', to: 0, v: [NaN, 1, 1] }, { k: 'toss', to: 0, v: 'abc' }]) h.judge(1, ev);
  h.read(1, [NaN, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1]); h.read(1, 'x'); h.read(9, []);
  assert.equal(h.run.over, null); assert.equal(h.run.dust, 0); assert.equal(h.run.relics.length, 0); assert.ok(Number.isFinite(y));
});
test('the Hush takes a glow, then ends the run', () => {
  const r = room(1), g = r.games[0]; g.start({ seed: 'sink', tier: 9 }); assert.equal(g.run.glow, 1);
  g.b.place(0, -30, 0); r.run(0.1); assert.equal(g.run.glow, 0); assert.ok(g.b.y > -2, 'back at the lantern');
  g.b.place(0, -30, 0); r.run(0.1); assert.equal(g.run.over.win, false);
});
test('a full solo run: five worlds, four relics, one moon', () => {
  const g = new Game(); g.addPlayer(0, 'solo'); g.start({ seed: 'full1', drift: true });
  const bot = new Bot(g.level); let falls = 0, t = 0; g.on = k => { if (k === 'fall') { falls++; bot.i = 0; } };
  while (!g.run.over && t < 900) {
    const M = g.mods(), w = g.worldAt(g.b.y); let inp;
    bot.lvl = g.level;
    if (w.idx > g.run.gate && g.b.ground?.kind === 'shrine') { const p = w.summit ? { x: 0, z: 0 } : w.pads[1], dx = p.x - g.b.x, dz = p.z - g.b.z, l = Math.hypot(dx, dz) || 1; inp = l > 0.4 ? { x: dx / l, z: dz / l } : { x: 0, z: 0 }; }
    else { inp = bot.think(g.b, g.pip, g.run.t, M, DT * 2); if (inp.toss) inp.aim = { x: inp.toss[0], y: inp.toss[1], z: inp.toss[2] }; inp.toss = !!inp.toss; }
    g.tick(DT * 2, { ...idle(), ...inp }); t += DT * 2;
  }
  assert.ok(g.run.over?.win, `reached y=${g.b.y.toFixed(0)} after ${t.toFixed(0)}s, ${falls} falls, relics ${g.run.relics}`);
  assert.equal(g.run.relics.length, 4); assert.ok(g.run.dust > 0); assert.ok(g.score() > 3000);
});
test('two players light a lantern, share a relic and reach the moon together', () => {
  const r = room(2), seen = [[], []]; r.games.forEach((g, i) => (g.on = k => seen[i].push(k))); r.games[0].start({ seed: 'duo', drift: true }); r.run(0.5);
  const put = (x, y, z) => r.games.forEach((g, i) => g.b.place(x + i * 0.6, y + 0.05, z)), [h, c] = r.games;
  let l = h.level.biomes[0].lanterns.find(q => q.id === 1); put(l.x, l.y, l.z); r.run(0.6);
  for (const g of r.games) assert.equal(g.run.at, 1);
  for (let k = 1; k < 5; k++) {
    const w = h.level.biomes[k], p = w.pads[0];
    r.games[0].b.place(p.x, w.y0 + 0.05, p.z); r.games[1].b.place(p.x + 4, w.y0 + 0.05, p.z); r.run(2); assert.equal(h.run.relics.length, k - 1, 'one player alone cannot choose');
    put(p.x, w.y0, p.z); r.run(2.2);
    for (const g of r.games) { assert.equal(g.run.relics.length, k); assert.equal(g.run.gate, k); assert.equal(g.run.at, k * 2); }
  }
  assert.deepEqual(h.run.relics, c.run.relics);
  put(0, h.level.biomes[5].y0, 0); r.run(2.5);
  for (const g of r.games) assert.ok(g.run.over?.win); for (const s of seen) for (const k of ['lantern', 'relic', 'over']) assert.ok(s.includes(k), k);
});
test('every tap of jump counts on any screen, and just before landing', () => {
  for (const hz of [30, 60, 144, 165, 240]) {
    const r = room(1), g = r.games[0]; let jumps = 0, taps = 0; g.start({ seed: 'tap', drift: true }); r.run(1, null, 1 / hz);
    for (let i = 0; i < 40; i++) {
      r.run(0.9 + i * 0.0013, null, 1 / hz); assert.ok(g.b.ground, 'standing'); taps++;
      g.tick(1 / hz, { ...idle(), press: true, jump: true }); r.run(0.05, () => ({ jump: true }), 1 / hz); if (g.b.vy > 5) jumps++;
    }
    assert.equal(jumps, taps, `${hz} Hz: ${jumps} of ${taps} taps jumped`);
  }
  const r = room(1), g = r.games[0]; g.start({ seed: 'tap', drift: true }); r.run(1); const y = g.b.y;
  g.b.place(g.b.x, y + 0.32, g.b.z); g.tick(1 / 60, { ...idle(), press: true, jump: true }); let top = 0; r.run(0.5, () => { top = Math.max(top, g.b.y - y); return { jump: true }; });
  assert.ok(top > 1, 'a press just before landing jumps on landing');
});
test('Pip goes where he is thrown, catches near misses, and a miss is free', () => {
  const lvl = c => ({ cols: [c] }), M = { reach: 10, grip: 1 }, b = { x: 0, y: 5, z: 0, yaw: 0, ground: null };
  const thin = { t: 'b', x: 8, y: 6, z: 0, hx: 1, hy: 0.2, hz: 1, cs: 1, sn: 0 };
  const fly = (dy, times = 1) => { const p = new Pip(); let r; for (let k = 0; k < times; k++) { const l = Math.hypot(8, dy); assert.ok(p.toss(b, 8 / l, dy / l, 0), 'throw ' + k); r = null; for (let i = 0; i < 90 && p.st === 'fly'; i++) r = p.step(b, null, 0, DT, M, lvl(thin).cols) || r; } return { p, r }; };
  assert.equal(fly(0).r, 'stick'); assert.equal(fly(0.55).r, 'stick');
  const miss = fly(-3, 3); assert.equal(miss.p.st, 'back'); assert.equal(miss.p.charge, 1); // three misses in a row without landing
});
