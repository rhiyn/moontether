// Scene, camera, characters, chains and particles. Reads the game, never changes it.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { TAU, clamp, lerp, rng, hash, solid, sphere, contact, shadeAt, PHASE, MID, RELICS, surging, cometAt } from './core.js';
import { Extras, TRAILS } from './extras.js';
import * as A from './art.js';

export { TRAILS };
export const COLORS = ['#74c4ff', '#ffc04a', '#ff7d92', '#7ff0b4'];
export const STAR_NAMES = ['Vega', 'Altair', 'Mira', 'Lyra'];
export const HATS = { none: ['No hat', 0], sprout: ['Sprout', 0], cone: ['Party cone', 60], crown: ['Crown', 150], horns: ['Little horns', 120], halo: ['Halo', 220], shroom: ['Mushroom', 180], prop: ['Propeller', 260], top: ['Top hat', 320], flower: ['Flower', 90], cat: ['Cat ears', 140], wizard: ['Wizard hat', 380], orbit: ['Saturn ring', 450] };
export const CHAINS = { iron: ['Iron', 0, '#b9c4d6', 0.12], star: ['Starlight', 0, '#bfe4ff', 1.5], gold: ['Gold', 120, '#ffc552', 0.35], vine: ['Vine', 100, '#7fd06a', 0.15], candy: ['Candy cane', 160, '#ff5d6e', 0.3, '#fff3ee'], ember: ['Ember', 240, '#ff7a35', 1.6], mint: ['Aurora', 300, '#6bffd0', 1.4, '#c79bff'], bone: ['Old bone', 90, '#efe3c8', 0.1] };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const AZ = 0.6; // where the menu camera stands

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.02;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, 0.1, 1600);
    this.hemi = new THREE.HemisphereLight('#fff', '#000', 1); this.sun = new THREE.DirectionalLight('#fff', 2); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); Object.assign(this.sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 150 }); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.sky = A.makeSky(); this.sea = A.makeSea(); this.moon = A.makeMoon(); this.tide = A.makeTide(); this.world = new THREE.Group();
    this.scene.add(this.hemi, this.sun, this.sun.target, this.sky, this.sea, this.moon, this.tide, this.world);
    this.fx = new Sparks(this.scene); this.air = new Air(this.scene); this.best = 0; this.ex = new Extras(this);
    this.whales = [0, 1, 2].map(i => { const w = A.makeWhale(); w.scale.setScalar([15, 24, 19][i]); w.userData = { r: [46, 74, 62][i], w: [0.05, -0.032, 0.04][i], ph: i * 2.2 }; this.scene.add(w); return w; });
    this.built = new Map(); this.jobs = []; this.actors = new Map(); this.ropes = new Map();
    this.yaw = 0; this.pitch = -0.18; this.look = V(0, 1.6, 0); this.dist = 7; this.kick = 0; this.fade = 0; this.t = 0; this.flash = 0; this.nextBolt = 5; this.dark = 0; this.env = {};
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.comp = new EffectComposer(r, rt); this.comp.addPass(new RenderPass(this.scene, this.cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.6, 1.15); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uFade: { value: 0 }, uVig: { value: 0.32 }, uTint: { value: new THREE.Color('#0a0420') }, uRay: { value: V(0, 0, 0) }, uRayCol: { value: new THREE.Color() }, uRush: { value: 0 }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse;uniform float uFade,uVig,uRush,uTime;uniform vec3 uTint,uRay,uRayCol;varying vec2 u;
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec3 c=texture2D(tDiffuse,u).rgb;
if(uRay.z>.01){vec2 d=(uRay.xy-u)*.055,q=u+d*hs(gl_FragCoord.xy);float w=1.,g=0.;for(int i=0;i<14;i++){float l=dot(texture2D(tDiffuse,q).rgb,vec3(.3,.5,.2));g+=smoothstep(.62,1.,l)*w;w*=.93;q+=d;}c+=uRayCol*g*uRay.z*(1.-c);}
if(uRush>.01){vec2 d=u-.5;float a=atan(d.y,d.x)*26.,n=hs(vec2(floor(a),floor(uTime*24.))),e=abs(fract(a)-.5);c+=vec3(.8,.9,1.)*step(.8,n)*smoothstep(.22,.0,e)*smoothstep(.3,.62,length(d))*uRush;}
vec2 p=u-.5;c*=1.-dot(p,p)*uVig*1.6;float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.08);gl_FragColor=vec4(mix(c,uTint,uFade),1.);}` });
    this.comp.addPass(this.grade);
    this.q = Math.min(devicePixelRatio || 1, 1.5); this.slow = 0; this.size();
    addEventListener('resize', () => this.size());
  }
  size() { const w = innerWidth || 1280, h = innerHeight || 720; this.r.setPixelRatio(this.q); this.r.setSize(w, h, false); this.comp.setPixelRatio(this.q); this.comp.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  // Drop resolution when frames run long, so weaker laptops stay smooth.
  pace(ms) { if (ms > 150) return; this.slow = lerp(this.slow, ms, 0.04); this.paced = (this.paced || 0) + 1; if (this.paced > 90 && this.slow > 21 && this.q > 0.65) { this.q = Math.max(0.65, this.q * 0.85); this.paced = 0; this.slow = 16; this.size(); if (this.q < 0.8 && this.sun.shadow.mapSize.x > 1024) { this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } } }

  // ---------- building ----------
  begin(game) {
    this.jobs.length = 0; this.ex.begin();
    this.world.traverse(o => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); }); this.world.clear(); this.built.clear();
    for (const o of this.ropes.values()) this.scene.remove(o.mesh); this.ropes.clear();
    this.sync(game); while (this.jobs.length) this.work(1e9);
    this.fade = 1;
  }
  sync(game) { for (const b of game.level.biomes) if (!this.built.has(b.idx)) { const o = { b, root: new THREE.Group(), live: [], shades: [], motes: null }; this.built.set(b.idx, o); this.world.add(o.root); this.jobs.push(this.build(o, game)); } }
  work(ms) { const end = performance.now() + ms; while (this.jobs.length && performance.now() < end) if (this.jobs[0].next().done) this.jobs.shift(); }
  *build(o, game) {
    const { b, root } = o, seed = game.run.seed, r = rng(hash(`${seed}/art/${b.idx}`)), w = [], g = [];
    const mesh = (list, mat, shadow) => { const q = A.merge(list); if (!q) return null; const m = new THREE.Mesh(q, mat); m.castShadow = m.receiveShadow = shadow; return m; };
    for (const c of b.cols) {
      const d = c.kind === 'spire' ? A.spire(c, b.kind, r) : A.dress(c, b.kind, r);
      if (c.mv || c.hold || c.phase !== undefined || c.bridge !== undefined) {
        const n = new THREE.Group(), light = c.phase !== undefined || c.bridge !== undefined, mat = light ? A.lightMat(c.phase !== undefined ? (c.phase ? '#c9a4ff' : '#7dffe0') : '#ffd98a') : A.glowMat;
        for (const m of [mesh(d.w, A.worldMat[b.kind], true), mesh(d.g, mat, false)]) if (m) n.add(m);
        o.live.push({ c, n, mat: light ? mat : null, drop: 0 }); root.add(n);
      } else for (const [list, out] of [[d.w, w], [d.g, g]]) for (const q of list) { if (c.yaw) q.rotateY(c.yaw); q.translate(c.x, c.y, c.z); out.push(q); }
      yield;
    }
    for (const q of b.circuits) for (const e of [q.a, q.b]) {
      w.push(A.bake(A.cyl(0.22, 0.34, 1, 8), A.PAL[b.kind].dark, { at: [e.x, e.y + 0.35, e.z], size: [1, 0.7, 1] }));
      const m = new THREE.Mesh(A.ball(2), new THREE.MeshBasicMaterial({ color: '#ffd98a' })); m.position.set(e.x, e.y + 0.95, e.z); m.scale.setScalar(0.27); m.userData.keep = true; root.add(m); (o.orbs ||= []).push({ m, e });
    }
    for (const l of b.lanterns) if (l.id % 2) {
      w.push(A.bake(A.cyl(0.07, 0.12, 1, 8), A.PAL[b.kind].dark, { at: [l.x, l.y + 1.1, l.z], size: [1, 2.2, 1] }));
      const m = new THREE.Mesh(A.ball(2), new THREE.MeshBasicMaterial({ color: '#555' })); m.position.set(l.x, l.y + 2.45, l.z); m.scale.set(0.34, 0.42, 0.34); m.userData.keep = true; root.add(m); o.lamp = { m, l };
    }
    yield;
    const wm = mesh(w, A.worldMat[b.kind], true), gm = mesh(g, A.glowMat, false); if (wm) root.add(wm); if (gm) root.add(gm); yield;
    if (!b.summit) { root.add(o.far = A.scenery(b, seed)); yield; }
    const Y1 = b.y1 ?? b.y0 + 46, cl = [], q = rng(hash('cloud' + b.idx + seed)), ring = (n, a, z, y0, y1, s0, s1, sq) => { for (let i = 0; i < n; i++) { const t = q() * TAU, d = a + (z - a) * q(), s = s0 + (s1 - s0) * q() * (0.4 + 0.6 * d / z); cl.push([Math.cos(t) * d, y0 + (y1 - y0) * q(), Math.sin(t) * d, s, s * sq]); } };
    if (b.kind === 1) { ring(95, 40, 260, Y1 - 13, Y1 - 7, 11, 34, 0.42); ring(16, 26, 44, Y1 - 14, Y1 - 9, 4, 8, 0.5); }
    if (b.kind === 2) ring(30, 60, 240, b.y0 + 2, Y1 + 14, 5, 17, 0.42);
    if (b.kind === 3) { ring(60, 56, 230, b.y0 - 4, Y1 + 4, 12, 38, 0.55); ring(60, 44, 220, Y1 - 12, Y1 - 6, 14, 34, 0.4); }
    if (cl.length) { root.add(o.clouds = A.makeClouds(cl, b.kind === 3 ? 0.62 : 0)); }
    o.motes = new Motes(b.motes); root.add(o.motes.mesh);
    for (const s of b.shades) { const m = makeShade(); root.add(m); o.shades.push({ s, m }); }
    o.pads = b.pads.map(p => { const m = makePad(); m.position.set(p.x, p.y + 0.03, p.z); m.visible = false; root.add(m); return m; });
    if (b.summit) { const m = makePad(3.2); m.position.y = b.y0 + 0.04; root.add(m); o.pads = [m]; }
    o.ready = true;
  }

  // ---------- each frame ----------
  frame(game, dt, menu) {
    this.t += dt; A.U.uTime.value = this.t;
    const R = game.run, me = game.b, L = game.level; if (!R) return;
    this.sync(game); this.work(5);
    this.people(game, dt);
    this.camera(game, dt, menu);
    this.weather(game, dt, menu);
    const camY = this.cam.position.y;
    for (const o of this.built.values()) {
      const near = camY > o.b.y0 - 75 && camY < (o.b.y1 ?? o.b.y0 + 46) + 75; o.root.visible = near || !!menu; if (!near || !o.ready) continue;
      this.life(o, game, dt, me);
    }
    this.tide.visible = R.rise || R.tide > -17; this.tide.position.y = lerp(this.tide.position.y, R.tide, Math.abs(this.tide.position.y - R.tide) > 8 ? 1 : 1 - Math.exp(-dt * 6)); if (R.drift || menu) this.tide.visible = false;
    if (this.tide.visible && me && me.y - R.tide < 22 && Math.random() < 0.5) { const a = Math.random() * TAU, d = 5 + Math.random() * 14; this.fx.add(Math.cos(a) * d, R.tide, Math.sin(a) * d, 0, 1.5 + Math.random() * 2.5, 0, '#8d4dff', 0.16, 1.6, -0.6); }
    this.ex.step(game, dt, menu, this.wet ? 0 : (this.zone.kind || 1), this.zone); this.fx.step(dt); this.lens(game, dt, menu); this.fade = Math.max(0, this.fade - dt * 1.5); this.grade.uniforms.uFade.value = this.fade * this.fade; this.kick = Math.max(0, this.kick - dt * 3);
    this.comp.render(dt);
  }
  caught(game) { const p = cometAt(game.run.sky, game.run.t, {}); this.burst(p, '#ffd27a', 70, 11, 0.24); }
  // Light shafts from the sun or moon, and streaks at the edge of the screen when you move fast.
  lens(game, dt, menu) {
    const u = this.grade.uniforms, p = V(0, 0, 0), night = A.U.uStars.value > 0.6; if (night) p.copy(this.moon.position); else p.copy(this.cam.position).addScaledVector(A.U.uSunDir.value, 500); p.project(this.cam);
    const off = Math.max(Math.abs(p.x), Math.abs(p.y)), storm = this.zone.kind === 3 && !night, k = this.q < 0.8 || storm || this.wet || p.z > 1 ? 0 : clamp(1.7 - off, 0, 1) * (1 - this.dark) * 0.05;
    u.uRay.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, lerp(u.uRay.value.z, k, 1 - Math.exp(-dt * 4))); u.uRayCol.value.copy(night ? this.moonCol ||= new THREE.Color('#9fc4ff') : this.sun.color);
    u.uTime.value = this.t; const b = game.b, v = b && !menu ? Math.hypot(b.vx, b.vy, b.vz) : 0; u.uRush.value = lerp(u.uRush.value, clamp((v - 15) / 16, 0, 1) * 0.22, 1 - Math.exp(-dt * 6));
  }
  life(o, game, dt, me) {
    const R = game.run, t = R.t, M = game.mods();
    for (const l of o.live) {
      const { c, n } = l; n.position.set(c.x, c.y, c.z); n.rotation.y = c.yaw || 0;
      if (c.hold) { const e = t - c.hit, h = c.hold * (M.sure ? 2 : 1); if (e > 0 && e < h) { n.position.x += Math.sin(t * 60) * 0.035; n.position.z += Math.cos(t * 53) * 0.035; l.drop = 0; } else if (e >= h && e < h + 4) { l.drop += dt * 26; n.position.y -= Math.min(40, l.drop * (e - h) * 0.7); n.rotation.z = (e - h) * 0.5; n.scale.setScalar(Math.max(0.001, 1 - Math.max(0, e - h - 0.8) * 2)); } else { n.rotation.z = 0; n.scale.setScalar(lerp(n.scale.x, 1, 0.15)); l.drop = 0; } }
      if (c.phase !== undefined) { const f = ((t / PHASE + c.phase) % 1 + 1) % 1, on = f < 0.56, warn = f > 0.42 && on; l.mat.opacity = lerp(l.mat.opacity, on ? (warn && Math.sin(t * 28) > 0 ? 0.3 : 0.82) : f > 0.9 ? 0.2 : 0.05, 0.3); }
      if (c.bridge !== undefined) { const left = c.until - t, on = left > 0; l.mat.opacity = lerp(l.mat.opacity, on ? (left < 3 && Math.sin(t * 22) > 0 ? 0.35 : 0.85) : c.gate ? 0.04 : 0.1, 0.15); n.scale.setScalar(lerp(n.scale.x, on ? 1 : 0.86, 0.12)); }
    }
    for (const q of o.orbs || []) { const lit = [...game.players.values()].some(p => Math.hypot(p.b.x - q.e.x, p.b.y - q.e.y, p.b.z - q.e.z) < 1.6) || (game.solo && game.pip.st === 'stuck' && Math.hypot(game.pip.x - q.e.x, game.pip.y + MID - q.e.y - 0.9, game.pip.z - q.e.z) < 1.5); q.m.material.color.set(lit ? '#fff2c4' : '#c98a2c').multiplyScalar(lit ? 3 : 0.9 + Math.sin(t * 3) * 0.25); }
    if (o.lamp) o.lamp.m.material.color.set(R.at >= o.lamp.l.id ? '#ffd27a' : '#5b6478').multiplyScalar(R.at >= o.lamp.l.id ? 1.6 : 0.8);
    const p = {}; for (const q of o.shades) { const gone = R.shades.has(q.s.id); if (gone && q.m.visible) { shadeAt(q.s, t, p); this.burst(p, '#c79bff', 26, 6); } q.m.visible = !gone; if (!gone) { shadeAt(q.s, t, p); q.m.position.set(p.x, p.y, p.z); q.m.rotation.y = -(q.s.w * t + q.s.ph); q.m.scale.setScalar(1 + Math.sin(t * 5 + q.s.ph) * 0.06); q.m.children[1].rotation.y = t; } }
    o.motes?.update(R.motes, this, me);
    o.far?.children.forEach(m => { if (m.userData.spin) m.rotateZ(m.userData.spin * dt); });
    const k = o.b.idx, open = k > R.gate && (k < game.last || o.b.summit), offers = open && !o.b.summit ? game.offers(k) : [];
    o.pads.forEach((m, i) => { m.visible = open; if (!open) return; const on = game.pad && game.pad[0] === i && game.worldAt(me.y).idx === k ? clamp(game.pad[1], 0, 1) : 0, u = m.userData; u.fill.scale.setScalar(Math.max(0.001, on)); u.ring.material.color.set(offers[i] && RELICS[offers[i]][2] ? '#ff9a7a' : '#ffd98a').multiplyScalar(1.3 + on * 2); if (u.sym) { u.sym.position.y = 1.5 + Math.sin(t * 2 + i * 2) * 0.12; u.sym.rotation.y = t * 1.2 + i; u.sym.material.color.copy(u.ring.material.color).multiplyScalar(0.8); } });
    if (Math.abs(this.cam.position.y - o.b.y0) < 60) for (const v of o.b.vents) if (Math.random() < dt * 40) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * v.r; this.fx.add(v.x + Math.cos(a) * d, v.y, v.z + Math.sin(a) * d, 0, 6 + Math.random() * 3, 0, A.PAL[o.b.kind].glow, 0.13, v.h / 7.5, 0); }
  }
  weather(game, dt, menu) {
    const y = this.cam.position.y, B = game.level.biomes, e = this.env, U = A.U;
    let i = 0; while (i < B.length - 1 && y > B[i + 1].y0) i++;
    const b = this.zone = B[i], sea = B.filter(q => q.kind === 0).map(q => (q.y1 ?? 46) - 5.5).sort((p, q) => Math.abs(p - y) - Math.abs(q - y))[0] ?? -1e4;
    let a = A.PAL[b.kind], z = a, k = 0;
    if (b.kind === 0) { if (y > sea) a = z = A.PAL[1]; }
    else { const up = B[i + 1], top = b.y1 ?? 1e9; if (up && y > top - 9) { z = A.PAL[up.kind === 0 ? b.kind : up.kind]; k = smooth(top - 9, top + 9, y); } const dn = B[i - 1]; if (dn && dn.kind !== 0 && y < b.y0 + 9) { a = A.PAL[dn.kind]; z = A.PAL[b.kind]; k = smooth(b.y0 - 9, b.y0 + 9, y); } }
    const wet = b.kind === 0 && y < sea; this.wet = wet;
    const om = menu ? 'clear' : game.worldAt(game.b?.y ?? y).omen; this.dark = lerp(this.dark, om === 'night' ? 1 : 0, 1 - Math.exp(-dt * 1.5)); this.gold = lerp(this.gold || 0, om === 'gold' ? 1 : 0, 1 - Math.exp(-dt * 1.5));
    const dim = 1 - this.dark * 0.82, mix = (u, n) => u.copy(a[n]).lerp(z[n], k);
    mix(U.uZen.value, 'zen').multiplyScalar(dim); mix(U.uHor.value, 'hor').multiplyScalar(dim); mix(U.uNad.value, 'nad').multiplyScalar(dim); U.uHor.value.lerp(e.g ||= new THREE.Color('#ffb950'), this.gold * 0.45);
    U.uSunDir.value.copy(a.dirV).lerp(z.dirV, k).normalize(); mix(U.uSunCol.value, 'sun'); this.sun.color.copy(U.uSunCol.value); U.uSunCol.value.multiplyScalar(lerp(a.sunI, z.sunI, k) * 0.32 * dim);
    U.uFog.value = lerp(a.fog, z.fog, k) * (menu ? 0.8 : 1); U.uStars.value = Math.max(lerp(a.stars, z.stars, k), this.dark * 0.8); U.uAur.value = lerp(a.aur, z.aur, k); U.uSea.value = sea; U.uRage.value = lerp(U.uRage.value, !menu && surging(game.run.sky, game.run.t) ? 1 : 0, 1 - Math.exp(-dt * 2));
    this.sun.intensity = lerp(a.sunI, z.sunI, k) * (1 - this.dark * 0.85); mix(this.hemi.color, 'amb'); mix(this.hemi.groundColor, 'gnd'); this.hemi.intensity = lerp(a.hemi, z.hemi, k) * (1 - this.dark * 0.7) + this.flash * 1.2;
    const f = menu ? V(0, y, 0) : this.look, s = this.sun.target.position.set(Math.round(f.x), Math.round(f.y), Math.round(f.z)); this.sun.position.copy(s).addScaledVector(U.uSunDir.value, 75);
    // lightning
    const storm = (b.kind === 3 ? 1 : 0) || (z.fog === A.PAL[3].fog ? k : 0); this.flash = Math.max(0, this.flash - dt * 3.2); if (storm > 0.5 && (this.nextBolt -= dt) < 0) { this.nextBolt = 4 + Math.random() * 7; this.flash = 1; this.onThunder?.(); } U.uFlash.value = this.flash * (0.6 + 0.4 * Math.sin(this.t * 60));
    this.sea.position.y = sea; this.sea.visible = Math.abs(y - sea) < 260; this.sea.material.uniforms.uSpire.value = (B.find(q => q.kind === 0 && Math.abs((q.y1 ?? 46) - 5.5 - sea) < 1)?.endR ?? 8) + 0.2;
    const cyc = Math.floor(b.idx / 5) * 5, top = B.find(q => q.summit)?.y0 ?? cyc * 47 + 235; if (menu) { const q = AZ + Math.PI + (menu.close ? 0.16 : 0.9); this.moon.position.set(Math.cos(q) * 210, menu.close ? b.y0 + 62 : 72, Math.sin(q) * 210); this.moon.scale.setScalar(menu.close ? 46 : 44); } else { this.moon.position.set(105, top + 62, -135); this.moon.scale.setScalar(64); } this.moon.userData.halo.lookAt(this.cam.position); this.moon.userData.mat.uniforms.uUp.value = wet ? 0 : [0.75, 0.75, 0.32, 0.12, 1][b.kind] * lerp(1, 1, k) * (b.kind === 3 && k > 0 && z === A.PAL[4] ? 1 + k * 7 : 1); this.moon.visible = !wet;
    this.whales.forEach((w, n) => { const u = w.userData, base = (B[Math.min(B.length - 1, cyc + [0, 2, 4][n])] || B[0]).y0, q = u.ph + this.t * u.w, h = base + [20, 22, 12][n] + Math.sin(this.t * 0.13 + n) * 5; w.position.set(Math.cos(q) * u.r, h, Math.sin(q) * u.r); w.rotation.y = -q + (u.w > 0 ? 0 : Math.PI); w.visible = n === 0 ? wet : !wet && Math.abs(h - y) < 160; });
    this.air.set(wet ? 0 : b.kind || 1, this.cam.position, this.t, om === 'gale');
    this.bloom.strength = wet ? 0.5 : 0.36 + U.uStars.value * 0.16; this.built.forEach(o => { if (o.far) o.far.visible = Math.abs(o.b.idx - b.idx) < 3; });
  }
  camera(game, dt, menu) {
    const c = this.cam;
    if (menu) { // `close` frames the stars on their shrine, otherwise the camera drifts beside the tower. Everything on screen sits right of the menu.
      const a = AZ + Math.sin(this.t * 0.05) * (menu.close ? 0.05 : 0.3), x = Math.cos(a), z = Math.sin(a);
      if (menu.close) { const L = game.lantern(), d = menu.close, s = -d * 0.36 * Math.min(1.2, c.aspect / 1.6); c.position.set(L.x + x * d, L.y + 1.5 + d * 0.05, L.z + z * d); c.lookAt(L.x + z * s, L.y + 1.15 + d * 0.05, L.z - x * s); }
      else { c.position.set(x * menu.r, menu.y + Math.sin(this.t * 0.1) * 2, z * menu.r); c.lookAt(z * menu.side, menu.y + menu.up, -x * menu.side); }
 if (c.fov !== 50) { c.fov = 50; c.updateProjectionMatrix(); } return; }
    const b = game.b, k = 1 - Math.exp(-dt * 16); if (this.look.distanceTo(V(b.x, b.y, b.z)) > 12) this.look.set(b.x, b.y + 2.2, b.z);
    this.look.x = lerp(this.look.x, b.x, k); this.look.z = lerp(this.look.z, b.z, k); this.look.y = lerp(this.look.y, b.y + 2.2, 1 - Math.exp(-dt * 10));
    const cp = Math.cos(this.pitch), d = V(-Math.sin(this.yaw) * cp, -Math.sin(this.pitch), -Math.cos(this.yaw) * cp), max = 7.4;
    const h = game.level.ray(this.look.x, this.look.y, this.look.z, d.x, d.y, d.z, max, game.run.t, 0.3, 0.25);
    const want = h ? Math.max(1.3, h.d - 0.2) : max; this.dist = want < this.dist ? want : lerp(this.dist, want, 1 - Math.exp(-dt * 5));
    c.position.copy(this.look).addScaledVector(d, this.dist); const sh = this.kick * this.kick * 0.22; c.position.x += Math.sin(this.t * 71) * sh; c.position.y += Math.cos(this.t * 83) * sh;
    // stay on the star's side of the water, or its surface fills the screen
    const cy = c.position.y, sea = A.U.uSea.value, up = b.y + 1.1 > sea; if (up !== this.up) { this.up = up; this.dip = (this.camY ?? cy) - (up ? Math.max(cy, sea + 0.6) : Math.min(cy, sea - 0.35)); if (Math.abs(this.dip) > 9) this.dip = 0; }
    this.dip *= Math.exp(-dt * 14); c.position.y = (up ? Math.max(cy, sea + 0.6) : Math.min(cy, sea - 0.35)) + this.dip;
    if (this.tide.visible) c.position.y = Math.max(c.position.y, this.tide.position.y + 0.9);
    this.camY = c.position.y; c.lookAt(this.look.x - d.x * 10, this.look.y - d.y * 10, this.look.z - d.z * 10);
    const sp = Math.hypot(b.vx, b.vy, b.vz), fov = 62 + clamp(sp - 9, 0, 20) * 0.6; c.fov = lerp(c.fov, fov, 1 - Math.exp(-dt * 5)); c.updateProjectionMatrix();
    // what the reticle points at, seen from the player
    const x = c.position.x, y = c.position.y, z = c.position.z, s = this.dist + 0.6, hit = game.level.ray(x - d.x * s, y - d.y * s, z - d.z * s, -d.x, -d.y, -d.z, 26, game.run.t, 0.15, 0.25), q = s + (hit ? hit.d : 26);
    const ax = x - d.x * q - b.x, ay = y - d.y * q - b.y - 0.3 - MID, az = z - d.z * q - b.z, l = Math.hypot(ax, ay, az) || 1; this.aim = { x: ax / l, y: ay / l, z: az / l }; this.canStick = !!hit && !hit.c.slick && l < game.mods().reach - 0.3;
  }
  people(game, dt) {
    const ids = game.order;
    for (const [id, a] of this.actors) if (!game.players.has(id)) { this.scene.remove(a.root); this.scene.remove(a.tail.mesh); this.actors.delete(id); }
    for (const id of ids) { const p = game.players.get(id), key = JSON.stringify(p.look); let a = this.actors.get(id); if (!a || a.key !== key) { if (a) { this.scene.remove(a.root); this.scene.remove(a.tail.mesh); } a = makeStar(COLORS[id], p.look); a.key = key; this.actors.set(id, a); this.scene.add(a.root, a.tail.mesh); } pose(a, p.b, this.t, dt, game, this); }
    if (!this.pip) { this.pip = makePip(); this.scene.add(this.pip); }
    const pip = game.pip; this.pip.visible = game.solo && !this.hidePip; this.pip.position.set(pip.x, pip.y + MID, pip.z); this.pip.rotation.y = pip.st === 'fly' ? this.t * 26 : Math.atan2(this.cam.position.x - pip.x, this.cam.position.z - pip.z) + Math.sin(this.t * 1.3) * 0.35; this.pip.scale.setScalar(pip.st === 'stuck' ? 1.15 + Math.sin(this.t * 10) * 0.05 : 1);
    if (pip.st === 'fly') this.fx.add(pip.x, pip.y + MID, pip.z, 0, 0, 0, '#ffd27a', 0.22, 0.45, 0);
    // chains
    const want = new Map(); const t = game.run.t, M = game.mods();
    if (this.pip.visible) want.set('pip', [game.b, pip, pip.st === 'stuck' ? pip.len * (1 - 0.82 * game.b.reel) : pip.st === 'fly' ? 0 : 1.9]); else for (let i = 1; i < ids.length; i++) { const p = game.players.get(ids[i - 1]).b, q = game.players.get(ids[i]).b; want.set(ids[i - 1] + '-' + ids[i], [p, q, M.chain * (1 - 0.82 * Math.max(p.reel, q.reel))]); }
    for (const [k, o] of this.ropes) if (!want.has(k)) { this.scene.remove(o.mesh); this.ropes.delete(k); }
    for (const [k, [p, q, len]] of want) { const style = game.players.get(k === 'pip' ? game.me : +k.split('-')[0])?.look?.chain || 'iron'; let o = this.ropes.get(k); if (!o || o.style !== style) { if (o) this.scene.remove(o.mesh); o = new Rope(style); this.ropes.set(k, o); this.scene.add(o.mesh); } o.step(dt, p, q, len, game.level, t); const m = o.mesh.material; m.emissiveIntensity = lerp(m.emissiveIntensity, o.glow + (o.glow < 1 && (p.taut || q.taut) ? 0.3 + 0.35 * Math.max(p.reel || 0, q.reel || 0) : 0), 1 - Math.exp(-dt * 9)); }
  }
  burst(p, col, n = 14, v = 4, size = 0.16) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u) * v * (0.4 + Math.random() * 0.6); this.fx.add(p.x, p.y, p.z, Math.cos(a) * s, u * v * 0.7 + 1, Math.sin(a) * s, col, size, 0.5 + Math.random() * 0.5, 5); } }
  puff(b, n = 8, v = 2.4) { for (let i = 0; i < n; i++) { const a = i / n * TAU; this.fx.add(b.x + Math.cos(a) * 0.3, b.y + 0.08, b.z + Math.sin(a) * 0.3, Math.cos(a) * v, 0.7, Math.sin(a) * v, '#cfd8e8', 0.17, 0.42, 0); } }
  // World position to screen pixels, or null when behind the camera.
  project(x, y, z) { const v = V(x, y, z).project(this.cam); return v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2 ? null : [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }
}

// ---------- characters ----------
const std = (c, o = {}) => A.patch(new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o }));
const torso = new THREE.LatheGeometry([[0, 0.13], [0.19, 0.14], [0.285, 0.23], [0.305, 0.36], [0.27, 0.56], [0.2, 0.76], [0, 0.82]].map(p => new THREE.Vector2(...p)), 28);
const orb = new THREE.SphereGeometry(1, 24, 18), eyeG = new THREE.CapsuleGeometry(0.034, 0.06, 4, 10);
const visor = m => new THREE.SphereGeometry(1, 30, 14, Math.PI / 2 - 0.92 - m, 1.84 + m * 2, 1.17 - m, 0.86 + m * 2); // a band wrapped round the front of the helmet
const visorG = visor(0), rimG = visor(0.09);
export function makeStar(color, look = {}) {
  const root = new THREE.Group(), lean = new THREE.Group(), head = new THREE.Group(), white = std(new THREE.Color('#e9edf8').lerp(new THREE.Color(color), 0.16), { emissive: color, emissiveIntensity: 0.07 }), tint = std(color, { emissive: color, emissiveIntensity: 0.25 }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.35) });
  const add = (to, g, m, p, s = [1, 1, 1]) => { const q = new THREE.Mesh(g, m); q.position.set(...p); q.scale.set(...s); q.castShadow = true; to.add(q); return q; };
  add(lean, torso, white, [0, 0, 0]); add(lean, new THREE.TorusGeometry(0.2, 0.082, 10, 26), tint, [0, 0.79, 0]).rotation.x = Math.PI / 2;
  add(lean, new THREE.TorusGeometry(0.31, 0.03, 8, 30), std('#8f9ab0', { metalness: 0.7, roughness: 0.3 }), [0, 0.36, 0]).rotation.x = Math.PI / 2;
  add(head, orb, white, [0, 0, 0], [0.31, 0.29, 0.3]); add(head, rimG, tint, [0, 0, 0], [0.318, 0.298, 0.308]); add(head, visorG, std('#10162c', { roughness: 0.12 }), [0, 0, 0], [0.324, 0.304, 0.314]);
  for (const z of [0.285, -0.285]) add(lean, A.starGeo, glow, [0, 0.55, z], [0.34, 0.34, 0.3]).castShadow = false;
  const eyes = [-1, 1].map(s => add(head, eyeG, glow, [s * 0.085, 0.0, 0.31]));
  head.position.y = 1.06; lean.add(head);
  const hs = add(head, A.starGeo, glow, [0, 0.52, 0], [0.42, 0.42, 0.42]); hs.castShadow = false;
  const feet = [-1, 1].map(s => add(root, orb, white, [s * 0.14, 0.08, 0], [0.105, 0.085, 0.15])), hands = [-1, 1].map(s => add(lean, orb, tint, [s * 0.41, 0.52, 0], [0.095, 0.095, 0.095]));
  hat(head, look.hat, color, add, hs);
  const light = new THREE.PointLight(color, 2.2, 9, 1.8); light.position.y = 3.4; /* high enough not to burn out the star's own head */ root.add(light); root.add(lean);
  return { root, lean, head, eyes, feet, hands, star: hs, light, tail: new Tail(color), step: 0, squash: 0, air: 0, blink: 3 };
}
function hat(h, k, color, add, star) {
  const gold = std('#ffcf5e', { metalness: 0.6, roughness: 0.3, emissive: '#7a4a00', emissiveIntensity: 0.4 }), up = y => { star.position.y = y; };
  if (k === 'sprout') { add(h, A.cyl(0.02, 0.025, 0.2, 6), std('#5fae57'), [0, 0.36, 0]); for (const s of [-1, 1]) add(h, orb, std('#83d66f'), [s * 0.1, 0.47, 0], [0.1, 0.03, 0.055]).rotation.z = s * 0.5; up(0.72); }
  if (k === 'cone') { add(h, new THREE.ConeGeometry(0.17, 0.4, 20), std('#ff7d92'), [0, 0.45, 0]); add(h, orb, std('#fff'), [0, 0.67, 0], [0.06, 0.06, 0.06]); up(0.95); }
  if (k === 'crown') { add(h, new THREE.CylinderGeometry(0.2, 0.18, 0.12, 20, 1, true), Object.assign(gold, { side: THREE.DoubleSide }), [0, 0.31, 0]); for (let i = 0; i < 6; i++) add(h, new THREE.ConeGeometry(0.05, 0.13, 6), gold, [Math.cos(i * 1.047) * 0.19, 0.42, Math.sin(i * 1.047) * 0.19]); up(0.72); }
  if (k === 'horns') for (const s of [-1, 1]) { const q = add(h, new THREE.ConeGeometry(0.06, 0.24, 10), std('#ff5d6e'), [s * 0.18, 0.31, 0.02]); q.rotation.z = -s * 0.5; }
  if (k === 'halo') { const q = add(h, new THREE.TorusGeometry(0.21, 0.025, 8, 36), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe49a').multiplyScalar(2) }), [0, 0.46, 0]); q.rotation.x = Math.PI / 2 - 0.15; up(0.72); }
  if (k === 'shroom') { add(h, new THREE.SphereGeometry(1, 24, 10, 0, TAU, 0, Math.PI / 2), std('#ff6f7d'), [0, 0.19, 0], [0.4, 0.3, 0.4]); for (let i = 0; i < 6; i++) add(h, orb, std('#fff4e6'), [Math.cos(i * 1.05) * 0.27, 0.39, Math.sin(i * 1.05) * 0.27], [0.055, 0.03, 0.055]); up(0.75); }
  if (k === 'prop') { add(h, new THREE.SphereGeometry(1, 20, 8, 0, TAU, 0, Math.PI / 2), std(color), [0, 0.14, 0], [0.31, 0.22, 0.31]); const q = new THREE.Group(); q.position.y = 0.44; for (const s of [-1, 1]) add(q, orb, std('#ffcf5e'), [s * 0.16, 0, 0], [0.16, 0.015, 0.045]); h.add(q); h.userData.spin = q; up(0.72); }
  if (k === 'top') { const d = std('#232a45'); add(h, A.cyl(0.3, 0.3, 0.03, 26), d, [0, 0.26, 0]); add(h, A.cyl(0.2, 0.18, 0.34, 26), d, [0, 0.44, 0]); add(h, A.cyl(0.2, 0.19, 0.07, 26), std(color), [0, 0.32, 0], [1.02, 1, 1.02]); up(0.85); }
  if (k === 'flower') { add(h, A.cyl(0.018, 0.022, 0.16, 6), std('#5fae57'), [0.06, 0.34, 0]); for (let i = 0; i < 6; i++) add(h, orb, std('#ff9ac0'), [0.06 + Math.cos(i * 1.047) * 0.085, 0.45, Math.sin(i * 1.047) * 0.085], [0.062, 0.025, 0.062]); add(h, orb, gold, [0.06, 0.465, 0], [0.05, 0.035, 0.05]); up(0.74); }
  if (k === 'cat') for (const s of [-1, 1]) { const q = add(h, new THREE.ConeGeometry(0.1, 0.2, 4), std(color), [s * 0.18, 0.31, 0]); q.rotation.set(0, Math.PI / 4, -s * 0.35, 'ZYX'); const i = add(h, new THREE.ConeGeometry(0.055, 0.12, 4), std('#ffb7cf'), [s * 0.175, 0.3, 0.045]); i.rotation.set(0, Math.PI / 4, -s * 0.35, 'ZYX'); }
  if (k === 'wizard') { const d = std('#4b3fa0'); add(h, A.cyl(0.42, 0.42, 0.025, 28), d, [0, 0.24, 0]); add(h, new THREE.ConeGeometry(0.23, 0.5, 22), d, [0, 0.49, 0]).rotation.z = -0.12; add(h, A.cyl(0.235, 0.24, 0.06, 24), gold, [0, 0.275, 0]); up(1.0); }
  if (k === 'orbit') { const q = add(h, new THREE.TorusGeometry(0.46, 0.045, 6, 48), std('#ffd9a0', { emissive: '#ffb45e', emissiveIntensity: 0.5 }), [0, 0.08, 0], [1, 1, 0.3]); q.rotation.x = Math.PI / 2 - 0.35; }
}
function pose(a, b, t, dt, game, view) {
  const sp = Math.hypot(b.vx, b.vz), k = 1 - Math.exp(-dt * 14), air = !b.ground && !b.grip;
  a.root.position.set(b.x, b.y, b.z); a.root.rotation.y = b.yaw;
  if (a.air && !air) { a.squash = Math.min(0.32, 0.1 + Math.abs(a.vy) * 0.013); } a.air = air; if (air) a.vy = b.vy;
  a.squash = lerp(a.squash, 0, 1 - Math.exp(-dt * 9)); const st = clamp(air ? b.vy * 0.012 : 0, -0.1, 0.14); a.lean.scale.set(1 + a.squash * 0.7 - st * 0.5, 1 - a.squash + st, 1 + a.squash * 0.7 - st * 0.5);
  a.step += sp * dt * 1.75; const run = b.ground ? clamp(sp / 7, 0, 1) : 0, s = Math.sin(a.step), c = Math.cos(a.step), hang = b.grip && !b.grip.floor;
  a.lean.rotation.x = lerp(a.lean.rotation.x, b.grip?.floor ? -0.22 : run * 0.2 + (air ? clamp(sp * 0.03, 0, 0.3) : 0), k); a.lean.position.y = lerp(a.lean.position.y, b.grip?.floor ? -0.09 : Math.abs(s) * run * 0.07 + Math.sin(t * 2.4) * 0.01, k);
  a.feet.forEach((f, i) => { const q = i ? -1 : 1; f.position.z = lerp(f.position.z, air ? -0.1 * q - 0.05 : c * q * 0.24 * run + (b.grip?.floor ? q * 0.16 : 0), k); f.position.y = lerp(f.position.y, 0.08 + (air ? 0.07 : Math.max(0, s * q) * 0.17 * run), k); });
  a.hands.forEach((h, i) => { const q = i ? 1 : -1; let x = q * 0.41, y = 0.5 - run * 0.03, z = -c * q * 0.26 * run; if (hang) { x = q * 0.2; y = 1.18; z = 0.36; } else if (b.reel > 0.02) { x = q * 0.13; y = 0.55 + Math.sin(t * 16 + i * 3) * 0.08; z = 0.4; } else if (b.grip) { x = q * 0.36; y = 0.35; z = 0.25; } else if (air) { x = q * 0.5; y = clamp(0.62 - b.vy * 0.03, 0.4, 1.15); z = 0; } h.position.x = lerp(h.position.x, x, k); h.position.y = lerp(h.position.y, y, k); h.position.z = lerp(h.position.z, z, k); });
  a.star.rotation.y = t * 1.6; a.blink -= dt; if (a.blink < 0) a.blink = 2 + Math.random() * 3; const bl = a.blink < 0.12 ? 0.1 : 1; for (const e of a.eyes) e.scale.set(1, bl, 1);
  if (a.head.userData.spin) a.head.userData.spin.rotation.y += dt * (4 + (air ? 24 : sp * 2)); a.light.intensity = lerp(1.6, 26, view.dark); a.light.distance = lerp(8, 17, view.dark);
  a.tail.step(dt, b, t, game.mods().wind ? game.run.t : 0);
}
class Tail { // a short cloth ribbon trailing from the scarf
  constructor(color) { this.n = 9; this.p = Array.from({ length: this.n }, () => V(0, 0, 0)); this.o = this.p.map(q => q.clone()); const g = this.g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < this.n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, std(color, { side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.3 })); this.mesh.frustumCulled = false; this.mesh.castShadow = true; }
  step(dt, b, t) {
    const h = Math.min(dt, 1 / 30), sx = Math.sin(b.yaw), cz = Math.cos(b.yaw), rx = b.x - sx * 0.2, ry = b.y + 0.8, rz = b.z - cz * 0.2; if (this.p[0].distanceTo(V(rx, ry, rz)) > 3) this.p.forEach((q, i) => { q.set(rx, ry - i * 0.1, rz); this.o[i].copy(q); });
    this.p.forEach((q, i) => { if (!i) return; const o = this.o[i], x = q.x, y = q.y, z = q.z; q.x += (q.x - o.x) * 0.93 + (-sx * 1.6 + Math.sin(t * 5 + i) * 1.8) * h * h * 3; q.y += (q.y - o.y) * 0.93 - 5 * h * h; q.z += (q.z - o.z) * 0.93 + (-cz * 1.6 + Math.cos(t * 4 + i) * 1.8) * h * h * 3; o.set(x, y, z); });
    this.p[0].set(rx, ry, rz); for (let k = 0; k < 3; k++) for (let i = 1; i < this.n; i++) { const a = this.p[i - 1], q = this.p[i], d = q.distanceTo(a) || 1e-4; q.lerp(a, 1 - 0.105 / d); }
    const P = this.g.attributes.position, N = this.g.attributes.normal; this.p.forEach((q, i) => { const w = 0.085 * (1 - i / this.n * 0.35); P.setXYZ(i * 2, q.x + cz * w, q.y, q.z - sx * w); P.setXYZ(i * 2 + 1, q.x - cz * w, q.y, q.z + sx * w); N.setXYZ(i * 2, -sx * 0.6, 0.8, -cz * 0.6); N.setXYZ(i * 2 + 1, -sx * 0.6, 0.8, -cz * 0.6); }); P.needsUpdate = N.needsUpdate = true;
  }
}
function makePip() {
  const g = new THREE.Group(), m = new THREE.Mesh(A.starGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(1.35) })); m.scale.setScalar(0.95); g.add(m);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(eyeG, new THREE.MeshBasicMaterial({ color: '#2b1a08' })); e.position.set(s * 0.065, 0.02, 0.115); e.scale.setScalar(0.85); g.add(e); }
  const l = new THREE.PointLight('#ffcf7a', 1.2, 6, 1.8); l.position.y = 1.6; g.add(l); return g;
}
function makeShade() {
  const g = new THREE.Group(), v = 'varying vec3 n,v;void main(){n=normalMatrix*normal;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}', m = new THREE.ShaderMaterial({ transparent: true, vertexShader: v, fragmentShader: 'varying vec3 n,v;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(mix(vec3(.01,.004,.03),vec3(1.5,.45,2.1),pow(f,2.4)),.94);}' });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 18), m)); const t = new THREE.Group(); for (let i = 0; i < 7; i++) { const q = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.95, 8), m); q.position.set(Math.cos(i * 0.9) * 0.3, -0.62, Math.sin(i * 0.9) * 0.3); q.rotation.set(Math.PI + Math.sin(i * 0.9) * 0.22, 0, -Math.cos(i * 0.9) * 0.22); t.add(q); } g.add(t);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(orb, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9ff').multiplyScalar(2) })); e.position.set(s * 0.17, 0.08, 0.5); e.scale.set(0.055, 0.09, 0.03); g.add(e); }
  g.traverse(o => (o.userData.keep = false)); return g;
}
function makePad(r = 1.9) {
  const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 64), new THREE.MeshBasicMaterial({ color: '#ffd98a' })), fill = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.4, depthWrite: false })); ring.rotation.x = fill.rotation.x = -Math.PI / 2; fill.position.y = 0.01; g.add(ring, fill); g.userData = { ring, fill };
  if (r < 3) { const s = new THREE.Mesh(A.starGeo.clone(), new THREE.MeshBasicMaterial()); s.scale.setScalar(1.25); g.add(s); g.userData.sym = s; } return g;
}
// ---------- the visible chain ----------
class Rope {
  constructor(style) {
    const [, , col, glow, alt] = CHAINS[style] || CHAINS.iron; this.style = style; this.n = 22; this.p = Array.from({ length: this.n }, () => V(0, 0, 0)); this.o = this.p.map(q => q.clone()); this.fresh = true;
    const g = new THREE.TorusGeometry(0.088, 0.03, 7, 14); g.scale(1, 1.45, 1); this.max = 84; this.mesh = new THREE.InstancedMesh(g, std('#ffffff', { metalness: glow > 1 ? 0 : 0.75, roughness: 0.32 }), this.max);
    const m = this.mesh; m.material.emissive = new THREE.Color(col); m.material.emissiveIntensity = this.glow = glow; for (let i = 0; i < this.max; i++) m.setColorAt(i, new THREE.Color(alt && i % 4 < 2 ? alt : col)); m.castShadow = true; m.frustumCulled = false; this.obj = new THREE.Object3D(); this.cols = [];
  }
  step(dt, a, b, len, level, t) {
    const p = this.p, n = this.n, h = Math.min(dt, 1 / 30), A0 = V(a.x, a.y + 0.5, a.z), B0 = V(b.x, b.y + (b.st ? MID : 0.5), b.z), d = A0.distanceTo(B0);
    if (this.fresh || d > 25 || p[0].distanceTo(A0) > 5) { p.forEach((q, i) => { q.lerpVectors(A0, B0, i / (n - 1)); this.o[i].copy(q); }); this.fresh = false; }
    level.near((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.max(4, d / 2 + 2), this.cols);
    const seg = Math.max(len, d * 0.2) / (n - 1);
    for (let i = 1; i < n - 1; i++) { const q = p[i], o = this.o[i], x = q.x, y = q.y, z = q.z; q.x += (q.x - o.x) * 0.97; q.y += (q.y - o.y) * 0.97 - 16 * h * h; q.z += (q.z - o.z) * 0.97; o.set(x, y, z); }
    for (let k = 0; k < 12; k++) {
      p[0].copy(A0); p[n - 1].copy(B0);
      for (let i = 1; i < n; i++) { const u = p[i - 1], w = p[i], dx = w.x - u.x, dy = w.y - u.y, dz = w.z - u.z, l = Math.hypot(dx, dy, dz) || 1e-5; if (l <= seg) continue; const f = (l - seg) / l, wa = i === 1 ? 0 : i === n - 1 ? 1 : 0.5, wb = i === n - 1 ? 0 : i === 1 ? 1 : 0.5; u.x += dx * f * wa; u.y += dy * f * wa; u.z += dz * f * wa; w.x -= dx * f * wb; w.y -= dy * f * wb; w.z -= dz * f * wb; }
      if (k % 3 === 2) for (let i = 1; i < n - 1; i++) for (const c of this.cols) if (c.kind !== 'bar' && solid(c, t) && sphere(c, p[i].x, p[i].y, p[i].z, 0.1)) { p[i].x += contact.x * contact.d; p[i].y += contact.y * contact.d; p[i].z += contact.z * contact.d; }
    }
    p[0].copy(A0); p[n - 1].copy(B0);
    let L = 0; const cum = [0]; for (let i = 1; i < n; i++) cum.push(L += p[i].distanceTo(p[i - 1])); const m = this.mesh, cnt = Math.min(this.max, Math.max(2, Math.floor(L / 0.165))), up = V(0, 1, 0), dir = V(0, 0, 0); let j = 0;
    for (let i = 0; i < cnt; i++) { const s = (i + 0.5) / cnt * L; while (j < n - 2 && cum[j + 1] < s) j++; const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), o = this.obj; o.position.lerpVectors(p[j], p[j + 1], f); dir.subVectors(p[j + 1], p[j]).normalize(); o.quaternion.setFromUnitVectors(up, dir); o.rotateY(i & 1 ? Math.PI / 2 : 0); const z = clamp((d - 0.5) * 2, 0.6, 1); o.scale.setScalar(z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    m.count = cnt; m.instanceMatrix.needsUpdate = true;
  }
}
// ---------- points ----------
const dot = 'float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=pow(1.-r,1.6);';
class Motes {
  constructor(list) {
    this.list = list; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(m => [m.x, m.y, m.z]), 3)); g.setAttribute('on', new THREE.Float32BufferAttribute(list.map(() => 1), 1));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: A.U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float on;uniform float uTime;varying float o;void main(){o=on;vec3 p=position;p.y+=sin(uTime*2.+p.x*3.)*.12;vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=on*min(90.,(560.+90.*sin(uTime*4.+p.z*5.))/-q.z);}',
      fragmentShader: `varying float o;void main(){if(o<.01)discard;vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float s=max(0.,1.-abs(p.x)*22.*(.12+r))*max(0.,1.-r)+max(0.,1.-abs(p.y)*22.*(.12+r))*max(0.,1.-r);float c=exp(-r*r*26.)*2.4+exp(-r*5.)*.5+s*.5;c*=smoothstep(1.,.7,r);gl_FragColor=vec4(vec3(1.4,.92,.36)*c,1.);}` })); this.mesh.frustumCulled = false;
  }
  update(got, view) { const a = this.mesh.geometry.attributes.on; this.list.forEach((m, i) => { if (a.array[i] && got.has(m.id)) { a.array[i] = 0; a.needsUpdate = true; view.burst(m, '#ffd27a', 9, 2.6, 0.13); } }); }
}
class Sparks {
  constructor(scene) { this.n = 900; this.i = 0; this.d = Array.from({ length: this.n }, () => ({ l: 0 })); const g = this.g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['col', 3], ['sz', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(this.n * s), s)); this.c = new THREE.Color(); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 col;attribute float sz;varying vec3 c;void main(){c=col;vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=sz*900./max(.5,-q.z);}', fragmentShader: `varying vec3 c;void main(){${dot}gl_FragColor=vec4(c*a*1.5,1.);}` })); m.frustumCulled = false; scene.add(m); }
  add(x, y, z, vx, vy, vz, col, s, l, g) { const q = this.d[this.i = (this.i + 1) % this.n]; Object.assign(q, { x, y, z, vx, vy, vz, s, l, m: l, g }); this.c.set(col); q.r = this.c.r; q.gr = this.c.g; q.b = this.c.b; }
  step(dt) { const { position: P, col: K, sz: Z } = this.g.attributes; this.d.forEach((q, i) => { if (q.l <= 0) { Z.array[i] = 0; return; } q.l -= dt; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; P.setXYZ(i, q.x, q.y, q.z); K.setXYZ(i, q.r, q.gr, q.b); Z.array[i] = q.s * Math.max(0, q.l / q.m); }); P.needsUpdate = K.needsUpdate = Z.needsUpdate = true; }
}
// Drifting plankton, fireflies, sand, rain or snow, wrapped around the camera.
const AIR = [['#9ffff0', 0.05, [0.2, 0.25, 0.1], 0.55], ['#ffd08a', 0.07, [0.25, 0.12, 0.2], 1.3], ['#ffe9c2', 0.04, [2.6, -0.2, 0.9], 0.6], ['#9fc6d8', 0.03, [1.5, -26, 0.6], 0], ['#e6f3ff', 0.06, [0.4, -0.7, 0.3], 0.9]];
class Air {
  constructor(scene) {
    const n = 700, a = new Float32Array(n * 3).map(() => Math.random() * 44); this.u = { uCam: { value: V(0, 0, 0) }, uOff: { value: V(0, 0, 0) }, uCol: { value: new THREE.Color() }, uS: { value: 0.05 }, uA: { value: 1 }, uTime: A.U.uTime }; this.k = -1; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const wrap = 'vec3 p=mod(position+uOff-uCam,44.)-22.;float e=1.-smoothstep(14.,22.,length(p));p+=uCam;';
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `uniform vec3 uCam,uOff;uniform float uS,uTime;varying float f;void main(){${wrap}p+=sin(uTime*.7+position.yzx)*.4;f=e*(.6+.4*sin(uTime*2.+position.x*9.));vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=uS*800./max(.6,-q.z);}`, fragmentShader: `uniform vec3 uCol;uniform float uA;varying float f;void main(){${dot}gl_FragColor=vec4(uCol*a*f*uA,1.);}` }));
    const r = new Float32Array(900 * 6), e = new Float32Array(900 * 2); for (let i = 0; i < 900; i++) { const x = Math.random() * 44, y = Math.random() * 44, z = Math.random() * 44; r.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; } const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(r, 3)); h.setAttribute('end', new THREE.BufferAttribute(e, 1));
    this.rain = new THREE.LineSegments(h, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `uniform vec3 uCam,uOff;attribute float end;varying float f;void main(){${wrap}p+=end*vec3(.05,-.85,.02);f=e*(.35+.65*end);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fragmentShader: 'varying float f;void main(){gl_FragColor=vec4(vec3(.42,.6,.72)*f*.34,1.);}' }));
    this.pts.frustumCulled = this.rain.frustumCulled = false; scene.add(this.pts, this.rain); this.last = 0;
  }
  set(k, cam, t, gale) { const [c, s, v, a] = AIR[k], u = this.u, dt = Math.min(0.1, t - this.last); this.last = t; u.uCam.value.copy(cam); const g = gale ? 5 : 1; u.uOff.value.x += v[0] * dt * g; u.uOff.value.y += v[1] * dt; u.uOff.value.z += v[2] * dt * g; u.uCol.value.set(c); u.uS.value = s; u.uA.value = a; this.rain.visible = k === 3; this.pts.visible = k !== 3; }
}
