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
    const m = this.auras[nom]; if (amt <= 0.01) return;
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
