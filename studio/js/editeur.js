// L'éditeur : aperçu manipulable, bande des scènes et panneaux de réglages.
import { el, bouton, icone, champ, liste, choixBoutons, interrupteur, confirmer, toast, portrait, mouvementReduit, minutes, telecharger } from './ui.js';
import { FORMATS, HEURES, TRANSITIONS, TRAJETS, STYLES_TEXTE, EFFETS_TEXTE, EFFETS_OBJET, LIMITES, TYPES, normaliser, nettoyerImages, creerScene, creerRole, creerPerso, creerTexte, creerObjet, creerPhoto, copierScene, nouvelId } from './projet.js';
import { MODELES, ACTIONS, HUMEURS } from './persos.js';
import { DECORS, dessinerDecor } from './decors.js';
import { AMBIANCES, BandeSon, reveillerAudio } from './musique.js';
import { dessinerScene, dessinerInstant } from './rendu.js';
import { construireSeance, segmentA } from './seance.js';
import { Lecteur, reglerCanvas } from './lecteur.js';
import { borne } from './dessin.js';
import { ecrireProjet, chargerImages, preparerPhoto, fichierProjet, demanderPersistance, lireReglage, ecrireReglage } from './stockage.js';
import { prenomPour } from './histoires.js';
import { signalerErreur } from './accueil.js';
import { ouvrirCinema, ouvrirExport } from './cinema.js';

const EMOJIS = ['⭐', '❤️', '🎈', '🎉', '✨', '🎂', '🎁', '🏆', '👑', '💎', '🔑', '🗺️', '💡', '❓', '❗', '💬', '💤', '💥', '🔥', '💧', '⚡', '🌈', '☀️', '🌙', '☁️', '❄️', '🌸', '🍂', '🌳', '🌵', '🍎', '🍕', '🍩', '🍦', '🍓', '☕', '🐶', '🐱', '🐰', '🦋', '🐝', '🐟', '🦖', '🚗', '🚲', '✈️', '🚀', '🎸', '🎵', '⚽', '📚', '🎒', '👣', '🕯️', '🎃', '🎄'];
const ONGLETS = { scene: 'Décor', persos: 'Personnages', textes: 'Textes', objets: 'Objets', son: 'Son', film: 'Réglages' };
const ONGLET_DE = { perso: 'persos', texte: 'textes', objet: 'objets', photo: 'objets' };

