// Bibliotheque de poses (os normalises VRM, angles en degres, ordre YXZ) et pistes d'animation
// pose-a-pose : anticipation, impact sec, depassement, maintien.
// Conventions (personnage tourne vers +Z, sa gauche = +X) :
//   bras : z<0 baisse le bras gauche (z>0 le droit), x<0 avance le bras baisse ; coude gauche y<0, droit y>0
//   colonne/tete : x>0 penche en avant, y>0 tourne vers sa gauche, z>0 penche vers sa droite
//   jambes : x<0 leve la cuisse en avant ; genou x>0 plie ; pied x>0 pointe
import * as THREE from 'three';
import { EASE, DEG, clamp } from './util.js';

const F = ['Index', 'Middle', 'Ring', 'Little'];
function doigts(cote, k, pouce = 1) {
  const s = cote === 'left' ? -1 : 1; const o = {};
  for (const f of F) {
    o[`${cote}${f}Proximal`] = [0, 0, s * 75 * k];
    o[`${cote}${f}Intermediate`] = [0, 0, s * 95 * k];
    o[`${cote}${f}Distal`] = [0, 0, s * 60 * k];
  }
  const T = (globalThis.THUMB || [[0, -20, 25], [0, -35, 20], [0, -30, 0]]);
  o[`${cote}ThumbMetacarpal`] = [T[0][0] * k, s * T[0][1] * pouce * k, s * T[0][2] * k];
  o[`${cote}ThumbProximal`] = [T[1][0] * k, s * T[1][1] * pouce * k, s * T[1][2] * k];
  o[`${cote}ThumbDistal`] = [T[2][0] * k, s * T[2][1] * pouce * k, s * T[2][2] * k];
  return o;
}
function mainOuverte(cote, k = 1) { // doigts tendus, legerement ecartes (paume vers l'avant)
  const s = cote === 'left' ? -1 : 1; const o = {};
  F.forEach((f, i) => { o[`${cote}${f}Proximal`] = [0, s * (i - 1.5) * 8 * k, s * 5 * k]; o[`${cote}${f}Intermediate`] = [0, 0, s * 6 * k]; });
  return o;
}
export const POINGS = { ...doigts('left', 1), ...doigts('right', 1) };
export const _doigts = doigts;
const DETENDU = { ...doigts('left', 0.3, 0.3), ...doigts('right', 0.3, 0.3) };

// miroir gauche/droite d'une pose
export function miroir(p) {
  const b = {};
  for (const k in p.bones) {
    const r = p.bones[k];
    const k2 = k.startsWith('left') ? 'right' + k.slice(4) : k.startsWith('right') ? 'left' + k.slice(5) : k;
    b[k2] = Array.isArray(r) ? [r[0], -r[1], -r[2]] : { a: [-r.a[0], r.a[1], r.a[2]], b: [-r.b[0], r.b[1], r.b[2]] };
  }
  const h = p.hips || [0, 0, 0];
  return { bones: b, hips: [-h[0], h[1], h[2]] };
}
const P = (bones, hips = [0, 0, 0], mains = POINGS) => ({ bones: { ...mains, ...bones }, hips });

