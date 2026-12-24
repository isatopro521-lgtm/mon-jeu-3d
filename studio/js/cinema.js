// La salle de cinéma : lecture plein écran, épisodes à la suite, et la fabrique du fichier vidéo.
import { el, bouton, icone, dialogue, choixBoutons, minutes, toast, partagePossible, partager, telecharger, champ, liste } from './ui.js';
import { Lecteur, reglerCanvas } from './lecteur.js';
import { construireSeance } from './seance.js';
import { episodesTries, FORMATS } from './projet.js';
import { chargerImages, nomFichier } from './stockage.js';
import { exporter, formatsPossibles, QUALITES } from './export.js';
import { appareil } from './installation.js';

export async function ouvrirCinema(projet, episodeId = null) {
  const env = { projet, images: await chargerImages(projet) }, episodes = episodesTries(projet);
  let i = Math.max(0, episodes.findIndex((e) => e.id === episodeId)), glisse = false;
  const canvas = el('canvas', { 'aria-label': `Film : ${projet.titre}`, role: 'img', onclick: () => lecteur.basculer() }); reglerCanvas(canvas, projet.format);
  const barre = el('input', { type: 'range', min: 0, step: 0.05, value: 0, 'aria-label': 'Position dans le film', oninput() { glisse = true; lecteur.aller(+barre.value); glisse = false; } });
  const temps = el('span', { class: 'temps' }), titre = el('p', { class: 'cine-titre' });
  const jouer = bouton('', () => lecteur.basculer(), { ico: 'lecture', titre: 'Lecture' });
  const prec = bouton('', () => aller(i - 1), { ico: 'precedent', titre: 'Épisode précédent' }), suiv = bouton('', () => aller(i + 1), { ico: 'suivant', titre: 'Épisode suivant' });
  const muet = bouton('', () => { lecteur.muet = !lecteur.muet; muet.replaceChildren(icone(lecteur.muet ? 'muet' : 'son')); muet.setAttribute('aria-pressed', lecteur.muet); if (lecteur.joue) { lecteur.pause(); lecteur.jouer(); } }, { ico: 'son', titre: 'Couper le son' });
  const plein = bouton('', () => { if (document.fullscreenElement) document.exitFullscreen(); else d.requestFullscreen?.().catch(() => {}); }, { ico: 'plein', titre: 'Plein écran' });
  const d = el('dialog', { class: 'cinema', 'aria-label': `Lecture de ${projet.titre}` }, el('div', { class: 'cine-haut' }, titre, bouton('', () => d.close(), { ico: 'fermer', titre: 'Fermer' })), el('div', { class: 'cine-ecran' }, canvas), el('div', { class: 'cine-bas' }, episodes.length > 1 && prec, jouer, episodes.length > 1 && suiv, barre, temps, muet, document.fullscreenEnabled && plein));
  const lecteur = new Lecteur(canvas, {
    surTemps(t) { if (!glisse) barre.value = t; temps.textContent = `${minutes(t)} / ${minutes(lecteur.seance.duree)}`; barre.setAttribute('aria-valuetext', minutes(t)); },
    surEtat(j) { jouer.replaceChildren(icone(j ? 'pause' : 'lecture')); jouer.setAttribute('aria-label', j ? 'Pause' : 'Lecture'); d.classList.toggle('joue', j); },
    surFin() { if (i < episodes.length - 1) aller(i + 1); }, // les épisodes s'enchaînent
  });
  function aller(n) {
    i = Math.min(episodes.length - 1, Math.max(0, n)); const e = episodes[i];
    lecteur.charger(construireSeance(projet, e), env); barre.max = lecteur.seance.duree; lecteur.surTemps(0);
    titre.textContent = projet.type === 'serie' ? `${projet.titre} · S${e.saison} É${e.numero}${e.titre ? ` · ${e.titre}` : ''}` : projet.titre;
    prec.disabled = i === 0; suiv.disabled = i === episodes.length - 1; lecteur.dessiner(); lecteur.jouer();
  }
  d.addEventListener('keydown', (e) => {
    if (e.target === barre) return;
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); lecteur.basculer(); }
    if (e.code === 'ArrowRight') lecteur.aller(lecteur.t + 3); if (e.code === 'ArrowLeft') lecteur.aller(lecteur.t - 3);
  });
  return new Promise((ok) => {
    d.addEventListener('close', () => { if (document.fullscreenElement) document.exitFullscreen(); lecteur.detruire(); d.remove(); ok(); });
    document.body.append(d); d.showModal(); jouer.focus(); aller(i);
  });
}

