// Dessine n'importe quel instant d'une séance sur un canvas (aperçu, lecture et export utilisent ce même code).
import { TAU, POLICE, borne, lerp, lisse, ressort, alea, hachage, fonce, clair, contraste, rond, rect, arrondi, cheminArrondi, poly, caracteres, lignes, ajuster, degrade } from './dessin.js';
import { dessinerDecor } from './decors.js';
import { dessinerPerso, HAUTEUR_PERSO, LARGEUR_PERSO } from './persos.js';
import { DUREE_TRANSITION, dureeEntree, segmentA } from './seance.js';

const ENCRE = '#2a1230';
const ECHELLE = 1.62; // personnage de taille 1 : environ 330 unités de haut
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

function dessinerImage(ctx, image, L, H, zoom = 1) {
  const e = Math.max(L / image.naturalWidth, H / image.naturalHeight) * zoom;
  const l = image.naturalWidth * e, h = image.naturalHeight * e;
  ctx.drawImage(image, (L - l) / 2, (H - h) / 2, l, h);
}

function fondScene(ctx, L, H, scene, t, env) {
  const image = scene.fond ? env.images.get(scene.fond) : null;
  if (image) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L, H); ctx.clip(); dessinerImage(ctx, image, L, H, 1.03 + 0.02 * Math.sin(t * 0.35)); ctx.restore(); }
  else dessinerDecor(ctx, L, H, t, scene.decor, scene.heure, { couleur: scene.couleur });
}

