// A room of real Game objects joined by a fake network with lag, stepped as fast as the machine allows.
import { Game } from '../src/game.js';

export const idle = () => ({ x: 0, z: 0, jump: false, press: false, grip: false, reel: false, toss: false, aim: { x: 0, y: 1, z: 0 } });
export function room(n, lag = 0.05) {
  const q = [], games = []; let now = 0;
  const wire = (to, from, m) => q.push({ at: now + lag, to, from, m: JSON.parse(JSON.stringify(m)) });
  for (let i = 0; i < n; i++) games.push(new Game({ host: i === 0, send: i ? m => wire(0, i, m) : m => games.forEach((_, j) => j && wire(j, 0, m)) }));
  games.forEach((g, i) => { g.me = i; for (let j = 0; j < n; j++) g.addPlayer(j, 'p' + j); });
  const pump = () => { for (let i = 0; i < q.length; i++) if (q[i].at <= now) { const { to, from, m } = q.splice(i--, 1)[0], g = games[to]; if (m.k === 'ev') g.apply(m.ev); else if (m.k === 'ask') g.judge(from, m.ev); else if (m.k === 'st') g.read(from, m.s); else if (m.k === 'snap') g.snap(m); } };
  return { games, run(sec, input, dt = 1 / 60) { for (let e = now + sec; now < e; now += dt) { pump(); games.forEach((g, i) => g.tick(dt, { ...idle(), ...input?.(i, g, now) })); } } };
}
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
