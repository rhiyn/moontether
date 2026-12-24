// The lively bits on top of the tower: lost stars, falling stars, the comet, flocks, trails, the landing mark and the best-height ring.
import * as THREE from 'three';
import { TAU, clamp, lerp, rng, SKY, cometAt } from './core.js';
import * as A from './art.js';

export const TRAILS = { plain: ['No trail', 0], sparkle: ['Sparkle', 80], petals: ['Petals', 140], bubbles: ['Bubbles', 120], snow: ['Snowfall', 160], embers: ['Embers', 200], rainbow: ['Rainbow', 400] };
const LOST = ['#ffb3c7', '#a9e5ff', '#ffe08a', '#b9f5c4', '#d3b8ff', '#ffc39a'];
const eye = new THREE.CapsuleGeometry(0.034, 0.06, 4, 10), dark = new THREE.MeshBasicMaterial({ color: '#2b1a08' });
function littleStar(color, size) {
  const g = new THREE.Group(), m = new THREE.Mesh(A.starGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.1) })); g.add(m);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(eye, dark); e.position.set(s * 0.065, 0.02, 0.115); g.add(e); }
  g.scale.setScalar(size); g.visible = false; return g;
}
const flat = (r0, r1, color, o = 1) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; };
// Two wings in a shallow V. Squashing it up and down makes it flap.
const wings = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, 0, 0, -0.45, 1, 0.55, -0.35, 0, 0, 0.5, -1, 0.55, -0.35, 0, 0, -0.45, 0, 0, -0.3, 0.22, 0, -0.75, -0.22, 0, -0.75], 3)); g.computeVertexNormals(); return g; };
const fish = () => { const g = new THREE.BufferGeometry(), t = [0, 0, 0.6], b = [0, 0, -0.45]; g.setAttribute('position', new THREE.Float32BufferAttribute([...t, 0.13, 0, 0, 0, 0.24, 0, ...t, 0, -0.24, 0, 0.13, 0, 0, ...t, 0, 0.24, 0, -0.13, 0, 0, ...t, -0.13, 0, 0, 0, -0.24, 0, ...b, 0, 0.24, 0, 0.13, 0, 0, ...b, 0.13, 0, 0, 0, -0.24, 0, ...b, -0.13, 0, 0, 0, 0.24, 0, ...b, 0, -0.24, 0, -0.13, 0, 0, 0, 0, -0.36, 0, 0.24, -0.8, 0, -0.24, -0.8], 3)); g.computeVertexNormals(); return g; };
const FLOCK = [['#ffb59a', 0.75, 0.32, true], ['#fff0d8', 0.55, 0.16], ['#fbfaf2', 0.8, 0.2], ['#2b333d', 0.7, 0.24], ['#dff2ff', 0.75, 0.13]]; // colour, size, speed, is it a fish

