// Personnages articulés, dessinés en vectoriel : un squelette commun, une tête et un costume par modèle.
// Repère : pieds en (0, 0), tête vers y = -150, le personnage regarde vers la droite.
import { TAU, borne, fonce, clair, rond, ovale, arrondi, poly, trait, rect } from './dessin.js';

export const ACTIONS = {
  repos: 'Attendre', marcher: 'Marcher', courir: 'Courir', sauter: 'Sauter', danser: 'Danser', saluer: 'Saluer',
  parler: 'Parler', rire: 'Rire', pleurer: 'Pleurer', trembler: 'Trembler', voler: 'Voler', dormir: 'Dormir',
};
export const HUMEURS = { content: 'Joyeux', neutre: 'Calme', triste: 'Triste', surpris: 'Surpris', fache: 'Fâché' };

function pose(action, t) {
  // angles : 0 = vers le bas, positif = vers l'avant ; [épaule, coude] et [hanche, genou]
  const p = { x: 0, y: 0, rot: 0, tete: Math.sin(t * 1.3) * 0.03, bG: [-0.18, 0.2], bD: [0.22, 0.25], jG: [-0.06, 0], jD: [0.06, 0], ecrase: 1 + Math.sin(t * 2.4) * 0.012, bouche: 0, yeux: 1 };
  if (t % 3.7 < 0.13) p.yeux = 0.1;
  const s = Math.sin, c = Math.cos;
  switch (action) {
    case 'marcher': case 'courir': {
      const vite = action === 'courir', w = t * TAU * (vite ? 2.3 : 1.35), a = vite ? 0.95 : 0.55;
      p.jG = [s(w) * a, -Math.max(0, c(w)) * (vite ? 1.5 : 0.8)]; p.jD = [-s(w) * a, -Math.max(0, -c(w)) * (vite ? 1.5 : 0.8)];
      p.bG = [-s(w) * a, vite ? 1.4 : 0.35]; p.bD = [s(w) * a, vite ? 1.4 : 0.35];
      p.y = -Math.abs(c(w)) * (vite ? 13 : 5); p.rot = vite ? 0.16 : 0.03; p.tete = s(w * 2) * 0.03; break;
    }
    case 'sauter': {
      const k = (t % 1.05) / 1.05, v = borne((k - 0.18) / 0.68, 0, 1), h = 4 * v * (1 - v);
      p.y = -h * 88; p.ecrase = k < 0.18 ? 1 - s(k / 0.18 * Math.PI) * 0.16 : 1 + h * 0.06;
      p.bG = [-0.4 - h * 2, 0.3]; p.bD = [0.4 + h * 2, 0.3]; p.jG = [-0.2 - h * 0.3, -0.2 - h]; p.jD = [0.2 + h * 0.5, -0.2 - h]; break;
    }
    case 'danser': {
      const w = t * TAU * 1.05; p.x = s(w) * 9; p.y = -Math.abs(s(w)) * 9; p.rot = s(w) * 0.11; p.tete = -s(w) * 0.2;
      p.bG = [-1.5 - s(w) * 0.95, -0.7 + c(w) * 0.6]; p.bD = [1.5 - s(w) * 0.95, 0.7 + c(w) * 0.6];
      p.jG = [-0.2 - Math.max(0, s(w)) * 0.55, Math.max(0, s(w)) * -0.6]; p.jD = [0.2 + Math.max(0, -s(w)) * 0.75, Math.max(0, -s(w)) * -0.9]; break;
    }
    case 'saluer': p.bD = [2.45, 0.35 + s(t * 9) * 0.42]; p.tete = 0.07 + s(t * 4.5) * 0.04; break;
    case 'parler': p.bD = [0.75 + s(t * 3.1) * 0.35, 1.1 + s(t * 4.3) * 0.4]; p.bG = [-0.3 + s(t * 2.2) * 0.12, 0.7]; p.tete = s(t * 3.7) * 0.06; p.bouche = 0.25 + 0.75 * Math.abs(s(t * 9) * s(t * 5.3 + 1)); break;
    case 'rire': p.y = -Math.abs(s(t * 12)) * 4; p.rot = -0.07 + s(t * 6) * 0.03; p.tete = -0.12 + s(t * 12) * 0.05; p.bouche = 0.75 + s(t * 12) * 0.25; p.yeux = 0; p.bG = [0.5, 1.5]; p.bD = [0.55, 1.55]; break;
    case 'pleurer': p.rot = 0.05; p.tete = 0.2 + s(t * 6) * 0.03; p.yeux = 0; p.bD = [1.7, 1.45 + s(t * 7) * 0.12]; p.bG = [-0.05, 0.1]; p.ecrase = 0.97 + s(t * 6) * 0.012; break;
    case 'trembler': p.x = s(t * 42) * 2.4; p.tete = s(t * 37) * 0.04; p.bG = [1.4, 1.5]; p.bD = [1.5, 1.4]; p.jG = [-0.05, -0.2]; p.jD = [0.12, -0.25]; p.ecrase = 0.95; break;
    case 'voler': p.y = -96 + s(t * 2.4) * 16; p.rot = 0.42 + s(t * 1.7) * 0.05; p.bG = [2.5, 0.2]; p.bD = [2.2 + s(t * 2) * 0.1, 0.2]; p.jG = [-0.35 + s(t * 5) * 0.14, -0.3]; p.jD = [-0.15 - s(t * 5) * 0.14, -0.35]; p.tete = -0.35; break;
    case 'dormir': p.rot = -Math.PI / 2; p.x = 80; p.y = -34; p.yeux = 0; p.ecrase = 1 + s(t * 1.6) * 0.02; p.bG = [0.1, 0.1]; p.bD = [0.15, 0.2]; p.jD = [0.25, -0.5]; p.tete = 0; break;
    default: p.bG[0] += s(t * 2.4) * 0.03; p.bD[0] -= s(t * 2.4) * 0.03;
  }
  return p;
}

