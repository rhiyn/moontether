// Glue: input, screens, rooms and the main loop.
import { Game, WORLDS } from './game.js';
import { View, STAR_NAMES, AZ } from './view.js';
import { Net, cleanCode, VERSION } from './net.js';
import { Audio } from './audio.js';
import * as UI from './ui.js';
import { save, store, feat, toast, wish, rescue } from './ui.js';

const canvas = document.getElementById('view'), params = new URLSearchParams(location.search);
const audio = new Audio(save.vol);
let view;
try { view = new View(canvas); } catch (e) { console.error(e); UI.notice('This browser cannot draw the game', 'Moontether needs WebGL 2. Try the latest Chrome, Edge or Firefox, with hardware acceleration switched on.', () => location.reload()); throw e; }
view.ex.saved = () => (state === 'title' ? save.strays.length : 0);
view.onThunder = () => state === 'play' && audio.play('thunder');

let game, net = null, state = 'title', paused = false, crew = [], opts = { mode: 'climb', tier: 0, drift: false }, tossed = 0, bot = null;
const me = () => ({ name: save.name || STAR_NAMES[game?.me || 0], look: UI.cleanLook(save.look) });

// ---------- a quiet copy of the game runs behind the menus ----------
const SHOT = { r: 40, y: 56, up: 9, side: 17 };
let shot = SHOT;
function backdrop() {
  UI.hud(false); game = new Game(); const m = me(); game.addPlayer(0, m.name, m.look);
  game.start({ seed: 'c3', drift: true }); game.run.at = 2; game.grow(); game.openGate(1); game.run.gate = 1; game.toLantern();
  bot = null; view.begin(game); view.hidePip = false; audio.world = 1;
}
function lineup() { // show everyone in the room standing on the shrine
  if (state === 'play') return;
  for (const id of game.order) if (!crew.some(p => p.id === id)) game.removePlayer(id);
  for (const p of crew) { const q = game.players.get(p.id); if (q) { q.look = p.look; q.name = p.name; } else game.addPlayer(p.id, p.name, p.look); }
  game.me = crew[0]?.id ?? 0; game.toLantern(); const L = game.lantern(), n = game.order.length;
  game.order.forEach((id, i) => { const b = game.players.get(id).b, d = (i - (n - 1) / 2) * 1.5; b.place(L.x + Math.sin(AZ) * d, L.y, L.z - Math.cos(AZ) * d); b.yaw = Math.atan2(Math.cos(AZ), Math.sin(AZ)); b.ground = {}; });
  Object.assign(game.pip, { x: L.x + Math.sin(AZ) * 1.05, y: L.y + 0.2, z: L.z - Math.cos(AZ) * 1.05 });
}

// ---------- screens ----------
function titleScreen() {
  state = 'title'; shot = SHOT; crew = [{ id: 0, ...me() }];
  UI.title([['Climb alone', () => solo()], ['Climb with friends', () => hostRoom()], ['Join a friend', () => joinScreen()], ['Wardrobe', wardrobe], ['Star chart', () => UI.chart(titleScreen)], ['How to climb', () => UI.help(titleScreen)]]);
}
function wardrobe() { shot = { close: 5 }; lineup(); UI.wardrobe(() => { crew = [{ id: 0, ...me() }]; lineup(); }, titleScreen); }
function solo() { UI.setup(opts, null, { change() {}, start: () => begin(), leave: titleScreen }); }
function leave() { net?.close(); net = null; history.replaceState(null, '', location.pathname + location.search); unlock(); paused = false; state = 'title'; backdrop(); titleScreen(); }
function lobby() {
  if (state === 'play') return; state = 'lobby'; shot = { close: 6.5 + crew.length * 1.1 }; view.hidePip = true; lineup();
  UI.setup(opts, { code: net.ready && net.code, crew, host: net.role === 'host' }, { change: () => net.send({ k: 'setup', opts }), start: () => begin(), leave, copy: () => copy(`${location.origin}${location.pathname}#${net.code}`, 'Invite link copied') });
}
const copy = (text, done) => navigator.clipboard.writeText(text).then(() => toast(done), () => toast(text));

