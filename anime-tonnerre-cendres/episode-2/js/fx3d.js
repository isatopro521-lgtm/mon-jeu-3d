// Effets 3D : aura en flammes dessinees, spheres d'energie, rayons, ondes de choc, poussiere en volutes,
// debris, cailloux qui levitent, decalques au sol (cratere, sillon, fissures lumineuses).
// Tous les effets sont des fonctions du temps (aucun etat) : n'importe quelle image peut etre rendue seule.
import * as THREE from 'three';
import { rng, clamp, smooth, EASE } from './util.js';
import { toonMaterial, hullMaterial } from './toon.js';
import { rocherGeo } from './decor.js';

const NOISE = /* glsl */`
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;
const vQuad = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// ---------- aura ----------
const fAura = /* glsl */`
${NOISE}
uniform float uTime; uniform float uAmt; uniform float uSeed; uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uEdge; uniform vec3 uInk;
uniform float uOpacity;
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0;
  float y = vUv.y;
  float t = uTime;
  // flammes qui montent : langues etirees vers le haut, collees a la silhouette
  float n = fbm(vec2(p.x * 3.2 + uSeed, p.y * 1.7 - t * 2.6));
  float r = abs(fbm(vec2(p.x * 6.5 - uSeed, p.y * 2.2 - t * 3.8)) - 0.5) * 2.0;
  float shape = 1.0 - length(vec2(p.x * (1.55 - 0.3 * y), (p.y + 0.12) * 0.8));
  shape += (n - 0.45) * (0.35 + 1.0 * y) + (0.5 - r) * 0.4 * y;
  shape -= (1.0 - uAmt) * 0.6;
  float e0 = 0.06, e1 = 0.1, e2 = 0.26, e3 = 0.46;
  if (shape < e0) discard;
  vec3 col = uInk; float a = 0.85;      // trait d'encre exterieur
  if (shape > e1) { col = uEdge; a = 0.62; }
  if (shape > e2) { col = uMid; a = 0.38; }
  if (shape > e3) { col = uCore; a = 0.22; }
  float st = step(0.84, vn(vec2(p.x * 20.0, p.y * 1.4 - t * 6.0)));
  col = mix(col, uEdge * 1.3, st * step(e1, shape) * 0.7);
  a = max(a, st * step(e1, shape) * 0.6);
  gl_FragColor = vec4(col, a * uOpacity);
}`;

export function auraMat(cols) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAmt: { value: 0 }, uSeed: { value: Math.random() * 0 + cols.seed }, uOpacity: { value: 1 },
      uCore: { value: new THREE.Color(...cols.core) }, uMid: { value: new THREE.Color(...cols.mid) }, uEdge: { value: new THREE.Color(...cols.edge) }, uInk: { value: new THREE.Color(...cols.ink) } },
    vertexShader: vQuad, fragmentShader: fAura, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

// ---------- sphere d'energie ----------
const fOrbe = /* glsl */`
${NOISE}
uniform float uTime; uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uEdge; uniform vec3 uInk; uniform float uNoir; uniform float uOpacity;
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p); float a = atan(p.y, p.x);
  float sw = fbm(vec2(a * 2.0 + uTime * 3.0, r * 4.0 - uTime * 5.0));
  float flamme = fbm(vec2(a * 3.0 - uTime * 2.0, uTime * 3.0)) * 0.35;
  float R0 = 0.42, R1 = 0.55 + flamme, R2 = 0.62 + flamme * 1.4;
  if (r > R2 + 0.04) discard;
  vec3 col; float al = 1.0;
  if (r > R2) { col = uInk; al = 0.9; }
  else if (r > R1) { col = uEdge; }
  else if (r > R0) { col = uMid; }
  else { col = uCore; }
  // tourbillon
  float band = step(0.6, sw) * step(r, R1);
  col = mix(col, uNoir > 0.5 ? uEdge : uCore, band * 0.7);
  if (uNoir > 0.5 && r < R0 * 0.85) col = vec3(0.02, 0.0, 0.04) + uEdge * 0.15 * step(0.65, sw);
  gl_FragColor = vec4(col, al * uOpacity);
}`;

// ---------- rayon ----------
const fRayon = /* glsl */`
${NOISE}
uniform float uTime; uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uEdge; uniform vec3 uInk; uniform float uNoir; uniform float uLen; uniform float uOpacity;
varying vec2 vUv;
void main(){
  float u = vUv.x * uLen, v = vUv.y * 2.0 - 1.0;
  float n = fbm(vec2(u * 1.2 - uTime * 14.0, v * 2.0)) - 0.5;
  float s = fbm(vec2(u * 3.0 - uTime * 22.0, v * 5.0 + 3.0)) - 0.5;
  float w = 1.0 - abs(v + n * 0.25);
  // bout arrondi du rayon
  float bout = smoothstep(0.0, 0.08, vUv.x);
  w -= (1.0 - bout) * 0.8;
  if (w < 0.08) discard;
  vec3 col = uInk; float a = 0.95;
  if (w > 0.16) col = uEdge;
  if (w > 0.42 + s * 0.2) col = uMid;
  if (w > 0.7 + s * 0.15) col = uNoir > 0.5 ? vec3(0.02, 0.0, 0.05) : uCore;
  // spirale
  float sp = step(0.92, fract(u * 0.9 - uTime * 6.0 + v * 0.35));
  col = mix(col, uNoir > 0.5 ? uEdge * 1.4 : uCore, sp * step(0.3, w) * 0.8);
  gl_FragColor = vec4(col, a * uOpacity);
}`;

// ---------- onde de choc (anneau) ----------
const fAnneau = /* glsl */`
${NOISE}
uniform float uR; uniform float uW; uniform vec3 uCol; uniform float uOpacity; uniform float uTime;
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
  float jag = (vn(vec2(a * 9.0, uTime * 3.0)) - 0.5) * 0.05;
  float d = abs(r - uR + jag);
  if (d > uW) discard;
  float core = step(d, uW * 0.45);
  vec3 col = mix(uCol, vec3(1.0, 1.0, 1.0) * 2.0, core);
  gl_FragColor = vec4(col, uOpacity * (0.55 + 0.45 * core));
}`;

// ---------- decalques peints ----------
function canvasTex(S, fn) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); fn(g, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
function texCratere() {
  return canvasTex(1024, (g, S) => {
    const R = rng(91); const c = S / 2;
    const rg = g.createRadialGradient(c, c, 0, c, c, c * 0.62);
    rg.addColorStop(0, 'rgba(20,10,24,0.95)'); rg.addColorStop(0.55, 'rgba(45,28,46,0.92)'); rg.addColorStop(0.85, 'rgba(70,50,62,0.8)'); rg.addColorStop(1, 'rgba(70,50,62,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(c, c, c * 0.62, 0, 7); g.fill();
    // bord eclaire (cel)
    g.strokeStyle = 'rgba(200,170,160,0.85)'; g.lineWidth = 10; g.beginPath(); g.arc(c, c, c * 0.5, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    g.strokeStyle = 'rgba(15,8,20,0.9)'; g.lineWidth = 6; g.beginPath(); g.arc(c, c, c * 0.53, 0, 7); g.stroke();
    // fissures radiales
    g.strokeStyle = 'rgba(15,8,20,0.9)';
    for (let k = 0; k < 26; k++) {
      let a = R() * Math.PI * 2, r = c * 0.45; g.lineWidth = 2 + R() * 4; g.beginPath(); g.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      for (let s = 0; s < 7; s++) { a += (R() - 0.5) * 0.35; r += c * 0.07; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); }
      g.stroke();
    }
  });
}
function texFissures(couleur) {
  return canvasTex(1024, (g, S) => {
    const R = rng(57); const c = S / 2;
    g.lineCap = 'round';
    const branche = (x, y, a, n, w) => {
      g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < n; s++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); if (R() < 0.15 && w > 2) { g.stroke(); branche(x, y, a + (R() - 0.5) * 2, n - s, w * 0.6); g.beginPath(); g.moveTo(x, y); } }
      g.stroke();
    };
    g.strokeStyle = couleur; g.shadowColor = couleur; g.shadowBlur = 18;
    for (let k = 0; k < 16; k++) branche(c, c, (k / 16) * Math.PI * 2 + R() * 0.3, 16, 9);
    g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,0.95)';
    for (let k = 0; k < 16; k++) { /* coeur blanc repasse plus fin */ }
  });
}
function texSillon() {
  return canvasTex(512, (g, S) => {
    const R = rng(3);
    g.fillStyle = 'rgba(25,14,30,0.9)'; g.beginPath(); g.moveTo(S * 0.35, 0);
    for (let y = 0; y <= S; y += 16) g.lineTo(S * (0.36 + (R() - 0.5) * 0.06), y);
    for (let y = S; y >= 0; y -= 16) g.lineTo(S * (0.64 + (R() - 0.5) * 0.06), y);
    g.fill();
    g.fillStyle = 'rgba(190,160,150,0.8)'; for (let y = 0; y < S; y += 10) g.fillRect(S * 0.28 + (R() - 0.5) * 8, y, 10, 6);
    g.fillStyle = 'rgba(15,8,20,0.8)'; for (let y = 0; y < S; y += 10) g.fillRect(S * 0.68 + (R() - 0.5) * 8, y, 9, 6);
  });
}
function texBouffee() {
  return canvasTex(256, (g, S) => {
    const R = rng(19);
    const bulles = []; for (let i = 0; i < 7; i++) bulles.push([S * (0.3 + R() * 0.4), S * (0.32 + R() * 0.36), S * (0.14 + R() * 0.12)]);
    const passe = (col, k, dy) => { g.fillStyle = col; g.beginPath(); for (const [x, y, r] of bulles) { g.moveTo(x + r * k, y + dy); g.arc(x, y + dy, r * k, 0, 7); } g.fill(); };
    passe('rgba(40,26,40,1)', 1.08, 2);
    passe('rgba(255,255,255,1)', 1.0, 0);
    passe('rgba(190,190,190,1)', 0.8, S * 0.06);   // ombre cel (teintee ensuite par la couleur du sprite)
  });
}

export class FX3D {
  constructor(scene) {
    this.scene = scene; this.g = new THREE.Group(); scene.add(this.g);
  }
  init() {
    const G = this.g;
    // auras (une par personnage)
    this.auras = {};
    const AUR = {
      kael: { core: [2.2, 2.6, 3.0], mid: [0.5, 1.4, 3.2], edge: [0.15, 0.45, 1.6], ink: [0.03, 0.05, 0.2], seed: 1.3 },
      vorax: { core: [0.03, 0.0, 0.06], mid: [0.12, 0.02, 0.22], edge: [1.6, 0.45, 2.6], ink: [0.02, 0.0, 0.04], seed: 7.7 },
    };
    for (const k in AUR) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), auraMat(AUR[k]));
      m.renderOrder = 1; m.frustumCulled = false; m.visible = false; G.add(m); this.auras[k] = m;
    }
    // spheres d'energie
    const orbe = (cols, noir) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCore: { value: new THREE.Color(...cols[0]) }, uMid: { value: new THREE.Color(...cols[1]) }, uEdge: { value: new THREE.Color(...cols[2]) }, uInk: { value: new THREE.Color(...cols[3]) }, uNoir: { value: noir }, uOpacity: { value: 1 } },
      vertexShader: vQuad, fragmentShader: fOrbe, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.orbes = {
      kael: orbe([[3, 3.2, 3.4], [0.6, 1.6, 3.4], [0.2, 0.6, 2.2], [0.02, 0.04, 0.2]], 0),
      vorax: orbe([[0.05, 0, 0.1], [0.3, 0.05, 0.5], [1.8, 0.5, 3.0], [0.03, 0, 0.06]], 1),
    };
    for (const k in this.orbes) { const o = this.orbes[k]; o.visible = false; o.renderOrder = 3; o.frustumCulled = false; G.add(o); }
    // rayons
    const rayon = (cols, noir) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCore: { value: new THREE.Color(...cols[0]) }, uMid: { value: new THREE.Color(...cols[1]) }, uEdge: { value: new THREE.Color(...cols[2]) }, uInk: { value: new THREE.Color(...cols[3]) }, uNoir: { value: noir }, uLen: { value: 4 }, uOpacity: { value: 1 } },
      vertexShader: vQuad, fragmentShader: fRayon, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.rayons = {
      kael: rayon([[3, 3.2, 3.4], [0.6, 1.7, 3.6], [0.2, 0.6, 2.4], [0.02, 0.04, 0.2]], 0),
      vorax: rayon([[0.05, 0, 0.1], [0.35, 0.06, 0.6], [2.0, 0.55, 3.2], [0.03, 0, 0.06]], 1),
    };
    for (const k in this.rayons) { const o = this.rayons[k]; o.visible = false; o.renderOrder = 3; o.frustumCulled = false; G.add(o); }
    // anneaux d'onde de choc (pool)
    this.anneaux = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        uniforms: { uR: { value: 0.5 }, uW: { value: 0.05 }, uCol: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 1 }, uTime: { value: 0 } },
        vertexShader: vQuad, fragmentShader: fAnneau, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.visible = false; m.renderOrder = 4; m.frustumCulled = false; G.add(m); this.anneaux.push(m);
    }
    // poussiere (sprites)
    const tb = texBouffee();
    this.bouffees = [];
    for (let i = 0; i < 160; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tb, transparent: true, depthWrite: false, color: 0xcbb8b0 }));
      s.visible = false; s.renderOrder = 2; this.bouffees.push(s); G.add(s);
    }
    // debris (instancies)
    const dgeo = rocherGeo(5, 0, 0.12);
    this.debMat = toonMaterial({ color: 0x8e7e88 }); this.debMat.uniforms.uShift.value = 0.1;
    this.debris = new THREE.InstancedMesh(dgeo, this.debMat, 220); this.debris.frustumCulled = false; this.debris.count = 0;
    this.debrisHull = new THREE.InstancedMesh(dgeo, hullMaterial(null, 0, 2.2), 220); this.debrisHull.frustumCulled = false; this.debrisHull.count = 0;
    G.add(this.debris, this.debrisHull);
    // decalques
    const decal = (tex, add = false) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 0; G.add(m); return m;
    };
    this.cratere = decal(texCratere());
    this.fissuresBleues = decal(texFissures('rgb(120,210,255)'), true);
    this.fissuresViolettes = decal(texFissures('rgb(200,110,255)'), true);
    this.sillons = [decal(texSillon()), decal(texSillon())];
    // gros rocher qui explose (fragments)
    this.rocher = this._rocherFragments();
    G.add(this.rocher.groupe);
    this.toonMats = [this.debMat, ...this.rocher.mats];
    return this;
  }

  _rocherFragments() {
    const base = rocherGeo(404, 2, 1.6);
    const p = base.attributes.position; const n = p.count / 3;
    const R = rng(404); const K = 9; const seeds = [];
    for (let k = 0; k < K; k++) seeds.push(new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(2.4));
    const tris = Array.from({ length: K }, () => []);
    const a = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      c.set(0, 0, 0); for (let j = 0; j < 3; j++) c.add(a.fromBufferAttribute(p, i * 3 + j)); c.divideScalar(3);
      let best = 0, bd = 1e9; seeds.forEach((s, k) => { const d = s.distanceToSquared(c); if (d < bd) { bd = d; best = k; } });
      tris[best].push(i);
    }
    const groupe = new THREE.Group(); const frags = [];
    const mat = toonMaterial({ color: 0x8a7a84, side: THREE.DoubleSide }); mat.uniforms.uShift.value = 0.1;
    for (let k = 0; k < K; k++) {
      if (!tris[k].length) continue;
      const arr = new Float32Array(tris[k].length * 9); let o = 0; const cen = new THREE.Vector3();
      for (const i of tris[k]) for (let j = 0; j < 3; j++) { a.fromBufferAttribute(p, i * 3 + j); cen.add(a); arr[o++] = a.x; arr[o++] = a.y; arr[o++] = a.z; }
      cen.divideScalar(tris[k].length * 3);
      for (let q = 0; q < arr.length; q += 3) { arr[q] -= cen.x; arr[q + 1] -= cen.y; arr[q + 2] -= cen.z; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); g.computeVertexNormals();
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(arr.length / 3 * 2), 2));
      const m = new THREE.Mesh(g, mat); m.layers.enable(1);
      const h = new THREE.Mesh(g, hullMaterial(null, 0, 3.0)); m.add(h);
      groupe.add(m);
      const dir = cen.clone().normalize();
      frags.push({ m, cen, dir, spin: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(8), v: 4 + R() * 5 });
    }
    return { groupe, frags, mats: [mat] };
  }

  // remet tout a zero avant d'appliquer les evenements de l'image
  raz() {
    for (const k in this.auras) this.auras[k].visible = false;
    for (const k in this.orbes) this.orbes[k].visible = false;
    for (const k in this.rayons) this.rayons[k].visible = false;
    for (const a of this.anneaux) a.visible = false;
    for (const b of this.bouffees) b.visible = false;
    this.nb = 0; this.na = 0; this.nd = 0;
    this.cratere.visible = false; this.fissuresBleues.visible = false; this.fissuresViolettes.visible = false;
    for (const s of this.sillons) s.visible = false;
    this.rocher.groupe.visible = false;
  }
  finir(camera) {
    // une bouffee de poussiere trop proche de la camera masquerait tout l'ecran : on l'efface
    if (camera) for (let i = 0; i < this.nb; i++) {
      const b = this.bouffees[i]; if (!b || !b.visible) continue;
      const d = b.position.distanceTo(camera.position), r = b.scale.x * 0.5;
      const k = clamp((d - r - 0.4) / Math.max(0.5, r));
      if (k <= 0) b.visible = false; else b.material.opacity *= k;
    }
    this.debris.count = this.nd; this.debrisHull.count = this.nd; this.debris.instanceMatrix.needsUpdate = true; this.debrisHull.instanceMatrix.needsUpdate = true; }

  // aura derriere le personnage : jamais devant le visage
  aura(nom, perso, camera, t, amt, taille = 1) {
    this._cam = camera; const m = this.auras[nom]; if (amt <= 0.01) return;
    const hips = perso.positionOs('hips'); const head = perso.positionOs('head');
    const centre = hips.clone().lerp(head, 0.35);
    const versCam = camera.position.clone().sub(centre).normalize();
    centre.addScaledVector(versCam, -0.75);   // recule derriere le corps
    m.position.copy(centre);
    m.quaternion.copy(camera.quaternion);
    const s = (1.9 + amt * 1.0) * taille; m.scale.set(s * 0.9, s * 1.4, 1);
    m.position.y += s * 0.16;
    m.material.uniforms.uTime.value = t; m.material.uniforms.uAmt.value = amt;
    m.visible = true;
  }
  orbe(nom, pos, camera, t, rayon, op = 1) {
    const o = this.orbes[nom]; o.visible = true; o.position.copy(pos); o.quaternion.copy(camera.quaternion);
    o.scale.setScalar(rayon * 2 / 0.62 * 0.5 * 2); o.material.uniforms.uTime.value = t; o.material.uniforms.uOpacity.value = op;
  }
  // rayon de A vers B, largeur w (oriente face camera autour de son axe)
  rayon(nom, A, B, camera, t, w) {
    const o = this.rayons[nom]; o.visible = true;
    const axe = B.clone().sub(A); const L = axe.length(); axe.normalize();
    const mid = A.clone().add(B).multiplyScalar(0.5);
    const vc = camera.position.clone().sub(mid).normalize();
    const side = new THREE.Vector3().crossVectors(vc, axe).normalize();
    const nrm = new THREE.Vector3().crossVectors(axe, side);
    o.matrixAutoUpdate = true;
    o.position.copy(mid);
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(axe, side, nrm));
    o.scale.set(L, w, 1);
    o.material.uniforms.uTime.value = t; o.material.uniforms.uLen.value = L / w * 0.5;
  }
  anneau(pos, camera, r, w, op, col = [0.6, 0.85, 1.4], sol = false, t = 0) {
    const a = this.anneaux[this.na++]; if (!a) return; a.visible = true; a.position.copy(pos);
    if (sol) a.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); else a.quaternion.copy(camera.quaternion);
    a.scale.setScalar(r * 2.2); a.material.uniforms.uR.value = 0.9; a.material.uniforms.uW.value = w / (r * 2.2) * 2;
    a.material.uniforms.uOpacity.value = op; a.material.uniforms.uCol.value.setRGB(...col); a.material.uniforms.uTime.value = t;
  }
  // nuage de poussiere : evenement {t0, pos:[x,y,z], n, vit, taille, vie, seed, dir:[x,y,z], col, monte}
  poussiere(ev, t) {
    const dt = t - ev.t0; const vie = ev.vie || 1.4; if (dt < 0 || dt > vie + 0.6) return;
    const R = rng(ev.seed || 1);
    for (let i = 0; i < (ev.n || 12); i++) {
      const s = this.bouffees[this.nb++]; if (!s) return;
      const a = R() * Math.PI * 2, el = (R() * 0.6 + 0.1) * (ev.plat ? 0.25 : 1);
      const v = (ev.vit || 3) * (0.4 + R() * 0.8);
      const d = ev.dir ? new THREE.Vector3(...ev.dir).multiplyScalar(0.7).add(new THREE.Vector3(Math.cos(a), el, Math.sin(a)).multiplyScalar(0.5)) : new THREE.Vector3(Math.cos(a), el, Math.sin(a));
      const k = 1 - Math.exp(-dt * 3.2);   // freine
      const li = vie * (0.6 + R() * 0.5);
      const f = clamp(dt / li);
      if (f >= 1) continue;
      s.visible = true;
      s.position.set(ev.pos[0] + d.x * v * k / 3.2 * 3, ev.pos[1] + d.y * v * k / 3.2 * 3 + (ev.monte || 0.4) * dt, ev.pos[2] + d.z * v * k / 3.2 * 3);
      const sz = 0.72 * (ev.taille || 0.8) * (0.6 + R() * 0.7) * (0.5 + 1.2 * EASE.out(f));
      s.scale.set(sz, sz, 1);
      s.material.rotation = R() * 6 + dt * (R() - 0.5);
      s.material.opacity = (1 - smooth((f - 0.55) / 0.45)) * (ev.op || 0.95);
      s.material.color.set(ev.col || 0xcbb8b0);
    }
  }
  // debris balistiques : {t0, pos, n, vit, haut, taille, seed, dir}
  eclats(ev, t, lent = 1) {
    let dt = (t - ev.t0) * lent; if (dt < 0) return;
    const R = rng(ev.seed || 2); const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Euler(); const p = new THREE.Vector3(); const sc = new THREE.Vector3();
    for (let i = 0; i < (ev.n || 14); i++) {
      if (this.nd >= 220) return;
      const a = R() * Math.PI * 2, v = (ev.vit || 5) * (0.5 + R() * 0.8), vy = (ev.haut || 5) * (0.4 + R() * 0.9);
      let dx = Math.cos(a), dz = Math.sin(a);
      if (ev.dir) { dx = dx * 0.4 + ev.dir[0]; dz = dz * 0.4 + ev.dir[2]; }
      const y0 = ev.pos[1]; const g = 9.8;
      const tl = (vy + Math.sqrt(vy * vy + 2 * g * Math.max(y0, 0))) / g;
      const tt = Math.min(dt, tl);
      p.set(ev.pos[0] + dx * v * tt, Math.max(0.03, y0 + vy * tt - 0.5 * g * tt * tt), ev.pos[2] + dz * v * tt);
      e.set(R() * 6 + tt * 9 * (R() - 0.5), R() * 6 + tt * 7, R() * 6); q.setFromEuler(e);
      const s = (ev.taille || 1) * (0.4 + R() * 1.2); sc.set(s, s * (0.6 + R() * 0.6), s);
      m.compose(p, q, sc);
      this.debris.setMatrixAt(this.nd, m); this.debrisHull.setMatrixAt(this.nd, m); this.nd++;
    }
  }
  // cailloux qui levitent autour d'un point (transformation)
  levitation(centre, t, k, seed = 9) {
    const R = rng(seed); const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Euler(); const p = new THREE.Vector3(); const sc = new THREE.Vector3();
    for (let i = 0; i < 40; i++) {
      if (this.nd >= 220) return;
      const a = R() * Math.PI * 2, r = 0.8 + R() * 3.5, hmax = 0.3 + R() * 2.8, ph = R() * 6;
      const lev = clamp(k * 1.6 - R() * 0.6);
      const y = 0.05 + EASE.out(lev) * hmax + Math.sin(t * 2 + ph) * 0.08 * lev;
      p.set(centre.x + Math.cos(a) * r, y, centre.z + Math.sin(a) * r);
      e.set(ph + t * 0.8 * lev, ph * 2 + t * 0.5 * lev, ph); q.setFromEuler(e);
      const s = 0.4 + R() * 1.6; sc.set(s, s * 0.8, s);
      m.compose(p, q, sc); this.debris.setMatrixAt(this.nd, m); this.debrisHull.setMatrixAt(this.nd, m); this.nd++;
    }
  }
  decal(m, pos, taille, op = 1, rot = 0) { m.visible = true; m.position.set(pos[0], 0.02 + (m.renderOrder * 0.001), pos[2]); m.scale.set(taille, taille, 1); m.material.opacity = op; m.rotation.set(-Math.PI / 2, 0, rot); }
  // sillon entre deux points au sol (revele progressivement)
  sillon(i, A, B, f, larg = 0.9) {
    const s = this.sillons[i]; if (f <= 0) return; s.visible = true;
    const P = new THREE.Vector3(...A).lerp(new THREE.Vector3(...B), f * 0.5);
    const L = new THREE.Vector3(...A).distanceTo(new THREE.Vector3(...B)) * f;
    s.position.set(P.x, 0.025, P.z);
    s.rotation.set(-Math.PI / 2, 0, Math.atan2(B[0] - A[0], B[2] - A[2]));
    s.scale.set(larg, L, 1);
  }
  rocherExplose(pos, te, t, lent = 1) {
    const r = this.rocher; r.groupe.visible = true; r.groupe.position.set(...pos); r.groupe.scale.setScalar(0.62);
    const dt = Math.max(0, (t - te) * lent);
    for (const f of r.frags) {
      const v = f.v; const g = 9.8;
      const p = f.cen.clone().addScaledVector(f.dir, v * dt).add(new THREE.Vector3(1.5 * dt * 3, 0, 0));
      p.y += dt * 3 - 0.5 * g * dt * dt; if (p.y + pos[1] < 0.1) p.y = 0.1 - pos[1];
      f.m.position.copy(p);
      f.m.rotation.set(f.spin.x * dt, f.spin.y * dt, f.spin.z * dt);
    }
  }
}

// =====================================================================================
// Episode 2 : effets supplementaires (cercles magiques, bouclier hexagonal, explosions en aplats,
// dome de lumiere, colonnes d'aura, dragons d'energie). Tous fonctions du temps.
// =====================================================================================
const vQuad2 = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = mv.xyz; gl_Position = projectionMatrix * mv; }`;

