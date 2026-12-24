// Sauvegarde sur l'appareil (IndexedDB). Sans IndexedDB, tout reste en mémoire et l'interface prévient.
import { normaliser } from './projet.js';

const BASE = 'fabobine', TABLE = 'projets';
const memoire = new Map();
let base = null, ouverture = null;

export let persistant = true;

const attendre = (req) => new Promise((ok, ko) => { req.onsuccess = () => ok(req.result); req.onerror = () => ko(req.error); });

function ouvrir() {
  ouverture ??= new Promise((ok) => {
    const echec = () => { persistant = false; ok(null); };
    try {
      const req = indexedDB.open(BASE, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(TABLE)) req.result.createObjectStore(TABLE, { keyPath: 'id' }); };
      req.onsuccess = () => {
        base = req.result;
        base.onversionchange = () => base.close();
        base.onclose = () => { base = null; ouverture = null; }; // le navigateur a fermé la base : on rouvrira
        ok(base);
      };
      req.onerror = echec; req.onblocked = echec;
    } catch { echec(); }
  });
  return ouverture;
}

function transaction(mode, action) {
  return ouvrir().then((b) => new Promise((ok, ko) => {
    const t = b.transaction(TABLE, mode), req = action(t.objectStore(TABLE));
    t.oncomplete = () => ok(req.result); t.onabort = () => ko(t.error ?? req.error); t.onerror = () => {};
  }));
}

export async function listerProjets() {
  if (!(await ouvrir())) return [...memoire.values()].map((p) => structuredClone(p));
  const bruts = await attendre(base.transaction(TABLE).objectStore(TABLE).getAll()), propres = [];
  for (const b of bruts) { try { propres.push(normaliser(b)); } catch (e) { console.warn('Création illisible ignorée', e); } }
  return propres;
}
export async function lireProjet(id) {
  const b = (await ouvrir()) ? await attendre(base.transaction(TABLE).objectStore(TABLE).get(id)) : structuredClone(memoire.get(id));
  return b ? normaliser(b) : null;
}

let file = Promise.resolve(); // une écriture à la fois, dans l'ordre
export function ecrireProjet(projet) {
  const copie = structuredClone(projet);
  const suite = file.then(async () => {
    if (!(await ouvrir())) { memoire.set(copie.id, copie); return; }
    await transaction('readwrite', (t) => t.put(copie));
  });
  file = suite.catch(() => {});
  return suite;
}
export function supprimerProjet(id) {
  const suite = file.then(async () => { if (!(await ouvrir())) { memoire.delete(id); return; } await transaction('readwrite', (t) => t.delete(id)); });
  file = suite.catch(() => {});
  return suite;
}
export const erreurQuota = (e) => e?.name === 'QuotaExceededError' || /quota/i.test(e?.message ?? '');

/** Demande au navigateur de ne pas effacer les créations quand l'appareil manque de place. */
export function demanderPersistance() { navigator.storage?.persist?.().catch(() => {}); }

export function lireReglage(cle, defaut = null) { try { return localStorage.getItem('fabobine.' + cle) ?? defaut; } catch { return defaut; } }
export function ecrireReglage(cle, valeur) { try { localStorage.setItem('fabobine.' + cle, valeur); } catch { /* sans gravité */ } }

// --- Photos ---------------------------------------------------------------------------------
/** Prépare les photos d'un projet pour le dessin : Map identifiant -> image chargée. */
export async function chargerImages(projet, deja = new Map()) {
  const images = new Map();
  await Promise.all(Object.entries(projet.images).map(async ([id, donnees]) => {
    if (deja.has(id)) { images.set(id, deja.get(id)); return; }
    const image = new Image(); image.src = donnees;
    try { await image.decode(); images.set(id, image); } catch { /* image abîmée : ignorée */ }
  }));
  return images;
}

/** Lit une photo choisie par l'utilisateur et la réduit, sans quitter l'appareil. */
export async function preparerPhoto(fichier, cote = 1280) {
  const url = URL.createObjectURL(fichier);
  try {
    const image = new Image(); image.src = url;
    try { await image.decode(); } catch { throw new Error('Cette image ne peut pas être lue par ton navigateur. Essaie une photo JPEG ou PNG.'); }
    const k = Math.min(1, cote / Math.max(image.naturalWidth, image.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(image.naturalWidth * k)); c.height = Math.max(1, Math.round(image.naturalHeight * k));
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(image, 0, 0, c.width, c.height);
    let transparente = false;
    if (/png|webp|gif|svg/.test(fichier.type)) { const d = ctx.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] < 250) { transparente = true; break; } }
    return transparente ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.84);
  } finally { URL.revokeObjectURL(url); }
}

// --- Fichiers de sauvegarde -------------------------------------------------------------------
export const nomFichier = (titre) => (titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'creation').slice(0, 60);
export function fichierProjet(projet) {
  return new File([JSON.stringify({ application: 'Fabobine', ...projet })], `${nomFichier(projet.titre)}.fabobine.json`, { type: 'application/json' });
}
export async function lireFichierProjet(fichier) {
  if (fichier.size > 80e6) throw new Error('Ce fichier est trop gros pour être une création Fabobine.');
  let brut; try { brut = JSON.parse(await fichier.text()); } catch { throw new Error('Ce fichier n’est pas une création Fabobine (il est illisible).'); }
  return normaliser(brut);
}