function bulle(ctx, L, H, texte, cx, queueY, k, { largeurMax, plein = true, taille = 34, queue = true } = {}) {
  if (!texte.trim() || k <= 0) return null;
  ctx.save();
  ctx.font = `700 ${taille}px ${POLICE}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  let ls = lignes(ctx, texte, largeurMax);
  while (ls.length > 6 && taille > 20) { taille *= 0.9; ctx.font = `700 ${taille}px ${POLICE}`; ls = lignes(ctx, texte, largeurMax); }
  const il = taille * 1.2, l = Math.max(90, ...ls.map((x) => ctx.measureText(x).width)) + 52, h = ls.length * il + 34;
  const x = borne(cx - l / 2, 14, Math.max(14, L - l - 14));
  const y = borne(queueY - 26 - h, 12, H - h - 12);
  const px = borne(cx, x + 34, x + l - 34);
  ctx.translate(px, y + h); ctx.scale(k, k); ctx.translate(-px, -y - h);
  ctx.save(); ctx.translate(0, 6); cheminArrondi(ctx, x, y, l, h, 28); ctx.fillStyle = 'rgba(42,18,48,.22)'; ctx.fill(); ctx.restore();
  arrondi(ctx, x, y, l, h, 28, '#ffffff');
  if (queue) poly(ctx, '#ffffff', px - 17, y + h - 3, px + 17, y + h - 3, borne(cx, 10, L - 10), y + h + 24);
  ctx.fillStyle = ENCRE;
  if (plein) ls.forEach((x1, i) => ctx.fillText(x1, x + l / 2, y + 17 + il * (i + 0.5)));
  ctx.restore();
  return { x, y, l, h };
}

function texteAnime(ctx, L, H, e, t, d, edition) {
  if (!e.texte.trim()) return null;
  const sortie = edition ? 1 : borne((d - t) / 0.3, 0, 1);
  const n = caracteres(e.texte).length;
  const entree = edition || e.effet === 'aucun' ? 1 : e.effet === 'machine' ? 1 : borne((t - 0.15) / 0.55, 0, 1);
  let visible = e.texte;
  if (!edition && e.effet === 'machine') visible = caracteres(e.texte).slice(0, Math.floor(Math.max(0, t - 0.2) * Math.max(16, n / Math.max(1, d * 0.55)))).join('');
  const cx = e.x * L, cy = e.y * H;
  if (e.style === 'bulle') {
    const k = (e.effet === 'aucun' ? 1 : ressort(entree)) * sortie;
    return bulle(ctx, L, H, e.effet === 'machine' ? visible || ' ' : e.texte, cx, cy + 40, k, { largeurMax: L * 0.6, taille: 38 * e.taille });
  }
  const legende = e.style === 'legende';
  const taille = (legende ? 36 : 84) * e.taille;
  ctx.save();
  ctx.font = `${legende ? 700 : 900} ${taille}px ${POLICE}`; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const marge = legende ? 48 : 0, ls = lignes(ctx, e.texte, L * 0.92 - marge), il = taille * 1.18;
  const largeurs = ls.map((x) => ctx.measureText(x).width), l = Math.max(...largeurs), h = ls.length * il;
  const x = borne(cx, Math.min(L / 2, l / 2 + marge / 2 + 8), Math.max(L / 2, L - l / 2 - marge / 2 - 8)), y = borne(cy, h / 2 + 10, H - h / 2 - 10);
  ctx.globalAlpha = sortie * (e.effet === 'fondu' || e.effet === 'glisse' ? lisse(entree) : 1);
  let dx = 0; if (e.effet === 'glisse') dx = (1 - lisse(entree)) * -L * 0.35;
  ctx.translate(x + dx, y);
  if (e.effet === 'pop') { const k = ressort(entree); ctx.scale(k, k); }
  if (legende) { ctx.save(); arrondi(ctx, -l / 2 - 26, -h / 2 - 12, l + 52, h + 24, 18, e.couleur === '#ffffff' ? 'rgba(42,18,48,.82)' : e.couleur); ctx.restore(); }
  const encre = legende && e.couleur !== '#ffffff' ? contraste(e.couleur) : e.couleur;
  const contour = contraste(e.couleur) === '#ffffff' ? '#ffffff' : ENCRE;
  let reste = caracteres(visible).length;
  ls.forEach((ligne, i) => {
    const yl = -h / 2 + il * (i + 0.5), carac = caracteres(ligne);
    const montre = e.effet === 'machine' && !edition ? carac.slice(0, Math.max(0, reste)).join('') : ligne;
    reste -= carac.length + 1;
    const ecrire = (txt, x0, y0) => {
      if (!legende) { ctx.lineWidth = taille * 0.19; ctx.strokeStyle = contour; ctx.strokeText(txt, x0, y0); }
      ctx.fillStyle = encre; ctx.fillText(txt, x0, y0);
    };
    ctx.textAlign = 'left';
    if (e.effet === 'vague' && !edition) {
      // deux passes : tous les contours d'abord, sinon ils mordent sur la lettre d'avant
      const positions = carac.map((c, j) => [c, -largeurs[i] / 2 + ctx.measureText(carac.slice(0, j).join('')).width, yl + Math.sin(t * 5 - j * 0.45) * taille * 0.13 + (1 - ressort(borne((t - 0.1 - j * 0.03) / 0.4, 0, 1))) * 60]);
      if (!legende) { ctx.lineWidth = taille * 0.19; ctx.strokeStyle = contour; for (const p of positions) ctx.strokeText(...p); }
      ctx.fillStyle = encre; for (const p of positions) ctx.fillText(...p);
    } else ecrire(montre, -largeurs[i] / 2, yl);
  });
  ctx.restore();
  return { x: x - l / 2 - 12, y: y - h / 2 - 8, l: l + 24, h: h + 16 };
}

function objet(ctx, L, H, e, t, env, edition) {
  const image = e.type === 'photo' ? env.images.get(e.image) : null;
  if (e.type === 'photo' && !image) return null;
  let l, h, dessin;
  if (image) {
    const k = 260 * e.taille / Math.max(image.naturalWidth, image.naturalHeight), b = 14 * e.taille;
    l = image.naturalWidth * k + b * 2; h = image.naturalHeight * k + b * 2;
    dessin = () => { arrondi(ctx, -l / 2 + 5, -h / 2 + 8, l, h, 10, 'rgba(42,18,48,.25)'); arrondi(ctx, -l / 2, -h / 2, l, h, 10, '#ffffff'); ctx.drawImage(image, -l / 2 + b, -h / 2 + b, l - b * 2, h - b * 2); };
  } else {
    const s = 120 * e.taille; l = h = s * 1.15;
    dessin = () => { ctx.font = `${s}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ENCRE; ctx.fillText(e.emoji, 0, s * 0.06); };
  }
  const X = e.x * L, Y = e.y * H, boite = { x: X - l / 2, y: Y - h / 2, l, h };
  if (e.effet === 'pluie') {
    const a = alea(hachage(e.id));
    for (let i = 0; i < 14; i++) {
      const v = 90 + a() * 130, y = ((a() * (H + 200) + t * v) % (H + 200)) - 100, k = 0.35 + a() * 0.4;
      ctx.save(); ctx.translate(a() * L + Math.sin(t * 1.4 + i) * 24, y); ctx.rotate(Math.sin(t * 1.7 + i * 2) * 0.5); ctx.scale(k, k); dessin(); ctx.restore();
    }
    if (!edition) return null;
    ctx.save(); ctx.globalAlpha = 0.9; ctx.translate(X, Y); dessin(); ctx.restore();
    return boite;
  }
  const k = edition ? 1 : ressort(borne((t - 0.1) / 0.45, 0, 1)), s = Math.sin;
  ctx.save(); ctx.translate(X, Y); ctx.scale(k, k);
  if (e.effet === 'flotte') { ctx.translate(0, s(t * 2) * 12); ctx.rotate(s(t * 1.3) * 0.07); }
  if (e.effet === 'rebondit') { const b = Math.abs(s(t * 3.6)); ctx.translate(0, -b * 70); if (b < 0.18) { ctx.translate(0, h * 0.04); ctx.scale(1.07, 0.92); } }
  if (e.effet === 'tourne') ctx.rotate(t * 2);
  if (e.effet === 'pulse') { const b = 1 + 0.13 * Math.max(0, s(t * 6)); ctx.scale(b, b); }
  dessin(); ctx.restore();
  return boite;
}

