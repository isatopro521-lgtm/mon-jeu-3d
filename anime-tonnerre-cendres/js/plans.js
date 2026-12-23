// Decoupage plan par plan. Chaque plan : t0, t1 (secondes globales), f(S) (pose, camera, effets),
// apres(S) (ce qui depend de la position des os), dessin2D(S) (couche dessinee).
// Kael (bleu, foudre) part de x<0 tourne vers +X ; Vorax (noir/violet, flammes) part de x>0 tourne vers -X.
import * as THREE from 'three';
import { Piste, POSES, variante, miroir, ajoute } from './poses.js';
import { EASE, clamp, lerp, smooth, remap, noise1, rng, DEG } from './util.js';
import { LUM } from './toon.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const camB = new THREE.PerspectiveCamera(30, 1080 / 960, 0.05, 400);
const camA = new THREE.PerspectiveCamera(30, 1080 / 960, 0.05, 400);
const pulse = (t, f = 6) => 0.5 + 0.5 * Math.sin(t * f);

// poses supplementaires
POSES.accroupi = variante('garde', {}, [0, -0.3, 0]);
POSES.genouM = miroir(POSES.genou);
POSES.plie = variante('touche', {
  hips: [10, 0, 0], spine: [35, 0, 0], chest: [20, 0, 0], neck: [10, 0, 0], head: [-10, 0, 0],
  leftUpperArm: { a: [0.5, -0.3, 0.8], b: [0, 0, 1] }, rightUpperArm: { a: [-0.5, -0.3, 0.8], b: [0, 0, 1] }, leftLowerArm: [0, -20, 0], rightLowerArm: [0, 20, 0],
}, [0, -0.05, -0.15]);
POSES.attrape = variante('bloque', { leftUpperArm: { a: [0.15, -0.1, 1], b: [0, 1, 0] }, leftLowerArm: [0, -15, 0], leftHand: [0, 0, 40] });
POSES.poingBas = variante('poing', { rightUpperArm: { a: [-0.88, -0.3, 0.4], b: [0, 1, 0] }, spine: [18, 20, 0] }, [0, -0.25, 0.1]);
POSES.marche = variante('defi', { leftUpperLeg: { a: [0.08, -0.95, 0.3], b: [0, 0, 1] }, leftLowerLeg: [15, 0, 0], rightUpperLeg: { a: [-0.08, -0.95, -0.25], b: [0, 0, 1] }, rightLowerLeg: [20, 0, 0] });

const P = (c) => new Piste(c);
const K0 = [-3.2, 0, 0], V0 = [3.2, 0, 0];
const ROUGE_SOL = [0.62, 0.34, 0.45];

