// Decors peints (procedurallement, au canvas) facon "background art" d'anime, un par sequence :
//   ville  : ville de nuit sous la pluie, neons, sol mouille qui reflete
//   temple : temple de montagne au crepuscule (torii, lanternes, escalier, montagnes dans la brume)
//   nuages : arene au-dessus d'une mer de nuages au couchant, rochers flottants
//   souvenir : prairie lumineuse (flash-back)
// Chaque lieu = ciel peint + 2-3 couches de parallaxe (cylindres) + sol + quelques volumes toon.
import * as THREE from 'three';
import { rng, clamp } from './util.js';
import { toonMaterial, hullMaterial } from './toon.js';

const toTex = (c, rep = false) => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
};
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function degrade(g, stops, y0, y1) { const d = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => d.addColorStop(o, c)); return d; }

// nuage "cel" : union de bulles, 3 tons + liseré
function nuage(g, R, x, y, w, h, cols, dir = 1) {
  const n = Math.round(6 + w / 30); const B = [];
  for (let i = 0; i < n; i++) { const u = i / (n - 1); B.push([x + (u - 0.5) * w * (0.9 + R() * 0.2), y - Math.sin(u * Math.PI) * h * (0.4 + R() * 0.5), h * (0.35 + R() * 0.45) * (0.6 + Math.sin(u * Math.PI) * 0.6)]); }
  const passe = (dx, dy, k, col) => { g.fillStyle = col; g.beginPath(); for (const [bx, by, br] of B) { g.moveTo(bx + dx + br * k, by + dy); g.arc(bx + dx, by + dy, br * k, 0, 7); } g.rect(x - w / 2, y - 2, w, h * 0.25); g.fill(); };
  passe(0, 0, 1.0, cols[0]); passe(dir * h * 0.08, -h * 0.06, 0.9, cols[1]); passe(dir * h * 0.2, h * 0.16, 0.8, cols[0]);
  passe(dir * h * 0.3, -h * 0.22, 0.5, cols[2]); passe(dir * h * 0.26, -h * 0.12, 0.5, cols[1]);
}
function pinceau(g, R, W, H, n, col, y0 = 0, y1 = 1) {
  g.strokeStyle = col; g.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = R() * W, y = H * (y0 + R() * (y1 - y0)), L = 40 + R() * 200; g.lineWidth = 2 + R() * 8; g.globalAlpha = 0.04 + R() * 0.07; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L * 0.5, y + (R() - 0.5) * 20, x + L, y + (R() - 0.5) * 10); g.stroke(); }
  g.globalAlpha = 1;
}
function rayons(g, R, sx, sy, W, H, n, col) {
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (R() - 0.5) * 2.0; g.fillStyle = col.replace('A', (0.035 + R() * 0.05).toFixed(3)); g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a - 0.03) * W * 0.6, sy + Math.sin(a - 0.03) * H * 0.5); g.lineTo(sx + Math.cos(a + 0.03) * W * 0.6, sy + Math.sin(a + 0.03) * H * 0.5); g.fill(); }
  g.globalCompositeOperation = 'source-over';
}
function soleil(g, W, H, su, sy, r, cols) {
  for (const off of [-W, 0, W]) { const rg = g.createRadialGradient(su + off, sy, 10, su + off, sy, W * 0.22); rg.addColorStop(0, cols[0]); rg.addColorStop(0.1, cols[1]); rg.addColorStop(1, cols[2]); g.fillStyle = rg; g.fillRect(0, 0, W, H); }
  g.fillStyle = cols[3]; g.beginPath(); g.arc(su, sy, r, 0, 7); g.fill();
}

