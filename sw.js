// Service worker de NEXUS FRONTIER : rend le jeu installable et jouable hors ligne.
// - index.html / navigation : réseau d'abord (pour recevoir les mises à jour), cache si hors ligne ;
// - autres fichiers du jeu : cache d'abord ;
// - jamais de cache pour les autres domaines (classement en ligne) ni pour les requêtes POST.
// La version est remplacée par le SHA du commit lors de la publication (workflow « Publier le jeu »).
// En local, le marqueur reste tel quel : on passe alors en « réseau d'abord » partout pour ne pas
// servir de vieux fichiers pendant le développement.

const VERSION = '__VERSION__';
const EN_DEVELOPPEMENT = VERSION.startsWith('__');
const PREFIXE = 'nexus-frontier-';
const CACHE = PREFIXE + VERSION;

// Chemins relatifs à l'emplacement de sw.js (le site est servi sous /mon-jeu-3d/ sur GitHub Pages)
const FICHIERS = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'confidentialite.html',
  'credits.html',
  'film.html',
  'src/main.js',
  'src/audio.js',
  'src/ciel.js',
  'src/config.js',
  'src/decor.js',
  'src/effects.js',
  'src/enemies.js',
  'src/film.js',
  'src/film-musique.js',
  'src/film-voix.js',
  'src/grenades.js',
  'src/hud.js',
  'src/installation.js',
  'src/modeles.js',
  'src/partage.js',
  'src/pickups.js',
  'src/player.js',
  'src/postprocess.js',
  'src/qualite.js',
  'src/scores.js',
  'src/tempete.js',
  'src/textures.js',
  'src/touch.js',
  'src/utils.js',
  'src/weapons.js',
  'src/world.js',
  'lib/three/three.module.min.js',
  'lib/three/addons/controls/PointerLockControls.js',
  'lib/three/addons/loaders/GLTFLoader.js',
  'lib/three/addons/utils/BufferGeometryUtils.js',
  'lib/three/addons/utils/SkeletonUtils.js',
  // Modèles 3D réalistes (voir CREDITS.md)
  'modeles/soldat.glb',
  'modeles/bras.glb',
  'modeles/fusil.glb',
  'modeles/pompe.glb',
  'modeles/pm-ennemi.glb',
  'modeles/fusil-ennemi.glb',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon-180.png',
  'icons/favicon-32.png',
  // Voix du film (répliques pré-enregistrées)
  'audio/film/voix-00.mp3',
  'audio/film/voix-01.mp3',
  'audio/film/voix-02.mp3',
  'audio/film/voix-03.mp3',
  'audio/film/voix-04.mp3',
  'audio/film/voix-05.mp3',
  'audio/film/voix-06.mp3',
  'audio/film/voix-07.mp3',
  'audio/film/voix-08.mp3',
  'audio/film/voix-09.mp3',
  'audio/film/voix-10.mp3',
  'audio/film/voix-11.mp3',
  'audio/film/voix-12.mp3',
  'audio/film/voix-13.mp3',
  'audio/film/voix-14.mp3',
  'audio/film/voix-15.mp3',
  'audio/film/voix-16.mp3',
  'audio/film/voix-17.mp3',
  'audio/film/voix-18.mp3',
  'audio/film/voix-19.mp3',
  'audio/film/voix-20.mp3',
  'audio/film/voix-21.mp3',
  'audio/film/voix-22.mp3',
  'audio/film/voix-23.mp3',
  'audio/film/voix-24.mp3',
  'audio/film/voix-25.mp3',
  'audio/film/voix-26.mp3',
  'audio/film/voix-27.mp3',
];