export async function ouvrirEditeur(racine, projet, episodeId, { retour }) {
  let episode = projet.episodes.find((e) => e.id === episodeId) ?? projet.episodes[0], images = await chargerImages(projet);
  nettoyerImages(projet);
  let sceneId = episode.scenes[0].id, selection = null, onglet = 'scene', edition = true, ferme = false, ajout = null;
  let seance = construireSeance(projet, episode), boites = [], raf = 0, minuteur = 0, enAttente = false, essai = null;
  const env = { get projet() { return projet; }, get images() { return images; } };
  const scene = () => episode.scenes.find((s) => s.id === sceneId) ?? episode.scenes[0];
  const choisi = () => scene().elements.find((e) => e.id === selection);
  const role = (e) => projet.distribution.find((r) => r.id === e.role);

  // --- Structure de la page ---
  const canvas = el('canvas', { class: 'apercu', tabIndex: 0, role: 'application', 'aria-label': 'Aperçu de la scène. Flèches : déplacer l’élément choisi. Plus et moins : changer sa taille. Suppr : le retirer.' });
  const titre = el('input', { type: 'text', class: 'titre-projet', maxLength: LIMITES.titre, 'aria-label': 'Titre', oninput() { modifier('titre', () => { projet.titre = titre.value; }); majSeance(); } });
  const etat = el('span', { class: 'etat', role: 'status' }), btnAnnuler = bouton('', annuler, { ico: 'annuler', titre: 'Annuler la dernière modification', classe: 'rond' });
  const barre = el('input', { type: 'range', min: 0, step: 0.05, value: 0, 'aria-label': 'Barre de temps', oninput() { const t = +barre.value; versLecture(); lecteur.aller(t); } });
  const temps = el('span', { class: 'temps' }), btnJouer = bouton('', () => { if (edition) { versLecture(); lecteur.t = debutScene(); } lecteur.basculer(); }, { ico: 'lecture', titre: 'Lecture', classe: 'rond principal' });
  const bande = el('div', { class: 'bande' }), outils = el('div', { class: 'outils-scene' }), barreOnglets = el('div', { class: 'onglets', role: 'tablist', 'aria-label': 'Réglages' }), panneau = el('div', { class: 'panneau', role: 'tabpanel', id: 'panneau' });
  const cadre = el('div', { class: 'cadre' }, canvas);
  racine.replaceChildren(el('div', { class: 'editeur' },
    el('header', { class: 'barre' }, bouton('', quitter, { ico: 'gauche', titre: 'Retour à mes créations', classe: 'rond' }), el('div', { class: 'bloc-titre' }, titre, etat), bouton('Regarder', async () => { lecteur.pause(); arreterEssai(); await vider(); ouvrirCinema(projet, episode.id); }, { ico: 'lecture', classe: 'grand-ecran', 'aria-label': 'Regarder en plein écran' }), bouton('Vidéo', async () => { lecteur.pause(); arreterEssai(); await vider(); ouvrirExport(projet, episode); }, { ico: 'telecharger', classe: 'principal exporter', titre: 'Fabriquer la vidéo' })),
    el('div', { class: 'gauche' }, el('div', { class: 'scene-fixe' }, cadre, el('div', { class: 'transport' }, btnJouer, barre, temps)), bande, outils),
    el('div', { class: 'droite' }, barreOnglets, panneau)));

  const lecteur = new Lecteur(canvas, {
    surTemps(t) { barre.value = t; temps.textContent = `${minutes(t)} / ${minutes(seance.duree)}`; const s = seance.segments[segmentA(seance, t)]; if (!edition && s.scene && s.scene.id !== sceneId) { sceneId = s.scene.id; selection = null; ajout = null; majBande(); if (!lecteur.joue) majPanneau(); } marquer(s); },
    surEtat(j) { btnJouer.replaceChildren(icone(j ? 'pause' : 'lecture')); btnJouer.setAttribute('aria-label', j ? 'Pause' : 'Lecture'); if (!j && !ferme) majPanneau(); },
    surFin() { versEdition(); },
  });

  // --- Aperçu : édition (scène vivante, éléments attrapables) ou lecture (vrai film) ---
  function reglerFormat() { reglerCanvas(canvas, projet.format); const f = FORMATS[projet.format]; cadre.style.setProperty('--rapport', f.l / f.h); cadre.dataset.format = projet.format; }
  const debutScene = () => seance.segments.find((s) => s.scene?.id === sceneId)?.debut ?? 0;
  let premier = performance.now(), derniere = 0;
  function dessinerEdition(n = performance.now()) {
    const f = FORMATS[projet.format], ctx = canvas.getContext('2d'), e = canvas.width / f.l, t = mouvementReduit() ? 1 : (n - premier) / 1000;
    ctx.setTransform(e, 0, 0, e, 0, 0); ctx.globalAlpha = 1;
    boites = dessinerScene(ctx, f.l, f.h, scene(), t, env, { edition: true, selection });
    const b = boites.find((x) => x.id === selection);
    if (b) {
      ctx.save(); ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.strokeRect(b.x, b.y, b.l, b.h); ctx.setLineDash([14, 10]); ctx.strokeStyle = '#b0183f'; ctx.strokeRect(b.x, b.y, b.l, b.h); ctx.setLineDash([]);
      const p = poignee(b); ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, 7); ctx.fillStyle = '#b0183f'; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x - 8, p.y - 8); ctx.lineTo(p.x + 8, p.y + 8); ctx.moveTo(p.x + 8, p.y); ctx.lineTo(p.x + 8, p.y + 8); ctx.lineTo(p.x, p.y + 8); ctx.moveTo(p.x - 8, p.y); ctx.lineTo(p.x - 8, p.y - 8); ctx.lineTo(p.x, p.y - 8); ctx.stroke(); ctx.restore();
    }
  }
  const poignee = (b) => { const f = FORMATS[projet.format]; return { x: borne(b.x + b.l, 24, f.l - 24), y: borne(b.y + b.h, 24, f.h - 24) }; };
  const image = (n) => { raf = requestAnimationFrame(image); if (!edition || document.hidden || n - derniere < 32 || document.querySelector('dialog[open]')) return; derniere = n; dessinerEdition(n); };
  function versEdition() { lecteur.pause(); edition = true; const t = debutScene(); lecteur.t = t; barre.value = t; temps.textContent = `${minutes(t)} / ${minutes(seance.duree)}`; marquer(seance.segments.find((s) => s.scene?.id === sceneId)); if (mouvementReduit()) dessinerEdition(); }
  function versLecture() { if (!edition) return; edition = false; arreterEssai(); lecteur.t = +barre.value; }
  function majSeance() { const t = lecteur.t; seance = construireSeance(projet, episode); lecteur.charger(seance, env, t); barre.max = seance.duree; if (edition) versEdition(); else { lecteur.dessiner(); lecteur.surTemps(lecteur.t); } }

  // --- Sauvegarde et annulation ---
  const photo = () => JSON.stringify({ ...projet, images: null });
  let etatActuel = photo(); const histoire = []; let derniereCle = '', derniereFois = 0;
  function modifier(cle, action) {
    if (lecteur.joue) lecteur.pause();
    action(); const n = Date.now(), nouveau = photo(); if (nouveau === etatActuel) return;
    if (cle !== derniereCle || n - derniereFois > 1200) { histoire.push(etatActuel); if (histoire.length > 60) histoire.shift(); }
    derniereCle = cle; derniereFois = n; etatActuel = nouveau; btnAnnuler.disabled = false; enregistrer();
  }
  function annuler() {
    const avant = histoire.pop(); if (!avant) return;
    lecteur.pause(); const p = normaliser({ ...JSON.parse(avant), images: projet.images });
    Object.assign(projet, p); episode = projet.episodes.find((e) => e.id === episode.id) ?? projet.episodes[0];
    if (!episode.scenes.some((s) => s.id === sceneId)) sceneId = episode.scenes[0].id;
    if (!choisi()) selection = null; etatActuel = photo(); derniereCle = ''; btnAnnuler.disabled = !histoire.length; enregistrer(); toutAfficher(); toast('Modification annulée.', { duree: 1800 });
  }
  function enregistrer() { projet.modifieLe = Date.now(); enAttente = true; etat.textContent = 'Enregistrement…'; clearTimeout(minuteur); minuteur = setTimeout(vider, 500); }
  let premiereSauvegarde = true, erreurSignalee = false;
  async function vider() {
    clearTimeout(minuteur); if (!enAttente) return; enAttente = false;
    try { await ecrireProjet(projet); if (!enAttente) etat.textContent = 'Enregistré'; erreurSignalee = false; if (premiereSauvegarde) { premiereSauvegarde = false; demanderPersistance(); } }
    catch (e) { etat.textContent = 'Non enregistré'; if (!erreurSignalee) { erreurSignalee = true; signalerErreur(e); } }
  }
  const surCache = () => { if (document.hidden) vider(); }; document.addEventListener('visibilitychange', surCache); addEventListener('pagehide', vider);

  // --- Bande des scènes ---
  function vignette(s) { const f = FORMATS[projet.format], h = 72, c = el('canvas', { width: Math.round(h * 2 * f.l / f.h), height: h * 2, 'aria-hidden': 'true' }); c.style.height = `${h}px`; c.style.width = `${Math.round(h * f.l / f.h)}px`; peindre(c, s); return c; }
  function peindre(c, s) { const f = FORMATS[projet.format], x = c.getContext('2d'); x.setTransform(c.width / f.l, 0, 0, c.width / f.l, 0, 0); dessinerScene(x, f.l, f.h, s, 1.4, env, { edition: true }); }
  function vignetteCarton(seg) { const c = vignette(episode.scenes[0]), f = FORMATS[projet.format]; dessinerInstant(c.getContext('2d'), { ...seance, segments: [{ ...seg, debut: 0 }], duree: seg.duree + 1 }, seg.duree * 0.8, env, f.l, f.h); return c; }
  const NOMS_CARTON = { titre: 'Titre', generique: 'Générique', suivre: 'À suivre', fin: 'Fin' };
  let peinture = 0;
  function majBande() {
    const defile = bande.scrollLeft;
    bande.replaceChildren(...seance.segments.map((seg) => {
      const s = seg.scene; if (!s) return el('button', { type: 'button', class: 'vignette carton', 'data-seg': seg.carton, onclick() { versLecture(); lecteur.aller(seg.debut + 0.01); lecteur.aller(seg.debut + seg.duree * 0.8); choisirOnglet('film'); } }, vignetteCarton(seg), el('span', {}, `${NOMS_CARTON[seg.carton]} (auto)`));
      const i = episode.scenes.indexOf(s);
      return el('button', { type: 'button', class: 'vignette', 'data-seg': s.id, 'aria-label': `Scène ${i + 1}, ${s.duree} secondes`, onclick: () => choisirScene(s.id) }, vignette(s), el('span', {}, `${i + 1} · ${String(s.duree).replace('.', ',')} s`));
    }), el('button', { type: 'button', class: 'vignette ajouter', onclick: ajouterScene, 'aria-label': 'Ajouter une scène' }, icone('plus'), el('span', {}, 'Scène')));
    bande.scrollLeft = defile; marquer(seance.segments.find((s) => s.scene?.id === sceneId));
    const i = episode.scenes.indexOf(scene()), n = episode.scenes.length;
    outils.replaceChildren(el('span', { class: 'numero' }, `Scène ${i + 1} / ${n}`), btnAnnuler, bouton('', () => deplacer(-1), { ico: 'gauche', titre: 'Mettre cette scène avant', classe: 'rond', disabled: i === 0 }), bouton('', () => deplacer(1), { ico: 'droite', titre: 'Mettre cette scène après', classe: 'rond', disabled: i === n - 1 }),
      bouton('Dupliquer', dupliquer, { ico: 'copie', classe: 'mini compact', 'aria-label': 'Dupliquer la scène' }), bouton('Supprimer', supprimerScene, { ico: 'corbeille', classe: 'mini compact danger-texte', 'aria-label': 'Supprimer la scène', disabled: n === 1 }));
  }
  let marque = null;
  function marquer(seg) {
    const cle = seg?.scene?.id ?? seg?.carton; for (const v of bande.children) { const oui = v.dataset.seg === cle; v.classList.toggle('active', oui); if (oui) v.setAttribute('aria-current', 'true'); else v.removeAttribute('aria-current'); }
    if (cle === marque) return; marque = cle; const v = [...bande.children].find((x) => x.dataset.seg === cle);
    if (v) bande.scrollTo({ left: v.offsetLeft - bande.clientWidth / 2 + v.offsetWidth / 2, behavior: mouvementReduit() ? 'auto' : 'smooth' });
  }
  function repeindre() { clearTimeout(peinture); peinture = setTimeout(() => { const c = [...bande.children].find((v) => v.dataset.seg === sceneId)?.querySelector('canvas'); if (c) peindre(c, scene()); }, 250); }
  function choisirScene(id) { arreterEssai(); sceneId = id; selection = null; ajout = null; versEdition(); majBande(); if (onglet === 'film' || onglet === 'son') choisirOnglet('scene'); else majPanneau(); }
  const place = () => { if (episode.scenes.length < LIMITES.scenes) return true; toast(`${LIMITES.scenes} scènes au maximum : c’est déjà un long film !`, { alerte: true }); return false; };
  function inserer(s) { modifier('ajout-scene', () => episode.scenes.splice(episode.scenes.indexOf(scene()) + 1, 0, s)); sceneId = s.id; selection = null; majSeance(); versEdition(); majBande(); majPanneau(); }
  function ajouterScene() { if (place()) { const s = scene(); onglet = 'scene'; inserer(creerScene({ decor: s.decor, heure: s.heure, couleur: s.couleur })); majOnglets(); } }
  function dupliquer() { if (place()) inserer(copierScene(scene())); }
  function deplacer(d) { const i = episode.scenes.indexOf(scene()); modifier('ordre-scene', () => { const [s] = episode.scenes.splice(i, 1); episode.scenes.splice(i + d, 0, s); }); majSeance(); versEdition(); majBande(); }
  function supprimerScene() { const i = episode.scenes.indexOf(scene()); modifier('suppr-scene', () => episode.scenes.splice(i, 1)); sceneId = episode.scenes[Math.min(i, episode.scenes.length - 1)].id; selection = null; majSeance(); versEdition(); majBande(); majPanneau(); toast('Scène supprimée.', { action: { texte: 'Annuler', faire: annuler } }); }

  // --- Toucher et glisser sur l'aperçu ---
  const versCanvas = (e) => { const r = canvas.getBoundingClientRect(), f = FORMATS[projet.format]; return { x: (e.clientX - r.left) / r.width * f.l, y: (e.clientY - r.top) / r.height * f.h }; };
  let geste = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || geste) return;
    if (!edition) { const joue = lecteur.joue; lecteur.pause(); versEdition(); majPanneau(); if (joue) return; }
    const p = versCanvas(e), sel = boites.find((b) => b.id === selection), k = FORMATS[projet.format].l / canvas.getBoundingClientRect().width;
    if (sel) { const q = poignee(sel); if (Math.hypot(p.x - q.x, p.y - q.y) < Math.max(30, 26 * k)) { const x = choisi(), cx = x.x * FORMATS[projet.format].l, cy = x.type === 'perso' ? sel.y : x.y * FORMATS[projet.format].h; geste = { taille: true, d0: Math.max(20, Math.hypot(p.x - cx, p.y - cy)), t0: x.taille, cx, cy }; canvas.setPointerCapture(e.pointerId); e.preventDefault(); return; } }
    const marge = 8 * k, touche = [...boites].reverse().filter((b) => p.x > b.x - marge && p.x < b.x + b.l + marge && p.y > b.y - marge && p.y < b.y + b.h + marge);
    const b = touche.find((x) => x.id === selection) ?? touche[0];
    if (!b) { if (selection) choisirElement(null); return; }
    if (b.id !== selection) choisirElement(b.id);
    const x = choisi(); geste = { dx: p.x - x.x * FORMATS[projet.format].l, dy: p.y - x.y * FORMATS[projet.format].h, depart: p }; canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!geste) return; const x = choisi(); if (!x) { geste = null; return; } const p = versCanvas(e), f = FORMATS[projet.format];
    if (geste.taille) { modifier('taille' + x.id, () => { x.taille = borne(geste.t0 * Math.hypot(p.x - geste.cx, p.y - geste.cy) / geste.d0, 0.3, 3); }); const c = panneau.querySelector('[data-cle="taille"]'); if (c) c.value = x.taille; }
    else { if (!geste.parti && Math.hypot(p.x - geste.depart.x, p.y - geste.depart.y) < 6) return; geste.parti = true; modifier('place' + x.id, () => { x.x = borne((p.x - geste.dx) / f.l, -0.1, 1.1); x.y = borne((p.y - geste.dy) / f.h, 0, 1.15); }); }
    if (mouvementReduit()) dessinerEdition();
  });
  const lacher = () => { if (!geste) return; geste = null; derniereCle = ''; repeindre(); };
  canvas.addEventListener('pointerup', lacher); canvas.addEventListener('pointercancel', lacher);
  canvas.addEventListener('keydown', (e) => {
    const x = edition && choisi();
    if (x) {
      const pas = e.shiftKey ? 0.05 : 0.015, d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key];
      if (d) { e.preventDefault(); modifier('place' + x.id, () => { x.x = borne(x.x + d[0], -0.1, 1.1); x.y = borne(x.y + d[1], 0, 1.15); }); apresChangement(); return; }
      if (e.key === '+' || e.key === '-' || e.key === '=') { e.preventDefault(); modifier('taille' + x.id, () => { x.taille = borne(x.taille * (e.key === '-' ? 0.93 : 1.07), 0.3, 3); }); apresChangement(); majPanneau(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); retirer(x); return; } if (e.key === 'Escape') { choisirElement(null); return; }
    }
    if (e.code === 'Space') { e.preventDefault(); btnJouer.click(); }
  });
  const clavier = (e) => { if (ferme || document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); annuler(); } }; document.addEventListener('keydown', clavier);

  // --- Panneaux ---
  function apresChangement() { repeindre(); if (mouvementReduit() && edition) dessinerEdition(); }
  /** Modifie puis rafraîchit : seance = les durées ou dialogues changent ; panneaux = réafficher les réglages. */
  function regler(cle, action, { duree = false, panneaux = false } = {}) { modifier(cle, action); if (!edition) versEdition(); if (duree) majSeance(); if (panneaux) majPanneau(); apresChangement(); }
  function choisirElement(id) { selection = id; ajout = null; const x = choisi(); if (x && ONGLET_DE[x.type] !== onglet) choisirOnglet(ONGLET_DE[x.type]); else majPanneau(); if (mouvementReduit() && edition) dessinerEdition(); }
  function choisirOnglet(o) { onglet = o; ajout = null; if (o !== 'son') arreterEssai(); majOnglets(); majPanneau(); panneau.scrollTop = 0; }
  function majOnglets() {
    barreOnglets.replaceChildren(...Object.entries(ONGLETS).map(([k, n]) => el('button', { type: 'button', role: 'tab', class: 'onglet', id: `onglet-${k}`, 'aria-selected': String(k === onglet), 'aria-controls': 'panneau', tabIndex: k === onglet ? 0 : -1, onclick: () => choisirOnglet(k), onkeydown(e) { const l = Object.keys(ONGLETS), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { choisirOnglet(l[(l.indexOf(k) + d + l.length) % l.length]); barreOnglets.querySelector('[aria-selected="true"]').focus(); } } }, n)));
    const a = barreOnglets.querySelector('[aria-selected="true"]'); barreOnglets.scrollTo({ left: a.offsetLeft - barreOnglets.clientWidth / 2 + a.offsetWidth / 2 }); panneau.setAttribute('aria-labelledby', `onglet-${onglet}`);
  }
  function majPanneau() {
    const cle = panneau.contains(document.activeElement) ? document.activeElement.dataset.cle : null;
    panneau.replaceChildren(...[PANNEAUX[onglet]()].flat(3).filter(Boolean)); if (cle) panneau.querySelector(`[data-cle="${CSS.escape(cle)}"]`)?.focus({ preventScroll: true });
  }
  const curseur = (libelle, valeur, min, max, pas, surChange, cle, format = (v) => v) => { const s = el('output', {}, format(valeur)); const c = el('input', { type: 'range', min, max, step: pas, value: valeur, cle, oninput() { s.textContent = format(+c.value); surChange(+c.value); } }); const b = champ(libelle, c); b.firstChild.append(' ', s); return b; };
  const couleur = (libelle, valeur, surChange, cle) => champ(libelle, el('input', { type: 'color', value: valeur, cle, oninput(e) { surChange(e.target.value); } }));
  const pourcent = (v) => `${Math.round(v * 100)} %`, secondes = (v) => `${String(v).replace('.', ',')} s`;
  const titreBloc = (t) => el('h3', {}, t);
  function retirer(x) { const s = scene(); regler('suppr' + x.id, () => { s.elements = s.elements.filter((y) => y !== x); }, { duree: true }); selection = null; majPanneau(); toast('Retiré de la scène.', { action: { texte: 'Annuler', faire: annuler }, duree: 3000 }); }
  function ajouter(x) { const s = scene(); if (s.elements.length >= LIMITES.elements) { toast(`${LIMITES.elements} éléments au maximum dans une scène.`, { alerte: true }); return; } regler('ajout' + x.id, () => s.elements.push(x), { duree: true }); selection = x.id; ajout = null; majPanneau(); }
  function actionsElement(x) {
    const s = scene(), i = s.elements.indexOf(x), bouger = (d) => regler('plan' + x.id, () => { s.elements.splice(i, 1); s.elements.splice(borne(i + d, 0, s.elements.length), 0, x); }, { panneaux: true });
    return el('div', { class: 'rangee' }, bouton('Derrière', () => bouger(-1), { classe: 'mini', disabled: i === 0 }), bouton('Devant', () => bouger(1), { classe: 'mini', disabled: i === s.elements.length - 1 }), bouton('Retirer', () => retirer(x), { ico: 'corbeille', classe: 'mini danger-texte' }));
  }
  const taille = (x) => curseur('Taille', x.taille, 0.3, 3, 0.05, (v) => regler('taille' + x.id, () => { x.taille = v; }), 'taille', pourcent);
  const consigne = () => el('p', { class: 'aide' }, 'Dans l’aperçu, glisse un élément pour le déplacer et tire le rond rouge pour l’agrandir.');

  async function importerPhoto(fichier, suite) {
    if (!fichier) return; if (Object.keys(projet.images).length >= LIMITES.images) { toast('Trop de photos dans cette création.', { alerte: true }); return; }
    try { const donnees = await preparerPhoto(fichier), id = nouvelId(); projet.images[id] = donnees; images = await chargerImages(projet, images); suite(id); }
    catch (e) { toast(e.message, { alerte: true, duree: 7000 }); }
  }
  const boutonPhoto = (texte, suite) => { const f = el('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': texte, onchange() { const x = f.files[0]; f.value = ''; importerPhoto(x, suite); } }); return el('div', {}, bouton(texte, () => f.click(), { ico: 'plus' }), f); };

  const decors = new Map(); // dessins des décors, faits une seule fois
  function imageDecor(nom) { let c = decors.get(nom); if (!c) { c = el('canvas', { width: 240, height: 136, 'aria-hidden': 'true' }); const x = c.getContext('2d'); x.scale(240 / 1280, 240 / 1280); dessinerDecor(x, 1280, 725, 1.4, nom, 'jour', { couleur: '#ff8fa3' }); decors.set(nom, c); } return c; }

  const PANNEAUX = {
    scene() {
      const s = scene();
      return [
        el('div', { class: 'grille-decors', role: 'group', 'aria-label': 'Décor' }, Object.entries(DECORS).map(([k, d]) => el('button', { type: 'button', class: 'decor', cle: `decor-${k}`, 'aria-pressed': String(!s.fond && s.decor === k), onclick: () => regler('decor' + s.id, () => { s.decor = k; s.fond = null; }, { panneaux: true }) }, imageDecor(k), el('span', {}, d.nom)))),
        s.fond ? el('div', { class: 'rangee' }, el('p', {}, 'Ta photo sert de décor.'), bouton('Enlever la photo', () => regler('fond' + s.id, () => { s.fond = null; }, { panneaux: true }), { classe: 'mini' })) : boutonPhoto('Ma photo comme décor', (id) => regler('fond' + s.id, () => { s.fond = id; }, { panneaux: true })),
        !s.fond && !DECORS[s.decor].sansHeure && el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Moment'), choixBoutons('Moment', HEURES, s.heure, (v) => regler('heure' + s.id, () => { s.heure = v; }))),
        !s.fond && s.decor === 'uni' && couleur('Couleur du fond', s.couleur, (v) => regler('fondc' + s.id, () => { s.couleur = v; }), 'fondc'),
        curseur('Durée de la scène', s.duree, LIMITES.dureeMin, LIMITES.dureeMax, 0.5, (v) => { regler('duree' + s.id, () => { s.duree = v; }, { duree: true }); const l = bande.querySelector(`[data-seg="${s.id}"] span`); if (l) l.textContent = `${episode.scenes.indexOf(s) + 1} · ${secondes(v)}`; }, 'duree', secondes),
        champ('Passage à la scène suivante', liste(TRANSITIONS, s.transition, (v) => regler('trans' + s.id, () => { s.transition = v; }, { duree: true }), { cle: 'trans' })),
      ];
    },

    persos() {
      const s = scene(), presents = s.elements.filter((e) => e.type === 'perso'), x = choisi()?.type === 'perso' ? choisi() : null;
      if (ajout || !presents.length) return [
        presents.length > 0 && bouton('Retour', () => { ajout = null; majPanneau(); }, { ico: 'gauche', classe: 'mini' }),
        projet.distribution.length > 0 && [titreBloc('Ta distribution'), el('div', { class: 'grille-persos' }, projet.distribution.map((r) => el('button', { type: 'button', class: 'perso', onclick: () => ajouterRole(r) }, portrait(r, 64), el('span', {}, r.nom))))],
        titreBloc('Nouveau personnage'), el('div', { class: 'grille-persos' }, Object.entries(MODELES).map(([k, m]) => el('button', { type: 'button', class: 'perso', onclick() {
          if (projet.distribution.length >= LIMITES.distribution) { toast('La distribution est complète.', { alerte: true }); return; }
          const r = creerRole(k, prenomPour(k, Math.random, projet.distribution.map((y) => y.nom))); projet.distribution.push(r); ajouterRole(r);
        } }, portrait({ modele: k }, 64), el('span', {}, m.nom)))),
      ];
      const r = x && role(x);
      return [
        el('div', { class: 'presents' }, presents.map((e) => el('button', { type: 'button', class: 'perso', 'aria-pressed': String(e === x), cle: `p-${e.id}`, onclick: () => { versEdition(); choisirElement(e.id); } }, portrait(role(e), 48), el('span', {}, role(e).nom))), el('button', { type: 'button', class: 'perso plus', onclick() { ajout = true; majPanneau(); } }, icone('plus'), el('span', {}, 'Ajouter'))),
        !x ? el('p', { class: 'aide' }, 'Touche un personnage pour le régler.') : [
          champ(`${r.nom} dit…`, el('textarea', { rows: 2, maxLength: LIMITES.texte, value: x.replique, cle: 'replique', placeholder: 'Sa réplique dans cette scène', oninput(e) { regler('rep' + x.id, () => { x.replique = e.target.value; }, { duree: true }); } }), presents.length > 1 ? 'Les personnages parlent chacun leur tour, dans l’ordre d’affichage.' : ''),
          el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Action'), choixBoutons('Action', ACTIONS, x.action, (v) => regler('act' + x.id, () => { x.action = v; if ((v === 'marcher' || v === 'courir') && x.trajet === 'aucun') x.trajet = 'traverse'; }, { duree: true, panneaux: true }), 'action')),
          el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Humeur'), choixBoutons('Humeur', HUMEURS, x.humeur, (v) => regler('hum' + x.id, () => { x.humeur = v; }), 'humeur')),
          champ('Déplacement', liste(TRAJETS, x.trajet, (v) => regler('traj' + x.id, () => { x.trajet = v; }, { duree: true }), { cle: 'trajet' })), taille(x),
          el('div', { class: 'rangee' }, interrupteur('Regarde vers la gauche', x.miroir, (v) => regler('mir' + x.id, () => { x.miroir = v; }), 'miroir')), actionsElement(x), consigne(),
          titreBloc(`Look de ${r.nom}`), el('p', { class: 'aide' }, `Change partout où ${r.nom} apparaît${projet.type === 'serie' ? ', dans tous les épisodes' : ''}.`),
          champ('Prénom', el('input', { type: 'text', value: r.nom, maxLength: LIMITES.nom, cle: 'nom', oninput(e) { regler('nom' + r.id, () => { r.nom = e.target.value || MODELES[r.modele].nom; }, { duree: true }); for (const c of panneau.querySelectorAll('.presents [aria-pressed="true"] span')) c.textContent = r.nom; } })),
          champ('Modèle', liste(MODELES, r.modele, (v) => regler('mod' + r.id, () => { const m = MODELES[v]; Object.assign(r, { modele: v, genre: m.genre, c1: m.c1, c2: m.c2, peau: m.peau ?? r.peau }); }, { duree: true, panneaux: true }), { cle: 'modele' })),
          el('div', { class: 'couleurs' }, couleur(MODELES[r.modele].humain ? 'Habits' : 'Corps', r.c1, (v) => regler('c1' + r.id, () => { r.c1 = v; }), 'c1'), couleur(MODELES[r.modele].humain ? 'Cheveux' : 'Détails', r.c2, (v) => regler('c2' + r.id, () => { r.c2 = v; }), 'c2'), MODELES[r.modele].humain && couleur('Peau', r.peau, (v) => regler('peau' + r.id, () => { r.peau = v; }), 'peau')),
        ],
      ];
    },

    textes() {
      const s = scene(), l = s.elements.filter((e) => e.type === 'texte'), x = choisi()?.type === 'texte' ? choisi() : null;
      const neuf = (style) => { const n = l.filter((e) => e.style === style).length; ajouter(creerTexte(style === 'titre' ? 'Mon titre' : style === 'bulle' ? 'Coucou !' : 'Pendant ce temps-là…', { style, effet: style === 'titre' ? 'pop' : style === 'bulle' ? 'pop' : 'machine', y: style === 'titre' ? Math.min(0.8, 0.2 + n * 0.17) : style === 'bulle' ? 0.35 : Math.max(0.1, 0.92 - n * 0.12) })); panneau.querySelector('[data-cle="texte"]')?.select(); };
      return [
        el('div', { class: 'rangee' }, Object.entries(STYLES_TEXTE).map(([k, n]) => bouton(n, () => neuf(k), { ico: 'plus' }))),
        l.length > 0 && el('div', { class: 'presents textes' }, l.map((e) => el('button', { type: 'button', class: 'puce', cle: `t-${e.id}`, 'aria-pressed': String(e === x), onclick: () => { versEdition(); choisirElement(e.id); } }, e.texte.slice(0, 28) || '(vide)'))),
        !l.length && el('p', { class: 'aide' }, 'Pour faire parler un personnage, écris plutôt sa réplique dans « Personnages » : la bulle le suivra.'),
        x && [champ('Texte', el('textarea', { rows: 2, maxLength: LIMITES.texte, value: x.texte, cle: 'texte', oninput(e) { regler('txt' + x.id, () => { x.texte = e.target.value; }); } })),
          el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Effet'), choixBoutons('Effet', EFFETS_TEXTE, x.effet, (v) => regler('eff' + x.id, () => { x.effet = v; }), 'effet')), el('p', { class: 'aide' }, 'L’effet se voit en appuyant sur lecture.'),
          champ('Style', liste(STYLES_TEXTE, x.style, (v) => regler('sty' + x.id, () => { x.style = v; }, { panneaux: true }), { cle: 'style' })), x.style !== 'bulle' && couleur('Couleur', x.couleur, (v) => regler('cou' + x.id, () => { x.couleur = v; }), 'couleur'), taille(x), actionsElement(x), consigne()],
      ];
    },

    objets() {
      const s = scene(), l = s.elements.filter((e) => e.type === 'objet' || e.type === 'photo'), x = ['objet', 'photo'].includes(choisi()?.type) ? choisi() : null;
      const autre = el('input', { type: 'text', maxLength: 12, placeholder: '🦄', 'aria-label': 'Ton emoji', cle: 'autre' });
      return [
        l.length > 0 && el('div', { class: 'presents' }, l.map((e, i) => el('button', { type: 'button', class: 'perso', cle: `o-${e.id}`, 'aria-pressed': String(e === x), 'aria-label': e.type === 'photo' ? `Photo ${i + 1}` : `Objet ${e.emoji}`, onclick: () => { versEdition(); choisirElement(e.id); } }, el('span', { class: 'gros' }, e.type === 'photo' ? '🖼️' : e.emoji)))),
        x && [el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Mouvement'), choixBoutons('Mouvement', EFFETS_OBJET, x.effet, (v) => regler('mvt' + x.id, () => { x.effet = v; }), 'mvt')), taille(x), actionsElement(x), consigne()],
        titreBloc('Ajouter un objet'), el('div', { class: 'grille-emojis' }, EMOJIS.map((e) => el('button', { type: 'button', 'aria-label': `Ajouter ${e}`, onclick: () => ajouter(creerObjet(e, { x: 0.3 + Math.random() * 0.4, y: 0.25 + Math.random() * 0.2 })) }, e))),
        el('form', { class: 'rangee', onsubmit(e) { e.preventDefault(); if (autre.value.trim()) ajouter(creerObjet(autre.value.trim())); } }, autre, el('button', { class: 'btn' }, 'Ajouter cet emoji')),
        titreBloc('Ajouter une photo'), boutonPhoto('Choisir une photo', (id) => ajouter(creerPhoto(id))), el('p', { class: 'aide' }, 'Ta photo reste sur cet appareil. Elle n’est envoyée nulle part.'),
      ];
    },

    son() {
      return [
        el('div', { class: 'musiques', role: 'group', 'aria-label': 'Musique' }, Object.entries(AMBIANCES).map(([k, a]) => el('button', { type: 'button', class: 'musique', cle: `m-${k}`, 'aria-pressed': String(episode.musique === k), onclick() { modifier('musique', () => { episode.musique = k; }); majSeance(); majPanneau(); ecouter(); } }, a.nom))),
        el('div', { class: 'rangee' }, bouton(essai ? 'Arrêter l’écoute' : 'Écouter la musique', () => (essai ? (arreterEssai(), majPanneau()) : ecouter()), { ico: essai ? 'pause' : 'lecture', cle: 'ecouter', disabled: episode.musique === 'aucune' })),
        curseur('Volume de la musique', projet.volume, 0, 1, 0.05, (v) => { modifier('volume', () => { projet.volume = v; }); if (essai?.son.musique) essai.son.musique.gain.value = v; }, 'volume', pourcent),
        interrupteur('Petites voix rigolotes pendant les répliques', projet.voix, (v) => { modifier('voix', () => { projet.voix = v; }); majSeance(); }, 'voix'),
        el('p', { class: 'aide' }, 'Musique et voix sont fabriquées par Fabobine, note par note. Tu peux publier ta vidéo sans souci de droits d’auteur sur le son.'),
      ];
    },

    film() {
      const serie = projet.type === 'serie', c = projet.cartons, basculer = (k) => (v) => { modifier('carton' + k, () => { c[k] = v; }); majSeance(); majBande(); };
      return [
        serie && [champ('Titre de l’épisode', el('input', { type: 'text', value: episode.titre, maxLength: LIMITES.titre, cle: 'ep-titre', oninput(e) { modifier('ep-titre', () => { episode.titre = e.target.value; }); majSeance(); } })),
          el('div', { class: 'couleurs' }, champ('Saison', nombre(episode.saison, 99, (v) => { episode.saison = v; }, 'saison')), champ('Épisode', nombre(episode.numero, 999, (v) => { episode.numero = v; }, 'numero')))],
        el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Forme de l’image'), choixBoutons('Forme de l’image', FORMATS, projet.format, (v) => { modifier('format', () => { projet.format = v; }); reglerFormat(); majSeance(); majBande(); versEdition(); }, 'format')),
        champ('Ton nom au générique', el('input', { type: 'text', value: projet.auteur, maxLength: LIMITES.titre, cle: 'auteur', placeholder: 'Facultatif', oninput(e) { modifier('auteur', () => { projet.auteur = e.target.value; }); majSeance(); } })),
        titreBloc('Cartons automatiques'), el('div', { class: 'pile' }, interrupteur(serie ? 'Générique de début (titre, saison, épisode)' : 'Carton de titre au début', c.titre, basculer('titre'), 'c-titre'),
          interrupteur('« À suivre… » à la fin', episode.suivre, (v) => { modifier('suivre', () => { episode.suivre = v; }); majSeance(); majBande(); }, 'c-suivre'), interrupteur('Générique de fin', c.fin, basculer('fin'), 'c-fin')),
        !serie && champ('Ranger dans', liste({ film: 'Films', court: 'Vidéos courtes', serie: 'Séries (pour ajouter des épisodes)' }, projet.type, async (v) => { if (v === 'serie' && !(await confirmer('En faire une série ?', 'Cette création deviendra l’épisode 1. Tu pourras ensuite en ajouter d’autres depuis « Mes créations ».', 'Oui, une série'))) { majPanneau(); return; } modifier('type', () => { projet.type = v; if (v === 'serie') c.titre = true; }); majSeance(); majBande(); majPanneau(); }, { cle: 'type' })),
        titreBloc('Mettre à l’abri'), bouton('Sauvegarder dans un fichier', () => { telecharger(fichierProjet(projet)); toast('Fichier créé. Garde-le en lieu sûr.'); }, { ico: 'telecharger' }), el('p', { class: 'aide' }, `« ${TYPES[projet.type]} » enregistré sur cet appareil seulement. Le fichier permet de le retrouver ailleurs, avec « Restaurer un fichier ».`),
      ];
    },
  };
  function nombre(valeur, max, poser, cle) { const n = el('input', { type: 'number', min: 1, max, value: valeur, inputMode: 'numeric', cle, onchange() { const v = borne(Math.round(+n.value) || 1, 1, max); n.value = v; modifier(cle, () => poser(v)); majSeance(); } }); return n; }
  function ajouterRole(r) { const n = scene().elements.filter((e) => e.type === 'perso').length, x = [0.35, 0.68, 0.5, 0.18, 0.84][n % 5]; ajouter(creerPerso(r, { x, miroir: x > 0.6 })); }

  async function ecouter() {
    arreterEssai(); if (episode.musique === 'aucune') { majPanneau(); return; }
    const jeton = essai = {}; const ctx = await reveillerAudio(); if (essai !== jeton || ctx?.state !== 'running') { if (essai === jeton) { essai = null; toast('Le son ne démarre pas. Vérifie le volume ou réessaie.', { alerte: true }); } return; }
    jeton.son = new BandeSon(ctx, ctx.destination, { musique: episode.musique, voix: [], duree: 600 }, projet.volume); jeton.son.demarrer(ctx.currentTime + 0.05, 0); if (onglet === 'son') majPanneau();
  }
  function arreterEssai() { essai?.son?.arreter(); essai = null; }

  function toutAfficher() { titre.value = projet.titre; reglerFormat(); majSeance(); versEdition(); majBande(); majOnglets(); majPanneau(); }
  function detruire() { ferme = true; cancelAnimationFrame(raf); arreterEssai(); lecteur.detruire(); document.removeEventListener('visibilitychange', surCache); document.removeEventListener('keydown', clavier); removeEventListener('pagehide', vider); return vider(); }
  async function quitter() { retour(); }
  btnAnnuler.disabled = true; etat.textContent = 'Enregistré'; toutAfficher(); raf = requestAnimationFrame(image);
  if (!lireReglage('aide-vue')) { ecrireReglage('aide-vue', '1'); toast('Touche un personnage dans l’image pour le déplacer ou changer sa réplique.', { duree: 4500 }); }
  return { detruire, projetId: projet.id, get episodeId() { return episode.id; } };
}
