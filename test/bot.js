// Plays the solo game: used by the tests to prove a tower can be climbed, and in the browser with ?bot.
import { solid, pose, clamp, MID, PHASE } from '../src/core.js';

const at = (c, t) => { if (!c.mv) return c; const g = { ...c, mv: c.mv }; pose(g, t); return g; };
const top = c => c.y + c.hy;
// Closest point of c's top face to (x,z), pulled in from the rim by m.
function rim(c, x, z, m) {
  const dx = x - c.x, dz = z - c.z;
  if (c.t === 'c') { const r = Math.hypot(dx, dz) || 1, k = Math.min(1, Math.max(0.05, c.r - m) / r); return { x: c.x + dx * k, z: c.z + dz * k }; }
  const lx = clamp(dx * c.cs - dz * c.sn, -Math.max(0, c.hx - m), Math.max(0, c.hx - m)), lz = clamp(dx * c.sn + dz * c.cs, -Math.max(0, c.hz - m), Math.max(0, c.hz - m));
  return { x: c.x + lx * c.cs + lz * c.sn, z: c.z - lx * c.sn + lz * c.cs };
}
export class Bot {
  constructor(lvl) { this.lvl = lvl; this.i = 0; this.wait = 0; this.held = 0; }
  get route() {
    const L = this.lvl;
    return L.biomes.flatMap(b => [{ id: b.cols[0].id, how: 'jump' }, ...b.route]).map(r => ({ ...r, c: L.byId.get(r.id) }));
  }
  think(b, pip, t, M, dt) {
    const L = this.lvl, R = this.R?.n === L.biomes.length ? this.R.r : (this.R = { n: L.biomes.length, r: this.route }).r;
    const inp = { x: 0, z: 0, jump: false, press: false, grip: false, reel: false, toss: null };
    const on = b.ground;
    if (on) { const k = R.findIndex(r => r.c === on); if (k >= 0) { if (k + 1 !== this.i) this.wait = 0; this.i = k + 1; } }
    if (b.bounced) { const k = R.findIndex(r => r.c === b.bounced); if (k >= this.i) this.i = k + 1; b.bounced = null; }
    const v = (L.vents || []).find(v => Math.hypot(b.x - v.x, b.z - v.z) < v.r && b.y > v.y - 0.6 && b.y < v.y + v.h + 2);
    if (v) { const k = R.findIndex(r => r.c.look === 'vent' && r.c.x === v.x && r.c.z === v.z); if (k >= 0 && k + 1 > this.i) this.i = k + 1; }
    if (this.i >= R.length) { inp.done = true; return inp; }
    const T = R[this.i], c = T.c; this.wait += dt;
    const go = (x, z, k = 4) => { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); const s = Math.min(1, d * k); inp.x = d > 1e-3 ? dx / d * s : 0; inp.z = d > 1e-3 ? dz / d * s : 0; return d; };
    const bar = b.ground && L.near(b.x, b.y, b.z, 3).find(q => q.kind === 'bar');
    const dodge = bar && Math.abs((b.x - bar.x) * bar.cs - (b.z - bar.z) * bar.sn) < 1.5;

    if (!on && !b.grip) { // airborne: steer for the landing
      const f = at(c, t + 0.25), p = rim(f, b.x, b.z, Math.min(0.9, (f.r || Math.min(f.hx, f.hz)) * 0.8));
      if (T.how === 'vent' && v && b.y < top(c) + 0.5) go(v.x - b.vx * 0.2, v.z - b.vz * 0.2);
      else go(p.x - b.vx * 0.12, p.z - b.vz * 0.12);
      inp.jump = true;
      if (T.how === 'post' && b.touch?.c === c) inp.grip = true;
      if (T.how === 'wall' || pip?.st === 'stuck') {
        if (pip?.st === 'stuck') { inp.reel = true; go(c.x, c.z); if (b.y > top(c) - 0.1) inp.toss = [0, 1, 0]; else if (b.taut && Math.abs(b.vy) < 1.5) inp.press = true; }
        else if (b.touch?.c === c && !b.tired && b.vy < 1) inp.grip = true;
      }
      return inp;
    }
    if (b.grip) { // climb what you hold with wall jumps until you vault onto its top
      inp.grip = true; go(b.grip.c.x, b.grip.c.z); this.held += dt;
      if (this.held > 0.25) { inp.press = inp.jump = true; this.held = 0; }
      return inp;
    }
    const g = b.ground;
    if (T.how === 'bridge' && c.until < t + 1.5 && g.look === 'dais') {
      const q = L.biomes.flatMap(x => x.circuits).find(x => x.plat === g.id);
      if (q) {
        const d = go(q.a.x, q.a.z);
        if (d < 1 && pip?.st === 'follow' && pip.charge) { const dx = q.b.x - b.x, dy = q.b.y + 0.35 - b.y - 0.3, dz = q.b.z - b.z, l = Math.hypot(dx, dy, dz); inp.toss = [dx / l, dy / l - 0.02, dz / l]; }
        return inp;
      }
    }
    if (pip?.st === 'stuck' && T.how !== 'wall') inp.toss = [0, 1, 0];
    const f = at(c, t + 0.55), ex = rim(g, f.x, f.z, 0.3), d = go(ex.x, ex.z, 5);
    if (d < 0.3 || (g.mv && d < 0.5) || b.touch?.c === c) {
      const p = rim(f, b.x, b.z, 0.45), far = Math.hypot(p.x - b.x, p.z - b.z), dh = top(f) - b.y;
      const steady = c.phase === undefined || (solid(c, t + 0.3) && solid(c, t + 0.95));
      if (T.how === 'wall') {
        if (pip?.st === 'stuck') { inp.reel = true; if (b.taut || this.wait > 1) { inp.press = inp.jump = true; } go(c.x, c.z); }
        else if (pip?.st === 'follow' && pip.charge) { const q = rim(c, b.x, b.z, 0), dx = q.x - b.x, dy = top(c) - 0.6 - b.y - 0.3, dz = q.z - b.z, l = Math.hypot(dx, dy, dz); inp.toss = [dx / l, dy / l, dz / l]; }
        else { inp.press = inp.jump = true; go(c.x, c.z); }
        return inp;
      }
      const reach = T.how === 'post' ? 5 : dh > 2.2 ? 0 : dh > 1.2 ? 4.6 : 5.4;
      if (steady && far < reach && (c.bridge === undefined || solid(c, t + 0.5))) { inp.press = inp.jump = true; go(p.x, p.z, 9); }
    }
    if (g.hold && T.how !== 'wall') inp.x *= 1; // cracked ground: never linger, the walk above is already flat out
    if (dodge) { inp.press = inp.jump = true; }
    return inp;
  }
}
