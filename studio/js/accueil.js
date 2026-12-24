// L'accueil : l'écran de cinéma, la machine à histoires, les créations rangées par genre et les modèles.
import { el, bouton, champ, liste, choixBoutons, dialogue, confirmer, demander, toast, portrait, mouvementReduit, partagePossible, partager, telecharger, minutes } from './ui.js';
import { TYPES, FORMATS, LIMITES, creerProjet, creerEpisode, creerScene, creerPerso, copierProjet, copierEpisode, episodesTries, nouvelId } from './projet.js';
import { GENRES, LIEUX, PROBLEMES, tirageComplet, prenomPour, fabriquer, episodeSuivant } from './histoires.js';
import { MODELES } from './persos.js';
import { MODELES_PROJET } from './modeles.js';
import { dessinerDecor } from './decors.js';
import { dessinerScene, dessinerInstant } from './rendu.js';
import { dessinerAffiche } from './affiche.js';
import { construireSeance } from './seance.js';
import { reglerCanvas } from './lecteur.js';
import { listerProjets, ecrireProjet, supprimerProjet, chargerImages, fichierProjet, lireFichierProjet, erreurQuota, persistant } from './stockage.js';
import { ouvrirCinema, ouvrirExport } from './cinema.js';
import { estInstallee, installationDirecte, installer } from './installation.js';

const EMOJI_GENRE = { aventure: '🧭', comedie: '🤪', mystere: '🔎', sf: '🚀', conte: '🌙', frousse: '👻' };
let projets = [], boucle = 0;

export async function sauver(projet) {
  projet.modifieLe = Date.now();
  try { await ecrireProjet(projet); return true; } catch (e) { signalerErreur(e); return false; }
}
export function signalerErreur(e) {
  console.warn('Sauvegarde impossible', e);
  toast(erreurQuota(e) ? 'Plus de place sur l’appareil : cette création n’est pas enregistrée. Supprime une ancienne création ou des photos, ou sauvegarde-la dans un fichier.' : 'La sauvegarde a échoué. Par sécurité, sauvegarde ta création dans un fichier.', { alerte: true, duree: 9000 });
}

export function quitterAccueil() { cancelAnimationFrame(boucle); }

