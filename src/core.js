// Physics and rules. No rendering, no DOM: runs in Node for tests.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const DT = 1 / 120;
export const R = 0.42, H = 1.3, MID = 0.7;
export const G_UP = 25, G_DN = 32, JUMP = 10.6, RUN = 7.2;
export const CHAIN = 7, PIP_REACH = 10;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// ---------- content tables ----------
export const RELICS = {
  long: ['Long Links', 'The chain is a third longer.'],
  spring: ['Spring Steel', 'The chain stretches, then snaps you back.'],
  feather: ['Feather Fall', 'You fall 30% slower.'],
  twin: ['Twin Jump', 'Everyone can jump once more in the air.'],
  iron: ['Iron Grip', 'Your grip lasts 70% longer.'],
  winch: ['Winch', 'Reeling is twice as fast.'],
  arm: ['Big Arm', 'Tosses go a lot further.'],
  magnet: ['Magnet Links', 'The chain pulls in stardust from much further away.'],
  dawn: ['Second Dawn', 'Gain one more glow right now.'],
  ward: ['Tide Ward', 'The Hush rises 25% slower.'],
  boots: ['Comet Boots', 'Everyone runs 18% faster.'],
  sure: ['Sure Footing', 'Cracked ground holds twice as long, and ice stops sliding.'],
  razor: ['Razor Links', 'Slicing a shade refills your grip and drops extra stardust.'],
  spring2: ['Moon Legs', 'Everyone jumps 15% higher.'],
  dash: ['Comet Dash', 'Press F in the air to dash. Once until you land.'],
  wings: ['Paper Wings', 'Hold Space while you fall to glide.'],
  breath: ['Second Breath', 'The first fall in each world costs no glow.'],
  echo: ['Long Memory', 'Streaks last twice as long.'],
  leash: ['Short Leash', 'The chain is a quarter shorter. Score is worth 50% more.', 1],
  hungry: ['Hungry Tide', 'The Hush rises 30% faster. Score is worth 50% more.', 1],
  heavy: ['Heavy Heart', 'Gravity is 12% stronger. Score is worth 40% more.', 1],
  glass: ['Glass Heart', 'You can never hold more than 1 glow. Score is worth twice as much.', 1],
};
export const OMENS = {
  clear: ['Clear sky', ''],
  low: ['Low moon', 'Gravity is weak here'],
  gale: ['Gale', 'The wind shoves you while you are in the air'],
  night: ['Long night', 'It is dark. Stardust is worth double'],
  gold: ['Golden hour', 'Stardust is worth triple'],
  brittle: ['Brittle ground', 'More of the ground cracks. Stardust is worth double'],
  surge: ['Spring tide', 'The Hush is quick here. Stardust is worth double'],
};
export const TIERS = [
  'The standard climb.',
  'The Hush rises 15% faster.',
  'Twice as many shades.',
  'You start with 2 glow.',
  'Gaps are wider.',
  'Grip runs out 25% sooner.',
  'Every world has an omen.',
  'The Hush rises another 20% faster.',
  'Lanterns halfway up each world are out.',
  'You start with 1 glow.',
];
export const BIOMES = ['The Drowned Court', 'Lantern Grove', 'The Hanging Dunes', 'Stormworks', 'Aurora Reach'];

// Everything that relics, omens and difficulty change, in one flat object.
export function mods(relics = [], omen = 'clear', tier = 0) {
  const h = k => relics.includes(k);
  return {
    chain: CHAIN * (h('long') ? 1.33 : 1) * (h('leash') ? 0.75 : 1),
    reach: PIP_REACH * (h('long') ? 1.33 : 1) * (h('leash') ? 0.8 : 1),
    elastic: h('spring'),
    grav: (omen === 'low' ? 0.62 : 1) * (h('heavy') ? 1.12 : 1),
    fall: h('feather') ? 0.7 : 1,
    airJumps: h('twin') ? 1 : 0,
    grip: (h('iron') ? 1.7 : 1) * (tier >= 5 ? 0.75 : 1),
    winch: h('winch') ? 2 : 1,
    toss: h('arm') ? 1.35 : 1,
    magnet: h('magnet') ? 3 : 1,
    tide: (h('ward') ? 0.75 : 1) * (h('hungry') ? 1.3 : 1) * (omen === 'surge' ? 1.4 : 1) * (tier >= 1 ? 1.15 : 1) * (tier >= 7 ? 1.2 : 1),
    run: h('boots') ? 1.18 : 1,
    sure: h('sure'),
    razor: h('razor'),
    jump: h('spring2') ? 1.075 : 1,
    dash: h('dash'), glide: h('wings'), glass: h('glass'),
    streak: h('echo') ? 2 : 1,
    wind: omen === 'gale' ? 6.5 : 0,
    motes: omen === 'gold' ? 3 : ['night', 'brittle', 'surge'].includes(omen) ? 2 : 1,
    score: (h('leash') ? 1.5 : 1) * (h('hungry') ? 1.5 : 1) * (h('heavy') ? 1.4 : 1) * (h('glass') ? 2 : 1) * (1 + tier * 0.15),
  };
}
export const startGlow = tier => (tier >= 9 ? 1 : tier >= 3 ? 2 : 3);

