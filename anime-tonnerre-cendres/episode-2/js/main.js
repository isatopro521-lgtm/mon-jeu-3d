// Moteur de rendu image par image de l'anime "TONNERRE & CENDRES".
// window.pret : promesse de chargement ; window.rendre(i) : dessine l'image i (24 i/s).
import * as THREE from 'three';
import { Perso, Echarpe } from './persos.js';
import { Post } from './post.js';
import { RES, LUM } from './toon.js';
import { Scenario } from './scenario.js';

THREE.ColorManagement.enabled = false;
const params = new URLSearchParams(location.search);
const ECH = parseFloat(params.get('ech') || '1');
const W = Math.round(1080 * ECH), H = Math.round(1920 * ECH);
RES.set(W, H);

const glc = document.getElementById('gl');
const fxc = document.getElementById('fx');
glc.width = W; glc.height = H; fxc.width = W; fxc.height = H;
const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.autoClear = false;
const post = new Post(renderer, W, H);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 400);
const fx = fxc.getContext('2d');

const VRM = '../assets/vrm/';
const DEFS = {
  kael: {
    url: VRM + 'HairSample_Male.vrm', fringe: 0.15, marques: true,
    recolor: [
      { re: /HAIR/, stops: [[0, '#0b1030'], [0.45, '#1c2c6e'], [0.8, '#3550a8'], [1, '#6d8fe0']] },
      { re: /Tops/, stops: [[0, '#0e1a44'], [0.35, '#1d3b8f'], [0.75, '#2f63c9'], [1, '#6f9cf0']] },
      { re: /Bottoms/, stops: [[0, '#0d0d14'], [0.6, '#24242f'], [1, '#4a4a58']] },
      { re: /EyeIris/, stops: [[0, '#04102e'], [0.35, '#0c3fa8'], [0.7, '#2fa8ff'], [1, '#c8f2ff']] },
    ],
    // forme Orage : cheveux bleu electrique clair, pointes presque blanches
    recolorForme: [[0, '#1a5fd0'], [0.4, '#3fa0ff'], [0.75, '#9fe2ff'], [1, '#f2fdff']],
  },
  vorax: {
    url: VRM + 'AvatarSample_C.vrm', fringe: 0.15,
    recolor: [
      { re: /HAIR/, stops: [[0, '#060309'], [0.5, '#160c22'], [0.85, '#2c1a45'], [1, '#56407a']] },
      { re: /Tops/, stops: [[0, '#050407'], [0.4, '#121019'], [0.75, '#26202f'], [1, '#5a4a6a']] },
      { re: /Bottoms/, stops: [[0, '#060509'], [0.6, '#17141d'], [1, '#3a3344']] },
      { re: /EyeIris/, stops: [[0, '#16021f'], [0.35, '#5a0b8c'], [0.7, '#b23cff'], [1, '#f3c8ff']] },
    ],
  },
  mira: {
    url: VRM + 'AvatarSample_A.vrm', fringe: 0.15,
    recolor: [
      { re: /HAIR/, stops: [[0, '#2a1606'], [0.5, '#7a4a14'], [0.85, '#d09a3a'], [1, '#ffe0a0']] },
      { re: /Tops/, stops: [[0, '#2a2030'], [0.4, '#8a7a90'], [0.8, '#e8e0f0'], [1, '#ffffff']] },
      { re: /EyeIris/, stops: [[0, '#2a1404'], [0.4, '#a86010'], [0.75, '#ffc040'], [1, '#fff4d0']] },
    ],
  },
  malvera: {
    url: VRM + 'AvatarSample_B.vrm', fringe: 0.15, cornes: 0x14080c, echelle: 1.08,
    recolor: [
      { re: /HAIR/, stops: [[0, '#3a3438'], [0.45, '#8a8088'], [0.8, '#d8d0d4'], [1, '#ffffff']] },
      { re: /Tops/, stops: [[0, '#0a0306'], [0.35, '#2a0a12'], [0.7, '#7a1222'], [1, '#d84a3a']] },
      { re: /Bottoms/, stops: [[0, '#050204'], [0.5, '#1a0a10'], [1, '#4a1a22']] },
      { re: /Shoes/, stops: [[0, '#050204'], [1, '#3a1a1a']] },
      { re: /EyeIris/, stops: [[0, '#1a0200'], [0.35, '#8a1400'], [0.7, '#ff6a1a'], [1, '#ffe0a0']] },
    ],
  },
  roko: {
    url: VRM + 'HairSample_Female.vrm', fringe: 0.15, echelle: 1.16, ligne: 1.1,
    masque: { couleur: '#2a2428', yeux: '#ff3a2a' },
    recolor: [
      { re: /HAIR/, stops: [[0, '#0a0808'], [0.6, '#2a2222'], [1, '#5a4a48']] },
      { re: /Tops/, stops: [[0, '#140c08'], [0.4, '#3a2a1e'], [0.8, '#7a5a3a'], [1, '#b08a5a']] },
      { re: /Shoes/, stops: [[0, '#080606'], [1, '#3a3030']] },
    ],
  },
  zena: {
    url: VRM + 'HairSample_Female.vrm', fringe: 0.15, echelle: 0.97,
    masque: { couleur: '#e8e0e0', yeux: '#c0203a' },
    recolor: [
      { re: /HAIR/, stops: [[0, '#2a0408'], [0.5, '#7a0e1c'], [0.85, '#c82a3a'], [1, '#ff8a8a']] },
      { re: /Tops/, stops: [[0, '#08040a'], [0.4, '#1a0e1e'], [0.8, '#3a2440'], [1, '#6a4a70']] },
      { re: /Shoes/, stops: [[0, '#080606'], [1, '#3a3030']] },
    ],
  },
};