export async function afficherAccueil(racine, ouvrir) {
  quitterAccueil();
  projets = (await listerProjets()).sort((a, b) => b.modifieLe - a.modifieLe);
  const vitrine = projets[0], etageres = el('div', { class: 'etageres' });
  const fichier = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Fichier de sauvegarde à restaurer', async onchange() { const f = fichier.files[0]; fichier.value = ''; if (f) restaurer(f); } });
  racine.replaceChildren(...[
    el('header', { class: 'rideau' },
      el('div', { class: 'enseigne' }, el('h1', {}, 'Fabobine'), el('p', {}, 'Fabrique tes films et tes séries animés')),
      vitrine && ecran(vitrine),
      !estInstallee() && el('p', { class: 'installe' }, el('a', { class: 'btn', href: 'installer.html', onclick(e) { if (installationDirecte()) { e.preventDefault(); installer(); } } }, 'Installer l’application'))),
    !persistant && el('p', { class: 'bandeau-alerte', role: 'alert' }, 'Ton navigateur bloque la sauvegarde (navigation privée ?). Tes créations disparaîtront à la fermeture : garde-les dans un fichier.'),
    el('section', { class: 'machine', 'aria-labelledby': 't-machine' }, el('h2', { id: 't-machine' }, 'La machine à histoires'), el('p', { class: 'chapeau' }, 'Règle les quatre images, ou laisse faire le hasard. Elle écrit les scènes, les dialogues et choisit la musique. Tout reste modifiable.'),
      machine({ async surFabrique(choix, o) { await creer(fabriquer(choix, o), true); } })),
    el('section', { 'aria-labelledby': 't-creations' }, el('div', { class: 'titre-section' }, el('h2', { id: 't-creations' }, 'Mes créations'), el('div', { class: 'rangee' }, bouton('Nouvelle', () => nouvelle(), { ico: 'plus', classe: 'principal' }), bouton('Restaurer un fichier', () => fichier.click(), {}), fichier)), etageres),
    el('section', { 'aria-labelledby': 't-modeles' }, el('h2', { id: 't-modeles' }, 'Partir d’un modèle'), el('div', { class: 'modeles' }, Object.values(MODELES_PROJET).map(carteModele))),
    el('footer', {}, el('p', {}, 'Gratuit, sans compte et sans publicité. Tes créations et tes photos restent sur cet appareil : rien n’est envoyé.'),
      el('p', {}, 'Elles disparaissent si tu effaces les données du navigateur. Pense à les sauvegarder dans un fichier.'),
      el('p', {}, 'La machine à histoires assemble des textes écrits à l’avance selon des règles ; tout se passe dans ton navigateur.'), el('p', {}, el('a', { href: '../' }, 'Voir aussi le jeu Nexus Frontier'))),
  ].filter(Boolean));
  remplirEtageres();

  function remplirEtageres() {
    const vides = { film: 'Ton premier film sera affiché ici.', serie: 'Une série garde ses personnages d’un épisode à l’autre.', court: 'Un message, une blague, une annonce : quelques secondes suffisent.' };
    const pluriels = { film: 'Films', serie: 'Séries', court: 'Vidéos courtes' };
    etageres.replaceChildren(...Object.keys(TYPES).map((type) => {
      const l = projets.filter((p) => p.type === type);
      return el('div', { class: 'etagere' }, el('h3', {}, pluriels[type], el('span', { class: 'compte' }, ` ${l.length}`)), l.length ? el('ul', { class: 'affiches' }, l.map(carte)) : el('div', { class: 'vide' }, el('p', {}, vides[type]), bouton(`Créer ${type === 'film' ? 'un film' : type === 'serie' ? 'une série' : 'une vidéo'}`, () => nouvelle(type), { ico: 'plus' })));
    }));
  }
  function carte(p) {
    const c = el('canvas', { width: 300, height: 450, 'aria-hidden': 'true' });
    chargerImages(p).then((i) => dessinerAffiche(c, p, i));
    const n = p.episodes.length;
    return el('li', {}, el('button', { type: 'button', class: 'affiche', onclick: () => fiche(p) }, c, el('span', { class: 'nom' }, p.titre), el('span', { class: 'detail' }, p.type === 'serie' ? `${n} épisode${n > 1 ? 's' : ''}` : minutes(construireSeance(p, p.episodes[0]).duree))));
  }

  function ecran(p) {
    const canvas = el('canvas', { role: 'img', 'aria-label': `Extrait de ${p.titre}` }), f = reglerCanvas(canvas, p.format, 0.75), ctx = canvas.getContext('2d'), s = construireSeance(p, p.episodes[0]);
    chargerImages(p).then((images) => {
      const env = { projet: p, images }, debut = performance.now(), depart = p.cartons.titre ? 0.6 : 0; let dernier = 0;
      const image = (n) => {
        if (!canvas.isConnected) return;
        if (n - dernier > 32 && !document.hidden && !document.querySelector('dialog[open]')) { dernier = n; dessinerInstant(ctx, s, (depart + (n - debut) / 1000) % s.duree, env, f.l, f.h); }
        boucle = requestAnimationFrame(image);
      };
      if (mouvementReduit()) dessinerInstant(ctx, s, Math.min(2.6, s.duree / 2), env, f.l, f.h); else boucle = requestAnimationFrame(image);
    });
    return el('div', { class: 'ecran' }, el('div', { class: 'toile' }, canvas), el('div', { class: 'sous-ecran' }, el('p', {}, p.titre), el('div', { class: 'rangee' }, bouton('Regarder', () => ouvrirCinema(p), { ico: 'lecture', classe: 'or' }), bouton('Modifier', () => ouvrir(p.id), { ico: 'crayon', classe: 'contour' }))));
  }

  function carteModele(m) {
    const c = el('canvas', { width: 320, height: 180, 'aria-hidden': 'true' }), p = m.creer(), s = p.episodes[0].scenes[Math.min(2, p.episodes[0].scenes.length - 1)], ctx = c.getContext('2d');
    ctx.scale(0.25, 0.25); dessinerScene(ctx, 1280, 720, s, 1.4, { projet: p, images: new Map() }, { edition: true });
    return el('button', { type: 'button', class: 'modele', onclick: () => creer(m.creer(), true) }, c, el('strong', {}, m.nom), el('span', {}, m.aide));
  }

  async function creer(projet, modifier) { if (await sauver(projet) || modifier) { if (modifier) ouvrir(projet.id, projet.episodes[0].id, projet); else afficherAccueil(racine, ouvrir); } }

  function nouvelle(type = 'film') {
    let format = '16:9'; const titre = el('input', { type: 'text', maxLength: LIMITES.titre, placeholder: 'Le grand voyage', autocomplete: 'off' });
    const d = dialogue('Nouvelle création', el('form', { onsubmit(e) {
      e.preventDefault(); d.close();
      creer(creerProjet({ type, format, titre: titre.value.trim() || 'Sans titre', episodes: [creerEpisode({ musique: 'joyeuse', suivre: type === 'serie', scenes: [creerScene()] })] }), true);
    } }, champ('Titre', titre), el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Genre'), choixBoutons('Genre', TYPES, type, (v) => { type = v; })), el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Forme de l’image'), choixBoutons('Forme', FORMATS, format, (v) => { format = v; })), el('div', { class: 'actions' }, el('button', { class: 'btn principal' }, 'Créer')))); titre.focus();
  }
  async function restaurer(f) {
    try {
      const p = await lireFichierProjet(f);
      if (projets.some((x) => x.id === p.id)) { p.id = nouvelId(); p.titre = `${p.titre} (restauré)`.slice(0, LIMITES.titre); }
      if (await sauver(p)) { await afficherAccueil(racine, ouvrir); toast(`« ${p.titre} » est de retour.`); }
    } catch (e) { toast(e.message, { alerte: true, duree: 8000 }); }
  }

  /** La fiche d'une création : regarder, modifier, exporter, ranger. */
  function fiche(p) {
    const corps = el('div'); let bouge = false;
    const d = dialogue(p.titre, corps, { classe: 'fiche', surFerme() { if (bouge) afficherAccueil(racine, ouvrir); } });
    const vers = (epId) => { bouge = false; d.close(); ouvrir(p.id, epId); };
    const change = async () => { bouge = true; if (await sauver(p)) dessine(); };
    const rend = () => {
      const f = fichierProjet(p); telecharger(f); toast('Fichier de sauvegarde créé. Garde-le en lieu sûr.', partagePossible(f) ? { action: { texte: 'Partager', faire: () => partager(f, p.titre) } } : {});
    };
    function dessine() {
      d.querySelector('h2').textContent = p.titre;
      const affiche = el('canvas', { width: 300, height: 450, 'aria-hidden': 'true' }); chargerImages(p).then((i) => dessinerAffiche(affiche, p, i));
      const eps = episodesTries(p), serie = p.type === 'serie';
      corps.replaceChildren(el('div', { class: 'fiche-haut' }, affiche, el('div', { class: 'fiche-actions' },
        bouton(serie && eps.length > 1 ? 'Tout regarder' : 'Regarder', () => ouvrirCinema(p), { ico: 'lecture', classe: 'principal' }),
        !serie && bouton('Modifier', () => vers(p.episodes[0].id), { ico: 'crayon' }), !serie && bouton('Fabriquer la vidéo', () => ouvrirExport(p, p.episodes[0]), { ico: 'telecharger' }),
        p.distribution.length > 0 && el('ul', { class: 'troupe', 'aria-label': 'Distribution' }, p.distribution.slice(0, 8).map((r) => el('li', {}, portrait(r, 48), r.nom))))),
      ...(serie ? [listeEpisodes(eps)] : []),
      el('div', { class: 'outils' }, bouton('Renommer', async () => { const t = await demander('Renommer', 'Nouveau titre', p.titre, LIMITES.titre); if (t) { p.titre = t; change(); } }, { ico: 'crayon', classe: 'mini' }),
        bouton('Dupliquer', async () => { const c = copierProjet(p); if (await sauver(c)) { bouge = true; d.close(); toast('Copie créée.'); } }, { ico: 'copie', classe: 'mini' }),
        bouton('Sauvegarder dans un fichier', rend, { ico: 'telecharger', classe: 'mini' }),
        bouton('Supprimer', async () => { if (await confirmer(`Supprimer « ${p.titre} » ?`, 'Cette création sera effacée de cet appareil. On ne peut pas revenir en arrière.', 'Supprimer')) { try { await supprimerProjet(p.id); bouge = true; d.close(); toast('Création supprimée.'); } catch (e) { signalerErreur(e); } } }, { ico: 'corbeille', classe: 'mini danger-texte' })));
    }
    function listeEpisodes(eps) {
      const saisons = [...new Set(eps.map((e) => e.saison))];
      return el('div', { class: 'episodes' }, saisons.map((s) => [el('h3', {}, `Saison ${s}`), el('ol', {}, eps.filter((e) => e.saison === s).map((e) => el('li', {},
        el('div', { class: 'ep-titre' }, el('strong', {}, `Épisode ${e.numero}`), el('span', {}, e.titre || 'Sans titre')),
        el('div', { class: 'rangee' }, bouton('', () => ouvrirCinema(p, e.id), { ico: 'lecture', titre: `Regarder l’épisode ${e.numero}`, classe: 'rond' }), bouton('', () => vers(e.id), { ico: 'crayon', titre: `Modifier l’épisode ${e.numero}`, classe: 'rond' }),
          bouton('', () => ouvrirExport(p, e), { ico: 'telecharger', titre: `Fabriquer la vidéo de l’épisode ${e.numero}`, classe: 'rond' }),
          eps.length > 1 && bouton('', async () => { if (await confirmer(`Supprimer l’épisode ${e.numero} ?`, `« ${e.titre || 'Sans titre'} » sera effacé pour toujours.`, 'Supprimer')) { p.episodes = p.episodes.filter((x) => x !== e); change(); } }, { ico: 'corbeille', titre: `Supprimer l’épisode ${e.numero}`, classe: 'rond' })))))]),
      bouton('Ajouter un épisode', () => ajouterEpisode(p, vers), { ico: 'plus', classe: 'principal' }));
    }
    dessine();
  }

  function ajouterEpisode(p, vers) {
    if (p.episodes.length >= LIMITES.episodes) { toast(`Une série peut avoir ${LIMITES.episodes} épisodes au maximum.`, { alerte: true }); return; }
    const derniere = Math.max(...p.episodes.map((e) => e.saison)); let saison = derniere;
    const placer = () => ({ saison, numero: 1 + Math.max(0, ...p.episodes.filter((e) => e.saison === saison).map((e) => e.numero)) });
    const finir = async (e) => { p.episodes.push(e); if (await sauver(p)) { d.close(); vers(e.id); } else p.episodes.pop(); };
    const eps = episodesTries(p), dernier = eps[eps.length - 1];
    const d = dialogue('Nouvel épisode', [
      el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Saison'), choixBoutons('Saison', { [derniere]: `Saison ${derniere}`, [derniere + 1]: `Commencer la saison ${derniere + 1}` }, String(derniere), (v) => { saison = +v; })),
      el('p', {}, 'La distribution revient toute seule : ', el('strong', {}, p.distribution.map((r) => r.nom).join(', ') || 'aucun personnage pour l’instant'), '.'),
      el('h3', {}, 'Écrit par la machine'), machine({ episode: true, surFabrique: (choix) => finir(episodeSuivant(p, choix, { ...placer(), suivre: true })) }),
      el('h3', {}, 'Ou à la main'), el('div', { class: 'rangee' },
        bouton('Épisode vide', () => finir(creerEpisode({ ...placer(), musique: dernier.musique, suivre: true, scenes: [creerScene({ elements: p.distribution.slice(0, 2).map((r, i) => creerPerso(r, { x: 0.32 + i * 0.36, miroir: i === 1 })) })] })), { ico: 'plus' }),
        bouton('Copie du dernier épisode', () => finir({ ...copierEpisode(dernier), ...placer(), titre: '' }), { ico: 'copie' })),
    ], { classe: 'large' });
  }
}