// ---------- colliders ----------
// t:'b' box {hx,hy,hz,yaw}  t:'c' upright cylinder {r,hy}
export function setYaw(c, yaw) { c.yaw = yaw; c.cs = Math.cos(yaw); c.sn = Math.sin(yaw); }
export function pose(c, t) {
  const m = c.mv;
  c.ox = c.x; c.oy = c.y; c.oz = c.z; c.oyaw = c.yaw;
  if (m.k === 'slide') {
    const s = Math.sin(m.w * t + m.ph) * m.a;
    c.x = m.x + m.dx * s; c.y = m.y + m.dy * s; c.z = m.z + m.dz * s;
  } else if (m.k === 'spin') setYaw(c, m.w * t + m.ph);
  else if (m.k === 'swing') {
    const a = m.a * Math.sin(m.w * t + m.ph);
    c.x = m.x + m.dx * Math.sin(a) * m.l; c.z = m.z + m.dz * Math.sin(a) * m.l; c.y = m.y - Math.cos(a) * m.l;
  }
}
export const PHASE = 4.8; // seconds for one on/off cycle
export function solid(c, t, M) {
  if (c.hold) { const e = t - c.hit - c.hold * (M?.sure ? 2 : 1); return !(e > 0 && e < 4); }
  if (c.phase !== undefined) return ((t / PHASE + c.phase) % 1 + 1) % 1 < 0.56;
  if (c.bridge !== undefined) return t < c.until;
  return true;
}
const hit = { d: 0, x: 0, y: 0, z: 0 };
// Sphere against one collider. Returns depth (>0 when touching) and fills `hit` with the normal.
export function sphere(c, x, y, z, r) {
  const dx = x - c.x, dy = y - c.y, dz = z - c.z;
  const qy = clamp(dy, -c.hy, c.hy);
  if (c.t === 'c') {
    const rr = Math.hypot(dx, dz), k = rr > c.r ? c.r / rr : 1;
    const ex = dx - dx * k, ey = dy - qy, ez = dz - dz * k, d2 = ex * ex + ey * ey + ez * ez;
    if (d2 > r * r) return 0;
    if (d2 > 1e-10) { const d = Math.sqrt(d2); hit.x = ex / d; hit.y = ey / d; hit.z = ez / d; return hit.d = r - d; }
    const side = c.r - rr, vert = c.hy - Math.abs(dy);
    if (side < vert && rr > 1e-6) { hit.x = dx / rr; hit.y = 0; hit.z = dz / rr; return hit.d = side + r; }
    hit.x = hit.z = 0; hit.y = dy >= 0 ? 1 : -1; return hit.d = vert + r;
  }
  const lx = dx * c.cs - dz * c.sn, lz = dx * c.sn + dz * c.cs;
  const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz);
  let ex = lx - qx, ey = dy - qy, ez = lz - qz; const d2 = ex * ex + ey * ey + ez * ez;
  if (d2 > r * r) return 0;
  let depth;
  if (d2 > 1e-10) { const d = Math.sqrt(d2); ex /= d; ey /= d; ez /= d; depth = r - d; }
  else {
    const px = c.hx - Math.abs(lx), py = c.hy - Math.abs(dy), pz = c.hz - Math.abs(lz);
    ex = ey = ez = 0;
    if (py <= px && py <= pz) { ey = dy >= 0 ? 1 : -1; depth = py + r; }
    else if (px <= pz) { ex = lx >= 0 ? 1 : -1; depth = px + r; }
    else { ez = lz >= 0 ? 1 : -1; depth = pz + r; }
  }
  hit.x = ex * c.cs + ez * c.sn; hit.y = ey; hit.z = -ex * c.sn + ez * c.cs;
  return hit.d = depth;
}
export const contact = hit;