// texture de cercle magique : anneaux + symboles inventes (segments aleatoires, aucun alphabet reel)
function texCercle(seed) {
  return canvasTex(1024, (g, S) => {
    const R = rng(seed); const c = S / 2; g.strokeStyle = '#ffffff'; g.fillStyle = '#ffffff'; g.lineCap = 'round';
    const anneau = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); };
    anneau(c * 0.96, 10); anneau(c * 0.9, 4); anneau(c * 0.68, 6); anneau(c * 0.62, 3); anneau(c * 0.3, 5);
    // glyphes inventes entre deux anneaux
    const glyphe = (x, y, s, a) => {
      g.save(); g.translate(x, y); g.rotate(a); g.lineWidth = s * 0.14; g.beginPath();
      const n = 2 + Math.floor(R() * 3); let px = (R() - 0.5) * s, py = (R() - 0.5) * s; g.moveTo(px, py);
      for (let i = 0; i < n; i++) { px = Math.round((R() - 0.5) * 2) * s * 0.45; py = Math.round((R() - 0.5) * 2) * s * 0.45; g.lineTo(px, py); }
      g.stroke(); if (R() < 0.5) { g.beginPath(); g.arc((R() - 0.5) * s * 0.6, (R() - 0.5) * s * 0.6, s * 0.12, 0, 7); g.fill(); }
      g.restore();
    };
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; glyphe(c + Math.cos(a) * c * 0.79, c + Math.sin(a) * c * 0.79, 52, a + Math.PI / 2); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; glyphe(c + Math.cos(a) * c * 0.46, c + Math.sin(a) * c * 0.46, 40, a); }
    // etoile / polygone interieur
    g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 7; i++) { const a = i * (Math.PI * 2 / 7) * 3 - Math.PI / 2; g.lineTo(c + Math.cos(a) * c * 0.62, c + Math.sin(a) * c * 0.62); } g.stroke();
    g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3; g.lineTo(c + Math.cos(a) * c * 0.3, c + Math.sin(a) * c * 0.3); } g.stroke();
  });
}
const fCercle = `uniform sampler2D map; uniform vec3 uCol; uniform float uOp; uniform float uRev; varying vec2 vUv;
void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > uRev) discard; vec4 t = texture2D(map, vUv); float a = t.a * uOp;
  if (a < 0.02) discard; vec3 col = mix(uCol, vec3(1.0), t.r * 0.3) * 0.75; float bord = smoothstep(uRev - 0.06, uRev, r); col += bord * 0.8; a *= 0.85;
  gl_FragColor = vec4(col, a); }`;

