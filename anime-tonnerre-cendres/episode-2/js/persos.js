// Chargement des personnages VRM, recoloration des textures (palette originale de chaque personnage),
// materiaux toon + contours, echarpe simulee, expressions et synchronisation des levres.
import * as THREE from 'three';
import { GLTFLoader } from '../../lib/three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '../../lib/three-vrm.module.js';
import { toonMaterial, hullMaterial, majLumiere } from './toon.js';
import { DEG, clamp } from './util.js';
import { quats } from './poses.js';

const LAYER_LIGNES = 1; // objets qui recoivent les traits interieurs (passe normales)

function hexRGB(h) { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; }

// "Gradient map" : la luminance de la texture d'origine choisit une couleur dans un degrade.
// Donne des aplats propres et une palette entierement originale.
function recolor(tex, stops, { gamma = 1, keepLight = 0 } = {}) {
  const img = tex.image;
  const w = img.width, h = img.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h); const p = d.data;
  // bornes de luminance (pixels opaques)
  const hist = new Uint32Array(256); let n = 0;
  for (let i = 0; i < p.length; i += 16) if (p[i + 3] > 128) { hist[Math.round(0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2])]++; n++; }
  let lo = 0, hi = 255, acc = 0;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.02) { lo = i; break; } }
  acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.02) { hi = i; break; } }
  if (hi - lo < 10) hi = lo + 10;
  const cols = stops.map(([t, hx]) => [t, hexRGB(hx)]);
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    let t = Math.pow(clamp((i - lo) / (hi - lo)), gamma);
    let k = 0; while (k < cols.length - 2 && t > cols[k + 1][0]) k++;
    const [t0, c0] = cols[k], [t1, c1] = cols[k + 1];
    const f = clamp((t - t0) / (t1 - t0 || 1));
    for (let j = 0; j < 3; j++) lut[i * 3 + j] = c0[j] + (c1[j] - c0[j]) * f;
  }
  for (let i = 0; i < p.length; i += 4) {
    const l = Math.round(0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]);
    for (let j = 0; j < 3; j++) p[i + j] = lut[l * 3 + j] * (1 - keepLight) + p[i + j] * keepLight;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

// Posterise legerement une texture (moins de degrades "aerographe", plus d'aplats).
function posterize(tex, levels = 6, mix = 0.55) {
  const img = tex.image; const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height); const p = d.data;
  for (let i = 0; i < p.length; i += 4) for (let j = 0; j < 3; j++) {
    const v = p[i + j] / 255; const q = Math.round(v * levels) / levels;
    p[i + j] = 255 * (v * (1 - mix) + q * mix);
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}

const HEAD_FLIP = new THREE.Matrix4().makeRotationY(Math.PI);

export class Perso {
  constructor(nom, def) {
    this.nom = nom; this.def = def;
    this.mats = []; this.hulls = []; this.matsPar = {};
    this.expr = {}; this.root = new THREE.Group();
    this.headInv = new THREE.Matrix4(); this.headQInv = new THREE.Quaternion();
    this.restPos = null;
  }

  async charger(url) {
    const loader = new GLTFLoader();
    loader.register((p) => new VRMLoaderPlugin(p));
    const gltf = await loader.loadAsync(url);
    const vrm = gltf.userData.vrm;
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    VRMUtils.rotateVRM0(vrm);
    this.vrm = vrm;
    vrm.scene.traverse((o) => { o.frustumCulled = false; });
    this.root.add(vrm.scene);
    this._materiaux();
    this.head = vrm.humanoid.getRawBoneNode('head');
    this.bones = {};
    for (const b of Object.keys(vrm.humanoid.humanBones)) this.bones[b] = vrm.humanoid.getNormalizedBoneNode(b);
    this.hipsRest = this.bones.hips.position.clone();
    if (vrm.lookAt) vrm.lookAt.autoUpdate = false;
    return this;
  }