// ------------------------------------------------------------------ CIELS (equirectangulaire, u=0.75 : direction -Z)
function cielNuit() {
  const W = 4096, H = 2048; const [c, g] = canvas(W, H); const R = rng(101);
  g.fillStyle = degrade(g, [[0, '#03040e'], [0.35, '#0a1030'], [0.46, '#1c2350'], [1, '#3a2a5a']], 0, H * 0.5); g.fillRect(0, 0, W, H * 0.5);
  g.fillStyle = '#120c22'; g.fillRect(0, H * 0.5, W, H * 0.5);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(220,230,255,${R() * 0.7})`; g.fillRect(R() * W, R() * H * 0.35, 2, 2); }
  const lx = W * 0.7, ly = H * 0.22; const rg = g.createRadialGradient(lx, ly, 10, lx, ly, 260); rg.addColorStop(0, 'rgba(200,220,255,0.5)'); rg.addColorStop(1, 'rgba(200,220,255,0)');
  g.fillStyle = rg; g.fillRect(lx - 260, ly - 260, 520, 520); g.fillStyle = '#e8eeff'; g.beginPath(); g.arc(lx, ly, 46, 0, 7); g.fill(); g.fillStyle = '#c8d0ee'; g.beginPath(); g.arc(lx + 14, ly - 8, 40, 0, 7); g.fill();
  for (let i = 0; i < 30; i++) nuage(g, R, R() * W, H * (0.12 + R() * 0.28), 300 + R() * 600, 50 + R() * 90, ['#0c1028', '#1a2048', '#4a5a9a'], 1);
  g.fillStyle = degrade(g, [[0, 'rgba(255,60,160,0)'], [1, 'rgba(255,80,170,0.35)']], H * 0.38, H * 0.5); g.fillRect(0, H * 0.38, W, H * 0.12);
  return toTex(c);
}
function cielCrepuscule() {
  const W = 4096, H = 2048; const [c, g] = canvas(W, H); const R = rng(202); const su = W * 0.75;
  g.fillStyle = degrade(g, [[0, '#1a1038'], [0.45, '#5a2a5a'], [0.75, '#d06a5a'], [0.92, '#ffb46a'], [1, '#ffe0a0']], 0, H * 0.5); g.fillRect(0, 0, W, H * 0.5);
  g.fillStyle = '#3a2440'; g.fillRect(0, H * 0.5, W, H * 0.5);
  soleil(g, W, H * 0.5, su, H * 0.47, 40, ['rgba(255,245,200,1)', 'rgba(255,200,120,0.8)', 'rgba(255,120,90,0)', '#fff8e0']);
  for (let i = 0; i < 34; i++) { const x = R() * W; const d = Math.abs(((x - su + W * 1.5) % W) - W / 2) / (W / 2); nuage(g, R, x, H * (0.1 + R() * 0.3), 300 + R() * 700, 60 + R() * 120, ['#3a2048', d < 0.5 ? '#a04a6a' : '#5a2a5a', d < 0.5 ? '#ffc080' : '#c06a7a'], x < su ? 1 : -1); }
  rayons(g, R, su, H * 0.47, W, H, 10, 'rgba(255,190,120,A)');
  return toTex(c);
}
function cielCouchant() {
  const W = 4096, H = 2048; const [c, g] = canvas(W, H); const R = rng(303); const su = W * 0.75;
  g.fillStyle = degrade(g, [[0, '#2a1a4a'], [0.4, '#7a3a6a'], [0.7, '#f08a5a'], [0.9, '#ffd080'], [1, '#fff0c0']], 0, H * 0.52); g.fillRect(0, 0, W, H * 0.52);
  g.fillStyle = '#f0b080'; g.fillRect(0, H * 0.52, W, H * 0.48);
  soleil(g, W, H, su, H * 0.5, 60, ['rgba(255,250,220,1)', 'rgba(255,210,140,0.85)', 'rgba(255,140,100,0)', '#fffbe8']);
  for (let i = 0; i < 40; i++) { const x = R() * W; const d = Math.abs(((x - su + W * 1.5) % W) - W / 2) / (W / 2); nuage(g, R, x, H * (0.08 + R() * 0.34), 300 + R() * 800, 50 + R() * 130, ['#5a3060', d < 0.5 ? '#d0707a' : '#8a4a7a', d < 0.5 ? '#ffe0a0' : '#f0a08a'], x < su ? 1 : -1); }
  rayons(g, R, su, H * 0.5, W, H, 14, 'rgba(255,210,140,A)');
  return toTex(c);
}
function cielJour() {
  const W = 2048, H = 1024; const [c, g] = canvas(W, H); const R = rng(404);
  g.fillStyle = degrade(g, [[0, '#6aa0e0'], [0.6, '#b8d8f0'], [1, '#fff4d8']], 0, H * 0.5); g.fillRect(0, 0, W, H * 0.5); g.fillStyle = '#d8e8c0'; g.fillRect(0, H * 0.5, W, H * 0.5);
  for (let i = 0; i < 26; i++) nuage(g, R, R() * W, H * (0.15 + R() * 0.25), 150 + R() * 400, 40 + R() * 70, ['#c8d8f0', '#eef4ff', '#ffffff'], 1);
  return toTex(c);
}

// ------------------------------------------------------------------ COUCHES DE PARALLAXE
function villeNeon(seed, W, H, hMin, hMax, coul) {
  const [c, g] = canvas(W, H); const R = rng(seed); let x = 0;
  const NEONS = ['#ff3aa0', '#3af0ff', '#ffd23a', '#a05aff', '#3aff8a'];
  while (x < W) {
    const w = 50 + R() * 160, h = H * (hMin + R() * (hMax - hMin)), top = H - h;
    g.fillStyle = coul[0]; g.fillRect(x, top, w, h);
    if (R() < 0.3) g.fillRect(x + w * 0.4, top - 30 - R() * 40, 4, 40 + R() * 30);
    g.fillStyle = coul[1]; g.fillRect(x + w - 4, top, 4, h);
    for (let wy = top + 14; wy < H - 8; wy += 16) for (let wx = x + 6; wx < x + w - 8; wx += 12) {
      const r = R(); if (r < 0.22) { g.fillStyle = r < 0.05 ? 'rgba(255,220,160,0.9)' : coul[2]; g.fillRect(wx, wy, 6, 8); }
    }
    if (R() < 0.55) { // enseignes au neon (formes abstraites, aucun texte)
      const col = NEONS[Math.floor(R() * NEONS.length)]; const nx = x + w * 0.2, ny = top + 20 + R() * h * 0.4, nw = w * 0.5, nh = 16 + R() * 40;
      g.shadowColor = col; g.shadowBlur = 18; g.strokeStyle = col; g.lineWidth = 4; g.strokeRect(nx, ny, nw, nh);
      g.fillStyle = col; for (let k = 0; k < 3; k++) g.fillRect(nx + 6 + k * nw / 3.4, ny + nh * 0.35, nw / 5, nh * 0.3); g.shadowBlur = 0;
    }
    x += w * (0.8 + R() * 0.4);
  }
  g.fillStyle = degrade(g, [[0, 'rgba(30,20,70,0)'], [1, coul[3]]], H * 0.5, H); g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
  return toTex(c);
}
function montagnes(seed, W, H, coul, brume, arbres = false) {
  const [c, g] = canvas(W, H); const R = rng(seed);
  g.fillStyle = coul; g.beginPath(); g.moveTo(0, H);
  let y = H * 0.5; for (let x = 0; x <= W; x += 16) { y += (R() - 0.5) * 40; y = clamp(y, H * 0.15, H * 0.8); g.lineTo(x, y - Math.sin(x / W * 14 + seed) * H * 0.12); }
  g.lineTo(W, H); g.closePath(); g.fill();
  if (arbres) { for (let i = 0; i < 260; i++) { const x = R() * W, h = 20 + R() * 50, yy = H * (0.55 + R() * 0.3); g.beginPath(); g.moveTo(x, yy - h); g.lineTo(x - h * 0.25, yy); g.lineTo(x + h * 0.25, yy); g.fill(); } }
  g.fillStyle = degrade(g, [[0, 'rgba(0,0,0,0)'], [1, brume]], H * 0.35, H); g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, W, H);
  pinceau(g, R, W, H, 300, 'rgba(255,255,255,1)', 0.3, 1); g.globalCompositeOperation = 'source-over';
  return toTex(c);
}
function merNuages(seed, W, H, cols, fond = null) {
  const [c, g] = canvas(W, H); const R = rng(seed);
  if (fond) { g.fillStyle = fond; g.fillRect(0, 0, W, H); }
  for (let r = 0; r < 4; r++) for (let i = 0; i < 60; i++) nuage(g, R, R() * W, H * (0.3 + r * 0.2 + R() * 0.1), 200 + R() * 400, 50 + R() * 60, cols[r % cols.length], 1);
  return toTex(c);
}
function bambous(seed, W, H, coul) {
  const [c, g] = canvas(W, H); const R = rng(seed);
  g.fillStyle = coul;
  for (let i = 0; i < 120; i++) { const x = R() * W, w = 6 + R() * 12; g.fillRect(x, 0, w, H); for (let y = R() * 80; y < H; y += 60 + R() * 40) g.fillRect(x - 2, y, w + 4, 4); }
  for (let i = 0; i < 500; i++) { g.beginPath(); g.ellipse(R() * W, R() * H * 0.6, 18, 4, R() * 3, 0, 7); g.fill(); }
  return toTex(c);
}

// ------------------------------------------------------------------ SOLS
function solAsphalte() {
  const S = 2048; const [c, g] = canvas(S, S); const R = rng(5);
  g.fillStyle = '#2a2836'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${R() * 0.06})`; g.fillRect(R() * S, R() * S, 3 + R() * 6, 3 + R() * 6); }
  g.strokeStyle = 'rgba(230,220,200,0.35)'; g.lineWidth = 18; g.setLineDash([120, 90]); g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.stroke(); g.setLineDash([]);
  for (let k = 0; k < 18; k++) { const x = R() * S, y = R() * S, w = 80 + R() * 200; g.fillStyle = 'rgba(70,80,140,0.35)'; g.beginPath(); g.ellipse(x, y, w, w * 0.4, R(), 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(8,6,12,0.7)'; for (let k = 0; k < 30; k++) { let x = R() * S, y = R() * S, a = R() * 6; g.lineWidth = 1 + R() * 2; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 6; s++) { a += (R() - 0.5); x += Math.cos(a) * 30; y += Math.sin(a) * 30; g.lineTo(x, y); } g.stroke(); }
  return toTex(c, true);
}
function solDalles(base, mousse = false) {
  const S = 2048; const [c, g] = canvas(S, S); const R = rng(9);
  g.fillStyle = '#5a4e52'; g.fillRect(0, 0, S, S); const n = 8, cs = S / n;
  for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) {
    const v = 0.85 + R() * 0.25; g.fillStyle = `rgb(${base.map((b) => Math.round(b * v)).join(',')})`;
    const x = i * cs + 5 + (j % 2) * cs / 2, y = j * cs + 5, ww = cs - 10;
    g.fillRect(x, y, ww, ww); g.fillStyle = 'rgba(40,25,50,0.18)'; g.fillRect(x, y + ww * 0.8, ww, ww * 0.2);
    if (mousse && R() < 0.4) { g.fillStyle = 'rgba(80,110,60,0.35)'; g.beginPath(); g.ellipse(x + R() * ww, y + R() * ww, 30 + R() * 50, 15 + R() * 20, R(), 0, 7); g.fill(); }
  }
  pinceau(g, R, S, S, 400, 'rgba(255,240,230,1)');
  return toTex(c, true);
}
function solPrairie() {
  const S = 1024; const [c, g] = canvas(S, S); const R = rng(12);
  g.fillStyle = '#8ab060'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 3000; i++) { g.strokeStyle = R() < 0.5 ? 'rgba(60,100,40,0.5)' : 'rgba(200,230,140,0.5)'; g.lineWidth = 2; const x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 6, y - 10 - R() * 10); g.stroke(); }
  for (let i = 0; i < 160; i++) { g.fillStyle = ['#fff4f8', '#ffd0e0', '#fff0a0'][i % 3]; g.beginPath(); g.arc(R() * S, R() * S, 3 + R() * 3, 0, 7); g.fill(); }
  return toTex(c, true);
}

