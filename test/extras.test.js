// Lost stars, sky events, streaks and the newer relics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { room } from './room.js';
import { Game } from '../src/game.js';
import { cometAt, SKY, sphere, Level } from '../src/core.js';
import { growTo, ext } from '../src/gen.js';

const start = (n, o = {}) => { const r = room(n); r.games[0].start({ seed: 'extra', drift: true, ...o }); r.run(0.5); return r; };
const all = (r, f) => r.games.forEach(f), put = (r, x, y, z) => all(r, (g, i) => g.b.place(x + i * 0.5, y + 0.05, z));

test('every world has a lost star on a ledge you can jump to', () => {
  for (let s = 0; s < 150; s++) { const L = new Level(); growTo(L, 'stray' + s, 5, s % 10); for (const b of L.biomes.slice(0, 5)) {
    assert.ok(b.stray, `seed ${s} world ${b.idx}`); const c = L.byId.get(b.idx * 1000 + 900), y = c.y + c.hy;
    assert.ok(b.route.some(q => { const p = L.byId.get(q.id), d = Math.hypot(p.x - c.x, p.z - c.z), up = y - p.y - p.hy; return up > 0 && up < 1.5 && d - ext(p, (c.x - p.x) / d, (c.z - p.z) / d) - c.r < 3; }), 'reachable');
    for (const w of L.biomes) for (const o of w.cols) if (o.look === 'vent' || o.look === 'cap') assert.ok(Math.hypot(o.x - c.x, o.z - c.z) > o.r + c.r + 1 || c.y < o.y || c.y > o.y + 10, `seed ${s} world ${b.idx}: the ledge caps a ${o.look}`);
  } }
});
test('a lost star follows you, goes back if you fall, and is saved at a lantern', () => {
  const r = start(2), [h, c] = r.games, s = h.level.biomes[0].stray, l = h.level.biomes[0].lanterns.find(q => q.id === 1);
  put(r, s.x, s.y, s.z); r.run(0.5); all(r, g => assert.deepEqual(g.run.strays.map(q => q.id), [0]));
  put(r, 0, -40, 0); r.run(0.6); all(r, g => { assert.equal(g.run.falls, 1); assert.equal(g.run.strays.length, 0); });
  put(r, s.x, s.y, s.z); r.run(0.5); const dust = h.run.dust; put(r, l.x, l.y, l.z); r.run(0.6);
  all(r, g => { assert.deepEqual(g.run.saved, [0]); assert.equal(g.run.strays.length, 0); assert.ok(g.run.dust >= dust + 15); }); assert.equal(h.run.dust, c.run.dust);
  put(r, s.x, s.y, s.z); r.run(0.5); assert.equal(h.run.strays.length, 0, 'only once');
});
test('the golden comet can be caught once, and pays both players', () => {
  const r = start(2), [h, c] = r.games, dust = h.run.dust; h.emit({ k: 'sky', s: { kind: 'comet', n: 1, t: h.run.t, y: h.b.y, seed: 1, r: 9, a: 0, d: 1 }, next: 1e9 }); r.run(0.3);
  r.run(0.2, (i, g) => { if (i) { const p = cometAt(g.run.sky, g.run.t, {}); g.b.place(p.x, p.y, p.z); } }); r.run(0.4);
  all(r, g => { assert.ok(g.run.sky.got); assert.ok(g.run.dust >= dust + 20 && g.run.dust < dust + 30, `dust ${g.run.dust}`); }); assert.equal(h.run.dust, c.run.dust);
});
test('falling stars land in the same place for everyone, knock you, and leave stardust', () => {
  const r = start(2), [h, c] = r.games, seen = []; c.on = k => seen.push(k); const p = h.level.byId.get(h.level.biomes[0].route[5].id); put(r, p.x, p.y + p.hy, p.z); r.run(0.3);
  h.emit({ k: 'sky', s: { kind: 'meteors', n: 3, t: h.run.t, y: h.b.y, seed: 7 }, next: 1e9 }); r.run(0.2);
  assert.ok(h.rocks.length > 8); assert.deepEqual(h.rocks.map(m => [m.id, m.x, m.z, m.t]), c.rocks.map(m => [m.id, m.x, m.z, m.t]));
  for (const m of h.rocks) assert.ok(h.level.near(m.x, m.y, m.z, 2).some(q => sphere(q, m.x, m.y + 0.1, m.z, 0.3)), 'lands on something');
  const late = new Game({ host: false }); late.me = 1; late.addPlayer(0, 'a'); late.addPlayer(1, 'b'); late.begin(JSON.parse(JSON.stringify(h.snapshot()))); assert.equal(late.rocks.length, h.rocks.length, 'late joiners see them too');
  r.run(SKY.meteors + 1, (i, g) => { if (!i) return; const m = g.rocks.find(q => !q.down); if (m) g.b.place(m.x + 0.3, m.y + 0.02, m.z); });
  assert.ok(seen.includes('meteor') && seen.includes('knock')); const m = h.rocks[0], dust = h.run.dust; c.b.place(m.x, m.y + 0.05, m.z); r.run(0.4); if (!h.run.motes.has(m.id)) assert.fail('loot'); assert.equal(h.run.dust, c.run.dust); assert.ok(h.run.dust >= dust);
});
test('things happen in the sky on a real climb, and a surge only comes with room to run', () => {
  const kinds = {};
  for (let s = 0; s < 6; s++) { const g = new Game(), seen = []; g.addPlayer(0, 'a'); g.start({ seed: 'sky' + s }); g.on = (k, d) => k === 'sky' && seen.push([d.s.kind, g.b.y - g.run.tide, g.run.rise]);
    const w = g.level.biomes[0], c = g.level.byId.get(w.route[8].id); for (let i = 0; i < 60 * 60 * 5; i++) { g.b.place(c.x, c.y + c.hy + 0.02, c.z); g.run.tide = Math.min(g.run.tide, c.y - 14); g.tick(1 / 60, { x: 0, z: 0, aim: { x: 0, y: 1, z: 0 } }); }
    assert.ok(seen.length >= 4 && seen.length <= 8, `${seen.length} events in five minutes`);
    for (const [k, room, rise] of seen) { kinds[k] = (kinds[k] || 0) + 1; if (k === 'surge') assert.ok(room >= 12 && rise, `surge with ${room.toFixed(1)} m of room`); } }
  for (const k of ['meteors', 'comet', 'surge']) assert.ok(kinds[k], `no ${k}: ${JSON.stringify(kinds)}`); if (process.env.SHOW) console.log(kinds);
});
test('streaks multiply stardust and end when you stop', () => {
  const g = start(1).games[0]; const ids = g.level.biomes.flatMap(b => b.motes).map(m => m.id); for (let i = 0; i < 12; i++) g.judge(0, { k: 'mote', id: ids[i] });
  assert.equal(g.run.combo, 12); assert.equal(g.run.dust, 9 + 3 * 2); g.run.t += 9; g.judge(0, { k: 'mote', id: ids[20] }); assert.equal(g.run.combo, 1); assert.equal(g.run.dust, 16); assert.equal(g.run.bestCombo, 12);
});
test('Second Breath forgives one fall per world, and Glass Heart caps your glow', () => {
  const r = start(1, { drift: false }), g = r.games[0], sink = () => { g.b.place(0, -40, 0); r.run(0.1); }; g.run.relics.push('breath');
  sink(); assert.equal(g.run.glow, 3); sink(); assert.equal(g.run.glow, 2); g.run.relics.push('glass'); g.run.glow = 1; const l = g.level.biomes[1].lanterns[0]; g.b.place(l.x, l.y + 0.05, l.z); r.run(0.2); assert.equal(g.run.at, 2); assert.equal(g.run.glow, 1);
});
test('Comet Dash works once per jump, and Paper Wings glide', () => {
  const fly = (relic, inp) => { const r = start(1), g = r.games[0]; if (relic) g.run.relics.push(relic); g.b.place(200, 300, 0); r.run(1, (_, q, t) => inp(t)); return g.b; };
  const none = fly(null, () => ({ dash: true, x: 1 })), dash = fly('dash', () => ({ dash: true, x: 1 })); assert.ok(dash.x > none.x + 3, `${dash.x} ${none.x}`); assert.ok(dash.x < none.x + 13, 'only once');
  assert.ok(fly('wings', () => ({ jump: true })).y > 294.5); assert.ok(fly('wings', () => ({})).y < 288);
});
test('the host ignores made-up lost stars and comets', () => {
  const h = start(2).games[0]; for (const ev of [{ k: 'stray', id: 'x' }, { k: 'stray', id: 99 }, { k: 'stray', id: -1 }, { k: 'stray' }, { k: 'comet' }, { k: 'sky', s: {} }]) h.judge(1, ev);
  assert.equal(h.run.strays.length, 0); assert.equal(h.run.dust, 0); assert.equal(h.run.sky, null);
});