  _materiaux() {
    const def = this.def; const cache = new Map();
    const meshes = [];
    this.vrm.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const mesh of meshes) {
      let src = Array.isArray(mesh.material) ? mesh.material.find((m) => !m.isOutline) : mesh.material;
      if (Array.isArray(mesh.material)) {
        // retire le contour MToon (on fait le notre)
        const idx = mesh.material.indexOf(src);
        mesh.geometry = mesh.geometry.clone();
        mesh.geometry.groups = mesh.geometry.groups.filter((g) => g.materialIndex === idx).map((g) => ({ ...g, materialIndex: 0 }));
        if (mesh.geometry.groups.length <= 1) mesh.geometry.clearGroups();
      }
      const name = src.name || '';
      let mat = cache.get(src);
      if (!mat) {
        let kind = 0;
        if (/_EYE/.test(name)) kind = 3;
        else if (/Face_00_SKIN/.test(name)) kind = 1;
        else if (/_FACE/.test(name)) kind = 3;
        else if (/HAIR/.test(name)) kind = 2;
        let map = src.map || null;
        const rule = (def.recolor || []).find((r) => r.re.test(name));
        if (map && rule) map = recolor(map, rule.stops, rule);
        else if (map && (kind === 1 || /Body_00_SKIN/.test(name))) map = posterize(map, 7, 0.5);
        if (map) { map.colorSpace = THREE.NoColorSpace; map.needsUpdate = true; }
        mat = toonMaterial({
          map, kind, alphaTest: src.alphaTest || 0, transparent: !!src.transparent,
          side: src.side, shift: kind === 2 ? 0.05 : 0.0, fringe: def.fringe ?? 0.14,
        });
        mat.depthWrite = src.depthWrite;
        mat.name = name;
        if (rule && rule.color) mat.uniforms.color.value.set(rule.color);
        cache.set(src, mat);
        this.mats.push(mat);
        const cat = /_EYE/.test(name) ? (/Iris/.test(name) ? 'iris' : 'eye') : kind === 2 ? 'hair' : /CLOTH/.test(name) ? 'cloth' : kind === 1 ? 'face' : /SKIN/.test(name) ? 'skin' : 'faceparts';
        (this.matsPar[cat] ||= []).push(mat);
        mat.userData.src = { map, alphaTest: src.alphaTest || 0, opaque: !src.transparent, kind, cat };
        if (map && map.image) {
          if (kind === 1) this.texVisage = { mat, map };
          if (/Tops/.test(name)) this.texHaut = { mat, map };
          if (kind === 2 && def.recolorForme && src.map) (this.texCheveux ||= []).push({ mat, map, forme: recolor(src.map, def.recolorForme) });
        }
      }
      mesh.material = mat;
      mesh.renderOrder = mat.transparent ? 2 : 0;
      const info = mat.userData.src;
      if (info.cat !== 'eye' && info.cat !== 'iris' && info.cat !== 'faceparts') mesh.layers.enable(LAYER_LIGNES);
      // coque de contour (pas sur les yeux / cils / bouche)
      if ((info.kind === 0 || info.kind === 2 || info.kind === 1) && info.opaque && mesh.isSkinnedMesh) {
        const w = info.kind === 1 ? 2.2 : info.kind === 2 ? 3.4 : 3.6;
        const hm = hullMaterial(info.map, info.alphaTest, w * (this.def.ligne || 1));
        const hull = new THREE.SkinnedMesh(mesh.geometry, hm);
        hull.bind(mesh.skeleton, mesh.bindMatrix);
        hull.morphTargetInfluences = mesh.morphTargetInfluences;
        hull.morphTargetDictionary = mesh.morphTargetDictionary;
        hull.frustumCulled = false;
        hull.layers.set(0);
        mesh.parent.add(hull);
        this.hulls.push(hull);
      }
    }
  }

  // Applique une pose : { bones: {nom:[x,y,z] en degres}, hips:[x,y,z] decalage en metres }
  appliquer(pose) {
    const e = new THREE.Euler();
    for (const k in this.bones) this.bones[k].quaternion.identity();
    if (!pose.q) pose = quats(pose);
    for (const k in pose.q) { const b = this.bones[k]; if (b) b.quaternion.copy(pose.q[k]); }
    const h = pose.hips || [0, 0, 0];
    this.bones.hips.position.set(this.hipsRest.x + h[0], this.hipsRest.y + h[1], this.hipsRest.z + h[2]);
  }

  setExpr(o) {
    const em = this.vrm.expressionManager; if (!em) return;
    for (const k of ['angry', 'happy', 'sad', 'surprised', 'relaxed', 'blink', 'aa', 'ih', 'ou', 'ee', 'oh', 'blinkLeft', 'blinkRight']) em.setValue(k, clamp(o[k] || 0));
  }

  regarder(cible) { // cible: Vector3 monde ou null
    if (!this.vrm.lookAt) return;
    if (cible) { this.vrm.lookAt.lookAt(cible); } else { this.vrm.lookAt.reset?.(); }
  }

  maj(dt, camera) {
    this.vrm.update(dt);
    // repere de la tete, tourne pour que +Z regarde devant le visage
    this.head.updateMatrixWorld(true);
    const m = new THREE.Matrix4().multiplyMatrices(this.head.matrixWorld, HEAD_FLIP);
    this.headInv.copy(m).invert();
    const q = new THREE.Quaternion(); m.decompose(new THREE.Vector3(), q, new THREE.Vector3());
    this.headQInv.copy(q).invert();
    majLumiere(this.mats, camera, this.headInv, this.headQInv);
  }

  // ---------- degats de combat (textures peintes, niveaux 0..3) ----------
  _prepDegats() {
    const R = (a) => { let x = Math.sin(a * 91.7) * 43758.5; return x - Math.floor(x); };
    const peindre = (src, fn) => {
      const img = src.image; const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0); fn(g, c.width, c.height);
      const t = new THREE.CanvasTexture(c); t.flipY = src.flipY; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
    };
    const coupure = (g, x, y, L, a, w = 3) => { g.strokeStyle = 'rgba(150,20,30,0.95)'; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); g.strokeStyle = 'rgba(60,5,15,0.9)'; g.lineWidth = w * 0.4; g.stroke(); };
    const bleu = (g, x, y, r) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(120,70,120,0.45)'); rg.addColorStop(1, 'rgba(120,70,120,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    const sale = (g, W, H, n, seed) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(60,45,50,${0.08 + R(seed + i) * 0.12})`; g.beginPath(); g.ellipse(R(seed + i * 3) * W, R(seed + i * 7) * H, 4 + R(i) * 14, 3 + R(i + 1) * 8, R(i + 2) * 3, 0, 7); g.fill(); } };
    const filet = (g, x0, y0, L, w) => { g.fillStyle = 'rgba(170,20,30,0.95)'; g.beginPath(); g.moveTo(x0 - w, y0); g.quadraticCurveTo(x0 + w * 0.4, y0 + L * 0.5, x0 + w * 0.2, y0 + L); g.quadraticCurveTo(x0 + w * 1.6, y0 + L * 0.5, x0 + w, y0); g.fill(); g.beginPath(); g.arc(x0 + w * 0.6, y0 + L, w * 0.9, 0, 7); g.fill(); };
    this.degatsTex = { visage: [], haut: [] };
    if (this.texVisage) {
      const m = this.texVisage.map;
      for (let n = 0; n < 4; n++) this.degatsTex.visage.push(n === 0 ? m : peindre(m, (g, W, H) => {
        const k = W / 512;
        sale(g, W, H * 0.8, n * 10, 7);
        coupure(g, 352 * k, 318 * k, 22 * k, -0.5, 3 * k);                   // joue
        if (n >= 2) { coupure(g, 196 * k, 158 * k, 26 * k, 0.3, 3 * k); bleu(g, 150 * k, 300 * k, 34 * k); }   // front, bleu
        if (n >= 3) { filet(g, 292 * k, 388 * k, 70 * k, 4 * k); coupure(g, 120 * k, 250 * k, 18 * k, 1.2, 2.5 * k); }  // filet de sang au coin de la bouche
        if (this.def.marques && n === 3) {}
      }));
      if (this.def.marques) this.marquesTex = peindre(this.degatsTex.visage[3] || m, (g, W) => {
        const k = W / 512; g.strokeStyle = 'rgba(140,235,255,1)'; g.lineWidth = 5 * k; g.lineJoin = 'miter';
        for (const s of [-1, 1]) { const cx = 256 * k + s * 120 * k; g.beginPath(); g.moveTo(cx - s * 10 * k, 300 * k); g.lineTo(cx + s * 20 * k, 330 * k); g.lineTo(cx, 345 * k); g.lineTo(cx + s * 34 * k, 380 * k); g.stroke(); }
        g.beginPath(); g.moveTo(256 * k, 120 * k); g.lineTo(240 * k, 160 * k); g.lineTo(262 * k, 168 * k); g.lineTo(248 * k, 205 * k); g.stroke();
      });
    }
    if (this.texHaut) {
      const m = this.texHaut.map;
      for (let n = 0; n < 4; n++) this.degatsTex.haut.push(n === 0 ? m : peindre(m, (g, W, H) => {
        sale(g, W, H, n * 25, 31);
        for (let i = 0; i < n * 3; i++) { // dechirures : trous sombres en dents de scie
          const x = (0.15 + R(i * 5 + 1) * 0.7) * W, y = (0.5 + R(i * 5 + 2) * 0.45) * H, r = (0.02 + R(i * 5 + 3) * 0.03) * W;
          g.fillStyle = 'rgba(25,12,20,0.95)'; g.beginPath();
          for (let a = 0; a < 12; a++) { const rr = r * (a % 2 ? 0.45 : 1); g.lineTo(x + Math.cos(a / 12 * 6.283) * rr * 1.6, y + Math.sin(a / 12 * 6.283) * rr); }
          g.fill();
        }
      }));
    }
  }
  degats(n, marques = false) {
    if (!this.degatsTex) this._prepDegats();
    n = Math.max(0, Math.min(3, n | 0));
    if (this.texVisage) { const t = marques && this.marquesTex ? this.marquesTex : this.degatsTex.visage[n]; const u = this.texVisage.mat.uniforms.map; if (u.value !== t) u.value = t; }
    if (this.texHaut) { const t = this.degatsTex.haut[n]; const u = this.texHaut.mat.uniforms.map; if (u.value !== t) u.value = t; }
  }
  // cheveux de la forme transformee (autre degrade de couleurs)
  forme(k) { for (const c of this.texCheveux || []) c.mat.uniforms.map.value = k > 0.5 ? c.forme : c.map; }
  // vent : les meches (spring bones) sont soufflees dans une direction
  vent(dir, force) {
    const sb = this.vrm.springBoneManager; if (!sb) return;
    if (!this._grav) { this._grav = []; for (const j of sb.joints) this._grav.push([j, j.settings.gravityDir.clone(), j.settings.gravityPower]); }
    for (const [j, d0, p0] of this._grav) {
      if (force > 0) { j.settings.gravityDir.copy(dir).normalize(); j.settings.gravityPower = force; } else { j.settings.gravityDir.copy(d0); j.settings.gravityPower = p0; }
    }
  }
  // accessoires attaches a la tete (masque, cornes)
  accessoires() {
    const head = this.vrm.humanoid.getRawBoneNode('head'); const d = this.def;
    if (d.masque) {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      g.fillStyle = d.masque.couleur; g.fillRect(0, 0, 256, 256);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0, 256, 70);
      g.fillStyle = d.masque.yeux; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 18, 120); g.lineTo(128 + s * 70, 104); g.lineTo(128 + s * 62, 128); g.closePath(); g.fill(); }
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(96 + i * 22, 180); g.lineTo(96 + i * 22, 214); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
      const geo = new THREE.SphereGeometry(0.105, 24, 16, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.18, Math.PI * 0.62);
      const m = new THREE.Mesh(geo, toonMaterial({ map: t, side: THREE.DoubleSide })); m.material.uniforms.uKind.value = 0;
      const h = new THREE.Mesh(geo, hullMaterial(null, 0, 3.0));
      const grp = new THREE.Group(); grp.add(m, h); grp.position.set(0, 0.075, -0.012); grp.rotation.y = Math.PI; grp.scale.set(1.0, 1.08, 1.05);
      m.layers.enable(LAYER_LIGNES); m.layers.enable(2); head.add(grp); this.mats.push(m.material); this.masque = grp;
      // l'oeil du masque brille
      m.material.uniforms.uEmissive.value.set(0, 0, 0);
    }
    if (d.cornes) {
      const geo = new THREE.ConeGeometry(0.022, 0.16, 10); geo.translate(0, 0.08, 0);
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(geo, toonMaterial({ color: d.cornes })); const h = new THREE.Mesh(geo, hullMaterial(null, 0, 2.6));
        const grp = new THREE.Group(); grp.add(m, h); grp.position.set(s * 0.065, 0.16, 0.0); grp.rotation.set(-0.35, 0, -s * 0.45);
        m.layers.enable(LAYER_LIGNES); m.layers.enable(2); head.add(grp); this.mats.push(m.material);
      }
    }
  }

  // Couleur de lueur (transformation) sur cheveux / yeux
  lueur(cat, k, col) { for (const m of this.matsPar[cat] || []) { m.uniforms.uGlow.value = k; if (col) m.uniforms.uGlowCol.value.set(col); } }
  emissif(cat, col) { for (const m of this.matsPar[cat] || []) m.uniforms.uEmissive.value.set(col); }

  positionOs(nom, out = new THREE.Vector3()) { return this.vrm.humanoid.getRawBoneNode(nom).getWorldPosition(out); }
}

// Echarpe : chaine de points (Verlet) attachee au cou, rendue comme un ruban toon.
export class Echarpe {
  constructor(perso, { n = 16, len = 1.5, largeur = 0.11, couleur = 0xc8202a } = {}) {
    this.p = perso; this.n = n; this.seg = len / (n - 1); this.w = largeur;
    this.pts = []; this.old = [];
    for (let i = 0; i < n; i++) { this.pts.push(new THREE.Vector3()); this.old.push(new THREE.Vector3()); }
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 2 * 3); this.nor = new Float32Array(n * 2 * 3);
    const uv = new Float32Array(n * 2 * 2); const idx = [];
    for (let i = 0; i < n; i++) { uv.set([0, i / (n - 1), 1, i / (n - 1)], i * 4); if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.mat = toonMaterial({ color: couleur, side: THREE.DoubleSide, kind: 0 });
    this.mat.uniforms.uShift.value = -0.1;
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false;
    this.mesh.layers.enable(LAYER_LIGNES);
    // tour de cou
    const tg = new THREE.TorusGeometry(0.075, 0.032, 8, 20);
    this.col = new THREE.Mesh(tg, this.mat); this.col.layers.enable(LAYER_LIGNES);
    this.colHull = new THREE.Mesh(tg, hullMaterial(null, 0, 3.4));
    this.init = false; this.vent = new THREE.Vector3(-1.2, 0.2, -0.6);
  }
  ajouter(scene) { scene.add(this.mesh, this.col, this.colHull); }
  visible(v) { this.mesh.visible = this.col.visible = this.colHull.visible = v; }

  maj(dt, t) {
    const P = this.p, neck = P.vrm.humanoid.getRawBoneNode('neck'), chest = P.vrm.humanoid.getRawBoneNode('upperChest') || P.vrm.humanoid.getRawBoneNode('chest');
    chest.updateMatrixWorld(true);
    const q = new THREE.Quaternion(); chest.getWorldQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q); // les os bruts VRM0 regardent vers -Z
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
    const nk = neck.getWorldPosition(new THREE.Vector3());
    const A = nk.clone().addScaledVector(up, -0.035).addScaledVector(fwd, -0.075).addScaledVector(right, 0.03);
    // collier
    this.col.position.copy(nk).addScaledVector(up, -0.03).addScaledVector(fwd, -0.005);
    this.col.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 + 0.25));
    this.colHull.position.copy(this.col.position); this.colHull.quaternion.copy(this.col.quaternion);
    const pts = this.pts, old = this.old, n = this.n;
    if (!this.init || dt > 0.5) {
      for (let i = 0; i < n; i++) { pts[i].copy(A).addScaledVector(fwd, -this.seg * i * 0.7).addScaledVector(up, -this.seg * i * 0.7); old[i].copy(pts[i]); }
      this.init = true;
    }
    const sub = 4, h = dt / sub;
    const chestP = chest.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, -0.02);
    const hipsP = P.vrm.humanoid.getRawBoneNode('hips').getWorldPosition(new THREE.Vector3());
    const headP = P.vrm.humanoid.getRawBoneNode('head').getWorldPosition(new THREE.Vector3()).addScaledVector(up, 0.08);
    const cols = [[chestP, 0.17], [hipsP, 0.17], [headP, 0.13]];
    const tmp = new THREE.Vector3();
    for (let s = 0; s < sub; s++) {
      const tt = t + s * h;
      const gust = 1 + 0.6 * Math.sin(tt * 2.3) + 0.4 * Math.sin(tt * 5.1 + 1.3);
      for (let i = 2; i < n; i++) {
        const p = pts[i], o = old[i];
        tmp.subVectors(p, o).multiplyScalar(0.965);
        o.copy(p);
        p.add(tmp);
        const k = i / n;
        p.y -= 9.8 * h * h * 0.55;
        p.addScaledVector(this.vent, h * h * gust * (0.6 + k) * 6);
        p.x += Math.sin(tt * 7 + i * 0.7) * h * h * 8 * k; p.y += Math.cos(tt * 9 + i * 0.5) * h * h * 6 * k;
      }
      pts[0].copy(A); pts[1].copy(A).addScaledVector(fwd, -this.seg * 0.8).addScaledVector(up, -this.seg * 0.3);
      for (let it = 0; it < 6; it++) {
        for (let i = 1; i < n; i++) {
          const a = pts[i - 1], b = pts[i];
          tmp.subVectors(b, a); const d = tmp.length() || 1e-6; const diff = (d - this.seg) / d;
          if (i <= 1) b.addScaledVector(tmp, -diff); else if (i === 2) b.addScaledVector(tmp, -diff);
          else { a.addScaledVector(tmp, diff * 0.5); b.addScaledVector(tmp, -diff * 0.5); }
        }
        for (let i = 2; i < n; i++) for (const [c, r] of cols) {
          tmp.subVectors(pts[i], c); const d = tmp.length();
          if (d < r) pts[i].addScaledVector(tmp, (r - d) / (d || 1e-6));
        }
        pts[0].copy(A);
      }
    }
    // ruban
    const tan = new THREE.Vector3(), side = new THREE.Vector3(), nor = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      tan.subVectors(b, a).normalize();
      side.copy(right).addScaledVector(tan, -right.dot(tan));
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
      const tw = Math.sin(t * 3 + i * 0.45) * 0.5 * (i / n);
      side.applyAxisAngle(tan, tw);
      nor.crossVectors(side, tan).normalize();
      const w = this.w * (i === 0 ? 0.6 : 1) * 0.5;
      const p = pts[i];
      this.pos.set([p.x - side.x * w, p.y - side.y * w, p.z - side.z * w, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w], i * 6);
      this.nor.set([nor.x, nor.y, nor.z, nor.x, nor.y, nor.z], i * 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.normal.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }
}
