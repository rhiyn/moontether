// Rooms over WebRTC. The host is the hub; PeerJS's free cloud only introduces players to each other.
/* global Peer */
// shortcut: no relay (TURN), so two players who are both behind strict networks cannot connect. PeerJS's free
// relays are gone; add a paid or self-hosted one here if that turns out to matter.
const OPTS = { debug: 0, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] } };
const PREFIX = 'moontether1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ', MAX = 4;
export const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), v => ABC[v % ABC.length]).join('');
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);

export class Net {
  // hooks: open(code), join(id, hello), leave(id), message(id, msg), closed(reason)
  constructor(hooks) { this.h = hooks; this.conns = new Map(); this.role = null; }

  host() {
    this.role = 'host'; this.code = makeCode();
    const peer = this.peer = new Peer(PREFIX + this.code, OPTS);
    peer.on('open', () => this.h.open(this.code));
    peer.on('connection', c => c.on('open', () => this.accept(c)));
    peer.on('disconnected', () => !peer.destroyed && setTimeout(() => !peer.destroyed && peer.reconnect(), 1500)); // keep the room joinable
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { peer.destroy(); this.host(); }
      else if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(e.type) && !this.conns.size) this.h.closed('server');
    });
  }
  accept(c) {
    let id = 1; while (this.conns.has(id)) id++;
    if (id >= MAX) { c.send({ k: 'full' }); return setTimeout(() => c.close(), 500); }
    this.conns.set(id, c); this.speed(c, m => this.h.message(id, m));
    let greeted = false;
    c.on('data', m => {
      if (!greeted) { if (m?.k === 'hello') { greeted = true; this.h.join(id, m); } return; }
      this.h.message(id, m);
    });
    const gone = () => { if (this.conns.get(id) === c) { this.conns.delete(id); this.h.leave(id); } };
    c.on('close', gone); c.on('error', gone);
    c.peerConnection.addEventListener('connectionstatechange', () => { if (['failed', 'closed'].includes(c.peerConnection.connectionState)) gone(); });
  }
  join(code, hello) {
    this.role = 'client'; this.code = code;
    const peer = this.peer = new Peer(OPTS);
    let up = false;
    const timer = setTimeout(() => !up && fail('timeout'), 15000);
    const fail = why => { clearTimeout(timer); if (this.role) { this.close(); this.h.closed(why); } };
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code, { reliable: true });
      c.on('open', () => { up = true; clearTimeout(timer); this.conns.set(0, c); this.speed(c, m => this.h.message(0, m)); c.send({ k: 'hello', ...hello }); });
      c.on('data', m => (m?.k === 'full' ? fail('full') : this.h.message(0, m)));
      c.on('close', () => fail(up ? 'host' : 'timeout')); c.on('error', () => fail('host'));
      c.peerConnection?.addEventListener('connectionstatechange', () => { if (c.peerConnection?.connectionState === 'failed') fail(up ? 'host' : 'blocked'); });
    });
    peer.on('error', e => { if (e.type === 'peer-unavailable') fail('nobody'); else if (!up) fail('server'); });
  }
  // A second, lossy channel for position updates, so one lost packet never stalls the rest.
  speed(c, on) {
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
  close() { this.role = null; for (const c of this.conns.values()) c.close(); this.conns.clear(); this.peer?.destroy(); this.peer = null; }
}
