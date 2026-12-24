// Point d'entrée : passe de l'accueil à l'éditeur selon l'adresse (#/creation/<projet>/<épisode>).
import { afficherAccueil, quitterAccueil, sauver } from './accueil.js';
import { ouvrirEditeur } from './editeur.js';
import { projetExemple } from './modeles.js';
import { listerProjets, lireProjet, lireReglage, ecrireReglage } from './stockage.js';
import { activerHorsLigne } from './installation.js';
import { toast } from './ui.js';

const racine = document.getElementById('app');
let editeur = null, tour = 0, enMemoire = null;

const ouvrir = (id, ep, projet = null) => { enMemoire = projet; location.hash = `#/creation/${id}/${ep ?? ''}`; };

async function naviguer() {
  const jeton = ++tour, m = location.hash.match(/^#\/creation\/([\w-]+)(?:\/([\w-]*))?/);
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  if (editeur) { const e = editeur; editeur = null; await e.detruire(); if (jeton !== tour) return; }
  scrollTo(0, 0);
  if (m) {
    const projet = enMemoire?.id === m[1] ? enMemoire : await lireProjet(m[1]).catch(() => null); enMemoire = null;
    if (jeton !== tour) return;
    if (projet) {
      quitterAccueil(); document.body.dataset.page = 'editeur';
      const e = await ouvrirEditeur(racine, projet, m[2], { retour: () => { location.hash = '#/'; } });
      if (jeton !== tour) e.detruire(); else editeur = e; return;
    }
    toast('Cette création n’est plus sur cet appareil.', { alerte: true }); history.replaceState(null, '', '#/');
  }
  document.body.dataset.page = 'accueil'; await afficherAccueil(racine, ouvrir);
}

async function demarrer() {
  try {
    if (!lireReglage('deja-venu')) { if (!(await listerProjets()).length) await sauver(projetExemple()); ecrireReglage('deja-venu', '1'); }
    await naviguer(); addEventListener('hashchange', naviguer);
  } catch (e) {
    console.error(e); racine.replaceChildren(Object.assign(document.createElement('p'), { className: 'bandeau-alerte', textContent: 'Fabobine n’a pas pu démarrer. Recharge la page ; si le problème continue, essaie un navigateur plus récent.' }));
  }
}
if (new URLSearchParams(location.search).has('debug')) window.fabobine = { get editeur() { return editeur; }, lireProjet, listerProjets };
activerHorsLigne();
demarrer();
