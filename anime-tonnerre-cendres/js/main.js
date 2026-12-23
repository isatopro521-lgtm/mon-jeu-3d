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

const DEFS = {
  kael: {
    url: 'assets/vrm/HairSample_Male.vrm', fringe: 0.15,
    recolor: [
      { re: /HAIR/, stops: [[0, '#0b1030'], [0.45, '#1c2c6e'], [0.8, '#3550a8'], [1, '#6d8fe0']] },
      { re: /Tops/, stops: [[0, '#0e1a44'], [0.35, '#1d3b8f'], [0.75, '#2f63c9'], [1, '#6f9cf0']] },
      { re: /Bottoms/, stops: [[0, '#0d0d14'], [0.6, '#24242f'], [1, '#4a4a58']] },
      { re: /EyeIris/, stops: [[0, '#04102e'], [0.35, '#0c3fa8'], [0.7, '#2fa8ff'], [1, '#c8f2ff']] },
    ],
  },
  vorax: {
    url: 'assets/vrm/AvatarSample_C.vrm', fringe: 0.15,
    recolor: [
      { re: /HAIR/, stops: [[0, '#060309'], [0.5, '#160c22'], [0.85, '#2c1a45'], [1, '#56407a']] },
      { re: /Tops/, stops: [[0, '#050407'], [0.4, '#121019'], [0.75, '#26202f'], [1, '#5a4a6a']] },
      { re: /Bottoms/, stops: [[0, '#060509'], [0.6, '#17141d'], [1, '#3a3344']] },
      { re: /EyeIris/, stops: [[0, '#16021f'], [0.35, '#5a0b8c'], [0.7, '#b23cff'], [1, '#f3c8ff']] },
    ],
  },
  mira: {
    url: 'assets/vrm/AvatarSample_A.vrm', fringe: 0.15,
    recolor: [
      { re: /HAIR/, stops: [[0, '#0c1030'], [0.5, '#22306e'], [0.85, '#3e5aa8'], [1, '#8aa4e8']] },
      { re: /EyeIris/, stops: [[0, '#04102e'], [0.4, '#1a4fb0'], [0.75, '#4fb6ff'], [1, '#d8f4ff']] },
    ],
  },
};

const persos = {};
async function charger() {
  await document.fonts.ready;
  const fonts = ['Dela', 'Bangers', 'Anton', 'Rounded'];
  await Promise.all(fonts.map((f) => document.fonts.load(`40px ${f}`, 'ÀéÉè!?')));
  await Promise.all(Object.entries(DEFS).map(async ([k, d]) => { persos[k] = await new Perso(k, d).charger(d.url); scene.add(persos[k].root); }));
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
