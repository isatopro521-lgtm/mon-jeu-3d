// Episode 2 — decoupage plan par plan. Chaque plan : nom (=> t0/t1 lus dans cues.js), lieu, f(S), apres(S), dessin2D(S).
// Conventions : Kael (bleu) a gauche tourne vers +X (yaw 90) ; adversaires a droite tournes vers -X (yaw -90).
import * as THREE from 'three';
import { Piste, POSES, variante, miroir, ajoute } from './poses.js';
import { EASE, clamp, lerp, smooth, remap, noise1, rng, DEG } from './util.js';
import { LUM } from './toon.js';
import { T0, T1 } from './cues.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const camA = new THREE.PerspectiveCamera(30, 1080 / 960, 0.05, 400);
const camB = new THREE.PerspectiveCamera(30, 1080 / 960, 0.05, 400);
const pulse = (t, f = 6) => 0.5 + 0.5 * Math.sin(t * f);
const P = (c) => new Piste(c);

POSES.accroupi = variante('garde', {}, [0, -0.3, 0]);
POSES.genouM = miroir(POSES.genou);
POSES.marche = variante('defi', { leftUpperLeg: { a: [0.08, -0.95, 0.3], b: [0, 0, 1] }, leftLowerLeg: [15, 0, 0], rightUpperLeg: { a: [-0.08, -0.95, -0.25], b: [0, 0, 1] }, rightLowerLeg: [20, 0, 0] });
POSES.poseRidicule = variante('sphereHaut', { leftUpperArm: { a: [0.7, 0.6, 0.2], b: [0, 0, 1] }, leftLowerArm: [0, -20, 0], head: [-14, 0, 10] });
POSES.chute = variante('projete', {}, [0, 0, 0]);