// Membres par direction : {a:[x,y,z] direction du segment, b:[x,y,z] cote vers lequel le coude/genou plie}
// (dans le repere du parent, personnage tourne vers +Z, sa gauche = +X)
const A = (a, b = [0, 1, 0]) => ({ a, b });
export const POSES = {
  tpose: { bones: {}, hips: [0, 0, 0] },
  neutre: P({ leftUpperArm: A([0.15, -1, 0.02], [0, 0, 1]), rightUpperArm: A([-0.15, -1, 0.02], [0, 0, 1]), leftLowerArm: [0, -12, 0], rightLowerArm: [0, 12, 0] }, [0, 0, 0], DETENDU),
  defi: P({
    hips: [0, -12, 0], spine: [-4, 6, 0], chest: [-3, 6, 0], neck: [6, 2, 0], head: [4, 4, -3],
    leftUpperArm: A([0.2, -1, -0.02], [0, 0, 1]), rightUpperArm: A([-0.22, -1, 0.04], [0, 0, 1]), leftLowerArm: [0, -18, 0], rightLowerArm: [0, 22, 0],
    leftUpperLeg: [-4, 0, 5], rightUpperLeg: [6, 0, -7], leftLowerLeg: [6, 0, 0], rightLowerLeg: [4, 0, 0],
  }, [0, 0, 0], DETENDU),
  garde: P({
    hips: [0, -35, 0], spine: [12, 10, 0], chest: [6, 12, 0], neck: [-6, 6, 0], head: [-8, 8, 0],
    leftUpperArm: A([0.3, -0.45, 0.85], [0, 1, 0.2]), leftLowerArm: [0, -115, 0], leftHand: [0, 0, -10],
    rightUpperArm: A([-0.35, -0.75, 0.4], [0, 1, 0.3]), rightLowerArm: [0, 130, 0], rightHand: [0, 0, 10],
    leftUpperLeg: A([0.12, -0.85, 0.45], [0, 0, 1]), leftLowerLeg: [45, 0, 0], leftFoot: [-8, 0, 0],
    rightUpperLeg: A([-0.15, -0.9, -0.35], [0, 0, 1]), rightLowerLeg: [35, 0, 0], rightFoot: [10, 0, 0],
  }, [0, -0.13, 0]),
  sprint: P({
    hips: [20, 0, 0], spine: [18, 0, 0], chest: [10, 0, 0], neck: [-16, 0, 0], head: [-12, 0, 0],
    leftUpperArm: A([0.2, -0.55, -0.8], [0, 0, 1]), leftLowerArm: [0, -70, 0],
    rightUpperArm: A([-0.2, -0.5, 0.85], [0, 1, 0]), rightLowerArm: [0, 95, 0],
    leftUpperLeg: A([0.05, -0.45, 0.9], [0, 0.5, 1]), leftLowerLeg: [95, 0, 0],
    rightUpperLeg: A([-0.05, -0.8, -0.6], [0, 0, 1]), rightLowerLeg: [75, 0, 0], rightFoot: [30, 0, 0],
  }, [0, -0.1, 0]),
  armer: P({
    hips: [0, -45, 0], spine: [8, -15, 0], chest: [4, -15, 0], neck: [0, 35, 0], head: [-6, 35, 0],
    rightUpperArm: A([-0.4, -0.6, -0.65], [0, 0.3, 1]), rightLowerArm: [0, 140, 0],
    leftUpperArm: A([0.2, -0.2, 0.95], [0, 1, 0]), leftLowerArm: [0, -40, 0],
    leftUpperLeg: A([0.12, -0.8, 0.55], [0, 0, 1]), leftLowerLeg: [55, 0, 0],
    rightUpperLeg: A([-0.12, -0.85, -0.5], [0, 0, 1]), rightLowerLeg: [40, 0, 0], rightFoot: [10, 0, 0],
  }, [0, -0.16, -0.05]),
  poing: P({
    hips: [0, 35, 0], spine: [10, 20, 0], chest: [6, 15, 0], neck: [0, -35, 0], head: [-6, -30, 0],
    rightUpperArm: A([-0.88, 0.08, 0.47], [0, 1, 0]), rightLowerArm: [0, 4, 0], rightShoulder: [0, 12, 6],
    leftUpperArm: A([0.3, -0.6, -0.5], [0, 1, 0.5]), leftLowerArm: [0, -130, 0],
    leftUpperLeg: A([0.1, -0.8, 0.6], [0, 0, 1]), leftLowerLeg: [50, 0, 0], leftFoot: [-10, 0, 0],
    rightUpperLeg: A([-0.1, -0.75, -0.65], [0, 0, 1]), rightLowerLeg: [12, 0, 0], rightFoot: [20, 0, 0],
  }, [0, -0.17, 0.08]),
  bloque: P({
    hips: [0, -15, 0], spine: [16, 0, 0], chest: [8, 0, 0], neck: [-12, 0, 0], head: [-6, 0, 0],
    leftUpperArm: A([0.35, -0.55, 0.75], [-0.6, 1, 0]), leftLowerArm: [0, -105, 0],
    rightUpperArm: A([-0.35, -0.5, 0.75], [0.6, 1, 0]), rightLowerArm: [0, 105, 0],
    leftUpperLeg: A([0.15, -0.85, 0.45], [0, 0, 1]), leftLowerLeg: [50, 0, 0],
    rightUpperLeg: A([-0.15, -0.85, -0.4], [0, 0, 1]), rightLowerLeg: [45, 0, 0], rightFoot: [10, 0, 0],
  }, [0, -0.16, -0.04]),
  touche: P({
    hips: [-10, 10, 0], spine: [-22, 0, 8], chest: [-14, 0, 6], neck: [-14, 0, 0], head: [-18, -10, 8],
    leftUpperArm: A([0.6, -0.5, 0.35], [0, 0, 1]), leftLowerArm: [0, -30, 0],
    rightUpperArm: A([-0.7, -0.35, -0.2], [0, 0, 1]), rightLowerArm: [0, 40, 0],
    leftUpperLeg: [-30, 0, 10], leftLowerLeg: [40, 0, 0], rightUpperLeg: [20, 0, -8], rightLowerLeg: [20, 0, 0],
  }, [0, -0.08, -0.06], DETENDU),
  pied: P({
    hips: [0, 60, -25], spine: [-10, 10, -25], chest: [-5, 10, -10], neck: [10, -40, 15], head: [5, -30, 15],
    leftUpperArm: A([0.3, -0.3, 0.9], [0, 1, 0]), leftLowerArm: [0, -90, 0],
    rightUpperArm: A([-0.6, -0.6, -0.4], [0, 0, 1]), rightLowerArm: [0, 60, 0],
    leftUpperLeg: [-10, 0, 0], leftLowerLeg: [20, 0, 0],
    rightUpperLeg: [-95, 0, -40], rightLowerLeg: [5, 0, 0], rightFoot: [40, 0, 0],
  }, [0, -0.05, 0]),
  glisse: P({
    hips: [8, -30, 0], spine: [25, 10, 0], chest: [10, 10, 0], neck: [-25, 10, 0], head: [-18, 10, 0],
    leftUpperArm: A([0.3, -0.3, 0.9], [0, 1, 0]), leftLowerArm: [0, -100, 0],
    rightUpperArm: A([-0.5, -0.85, 0.1], [0, 0, 1]), rightLowerArm: [0, 20, 0],
    leftUpperLeg: A([0.2, -0.5, 0.85], [0, 0.3, 1]), leftLowerLeg: [100, 0, 0], leftFoot: [-10, 0, 0],
    rightUpperLeg: A([-0.3, -0.75, -0.6], [0, 0, 1]), rightLowerLeg: [80, 0, 0], rightFoot: [30, 0, 0],
  }, [0, -0.45, 0], { ...doigts('left', 1), ...mainOuverte('right') }),
  saut: P({
    hips: [-10, 0, 0], spine: [20, 0, 0], chest: [10, 0, 0], neck: [-20, 0, 0], head: [-10, 0, 0],
    leftUpperArm: A([0.4, -0.6, 0.6], [0, 1, 0]), leftLowerArm: [0, -110, 0],
    rightUpperArm: A([-0.4, -0.6, 0.6], [0, 1, 0]), rightLowerArm: [0, 110, 0],
    leftUpperLeg: [-100, 0, 10], leftLowerLeg: [130, 0, 0], rightUpperLeg: [-60, 0, -10], rightLowerLeg: [120, 0, 0],
  }, [0, 0, 0]),
  pique: P({
    hips: [50, 0, 0], spine: [20, 0, 0], chest: [10, 0, 0], neck: [-30, 0, 0], head: [-20, 0, 0],
    rightUpperArm: A([-0.15, 0.95, 0.3], [0, 0, 1]), rightLowerArm: [0, 0, 0],
    leftUpperArm: A([0.6, -0.6, -0.4], [0, 0, 1]), leftLowerArm: [0, -40, 0],
    leftUpperLeg: [20, 0, 10], leftLowerLeg: [60, 0, 0], rightUpperLeg: [-30, 0, -10], rightLowerLeg: [90, 0, 0],
  }, [0, 0, 0]),
  terre: P({
    spine: [-5, 0, 0], neck: [10, 15, 0], head: [5, 20, 0],
    leftUpperArm: A([0.9, -0.3, 0.1], [0, 0, 1]), leftLowerArm: [0, -20, 0],
    rightUpperArm: A([-0.8, -0.2, 0.4], [0, 0, 1]), rightLowerArm: [0, 40, 0],
    leftUpperLeg: [-20, 0, 8], leftLowerLeg: [35, 0, 0], rightUpperLeg: [-5, 0, -6], rightLowerLeg: [10, 0, 0],
  }, [0, 0, 0], DETENDU),
  genou: P({
    hips: [20, 0, 0], spine: [25, 0, 0], chest: [15, 0, 0], neck: [-30, 0, 0], head: [-25, 0, 0],
    leftUpperArm: A([0.25, -0.95, 0.25], [0, 0, 1]), leftLowerArm: [0, -10, 0],
    rightUpperArm: A([-0.3, -0.5, 0.8], [0, 1, 0]), rightLowerArm: [0, 40, 0],
    leftUpperLeg: A([0.1, -0.1, 1], [0, 1, 0.3]), leftLowerLeg: [95, 0, 0], leftFoot: [-5, 0, 0],
    rightUpperLeg: A([-0.1, -0.95, 0.15], [0, 0, 1]), rightLowerLeg: [110, 0, 0], rightFoot: [40, 0, 0],
  }, [0, -0.52, 0], { ...doigts('left', 0.2), ...doigts('right', 1) }),
  cri: P({
    spine: [-14, 0, 0], chest: [-10, 0, 0], neck: [-10, 0, 0], head: [-16, 0, 0],
    leftShoulder: [0, 0, -10], rightShoulder: [0, 0, 10],
    leftUpperArm: A([0.6, -0.75, -0.1], [0, 0, 1]), leftLowerArm: [0, -60, 0],
    rightUpperArm: A([-0.6, -0.75, -0.1], [0, 0, 1]), rightLowerArm: [0, 60, 0],
    leftUpperLeg: [-10, 0, 22], leftLowerLeg: [25, 0, 0], rightUpperLeg: [-10, 0, -22], rightLowerLeg: [25, 0, 0], leftFoot: [-10, 0, 0], rightFoot: [-10, 0, 0],
  }, [0, -0.12, 0]),
  concentre: P({
    spine: [10, 0, 0], chest: [6, 0, 0], neck: [18, 0, 0], head: [14, 0, 0],
    leftUpperArm: A([0.3, -0.65, 0.6], [-1, 0.5, 0]), leftLowerArm: [0, -110, 0],
    rightUpperArm: A([-0.3, -0.65, 0.6], [1, 0.5, 0]), rightLowerArm: [0, 110, 0],
    leftUpperLeg: [-8, 0, 18], leftLowerLeg: [20, 0, 0], rightUpperLeg: [-8, 0, -18], rightLowerLeg: [20, 0, 0],
  }, [0, -0.08, 0]),
  sphereHaut: P({
    hips: [0, -20, 0], spine: [-8, -10, 0], chest: [-6, -10, 0], neck: [-10, 15, 0], head: [-8, 15, 0],
    rightUpperArm: A([-0.25, 0.95, 0.1], [0, 0, 1]), rightLowerArm: [0, 25, 0], rightHand: [0, 0, 30],
    leftUpperArm: A([0.4, -0.4, 0.8], [0, 1, 0]), leftLowerArm: [0, -60, 0],
    leftUpperLeg: [-30, 0, 15], leftLowerLeg: [40, 0, 0], rightUpperLeg: [15, 0, -15], rightLowerLeg: [30, 0, 0],
  }, [0, -0.12, 0], { ...doigts('left', 1), ...mainOuverte('right') }),
  sphereHanche: P({
    hips: [0, -50, 0], spine: [6, -20, 0], chest: [4, -10, 0], neck: [0, 40, 0], head: [-6, 38, 0],
    rightUpperArm: A([-0.35, -0.8, -0.4], [0, 0, 1]), rightLowerArm: [0, 90, 0], rightHand: [0, 0, -30],
    leftUpperArm: A([0.0, -0.1, 1], [0, 1, 0]), leftLowerArm: [0, -30, 0],
    leftUpperLeg: A([0.12, -0.75, 0.6], [0, 0, 1]), leftLowerLeg: [60, 0, 0],
    rightUpperLeg: A([-0.12, -0.8, -0.55], [0, 0, 1]), rightLowerLeg: [50, 0, 0], rightFoot: [15, 0, 0],
  }, [0, -0.22, -0.05], { ...doigts('left', 1), ...mainOuverte('right') }),
  rayon: P({
    hips: [0, 20, 0], spine: [12, 20, 0], chest: [8, 15, 0], neck: [-5, -30, 0], head: [-8, -25, 0],
    rightUpperArm: A([-0.82, 0.03, 0.57], [0, 1, 0]), rightLowerArm: [0, 0, 0], rightHand: [0, 0, -55], rightShoulder: [0, 10, 6],
    leftUpperArm: A([-0.2, -0.3, 0.9], [-1, 0, 0]), leftLowerArm: [0, -60, 0],
    leftUpperLeg: A([0.12, -0.8, 0.55], [0, 0, 1]), leftLowerLeg: [55, 0, 0], leftFoot: [-8, 0, 0],
    rightUpperLeg: A([-0.15, -0.78, -0.6], [0, 0, 1]), rightLowerLeg: [30, 0, 0], rightFoot: [20, 0, 0],
  }, [0, -0.2, 0.05], { ...doigts('left', 0.9), ...mainOuverte('right') }),
  main: P({
    spine: [8, 0, 0], neck: [14, 0, 0], head: [10, 0, -6],
    rightUpperArm: A([-0.15, -0.45, 0.88], [0, 1, 0]), rightLowerArm: [0, 15, 0], rightHand: [0, 0, -40],
    leftUpperArm: A([0.15, -1, 0], [0, 0, 1]), leftLowerArm: [0, -15, 0],
    leftUpperLeg: [0, 0, 3], rightUpperLeg: [0, 0, -3],
  }, [0, 0, 0], { ...doigts('left', 0.3), ...mainOuverte('right') }),
  epuise: P({
    hips: [10, 0, 0], spine: [20, 0, 0], chest: [15, 0, 0], neck: [10, 0, 0], head: [0, 0, 0],
    leftUpperArm: A([0.2, -0.6, 0.75], [0, 1, 0]), leftLowerArm: [0, -60, 0],
    rightUpperArm: A([-0.15, -1, 0.1], [0, 0, 1]), rightLowerArm: [0, 20, 0],
    leftUpperLeg: A([0.1, -0.1, 1], [0, 1, 0.3]), leftLowerLeg: [90, 0, 0],
    rightUpperLeg: A([-0.1, -0.95, 0.15], [0, 0, 1]), rightLowerLeg: [105, 0, 0], rightFoot: [40, 0, 0],
  }, [0, -0.5, 0], DETENDU),
  projete: P({
    hips: [-30, 0, 0], spine: [-25, 0, 0], chest: [-10, 0, 0], neck: [20, 0, 0], head: [25, 0, 0],
    leftUpperArm: A([0.4, 0.3, 0.85], [0, 1, 0]), leftLowerArm: [0, -30, 0],
    rightUpperArm: A([-0.4, 0.5, 0.75], [0, 1, 0]), rightLowerArm: [0, 40, 0],
    leftUpperLeg: [-50, 0, 10], leftLowerLeg: [60, 0, 0], rightUpperLeg: [-20, 0, -10], rightLowerLeg: [30, 0, 0],
  }, [0, 0, 0], DETENDU),
};
// --- Episode 2 : gestes de main lisibles
function indexTendu(cote) { const o = doigts(cote, 1); const s = cote === 'left' ? -1 : 1; o[`${cote}IndexProximal`] = [0, 0, s * 2]; o[`${cote}IndexIntermediate`] = [0, 0, 0]; o[`${cote}IndexDistal`] = [0, 0, 0]; return o; }
POSES.bloqueDoigt = P({   // arrete un coup avec un seul doigt (bras droit tendu, index leve)
  hips: [0, 10, 0], spine: [-4, 8, 0], chest: [-2, 6, 0], neck: [4, -10, 0], head: [4, -8, 0],
  rightUpperArm: A([-0.62, 0.2, 0.76], [0, 1, 0]), rightLowerArm: [0, 8, 0], rightHand: [0, -10, -70],
  leftUpperArm: A([0.15, -1, 0.0], [0, 0, 1]), leftLowerArm: [0, -12, 0],
  leftUpperLeg: [-4, 0, 5], rightUpperLeg: [6, 0, -7], leftLowerLeg: [6, 0, 0], rightLowerLeg: [4, 0, 0],
}, [0, 0, 0], { ...DETENDU, ...indexTendu('right') });
POSES.signe = P({   // signe des mains joint devant la poitrine (incantation)
  spine: [6, 0, 0], chest: [4, 0, 0], neck: [6, 0, 0], head: [4, 0, 0],
  leftUpperArm: A([0.35, -0.55, 0.75], [-1, 0.3, 0]), leftLowerArm: [0, -120, 0], leftHand: [0, 0, 20],
  rightUpperArm: A([-0.35, -0.55, 0.75], [1, 0.3, 0]), rightLowerArm: [0, 120, 0], rightHand: [0, 0, -20],
  leftUpperLeg: [-6, 0, 14], leftLowerLeg: [14, 0, 0], rightUpperLeg: [-6, 0, -14], rightLowerLeg: [14, 0, 0],
}, [0, -0.06, 0], { ...indexTendu('left'), ...indexTendu('right') });
POSES.bras = P({    // bras croises, impassible
  hips: [0, -8, 0], spine: [-6, 0, 0], chest: [-4, 0, 0], neck: [8, 0, 0], head: [6, 0, 0],
  leftUpperArm: A([0.4, -0.75, 0.5], [-1, 0.2, 0.3]), leftLowerArm: [0, -125, 0], leftHand: [0, 0, 0],
  rightUpperArm: A([-0.4, -0.75, 0.55], [1, 0.2, 0.3]), rightLowerArm: [0, 118, 0],
  leftUpperLeg: [-2, 0, 6], rightUpperLeg: [2, 0, -6],
}, [0, 0, 0], DETENDU);
POSES.paumes = P({  // deux paumes en avant (rayon / cercle magique)
  hips: [0, -30, 0], spine: [10, -10, 0], chest: [6, -10, 0], neck: [-4, 30, 0], head: [-8, 28, 0],
  rightUpperArm: A([-0.15, 0.05, 1], [0, 1, 0]), rightLowerArm: [0, 6, 0], rightHand: [0, 0, -70],
  leftUpperArm: A([0.1, 0.0, 1], [0, 1, 0]), leftLowerArm: [0, -10, 0], leftHand: [0, 0, 70],
  leftUpperLeg: A([0.12, -0.8, 0.55], [0, 0, 1]), leftLowerLeg: [55, 0, 0],
  rightUpperLeg: A([-0.15, -0.78, -0.6], [0, 0, 1]), rightLowerLeg: [30, 0, 0], rightFoot: [20, 0, 0],
}, [0, -0.2, 0.05], { ...mainOuverte('left'), ...mainOuverte('right') });
POSES.essuie = P({  // essuie le sang au coin de la bouche avec le dos de la main
  hips: [10, 0, 0], spine: [20, 0, 0], chest: [10, 0, 0], neck: [-10, -20, 0], head: [-6, -24, 6],
  rightUpperArm: A([-0.3, -0.35, 0.88], [0, 1, 0.3]), rightLowerArm: [0, 135, 0], rightHand: [0, 0, 30],
  leftUpperArm: A([0.25, -0.9, 0.3], [0, 0, 1]), leftLowerArm: [0, -30, 0],
  leftUpperLeg: A([0.1, -0.1, 1], [0, 1, 0.3]), leftLowerLeg: [95, 0, 0],
  rightUpperLeg: A([-0.1, -0.95, 0.15], [0, 0, 1]), rightLowerLeg: [110, 0, 0], rightFoot: [40, 0, 0],
}, [0, -0.52, 0]);
POSES.heros = P({   // pose heroique (contre-plongee), poing serre leve devant
  hips: [0, -20, 0], spine: [-6, -6, 0], chest: [-6, -6, 0], neck: [0, 14, 0], head: [-4, 14, 0],
  rightUpperArm: A([-0.45, -0.6, 0.65], [0, 1, 0]), rightLowerArm: [0, 85, 0],
  leftUpperArm: A([0.4, -0.8, -0.2], [0, 0, 1]), leftLowerArm: [0, -40, 0],
  leftUpperLeg: [-14, 0, 14], leftLowerLeg: [20, 0, 0], rightUpperLeg: [10, 0, -14], rightLowerLeg: [10, 0, 0], rightFoot: [10, 0, 0],
}, [0, -0.08, 0]);
POSES.gardeM = miroir(POSES.garde);
POSES.poingG = miroir(POSES.poing);
POSES.armerG = miroir(POSES.armer);
POSES.piedG = miroir(POSES.pied);
POSES.rayonG = miroir(POSES.rayon);