// ---------- rooms ----------
const roster = () => [...crew].sort((a, b) => a.id - b.id);
function hostRoom() {
  crew = [{ id: 0, ...me() }];
  net = new Net({
    open: code => { net.ready = true; history.replaceState(null, '', `${location.pathname}${location.search}#${code}`); lobby(); },
    join: (id, hello) => {
      const p = { id, name: String(hello.name || STAR_NAMES[id]).slice(0, 14), look: UI.cleanLook(hello.look) }; crew.push(p);
      if (state === 'play') { game.addPlayer(id, p.name, p.look); const b = game.players.get(id).b, a = game.b; b.place(a.x, a.y, a.z); }
      net.send({ k: 'welcome', v: VERSION, id, crew: roster(), opts, run: state === 'play' ? game.snapshot() : null }, false, id); net.send({ k: 'crew', crew: roster() });
      toast(`${p.name} joined`); if (state !== 'play') lobby();
    },
    leave: id => { const p = crew.find(q => q.id === id); crew = crew.filter(q => q.id !== id); if (p) toast(`${p.name} left`); net.send({ k: 'crew', crew: roster() }); if (state === 'play') game.removePlayer(id); else lobby(); },
    message: (id, m) => { if (m?.k === 'st' && state === 'play') game.read(id, m.s); else if (m?.k === 'ask' && state === 'play') game.judge(id, m.ev); },
    odd: () => toast('A friend is on an older version. Both of you press Ctrl + F5, then share a new code.'),
    closed: why => failed(why),
  });
  net.host(); lobby();
}
function joinScreen(code) { UI.join(code, c => { c = cleanCode(c); if (c.length < 5) return toast('A room code has five letters'); joinRoom(c); }, titleScreen); }
function joinRoom(code) {
  UI.wait('Finding the room', leave);
  net = new Net({
    message: (_, m) => {
      if (!m || !net) return;
      if (m.k === 'welcome') { net.ready = true; net.id = m.id; crew = m.crew; opts = m.opts; if (m.run) { setGame(false); game.begin(m.run); } else lobby(); }
      else if (m.k === 'crew') { crew = m.crew; if (state === 'play') { for (const id of game.order) if (!crew.some(p => p.id === id)) game.removePlayer(id); for (const p of crew) if (!game.players.has(p.id)) { game.addPlayer(p.id, p.name, p.look); toast(`${p.name} joined`); } } else lobby(); }
      else if (m.k === 'setup') { opts = m.opts; if (state === 'lobby') lobby(); }
      else if (m.k === 'ev') { if (m.ev.k === 'start') setGame(false); game.apply(m.ev); }
      else if (m.k === 'snap' && state === 'play') game.snap(m);
    },
    closed: why => failed(why),
  });
  net.join(code, { ...me(), name: save.name }); // unnamed players are named by the host, after their star
}
const WHY = {
  nobody: ['No room with that code', 'Check the five letters with your friend. The room closes when they leave the page.'], old: ['You and your friend have different versions', 'The game was updated. Both of you press Ctrl + F5 to get the newest one, then share a new code.'], full: ['That room is full', 'A room holds four stars.'], host: ['The host left', 'The room closed with them. The stardust you collected is yours.'],
  timeout: ['Could not reach the room', 'Your friend may have closed it, or your network blocks games. Try another network, such as a phone hotspot.'], blocked: ['Could not connect to your friend', 'Both the direct route and the backup failed. Try another network, such as a phone hotspot.'], server: ['The matchmaker is not answering', 'Check your connection and try again in a minute. Climbing alone still works.'],
};
function failed(why) { shot = SHOT; if (state === 'play') bank(); net?.close(); net = null; unlock(); paused = false; state = 'title'; backdrop(); UI.notice(...WHY[why], () => { history.replaceState(null, '', location.pathname + location.search); titleScreen(); }); }

