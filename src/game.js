// The run: players, chain order, tide, stardust, relics, winning and losing.
// Every machine simulates its own player. The host owns the shared rules and relays everything.
import { Level, Body, Pip, Band, stepBody, solid, mods, touches, shadeAt, DT, MID, CIRCUIT_TIME, RELICS, startGlow, clamp, lerp } from './core.js';
import { growTo, offer } from './gen.js';

export const WORLDS = 5;
const STUB = {}; // stands in for "touching something" on remote players
const num = v => Number.isFinite(v);
const round = v => Math.round(v * 1000) / 1000;

export class Game {
  // send(msg, fast): host -> everyone, client -> host. on(name, data): feedback for sound, view and UI.
  constructor({ send = () => {}, on = () => {}, host = true } = {}) {
    Object.assign(this, { send, on, host, me: 0, players: new Map(), run: null, level: null, bands: new Map(), acc: 0, net: 0, cols: [], pad: null, tossed: 0 });
    this.pip = new Pip();
    this.pipLink = { other: this.pip, band: new Band() };
  }
  get b() { return this.players.get(this.me)?.b; }
  get order() { return [...this.players.keys()].sort((a, b) => a - b); }
  get solo() { return this.players.size === 1; }
  get last() { return this.run.mode === 'endless' ? Infinity : WORLDS; }
  worldAt(y) { const B = this.level.biomes; for (let i = B.length - 1; i > 0; i--) if (y > B[i].y0 - 1.5) return B[i]; return B[0]; }
  mods(y = this.b?.y ?? 0) { return mods(this.run.relics, this.worldAt(y).omen, this.run.tier); }

  addPlayer(id, name, look) {
    const p = { id, name: String(name || 'Star').slice(0, 14), look: look || {}, b: new Body(id * 1.4 - 2, 0.1, 0), tgt: null, age: 0, say: null };
    this.players.set(id, p);
    this.relink();
    return p;
  }
  removePlayer(id) { this.players.delete(id); this.relink(); }
  relink() { this.bands.clear(); this.pipLink.band.fresh = true; this.pip.release(); }
  link(a, b) { const k = a + '-' + b; if (!this.bands.has(k)) this.bands.set(k, { other: this.players.get(b).b, band: new Band(), a, b }); return this.bands.get(k); }

  // ---------- starting ----------
  start({ mode = 'climb', tier = 0, drift = false, seed }) {
    seed = String(seed ?? Math.random().toString(36).slice(2, 10));
    this.emit({ k: 'start', run: { seed, mode, tier, drift, t: 0, glow: startGlow(tier), relics: [], at: 0, tide: -18, rise: false, gate: 0, dust: 0, slain: 0, falls: 0, top: 0, motes: [], shades: [], over: null } });
  }
  begin(run) {
    this.run = { ...run, motes: new Set(run.motes), shades: new Set(run.shades) };
    this.level = new Level();
    this.grow();
    for (let i = 1; i <= this.run.gate; i++) this.openGate(i);
    this.acc = 0; this.pad = null; this.stun = 0;
    this.toLantern();
    this.on('begin', this.run);
  }
  grow() { const L = this.lantern(); growTo(this.level, this.run.seed, Math.min(this.last, Math.floor((L ? this.run.at : 0) / 2) + 2), this.run.tier, this.last); }
  lantern(id = this.run.at) { return this.level.biomes.flatMap(b => b.lanterns).find(l => l.id === id); }
  toLantern() {
    const L = this.lantern(), n = this.order.length;
    this.order.forEach((id, i) => { const b = this.players.get(id).b, a = i / n * 6.283; const r = n > 1 ? 1.2 : 0; b.place(L.x + Math.cos(a) * r, L.y + 0.05, L.z + Math.sin(a) * r); this.players.get(id).tgt = null; });
    this.relink(); this.pip.charge = 1; this.pip.x = L.x; this.pip.y = L.y + 1; this.pip.z = L.z;
  }
  openGate(k) { for (const c of this.level.biomes[k]?.cols || []) if (c.gate) c.until = 1e9; }
  snapshot() { return { ...this.run, motes: [...this.run.motes], shades: [...this.run.shades] }; }

