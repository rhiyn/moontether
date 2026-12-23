// Menus, HUD and everything saved between visits.
import { BIOMES, OMENS, RELICS, TIERS, MID } from './core.js';
import { COLORS, HATS, CHAINS, STAR_NAMES } from './view.js';
import { RISE } from './gen.js';

const $ = id => document.getElementById(id);
export const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k === 'style' ? e.style.cssText = v : k in e && k !== 'list' ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
};
const pt = () => h('span', { className: 'pt' });
export const day = () => new Date().toISOString().slice(0, 10);
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- saved progress ----------
export const FEATS = {
  first: ['Out of the water', 'Reach the first shrine'], half: ['Weatherproof', 'Reach Aurora Reach'], moon: ['Home again', 'Reach the moon'], fast: ['Shooting star', 'Reach the moon in 15 minutes'],
  pair: ['Better together', 'Reach the moon with a friend'], four: ['Constellation', 'Reach a shrine as a group of four'], toss: ['Good arm', 'Toss a star 100 times'], steady: ['Never let go', 'Reach the moon without a fall'],
  slice: ['Clothesline', 'Slice 8 shades in one climb'], hunter: ['Night watch', 'Slice 100 shades in all'], rich: ['Pockets full', 'Collect 200 stardust in one climb'], hoard: ['Dragon', 'Collect 2,000 stardust in all'],
  t3: ['Crescent', 'Reach the moon at the 4th phase'], t6: ['Half dark', 'Reach the moon at the 7th phase'], t9: ['Total eclipse', 'Reach the moon at the last phase'], deep: ['Past the moon', 'Reach world 10 in Endless'],
};
const KEY = 'moontether';
const fresh = { name: '', dust: 0, owned: ['none', 'sprout', 'iron', 'star'], look: { hat: 'none', chain: 'iron' }, tier: 0, best: { climb: 0, endless: 0, daily: {} }, feats: [], shades: 0, total: 0, tosses: 0, seen: false, vol: { music: 0.6, sfx: 0.8 }, mouse: 1 };
export const save = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)) || {}; return { ...fresh, ...s, best: { ...fresh.best, ...s.best }, vol: { ...fresh.vol, ...s.vol }, look: { ...fresh.look, ...s.look } }; } catch { return structuredClone(fresh); } })();
export const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window: progress lasts until the tab closes */ } };
export const cleanLook = l => ({ hat: HATS[l?.hat] ? l.hat : 'none', chain: CHAINS[l?.chain] ? l.chain : 'iron' });

let toastT;
export function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }
export function feat(id) { if (save.feats.includes(id)) return; save.feats.push(id); save.dust += 50; store(); toast(`Star lit: ${FEATS[id][0]}. +50 stardust`); }

// ---------- menus ----------
const menu = $('menu');
export function show(...kids) { menu.className = ''; menu.replaceChildren(...kids.flat().filter(Boolean)); menu.scrollTop = 0; (menu.querySelector('[autofocus]') || menu.querySelector('button'))?.focus({ focusVisible: false, preventScroll: true }); }
export const hide = () => menu.replaceChildren();
export const back = fn => h('button', { className: 'plain', onclick: fn }, 'Back');