// ---------- a run ----------
function setGame(host) {
  game = new Game({ host, send: (m, fast) => net?.send(m, fast), on }); game.me = net && !host ? net.id : 0;
  for (const p of net ? crew : [{ id: 0, ...me() }]) game.addPlayer(p.id, p.name, p.look);
}
function begin() { if (net) crew[0] = { id: 0, ...me() }; setGame(true); game.start({ ...opts, ...(opts.mode === 'daily' ? { seed: 'daily-' + UI.day(), tier: 2, drift: false } : {}), ...(params.get('seed') && { seed: params.get('seed') }) }); }
let banked = 0, height = 0, passed = false;
function bank() {
  const R = game.run, d = Math.max(0, (R?.dust || 0) - banked); banked = R?.dust || 0; save.dust += d; save.total += d;
  if (R) { wish('dust', d); wish('height', Math.max(0, R.top - height)); height = Math.max(height, R.top); if (!R.drift) save.bestTop = Math.max(save.bestTop, R.top); }
  if (save.total >= 2000) feat('hoard'); store(); }

function on(k, d) {
  const R = game.run;
  switch (k) {
    case 'begin': state = 'play'; at = null; paused = clicked = view.hidePip = false; banked = R.dust; height = R.top; passed = R.drift || save.bestTop < 12; view.best = passed ? 0 : save.bestTop; UI.hide(); UI.hud(true); view.begin(game); view.yaw = Math.atan2(game.level.biomes[Math.floor(R.at / 2)].cols[1]?.x || 1, game.level.biomes[Math.floor(R.at / 2)].cols[1]?.z || 0); lesson = save.seen ? 99 : 0; seenWorld = -1; lock(); if (params.has('bot')) import('../test/bot.js').then(m => (bot = new m.Bot(game.level))); break;
    case 'body': audio.play(d); if (d === 'bounce') wish('bounce'); if (d === 'dash') { view.puff(game.b, 14, 5); view.kick = 0.5; } if (d === 'thud') { view.kick = 1; view.puff(game.b, 16, 4); } if (d === 'land') view.puff(game.b, 5, 1.6); if (d === 'jump') view.puff(game.b, 4, 1.3); break;
    case 'mote': if (d.by === game.me || !game.solo) audio.play('mote'); if (R.dust >= 200) feat('rich'); if (d.id >= LOOT) wish('loot'); rolling(d.c); break;
    case 'shade': audio.play('shade'); save.shades++; wish('shade'); rolling(d.c); if (R.slain >= 8) feat('slice'); if (save.shades >= 100) feat('hunter'); store(); break;
    case 'toss': audio.play('toss'); if (d.by === game.me) countToss(); break;
    case 'throw': audio.play('throw'); countToss(); break;
    case 'tossfar': UI.hint('Get close to a friend to toss them'); hintUntil = performance.now() + 1500; break;
    case 'lantern': audio.play('lantern'); { const l = game.lantern(); for (let i = 0; i < d.saved; i++) { rescue(); wish('stray'); } if (d.saved) audio.play('saved'); if (!(d.id % 2)) { bank(); wish('shrine'); wish('clean'); if (d.id >= 2) feat('first'); if (d.id >= 8) feat('half'); if (d.id >= 20) feat('deep'); if (game.players.size === 4) feat('four'); } else toast('Lantern lit. You will come back here if you fall.'); if (l) view.burst({ x: l.x, y: l.y + 2.4, z: l.z }, '#ffd27a', 30, 5); } break;
    case 'relic': audio.play('relic'); UI.announce(UI_RELIC(d.id)[0], UI_RELIC(d.id)[1]); view.burst({ x: game.b.x, y: game.b.y + 1.4, z: game.b.z }, '#ffd27a', 40, 6); break;
    case 'fall': audio.play('fall'); wish('clean', -9); view.fade = 1; view.kick = 0; if (d.breath !== undefined) toast('Second Breath: that fall was free.'); else if (!R.drift) toast(R.glow ? `The Hush took a glow. ${R.glow} left.` : 'No glow left. One more fall ends the climb.'); break;
    case 'hurt': audio.play('hurt'); view.kick = 1; toast('A shade stole your grip. Slice it with the chain.'); break;
    case 'over': finish(d); break;
    case 'stray': audio.play('stray'); { const s = game.level.biomes[d.id].stray; view.burst({ x: s.x, y: s.y + 0.9, z: s.z }, UI.STRAY_COLORS[d.id % 6], 24, 4); } toast('A lost star is following. Get it to the next lantern.'); break;
    case 'sky': audio.play(d.s.kind === 'surge' ? 'surge' : 'sky'); UI.announce(...SKIES[d.s.kind]); break;
    case 'comet': audio.play('comet'); feat('comet'); wish('comet'); rolling(d.c); toast(`${d.by === game.me ? 'You' : game.players.get(d.by)?.name || 'A friend'} caught the comet. +${d.n} stardust`); view.caught(game); break;
    case 'meteor': { const far = Math.hypot(d.x - game.b.x, d.y - game.b.y, d.z - game.b.z); view.burst({ x: d.x, y: d.y + 0.3, z: d.z }, '#ffb36b', 26, 7); if (far < 22) { audio.play('meteor'); view.kick = Math.max(view.kick, 0.7 - far / 40); } break; }
    case 'knock': audio.play('hurt'); view.kick = 1; toast('A falling star hit you. Keep clear of the rings.'); break;
    case 'circuit': wish('bridge'); audio.play(k); break;
    case 'recall': case 'stick': case 'crumble': case 'say': audio.play(k); break;
  }
}
const UI_RELIC = id => RELICS[id];
const SKIES = { meteors: ['Falling stars', 'Keep clear of the rings. Each one leaves stardust.'], comet: ['A golden comet', 'Touch it, or whip it with the chain.'], surge: ['The Hush is surging', 'Climb!'] };
const rolling = c => { wish('streak', c, true); if (c >= 30) feat('roll'); };
const countToss = () => { wish('toss'); if (++save.tosses >= 100) feat('toss'); };
function finish(d) {
  const R = game.run, score = game.score(), daily = R.mode === 'daily', box = daily ? save.best.daily : save.best, key = daily ? UI.day() : R.mode, prev = box[key] || 0; bank();
  let unlocked = false; audio.play(d.win ? 'win' : 'lose');
  if (!R.drift) {
    if (score > prev) box[key] = score;
    if (d.win) { feat('moon'); if (R.t < 900) feat('fast'); if (game.players.size > 1) feat('pair'); if (!R.falls) feat('steady'); for (const [t, f] of [[3, 't3'], [6, 't6'], [9, 't9']]) if (R.tier >= t) feat(f); if (R.tier === save.tier && save.tier < 9) { save.tier++; unlocked = true; } }
  }
  store();
  const r = { win: d.win, score, best: Math.max(prev, score), record: score > prev, practice: R.drift, top: Math.round(R.top), time: R.t, dust: R.dust, slain: R.slain, falls: R.falls, streak: R.bestCombo, saved: R.saved.length, relics: R.relics, unlocked, share: daily };
  setTimeout(() => { if (game.run !== R) return; unlock(); UI.hud(false); UI.over(r, { again: game.host ? () => begin() : null, leave, share: () => copy(`Moontether, ${UI.day()}\n${d.win ? 'Reached the moon' : `Climbed ${r.top} m`} in ${UI.clock(R.t)}\nScore ${score.toLocaleString()}\n${location.origin}${location.pathname}`, 'Result copied') }); }, d.win ? 2600 : 900);
}