// ------------------------------------------------------------------ aides
const COL = { kael: [0.6, 0.95, 1.8], vorax: [1.3, 0.5, 2.0], malvera: [2.0, 0.35, 0.2], mira: [2.0, 1.6, 0.8] };
function pluie(S, k = 1, monte = false) {
  if (k <= 0) return; const g = S.fx2.c; const f = Math.floor(S.t * 24); const R = rng(1000 + f);
  g.strokeStyle = 'rgba(190,205,255,0.5)'; g.lineCap = 'round';
  for (let i = 0; i < 130 * k; i++) { const x = R() * 1300 - 110, y = R() * 2000 - 40, L = 40 + R() * 70; g.lineWidth = 1 + R() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.15 * L, y + (monte ? -L : L)); g.stroke(); }
}
function braises(S, k, col, seed = 3, monte = 1) { S.fx2.braises(S.t, k, { col, seed, n: 45, monte }); }
function impactFrame(S, t0, n = 3, inverse = true) {
  const d = S.lt - t0; if (d < 0 || d >= n / 24) return;
  const i = Math.floor(d * 24); S.post.uImpact.value = 1; S.post.uInvert.value = inverse && i % 2 === 0 ? 1 : 0;
}
function flashCouleur(S, t0, col, d = 0.12) { const x = S.lt - t0; if (x >= 0 && x < d) { S.post.uFlash.value = 0.85 * (1 - x / d); S.post.uFlashCol.value.setRGB(...col); } }
function eclairCiel(S, t0, x = 820, seed = 5, col = '#c9b8ff') {
  const d = S.lt - t0; if (d < 0 || d > 0.25) return;
  S.post.uFlash.value = Math.max(S.post.uFlash.value, d < 0.08 ? 0.5 : 0.2 * (1 - d / 0.25));
  if (d < 0.17) S.fx2.eclair(x, -20, x - 160, 560, seed, { w: 7, prof: 6, branches: 4, col });
}
function projOs(S, nom, os, cam) { return S.fx2.proj(S.persos[nom].positionOs(os), cam || S.camera); }
function corpsPts(S, nom, cam) { return ['head', 'chest', 'leftHand', 'rightHand', 'leftLowerArm', 'rightLowerArm', 'hips', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot'].map((o) => projOs(S, nom, o, cam)); }
function arrets(impacts, d = 3 / 24) { let dec = 0; return impacts.map((a) => { const s = [a + dec, a + dec + d, 0]; dec += d; return s; }); }
function camTete(S, nom, decal, vise = [0, 0, 0], fov = 30, roll = 0, cam) {
  const h = S.persos[nom].positionOs('head'); h.y += 0.07;
  const c = cam || S.camera; const p = S.persos[nom].root; const yaw = p.rotation.y;
  const f = V(Math.sin(yaw), 0, Math.cos(yaw)), l = V(Math.cos(yaw), 0, -Math.sin(yaw));
  c.position.copy(h).addScaledVector(l, decal[0]).addScaledVector(f, decal[2]); c.position.y += decal[1];
  c.up.set(0, 1, 0); c.lookAt(h.clone().addScaledVector(l, vise[0]).addScaledVector(f, vise[2]).add(V(0, vise[1], 0)));
  c.rotateZ(roll * DEG); c.fov = fov; c.updateProjectionMatrix();
  return h;
}
function fantome(S, nom, piste, debut, fin, col, n = 3, pas = 0.045) { if (S.tw > debut && S.tw < fin) S.fantomes.push({ perso: nom, piste, t: S.tw, n, pas, col, op: 0.5 }); }
// trainee (smear) : du point d'arrivee vers l'arriere, dans la direction du coup (monde)
function smear(S, nom, os, dir, len, col, w = 46, a = 0.8) {
  const p = S.persos[nom].positionOs(os); const pts = [];
  for (let i = 0; i <= 8; i++) pts.push(S.fx2.proj(p.clone().addScaledVector(dir, -len * (1 - i / 8)), S.camera));
  S.fx2.smear(pts, col, w, a);
}
function etoile(S, pos, taille, seed, col = '#bfe6ff') { const p = S.fx2.proj(pos, S.camera); if (p.z < 1) S.fx2.etincelle(p.x, p.y, taille, seed, { col }); return p; }
function onoma(S, t0, d, txt, x, y, taille, opts) { const k = (S.lt - t0) / d; S.fx2.onomatopee(txt, x, y, taille, k, opts); }
function sousCoup(S, t0, nom, os, dir, seed, noir = false) { const k = (S.lt - t0) / 0.5; if (k > 0 && k < 1) { const p = projOs(S, nom, os); S.fx2.sang(p.x, p.y, dir, k, seed, { n: 4, noir: noir || S.post.uInvert.value > 0.5 }); } }
function solLueur(S, pos, col, r = 5) { const u = S.decor.solMat.uniforms; u.uGlowPos.value.set(...pos); u.uGlowCol.value.setRGB(...col); u.uGlowR.value = r; }
function grade(S, { sat = 1.12, tint = null, amt = 0, vig = 0.35, bloom = 0.9, dark = 0, leak = 0, leakCol = null } = {}) {
  const u = S.post; u.uSat.value = sat; u.uVig.value = vig; u.uBloom.value = bloom; u.uDark.value = dark;
  if (tint) { u.uTint.value.setRGB(...tint); u.uTintAmt.value = amt; }
  if (leak) { u.uLeak.value = leak; if (leakCol) u.uLeakCol.value.setRGB(...leakCol); }
}
function nuitVille(S) { LUM.key.set(-0.3, 0.7, 0.6).normalize(); LUM.keyCol.setRGB(0.72, 0.78, 1.0); LUM.shadeCol.setRGB(0.34, 0.32, 0.58); LUM.rim.set(0.2, 0.3, -1).normalize(); LUM.rimCol.setRGB(1.3, 0.45, 1.1); LUM.rimAmt = 1.4; grade(S, { sat: 1.15, vig: 0.45, bloom: 1.0 }); }
function crepuscule(S) { LUM.key.set(-0.5, 0.55, 0.65).normalize(); LUM.keyCol.setRGB(1.05, 0.88, 0.78); LUM.shadeCol.setRGB(0.5, 0.4, 0.62); LUM.rim.set(0.1, 0.3, -1).normalize(); LUM.rimCol.setRGB(1.4, 0.7, 0.4); LUM.rimAmt = 1.3; grade(S, { sat: 1.1, vig: 0.4 }); }
function couchant(S) { LUM.key.set(-0.3, 0.5, 0.8).normalize(); LUM.keyCol.setRGB(1.1, 0.92, 0.8); LUM.shadeCol.setRGB(0.55, 0.42, 0.62); LUM.rim.set(0.0, 0.25, -1).normalize(); LUM.rimCol.setRGB(1.6, 0.9, 0.5); LUM.rimAmt = 1.6; grade(S, { sat: 1.12, vig: 0.38, leak: 0.25, leakCol: [1, 0.6, 0.3] }); }
// aura a plusieurs couches : flammes (shader) + etincelles qui montent + lueur au sol ; niveau 0..3
function auraForte(S, nom, cle, niveau, taille = 1) {
  const p = S.persos[nom]; S.fx3.aura(cle, p, S.camera, S.t, clamp(0.25 + niveau * 0.25), taille * (0.85 + niveau * 0.22));
  if (niveau >= 3) S.fx3.colonne(nom === 'malvera' ? 'malvera' : nom === 'vorax' ? 'vorax' : 'kael', p.positionOs('hips'), S.t, 1, 0.8, 0.35, S.camera);
}
function etincellesMontent(S, nom, col, n = 16, seed = 1) {
  const g = S.fx2.c; const c = projOs(S, nom, 'chest'); const R = rng(seed);
  for (let i = 0; i < n; i++) { const ph = (S.t * (0.8 + R()) + R()) % 1; const x = c.x + (R() - 0.5) * 340, y = c.y + 260 - ph * 700; g.fillStyle = `rgba(${col},${1 - ph})`; g.fillRect(x, y, 4, 10 + R() * 14); }
}


// cadrage automatique de deux personnages dans le format vertical (le champ horizontal est etroit :
// on compose en profondeur, par-dessus l'epaule de "a", et on recule jusqu'a ce que les deux tetes tiennent)
const _v1 = new THREE.Vector3();
function cadre2(S, a, b, { phi = 55, cote = 1, haut = 0.08, fov = 32, marge = 0.36, drift = 0, roll = 0, focus = 0.55, dmin = 1.4, vise = -0.08 } = {}) {
  const ha = S.persos[a].positionOs('head'), hb = S.persos[b].positionOs('head');
  const mid = ha.clone().lerp(hb, focus);
  const ax = V(hb.x - ha.x, 0, hb.z - ha.z); if (ax.lengthSq() < 1e-6) ax.set(1, 0, 0); ax.normalize();
  const perp = V(-ax.z, 0, ax.x).multiplyScalar(cote);
  const ph = (phi + drift * S.lt) * DEG; const dir = perp.clone().multiplyScalar(Math.cos(ph)).addScaledVector(ax, -Math.sin(ph)).normalize();
  const c = S.camera; c.fov = fov; c.aspect = 1080 / 1920; c.updateProjectionMatrix();
  for (let D = dmin; D < 30; D += 0.2) {
    c.position.copy(mid).addScaledVector(dir, D); c.position.y += haut; c.up.set(0, 1, 0); c.lookAt(mid.x, mid.y + vise, mid.z); c.rotateZ(roll * DEG); c.updateMatrixWorld();
    let ok = true; for (const h of [ha, hb]) { _v1.copy(h).project(c); if (Math.abs(_v1.x) > marge * 2 || _v1.y > 0.85 || _v1.y < -0.7 || _v1.z > 1) ok = false; }
    if (ok) break;
  }
}


// gros plan sur le visage, camera devant le personnage (dy < 0 : contre-plongee, pour une tete baissee)
function camVisage(S, nom, dist = 0.6, dy = 0, cote = 0.25, fov = 30, roll = 0) {
  const p = S.persos[nom]; const h = p.positionOs('head'); const yaw = p.root.rotation.y;
  const f = V(Math.sin(yaw), 0, Math.cos(yaw)), l = V(Math.cos(yaw), 0, -Math.sin(yaw));
  const c = S.camera; c.position.copy(h).addScaledVector(f, dist).addScaledVector(l, cote * dist); c.position.y += 0.06 + dy;
  c.up.set(0, 1, 0); c.lookAt(h.x + f.x * 0.06, h.y + 0.05, h.z + f.z * 0.06); c.rotateZ(roll * DEG); c.fov = fov; c.updateProjectionMatrix();
}

// ------------------------------------------------------------------ pistes
const K0 = [-2.6, 0, 0], O0 = [2.6, 0, 0];
const pkMarche = P([[0, 'defi', 'io', { pos: [-3.4, 0, 1.0], yaw: 90 }], [0.35, 'marche', 'io', { pos: [-3.2, 0, 1.0] }], [0.7, 'defi', 'io', { pos: [-3.0, 0, 1.0] }], [1.05, 'marche', 'io', { pos: [-2.8, 0, 1.0] }], [1.4, 'garde', 'back', { pos: [-2.6, 0, 1.0] }], [3, 'garde']]);
const pkDefi = P([[0, 'defi', 'io', { pos: [-2.6, 0, 1.0], yaw: 90 }], [5, 'defi']]);
const prArrive = P([[0, 'saut', 'io', { pos: [2.2, 4.5, -0.6], yaw: -90 }], [1.15, 'accroupi', 'in', { pos: [2.2, 0, -0.6] }], [1.5, 'gardeM', 'back'], [4, 'gardeM']]);
const pzArrive = P([[0, 'saut', 'io', { pos: [2.4, 5.0, 1.6], yaw: -110 }], [1.4, 'accroupi', 'in', { pos: [2.4, 0, 1.6] }], [1.7, 'garde', 'back'], [4, 'garde']]);
const prPose = P([[0, 'gardeM', 'io', { pos: [2.2, 0, -0.6], yaw: -90 }], [0.3, 'poseRidicule', 'back'], [3.4, 'poseRidicule']]);
const pzPose = P([[0, 'garde', 'io', { pos: [2.4, 0, 1.6], yaw: -110 }], [0.3, variante('pied', {}, [0, 0, 0]), 'back'], [3.0, variante('pied', {}, [0, 0, 0])]]);
// combat 1
const pk_c1a = P([[0, 'garde', 'io', { pos: [-1.2, 0, 0.4], yaw: 90 }], [0.35, 'accroupi', 'snap', { pos: [-1.3, 0, 0.8] }], [0.55, 'armer', 'out', { pos: [-1.1, 0, 0.5] }], [0.7, 'poing', 'snap', { pos: [-0.85, 0, 0.3] }], [1.3, 'poing']]);
const pr_c1a = P([[0, 'armer', 'io', { pos: [0.9, 0, 0.2], yaw: -90 }], [0.2, 'poing', 'snap', { pos: [0.3, 0, 0.3] }], [0.6, 'poing', 'lin', { pos: [0.25, 0, 0.3] }], [0.75, 'touche', 'snap', { pos: [0.6, 0, 0.3] }], [1.3, 'touche', 'out', { pos: [1.2, 0, 0.3] }]]);
const pk_c1b = P([[0, 'garde', 'io', { pos: [-0.6, 0, 0.2], yaw: 110 }], [0.4, 'bloque', 'snap'], [0.8, 'bloque'], [1.0, 'armerG', 'out'], [1.2, 'poingG', 'snap']]);
const pz_c1b = P([[0, 'armer', 'io', { pos: [0.6, 0, 1.0], yaw: -120 }], [0.3, 'armer'], [0.5, variante('poing', { rightHand: [0, 0, -50] }), 'snap', { pos: [0.2, 0, 0.75] }], [0.85, 'poing', 'lin'], [1.2, 'garde', 'out', { pos: [0.6, 0, 1.0] }]]);
const pk_c1c = P([[0, 'garde', 'io', { pos: [-0.8, 0, 0.3], yaw: 90 }], [0.4, 'accroupi', 'snap'], [0.48, 'sprint', 'snap', { pos: [0.6, 0, 0.3] }], [0.7, 'pied', 'snap', { pos: [0.7, 0, 0.3] }], [1.4, 'pied']]);
const pr_c1c = P([[0, 'gardeM', 'io', { pos: [1.4, 0, 0.3], yaw: -90 }], [0.3, 'armer', 'io'], [0.82, 'armer'], [0.88, 'projete', 'snap', { pos: [2.0, 0.8, 0.3], pitch: 30 }], [1.4, 'projete', 'out', { pos: [5.0, 0.3, 0.3], pitch: 70 }]]);
const pk_c1d = P([[0, 'garde', 'io', { pos: [-0.3, 0, 0.6], yaw: 60 }], [0.6, 'garde'], [0.85, 'armerG', 'io'], [1.0, 'poingG', 'snap', { pos: [0.0, 0, 0.5] }], [1.5, 'poingG']]);
const pz_c1d = P([[0, 'garde', 'io', { pos: [1.1, 0, 1.6], yaw: -120 }], [0.6, 'garde'], [0.8, 'armer', 'io'], [1.05, 'touche', 'snap', { pos: [1.3, 0, 1.7] }], [1.5, 'touche']]);
const I1E = [0.55, 0.7, 0.85, 1.0, 1.15, 1.3];
const pk_c1e = P([[0, 'garde', 'io', { pos: [-0.2, 0, 0.6], yaw: 60 }], [0.4, 'accroupi', 'snap'], ...I1E.flatMap((t, i) => [[t - 0.06, i % 2 ? 'armerG' : 'armer', 'snap', { pos: [0.4 + i * 0.05, 0, 1.0] }], [t, i % 2 ? 'poingG' : 'poing', 'snap']]), [1.8, 'poing']]);
const pz_c1e = P([[0, 'touche', 'io', { pos: [1.3, 0, 1.7], yaw: -120 }], [0.5, 'bloque', 'snap', { pos: [1.2, 0, 1.6] }], ...I1E.map((t, i) => [t + 0.02, i % 2 ? 'touche' : 'bloque', 'snap', { pos: [1.25 + i * 0.06, 0, 1.6] }]), [1.8, 'touche']]);
const pk_c1f = P([[0, 'poing', 'io', { pos: [0.7, 0, 1.0], yaw: 60 }], [0.55, 'armer', 'io'], [0.75, 'pied', 'snap'], [1.6, 'pied']]);
const pz_c1f = P([[0, 'touche', 'io', { pos: [1.6, 0, 1.6], yaw: -120 }], [0.75, 'touche'], [0.78, 'projete', 'snap', { pos: [1.8, 1.0, 0.6], pitch: 40, yaw: 160 }], [0.95, 'projete', 'in', { pos: [2.4, 1.6, -3.6], pitch: 70 }], [1.6, variante('terre', {}, [0, 0, 0]), 'io', { pos: [2.4, 0.16, -3.4], pitch: -80 }]]);
// gag de la pose
const pkGag = P([[0, 'defi', 'io', { pos: [-1.2, 0, 1.0], yaw: 90 }], [1.9, variante('defi', { head: [10, 0, 10] })], [2.05, 'accroupi', 'snap'], [2.15, 'poing', 'snap', { pos: [1.2, 0, 0.0] }], [3.0, 'poing']]);
const prGag = P([[0, 'gardeM', 'io', { pos: [2.2, 0, -0.6], yaw: -90 }], [0.3, 'poseRidicule', 'back'], [2.2, 'poseRidicule'], [2.25, 'projete', 'snap', { pos: [3.0, 1.4, -0.6], pitch: 30 }], [2.8, 'projete', 'out', { pos: [9, 7, -6], pitch: 400 }]]);
// menace
const pmToit = P([[0, 'bras', 'io', { pos: [0.0, 6.0, -6.3], yaw: 0 }], [5, 'bras']]);
const pvBoite = P([[0, variante('epuise', {}, [0, -0.2, 0]), 'io', { pos: [1.6, 0, -0.5], yaw: -90 }], [0.6, 'marche', 'io', { pos: [1.2, 0, -0.5] }], [1.2, variante('genou', { head: [-10, 0, 0] }), 'io', { pos: [1.0, 0, -0.5] }], [3, variante('genou', { head: [-25, 0, 0] })]]);
const pmPunit = P([[0, 'bras', 'io', { pos: [3.0, 0, -0.7], yaw: -90 }], [1.9, 'bras'], [2.15, 'bloqueDoigt', 'snap'], [3.9, 'bloqueDoigt']]);
const pvPunit = P([[0, variante('genou', { head: [-25, 0, 0] }), 'io', { pos: [1.0, 0, -0.5], yaw: 90 }], [2.2, variante('genou', { head: [-25, 0, 0] })], [2.35, 'cri', 'snap'], [2.8, 'cri'], [3.1, 'terre', 'in', { pos: [0.6, 0.16, -0.5], pitch: -90 }], [3.9, 'terre']]);
// temple
const pmTemple = P([[0, 'bras', 'io', { pos: [2.4, 0, 0], yaw: -90 }], [9, 'bras']]);
const pkTempleDefi = P([[0, 'defi', 'io', { pos: [-2.4, 0, 0], yaw: 90 }], [9, 'defi']]);
const pkTemple = P([[0, 'garde', 'io', { pos: [-2.4, 0, 0], yaw: 90 }], [9, 'garde']]);
// combat 2
const pk_c2a = P([[0, 'garde', 'io', { pos: [-2.4, 0, 0], yaw: 90 }], [0.15, 'accroupi', 'snap'], [0.25, 'sprint', 'snap', { pos: [0.6, 0, 0] }], [0.45, 'armer', 'io', { pos: [1.3, 0, 0] }], [0.55, 'poing', 'snap', { pos: [1.5, 0, 0] }], [0.75, 'armerG', 'snap'], [0.85, 'poingG', 'snap'], [1.0, 'armer', 'snap'], [1.1, 'poing', 'snap'], [1.4, 'poing']]);
const pm_c2a = P([[0, 'bras', 'io', { pos: [2.4, 0, 0], yaw: -90 }], [0.55, variante('bras', { spine: [-6, 0, 14], head: [6, 0, 10] }), 'snap', { pos: [2.45, 0, 0.12] }], [0.85, variante('bras', { spine: [-6, 0, -14], head: [6, 0, -10] }), 'snap', { pos: [2.45, 0, -0.12] }], [1.1, variante('bras', { spine: [-10, 0, 0] }), 'snap', { pos: [2.55, 0, 0] }], [1.4, 'bras']]);
const pk_c2b = P([[0, 'poing', 'io', { pos: [1.5, 0, 0], yaw: 90 }], [0.2, 'pied', 'snap'], [0.4, 'armerG', 'snap'], [0.6, 'poingG', 'snap'], [1.0, 'poingG']]);
const pm_c2b = P([[0, 'bras', 'io', { pos: [2.55, 0, 0], yaw: -90 }], [0.2, variante('bras', { spine: [-20, 0, 0] }), 'snap'], [0.6, variante('bras', { spine: [0, 0, 16] }), 'snap'], [1.0, 'bras']]);
const pk_c2f = P([[0, 'armer', 'io', { pos: [1.5, 0, 0], yaw: 90 }], [0.3, 'poing', 'snap', { pos: [1.7, 0, 0] }], [0.7, 'poing'], [0.9, variante('garde', { head: [-10, 40, 0] }), 'out', { yaw: 90 }], [2.4, variante('garde', { head: [-10, 60, 0] })]]);
const pm_c2f = P([[0, 'bras', 'io', { pos: [-0.2, 0, 0.1], yaw: 90 }], [2.4, variante('bras', { head: [6, -10, 0] })]]);
const pk_sig = P([[0, 'garde', 'io', { pos: [-2.0, 0, 0], yaw: 90 }], [0.3, 'signe', 'snap'], [1.6, 'signe'], [1.75, 'sphereHanche', 'back'], [2.3, 'sphereHanche']]);
const pk_lame = P([[0, 'sphereHanche', 'io', { pos: [-2.0, 0, 0], yaw: 90 }], [0.15, 'sprint', 'snap', { pos: [0.6, 0, 0] }], [0.4, 'rayon', 'snap', { pos: [1.4, 0, 0] }], [1.3, 'rayon'], [1.5, variante('touche', {}, [0, -0.1, 0]), 'out', { pos: [1.1, 0, 0] }], [2.4, 'touche']]);
const pm_lame = P([[0, 'bras', 'io', { pos: [2.4, 0, 0], yaw: -90 }], [0.35, 'bras'], [0.45, 'bloqueDoigt', 'snap'], [2.4, 'bloqueDoigt']]);
const pk_ch = P([[0, 'touche', 'io', { pos: [1.1, 0, 0], yaw: 90 }], [0.3, variante('cri', {}, [0, 0, 0]), 'snap', { pos: [1.2, 0.6, 0] }], [1.2, 'cri', 'lin', { pos: [1.6, 1.4, 0] }], [1.45, 'projete', 'in', { pos: [5.8, 1.2, -0.9], pitch: 50, yaw: -90 }], [2.0, variante('terre', {}, [0, 0, 0]), 'io', { pos: [5.6, 0.16, -0.6], pitch: -90 }]]);
const pm_ch = P([[0, 'bloqueDoigt', 'io', { pos: [2.4, 0, 0], yaw: -90 }], [0.2, 'paumes', 'snap'], [1.1, 'paumes'], [1.3, variante('pied', {}, [0, 0, 0]), 'snap', { yaw: 0 }], [2.0, 'bras', 'io', { yaw: -30 }]]);
const pk_grav = P([[0, variante('terre', {}, [0, 0, 0]), 'io', { pos: [5.6, 0.16, -0.6], yaw: 90, pitch: -90 }], [1.8, 'terre']]);
// creux / revelation
const pk_creux = P([[0, variante('genou', { head: [30, 0, 0], neck: [20, 0, 0] }), 'io', { pos: [0, 0, 0], yaw: 90 }], [4, variante('genou', { head: [34, 0, 0], neck: [20, 0, 0] })]]);
const DROIT = { spine: [0, 0, 0], chest: [0, 0, 0], upperChest: [0, 0, 0], neck: [4, 0, 0], head: [6, 0, 0] };
const pk_creuxHaut = P([[0, variante('genou', DROIT), 'io', { pos: [0, 0, 0], yaw: 90 }], [4, variante('genou', { ...DROIT, head: [8, 0, 0] })]]);
const pk_eveil = P([[0, variante('genou', { ...DROIT, head: [-4, 0, 0] }), 'io', { pos: [0, 0, 0], yaw: 90 }], [3, variante('genou', { ...DROIT, head: [-6, 0, 0] })]]);
const pm_rev = P([[0, 'bras', 'io', { pos: [2.0, 0, 0.3], yaw: -90 }], [3, variante('bras', { head: [16, 0, 0], neck: [10, 0, 0] })]]);
// souvenir
const pmSouv = P([[0, 'neutre', 'io', { pos: [0.3, 0, -0.4], yaw: -60 }], [1.0, 'main', 'io'], [5.6, 'main']]);
const pkSouv = P([[0, 'neutre', 'io', { pos: [-0.3, 0, 0.3], yaw: 120 }], [3.6, 'neutre'], [3.9, 'heros', 'back'], [5.6, 'heros']]);
// transformation
const pk_charge = P([[0, variante('genouM', { head: [-20, 0, 0] }), 'io', { pos: [0, 0, 0], yaw: 90 }], [0.8, 'concentre', 'out'], [2.6, 'concentre'], [2.8, 'cri', 'snap'], [4, 'cri']]);
const pk_heros = P([[0, 'cri', 'io', { pos: [0, 0, 0], yaw: 90 }], [0.25, 'heros', 'back'], [3, 'heros']]);
// combat final
const pk_envol = P([[0, 'heros', 'io', { pos: [-2.4, 0, 0], yaw: 90 }], [0.15, 'accroupi', 'snap'], [0.25, 'poing', 'snap', { pos: [1.9, 0.4, 0] }], [0.3, variante('poing', { rightUpperArm: { a: [-0.2, 0.95, 0.2], b: [0, 0, 1] } }), 'snap', { pos: [2.0, 0.5, 0] }], [1.2, variante('poing', { rightUpperArm: { a: [-0.2, 0.95, 0.2], b: [0, 0, 1] } }), 'out', { pos: [2.0, 1.2, 0] }]]);
const pm_envol = P([[0, 'paumes', 'io', { pos: [2.6, 0, 0], yaw: -90 }], [0.28, 'paumes'], [0.32, 'projete', 'snap', { pos: [2.7, 1.2, 0], pitch: -30 }], [1.2, 'projete', 'out', { pos: [2.9, 12, 0], pitch: -90 }]]);
const I_CIEL = [0.2, 0.6, 1.0, 1.6, 1.9, 2.3];
const pk_ciel = P([[0, 'saut', 'io', { pos: [-0.9, 3, 0], yaw: 90 }], ...I_CIEL.flatMap((t, i) => [[t - 0.1, i % 2 ? 'armerG' : 'armer', 'out', { pos: [-0.8, 3 + i * 0.2, 0] }], [t, i === 5 ? 'pied' : i % 2 ? 'poingG' : 'poing', 'snap', { pos: [-0.65, 3 + i * 0.2, 0] }]]), [2.8, 'pied']]);
const pm_ciel = P([[0, 'saut', 'io', { pos: [0.9, 3, 0], yaw: -90 }], ...I_CIEL.flatMap((t, i) => [[t - 0.1, 'armer', 'out', { pos: [0.8, 3 + i * 0.2, 0] }], [t, i % 3 === 2 ? 'touche' : 'bloque', 'snap', { pos: [0.75, 3 + i * 0.2, 0] }]]), [2.8, 'touche', 'out', { pos: [2.5, 3.2, 0] }]]);
const pk_touche = P([[0, 'poing', 'io', { pos: [-0.3, 0, 0], yaw: 90 }], [2.2, 'poing']]);
const pm_touche = P([[0, variante('touche', {}, [0, 0, 0]), 'io', { pos: [0.6, 0, 0], yaw: -90 }], [0.8, 'touche'], [1.2, 'defi', 'io'], [2.2, variante('defi', { head: [14, 10, 0] })]]);
const pm_lib = P([[0, 'defi', 'io', { pos: [2.6, 0, 0], yaw: -90 }], [0.7, 'concentre', 'io'], [0.9, 'cri', 'snap'], [2.3, 'cri']]);
const pk_prot = P([[0, variante('terre', {}, [0, 0, 0]), 'io', { pos: [-1.5, 0.16, 0], yaw: 90, pitch: -90 }], [2.9, 'terre']]);
const pm_prot = P([[0, 'armer', 'io', { pos: [0.4, 0, 0], yaw: -90 }], [0.2, 'poing', 'snap', { pos: [0.1, 0, 0] }], [0.4, 'poing'], [0.5, 'touche', 'snap', { pos: [0.6, 0, 0] }], [2.9, 'gardeM', 'io', { pos: [1.6, 0, 0] }]]);
const pv_prot = P([[0, 'sprint', 'io', { pos: [-3.5, 0, 1.5], yaw: 60 }], [0.22, 'bloque', 'snap', { pos: [-0.6, 0, 0.2], yaw: 90 }], [2.9, 'bloque']]);
const pk_disp = P([[0, 'defi', 'io', { pos: [-0.62, 0, 0.3], yaw: 85 }], [3.4, 'defi']]);
const pv_disp = P([[0, 'defi', 'io', { pos: [0.0, 0, 0.3], yaw: -95 }], [3.4, 'defi']]);
const pm_nuit = P([[0, 'sphereHaut', 'io', { pos: [0, 3.5, -4], yaw: 0 }], [2.8, 'sphereHaut']]);
const pk_lum = P([[0, 'signe', 'io', { pos: [-0.45, 0, 2.0], yaw: 180 }], [1.1, 'signe'], [1.3, 'paumes', 'snap'], [2.4, 'paumes']]);
const pv_lum = P([[0, 'garde', 'io', { pos: [0.45, 0, 2.0], yaw: 180 }], [1.3, 'rayonG', 'snap'], [2.4, 'rayonG']]);
const pk_fin = P([[0, 'epuise', 'io', { pos: [-0.6, 0, 1.5], yaw: 180 }], [2, 'epuise']]);
// accalmie
const pkCou = P([[0, 'defi', 'io', { pos: [-0.45, 0, 2.0], yaw: 180 }], [5, 'defi']]);
const pvCou = P([[0, 'bras', 'io', { pos: [0.45, 0, 2.0], yaw: 180 }], [5, 'bras']]);
const pmCorr = P([[0, 'neutre', 'io', { pos: [0, 0, -5], yaw: 0 }], [3, 'neutre']]);

// position de la boule de Malvera et du choc final
const SPH = V(0, 7.5, -6);
function chocPos(lt) { const k = EASE.io(remap(lt, 0.3, 2.0)); return V(0, lerp(4.4, 6.6, k), lerp(-1.2, -5.0, k)); }

const plan = (nom, lieu, o) => ({ nom, lieu, t0: T0[nom], t1: T1[nom], ...o });

// =====================================================================
export const PLANS = [
  // ---------------- OUVERTURE A FROID ----------------
  plan('monte', 'ville', { deux: false,
    f(S) { S.decor.groupe.visible = false; S.fond = 0x070a1e; },
    dessin2D(S) {
      const g = S.fx2.c; g.fillStyle = '#060818'; g.fillRect(0, 0, 1080, 1920);
      S.fx2.radiales(540, 960, S.t, { n: 80, r0: 380, col: 'rgba(80,140,255,0.5)' });
      S.fx2.eclair(700, -20, 420, 1940, 17 + Math.floor(S.t * 12), { w: 9, prof: 7, branches: 5 });
      S.fx2.pinceau('雷', 540, 1150, 420, { col: '#2f7dff', k: remap(S.lt, 0.05, 0.6), seed: 4, contour: '#ffffff', ep: 26 });
      const out = remap(S.lt, 1.45, 1.7); g.save(); g.globalAlpha = 1 - out; S.fx2.pave('MONTE LE SON !', remap(S.lt, 0.0, 0.3), 'casque conseillé'); g.restore();
      if (S.lt < 0.12) S.fx2.voile('255,255,255', 1 - S.lt / 0.12);
    } }),
  plan('recap', 'temple', { deux: false,
    f(S) {
      const lt = S.lt; const k = Math.floor(lt / 0.97);
      crepuscule(S); grade(S, { sat: 0.2, vig: 0.7 }); S.post.uSepia.value = 0.85; S.post.uGrain.value = 0.07; LUM.sepia = 0.8; S.decor.sepia(0.8);
      if (k === 0) { S.perso('kael', P([[0, 'rayon', 'io', { pos: [0, 0, 0], yaw: 90 }]]), { expr: { angry: 1 } }); S.persos.kael.lueur('hair', 0.6, '#e8fbff'); S.cam([[0, [2.2, 1.2, 2.6], [0, 1.2, 0], 34, -6], [1, [2.0, 1.25, 2.3], [0, 1.25, 0], 34, -8]], { temps: lt });
        S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.7, 1); }
      else if (k === 1) { S.perso('vorax', P([[0, 'rayon', 'io', { pos: [0, 0, 0], yaw: -90 }]]), { expr: { angry: 1, aa: 0.6 } }); S.cam([[0.97, [-2.2, 1.2, 2.6], [0, 1.2, 0], 34, 6], [1.94, [-2.0, 1.25, 2.3], [0, 1.25, 0], 34, 8]], { temps: lt });
        S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, 0.7, 1); }
      else { S.perso('vorax', P([[0, 'terre', 'io', { pos: [0, 0.16, 0], yaw: 90, pitch: -90 }]]), { expr: { sad: 0.6, blink: 0.6 }, sol: false }); S.cam([[1.94, [1.5, 2.2, 1.5], [0, 0.2, 0], 34, 0], [2.9, [1.4, 2.0, 1.4], [0, 0.2, 0], 34, 3]], { temps: lt }); }
    },
    dessin2D(S) {
      const g = S.fx2.c; // pellicule : bandes perforees + etiquette
      g.fillStyle = '#0b0712'; g.fillRect(0, 0, 90, 1920); g.fillRect(990, 0, 90, 1920);
      g.fillStyle = '#d8c8a8'; for (let y = (S.t * 300) % 80 - 80; y < 1920; y += 80) { g.fillRect(25, y, 40, 46); g.fillRect(1015, y, 40, 46); }
      S.fx2.bandeau('PRÉCÉDEMMENT', null, 1, { col: '#ffd27a' });
      if (S.lt % 0.97 < 0.06) S.fx2.voile('255,255,255', 0.6);
    } }),
  plan('ville', 'ville', {
    f(S) {
      nuitVille(S); const lt = S.lt;
      S.perso('kael', pkMarche, { expr: { angry: 0.3 }, cadence: 8 });
      if (lt > 0.9) { S.perso('roko', prArrive, { temps: lt - 0.9 + 0.75 }); S.perso('zena', pzArrive, { temps: lt - 0.9 + 0.9 }); }
      // plan d'ensemble large (contre-plongee), contre-jour de la ville
      S.cam([[0, [-2.4, 0.45, 7.8], [0.6, 3.4, -4], 46, -3], [2.0, [-2.1, 0.5, 7.0], [0.6, 2.8, -4], 44, 1, 'io']]);
      for (const [x, z, s, t0] of [[2.2, -0.6, 1, 1.15], [2.4, 1.6, 2, 1.4]]) S.fx3.poussiere({ t0, pos: [x, 0.1, z], n: 8, vit: 3, taille: 0.6, vie: 0.9, seed: s, plat: true, col: 0x6a6a90 }, lt);
      S.secousse(1.0, 1.15, 6); S.secousse(0.9, 1.4, 6);
    },
    dessin2D(S) { pluie(S, 1.1); eclairCiel(S, 0.2, 300, 4); } }),
  plan('introRoko', 'ville', { deux: false,
    f(S) {
      nuitVille(S); S.perso('roko', prPose, { temps: 0.35 }); S.perso('zena', pzArrive, { temps: 3 });
      S.cam([[0, [0.6, 0.9, 2.6], [2.2, 1.3, -0.6], 34, 6], [3.3, [0.7, 0.95, 2.4], [2.2, 1.35, -0.6], 34, 7]]);
      grade(S, { sat: 0.9, tint: [1.1, 0.95, 0.8], amt: 0.4, vig: 0.5 });
    },
    dessin2D(S) { pluie(S, 0.5); S.fx2.intro('ROKO', 'Le poing des Cendres', '#c8843a', '拳', remap(S.lt, 0.05, 0.6), 1); } }),
  plan('introZena', 'ville', { deux: false,
    f(S) {
      nuitVille(S); S.perso('zena', pzPose, { temps: 0.35 }); S.perso('roko', prPose, { temps: 1 });
      S.cam([[0, [0.9, 1.0, 4.6], [2.4, 1.3, 1.6], 32, -6], [2.5, [1.0, 1.0, 4.4], [2.4, 1.35, 1.6], 32, -7]]);
      grade(S, { sat: 0.9, tint: [1.1, 0.85, 0.95], amt: 0.4, vig: 0.5 });
    },
    dessin2D(S) { pluie(S, 0.5); S.fx2.intro('ZÉNA', 'La lame des Cendres', '#e0305a', '刃', remap(S.lt, 0.05, 0.6), -1); } }),
  plan('kaelDefi', 'ville', { cadence: 8,
    f(S) { nuitVille(S); const souris = remap(S.lt, 1.3, 1.7); S.perso('kael', pkDefi, { expr: { angry: 0.4 - souris * 0.2, happy: souris * 0.5 } }); S.perso('roko', prPose, { temps: 1 }); S.perso('zena', pzPose, { temps: 1 }); },
    apres(S) { camTete(S, 'kael', [0.45 - S.lt * 0.03, -0.12, 0.95 - S.lt * 0.04], [0, -0.06, 0], 30, 4); if (S.lt > 1.4) S.persos.kael.emissif('iris', new THREE.Color(0.1, 0.25, 0.5)); },
    dessin2D(S) { pluie(S, 0.8); if (S.lt > 1.5) { const m = projOs(S, 'kael', 'rightHand'); S.fx2.crepite([m, { x: m.x + 60, y: m.y - 80 }, { x: m.x - 50, y: m.y - 60 }], S.t, 2, 11, { w: 3 }); } } }),
  // --- combat 1 : coupes rapides, sur le tempo
  plan('c1_a', 'ville', { cadre(S) { if (S.tw >= 0.5) cadre2(S, 'kael', 'roko', { phi: 50, roll: 8 }); else cadre2(S, 'roko', 'kael', { phi: 35, roll: -6, focus: 0.7 }); }, temps: [[0.75, 0.85, 0]],
    f(S) {
      nuitVille(S); S.perso('kael', pk_c1a, { expr: { angry: 0.9 } }); S.perso('roko', pr_c1a);
      if (S.lt < 0.5) S.cam([[0, [-0.2, 1.1, 3.4], [0, 1.1, 0.3], 36, -6], [0.5, [0.0, 1.0, 3.0], [0, 1.1, 0.3], 34, -10]]);
      else S.cam([[0.5, [-2.6, 0.5, 1.6], [0.3, 1.2, 0.3], 32, 8], [1.3, [-2.4, 0.5, 1.8], [0.3, 1.2, 0.3], 32, 10]]);
      S.secousse(1.8, 0.75, 6); impactFrame(S, 0.75, 2);
      fantome(S, 'kael', pk_c1a, 0.3, 0.5, 0x3a7dff, 2); fantome(S, 'roko', pr_c1a, 0.1, 0.25, 0xc8843a, 2);
      if (Math.abs(S.tw - 0.7) < 0.08) S.etirements.push({ perso: 'kael', os: 'rightLowerArm', k: 1.4 });
      S.fx3.poussiere({ t0: 0.35, pos: [-1.3, 0.1, 0.8], n: 5, vit: 2, taille: 0.5, vie: 0.7, seed: 3, plat: true, col: 0x6a6a90 }, S.tw);
    },
    dessin2D(S) {
      pluie(S, 0.7); if (S.tw < 0.3) S.fx2.paralleles(Math.PI, S.t, { n: 30, col: 'rgba(255,255,255,0.6)' });
      if (S.tw > 0.62 && S.tw < 0.85) smear(S, 'kael', 'rightHand', V(1, 0, -0.2).normalize(), 0.9, '#9fd8ff', 40);
      if (S.tw > 0.7 && S.tw < 0.95) { const p = etoile(S, S.persos.roko.positionOs('chest'), 150, 101); S.fx2.radiales(p.x, p.y, S.t, { n: 80, r0: 240, ink: S.post.uImpact.value > 0 }); }
      onoma(S, 0.75, 0.5, 'BAM', 760, 520, 120, { col: '#9fe0ff' });
    } }),
  plan('c1_b', 'ville', { temps: [[0.55, 0.65, 0]],
    f(S) {
      nuitVille(S); S.perso('kael', pk_c1b, { expr: { angry: 0.8 } }); S.perso('zena', pz_c1b);
      S.cam([[0, [1.8, 1.4, 2.6], [0, 1.2, 0.5], 34, 10], [1.2, [1.5, 1.3, 2.2], [0, 1.25, 0.5], 32, 6, 'out']]);
      S.secousse(1.4, 0.55, 7); fantome(S, 'zena', pz_c1b, 0.35, 0.55, 0xe0305a, 2);
    },
    dessin2D(S) {
      pluie(S, 0.6);
      if (S.tw > 0.4 && S.tw < 0.58) smear(S, 'zena', 'rightHand', V(-1, 0, -0.5).normalize(), 1.0, '#ff8aa0', 50);
      if (S.tw > 0.55 && S.tw < 0.8) { const p = etoile(S, S.persos.kael.positionOs('leftLowerArm'), 120, 102, '#ffe680'); for (let i = 0; i < 8; i++) { const a = i * 0.8 + S.t * 9; S.fx2.c.strokeStyle = '#fff2a0'; S.fx2.c.lineWidth = 4; S.fx2.c.beginPath(); S.fx2.c.moveTo(p.x, p.y); S.fx2.c.lineTo(p.x + Math.cos(a) * 160, p.y + Math.sin(a) * 160); S.fx2.c.stroke(); } }
      onoma(S, 0.55, 0.5, 'KLANG', 360, 560, 100, { col: '#fff2a0', rot: 0.12 });
    } }),
  plan('c1_c', 'ville', { cadre(S) { if (S.tw < 0.88) cadre2(S, 'kael', 'roko', { phi: 35, cote: -1, roll: -4 }); }, temps: [[0.85, 1.0, 0]],
    f(S) {
      nuitVille(S); S.perso('kael', pk_c1c, { expr: { angry: 1 } }); S.perso('roko', pr_c1c, { sol: S.tw < 0.88 });
      S.cam([[0, [-1.6, 0.4, 3.6], [0.4, 1.0, 0.3], 36, -4], [0.45, [-1.5, 0.4, 3.5], [0.4, 1.0, 0.3], 36, -4], [0.5, [0.4, 0.6, 3.2], [1.0, 1.1, 0.3], 32, 6, 'snap'], [1.4, [1.6, 0.8, 4.2], [3.0, 1.0, 0.3], 36, 2, 'out']]);
      S.secousse(2.4, 0.85, 5); impactFrame(S, 0.85, 3);
      // dash eclair : image remanente qui disparait vite (derriere le personnage)
      if (S.tw > 0.45 && S.tw < 0.62) S.fantomes.push({ perso: 'kael', piste: pk_c1c, t: 0.46, n: 1, pas: 0.0, col: 0x5ab0ff, op: 0.6 * (1 - (S.tw - 0.45) / 0.17) });
      S.fx3.poussiere({ t0: 0.48, pos: [-0.6, 0.1, 0.3], n: 6, vit: 3, taille: 0.5, vie: 0.7, seed: 8, dir: [-1, 0.2, 0], col: 0x6a6a90 }, S.tw);
      if (S.tw > 0.88) S.fx3.anneau(S.persos.roko.positionOs('chest'), S.camera, 0.3 + clamp((S.tw - 0.88) / 0.3) * 1.6, 0.08, 1 - clamp((S.tw - 0.88) / 0.35), [0.8, 0.9, 1.6], false, S.t);
    },
    dessin2D(S) {
      pluie(S, 0.6); if (S.tw > 0.45 && S.tw < 0.7) S.fx2.paralleles(0, S.t, { n: 40, col: 'rgba(200,230,255,0.7)' });
      if (S.tw > 0.62 && S.tw < 0.9) smear(S, 'kael', 'rightFoot', V(0.8, 0.5, 0).normalize(), 1.1, '#9fd8ff', 54);
      if (S.tw > 0.85 && S.tw < 1.1) { const p = etoile(S, S.persos.roko.positionOs('chest'), 190, 103); S.fx2.radiales(p.x, p.y, S.t, { n: 100, r0: 260, ink: true }); }
      sousCoup(S, 0.88, 'roko', 'head', -0.6, 31, true);
      onoma(S, 0.85, 0.55, 'DOOM', 640, 420, 150, { col: '#ffde3a' });
    } }),
  plan('c1_d', 'ville', { cadre(S) { cadre2(S, 'kael', 'zena', { phi: 45, roll: -4 }); }, temps: [[1.05, 1.15, 0]],
    f(S) {
      nuitVille(S); S.perso('kael', pk_c1d, { expr: { angry: 0.8, happy: 0.2 } }); S.perso('zena', pz_c1d);
      S.cam([[0, [-2.2, 1.0, 4.2], [0.5, 1.2, 1.0], 34, -3], [1.5, [-2.0, 1.0, 3.8], [0.5, 1.25, 1.0], 33, -6]]);
      S.secousse(1.6, 1.05, 6);
    },
    dessin2D(S) { pluie(S, 0.6); if (S.tw > 0.92 && S.tw < 1.08) smear(S, 'kael', 'leftHand', V(0.6, 0, 0.8).normalize(), 0.8, '#9fd8ff', 40); if (S.tw > 1.05 && S.tw < 1.3) etoile(S, S.persos.zena.positionOs('chest'), 120, 104); } }),
  plan('c1_e', 'ville', { cadre(S) { cadre2(S, 'kael', 'zena', S.tw < 0.52 ? { phi: 40, roll: 8 } : { phi: 40, cote: -1, roll: -10, focus: 0.7 }); }, deux: false, temps: arrets([1.3], 2 / 24),
    f(S) {
      nuitVille(S); S.perso('kael', pk_c1e, { expr: { angry: 1 }, cadence: 24 }); S.perso('zena', pz_c1e, { cadence: 24 });
      S.cam([[0, [-0.6, 1.3, 3.2], [0.8, 1.25, 1.2], 32, 8], [0.5, [-0.4, 1.25, 2.9], [0.8, 1.25, 1.2], 32, 10], [0.52, [2.6, 1.3, 3.2], [0.6, 1.25, 1.1], 30, -8, 'snap'], [1.8, [2.4, 1.25, 2.8], [0.6, 1.3, 1.1], 30, -12]]);
      I1E.forEach((t, i) => S.secousse(0.9, t, 9)); impactFrame(S, 1.3, 2);
      S.persos.kael.emissif('iris', new THREE.Color(0.2, 0.5, 0.9));
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.35, 0.8);
    },
    dessin2D(S) {
      pluie(S, 0.5); const tw = S.tw;
      if (tw > 0.5) { // rafale : plusieurs poings flous a la fois
        for (let i = 0; i < 3; i++) { const p = projOs(S, 'kael', i % 2 ? 'leftHand' : 'rightHand'); S.fx2.smear([{ x: p.x - 220 - i * 30, y: p.y + (i - 1) * 60 }, { x: p.x, y: p.y + (i - 1) * 40 }], '#bfe6ff', 36, 0.6); }
        S.fx2.paralleles(0.05, S.t, { n: 36, col: 'rgba(255,255,255,0.6)' });
      }
      I1E.forEach((t, i) => { const d = tw - t; if (d >= 0 && d < 0.1) etoile(S, S.persos.zena.positionOs(i % 2 ? 'chest' : 'leftLowerArm'), 90, 110 + i); });
      onoma(S, 0.6, 0.9, 'TA TA TA', 540, 400, 100, { col: '#bfe6ff', rot: -0.08 });
    } }),
  plan('c1_f', 'ville', { cadre(S) { if (S.tw < 0.75) cadre2(S, 'kael', 'zena', { phi: 30, roll: -4 }); }, temps: [[0.75, 0.875, 0]],
    f(S) {
      nuitVille(S); S.perso('kael', pk_c1f, { expr: { angry: 1 } }); S.perso('zena', pz_c1f, { sol: S.tw < 0.78 || S.tw > 1.0 });
      S.cam([[0, [1.0, 1.5, 4.8], [1.2, 1.2, 0], 36, -4], [0.75, [1.0, 1.5, 4.6], [1.2, 1.2, 0], 36, -4], [1.0, [3.0, 1.8, 3.0], [2.0, 1.6, -3.8], 38, 6, 'out'], [1.6, [3.2, 1.6, 2.6], [2.3, 1.2, -3.8], 36, 3]]);
      S.secousse(3.0, 0.98, 4); impactFrame(S, 0.75, 2);
      if (S.tw > 0.98) { const d = S.tw - 0.98; S.fx3.decal(S.fx3.cratere, [2.3, 0, -3.7], 2 + EASE.out(clamp(d * 4)) * 2.5, 1); }
      S.fx3.eclats({ t0: 0.98, pos: [2.4, 1.4, -3.8], n: 24, vit: 4, haut: 4, taille: 1.1, seed: 121, dir: [0, 0, 1] }, S.tw);
      S.fx3.poussiere({ t0: 0.98, pos: [2.4, 1.0, -3.6], n: 8, vit: 3, taille: 0.8, vie: 1.0, seed: 122, col: 0x5a5a80 }, S.tw);
    },
    dessin2D(S) {
      pluie(S, 0.6);
      if (S.tw > 0.62 && S.tw < 0.85) smear(S, 'kael', 'rightFoot', V(0.9, 0.3, -0.3).normalize(), 1.1, '#9fd8ff', 56);
      if (S.tw > 0.98 && S.tw < 1.25) { const p = S.fx2.proj(V(2.4, 1.6, -3.8), S.camera); S.fx2.etincelle(p.x, p.y, 200, 123, { col: '#ffe680' }); S.fx2.radiales(p.x, p.y, S.t, { n: 90, r0: 240, ink: true }); }
      onoma(S, 1.0, 0.6, 'KRAAK', 700, 600, 150, { col: '#ff8a5a', rot: 0.1 });
    } }),
  // --- gag : la pose trop longue
  plan('gagPose', 'ville', { cadre(S) { if (S.tw < 2.1) cadre2(S, 'kael', 'roko', { phi: 70, focus: 0.8, roll: 5, marge: 0.42 }); },
    f(S) {
      nuitVille(S); const tw = S.tw;
      S.perso('kael', pkGag, { expr: tw < 2.0 ? { relaxed: 0.6, blink: tw > 1.2 && tw < 1.9 ? 0.6 : undefined } : { angry: 0.7 } });
      S.perso('roko', prGag, { sol: tw < 2.25 });
      if (tw < 2.1) S.cam([[0, [1.0, 1.2, 3.2], [2.2, 1.6, -0.6], 34, 6], [2.1, [1.1, 1.2, 2.9], [2.2, 1.6, -0.6], 34, 7]]);
      else S.cam([[2.1, [-1.2, 1.0, 5.0], [1.5, 1.6, -0.5], 38, -4], [3.0, [-1.0, 1.4, 5.4], [3, 3, -2], 40, -4]]);
      if (tw > 2.1 && tw < 2.25) S.fantomes.push({ perso: 'kael', piste: pkGag, t: 2.0, n: 1, pas: 0, col: 0x5ab0ff, op: 0.6 });
      S.secousse(1.2, 2.25, 7); flashCouleur(S, 2.25, [1, 1, 0.8]);
      if (S.lt > 1.0 && S.lt < 2.1) { S.persos.roko.emissif('cloth', 0x000000); grade(S, { sat: 1.3, vig: 0.3 }); }
    },
    dessin2D(S) {
      pluie(S, 0.5); const tw = S.tw;
      if (tw > 0.4 && tw < 2.1) { const p = projOs(S, 'roko', 'head'); S.fx2.radiales(p.x, p.y + 100, S.t, { n: 60, r0: 360, col: 'rgba(255,220,120,0.35)' }); }
      if (tw > 1.2 && tw < 2.1) { const p = projOs(S, 'kael', 'head'); S.fx2.sueur(p.x - 80, p.y - 40, 1.3, 1); }
      if (tw > 2.25 && tw < 2.6) { const p = projOs(S, 'roko', 'head'); S.fx2.etincelle(p.x, p.y, 140, 130, { col: '#ffffff' }); }
      onoma(S, 2.25, 0.5, 'BONK', 640, 700, 140, { col: '#ffffff', rot: -0.1 });
      onoma(S, 2.5, 0.5, 'POUF', 820, 420, 90, { col: '#ffd0e0' });
    } }),
  plan('menace', 'ville', {
    f(S) {
      nuitVille(S); S.decor.teinte(1.0, 0.55, 0.6); LUM.rimCol.setRGB(1.8, 0.3, 0.2);
      S.perso('malvera', pmToit, { expr: { relaxed: 0.4 } });
      // contre-plongee : silhouette en contre-jour sur le toit
      S.cam([[0, [0.3, 0.6, 2.0], [0, 6.8, -6.3], 24, 4], [1.8, [0.25, 0.7, 1.6], [0, 7.0, -6.3], 20, 3]]);
      S.fx3.aura('malvera', S.persos.malvera, S.camera, S.t, 0.35, 0.9);
      S.persos.malvera.emissif('iris', new THREE.Color(1.6, 0.4, 0.1)); S.persos.malvera.lueur('iris', 0.5, '#ffb070');
      LUM.key.set(0, 0.2, -1).normalize(); LUM.keyCol.setRGB(0.4, 0.3, 0.45); grade(S, { sat: 1.0, vig: 0.6, tint: [1.2, 0.7, 0.75], amt: 0.4 });
    },
    dessin2D(S) { pluie(S, 0.9); eclairCiel(S, 0.3, 760, 9, '#ff8a6a'); const p = projOs(S, 'malvera', 'head'); S.fx2.halo(p.x, p.y + 60, 380, '255,60,40', 0.25); } }),
  plan('vorax', 'ville', { cadence: 8,
    f(S) {
      nuitVille(S); S.decor.teinte(1.0, 0.65, 0.7);
      S.perso('vorax', pvBoite, { expr: { sad: 0.5, angry: 0.2, blink: 0.3 } }); S.persos.vorax.degats(3);
      S.perso('kael', pkDefi, { expr: { surprised: 0.5 } });
      S.cam([[0, [-0.6, 1.2, 3.6], [1.0, 1.0, -0.5], 34, -3], [2.6, [-0.4, 1.0, 3.2], [1.0, 0.8, -0.5], 34, -5]]);
      grade(S, { sat: 0.95, vig: 0.5 });
    },
    dessin2D(S) { pluie(S, 0.9); } }),
  plan('punition', 'ville', { cadre(S) { if (S.lt >= 2.1) cadre2(S, 'malvera', 'vorax', { phi: 40, cote: -1, focus: 0.6, roll: 4 }); },
    f(S) {
      nuitVille(S); S.decor.teinte(1.0, 0.5, 0.55); const lt = S.lt - 0.9;
      S.perso('malvera', pmPunit, { expr: { relaxed: 0.5, angry: 0.2 } }); S.perso('vorax', pvPunit, { expr: lt > 1.45 ? { surprised: 1, aa: 0.7 } : { sad: 0.6 }, sol: lt < 1.95 || lt > 2.2 }); S.persos.vorax.degats(3);
      S.persos.malvera.emissif('iris', new THREE.Color(1.6, 0.4, 0.1));
      if (lt < 1.2) S.cam([[0, [1.9, 1.6, 1.6], [3.0, 1.45, -0.7], 30, -6], [2.1, [2.0, 1.6, 1.3], [3.0, 1.5, -0.7], 28, -7]]);
      else S.cam([[2.1, [-1.6, 1.0, 3.6], [1.6, 1.0, -0.6], 36, 3], [3.8, [-1.4, 1.1, 3.3], [1.4, 0.8, -0.6], 34, 5]]);
      if (lt > 1.25) { // cercle magique sous Vorax, flammes de cendre qui l'engloutissent
        S.fx3.cercle(V(1.0, 0.03, -0.5), V(0, 1, 0), 1.6, remap(lt, 1.25, 1.5), S.t, COL.malvera);
        S.fx3.aura('malvera', S.persos.vorax, S.camera, S.t, 0.8 * (1 - remap(lt, 2.2, 2.8)), 1.1);
        S.fx3.colonne('malvera', V(1.0, 0, -0.5), S.t, remap(lt, 1.3, 1.6) * (1 - remap(lt, 2.0, 2.4)), 0.9, 0.7, S.camera);
      }
      S.secousse(1.0, 2.2, 3);
    },
    dessin2D(S) { const lt = S.lt - 0.9; pluie(S, 0.8); if (lt > 1.25 && lt < 2.3) { braises(S, 1, '255,90,50', 31, 3); S.fx2.chaines(projOs(S, 'malvera', 'rightHand'), projOs(S, 'vorax', 'chest'), remap(lt, 1.25, 1.5), S.t, 7); } } }),
  plan('pensee', 'ville', { cadence: 8,
    f(S) { nuitVille(S); S.decor.teinte(1.0, 0.6, 0.7); S.perso('kael', pkDefi, { expr: { angry: 0.6, surprised: 0.3 } }); },
    apres(S) { camTete(S, 'kael', [0.08, -0.02, 0.6 - S.lt * 0.03], [0, -0.02, 0], 26, -2); },
    dessin2D(S) { pluie(S, 0.8); const p = projOs(S, 'kael', 'head'); S.fx2.sueur(p.x + 200, p.y - 140, 1.6, 1); S.fx2.voile('20,0,10', 0.15); S.fx2.bandes(1); } }),

  // ---------------- GENERIQUE ----------------
  plan('generique', 'nuages', { deux: false,
    f(S) {
      couchant(S); const lt = S.lt; const i = Math.floor((lt - 1.3) / 0.75);
      const qui = lt < 1.3 ? null : ['kael', 'vorax', 'malvera', 'mira', 'kael'][Math.min(4, i)];
      S.decor.groupe.visible = lt < 1.3 || lt > 4.8;
      if (lt < 1.3 || lt > 4.8) { S.perso('kael', P([[0, 'heros', 'io', { pos: [0, 0, 0], yaw: 180 }]]), {}); S.persos.kael.forme(1); S.cam([[0, [0.3, 0.4, -3.2], [0, 2.0, 0], 38, 0], [5.6, [0.2, 0.3, -2.6], [0, 2.2, 0], 38, 2]], { temps: lt > 4.8 ? lt : lt * 0.3 }); }
      else {
        const POS = { kael: 'heros', vorax: 'bras', malvera: 'bras', mira: 'main' }; S.fond = { kael: 0x1a3aa0, vorax: 0x3a1060, malvera: 0x700a14, mira: 0xb07a20 }[qui];
        S.perso(qui, P([[0, POS[qui], 'io', { pos: [0, 0, 0], yaw: 0 }]]), { expr: qui === 'mira' ? { happy: 0.6 } : { angry: 0.5 } });
        if (qui === 'kael') S.persos.kael.forme(1);
        S.cam([[0, [0.25, 1.45, 1.2], [0, 1.4, 0], 28, (i % 2 ? 6 : -6)], [0.75, [0.2, 1.45, 0.95], [0, 1.42, 0], 28, (i % 2 ? 8 : -8)]], { temps: (lt - 1.3) % 0.75 });
      }
    },
    dessin2D(S) {
      const lt = S.lt; const i = Math.floor((lt - 1.3) / 0.75);
      if (lt >= 1.3 && lt <= 4.8) {
        const N = [['KAËL', '雷', '#6fb8ff'], ['VORAX', '炎', '#c08aff'], ['MALVÉRA', '灰', '#ff6a5a'], ['MIRA', '光', '#ffd27a'], ['KAËL', '雷', '#6fb8ff']][Math.min(4, i)];
        S.fx2.radiales(540, 760, S.t, { n: 90, r0: 520, col: 'rgba(255,255,255,0.35)' });
        S.fx2.pinceau(N[1], 820, 420, 240, { col: N[2], k: 1, seed: i + 3, contour: '#0b0712', ep: 20 });
        S.fx2._texte(N[0], 540, 1500, { font: 'Dela', taille: 130, ep: 22, fill: '#ffffff', maxW: 900, inclinaison: -0.12 });
        if (((lt - 1.3) % 0.75) < 0.05) S.fx2.voile('255,255,255', 0.7);
      } else {
        S.fx2.braises(S.t, 0.8, { col: '255,200,140', seed: 5, n: 40, monte: 1 });
        S.fx2.logo(540, 860, 0.95, lt < 1.3 ? remap(lt, 0.0, 0.4) : remap(lt, 4.8, 5.1), lt > 4.8 ? 'Épisode 2 : La Reine des Cendres' : '');
        if (lt < 0.1 || (lt > 4.8 && lt < 4.88)) S.fx2.voile('255,255,255', 0.8);
      }
    } }),

  // ---------------- TEMPLE ----------------
  plan('temple', 'temple', {
    f(S) {
      crepuscule(S); S.perso('kael', P([[0, 'marche', 'io', { pos: [-2.8, 0, 3.0], yaw: 180 }], [1.3, 'defi', 'io', { pos: [-2.6, 0, 2.6] }]]), { cadence: 8 });
      // plan d'etablissement : grue lente, torii et escalier dans la brume
      S.cam([[0, [5.0, 0.4, 10.0], [0, 3.2, -10], 40, 0], [1.3, [4.0, 1.4, 9.0], [0, 3.6, -10], 40, 0, 'io']]);
    },
    dessin2D(S) { S.fx2.braises(S.t, 0.6, { col: '255,190,200', seed: 41, n: 40, monte: -0.5 }); } }),
  plan('introMalvera', 'temple', { deux: false,
    f(S) {
      crepuscule(S); S.decor.teinte(1.0, 0.75, 0.8);
      S.perso('malvera', pmTemple, { expr: { relaxed: 0.5 } }); S.persos.malvera.emissif('iris', new THREE.Color(1.6, 0.4, 0.1));
      S.cam([[0, [1.0, 0.9, 2.0], [2.4, 1.6, 0], 32, -5], [3.5, [1.1, 0.95, 1.8], [2.4, 1.65, 0], 32, -6]]);
      S.fx3.aura('malvera', S.persos.malvera, S.camera, S.t, 0.15, 0.6);
      grade(S, { sat: 0.9, tint: [1.2, 0.75, 0.75], amt: 0.4, vig: 0.5 });
    },
    dessin2D(S) { S.fx2.braises(S.t, 0.8, { col: '255,120,80', seed: 42, n: 40, monte: 1 }); S.fx2.intro('MALVÉRA', 'La Reine des Cendres', '#ff4a3a', '灰', remap(S.lt, 0.05, 0.6), 1); } }),
  plan('kaelQuestion', 'temple', { cadence: 8,
    f(S) { crepuscule(S); S.perso('kael', pkTempleDefi, { expr: { angry: 0.8 } }); S.perso('malvera', pmTemple); },
    apres(S) { // contre-plongee sur Kael
      const h = S.persos.kael.positionOs('head'); S.camera.position.set(h.x + 0.6, h.y - 0.75, h.z + 1.0); S.camera.up.set(0, 1, 0); S.camera.lookAt(h.x, h.y - 0.05, h.z); S.camera.rotateZ(5 * DEG); S.camera.fov = 34; S.camera.updateProjectionMatrix();
    },
    dessin2D(S) { S.fx2.braises(S.t, 0.6, { col: '255,190,200', seed: 41, n: 30, monte: -0.5 }); const p = projOs(S, 'kael', 'rightHand'); S.fx2.crepite([p, { x: p.x + 80, y: p.y - 40 }, { x: p.x - 40, y: p.y + 60 }], S.t, 2, 51, { w: 3 }); } }),
  plan('malveraFlammes', 'temple', { cadence: 8,
    f(S) { crepuscule(S); S.decor.teinte(1.0, 0.7, 0.75); S.perso('malvera', pmTemple, { expr: { relaxed: 0.4, happy: 0.2 } }); S.perso('kael', pkTemple); S.persos.malvera.emissif('iris', new THREE.Color(1.6, 0.4, 0.1)); },
    apres(S) { camTete(S, 'malvera', [-0.25, -0.06, 0.8 - S.lt * 0.05], [0, -0.05, 0], 28, -4); S.fx3.aura('malvera', S.persos.malvera, S.camera, S.t, 0.35, 0.8); },
    dessin2D(S) { S.fx2.braises(S.t, 0.8, { col: '255,120,80', seed: 43, n: 30, monte: 1 }); } }),
  // --- silence peint : plan fixe, une feuille tombe, coeur qui bat
  plan('silence', 'temple', { cadre(S) { cadre2(S, 'kael', 'malvera', { phi: 12, haut: 0.0, fov: 30, marge: 0.4, drift: 1 }); }, deux: false,
    f(S) {
      crepuscule(S); S.perso('kael', pkTemple, { expr: { angry: 0.6 }, fige: true }); S.perso('malvera', pmTemple, { fige: true });
      S.cam([[0, [-5.6, 0.9, 2.0], [2.4, 1.5, -0.4], 32, 0], [1.8, [-5.5, 0.9, 1.9], [2.4, 1.5, -0.4], 32, 0, 'lin']]);
      grade(S, { sat: 0.7, vig: 0.65, tint: [1.05, 0.95, 0.85], amt: 0.3 });
    },
    dessin2D(S) {
      const g = S.fx2.c; const k = S.lt / 1.8; const x = 540 + Math.sin(S.lt * 5) * 120, y = 300 + k * 1200;
      g.save(); g.translate(x, y); g.rotate(Math.sin(S.lt * 4) * 0.8); g.fillStyle = '#d0402a'; g.strokeStyle = '#2a0a08'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 26, 11, 0, 0, 7); g.fill(); g.stroke(); g.restore();
      S.fx2.bandes(1);
    } }),
  plan('yeux', 'temple', { deux: false,
    f(S) { crepuscule(S); S.perso('kael', pkTemple, { expr: { angry: 0.9 } }); S.perso('malvera', pmTemple, { expr: { angry: 0.3, relaxed: 0.3 } }); S.post.uSplit.value = 1; S.persos.kael.emissif('iris', 0x112244); S.persos.malvera.emissif('iris', new THREE.Color(1.2, 0.3, 0.05)); },
    apres(S) {
      const z = S.lt * 0.05;
      camTete(S, 'kael', [0.0, -0.005, 0.3 - z], [0, -0.005, 0], 26, -2, camA); camTete(S, 'malvera', [0.0, -0.005, 0.3 - z], [0, -0.005, 0], 26, 2, camB);
      camA.aspect = camB.aspect = 1080 / 960; camA.updateProjectionMatrix(); camB.updateProjectionMatrix();
      S.vues = [{ camera: camA, viewport: [0, 0.5, 1, 0.5] }, { camera: camB, viewport: [0, 0, 1, 0.5] }]; LUM.rimAmt = 1.5;
    },
    dessin2D(S) { const g = S.fx2.c; S.fx2.paralleles(0, S.t, { n: 26, col: 'rgba(255,255,255,0.35)', seed: 3 }); g.fillStyle = '#0b0712'; g.beginPath(); g.moveTo(0, 945); g.lineTo(1080, 925); g.lineTo(1080, 975); g.lineTo(0, 995); g.fill(); g.fillStyle = '#ff6a3a'; g.beginPath(); g.moveTo(0, 958); g.lineTo(1080, 938); g.lineTo(1080, 948); g.lineTo(0, 968); g.fill(); } }),

  // ---------------- COMBAT 2 : Kael domine ----------------
  plan('c2_a', 'temple', { cadre(S) { if (S.lt > 0.3) cadre2(S, 'kael', 'malvera', { phi: 45, drift: 10, roll: -3 }); else cadre2(S, 'malvera', 'kael', { phi: 40, roll: 4, focus: 0.6 }); }, deux: false,
    f(S) {
      crepuscule(S); S.perso('kael', pk_c2a, { expr: { angry: 1 }, cadence: 24 }); S.perso('malvera', pm_c2a, { expr: { relaxed: 0.5 } });
      S.cam([[0, [-3.4, 1.0, 3.6], [0, 1.2, 0], 36, -4], [0.3, [-1.0, 1.1, 3.4], [1.4, 1.2, 0], 34, -2, 'snap'], [1.3, [0.6, 1.2, 2.9], [2.0, 1.3, 0], 32, 6]]);
      if (S.tw > 0.2 && S.tw < 0.4) S.fantomes.push({ perso: 'kael', piste: pk_c2a, t: 0.16, n: 1, pas: 0, col: 0x5ab0ff, op: 0.6 * (1 - (S.tw - 0.2) / 0.2) });
      S.fx3.poussiere({ t0: 0.22, pos: [-2.3, 0.1, 0], n: 6, vit: 3, taille: 0.5, vie: 0.7, seed: 201, dir: [-1, 0.2, 0], col: 0xa08a90 }, S.tw);
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.35, 0.8);
    },
    dessin2D(S) {
      if (S.tw > 0.2 && S.tw < 0.5) S.fx2.paralleles(0, S.t, { n: 40, col: 'rgba(220,240,255,0.7)' });
      for (const t of [0.55, 0.85, 1.1]) if (S.tw > t - 0.06 && S.tw < t + 0.04) smear(S, 'kael', t === 0.85 ? 'leftHand' : 'rightHand', V(1, 0, 0), 0.7, '#9fd8ff', 36);
      onoma(S, 0.5, 0.8, 'FWIP', 820, 600, 90, { col: '#ffe0d0' });
    } }),
  plan('c2_b', 'temple', { cadre(S) { cadre2(S, 'malvera', 'kael', { phi: 50, cote: -1, roll: 10 }); }, deux: false,
    f(S) {
      crepuscule(S); S.perso('kael', pk_c2b, { expr: { angry: 1 }, cadence: 24 }); S.perso('malvera', pm_c2b, { expr: { relaxed: 0.6 } });
      S.cam([[0, [3.8, 1.3, 2.4], [2.0, 1.3, 0], 32, 8], [1.0, [3.6, 1.3, 2.1], [2.0, 1.35, 0], 30, 10]]);
    },
    dessin2D(S) { if (S.tw > 0.12 && S.tw < 0.24) smear(S, 'kael', 'rightFoot', V(0.7, 0.7, 0).normalize(), 1.0, '#9fd8ff', 50); if (S.tw > 0.5 && S.tw < 0.62) smear(S, 'kael', 'leftHand', V(1, 0, 0), 0.7, '#9fd8ff', 36); onoma(S, 0.2, 0.7, 'MISS', 300, 520, 90, { col: '#ffffff' }); } }),
  // feinte : Kael frappe une image remanente ; elle reapparait derriere lui
  plan('c2_feinte', 'temple', { cadre(S) { if (S.tw < 0.8) cadre2(S, 'kael', 'malvera', { phi: 50, roll: -4 }); else cadre2(S, 'malvera', 'kael', { phi: -55, focus: 0.65, roll: 6 }); }, temps: [[0.3, 0.4, 0]],
    f(S) {
      crepuscule(S); const tw = S.tw;
      S.perso('kael', pk_c2f, { expr: tw < 0.6 ? { angry: 1 } : { surprised: 1 } });
      if (tw < 0.45) S.perso('malvera', pm_c2b, { temps: 1.0 }); else if (tw > 0.8) S.perso('malvera', pm_c2f, { expr: { happy: 0.3, relaxed: 0.4 } });
      if (tw < 0.8) S.cam([[0, [1.4, 1.2, 3.4], [2.2, 1.3, 0], 34, -4], [0.8, [1.5, 1.2, 3.2], [2.2, 1.3, 0], 34, -5]]);
      else S.cam([[0.8, [2.7, 1.55, 0.9], [-0.2, 1.3, 0.1], 32, 6], [2.4, [2.6, 1.55, 0.8], [-0.2, 1.35, 0.1], 30, 8]]);
      if (tw > 0.3 && tw < 0.8) S.fantomes.push({ perso: 'malvera', piste: pm_c2b, t: 1.0, n: 1, pas: 0, col: 0xff3a2a, op: 0.9 * (1 - (tw - 0.3) / 0.5) });
      if (tw > 0.8) S.fx3.aura('malvera', S.persos.malvera, S.camera, S.t, 0.3, 0.8);
    },
    dessin2D(S) {
      if (S.tw > 0.3 && S.tw < 0.8) { S.fx2.braises(S.t, 1, { col: '80,70,80', seed: 61, n: 50, monte: 3 }); onoma(S, 0.35, 0.5, '!?', 360, 520, 130, { col: '#ffffff' }); }
      if (S.tw > 0.9) { const p = projOs(S, 'kael', 'head'); S.fx2.sueur(p.x + 90, p.y - 60, 1.2, 1); }
    } }),
  plan('c2_signe', 'temple', { deux: false,
    f(S) {
      crepuscule(S); const lt = S.lt;
      // fond colore + lignes de vitesse derriere le cri (decor cache)
      S.decor.groupe.visible = false; S.fond = 0x0e2a7a;
      S.perso('kael', pk_sig, { expr: { angry: 1, aa: lt > 0.35 && lt < 1.6 ? 0.85 : 0 } });
      S.persos.kael.emissif('iris', new THREE.Color(0.5, 1.0, 1.8)); S.persos.kael.lueur('iris', 0.5, '#dff8ff');
      S.cam([[0, [-1.2, 1.35, 1.6], [-2.0, 1.25, 0], 30, -6], [2.3, [-1.35, 1.3, 1.35], [-2.0, 1.3, 0], 30, -8]]);
      S.fx3.cercle(S.persos.kael.positionOs('chest').add(V(0.5, 0, 0)), V(1, 0, 0.3), 0.55, remap(lt, 0.2, 0.6), S.t, COL.kael, 0.9);
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.6, 1.0);
    },
    dessin2D(S) {
      const lt = S.lt; S.fx2.radiales(540, 900, S.t, { n: 110, r0: 520, col: 'rgba(200,230,255,0.6)' });
      S.fx2.crepite(corpsPts(S, 'kael'), S.t, 2, 71, { w: 3 });
      S.fx2.pinceau('刃', 300, 520, 300, { col: '#9fd8ff', k: remap(lt, 0.3, 0.9), seed: 9, contour: '#0b0712', ep: 22 });
      S.fx2.attaque(['LAME', 'DU TONNERRE !'], remap(lt, 0.35, 1.3), { y: 1180, secousse: 8, seed: 23 });
    } }),
  plan('c2_lame', 'temple', { cadre(S) { if (S.lt >= 0.45) cadre2(S, 'kael', 'malvera', { phi: 40, focus: 0.75, roll: 6 }); else cadre2(S, 'malvera', 'kael', { phi: 30, roll: -5, focus: 0.6 }); }, temps: [[0.45, 0.6, 0], [0.6, 1.3, 0.3]],
    f(S) {
      crepuscule(S); const tw = S.tw;
      S.perso('kael', pk_lame, { expr: tw < 0.45 ? { angry: 1, aa: 0.6 } : { surprised: 1 } }); S.perso('malvera', pm_lame, { expr: { relaxed: 0.6 } });
      S.persos.kael.emissif('iris', new THREE.Color(0.5, 1.0, 1.8));
      if (S.lt < 0.45) S.cam([[0, [-0.6, 1.0, 4.0], [0.6, 1.2, 0], 36, -4], [0.45, [0.0, 1.1, 3.4], [1.2, 1.3, 0], 34, -6]]);
      else S.cam([[0.45, [3.0, 1.55, 1.6], [2.0, 1.4, 0], 30, 8], [2.4, [3.2, 1.55, 1.9], [2.0, 1.4, 0], 32, 4, 'out']]);
      // la lame d'eclair (rayon court) arretee net par un seul doigt
      const m = S.persos.kael.positionOs('rightHand'); const d = S.persos.malvera.positionOs('rightHand');
      if (tw > 0.3 && tw < 1.4) { S.fx3.rayon('kael', m, d, S.camera, S.t, 0.3); S.fx3.hexa(d, 0.12, S.t, 0.45, 0, d, COL.malvera); }
      if (tw > 0.45) { const k = tw - 0.45; S.fx3.anneau(d, S.camera, 0.2 + EASE.out(clamp(k / 0.4)) * 2.4, 0.08, 1 - clamp(k / 0.5), [1.4, 0.5, 0.3], false, S.t); }
      S.secousse(1.6, 0.45, 4); impactFrame(S, 0.45, 2, false);
    },
    dessin2D(S) {
      const tw = S.tw; if (tw > 0.45 && tw < 1.2) { const p = projOs(S, 'malvera', 'rightHand'); S.fx2.etincelle(p.x, p.y, 150 + 40 * pulse(S.t, 20), 211 + Math.floor(S.t * 12), { col: '#ffd0a0' }); S.fx2.radiales(p.x, p.y, S.t * 0.3, { n: 70, r0: 280, col: 'rgba(255,255,255,0.4)' }); }
      onoma(S, 0.5, 0.8, 'TCHAK', 760, 480, 110, { col: '#ffb08a' });
    } }),
  plan('c2_chaines', 'temple', { cadre(S) { if (S.tw < 1.2) cadre2(S, 'malvera', 'kael', { phi: 40, cote: -1, roll: 4 }); }, temps: [[1.45, 1.55, 0]],
    f(S) {
      crepuscule(S); const tw = S.tw; S.decor.teinte(1.0, 0.7, 0.72);
      S.perso('kael', pk_ch, { expr: { surprised: 0.6, sad: 0.4, aa: 0.5 }, sol: tw > 1.9 }); S.persos.kael.degats(1);
      S.perso('malvera', pm_ch, { expr: { relaxed: 0.5, angry: 0.2 } });
      if (tw < 1.2) S.cam([[0, [1.6, 0.9, 4.4], [1.6, 1.4, 0], 36, 4], [1.2, [1.7, 0.8, 4.0], [1.6, 1.6, 0], 36, 6]]);
      else S.cam([[1.2, [3.2, 1.6, 4.4], [5.4, 1.4, -0.8], 38, -6], [2.0, [3.4, 1.4, 4.0], [5.6, 1.0, -0.8], 36, -3, 'out']]);
      S.fx3.cercle(V(2.4, 0.03, 0), V(0, 1, 0), 1.4, remap(tw, 0.1, 0.4), S.t, COL.malvera);
      S.secousse(3.0, 1.48, 4); impactFrame(S, 1.45, 3);
      S.fx3.eclats({ t0: 1.48, pos: [6.4, 1.6, -0.9], n: 24, vit: 4, haut: 4, taille: 1, seed: 221, dir: [-1, 0, 0.3] }, tw);
      S.fx3.poussiere({ t0: 1.48, pos: [6.2, 1.2, -0.8], n: 8, vit: 2.5, taille: 0.8, vie: 1.0, seed: 222, col: 0x9a8088 }, tw);
      if (tw > 1.25 && tw < 1.45) S.fantomes.push({ perso: 'kael', piste: pk_ch, t: tw - 0.06, n: 2, pas: 0.05, col: 0x5ab0ff, op: 0.5 });
    },
    dessin2D(S) {
      const tw = S.tw;
      if (tw > 0.2 && tw < 1.3) S.fx2.chaines(projOs(S, 'malvera', 'rightHand'), projOs(S, 'kael', 'chest'), remap(tw, 0.2, 0.5), S.t, 9);
      if (tw > 1.48 && tw < 1.7) { const p = S.fx2.proj(V(6.4, 1.6, -0.9), S.camera); S.fx2.etincelle(p.x, p.y, 200, 223, { col: '#ffe0a0' }); }
      sousCoup(S, 1.48, 'kael', 'head', -2.4, 41);
      onoma(S, 1.5, 0.5, 'KRAAK', 760, 460, 150, { col: '#ff8a5a', rot: 0.12 });
    } }),
  plan('c2_gravite', 'temple', { cadre(S) { const h = S.persos.kael.positionOs('chest'); S.camera.position.set(h.x + 0.4, h.y + 3.4 - S.lt * 0.3, h.z + 1.2); S.camera.up.set(0, 1, 0); S.camera.lookAt(h); S.camera.rotateZ(10 * DEG); S.camera.fov = 38; S.camera.updateProjectionMatrix(); },
    f(S) {
      crepuscule(S); S.decor.teinte(0.9, 0.55, 0.6); const lt = S.lt;
      S.perso('kael', pk_grav, { expr: { sad: 0.6, angry: 0.4, aa: 0.5, blink: 0.4 }, sol: false }); S.persos.kael.degats(2);
      S.cam([[0, [5.6, 4.5, 1.4], [5.6, 0.2, -0.6], 38, 10], [1.8, [5.6, 3.8, 1.1], [5.6, 0.2, -0.6], 36, 12]]);
      S.fx3.cercle(V(5.6, 0.04, -0.6), V(0, 1, 0), 2.2, remap(lt, 0, 0.25), -S.t, COL.malvera);
      S.fx3.decal(S.fx3.fissuresViolettes, [5.6, 0, -0.6], 2 + EASE.out(clamp(lt * 3)) * 4, 0.9);
      S.secousse(2.0, 0.25, 2); impactFrame(S, 0.25, 2);
    },
    dessin2D(S) { S.fx2.paralleles(Math.PI / 2, S.t, { n: 50, col: 'rgba(255,120,120,0.45)' }); onoma(S, 0.25, 1.2, 'GOOO', 540, 380, 130, { col: '#ff6a5a' }); } }),
  // coup invisible : ecran noir, puis on decouvre
  plan('c2_noir', 'temple', { deux: false,
    f(S) { S.decor.groupe.visible = false; S.fond = 0x000000; },
    dessin2D(S) { const g = S.fx2.c; g.fillStyle = '#000'; g.fillRect(0, 0, 1080, 1920); if (S.lt < 0.15) S.fx2.voile('255,255,255', 1 - S.lt / 0.15); } }),
  // ---------------- EYECATCH ----------------
  plan('eyecatch', 'nuages', { deux: false,
    f(S) { S.decor.groupe.visible = false; S.fond = 0xf4ead8; },
    dessin2D(S) { const g = S.fx2.c; g.fillStyle = '#f4ead8'; g.fillRect(0, 0, 1080, 1920); S.fx2.radiales(540, 960, 0, { n: 60, r0: 600, col: 'rgba(230,200,160,0.5)' }); S.fx2.logo(540, 900, 0.9, 1); } }),

  // ---------------- CREUX ----------------
  plan('creux', 'temple', { deux: false, temps: [[0, 4.0, 0.55]],
    f(S) {
      crepuscule(S); S.decor.teinte(0.6, 0.6, 0.75); const lt = S.lt;
      S.perso('kael', lt < 1.4 ? pk_creux : pk_creuxHaut, { expr: { sad: 0.8, angry: lt > 2.6 ? 0.4 : 0, blink: lt < 1.0 ? 0.5 : 0 }, retouche: (p) => { const k = remap(lt, 0.4, 1.4); for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const [s2, a] of [['Proximal', 75], ['Intermediate', 95], ['Distal', 60]]) ajoute(p, `right${f}${s2}`, [0, 0, a * k * 0.9]); } });
      S.persos.kael.degats(3);
      grade(S, { sat: 0.55, vig: 0.7, dark: 0.12, tint: [0.8, 0.85, 1.1], amt: 0.5 });
      LUM.keyCol.setRGB(0.75, 0.78, 0.95);
    },
    apres(S) {
      const lt = S.lt;
      if (lt < 1.4) { S.camera.position.set(1.7, 0.22, 1.5); S.camera.up.set(0, 1, 0); S.camera.lookAt(0.2, 0.65, 0); S.camera.rotateZ(-4 * DEG); S.camera.fov = 34; S.camera.updateProjectionMatrix(); }
      else camVisage(S, 'kael', 0.6 - (lt - 1.4) * 0.03, -0.1, 0.2, 30, 3);
    },
    dessin2D(S) {
      pluie(S, 1.3); const lt = S.lt;
      if (lt > 1.4) { const p = projOs(S, 'kael', 'head'); S.fx2.larme(p.x - 70, p.y + 20, 1.4, remap(lt, 2.0, 3.6)); }
      if (lt < 1.4) { // goutte de sang qui tombe au ralenti dans une flaque
        const g = S.fx2.c; const y = 700 + EASE.in(clamp(lt / 1.2)) * 900; g.fillStyle = '#9a0c1c'; g.strokeStyle = '#1a0306'; g.lineWidth = 3; g.beginPath(); g.ellipse(560, y, 12, 18, 0, 0, 7); g.fill(); g.stroke();
      }
    } }),
  plan('revelation', 'temple', { cadence: 8,
    f(S) { crepuscule(S); S.decor.teinte(0.7, 0.55, 0.65); S.perso('malvera', pm_rev, { expr: { relaxed: 0.5, happy: 0.2 } }); S.perso('kael', pk_creux, { temps: 4 }); S.persos.kael.degats(3);
      S.cam([[0, [-0.4, 0.4, 1.6], [2.0, 1.8, 0.3], 34, 6], [2.6, [-0.3, 0.42, 1.4], [2.0, 1.9, 0.3], 34, 7]]); S.persos.malvera.emissif('iris', new THREE.Color(1.6, 0.4, 0.1)); grade(S, { sat: 0.7, vig: 0.6 }); },
    dessin2D(S) { pluie(S, 1.0); } }),
  plan('yeuxMira', 'temple', { deux: false,
    f(S) { crepuscule(S); S.decor.teinte(0.7, 0.6, 0.75); S.perso('kael', pk_creuxHaut, { temps: 4, expr: { surprised: 0.8, sad: 0.4 } }); S.persos.kael.degats(3); grade(S, { sat: 0.7, vig: 0.6 }); },
    apres(S) { camVisage(S, 'kael', 0.6 - S.lt * 0.03, -0.14, 0.1, 26, 0); },
    dessin2D(S) { const g = S.fx2.c; // reflets tremblants dans les yeux
      for (const [x, y] of [[400, 900], [680, 900]]) { g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(x + Math.sin(S.t * 30) * 3, y, 16, 22, 0, 0, 7); g.fill(); }
      S.fx2.bandes(1); } }),
  // ---------------- SOUVENIR ----------------
  plan('souvenir', 'souvenir', { deux: false,
    f(S) {
      const lt = S.lt;
      S.perso('mira', pmSouv, { expr: { happy: 0.6, relaxed: 0.3 } }); S.perso('kael', pkSouv, { expr: lt > 3.7 ? { happy: 0.8 } : { sad: 0.3, surprised: 0.3 } });
      S.persos.kael.root.scale.setScalar(0.72);
      S.persos.mira.lueur('skin', 0.0); S.persos.mira.emissif('iris', new THREE.Color(0.4, 0.3, 0.1));
      S.cam([[0, [0.0, 0.95, 4.4], [0, 1.0, 0], 30, 0], [5.6, [0.0, 1.0, 3.6], [0, 1.05, 0], 30, 2, 'lin']]);
      LUM.sepia = 0.75; S.decor.sepia(0.75); S.post.uSepia.value = 0.7; S.post.uVig.value = 0.75; S.post.uGrain.value = 0.06; S.post.uBloom.value = 1.0;
      LUM.key.set(0.2, 0.7, 1).normalize(); LUM.keyCol.setRGB(1.15, 1.08, 0.95); LUM.shadeCol.setRGB(0.75, 0.68, 0.7); LUM.rimCol.setRGB(1.4, 1.2, 0.9); LUM.rimAmt = 1.6;
      S.post.uFlash.value = Math.max(1 - lt / 0.4, remap(lt, 5.2, 5.6));
      // lumiere de Mira : soin (particules) et barriere douce autour de l'enfant
      
    },
    dessin2D(S) {
      S.fx2.braises(S.t, 0.9, { col: '255,230,170', seed: 77, n: 50, monte: 0.25 });
      if (S.lt > 1.6) { const a = projOs(S, 'mira', 'rightHand'), b = projOs(S, 'kael', 'chest'); for (let i = 0; i < 12; i++) { const u = ((S.t * 0.7 + i / 12) % 1); S.fx2.halo(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - Math.sin(u * 3.14) * 80, 30, '255,230,160', 0.8); } }
      const g = S.fx2.c; const rg = g.createRadialGradient(780, 300, 10, 780, 300, 900); rg.addColorStop(0, 'rgba(255,230,180,0.3)'); rg.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = rg; g.fillRect(0, 0, 1080, 1920);
    } }),

  // ---------------- TRANSFORMATION ----------------
  plan('eveil', 'temple', { deux: false,
    f(S) { crepuscule(S); S.decor.teinte(0.6, 0.6, 0.8); S.perso('kael', pk_eveil, { expr: { angry: S.lt > 0.4 ? 1 : 0.2, blink: S.lt < 0.4 ? 1 - S.lt / 0.4 : 0 } }); S.persos.kael.degats(3, true);
      if (S.lt > 0.4) { S.persos.kael.emissif('iris', new THREE.Color(0.25, 0.6, 1.1)); S.persos.kael.lueur('iris', 0.7, '#e8fbff'); } },
    apres(S) { camVisage(S, 'kael', 0.65, -0.13, 0.0, 26, 0); },
    dessin2D(S) { if (S.lt > 0.4 && S.lt < 0.55) S.fx2.voile('255,255,255', 0.8); if (S.lt > 0.45) { const p = projOs(S, 'kael', 'head'); S.fx2.crepite([{ x: p.x - 200, y: p.y - 40 }, { x: p.x + 200, y: p.y - 40 }, { x: p.x, y: p.y - 300 }], S.t, 3, 301, { w: 4 }); } S.fx2.bandes(1); } }),
  plan('charge', 'temple', { deux: false,
    f(S) {
      crepuscule(S); const lt = S.lt; const niv = lt < 0.9 ? 1 : lt < 1.8 ? 2 : 3;
      S.decor.teinte(lerp(0.7, 0.35, remap(lt, 0, 3)), lerp(0.7, 0.45, remap(lt, 0, 3)), lerp(0.9, 0.9, 0));
      S.perso('kael', pk_charge, { expr: { angry: 1, aa: lt > 2.8 ? 0.9 : 0.3 } }); S.persos.kael.degats(3, true);
      S.persos.kael.forme(lt > 2.6 ? 1 : 0); S.persos.kael.vent(V(0, 1, 0), 0.6 + niv * 0.4);
      S.persos.kael.emissif('iris', new THREE.Color(0.25, 0.6, 1.1)); S.persos.kael.lueur('iris', 0.7, '#e8fbff'); S.persos.kael.lueur('hair', remap(lt, 2.4, 3.0) * 0.5, '#dff8ff');
      // camera : zoom rotatif rapide autour de lui
      const ang = lerp(-70, 50, EASE.io(clamp(lt / 3.6))) * DEG, r = lerp(4.6, 2.8, clamp(lt / 3.6));
      S.camera.position.set(Math.cos(ang) * r, 0.5 + lt * 0.1, Math.sin(ang) * r); S.camera.up.set(0, 1, 0); S.camera.lookAt(0, 1.3, 0); S.camera.rotateZ(-6 * DEG); S.camera.fov = 38; S.camera.updateProjectionMatrix();
      auraForte(S, 'kael', 'kael', niv, 1.0);
      for (const [t0, i] of [[0, 0], [0.9, 1], [1.8, 2]]) if (lt > t0) { const d = lt - t0; S.fx3.anneau(V(0, 0.1, 0), S.camera, 0.5 + EASE.out(clamp(d / 0.8)) * (4 + i * 3), 0.35, 1 - clamp(d / 0.9), [0.6, 0.9, 1.6], true, S.t); }
      S.fx3.decal(S.fx3.fissuresBleues, [0, 0, 0], 2 + EASE.out(remap(lt, 0.3, 2.5)) * 9, 0.6 + 0.4 * pulse(S.t, 9));
      S.fx3.levitation(V(0, 0, 0), S.t, remap(lt, 0.3, 2.0), 91);
      S.fx3.cercle(V(0, 0.04, 0), V(0, 1, 0), 2.4 + niv * 0.6, remap(lt, 0, 0.5), S.t, COL.kael, 0.8);
      S.fx3.poussiere({ t0: 0.9, pos: [0, 0.1, 0], n: 12, vit: 7, taille: 0.8, vie: 1.2, seed: 95, plat: true, col: 0xb8c8e0 }, lt);
      solLueur(S, [0, 0, 0], [0.2 * niv, 0.45 * niv / 1.5, 0.9 * niv / 1.5], 5);
      S.secousse(0.6 + niv * 0.5, 0, 0); S.post.uHeat.value = 0.4 * niv;
      LUM.keyCol.setRGB(0.85, 0.95, 1.15); LUM.rimCol.setRGB(0.6, 0.9, 1.7); LUM.rimAmt = 1.7;
    },
    apres(S) { const c = S.fx2.proj(S.persos.kael.positionOs('chest'), S.camera); S.post.uHeatC.value.set(c.x / 1080, 1 - c.y / 1920); },
    dessin2D(S) {
      const lt = S.lt; pluie(S, 0.8, lt > 1.0);
      etincellesMontent(S, 'kael', '190,230,255', 20, 311);
      S.fx2.crepite(corpsPts(S, 'kael'), S.t, 2 + Math.floor(lt), 312, { w: 3 });
      // eclairs en orbite + foudre qui le frappe
      const c = projOs(S, 'kael', 'chest'); for (let i = 0; i < 3; i++) { const a = S.t * 6 + i * 2.1; S.fx2.eclair(c.x + Math.cos(a) * 260, c.y + Math.sin(a) * 140, c.x + Math.cos(a + 0.9) * 260, c.y + Math.sin(a + 0.9) * 140, 320 + i + Math.floor(S.t * 12), { w: 4, prof: 4, branches: 1 }); }
      if (lt > 2.5 && lt < 2.75) { S.fx2.eclair(c.x + 40, -20, c.x, c.y, 330, { w: 12, prof: 6, branches: 4 }); S.fx2.voile('220,240,255', 0.4); }
      if (lt > 1.8) S.fx2.rayonsLumiere(c.x, c.y, remap(lt, 1.8, 3.2), S.t, '170,220,255', 16, 4);
    } }),
  plan('explosionForme', 'temple', { deux: false,
    f(S) {
      crepuscule(S); S.decor.teinte(0.4, 0.5, 0.9); const lt = S.lt;
      S.perso('kael', pk_charge, { temps: 3.5, expr: { angry: 1, aa: 0.9 } }); S.persos.kael.forme(1); S.persos.kael.degats(3, true); S.persos.kael.vent(V(0, 1, 0), 1.6);
      S.persos.kael.lueur('hair', 0.5, '#dff8ff'); S.persos.kael.emissif('iris', new THREE.Color(0.25, 0.6, 1.1));
      S.cam([[0, [0, 2.0, 9.0], [0, 4.0, 0], 44, 0], [1.0, [0, 1.6, 10.0], [0, 6.0, 0], 46, 0]]);
      S.fx3.colonne('kael', V(0, 0, 0), S.t, EASE.out(clamp(lt * 3)), 1.0, 0.7, S.camera);
      S.fx3.anneau(V(0, 0.1, 0), S.camera, 0.5 + EASE.out(clamp(lt / 0.8)) * 16, 0.6, 1 - clamp(lt / 1.0), [0.7, 0.95, 1.8], true, S.t);
      // dragon d'eclair qui s'enroule autour de lui
      S.fx3.dragons.kael.maj((u) => { const a = u * 9 + S.t * 3; const h = u * 6 + lt * 3; return V(Math.cos(a) * 1.8, h, Math.sin(a) * 1.8); }, 0.32, S.t, 1, 0.6);
      S.post.uFlash.value = 1 - clamp(lt / 0.2); S.post.uBloom.value = 1.2; S.post.uRadial.value = 1 - clamp(lt / 0.6); S.secousse(3, 0, 2);
      solLueur(S, [0, 0, 0], [0.4, 0.8, 1.6], 8);
    },
    dessin2D(S) { const c = S.fx2.proj(V(0, 1.4, 0), S.camera); S.fx2.rayonsLumiere(c.x, c.y, 1, S.t, '200,235,255', 22, 6); onoma(S, 0.1, 0.9, 'VROOOM', 540, 1500, 150, { col: '#bfe6ff' }); } }),
  plan('heros', 'temple', { deux: false,
    f(S) {
      crepuscule(S); S.decor.teinte(0.55, 0.6, 0.95); const lt = S.lt;
      S.perso('kael', pk_heros, { expr: { angry: 0.7 } }); S.persos.kael.forme(1); S.persos.kael.degats(3, true); S.persos.kael.vent(V(0.3, 1, 0), 1.0);
      S.persos.kael.lueur('hair', 0.12, '#dff8ff'); S.persos.kael.emissif('iris', new THREE.Color(0.1, 0.3, 0.6));
      // contre-plongee, contre-jour
      S.cam([[0, [2.5, 0.3, 0.9], [0, 1.6, 0], 34, 6], [2.4, [2.2, 0.25, 0.8], [0, 1.65, 0], 34, 8]]);
      LUM.key.set(0.6, 0.4, 0.5).normalize(); LUM.keyCol.setRGB(0.9, 0.95, 1.1); LUM.rim.set(-0.5, 0.3, -1).normalize(); LUM.rimCol.setRGB(0.7, 1.0, 1.8); LUM.rimAmt = 1.3;
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.55, 0.9);
      S.post.uBloom.value = 0.85; S.post.uHeat.value = 0.3;
    },
    dessin2D(S) {
      const h = projOs(S, 'kael', 'head'); // couronne d'eclairs
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + S.t * 2; S.fx2.eclair(h.x + Math.cos(a) * 110, h.y - 230 + Math.sin(a) * 26, h.x + Math.cos(a + 1) * 110, h.y - 230 + Math.sin(a + 1) * 26, 340 + i + Math.floor(S.t * 12), { w: 3, prof: 3, branches: 0 }); }
      etincellesMontent(S, 'kael', '200,235,255', 18, 341);
      S.fx2.pinceau('嵐', 860, 330, 230, { col: '#9fe2ff', k: remap(S.lt, 0.3, 0.9), seed: 12, contour: '#0b0712', ep: 22 });
      S.fx2.attaque(['FORME', 'ORAGE'], remap(S.lt, 0.4, 1.2), { y: 1560, seed: 31, couleurs: [[0, '#ffffff'], [0.5, '#bfefff'], [1, '#3fa0ff']] });
    } }),

  // ---------------- COMBAT FINAL ----------------
  plan('envol', 'temple', { cadre(S) { if (S.tw < 0.32) cadre2(S, 'kael', 'malvera', { phi: 30, roll: -3 }); }, temps: [[0.3, 0.42, 0]],
    f(S) {
      crepuscule(S); S.decor.teinte(0.55, 0.6, 0.95);
      S.perso('kael', pk_envol, { expr: { angry: 1 } }); S.persos.kael.forme(1); S.persos.kael.degats(3, true); S.persos.kael.lueur('hair', 0.35, '#dff8ff');
      S.perso('malvera', pm_envol, { expr: S.tw > 0.3 ? { surprised: 1 } : { angry: 0.4 }, sol: S.tw < 0.32 });
      S.cam([[0, [0.0, 0.6, 5.0], [0.5, 1.4, 0], 38, -3], [0.3, [0.4, 0.5, 4.4], [2.0, 1.6, 0], 36, -4], [1.2, [1.0, 0.3, 4.6], [2.6, 7.0, 0], 44, -6, 'out']]);
      if (S.tw > 0.1 && S.tw < 0.3) S.fantomes.push({ perso: 'kael', piste: pk_envol, t: 0.1, n: 1, pas: 0, col: 0x5ab0ff, op: 0.6 });
      S.secousse(3, 0.32, 4); impactFrame(S, 0.3, 3);
      S.fx3.explosion({ t0: 0.32, pos: [2.2, 1.2, 0], pal: 'bleu', taille: 1.6, vie: 0.7, seed: 401, fumee: 5, debris: 12 }, S.tw, S.camera);
      S.fx3.aura('orage', S.persos.kael, S.camera, S.t, 0.6, 1.0);
    },
    dessin2D(S) { if (S.tw > 0.32 && S.tw < 0.6) { const p = projOs(S, 'malvera', 'chest'); S.fx2.radiales(p.x, p.y, S.t, { n: 110, r0: 260, ink: true }); } if (S.tw > 0.4) S.fx2.paralleles(-Math.PI / 2, S.t, { n: 46, col: 'rgba(255,255,255,0.6)' }); sousCoup(S, 0.34, 'malvera', 'head', -1.8, 42); onoma(S, 0.32, 0.6, 'DOOM', 400, 460, 160); } }),
  plan('arene', 'nuages', {
    f(S) { couchant(S); S.perso('malvera', P([[0, 'projete', 'io', { pos: [0, 9, -4], pitch: -40, yaw: -90 }], [1.2, 'saut', 'out', { pos: [0.6, 3.0, -1.5], pitch: 0 }]]), { sol: false });
      S.cam([[0, [6, 1.5, 18], [0, 3, -10], 42, 0], [1.2, [4, 2.5, 15], [0, 4, -10], 42, 2, 'io']]); },
    dessin2D(S) { const s = S.fx2.proj(V(0, 30, -300), S.camera); S.fx2.flare(s.x, s.y, 0.6); S.fx2.braises(S.t, 0.6, { col: '255,220,180', seed: 81, n: 30, monte: 0.4 }); } }),
  // echanges dans le ciel : deux trainees (bleue / rouge) qui se percutent, puis gros plans
  plan('ciel', 'nuages', { cadre(S) { if (S.tw >= 0.95) cadre2(S, S.tw < 1.55 ? 'kael' : 'malvera', S.tw < 1.55 ? 'malvera' : 'kael', { phi: 50, roll: S.tw < 1.55 ? 10 : -10 }); }, deux: false, temps: arrets(I_CIEL, 2 / 24),
    f(S) {
      couchant(S); const tw = S.tw; const loin = tw < 0.95;
      S.perso('kael', pk_ciel, { expr: { angry: 1 }, cadence: 24, sol: false }); S.persos.kael.forme(1); S.persos.kael.degats(3, true); S.persos.kael.lueur('hair', 0.3, '#dff8ff');
      S.perso('malvera', pm_ciel, { expr: { angry: 0.6 }, cadence: 24, sol: false });
      if (loin) { const ox = Math.sin(tw * 9) * 3, oy = 6 + Math.cos(tw * 7) * 2; S.persos.kael.root.position.add(V(ox - 2, oy, -6)); S.persos.malvera.root.position.add(V(ox - 2, oy, -6)); S.cam([[0, [6, 2, 14], [-2, 8, -6], 40, 0], [0.95, [5, 2.5, 13], [-2, 8, -6], 40, 4]], { temps: tw }); }
      else S.cam([[0.95, [0.2, 4.2, 2.4], [0, 3.6, 0], 32, 10], [1.5, [0.3, 4.2, 2.2], [0, 3.7, 0], 30, 12], [1.55, [-1.6, 3.2, 1.6], [0.2, 3.9, 0], 32, -10, 'snap'], [2.8, [-1.4, 3.4, 1.4], [0.3, 4.1, 0], 30, -12]], { temps: tw });
      I_CIEL.forEach((t, i) => S.secousse(1.4, t + i * 2 / 24, 7)); impactFrame(S, 2.3 + 5 * 2 / 24, 2);
      S.fx3.aura('orage', S.persos.kael, S.camera, S.t, 0.3, 0.65); S.fx3.aura('malvera', S.persos.malvera, S.camera, S.t, 0.3, 0.65);
    },
    dessin2D(S) {
      const tw = S.tw;
      if (tw < 0.95) { // trainees de lumiere vues de loin, etincelles a chaque rencontre
        const a = projOs(S, 'kael', 'chest'), b = projOs(S, 'malvera', 'chest');
        S.fx2.smear([{ x: a.x - 400, y: a.y + 200 }, { x: a.x - 150, y: a.y + 60 }, a], '#6fb8ff', 40, 0.9); S.fx2.smear([{ x: b.x + 400, y: b.y - 180 }, { x: b.x + 150, y: b.y - 60 }, b], '#ff6a5a', 40, 0.9);
        S.fx2.etincelle((a.x + b.x) / 2, (a.y + b.y) / 2, 90 + 30 * pulse(S.t, 30), 501 + Math.floor(S.t * 12), { col: '#ffffff' });
      } else {
        I_CIEL.forEach((t, i) => { const d = tw - t; if (d >= 0 && d < 0.12) { const p = etoile(S, S.persos.malvera.positionOs(i % 2 ? 'chest' : 'leftLowerArm'), 120, 510 + i, '#bfe6ff'); } });
        if (tw > 2.2 && tw < 2.32) smear(S, 'kael', 'rightFoot', V(0.8, 0.4, 0).normalize(), 1.0, '#9fd8ff', 52);
        S.fx2.paralleles(0.3, S.t, { n: 30, col: 'rgba(255,255,255,0.5)' });
      }
      onoma(S, 0.0, 0.9, 'ZZZT', 300, 380, 110, { col: '#bfe6ff' });
    } }),
  plan('touche', 'nuages', { temps: [[0, 0.12, 0]],
    f(S) {
      couchant(S); const lt = S.lt;
      S.perso('kael', pk_touche, { expr: { angry: 1 } }); S.persos.kael.forme(1); S.persos.kael.degats(3, true); S.persos.kael.lueur('hair', 0.3, '#dff8ff');
      S.perso('malvera', pm_touche, { expr: lt > 0.8 ? { surprised: 0.7, angry: 0.5 } : { surprised: 0.5, sad: 0.3 } }); S.persos.malvera.degats(3);
      if (lt < 0.7) S.cam([[0, [-1.0, 1.4, 2.4], [0.4, 1.3, 0], 32, -6], [0.7, [-0.9, 1.4, 2.2], [0.4, 1.3, 0], 32, -8]]);
      impactFrame(S, 0, 2); S.secousse(2.0, 0, 5);
    },
    apres(S) { if (S.lt >= 0.7) camVisage(S, 'malvera', 1.3 - (S.lt - 0.7) * 0.08, 0.05, -0.3, 28, -3); },
    dessin2D(S) { if (S.lt < 0.4) { const p = projOs(S, 'malvera', 'chest'); S.fx2.etincelle(p.x, p.y, 180, 520, { col: '#bfe6ff' }); } if (S.lt > 0.9) { const p = projOs(S, 'malvera', 'head'); S.fx2.sueur(p.x - 120, p.y - 60, 1.1, 1); } } }),
  plan('liberation', 'nuages', { cadre(S) { camVisage(S, 'malvera', 1.7 + S.lt * 0.25, -0.35, 0.3, 34, -4); },
    f(S) {
      couchant(S); const lt = S.lt; S.decor.teinte(lerp(1, 0.75, remap(lt, 0.8, 1.2)), lerp(1, 0.4, remap(lt, 0.8, 1.2)), lerp(1, 0.45, remap(lt, 0.8, 1.2)));
      S.perso('malvera', pm_lib, { expr: { angry: 1, aa: lt > 0.9 ? 0.6 : 0 } }); S.persos.malvera.degats(3);
      S.persos.malvera.emissif('iris', lt > 0.9 ? new THREE.Color(2.4, 0.2, 0.0) : new THREE.Color(1.6, 0.4, 0.1)); S.persos.malvera.lueur('iris', lt > 0.9 ? 0.8 : 0.3, '#ff3a1a');
      S.cam([[0, [2.6, 0.5, 3.4], [2.6, 1.6, 0], 34, -4], [2.3, [2.6, 0.4, 3.9], [2.6, 2.2, 0], 38, -6, 'out']]);
      auraForte(S, 'malvera', 'malvera', lt > 0.9 ? 3 : 1, 1.1);
      if (lt > 0.9) { const d = lt - 0.9; S.fx3.anneau(V(2.6, 0.1, 0), S.camera, 0.5 + EASE.out(clamp(d / 0.8)) * 9, 0.4, 1 - clamp(d / 1.0), [1.4, 0.2, 0.1], true, S.t); S.fx3.decal(S.fx3.fissuresViolettes, [2.6, 0, 0], 3 + EASE.out(clamp(d * 2)) * 6, 0.9); }
      S.secousse(lt > 0.9 ? 1.6 : 0.3, 0, 0); flashCouleur(S, 0.9, [1, 0.2, 0.1], 0.15);
      S.post.uHeat.value = 0.5; const c = S.fx2.proj(S.persos.malvera.positionOs('chest'), S.camera); S.post.uHeatC.value.set(c.x / 1080, 1 - c.y / 1920);
    },
    dessin2D(S) { etincellesMontent(S, 'malvera', '255,110,70', 18, 551); if (S.lt > 0.9) { const p = projOs(S, 'malvera', 'chest'); S.fx2.radiales(p.x, p.y, S.t, { n: 110, r0: 380, ink: true }); onoma(S, 0.9, 1.0, 'GOGOGO', 540, 360, 120, { col: '#ff5a3a' }); } } }),
  // Vorax protege Kael (bouclier de flammes noires), echange de regards
  plan('protege', 'nuages', { temps: [[0.25, 0.4, 0]],
    f(S) {
      couchant(S); S.decor.teinte(0.8, 0.5, 0.55); const tw = S.tw;
      S.perso('kael', pk_prot, { expr: { surprised: 0.8, sad: 0.3 }, sol: false }); S.persos.kael.forme(1); S.persos.kael.degats(3, true);
      S.perso('malvera', pm_prot, { expr: { angry: 1 } }); S.persos.malvera.degats(3);
      if (tw > 0.05) S.perso('vorax', pv_prot, { expr: { angry: 0.8 } }); S.persos.vorax.degats(2);
      if (S.lt < 1.4) S.cam([[0, [-0.6, 1.0, 3.6], [-0.3, 1.0, 0], 36, 3], [1.4, [-0.5, 1.0, 3.3], [-0.3, 1.1, 0], 34, 5]]);
      if (tw > 0.25) { S.fx3.hexa(V(-0.3, 1.1, 0), 1.1, S.t, 0.6, clamp((tw - 0.25) * 0.8), V(0.4, 1.3, 0), COL.vorax); S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, 0.6, 1.0); }
      S.secousse(2.0, 0.25, 5); impactFrame(S, 0.25, 2, false);
      if (tw < 0.22) S.fantomes.push({ perso: 'vorax', piste: pv_prot, t: 0.1, n: 1, pas: 0, col: 0x9a3cff, op: 0.6 });
    },
    apres(S) { if (S.lt >= 1.4) camTete(S, 'vorax', [0.35, -0.06, 0.75], [0, -0.05, 0], 28, 5); },
    dessin2D(S) { if (S.tw > 0.25 && S.tw < 0.6) { const p = S.fx2.proj(V(0.4, 1.3, 0), S.camera); S.fx2.etincelle(p.x, p.y, 170, 560, { col: '#e2b8ff' }); } S.fx2.braises(S.t, 0.8, { col: '200,110,255', seed: 561, n: 40, monte: 2 }); } }),
  // gag : front contre front, etincelle entre les yeux
  plan('dispute', 'nuages', { cadre(S) { cadre2(S, 'kael', 'vorax', { phi: 0, haut: 0.02, fov: 30, marge: 0.42, vise: -0.04 }); }, cadence: 8,
    f(S) {
      couchant(S); S.perso('kael', pk_disp, { expr: { angry: 1 } }); S.persos.kael.forme(1); S.persos.kael.degats(3, true);
      S.perso('vorax', pv_disp, { expr: { angry: 1 } }); S.persos.vorax.degats(2);
      S.cam([[0, [-0.3, 1.5, 1.5], [-0.3, 1.45, 0.3], 30, 0], [3.4, [-0.3, 1.5, 1.35], [-0.3, 1.45, 0.3], 30, 0]]);
      grade(S, { sat: 1.35, vig: 0.2 });
    },
    dessin2D(S) {
      const a = projOs(S, 'kael', 'head'), b = projOs(S, 'vorax', 'head');
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 40; for (let i = 0; i < 3; i++) S.fx2.eclair(a.x + 60, my + (i - 1) * 20, b.x - 60, my + (i - 1) * 20, 570 + i + Math.floor(S.t * 12), { w: 4, col: i % 2 ? '#c08aff' : '#6fb8ff', prof: 4, branches: 0 });
      S.fx2.colere(a.x - 70, a.y - 150, 1.0, pulse(S.t, 12)); S.fx2.colere(b.x + 70, b.y - 150, 1.0, pulse(S.t, 12));
      S.fx2.etincelle(mx, my, 50 + 20 * pulse(S.t, 30), 580 + Math.floor(S.t * 12), { col: '#ffffff', pics: 8 });
      onoma(S, 1.2, 1.0, 'GRRR', 540, 420, 110, { col: '#ffde3a' });
    } }),
  // Malvera charge sa sphere : dragon d'ombre qui sort d'un cercle magique, compte a rebours
  plan('nuit', 'nuages', {
    f(S) {
      couchant(S); const lt = S.lt; S.decor.teinte(0.55, 0.3, 0.38);
      S.perso('malvera', pm_nuit, { expr: { angry: 1, aa: lt > 0.4 && lt < 1.6 ? 0.8 : 0 }, sol: false }); S.persos.malvera.degats(3);
      S.persos.malvera.emissif('iris', new THREE.Color(2.4, 0.2, 0)); S.persos.malvera.lueur('iris', 0.7, '#ff3a1a');
      S.cam([[0, [1.2, 2.0, 2.6], [0, 4.6, -4], 38, -6], [2.8, [1.0, 1.6, 3.4], [0, 5.6, -4], 42, -4]]);
      S.fx3.aura('malvera', S.persos.malvera, S.camera, S.t, 0.9, 1.2);
      S.fx3.cercle(V(0, 7.6, -5), V(0, -0.4, 1), 2.6, remap(lt, 0, 0.5), S.t, COL.malvera);
      const r = 0.3 + remap(lt, 0.2, 2.6) * 1.6; S.fx3.orbe('vorax', SPH, S.camera, S.t, r);
      if (lt > 1.4) S.fx3.dragons.malvera.maj((u) => { const a = u * 5 + S.t * 2; return V(Math.cos(a) * (3 - u * 1.5), 7.5 + Math.sin(a) * 1.5 + u * 1.5, -6 + Math.sin(u * 3) * 2); }, 0.45, S.t, clamp((lt - 1.4) * 3), 0.8);
      S.secousse(0.8, 0, 0); grade(S, { sat: 1.0, vig: 0.6 });
    },
    dessin2D(S) {
      const lt = S.lt; S.fx2.braises(S.t, 1, { col: '255,80,60', seed: 591, n: 60, monte: -2 });
      S.fx2.pinceau('夜', 820, 1300, 280, { col: '#ff3a2a', k: remap(lt, 0.4, 1.0), seed: 15, contour: '#0b0712', ep: 22 });
      S.fx2.attaque(['NUIT', 'ÉTERNELLE !'], remap(lt, 0.45, 1.4), { y: 1500, secousse: 8, seed: 37, couleurs: [[0, '#ffe0d0'], [0.45, '#ff4a3a'], [1, '#3a0408']], trait: '#100204' });
    } }),
  // silence peint avant le choc
  plan('avantChoc', 'nuages', { deux: false,
    f(S) {
      couchant(S); S.decor.teinte(0.5, 0.3, 0.38);
      S.perso('kael', pk_lum, { temps: 0, fige: true }); S.persos.kael.forme(1); S.persos.kael.degats(3, true); S.perso('vorax', pv_lum, { temps: 0, fige: true }); S.persos.vorax.degats(2);
      S.cam([[0, [0.2, 0.3, 6.4], [0, 4.0, -4], 40, 0], [1.2, [0.2, 0.3, 6.2], [0, 4.1, -4], 40, 0, 'lin']]);
      S.fx3.orbe('vorax', SPH, S.camera, S.t, 1.9);
      grade(S, { sat: 0.6, vig: 0.7, tint: [1.0, 0.8, 0.8], amt: 0.4 });
    },
    dessin2D(S) { S.fx2.bandes(1); } }),
  // LUMIERE JUMELLE : cercle d'eclair devant les paumes, fond bleu + lignes de vitesse, dragon de foudre et dragon de flammes noires
  plan('lumiere', 'nuages', { deux: false,
    f(S) {
      couchant(S); const lt = S.lt;
      const fondCri = lt < 1.6; S.decor.groupe.visible = !fondCri; if (fondCri) S.fond = 0x0c2a8a; else S.decor.teinte(0.7, 0.6, 0.8);
      S.perso('kael', pk_lum, { expr: { angry: 1, aa: lt > 0.15 && lt < 1.5 ? 0.85 : 0.3 } }); S.persos.kael.forme(1); S.persos.kael.degats(3, true); S.persos.kael.lueur('hair', 0.4, '#dff8ff');
      S.persos.kael.emissif('iris', new THREE.Color(0.25, 0.6, 1.1)); S.persos.kael.lueur('iris', 0.6, '#e8fbff');
      if (!fondCri) { S.perso('vorax', pv_lum, { expr: { angry: 1 } }); S.persos.vorax.degats(2); }
      if (fondCri) camVisage(S, 'kael', 1.1 - lt * 0.12, -0.12, 0.35, 30, -6);
      else S.cam([[1.6, [0.6, 0.6, 6.8], [0, 2.6, -2], 46, 6], [2.4, [0.5, 0.5, 6.6], [0, 3.0, -3], 48, 6]]);
      S.fx3.aura('orage', S.persos.kael, S.camera, S.t, 0.8, 1.1);
      if (!fondCri) S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, 0.7, 1.0);
      const m = S.persos.kael.positionOs('rightHand');
      S.fx3.cercle(m.clone().add(V(0, 0.2, -0.4)), V(0, 0.4, -1), 0.9, remap(lt, 1.2, 1.5), S.t, COL.kael);
      if (lt > 1.9) { // deux dragons entrelaces (spirale bleue / violette)
        const k = EASE.out(remap(lt, 1.9, 2.4));
        const A = V(0, 1.6, 1.4), B = V(0, 6.0, -5.0);
        const ch = (ph) => (u) => { const uu = u * k; const p = A.clone().lerp(B, uu); const a = uu * 14 + S.t * 6 + ph; p.x += Math.cos(a) * 0.6; p.y += Math.sin(a) * 0.6; return p; };
        S.fx3.dragons.kael.maj(ch(0), 0.35, S.t, 1, 0.9); S.fx3.dragons.vorax.maj(ch(Math.PI), 0.3, S.t, 1, 0.9);
      }
      S.secousse(lt > 1.9 ? 2 : 0.4, 0, 0);
    },
    dessin2D(S) {
      const lt = S.lt;
      if (lt < 1.6) { S.fx2.radiales(540, 900, S.t, { n: 120, r0: 540, col: 'rgba(200,230,255,0.6)' }); S.fx2.pinceau('光', 820, 520, 300, { col: '#ffe08a', k: remap(lt, 0.1, 0.7), seed: 17, contour: '#0b0712', ep: 22 }); S.fx2.attaque(['LUMIÈRE', 'JUMELLE !'], remap(lt, 0.15, 1.0), { y: 1250, secousse: 8, seed: 41, couleurs: [[0, '#ffffff'], [0.5, '#bfe8ff'], [1, '#6a5aff']] }); }
      else S.fx2.paralleles(-1.0, S.t, { n: 40, col: 'rgba(255,255,255,0.6)' });
    } }),
  // choc final : rayon contre sphere, ecran coupe en deux, panoramique sur image fixe, percee, dome de lumiere
  plan('choc', 'nuages', { deux: false,
    f(S) {
      couchant(S); const lt = S.lt; S.decor.teinte(0.7, 0.55, 0.75);
      S.perso('kael', pk_lum, { temps: 2.4, expr: { angry: 1, aa: 0.9 } }); S.persos.kael.forme(1); S.persos.kael.degats(3, true); S.persos.kael.lueur('hair', 0.4, '#dff8ff');
      S.perso('vorax', pv_lum, { temps: 2.4, expr: { angry: 1, aa: 0.7 } }); S.persos.vorax.degats(2);
      if (lt < 2.2) S.perso('malvera', pm_nuit, { expr: lt > 1.6 ? { surprised: 1, aa: 0.8 } : { angry: 1 }, sol: false }); S.persos.malvera.degats(3);
      if (lt < 0.9) S.cam([[0, [0.5, 0.5, 6.2], [0, 4.2, -3], 40, -4], [0.9, [0.4, 0.6, 5.8], [0, 4.4, -3], 40, -6]]);
      else if (lt < 1.6) S.cam([[0.9, [-0.8, 0.55, 0.6], [-0.45, 1.5, 2.0], 32, -3], [1.6, [0.8, 0.55, 0.6], [0.45, 1.5, 2.0], 32, 3, 'lin']]);   // panoramique lent sur les deux visages (image fixe)
      else if (lt < 2.2) camTete(S, 'malvera', [0.0, -0.01, 0.3], [0, -0.01, 0], 24, 0);
      else S.cam([[2.2, [0, 20, 80], [0, 6, -6], 40, 0], [3.6, [0, 22, 86], [0, 8, -6], 40, 0]]);
      const C = chocPos(lt);
      if (lt < 2.2) {
        const m = S.persos.kael.positionOs('rightHand');
        const ch = (ph, r) => (u) => { const p = m.clone().lerp(C, u); const a = u * 14 + S.t * 6 + ph; p.x += Math.cos(a) * r; p.y += Math.sin(a) * r; return p; };
        S.fx3.dragons.kael.maj(ch(0, 0.5), 0.35, S.t, 1, 1); S.fx3.dragons.vorax.maj(ch(Math.PI, 0.5), 0.3, S.t, 1, 1);
        S.fx3.orbe('vorax', SPH.clone().lerp(C, 0.4), S.camera, S.t, 1.9 - remap(lt, 1.6, 2.2) * 1.6);
        S.fx3.orbe('kael', C, S.camera, S.t, 0.7 + 0.15 * pulse(S.t, 23));
        for (let i = 0; i < 3; i++) { const d = ((lt * 2.2 + i / 3) % 1); S.fx3.anneau(C, S.camera, 0.4 + d * 3.2, 0.12, (1 - d) * 0.9, [1.2, 1.0, 1.6], false, S.t + i); }
      }
      if (lt > 2.2) { const d = lt - 2.2; S.fx3.domeLumiere(V(0, 6, -6), 2 + EASE.out(clamp(d / 1.2)) * 26, S.t, 1 - clamp((d - 0.8) / 0.6), [0.7, 0.6, 1.8]); S.fx3.explosion({ t0: 2.2, pos: [0, 6, -6], pal: 'violet', taille: 9, vie: 1.2, seed: 601, fumee: 6, debris: 10 }, lt, S.camera); }
      S.secousse(lt < 2.2 ? 1.2 + 0.6 * pulse(S.t, 20) : 2.0, 0, 0);
      S.post.uFlash.value = lt > 2.0 && lt < 2.25 ? 1 : 0; impactFrame(S, 2.25, 3);
      S.post.uChroma.value = Math.max(S.post.uChroma.value, lt < 2.2 ? 0.6 : 0);
    },
    dessin2D(S) {
      const lt = S.lt;
      if (lt < 0.9) S.fx2.scission(1, S.t);
      if (lt < 2.2) { const p = S.fx2.proj(chocPos(lt), S.camera); if (p.z < 1) { S.fx2.halo(p.x, p.y, 520, '255,250,255', 0.5); S.fx2.etincelle(p.x, p.y, 130 + 30 * pulse(S.t, 19), 610 + Math.floor(S.t * 12), { col: '#ffffff', ink: false, pics: 16 }); } }
      if (lt > 2.9) onoma(S, 2.9, 0.7, 'DOOOM', 540, 1300, 170, { col: '#ffde3a' });
    } }),
  plan('fin', 'nuages', {
    f(S) {
      couchant(S); const lt = S.lt;
      S.perso('kael', pk_fin, { expr: { sad: 0.2, angry: 0.3, blink: 0.2 } }); S.persos.kael.forme(lt < 1.0 ? 1 : 0); S.persos.kael.degats(3);
      S.perso('malvera', P([[0, variante('genou', { head: [-20, 0, 0] }), 'io', { pos: [0.2, 0, -3.0], yaw: 0 }]]), { expr: { happy: 0.6, angry: 0.3 } }); S.persos.malvera.degats(3);
      S.cam([[0, [0.6, 1.0, 1.8], [0.1, 0.9, -3], 34, 3], [2.0, [0.5, 0.95, 1.4], [0.1, 0.9, -3], 32, 4]]);
      // Malvera se defait en cendres (fantome qui s'efface + braises)
      S.persos.malvera.lueur('cloth', remap(lt, 0.4, 1.4), '#2a2026'); S.persos.malvera.lueur('hair', remap(lt, 0.4, 1.4), '#2a2026'); S.persos.malvera.lueur('skin', remap(lt, 0.4, 1.4), '#2a2026'); S.persos.malvera.lueur('face', remap(lt, 0.6, 1.4), '#2a2026');
      if (lt > 1.4) S.persos.malvera.root.visible = false;
      S.post.uFlash.value = 1 - clamp(lt / 0.3);
    },
    dessin2D(S) { const lt = S.lt; if (lt > 0.4) S.fx2.braises(S.t, 1 - remap(lt, 1.6, 2.0), { col: '255,120,80', seed: 621, n: 70, monte: 3 }); } }),

  // ---------------- ACCALMIE, MENACE ----------------
  plan('couchant', 'nuages', { cadence: 8,
    f(S) {
      couchant(S); S.perso('kael', pkCou, { expr: { happy: 0.3, relaxed: 0.4 } }); S.persos.kael.degats(3); S.perso('vorax', pvCou, { expr: { relaxed: 0.4 } }); S.persos.vorax.degats(2);
      S.persos.kael.vent(V(1, 0.3, 0), 0.5); S.persos.vorax.vent(V(1, 0.3, 0), 0.5);
      S.cam([[0, [0, 0.9, -3.0], [0, 1.3, 2.0], 36, 0], [2.6, [0, 1.0, -2.6], [0, 1.35, 2.0], 36, 0, 'lin']]);   // de face, soleil derriere la camera ; puis de dos
      LUM.key.set(0, 0.3, -1).normalize();
    },
    dessin2D(S) { S.fx2.braises(S.t, 0.9, { col: '255,200,150', seed: 631, n: 40, monte: 0.3 }); } }),
  plan('ventre', 'nuages', { cadence: 8,
    f(S) {
      couchant(S); S.perso('kael', pkCou, { expr: { surprised: 0.6, happy: 0.3 } }); S.persos.kael.degats(3); S.perso('vorax', pvCou, { expr: { angry: 0.4 } }); S.persos.vorax.degats(2);
      S.cam([[0, [0, 1.4, 6.0], [0, 1.0, 2.0], 32, 0], [2.0, [0, 1.4, 5.6], [0, 1.0, 2.0], 32, 0]]);
      LUM.key.set(0, 0.4, 1).normalize();
    },
    dessin2D(S) { onoma(S, 0.2, 0.9, 'GROOO…', 380, 1250, 90, { col: '#ffe0c0' }); if (S.lt > 0.6) { const p = projOs(S, 'vorax', 'head'); S.fx2.sueur(p.x + 70, p.y - 70, 1.2, 1); } } }),
  plan('ombre', 'nuages', { deux: false,
    f(S) {
      couchant(S); const lt = S.lt; const k = remap(lt, 0.0, 1.0);
      S.decor.teinte(lerp(1, 0.55, k), lerp(1, 0.08, k), lerp(1, 0.12, k));
      S.perso('kael', pkCou, { expr: { surprised: lt > 1 ? 0.8 : 0.3 }, fige: true }); S.persos.kael.degats(3); S.perso('vorax', pvCou, { expr: { surprised: lt > 1 ? 0.6 : 0.1 }, fige: true }); S.persos.vorax.degats(2);
      S.cam([[0, [0, 0.4, 5.0], [0, 6, -20], 44, 0], [4.4, [0, 0.35, 4.4], [0, 8, -20], 46, 0, 'lin']]);
      grade(S, { sat: 0.8, vig: 0.75, dark: 0.1 * k });
    },
    dessin2D(S) {
      const lt = S.lt; const g = S.fx2.c; const k = remap(lt, 0.8, 2.2);
      // silhouette colossale dans le ciel : cornes, epaules, ailes, yeux qui s'ouvrent
      if (k > 0) { g.save(); g.globalAlpha = k * 0.92; g.fillStyle = '#0a0204';
        g.beginPath(); g.moveTo(-100, 1100); g.quadraticCurveTo(200, 500, 360, 520); g.lineTo(380, 300); g.lineTo(450, 420); g.quadraticCurveTo(540, 360, 630, 420); g.lineTo(700, 300); g.lineTo(720, 520); g.quadraticCurveTo(880, 500, 1180, 1100); g.lineTo(1180, 1300); g.lineTo(-100, 1300); g.fill();
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(540 + s * 200, 650); g.lineTo(540 + s * 700, 120); g.lineTo(540 + s * 620, 420); g.lineTo(540 + s * 800, 380); g.lineTo(540 + s * 560, 760); g.fill(); }
        g.restore();
        const o = remap(lt, 2.2, 2.6); if (o > 0) for (const s of [-1, 1]) { g.save(); g.translate(540 + s * 60, 470); g.scale(1, o); g.fillStyle = '#ff2a10'; g.shadowColor = '#ff2a10'; g.shadowBlur = 40; g.beginPath(); g.moveTo(-50 * s, 0); g.quadraticCurveTo(0, -24, 50 * s, -6); g.quadraticCurveTo(0, 18, -50 * s, 0); g.fill(); g.fillStyle = '#fff0a0'; g.beginPath(); g.ellipse(6 * s, -3, 5, 12, 0, 0, 7); g.fill(); g.restore(); }
      }
      // braises figees en l'air
      S.fx2.braises(1.0, 0.8, { col: '255,120,90', seed: 641, n: 40, monte: 0.3 });
    } }),
  plan('miraCorrompue', 'nuages', { deux: false,
    f(S) {
      couchant(S); const lt = S.lt; S.decor.teinte(0.5, 0.08, 0.12);
      S.perso('mira', pmCorr, { expr: { relaxed: 0.5, sad: 0.2 } });
      const k = remap(lt, 0.3, 1.4); // les yeux virent de l'or au rouge
      S.persos.mira.emissif('iris', new THREE.Color(lerp(0.4, 2.2, k), lerp(0.3, 0.1, k), lerp(0.1, 0.05, k))); S.persos.mira.lueur('iris', 0.3 + k * 0.4, k > 0.5 ? '#ff2a10' : '#ffc040');
      camVisage(S, 'mira', 0.85 - lt * 0.12, 0.0, 0.0, 26, 0);
      LUM.key.set(0, 0.2, -1).normalize(); LUM.keyCol.setRGB(0.5, 0.3, 0.35); LUM.rimCol.setRGB(1.8, 0.2, 0.1); LUM.rimAmt = 1.8;
      S.fx3.aura('malvera', S.persos.mira, S.camera, S.t, 0.3 * k, 0.8);
      grade(S, { sat: 0.9, vig: 0.75 });
    },
    dessin2D(S) { S.fx2.bandes(1); } }),
  plan('choque', 'nuages', { deux: false,
    f(S) { couchant(S); S.decor.teinte(0.5, 0.1, 0.15); S.perso('kael', pkCou, { expr: { surprised: 1, sad: 0.4 } }); S.persos.kael.degats(3); },
    apres(S) { camVisage(S, 'kael', 0.62 - S.lt * 0.08, -0.05, 0.0, 22, 0); },
    dessin2D(S) { if (S.lt > 1.35) { const g = S.fx2.c; g.fillStyle = '#000'; g.fillRect(0, 0, 1080, 1920); } else { const p = projOs(S, 'kael', 'head'); S.fx2.sueur(p.x + 260, p.y - 150, 1.8, 1); S.fx2.bandes(1); } } }),
  plan('aSuivre', 'nuages', { deux: false,
    f(S) { S.decor.groupe.visible = false; S.fond = 0x000000; },
    dessin2D(S) { const g = S.fx2.c; g.fillStyle = '#000'; g.fillRect(0, 0, 1080, 1920); S.fx2.aSuivreGros(remap(S.lt, 0.15, 0.6)); } }),

  // ---------------- ENDING ----------------
  plan('ending', 'nuages', { deux: false,
    f(S) {
      couchant(S); S.perso('kael', P([[0, 'defi', 'io', { pos: [-0.4, 0, 0], yaw: 200 }]]), { expr: { relaxed: 0.5 }, fige: true }); S.persos.kael.degats(3);
      S.perso('vorax', P([[0, 'bras', 'io', { pos: [0.5, 0, 0.2], yaw: 160 }]]), { fige: true });
      S.cam([[0, [0, 1.0, -4.0], [0, 1.6, 0], 34, 0], [3.0, [0.4, 1.0, -4.0], [0.2, 1.6, 0], 34, 0, 'lin']]);
      grade(S, { sat: 0.85, vig: 0.6, tint: [1.1, 0.95, 0.85], amt: 0.3 });
    },
    dessin2D(S) {
      const g = S.fx2.c; const y0 = 1900 - S.lt * 280; g.save(); g.globalAlpha = 0.95;
      const L = ['TONNERRE & CENDRES — Épisode 2', '', 'Kaël · Vorax · Malvéra', 'Mira · Roko · Zéna', '', 'Animation : code Three.js', 'Voix : Supertonic 3 (synthèse)', 'Musique et bruitages : synthèse'];
      L.forEach((l, i) => S.fx2._texte(l, 540, y0 + i * 70, { font: 'Rounded', taille: 46, ep: 8, fill: '#ffffff', maxW: 900, ombre: false }));
      g.restore();
    } }),
  // ---------------- PROCHAIN EPISODE ----------------
  plan('prochain', 'ville', { deux: false,
    f(S) {
      const lt = S.lt; const k = Math.floor(lt / 1.2);
      S.decor.groupe.visible = k === 1 || k === 2; nuitVille(S); S.decor.teinte(0.6, 0.2, 0.3);
      if (k === 0) { S.fond = 0x000000; S.perso('mira', pmCorr, { expr: { relaxed: 0.5 } }); S.persos.mira.emissif('iris', new THREE.Color(2.2, 0.1, 0.05)); S.persos.mira.lueur('iris', 0.6, '#ff2a10'); camTete(S, 'mira', [0.4, -0.05, 0.9], [0, -0.05, 0], 28, -6); LUM.key.set(1, 0.2, 0).normalize(); LUM.keyCol.setRGB(0.4, 0.2, 0.25); }
      else if (k === 1) { S.perso('kael', P([[0, 'sprint', 'io', { pos: [-2 + (lt - 1.2) * 3, 0, 0], yaw: 90 }]]), { expr: { angry: 1 } }); S.persos.kael.forme(1); S.cam([[1.2, [0, 0.6, 4], [0, 1.2, 0], 40, -6], [2.4, [1, 0.6, 4], [1, 1.2, 0], 40, -6]]);
        for (let i = 0; i < 3; i++) S.fx3.explosion({ t0: 1.3 + i * 0.25, pos: [-3 + i * 1.2, 0.5, -1.5], pal: 'feu', taille: 1.4, vie: 0.7, seed: 700 + i, fumee: 4, debris: 8 }, lt, S.camera); }
      else if (k === 2) { S.perso('vorax', P([[0, 'garde', 'io', { pos: [0, 0, 0], yaw: 30 }]]), { expr: { angry: 1 } }); S.cam([[2.4, [1.2, 1.2, 2.6], [0, 1.2, 0], 34, 6], [3.6, [1.0, 1.2, 2.2], [0, 1.2, 0], 34, 8]]); S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, 0.7, 1.0); }
      else { S.fond = 0x08040e; }
    },
    dessin2D(S) {
      const lt = S.lt; S.fx2.bandeau('PROCHAIN ÉPISODE', null, 1, { fond: '#0b0712', col: '#ff6a5a' });
      if (lt > 3.6) { S.fx2.logo(540, 760, 0.7, remap(lt, 3.6, 3.9)); S.fx2._texte('Épisode 3 : Le réveil de Mira', 540, 1150, { font: 'Dela', taille: 64, ep: 12, fill: '#ffd27a', maxW: 960 }); S.fx2._texte('Ne manquez pas la suite !', 540, 1300, { font: 'Bangers', taille: 80, ep: 12, fill: '#ffffff', maxW: 960 }); }
      if (lt % 1.2 < 0.05) S.fx2.voile('255,255,255', 0.6);
    } }),
];