const XS = [14, 74, 34, 104, 58, 20];
export function title(items) {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), ul = h('ul', { className: 'sky' }), n = items.length;
  for (let i = 1; i < n; i++) { const l = document.createElementNS(line.namespaceURI, 'line'); for (const [k, v] of [['x1', XS[i - 1]], ['x2', XS[i]]]) l.setAttribute(k, v); l.setAttribute('y1', `${(i - 0.5) / n * 100}%`); l.setAttribute('y2', `${(i + 0.5) / n * 100}%`); line.append(l); }
  ul.append(h('li', { style: 'position:absolute;inset:0;height:auto;padding:0;pointer-events:none', 'aria-hidden': 'true' }, line)); items.forEach(([t, f], i) => ul.append(h('li', { style: `--x:${XS[i]}px` }, h('button', { onclick: f }, pt(), t))));
  show(h('h1', { 'aria-label': 'Moontether' }, 'M', h('span', { className: 'links' }, h('i'), h('i'), h('i')), 'ntether'), h('p', { className: 'lede' }, 'You are a fallen star on a chain. Climb back to the moon, alone or with up to three friends.'), ul);
}
export const MODES = { climb: ['The climb', 'Five worlds, then the moon. A new tower every time.'], daily: ["Today's climb", 'The same tower for everyone today.'], endless: ['Endless', 'The worlds repeat and the Hush gets faster. How high can you go?'] };
// The run options. `room` is null when alone, else { code, crew, host }.
export function setup(s, room, act) {
  const lock = room && !room.host, draw = () => setup(s, room, act), kids = [h('h2', {}, room ? 'Climb with friends' : 'Climb alone')];
  if (room) kids.push(h('p', {}, room.host ? 'Send friends this code, or the link.' : 'You are in room'), h('p', { className: 'code' }, room.code || '. . . . .'), room.host && h('button', { className: 'plain', style: 'align-self:flex-start', disabled: !room.code, onclick: act.copy }, 'Copy invite link'),
    h('ul', { className: 'crew' }, [0, 1, 2, 3].map(i => { const p = room.crew.find(q => q.id === i); return h('li', { style: `--c:${COLORS[i]}`, className: p ? '' : 'empty' }, pt(), p ? p.name : 'Open spot'); })));
  if (lock) return show(kids, h('h3', {}, MODES[s.mode][0]), h('p', {}, MODES[s.mode][1]), h('p', { style: 'margin-top:1.5rem' }, 'Waiting for the host to start.'), h('div', { className: 'row' }, h('button', { className: 'plain', onclick: act.leave }, 'Leave room')));
  kids.push(h('div', { className: 'pick', role: 'group', 'aria-label': 'Kind of climb', style: 'margin-top:1rem' }, Object.entries(MODES).map(([k, [n, d]]) => h('button', { 'aria-pressed': s.mode === k, onclick: () => { s.mode = k; act.change(); draw(); } }, pt(), h('b', {}, n), h('small', {}, d)))));
  if (s.mode !== 'daily') kids.push(h('h3', {}, 'Difficulty'), h('div', { className: 'moons', role: 'group', 'aria-label': 'Difficulty' }, TIERS.map((t, i) => h('button', { 'aria-pressed': s.tier === i, disabled: i > save.tier, title: i > save.tier ? 'Reach the moon at the phase before this one' : t, 'aria-label': `Phase ${i + 1}. ${t}`, style: `--p:${120 - i * 7.5}%`, onclick: () => { s.tier = i; act.change(); draw(); } }))),
    h('p', { style: 'margin-top:.6rem' }, s.tier ? `${TIERS[s.tier]} Everything before it still applies.` : TIERS[0]),
    h('div', { className: 'pick' }, h('button', { 'aria-pressed': !!s.drift, onclick: () => { s.drift = !s.drift; act.change(); draw(); } }, pt(), h('b', {}, 'Practice'), h('small', {}, 'No rising Hush and no way to lose. Scores are not kept.'))));
  show(kids, h('div', { className: 'row' }, h('button', { className: 'go', autofocus: true, disabled: !!room && !room.code, onclick: act.start }, 'Start climbing'), h('button', { className: 'plain', onclick: act.leave }, room ? 'Close room' : 'Back')));
}
export function join(code, go, out) {
  const i = h('input', { type: 'text', className: 'big', maxLength: 5, value: code || '', 'aria-label': 'Room code', autocomplete: 'off', spellcheck: false, autofocus: true });
  show(h('h2', {}, 'Join a friend'), h('p', { style: 'margin-bottom:.8rem' }, 'Type the five letters from their screen.'), h('form', { onsubmit: e => { e.preventDefault(); go(i.value); } }, i, h('div', { className: 'row' }, h('button', { className: 'go' }, 'Join room'), h('button', { type: 'button', className: 'plain', onclick: out }, 'Back')))); i.select();
}
export const wait = (text, out) => show(h('h2', {}, text), h('p', {}, 'This usually takes a few seconds.'), h('div', { className: 'row' }, h('button', { className: 'plain', onclick: out }, 'Cancel')));
export const notice = (head, text, out) => show(h('h2', {}, head), h('p', {}, text), h('div', { className: 'row' }, h('button', { className: 'go', onclick: out }, 'Back to title')));
export function wardrobe(changed, out) {
  const draw = () => wardrobe(changed, out), row = (kind, table) => h('div', { className: 'shop' }, Object.entries(table).map(([k, [n, cost]]) => { const own = save.owned.includes(k), poor = !own && save.dust < cost; return h('button', { 'aria-pressed': save.look[kind] === k, className: poor ? 'short' : '', onclick: () => { if (!own) { if (poor) return toast(`${n} costs ${cost} stardust. You have ${save.dust}.`); save.dust -= cost; save.owned.push(k); toast(`${n} is yours`); } save.look[kind] = k; store(); changed(); draw(); } }, pt(), h('b', {}, n), !own && h('small', {}, `${cost} stardust`)); }));
  const name = h('input', { type: 'text', maxLength: 14, value: save.name, placeholder: STAR_NAMES[0], 'aria-label': 'Your name', autocomplete: 'off', spellcheck: false, oninput: e => { save.name = e.target.value.trim(); store(); changed(); } });
  show(h('h2', {}, 'Wardrobe'), h('p', {}, `You have ${save.dust} stardust. Collect more on every climb.`), h('h3', {}, 'Name'), name, h('h3', {}, 'Hats'), row('hat', HATS), h('h3', {}, 'Chains'), row('chain', CHAINS), h('div', { className: 'row' }, back(out)));
}
export function chart(out) {
  const P = [[40, 300], [105, 222], [60, 138], [128, 52], [345, 336], [405, 256], [325, 172], [385, 88], [690, 296], [620, 214], [700, 132], [635, 48], [900, 338], [965, 260], [905, 176], [985, 92]], ids = Object.keys(FEATS), on = i => save.feats.includes(ids[i]), S = 'http://www.w3.org/2000/svg', el = (t, a, x) => { const e = document.createElementNS(S, t); for (const k in a) e.setAttribute(k, a[k]); if (x) e.textContent = x; return e; };
  const svg = el('svg', { viewBox: '20 20 1180 340', role: 'img', 'aria-label': `Star chart, ${save.feats.length} of ${ids.length} lit` });
  P.forEach(([x, y], i) => { if (i % 4) svg.append(el('line', { x1: P[i - 1][0], y1: P[i - 1][1], x2: x, y2: y, class: on(i) && on(i - 1) ? 'on' : '' })); });
  P.forEach(([x, y], i) => { const g = el('g', { class: on(i) ? 'on' : '' }), r = on(i) ? 13 : 8; g.append(el('path', { d: `M${x} ${y - r}L${x + r * 0.28} ${y - r * 0.28}L${x + r} ${y}L${x + r * 0.28} ${y + r * 0.28}L${x} ${y + r}L${x - r * 0.28} ${y + r * 0.28}L${x - r} ${y}L${x - r * 0.28} ${y - r * 0.28}Z` }), el('text', { x: x + 24, y: y - 1 }, FEATS[ids[i]][0]), el('text', { x: x + 24, y: y + 16, class: 'how' }, FEATS[ids[i]][1])); svg.append(g); });
  show(h('h2', {}, 'Star chart'), h('p', {}, `${save.feats.length} of ${ids.length} stars lit. Each one is worth 50 stardust.`), h('div', { className: 'chart', style: 'margin:1.6rem 0' }, svg), h('p', {}, `Best climb ${save.best.climb.toLocaleString()}. Best endless ${save.best.endless.toLocaleString()}. Best today ${(save.best.daily[day()] || 0).toLocaleString()}.`), h('div', { className: 'row' }, back(out))); menu.className = 'dim';
}
const CONTROLS = [['W A S D', 'Move'], ['Space', 'Jump. Press it again on a tight chain to hop higher'], ['Right mouse or Shift', 'Grip. Hold on to a wall, or plant your feet so friends can hang from you'], ['Left mouse', 'Reel. Winch the chain in to climb it, or to haul a friend up. Alone, click to throw Pip first'], ['E', 'Toss the friend next to you. Alone, throw Pip or call him back'], ['1 2 3 4', 'Call out Wait, Go, Hold on, Nice'], ['Esc', 'Pause']];
export const help = out => (show(h('h2', {}, 'How to climb'), h('dl', {}, CONTROLS.flatMap(([k, d]) => [h('dt', {}, k), h('dd', {}, d)])), h('p', { style: 'margin-top:1.6rem' }, 'The chain is your best tool. Sweep it through stardust to collect it, and through shades to slice them. Stay above the Hush, the dark tide that rises behind you. At each shrine, everyone stands in one circle to choose a relic.'), h('div', { className: 'row' }, back(out))), menu.className = 'dim');
export function pause(together, act) {
  const range = (label, get, set, max = 1) => h('label', { className: 'slide' }, label, h('input', { type: 'range', min: 0, max, step: 0.05, value: get(), oninput: e => { set(+e.target.value); store(); act.change(); } }));
  show(h('h2', {}, 'Paused'), together && h('p', { style: 'margin-bottom:1rem' }, 'Your friends are still climbing.'), range('Music', () => save.vol.music, v => (save.vol.music = v)), range('Sounds', () => save.vol.sfx, v => (save.vol.sfx = v)), range('Mouse speed', () => save.mouse, v => (save.mouse = Math.max(0.1, v)), 2.5), h('div', { className: 'row' }, h('button', { className: 'go', autofocus: true, onclick: act.resume }, 'Keep climbing'), h('button', { className: 'plain', onclick: act.leave }, 'Leave this climb'))); menu.className = 'dim';
}
export function over(r, act) {
  show(h('h2', {}, r.win ? 'You reached the moon' : 'The Hush caught you'), h('p', { className: 'score' }, r.score.toLocaleString()), h('p', { style: 'margin-top:.4rem' }, r.practice ? 'Practice climb, so this score is not kept.' : r.record ? 'Your best yet.' : `Your best is ${r.best.toLocaleString()}.`),
    h('dl', { className: 'tally' }, [['Height', `${r.top} m`], ['Time', clock(r.time)], ['Stardust', r.dust], ['Shades sliced', r.slain], ['Falls', r.falls], r.relics.length && ['Relics', r.relics.map(k => RELICS[k][0]).join(', ')]].filter(Boolean).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))])),
    r.unlocked && h('p', { style: 'margin-top:1.2rem;color:var(--gold)' }, 'A harder phase of the moon is open.'),
    h('div', { className: 'row' }, act.again ? h('button', { className: 'go', autofocus: true, onclick: act.again }, 'Climb again') : h('p', {}, 'Waiting for the host.'), r.share && h('button', { className: 'plain', onclick: act.share }, 'Copy result'), h('button', { className: 'plain', onclick: act.leave }, 'Back to title'))); menu.className = 'dim';
}