/**
 * Dessine une scène. edition : tout le monde à sa place finale, pour pouvoir attraper les éléments.
 * Renvoie les boîtes des éléments (pour la sélection au doigt ou à la souris).
 */
export function dessinerScene(ctx, L, H, scene, t, env, { edition = false, selection = null, parole = null } = {}) {
  const d = scene.duree, boites = [], bulles = [];
  fondScene(ctx, L, H, scene, t, env);
  const actives = parole ?? [];
  const montree = edition ? (scene.elements.find((e) => e.id === selection && e.replique?.trim()) ?? scene.elements.find((e) => e.type === 'perso' && e.replique.trim())) : null;
  for (const e of scene.elements) {
    if (e.type === 'texte') continue;
    if (e.type !== 'perso') { const b = objet(ctx, L, H, e, t, env, edition); if (b) boites.push({ id: e.id, ...b }); continue; }
    const role = env.projet.distribution.find((r) => r.id === e.role);
    if (!role) continue;
    const k = ECHELLE * e.taille, sens = e.miroir ? -1 : 1, bord = LARGEUR_PERSO * k * 0.7;
    let x = e.x * L, action = e.action, miroir = e.miroir;
    if (!edition && e.trajet !== 'aucun') {
      const pas = ['courir', 'voler', 'sauter', 'danser'].includes(action) ? action : 'marcher';
      const avant = sens > 0 ? -bord : L + bord, apres = sens > 0 ? L + bord : -bord;
      if (e.trajet === 'entre') { const f = dureeEntree(d); if (t < f) { x = lerp(avant, x, 1 - (1 - t / f) ** 1.5); action = pas; } else if (action === 'marcher' || action === 'courir') action = 'repos'; }
      else if (e.trajet === 'sort') { const f = Math.min(1.7, d * 0.4); if (t > d - f) { x = lerp(x, apres, ((t - d + f) / f) ** 1.5); action = pas; } else if (action === 'marcher' || action === 'courir') action = 'repos'; }
      else { x += (t / d - 0.5) * (L + bord * 2) * 1.05 * sens; action = pas; }
    }
    const r = actives.find((a) => a.id === e.id && t >= a.debut && t < a.fin);
    const parle = r && t < r.fin - 0.25 ? 0.2 + 0.8 * Math.abs(Math.sin(t * 13) * Math.sin(t * 5.1 + 1)) : null;
    dessinerPerso(ctx, x, e.y * H, k, role, { t: t + (hachage(e.id) % 50) / 10, action, humeur: e.humeur, miroir, parle });
    const haut = action === 'dormir' ? 100 : HAUTEUR_PERSO + (action === 'voler' ? 60 : action === 'sauter' ? 40 : 0);
    boites.push({ id: e.id, x: e.x * L - LARGEUR_PERSO * k / 2, y: e.y * H - HAUTEUR_PERSO * k, l: LARGEUR_PERSO * k, h: HAUTEUR_PERSO * k });
    if (r) bulles.push([r.texte, x, e.y * H - haut * k, Math.min(ressort((t - r.debut) / 0.3), lisse((r.fin - t) / 0.15))]);
    else if (montree === e) bulles.push([e.replique, x, e.y * H - haut * k, 1]);
  }
  for (const e of scene.elements) if (e.type === 'texte') { const b = texteAnime(ctx, L, H, e, t, d, edition); if (b) boites.push({ id: e.id, ...b }); }
  for (const b of bulles) bulle(ctx, L, H, ...b, { largeurMax: L > H ? L * 0.42 : L * 0.72 });
  return boites;
}

