// Le modèle de données : une création = un projet, avec sa distribution et un ou plusieurs épisodes.
// Tout ce qui vient du disque ou d'un fichier importé passe par normaliser().
import { borne } from './dessin.js';
import { DECORS } from './decors.js';
import { MODELES, ACTIONS, HUMEURS } from './persos.js';
import { AMBIANCES } from './musique.js';

export const VERSION = 1;
export const TYPES = { film: 'Film', serie: 'Série', court: 'Vidéo courte' };
export const FORMATS = {
  '16:9': { nom: 'Paysage 16:9', aide: 'télé, ordinateur', l: 1280, h: 720 },
  '9:16': { nom: 'Vertical 9:16', aide: 'téléphone, stories', l: 720, h: 1280 },
  '1:1': { nom: 'Carré 1:1', aide: 'publications', l: 720, h: 720 },
};
export const HEURES = { jour: 'Jour', soir: 'Soir', nuit: 'Nuit' };
export const TRANSITIONS = { coupe: 'Aucune', fondu: 'Fondu', glisse: 'Glissement', iris: 'Rond qui s’ouvre', volet: 'Volet' };
export const TRAJETS = { aucun: 'Reste en place', entre: 'Entre dans l’image', traverse: 'Traverse l’image', sort: 'Sort de l’image' };
export const STYLES_TEXTE = { titre: 'Grand titre', legende: 'Bandeau', bulle: 'Bulle' };
export const EFFETS_TEXTE = { pop: 'Rebond', machine: 'Machine à écrire', vague: 'Vague', glisse: 'Glisse', fondu: 'Fondu', aucun: 'Fixe' };
export const EFFETS_OBJET = { flotte: 'Flotte', rebondit: 'Rebondit', tourne: 'Tourne', pulse: 'Palpite', pluie: 'Pluie', aucun: 'Fixe' };

export const LIMITES = { scenes: 60, elements: 24, episodes: 120, distribution: 40, images: 60, titre: 80, texte: 240, nom: 30, dureeMin: 1, dureeMax: 20 };

export const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

export function creerScene(options = {}) {
  return { id: nouvelId(), decor: 'campagne', heure: 'jour', couleur: '#ff8fa3', fond: null, duree: 5, transition: 'fondu', elements: [], ...options };
}
export function creerRole(modele, nom, options = {}) {
  const m = MODELES[modele];
  return { id: nouvelId(), modele, nom: nom || m.nom, genre: m.genre, c1: m.c1, c2: m.c2, peau: m.peau ?? '#f2c19d', ...options };
}
export const creerPerso = (role, options = {}) => ({ id: nouvelId(), type: 'perso', role: role.id, x: 0.5, y: 0.84, taille: 1, miroir: false, action: 'repos', humeur: 'content', trajet: 'aucun', replique: '', ...options });
export const creerTexte = (texte, options = {}) => ({ id: nouvelId(), type: 'texte', texte, style: 'titre', effet: 'pop', couleur: '#ffffff', x: 0.5, y: 0.18, taille: 1, ...options });
export const creerObjet = (emoji, options = {}) => ({ id: nouvelId(), type: 'objet', emoji, effet: 'flotte', x: 0.5, y: 0.35, taille: 1, ...options });
export const creerPhoto = (image, options = {}) => ({ id: nouvelId(), type: 'photo', image, effet: 'flotte', x: 0.5, y: 0.4, taille: 1, ...options });
export const creerEpisode = (options = {}) => ({ id: nouvelId(), saison: 1, numero: 1, titre: '', musique: 'joyeuse', suivre: false, scenes: [], ...options });
export function creerProjet(options = {}) {
  const type = options.type ?? 'film', maintenant = Date.now();
  return {
    v: VERSION, id: nouvelId(), type, titre: 'Sans titre', auteur: '', format: '16:9', voix: true, volume: 0.7,
    cartons: { titre: type !== 'court', fin: type === 'film' }, creeLe: maintenant, modifieLe: maintenant,
    distribution: [], images: {}, episodes: [creerEpisode()], ...options,
  };
}

// --- Contrôle des données -------------------------------------------------------------------
const estObjet = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
const texte = (v, max, defaut = '') => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e]/g, '').slice(0, max) : defaut);
const nombre = (v, min, max, defaut) => (typeof v === 'number' && Number.isFinite(v) ? borne(v, min, max) : defaut);
const choix = (v, table, defaut) => (typeof v === 'string' && Object.hasOwn(table, v) ? v : defaut);
const couleur = (v, defaut) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : defaut);
const id = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : nouvelId());
const liste = (v, max) => (Array.isArray(v) ? v.filter(estObjet).slice(0, max) : []);
const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function normaliserElement(e, roles, images) {
  const base = { id: id(e.id), type: e.type, x: nombre(e.x, -0.2, 1.2, 0.5), y: nombre(e.y, -0.1, 1.2, 0.5), taille: nombre(e.taille, 0.3, 3, 1) };
  if (e.type === 'perso') {
    if (!roles.has(e.role)) return null;
    return { ...base, role: e.role, miroir: e.miroir === true, action: choix(e.action, ACTIONS, 'repos'), humeur: choix(e.humeur, HUMEURS, 'content'), trajet: choix(e.trajet, TRAJETS, 'aucun'), replique: texte(e.replique, LIMITES.texte) };
  }
  if (e.type === 'texte') return { ...base, texte: texte(e.texte, LIMITES.texte), style: choix(e.style, STYLES_TEXTE, 'titre'), effet: choix(e.effet, EFFETS_TEXTE, 'pop'), couleur: couleur(e.couleur, '#ffffff') };
  if (e.type === 'objet') return { ...base, emoji: texte(e.emoji, 16, '⭐') || '⭐', effet: choix(e.effet, EFFETS_OBJET, 'flotte') };
  if (e.type === 'photo') return Object.hasOwn(images, e.image) ? { ...base, image: e.image, effet: choix(e.effet, EFFETS_OBJET, 'flotte') } : null;
  return null;
}