// ---------- lessons, shown once on a first climb ----------
let lesson = 99, seenWorld = -1, hintUntil = 0;
const did = {};
const LESSONS = [
  [() => did.move > 0.8, () => 'Move with [W] [A] [S] [D] and look with the mouse'],
  [() => did.jump > 2, () => 'Jump with [Space]. Hold it to go higher'],
  [() => did.toss > 0, () => (game.solo ? 'Aim the dot at a ledge and press [Left mouse] to throw Pip. He sticks where he lands' : 'Stand next to a friend and press [E] to toss them')],
  [() => did.reel > 0.5, () => (game.solo ? 'When Pip holds, keep [Left mouse] down to reel yourself in' : 'Hold [Left mouse] to reel the chain in and pull a friend up')],
  [() => did.grip > 0.5, () => 'Hold [Right mouse] or [Shift] to grip a wall, then jump to climb it'],
];
function teach(dt, i) {
  if (performance.now() < hintUntil) return;
  if (!clicked && !document.pointerLockElement && !bot) return UI.hint('Click to steer with the mouse'); // browsers only hand over the mouse after a click, and joiners have not clicked
  if (lesson < LESSONS.length) { did.move = (did.move || 0) + (i.x || i.z ? dt : 0); did.jump = (did.jump || 0) + (i.press ? 1 : 0); did.toss = (did.toss || 0) + (i.toss ? 1 : 0); did.reel = (did.reel || 0) + (i.reel ? dt : 0); did.grip = (did.grip || 0) + (game.b.grip ? dt : 0); if (LESSONS[lesson][0]()) { lesson++; if (lesson === LESSONS.length) { save.seen = true; store(); } } if (lesson < LESSONS.length) return UI.hint(LESSONS[lesson][1]()); }
  const w = game.worldAt(game.b.y);
  if (w.idx > game.run.gate && Math.abs(game.b.y - w.y0) < 3) return UI.hint(w.summit ? 'Step into the circle to go home' : game.solo ? 'Stand in a circle to take its relic' : 'Everyone stands in one circle to take its relic');
  const c = w.circuits.find(q => game.b.ground?.id === q.plat && game.level.byId.get(q.ids[0]).until < game.run.t);
  UI.hint(c ? (game.solo ? 'Stand by one post and throw Pip at the other to light the bridge' : 'Touch both posts at once to light the bridge') : '');
}