// bouclier hexagonal (sphere), fissures
const fHex = `uniform vec3 uCol; uniform float uOp; uniform float uFis; uniform float uTime; uniform vec3 uHit; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  vec2 u = vUv * vec2(28.0, 14.0); vec2 r = vec2(1.0, 1.732); vec2 h = r * 0.5;
  vec2 a = mod(u, r) - h, b = mod(u - h, r) - h; vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  float e = 0.5 - max(abs(gv.x) * 0.866 + abs(gv.y) * 0.5, abs(gv.y));
  float fres = 1.0 - abs(dot(normalize(vN), normalize(-vV)));
  float ligne = 1.0 - smoothstep(0.0, 0.06, e);
  float al = (0.08 + ligne * 0.55 + fres * 0.5) * uOp;
  vec2 id = u - gv; float casse = step(1.0 - uFis, h21(floor(id * 10.0) / 10.0 + 0.3)) * step(distance(vP, uHit), 1.0 + uFis * 2.0);
  vec3 col = uCol * (1.0 + ligne * 1.5);
  if (casse > 0.5) { al = ligne * uOp; col = vec3(2.0); }
  gl_FragColor = vec4(col, al);
}`;
const vHex = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vUv = uv; vP = (modelMatrix * vec4(position,1.0)).xyz; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = mv.xyz; gl_Position = projectionMatrix * mv; }`;

// boule d'explosion en aplats (coeur blanc -> jaune -> orange -> rouge, trait d'encre)
const fBoule = `${NOISE}
uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; uniform vec3 uInk; uniform float uK; uniform float uTime; uniform float uOp; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  float f = abs(dot(normalize(vN), normalize(-vV)));
  float n = fbm(vUv * vec2(9.0, 5.0) + uTime * 1.5);
  float v = f + (n - 0.5) * 0.5 - uK * 0.55;
  vec3 col = uInk;
  if (v > 0.08) col = c3; if (v > 0.3) col = c2; if (v > 0.5) col = c1; if (v > 0.72) col = c0;
  if (v < -0.05) discard;
  gl_FragColor = vec4(col, uOp);
}`;

// dome de lumiere / colonne : coeur blanc, frange coloree
const fDome = `${NOISE}
uniform vec3 uCol; uniform float uOp; uniform float uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){ float f = abs(dot(normalize(vN), normalize(-vV))); float n = fbm(vec2(vUv.x * 12.0, vUv.y * 4.0 - uTime * 3.0));
  float v = f + (n - 0.5) * 0.35; vec3 col = v > 0.55 ? vec3(2.4) : v > 0.3 ? uCol * 2.0 : uCol * 0.9; float a = (v > 0.12 ? (v > 0.3 ? 0.9 : 0.55) : 0.0) * uOp;
  if (a < 0.01) discard; gl_FragColor = vec4(col, a); }`;

// corps de dragon d'energie : bandes nettes, ecailles, trait d'encre
const fDragon = `${NOISE}
uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uEdge; uniform vec3 uInk; uniform float uTime; uniform float uOp; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  float f = abs(dot(normalize(vN), normalize(-vV)));
  float n = fbm(vec2(vUv.x * 30.0 - uTime * 8.0, vUv.y * 3.0));
  float v = f + (n - 0.5) * 0.4;
  float ecaille = step(0.5, fract(vUv.x * 60.0 + abs(vUv.y - 0.5) * 3.0));
  vec3 col = uInk;
  if (v > 0.18) col = uEdge; if (v > 0.42) col = mix(uMid, uMid * 1.25, ecaille); if (v > 0.75) col = uCore;
  float bout = smoothstep(0.0, 0.08, 1.0 - vUv.x);
  if (v < 0.05 || bout < 0.5) discard;
  gl_FragColor = vec4(col, uOp);
}`;

class Dragon {
  constructor(G, cols, seg = 70, rad = 10) {
    this.seg = seg; this.rad = rad;
    const geo = new THREE.BufferGeometry(); const n = (seg + 1) * (rad + 1);
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); const uv = new Float32Array(n * 2); const idx = [];
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; uv[k * 2] = i / seg; uv[k * 2 + 1] = j / rad; if (i < seg && j < rad) { const a = k, b = k + rad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ uniforms: { uCore: { value: new THREE.Color(...cols.core) }, uMid: { value: new THREE.Color(...cols.mid) }, uEdge: { value: new THREE.Color(...cols.edge) }, uInk: { value: new THREE.Color(...cols.ink) }, uTime: { value: 0 }, uOp: { value: 1 } },
      vertexShader: vQuad2, fragmentShader: fDragon, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    this.corps = new THREE.Mesh(geo, this.mat); this.corps.frustumCulled = false; this.corps.renderOrder = 3; G.add(this.corps);
    // tete : museau, machoires, cornes, yeux (aplats + contour)
    this.tete = new THREE.Group(); G.add(this.tete);
    const flat = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) });
    const ink = new THREE.MeshBasicMaterial({ color: new THREE.Color(...cols.ink), side: THREE.BackSide });
    const piece = (geo, mat, p, r, s = [1, 1, 1]) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r); m.scale.set(...s); const h = new THREE.Mesh(geo, ink); h.scale.setScalar(1.12); m.add(h); this.tete.add(m); return m; };
    const crane = new THREE.SphereGeometry(0.5, 16, 12), cone = new THREE.ConeGeometry(0.12, 0.9, 8), box = new THREE.BoxGeometry(1, 0.22, 0.5);
    piece(crane, flat(cols.mid), [0, 0, 0], [0, 0, 0], [1.3, 0.8, 0.9]);
    piece(box, flat(cols.edge), [0.75, 0.12, 0], [0, 0, -0.25], [1.3, 1, 1]);                 // machoire haute
    this.mach = piece(box, flat(cols.edge), [0.7, -0.22, 0], [0, 0, 0.35], [1.2, 0.8, 0.9]);  // machoire basse
    for (const s of [-1, 1]) {
      piece(cone, flat(cols.core), [-0.35, 0.45, s * 0.25], [0, 0, 0.9], [1, 1.4, 1]);            // cornes
      piece(cone, flat(cols.core), [0.3, -0.05, s * 0.3], [s * 0.4, 0, -1.6], [0.6, 0.5, 0.6]);  // moustaches
      const oeil = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), flat([3, 3, 2.4])); oeil.position.set(0.35, 0.22, s * 0.33); this.tete.add(oeil);
    }
    for (const o of [this.corps, this.tete]) o.visible = false;
  }
  // chemin : fonction u(0..1) -> Vector3 ; rayon max ; temps
  maj(chemin, rayon, t, op = 1, gueule = 0.5) {
    const s = this.seg, r = this.rad; const P = [], T = [];
    for (let i = 0; i <= s; i++) P.push(chemin(i / s));
    for (let i = 0; i <= s; i++) T.push(P[Math.min(s, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize());
    let nrm = new THREE.Vector3(0, 1, 0); const bin = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i <= s; i++) {
      bin.crossVectors(T[i], nrm).normalize(); if (bin.lengthSq() < 1e-6) bin.set(0, 0, 1); nrm.crossVectors(bin, T[i]).normalize();
      const u = i / s; const rr = rayon * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.5 + 0.0) * (0.35 + 0.65 * Math.pow(u, 0.4)) * (1 + 0.08 * Math.sin(u * 40 - t * 10));
      for (let j = 0; j <= r; j++) {
        const a = j / r * Math.PI * 2; q.copy(nrm).multiplyScalar(Math.cos(a)).addScaledVector(bin, Math.sin(a));
        const k = (i * (r + 1) + j) * 3; this.pos[k] = P[i].x + q.x * rr; this.pos[k + 1] = P[i].y + q.y * rr; this.pos[k + 2] = P[i].z + q.z * rr;
        this.nor[k] = q.x; this.nor[k + 1] = q.y; this.nor[k + 2] = q.z;
      }
    }
    const g = this.corps.geometry; g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
    this.mat.uniforms.uTime.value = t; this.mat.uniforms.uOp.value = op;
    this.corps.visible = true; this.tete.visible = true;
    // tete au bout (u=1), orientee selon la tangente
    const fin = P[s], dir = T[s];
    this.tete.position.copy(fin).addScaledVector(dir, rayon * 0.6);
    const m = new THREE.Matrix4(); const up = Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const zz = new THREE.Vector3().crossVectors(dir, up).normalize(); const yy = new THREE.Vector3().crossVectors(zz, dir);
    m.makeBasis(dir, yy, zz); this.tete.quaternion.setFromRotationMatrix(m); this.tete.scale.setScalar(rayon * 2.2);
    this.mach.rotation.z = 0.15 + gueule * 0.7;
  }
  cacher() { this.corps.visible = false; this.tete.visible = false; }
}

FX3D.prototype.initPlus = function () {
  const G = this.g;
  // auras supplementaires (Malvera rouge/noir, forme Orage de Kael bleu/blanc/or, Mira lumiere douce)
  const AUR = {
    malvera: { core: [0.04, 0.0, 0.01], mid: [0.35, 0.02, 0.04], edge: [2.2, 0.35, 0.12], ink: [0.03, 0.0, 0.0], seed: 4.4 },
    orage: { core: [2.6, 2.8, 3.0], mid: [0.6, 1.6, 3.4], edge: [1.8, 1.5, 0.5], ink: [0.03, 0.05, 0.25], seed: 2.2 },
    mira: { core: [2.6, 2.4, 1.8], mid: [2.0, 1.5, 0.6], edge: [1.4, 0.9, 0.3], ink: [0.25, 0.12, 0.02], seed: 5.5 },
  };
  for (const k in AUR) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), auraMat(AUR[k])); m.renderOrder = 1; m.frustumCulled = false; m.visible = false; G.add(m); this.auras[k] = m; }
  // colonnes de lumiere (aura qui jaillit vers le ciel) : plan face camera place DERRIERE le personnage
  this.colonnes = {};
  const fCol = `${NOISE}