// ---------- HUD ----------
let titleT, hintKey, lastRail = 0;
export function announce(head, sub) { const t = $('title'); t.children[0].textContent = head; t.children[1].textContent = sub || ''; t.classList.add('on'); clearTimeout(titleT); titleT = setTimeout(() => t.classList.remove('on'), 4200); }
export const worldTitle = w => announce(w.summit ? 'The moon gate' : BIOMES[w.kind], w.summit ? 'Everyone into the circle' : w.omen === 'clear' ? '' : `${OMENS[w.omen][0]}. ${OMENS[w.omen][1]}.`);
// Hints may hold [Key] markers, which become key caps.
export function hint(text) { if (text === hintKey) return; hintKey = text; const e = $('hint'); e.classList.toggle('on', !!text); if (text) e.replaceChildren(...text.split(/(\[[^\]]+\])/).map(s => (s[0] === '[' ? h('kbd', {}, s.slice(1, -1)) : s))); }
const SAY = ['Wait', 'Go!', 'Hold on!', 'Nice!'];
const tags = new Map();
function tag(key, xy, build) { let t = tags.get(key); if (!xy) { if (t) t.e.hidden = true; return; } const sig = build.sig; if (!t || t.sig !== sig) { t?.e.remove(); t = { sig, e: build.make() }; tags.set(key, t); $('tags').append(t.e); } t.e.hidden = false; t.used = true; t.e.style.left = xy[0] + 'px'; t.e.style.top = xy[1] + 'px'; }
export function hud(on) { $('hud').hidden = !on; if (!on) { for (const t of tags.values()) t.e.remove(); tags.clear(); hint(''); } }
export function drawHud(game, view, now) {
  const R = game.run, b = game.b; for (const t of tags.values()) t.used = false;
  // the grip ring sits beside your star
  const at = view.project(b.x, b.y + 1.1, b.z), ring = $('ring'); ring.classList.toggle('on', b.stam < 0.985 && !!at); ring.classList.toggle('low', b.tired || b.stam < 0.3); if (at) { ring.style.left = at[0] + 62 + 'px'; ring.style.top = at[1] + 'px'; } $('ring-v').style.strokeDashoffset = 100 * (1 - b.stam);
  $('reticle').classList.toggle('off', game.solo && !game.pip.charge && game.pip.st !== 'stuck'); $('reticle').classList.toggle('on', game.solo && view.canStick && game.pip.st === 'follow' && game.pip.charge > 0);
  for (const [id, p] of game.players) if (id !== game.me || p.say) tag('p' + id, view.project(p.b.x, p.b.y + 2.05, p.b.z), { sig: p.name + (p.say?.i ?? ''), make: () => h('p', { style: `--c:${COLORS[id]}` }, p.say && h('em', {}, SAY[p.say.i]), id !== game.me && p.name) });
  const w = game.worldAt(b.y); if (w.idx > R.gate && !w.summit && w.idx < game.last && Math.abs(b.y - w.y0) < 6) game.offers(w.idx).forEach((k, i) => tag('r' + i, view.project(w.pads[i].x, w.y0 + 2.6, w.pads[i].z), { sig: k + w.idx, make: () => h('p', { className: RELICS[k][2] ? 'curse' : '', style: RELICS[k][2] ? '' : '--c:#ffd27a' }, RELICS[k][0], h('small', {}, RELICS[k][1])) }));
  for (const t of tags.values()) if (!t.used) t.e.hidden = true;
  if (now - lastRail < 100) return; lastRail = now;
  $('dust').lastChild.textContent = R.dust; const n = Math.max(R.glow, 3); if ($('glow').dataset.v !== R.glow + '/' + R.drift) { $('glow').dataset.v = R.glow + '/' + R.drift; $('glow').replaceChildren(...(R.drift ? [] : Array.from({ length: n }, (_, i) => h('i', { className: i < R.glow ? '' : 'off' })))); }
  if ($('relics').childElementCount !== R.relics.length) $('relics').replaceChildren(...R.relics.map(k => h('li', {}, RELICS[k][0])));
  const cyc = Math.floor((w.summit ? w.idx - 1 : w.idx) / 5) * 5, lo = game.level.biomes[cyc].y0, hi = game.level.biomes[cyc + 5]?.y0 ?? Math.max(lo + (RISE + 1) * 5, game.level.biomes.at(-1).y0 + (cyc + 5 - game.level.biomes.at(-1).idx) * (RISE + 1)), pc = y => Math.min(100, Math.max(0, (y - lo) / (hi - lo) * 100));
  $('rail-tide').style.height = R.drift || !(R.rise || R.falls) ? 0 : pc(R.tide) + '%';
  $('rail-marks').replaceChildren(...game.level.biomes.filter(q => q.idx > cyc && q.idx < cyc + 5).map(q => h('b', { style: `bottom:${pc(q.y0)}%` })), ...[...game.players].map(([id, p]) => h('i', { style: `--c:${COLORS[id]};bottom:${pc(p.b.y)}%` })), h('span', { style: `bottom:${pc(b.y)}%` }, `${Math.max(0, Math.round(b.y))} m`));
}
export { MID };