// --- Cartons automatiques --------------------------------------------------------------------
function titreGeant(ctx, L, txt, y, hauteur, max, t, couleur, contour) {
  const a = ajuster(ctx, txt, L * 0.84, hauteur, max, 900);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  a.lignes.forEach((l, i) => {
    const k = ressort(borne((t - i * 0.14) / 0.5, 0, 1)); if (k <= 0) return;
    ctx.save(); ctx.translate(L / 2, y + (i - (a.lignes.length - 1) / 2) * a.interligne); ctx.scale(k, k);
    ctx.lineWidth = a.taille * 0.2; ctx.strokeStyle = contour; ctx.strokeText(l, 0, a.taille * 0.05); ctx.fillStyle = couleur; ctx.fillText(l, 0, 0); ctx.restore();
  });
  return a.lignes.length * a.interligne;
}
function ligneTexte(ctx, L, txt, x, y, taille, couleur, alpha = 1, largeur = 0.86) {
  if (!txt || alpha <= 0) return;
  const a = ajuster(ctx, txt, L * largeur, taille * 2.5, taille, 700);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = couleur;
  a.lignes.forEach((l, i) => ctx.fillText(l, x, y + i * a.interligne)); ctx.restore();
}
function rideau(ctx, L, H, ouverture) { // 0 = fermé, 1 = ouvert
  const n = 7, l = L / 2 * (1 - ouverture);
  for (const s of [0, 1]) for (let i = 0; i < n; i++) { const x = s ? L - (i + 1) * l / n : i * l / n; rect(ctx, x, 0, l / n + 1, H, i % 2 ? '#b0183f' : '#8f1234'); }
}