// Fabobine, le studio d'animation (dossier studio/). Liste à part : le zip itch.io n'a pas ce dossier, et une
// absence ici ne doit pas empêcher le jeu de fonctionner hors ligne.
const FICHIERS_STUDIO = [
  'studio/index.html',
  'studio/installer.html',
  'studio/studio.css',
  'studio/manifest.webmanifest',
  'studio/icones/logo.svg',
  'studio/icones/favicon-32.png',
  'studio/icones/apple-touch-icon-180.png',
  'studio/icones/icone-192.png',
  'studio/icones/icone-512.png',
  'studio/icones/icone-maskable-512.png',
  'studio/js/accueil.js',
  'studio/js/affiche.js',
  'studio/js/app.js',
  'studio/js/cinema.js',
  'studio/js/decors.js',
  'studio/js/dessin.js',
  'studio/js/editeur.js',
  'studio/js/export.js',
  'studio/js/histoires.js',
  'studio/js/installation.js',
  'studio/js/lecteur.js',
  'studio/js/modeles.js',
  'studio/js/musique.js',
  'studio/js/page-installer.js',
  'studio/js/persos.js',
  'studio/js/projet.js',
  'studio/js/rendu.js',
  'studio/js/seance.js',
  'studio/js/stockage.js',
  'studio/js/ui.js',
];

const urlIndex = new URL('index.html', self.registration.scope).href;
const urlRacine = new URL('./', self.registration.scope).href;
const urlStudio = new URL('studio/', self.registration.scope).href;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // le studio à part : s'il manque (zip itch.io), le jeu s'installe quand même
    await cache.addAll(FICHIERS_STUDIO.map((f) => new Request(f, { cache: 'reload' }))).catch(() => {});
    // 'reload' : ignore le cache HTTP du navigateur pour récupérer la toute dernière version
    await cache.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const noms = await caches.keys();
    await Promise.all(noms.filter((n) => n.startsWith(PREFIXE) && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const requete = e.request;
  if (requete.method !== 'GET') return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return; // classement en ligne, etc. : navigateur seul
  if (!requete.url.startsWith(self.registration.scope)) return;

  // « …/studio » sans barre finale : les chemins relatifs de la page seraient faux
  if (requete.mode === 'navigate' && url.href.split(/[?#]/)[0] === urlStudio.slice(0, -1)) {
    e.respondWith(Response.redirect(urlStudio + url.search)); return;
  }
  // Le studio passe par le réseau d'abord (fichiers légers) : jamais d'anciens modules avec une page neuve
  if (requete.mode === 'navigate' || url.href.startsWith(urlStudio) || url.href.split('?')[0] === urlIndex || EN_DEVELOPPEMENT) {
    e.respondWith(reseauDAbord(requete));
  } else {
    e.respondWith(cacheDAbord(requete));
  }
});

/** Clé de cache : la page d'accueil (avec ou sans ?debug, ?tactile…) est rangée sous index.html. */
function cle(requete) {
  const sansParam = requete.url.split('?')[0].split('#')[0];
  if (requete.mode === 'navigate' && (sansParam === urlRacine || sansParam === urlIndex)) return urlIndex;
  if (sansParam === urlStudio) return urlStudio + 'index.html';
  return sansParam === requete.url ? requete : sansParam;
}

async function reseauDAbord(requete) {
  const cache = await caches.open(CACHE);
  try {
    const reponse = await fetch(requete);
    if (reponse.ok && reponse.type === 'basic') cache.put(cle(requete), reponse.clone());
    return reponse;
  } catch (erreur) {
    const enCache = await cache.match(cle(requete), { ignoreSearch: true })
      ?? (requete.mode === 'navigate' && !requete.url.startsWith(urlStudio) ? await cache.match(urlIndex) : undefined);
    if (enCache) return enCache;
    throw erreur;
  }
}

async function cacheDAbord(requete) {
  const cache = await caches.open(CACHE);
  const enCache = await cache.match(requete, { ignoreSearch: true });
  if (enCache) return enCache;
  const reponse = await fetch(requete);
  if (reponse.ok && reponse.type === 'basic') cache.put(requete, reponse.clone());
  return reponse;
}