const persos = {};
async function charger() {
  await document.fonts.ready;
  const fonts = ['Dela', 'Bangers', 'Anton', 'Rounded'];
  await document.fonts.load('80px DelaJP', '雷灰拳刃炎光嵐夜');
  await Promise.all(fonts.map((f) => document.fonts.load(`40px ${f}`, 'ÀéÉè!?')));
  await Promise.all(Object.entries(DEFS).map(async ([k, d]) => {
    persos[k] = await new Perso(k, d).charger(d.url); persos[k].accessoires();
    if (d.echelle) persos[k].vrm.scene.scale.setScalar(d.echelle);
    persos[k].root.visible = false; scene.add(persos[k].root);
  }));
  persos.kael.echarpe = new Echarpe(persos.kael, { n: 18, len: 1.7, largeur: 0.12, couleur: 0xd0202c });
  persos.kael.echarpe.ajouter(scene);
  const sc = new Scenario({ THREE, scene, camera, persos, post, fx, W, H, LUM, renderer });
  await sc.init();
  return sc;
}

let scen = null;
window.pret = charger().then((s) => { scen = s; window.DUREE = s.duree; window.IMAGES = Math.round(s.duree * 24); return true; })
  .catch((e) => { console.error('ERREUR', e && e.stack || e); throw e; });

let dernier = -1;
// Rend l'image i. Pour la physique (echarpe, cheveux), les images doivent etre rendues dans l'ordre ;
// pour commencer au milieu, on "rechauffe" la simulation sur la seconde precedente.
window.rendre = async (i) => {
  if (i !== dernier + 1) {
    for (let k = Math.max(0, i - 36); k < i; k++) scen.etat(k / 24, 1 / 24, false);
  }
  scen.etat(i / 24, 1 / 24, true);
  dernier = i;
  return true;
};
window.jeu = { persos, scene, camera, post };
// diagnostic : position a l'ecran de la tete de chaque personnage visible (0..1), pour verifier les cadrages
window.diag = (i) => {
  scen.etat(i / 24, 1 / 24, false); const api = scen.derniereApi; const out = { plan: api.plan.nom, vues: !!api.vues, p: {} };
  const cam = api.vues ? api.vues[0].camera : camera;
  for (const k in persos) { const p = persos[k]; if (!p.root.visible) continue;
    const r = {}; for (const os of ['head', 'hips']) { const v = p.positionOs(os).project(cam); r[os] = [+((v.x + 1) / 2).toFixed(2), +((1 - v.y) / 2).toFixed(2), +v.z.toFixed(3)]; }
    out.p[k] = r; }
  return out;
};