function membre(ctx, x, y, [a1, a2], l, ep, couleur, bout, rBout, pied) {
  const x1 = x + Math.sin(a1) * l, y1 = y + Math.cos(a1) * l, b = a1 + a2;
  const x2 = x1 + Math.sin(b) * l, y2 = y1 + Math.cos(b) * l;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x1, y1, x2, y2);
  ctx.lineWidth = ep; ctx.lineCap = 'round'; ctx.strokeStyle = couleur; ctx.stroke();
  if (pied) ovale(ctx, x2 + Math.cos(b) * 5, y2 - Math.sin(b) * 5, rBout * 1.45, rBout * 0.85, bout, -b);
  else rond(ctx, x2, y2, rBout, bout);
}

const ENCRE = '#2a1230';
/** Yeux, sourcils et bouche. o : { x, y, ecart, r, blanc, yb: hauteur de la bouche, joue } */
function visage(ctx, o, p, humeur) {
  const { x = 7, y = -2, ecart = 15, r = 5.2, blanc = 0, yb = 15, joue = null, encre = ENCRE, yeux = true } = o;
  const ouvert = p.yeux * (humeur === 'surpris' ? 1.25 : 1);
  if (yeux) for (const s of [-1, 1]) {
    const ex = x + s * ecart;
    if (ouvert < 0.15) { ctx.beginPath(); ctx.arc(ex, y + 2, r * 1.1, Math.PI * 1.12, TAU * 0.94); ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.strokeStyle = encre; ctx.stroke(); }
    else {
      const d = blanc * 0.25;
      if (blanc) ovale(ctx, ex, y, blanc, blanc * ouvert, '#ffffff');
      ovale(ctx, ex + d, y, r, r * 1.3 * Math.min(1.15, ouvert), encre);
      rond(ctx, ex + r * 0.35 + d, y - r * 0.5, r * 0.34, '#ffffff');
    }
    const h = Math.max(r * 1.3, blanc) + 6;
    if (humeur === 'fache') trait(ctx, encre, 3.6, ex - s * 8, y - h + 5, ex + s * 7, y - h - 3);
    if (humeur === 'triste') trait(ctx, encre, 3.2, ex - s * 7, y - h - 4, ex + s * 7, y - h + 2);
    if (humeur === 'surpris') trait(ctx, encre, 3, ex - 6, y - h - 5, ex + 6, y - h - 5);
    if (joue) ovale(ctx, x + s * ecart * 1.55, y + 11, 6.5, 4.2, joue);
  }
  const by = y + yb;
  ctx.lineWidth = 3.6; ctx.lineCap = 'round'; ctx.strokeStyle = encre;
  if (p.bouche > 0.12) {
    ctx.save(); ctx.beginPath(); ctx.ellipse(x, by + 1, 8.5, 2.5 + p.bouche * 8, 0, 0, TAU); ctx.fillStyle = '#6b1530'; ctx.fill(); ctx.clip(); ovale(ctx, x, by + 4 + p.bouche * 6, 7, 5, '#f2788c'); ctx.restore();
  } else if (humeur === 'surpris') ovale(ctx, x, by + 2, 4.5, 6, '#6b1530');
  else if (humeur === 'triste') { ctx.beginPath(); ctx.arc(x, by + 9, 8.5, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke(); }
  else if (humeur === 'fache') { ctx.beginPath(); ctx.arc(x, by + 11, 10, Math.PI * 1.28, Math.PI * 1.72); ctx.stroke(); }
  else if (humeur === 'neutre') trait(ctx, encre, 3.4, x - 6, by + 1, x + 6, by + 1);
  else { ctx.beginPath(); ctx.arc(x, by - 5, 9.5, Math.PI * 0.14, Math.PI * 0.86); ctx.stroke(); }
}

/** Tronc arrondi : du cou aux hanches. */
function tronc(ctx, haut, bas, couleur, y0 = -114, y1 = -46) {
  ctx.beginPath(); ctx.moveTo(-haut, y0 + 14); ctx.quadraticCurveTo(-haut, y0, 0, y0); ctx.quadraticCurveTo(haut, y0, haut, y0 + 14);
  ctx.lineTo(bas, y1 - 6); ctx.quadraticCurveTo(bas, y1 + 5, 0, y1 + 5); ctx.quadraticCurveTo(-bas, y1 + 5, -bas, y1 - 6); ctx.closePath();
  ctx.fillStyle = couleur; ctx.fill();
}
/** Forme libre : M suivi de courbes quadratiques [cx, cy, x, y] ou de droites [x, y]. */
function forme(ctx, couleur, x, y, ...segments) {
  ctx.beginPath(); ctx.moveTo(x, y);
  for (const s of segments) { if (s.length === 2) ctx.lineTo(...s); else if (s.length === 4) ctx.quadraticCurveTo(...s); else ctx.bezierCurveTo(...s); }
  ctx.closePath(); ctx.fillStyle = couleur; ctx.fill();
}
const joues = 'rgba(240,90,110,.35)';

// c1 : couleur principale, c2 : couleur secondaire. genre : accords des textes de la machine à histoires.
export const MODELES = {
  fille: {
    nom: 'Fille', genre: 'f', c1: '#ef5d74', c2: '#5b3426', peau: '#f2c19d', humain: true, voix: 380,
    arriere(ctx, o, t) { const b = Math.sin(t * 2.2) * 3; for (const s of [-1, 1]) ovale(ctx, s * 43 + b, -128, 13, 25, o.c2, s * -0.35); },
    corps(ctx, o) { tronc(ctx, 20, 21, o.c1); poly(ctx, o.c1, -21, -74, 21, -74, 36, -36, -36, -36); poly(ctx, fonce(o.c1, 0.15), -34, -43, 34, -43, 36, -36, -36, -36); rond(ctx, 5, -96, 3, '#fff'); rond(ctx, 5, -82, 3, '#fff'); },
    tete(ctx, o, p, h) {
      rond(ctx, 0, 0, 42, o.c2); ovale(ctx, 5, 5, 36, 35, o.peau);
      forme(ctx, o.c2, -34, 2, [-24, -42, 8, -39], [38, -36, 40, 2], [30, -20, 8, -20], [-20, -18, -34, 2]);
      for (const s of [-1, 1]) rond(ctx, s * 38, 6, 6, clair(o.c1, 0.2));
      visage(ctx, { joue: joues, y: 3 }, p, h);
    },
  },
  garcon: {
    nom: 'Garçon', genre: 'm', c1: '#3b8fd1', c2: '#2d2430', peau: '#a86a45', humain: true, voix: 300, pantalon: '#4a5275',
    corps(ctx, o) { tronc(ctx, 21, 19, o.c1); rect(ctx, -20, -92, 40, 9, clair(o.c1, 0.55)); arrondi(ctx, -19, -55, 38, 15, 7, '#4a5275'); },
    tete(ctx, o, p, h) {
      rond(ctx, -34, 5, 8, o.peau); ovale(ctx, 0, 2, 38, 37, o.peau);
      forme(ctx, o.c2, -39, 0, [-46, -44, -8, -44], [0, -52], [8, -43], [38, -42, 37, -12], [20, -26, 0, -22], [-26, -20, -30, 2]);
      visage(ctx, { y: 2 }, p, h);
    },
  },
  mamie: {
    nom: 'Mamie', genre: 'f', c1: '#8a6bc9', c2: '#e6e3ee', peau: '#eebf9f', humain: true, voix: 250,
    corps(ctx, o) { tronc(ctx, 20, 25, o.c1, -112); poly(ctx, o.c1, -24, -70, 24, -70, 33, -26, -33, -26); poly(ctx, '#fff6e6', -14, -84, 22, -84, 25, -36, -12, -36); for (const [x, y] of [[-7, -106], [2, -108], [11, -106]]) rond(ctx, x, y, 4, '#fff'); },
    tete(ctx, o, p, h) {
      rond(ctx, -12, -44, 18, o.c2); rond(ctx, 0, -2, 41, o.c2); ovale(ctx, 5, 6, 34, 33, o.peau); ovale(ctx, 4, -24, 34, 14, o.c2, -0.1);
      visage(ctx, { y: 4, joue: joues }, p, h);
      ctx.lineWidth = 3; ctx.strokeStyle = '#7d4d5f'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(7 + s * 15, 4, 12, 0, TAU); ctx.stroke(); }
      trait(ctx, '#7d4d5f', 3, 4, 3, 10, 3);
    },
  },
  pirate: {
    nom: 'Pirate', genre: 'm', c1: '#c23b4b', c2: '#26222f', peau: '#d99a6c', humain: true, voix: 190, pantalon: '#3d3a55',
    corps(ctx, o) { tronc(ctx, 22, 20, '#fff4e2'); for (let y = -104; y < -56; y += 14) rect(ctx, -21, y, 42, 6, '#5a7fb5'); poly(ctx, o.c1, -23, -110, -8, -112, -10, -44, -24, -44); poly(ctx, o.c1, 23, -110, 13, -112, 14, -44, 24, -44); arrondi(ctx, -22, -58, 44, 10, 4, '#4b2f22'); arrondi(ctx, -3, -60, 14, 14, 3, '#ffcf4a'); },
    tete(ctx, o, p, h) {
      rond(ctx, -35, 7, 7, o.peau); ovale(ctx, 0, 3, 37, 36, o.peau);
      forme(ctx, o.c2, -24, 14, [4, 22, 36, 12], [32, 46, 6, 46], [-22, 42, -24, 14]);
      visage(ctx, { y: 0, yb: 19 }, { ...p, bouche: Math.max(p.bouche, 0.14) }, h);
      rond(ctx, -8, 0, 10, '#1d1522'); trait(ctx, '#1d1522', 4, -36, -10, 30, -14);
      forme(ctx, o.c2, -56, -16, [-34, -62, 0, -58], [36, -62, 58, -16], [0, -34, -56, -16]);
      trait(ctx, '#ffcf4a', 4, -54, -17, -26, -24, 0, -26, 28, -24, 56, -17);
      rond(ctx, 2, -44, 8, '#fff'); rond(ctx, -1, -45, 2, o.c2); rond(ctx, 5, -45, 2, o.c2);
    },
  },
  sorciere: {
    nom: 'Sorcière', genre: 'f', c1: '#6a3fa0', c2: '#ff8a3d', peau: '#bfe08f', humain: true, voix: 420,
    arriere(ctx, o, t) { forme(ctx, o.c2, -26, -160, [-62, -120, -46 + Math.sin(t * 2) * 4, -92], [36, -96], [30, -160]); },
    corps(ctx, o) { tronc(ctx, 19, 20, o.c1); poly(ctx, o.c1, -19, -80, 19, -80, 38, -20, -38, -20); arrondi(ctx, -21, -80, 42, 9, 4, '#2d2140'); arrondi(ctx, -2, -82, 13, 13, 3, '#ffd84d'); },
    tete(ctx, o, p, h) {
      ovale(ctx, -2, 0, 40, 38, o.c2); ovale(ctx, 6, 5, 34, 33, o.peau); visage(ctx, { y: 4, joue: 'rgba(230,90,90,.3)' }, p, h);
      const n = fonce(o.c1, 0.35); forme(ctx, n, -62, -14, [0, -40, 64, -14], [0, -2, -62, -14]); forme(ctx, n, -34, -20, [-20, -70, -34, -104], [16, -92, 36, -20], [0, -30, -34, -20]);
      forme(ctx, o.c2, -33, -24, [-29, -38], [2, -46, 31, -36], [35, -22], [0, -32, -33, -24]);
    },
  },
  robot: {
    nom: 'Robot', genre: 'm', c1: '#58b7c9', c2: '#ffb13d', voix: 330, onde: 'square', membres: '#8b98ad', bout: 'c1',
    corps(ctx, o, p, t) { arrondi(ctx, -27, -114, 54, 66, 12, o.c1); arrondi(ctx, -16, -102, 36, 26, 6, '#24345c'); const k = t * 6; trait(ctx, '#7dffb2', 3, -10, -89, -4, -89, 0, -94 + Math.sin(k) * 4, 5, -85 + Math.sin(k + 1) * 4, 9, -89, 14, -89); for (let i = 0; i < 3; i++) rond(ctx, -10 + i * 12, -64, 4, Math.sin(t * 4 + i * 2) > 0 ? o.c2 : fonce(o.c1, 0.3)); },
    tete(ctx, o, p, h, t) { trait(ctx, '#8b98ad', 5, 0, -34, 0, -54); rond(ctx, 0, -58, 8, Math.sin(t * 5) > 0 ? o.c2 : clair(o.c2, 0.5)); arrondi(ctx, -49, -12, 12, 26, 5, o.c2); arrondi(ctx, 37, -12, 12, 26, 5, o.c2); arrondi(ctx, -41, -36, 82, 70, 20, o.c1); arrondi(ctx, -29, -26, 66, 50, 14, '#22305a'); visage(ctx, { x: 5, y: -4, encre: '#8ffcff', r: 6, yb: 16 }, p, h); },
  },
  chat: {
    nom: 'Chat', genre: 'm', c1: '#f29a4a', c2: '#fff1dc', voix: 460, membres: 'c1', bout: 'c2',
    arriere(ctx, o, t) { const b = Math.sin(t * 2.4); ctx.beginPath(); ctx.moveTo(-12, -54); ctx.bezierCurveTo(-64, -40, -48 + b * 12, -96, -74 + b * 14, -116); ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.strokeStyle = o.c1; ctx.stroke(); },
    corps(ctx, o) { tronc(ctx, 21, 23, o.c1); ovale(ctx, 6, -74, 14, 25, o.c2); },
    tete(ctx, o, p, h) {
      for (const s of [-1, 1]) { poly(ctx, o.c1, s * 40, -8, s * 36, -56, s * 6, -34); poly(ctx, '#f7a3a8', s * 33, -18, s * 31, -44, s * 14, -32); }
      ovale(ctx, 0, 0, 43, 37, o.c1); for (const d of [-9, 0, 9]) trait(ctx, fonce(o.c1, 0.22), 4.5, d + 4, -33 + Math.abs(d) * 0.2, d * 0.7 + 4, -23);
      ovale(ctx, 9, 13, 21, 15, o.c2); visage(ctx, { y: -4, yb: 18 }, p, h); poly(ctx, '#e0607f', 3, 6, 13, 6, 8, 12);
      for (const s of [-1, 1]) { trait(ctx, '#fff', 2, 8 + s * 22, 10, 8 + s * 44, 6); trait(ctx, '#fff', 2, 8 + s * 22, 15, 8 + s * 44, 17); }
    },
  },
  ours: {
    nom: 'Ours', genre: 'm', c1: '#9b6845', c2: '#f0d2a8', voix: 210, membres: 'c1', bout: 'c1', ep: 19,
    corps(ctx, o) { tronc(ctx, 27, 31, o.c1); ovale(ctx, 5, -74, 20, 27, o.c2); },
    tete(ctx, o, p, h) { for (const s of [-1, 1]) { rond(ctx, s * 33, -29, 15, o.c1); rond(ctx, s * 33, -28, 8, o.c2); } ovale(ctx, 0, 0, 43, 39, o.c1); ovale(ctx, 9, 13, 20, 16, o.c2); visage(ctx, { y: -6, yb: 21, joue: 'rgba(240,120,110,.3)' }, p, h); ovale(ctx, 9, 5, 7.5, 5, ENCRE); },
  },
  monstre: {
    nom: 'Monstre', genre: 'm', c1: '#4fbf8b', c2: '#ffd84d', voix: 160, membres: 'c1', bout: 'c1', ep: 17, epaule: -86,
    corps(ctx, o) { ovale(ctx, 0, -82, 45, 45, o.c1); ovale(ctx, 6, -68, 26, 25, clair(o.c1, 0.4)); for (const [x, y] of [[-32, -88], [-36, -72], [35, -92]]) rond(ctx, x, y, 5, fonce(o.c1, 0.2)); },
    tete(ctx, o, p, h) {
      for (const s of [-1, 1]) forme(ctx, o.c2, s * 14, -28, [s * 40, -38, s * 34, -66], [s * 52, -34, s * 34, -14]);
      ovale(ctx, 0, 6, 44, 38, o.c1);
      const y = -6;
      if (p.yeux > 0.15) { rond(ctx, 6, y, 19, '#fff'); rond(ctx, 11, y, 9, ENCRE); rond(ctx, 14, y - 4, 3, '#fff'); }
      else { ctx.beginPath(); ctx.arc(6, y, 14, 0.15, Math.PI - 0.15); ctx.lineWidth = 4; ctx.strokeStyle = ENCRE; ctx.stroke(); }
      if (h === 'fache') trait(ctx, ENCRE, 5, -14, y - 20, 28, y - 11);
      if (h === 'triste') trait(ctx, ENCRE, 4, -14, y - 20, 10, y - 28);
      if (h === 'triste' && p.bouche < 0.12) { ctx.beginPath(); ctx.arc(6, 38, 14, Math.PI * 1.2, Math.PI * 1.8); ctx.lineWidth = 4; ctx.strokeStyle = ENCRE; ctx.stroke(); }
      else { const b = Math.max(p.bouche, h === 'surpris' ? 0.6 : 0.12); forme(ctx, '#6b1530', -13, 20, [6, 26 + b * 26, 26, 20]); poly(ctx, '#fff', -7, 20.5, 2, 21, -2, 27); poly(ctx, '#fff', 11, 21, 20, 20.5, 16, 27); }
    },
  },
  alien: {
    nom: 'Extraterrestre', genre: 'm', c1: '#7b61d9', c2: '#8ce05f', voix: 540, onde: 'sine', membres: 'c2', bout: 'c2', ep: 10,
    corps(ctx, o) { tronc(ctx, 17, 21, o.c1); rond(ctx, 5, -88, 9, '#ffd84d'); poly(ctx, '#fff', 5, -94, 9, -85, 1, -85); },
    tete(ctx, o, p, h, t) {
      for (const s of [-1, 1]) { const b = Math.sin(t * 3 + s) * 4; trait(ctx, o.c2, 5, s * 14, -30, s * 24 + b, -58); rond(ctx, s * 24 + b, -61, 8, clair(o.c2, 0.45)); }
      forme(ctx, o.c2, 0, 38, [-30, 34, -56, -4, -40, -26], [-24, -46, 24, -46, 40, -26], [56, -4, 30, 34, 0, 38]);
      if (p.yeux > 0.15) { ovale(ctx, -13, -4, 11, 16, ENCRE, 0.45); ovale(ctx, 25, -4, 11, 16, ENCRE, -0.45); rond(ctx, -10, -10, 4, '#fff'); rond(ctx, 26, -10, 4, '#fff'); }
      else { trait(ctx, ENCRE, 4, -22, -4, -5, 0); trait(ctx, ENCRE, 4, 34, -4, 17, 0); }
      if (h === 'fache') { trait(ctx, ENCRE, 4, -26, -26, -4, -17); trait(ctx, ENCRE, 4, 38, -26, 16, -17); }
      visage(ctx, { x: 6, y: -4, yb: 25, yeux: false }, p, h);
    },
  },
  dragon: {
    nom: 'Dragon', genre: 'm', c1: '#e2574c', c2: '#ffcf5c', voix: 230, membres: 'c1', bout: 'c1', ep: 17,
    arriere(ctx, o, t) {
      const f = Math.sin(t * 4) * 12;
      for (const s of [-1, 1]) forme(ctx, fonce(o.c2, s < 0 ? 0.18 : 0.06), s * 10, -100, [s * 50, -166 - f, s * 88, -140 - f], [s * 74, -122, s * 78, -100 - f * 0.5], [s * 56, -106, s * 50, -84], [s * 34, -92, s * 14, -72]);
      forme(ctx, o.c1, -8, -62, [-54, -38, -72 + f * 0.4, -14], [-46, -8, 4, -44]); poly(ctx, o.c2, -64 + f * 0.4, -20, -92 + f * 0.4, -22, -74 + f * 0.4, 2);
    },
    corps(ctx, o) { tronc(ctx, 23, 28, o.c1); ovale(ctx, 6, -73, 16, 27, o.c2); for (let i = 0; i < 4; i++) trait(ctx, fonce(o.c2, 0.14), 2.5, -7, -90 + i * 11, 19, -90 + i * 11); },
    tete(ctx, o, p, h) {
      for (const s of [-1, 1]) forme(ctx, o.c2, s * 10, -28, [s * 26, -44, s * 26, -62], [s * 42, -40, s * 32, -20]);
      ovale(ctx, 0, -4, 39, 34, o.c1); ovale(ctx, 13, 14, 32, 20, clair(o.c1, 0.16)); rond(ctx, 24, 7, 3.4, fonce(o.c1, 0.45)); rond(ctx, 9, 7, 3.4, fonce(o.c1, 0.45));
      visage(ctx, { y: -11, blanc: 10, r: 5, yb: 29, x: 9, ecart: 15 }, p, h);
    },
  },
  fantome: {
    nom: 'Fantôme', genre: 'm', c1: '#f3f0ff', c2: '#b9a8f0', voix: 500, onde: 'sine', sansJambes: true, membres: 'c1', bout: 'c1', ep: 16,
    corps(ctx, o, p, t) {
      ctx.beginPath(); ctx.moveTo(-41, -150); ctx.lineTo(-40, -30);
      for (let i = 0; i <= 8; i++) ctx.lineTo(-40 + i * 10, -14 + (i % 2 ? -14 : 0) + Math.sin(t * 4 + i) * 4);
      ctx.lineTo(41, -150); ctx.closePath(); ctx.fillStyle = o.c1; ctx.fill(); rect(ctx, -40, -56, 81, 11, o.c2);
    },
    tete(ctx, o, p, h) { rond(ctx, 0, 0, 41, o.c1); visage(ctx, { y: 0, r: 6.5, joue: 'rgba(240,130,170,.4)', yb: 18 }, p, h); },
  },
};
export const modeleDe = (perso) => (Object.hasOwn(MODELES, perso.modele) ? MODELES[perso.modele] : MODELES.fille);