function carton(ctx, L, H, seg, t, env, seance) {
  const { projet } = env, { episode } = seance, premiere = episode.scenes[0], d = seg.duree;
  if (seg.carton === 'titre') {
    fondScene(ctx, L, H, premiere, t, env); rect(ctx, 0, 0, L, H, 'rgba(42,18,48,.5)');
    const h = titreGeant(ctx, L, projet.titre, H * 0.46, H * 0.42, 130, t - 0.7, '#ffd24a', ENCRE);
    if (projet.auteur) ligneTexte(ctx, L, `Un film de ${projet.auteur}`, L / 2, H * 0.46 + h / 2 + 52, 36, '#ffffff', lisse((t - 1.5) / 0.6));
    if (t < 0.9) rideau(ctx, L, H, lisse(t / 0.9));
  } else if (seg.carton === 'generique') {
    const a = alea(hachage(projet.id)), tons = ['#ef5d74', '#ffb13d', '#2fa39a', '#7c61d9', '#3b8fd1'], base = Math.floor(a() * 5);
    rect(ctx, 0, 0, L, H, tons[base]);
    ctx.save(); ctx.translate(L / 2, H * 0.62); ctx.rotate(t * 0.16);
    for (let i = 0; i < 14; i++) { ctx.rotate(TAU / 14); poly(ctx, clair(tons[base], 0.22), 0, 0, -L * 0.24, -L * 1.4, L * 0.05, -L * 1.4); } ctx.restore();
    const troupe = projet.distribution.filter((r) => episode.scenes.some((s) => s.elements.some((e) => e.role === r.id))).slice(0, L > H ? 6 : 4);
    const sol = H * 0.88; rect(ctx, 0, sol - 26, L, H, fonce(tons[base], 0.45));
    troupe.forEach((r, i) => {
      const x = L * (i + 0.5) / troupe.length, k = borne((t - 0.2 - i * 0.18) / 0.6, 0, 1);
      dessinerPerso(ctx, x, sol + (1 - ressort(k)) * 420, L > H ? 1.2 : 1.15, r, { t: t + i * 0.3, action: 'danser', miroir: i % 2 === 1 });
      ligneTexte(ctx, L, r.nom, x, sol + 36, 26, '#ffffff', lisse((t - 0.9 - i * 0.18) / 0.3), 0.95 / troupe.length);
    });
    titreGeant(ctx, L, projet.titre, H * 0.18, H * 0.22, 108, t - 0.35, '#ffffff', ENCRE);
    const k = ressort((t - 1.7) / 0.45);
    if (k > 0) {
      ctx.save(); ctx.translate(L / 2, H * 0.355); ctx.scale(k, k);
      const l1 = `Saison ${episode.saison} · Épisode ${episode.numero}`;
      ctx.font = `800 34px ${POLICE}`; const l = ctx.measureText(l1).width + 56; arrondi(ctx, -l / 2, -30, l, 60, 30, ENCRE); ctx.fillStyle = '#ffd24a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(l1, 0, 2);
      if (episode.titre) { const s = ajuster(ctx, episode.titre, L * 0.84, L > H ? 50 : 100, 42, 800); ctx.lineJoin = 'round'; ctx.lineWidth = 9; ctx.strokeStyle = ENCRE; s.lignes.forEach((x, i) => { ctx.strokeText(x, 0, 64 + i * s.interligne); ctx.fillStyle = '#ffffff'; ctx.fillText(x, 0, 64 + i * s.interligne); }); }
      ctx.restore();
    }
  } else if (seg.carton === 'suivre') {
    const derniere = episode.scenes[episode.scenes.length - 1];
    fondScene(ctx, L, H, derniere, t, env); rideau(ctx, L, H, 1 - lisse(t / 0.8));
    if (t > 0.6) titreGeant(ctx, L, 'À suivre…', H * 0.48, H * 0.3, 130, t - 0.7, '#ffd24a', ENCRE);
  } else {
    ctx.fillStyle = degrade(ctx, 0, H, '#2a1230', '#4a1a4a'); ctx.fillRect(0, 0, L, H);
    const a = alea(9); for (let i = 0; i < 50; i++) { ctx.globalAlpha = 0.25 + 0.5 * Math.sin(t * 2 + i) ** 2; rond(ctx, a() * L, a() * H, 1 + a() * 2.5, '#ffd9a0'); } ctx.globalAlpha = 1;
    const troupe = projet.distribution.filter((r) => projet.episodes.some((e) => e.scenes.some((s) => s.elements.some((x) => x.role === r.id)))).slice(0, 6);
    titreGeant(ctx, L, 'Fin', H * 0.17, H * 0.2, 130, t - 0.2, '#ffd24a', '#7a1236');
    const cols = L > H ? Math.max(1, troupe.length) : Math.min(3, Math.max(1, troupe.length)), rangs = Math.ceil(troupe.length / cols), e = L > H ? 1.15 : 0.95;
    if (troupe.length) ligneTexte(ctx, L, 'Avec', L / 2, H * 0.32, 30, '#ffb9c6', lisse((t - 0.7) / 0.5));
    troupe.forEach((r, i) => {
      const col = i % cols, rang = Math.floor(i / cols), dansRang = Math.min(cols, troupe.length - rang * cols), x = L / 2 + (col - (dansRang - 1) / 2) * Math.min(220, L / cols * 0.95), y = (L > H ? H * 0.72 : H * 0.56) + rang * 250 - (rangs > 1 && L <= H ? 40 : 0);
      const al = lisse((t - 0.8 - i * 0.12) / 0.4); if (al <= 0) return;
      ctx.save(); ctx.globalAlpha = al; dessinerPerso(ctx, x, y, L > H || rangs === 1 ? e : 0.85, r, { t: t + i, action: i % 2 ? 'danser' : 'saluer' }); ctx.restore();
      ligneTexte(ctx, L, r.nom, x, y + 30, 25, '#ffffff', al, 0.26);
    });
    const bas = H * 0.86; if (projet.auteur) ligneTexte(ctx, L, `Imaginé et réalisé par ${projet.auteur}`, L / 2, bas, 32, '#ffffff', lisse((t - 1.8) / 0.5));
    ligneTexte(ctx, L, 'Fabriqué avec Fabobine', L / 2, H * 0.945, 23, '#d9b3d0', lisse((t - 2.2) / 0.5));
  }
  if (seg.carton !== 'suivre' && d - t < 0.01) return;
}

