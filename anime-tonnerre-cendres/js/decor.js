// Decors peints a la main (procedurallement, au canvas) : ciel d'orage au coucher du soleil,
// nuages qui defilent, ville en ruine en couches (parallaxe), plateau de pierre, rochers.
import * as THREE from 'three';
import { rng } from './util.js';
import { toonMaterial, hullMaterial } from './toon.js';

export const SOLEIL_U = 0.75;      // position du soleil sur la texture du ciel (u=0.75 : direction -Z)
const toCanvasTex = (c, rep = false) => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
};
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

// --- nuage "cel" : union de bulles, 3 tons (ombre, milieu, bord eclaire) + trait sombre ---
function nuage(g, R, x, y, w, h, cols, eclaireDroite = 0) {
  const n = Math.round(6 + w / 30);
  const bulles = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const bx = x + (u - 0.5) * w * (0.9 + R() * 0.2);
    const by = y - Math.sin(u * Math.PI) * h * (0.4 + R() * 0.5);
    const br = h * (0.35 + R() * 0.45) * (0.6 + Math.sin(u * Math.PI) * 0.6);
    bulles.push([bx, by, br]);
  }
  const passe = (dx, dy, k, col) => {
    g.fillStyle = col; g.beginPath();
    for (const [bx, by, br] of bulles) { g.moveTo(bx + dx + br * k, by + dy); g.arc(bx + dx, by + dy, br * k, 0, Math.PI * 2); }
    g.rect(x - w / 2, y - 2, w, h * 0.25); g.fill();
  };
  passe(0, 3, 1.04, cols[3]);             // trait
  passe(0, 0, 1.0, cols[0]);              // ombre
  passe(eclaireDroite * h * 0.08, -h * 0.06, 0.9, cols[1]);  // milieu
  passe(eclaireDroite * h * 0.2, h * 0.16, 0.8, cols[0]);    // ventre sombre
  passe(eclaireDroite * h * 0.3, -h * 0.22, 0.5, cols[2]);   // bord eclaire (liseré)
  passe(eclaireDroite * h * 0.26, -h * 0.12, 0.5, cols[1]);
}

