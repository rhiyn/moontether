// Everything you look at, built in code: palettes, materials, platforms, spires and scenery.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TAU, rng, hash, lerp } from './core.js';

const C = c => new THREE.Color(c);
// One row per world: sky, light and stone.
export const PAL = [
  { zen: '#4fd0c2', hor: '#0f6a78', nad: '#032433', sun: '#bffff0', sunI: 1.55, amb: '#4fc4c4', gnd: '#0b3a4a', hemi: 0.95, dir: [0.25, 1, 0.2], fog: 0.019, stars: 0, aur: 0,
    cap: '#d3e4cf', body: '#7db4ab', dark: '#235a68', top: '#e6e9c4', topA: 0.3, glow: '#5dffe0', accent: ['#ff8a78', '#ffb59a', '#ff6f91', '#f7d08a'] },
  { zen: '#1c2f78', hor: '#ff9d7a', nad: '#35508f', sun: '#ffb27a', sunI: 2.6, amb: '#8a86d8', gnd: '#4a3a5c', hemi: 1.25, dir: [-0.75, 0.36, 0.55], fog: 0.0062, stars: 0.25, aur: 0,
    cap: '#ffd9b0', body: '#a9705f', dark: '#53394f', top: '#8fc06a', topA: 0.0, glow: '#ffb14f', accent: ['#ff7d63', '#ffa36b', '#e8567a', '#ffd27a'] },
  { zen: '#2470cf', hor: '#ffcf93', nad: '#e8935a', sun: '#ffe9bd', sunI: 2.7, amb: '#a9c8ff', gnd: '#b8734a', hemi: 0.9, dir: [0.55, 0.62, -0.5], fog: 0.0044, stars: 0, aur: 0,
    cap: '#f6cf94', body: '#d08a52', dark: '#8a4c42', top: '#ffd690', topA: 0.4, glow: '#ffe08a', accent: ['#168f98', '#f4f1e4', '#e4573d', '#1f6fa8'] },
  { zen: '#141b30', hor: '#5c7f8c', nad: '#0b1020', sun: '#a9d4e8', sunI: 1.5, amb: '#6f8fb0', gnd: '#1a2130', hemi: 1.3, dir: [-0.4, 0.8, -0.5], fog: 0.0125, stars: 0, aur: 0,
    cap: '#f0a95a', body: '#59646f', dark: '#2b333d', top: '#93a0aa', topA: 0.0, glow: '#ffae3d', accent: ['#7fe8ff', '#c98a3a', '#8d98a3', '#ffcf6b'] },
  { zen: '#050a24', hor: '#2a5a94', nad: '#0a1a40', sun: '#dbe8ff', sunI: 2.1, amb: '#7f9be8', gnd: '#23306a', hemi: 1.35, dir: [0.35, 0.75, -0.6], fog: 0.0042, stars: 1, aur: 1,
    cap: '#f2fbff', body: '#8fc0f2', dark: '#3f59b0', top: '#ffffff', topA: 0.45, glow: '#8dffe6', accent: ['#ff9bf0', '#9affea', '#b8a2ff', '#e9f6ff'] },
].map(p => ({ ...p, zen: C(p.zen), hor: C(p.hor), nad: C(p.nad), sun: C(p.sun), amb: C(p.amb), gnd: C(p.gnd), glowC: C(p.glow), topC: C(p.top), dirV: new THREE.Vector3(...p.dir).normalize() }));

