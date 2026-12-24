// Petits outils de dessin et de calcul partagés par tout le studio.

export const TAU = Math.PI * 2;
export const POLICE = 'ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", system-ui, "Segoe UI", Roboto, sans-serif';

export const borne = (v, min, max) => Math.min(max, Math.max(min, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const lisse = (k) => { const x = borne(k, 0, 1); return x * x * (3 - 2 * x); };
/** Arrive en dépassant un peu la cible (effet élastique). */
export const ressort = (k) => { const x = borne(k, 0, 1) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; };

/** Générateur pseudo-aléatoire : la même graine donne toujours le même dessin. */
export function alea(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function hachage(texte) {
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619);
  return h >>> 0;
}

const memoMelange = new Map();
/** Mélange deux couleurs #rrggbb (k = 0 : a, k = 1 : b). */
export function melange(a, b, k) {
  const cle = a + b + k;
  let r = memoMelange.get(cle);
  if (r) return r;
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const canal = (d) => Math.round(lerp((x >> d) & 255, (y >> d) & 255, k));
  r = '#' + ((1 << 24) | (canal(16) << 16) | (canal(8) << 8) | canal(0)).toString(16).slice(1);
  if (memoMelange.size > 4000) memoMelange.clear();
  memoMelange.set(cle, r);
  return r;
}
export const fonce = (c, k = 0.2) => melange(c, '#1a1030', k);
export const clair = (c, k = 0.3) => melange(c, '#ffffff', k);
/** Texte sombre ou clair selon la couleur de fond. */
export function contraste(c) {
  const v = parseInt(c.slice(1), 16);
  return (((v >> 16) & 255) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11) > 150 ? '#2a1230' : '#ffffff';
}

export function rond(ctx, x, y, r, couleur) {
  ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU);
  ctx.fillStyle = couleur; ctx.fill();
}
export function ovale(ctx, x, y, rx, ry, couleur, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
  ctx.fillStyle = couleur; ctx.fill();
}
export function rect(ctx, x, y, l, h, couleur) { ctx.fillStyle = couleur; ctx.fillRect(x, y, l, h); }
export function cheminArrondi(ctx, x, y, l, h, r) {
  const q = Math.min(r, l / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.arcTo(x + l, y, x + l, y + h, q);
  ctx.arcTo(x + l, y + h, x, y + h, q);
  ctx.arcTo(x, y + h, x, y, q);
  ctx.arcTo(x, y, x + l, y, q);
  ctx.closePath();
}
export function arrondi(ctx, x, y, l, h, r, couleur) {
  cheminArrondi(ctx, x, y, l, h, r); ctx.fillStyle = couleur; ctx.fill();
}
/** Polygone rempli : liste plate x0, y0, x1, y1… */
export function poly(ctx, couleur, ...p) {
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.closePath(); ctx.fillStyle = couleur; ctx.fill();
}
export function trait(ctx, couleur, epaisseur, ...p) {
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.lineWidth = epaisseur; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = couleur; ctx.stroke();
}
export function degrade(ctx, y0, y1, ...couleurs) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  couleurs.forEach((c, i) => g.addColorStop(i / (couleurs.length - 1), c));
  return g;
}

const segmenteur = typeof Intl !== 'undefined' && Intl.Segmenter
  ? new Intl.Segmenter('fr', { granularity: 'grapheme' }) : null;
/** Découpe en caractères visibles (un emoji composé reste entier). */
export function caracteres(texte) {
  return segmenteur ? Array.from(segmenteur.segment(texte), (s) => s.segment) : Array.from(texte);
}

/** Espaces insécables à la française : pas de « ! » ni de « » » seuls en début de ligne. */
export const typo = (s) => s.replace(/ ([!?:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');

/** Découpe un texte en lignes qui tiennent dans la largeur (coupe aussi les mots trop longs). */
export function lignes(ctx, texte, largeur) {
  const sortie = [];
  for (const paragraphe of typo(texte).split('\n')) {
    let ligne = '';
    for (let mot of paragraphe.split(' ')) {
      const essai = ligne ? ligne + ' ' + mot : mot;
      if (ctx.measureText(essai).width <= largeur) { ligne = essai; continue; }
      if (ligne) { sortie.push(ligne); ligne = ''; }
      while (ctx.measureText(mot).width > largeur) {
        const c = caracteres(mot);
        if (c.length < 2) break;
        let n = 1;
        while (n < c.length && ctx.measureText(c.slice(0, n + 1).join('')).width <= largeur) n++;
        sortie.push(c.slice(0, n).join(''));
        mot = c.slice(n).join('');
      }
      ligne = mot;
    }
    sortie.push(ligne);
  }
  return sortie;
}

/** Plus grande taille de police pour que le texte tienne dans la boîte. Laisse ctx.font réglé. */
export function ajuster(ctx, texte, largeur, hauteur, tailleMax, graisse = 800) {
  let taille = tailleMax, l;
  for (;;) {
    ctx.font = `${graisse} ${taille}px ${POLICE}`;
    l = lignes(ctx, texte, largeur);
    // un mot coupé en deux est laid : on préfère réduire
    const coupe = texte.split(/\s+/).some((m) => ctx.measureText(m).width > largeur);
    if ((l.length * taille * 1.15 <= hauteur && !(coupe && taille > tailleMax * 0.45)) || taille <= 14) break;
    taille = Math.max(14, taille * 0.92);
  }
  return { lignes: l, taille, interligne: taille * 1.15 };
}