// ---------- level container ----------
const CELL = 8;
export class Level {
  constructor() { this.biomes = []; this.cols = []; this.byId = new Map(); this.movers = []; this.cells = new Map(); }
  add(b) {
    this.biomes.push(b);
    for (const c of b.cols) {
      this.cols.push(c); this.byId.set(c.id, c);
      if (c.mv) { this.movers.push(c); pose(c, 0); pose(c, 0); }
      const a = c.mv?.k === 'slide' ? Math.abs(c.mv.a * c.mv.dy) : c.mv?.k === 'swing' ? c.mv.l * 0.3 : 0;
      for (let i = Math.floor((c.y - c.hy - a - 1) / CELL); i <= Math.floor((c.y + c.hy + a + 1) / CELL); i++) {
        if (!this.cells.has(i)) this.cells.set(i, []);
        this.cells.get(i).push(c);
      }
    }
  }
  pose(t, y0, y1) { for (const c of this.movers) { const my = c.mv.y ?? c.y; if (my > y0 && my < y1) pose(c, t); } }
  near(x, y, z, r, out = []) {
    out.length = 0;
    for (let i = Math.floor((y - r) / CELL); i <= Math.floor((y + r) / CELL); i++)
      for (const c of this.cells.get(i) || []) {
        const d = r + (c.t === 'c' ? c.r : Math.hypot(c.hx, c.hz));
        const dx = c.x - x, dz = c.z - z;
        if (dx * dx + dz * dz < d * d && !out.includes(c)) out.push(c);
      }
    return out;
  }
  // First hit along a ray, by marching. Used for aiming and the camera.
  ray(x, y, z, dx, dy, dz, max, t, r = 0.1, step = 0.2) {
    const cols = this.near(x + dx * max / 2, y + dy * max / 2, z + dz * max / 2, max / 2 + 1);
    for (let s = 0; s < max; s += step)
      for (const c of cols) if (solid(c, t) && sphere(c, x + dx * s, y + dy * s, z + dz * s, r)) return { d: s, c };
    return null;
  }
}