/** Dessine un personnage, pieds en (x, y). e = échelle ; parle = 0..1 ouvre la bouche. */
export function dessinerPerso(ctx, x, y, e, perso, { t = 0, action = 'repos', humeur = 'content', miroir = false, parle = null } = {}) {
  const m = modeleDe(perso);
  const o = { c1: perso.c1 ?? m.c1, c2: perso.c2 ?? m.c2, peau: perso.peau ?? m.peau };
  const p = pose(parle !== null && action === 'repos' ? 'parler' : action, t);
  if (parle !== null) p.bouche = parle;
  if (action === 'pleurer' && humeur !== 'fache') humeur = 'triste';
  if (action === 'rire') humeur = 'content';
  if (m.sansJambes) p.y += -12 + Math.sin(t * 2.2) * 7;
  const col = (k) => (k === 'c1' ? o.c1 : k === 'c2' ? o.c2 : k);
  const manche = m.humain ? o.c1 : col(m.membres), main = m.humain ? o.peau : col(m.bout);
  const jambe = m.humain ? (m.pantalon ?? o.peau) : col(m.membres), pied = m.humain ? '#4a2c3a' : fonce(col(m.bout), 0.12);
  const ep = m.ep ?? 13, h = m.epaule ?? -103, couche = action === 'dormir';
  ctx.save();
  ctx.translate(x, y); ctx.scale(miroir ? -e : e, e);
  const haut = borne(-p.y / 100, 0, 1);
  ovale(ctx, couche ? 0 : p.x, 3, (couche ? 92 : 40) * (1 - (couche ? 0 : haut * 0.35)), 8, `rgba(22,10,36,${0.22 * (1 - haut * 0.5)})`);
  ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(2 - p.ecrase, p.ecrase);
  m.arriere?.(ctx, o, t);
  membre(ctx, -17, h, p.bG, 23, ep, fonce(manche, 0.14), fonce(main, 0.1), ep * 0.66);
  if (!m.sansJambes) {
    membre(ctx, -11, -52, p.jG, 23, ep + 1, fonce(jambe, 0.14), fonce(pied, 0.15), 8.5, true);
    membre(ctx, 11, -52, p.jD, 23, ep + 1, jambe, pied, 8.5, true);
  }
  m.corps(ctx, o, p, t);
  ctx.save(); ctx.translate(0, -148); ctx.rotate(p.tete); m.tete(ctx, o, p, humeur, t);
  if (action === 'pleurer') for (let i = 0; i < 4; i++) { const k = (t * 1.1 + i / 4) % 1, d = i % 2; ovale(ctx, d ? 26 + k * 14 : -10 - k * 14, 8 + k * 56, 4, 6.5, `rgba(108,199,242,${1 - k})`); }
  ctx.restore();
  membre(ctx, 18, h, p.bD, 23, ep, manche, main, ep * 0.66);
  ctx.restore();
  if (couche) {
    ctx.save(); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#4b3b8f'; ctx.lineJoin = 'round'; ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.35 + i / 3) % 1, zx = x + (miroir ? 1 : -1) * (70 + Math.sin(k * 6) * 10) * e, zy = y - (70 + k * 80) * e;
      ctx.globalAlpha = Math.sin(k * Math.PI); ctx.font = `800 ${(16 + k * 22) * e}px sans-serif`; ctx.lineWidth = 5 * e;
      ctx.strokeText('Z', zx, zy); ctx.fillText('Z', zx, zy);
    }
    ctx.restore();
  }
}

/** Taille approximative (repère du personnage) pour la sélection et les bulles. */
export const HAUTEUR_PERSO = 205;
export const LARGEUR_PERSO = 104;
