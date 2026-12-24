// Builds one world of the climb from a seed. Same seed, same world, on every machine.
import { TAU, clamp, rng, hash, setYaw, OMENS, PHASE } from './core.js';

const RISE = 46; // metres per world
// How often each kind of stretch shows up in each world.
const MIX = [
  { steps: 4, beams: 2, vent: 4, ledge: 2, crumble: 2, circuit: 2, posts: 1 },
  { steps: 3, bounce: 4, swing: 4, beams: 2, posts: 3, ledge: 1, circuit: 1 },
  { steps: 3, crumble: 4, ledge: 3, movers: 3, circuit: 2, beams: 1, posts: 2 },
  { gears: 4, lifts: 3, sweeper: 3, movers: 3, circuit: 2, beams: 1, ledge: 1 },
  { phase: 5, posts: 3, crumble: 3, steps: 2, vent: 2, circuit: 2, gears: 1, bounce: 1 },
];

// Distance from a platform's centre to its edge along a direction.
export function ext(c, dx, dz) {
  if (c.t === 'c') return c.r;
  const lx = Math.abs(dx * c.cs - dz * c.sn), lz = Math.abs(dx * c.sn + dz * c.cs);
  return Math.min(lx > 1e-6 ? c.hx / lx : 1e9, lz > 1e-6 ? c.hz / lz : 1e9);
}

export function biomeKind(idx) { return idx % 5; }