// ---------- the chain ----------
// An elastic band of points pulled tight around geometry. Its length is the true wrapped
// chain length, so chains drape over beams and act like pulleys.
const N = 16;
// If segment a-b cuts through a collider, returns the shortest shift that slides it off the nearest edge.
const cut = { x: 0, y: 0, z: 0 };
function chord(c, a, b) {
  const box = c.t === 'b', cs = box ? c.cs : 1, sn = box ? c.sn : 0, hy = c.hy + 0.04, hx = (box ? c.hx : c.r) + 0.04, hz = box ? c.hz + 0.04 : hx;
  const ux = a.x - c.x, uz = a.z - c.z, wx = b.x - c.x, wz = b.z - c.z;
  const p = [ux * cs - uz * sn, a.y - c.y, ux * sn + uz * cs], q = [wx * cs - wz * sn, b.y - c.y, wx * sn + wz * cs], h = [hx, hy, hz];
  let t0 = 0, t1 = 1, f0 = -1, f1 = -1;
  for (const i of box ? [0, 1, 2] : [1]) {
    const d = q[i] - p[i];
    if (Math.abs(d) < 1e-7) { if (Math.abs(p[i]) > h[i]) return false; continue; }
    const s = Math.sign(d), e = (-s * h[i] - p[i]) / d, x = (s * h[i] - p[i]) / d;
    if (e > t0) { t0 = e; f0 = i; } if (x < t1) { t1 = x; f1 = i; }
  }
  if (!box) {
    const dx = q[0] - p[0], dz = q[2] - p[2], A = dx * dx + dz * dz, B = p[0] * dx + p[2] * dz, C = p[0] * p[0] + p[2] * p[2] - hx * hx;
    if (A < 1e-9) { if (C > 0) return false; }
    else { const D = B * B - A * C; if (D <= 0) return false; const r = Math.sqrt(D); if ((-B - r) / A > t0) { t0 = (-B - r) / A; f0 = 0; } if ((-B + r) / A < t1) { t1 = (-B + r) / A; f1 = 0; } }
  }
  if (t0 >= t1 - 1e-3 || f0 < 0 || f1 < 0) return false;
  const m = [0, 1, 2].map(i => p[i] + (q[i] - p[i]) * (t0 + t1) / 2), v = [0, 0, 0];
  let best = 1e9;
  const tryAxis = (i, sign) => {
    if (!box && i !== 1) { const l = Math.hypot(m[0], m[2]) || 1e-6, k = hx - l; if (k < best) { best = k; v[0] = m[0] / l * k; v[1] = 0; v[2] = m[2] / l * k; } return; }
    const k = h[i] - sign * m[i]; if (k < best) { best = k; v[0] = v[1] = v[2] = 0; v[i] = sign * k; }
  };
  if (f0 === f1) { for (const i of box ? [0, 1, 2] : [0, 1]) if (i !== f0 || (!box && !i)) tryAxis(i, m[i] >= 0 ? 1 : -1); }
  else { tryAxis(f0, p[f0] >= 0 ? 1 : -1); tryAxis(f1, q[f1] >= 0 ? 1 : -1); }
  cut.x = v[0] * cs + v[2] * sn; cut.y = v[1]; cut.z = -v[0] * sn + v[2] * cs;
  return true;
}
export class Band {
  constructor() { this.p = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0 })); this.len = 0; this.fresh = true; this.over = 0; }
  reset(a, b) {
    this.p.forEach((q, i) => { const k = i / (N - 1); q.x = lerp(a.x, b.x, k); q.y = lerp(a.y, b.y, k) + MID; q.z = lerp(a.z, b.z, k); });
    this.fresh = false; this.over = 0;
  }
  update(a, b, cols, t, max, iters = 5) {
    const p = this.p;
    if (this.fresh) this.reset(a, b);
    p[0].x = a.x; p[0].y = a.y + MID; p[0].z = a.z;
    p[N - 1].x = b.x; p[N - 1].y = b.y + MID; p[N - 1].z = b.z;
    for (let k = 0; k < iters; k++) {
      for (let j = 1; j < N - 1; j++) {
        const w0 = k === iters - 1 ? 1 : 1.6, i = k & 1 ? N - 1 - j : j, q = p[i], u = p[i - 1], w = p[i + 1];
        q.x += ((u.x + w.x) / 2 - q.x) * w0; q.y += ((u.y + w.y) / 2 - q.y) * w0; q.z += ((u.z + w.z) / 2 - q.z) * w0;
      }
      for (let i = 1; i < N - 1; i++) {
        const q = p[i];
        for (const c of cols) if (c.kind !== 'bar' && solid(c, t) && sphere(c, q.x, q.y, q.z, 0.1)) { q.x += hit.x * hit.d; q.y += hit.y * hit.d; q.z += hit.z * hit.d; }
      }
      for (let i = 0; i < N - 1; i++) for (const c of cols) if (c.kind !== 'bar' && solid(c, t) && chord(c, p[i], p[i + 1])) {
        const k = i && i < N - 2 ? 1 : 2;
        for (const j of [i, i + 1]) if (j && j < N - 1) { p[j].x += cut.x * k; p[j].y += cut.y * k; p[j].z += cut.z * k; }
      }
    }
    let len = 0;
    for (let i = 1; i < N; i++) len += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y, p[i].z - p[i - 1].z);
    this.len = len;
    // A chain caught on something it can never clear would drag players forever: let it slip free.
    this.over = len > max * 1.35 + 1 ? this.over + DT : 0;
    if (this.over > 0.6) this.reset(a, b);
    return len;
  }
}
const inv = o => (o.grip ? 0 : o.ground ? 0.4 : 1); // inverse mass: grip is immovable
const HAUL = 9.5, DRIVE = 14, FAST = 26;
function pull(b, l, dt, M) {
  const p = l.band.p, L = l.max, C = l.band.len - L;
  l.taut = C > -0.06;
  if (C < -0.02 || b.grip) return;
  const o = l.other, dir = (i, j) => { const x = p[j].x - p[i].x, y = p[j].y - p[i].y, z = p[j].z - p[i].z, d = Math.hypot(x, y, z) || 1; return [x / d, y / d, z / d]; };
  // Aim at the first point a little way along, so one jittery point cannot swing the pull around.
  const far = (e, s) => { let j = e + s; while (j !== N - 1 - e && Math.hypot(p[j].x - p[e].x, p[j].y - p[e].y, p[j].z - p[e].z) < 0.45) j += s; return j; };
  const [ax, ay, az] = dir(0, far(0, 1)), [bx, by, bz] = dir(N - 1, far(N - 1, -1));
  const w = inv(b) / (inv(b) + inv(o) || 1);
  // When both ends are falling, only their speed towards each other counts. Measured against the ground instead,
  // the upper one was never pulled down as hard as the lower one was pulled up, and the pair hung in the air, spinning.
  const free = !b.ground && !o.ground && !o.grip, ovy = free ? Math.max(-36 * M.fall, o.vy - G_UP * (o.late || 0)) : o.vy; // a friend online has fallen faster since they last told us
  const sx = free ? (b.vx + o.vx) / 2 : 0, sy = free ? (b.vy + ovy) / 2 : 0, sz = free ? (b.vz + o.vz) / 2 : 0;
  const mine = (b.vx - sx) * ax + (b.vy - sy) * ay + (b.vz - sz) * az, theirs = o.grip ? 0 : -((o.vx - sx) * bx + (ovy - sy) * by + (o.vz - sz) * bz), rate = theirs - mine;
  if (free) { // and reeling in must not wind them up like a skater pulling in their arms
    const k = Math.min(5, 0.5 / (o.late || 0.01)) * dt, rx = b.vx - o.vx, rz = b.vz - o.vz, along = rx * ax + (b.vy - ovy) * ay + rz * az;
    b.vx -= (rx - along * ax) * k; b.vz -= (rz - along * az) * k;
  }
  let dv;
  if (M.elastic && C < L * 0.45) dv = (C * 42 + rate * 1.2) * dt * 2 * w;
  else dv = (rate + Math.min(C * (free ? Math.min(10, 0.35 / (o.late || 0.01)) : 10), HAUL)) * w; // pulling hard at where a friend used to be makes both of you overshoot
  // A chain may stop you dead, but it can only drive you so fast. Online each side sees the other a moment
  // late, and without this limit two airborne players keep topping up each other's speed without end.
  dv = Math.min(dv, clamp(theirs, HAUL, DRIVE) - mine);
  if (dv > 0) { b.vx += ax * dv; b.vy += ay * dv; b.vz += az * dv; }
  if (free) { const x = b.vx - o.vx, y = b.vy - ovy, z = b.vz - o.vz, v = Math.hypot(x, y, z), k = v > DRIVE ? (1 - DRIVE / v) / 2 : 0; b.vx -= x * k; b.vy -= y * k; b.vz -= z * k; }
}

