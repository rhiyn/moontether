// Rooms over WebRTC. The host is the hub; PeerJS's free cloud only introduces players to each other.
// When a direct connection is impossible, the same messages go through a public relay instead (relay.js).
/* global Peer */
import { listen, knock } from './relay.js';
const OPTS = { debug: 0, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] } };
export const VERSION = 3; // raise it whenever messages change: players on different versions cannot share a room
const PREFIX = 'moontether1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ', MAX = 4;
export const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), v => ABC[v % ABC.length]).join('');
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);

export class Net {
  // hooks: open(code), join(id, hello), leave(id), message(id, msg), closed(reason)
  constructor(hooks) { this.h = hooks; this.conns = new Map(); this.role = null; }

  host() {
    this.role = 'host'; this.code = makeCode();
    let opened = false;
    const peer = this.peer = new Peer(PREFIX + this.code, OPTS), relay = this.relay = listen(this.code, c => this.accept(c));
    const open = () => { if (!opened && this.peer === peer) { opened = true; this.h.open(this.code); } };
    const again = () => setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500);
    peer.on('open', open);
    peer.on('connection', c => c.on('open', () => this.accept(c)));
    peer.on('disconnected', again); // keep the room joinable
    peer.on('error', e => {
      if (opened) return; // a dropped matchmaker reconnects above; the room itself is fine
      if (e.type === 'unavailable-id') { this.close(); this.host(); }
    });
    // Without the matchmaker the room still opens, as long as a relay answers.
    const wait = (n = 0) => setTimeout(() => { if (opened || this.peer !== peer) return; if (n >= 4 && relay.ready()) open(); else if (n >= 15) this.h.closed('server'); else wait(n + 1); }, 1000);
    wait();
  }
  accept(c) {
    let id = 0;
    this.speed(c, m => id && this.h.message(id, m));
    c.on('data', m => {
      if (id) return this.h.message(id, m);
      if (m?.k !== 'hello') return;
      if (m.v !== VERSION) { c.send({ k: 'old', v: VERSION }); this.h.odd?.(); return setTimeout(() => c.close(), 500); }
      let n = 1; while (this.conns.has(n)) n++;
      if (n >= MAX) { c.send({ k: 'full' }); return setTimeout(() => c.close(), 500); }
      id = n; this.conns.set(id, c); this.h.join(id, m);
    });
    const gone = () => { if (id && this.conns.get(id) === c) { this.conns.delete(id); this.h.leave(id); } };
    c.on('close', gone); c.on('error', gone);
    c.peerConnection?.addEventListener('connectionstatechange', () => { if (['failed', 'closed'].includes(c.peerConnection.connectionState)) gone(); });
  }
  // Tries the direct route and the relay together. Direct is faster, so the relay only wins if direct fails or takes over 4 s.
  join(code, hello) {
    this.role = 'client'; this.code = code;
    const peer = this.peer = new Peer(OPTS), t0 = performance.now(), age = () => performance.now() - t0;
    let up = false, why = null, far = null;
    const fail = w => { clearInterval(timer); if (this.role && this.peer === peer) { this.close(); this.h.closed(w); } };
    const use = c => {
      up = true; clearInterval(timer); this.conns.set(0, c); this.speed(c, m => this.h.message(0, m));
      c.on('data', m => (m?.k === 'full' || m?.k === 'old' ? fail(m.k) : m?.k === 'welcome' && m.v !== VERSION ? fail('old') : this.h.message(0, m)));
      c.on('close', () => fail('host')); c.on('error', () => fail('host'));
      c.send({ k: 'hello', v: VERSION, ...hello });
    };
    const relay = this.relay = knock(code, c => { far = c; pick(); });
    const pick = () => { if (!up && far && (why || age() > 4000)) { use(far); peer.destroy(); } };
    const timer = setInterval(() => { pick(); if (!up && age() > (why === 'nobody' ? 8000 : 20000)) fail(why || 'timeout'); }, 250);
    const lost = w => { if (!up) { why ||= w; pick(); } };
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code, { reliable: true });
      c.on('open', () => { if (up) return c.close(); use(c); relay.close(); });
      c.on('close', () => lost('blocked')); c.on('error', () => lost('blocked'));
      c.peerConnection?.addEventListener('connectionstatechange', () => { if (c.peerConnection?.connectionState === 'failed') { if (this.conns.get(0) === c) fail('host'); else lost('blocked'); } });
    });
    peer.on('error', e => lost(e.type === 'peer-unavailable' ? 'nobody' : 'server'));
  }
  // A second, lossy channel for position updates, so one lost packet never stalls the rest.
  speed(c, on) {
    if (c.fast) return; // the relay brings its own
    try {
      const ch = c.peerConnection.createDataChannel('fast', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 });
      ch.onmessage = e => { try { on(JSON.parse(e.data)); } catch { /* malformed packet */ } };
      c.fast = ch;
    } catch { /* positions fall back to the reliable channel */ }
  }
  send(msg, fast, only) {
    const text = fast && JSON.stringify(msg);
    for (const [id, c] of this.conns) {
      if (only !== undefined && only !== id) continue;
      if (fast && c.fast?.readyState === 'open') { if (c.fast.bufferedAmount < 20000) c.fast.send(text); }
      else if (c.open) c.send(msg);
    }
  }
  close() { this.role = null; for (const c of this.conns.values()) c.close(); this.conns.clear(); this.relay?.close(); this.relay = null; this.peer?.destroy(); this.peer = null; }
}