const solVert = `varying vec3 vW; varying vec3 vV;
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = mv.xyz; gl_Position = projectionMatrix * mv; }`;
const solFrag = `uniform sampler2D map; uniform float uRep; uniform vec3 uKeyCol; uniform vec3 uShade; uniform float uLit; uniform vec3 uHaze; uniform float uHazeNear; uniform float uHazeFar;
uniform float uSepia; uniform vec3 uGlowPos; uniform vec3 uGlowCol; uniform float uGlowR; uniform float uWet; uniform float uTime; uniform vec3 uTint;
varying vec3 vW; varying vec3 vV;
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  vec3 t = texture2D(map, vW.xz / uRep).rgb;
  vec3 col = t * mix(uShade, uKeyCol, uLit);
  if (uWet > 0.0) {   // sol mouille : reflets verticaux des neons qui ondulent
    float band = floor(vW.x * 1.3 + 0.5);
    float hue = h21(vec2(band, 3.0));
    vec3 neon = hue < 0.33 ? vec3(1.0, 0.25, 0.65) : hue < 0.66 ? vec3(0.2, 0.9, 1.0) : vec3(0.7, 0.4, 1.0);
    float strip = smoothstep(0.35, 0.0, abs(fract(vW.x * 1.3 + 0.5) - 0.5)) * step(0.45, h21(vec2(band, 7.0)));
    float ripple = 0.6 + 0.4 * sin(vW.z * 9.0 + uTime * 6.0 + band);
    col += neon * strip * ripple * uWet * 0.3;
  }
  float gl = 1.0 - smoothstep(0.0, uGlowR, length(vW - uGlowPos));
  col += uGlowCol * gl * gl;
  col = mix(col, uHaze, smoothstep(uHazeNear, uHazeFar, length(vV)) * 0.9);
  col *= uTint;
  if (uSepia > 0.0) { float l = dot(col, vec3(0.299,0.587,0.114)); col = mix(col, vec3(l*1.08, l*0.92, l*0.72), uSepia); }
  gl_FragColor = vec4(col, 1.0);
}`;