// ---------- aides ----------
function ambiance(S, { pluie = 1, braises = 0.6, braisesCol } = {}) {
  S.fx2.pluie(S.t, pluie);
  S.fx2.braises(S.t, braises, { col: braisesCol || '255,150,80' });
}
function impactFrame(S, t0, n = 3) {
  const d = S.lt - t0; if (d < 0 || d >= n / 24) return;
  const i = Math.floor(d * 24);
  S.post.uImpact.value = 1; S.post.uInvert.value = i % 2 === 0 ? 1 : 0;
}
function eclairCiel(S, t0, x = 820, seed = 5) {
  const d = S.lt - t0; if (d < 0 || d > 0.25) return;
  S.post.uFlash.value = Math.max(S.post.uFlash.value, d < 0.08 ? 0.55 : 0.25 * (1 - d / 0.25));
  if (d < 0.17) S.fx2.eclair(x, -20, x - 160, 560, seed, { w: 7, prof: 6, branches: 4, col: '#c9b8ff' });
}
function projOs(S, nom, os, cam) { return S.fx2.proj(S.persos[nom].positionOs(os), cam || S.camera); }
function corpsPts(S, nom, cam) {
  return ['head', 'chest', 'leftHand', 'rightHand', 'leftLowerArm', 'rightLowerArm', 'hips', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot'].map((o) => projOs(S, nom, o, cam));
}
// arrets sur image : impacts en temps "deforme" -> segments en temps local
function arrets(impacts, d = 3 / 24) { let dec = 0; return impacts.map((a) => { const s = [a + dec, a + dec + d, 0]; dec += d; return s; }); }
function camTete(S, nom, decal, vise = [0, 0, 0], fov = 30, roll = 0, cam) {
  const h = S.persos[nom].positionOs('head'); h.y += 0.07;
  const c = cam || S.camera;
  const p = S.persos[nom].root; const yaw = p.rotation.y;
  // decal exprime dans le repere du personnage (x = sa gauche, z = devant)
  const f = V(Math.sin(yaw), 0, Math.cos(yaw)), l = V(Math.cos(yaw), 0, -Math.sin(yaw));
  c.position.copy(h).addScaledVector(l, decal[0]).addScaledVector(f, decal[2]); c.position.y += decal[1];
  c.up.set(0, 1, 0); c.lookAt(h.clone().addScaledVector(l, vise[0]).addScaledVector(f, vise[2]).add(V(0, vise[1], 0)));
  c.rotateZ(roll * DEG); c.fov = fov; c.updateProjectionMatrix();
  return h;
}
function fantome(S, nom, piste, debut, fin, col, n = 3, pas = 0.045) {
  if (S.tw > debut && S.tw < fin) S.fantomes.push({ perso: nom, piste, t: S.tw, n, pas, col, op: 0.5 });
}

// ---------- pistes ----------
const pk1 = P([[0, 'defi', 'io', { pos: K0, yaw: 90 }], [3.6, 'defi']]);
const pv1 = P([[0, 'defi', 'io', { pos: V0, yaw: -90 }], [3.6, 'defi']]);
const pv2 = P([[0, 'defi', 'io', { pos: V0, yaw: -90 }], [1.0, variante('defi', { head: [8, 6, -6] })], [2.8, variante('defi', { head: [10, 6, -6] })]]);
const pk3 = P([[0, 'defi', 'io', { pos: K0, yaw: 90 }], [2.55, 'defi'], [2.85, 'garde', 'back'], [3.0, 'garde']]);
const pk5 = P([[0, 'garde', 'io', { pos: K0, yaw: 90 }], [0.3, 'accroupi', 'out'], [0.42, 'sprint', 'snap', { pos: [-2.8, 0, 0] }], [0.85, 'sprint', 'lin', { pos: [-0.9, 0, 0] }], [1.3, 'armer', 'out', { pos: [-0.75, 0, 0] }]]);
const pv5 = P([[0, 'gardeM', 'io', { pos: V0, yaw: -90 }], [0.3, variante('gardeM', {}, [0, -0.3, 0]), 'out'], [0.42, 'sprint', 'snap', { pos: [2.8, 0, 0] }], [0.85, 'sprint', 'lin', { pos: [0.9, 0, 0] }], [1.3, 'armer', 'out', { pos: [0.75, 0, 0] }]]);
// choc des poings
const pk6 = P([[0, 'armer', 'io', { pos: [-0.75, 0, 0], yaw: 90 }], [0.1, 'poing', 'snap', { pos: [-0.78, 0, 0] }], [0.8, 'poing', 'lin'], [1.0, 'touche', 'snap', { pos: [-1.2, 0, 0] }], [1.2, 'touche']]);
const pv6 = P([[0, 'armer', 'io', { pos: [0.75, 0, 0], yaw: -90 }], [0.1, 'poing', 'snap', { pos: [0.78, 0, 0] }], [0.8, 'poing', 'lin'], [1.0, 'bloque', 'snap', { pos: [1.0, 0, 0] }], [1.2, 'bloque']]);
// glissade
const pk7 = P([[0, 'glisse', 'snap', { pos: [-1.1, 0, 0], yaw: 90 }], [1.2, 'glisse', 'out', { pos: [-5.4, 0, 0] }], [1.5, 'garde', 'back', { pos: [-5.5, 0, 0] }], [1.8, 'garde']]);
const pv7 = P([[0, 'bloque', 'io', { pos: [1.0, 0, 0], yaw: -90 }], [0.6, 'gardeM', 'io'], [1.8, 'gardeM']]);
// echange rapide (impacts en temps deforme)
const I8 = [0.3, 0.75, 1.2, 1.65, 2.05];
const pk8 = P([[0, 'garde', 'io', { pos: [-0.85, 0, 0], yaw: 90 }], [0.22, 'bloque', 'snap'], [0.45, 'garde', 'out'], [0.62, 'armerG', 'io'], [0.75, 'poingG', 'snap'], [0.95, 'garde', 'out'], [1.12, 'accroupi', 'snap'], [1.2, 'bloque', 'snap'], [1.4, 'garde', 'out'], [1.55, 'armer', 'io'], [1.65, 'poing', 'snap'], [1.85, 'garde', 'out'], [1.97, 'armer', 'io'], [2.05, 'poing', 'snap'], [2.4, 'poing']]);
const pv8 = P([[0, 'gardeM', 'io', { pos: [0.85, 0, 0], yaw: -90 }], [0.18, 'armer', 'io'], [0.3, 'poing', 'snap'], [0.5, 'gardeM', 'out'], [0.68, 'bloque', 'snap'], [0.95, 'gardeM', 'out'], [1.1, variante('pied', {}, [0, 0.05, 0]), 'snap'], [1.35, 'gardeM', 'out'], [1.6, 'attrape', 'snap'], [1.85, 'gardeM', 'out'], [1.97, 'armer', 'io'], [2.05, 'poing', 'snap'], [2.4, 'poing']]);
// combat aerien
const pk9 = P([[0, 'garde', 'io', { pos: [-0.9, 0, 0], yaw: 90 }], [0.2, 'accroupi', 'out'], [0.25, 'saut', 'snap', { pos: [-0.9, 0.4, 0] }], [0.75, 'saut', 'out', { pos: [-0.75, 5.0, 0] }], [0.9, 'poing', 'snap', { pos: [-0.7, 5.2, 0] }], [1.1, 'bloque', 'out', { pos: [-0.8, 5.3, 0] }], [1.2, 'bloque', 'snap', { pos: [-0.9, 5.3, 0] }], [1.42, 'armer', 'io', { pos: [-0.8, 5.25, 0] }], [1.5, 'poing', 'snap', { pos: [-0.7, 5.2, 0] }], [2.0, 'touche', 'out', { pos: [-0.9, 4.8, 0] }], [2.6, 'touche', 'io', { pos: [-0.8, 4.6, 0] }]]);
const pv9 = P([[0, 'gardeM', 'io', { pos: [0.9, 0, 0], yaw: -90 }], [0.2, variante('gardeM', {}, [0, -0.3, 0]), 'out'], [0.25, 'saut', 'snap', { pos: [0.9, 0.4, 0] }], [0.75, 'saut', 'out', { pos: [0.75, 5.0, 0] }], [0.9, 'poing', 'snap', { pos: [0.7, 5.2, 0] }], [1.05, 'armer', 'out', { pos: [0.8, 5.3, 0] }], [1.2, variante('pied', {}, [0, 0, 0]), 'snap', { pos: [0.7, 5.3, 0] }], [1.5, 'bloque', 'snap', { pos: [0.9, 5.3, 0] }], [1.6, 'saut', 'out', { pos: [1.0, 6.0, 0] }], [2.1, 'saut', 'out', { pos: [0.6, 7.2, 0], pitch: -360 }], [2.6, 'pique', 'io', { pos: [0.5, 7.4, 0], pitch: -360 }]]);
// pique et cratere
const pv10 = P([[0, 'pique', 'io', { pos: [0.5, 7.4, 0], yaw: -90, pitch: 0 }], [0.3, 'pique', 'in', { pos: [-0.2, 5.4, 0] }], [0.45, 'saut', 'out', { pos: [0.6, 5.8, 0] }], [1.1, 'garde', 'in', { pos: [1.8, 0, 0] }], [1.4, 'gardeM'], [2.2, variante('defi', { head: [12, 0, 0] })]]);
const pk10 = P([[0, 'touche', 'io', { pos: [-0.6, 4.6, 0], yaw: 90 }], [0.3, 'touche'], [0.32, 'projete', 'snap', { pos: [-0.7, 4.4, 0], pitch: 20 }], [0.6, 'projete', 'in', { pos: [-1.3, 0.3, 0], pitch: -60 }], [0.68, 'terre', 'snap', { pos: [-1.0, 0.16, 0], pitch: -90 }], [2.2, 'terre']]);
// trop lent
const pk11 = P([[0, 'genou', 'io', { pos: [-1.6, 0, 0], yaw: 90 }], [0.5, 'genou'], [0.8, 'garde', 'back'], [0.88, 'accroupi', 'out'], [0.95, 'sprint', 'snap', { pos: [-1.0, 0, 0] }], [1.12, 'poing', 'out', { pos: [1.2, 0, 0] }], [1.85, 'poing', 'lin', { pos: [1.25, 0, 0] }],
  [1.9, 'projete', 'snap', { pos: [2.0, 1.0, 0], pitch: 25 }], [2.0, 'projete', 'lin', { pos: [4.8, 1.1, 0], pitch: 25 }], [2.15, 'projete', 'lin', { pos: [7.0, 0.9, 0], pitch: 10 }], [2.33, 'terre', 'in', { pos: [8.6, 0.16, 0], pitch: -90 }], [3.0, 'terre']]);
const pv11 = P([[0, 'defi', 'io', { pos: [2.2, 0, 0], yaw: -90 }], [1.0, 'defi'], [1.25, 'defi', 'snap', { pos: [0.35, 0, 0], yaw: 90 }], [1.75, 'armer', 'io'], [1.85, 'poing', 'snap', { pos: [0.5, 0, 0] }], [2.4, 'defi', 'io'], [3.0, 'defi']]);
// a terre
const pk12 = P([[0, 'terre', 'io', { pos: [8.6, 0.16, 0], yaw: 90, pitch: -90 }], [3.0, 'terre']]);
const pv12 = P([[0, variante('defi', { head: [26, 0, 0], neck: [14, 0, 0] }), 'io', { pos: [5.9, 0, 0.35], yaw: 90 }], [2.0, variante('defi', { head: [26, 0, 0], neck: [14, 0, 0] })], [2.3, 'defi', 'io', { yaw: -90 }], [2.45, 'marche', 'io', { pos: [5.6, 0, 0.35] }], [2.65, 'defi', 'io', { pos: [5.2, 0, 0.35] }], [2.85, 'marche', 'io', { pos: [4.8, 0, 0.35] }], [3.05, 'defi', 'io', { pos: [4.4, 0, 0.35] }]]);
// souvenir
const pm13 = P([[0, 'neutre', 'io', { pos: [0, 0, -1.6], yaw: 0 }], [0.6, 'neutre'], [1.6, 'main', 'io'], [5, 'main']]);
// reveil
const pk14 = P([[0, variante('genouM', { head: [20, 0, 0] }), 'io', { pos: [8.2, 0, 0], yaw: 90 }], [1.6, variante('genouM', { head: [-5, 0, 0] })], [2.2, variante('genouM', { head: [-20, 0, 0] })], [2.6, 'concentre', 'out'], [3.4, 'concentre']]);
// transformation
const pk15 = P([[0, 'concentre', 'io', { pos: [8.2, 0, 0], yaw: -90 }], [0.35, 'concentre'], [0.55, 'cri', 'snap'], [3.0, 'cri']]);
const pv15 = P([[0, 'gardeM', 'io', { pos: [1.8, 0, 0], yaw: 90 }], [3.0, 'gardeM'], [3.2, 'bloque', 'snap'], [5.2, 'bloque']]);
// contre-attaque (Vorax en x=1.8 tourne vers +X ; Kael apparait en x=2.65 tourne vers -X)
const pk16 = P([[0, 'cri', 'io', { pos: [8.2, 0, 0], yaw: -90 }], [0.2, 'armer', 'snap', { pos: [2.75, 0, 0] }], [0.4, 'poingBas', 'snap', { pos: [2.7, 0, 0] }], [1.3, 'poingBas'], [1.6, 'garde', 'out', { pos: [2.9, 0, 0] }], [3.4, 'garde']]);
const pv16 = P([[0, 'bloque', 'io', { pos: [1.8, 0, 0], yaw: 90 }], [0.38, 'bloque'], [0.42, 'plie', 'snap', { pos: [1.75, 0, 0] }], [0.68, 'plie', 'lin', { pos: [1.6, 0.1, 0] }], [0.72, 'projete', 'snap', { pos: [1.0, 0.9, 0], pitch: 55 }], [1.05, 'projete', 'out', { pos: [-8.3, 0.5, 0], pitch: 70 }], [1.2, 'terre', 'out', { pos: [-8.8, 0.16, 0], pitch: -90 }], [3.0, 'terre']]);
// brasier du neant
const pv17 = P([[0, 'genou', 'io', { pos: [-8.6, 0, 0], yaw: 90 }], [0.3, 'genou'], [0.65, 'cri', 'back'], [1.2, 'cri'], [1.6, 'sphereHaut', 'io'], [4.4, 'sphereHaut']]);
const pk18 = P([[0, 'garde', 'io', { pos: [3.0, 0, 0], yaw: -90 }], [0.4, 'sphereHanche', 'back'], [4.0, 'sphereHanche']]);
// rayons
const pk19 = P([[0, 'sphereHanche', 'io', { pos: [3.0, 0, 0], yaw: -90 }], [0.15, 'sphereHanche'], [0.3, 'rayon', 'snap'], [5.2, 'rayon']]);
const pv19 = P([[0, 'sphereHaut', 'io', { pos: [-8.6, 0, 0], yaw: 90 }], [0.15, 'sphereHaut'], [0.3, 'rayon', 'snap'], [4.2, 'rayon'], [4.5, 'projete', 'snap', { pos: [-9.5, 0.8, 0], pitch: 30 }], [5.2, 'projete']]);
// apres
const pk21 = P([[0, 'epuise', 'io', { pos: [1.5, 0, 0], yaw: -90 }], [3.6, 'epuise']]);
const pv21 = P([[0, variante('defi', { head: [4, 0, 0] }), 'io', { pos: [-5.5, 0, 0], yaw: 90 }], [3.6, 'defi']]);
const pk22 = P([[0, 'defi', 'io', { pos: [0, 0, 3.2], yaw: 180 }], [5, variante('defi', { head: [-12, 0, 0] })]]);

// position du point de choc des rayons (x) en fonction du temps local du plan 19
function chocX(lt) {
  if (lt < 0.55) return -2.8;
  if (lt < 1.4) return -2.8 + Math.sin(lt * 23) * 0.12;
  if (lt < 2.8) return lerp(-2.8, 0.6, EASE.io(remap(lt, 1.4, 2.8))) + Math.sin(lt * 31) * 0.1;
  return lerp(0.6, -8.0, EASE.in(remap(lt, 2.8, 4.2)));
}

// =====================================================================
export const PLANS = [
  // 1 — Face-a-face sous l'orage (plan large, ciel immense)
  { t0: 0, t1: 3.6, nom: 'ouverture',
    f(S) {
      S.perso('kael', pk1, { expr: { angry: 0.3 } }); S.perso('vorax', pv1, { expr: { angry: 0.2, happy: 0.2 } });
      S.cam([[0, [-9.4, 0.55, 2.1], [0, 2.5, 0], 38, -3], [3.6, [-8.6, 0.7, 1.9], [0, 2.2, 0], 38, 1, 'io']]);
      S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, 0.15, 0.8);
    },
    dessin2D(S) {
      eclairCiel(S, 0.35, 760, 3); eclairCiel(S, 2.6, 300, 8);
      ambiance(S, { pluie: 1.1, braises: 0.5 });
      const k = remap(S.lt, 0.08, 0.45), out = remap(S.lt, 2.9, 3.3);
      const c = S.fx2.c; c.save(); c.globalAlpha = 1 - out; S.fx2.pave('MONTE LE SON !', k, '🔊 casque conseillé'.replace('🔊 ', '')); c.restore();
    } },
  // 2 — Vorax, plan rapproche
  { t0: 3.6, t1: 6.4, nom: 'vorax_parle',
    f(S) {
      S.perso('vorax', pv2, { expr: { happy: 0.25, angry: 0.35 } });
      S.perso('kael', pk1);
    },
    apres(S) {
      camTete(S, 'vorax', [-0.55 + S.lt * 0.04, -0.08, 1.05 - S.lt * 0.06], [0, -0.05, 0], 30, -4);
      S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, 0.22, 0.9);
    },
    dessin2D(S) { ambiance(S, { pluie: 0.9, braises: 0.7 }); } },
  // 3 — Kael, plan rapproche, sourire
  { t0: 6.4, t1: 9.4, nom: 'kael_parle',
    f(S) {
      const souris = remap(S.lt, 1.1, 1.6);
      S.perso('kael', pk3, { expr: { angry: 0.45 - souris * 0.2, happy: souris * 0.55 } });
      S.perso('vorax', pv1);
      if (S.lt > 1.5) { S.persos.kael.emissif('iris', new THREE.Color(0.1, 0.25, 0.5).multiplyScalar(pulse(S.t, 9))); }
    },
    apres(S) { camTete(S, 'kael', [0.5 - S.lt * 0.03, -0.1, 1.0 - S.lt * 0.05], [0, -0.06, 0], 30, 4); },
    dessin2D(S) {
      ambiance(S, { pluie: 0.9, braises: 0.5 });
      if (S.lt > 1.5) {
        const m = projOs(S, 'kael', 'rightHand'), m2 = projOs(S, 'kael', 'leftHand');
        S.fx2.crepite([m, m2, { x: m.x + 60, y: m.y - 80 }, { x: m2.x - 50, y: m2.y - 60 }], S.t, 3, 11, { w: 3 });
      }
    } },
  // 4 — Ecran partage : les yeux
  { t0: 9.4, t1: 10.9, nom: 'yeux', deux: false,
    f(S) {
      S.perso('kael', pk1, { expr: { angry: 0.7 } }); S.perso('vorax', pv1, { expr: { angry: 0.6, happy: 0.1 } });
      S.post.uSplit.value = 1;
      S.persos.kael.emissif('iris', 0x112244); S.persos.vorax.emissif('iris', 0x220a33);
    },
    apres(S) {
      const z = S.lt * 0.06;
      camTete(S, 'kael', [0.0, -0.005, 0.32 - z], [0, -0.005, 0], 26, -2, camA);
      camTete(S, 'vorax', [0.0, -0.005, 0.32 - z], [0, -0.005, 0], 26, 2, camB);
      camA.aspect = camB.aspect = 1080 / 960; camA.updateProjectionMatrix(); camB.updateProjectionMatrix();
      S.vues = [{ camera: camA, viewport: [0, 0.5, 1, 0.5] }, { camera: camB, viewport: [0, 0, 1, 0.5] }];
      LUM.rimAmt = 1.5;
    },
    dessin2D(S) {
      const g = S.fx2.c;
      // trait de separation incline + lignes de vitesse
      S.fx2.paralleles(0, S.t, { n: 26, col: 'rgba(255,255,255,0.35)', seed: 3 });
      g.fillStyle = '#0b0712'; g.beginPath(); g.moveTo(0, 945); g.lineTo(1080, 925); g.lineTo(1080, 975); g.lineTo(0, 995); g.fill();
      g.fillStyle = '#ffd45a'; g.beginPath(); g.moveTo(0, 958); g.lineTo(1080, 938); g.lineTo(1080, 948); g.lineTo(0, 968); g.fill();
    } },
  // 5 — Elan : ils foncent l'un vers l'autre
  { t0: 10.9, t1: 12.2, nom: 'elan',
    f(S) {
      S.perso('kael', pk5, { expr: { angry: 0.8 } }); S.perso('vorax', pv5, { expr: { angry: 0.7 } });
      S.cam([[0, [-7.4, 0.7, 2.4], [0.8, 1.3, 0], 38, 0], [0.42, [-7.0, 0.6, 2.3], [0.8, 1.2, 0], 38, -3, 'snap'], [1.3, [-4.2, 0.9, 1.9], [0.5, 1.3, 0], 36, -7, 'in']]);
      S.secousse(1.2, 0.42, 5);
      for (const [x, s] of [[-2.9, 1], [2.9, 2]]) S.fx3.poussiere({ t0: 0.42, pos: [x, 0.1, 0], n: 8, vit: 3.5, taille: 0.55, vie: 1.0, seed: s, plat: true }, S.tw);
      S.fx3.eclats({ t0: 0.42, pos: [-2.9, 0.1, 0], n: 8, vit: 2, haut: 3, seed: 4 }, S.tw); S.fx3.eclats({ t0: 0.42, pos: [2.9, 0.1, 0], n: 8, vit: 2, haut: 3, seed: 5 }, S.tw);
      fantome(S, 'kael', pk5, 0.45, 0.95, 0x3a7dff); fantome(S, 'vorax', pv5, 0.45, 0.95, 0x9a3cff);
    },
    dessin2D(S) {
      ambiance(S, { pluie: 0.8, braises: 0.4 });
      if (S.lt > 0.42 && S.lt < 1.05) S.fx2.paralleles(0, S.t, { n: 46, col: 'rgba(255,255,255,0.7)', epais: 1.2 });
    } },
  // 6 — Les poings se percutent
  { t0: 12.2, t1: 13.4, nom: 'choc', temps: [[0.1, 0.225, 0]],
    f(S) {
      const tremble = (p, tt) => { if (tt > 0.15 && tt < 0.8) ajoute(p, 'spine', [noise1(tt * 60) * 2, 0, noise1(tt * 50 + 4) * 2]); };
      S.perso('kael', pk6, { expr: { angry: 1, aa: S.tw > 0.1 && S.tw < 0.8 ? 0.5 : 0 }, retouche: tremble });
      S.perso('vorax', pv6, { expr: { angry: 0.8, happy: 0.2 }, retouche: tremble });
      S.cam([[0, [0.35, 0.75, 3.4], [0, 1.3, 0], 30, -8], [0.1, [0.3, 0.8, 3.2], [0, 1.3, 0], 30, -8, 'out'], [1.2, [0.1, 0.95, 2.4], [0, 1.35, 0], 33, 7, 'out']]);
      S.secousse(3.0, 0.1, 4); S.secousse(2.0, 1.0, 5);
      const c = [0, 1.32, 0.0];
      if (S.tw > 0.1) {
        const d = S.tw - 0.1;
        S.fx3.anneau(V(...c), S.camera, 0.3 + EASE.out(clamp(d / 0.45)) * 2.6, 0.12, 1 - clamp(d / 0.6), [0.7, 0.9, 1.6], false, S.t);
        S.fx3.anneau(V(0, 0.06, 0), S.camera, 0.5 + EASE.out(clamp(d / 0.6)) * 5, 0.25, 1 - clamp(d / 0.8), [1, 0.8, 0.9], true, S.t);
        S.fx3.decal(S.fx3.fissuresBleues, [0, 0, 0], 2 + EASE.out(clamp(d * 3)) * 5, 1 - clamp((d - 0.6) / 0.5));
      }
      S.fx3.poussiere({ t0: 0.1, pos: [0, 0.1, 0], n: 14, vit: 5, taille: 0.7, vie: 1.1, seed: 6, plat: true }, S.tw);
      S.fx3.eclats({ t0: 0.1, pos: [0, 0.1, 0], n: 16, vit: 4, haut: 4, seed: 7 }, S.tw);
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, S.tw > 0.1 ? 0.3 : 0, 0.7);
      S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, S.tw > 0.1 ? 0.3 : 0, 0.7);
      impactFrame(S, 0.1, 3);
    },
    dessin2D(S) {
      ambiance(S, { pluie: 0.6, braises: 0.6 });
      const c = S.fx2.proj(V(0, 1.32, 0), S.camera);
      if (S.lt > 0.1 && S.lt < 0.5) S.fx2.radiales(c.x, c.y, S.t, { n: 110, r0: 260, ink: S.post.uImpact.value > 0 });
      if (S.lt > 0.1 && S.lt < 0.4) S.fx2.etincelle(c.x, c.y, 190 * (1 - (S.lt - 0.1)), 77, { col: '#bfe6ff' });
      if (S.tw > 0.2 && S.tw < 0.85) {
        for (let i = 0; i < 2; i++) {
          const a = (Math.floor(S.t * 12) * 1.7 + i * 3.1);
          S.fx2.eclair(c.x - 20, c.y, c.x - 260 * Math.cos(a), c.y - 260 * Math.sin(a), 30 + Math.floor(S.t * 12) + i, { w: 4, col: '#58b8ff' });
          S.fx2.eclair(c.x + 20, c.y, c.x + 260 * Math.cos(a + 1), c.y + 240 * Math.sin(a + 1), 60 + Math.floor(S.t * 12) + i, { w: 4, col: '#b25cff' });
        }
      }
      if (S.tw > 0.95 && S.tw < 1.1) S.fx2.flashRadial(c.x, c.y, 700, '255,255,255', 0.8);
    } },
  // 7 — Kael glisse en arriere, ses pieds creusent le sol
  { t0: 13.4, t1: 15.2, nom: 'glissade',
    f(S) {
      S.perso('kael', pk7, { expr: { angry: 0.9 } }); S.perso('vorax', pv7, { expr: { angry: 0.5, happy: 0.3 } });
      const xk = S.persos.kael.root.position.x;
      S.cam([[0, [-0.4, 0.32, 2.4], [-1.6, 0.55, 0], 36, -10], [1.25, [-4.1, 0.42, 2.7], [-5.3, 0.75, 0], 34, -3, 'out'], [1.8, [-4.3, 0.5, 2.8], [-5.4, 0.9, 0], 34, 0, 'io']]);
      const f = EASE.out(clamp(S.tw / 1.2));
      S.fx3.sillon(0, [-1.0, 0, 0.12], [-5.3, 0, 0.12], f, 0.35); S.fx3.sillon(1, [-1.0, 0, -0.2], [-5.3, 0, -0.2], f, 0.3);
      for (let i = 0; i < 7; i++) { const t0 = i * 0.16; const x = lerp(-1.1, -5.4, EASE.out(clamp(t0 / 1.2))); S.fx3.poussiere({ t0, pos: [x, 0.1, 0], n: 3, vit: 1.6, taille: 0.7, vie: 1.0, seed: 20 + i, dir: [1, 0.3, 0] }, S.tw); }
      S.fx3.eclats({ t0: 0.0, pos: [-1.2, 0.1, 0], n: 10, vit: 3, haut: 2.5, seed: 9, dir: [1, 0, 0] }, S.tw);
      S.secousse(0.8 * (1 - f), 0, 0.5);
    },
    dessin2D(S) {
      ambiance(S, { pluie: 0.7, braises: 0.4 });
      if (S.tw < 1.1) S.fx2.paralleles(0.02, S.t, { n: 30, col: 'rgba(255,255,255,0.55)' });
      if (S.tw < 1.2) { const p = projOs(S, 'kael', 'leftFoot'); S.fx2.etincelle(p.x - 30, p.y + 10, 40, Math.floor(S.t * 12), { col: '#ffd27a', pics: 8 }); }
    } },
  // 8 — Echange ultra rapide : 5 coups
  { t0: 15.2, t1: 17.8, nom: 'echange', temps: arrets(I8, 2 / 24),
    f(S) {
      const tw = S.tw; const sc = tw < 0.5 ? 0 : tw < 0.95 ? 1 : tw < 1.4 ? 2 : tw < 1.85 ? 3 : 4;
      S.perso('kael', pk8, { expr: { angry: 0.9 } }); S.perso('vorax', pv8, { expr: { angry: 0.8 } });
      const CAMS = [
        [[0, [-2.6, 1.6, 0.75], [0.6, 1.3, 0], 34, -6], [0.5, [-2.4, 1.55, 0.9], [0.6, 1.25, 0], 34, -10]],
        [[0.5, [2.6, 1.5, -0.75], [-0.6, 1.25, 0], 34, 8], [0.95, [2.4, 1.45, -0.95], [-0.6, 1.2, 0], 34, 12]],
        [[0.95, [-3.0, 0.4, 4.2], [0.1, 1.0, 0], 38, 4], [1.4, [-2.8, 0.45, 3.9], [0.1, 1.05, 0], 38, -4]],
        [[1.4, [-2.2, 1.5, 1.6], [0.7, 1.3, 0], 32, -10], [1.85, [-2.0, 1.45, 1.45], [0.7, 1.3, 0], 32, -6]],
        [[1.85, [-3.6, 1.25, 5.6], [0, 1.25, 0], 36, 0], [2.4, [-3.0, 1.15, 4.6], [0, 1.25, 0], 36, 5, 'out']],
      ];
      S.cam(CAMS[sc], { temps: tw });
      I8.forEach((ti, i) => S.secousse(i === 4 ? 2.4 : 1.3, ti + i * 2 / 24, 7));
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.3, 0.85); S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, 0.3, 0.85);
      if (sc === 4) S.fx3.anneau(V(0, 1.3, 0), S.camera, 0.3 + clamp((tw - 2.05) / 0.35) * 2.2, 0.1, 1 - clamp((tw - 2.05) / 0.4), [0.8, 0.8, 1.5], false, S.t);
      impactFrame(S, 2.05 + 4 * 2 / 24, 2);
      fantome(S, 'kael', pk8, 0.62, 0.78, 0x3a7dff, 2); fantome(S, 'kael', pk8, 1.55, 1.68, 0x3a7dff, 2);
      fantome(S, 'vorax', pv8, 0.2, 0.33, 0x9a3cff, 2); fantome(S, 'vorax', pv8, 1.02, 1.22, 0x9a3cff, 2);
      if (Math.abs(tw - 0.75) < 0.12 || Math.abs(tw - 1.65) < 0.12) S.etirements.push({ perso: 'kael', os: tw < 1 ? 'leftLowerArm' : 'rightLowerArm', k: 1.35 });
      if (Math.abs(tw - 0.3) < 0.1) S.etirements.push({ perso: 'vorax', os: 'rightLowerArm', k: 1.35 });
    },
    dessin2D(S) {
      ambiance(S, { pluie: 0.5, braises: 0.5 });
      const tw = S.tw;
      const pts = [['kael', 'leftLowerArm'], ['vorax', 'leftHand'], ['kael', 'leftLowerArm'], ['vorax', 'leftHand'], [null]];
      I8.forEach((ti, i) => {
        const d = tw - ti; if (d < -0.001 || d > 0.2) return;
        let p; if (i === 4) p = S.fx2.proj(V(0, 1.3, 0), S.camera); else { const [n, o] = pts[i]; p = projOs(S, n, o); }
        S.fx2.etincelle(p.x, p.y, (i === 4 ? 210 : 120) * (1 - d * 2.5), 100 + i, { col: i % 2 ? '#e2b8ff' : '#bfe6ff' });
        if (i === 4) S.fx2.radiales(p.x, p.y, S.t, { n: 90, r0: 240, ink: true });
      });
      if ([0.18, 0.62, 1.05, 1.55, 1.95].some((a) => tw > a && tw < a + 0.12)) S.fx2.paralleles(tw < 0.5 || (tw > 0.95 && tw < 1.4) ? Math.PI : 0, S.t, { n: 26, col: 'rgba(255,255,255,0.6)' });
    } },
  // 9 — Combat aerien
  { t0: 17.8, t1: 20.4, nom: 'aerien', temps: arrets([0.9, 1.2, 1.5], 2 / 24),
    f(S) {
      S.perso('kael', pk9, { expr: { angry: 0.9 } }); S.perso('vorax', pv9, { expr: { angry: 0.7, happy: 0.2 } });
      S.cam([[0, [0.2, 0.45, 6.2], [0, 1.4, 0], 36, 0], [0.8, [0.3, 0.3, 6.8], [0, 5.0, 0], 40, -6, 'out'], [2.6, [1.0, 0.6, 7.0], [0.2, 6.0, 0], 40, -14, 'io']]);
      [0.9, 1.2, 1.5].forEach((ti, i) => S.secousse(1.6, ti + i * 2 / 24, 6));
      S.fx3.poussiere({ t0: 0.25, pos: [0, 0.1, 0], n: 16, vit: 4.5, taille: 1.0, vie: 1.3, seed: 31, plat: true }, S.tw);
      S.fx3.eclats({ t0: 0.25, pos: [0, 0.1, 0], n: 14, vit: 3, haut: 3, seed: 32 }, S.tw);
      if (S.tw > 0.9) S.fx3.anneau(V(0, 5.6, 0), S.camera, 0.3 + clamp((S.tw - 0.9) / 0.4) * 3, 0.14, 1 - clamp((S.tw - 0.9) / 0.5), [0.9, 0.85, 1.6], false, S.t);
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.35, 0.85); S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, 0.35, 0.85);
      fantome(S, 'kael', pk9, 0.25, 0.75, 0x3a7dff, 3, 0.06); fantome(S, 'vorax', pv9, 0.25, 0.75, 0x9a3cff, 3, 0.06); fantome(S, 'vorax', pv9, 1.6, 2.1, 0x9a3cff, 3, 0.05);
    },
    dessin2D(S) {
      eclairCiel(S, 1.0, 900, 21);
      ambiance(S, { pluie: 0.8, braises: 0.4 });
      if (S.tw > 0.25 && S.tw < 0.75) S.fx2.paralleles(-Math.PI / 2, S.t, { n: 40, col: 'rgba(255,255,255,0.55)' });
      [0.9, 1.2, 1.5].forEach((ti, i) => { const d = S.tw - ti; if (d >= 0 && d < 0.18) { const p = S.fx2.proj(V(0, 5.55, 0), S.camera); S.fx2.etincelle(p.x + (i - 1) * 40, p.y, 150 * (1 - d * 3), 200 + i, { col: i === 1 ? '#e2b8ff' : '#bfe6ff' }); } });
    } },
  // 10 — Coup en pique, cratere
  { t0: 20.4, t1: 22.6, nom: 'cratere', temps: [[0.3, 0.4, 0], [0.7, 0.8, 0]],
    f(S) {
      S.perso('vorax', pv10, { expr: { angry: 0.8, happy: 0.3 } }); S.perso('kael', pk10, { expr: { angry: 0.3, sad: 0.4, blink: S.tw > 0.7 ? 0.7 : 0 }, sol: false });
      S.cam([[0, [3.0, 8.2, 6.0], [0, 5.6, 0], 40, 8], [0.6, [3.2, 5.0, 7.2], [-1.2, 1.2, 0], 40, 4, 'in'], [0.62, [4.8, 1.7, 6.6], [-1.7, 0.5, 0], 36, -4, 'snap'], [2.2, [4.2, 1.6, 5.6], [-1.3, 0.8, 0], 34, -1, 'out']]);
      S.secousse(1.8, 0.3, 6); S.secousse(4.0, 0.6, 3.5);
      const c = [-1.8, 0, 0];
      if (S.tw > 0.6) {
        const d = S.tw - 0.6;
        S.fx3.decal(S.fx3.cratere, c, 3 + EASE.out(clamp(d * 5)) * 4.5, 1);
        S.fx3.anneau(V(c[0], 0.1, 0), S.camera, 0.5 + EASE.out(clamp(d / 0.7)) * 7, 0.35, 1 - clamp(d / 0.9), [1, 0.85, 0.8], true, S.t);
      }
      S.fx3.poussiere({ t0: 0.6, pos: [c[0], 0.2, 0], n: 22, vit: 6, taille: 1.0, vie: 1.4, seed: 41, monte: 0.6 }, S.tw);
      S.fx3.eclats({ t0: 0.6, pos: [c[0], 0.2, 0], n: 44, vit: 6, haut: 7, taille: 1.4, seed: 42 }, S.tw);
      S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, 0.4, 0.9);
      impactFrame(S, 0.3, 2); impactFrame(S, 0.7, 3);
      fantome(S, 'vorax', pv10, 0.05, 0.3, 0x9a3cff, 3, 0.05); fantome(S, 'kael', pk10, 0.32, 0.6, 0x3a7dff, 3, 0.05);
    },
    dessin2D(S) {
      ambiance(S, { pluie: 0.8, braises: 0.5 });
      if (S.tw > 0.05 && S.tw < 0.6) S.fx2.paralleles(-Math.PI / 2 - 0.3, S.t, { n: 50, col: 'rgba(255,255,255,0.6)' });
      if (S.tw > 0.3 && S.tw < 0.45) { const p = projOs(S, 'kael', 'chest'); S.fx2.etincelle(p.x, p.y, 170, 51, { col: '#e2b8ff' }); }
      if (S.lt > 0.7 && S.lt < 1.0) { const p = S.fx2.proj(V(-1.8, 0.2, 0), S.camera); S.fx2.radiales(p.x, p.y, S.t, { n: 120, r0: 300, ink: true }); }
    } },
  // 11 — "Trop lent" : il traverse un rocher au ralenti
  { t0: 22.6, t1: 26.0, nom: 'trop_lent', temps: [[1.85, 1.95, 0], [1.95, 3.15, 0.25]],
    f(S) {
      const tw = S.tw;
      const surpris = tw > 1.25 && tw < 1.9;
      S.perso('kael', pk11, { expr: surpris ? { surprised: 1 } : { angry: 0.9 }, sol: tw < 1.88 || tw > 2.3 });
      if (tw < 1.0 || tw >= 1.25) S.perso('vorax', pv11, { expr: { happy: 0.35, angry: 0.3 } });
      if (tw < 1.25) S.cam([[0, [-6.6, 1.4, 1.7], [1.0, 1.1, 0], 36, 0], [1.25, [-5.6, 1.3, 1.6], [1.0, 1.1, 0], 36, -4, 'io']], { temps: tw });
      else if (tw < 1.86) S.cam([[1.25, [2.05, 1.62, 1.25], [0.35, 1.48, 0], 30, 6], [1.86, [1.95, 1.62, 1.1], [0.35, 1.48, 0], 30, 8]], { temps: tw });
      if (tw > 1.95) S.fx3.rocherExplose([5.3, 1.05, 0], 2.0, tw, 1.0);
      else S.fx3.rocherExplose([5.3, 1.05, 0], 99, 0, 1);
      S.fx3.eclats({ t0: 2.0, pos: [5.3, 1.0, 0], n: 30, vit: 6, haut: 4, taille: 1.3, seed: 61, dir: [1, 0, 0] }, tw);
      S.fx3.poussiere({ t0: 2.0, pos: [5.3, 1.0, 0], n: 20, vit: 5, taille: 1.2, vie: 1.6, seed: 62, dir: [1, 0.2, 0] }, tw);
      S.fx3.poussiere({ t0: 2.33, pos: [8.6, 0.1, 0], n: 14, vit: 4, taille: 1.0, vie: 1.2, seed: 63, plat: true }, tw);
      S.secousse(2.4, 1.85, 5); S.secousse(2.0, 3.32, 6);
      if (tw < 1.86) S.fx3.aura('kael', S.persos.kael, S.camera, S.t, tw > 0.85 && tw < 1.2 ? 0.45 : 0, 0.8);
      fantome(S, 'kael', pk11, 0.95, 1.15, 0x3a7dff, 3, 0.05);
      // Vorax disparait : silhouette fantome qui s'efface
      if (tw >= 1.0 && tw < 1.25) S.fantomes.push({ perso: 'vorax', piste: pv11, t: 1.0 + 0.045, n: 1, pas: 0.045, col: 0x9a3cff, op: 0.8 * (1 - (tw - 1.0) / 0.25) });
      impactFrame(S, 1.85, 3);
      S.suivreK = tw >= 1.86;
      if (S.lt > 1.95 && S.lt < 3.15) { S.post.uSat.value = 0.85; S.post.uBloom.value = 1.3; S.post.uTint.value.setRGB(0.9, 0.95, 1.15); S.post.uTintAmt.value = 0.5; }
    },
    dessin2D(S) {
      ambiance(S, { pluie: 0.8, braises: 0.4 });
      const tw = S.tw;
      if (tw > 0.85 && tw < 1.15) { S.fx2.crepite(corpsPts(S, 'kael'), S.t, 3, 71, { w: 3 }); S.fx2.paralleles(0, S.t, { n: 30 }); }
      if (tw > 1.85 && tw < 1.97) { const p = projOs(S, 'kael', 'chest'); S.fx2.etincelle(p.x, p.y, 200, 72, { col: '#e2b8ff' }); S.fx2.radiales(p.x, p.y, S.t, { n: 100, r0: 260, ink: true }); }
      if (S.lt > 1.95 && S.lt < 3.15) { const p = projOs(S, 'kael', 'chest'); S.fx2.radiales(p.x, p.y, S.t * 0.25, { n: 60, r0: 420, col: 'rgba(255,255,255,0.35)' }); }
    },
    apres(S) {
      if (!S.suivreK) return;
      const h = S.persos.kael.positionOs('hips'); const k = clamp((S.tw - 1.86) / 1.3);
      S.camera.position.set(h.x + 0.6 + k * 0.8, 1.45, 5.4 + k * 0.6); S.camera.up.set(0, 1, 0);
      S.camera.lookAt(h.x + 0.35, Math.max(0.7, h.y), 0); S.camera.rotateZ((-4 + 6 * k) * DEG); S.camera.fov = 36; S.camera.updateProjectionMatrix();
    } },
  // 12 — A terre : "Reste a terre. C'est fini."
  { t0: 26.0, t1: 29.0, nom: 'a_terre',
    f(S) {
      S.perso('kael', pk12, { expr: { sad: 0.7, blink: 0.55 }, sol: false });
      S.perso('vorax', pv12, { expr: { angry: 0.4, happy: 0.15 } });
      if (S.lt < 1.7) S.cam([[0, [9.9, 0.3, 0.9], [5.9, 1.45, 0.35], 32, -8], [1.7, [9.8, 0.32, 0.85], [5.9, 1.6, 0.35], 32, -10]]);
      S.post.uDark.value = 0.12; S.post.uSat.value = 0.8; S.post.uVig.value = 0.55;
      LUM.keyCol.setRGB(0.8, 0.8, 0.95);
    },
    apres(S) {
      if (S.lt >= 1.7) {
        const h = S.persos.kael.positionOs('head');
        S.camera.position.set(h.x - 0.05, h.y + 0.95 - (S.lt - 1.7) * 0.08, h.z + 0.35); S.camera.up.set(-1, 0, 0); S.camera.lookAt(h.x, h.y + 0.05, h.z); S.camera.fov = 32; S.camera.updateProjectionMatrix();
      }
    },
    dessin2D(S) { ambiance(S, { pluie: 1.5, braises: 0.2 }); } },
  // 13 — Flash-back sepia : Mira
  { t0: 29.0, t1: 34.0, nom: 'souvenir', deux: false,
    f(S) {
      S.perso('mira', pm13, { expr: { happy: 0.55, relaxed: 0.3 } });
      S.cam([[0, [0, 0.95, 1.6], [0, 1.3, -1.6], 30, 0], [5, [0, 1.0, 0.7], [0, 1.35, -1.6], 30, 2, 'lin']]);
      LUM.sepia = 1; S.decor.sepia(1); S.post.uSepia.value = 1; S.post.uVig.value = 0.75; S.post.uGrain.value = 0.06; S.post.uBloom.value = 1.6;
      LUM.key.set(0.2, 0.7, 1).normalize(); LUM.keyCol.setRGB(1.15, 1.08, 0.95); LUM.shadeCol.setRGB(0.75, 0.68, 0.7); LUM.rimCol.setRGB(1.4, 1.2, 0.9); LUM.rimAmt = 1.6;
      S.post.uFlash.value = Math.max(1 - S.lt / 0.45, remap(S.lt, 4.55, 5.0));
    },
    dessin2D(S) {
      S.fx2.braises(S.t, 0.9, { col: '255,230,170', seed: 77, n: 40, monte: 0.25 });
      const g = S.fx2.c; const a = 0.12 + 0.05 * Math.sin(S.t * 3);
      const rg = g.createRadialGradient(780, 300, 10, 780, 300, 900); rg.addColorStop(0, `rgba(255,230,180,${a * 2})`); rg.addColorStop(1, 'rgba(255,230,180,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 1080, 1920);
    } },
  // 14 — Reveil : la main se crispe, les yeux s'allument
  { t0: 34.0, t1: 37.4, nom: 'reveil',
    f(S) {
      const k = remap(S.lt, 0.25, 1.1);
      S.perso('kael', pk14, { expr: { angry: S.lt > 1.3 ? 1 : 0.3, sad: S.lt < 1.3 ? 0.3 : 0, aa: S.lt > 1.6 ? 0.2 : 0 }, retouche: (p) => {
        for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const [s, a] of [['Proximal', 75], ['Intermediate', 95], ['Distal', 60]]) ajoute(p, `right${f}${s}`, [0, 0, a * k * 0.9]);
      } });
      if (S.lt > 1.3) { S.persos.kael.emissif('iris', new THREE.Color(0.3, 0.7, 1.4)); S.persos.kael.lueur('iris', 0.35, '#bfefff'); }
      S.post.uSat.value = 0.9;
    },
    apres(S) {
      const lt = S.lt;
      if (lt < 1.3) {
        const m = S.persos.kael.positionOs('rightHand');
        S.camera.position.set(m.x + 0.55, m.y + 0.18, m.z + 0.42); S.camera.up.set(0, 1, 0); S.camera.lookAt(m.x, m.y, m.z); S.camera.fov = 32; S.camera.updateProjectionMatrix();
      } else if (lt < 2.2) camTete(S, 'kael', [0.22, -0.07, 0.62 - (lt - 1.3) * 0.1], [0, -0.02, 0], 28, 3);
      else {
        const h = S.persos.kael.positionOs('hips');
        S.camera.position.set(h.x + 2.2, 0.35, h.z + 1.6); S.camera.up.set(0, 1, 0); S.camera.lookAt(h.x, h.y + 0.5, h.z); S.camera.fov = 36; S.camera.updateProjectionMatrix();
      }
      if (lt > 2.2) S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.3 + 0.1 * pulse(S.t, 8), 0.9);
    },
    dessin2D(S) {
      ambiance(S, { pluie: 1.2, braises: 0.3 });
      if (S.lt > 0.6 && S.lt < 1.3) { const m = projOs(S, 'kael', 'rightHand'); S.fx2.crepite([m, { x: m.x + 120, y: m.y - 60 }, { x: m.x - 100, y: m.y + 40 }, { x: m.x + 30, y: m.y + 140 }], S.t, 2 + Math.floor(S.lt * 3), 81, { w: 4 }); }
      if (S.lt > 1.3 && S.lt < 1.45) S.fx2.flashRadial(540, 960, 600, '160,220,255', 0.5);
      if (S.lt > 2.2) S.fx2.crepite(corpsPts(S, 'kael'), S.t, 3, 82, { w: 3 });
    } },
  // 15 — Transformation
  { t0: 37.4, t1: 42.6, nom: 'transformation',
    f(S) {
      const lt = S.lt;
      if (lt < 3.0) {
        const k = lt < 0.8 ? remap(lt, 0.2, 0.8) * 0.45 : 0.7 + 0.12 * pulse(S.t, 7);
        S.perso('kael', pk15, { expr: { angry: 1, aa: lt > 0.3 && lt < 2.8 ? 0.9 : 0 } });
        S.perso('vorax', pv15);
        S.persos.kael.lueur('hair', clamp(remap(lt, 0.7, 1.4)) * 0.8, '#e8fbff'); S.persos.kael.emissif('hair', new THREE.Color(0.12, 0.22, 0.35).multiplyScalar(clamp(remap(lt, 0.7, 1.4))));
        S.persos.kael.emissif('iris', new THREE.Color(0.6, 1.2, 2.0)); S.persos.kael.lueur('iris', 0.6, '#dff8ff');
        const ang = lerp(130, 235, EASE.io(clamp(lt / 3.0))) * DEG, r = lerp(4.2, 3.2, clamp(lt / 3));
        S.camera.position.set(8.2 + Math.cos(ang) * r, 0.45 + lt * 0.08, Math.sin(ang) * r * -1);
        S.camera.up.set(0, 1, 0); S.camera.lookAt(8.2, 1.35, 0); S.camera.rotateZ((lt > 0.8 ? -8 : 0) * DEG); S.camera.fov = 38; S.camera.updateProjectionMatrix();
        S.fx3.aura('kael', S.persos.kael, S.camera, S.t, k, 1.05);
        const kc = clamp(remap(lt, 0.8, 1.6));
        S.fx3.decal(S.fx3.fissuresBleues, [8.2, 0, 0], 2 + EASE.out(kc) * 9, 0.6 + 0.4 * pulse(S.t, 9));
        S.fx3.levitation(V(8.2, 0, 0), S.t, clamp(remap(lt, 0.3, 1.5)), 91);
        if (lt > 0.8) { const d = lt - 0.8; S.fx3.anneau(V(8.2, 0.1, 0), S.camera, 0.5 + EASE.out(clamp(d / 0.8)) * 8, 0.4, 1 - clamp(d / 1.0), [0.6, 0.9, 1.6], true, S.t); S.fx3.anneau(V(8.2, 1.2, 0), S.camera, 0.5 + EASE.out(clamp(d / 0.5)) * 4, 0.15, 1 - clamp(d / 0.6), [0.7, 0.95, 1.8], false, S.t); }
        S.fx3.poussiere({ t0: 0.8, pos: [8.2, 0.1, 0], n: 26, vit: 7, taille: 1.3, vie: 1.6, seed: 95, plat: true, col: 0xb8c8e0 }, lt);
        S.decor.solMat.uniforms.uGlowPos.value.set(8.2, 0, 0); S.decor.solMat.uniforms.uGlowCol.value.setRGB(0.2, 0.45, 0.9).multiplyScalar(clamp(lt * 1.5)); S.decor.solMat.uniforms.uGlowR.value = 5;
        S.secousse(lt > 0.8 ? 1.2 + 1.5 * Math.exp(-(lt - 0.8) * 3) : lt * 0.6, 0, 0);
        LUM.keyCol.setRGB(0.9, 1.0, 1.15); LUM.rimCol.setRGB(0.6, 0.9, 1.6); LUM.rimAmt = 1.6;
        if (lt > 0.8 && lt < 0.9) S.post.uFlash.value = 0.6;
        S.post.uBloom.value = 0.9;
      } else {
        S.perso('vorax', pv15, { expr: { surprised: 0.6, angry: 0.6 } });
        S.perso('kael', pk15);
        S.persos.vorax.emissif('iris', 0x330a55);
        LUM.key.set(1, 0.25, 0.2).normalize(); LUM.keyCol.setRGB(0.72, 0.8, 1.0); LUM.shadeCol.setRGB(0.4, 0.38, 0.6); LUM.rimCol.setRGB(0.6, 0.9, 1.7);
      }
    },
    apres(S) {
      if (S.lt >= 3.0) { camTete(S, 'vorax', [-0.35, -0.05, 0.95 - (S.lt - 3) * 0.08], [0, -0.06, 0], 30, -6); S.secousse(0.6, 0, 0); }
    },
    dessin2D(S) {
      const lt = S.lt;
      if (lt < 3.0) {
        S.fx2.pluie(S.t, 0.3);
        S.fx2.braises(S.t, clamp(lt), { col: '150,210,255', seed: 9, n: 70, monte: 2.5 });
        S.fx2.crepite(corpsPts(S, 'kael'), S.t, 1 + Math.floor(clamp(lt) * 2), 97, { w: 3 });
        if (lt > 0.8 && lt < 1.3) { const p = projOs(S, 'kael', 'chest'); S.fx2.radiales(p.x, p.y, S.t, { n: 120, r0: 380, col: 'rgba(220,245,255,0.8)' }); }
        if (lt > 0.8 && lt < 2.6) for (let i = 0; i < 3; i++) { const x = 100 + ((i * 373 + Math.floor(S.t * 12) * 211) % 880); S.fx2.eclair(x, -20, x + 80, 700 + i * 120, 300 + i + Math.floor(S.t * 12), { w: 5, prof: 6, branches: 3 }); }
      } else {
        S.fx2.paralleles(Math.PI + 0.1, S.t, { n: 40, col: 'rgba(200,235,255,0.6)' });
        S.fx2.braises(S.t, 1, { col: '150,210,255', seed: 19, n: 60, monte: -3 });
      }
    } },
  // 16 — Contre-attaque au ralenti
  { t0: 42.6, t1: 46.0, nom: 'contre', temps: [[0.4, 0.5, 0], [0.5, 1.6, 0.15]],
    f(S) {
      const tw = S.tw;
      S.perso('kael', pk16, { expr: { angry: 1 }, sol: true }); S.perso('vorax', pv16, { expr: tw > 0.4 ? { surprised: 1, aa: 0.6 } : { angry: 0.7, surprised: 0.4 }, sol: tw < 0.7 || tw > 1.15 });
      S.persos.kael.lueur('hair', 0.8, '#e8fbff'); S.persos.kael.emissif('iris', new THREE.Color(0.6, 1.2, 2.0)); S.persos.kael.lueur('iris', 0.6, '#dff8ff');
      if (S.lt < 0.4) S.cam([[0, [2.3, 1.25, 3.4], [2.3, 1.15, 0], 32, -3], [0.4, [2.3, 1.2, 3.0], [2.25, 1.1, 0], 32, -6]]);
      else if (S.lt < 1.6) S.cam([[0.4, [2.85, 1.05, 1.45], [2.2, 1.05, 0], 28, 10], [1.6, [1.6, 0.95, 1.7], [2.15, 1.1, 0], 30, -8, 'lin']]);
      S.secousse(3.0, 0.4, 3); S.secousse(2.5, 1.62, 4); S.secousse(2.0, 2.15, 4);
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.6 + 0.1 * pulse(S.t, 9), 0.95);
      const fist = V(2.2, 1.0, 0);
      if (tw > 0.4) for (let i = 0; i < 3; i++) { const d = (tw - 0.4) - i * 0.06; if (d > 0) S.fx3.anneau(fist, S.camera, 0.2 + EASE.out(clamp(d / 0.25)) * 1.8, 0.07, 1 - clamp(d / 0.3), [0.7, 0.95, 1.8], false, S.t + i); }
      const f = EASE.out(clamp((tw - 0.72) / 0.33));
      S.fx3.sillon(1, [1.0, 0, 0], [-8.3, 0, 0], tw > 0.72 ? f : 0, 0.6);
      S.fx3.poussiere({ t0: 1.08, pos: [-8.8, 0.3, 0], n: 20, vit: 5, taille: 1.0, vie: 1.5, seed: 161, monte: 0.6 }, tw);
      S.fx3.eclats({ t0: 1.08, pos: [-8.8, 0.3, 0], n: 36, vit: 6, haut: 6, taille: 1.3, seed: 162 }, tw);
      if (tw > 1.08) S.fx3.decal(S.fx3.cratere, [-8.9, 0, 0], 4 + EASE.out(clamp((tw - 1.08) * 4)) * 2, 1);
      if (S.tw < 0.2) S.fantomes.push({ perso: 'kael', piste: pk16, t: 0.18, n: 1, pas: 0.0, col: 0x5ab0ff, op: 0.6 });
      impactFrame(S, 0.4, 3);
      if (S.lt > 0.5 && S.lt < 1.6) { S.post.uSat.value = 0.8; S.post.uTint.value.setRGB(0.85, 0.95, 1.2); S.post.uTintAmt.value = 0.5; S.post.uBloom.value = 1.1; }
    },
    apres(S) {
      if (S.lt < 1.6) return;
      const h = S.persos.vorax.positionOs('hips'); const k = clamp((S.lt - 1.6) / 1.8);
      S.camera.position.set(h.x + 2.4 - k * 0.6, 1.25, 4.6 - k * 0.5); S.camera.up.set(0, 1, 0);
      S.camera.lookAt(h.x - 0.4, Math.max(0.6, h.y), 0); S.camera.rotateZ(-3 * DEG); S.camera.fov = 36; S.camera.updateProjectionMatrix();
    },
    dessin2D(S) {
      const tw = S.tw; S.fx2.pluie(S.t, 0.4);
      S.fx2.crepite(corpsPts(S, 'kael'), S.t, 2, 165, { w: 3 });
      if (tw > 0.39 && tw < 0.52) { const p = S.fx2.proj(V(2.2, 1.0, 0), S.camera); S.fx2.etincelle(p.x, p.y, 230, 166, { col: '#bfe6ff' }); }
      if (S.lt > 0.5 && S.lt < 1.6) { const p = S.fx2.proj(V(2.2, 1.0, 0), S.camera); S.fx2.radiales(p.x, p.y, S.t * 0.15, { n: 90, r0: 330, col: 'rgba(255,255,255,0.45)' }); }
      if (tw > 0.72 && tw < 1.05) S.fx2.paralleles(Math.PI, S.t, { n: 50, col: 'rgba(255,255,255,0.75)', epais: 1.3 });
    } },
  // 17 — Vorax se releve : "BRASIER DU NEANT !"
  { t0: 46.0, t1: 50.4, nom: 'brasier',
    f(S) {
      const lt = S.lt;
      S.perso('vorax', pv17, { expr: { angry: 1, aa: lt > 0.3 && lt < 1.1 ? 0.8 : 0 } });
      S.persos.vorax.emissif('iris', new THREE.Color(1.0, 0.3, 1.6)); S.persos.vorax.lueur('iris', 0.4, '#f0c8ff');
      S.cam([[0, [-6.4, 0.55, 3.3], [-8.6, 1.5, 0], 36, 6], [1.4, [-6.6, 0.6, 3.0], [-8.6, 1.9, 0], 38, 4, 'io'], [4.4, [-6.6, 0.7, 3.3], [-8.6, 2.1, 0], 38, -6, 'io']]);
      LUM.key.set(0.2, 0.9, 0.4).normalize(); LUM.keyCol.setRGB(1.0, 0.82, 1.1); LUM.rimCol.setRGB(1.3, 0.5, 1.8); LUM.rimAmt = 1.5; LUM.shadeCol.setRGB(0.42, 0.32, 0.55);
      const k = lt < 0.3 ? lt : 0.8 + 0.2 * pulse(S.t, 6);
      S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, k, 1.2);
      S.fx3.decal(S.fx3.fissuresViolettes, [-8.6, 0, 0], 2 + EASE.out(clamp((lt - 0.3) * 1.5)) * 8, 0.8);
      S.fx3.poussiere({ t0: 0.3, pos: [-8.6, 0.1, 0], n: 24, vit: 6, taille: 1.3, vie: 1.5, seed: 171, plat: true, col: 0x8a7a9a }, lt);
      if (lt > 0.3) S.fx3.anneau(V(-8.6, 0.1, 0), S.camera, 0.5 + EASE.out(clamp((lt - 0.3) / 0.8)) * 7, 0.4, 1 - clamp((lt - 0.3) / 1.0), [1.4, 0.5, 2.0], true, S.t);
      S.decor.solMat.uniforms.uGlowPos.value.set(-8.6, 0, 0); S.decor.solMat.uniforms.uGlowCol.value.setRGB(0.5, 0.1, 0.7).multiplyScalar(clamp(lt)); S.decor.solMat.uniforms.uGlowR.value = 5;
      S.secousse(lt > 0.3 ? 0.8 : 0, 0, 0);
      S.post.uBloom.value = 1.3;
    },
    apres(S) {
      const lt = S.lt;
      if (lt > 1.6) { const m = S.persos.vorax.positionOs('rightHand'); m.y += 0.55; const r = clamp(remap(lt, 1.6, 3.6)) * 0.55 + 0.04 * pulse(S.t, 11); S.fx3.orbe('vorax', m, S.camera, S.t, r); }
    },
    dessin2D(S) {
      const lt = S.lt; S.fx2.pluie(S.t, 0.4);
      S.fx2.braises(S.t, 1, { col: '200,110,255', seed: 29, n: 70, monte: 2 });
      if (lt > 2.4 && lt < 4.3) S.fx2.attaque(['BRASIER', 'DU NÉANT !'], clamp((lt - 2.4) / 1.2), { couleurs: [[0, '#f6e2ff'], [0.45, '#b25cff'], [1, '#2a0748']], trait: '#0e0216', y: 520, secousse: 10, seed: 17 });
      if (lt > 0.3 && lt < 0.8) { const p = projOs(S, 'vorax', 'chest'); S.fx2.radiales(p.x, p.y, S.t, { n: 100, r0: 340, ink: true }); }
    } },
  // 18 — Kael charge : "CROC DE FOUDRE... AZUR !"
  { t0: 50.4, t1: 54.4, nom: 'croc',
    f(S) {
      const lt = S.lt;
      S.perso('kael', pk18, { expr: { angry: 1 } });
      S.persos.kael.lueur('hair', 0.8, '#e8fbff'); S.persos.kael.emissif('hair', 0x1a2a40); S.persos.kael.emissif('iris', new THREE.Color(0.6, 1.2, 2.0)); S.persos.kael.lueur('iris', 0.6, '#dff8ff');
      if (lt < 3.0) S.cam([[0, [1.3, 0.6, 3.6], [3.0, 1.1, 0], 36, -6], [3.0, [1.75, 0.85, 2.3], [3.0, 1.2, 0], 34, 4, 'io']]);
      LUM.key.set(-0.3, 0.5, 0.8).normalize(); LUM.keyCol.setRGB(0.74, 0.84, 1.0); LUM.rimCol.setRGB(0.6, 0.9, 1.7); LUM.rimAmt = 1.5;
      S.decor.solMat.uniforms.uGlowPos.value.set(3.0, 0, 0); S.decor.solMat.uniforms.uGlowCol.value.setRGB(0.2, 0.45, 0.9); S.decor.solMat.uniforms.uGlowR.value = 5;
      S.post.uBloom.value = 0.85;
    },
    apres(S) {
      const lt = S.lt;
      if (lt >= 3.0) camTete(S, 'kael', [0.15, -0.05, 0.75 - (lt - 3) * 0.1], [0, -0.05, 0], 28, 5);
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.6 + 0.1 * pulse(S.t, 8), 1.0);
      const m = S.persos.kael.positionOs('rightHand'); m.y += 0.12;
      S.fx3.orbe('kael', m, S.camera, S.t, 0.06 + clamp(remap(lt, 0.3, 2.5)) * 0.26 + 0.02 * pulse(S.t, 13));
      S.orbeK = m;
    },
    dessin2D(S) {
      const lt = S.lt; S.fx2.pluie(S.t, 0.3);
      S.fx2.braises(S.t, 1, { col: '150,210,255', seed: 39, n: 60, monte: 2 });
      if (S.orbeK) { const o = S.fx2.proj(S.orbeK, S.camera); const r = 90 + lt * 40; const pts = []; for (let i = 0; i < 8; i++) pts.push({ x: o.x + Math.cos(i) * r, y: o.y + Math.sin(i * 1.7) * r }); S.fx2.crepite([o, ...pts], S.t, 4, 181, { w: 3 }); }
      if (lt > 1.3 && lt < 3.9) S.fx2.attaque(['CROC DE FOUDRE', 'AZUR !'], clamp((lt - 1.3) / 1.2), { y: 470, secousse: 10, seed: 23 });
    } },
  // 19 — Rayon contre rayon
  { t0: 54.4, t1: 59.6, nom: 'rayons',
    f(S) {
      const lt = S.lt;
      S.perso('kael', pk19, { expr: { angry: 1, aa: lt > 2.0 && lt < 3.0 ? 1 : 0.4 } });
      S.perso('vorax', pv19, { expr: lt < 4.2 ? { angry: 1, aa: 0.5 } : { surprised: 1, aa: 0.8 }, sol: lt < 4.2 });
      S.persos.kael.lueur('hair', 0.8, '#e8fbff'); S.persos.kael.emissif('iris', new THREE.Color(0.6, 1.2, 2.0)); S.persos.kael.lueur('iris', 0.6, '#dff8ff');
      S.persos.vorax.emissif('iris', new THREE.Color(1.0, 0.3, 1.6));
      if (lt < 1.4) S.cam([[0, [6.6, 1.9, 0.65], [-3.0, 1.2, 0], 40, -5], [1.4, [6.2, 1.8, 0.55], [-3.0, 1.2, 0], 40, -8]]);
      else if (lt >= 2.8 && lt < 4.2) S.cam([[2.8, [-12.6, 1.9, -0.55], [2.0, 1.2, 0], 40, 6], [4.2, [-12.2, 1.8, -0.5], [0, 1.2, 0], 42, 10, 'in']]);
      else if (lt >= 4.2) S.cam([[4.2, [-3, 6, 26], [-6, 2, 0], 40, 0], [5.2, [-3, 6.5, 30], [-6, 3, 0], 44, 0]]);
      S.secousse(lt < 4.2 ? 1.0 + 0.6 * pulse(S.t, 20) : 3, 0, 0);
      LUM.key.set(0, 0.6, 1).normalize(); LUM.keyCol.setRGB(0.85, 0.82, 1.0); LUM.rimAmt = 1.5;
      S.post.uBloom.value = 0.8;
      if (lt > 4.2) S.post.uFlash.value = clamp(remap(lt, 4.2, 4.5));
    },
    apres(S) {
      const lt = S.lt;
      if (lt >= 1.4 && lt < 2.0) camTete(S, 'vorax', [0.55, 0.0, 0.85], [0, -0.05, 0], 30, -10);
      if (lt >= 2.0 && lt < 2.8) camTete(S, 'kael', [-0.5, 0.0, 0.8], [0, -0.05, 0], 30, 10);
      S.fx3.aura('kael', S.persos.kael, S.camera, S.t, 0.55 + 0.1 * pulse(S.t, 9), 0.95);
      S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, lt < 4.2 ? 0.55 + 0.1 * pulse(S.t, 7) : 0, 0.95);
      if (lt < 0.3) return;
      const ext = EASE.out(clamp((lt - 0.3) / 0.25));
      const cx = chocX(lt), C = V(cx, 1.35, 0);
      const hk = S.persos.kael.positionOs('rightHand'), hv = S.persos.vorax.positionOs('rightHand');
      const Ck = hk.clone().lerp(C, ext), Cv = hv.clone().lerp(C, ext);
      const wk = lt > 2.8 ? 0.9 : 0.65, wv = lt > 2.8 ? 0.45 : 0.65;
      S.fx3.rayon('kael', hk, Ck, S.camera, S.t, wk);
      if (lt < 4.2) S.fx3.rayon('vorax', hv, Cv, S.camera, S.t, wv);
      S.fx3.orbe('kael', C, S.camera, S.t, 0.45 + 0.1 * pulse(S.t, 23));
      for (let i = 0; i < 3; i++) { const d = ((lt * 2.2 + i / 3) % 1); S.fx3.anneau(C, S.camera, 0.4 + d * 3.2, 0.12, (1 - d) * 0.9, [1.2, 1.0, 1.6], false, S.t + i); }
      S.choc = C;
    },
    dessin2D(S) {
      const lt = S.lt;
      S.fx2.braises(S.t, 1, { col: '200,220,255', seed: 49, n: 60, monte: 2 });
      if (S.choc && lt < 4.2) {
        const p = S.fx2.proj(S.choc, S.camera);
        if (p.z < 1) {
          S.fx2.flashRadial(p.x, p.y, 520 + 80 * pulse(S.t, 17), '255,250,255', 0.55);
          S.fx2.etincelle(p.x, p.y, 130 + 30 * pulse(S.t, 19), 400 + Math.floor(S.t * 12), { col: '#ffffff', ink: false, pics: 16 });
          for (let i = 0; i < 3; i++) { const a = Math.floor(S.t * 12) * 2.3 + i * 2.1; S.fx2.eclair(p.x, p.y, p.x + Math.cos(a) * 380, p.y + Math.sin(a) * 380, 500 + i + Math.floor(S.t * 12), { w: 4, col: i % 2 ? '#b25cff' : '#58b8ff' }); }
        }
      }
      if (lt > 2.8 && lt < 4.2) S.fx2.paralleles(0.05, S.t, { n: 40, col: 'rgba(255,255,255,0.6)' });
    } },
  // 20 — Ecran blanc, silence, puis la fumee retombe
  { t0: 59.6, t1: 61.4, nom: 'blanc', deux: false,
    f(S) {
      const lt = S.lt;
      S.perso('kael', pk21, { expr: { sad: 0.2, blink: 0.3 } });
      S.cam([[0, [-1.0, 4.5, 15], [-3, 0.6, 0], 36, 0], [1.8, [-1.2, 4.0, 13.5], [-3, 0.6, 0], 36, 0]]);
      S.fx3.decal(S.fx3.cratere, [-4.5, 0, 0], 13, 1);
      for (let i = 0; i < 4; i++) S.fx3.poussiere({ t0: -1.5 + i * 0.3, pos: [-4.5 + i * 1.5 - 2, 0.3, (i % 2) * 2 - 1], n: 10, vit: 2, taille: 3.2, vie: 4.5, seed: 200 + i, monte: 0.3, col: 0xb8aab0 }, lt);
      S.post.uFlash.value = 1 - clamp(remap(lt, 0.45, 1.4));
      S.post.uSat.value = 0.8;
    },
    dessin2D(S) { S.fx2.braises(S.t, 0.6, { col: '255,180,120', seed: 59, n: 40, monte: 0.6 }); } },
  // 21 — Apres l'explosion : Vorax s'efface
  { t0: 61.4, t1: 65.0, nom: 'apres',
    f(S) {
      const lt = S.lt;
      S.perso('kael', pk21, { expr: { angry: 0.4, aa: 0.25 + 0.2 * pulse(S.t, 5), blink: 0 } });
      S.persos.kael.lueur('hair', clamp(0.5 - lt * 0.2), '#e8fbff');
      if (lt < 3.0) S.perso('vorax', pv21, { expr: { happy: 0.45, angry: 0.3 } });
      S.fx3.decal(S.fx3.cratere, [-4.5, 0, 0], 13, 1);
      if (lt < 2.0) S.cam([[0, [-3.3, 1.35, 2.3], [-5.5, 1.4, 0], 30, -5], [2.0, [-3.6, 1.38, 2.0], [-5.5, 1.45, 0], 30, -3]]);
      for (let i = 0; i < 5; i++) S.fx3.poussiere({ t0: -2 + i * 0.4, pos: [-5.5 + (i - 2) * 1.3, 0.4, -1.4 - (i % 2)], n: 6, vit: 1.2, taille: 2.4, vie: 5, seed: 210 + i, monte: 0.2, col: 0xa89aa6, op: 0.85 }, lt);
      S.fx3.aura('vorax', S.persos.vorax, S.camera, S.t, lt < 3.0 ? 0.2 : 0, 0.75);
      if (lt >= 3.0 && lt < 3.6) S.fantomes.push({ perso: 'vorax', piste: pv21, t: 3.0 + 0.045, n: 1, pas: 0.045, col: 0x9a3cff, op: 0.9 * (1 - (lt - 3.0) / 0.6) });
      S.post.uSat.value = 0.9;
    },
    apres(S) {
      const lt = S.lt;
      if (lt >= 2.0 && lt < 3.0) camTete(S, 'kael', [0.25, -0.32, 0.8], [0, -0.12, 0], 30, 4);
      if (lt >= 3.0) { S.camera.position.set(-3.3, 1.3, 2.3); S.camera.up.set(0, 1, 0); S.camera.lookAt(-5.5, 1.4, 0); S.camera.fov = 30; S.camera.updateProjectionMatrix(); }
    },
    dessin2D(S) {
      const lt = S.lt;
      S.fx2.braises(S.t, 0.8, { col: '255,170,110', seed: 69, n: 50, monte: 0.7 });
      if (lt > 3.0) S.fx2.braises(S.t, 1 - clamp((lt - 3.3) / 0.4), { col: '190,100,255', seed: 79, n: 50, monte: 3 });
    } },
  // 22 — Titre, "A suivre..."
  { t0: 65.0, t1: 70.0, nom: 'titre', deux: false,
    f(S) {
      const lt = S.lt;
      S.perso('kael', pk22, { expr: {} });
      S.cam([[0, [0.3, 1.2, 8.8], [0.1, 2.9, -6], 38, 0], [5, [0.35, 1.3, 8.2], [0.1, 6.0, -30], 40, 0, 'io']]);
      S.post.uDark.value = clamp(remap(lt, 4.3, 5.0));
    },
    dessin2D(S) {
      const lt = S.lt;
      S.fx2.braises(S.t, 0.7, { col: '255,170,110', seed: 89, n: 40, monte: 0.8 });
      S.fx2.titre(remap(lt, 0.2, 0.9), remap(lt, 1.0, 1.5));
      S.fx2.aSuivre(remap(lt, 2.6, 3.2));
    } },
];