function dessinerSegment(ctx, L, H, seance, i, t, env) {
  const s = seance.segments[i];
  if (s.scene) dessinerScene(ctx, L, H, s.scene, t, env, { parole: s.repliques }); else carton(ctx, L, H, s, t, env, seance);
}

let brouillon = null; // second canvas, pour les fondus
/** Dessine l'instant t de la séance. Le canvas peut avoir n'importe quelle taille au bon format. */
export function dessinerInstant(ctx, seance, t, env, L, H) {
  const c = ctx.canvas, e = c.width / L;
  t = borne(t, 0, Math.max(0, seance.duree - 0.001));
  const i = segmentA(seance, t), s = seance.segments[i], local = t - s.debut, prec = seance.segments[i - 1];
  ctx.setTransform(e, 0, 0, e, 0, 0); ctx.globalAlpha = 1;
  const type = prec?.transition ?? 'coupe', duree = Math.min(DUREE_TRANSITION, s.duree * 0.4);
  if (prec && type !== 'coupe' && local < duree) {
    const k = lisse(local / duree), avant = () => dessinerSegment(ctx, L, H, seance, i - 1, prec.duree - 0.001, env);
    if (type === 'fondu') {
      avant();
      brouillon ??= document.createElement('canvas');
      if (brouillon.width !== c.width || brouillon.height !== c.height) { brouillon.width = c.width; brouillon.height = c.height; }
      const b = brouillon.getContext('2d'); b.setTransform(e, 0, 0, e, 0, 0); b.globalAlpha = 1; dessinerSegment(b, L, H, seance, i, local, env);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = k; ctx.drawImage(brouillon, 0, 0); ctx.restore();
    } else if (type === 'glisse') {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L, H); ctx.clip(); ctx.save(); ctx.translate(-L * k, 0); ctx.beginPath(); ctx.rect(0, 0, L, H); ctx.clip(); avant(); ctx.restore();
      ctx.translate(L * (1 - k), 0); ctx.beginPath(); ctx.rect(0, 0, L, H); ctx.clip(); dessinerSegment(ctx, L, H, seance, i, local, env); ctx.restore();
    } else {
      avant(); ctx.save(); ctx.beginPath();
      if (type === 'iris') ctx.arc(L / 2, H / 2, Math.hypot(L, H) / 2 * k + 1, 0, TAU); else ctx.rect(0, 0, L * k, H);
      ctx.clip(); dessinerSegment(ctx, L, H, seance, i, local, env); ctx.restore();
    }
  } else dessinerSegment(ctx, L, H, seance, i, local, env);
  const reste = seance.duree - t; if (reste < 0.5) rect(ctx, 0, 0, L, H, `rgba(0,0,0,${1 - reste / 0.5})`);
}
