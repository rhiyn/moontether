// All sound is synthesised here. Music is composed as you climb: each world has its own chords, pace and colour.
const SONG = [
  { root: 45, chords: [[0, 7, 12, 16], [-3, 4, 9, 16], [5, 9, 12, 19], [-5, 2, 11, 14]], scale: [0, 2, 4, 7, 9], bpm: 54, cut: 620, bell: 'sine', dens: 0.35 },
  { root: 50, chords: [[0, 7, 10, 15], [-4, 3, 8, 15], [3, 7, 10, 17], [-2, 5, 10, 14]], scale: [0, 3, 5, 7, 10], bpm: 76, cut: 1100, bell: 'triangle', dens: 0.5 },
  { root: 48, chords: [[0, 7, 11, 16], [5, 9, 12, 16], [-3, 4, 7, 12], [-5, 2, 7, 11]], scale: [0, 2, 4, 7, 11], bpm: 84, cut: 1700, bell: 'triangle', dens: 0.55 },
  { root: 43, chords: [[0, 7, 12, 15], [-4, 3, 8, 12], [1, 8, 12, 17], [-2, 5, 10, 13]], scale: [0, 2, 3, 7, 8], bpm: 96, cut: 900, bell: 'square', dens: 0.6, drum: true },
  { root: 52, chords: [[0, 7, 14, 16], [-3, 4, 11, 16], [-7, 5, 9, 16], [-5, 2, 9, 14]], scale: [0, 2, 4, 6, 9], bpm: 66, cut: 1900, bell: 'sine', dens: 0.6 },
];
const hz = n => 440 * 2 ** ((n - 69) / 12);
export class Audio {
  constructor(vol) { this.vol = vol; this.world = 1; this.beat = 0; this.streak = 0; this.last = 0; }
  // Browsers only allow sound after a click or key press.
  wake() {
    if (this.x) return this.x.state === 'suspended' && this.x.resume();
    const X = window.AudioContext || window.webkitAudioContext; if (!X) return;
    const x = this.x = new X(), len = x.sampleRate * 3.2, imp = x.createBuffer(2, len, x.sampleRate);
    for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.8; }
    this.out = x.createDynamicsCompressor(); this.out.connect(x.destination);
    this.verb = x.createConvolver(); this.verb.buffer = imp; const wet = x.createGain(); wet.gain.value = 0.34; this.verb.connect(wet).connect(this.out);
    this.music = x.createGain(); this.sfx = x.createGain(); for (const b of [this.music, this.sfx]) { b.connect(this.out); b.connect(this.verb); }
    this.noise = x.createBuffer(1, x.sampleRate * 2, x.sampleRate); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const w = x.createBufferSource(); w.buffer = this.noise; w.loop = true; this.windF = x.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 400; this.windF.Q.value = 0.6; this.windG = x.createGain(); this.windG.gain.value = 0; w.connect(this.windF).connect(this.windG).connect(this.sfx); w.start();
    this.level(); this.next = x.currentTime + 0.2; setInterval(() => this.plan(), 120);
  }
  level(v = this.vol) { this.vol = v; if (this.x) { this.music.gain.setTargetAtTime(v.music * 0.95, this.x.currentTime, 0.1); this.sfx.gain.setTargetAtTime(v.sfx * 0.9, this.x.currentTime, 0.1); } }
  tone(type, f, t, d, g, { to = 0, bus = this.sfx, cut = 0, a = 0.005, det = 0 } = {}) {
    const x = this.x, o = x.createOscillator(), e = x.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); o.detune.value = det;
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + d); let n = o;
    if (cut) { const q = x.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; o.connect(q); n = q; } n.connect(e).connect(bus); o.start(t); o.stop(t + d + 0.05);
  }
  hiss(t, d, g, f, q = 1, to = 0, type = 'bandpass') { const x = this.x, s = x.createBufferSource(), b = x.createBiquadFilter(), e = x.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); b.Q.value = q; e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b).connect(e).connect(this.sfx); s.start(t, Math.random()); s.stop(t + d + 0.05); }
  plan() {
    if (this.x.state !== 'running') return; if (this.next < this.x.currentTime - 1) this.next = this.x.currentTime + 0.1;
    while (this.next < this.x.currentTime + 0.5) {
      const s = SONG[this.world], q = 60 / s.bpm / 2, t = this.next, i = this.beat % 64, ch = s.chords[Math.floor(i / 16)], m = this.music;
      if (i % 16 === 0) for (const n of ch) for (const d of [-6, 7]) this.tone('sawtooth', hz(s.root + n + 12), t, q * 17, 0.021, { bus: m, cut: s.cut, a: q * 4, det: d });
      if (i % 8 === 0) this.tone('sine', hz(s.root + ch[0] - (ch[0] > 3 ? 12 : 0)), t, q * 7, 0.15, { bus: m, a: 0.04 });
      if (Math.random() < s.dens * (i % 2 ? 0.55 : 1)) { const n = s.scale[Math.floor(Math.random() * 5)] + 12 * (2 + Math.floor(Math.random() * 2)); this.tone(s.bell, hz(s.root + n), t, 1.5, s.bell === 'square' ? 0.018 : 0.05, { bus: m, cut: 2600 }); }
      if (s.drum && i % 4 === 0) this.tone('sine', 90, t, 0.22, i % 8 ? 0.07 : 0.17, { to: 38, bus: m });
      this.beat++; this.next += q;
    }
  }
  wind(v) { if (this.x) { this.windG.gain.setTargetAtTime(v, this.x.currentTime, 0.12); this.windF.frequency.setTargetAtTime(300 + v * 2600, this.x.currentTime, 0.15); } }
  play(k) {
    if (!this.x || this.x.state !== 'running') return; const t = this.x.currentTime, T = (...a) => this.tone(...a), H = (...a) => this.hiss(...a), ding = (ns, gap, g = 0.12, d = 0.9) => ns.forEach((n, i) => T('triangle', hz(n), t + i * gap, d, g));
    switch (k) {
      case 'jump': T('sine', 260, t, 0.16, 0.13, { to: 520 }); break;
      case 'hop': case 'air': T('sine', 420, t, 0.18, 0.13, { to: 860 }); break;
      case 'land': H(t, 0.09, 0.16, 320, 0.8); break;
      case 'thud': H(t, 0.2, 0.42, 160, 0.7); T('sine', 120, t, 0.24, 0.32, { to: 45 }); break;
      case 'grip': H(t, 0.05, 0.22, 2400, 2); T('square', 190, t, 0.05, 0.05); break;
      case 'slip': T('sawtooth', 340, t, 0.3, 0.08, { to: 120, cut: 900 }); break;
      case 'vault': H(t, 0.13, 0.13, 900, 0.8, 1800); break;
      case 'bounce': T('sine', 170, t, 0.36, 0.3, { to: 640 }); T('triangle', 340, t, 0.3, 0.1, { to: 1200 }); break;
      case 'bar': case 'hurt': T('sawtooth', 220, t, 0.32, 0.18, { to: 60, cut: 1100 }); H(t, 0.2, 0.3, 700, 0.7, 200); break;
      case 'throw': case 'toss': H(t, 0.24, 0.3, 700, 1.4, 2800); T('sine', 300, t, 0.2, 0.09, { to: 900 }); break;
      case 'recall': T('sine', 900, t, 0.16, 0.07, { to: 420 }); break;
      case 'stick': T('triangle', 1318, t, 0.24, 0.17); H(t, 0.04, 0.26, 3600, 3); break;
      case 'ratchet': H(t, 0.025, 0.12, 3100, 5); break;
      case 'mote': { this.streak = t - this.last < 1.6 ? Math.min(this.streak + 1, 14) : 0; this.last = t; const s = [0, 2, 4, 7, 9]; const n = 76 + s[this.streak % 5] + 12 * Math.floor(this.streak / 5); T('sine', hz(n), t, 0.5, 0.11); T('sine', hz(n + 12), t + 0.03, 0.35, 0.04); break; }
      case 'shade': H(t, 0.32, 0.36, 2600, 1.2, 280); T('triangle', 880, t, 0.42, 0.13, { to: 180 }); break;
      case 'crumble': H(t, 0.45, 0.2, 380, 0.9, 120); break;
      case 'circuit': ding([69, 76, 81, 88], 0.07); break;
      case 'lantern': ding([64, 71, 76, 83], 0.11, 0.14, 1.6); break;
      case 'relic': ding([60, 67, 72, 76, 84], 0.08, 0.14, 2); break;
      case 'fall': T('sine', 330, t, 1.1, 0.26, { to: 50 }); H(t, 0.9, 0.24, 800, 0.6, 90); break;
      case 'win': ding([60, 64, 67, 72, 76, 79, 84, 88], 0.13, 0.17, 3); break;
      case 'lose': ding([64, 60, 57, 52], 0.24, 0.15, 2.2); break;
      case 'thunder': H(t + 0.25, 2.6, 0.5, 130, 0.4, 50, 'lowpass'); break;
      case 'dash': H(t, 0.28, 0.34, 500, 1.1, 3600); T('sine', 240, t, 0.22, 0.12, { to: 980 }); break;
      case 'stray': ding([79, 83, 86, 91], 0.06, 0.1, 0.7); break;
      case 'saved': ding([72, 76, 79, 84, 88], 0.09, 0.13, 1.6); break;
      case 'sky': ding([84, 79, 88, 83], 0.16, 0.07, 2.4); break;
      case 'surge': T('sawtooth', 55, t, 2.4, 0.22, { to: 98, cut: 420, a: 0.7 }); H(t, 2.6, 0.26, 120, 0.5, 520); break;
      case 'comet': ding([76, 81, 88, 93, 100], 0.05, 0.14, 1.4); H(t, 0.6, 0.16, 1800, 0.8, 6000); break;
      case 'meteor': T('sine', 150, t, 0.5, 0.36, { to: 36 }); H(t, 0.6, 0.34, 420, 0.6, 90); break;
      case 'ui': T('sine', 720, t, 0.07, 0.06, { to: 900 }); break;
      case 'say': T('sine', 620, t, 0.09, 0.09, { to: 900 }); T('sine', 900, t + 0.08, 0.1, 0.08); break;
    }
  }
}