  // ---------- messages ----------
  emit(ev) { this.send({ k: 'ev', ev }); this.apply(ev); }
  ask(ev) { if (this.host) this.judge(this.me, ev); else this.send({ k: 'ask', ev }); }
  // The host checks every request from a client before it becomes true for everyone.
  judge(from, ev) {
    const R = this.run; if (!ev || typeof ev !== 'object') return;
    if (ev.k === 'say' && num(ev.i)) return this.emit({ k: 'say', id: from, i: clamp(ev.i | 0, 0, 3) });
    if (!R || R.over) return;
    if (ev.k === 'mote' && num(ev.id) && !R.motes.has(ev.id)) this.emit({ k: 'mote', id: ev.id, by: from, n: this.mods(this.players.get(from)?.b.y).motes });
    else if (ev.k === 'shade' && num(ev.id) && !R.shades.has(ev.id)) this.emit({ k: 'shade', id: ev.id, by: from, n: this.mods().razor ? 6 : 2 });
    else if (ev.k === 'crumble' && this.level.byId.get(ev.id)?.hold) this.emit({ k: 'crumble', id: ev.id, t: R.t });
    else if (ev.k === 'toss' && this.players.has(ev.to) && ev.to !== from && Array.isArray(ev.v) && ev.v.length === 3 && ev.v.every(num)) this.emit({ k: 'toss', to: ev.to, by: from, v: ev.v.map(v => clamp(v, -30, 30)) });
  }
  apply(ev) {
    const R = this.run;
    if (ev.k === 'start') return this.begin(ev.run);
    if (ev.k === 'say') { const p = this.players.get(ev.id); if (p) p.say = { i: ev.i, t: 2.5 }; return this.on('say', ev); }
    if (!R) return;
    switch (ev.k) {
      case 'mote': if (!R.motes.has(ev.id)) { R.motes.add(ev.id); R.dust += ev.n; } break;
      case 'shade': R.shades.add(ev.id); R.slain++; R.dust += ev.n; if (this.mods().razor && this.b) { this.b.stam = 1; this.b.tired = false; } break;
      case 'crumble': this.level.byId.get(ev.id).hit = ev.t; break;
      case 'circuit': for (const id of ev.ids) this.level.byId.get(id).until = ev.t + CIRCUIT_TIME; break;
      case 'lantern': R.at = ev.id; R.glow = ev.glow; this.grow(); break;
      case 'relic': R.relics.push(ev.id); R.gate = ev.gate; R.glow = ev.glow; this.openGate(ev.gate); break;
      case 'fall': R.glow = ev.glow; R.falls = ev.n; R.tide = ev.tide; this.toLantern(); break;
      case 'over': R.over = ev; break;
      case 'toss':
        if (ev.to === this.me) { const b = this.b; b.vx = ev.v[0]; b.vy = ev.v[1]; b.vz = ev.v[2]; b.grip = b.ground = null; b.launch = true; b.lock = 0.25; b.coyote = 0; }
        break;
    }
    this.on(ev.k, ev);
  }
  // Position packets. Anything malformed is dropped.
  packMe() {
    const b = this.b, p = this.pip;
    return [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.yaw, (b.ground ? 1 : 0) | (b.grip ? 2 : 0) | (b.taut ? 4 : 0) | (b.grip && !b.grip.floor ? 8 : 0), b.reel, b.stam, this.run.falls, this.run.t].map(round);
  }
  read(id, s) {
    const p = this.players.get(id);
    if (!p || !Array.isArray(s) || s.length !== 12 || !s.every(num)) return;
    // s[11] is the sender's clock. It follows the host's, one trip late, so the host can tell how long a trip takes and tells everyone.
    if (this.host) s[11] = p.late = clamp(lerp(p.late || 0, (this.run.t - s[11] + 0.04) / 2, 0.1), 0, 0.3);
    else p.late = clamp(s[11], 0, 0.3);
    if (id === this.me || s[10] !== this.run.falls) return; // sent before the last fall: taking it would drop them in the Hush twice
    p.tgt = s; p.age = 0;
    Object.assign(p.b, { vx: s[3], vy: s[4], vz: s[5], ground: s[7] & 1 ? STUB : null, grip: s[7] & 2 ? { floor: !(s[7] & 8) } : null, reel: clamp(s[8], 0, 1), stam: s[9], taut: !!(s[7] & 4) });
  }
  snap(m) { // client side: the host's view of the world
    const R = this.run; if (!R || !m.ps) return;
    if (num(m.t)) { const d = m.t + 0.04 - R.t; R.t += Math.abs(d) > 0.4 ? d : d * 0.08; }
    if (num(m.tide)) R.tide = m.tide;
    R.rise = !!m.rise; this.pad = m.pad || null;
    for (const id in m.ps) this.read(+id, m.ps[id]);
  }