// ---------- input ----------
const keys = new Set(), mouse = { l: false, r: false }; let press = false, dash = false, pausedAt = 0, clicked = false, throwBy = 0; // a throw asked for a moment before landing still happens
const lock = again => { // Chrome refuses for about a second after Esc, so ask once more
  const no = () => again !== true && setTimeout(() => state === 'play' && !paused && !game.run.over && !document.pointerLockElement && lock(true), 1400);
  try { canvas.requestPointerLock?.()?.catch?.(no); } catch { no(); }
};
// Where the browser never hands over the mouse, resting it against an edge of the window keeps the camera turning.
let at = null; const edge = (v, size) => (v < size * 0.05 ? -1 : v > size * 0.95 ? 1 : 0);
const track = e => { at = document.pointerLockElement ? null : [e.clientX, e.clientY]; };
document.documentElement.addEventListener('mouseleave', e => { if (state === 'play' && !paused) track(e); });
const look = (x, y) => { view.yaw -= x * save.mouse; view.pitch = Math.max(-1.35, Math.min(1.2, view.pitch - y * save.mouse)); };
const unlock = () => document.pointerLockElement && document.exitPointerLock();
function pause() { if (state !== 'play' || game.run.over || paused) return; paused = true; at = null; pausedAt = performance.now(); keys.clear(); mouse.l = mouse.r = false; unlock(); bank(); UI.pause(!game.solo, { resume, leave: () => { bank(); leave(); }, change: () => audio.level(save.vol) }); }
function resume() { paused = false; UI.hide(); lock(); }
addEventListener('keydown', e => {
  audio.wake(); if (e.target.tagName === 'INPUT') return;
  if (state === 'play' && !paused && !game.run.over) {
    if (e.code === 'Escape') return pause(); if (e.ctrlKey || e.metaKey) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!e.repeat) { if (e.code === 'Space') press = true; if (e.code === 'KeyF') dash = true; if (e.code === 'KeyE' || e.code === 'KeyQ') { if (game.solo && game.pip.st !== 'stuck' && game.pip.st !== 'fly') throwBy = performance.now() + 350; else tossed = 1; } if (/^Digit[1-4]$/.test(e.code)) game.ask({ k: 'say', i: +e.code[5] - 1 }); } keys.add(e.code);
  } else if (e.code === 'Escape' && paused && performance.now() - pausedAt > 300) resume(); // some browsers send the Esc that freed the mouse as well
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { at = null; keys.clear(); mouse.l = mouse.r = false; });
addEventListener('pointerdown', () => audio.wake());
canvas.addEventListener('mousedown', e => { if (state !== 'play' || paused) return; clicked = true; if (!document.pointerLockElement) lock(); if (e.button === 0) { mouse.l = true; if (game.solo && game.pip.st !== 'stuck' && game.pip.st !== 'fly') throwBy = performance.now() + 350; } if (e.button === 2) mouse.r = true; });
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
addEventListener('contextmenu', e => state === 'play' && e.preventDefault());
addEventListener('mousemove', e => { if (state !== 'play' || paused || game.run.over) return; track(e); const k = v => Math.max(-200, Math.min(200, v)) * 0.0023; look(k(e.movementX), k(e.movementY)); });
let held = false;
document.addEventListener('pointerlockchange', () => { const had = held; held = !!document.pointerLockElement; if (had && !held && state === 'play' && !paused && !game.run.over && !bot) pause(); });
function read(dt) {
  if (bot) return drive(dt);
  if (game.solo && performance.now() < throwBy && game.pip.charge) { throwBy = 0; tossed = 1; }
  if (at && !document.pointerLockElement) look(edge(at[0], innerWidth) * 2.6 * dt, edge(at[1], innerHeight) * 1.3 * dt);
  const on = c => keys.has(c), f = (on('KeyW') || on('ArrowUp')) - (on('KeyS') || on('ArrowDown')), s = (on('KeyD') || on('ArrowRight')) - (on('KeyA') || on('ArrowLeft')), l = Math.hypot(f, s) || 1, sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
  const i = { x: (sy * f - cy * s) / l, z: (cy * f + sy * s) / l, jump: on('Space'), press, grip: mouse.r || on('ShiftLeft') || on('ShiftRight'), reel: mouse.l, toss: !!tossed, dash, aim: view.aim || { x: 0, y: 1, z: 0 } }; press = dash = false; tossed = 0; return i;
}
function drive(dt) { // ?bot plays by itself, for testing
  const w = game.worldAt(game.b.y), b = game.b; bot.lvl = game.level; let i = { x: 0, z: 0 };
  { if (w.idx > game.run.gate && b.ground?.kind === 'shrine') { const p = w.summit ? { x: 0, z: 0 } : w.pads[1], x = p.x - b.x, z = p.z - b.z, l = Math.hypot(x, z); i = l > 0.4 ? { x: x / l, z: z / l } : i; } else i = bot.think(b, game.pip, game.run.t, game.mods(), dt); }
  if (i.toss) i.aim = { x: i.toss[0], y: i.toss[1], z: i.toss[2] }; const v = Math.hypot(b.vx, b.vz); if (v > 2) { let d = (Math.atan2(b.vx, b.vz) - view.yaw) % 6.2832; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832; view.yaw += d * dt * 1.6; } return { jump: false, press: false, grip: false, reel: false, aim: { x: 0, y: 1, z: 0 }, ...i, toss: !!i.toss };
}