// ---------- conversion en quaternions + melange ----------
const eul = new THREE.Euler();
const QCACHE = new Map();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
function quatMembre(os, v) {
  const a = _x.fromArray(v.a).normalize();
  if (/Leg/.test(os)) {
    // jambe : axe local -Y le long du segment, +Z vers l'avant du genou
    _y.copy(a).negate(); _z.fromArray(v.b).addScaledVector(_y, -_y.dot(_z.fromArray(v.b))).normalize();
    const X = new THREE.Vector3().crossVectors(_y, _z);
    _m.makeBasis(X, _y, _z);
  } else {
    // bras : axe local +X (gauche) / -X (droit) le long du segment, +Z = cote ou le coude plie
    const X = a.clone(); if (os.startsWith('right')) X.negate();
    _z.fromArray(v.b); _z.addScaledVector(a, -a.dot(_z)).normalize();
    _y.crossVectors(_z, X).normalize();
    _z.crossVectors(X, _y);
    _m.makeBasis(X, _y, _z);
  }
  return new THREE.Quaternion().setFromRotationMatrix(_m);
}
export function quats(pose) {
  if (QCACHE.has(pose)) return QCACHE.get(pose);
  const q = {};
  for (const k in pose.bones) {
    const r = pose.bones[k];
    const qq = Array.isArray(r) ? new THREE.Quaternion().setFromEuler(eul.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'YXZ')) : quatMembre(k, r);
    // l'espace des os VRM0 normalises regarde vers -Z : conjugaison par une demi-rotation autour de Y
    q[k] = new THREE.Quaternion(-qq.x, qq.y, -qq.z, qq.w);
  }
  const h = pose.hips || [0, 0, 0];
  const o = { q, hips: [-h[0], h[1], -h[2]] };
  QCACHE.set(pose, o);
  return o;
}
const ID = new THREE.Quaternion();
export function melange(a, b, t, out = { q: {}, hips: [0, 0, 0] }) {
  const qa = quats(a), qb = quats(b);
  const keys = new Set([...Object.keys(qa.q), ...Object.keys(qb.q)]);
  out.q = {};
  for (const k of keys) out.q[k] = (out.q[k] || new THREE.Quaternion()).copy(qa.q[k] || ID).slerp(qb.q[k] || ID, t);
  for (let i = 0; i < 3; i++) out.hips[i] = qa.hips[i] + (qb.hips[i] - qa.hips[i]) * t;
  return out;
}
// ajoute une rotation (degres) a un os d'une pose deja melangee
export function ajoute(p, os, r) {
  const q0 = new THREE.Quaternion().setFromEuler(eul.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'YXZ'));
  const q = new THREE.Quaternion(-q0.x, q0.y, -q0.z, q0.w);
  p.q[os] = (p.q[os] ? p.q[os].clone() : new THREE.Quaternion()).multiply(q);
}
export function resoudre(p) { return typeof p === 'string' ? POSES[p] : p; }
// Remplace des os d'une pose nommee (pour des variantes)
export function variante(nom, bones, hips) { const b = resoudre(nom); return { bones: { ...b.bones, ...bones }, hips: hips || b.hips }; }