/** Reconstruit un projet propre à partir de données quelconques. Lève une erreur si ce n'est pas un projet. */
export function normaliser(brut) {
  if (!estObjet(brut) || !Array.isArray(brut.episodes) || !brut.episodes.some((e) => estObjet(e) && Array.isArray(e.scenes))) throw new Error('Ce fichier n’est pas une création Fabobine.');
  if (typeof brut.v === 'number' && brut.v > VERSION) throw new Error('Cette création vient d’une version plus récente de Fabobine. Recharge la page puis réessaie.');
  const type = choix(brut.type, TYPES, 'film');
  const images = {};
  if (estObjet(brut.images)) for (const [cle, valeur] of Object.entries(brut.images).slice(0, LIMITES.images)) {
    if (/^[\w-]{1,40}$/.test(cle) && cle !== '__proto__' && typeof valeur === 'string' && valeur.length < 8e6 && IMAGE.test(valeur)) images[cle] = valeur;
  }
  const distribution = liste(brut.distribution, LIMITES.distribution).map((r) => {
    const modele = choix(r.modele, MODELES, 'fille'), m = MODELES[modele];
    return { id: id(r.id), modele, nom: texte(r.nom, LIMITES.nom, m.nom), genre: r.genre === 'm' || r.genre === 'f' ? r.genre : m.genre, c1: couleur(r.c1, m.c1), c2: couleur(r.c2, m.c2), peau: couleur(r.peau, m.peau ?? '#f2c19d') };
  });
  const roles = new Set(distribution.map((r) => r.id));
  let episodes = liste(brut.episodes, type === 'serie' ? LIMITES.episodes : 1).map((e) => ({
    id: id(e.id), saison: Math.round(nombre(e.saison, 1, 99, 1)), numero: Math.round(nombre(e.numero, 1, 999, 1)), titre: texte(e.titre, LIMITES.titre),
    musique: choix(e.musique, AMBIANCES, 'joyeuse'), suivre: e.suivre === true,
    scenes: liste(e.scenes, LIMITES.scenes).map((s) => ({
      id: id(s.id), decor: choix(s.decor, DECORS, 'campagne'), heure: choix(s.heure, HEURES, 'jour'), couleur: couleur(s.couleur, '#ff8fa3'),
      fond: typeof s.fond === 'string' && Object.hasOwn(images, s.fond) ? s.fond : null,
      duree: nombre(s.duree, LIMITES.dureeMin, LIMITES.dureeMax, 5), transition: choix(s.transition, TRANSITIONS, 'fondu'),
      elements: liste(s.elements, LIMITES.elements).map((x) => normaliserElement(x, roles, images)).filter(Boolean),
    })),
  }));
  for (const e of episodes) if (!e.scenes.length) e.scenes.push(creerScene());
  // identifiants en double (fichier modifié à la main) : on les remplace
  const vus = new Set(), unique = (o) => { if (vus.has(o.id)) o.id = nouvelId(); vus.add(o.id); };
  for (const e of episodes) { unique(e); for (const s of e.scenes) { unique(s); s.elements.forEach(unique); } }
  const maintenant = Date.now();
  return {
    v: VERSION, id: id(brut.id), type, titre: texte(brut.titre, LIMITES.titre, 'Sans titre'), auteur: texte(brut.auteur, LIMITES.titre),
    format: choix(brut.format, FORMATS, '16:9'), voix: brut.voix !== false, volume: nombre(brut.volume, 0, 1, 0.7),
    cartons: { titre: brut.cartons?.titre === true, fin: brut.cartons?.fin === true },
    creeLe: nombre(brut.creeLe, 0, 8.64e15, maintenant), modifieLe: nombre(brut.modifieLe, 0, 8.64e15, maintenant), distribution, images, episodes,
  };
}

/** Copie d'une scène ou d'un épisode, avec de nouveaux identifiants. */
export function copierScene(s) { return { ...s, id: nouvelId(), elements: s.elements.map((e) => ({ ...e, id: nouvelId() })) }; }
export function copierEpisode(e) { return { ...e, id: nouvelId(), scenes: e.scenes.map(copierScene) }; }
export function copierProjet(p) {
  const c = structuredClone(p);
  return { ...c, id: nouvelId(), titre: `${p.titre} (copie)`.slice(0, LIMITES.titre), creeLe: Date.now(), modifieLe: Date.now() };
}

/** Oublie les photos qui ne servent plus. */
export function nettoyerImages(p) {
  const utiles = new Set();
  for (const e of p.episodes) for (const s of e.scenes) { if (s.fond) utiles.add(s.fond); for (const x of s.elements) if (x.type === 'photo') utiles.add(x.image); }
  for (const cle of Object.keys(p.images)) if (!utiles.has(cle)) delete p.images[cle];
}

export const episodesTries = (p) => [...p.episodes].sort((a, b) => a.saison - b.saison || a.numero - b.numero);