function peindreCiel() {
  const W = 4096, H = 2048; const [c, g] = canvas(W, H); const R = rng(11);
  const su = SOLEIL_U * W; // colonne du soleil (u = azimut)
  // degrade vertical
  const grd = g.createLinearGradient(0, 0, 0, H * 0.5);
  grd.addColorStop(0, '#0c0820'); grd.addColorStop(0.5, '#24163e'); grd.addColorStop(0.78, '#5a2458'); grd.addColorStop(0.92, '#b04458'); grd.addColorStop(1, '#f08a5a');
  g.fillStyle = grd; g.fillRect(0, 0, W, H * 0.5);
  g.fillStyle = '#2a1830'; g.fillRect(0, H * 0.5, W, H * 0.5);
  // halo du soleil (repete aux bords)
  for (const off of [-W, 0, W]) {
    const rg = g.createRadialGradient(su + off, H * 0.485, 10, su + off, H * 0.485, W * 0.22);
    rg.addColorStop(0, 'rgba(255,240,190,1)'); rg.addColorStop(0.06, 'rgba(255,200,120,0.95)'); rg.addColorStop(0.3, 'rgba(255,120,80,0.45)'); rg.addColorStop(1, 'rgba(255,90,80,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H * 0.5);
  }
  // disque solaire (aplat net)
  g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(su, H * 0.485, 34, 0, Math.PI * 2); g.fill();
  // bandes de nuages lointains, fines, eclairees par en dessous
  for (let i = 0; i < 90; i++) {
    const y = H * (0.3 + R() * 0.18), x = R() * W, w = 200 + R() * 700, h = 6 + R() * 16;
    const pres = Math.max(0, 1 - Math.abs(((x - su + W * 1.5) % W) - W / 2) / (W * 0.3));
    g.fillStyle = `rgba(${Math.round(60 + 190 * pres)},${Math.round(30 + 110 * pres)},${Math.round(70 + 40 * pres)},0.85)`;
    g.beginPath(); g.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgba(255,${Math.round(170 + 60 * pres)},140,${0.15 + 0.6 * pres})`; g.fillRect(x - w * 0.35, y + h * 0.15, w * 0.7, 2);
  }
  // grosses masses d'orage hautes (fixes)
  for (let i = 0; i < 26; i++) {
    const x = R() * W, y = H * (0.08 + R() * 0.22), w = 300 + R() * 700, h = 90 + R() * 160;
    const d = Math.abs(((x - su + W * 1.5) % W) - W / 2) / (W / 2);
    const lit = Math.max(0, 1 - d * 1.6);
    nuage(g, R, x, y, w, h, ['#1c1230', lit > 0.2 ? '#4a2448' : '#2a1a40', lit > 0.2 ? '#c8605a' : '#3e2a58', '#0c0818'], x < su ? 1 : -1);
  }
  // rayons de lumiere qui percent
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (R() - 0.5) * 1.4; const L = H * 0.5;
    g.fillStyle = `rgba(255,170,110,${0.05 + R() * 0.06})`; g.beginPath();
    g.moveTo(su, H * 0.485); g.lineTo(su + Math.cos(a - 0.04) * L * 2, H * 0.485 + Math.sin(a - 0.04) * L); g.lineTo(su + Math.cos(a + 0.04) * L * 2, H * 0.485 + Math.sin(a + 0.04) * L); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  return toCanvasTex(c);
}

function peindreNuages() {
  const W = 4096, H = 1024; const [c, g] = canvas(W, H); const R = rng(23);
  const su = SOLEIL_U * W;
  // plafond d'orage : masses sombres en haut, trouees vers l'horizon (le couchant reste visible)
  for (let i = 0; i < 70; i++) {
    const y = H * (0.04 + Math.pow(R(), 1.6) * 0.5), x = R() * W, w = 300 + R() * 700, h = 60 + R() * 130 * (1 - y / H);
    const d = Math.abs(((x - su + W * 1.5) % W) - W / 2) / (W / 2); const lit = Math.max(0, 1 - d * 1.5);
    for (const off of [-W, 0, W]) nuage(g, R, x + off, y, w, h,
      ['#170e24', lit > 0.25 ? '#2e1a3e' : '#211634', lit > 0.25 ? '#f08a5e' : '#5a3a72', '#0a0612'], x < su ? 1 : -1);
  }
  return toCanvasTex(c);
}

function peindreVille(seed, W, H, coul, hMin, hMax, fenetres, fumee) {
  const [c, g] = canvas(W, H); const R = rng(seed);
  let x = 0;
  const bats = [];
  while (x < W) {
    const w = 40 + R() * 140, h = H * (hMin + R() * (hMax - hMin));
    bats.push([x, w, h]); x += w * (0.7 + R() * 0.5);
  }
  // fumees derriere
  if (fumee) for (let i = 0; i < 14; i++) {
    const fx = R() * W, fy = H * (0.2 + R() * 0.4);
    for (let k = 0; k < 14; k++) {
      g.fillStyle = `rgba(70,50,80,${0.12 + 0.05 * R()})`;
      g.beginPath(); g.ellipse(fx + k * 18 + R() * 20, fy - k * 26, 40 + k * 9, 30 + k * 7, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(255,120,60,0.35)'; g.beginPath(); g.ellipse(fx, fy + 10, 30, 12, 0, 0, Math.PI * 2); g.fill();
  }
  for (const [bx, w, h] of bats) {
    const top = H - h;
    g.fillStyle = coul[0];
    g.beginPath(); g.moveTo(bx, H);
    g.lineTo(bx, top + R() * 20);
    // sommet casse en dents de scie
    const n = 3 + Math.floor(R() * 5);
    for (let i = 1; i <= n; i++) g.lineTo(bx + (w * i) / n, top + (R() < 0.5 ? R() * h * 0.25 : R() * 12));
    g.lineTo(bx + w, H); g.closePath(); g.fill();
    // poutrelles tordues
    if (R() < 0.4) { g.strokeStyle = coul[0]; g.lineWidth = 3; g.beginPath(); g.moveTo(bx + w * 0.3, top + 10); g.lineTo(bx + w * 0.3 + (R() - 0.5) * 40, top - 30 - R() * 40); g.stroke(); }
    // face eclairee par le couchant (bord)
    g.fillStyle = coul[1]; g.fillRect(bx + w - 5, top + 20, 5, h);
    if (fenetres) {
      for (let wy = top + 25; wy < H - 10; wy += 22) for (let wx = bx + 8; wx < bx + w - 10; wx += 16) {
        const r = R();
        if (r < 0.06) { g.fillStyle = 'rgba(255,150,70,0.9)'; g.fillRect(wx, wy, 7, 10); }
        else if (r < 0.5) { g.fillStyle = coul[2]; g.fillRect(wx, wy, 7, 10); }
      }
    }
  }
  // brume en bas
  const grd = g.createLinearGradient(0, H * 0.55, 0, H);
  grd.addColorStop(0, 'rgba(120,70,110,0)'); grd.addColorStop(1, coul[3]);
  g.fillStyle = grd; g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
  return toCanvasTex(c);
}

function peindreSol() {
  const S = 2048; const [c, g] = canvas(S, S); const R = rng(5);
  g.fillStyle = '#7a6a6e'; g.fillRect(0, 0, S, S);
  // dalles irregulieres
  const n = 8, cs = S / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = 0.85 + R() * 0.25;
    g.fillStyle = `rgb(${Math.round(118 * v)},${Math.round(104 * v)},${Math.round(108 * v)})`;
    const x = i * cs + 4, y = j * cs + 4, ww = cs - 8;
    g.beginPath(); g.moveTo(x + R() * 10, y + R() * 10); g.lineTo(x + ww - R() * 10, y + R() * 10); g.lineTo(x + ww - R() * 10, y + ww - R() * 10); g.lineTo(x + R() * 10, y + ww - R() * 10); g.closePath(); g.fill();
    // ombre cel en bas de dalle
    g.fillStyle = 'rgba(40,25,50,0.18)'; g.fillRect(x, y + ww * 0.78, ww, ww * 0.2);
    // tache claire
    g.fillStyle = 'rgba(255,230,220,0.07)'; g.beginPath(); g.ellipse(x + ww * (0.3 + R() * 0.4), y + ww * (0.2 + R() * 0.3), ww * 0.25, ww * 0.12, R(), 0, Math.PI * 2); g.fill();
  }
  // joints sombres
  g.strokeStyle = 'rgba(30,18,36,0.8)'; g.lineWidth = 5;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * cs, 0); g.lineTo(i * cs + (R() - 0.5) * 8, S); g.stroke(); g.beginPath(); g.moveTo(0, i * cs); g.lineTo(S, i * cs + (R() - 0.5) * 8); g.stroke(); }
  // fissures
  g.strokeStyle = 'rgba(28,16,34,0.85)';
  for (let k = 0; k < 40; k++) {
    let x = R() * S, y = R() * S, a = R() * Math.PI * 2; g.lineWidth = 1 + R() * 2.5; g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 8; s++) { a += (R() - 0.5) * 1.2; x += Math.cos(a) * 30; y += Math.sin(a) * 30; g.lineTo(x, y); }
    g.stroke();
  }
  // flaques (pluie) : reflets froids
  for (let k = 0; k < 10; k++) {
    const x = R() * S, y = R() * S, w = 60 + R() * 140;
    g.fillStyle = 'rgba(70,60,110,0.45)'; g.beginPath(); g.ellipse(x, y, w, w * 0.45, R(), 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,170,130,0.25)'; g.beginPath(); g.ellipse(x - w * 0.2, y - w * 0.08, w * 0.5, w * 0.08, 0, 0, Math.PI * 2); g.fill();
  }
  // cailloux
  for (let k = 0; k < 400; k++) { const x = R() * S, y = R() * S, r = 2 + R() * 5; g.fillStyle = 'rgba(40,28,45,0.6)'; g.beginPath(); g.arc(x, y + 1.5, r, 0, 7); g.fill(); g.fillStyle = 'rgba(170,150,150,0.8)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  return toCanvasTex(c, true);
}

// Sol : toon + brume vers l'horizon
const solVert = `varying vec2 vUv; varying vec3 vW; varying vec3 vV;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = mv.xyz; gl_Position = projectionMatrix * mv; }`;
const solFrag = `uniform sampler2D map; uniform vec3 uKeyCol; uniform vec3 uShade; uniform float uLit; uniform vec3 uHaze; uniform float uSepia;
uniform vec3 uGlowPos; uniform vec3 uGlowCol; uniform float uGlowR;
varying vec2 vUv; varying vec3 vW; varying vec3 vV;
void main(){
  vec3 t = texture2D(map, vW.xz / 7.0).rgb;
  vec3 col = t * mix(uShade, uKeyCol, uLit);
  float d = length(vW.xz);
  // lueur au sol (aura / impact)
  float gl = 1.0 - smoothstep(0.0, uGlowR, length(vW - uGlowPos));
  col += uGlowCol * gl * gl;
  col = mix(col, uHaze, smoothstep(22.0, 75.0, d) * 0.85);
  if (uSepia > 0.0) { float l = dot(col, vec3(0.299,0.587,0.114)); col = mix(col, vec3(l*1.08, l*0.92, l*0.72), uSepia); }
  gl_FragColor = vec4(col, 1.0);
}`;

export function rocherGeo(seed, detail = 1, r = 1) {
  const R = rng(seed);
  let geo = new THREE.IcosahedronGeometry(r, detail);
  geo = geo.toNonIndexed();
  const p = geo.attributes.position; const v = new THREE.Vector3();
  const cacheMap = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!cacheMap.has(key)) cacheMap.set(key, 0.75 + R() * 0.45);
    v.multiplyScalar(cacheMap.get(key)); v.y *= 0.72;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export class Decor {
  constructor(scene) { this.scene = scene; this.groupe = new THREE.Group(); scene.add(this.groupe); this.toon = []; }
  init() {
    const G = this.groupe;
    // ciel
    this.ciel = new THREE.Mesh(new THREE.SphereGeometry(300, 64, 32), new THREE.MeshBasicMaterial({ map: peindreCiel(), side: THREE.BackSide, depthWrite: false, fog: false }));
    this.ciel.renderOrder = -10; G.add(this.ciel);
    this.nuages = new THREE.Mesh(new THREE.SphereGeometry(270, 64, 24, 0, Math.PI * 2, 0.35, 1.25),
      new THREE.MeshBasicMaterial({ map: peindreNuages(), side: THREE.BackSide, transparent: true, depthWrite: false }));
    this.nuages.renderOrder = -9; G.add(this.nuages);
    // couches de ville (cylindres ouverts) : parallaxe naturelle
    const couche = (rayon, haut, y0, tex, ordre) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon, haut, 96, 1, true),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, transparent: true, depthWrite: false, alphaTest: 0.02 }));
      m.position.y = y0 + haut / 2; m.renderOrder = ordre; G.add(m); return m;
    };
    this.ville1 = couche(200, 60, -4, peindreVille(31, 4096, 512, ['#3a2a4e', '#c06a6a', '#2c2040', 'rgba(150,80,110,0.9)'], 0.25, 0.9, true, true), -8);
    this.ville2 = couche(110, 26, -3, peindreVille(37, 4096, 384, ['#24182f', '#d87a5a', '#1c1426', 'rgba(110,60,90,0.8)'], 0.15, 0.7, true, false), -7);
    this.ville3 = couche(78, 12, -2.5, peindreVille(41, 4096, 256, ['#140e1c', '#e08860', '#140e1c', 'rgba(70,40,70,0.6)'], 0.1, 0.55, false, false), -6);
    // sol
    this.solMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: peindreSol() }, uKeyCol: { value: new THREE.Color(1, 0.92, 0.86) }, uShade: { value: new THREE.Color(0.5, 0.45, 0.66) },
        uLit: { value: 0.85 }, uHaze: { value: new THREE.Color(0.62, 0.34, 0.45) }, uSepia: { value: 0 },
        uGlowPos: { value: new THREE.Vector3(0, -100, 0) }, uGlowCol: { value: new THREE.Color(0, 0, 0) }, uGlowR: { value: 4 } },
      vertexShader: solVert, fragmentShader: solFrag,
    });
    this.sol = new THREE.Mesh(new THREE.CircleGeometry(80, 64), this.solMat);
    this.sol.rotation.x = -Math.PI / 2; this.sol.layers.enable(1); G.add(this.sol);
    // rochers
    const R = rng(77);
    this.rochers = [];
    const rmat = toonMaterial({ color: 0x8a7a84 }); rmat.uniforms.uShift.value = 0.1; this.toon.push(rmat);
    this.rocMat = rmat;
    const places = [[-11, -16, 2.2], [9, -18, 3], [17, -6, 1.6], [-18, -5, 2.8], [-16, 7, 1.3], [16, 8, 1.8], [26, 10, 3.5], [-24, -14, 4], [1, -24, 2.5], [-28, 12, 3], [24, -14, 2.6], [-5, -20, 1.6]];
    for (const [x, z, s] of places) {
      const geo = rocherGeo(Math.floor(R() * 1000), 1, s);
      const m = new THREE.Mesh(geo, rmat); m.position.set(x, s * 0.25, z); m.rotation.y = R() * 6; m.layers.enable(1);
      const h = new THREE.Mesh(geo, hullMaterial(null, 0, 3.0)); m.add(h);
      G.add(m); this.rochers.push(m);
    }
    return this;
  }
  maj(t, camera) {
    this.nuages.rotation.y = t * 0.012;
    // le ciel suit la camera (infiniment loin)
    this.ciel.position.copy(camera.position); this.nuages.position.copy(camera.position);
    for (const v of [this.ville1, this.ville2, this.ville3]) { v.position.x = camera.position.x * 0.0; }
  }
  sepia(k) { this.solMat.uniforms.uSepia.value = k; }
}