// ---------- pistes ----------
// cles : [t, pose, ease, {pos:[x,y,z], yaw, roll, pitch}]   (ease = courbe pour ARRIVER a cette cle)
export class Piste {
  constructor(cles) { this.k = cles.map(([t, pose, ease = 'io', r = {}]) => ({ t, pose: resoudre(pose), ease: EASE[ease] || EASE.io, r })); }
  echantillon(t) {
    const k = this.k; let i = 0;
    while (i < k.length - 1 && t >= k[i + 1].t) i++;
    const a = k[i], b = k[Math.min(i + 1, k.length - 1)];
    const f = b === a ? 0 : clamp((t - a.t) / (b.t - a.t));
    const e = b.ease(f);
    const pose = melange(a.pose, b.pose, e);
    // racine : on garde la derniere valeur definie
    const ra = this._racine(i), rb = this._racine(Math.min(i + 1, k.length - 1));
    const L = (x, y) => x + (y - x) * e;
    const racine = { pos: [L(ra.pos[0], rb.pos[0]), L(ra.pos[1], rb.pos[1]), L(ra.pos[2], rb.pos[2])], yaw: L(ra.yaw, rb.yaw), roll: L(ra.roll, rb.roll), pitch: L(ra.pitch, rb.pitch) };
    return { pose, racine, i, f: e };
  }
  _racine(i) {
    if (this.k[i]._r) return this.k[i]._r;
    const r = { pos: [0, 0, 0], yaw: 0, roll: 0, pitch: 0 };
    for (let j = 0; j <= i; j++) { const x = this.k[j].r; if (x.pos) r.pos = x.pos; if (x.yaw !== undefined) r.yaw = x.yaw; if (x.roll !== undefined) r.roll = x.roll; if (x.pitch !== undefined) r.pitch = x.pitch; }
    this.k[i]._r = r; return r;
  }
}
