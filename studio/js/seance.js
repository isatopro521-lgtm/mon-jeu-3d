// Transforme un épisode en « séance » : la liste minutée de tout ce qui passe à l'écran et des petites voix.
import { hachage, alea, caracteres, borne } from './dessin.js';
import { modeleDe } from './persos.js';

export const DUREE_TRANSITION = 0.6;
const DUREES_CARTON = { titre: 3.6, generique: 5, suivre: 3, fin: 6.5 };

/** Temps d'entrée d'un personnage qui arrive à pied. */
export const dureeEntree = (d) => Math.min(1.8, d * 0.35);

/** Qui parle quand, dans une scène : chacun son tour, au prorata de la longueur du texte. */
export function repliques(scene) {
  const d = scene.duree;
  const parleurs = scene.elements.filter((e) => e.type === 'perso' && e.replique.trim());
  if (!parleurs.length) return [];
  const entrees = parleurs.map((e) => (e.trajet === 'entre' ? dureeEntree(d) * 0.8 : e.trajet === 'traverse' ? d * 0.16 : 0.25));
  const debut = Math.min(d * 0.5, entrees[0]);
  const fin = parleurs.some((e) => e.trajet === 'traverse') ? d * 0.86 : parleurs.some((e) => e.trajet === 'sort') ? Math.max(d * 0.6, d - 1.6) : d - 0.2;
  const poids = parleurs.map((e) => e.replique.length + 14), total = poids.reduce((a, b) => a + b, 0);
  let t = debut;
  return parleurs.map((e, i) => { const f = t + (fin - debut) * poids[i] / total, r = { id: e.id, role: e.role, texte: e.replique, debut: t, fin: f }; t = f; return r; });
}

export function construireSeance(projet, episode) {
  const segments = [];
  let t = 0;
  const ajouter = (s) => { segments.push({ ...s, debut: t }); t += s.duree; };
  const carton = (type) => ajouter({ carton: type, duree: DUREES_CARTON[type], transition: 'fondu' });
  if (projet.cartons.titre) carton(projet.type === 'serie' ? 'generique' : 'titre');
  for (const scene of episode.scenes) ajouter({ scene, duree: scene.duree, transition: scene.transition, repliques: repliques(scene) });
  if (episode.suivre) carton('suivre');
  if (projet.cartons.fin) carton('fin');
  const voix = [];
  if (projet.voix) for (const s of segments) for (const r of s.repliques ?? []) {
    const role = projet.distribution.find((x) => x.id === r.role);
    if (!role) continue;
    const m = modeleDe(role), a = alea(hachage(r.texte + role.id));
    const base = m.voix * (0.92 + (hachage(role.nom) % 17) / 100);
    const n = borne(Math.round(caracteres(r.texte).length / 2.7), 2, Math.floor((r.fin - r.debut - 0.25) / 0.105));
    const question = /\?\s*$/.test(r.texte);
    for (let i = 0; i < n; i++) if (a() > 0.12) voix.push({ t: s.debut + r.debut + 0.12 + i * 0.105, f: base * (0.86 + a() * 0.34) * (question && i > n - 4 ? 1.3 : 1), onde: m.onde ?? 'triangle' });
  }
  return { projet, episode, segments, duree: t, musique: episode.musique, voix };
}

export function segmentA(seance, t) {
  let i = seance.segments.length - 1;
  while (i > 0 && seance.segments[i].debut > t) i--;
  return i;
}
