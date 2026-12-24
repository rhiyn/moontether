// The backup route: a tiny MQTT client that passes messages through a free public relay when two networks refuse to connect directly.
// shortcut: public relays are unencrypted to whoever runs or watches them and promise no uptime, so only game state goes through. Use a private relay if either starts to matter.
export const RELAYS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const enc = new TextEncoder(), dec = new TextDecoder();
const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
export const packet = (type, body) => { let n = body.length; const l = []; do { const d = n % 128; n >>= 7; l.push(n ? d | 128 : d); } while (n); return new Uint8Array([type, ...l, ...body]); };
// Splits a byte buffer into whole packets, and returns what is left over.
export function unpack(buf, on) {
  for (;;) {
    let n = 0, i = 1, d;
    do { if (i >= buf.length || i > 4) return buf; d = buf[i]; n += (d & 127) << (7 * (i - 1)); i++; } while (d & 128);
    if (buf.length < i + n) return buf;
    on(buf[0], buf.subarray(i, i + n)); buf = buf.subarray(i + n);
  }
}
export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), v => v.toString(16).padStart(2, '0')).join('');

// hooks: up(), down(), message(object)
class Line {
  constructor(url, topic, hooks) {
    this.id = 1; let rest = new Uint8Array(0), up = false;
    const ws = this.ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer';
    const ping = setInterval(() => up && ws.send(packet(0xc0, [])), 30000);
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 150, ...str('mt' + randomId())]));
    ws.onclose = () => { clearInterval(ping); up = false; hooks.down(); };
    ws.onmessage = e => {
      const add = new Uint8Array(e.data), all = new Uint8Array(rest.length + add.length); all.set(rest); all.set(add, rest.length);
      rest = unpack(all, (type, b) => {
        if (type === 0x20) { if (b[1]) ws.close(); else ws.send(packet(0x82, [0, 1, ...str(topic), 1])); }
        else if (type === 0x90) { if (b[2] > 2) ws.close(); else { up = true; hooks.up(); } }
        else if (type >> 4 === 3) {
          let i = 2 + (b[0] << 8 | b[1]);
          if (type & 6) { ws.send(packet(0x40, [b[i], b[i + 1]])); i += 2; }
          let m; try { m = JSON.parse(dec.decode(b.subarray(i))); } catch { return; }
          if (m && typeof m === 'object') hooks.message(m);
        }
      });
    };
  }
  // Must-arrive messages are queued by the relay; positions are dropped if they cannot go now.
  send(topic, m, fast) {
    if (this.ws.readyState !== 1 || (fast && this.ws.bufferedAmount > 20000)) return;
    this.id = this.id % 65535 + 1;
    this.ws.send(packet(fast ? 0x30 : 0x32, [...str(topic), ...(fast ? [] : [this.id >> 8, this.id & 255]), ...enc.encode(JSON.stringify(m))]));
  }
  close() { this.ws.close(); }
}

const EVERY = 4000, MISSES = 5, FAST = 60; // ms between checks, silent checks before giving up, ms between positions
// One player at the far end, with the parts of a PeerJS connection that Net uses.
class Far {
  constructor(put) {
    this.put = put; this.open = true; this.on_ = {}; this.miss = 0; this.last = 0; this.sent = 0; this.got = 0;
    // The far side answers from its message handler, so a hidden tab with slowed timers still counts as present.
    this.beat = setInterval(() => { if (++this.miss > MISSES) this.end(); else put({ k: 'ping' }); }, EVERY);
    this.fast = { readyState: 'open', bufferedAmount: 0, send: text => { const t = performance.now(); if (t - this.last >= FAST) { this.last = t; put({ k: 'msg', m: JSON.parse(text) }, true); } } };
  }
  on(name, f) { this.on_[name] = f; }
  send(m) { this.put({ k: 'msg', m, n: ++this.sent }); }
  take(m) { this.miss = 0; if (m.k === 'ping') this.put({ k: 'pong' }); else if (m.k === 'bye') this.end(); else if (m.k === 'msg') { if (m.n <= this.got) return; this.got = m.n ?? this.got; this.on_.data?.(m.m); } } // the relay may deliver a message twice
  end() { if (!this.open) return; this.open = false; clearInterval(this.beat); this.on_.close?.(); }
  close() { if (this.open) this.put({ k: 'bye' }); this.end(); }
}

const room = code => `moontether1/${code}`;
// The host waits on every relay. accept(far) runs for each player who says hello. Returns { ready(), close() }.
export function listen(code, accept) {
  let shut = false; const lines = new Map();
  const start = url => {
    const fars = new Map();
    const line = new Line(url, `${room(code)}/host`, {
      up: () => lines.set(url, line),
      down: () => { lines.delete(url); for (const f of [...fars.values()]) f.end(); if (!shut) setTimeout(() => !shut && start(url), 3000); },
      message: m => {
        const from = m.from; if (typeof from !== 'string' || !/^[0-9a-f]{16}$/.test(from)) return;
        const put = (x, fast) => line.send(`${room(code)}/${from}`, x, fast), far = fars.get(from);
        if (far?.open) return far.take(m);
        if (m.k === 'knock') put({ k: 'here' });
        else if (m.k === 'msg' && m.m?.k === 'hello' && fars.size < 16) { const f = new Far(put), end = f.end.bind(f); f.end = () => { end(); fars.delete(from); }; fars.set(from, f); accept(f); f.take(m); }
        else if (m.k !== 'bye') put({ k: 'bye' });
      },
    });
  };
  RELAYS.forEach(start);
  return { ready: () => lines.size > 0, close() { shut = true; for (const l of lines.values()) l.close(); } };
}
// A joiner knocks on every relay. found(far) runs once, for the first one the host answers on. Returns { close() }.
export function knock(code, found) {
  const me = randomId(); let far = null, shut = false;
  const lines = RELAYS.map(url => {
    let iv; const put = (x, fast) => line.send(`${room(code)}/host`, { ...x, from: me }, fast);
    const line = new Line(url, `${room(code)}/${me}`, {
      up: () => { put({ k: 'knock' }); iv = setInterval(() => put({ k: 'knock' }), 2000); },
      down: () => { clearInterval(iv); if (far?.line === line) far.end(); },
      message: m => {
        if (far) return far.line === line && far.take(m);
        if (m.k !== 'here' || shut) return;
        far = new Far(put); far.line = line; lines.forEach(l => l !== line && l.close()); clearInterval(iv); found(far);
      },
    });
    return line;
  });
  return { close() { shut = true; far?.close(); for (const l of lines) l.close(); } };
}