  // ---------- one frame ----------
  tick(dt, input) {
    const R = this.run; if (!R || !this.b) return;
    dt = Math.min(dt, 0.25);
    for (const p of this.players.values()) if (p.say && (p.say.t -= dt) <= 0) p.say = null;
    if (!R.over) {
      this.acc += dt;
      let n = Math.min(30, Math.floor(this.acc / DT)); this.acc = n === 30 ? 0 : this.acc - n * DT;
      this.moveRemote(dt);
      this.level.near(this.b.x, this.b.y + 1, this.b.z, 14, this.cols);
      const M = this.mods();
      input.press ||= this.tapJump; input.toss ||= this.tapToss; // a fast screen draws frames with no step in them: keep the tap for the next one
      while (n--) { this.step(input, M); input.press = false; input.toss = false; }
      this.tapJump = input.press; this.tapToss = input.toss;
      this.sweep(M, dt);
      if (this.host) this.rule(dt, M);
      R.top = Math.max(R.top, this.b.y);
    }
    this.net += dt;
    if (this.players.size > 1 && this.net > 1 / 30) {
      this.net = 0;
      if (this.host) { const ps = {}; for (const [id, p] of this.players) ps[id] = id === this.me ? this.packMe().with(11, 0) : p.tgt; this.send({ k: 'snap', t: round(R.t), tide: round(R.tide), rise: R.rise, pad: this.pad, ps }, true); }
      else this.send({ k: 'st', s: this.packMe() }, true);
    }
  }
  moveRemote(dt) {
    for (const p of this.players.values()) {
      if (!p.tgt) continue;
      const s = p.tgt, b = p.b; p.age += dt; b.late = (p.late || 0) + (this.host ? 0 : this.players.get(this.me).late || 0) + p.age;
      // In a long fall, show them where they are by now: a late picture hangs above you and drags you up.
      const long = b.ground || b.grip ? 0 : clamp((-s[4] - 14) / 6, 0, 1), a = b.grip ? 0 : Math.min(p.age, 0.15), k = 1 - Math.exp(-dt * 18);
      const x = s[0] + s[3] * a, y = s[1] + s[4] * lerp(a, Math.min(b.late, 0.5) + 1 / 18, long), z = s[2] + s[5] * a;
      if (Math.hypot(x - b.x, y - b.y, z - b.z) > 6) { b.x = x; b.y = y; b.z = z; }
      else { b.x += (x - b.x) * k; b.y += (y - b.y) * k; b.z += (z - b.z) * k; }
      let d = (s[6] - b.yaw) % 6.2832; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832; b.yaw += d * k;
    }
  }
  step(input, M) {
    const R = this.run, b = this.b;
    R.t += DT;
    this.level.pose(R.t, b.y - 70, b.y + 70);
    if (input.toss) this.toss(input, M);
    this.tossed -= DT;
    let links;
    if (this.solo) {
      const r = this.pip.step(b, this.level, R.t, DT, M, this.cols);
      if (r) this.on('stick', this.pip);
      links = this.pip.st === 'stuck' ? [this.pipLink] : [];
      this.pipLink.len = this.pip.len;
      if (!links.length) { this.pipLink.band.fresh = true; this.pipLink.taut = false; }
    } else {
      const o = this.order, i = o.indexOf(this.me); links = [];
      if (i > 0) links.push(this.link(this.me, o[i - 1]));
      if (i < o.length - 1) links.push(this.link(this.me, o[i + 1]));
    }
    stepBody(b, input, this.level, R.t, DT, M, links, this.cols);
    const g = b.ground;
    if (g?.hold && !(R.t - g.hit > 0 && R.t - g.hit < g.hold * 2 + 4)) { g.hit = R.t; this.ask({ k: 'crumble', id: g.id }); }
    for (const e of b.ev) this.on('body', e);
    b.ev.length = 0;
  }
  toss(input, M) {
    const b = this.b, a = input.aim;
    if (this.solo) { this.on(this.pip.toss(b, a.x, a.y, a.z) ? 'throw' : 'recall'); return; }
    if (this.tossed > 0) return;
    const o = this.order, i = o.indexOf(this.me);
    const near = [o[i - 1], o[i + 1]].filter(id => id !== undefined).map(id => ({ id, d: Math.hypot(this.players.get(id).b.x - b.x, this.players.get(id).b.y - b.y, this.players.get(id).b.z - b.z) })).sort((p, q) => p.d - q.d)[0];
    if (!near || near.d > 3) return this.on('tossfar');
    this.tossed = 0.8;
    const f = 13 * M.toss;
    this.ask({ k: 'toss', to: near.id, v: [a.x * f, Math.max(3, a.y * f + 6), a.z * f].map(round) });
  }
  // Every chain in play, as {p: points} with the owning player ids.
  chains() {
    if (this.solo) return this.pip.st === 'stuck' || this.pip.st === 'fly' ? [{ a: this.me, b: 'pip', band: this.pipLink.band }] : [];
    const o = this.order, out = [];
    for (let i = 1; i < o.length; i++) {
      const [a, b] = [o[i - 1], o[i]], mine = a === this.me ? this.link(a, b) : b === this.me ? this.link(b, a) : null;
      if (mine) out.push(mine);
      else { const l = this.link(a, b), A = this.players.get(a).b, B = this.players.get(b).b; this.level.near((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, 6, l.cols ||= []); l.band.update(A, B, l.cols, this.run.t, this.mods().chain, 6); out.push(l); }
    }
    return out;
  }
  // What my body and my chain touch: stardust and shades.
  sweep(M, dt) {
    const R = this.run, b = this.b, pts = [], W = this.level.biomes, c = { x: b.x, y: b.y + MID, z: b.z };
    if (this.solo) { if (this.pip.st === 'fly' || this.pip.st === 'stuck') { if (this.pip.st === 'fly') this.pipLink.band.reset(b, this.pip); pts.push(...this.pipLink.band.p); } }
    else for (const l of this.bands.values()) if (l.a === this.me) pts.push(...l.band.p);
    const d2 = (p, x, y, z) => (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2, rb = 1.2 ** 2, rc = (0.75 * M.magnet) ** 2;
    this.stun = Math.max(0, (this.stun || 0) - dt);
    const s = {};
    for (const w of W) {
      if (b.y < w.y0 - 14 || b.y > (w.y1 ?? w.y0 + 60) + 14) continue;
      for (const m of w.motes) if (!R.motes.has(m.id) && Math.abs(m.y - c.y) < 14 && (d2(c, m.x, m.y, m.z) < rb * M.magnet || pts.some(p => d2(p, m.x, m.y, m.z) < rc))) { this.ask({ k: 'mote', id: m.id }); if (!this.host) R.motes.add(m.id), R.dust += M.motes; }
      for (const q of w.shades) {
        if (R.shades.has(q.id) || Math.abs(q.y - c.y) > 14) continue;
        shadeAt(q, R.t, s);
        if (pts.some((p, i) => d2(p, s.x, s.y, s.z) < 0.85 && d2(p, c.x, c.y, c.z) > 1.1)) { this.ask({ k: 'shade', id: q.id }); continue; }
        if (!this.stun && d2(c, s.x, s.y, s.z) < 1.1) {
          const l = Math.hypot(c.x - s.x, c.z - s.z) || 1;
          b.grip = b.ground = null; b.vx = (c.x - s.x) / l * 8; b.vz = (c.z - s.z) / l * 8; b.vy = 6; b.launch = true; b.stam = 0; b.tired = true; this.stun = 1.2; this.on('hurt');
        }
      }
    }
  }
  // ---------- host only ----------
  rule(dt, M) {
    const R = this.run, all = [...this.players.values()].map(p => p.b), W = this.level.biomes;
    const actors = this.solo && this.pip.st === 'stuck' ? [...all, this.pip] : all;
    const high = Math.max(...all.map(b => b.y)), low = Math.min(...all.map(b => b.y)), w = this.worldAt(high);

    // circuits
    const bands = this.chains().map(l => l.band);
    for (const q of w.circuits) {
      const lit = touches(q.a, actors, bands) && touches(q.b, actors, bands), c = this.level.byId.get(q.ids[0]);
      if (lit && c.until < R.t + CIRCUIT_TIME - 1) this.emit({ k: 'circuit', id: q.id, ids: q.ids, t: R.t });
    }
    // lanterns and shrines are checkpoints
    for (const l of w.lanterns) if (l.id > R.at && all.some(b => Math.hypot(b.x - l.x, b.z - l.z) < (l.id % 2 ? 3.2 : 9) && Math.abs(b.y - l.y) < 2.5)) {
      this.emit({ k: 'lantern', id: l.id, glow: l.id % 2 ? R.glow : Math.min(Math.max(R.glow, startGlow(R.tier)), R.glow + 1) });
    }
    // relic circles: everyone has to stand in the same one
    this.pad = null;
    const k = w.idx, inside = (x, y, z, r) => all.every(b => Math.hypot(b.x - x, b.z - z) < r && Math.abs(b.y - y) < 2.4);
    const waiting = k > R.gate && k < this.last;
    if (waiting) {
      const i = w.pads.findIndex(p => inside(p.x, w.y0, p.z, 1.9));
      this.charge = i >= 0 && i === this.chargeAt ? this.charge + dt / 1.4 : 0; this.chargeAt = i;
      if (i >= 0) this.pad = [i, round(this.charge)];
      if (this.charge >= 1) { const id = this.offers(k)[i]; this.charge = 0; this.emit({ k: 'relic', id, gate: k, glow: R.glow + (id === 'dawn' ? 1 : 0) }); }
    } else if (k === this.last) {
      this.charge = inside(0, w.y0, 0, 3.2) ? (this.charge || 0) + dt / 1.6 : 0;
      if (this.charge) this.pad = [0, round(this.charge)];
      if (this.charge >= 1) { this.charge = 0; return this.emit({ k: 'over', win: true }); }
    }
    // the Hush
    const L = this.lantern();
    if (R.drift) { if (low < L.y - 17) this.emit({ k: 'fall', n: R.falls + 1, glow: R.glow, tide: R.tide }); return; }
    R.rise = !waiting && k !== this.last && (R.rise || high > 1.6);
    if (R.rise) { const gap = low - R.tide; R.tide += (0.28 + w.idx * 0.045) * M.tide * (gap > 24 ? 1 + (gap - 24) / 5 : 1) * dt; }
    if (low < R.tide - 0.2) {
      if (R.glow <= 0) this.emit({ k: 'over', win: false });
      else this.emit({ k: 'fall', n: R.falls + 1, glow: R.glow - 1, tide: Math.min(R.tide, L.y - 15) });
    }
  }
  offers(k) { return offer(this.run.seed, k, this.run.relics, Object.keys(RELICS)); }
  score() {
    const R = this.run, M = mods(R.relics, 'clear', R.tier);
    return Math.round((Math.max(0, R.top) * 10 + R.dust * 8 + R.slain * 25 + (R.over?.win ? 1500 + Math.max(0, 1500 - R.t) * 1.5 : 0)) * M.score);
  }
}
export { solid };
