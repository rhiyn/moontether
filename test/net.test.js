import test from 'node:test';
import assert from 'node:assert/strict';
import { packet, unpack } from '../src/relay.js';
import { Net, VERSION } from '../src/net.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
// A stand-in for the public relay, in memory.
const subs = new Map();
class FakeSocket {
  constructor(url) { this.url = url; this.readyState = 0; this.bufferedAmount = 0; setTimeout(() => { this.readyState = 1; this.onopen(); }); }
  push(p) { setTimeout(() => this.readyState === 1 && this.onmessage({ data: p.slice().buffer })); }
  send(p) {
    unpack(p, (t, b) => {
      if (t === 0x10) this.push(packet(0x20, [0, 0]));
      else if (t === 0x82) { this.topic = this.url + new TextDecoder().decode(b.subarray(4, 4 + (b[2] << 8 | b[3]))); subs.set(this.topic, [...(subs.get(this.topic) || []), this]); this.push(packet(0x90, [0, 1, 1])); }
      else if (t >> 4 === 3) { const n = b[0] << 8 | b[1]; for (const s of subs.get(this.url + new TextDecoder().decode(b.subarray(2, 2 + n))) || []) s.push(packet(t, b)); }
    });
  }
  close() { if (this.readyState === 3) return; this.readyState = 3; if (this.topic) subs.set(this.topic, subs.get(this.topic).filter(s => s !== this)); setTimeout(() => this.onclose()); }
}
const peers = [];
class FakePeer { // a matchmaker that opens rooms but never manages to connect anyone
  constructor(id) { this.f = {}; this.reconnects = 0; peers.push(this); setTimeout(() => this.emit('open')); this.id = id; }
  on(n, f) { this.f[n] = f; } emit(n, x) { this.f[n]?.(x); }
  connect() { setTimeout(() => this.emit('error', { type: 'peer-unavailable' })); return { on() {} }; }
  reconnect() { this.reconnects++; this.disconnected = false; } destroy() { this.destroyed = true; }
}
globalThis.WebSocket = FakeSocket; globalThis.Peer = FakePeer;

test('relay packets survive being split and joined', () => {
  const a = packet(0x30, new Uint8Array(300).fill(7)), b = packet(0xd0, []), all = new Uint8Array([...a, ...b]);
  for (let cut = 0; cut <= all.length; cut++) {
    const got = []; const rest = unpack(all.slice(0, cut), (t, x) => got.push([t, x.length]));
    unpack(new Uint8Array([...rest, ...all.slice(cut)]), (t, x) => got.push([t, x.length]));
    assert.deepEqual(got, [[0x30, 300], [0xd0, 0]]);
  }
});

test('an empty room survives losing the matchmaker', async () => {
  let code, closed; const net = new Net({ open: c => { code = c; }, closed: w => { closed = w; }, leave() {} });
  net.host(); await wait(30); assert.ok(code);
  const p = peers.at(-1); p.disconnected = true; p.emit('error', { type: 'network' }); p.emit('disconnected'); await wait(1700);
  assert.equal(closed, undefined); assert.equal(p.reconnects, 1); net.close();
});

test('friends who cannot connect directly play through the relay, up to four', async () => {
  const log = []; let code;
  const host = new Net({ open: c => { code = c; }, closed() {}, join: (id, m) => { log.push(['join', id, m.name]); host.send({ k: 'welcome', v: VERSION, id }, false, id); }, leave: id => log.push(['leave', id]), message: (id, m) => log.push([id, m.k]) });
  host.host(); await wait(30);
  const got = [], guest = n => { const g = new Net({ message: (_, m) => got.push([n, m.k, m.id]), closed: w => got.push([n, w]) }); g.join(code, { name: n }); return g; };
  const a = guest('a'); await wait(600); const b = guest('b'); await wait(600); const c = guest('c'); await wait(600); guest('d'); await wait(600);
  assert.deepEqual(got, [['a', 'welcome', 1], ['b', 'welcome', 2], ['c', 'welcome', 3], ['d', 'full']]);
  a.send({ k: 'ask' }); a.send({ k: 'st' }, true); await wait(50); assert.deepEqual(log.slice(3), [[1, 'ask'], [1, 'st']]);
  b.close(); await wait(50); assert.deepEqual(log.at(-1), ['leave', 2]);
  host.close(); await wait(50); assert.deepEqual(got.slice(4), [['a', 'host'], ['c', 'host']]); a.close(); c.close();
});