/** Les quatre rouleaux. episode : la distribution existe déjà, on ne choisit pas de héros. */
function machine({ episode = false, surFabrique }) {
  const choix = tirageComplet(); let type = 'film', format = '16:9', occupe = false;
  const heros = Object.fromEntries(Object.entries(MODELES).map(([k, m]) => [k, m.nom]));
  const dessins = {
    genre: (c, L) => emoji(c, L, EMOJI_GENRE[choix.genre], '#7c61d9'), probleme: (c, L) => emoji(c, L, PROBLEMES[choix.probleme].objet, '#ef5d74'),
    lieu(c, L) { c.save(); c.scale(L / 720, L / 720); dessinerDecor(c, 720, 720, 1, choix.lieu, 'jour'); c.restore(); },
    modele(c, L) { c.fillStyle = '#2fa39a'; c.fillRect(0, 0, L, L); const m = portraitSur(choix.modele); c.drawImage(m, 0, 0, L, L); },
  };
  function emoji(c, L, e, fond) { c.fillStyle = fond; c.fillRect(0, 0, L, L); c.font = `${L * 0.56}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e, L / 2, L * 0.54); }
  function portraitSur(m) { return portrait({ modele: m }, 90); }
  const rouleaux = {}, tables = { genre: ['Genre', GENRES], modele: ['Héros', heros], lieu: ['Lieu', LIEUX], probleme: ['Problème', PROBLEMES] };
  if (episode) delete tables.modele;
  const nom = el('input', { type: 'text', maxLength: LIMITES.nom, value: choix.nom, autocomplete: 'off', oninput() { choix.nom = nom.value; nomChoisi = true; } });
  const accord = liste({ f: 'Elle', m: 'Il' }, choix.accord, (v) => { choix.accord = v; }); let nomChoisi = false;
  const maj = (cle) => { const r = rouleaux[cle]; r.select.value = choix[cle]; dessins[cle](r.canvas.getContext('2d'), r.canvas.width); };
  const changer = (cle, v) => {
    choix[cle] = v; maj(cle);
    if (cle === 'modele') { choix.accord = MODELES[v].genre; accord.value = choix.accord; if (!nomChoisi || !nom.value.trim()) { choix.nom = nom.value = prenomPour(v); nomChoisi = false; } }
  };
  const vues = Object.entries(tables).map(([cle, [libelle, table]]) => {
    const canvas = el('canvas', { width: 220, height: 220, 'aria-hidden': 'true' }), select = liste(table, choix[cle], (v) => changer(cle, v), { 'aria-label': libelle });
    rouleaux[cle] = { canvas, select }; const cles = Object.keys(table), pas = (n) => changer(cle, cles[(cles.indexOf(choix[cle]) + n + cles.length) % cles.length]);
    return el('div', { class: 'rouleau' }, el('span', { class: 'etiquette', 'aria-hidden': 'true' }, libelle), el('div', { class: 'fenetre' }, bouton('', () => pas(-1), { ico: 'gauche', titre: `${libelle} : précédent`, classe: 'rond' }), canvas, bouton('', () => pas(1), { ico: 'droite', titre: `${libelle} : suivant`, classe: 'rond' })), select);
  });
  const fabriquerIci = async () => { choix.nom = nom.value; await surFabrique({ ...choix }, { type, format }); };
  const lancer = async (surprise) => {
    if (occupe) return; occupe = true; bloc.classList.add('tourne');
    try {
      if (surprise) {
        const nomVoulu = nomChoisi ? nom.value : '';
        for (let i = 0; i < (mouvementReduit() ? 1 : 11); i++) { Object.assign(choix, tirageComplet()); for (const c of Object.keys(rouleaux)) maj(c); if (!mouvementReduit()) await new Promise((r) => setTimeout(r, 45 + i * 11)); }
        if (nomVoulu.trim()) choix.nom = nomVoulu; nom.value = choix.nom; accord.value = choix.accord;
        if (!mouvementReduit()) await new Promise((r) => setTimeout(r, 450));
      }
      await fabriquerIci();
    } finally { occupe = false; bloc.classList.remove('tourne'); }
  };
  const bloc = el('div', { class: `tirage${episode ? ' trois' : ''}` }, el('div', { class: 'rouleaux' }, vues),
    !episode && el('div', { class: 'reglages-machine' }, champ('Prénom du héros', nom), champ('Accorder avec', accord), champ('Fabriquer', liste({ film: 'Un film', serie: 'Une série (épisode 1)', court: 'Une vidéo courte' }, type, (v) => { type = v; })), champ('Forme', liste(FORMATS, format, (v) => { format = v; }))),
    el('div', { class: 'leviers' }, bouton('Surprise !', () => lancer(true), { ico: 'de', classe: 'surprise' }), bouton(episode ? 'Écrire l’épisode' : 'Fabriquer l’histoire', () => lancer(false), { ico: 'baguette', classe: 'principal' })));
  for (const c of Object.keys(rouleaux)) maj(c);
  return bloc;
}