// ---------- loop ----------
const still = () => ({ x: 0, z: 0, jump: false, press: false, grip: !!game.b?.grip, reel: false, toss: false, aim: { x: 0, y: 1, z: 0 } });
let last = performance.now(), click = 0;
function advance(now) {
  const dt = Math.max(0, Math.min(0.25, (now - last) / 1000)); last = now;
  if (state === 'play' && !(paused && game.solo)) { const i = paused ? still() : read(dt); if (!paused && !game.run.over) teach(dt, i); game.tick(dt, i); if (game.b.reel > 0.02 && game.b.reel < 0.99 && i.reel && (click -= dt) < 0) { click = 0.07; audio.play('ratchet'); } }
  return dt;
}
function frame(now) { requestAnimationFrame(frame); if (!window.mt?.hold) draw(now); }
function draw(now) {
  const dt = advance(now);
  if (state === 'play') { const w = game.worldAt(game.b.y); if (!passed && game.b.y > save.bestTop && game.b.ground) { passed = true; view.best = 0; toast('Higher than you have ever been'); audio.play('saved'); view.burst({ x: game.b.x, y: game.b.y + 1.4, z: game.b.z }, '#ffd27a', 30, 5); } if (w.idx !== seenWorld && game.b.ground) { seenWorld = w.idx; UI.worldTitle(w); audio.world = w.kind; } audio.wind(Math.min(0.28, Math.max(0, Math.hypot(game.b.vx, game.b.vy, game.b.vz) - 9) * 0.014) + (game.mods().wind ? 0.09 : 0)); if (!game.run.over && !paused) UI.drawHud(game, view, now); }
  else { game.run.t += dt; game.level.pose(game.run.t, -99, 999); audio.wind(0); }
  view.frame(game, Math.min(dt, 0.05), state === 'play' ? null : shot); view.pace(dt * 1000);
}
// Browsers stop drawing hidden or covered tabs. A worker keeps the climb ticking so friends are not left dangling from a statue.
const beat = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
beat.onmessage = () => { const now = performance.now(); if (state === 'play' && net && now - last > 100 && !window.mt?.hold) advance(now); };
addEventListener('beforeunload', () => { if (state === 'play') bank(); net?.close(); });