export function rocherGeo(seed, detail = 1, r = 1) {
  const R = rng(seed);
  let geo = new THREE.IcosahedronGeometry(r, detail); geo = geo.toNonIndexed();
  const p = geo.attributes.position; const v = new THREE.Vector3(); const cache = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!cache.has(key)) cache.set(key, 0.75 + R() * 0.45); v.multiplyScalar(cache.get(key)); v.y *= 0.72; p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals(); return geo;
}

const LIEUX = {
  ville:    { haze: [0.12, 0.1, 0.24], near: 12, far: 55, key: [0.78, 0.82, 1.05], shade: [0.38, 0.36, 0.58], wet: 1, rep: 7, bg: 0x070818 },
  temple:   { haze: [0.62, 0.42, 0.52], near: 16, far: 70, key: [1.05, 0.9, 0.8], shade: [0.5, 0.42, 0.62], wet: 0, rep: 6, bg: 0x3a2440 },
  nuages:   { haze: [0.98, 0.72, 0.6], near: 18, far: 80, key: [1.1, 0.95, 0.82], shade: [0.55, 0.45, 0.65], wet: 0, rep: 6, bg: 0xf0b080 },
  souvenir: { haze: [0.95, 0.95, 0.85], near: 12, far: 50, key: [1.1, 1.05, 0.95], shade: [0.7, 0.68, 0.72], wet: 0, rep: 5, bg: 0xd8e8c0 },
};