// ---------- shared shading ----------
export const U = {
  uTime: { value: 0 }, uZen: { value: C('#000') }, uHor: { value: C('#000') }, uNad: { value: C('#000') }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: C('#fff') },
  uFog: { value: 0.01 }, uSea: { value: -1e4 }, uStars: { value: 0 }, uAur: { value: 0 }, uFlash: { value: 0 }, uRage: { value: 0 },
};
export const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1+7.)*.28+vn(p*4.3+3.)*.17;}`;
export const SKY = `
uniform vec3 uZen,uHor,uNad,uSunDir,uSunCol;uniform float uFlash;
vec3 skyCol(vec3 d){float h=clamp(d.y,-1.,1.);
 vec3 c=h>0.?mix(uHor,uZen,1.-pow(1.-h,2.4)):mix(uHor,uNad,1.-pow(1.+h,3.2));
 float s=max(dot(d,uSunDir),0.);
 return c+uSunCol*(pow(s,5.)*.12+pow(s,40.)*.22)+uFlash*vec3(.35,.45,.6)*(.4+.6*max(h,0.));}`;

// Adds world-aware fog, top tint, caustics and a soft rim to a standard three.js material.
export function patch(m, { top = null, topA = 0, fog = 1, grain = 0, sway = 0 } = {}) {
  const uTop = { value: top || C('#fff') }, lit = !m.isMeshBasicMaterial;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uTop });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW,vWN;uniform float uTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${sway ? `transformed.xz+=vec2(sin(uTime*1.1+position.y*.35+position.x),cos(uTime*.9+position.y*.3+position.z))*${sway.toFixed(3)}*max(0.,position.y);` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 wp_=vec4(transformed,1.);vec3 wn_=vec3(normal);
#ifdef USE_INSTANCING
wp_=instanceMatrix*wp_;wn_=mat3(instanceMatrix)*wn_;
#endif
vW=(modelMatrix*wp_).xyz;vWN=normalize(mat3(modelMatrix)*wn_);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW,vWN;uniform float uTime,uFog,uSea;uniform vec3 uTop;\n${SKY}\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${grain ? `float gn=fbm(vW*1.1);diffuseColor.rgb*=${(1 - grain / 2).toFixed(2)}+${grain.toFixed(2)}*gn;` : 'float gn=.5;'}
${topA ? `diffuseColor.rgb=mix(diffuseColor.rgb,uTop,smoothstep(.5,.9,vWN.y)*${topA.toFixed(2)}*(.6+.8*gn));` : ''}`)
      .replace('#include <opaque_fragment>', `${lit ? 'float fr_=pow(1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.),3.);outgoingLight+=(uHor*.55+uZen*.35)*fr_*.45*diffuseColor.rgb*2.;' : ''}
if(${lit}&&vW.y<uSea&&vWN.y>-.2){vec3 q=vec3(vW.xz*.55,uTime*.55);float ca=1.-abs(vn(q)*2.-1.);ca*=1.-abs(vn(q*1.7+4.)*2.-1.);outgoingLight+=diffuseColor.rgb*vec3(.55,1.,.9)*pow(ca,3.)*1.15*(.3+.7*max(vWN.y,0.));}
#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `vec3 vd_=vW-cameraPosition;float ds_=length(vd_);float fg_=1.-exp(-pow(ds_*uFog*${fog.toFixed(2)},1.4));gl_FragColor.rgb=mix(gl_FragColor.rgb,skyCol(vd_/ds_),fg_);`);
  };
  m.customProgramCacheKey = () => ['mt', lit, topA, fog, grain, sway].join();
  return m;
}
const std = (o, p) => patch(new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...o }), p);
export const worldMat = PAL.map((p, i) => std({ vertexColors: true, roughness: i === 4 ? 0.28 : i === 3 ? 0.5 : 0.86, metalness: i === 3 ? 0.12 : 0 }, { top: p.topC, topA: p.topA, grain: i === 4 ? 0.12 : 0.3 }));
export const farMat = PAL.map(p => std({ vertexColors: true }, { top: p.topC, topA: p.topA, grain: 0.25, fog: 0.8 }));
export const swayMat = std({ vertexColors: true, side: THREE.DoubleSide }, { sway: 0.05 });
export const glowMat = patch(new THREE.MeshBasicMaterial({ vertexColors: true }), { fog: 0.7 });
export const lightMat = c => patch(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }), {});

// ---------- geometry kit ----------
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
// Bake a transform and a top-to-bottom colour fade into a geometry, ready to merge.
export function bake(geo, col, { at = [0, 0, 0], rot = [0, 0, 0], size = [1, 1, 1], to = null, flat = false, k = 1 } = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
  g.computeBoundingBox(); const lo = g.boundingBox.min.y, hi = g.boundingBox.max.y;
  const p = g.attributes.position, c = new Float32Array(p.count * 3), a = C(col), b = to ? C(to) : a;
  for (let i = 0; i < p.count; i++) { const t = to ? (hi - p.getY(i)) / (hi - lo || 1) : 0; c[i * 3] = lerp(a.r, b.r, t) * k; c[i * 3 + 1] = lerp(a.g, b.g, t) * k; c[i * 3 + 2] = lerp(a.b, b.b, t) * k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.applyMatrix4(M4.compose(V.set(...at), Q.setFromEuler(E.set(...rot)), S.set(...size)));
  if (flat) g.computeVertexNormals();
  return g;
}
const cache = new Map();
const kit = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const cyl = (a, b, h, n = 28, m = 1) => kit(`c${a},${b},${h},${n},${m}`, () => new THREE.CylinderGeometry(a, b, h, n, m));
const box = (x, y, z, r = 0.08) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, y / 2.01, x / 2.01, z / 2.01));
const ball = (d = 2) => kit('b' + d, () => new THREE.IcosahedronGeometry(1, d));
const cone = (n = 7) => kit('k' + n, () => new THREE.ConeGeometry(1, 1, n, 1));
// A hanging mass of rock, wide at the top.
function rock(r, seed = 1, rows = 4, seg = 9) {
  return kit(`r${seed}`, () => {
    const g = new THREE.CylinderGeometry(1, 0.05, 1, seg, rows), p = g.attributes.position, q = rng(seed * 991);
    const j = Array.from({ length: (seg + 1) * (rows + 1) }, () => q());
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), l = Math.hypot(p.getX(i), p.getZ(i)); if (l < 0.01) continue;
      const row = Math.round((0.5 - y) * rows), ci = (Math.round((a + Math.PI) / TAU * seg) % seg) + row * seg, n = row === 0 ? 1 : 0.72 + j[ci % j.length] * 0.5;
      p.setX(i, p.getX(i) * n); p.setZ(i, p.getZ(i) * n); if (row > 0 && row < rows) p.setY(i, y + (j[(ci * 7) % j.length] - 0.5) * 0.16);
    }
    return g;
  });
}
function star(r1, r2, d, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU + Math.PI / 2, r = i & 1 ? r2 : r1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: r1 * 0.12, bevelThickness: d * 0.7, bevelSegments: 3 }); g.translate(0, 0, -d / 2); return g;
}
export const starGeo = star(0.3, 0.17, 0.09);

// ---------- platforms ----------
// Returns { w: [...world geometry], g: [...glowing geometry] } centred on the collider.
export function dress(c, kind, r) {
  const d = dressed(c, kind, r);
  if (['slab', 'disc', 'dais'].includes(c.look) && !c.ice && !c.hold && !c.mv) grow(c, kind, r, d);
  return d;
}
// Leaves take their light from above, like the ground they grow on. Otherwise low sun turns them black.
const lit = g => { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; };
// Small plants, shells and clutter round the rim, where they never hide a landing.
function grow(c, kind, r, { w, g }) {
  const P = PAL[kind], y = c.hy, R = (a, b) => a + (b - a) * r(), round = c.t === 'c', n = Math.round((round ? c.r : (c.hx + c.hz) / 2) * 3.4);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, e = R(0.72, 0.95); let x = Math.cos(a), z = Math.sin(a); if (round) { x *= c.r * e; z *= c.r * e; } else { const k = Math.max(Math.abs(x), Math.abs(z)); x *= c.hx * e / k; z *= c.hz * e / k; }
    const q = r(), blade = (col, h, m = 4) => { for (let j = 0; j < m; j++) w.push(lit(bake(cone(3), col, { at: [x + R(-0.12, 0.12), y + h / 2, z + R(-0.12, 0.12)], size: [0.035, h * R(0.7, 1.1), 0.035], rot: [R(-0.35, 0.35), r() * 3, R(-0.35, 0.35)] }))); };
    if (kind === 0) { if (q < 0.55) blade('#3fbf95', R(0.3, 0.6)); else if (q < 0.8) w.push(bake(star(0.17, 0.07, 0.03), P.accent[i % 4], { at: [x, y + 0.03, z], rot: [-Math.PI / 2, 0, r() * 3] })); else w.push(bake(ball(1), '#f6ead2', { at: [x, y + 0.04, z], size: [0.12, 0.08, 0.1] })); }
    else if (kind === 1) { blade(r() < 0.5 ? '#9ccb62' : '#7fb556', R(0.22, 0.42), 5); if (q < 0.4) { const h = R(0.35, 0.55); w.push(bake(cyl(0.012, 0.015, 1, 4), '#6f9e4c', { at: [x, y + h / 2, z], size: [1, h, 1] })); for (let j = 0; j < 5; j++) w.push(bake(ball(1), P.accent[i % 4], { at: [x + Math.cos(j * 1.257) * 0.06, y + h, z + Math.sin(j * 1.257) * 0.06], size: [0.05, 0.022, 0.05] })); g.push(bake(ball(1), P.glow, { at: [x, y + h + 0.02, z], size: [0.03, 0.03, 0.03], k: 1.2 })); } }
    else if (kind === 2) { if (q < 0.5) blade('#e0b45a', R(0.25, 0.5)); else if (q < 0.85) w.push(bake(rock(1, 1 + i % 6), P.body, { to: P.dark, at: [x, y + 0.06, z], size: [R(0.08, 0.2), 0.16, R(0.08, 0.2)], rot: [Math.PI, r() * 3, 0], flat: true })); else w.push(bake(cyl(0.7, 1, 1, 10), P.accent[i % 4], { to: P.dark, at: [x, y + 0.13, z], size: [0.12, 0.26, 0.12] })); }
    else if (kind === 3) { if (q < 0.7) w.push(bake(cyl(1, 1, 1, 6), P.accent[1 + i % 2], { at: [x, y + 0.03, z], size: [0.07, 0.07, 0.07] })); else if (q < 0.85) { w.push(bake(cyl(0.03, 0.04, 1, 6), P.dark, { at: [x, y + 0.17, z], size: [1, 0.34, 1] })); g.push(bake(ball(1), P.glow, { at: [x, y + 0.38, z], size: [0.07, 0.07, 0.07], k: 1.1 })); } }
    else if (q < 0.8) w.push(bake(cone(4), i % 3 ? P.cap : P.accent[2], { to: P.body, at: [x, y + 0.13, z], size: [0.05, R(0.2, 0.42), 0.05], rot: [R(-0.4, 0.4), r() * 3, R(-0.4, 0.4)], flat: true }));
  }
}
function dressed(c, kind, r) {
  const P = PAL[kind], w = [], g = [], R = (a, b) => a + (b - a) * r(), pick = a => a[Math.floor(r() * a.length)], hy = c.hy, round = c.t === 'c';
  const hx = round ? c.r : c.hx, hz = round ? c.r : c.hz, m = Math.min(hx, hz), look = c.look;
  const slabTop = (h, col, grow = 0) => round
    ? w.push(bake(cyl(1, 0.97, 1, kind === 4 ? 6 : 36), col, { at: [0, hy - h / 2, 0], size: [hx + grow, h, hz + grow] }))
    : w.push(bake(box((hx + grow) * 2, h, (hz + grow) * 2, 0.1), col, { at: [0, hy - h / 2, 0] }));
  const under = (d, a, b) => w.push(bake(rock(1, 1 + Math.floor(r() * 6)), a, { to: b, at: [0, hy - 0.3 - d / 2, 0], size: [hx * 0.93, d, hz * 0.93], rot: [0, r() * TAU, 0], flat: true }));

  if (look === 'shrine') {
    slabTop(0.35, P.cap); w.push(bake(cyl(1, 0.8, 1, 48), P.body, { to: P.dark, at: [0, -0.35, 0], size: [hx * 0.96, 1.6, hz * 0.96] }));
    for (const [q, t] of [[0.94, 0.05], [0.6, 0.035], [0.3, 0.03]]) g.push(bake(new THREE.TorusGeometry(hx * q, t, 6, 90), P.glow, { at: [0, hy + 0.012, 0], rot: [Math.PI / 2, 0, 0], k: 1.6 }));
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.push(bake(ball(1), P.glow, { at: [Math.cos(a) * hx * 0.94, hy + 0.02, Math.sin(a) * hx * 0.94], size: [0.13, 0.04, 0.13], k: 2.4 })); }
    if (kind !== 3) under(hx * 0.8, P.body, P.dark);
    return { w, g };
  }
  if (look === 'bar') {
    w.push(bake(box(hx * 2, hy * 2, hz * 2, 0.12), P.accent[1])); for (const s of [-1, 1]) g.push(bake(ball(2), P.accent[0], { at: [0, 0, s * hz], size: [0.4, 0.4, 0.4], k: 1.8 }));
    w.push(bake(cyl(0.4, 0.55, 1), P.dark, { at: [0, -0.35, 0] })); return { w, g };
  }
  if (look === 'post') {
    if (kind === 1) { w.push(bake(cyl(0.8, 1.1, 1, 14), P.body, { to: P.dark, size: [hx, hy * 2, hx], flat: true })); slabTop(0.3, P.cap, 0.05); for (let i = 0; i < 3; i++) g.push(bake(new THREE.TorusGeometry(hx * 0.98, 0.05, 6, 24), '#5df2cf', { at: [0, hy - 1.2 - i * 1.7, 0], rot: [Math.PI / 2, 0, 0], k: 1.5 })); }
    else if (kind === 4) { w.push(bake(cyl(1, 0.55, 1, 6), P.cap, { to: P.dark, size: [hx, hy * 2, hx], flat: true })); g.push(bake(new THREE.TorusGeometry(hx * 0.98, 0.04, 5, 6), P.glow, { at: [0, hy - 1.4, 0], rot: [Math.PI / 2, 0, 0], k: 1.8 })); }
    else { w.push(bake(cyl(0.86, 0.95, 1, 20), P.cap, { to: P.body, size: [hx, hy * 2, hx] })); slabTop(0.35, P.cap, 0.08); for (let i = 1; i < 4; i++) w.push(bake(cyl(1, 1, 1, 20), P.dark, { at: [0, hy - i * hy * 0.5, 0], size: [hx * 1.02, 0.14, hx * 1.02] })); }
    under(2.2, P.body, P.dark); w[w.length - 1].translate(0, -hy * 2 + 0.2, 0);
    return { w, g };
  }
  if (look === 'cap') { // bouncy mushroom (or crystal drum) - always coral, so it always reads as "bounce"
    const dome = new THREE.SphereGeometry(1, 32, 10, 0, TAU, 0, Math.PI / 2);
    w.push(bake(dome, '#ff6f7d', { to: '#ffb08f', at: [0, -hy + 0.1, 0], size: [hx * 1.08, hy * 2 - 0.05, hx * 1.08] })); w.push(bake(cyl(0.98, 0.5, 1, 32), '#ffe4d1', { at: [0, -hy, 0], size: [hx, 0.28, hx] }));
    w.push(bake(cyl(0.32, 0.5, 1, 14), '#ffe9d9', { to: P.dark, at: [0, -hy - 1.4, 0], size: [hx, 2.6, hx] }));
    for (let i = 0; i < 7; i++) { const a = i * 2.4, q = Math.sqrt(i / 7) * 0.85; g.push(bake(ball(1), '#fff1dc', { at: [Math.cos(a) * hx * q, hy * 2 * Math.sqrt(Math.max(0, 1 - q * q / 1.17)) - hy + 0.05, Math.sin(a) * hx * q], size: [0.16, 0.06, 0.16], k: 1.3 })); }
    return { w, g };
  }
  if (look === 'vent') {
    slabTop(0.3, P.cap); under(1.8, P.body, P.dark);
    for (const q of [0.82, 0.55, 0.28]) g.push(bake(new THREE.TorusGeometry(hx * q, 0.06, 6, 40), P.glow, { at: [0, hy + 0.02, 0], rot: [Math.PI / 2, 0, 0], k: 1.8 }));
    return { w, g };
  }
  if (look === 'crumble') {
    const n = 7; for (let i = 0; i < n; i++) { const a = i / n * TAU + r(), q = i ? 0.55 : 0; w.push(bake(cyl(1, 0.85, 1, 5), i % 2 ? P.body : P.cap, { at: [Math.cos(a) * hx * q, hy - 0.24 - r() * 0.05, Math.sin(a) * hz * q], size: [hx * 0.5, 0.48, hz * 0.5], rot: [0, r() * TAU, 0], flat: true })); }
    g.push(bake(new THREE.TorusGeometry(m * 0.88, 0.035, 5, 30), '#ff8a5c', { at: [0, hy - 0.02, 0], rot: [Math.PI / 2, 0, 0], k: 1.5 }));
    return { w, g };
  }
  if (look === 'phase' || look === 'bridge') { g.push(bake(box(hx * 2, hy * 2, hz * 2, 0.08), look === 'phase' ? P.accent[2] : '#ffd98a', { k: 1 })); return { w, g }; }
  if (look === 'block') {
    w.push(bake(box(hx * 2, hy * 2 - 0.3, hz * 2, 0.14), P.body, { to: P.dark, at: [0, -0.15, 0] })); slabTop(0.36, P.cap, 0.07);
    for (let i = 1; i < 4; i++) w.push(bake(box(hx * 2 + 0.1, 0.16, hz * 2 + 0.1, 0.05), P.cap, { at: [0, hy - i * hy * 0.52, 0] }));
    for (const [x, z, y] of [[0, hz, 0], [0, -hz, Math.PI], [hx, 0, Math.PI / 2], [-hx, 0, -Math.PI / 2]]) g.push(bake(star(0.42, 0.18, 0.05, kind === 3 ? 8 : 4), P.glow, { at: [x * 1.02, hy - 1.6, z * 1.02], rot: [0, y, 0], k: 1.3 }));
    under(3, P.body, P.dark); w[w.length - 1].translate(0, -hy * 1.7, 0);
    return { w, g };
  }
  if (look === 'gear') {
    slabTop(0.28, P.cap); w.push(bake(cyl(0.9, 0.9, 1, 32), P.body, { to: P.dark, at: [0, -0.1, 0], size: [hx, 0.7, hx] }));
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; w.push(bake(box(0.62, 0.5, 0.62, 0.08), P.cap, { to: P.accent[1], at: [Math.cos(a) * (hx + 0.12), hy - 0.32, Math.sin(a) * (hx + 0.12)], rot: [0, -a, 0] })); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; w.push(bake(cyl(1, 1, 1, 18), P.dark, { at: [Math.cos(a) * hx * 0.58, hy + 0.005, Math.sin(a) * hx * 0.58], size: [0.38, 0.03, 0.38] })); }
    g.push(bake(cyl(1, 1, 1, 24), P.glow, { at: [0, hy + 0.01, 0], size: [0.3, 0.03, 0.3], k: 1.6 })); w.push(bake(cyl(0.3, 0.3, 1, 12), P.dark, { at: [0, -2.4, 0], size: [1, 4.4, 1] }));
    return { w, g };
  }
  if (look === 'mover') { // always carries a gold underlight, so "this one moves" reads at a glance
    slabTop(0.3, P.cap, 0.03); w.push(bake(box(hx * 1.8, 0.5, hz * 1.8, 0.1), P.body, { to: P.dark, at: [0, hy - 0.5, 0] })); g.push(bake(box(hx * 1.86, 0.09, hz * 1.86, 0.03), '#ffcf6b', { at: [0, hy - 0.33, 0], k: 1.7 }));
    g.push(bake(ball(2), '#ffcf6b', { at: [0, hy - 0.95, 0], size: [0.34, 0.26, 0.34], k: 1.5 })); return { w, g };
  }
  if (look === 'lantern') {
    slabTop(0.24, P.cap); w.push(bake(cyl(0.96, 0.6, 1, 24), P.accent[0], { to: P.dark, at: [0, -0.15, 0], size: [hx, 0.7, hx] })); g.push(bake(ball(2), P.glow, { at: [0, -0.85, 0], size: [0.62, 0.72, 0.62], k: 1.9 }));
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, x = Math.cos(a) * hx * 0.9, z = Math.sin(a) * hx * 0.9, l = 9, h = Math.hypot(x, l, z); w.push(bake(cyl(0.035, 0.035, 1, 5), P.dark, { at: [x / 2, hy + l / 2, z / 2], size: [1, h, 1], rot: [-Math.asin(z / h) , 0, Math.asin(x / h)] })); }
    return { w, g };
  }
  if (look === 'dais') {
    slabTop(0.3, P.cap); w.push(bake(cyl(0.94, 0.8, 1, kind === 4 ? 6 : 36), P.body, { to: P.dark, at: [0, -0.2, 0], size: [hx, 0.7, hx] })); under(hx * 0.75, P.body, P.dark);
    g.push(bake(new THREE.TorusGeometry(hx * 0.9, 0.035, 5, 64), P.glow, { at: [0, hy + 0.01, 0], rot: [Math.PI / 2, 0, 0], k: 1.4 }));
    return { w, g };
  }
  // ordinary ground: slab, disc, beam
  if (look === 'beam') {
    slabTop(0.2, P.cap);
    if (kind === 1) w.push(bake(cyl(0.55, 0.7, 1, 10), P.body, { to: P.dark, at: [0, -0.35, 0], size: [hx * 1.7, hz * 2.02, 0.8], rot: [Math.PI / 2, 0, 0], flat: true }));
    else { w.push(bake(box(hx * 1.8, 0.5, hz * 1.98, 0.08), P.body, { to: P.dark, at: [0, -0.12, 0] })); for (const s of [-1, 0, 1]) w.push(bake(box(hx * 2.1, 0.62, 0.26, 0.05), P.dark, { at: [0, -0.14, s * hz * 0.8] })); }
    return { w, g };
  }
  slabTop(0.26, c.ice ? '#dff6ff' : P.cap);
  if (kind === 0) {
    if (round) { w.push(bake(cyl(0.98, 0.72, 1, 30), P.body, { at: [0, hy - 0.5, 0], size: [hx, 0.5, hx] })); w.push(bake(cyl(0.6, 0.62, 1, 16), P.cap, { to: P.dark, at: [0, hy - 2.1, 0], size: [hx, 2.8, hx], flat: true })); w.push(bake(rock(1, 3), P.body, { to: P.dark, at: [0, hy - 4.1, 0], size: [hx * 0.62, 1.4, hx * 0.62], flat: true })); }
    else { w.push(bake(box(hx * 1.92, 0.7, hz * 1.92, 0.1), P.body, { to: P.dark, at: [0, hy - 0.55, 0] })); under(1.7, P.body, P.dark); }
    for (let i = 0; i < 3; i++) if (r() < 0.6) coral(w, g, P, r, (r() < 0.5 ? -1 : 1) * hx * 0.86, hy - 0.05, R(-0.7, 0.7) * hz, R(0.5, 0.95));
  } else if (kind === 1) {
    if (round) { w.push(bake(new THREE.SphereGeometry(1, 30, 8, 0, TAU, Math.PI * 0.42, Math.PI * 0.2), pick(P.accent), { to: P.cap, at: [0, hy - 0.42, 0], size: [hx * 1.03, 1.3, hx * 1.03] })); w.push(bake(cyl(0.96, 0.3, 1, 30), '#ffe7cf', { to: P.dark, at: [0, hy - 0.62, 0], size: [hx, 0.55, hx] })); w.push(bake(cyl(0.2, 0.34, 1, 12), '#ffe7cf', { to: P.dark, at: [0, hy - 2.3, 0], size: [hx, 3.2, hx] })); }
    else { w.push(bake(box(hx * 1.95, 0.6, hz * 1.95, 0.2), P.body, { to: P.dark, at: [0, hy - 0.5, 0] })); w[0].dispose(); w[0] = bake(box(hx * 2, 0.28, hz * 2, 0.12), '#a6c46a', { at: [0, hy - 0.14, 0] }); }
    for (let i = 0; i < 3; i++) { const x = R(-0.8, 0.8) * hx, z = R(-0.8, 0.8) * hz, l = R(0.6, 2); w.push(bake(cyl(0.02, 0.02, 1, 4), P.dark, { at: [x, hy - 0.6 - l / 2, z], size: [1, l, 1] })); g.push(bake(ball(1), P.glow, { at: [x, hy - 0.65 - l, z], size: [0.12, 0.15, 0.12], k: 2.2 })); }
  } else if (kind === 2) {
    w.push(bake(round ? cyl(0.95, 0.9, 1, 28) : box(2, 1, 2, 0.08), P.body, { at: [0, hy - 0.52, 0], size: [hx * (round ? 1 : 0.95), 0.55, hz * (round ? 1 : 0.95)] })); under(R(1.8, 3), P.body, P.dark);
    if (r() < 0.45) banner(w, P, pick(P.accent), hx * 0.8, hy, -hz * 0.8, r);
  } else if (kind === 3) {
    w.push(bake(round ? cyl(0.96, 0.96, 1, 28) : box(2, 1, 2, 0.05), P.body, { to: P.dark, at: [0, hy - 0.55, 0], size: [hx * (round ? 1 : 0.96), 0.6, hz * (round ? 1 : 0.96)] }));
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) w.push(bake(ball(1), P.accent[2], { at: [x * hx * (round ? 0.6 : 0.82), hy, z * hz * (round ? 0.6 : 0.82)], size: [0.1, 0.05, 0.1] }));
    g.push(bake(box(0.5, 0.18, hz * 1.99, 0.04), P.glow, { at: [0, hy - 0.55, 0], k: 1.3 })); w.push(bake(cyl(0.16, 0.16, 1, 10), P.accent[1], { at: [hx * 0.4, hy - 2, 0], size: [1, 2.6, 1] }));
  } else {
    w.push(bake(cyl(0.96, 0.6, 1, 6), P.body, { to: P.dark, at: [0, hy - 0.6, 0], size: [hx * (round ? 1 : 1.1), 0.8, hz * (round ? 1 : 1.1)], flat: true }));
    for (let i = 0; i < 5; i++) { const x = R(-0.6, 0.6) * hx, z = R(-0.6, 0.6) * hz, l = R(0.8, 2.6); w.push(bake(cone(5), P.body, { to: P.accent[2], at: [x, hy - 0.8 - l / 2, z], size: [R(0.2, 0.5), l, R(0.2, 0.5)], rot: [Math.PI, r() * 3, 0], flat: true })); }
    if (r() < 0.5) g.push(bake(cone(5), pick(P.accent), { at: [hx * 0.82, hy + 0.25, hz * 0.7], size: [0.14, 0.6, 0.14], rot: [0, 0, -0.25], flat: true, k: 1.1 }));
  }
  return { w, g };
}
function coral(w, g, P, r, x, y, z, s) {
  const col = P.accent[Math.floor(r() * 4)];
  if (r() < 0.5) for (let i = 0; i < 5; i++) { const a = i * 1.3 + r(), t = 0.35 + r() * 0.3; w.push(bake(cyl(0.05, 0.09, 1, 6), col, { at: [x + Math.cos(a) * 0.16 * s, y + 0.35 * s, z + Math.sin(a) * 0.16 * s], size: [s, (0.6 + r() * 0.5) * s, s], rot: [Math.sin(a) * t, 0, -Math.cos(a) * t] })); g.push(bake(ball(1), col, { at: [x + Math.cos(a) * (0.16 + t * 0.4) * s, y + 0.68 * s, z + Math.sin(a) * (0.16 + t * 0.4) * s], size: [0.07 * s, 0.07 * s, 0.07 * s], k: 1.5 })); }
  else w.push(bake(ball(2), col, { at: [x, y + 0.1, z], size: [0.4 * s, 0.32 * s, 0.4 * s], to: P.accent[1] }));
}
function banner(w, P, col, x, y, z, r) {
  w.push(bake(cyl(0.05, 0.05, 1, 6), P.dark, { at: [x, y + 1.4, z], size: [1, 2.8, 1] }));
  const f = new THREE.PlaneGeometry(0.7, 1.7, 1, 6), p = f.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 2.6) * 0.12);
  f.computeVertexNormals(); w.push(bake(f, col, { at: [x + 0.4, y + 1.85, z] })); w.push(bake(f, col, { at: [x + 0.4, y + 1.85, z], rot: [0, Math.PI, 0] }));
}

// ---------- the spire ----------
export function spire(c, kind, r) {
  const P = PAL[kind], w = [], g = [], h = c.hy * 2, n = 56, rows = Math.ceil(h);
  const geo = new THREE.CylinderGeometry(1, 1, h, n, rows), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, z); if (l < 0.5) continue;
    const a = Math.atan2(z, x), t = (y + h / 2) / h; let q = c.r;
    if (kind === 0) q *= 0.94 - 0.055 * Math.abs(Math.sin(a * 11)) + (Math.abs(((y + 40) % 7) - 0.4) < 0.5 ? 0.06 : 0);
    else if (kind === 1) q *= 0.86 + 0.1 * Math.sin(a * 5 + y * 0.22) + 0.04 * Math.sin(a * 11 - y * 0.5) + 0.12 * Math.pow(1 - t, 6);
    else q *= 0.9 + ((y + 40) % 5 < 0.6 ? 0.08 : 0);
    p.setX(i, x / l * q); p.setZ(i, z / l * q);
  }
  geo.computeVertexNormals();
  w.push(bake(geo, kind === 3 ? P.body : P.cap, { to: kind === 1 ? P.dark : P.body, flat: kind === 3 }));
  if (kind === 1) w[0] = bake(geo, P.body, { to: P.dark });
  // broken ends, so it reads as a fragment of something bigger
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; w.push(bake(rock(1, 1 + i % 6), P.body, { to: P.dark, at: [Math.cos(a) * c.r * 0.55, s * (h / 2 + 0.4), Math.sin(a) * c.r * 0.55], size: [c.r * 0.42, 1.5 + r() * 3.5, c.r * 0.42], rot: [s > 0 ? Math.PI : 0, a, 0], flat: true })); }
  if (kind === 0) for (let i = 0; i < 26; i++) { const a = r() * TAU, y = (r() - 0.5) * h, q = []; coral(q, g, P, r, 0, 0, 0, 1 + r() * 1.4); for (const x of q) { x.rotateZ(-Math.PI / 2); x.rotateY(-a); x.translate(Math.cos(a) * c.r * 0.9, y, Math.sin(a) * c.r * 0.9); w.push(x); } }
  if (kind === 0) g.length = 0;
  if (kind === 1) {
    for (let k = 0; k < 4; k++) { const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = k * TAU / 4 + t * 4.2 + Math.sin(t * 9 + k) * 0.25; pts.push(new THREE.Vector3(Math.cos(a) * c.r * 0.99, (t - 0.5) * h, Math.sin(a) * c.r * 0.99)); } g.push(bake(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.07, 5), '#4df0c8', { k: 1.4 })); }
    for (let i = 0; i < 22; i++) { const a = r() * TAU, y = (r() - 0.5) * h * 0.95, s = 0.5 + r() * 0.9; w.push(bake(cyl(1, 0.5, 0.3, 16), P.accent[i % 4], { at: [Math.cos(a) * c.r, y, Math.sin(a) * c.r], size: [s, 0.8, s] })); g.push(bake(cyl(0.7, 0.5, 0.1, 12), P.glow, { at: [Math.cos(a) * c.r, y - 0.18, Math.sin(a) * c.r], size: [s, 1, s], k: 1.2 })); }
  }
  if (kind === 3) {
    for (let y = -h / 2 + 2.6; y < h / 2 - 1; y += 5) for (let i = 0; i < 10; i++) if (r() < 0.75) { const a = i / 10 * TAU; g.push(bake(box(0.75, 1.5, 0.1, 0.03), r() < 0.8 ? P.glow : P.accent[0], { at: [Math.cos(a) * c.r * 0.91, y, Math.sin(a) * c.r * 0.91], rot: [0, -a + Math.PI / 2, 0], k: 0.7 + r() * 0.9 })); }
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.3, y = -h * 0.28 + k * h * 0.17, at = q => [Math.cos(a) * q, y, Math.sin(a) * q], rot = [0, -a + Math.PI / 2, 0]; w.push(bake(cyl(1, 1, 1, 40), P.cap, { at: at(c.r * 0.95), size: [2.3, 0.7, 2.3], rot: [Math.PI / 2, 0, a - Math.PI / 2] })); g.push(bake(new THREE.CircleGeometry(2, 40), '#fff0cc', { at: at(c.r * 0.95 + 0.37), rot, k: 1.15 })); for (const [l, q] of [[1.5, 0.6], [1, 2.4]]) { const b = new THREE.BoxGeometry(0.12, l, 0.06); b.translate(0, l / 2, 0); b.rotateZ(q + k); w.push(bake(b, '#1b222c', { at: at(c.r * 0.95 + 0.42), rot })); } }
    for (let i = 0; i < 5; i++) { const a = i * 1.35; w.push(bake(cyl(0.24, 0.24, 1, 10), P.accent[1], { at: [Math.cos(a) * c.r, 0, Math.sin(a) * c.r], size: [1, h * 0.92, 1] })); }
  }
  return { w, g };
}

// ---------- scenery ----------
export const merge = list => (list.length ? mergeGeometries(list, false) : null);
export function scenery(b, seed) {
  const kind = b.kind, P = PAL[kind], r = rng(hash(`${seed}/scene/${b.idx}`)), R = (a, z) => a + (z - a) * r(), group = new THREE.Group();
  const w = [], g = [], sway = [], y0 = b.y0, H = (b.y1 ?? y0 + 46) - y0;
  const ring = (a, z) => { const t = r() * TAU, q = R(a, z); return [Math.cos(t) * q, Math.sin(t) * q, t, q]; };
  const add = (list, mat, cast) => { const m = merge(list); if (!m) return; const q = new THREE.Mesh(m, mat); q.castShadow = false; q.receiveShadow = false; group.add(q); return q; };

  if (kind === 0) {
    const fl = new THREE.CircleGeometry(170, 60, 0, TAU); // seabed
    const bed = new THREE.PlaneGeometry(340, 340, 70, 70); bed.rotateX(-Math.PI / 2); const p = bed.attributes.position; fl.dispose();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z); p.setY(i, -22 + Math.sin(x * 0.07) * 3 + Math.cos(z * 0.09 + x * 0.03) * 3 + Math.max(0, d - 60) * 0.12 + Math.sin(x * 0.4 + z * 0.3) * 0.5); }
    bed.computeVertexNormals(); w.push(bake(bed, '#7fc7ae', { to: '#174b58', at: [0, y0, 0] }));
    for (let i = 0; i < 26; i++) { const [x, z] = ring(26, 90), h = R(16, 58), q = R(1.5, 3.4), tilt = r() < 0.3 ? R(-0.4, 0.4) : R(-0.05, 0.05); w.push(bake(cyl(0.85, 1, 1, 18, 1), P.cap, { to: P.dark, at: [x, y0 - 22 + h / 2, z], size: [q, h, q], rot: [tilt, 0, tilt] })); if (Math.abs(tilt) < 0.1) w.push(bake(box(q * 2.9, 1.4, q * 2.9, 0.2), P.cap, { at: [x, y0 - 22 + h, z] })); }
    for (let i = 0; i < 6; i++) { const [x, z, t] = ring(38, 80), s = R(8, 17); w.push(bake(new THREE.TorusGeometry(1, 0.14, 8, 26, Math.PI), P.cap, { to: P.dark, at: [x, y0 - 20 + R(0, 6), z], size: [s, s * 1.4, s], rot: [0, t, R(-0.15, 0.15)] })); }
    for (let i = 0; i < 120; i++) { const [x, z, t] = ring(17, 70), h = R(12, 44), k = new THREE.PlaneGeometry(R(0.5, 1.3), h, 1, 12); k.translate(0, h / 2, 0); sway.push(bake(k, r() < 0.5 ? '#57d39a' : '#2fa58f', { to: '#0c4a55', rot: [0, t, 0], at: [x, 0, z] })); }
    for (let i = 0; i < 40; i++) { const [x, z] = ring(16, 60), s = R(0.4, 1.5), y = y0 + R(-8, H - 8), col = P.accent[i % 4]; g.push(bake(new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), col, { at: [x, y, z], size: [s, s * 0.8, s], k: 0.9 })); for (let k = 0; k < 4; k++) g.push(bake(cyl(0.02, 0.05, 1, 4), col, { at: [x + Math.cos(k * 1.57) * s * 0.4, y - s, z + Math.sin(k * 1.57) * s * 0.4], size: [s, s * 2.2, s], k: 0.6 })); }
    const beams = []; for (let i = 0; i < 16; i++) { const [x, z] = ring(8, 60), h = 90, q = new THREE.CylinderGeometry(R(1, 3), R(4, 8), h, 12, 1, true); beams.push(bake(q, '#8ffff0', { at: [x + 10, y0 + H - h / 2 + 6, z], rot: [0.18, 0, 0.22] })); }
    const bm = new THREE.Mesh(merge(beams), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 p,n,v;void main(){p=position;n=normalMatrix*normal;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}',
      fragmentShader: `uniform float uTime,uSea;varying vec3 p,n,v;void main(){if(p.y>uSea)discard;float f=pow(abs(dot(normalize(n),normalize(v))),2.5);float a=f*.085*smoothstep(${(y0 - 30).toFixed(1)},${(y0 + H).toFixed(1)},p.y)*(.7+.3*sin(uTime*.7+p.x*.3));gl_FragColor=vec4(vec3(.5,1.,.92)*a,1.);}` })); group.add(bm);
  }
  if (kind === 1) {
    for (let i = 0; i < 22; i++) { // giant trees standing in the ocean
      const [x, z, t, q] = ring(48, 190), h = R(34, 72), s = R(2.4, 5); w.push(bake(cyl(0.55, 1.25, 1, 12, 1), P.body, { to: P.dark, at: [x, y0 - 8 + h / 2, z], size: [s, h, s], flat: true }));
      for (let k = 0; k < 11; k++) { const a = k * 2.4 + t, d = Math.sqrt(k / 11) * 15, e = R(6, 10) * (1.15 - k / 30); w.push(bake(ball(2), ['#f29468', '#e0647a', '#f7b27a'][k % 3], { to: '#7a3a68', at: [x + Math.cos(a) * d, y0 - 8 + h + 5 - d * 0.42 + R(-1, 1.5), z + Math.sin(a) * d], size: [e, e * 0.52, e], rot: [0, k, 0], flat: true })); }
      if (q < 120) for (let k = 0; k < 5; k++) { const a = r() * TAU, d = R(5, 13), l = R(5, 20), yy = y0 - 8 + h - l; g.push(bake(ball(1), P.glow, { at: [x + Math.cos(a) * d, yy, z + Math.sin(a) * d], size: [0.55, 0.7, 0.55], k: 1.8 })); w.push(bake(cyl(0.03, 0.03, 1, 3), P.dark, { at: [x + Math.cos(a) * d, yy + l / 2, z + Math.sin(a) * d], size: [1, l, 1] })); }
    }
    for (let i = 0; i < 150; i++) { const [x, z] = ring(18, 46), y = y0 + R(2, H + 4); g.push(bake(ball(1), i % 5 ? P.glow : '#58f0d0', { at: [x, y, z], size: [0.16, 0.21, 0.16], k: 2.2 })); }
  }
  if (kind === 2) {
    for (let i = 0; i < 30; i++) { // floating islands with arches
      const [x, z, t, q] = ring(34, 200), y = y0 + R(-14, H + 10), s = R(3, 10) * (q > 100 ? 2 : 1); w.push(bake(rock(1, 1 + i % 6), P.body, { to: P.dark, at: [x, y - s * 0.9, z], size: [s, s * 1.8, s], rot: [0, t, 0], flat: true })); w.push(bake(cyl(1, 0.98, 1, 14), P.cap, { at: [x, y, z], size: [s * 1.02, s * 0.1, s * 1.02] }));
      const k = r(); if (k < 0.45) w.push(bake(new THREE.TorusGeometry(1, 0.17, 6, 20, Math.PI), P.cap, { to: P.body, at: [x, y, z], size: [s * 0.55, s * 0.85, s * 0.7], rot: [0, t, 0], flat: true }));
      else if (k < 0.75) for (let j = 0; j < 4; j++) { const a = j * 1.6, e = R(0.15, 0.3) * s; w.push(bake(cone(4), P.cap, { to: P.body, at: [x + Math.cos(a) * s * 0.45, y + e * 1.4, z + Math.sin(a) * s * 0.45], size: [e, e * 3, e], flat: true })); }
      else for (let j = 0; j < 3; j++) banner(w, P, P.accent[j % 4], x + j - 1, y, z, r);
    }
    const fall = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, H - 8, 40, 1, true), sandMat()); fall.position.y = y0 + H / 2 + 3; group.add(fall);
    for (let i = 0; i < 8; i++) w.push(bake(rock(1, 1 + i % 6), P.cap, { to: P.body, at: [Math.cos(i * 0.785) * 4.6, y0 + H - 3 - (i % 3), Math.sin(i * 0.785) * 4.6], size: [1.7, 4.4, 1.7], flat: true }));
  }
  if (kind === 3) {
    for (let i = 0; i < 9; i++) { const [x, z, t] = ring(44, 120), s = R(9, 26), y = y0 + R(-6, H), geo = gearGeo(), m = new THREE.Mesh(geo, farMat[3]); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.set(r() < 0.5 ? Math.PI / 2 : R(0.9, 1.4), 0, -t + Math.PI / 2, 'ZYX'); m.lookAt(0, y, 0); m.userData.spin = R(0.05, 0.16) * (i % 2 ? 1 : -1); group.add(m); }
    for (let i = 0; i < 20; i++) { const [x, z] = ring(40, 110), h = R(30, 90); w.push(bake(cyl(0.8, 1, 1, 12), P.body, { to: P.dark, at: [x, y0 + H - 20 - h / 2, z], size: [R(1.6, 4), h, R(1.6, 4)], flat: true })); for (let k = 0; k < 5; k++) g.push(bake(box(0.8, 1.3, 0.8, 0.1), P.glow, { at: [x * 0.965, y0 + H - 22 - k * R(4, 8), z * 0.965], k: 0.9 })); }
  }
  if (kind === 4) {
    for (let i = 0; i < 70; i++) { const [x, z] = ring(24, 170), y = y0 + R(-20, H + 20), s = R(0.8, 6); w.push(bake(new THREE.OctahedronGeometry(1, 0), i % 3 ? P.cap : P.accent[2], { to: P.dark, at: [x, y, z], size: [s * 0.5, s * 1.7, s * 0.5], rot: [R(-0.5, 0.5), r() * 3, R(-0.5, 0.5)], flat: true })); }
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, q = 5.4 + (i % 3) * 0.7, y = y0 + 6 + i / 40 * (H - 10); g.push(bake(new THREE.OctahedronGeometry(1, 0), P.accent[i % 3], { at: [Math.cos(a * 3) * q, y, Math.sin(a * 3) * q], size: [0.16, 0.5, 0.16], k: 1.4 })); }
  }
  add(w, farMat[kind]); add(g, glowMat);
  if (sway.length) { const m = add(sway, swayMat); m.position.y = y0 - 22; }
  return group;
}
const gearGeo = () => kit('gear', () => {
  const w = [bake(new THREE.TorusGeometry(0.8, 0.12, 6, 48), '#d3a04f', { size: [1, 1, 1.4] }), bake(cyl(0.2, 0.2, 0.36, 20), '#c98a3a', { rot: [Math.PI / 2, 0, 0] })];
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; w.push(bake(new THREE.BoxGeometry(0.1, 0.72, 0.14), '#59646f', { at: [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0], rot: [0, 0, a - Math.PI / 2] })); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; w.push(bake(new THREE.BoxGeometry(0.13, 0.13, 0.26), '#e2b566', { at: [Math.cos(a) * 0.96, Math.sin(a) * 0.96, 0], rot: [0, 0, a] })); }
  return merge(w);
});
const sandMat = () => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader: `uniform float uTime,uFog;varying vec2 u;varying vec3 w;${NOISE}${SKY}
void main(){float n=vn(vec3(u.x*46.,w.y*.22+uTime*2.6,1.))*.6+vn(vec3(u.x*110.,w.y*.5+uTime*4.4,4.))*.4;float e=smoothstep(0.,.22,u.y)*smoothstep(1.,.9,u.y);
vec3 c=mix(vec3(.72,.36,.13),vec3(1.,.74,.38),n);vec3 d=w-cameraPosition;float l=length(d);c=mix(c,skyCol(d/l),1.-exp(-pow(l*uFog,1.4)));gl_FragColor=vec4(c,(.2+.6*n)*e*smoothstep(4.,15.,l));}` });

// ---------- sky, sea, clouds, moon, tide ----------
export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: `uniform float uTime,uStars,uAur;varying vec3 d;${NOISE}${SKY}
void main(){vec3 n=normalize(d);vec3 c=skyCol(n);float s=max(dot(n,uSunDir),0.);
 c+=uSunCol*smoothstep(.99935,.99975,s)*5.*(1.-uStars);
 if(uStars>.01){vec3 q=n*210.;vec3 i=floor(q);float h=h31(i);vec3 o=vec3(h31(i+3.),h31(i+7.),h31(i+11.))-.5;float dd=length(fract(q)-.5-o*.55);
  float tw=.65+.35*sin(uTime*2.+h*60.);c+=smoothstep(.16,.0,dd)*step(.972,h)*tw*mix(vec3(.75,.85,1.5),vec3(1.5,1.2,.85),h31(i+5.))*uStars*2.4*smoothstep(-.25,.25,n.y);
  float mw=fbm(n*3.2+vec3(0.,1.,2.));float band=exp(-pow(dot(n,normalize(vec3(.5,.25,.82)))*3.2,2.));c+=band*mw*mw*vec3(.38,.34,.75)*uStars*.8;}
 if(uStars>.2){float sc=floor(uTime/3.7),sp=fract(uTime/3.7)*5.;if(sp<1.){vec3 sa=normalize(vec3(h31(vec3(sc,1.,2.))-.5,.2+.4*h31(vec3(sc,5.,3.)),h31(vec3(sc,9.,4.))-.5)),sb=normalize(cross(sa,vec3(h31(vec3(sc,2.,8.))-.5,.6,h31(vec3(sc,6.,1.))-.5)));
  vec3 hd=normalize(sa+sb*(sp*.8-.2));float al=dot(n-hd,sb),ac=length(n-hd-sb*al);c+=smoothstep(.0045,0.,ac)*smoothstep(-.2,0.,al)*step(al,.002)*sin(sp*3.1416)*1.5*vec3(.8,.9,1.2)*uStars;}}
 if(uAur>.01&&n.y>.02){vec2 p=n.xz/(n.y+.22);vec3 a=vec3(0.);for(int k=0;k<3;k++){float f=float(k);float x=p.x*(.9+f*.3)+p.y*.35+f*2.3;float w=vn(vec3(x*1.5,uTime*.05+f*9.,f))*2.6-1.3;float l=abs(p.y*.7-w+f*.75-.6);float st=.55+.45*vn(vec3(x*16.,uTime*.45,f*5.));
   a+=exp(-l*(3.4+f))*st*mix(vec3(.12,1.15,.62),vec3(.75,.28,1.2),clamp(l*1.5+f*.22,0.,1.));}c+=a*uAur*.62*smoothstep(.02,.3,n.y);}
 gl_FragColor=vec4(c,1.);}` }));
  m.renderOrder = -10; m.frustumCulled = false; return m;
}
export function makeSea() {
  const g = new THREE.PlaneGeometry(2400, 2400); g.rotateX(-Math.PI / 2);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uSpire: { value: 9 } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `uniform float uTime,uFog,uSpire;varying vec3 w;${NOISE}${SKY}
float hgt(vec2 p){return vn(vec3(p*.16,uTime*.22))*1.5+vn(vec3(p*.45+9.,uTime*.4))*.6+vn(vec3(p*1.3,uTime*.8))*.18;}
void main(){vec3 v=w-cameraPosition;float l=length(v);v/=l;float e=.12;float h=hgt(w.xz);float k=exp(-l*.012);
 vec3 n=normalize(vec3((h-hgt(w.xz+vec2(e,0.)))/e*.42*k,1.,(h-hgt(w.xz+vec2(0.,e)))/e*.42*k));vec3 c;
 if(cameraPosition.y>w.y){float f=.03+.97*pow(1.-max(dot(-v,n),0.),5.);vec3 deep=mix(vec3(.004,.045,.11),vec3(.01,.2,.24),smoothstep(.7,1.9,h));
  vec3 rf=reflect(v,n);rf.y=abs(rf.y);c=mix(deep,skyCol(rf),f);c+=uSunCol*pow(max(dot(rf,uSunDir),0.),380.)*5.;
  float r=length(w.xz);float foam=smoothstep(3.2,0.,r-uSpire-sin(atan(w.z,w.x)*7.+uTime)*.35)*smoothstep(.75,1.3,h+.35*sin(r*2.6-uTime*2.));c=mix(c,vec3(.85,.95,1.),foam*.75);c+=smoothstep(1.86,2.1,h)*.14;}
 else{float s=pow(1.-abs(vn(vec3(w.xz*.3,uTime*.5))*2.-1.),4.)+pow(1.-abs(vn(vec3(w.xz*.62+4.,uTime*.7))*2.-1.),5.)*.7;float up=smoothstep(.2,.9,v.y);c=mix(uHor*1.2,vec3(.42,1.05,.98),up)+s*vec3(.6,1.,.9)*(.25+up*.9);}
 float fg=1.-exp(-pow(l*uFog,1.4));gl_FragColor=vec4(mix(c,skyCol(v),fg),1.);}` }));
}
// Each cloud is a cluster of soft puffs with a flat base.
const puffs = () => kit('puffs', () => {
  const l = [[0, 0, 0, 0.62], [0.52, -0.06, 0.1, 0.46], [-0.55, -0.08, -0.06, 0.44], [0.2, -0.05, 0.42, 0.44], [-0.2, -0.06, -0.44, 0.43], [0.86, -0.16, -0.05, 0.29], [-0.88, -0.17, 0.12, 0.28], [0.18, 0.28, -0.1, 0.42]];
  const g = merge(l.map(([x, y, z, r]) => { const q = new THREE.IcosahedronGeometry(r, 3); q.translate(x, y, z); return q; })), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.2) p.setY(i, -0.2 + (p.getY(i) + 0.2) * 0.3); return g;
});
export function makeClouds(list, dark = 0) { // list of [x,y,z,sx,sy]
  const m = new THREE.InstancedMesh(puffs(), new THREE.ShaderMaterial({ uniforms: { ...U, uDark: { value: dark } }, transparent: true,
    vertexShader: `varying vec3 w,n;varying float h;uniform float uTime;${NOISE}
void main(){vec4 q=instanceMatrix*vec4(position,1.);vec3 o=normalize(mat3(instanceMatrix)*normal);float s=length(instanceMatrix[0].xyz);q.xyz+=o*(fbm(q.xyz*(2.4/s)+uTime*.04)-.45)*s*.16;h=position.y;w=q.xyz;n=normalize(o+vec3(0.,.1,0.));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform float uTime,uFog,uDark;varying vec3 w,n;varying float h;${NOISE}${SKY}
void main(){vec3 v=w-cameraPosition;float l=length(v);v/=l;vec3 N=normalize(n+(vec3(vn(w*.5),vn(w*.5+31.),vn(w*.5+67.))-.5)*.5);
 float lum=min(1.,dot(uSunCol,vec3(.34))*1.45+.1);vec3 hi=mix(vec3(1.),uSunCol*1.25,.6)*lum,lo=mix(uHor,uZen,.6)*.72+vec3(.1,.08,.12)*lum;
 float li=smoothstep(-.55,.8,dot(N,uSunDir)+h*.55);vec3 c=mix(lo,hi,li)*mix(1.,.3,uDark);float rim=pow(max(0.,1.-abs(dot(N,v))),2.5);c+=(uSunCol*pow(max(dot(v,uSunDir),0.),3.)*.8+lo*.1)*rim;c+=uFlash*vec3(.7,.85,1.2)*(.25+rim);
 float fg=1.-exp(-pow(l*uFog*.75,1.4));gl_FragColor=vec4(mix(c,skyCol(v),fg),smoothstep(3.,16.,l));}` }), list.length);
  const o = new THREE.Object3D(); list.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.scale.set(q[3], q[4] * 1.25, q[3] * 0.8); o.rotation.y = i * 1.7; o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.frustumCulled = false; return m;
}
export function makeMoon() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), new THREE.ShaderMaterial({ uniforms: { ...U, uUp: { value: 0 } }, transparent: true,
    vertexShader: 'varying vec3 o,n,w;void main(){o=position;n=normalize(mat3(modelMatrix)*normal);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `uniform float uTime,uUp;varying vec3 o,n,w;${NOISE}${SKY}
float cr(vec3 p){vec3 i=floor(p),f=fract(p);float d=9.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 g=vec3(x,y,z);vec3 q=g+vec3(h31(i+g),h31(i+g+9.),h31(i+g+17.))-f;d=min(d,length(q));}return smoothstep(.16,.42,d)-.35*smoothstep(.42,.5,d)+.35*smoothstep(.5,.62,d);}
void main(){vec3 p=normalize(o);float c=cr(p*3.1)*.5+cr(p*6.7+3.)*.3+cr(p*13.+5.)*.2;float ma=smoothstep(.42,.62,fbm(p*2.1+1.7));vec3 b=mix(vec3(.98,.95,.88),vec3(.58,.62,.75),ma*.75);
 vec3 v=normalize(w-cameraPosition);float li=.55+.6*max(dot(n,normalize(vec3(-.35,-.25,.7))),0.);float rim=pow(max(0.,1.-abs(dot(n,v))),2.6);vec3 q=b*(.42+.62*c)*li+rim*vec3(.55,.75,1.1)*.8;gl_FragColor=vec4(mix(skyCol(v),clamp(q*.86,0.,1.3),uUp),1.);}` }));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShaderMaterial({ uniforms: m.material.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float uUp;varying vec2 u;void main(){float r=length(u)*3.;float a=exp(-max(r-1.,0.)*2.3)*.26*smoothstep(3.,2.,r);gl_FragColor=vec4(vec3(.55,.72,1.)*a*uUp,1.);}' }));
  g.add(halo, m); g.userData = { mat: m.material, halo }; return g;
}
export function makeTide() {
  const g = new THREE.CircleGeometry(320, 64); g.rotateX(-Math.PI / 2);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, side: THREE.DoubleSide,
    vertexShader: `varying vec3 w;uniform float uTime;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform float uTime,uFog,uRage;varying vec3 w;${NOISE}${SKY}
void main(){vec3 v=w-cameraPosition;float l=length(v);v/=l;vec2 p=w.xz*.11;vec2 q=vec2(fbm(vec3(p,uTime*.12)),fbm(vec3(p+5.2,uTime*.1)));float n=fbm(vec3(p*1.6+q*2.6,uTime*.16));
 float vein=pow(1.-abs(n*2.-1.),9.);vec3 c=mix(vec3(.006,.002,.02),vec3(.055,.015,.13),n)+vein*mix(vec3(.55,.16,1.35),vec3(1.2,.3,.95),q.x)*.95;float f=pow(1.-abs(v.y),4.);c+=f*vec3(.16,.05,.34);
 c+=uRage*(vein*vec3(.42,.03,.12)+vec3(.3,.05,.18)*smoothstep(.9,1.,sin(length(w.xz)*.35-uTime*5.))*.5);float r=length(w.xz);float a=smoothstep(320.,120.,r)*.97;float fg=(1.-exp(-pow(l*uFog*.7,1.4)));gl_FragColor=vec4(mix(c,skyCol(v),fg),a);}` }));
}
export function makeWhale() {
  const rows = 30, seg = 18, pos = [], idx = [], L = 1;
  for (let i = 0; i <= rows; i++) { const t = i / rows, z = (0.5 - t) * 2 * L, r = 0.26 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.62) * 0.985 + 0.012)), 0.8) * (1 - t * 0.45); for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, y = Math.sin(a) * r * (Math.sin(a) < 0 ? 0.86 : 0.78); pos.push(Math.cos(a) * r, y - (t < 0.35 && Math.sin(a) < 0 ? 0.02 : 0), z); } }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setIndex(idx); body.computeVertexNormals();
  const w = [bake(body, '#35589c', { to: '#dff0ff' })], fin = new THREE.SphereGeometry(1, 14, 8);
  for (const s of [-1, 1]) { w.push(bake(fin, '#35589c', { at: [s * 0.33, -0.1, 0.3], size: [0.27, 0.022, 0.1], rot: [0, s * 0.55, s * -0.35] })); w.push(bake(fin, '#35589c', { at: [s * 0.15, 0.02, -1.02], size: [0.2, 0.02, 0.09], rot: [0, s * -0.45, 0] })); w.push(bake(fin, '#0b1530', { at: [s * 0.196, -0.03, 0.62], size: [0.02, 0.02, 0.03] })); }
  const m = new THREE.Mesh(merge(w), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), { fog: 0.8 }));
  const inner = m.material.onBeforeCompile; m.material.onBeforeCompile = s => { inner(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;float wz=.4-position.z;transformed.y+=sin(uTime*1.1-position.z*1.6)*.1*wz*wz*.8+(abs(position.x)>.27&&position.z>0.?sin(uTime*1.1+1.)*(abs(position.x)-.27)*.55:0.);'); };
  m.material.customProgramCacheKey = () => 'whale'; return m;
}
export { box, cyl, ball, rock, cone, kit };