// ---------- the player ----------
export class Body {
  constructor(x = 0, y = 0, z = 0) {
    Object.assign(this, { x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, ground: null, grip: null, touch: null, stam: 1, tired: false, reel: 0, coyote: 0, buffer: 0, lock: 0, air: 0, hop: 0, dashed: false, launch: false, ev: [] });
  }
  place(x, y, z) { Object.assign(this, { x, y, z, vx: 0, vy: 0, vz: 0, ground: null, grip: null, touch: null, stam: 1, tired: false, reel: 0, launch: false }); }
}
function carry(b, c) {
  const dx = b.x - c.ox, dz = b.z - c.oz, a = c.yaw - c.oyaw;
  if (a) { const s = Math.sin(a), k = Math.cos(a); b.x = c.x + dx * k + dz * s; b.z = c.z - dx * s + dz * k; b.yaw += a; }
  else { b.x = c.x + dx; b.z = c.z + dz; }
  b.y += c.y - c.oy;
}
// inp: {x,z} wish direction (length<=1), jump (held), press (jump pressed this step), grip, reel
// links: [{other:{x,y,z,vx,vy,vz,ground,grip,reel}, band, len}]
export function stepBody(b, inp, lvl, t, dt, M, links, cols) {
  const on = b.grip?.c || b.ground;
  if (on?.mv) carry(b, on);
  if (on && !solid(on, t, M)) { b.grip = null; b.ground = null; }

  b.coyote = b.ground ? 0.15 : b.coyote - dt;
  b.buffer = inp.press ? 0.2 : b.buffer - dt;
  b.lock -= dt; b.hop -= dt;
  b.reel = clamp(b.reel + (inp.reel ? 0.85 * M.winch : -2.2) * dt, 0, 1);
  const wish = Math.hypot(inp.x, inp.z);

  let load = 0, taut = false, above = false;
  for (const l of links) {
    l.max = (l.len ?? M.chain) * (1 - 0.82 * Math.max(b.reel, l.other.reel || 0));
    l.band.update(b, l.other, cols, t, l.len ?? M.chain);
    if (l.taut) { taut = true; if (!l.other.ground && !l.other.grip) load++; else if (l.other.y > b.y - 0.5) above = true; }
  }
  b.taut = taut;

  // grip
  const wall = b.touch && Math.abs(b.touch.ny) < 0.5;
  if (inp.grip && !b.tired && b.lock <= 0 && !b.grip && (b.ground || (b.touch && !b.touch.c.slick))) {
    b.grip = { c: b.ground || b.touch.c, floor: !!b.ground, nx: b.touch?.nx || 0, nz: b.touch?.nz || 0 };
    b.ev.push('grip');
  }
  if (b.grip && (!inp.grip || b.tired)) b.grip = null;
  if (b.grip) {
    b.stam -= dt * ((b.grip.floor ? 0 : 1 / 7) + load / 11) / M.grip;
    if (b.stam <= 0) { b.stam = 0; b.tired = true; b.ev.push('slip'); }
  } else if (b.ground) b.stam = Math.min(1, b.stam + dt / 1.1);
  if (b.tired && b.stam > 0.35) b.tired = false;

  // jump
  if (b.buffer > 0) {
    let v = 0;
    if (b.grip && !b.grip.floor) {
      v = 9.9; b.stam = Math.max(0, b.stam - 0.24 / M.grip); if (!b.stam) b.tired = true;
      b.vx = b.grip.nx * 1.4 + inp.x * 5; b.vz = b.grip.nz * 1.4 + inp.z * 5; b.lock = 0.24;
    } else if (b.grip || b.coyote > 0) v = JUMP;
    else if (taut && above && b.hop <= 0) { v = Math.max(b.vy, 8.2); b.hop = 0.5; b.ev.push('hop'); }
    else if (b.air < M.airJumps) { v = JUMP * 0.95; b.air++; b.ev.push('air'); }
    if (v) { b.vy = v * M.jump; b.grip = b.ground = null; b.coyote = b.buffer = 0; b.lock = Math.max(b.lock, 0.12); b.launch = false; b.ev.push('jump'); }
  }

  if (inp.dash && M.dash && !b.ground && !b.grip && !b.dashed) {
    const x = wish > 0.1 ? inp.x / wish : Math.sin(b.yaw), z = wish > 0.1 ? inp.z / wish : Math.cos(b.yaw);
    b.vx = x * 17; b.vz = z * 17; b.vy = Math.max(b.vy, 4); b.dashed = b.launch = true; b.ev.push('dash');
  }

  if (!b.grip) {
    const sp = RUN * M.run;
    if (b.ground) {
      const ice = b.ground.ice && !M.sure, a = (ice ? (wish ? 16 : 4) : wish ? 75 : 62) * dt;
      const ex = inp.x * sp - b.vx, ez = inp.z * sp - b.vz, d = Math.hypot(ex, ez), k = d > a ? a / d : 1;
      b.vx += ex * k; b.vz += ez * k;
    } else {
      if (taut) { // keep swing momentum: only add speed along the wish direction
        const along = b.vx * inp.x + b.vz * inp.z, add = Math.min(14 * dt * wish, Math.max(0, sp * 1.25 * wish - along));
        b.vx += inp.x * add; b.vz += inp.z * add;
      } else {
        const fast = Math.hypot(b.vx, b.vz) > sp * 1.05, a = (wish ? (fast ? 12 : 30) : 5) * dt;
        const ex = inp.x * sp - b.vx, ez = inp.z * sp - b.vz, d = Math.hypot(ex, ez), k = d > a ? a / d : 1;
        b.vx += ex * k; b.vz += ez * k;
      }
      if (M.wind) { const a = t * 0.35; b.vx += Math.cos(a) * M.wind * dt; b.vz += Math.sin(a) * M.wind * dt; }
    }
    const rising = b.vy > 0;
    if (!rising) b.launch = false;
    const g = taut ? G_UP : rising ? G_UP * (inp.jump || b.launch ? 1 : 1.9) : G_DN * M.fall;
    b.vy = Math.max(b.vy - g * M.grav * dt, -36 * M.fall);
    if (M.glide && inp.jump && !taut && b.vy < -4.5) b.vy = Math.min(-4.5, b.vy + 90 * dt);
    for (const v of lvl.vents || []) {
      const dx = b.x - v.x, dz = b.z - v.z;
      if (dx * dx + dz * dz < v.r * v.r && b.y > v.y - 0.5 && b.y < v.y + v.h) { b.vy += (v.up - b.vy) * Math.min(1, 7 * dt); b.launch = true; b.ground = null; }
    }
    for (const l of links) pull(b, l, dt, M);
    const v = taut ? Math.hypot(b.vx, Math.max(0, b.vy), b.vz) : 0; // falling is limited above, so a fast swing never slows a fall
    if (v > FAST) { const k = FAST / v; b.vx *= k; b.vz *= k; if (b.vy > 0) b.vy *= k; }
  } else { b.vx = b.vy = b.vz = 0; for (const l of links) l.taut = l.band.len > l.max - 0.06; }

  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;

  // collide
  const wasAir = !b.ground, fallV = b.vy;
  if (!b.grip) {
    b.ground = null; b.touch = null;
    for (let k = 0; k < 2; k++) for (const c of cols) {
      if (!solid(c, t, M)) continue;
      for (let s = 0; s < 2; s++) {
        const oy = s ? H - R : R;
        if (!sphere(c, b.x, b.y + oy, b.z, R + 0.13)) continue;
        const { x: nx, y: ny, z: nz } = hit, d = hit.d - 0.13;
        if (!k && (!b.touch || Math.abs(ny) < Math.abs(b.touch.ny))) b.touch = { c, nx, ny, nz };
        if (d <= -0.01) continue;
        if (c.kind === 'bar' && d > 0) { b.vx = nx * 9; b.vz = nz * 9; b.vy = Math.max(b.vy, 5.5); b.launch = true; b.x += nx * d; b.z += nz * d; b.ev.push('bar'); continue; }
        if (d > 0) { b.x += nx * d; b.y += ny * d; b.z += nz * d; }
        const vn = b.vx * nx + b.vy * ny + b.vz * nz;
        if (ny > 0.55 && b.vy <= 0.6) {
          if (c.bounce) { b.vy = c.bounce * Math.sqrt(M.grav); b.launch = true; b.air = 0; b.ev.push('bounce'); b.bounced = c; b.ground = null; k = 2; break; }
          b.ground = c; if (b.vy < 0) b.vy = 0;
        } else if (vn < 0 && d > 0) { b.vx -= nx * vn; b.vy -= ny * vn; b.vz -= nz * vn; }
      }
      if (k === 2) break;
    }
  }
  if (b.ground || b.grip) b.dashed = false;
  if (b.ground) {
    b.air = 0; b.launch = false;
    if (wasAir) b.ev.push(fallV < -13 ? 'thud' : 'land');
  } else if (!b.grip && b.touch && Math.abs(b.touch.ny) < 0.45) {
    // Vault: pull yourself over a lip you nearly reached.
    const c = b.touch.c, up = c.y + c.hy - b.y, into = -(inp.x * b.touch.nx + inp.z * b.touch.nz);
    const hauled = links.some(l => l.taut && Math.max(b.reel, l.other.reel || 0) > 0.05 && l.other.y > b.y - 0.3);
    if (up > 0.05 && up < 1.2 && b.vy < 6 && (into > 0.3 || hauled)) {
      const v = Math.sqrt(2 * G_UP * M.grav * (up + 0.35));
      if (b.vy < v) { b.vy = v; b.launch = true; if (hauled && into <= 0.3) { b.vx -= b.touch.nx * 2.5; b.vz -= b.touch.nz * 2.5; } b.ev.push('vault'); }
    }
  }
  if (!b.grip && !b.ground && b.touch?.ny < -0.3) {
    // Hauled into the underside of a ledge: swing out so the pull can bring you over the lip.
    const l = links.find(l => l.taut && l.other.y > b.y && Math.max(b.reel, l.other.reel || 0) > 0.05);
    if (l) { const dx = b.x - l.other.x, dz = b.z - l.other.z, d = Math.hypot(dx, dz) || 1; b.x += dx / d * 3.5 * dt; b.z += dz / d * 3.5 * dt; }
  }
  if (!b.grip && wish > 0.1) { const y = Math.atan2(inp.x, inp.z); let d = ((y - b.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI; b.yaw += d * Math.min(1, 14 * dt); }
}

// ---------- Pip, the solo partner ----------
export class Pip {
  constructor() { Object.assign(this, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, st: 'follow', c: null, hold: 0, charge: 1, len: PIP_REACH, ground: null, grip: null, reel: 0 }); }
  toss(b, dx, dy, dz) {
    if (this.st === 'fly' || this.st === 'stuck') { this.release(); return false; }
    if (!this.charge) return false;
    this.charge--; this.st = 'fly'; this.x = b.x; this.y = b.y + 0.3; this.z = b.z; this.vx = dx * 30; this.vy = dy * 30; this.vz = dz * 30;
    return true;
  }
  release() { if (this.st === 'fly') this.charge = 1; if (this.st !== 'follow') { // a miss costs nothing
    this.st = 'back'; this.grip = null; this.c = null; } }
  step(b, lvl, t, dt, M, cols) {
    if (b.ground && this.st !== 'fly' && this.st !== 'stuck') this.charge = 1;
    if (this.st === 'fly') {
      this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt; // no drop: he goes exactly where you point
      const d = Math.hypot(this.x - b.x, this.y - b.y, this.z - b.z), r = 0.24 + clamp((d - 2) * 0.1, 0, 0.45); // and catches a ledge he only just misses
      for (const c of cols) if (solid(c, t, M) && c.kind !== 'bar' && sphere(c, this.x, this.y + MID, this.z, c.slick ? 0.24 : r)) {
        if (c.slick) return this.release();
        const gap = Math.max(0, r - hit.d - 0.24); this.x -= hit.x * gap; this.y -= hit.y * gap; this.z -= hit.z * gap;
        this.st = 'stuck'; this.c = c; this.grip = { c }; this.hold = 7 * M.grip; this.vx = this.vy = this.vz = 0;
        this.len = Math.max(2, Math.hypot(this.x - b.x, this.y - b.y, this.z - b.z) + 0.2);
        return 'stick';
      }
      if (d > M.reach) this.release();
    } else if (this.st === 'stuck') {
      if (this.c.mv) carry(this, this.c);
      this.hold -= dt;
      if (this.hold <= 0 || !solid(this.c, t, M)) this.release();
    } else {
      const tx = b.x - Math.cos(b.yaw) * 0.85, ty = b.y + 0.35 + Math.sin(t * 2.2) * 0.12, tz = b.z + Math.sin(b.yaw) * 0.85;
      const k = Math.min(1, (this.st === 'back' ? 11 : 9) * dt);
      this.x += (tx - this.x) * k; this.y += (ty - this.y) * k; this.z += (tz - this.z) * k;
      if (this.st === 'back' && Math.hypot(tx - this.x, ty - this.y, tz - this.z) < 0.8) this.st = 'follow';
    }
  }
}

// A circuit closes when both of its posts are touched at once, by a player, by Pip or by the chain itself.
export function touches(e, actors, bands) {
  const near = (p, dy, r) => (p.x - e.x) ** 2 + (p.y + dy - e.y - 0.9) ** 2 + (p.z - e.z) ** 2 < r * r;
  return actors.some(a => near(a, MID, 1.45)) || bands.some(b => b.p.some(q => near(q, 0, 0.9)));
}
export const CIRCUIT_TIME = 16;
// Things that happen in the sky, shared by everyone. All of it is worked out from the event, so nothing else needs syncing.
export const SKY = { meteors: 15, comet: 18, surge: 12 }; // seconds each one lasts
export const LOOT = 1e7; // stardust left by falling stars is numbered from here
export function meteors(s, spots) {
  const r = rng(s.seed), out = [];
  for (let i = 0; i < 14 && spots.length; i++) {
    const c = spots[Math.floor(r() * spots.length)], a = r() * TAU, d = Math.sqrt(r()) * 0.6 * (c.t === 'c' ? c.r : Math.min(c.hx, c.hz)), b = r() * TAU;
    out.push({ id: LOOT + s.n * 100 + i, x: c.x + Math.cos(a) * d, y: c.y + c.hy, z: c.z + Math.sin(a) * d, t: s.t + 2.5 + i * 0.75, dx: Math.cos(b) * 14, dz: Math.sin(b) * 14 });
  }
  return out;
}
export function cometAt(s, t, out) {
  const e = t - s.t, a = s.a + e * 0.85 * s.d;
  out.x = Math.cos(a) * s.r; out.z = Math.sin(a) * s.r; out.y = s.y + 2 + Math.sin(e * 1.1) * 1.4; return out;
}
export const surging = (s, t) => s?.kind === 'surge' && t > s.t + 3 && t < s.t + 11;
// The shade's patrol. A pure function of time, so nobody needs to sync it.
export function shadeAt(s, t, out) {
  const a = s.w * t + s.ph;
  out.x = s.x + Math.cos(a) * s.r; out.z = s.z + Math.sin(a) * s.r; out.y = s.y + 0.5 + Math.sin(a * 2.3) * 0.7;
  return out;
}