export class Decor {
  constructor(scene) { this.scene = scene; this.groupe = new THREE.Group(); scene.add(this.groupe); this.toon = []; this.lieux = {}; this.courant = null; this.basiques = []; }
  init() {
    const G = this.groupe;
    this.ciel = new THREE.Mesh(new THREE.SphereGeometry(300, 64, 32), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }));
    this.ciel.renderOrder = -10; G.add(this.ciel);
    this.cielTex = { ville: cielNuit(), temple: cielCrepuscule(), nuages: cielCouchant(), souvenir: cielJour() };
    const couche = (rayon, haut, y0, tex, ordre) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon, haut, 96, 1, true),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, transparent: true, depthWrite: false, alphaTest: 0.02 }));
      m.position.y = y0 + haut / 2; m.renderOrder = ordre; this.basiques.push(m.material); return m;
    };
    const mk = (nom) => { const g = new THREE.Group(); g.visible = false; G.add(g); this.lieux[nom] = g; return g; };
    const boite = (grp, mat, x, y, z, w, h, d, ry = 0) => { const geo = new THREE.BoxGeometry(w, h, d); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.layers.enable(1); m.add(new THREE.Mesh(geo, hullMaterial(null, 0, 2.6))); grp.add(m); return m; };
    const tmat = (c, sh = 0.1) => { const m = toonMaterial({ color: c }); m.uniforms.uShift.value = sh; this.toon.push(m); return m; };
    const lum = (grp, col, x, y, z, w, h, d) => { const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...col) }); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); grp.add(m); return m; };
    // --- ville de nuit
    const V = mk('ville');
    V.add(couche(200, 90, -6, villeNeon(31, 4096, 768, 0.3, 0.95, ['#161638', '#3a3a7a', '#2a2a5a', 'rgba(60,40,110,0.95)']), -8));
    V.add(couche(120, 50, -4, villeNeon(37, 4096, 512, 0.25, 0.9, ['#0e0e26', '#5a3a8a', '#1c1c3a', 'rgba(40,24,80,0.9)']), -7));
    V.add(couche(70, 26, -3, villeNeon(41, 4096, 384, 0.2, 0.8, ['#08081a', '#ff3aa0', '#10101e', 'rgba(20,12,40,0.8)']), -6));
    const bmat = tmat(0x34305a); const R = rng(55);
    for (const [x, z, w, h, d] of [[-10, -6, 5, 14, 4], [10, -7, 6, 18, 4], [-15, 3, 4, 10, 6], [15, 2, 4, 12, 6], [0, -15, 8, 22, 4], [-7, -17, 5, 16, 4], [8, -19, 6, 20, 4], [-12, 12, 6, 15, 5], [12, 12, 6, 13, 5]]) {
      boite(V, bmat, x, h / 2, z, w, h, d);
      const col = [[2.2, 0.5, 1.4], [0.5, 2.0, 2.2], [2.2, 1.8, 0.5], [1.4, 0.8, 2.4]][Math.floor(R() * 4)];
      const face = z > 0 ? -1 : 1;
      lum(V, col, x, 3 + R() * (h - 6), z + face * (d / 2 + 0.03), w * 0.5, 0.8 + R(), 0.05);
      lum(V, col.map((v) => v * 0.8), x - w * 0.3, 2 + R() * 4, z + face * (d / 2 + 0.03), 0.3, 2.5, 0.05);
    }
    this.mur = boite(V, tmat(0x403a66), 2.6, 2.5, -4.4, 3.6, 5, 0.6);      // mur ou s'ecrase une sbire
    boite(V, bmat, -0.6, 3, -7.6, 6, 6, 2.6);                              // immeuble bas : toit (y=6) ou se tient Malvera
    lum(V, [2.2, 0.4, 1.2], -2.2, 4.2, -6.28, 1.4, 0.5, 0.05); lum(V, [0.4, 1.8, 2.2], 1.2, 2.6, -6.28, 0.35, 2.2, 0.05);
    // --- temple de montagne
    const T = mk('temple');
    T.add(couche(220, 110, -20, montagnes(61, 4096, 768, '#6a4a78', 'rgba(230,160,170,0.95)'), -8));
    T.add(couche(140, 60, -10, montagnes(67, 4096, 512, '#3e2a50', 'rgba(200,130,150,0.9)', true), -7));
    T.add(couche(80, 30, -2, bambous(71, 4096, 512, '#2a1e3a'), -6));
    const rouge = tmat(0xc8202a, 0.05), noir = tmat(0x18121e), pierre = tmat(0x8a7a84);
    const torii = (x, z, s = 1) => {
      const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s); T.add(t);
      for (const sx of [-2.2, 2.2]) { const geo = new THREE.CylinderGeometry(0.22, 0.26, 5.2, 16); const m = new THREE.Mesh(geo, rouge); m.position.set(sx, 2.6, 0); m.layers.enable(1); m.add(new THREE.Mesh(geo, hullMaterial(null, 0, 2.6))); t.add(m); }
      boite(t, noir, 0, 5.35, 0, 6.4, 0.32, 0.5); boite(t, rouge, 0, 4.4, 0, 5.4, 0.26, 0.36); boite(t, rouge, 0, 4.85, 0, 0.3, 0.7, 0.3);
      return t;
    };
    this.torii = torii(0, -6); torii(0, -24, 1.3);
    for (let i = 0; i < 10; i++) boite(T, pierre, 0, 0.18 + i * 0.36, -9 - i * 0.8, 6, 0.36, 0.8);
    for (const [x, z] of [[-4.5, -3], [4.5, -3], [-4.5, 3.5], [4.5, 3.5], [-3.6, -11], [3.6, -11]]) {
      boite(T, pierre, x, 0.6, z, 0.4, 1.2, 0.4); boite(T, pierre, x, 1.3, z, 0.8, 0.2, 0.8);
      lum(T, [1.8, 1.2, 0.5], x, 1.62, z, 0.5, 0.45, 0.5); boite(T, pierre, x, 1.95, z, 0.9, 0.18, 0.9);
    }
    boite(T, noir, 0, 7.4, -19, 10, 0.5, 6); boite(T, rouge, 0, 5.4, -19, 7.5, 3.6, 4.5);
    this.pilier = boite(T, rouge, 6.5, 2.6, -1.0, 0.6, 5.2, 0.6);      // pilier ou Kael s'ecrase
    // --- arene au-dessus des nuages
    const N = mk('nuages');
    N.add(couche(210, 70, -30, merNuages(81, 4096, 512, [['#c87a8a', '#f0a8a0', '#fff0d0'], ['#b06a8a', '#e8909a', '#ffe0c0']]), -8));
    N.add(couche(130, 30, -14, merNuages(87, 4096, 384, [['#d88a8a', '#f8b8a8', '#fff4e0']]), -7));
    const plateau = new THREE.Mesh(new THREE.CylinderGeometry(12, 7, 6, 28), pierre); plateau.position.y = -3.02; plateau.layers.enable(1);
    plateau.add(new THREE.Mesh(plateau.geometry, hullMaterial(null, 0, 3))); N.add(plateau);
    this.flottants = [];
    const rm = tmat(0x8a6a7a); const R2 = rng(88);
    for (let i = 0; i < 16; i++) {
      const a = R2() * Math.PI * 2, r = 15 + R2() * 22, s = 0.6 + R2() * 2.4; const geo = rocherGeo(Math.floor(R2() * 999), 1, s);
      const m = new THREE.Mesh(geo, rm); m.position.set(Math.cos(a) * r, -1 + R2() * 14, Math.sin(a) * r); m.userData.y0 = m.position.y; m.userData.ph = R2() * 6; m.layers.enable(1);
      m.add(new THREE.Mesh(geo, hullMaterial(null, 0, 3))); N.add(m); this.flottants.push(m);
    }
    const nt = merNuages(91, 2048, 2048, [['#e0a0a8', '#ffd0c0', '#fff8f0']], '#e8a8a8'); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(5, 5);
    const nappe = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshBasicMaterial({ map: nt })); this.basiques.push(nappe.material);
    nappe.rotation.x = -Math.PI / 2; nappe.position.y = -10; N.add(nappe);
    // --- prairie du souvenir
    const S = mk('souvenir');
    S.add(couche(150, 40, -6, montagnes(95, 4096, 512, '#8aa8c8', 'rgba(255,250,235,0.9)', true), -7));
    // sol commun (shader), texture changee par lieu
    this.solTex = { ville: solAsphalte(), temple: solDalles([132, 116, 112], true), nuages: solDalles([150, 128, 124]), souvenir: solPrairie() };
    this.solMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.solTex.ville }, uRep: { value: 7 }, uKeyCol: { value: new THREE.Color(1, 0.92, 0.86) }, uShade: { value: new THREE.Color(0.5, 0.45, 0.66) },
        uLit: { value: 0.85 }, uHaze: { value: new THREE.Color(0.62, 0.34, 0.45) }, uHazeNear: { value: 18 }, uHazeFar: { value: 70 }, uSepia: { value: 0 },
        uGlowPos: { value: new THREE.Vector3(0, -100, 0) }, uGlowCol: { value: new THREE.Color(0, 0, 0) }, uGlowR: { value: 4 }, uWet: { value: 0 }, uTime: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: solVert, fragmentShader: solFrag,
    });
    this.sol = new THREE.Mesh(new THREE.CircleGeometry(80, 64), this.solMat);
    this.sol.rotation.x = -Math.PI / 2; this.sol.layers.enable(1); G.add(this.sol);
    this.basiques.push(this.ciel.material);
    this.lieu('ville');
    return this;
  }
  lieu(nom) {
    if (this.courant === nom) return; this.courant = nom; const L = LIEUX[nom];
    for (const k in this.lieux) this.lieux[k].visible = k === nom;
    this.ciel.material.map = this.cielTex[nom]; this.ciel.material.needsUpdate = true;
    const u = this.solMat.uniforms; u.map.value = this.solTex[nom]; u.uRep.value = L.rep; u.uHaze.value.setRGB(...L.haze); u.uHazeNear.value = L.near; u.uHazeFar.value = L.far;
    u.uKeyCol.value.setRGB(...L.key); u.uShade.value.setRGB(...L.shade); u.uWet.value = L.wet;
    this.sol.scale.setScalar(nom === 'nuages' ? 0.15 : 1);
    this.bg = L.bg;
  }
  // teinte globale du decor (menace : rouge/noir ; 1,1,1 = normal)
  teinte(r, g, b) { for (const m of this.basiques) m.color.setRGB(r, g, b); this.solMat.uniforms.uTint.value.setRGB(r, g, b); }
  maj(t, camera) {
    this.ciel.position.copy(camera.position);
    this.solMat.uniforms.uTime.value = t;
    for (const m of this.flottants) m.position.y = m.userData.y0 + Math.sin(t * 0.8 + m.userData.ph) * 0.4;
  }
  sepia(k) { this.solMat.uniforms.uSepia.value = k; }
}