const poids = (o) => (o > 1e6 ? `${(o / 1e6).toFixed(1).replace('.', ',')} Mo` : `${Math.ceil(o / 1e3)} Ko`);

export async function ouvrirExport(projet, episode) {
  const f = formatsPossibles(), env = { projet, images: await chargerImages(projet) }, seance = construireSeance(projet, episode);
  const corps = el('div'); let annulation = null, urlVideo = null;
  const nom = nomFichier(projet.type === 'serie' ? `${projet.titre} s${episode.saison} e${episode.numero}` : projet.titre);
  const d = dialogue('Fabriquer la vidéo', corps, {
    classe: 'export', surFerme() { annulation?.abort(); if (urlVideo) URL.revokeObjectURL(urlVideo); },
    fermable: () => { if (annulation) toast('La vidéo est en cours. Touche « Annuler » pour arrêter.'); return !annulation; },
  });
  if (!f.mp4.length && !f.webm.length) {
    corps.append(el('p', { class: 'alerte' }, 'Ce navigateur ne sait pas fabriquer de fichier vidéo.'), el('p', {}, 'Ouvre Fabobine avec une version récente de Safari, Chrome, Edge ou Firefox. Pour emporter ta création là-bas, utilise « Sauvegarder dans un fichier » puis « Restaurer un fichier ».'));
    return d;
  }
  let choix = 'auto', qualite = 'hd';
  accueil();

  function accueil() {
    corps.replaceChildren(...[
      el('p', {}, `Durée : ${minutes(seance.duree)}. L’enregistrement se fait en direct, il prend donc le même temps.`),
      el('p', { class: 'alerte' }, 'Garde cette page ouverte et l’écran allumé jusqu’à la fin. Si tu changes d’onglet, l’enregistrement se met en pause.'),
      f.mp4.length && f.webm.length ? champ('Type de fichier', liste({ auto: 'Automatique (MP4 d’abord)', mp4: 'MP4', webm: 'WebM' }, choix, (v) => { choix = v; })) : el('p', { class: 'aide' }, f.mp4.length ? 'Ce navigateur fabrique des fichiers MP4.' : 'Ce navigateur fabrique des fichiers WebM (pas de MP4). Ils se lisent sur Android et ordinateur ; pour l’iPhone, exporte plutôt depuis Safari.'),
      el('div', { class: 'champ' }, el('span', { class: 'etiquette' }, 'Qualité'), choixBoutons('Qualité', QUALITES, qualite, (v) => { qualite = v; })),
      el('div', { class: 'actions' }, bouton('Fabriquer la vidéo', lancer, { ico: 'telecharger', classe: 'principal' })),
    ]);
  }

  async function lancer() {
    annulation = new AbortController();
    const canvas = el('canvas', { class: 'apercu-export', 'aria-hidden': 'true' }), jauge = el('progress', { max: 1, value: 0, 'aria-label': 'Progression' }), etat = el('p', { role: 'status' }, 'Démarrage…');
    let palier = -1;
    corps.replaceChildren(canvas, jauge, etat, el('p', { class: 'aide' }, 'On n’entend rien pendant l’enregistrement, c’est normal : le son part dans la vidéo.'), el('div', { class: 'actions' }, bouton('Annuler', () => annulation?.abort(), { classe: 'discret' })));
    try {
      const r = await exporter({
        seance, env, canvas, choix, qualite, signal: annulation.signal,
        surProgres(k) { jauge.value = k; const s = Math.ceil((1 - k) * seance.duree); if (s !== palier) { palier = s; etat.textContent = `${Math.round(k * 100)} % · encore ${minutes(s)}`; } },
        surPause(p) { etat.textContent = p ? 'En pause : la page est cachée.' : 'C’est reparti !'; if (!p) toast('L’enregistrement était en pause pendant ton absence. Il continue.'); },
      });
      annulation = null; if (d.isConnected) resultat(r);
    } catch (e) {
      const annule = annulation?.signal.aborted; annulation = null; if (!d.isConnected) return;
      accueil(); if (annule) toast('Enregistrement annulé.'); else corps.prepend(el('p', { class: 'alerte', role: 'alert' }, e.message));
    }
  }

  function resultat(r) {
    const fichier = new File([r.blob], `${nom}.${r.format}`, { type: `video/${r.format}` }), ios = appareil().ios, partage = partagePossible(fichier);
    urlVideo = URL.createObjectURL(r.blob);
    const compatible = r.format === 'mp4' && /avc1/.test(r.type) && /mp4a/.test(r.type), generique = r.format === 'mp4' && !/codecs/.test(r.type);
    const f1 = FORMATS[projet.format], e = QUALITES[qualite].echelle, taille = [f1.l, f1.h].map((x) => Math.round(x * e / 2) * 2).join(' × ');
    const boutonPartage = partage && bouton(ios ? 'Enregistrer ou partager' : 'Partager', () => partager(fichier, projet.titre), { ico: 'partager', classe: ios ? 'principal' : '' });
    const boutonFichier = bouton('Télécharger', () => { telecharger(fichier); toast('Téléchargement lancé. Regarde dans tes téléchargements.'); }, { ico: 'telecharger', classe: ios && partage ? '' : 'principal' });
    corps.replaceChildren(...[
      el('video', { src: urlVideo, controls: true, playsInline: true, 'aria-label': 'Ta vidéo terminée' }),
      el('p', { class: 'reussite' }, `Ta vidéo est prête : ${r.format === 'mp4' ? 'MP4' : 'WebM'}, ${taille}, ${minutes(r.duree)}, ${poids(r.blob.size)}.`),
      r.format === 'webm' && el('p', { class: 'aide' }, 'Le WebM se lit sur Android et ordinateur, mais pas partout sur iPhone. Pour un MP4, exporte depuis Safari ou une version récente de Chrome.'),
      r.format === 'mp4' && !compatible && !generique && el('p', { class: 'aide' }, /opus/i.test(r.type) ? 'Le son de ce MP4 est au format Opus : certains appareils ou messageries peuvent lire la vidéo sans le son. Vérifie avant de l’envoyer.' : 'Certains appareils peuvent refuser l’encodage de ce MP4. Vérifie qu’il se lit bien avant de l’envoyer.'),
      generique && el('p', { class: 'aide' }, 'Le navigateur n’a pas précisé l’encodage de ce MP4. Vérifie qu’il se lit bien avant de l’envoyer.'),
      r.cadence < 14 && el('p', { class: 'alerte' }, `L’appareil a eu du mal à suivre (environ ${Math.round(r.cadence)} images par seconde). La qualité légère sera plus fluide.`),
      el('div', { class: 'actions' }, ios ? [boutonPartage, boutonFichier] : [boutonFichier, boutonPartage]),
      el('p', { class: 'aide' }, ios ? 'Sur iPhone ou iPad : « Enregistrer ou partager », puis « Enregistrer la vidéo » pour la mettre dans Photos.' : 'Si rien ne se télécharge, lis la vidéo ci-dessus puis passe par son menu.'),
      bouton('Recommencer avec d’autres réglages', () => { URL.revokeObjectURL(urlVideo); urlVideo = null; accueil(); }, { classe: 'lien' }),
    ].filter(Boolean));
  }
  return d;
}