export function genBiome(seed, idx, y0, tier = 0, prev = null) {
  const kind = biomeKind(idx), r = rng(hash(`${seed}/${idx}`));
  const d = Math.min(1, idx * 0.16 + tier * 0.05);
  const rand = (a, b) => a + (b - a) * r(), pick = a => a[Math.floor(r() * a.length)];
  const omens = Object.keys(OMENS).filter(o => o !== 'clear');
  const omen = idx === 0 && tier < 6 ? 'clear' : r() < (tier >= 6 ? 1 : 0.62) ? pick(kind === 2 ? [...omens, 'gale', 'gale'] : omens) : 'clear';
  const wide = tier >= 4 ? 0.45 : 0;

  const B = { idx, kind, omen, y0, cols: [], motes: [], shades: [], circuits: [], vents: [], lanterns: [], route: [] };
  let n = 0;
  const col = o => {
    const c = { id: idx * 1000 + n++, biome: idx, kind: 'plat', x: 0, y: 0, z: 0, ...o };
    setYaw(c, c.yaw || 0);
    B.cols.push(c);
    return c;
  };
  const top = c => c.y + c.hy;
  const mote = (x, y, z) => B.motes.push({ id: idx * 1000 + B.motes.length, x, y, z });

  // The shrine you start from. It is also the previous world's finish.
  const turn = idx % 2 ? -1 : 1;
  const start = col({ t: 'c', r: prev ? prev.endR : 9, hy: 1, y: y0 - 1, kind: 'shrine', look: 'shrine' });
  // The central spire: too smooth to grip, but the chain wraps it.
  const spire = kind === 2 || kind === 4 ? null : col({ t: 'c', r: 4.4, hy: (RISE - 16) / 2, y: y0 + 9 + (RISE - 16) / 2, kind: 'spire', look: 'spire', slick: true });

  let cur = start, orbit = 13, a0 = prev ? prev.endA + Math.PI + rand(-0.9, 0.9) : r() * TAU, dir = { x: Math.cos(a0), z: Math.sin(a0) }, first = true;
  const below = prev ? prev.cols.filter(c => !c.side).slice(-14) : [];
  const steer = () => {
    const rr = Math.hypot(cur.x, cur.z) || 1e-6, ux = cur.x / rr, uz = cur.z / rr;
    if (first) { first = false; return; }
    const k = clamp((orbit - rr) / 7, -0.8, 0.8);
    let x = -uz * turn + ux * k, z = ux * turn + uz * k; const l = Math.hypot(x, z);
    dir = { x: x / l, z: z / l };
  };
  // Place the next stop on the route. gap and dh are edge-to-edge and top-to-top.
  function put(gap, dh, o, how = 'jump', bend = 0) {
    steer();
    let base = dir, c, ok = false;
    for (let k = 0; k < 32 && !ok; k++) {
      const s = bend + (k ? (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 0.16 : 0), cs = Math.cos(s), sn = Math.sin(s);
      dir = { x: base.x * cs - base.z * sn, z: base.x * sn + base.z * cs };
      c = { hy: 0.45, ...o }; setYaw(c, Math.atan2(dir.x, dir.z));
      const dist = ext(cur, dir.x, dir.z) + gap + ext(c, dir.x, dir.z);
      c.x = cur.x + dir.x * dist; c.z = cur.z + dir.z * dist; c.y = top(cur) + dh - c.hy;
      ok = B.cols.every(q => q === cur || !blocks(q, c)) && !below.some(q => blocks(q, c));
    }
    c = col(c); c.how = how;
    B.route.push({ id: c.id, how, gap, dh });
    if (how === 'jump' && r() < 0.62) {
      const px = -dir.z, pz = dir.x, w = r() < 0.45 ? 2.7 : 0, mx = (cur.x + c.x) / 2, mz = (cur.z + c.z) / 2, my = (top(cur) + top(c)) / 2;
      if (w) for (const s of [-1, 1]) mote(c.x + px * (s * (ext(c, px, pz) + 0.9)), top(c) + 1, c.z + pz * (s * (ext(c, px, pz) + 0.9)));
      else for (const s of [-1, 0, 1]) mote(mx + dir.x * s * 1.1, my + 2 - Math.abs(s) * 0.45, mz + dir.z * s * 1.1);
    }
    return cur = c;
  }
  const slab = (w, l = w, o = {}) => ({ t: 'b', hx: w, hz: l, look: 'slab', ...o });
  const disc = (w, o = {}) => ({ t: 'c', r: w, look: 'disc', ...o });
  const gap = () => rand(2, 3) + d * 0.5 + wide;
  const ice = kind === 4 ? { ice: true } : {};
  const crumbly = omen === 'brittle' ? 0.45 : 0;
  const plain = () => {
    const c = r() < 0.5 ? slab(rand(1.4, 2.4) - d * 0.3, rand(1.4, 2.4)) : disc(rand(1.5, 2.5) - d * 0.3);
    return r() < crumbly ? { ...c, hold: 1.2, hit: 1e9, look: 'crumble' } : { ...c, ...(r() < 0.35 ? ice : {}) };
  };
  const rest = (dh = rand(0.7, 1.3)) => put(gap(), dh, r() < 0.5 ? slab(2.2) : disc(2.4));

  const make = {
    steps() { for (let i = 0, k = 3 + (r() * 3 | 0); i < k; i++) put(gap(), rand(0.7, 1.5), plain(), 'jump', rand(-0.25, 0.25)); },
    beams() { for (let i = 0; i < 2; i++) put(rand(1.4, 2.1), rand(0.6, 1.2), slab(0.55 - d * 0.08, rand(3.2, 4.4), { look: 'beam', hy: 0.35 }), 'jump', rand(-0.3, 0.3)); },
    movers() {
      for (let i = 0; i < 3; i++) {
        const c = put(rand(1.7, 2.3), rand(0.7, 1.2), slab(1.7, 1.7, { look: 'mover', sway: 2.4 }));
        c.mv = { k: 'slide', x: c.x, y: c.y, z: c.z, dx: -dir.z, dy: 0, dz: dir.x, a: rand(1.6, 2.4), w: rand(0.7, 1.1), ph: r() * TAU };
      }
      rest();
    },
    lifts() {
      for (let i = 0; i < 2; i++) {
        const c = put(1.5, 2.4, slab(1.8, 1.8, { look: 'mover', lift: 2.1 }), 'lift');
        c.mv = { k: 'slide', x: c.x, y: c.y, z: c.z, dx: 0, dy: 1, dz: 0, a: 2.1, w: rand(0.8, 1.05), ph: r() * TAU };
        put(1.5, 2.6, slab(2), 'lift');
      }
    },
    ledge() { put(0.7, rand(4, 4.7), slab(2.3, 2.3, { hy: 3.2, look: 'block' }), 'wall'); if (r() < 0.4) put(0.6, rand(3.6, 4.3), slab(2, 2, { hy: 3, look: 'block' }), 'wall'); },
    posts() {
      for (let i = 0, k = 1 + (r() * 2 | 0); i < k; i++) put(rand(3.2, 3.8), 3.1, disc(0.62, { hy: 3.4, look: 'post' }), 'post', rand(-0.2, 0.2));
      put(rand(2.6, 3.2), -2.2, disc(2.5));
    },
    circuit() {
      const p = put(gap(), 1, disc(3.7, { look: 'dais' })), px = -dir.z, pz = dir.x, id = idx * 100 + B.circuits.length, y = top(p);
      const ends = [-1, 1].map(s => ({ x: p.x + px * s * 2.9, y, z: p.z + pz * s * 2.9 }));
      const ids = [];
      for (let i = 0; i < 3; i++) ids.push(put(i ? 0.5 : 1, 0.55, slab(1.3, 1.5, { look: 'bridge', bridge: id, until: -1, hy: 0.2 }), 'bridge').id);
      put(1, 0.6, slab(2.2)); B.circuits.push({ id, a: ends[0], b: ends[1], ids, plat: p.id });
    },
    crumble() { for (let i = 0; i < 4; i++) put(rand(1.7, 2.4), rand(0.7, 1.2), disc(1.25, { look: 'crumble', hold: 1.0 - d * 0.2, hit: 1e9 }), 'jump', rand(-0.3, 0.3)); rest(); },
    bounce() { put(1.6, -0.5, disc(1.6, { look: 'cap', bounce: 16.5, hy: 0.4 }), 'jump'); put(1.6, 4.1, plainWide(), 'bounce'); if (r() < 0.6) { put(1.6, -0.4, disc(1.5, { look: 'cap', bounce: 16.5, hy: 0.4 }), 'jump'); put(1.8, 4.1, plainWide(), 'bounce'); } },
    sweeper() {
      const p = put(gap(), 0.9, disc(4.8, { look: 'dais' }));
      col({ t: 'b', kind: 'bar', look: 'bar', hx: 0.28, hy: 0.28, hz: 4.5, x: p.x, y: top(p) + 0.62, z: p.z, mv: { k: 'spin', w: (r() < 0.5 ? -1 : 1) * rand(1.0, 1.4 + d * 0.3), ph: r() * TAU } });
      for (let i = 0; i < 6; i++) mote(p.x + Math.cos(i) * 3.4, top(p) + 0.8, p.z + Math.sin(i) * 3.4);
      rest();
    },
    gears() { for (let i = 0; i < 3; i++) { const c = put(rand(1.2, 1.9), rand(0.8, 1.3), disc(2.7, { look: 'gear' })); c.mv = { k: 'spin', w: (i & 1 ? -1 : 1) * rand(0.45, 0.8), ph: r() * TAU }; } rest(); },
    phase() { for (let i = 0; i < 4; i++) put(rand(1.5, 2.1), rand(0.7, 1.1), slab(1.6, 1.6, { look: 'phase', phase: (i % 2) * 0.5, hy: 0.25 })); rest(); },
    vent() {
      const g = put(rand(1.8, 2.4), 0.3, disc(1.9, { look: 'vent' })), h = rand(6, 7.5);
      B.vents.push({ x: g.x, y: top(g), z: g.z, r: 1.55, h, up: 9.5 });
      for (let i = 1; i < 5; i++) mote(g.x, top(g) + i * 1.5, g.z);
      put(1.1, h - 1, plainWide(), 'vent');
    },
    swing() {
      for (let i = 0; i < 2; i++) {
        const c = put(rand(2, 2.5), rand(0.8, 1.2), disc(1.6, { look: 'lantern', sway: 2.9 })), l = 9;
        c.mv = { k: 'swing', x: c.x, y: c.y + l, z: c.z, dx: -dir.z, dz: dir.x, a: rand(0.2, 0.32), l, w: rand(0.9, 1.15), ph: r() * TAU };
      }
      rest();
    },
  };
  const plainWide = () => (r() < 0.5 ? slab(2.2) : disc(2.4));

  const bag = Object.entries(MIX[kind]).flatMap(([k, w]) => Array(w).fill(k));
  let last = '', half = false;
  // From the second shrine on, the way up only appears once a relic is chosen.
  put(1.8, 0.8, idx ? slab(2.1, 2.1, { look: 'bridge', bridge: -1, until: -1, gate: true, hy: 0.25 }) : slab(2.1), 'jump');
  const pr = Math.min(4.4, start.r - 1.8);
  B.pads = [-1.15, 0, 1.15].map(o => ({ x: Math.cos(a0 + Math.PI / 2 + o) * pr, y: y0, z: Math.sin(a0 + Math.PI / 2 + o) * pr }));
  while (top(cur) < y0 + RISE - 7) {
    orbit = clamp(orbit + rand(-2.5, 2.5), 10.5, 16);
    let k = pick(bag); if (k === last) k = pick(bag); last = k;
    const from = cur;
    make[k]();
    B.route[B.route.length - 1].end = k;
    if (r() < (kind === 0 ? 0.25 : 0.4) + d * 0.25 + (tier >= 2 ? 0.35 : 0)) {
      const c = r() < 0.5 ? from : cur;
      B.shades.push({ id: idx * 100 + B.shades.length, x: c.x, y: top(c) + 1, z: c.z, r: rand(2.8, 4.2), w: rand(0.5, 0.9) * (r() < 0.5 ? -1 : 1), ph: r() * TAU });
    }
    if (!half && top(cur) > y0 + RISE * 0.46) {
      half = true;
      const c = put(gap(), 0.9, disc(3, { look: 'dais' }));
      if (tier < 8) B.lanterns.push({ id: idx * 2 + 1, x: c.x, y: top(c), z: c.z, col: c.id });
    }
  }
  // Swing in to the axis, then up onto the next shrine.
  for (let i = 0; i < 12 && Math.hypot(cur.x, cur.z) > 12.6; i++) { orbit = 8; put(gap(), rand(0.7, 1), plain()); }
  if (Math.hypot(cur.x, cur.z) < 11) { orbit = 14; put(gap(), 0.8, slab(2)); }
  const rr = Math.hypot(cur.x, cur.z), e = ext(cur, -cur.x / rr, -cur.z / rr);
  B.endR = clamp(rr - e - 2.2, 5.5, 10); B.endA = Math.atan2(cur.z, cur.x); B.y1 = top(cur) + 1.1;
  B.cols.forEach(c => { if (c.kind === 'spire') { const t = Math.min(c.y + c.hy, B.y1 - 4), b = c.y - c.hy; c.hy = (t - b) / 2; c.y = (t + b) / 2; } });
  B.lanterns.unshift({ id: idx * 2, x: 0, y: y0, z: 0, col: start.id });

  // A lost star waits on a ledge beside the route. It has its own dice and comes last, so it never changes the tower.
  const q = rng(hash(`${seed}/stray/${idx}`)), by = B.route.map(s => B.cols.find(c => c.id === s.id)).filter(c => !c.mv && !c.hold && c.phase === undefined && c.bridge === undefined && !['cap', 'post', 'vent', 'beam'].includes(c.look) && top(c) > y0 + RISE * 0.18 && top(c) < y0 + RISE * 0.78);
  for (let k = 0; k < 90 && by.length && !B.stray; k++) {
    const p = by[Math.floor(q() * by.length)], a = q() * TAU, dx = Math.cos(a), dz = Math.sin(a), c = { id: idx * 1000 + 900, biome: idx, kind: 'plat', look: 'disc', side: true, t: 'c', r: 1.5, hy: 0.4, y: 0 }, l = ext(p, dx, dz) + 2.3 + q() * 0.6 + c.r;
    setYaw(c, 0); c.x = p.x + dx * l; c.z = p.z + dz * l; c.y = top(p) + 0.8 + q() * 0.5 - c.hy; const rr = Math.hypot(c.x, c.z);
    if (rr < 7.5 || rr > 25 || B.cols.some(o => (o !== p && blocks(o, c)) || caps(c, o)) || below.some(o => blocks(o, c) || caps(c, o))) continue;
    B.cols.push(c); B.stray = { id: idx, x: c.x, y: top(c), z: c.z };
  }

  return B;
}

// True when c hangs in the way of a steam vent or a mushroom, which throw you far higher than a jump.
const caps = (c, o) => (o.look === 'vent' || o.look === 'cap') && c.y > o.y && c.y < o.y + 10.5 && Math.hypot(o.x - c.x, o.z - c.z) < o.r + c.r + 1.2;
// True when one of two platforms would sit in the other's headroom.
function blocks(q, c) {
  if (q.kind === 'bar') return false;
  const w = o => (o.t === 'c' ? o.r : Math.hypot(o.hx, o.hz)) + (o.sway || 0);
  if (Math.hypot(q.x - c.x, q.z - c.z) > w(q) + w(c) + 0.3) return false;
  return Math.abs(q.y - c.y) - q.hy - c.hy < 3 + (q.lift || 0) + (c.lift || 0);
}

// Chain worlds together: each shrine is sized to meet the last platform of the world below.
export function growTo(level, seed, idx, tier, last = Infinity) {
  while (level.biomes.length <= idx) {
    const i = level.biomes.length, prev = level.biomes[i - 1];
    const b = i === last ? summit(i, prev) : genBiome(seed, i, prev ? prev.y1 : 0, tier, prev);
    level.add(b);
    level.vents = level.biomes.flatMap(q => q.vents);
  }
}

// The top of the climb: one last shrine under the moon.
function summit(idx, prev) {
  const c = { id: idx * 1000, biome: idx, kind: 'shrine', look: 'shrine', t: 'c', r: prev.endR, hy: 1, x: 0, y: prev.y1 - 1, z: 0 };
  setYaw(c, 0);
  return { idx, kind: 4, omen: 'clear', summit: true, y0: prev.y1, y1: prev.y1 + 30, endR: 8, endA: 0, cols: [c], motes: [], shades: [], circuits: [], vents: [], pads: [], route: [], lanterns: [{ id: idx * 2, x: 0, y: prev.y1, z: 0, col: c.id }] };
}

export function offer(seed, idx, owned, all) {
  const r = rng(hash(`${seed}/offer/${idx}`)), pool = all.filter(k => !owned.includes(k) || k === 'dawn'), out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}
export { RISE, PHASE };