import { RELICS, LOOT } from './core.js';
backdrop(); titleScreen(); requestAnimationFrame(frame);
const invite = cleanCode(location.hash.slice(1)); if (invite.length === 5) joinScreen(invite);
addEventListener('hashchange', () => { const c = cleanCode(location.hash.slice(1)); if (c.length === 5 && state === 'title' && !net) joinScreen(c); }); // a new invite pasted into an open tab
if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) toast('Moontether needs a keyboard and mouse. Open this on a computer.');
if (params.has('bot')) { save.seen = true; opts.drift = params.get('bot') === 'drift'; if (invite.length !== 5 && !params.has('host')) begin(); if (params.has('host')) hostRoom(); }
if (params.has('bot') || params.has('test')) window.mt = { get game() { return game; }, view, get net() { return net; }, get state() { return state; }, begin, draw, on, hold: false,
  // step the game by hand: automated checks run in hidden tabs, where browsers stop drawing
  run(sec, fps = 60) { this.hold = true; for (let i = 0; i < sec * fps; i++) { const now = last + 1000 / fps; draw(now); } return game.b.y; },
  // jump to a lantern: 2 per world, shrine first
  at(n, yaw = 0, pitch = -0.1, sec = 1.5) { bot = null; game.run.at = 0; while (game.level.biomes.at(-1).idx < Math.min(game.last, (n >> 1) + 1)) { game.run.at += 2; game.grow(); } game.run.at = n; for (let i = 1; i <= n >> 1; i++) game.openGate(i); game.run.gate = Math.max(0, (n >> 1)); game.toLantern(); view.yaw = yaw; view.pitch = pitch; view.fade = 0; return this.run(sec); } };