uniform vec3 uCol; uniform float uOp; uniform float uTime; varying vec2 vUv;
void main(){ float x = abs(vUv.x - 0.5) * 2.0; float n = fbm(vec2(vUv.x * 6.0, vUv.y * 10.0 - uTime * 4.0));
  float w = 0.55 + 0.35 * n; if (x > w) discard; float v = 1.0 - x / w;
  vec3 col = v > 0.7 ? vec3(1.5) : v > 0.3 ? uCol * 1.2 : uCol * 0.55;
  float a = (v > 0.25 ? 0.85 : 0.5) * uOp * smoothstep(1.0, 0.7, vUv.y) * smoothstep(0.0, 0.03, vUv.y);
  gl_FragColor = vec4(col, a); }`;
  for (const [k, c] of [['kael', [0.4, 0.8, 1.6]], ['malvera', [1.4, 0.15, 0.1]], ['vorax', [0.7, 0.2, 1.3]]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(...c) }, uOp: { value: 1 }, uTime: { value: 0 } }, vertexShader: vQuad, fragmentShader: fCol, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 0; m.frustumCulled = false; G.add(m); this.colonnes[k] = m;
  }
  // cercles magiques (pool de 5), deux anneaux tournant en sens oppose
  this.cercles = [];
  const tc = [texCercle(7), texCercle(19)];
  for (let i = 0; i < 5; i++) {
    const mk = (tex) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, uCol: { value: new THREE.Color(1, 1, 1) }, uOp: { value: 1 }, uRev: { value: 1 } }, vertexShader: vQuad, fragmentShader: fCercle, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.renderOrder = 2; m.frustumCulled = false; return m; };
    const grp = new THREE.Group(); const a = mk(tc[0]), b = mk(tc[1]); b.scale.setScalar(0.62); b.position.z = 0.01; grp.add(a, b); grp.visible = false; G.add(grp);
    this.cercles.push({ grp, a, b });
  }
  // bouclier hexagonal
  this.bouclier = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(1.6, 0.3, 0.2) }, uOp: { value: 1 }, uFis: { value: 0 }, uTime: { value: 0 }, uHit: { value: new THREE.Vector3() } }, vertexShader: vHex, fragmentShader: fHex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  this.bouclier.visible = false; this.bouclier.renderOrder = 4; G.add(this.bouclier);
  // explosions (pool de 4)
  this.boules = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.ShaderMaterial({ uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, c3: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uK: { value: 0 }, uTime: { value: 0 }, uOp: { value: 1 } }, vertexShader: vQuad2, fragmentShader: fBoule, transparent: true, depthWrite: false }));
    m.visible = false; m.renderOrder = 3; m.frustumCulled = false; G.add(m); this.boules.push(m);
  }
  // dome de lumiere du choc final
  this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(0.6, 0.6, 1.6) }, uOp: { value: 1 }, uTime: { value: 0 } }, vertexShader: vQuad2, fragmentShader: fDome, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  this.dome.visible = false; this.dome.renderOrder = 4; G.add(this.dome);
  // dragons d'energie
  this.dragons = {
    kael: new Dragon(G, { core: [2.8, 3.0, 3.2], mid: [0.5, 1.5, 3.4], edge: [0.15, 0.5, 1.8], ink: [0.02, 0.05, 0.22] }),
    vorax: new Dragon(G, { core: [1.2, 0.5, 2.0], mid: [0.12, 0.02, 0.22], edge: [1.6, 0.45, 2.6], ink: [0.02, 0.0, 0.04] }, 60, 10),
    malvera: new Dragon(G, { core: [2.2, 0.5, 0.2], mid: [0.12, 0.01, 0.02], edge: [1.8, 0.2, 0.1], ink: [0.02, 0.0, 0.0] }, 80, 12),
  };
  this.nc = 0; this.ne = 0;
};
const _raz0 = FX3D.prototype.raz;
FX3D.prototype.raz = function () {
  _raz0.call(this);
  for (const k in this.colonnes) this.colonnes[k].visible = false;
  for (const c of this.cercles) c.grp.visible = false;
  for (const b of this.boules) b.visible = false;
  this.bouclier.visible = false; this.dome.visible = false;
  for (const k in this.dragons) this.dragons[k].cacher();
  this.nc = 0; this.ne = 0;
};
// colonne d'aura (k : 0..1 hauteur deployee)
FX3D.prototype.colonne = function (nom, pos, t, k, rayon = 1.2, op = 1, camera = null) {
  const m = this.colonnes[nom]; if (k <= 0.01) return; m.visible = true; const cam = camera || this._cam;
  const h = 3 + k * 60; const c = new THREE.Vector3(pos.x, 0, pos.z);
  if (cam) { const d = new THREE.Vector3(cam.position.x - c.x, 0, cam.position.z - c.z).normalize(); c.addScaledVector(d, -0.9); m.rotation.set(0, Math.atan2(d.x, d.z), 0); }
  m.position.set(c.x, h / 2 - 0.2, c.z); m.scale.set(rayon * 2 * (0.5 + 0.5 * k), h, 1);
  m.material.uniforms.uTime.value = t; m.material.uniforms.uOp.value = op;
};
// cercle magique : pos, orientation (normale), rayon, revelation 0..1, couleur [r,g,b]
FX3D.prototype.cercle = function (pos, normale, rayon, rev, t, col, op = 1) {
  const c = this.cercles[this.nc++]; if (!c || rev <= 0) return; c.grp.visible = true; c.grp.position.copy(pos);
  c.grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normale.clone().normalize()); c.grp.scale.setScalar(rayon * 2);
  c.a.rotation.z = t * 0.8; c.b.rotation.z = -t * 1.4;
  for (const m of [c.a, c.b]) { m.material.uniforms.uCol.value.setRGB(...col); m.material.uniforms.uOp.value = op; m.material.uniforms.uRev.value = Math.min(1, EASE.out(clamp(rev)) * 1.05); }
};
FX3D.prototype.hexa = function (pos, rayon, t, op, fis = 0, hit = null, col = [1.6, 0.3, 0.2]) {
  const b = this.bouclier; b.visible = true; b.position.copy(pos); b.scale.setScalar(rayon);
  const u = b.material.uniforms; u.uOp.value = op; u.uFis.value = fis; u.uTime.value = t; u.uCol.value.setRGB(...col); if (hit) u.uHit.value.copy(hit);
};
const PALETTES = {
  feu: [[2.4, 2.4, 2.2], [2.0, 1.6, 0.4], [1.8, 0.7, 0.15], [0.9, 0.15, 0.08], [0.12, 0.02, 0.02]],
  bleu: [[2.6, 2.8, 3.0], [0.9, 1.9, 3.2], [0.3, 0.8, 2.4], [0.1, 0.25, 1.0], [0.02, 0.04, 0.2]],
  violet: [[2.4, 2.2, 3.0], [1.3, 0.6, 2.6], [0.6, 0.2, 1.6], [0.2, 0.04, 0.5], [0.03, 0.0, 0.08]],
  rouge: [[2.4, 1.6, 1.2], [1.8, 0.4, 0.15], [0.6, 0.05, 0.05], [0.1, 0.0, 0.02], [0.02, 0.0, 0.0]],
};
// explosion en aplats : boule qui grossit vite puis ralentit, puis s'amincit ; fumee ronde + debris + anneau au sol
FX3D.prototype.explosion = function (ev, t, camera) {
  const dt = t - ev.t0; const vie = ev.vie || 1.2; if (dt < 0 || dt > vie + 1.2) return;
  const b = this.boules[this.ne++]; const P = PALETTES[ev.pal || 'feu']; const T = ev.taille || 2;
  if (b && dt < vie) {
    b.visible = true; b.position.set(...ev.pos); const k = dt / vie;
    b.scale.setScalar(T * (0.25 + 0.75 * EASE.snap(clamp(k * 2.2))) * (1 + k * 0.25)); b.scale.y *= 0.85 + 0.3 * k;
    const u = b.material.uniforms; u.c0.value.setRGB(...P[0]); u.c1.value.setRGB(...P[1]); u.c2.value.setRGB(...P[2]); u.c3.value.setRGB(...P[3]); u.uInk.value.setRGB(...P[4]);
    u.uK.value = Math.pow(k, 1.4); u.uTime.value = t + (ev.seed || 0); u.uOp.value = 1;
  }
  if (camera && dt < 0.8) this.anneau(new THREE.Vector3(ev.pos[0], 0.08, ev.pos[2]), camera, 0.5 + EASE.out(clamp(dt / 0.8)) * T * 3, 0.3, 1 - clamp(dt / 0.8), [P[2][0] * 0.7, P[2][1] * 0.7, P[2][2] * 0.7], true, t);
  this.poussiere({ t0: ev.t0 + vie * 0.35, pos: [ev.pos[0], ev.pos[1] + T * 0.3, ev.pos[2]], n: ev.fumee || 8, vit: T * 1.2, taille: T * 0.5, vie: 1.6, seed: (ev.seed || 5) + 3, monte: 1.2, col: ev.colFumee || 0x4a3a44, op: 0.85 }, t);
  this.eclats({ t0: ev.t0, pos: ev.pos, n: ev.debris || 14, vit: T * 2.5, haut: T * 3, taille: 1, seed: (ev.seed || 5) + 9 }, t);
};
FX3D.prototype.domeLumiere = function (pos, r, t, op, col = [0.6, 0.6, 1.6]) {
  const d = this.dome; d.visible = true; d.position.copy(pos); d.scale.set(r, r * 0.8, r); d.material.uniforms.uOp.value = op; d.material.uniforms.uTime.value = t; d.material.uniforms.uCol.value.setRGB(...col);
};
// la poussiere ne doit jamais faire un "mur" gris : taille a l'ecran plafonnee, et plus transparente en plan large
const _finir0 = FX3D.prototype.finir;
FX3D.prototype.finir = function (camera) {
  if (camera) {
    const v = new THREE.Vector3(); const tanH = Math.tan(camera.fov * Math.PI / 360);
    for (let i = 0; i < this.nb; i++) {
      const b = this.bouffees[i]; if (!b || !b.visible) continue;
      const d = Math.max(0.1, v.copy(b.position).applyMatrix4(camera.matrixWorldInverse).z * -1);
      const frac = b.scale.x / (2 * d * tanH);           // fraction de la hauteur d'ecran
      if (frac > 0.16) { const k = 0.16 / frac; b.scale.multiplyScalar(k); }
      b.material.opacity *= 0.82;
    }
  }
  _finir0.call(this, camera);
};