export class Extras {
  constructor(view) {
    const S = this.scene = view.scene; this.v = view; this.out = {};
    this.lost = new Map(); this.home = [];
    this.rocks = Array.from({ length: 14 }, () => {
      const body = new THREE.Mesh(A.ball(2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb36b').multiplyScalar(1.5) })), ring = new THREE.Group(), loot = littleStar('#ffcf6b', 1.1); body.scale.setScalar(0.42);
      ring.add(flat(1.5, 1.68, '#ff6a4a', 0.95), ring.fill = flat(0.01, 1.5, '#ff6a4a', 0.28)); S.add(body, ring, loot); return { body, ring, loot };
    });
    this.comet = littleStar('#ffd66b', 3.2); S.add(this.comet);
    this.mark = new THREE.Group(); this.mark.add(flat(0.42, 0.52, '#0c1432', 0.4), flat(0.33, 0.42, '#ffffff', 0.85)); S.add(this.mark);
    this.line = new THREE.Mesh(new THREE.TorusGeometry(18, 0.05, 5, 120), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.55, fog: false })); this.line.rotation.x = Math.PI / 2; S.add(this.line);
    const r = rng(5); this.birds = Array.from({ length: 56 }, (_, i) => ({ g: i % 4, a: r() * 0.5, y: (r() - 0.5) * 4, d: (r() - 0.5) * 7, p: r() * TAU }));
    this.flocks = [fish(), wings()].map(g => { const m = new THREE.InstancedMesh(g, A.patch(new THREE.MeshStandardMaterial({ color: '#fff', side: THREE.DoubleSide, roughness: 0.8 }), { fog: 0.8 }), this.birds.length); m.frustumCulled = false; S.add(m); return m; });
    this.o = new THREE.Object3D(); this.kind = -1; this.size = 0;
  }
  begin() { for (const m of this.lost.values()) this.scene.remove(m); this.lost.clear(); }
  step(game, dt, menu, kind, world) {
    const R = game.run, t = R.t, v = this.v, me = game.b, T = v.t;
    // lost stars: waiting on a ledge, or trotting behind whoever found them
    for (const b of game.level.biomes) {
      if (!b.stray) continue; let m = this.lost.get(b.idx); const gone = R.saved.includes(b.idx), i = R.strays.findIndex(s => s.id === b.idx);
      if (gone || menu) { if (m) m.visible = false; continue; }
      if (!m) { m = littleStar(LOST[b.idx % 6], 1.25); m.position.set(b.stray.x, b.stray.y + 0.8, b.stray.z); this.scene.add(m); this.lost.set(b.idx, m); }
      m.visible = Math.abs(b.stray.y - v.cam.position.y) < 70 || i >= 0;
      if (i < 0) { m.position.set(b.stray.x, b.stray.y + 0.75 + Math.abs(Math.sin(t * 2.6)) * 0.22, b.stray.z); if (m.visible && Math.random() < dt * 5) v.fx.add(b.stray.x + (Math.random() - 0.5) * 1.6, b.stray.y + 0.3, b.stray.z + (Math.random() - 0.5) * 1.6, 0, 0.9, 0, LOST[b.idx % 6], 0.12, 1.3, 0); }
      else { const q = (game.players.get(R.strays[i].by) || [...game.players.values()][0]).b, x = q.x - Math.sin(q.yaw) * (0.9 + i * 0.6), y = q.y + 0.75 + Math.abs(Math.sin(t * 7 + i)) * 0.16, z = q.z - Math.cos(q.yaw) * (0.9 + i * 0.6); if (m.position.distanceTo(q) > 14) m.position.set(x, y, z); const k = 1 - Math.exp(-dt * (9 - i)); m.position.lerp({ x, y, z }, k); }
      m.rotation.y = Math.atan2(v.cam.position.x - m.position.x, v.cam.position.z - m.position.z) + Math.sin(t * 1.7 + b.idx) * 0.3;
    }
    // the ones you brought home drift round the tower on the title screen
    const n = menu ? this.saved?.() ?? 0 : 0; while (this.home.length < n) { const m = littleStar(LOST[this.home.length % 6], 2.6); this.home.push(m); this.scene.add(m); }
    this.home.forEach((m, i) => { m.visible = i < n; if (!m.visible) return; const a = T * 0.06 * (i % 2 ? 1 : -1) + i * 2.4, r = 15 + i % 4 * 2.5; m.position.set(Math.cos(a) * r, 50 + (i * 7) % 26 + Math.sin(T * 0.6 + i) * 0.8, Math.sin(a) * r); m.lookAt(v.cam.position); });

    // falling stars, their warning rings and what they leave behind
    this.rocks.forEach((q, i) => {
      const m = !menu && game.rocks?.[i], e = m ? t - m.t : 1; q.body.visible = !!m && e > -1.3 && e < 0; q.ring.visible = !!m && e > -2.4 && e < 0; q.loot.visible = !!m && e > 0 && !R.motes.has(m.id); if (!m) return;
      if (q.ring.visible) { q.ring.position.set(m.x, m.y + 0.05, m.z); q.ring.fill.scale.setScalar(clamp(1 + e / 2.4, 0.01, 1)); }
      if (q.body.visible) { q.body.position.set(m.x - m.dx * e, m.y - e * 34, m.z - m.dz * e); for (let k = 0; k < 2; k++) v.fx.add(q.body.position.x, q.body.position.y, q.body.position.z, (Math.random() - 0.5) * 2, 4, (Math.random() - 0.5) * 2, k ? '#ff8a4a' : '#ffe0a0', 0.4, 0.5, 0); }
      if (q.loot.visible) { q.loot.position.set(m.x, m.y + 0.85 + Math.sin(t * 3 + i) * 0.1, m.z); q.loot.rotation.y = t * 2; }
    });
    const s = R.sky, on = !menu && s?.kind === 'comet' && !s.got && t < s.t + SKY.comet; this.comet.visible = on;
    if (on) { const p = cometAt(s, t, this.out); this.comet.position.set(p.x, p.y, p.z); this.comet.lookAt(v.cam.position); this.comet.rotateZ(t * 3); for (let k = 0; k < 3; k++) v.fx.add(p.x + (Math.random() - 0.5) * 0.7, p.y + (Math.random() - 0.5) * 0.7, p.z + (Math.random() - 0.5) * 0.7, 0, -0.4, 0, k ? '#ffc04a' : '#fff0c0', 0.3, 1.3, 0); }

    // where you will land
    this.mark.visible = false;
    if (!menu && me && !me.ground && !me.grip) { const h = game.level.ray(me.x, me.y + 0.2, me.z, 0, -1, 0, 18, t, 0.1, 0.25); if (h && h.d > 0.5 && h.c.kind !== 'bar') { this.mark.visible = true; this.mark.position.set(me.x, h.c.y + h.c.hy + 0.05, me.z); this.mark.scale.setScalar(clamp(1.5 - h.d * 0.05, 0.75, 1.5)); } }
    this.line.visible = !menu && v.best > 0 && Math.abs(v.best - v.cam.position.y) < 40; if (this.line.visible) { this.line.position.y = v.best; this.line.material.opacity = 0.4 + Math.sin(T * 2) * 0.12; }

    // trails
    for (const p of game.players.values()) { const k = p.look?.trail, b = p.b, sp = Math.hypot(b.vx, b.vy, b.vz); if (k && k !== 'plain' && Math.random() < dt * (sp > 2 ? 34 : menu ? 12 : 0)) this.puff(k, b, T, menu ? 1.5 : 0); }

    // flocks change with the world, shrinking away before the next kind appears
    if (this.kind < 0) this.kind = kind; this.size = clamp(this.size + (this.kind === kind ? dt : -dt) * 1.4, 0, 1); if (!this.size) this.kind = kind;
    const [col, size, speed, swims] = FLOCK[this.kind], mesh = this.flocks[swims ? 0 : 1], o = this.o; this.flocks[swims ? 1 : 0].visible = false; mesh.visible = this.size > 0; mesh.material.color.set(col);
    this.birds.forEach((b, i) => { const d = b.g % 2 ? 1 : -1, a = (T * speed * (0.8 + b.g * 0.12) + b.a) * d + b.g * 1.7, r = 23 + b.g * 7 + b.d; o.position.set(Math.cos(a) * r, world.y0 + 7 + b.g * 11 + b.y + Math.sin(T * 0.7 + b.p) * 0.8, Math.sin(a) * r); o.rotation.set(0, -a + (d > 0 ? 0 : Math.PI) + (swims ? Math.sin(T * 7 + b.p) * 0.22 : 0), 0); const z = size * this.size * (0.8 + b.p * 0.06); o.scale.set(z, swims ? z : z * Math.sin(T * (8 - b.g) + b.p), z); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true;
  }
  puff(k, b, T, wide) {
    const r = () => Math.random() - 0.5, add = (vy, col, s, l, g, s0 = 0.5, spread = wide || s0) => this.v.fx.add(b.x + r() * spread, b.y + 0.45 + r() * 0.6, b.z + r() * spread, r() * 0.7, vy, r() * 0.7, col, s, l, g);
    if (k === 'sparkle') add(0.2, '#ffe6a0', 0.13, 0.9, 0.6); if (k === 'petals') add(-0.3, Math.random() < 0.5 ? '#ff8fb4' : '#ffb7cf', 0.17, 1.5, 0.5, 0.8); if (k === 'bubbles') add(1.1, '#8fe6ff', 0.15, 1.3, -0.4); if (k === 'snow') add(-0.6, '#dcecff', 0.12, 1.5, 0.2, 1); if (k === 'embers') add(1.4, Math.random() < 0.5 ? '#ff7a35' : '#ffb14a', 0.13, 0.9, -1); if (k === 'rainbow') add(0, `hsl(${T * 160 % 360} 95% 62%)`, 0.24, 1, 0, 0.2);
  }
}
