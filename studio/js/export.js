// Export en vrai fichier vidéo, image + son, avec canvas.captureStream et MediaRecorder.
// L'enregistrement se fait en temps réel : un film d'une minute demande une minute.
import { dessinerInstant } from './rendu.js';
import { BandeSon, reveillerAudio } from './musique.js';
import { reglerCanvas } from './lecteur.js';

const MP4 = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.64001F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/mp4'];
const WEBM = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
export const QUALITES = { hd: { nom: 'HD (720p)', echelle: 1, debit: 5e6 }, legere: { nom: 'Légère (480p), pour un appareil lent', echelle: 2 / 3, debit: 2.5e6 } };

const possible = (t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } };
/** Formats que ce navigateur annonce savoir enregistrer. */
export function formatsPossibles() {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream || !(globalThis.AudioContext ?? globalThis.webkitAudioContext)) return { mp4: [], webm: [] };
  return { mp4: MP4.filter(possible), webm: WEBM.filter(possible) };
}

/** Regarde les premiers octets : c'est le contenu réel qui compte, pas ce qui était demandé. */
async function vraiFormat(blob) {
  const o = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  if (o[4] === 0x66 && o[5] === 0x74 && o[6] === 0x79 && o[7] === 0x70) return 'mp4';
  if (o[0] === 0x1a && o[1] === 0x45 && o[2] === 0xdf && o[3] === 0xa3) return 'webm';
  return null;
}

/** Les WebM enregistrés en direct n'indiquent pas leur durée : on l'ajoute pour que la barre de temps marche. */
export async function ajouterDureeWebm(blob, secondes) {
  const o = new Uint8Array(await blob.slice(0, 4096).arrayBuffer());
  const taille = (p) => { let n = 1, m = 0x80; while (n <= 8 && !(o[p] & m)) { n++; m >>= 1; } let v = o[p] & (m - 1), inconnue = v === m - 1; for (let i = 1; i < n; i++) { v = v * 256 + o[p + i]; if (o[p + i] !== 255) inconnue = false; } return { n, v, inconnue }; };
  const est = (p, ...ids) => ids.every((x, i) => o[p + i] === x);
  if (!est(0, 0x1a, 0x45, 0xdf, 0xa3)) return blob;
  const entete = taille(4); let p = 4 + entete.n + entete.v;
  if (!est(p, 0x18, 0x53, 0x80, 0x67)) return blob;
  const segment = taille(p + 4); if (!segment.inconnue) return blob; // tailles figées : ne rien décaler
  p += 4 + segment.n;
  while (p < o.length - 12) {
    if (est(p, 0x15, 0x49, 0xa9, 0x66)) {
      const info = taille(p + 4), debut = p + 4 + info.n, fin = debut + info.v; if (info.inconnue || fin > o.length) return blob;
      let echelle = 1e6;
      for (let q = debut; q < fin;) {
        const n = o[q] >= 0x80 ? 1 : o[q] >= 0x40 ? 2 : o[q] >= 0x20 ? 3 : 4, s = taille(q + n);
        if (n === 2 && est(q, 0x44, 0x89)) return blob; // durée déjà présente
        if (n === 3 && est(q, 0x2a, 0xd7, 0xb1)) { echelle = 0; for (let i = 0; i < s.v; i++) echelle = echelle * 256 + o[q + n + s.n + i]; }
        q += n + s.n + s.v;
      }
      const ajout = new Uint8Array(11), vue = new DataView(ajout.buffer); ajout.set([0x44, 0x89, 0x88]); vue.setFloat64(3, secondes * 1e9 / echelle);
      const total = info.v + 11, nouvelle = new Uint8Array(12); nouvelle.set([0x15, 0x49, 0xa9, 0x66, 0x01]); // taille écrite sur 8 octets
      for (let i = 0, v = total; i < 7; i++) { nouvelle[11 - i] = v % 256; v = Math.floor(v / 256); }
      return new Blob([blob.slice(0, p), nouvelle, ajout, blob.slice(debut)], { type: blob.type });
    }
    const n = o[p] >= 0x80 ? 1 : o[p] >= 0x40 ? 2 : o[p] >= 0x20 ? 3 : 4, s = taille(p + n); if (s.inconnue) return blob;
    p += n + s.n + s.v;
  }
  return blob;
}

/**
 * Enregistre la séance. choix : 'auto' | 'mp4' | 'webm'. signal : AbortSignal pour annuler.
 * Renvoie { blob, format, type, duree, cadence }.
 */
export async function exporter({ seance, env, canvas, choix = 'auto', qualite = 'hd', signal, surProgres = () => {}, surPause = () => {} }) {
  const f = formatsPossibles(), essais = choix === 'mp4' ? f.mp4 : choix === 'webm' ? f.webm : [...f.mp4, ...f.webm];
  if (!essais.length) throw new Error('Ce navigateur ne sait pas fabriquer de vidéo. Essaie avec une version récente de Safari, Chrome, Edge ou Firefox.');
  const audio = await reveillerAudio();
  if (audio?.state !== 'running') throw new Error('Le son n’a pas pu démarrer. Touche de nouveau « Fabriquer la vidéo ».');
  let veille = null;
  const garderAllume = async () => { try { veille = await navigator.wakeLock?.request('screen'); } catch { /* l'écran pourra s'éteindre */ } };
  await garderAllume();
  try {
    let derniere;
    for (const type of essais) {
      try { return await enregistrer({ type, audio, seance, env, canvas, qualite: QUALITES[qualite], signal, surProgres, surPause, garderAllume }); }
      catch (e) { if (signal?.aborted) throw e; derniere = e; console.warn('Export impossible en', type, e); }
    }
    throw new Error(`L’enregistrement a échoué (${derniere?.message || 'raison inconnue'}). Essaie la qualité légère ou un autre navigateur.`);
  } finally { veille?.release?.().catch(() => {}); }
}

function enregistrer({ type, audio, seance, env, canvas, qualite, signal, surProgres, surPause, garderAllume }) {
  return new Promise((ok, ko) => {
    const f = reglerCanvas(canvas, seance.projet.format, qualite.echelle), ctx = canvas.getContext('2d');
    dessinerInstant(ctx, seance, 0, env, f.l, f.h);
    const flux = canvas.captureStream(30), sortie = audio.createMediaStreamDestination(), morceaux = [];
    const fond = audio.createConstantSource(); fond.offset.value = 0.00001; fond.connect(sortie); fond.start(); // piste son jamais vide
    flux.addTrack(sortie.stream.getAudioTracks()[0]);
    const enr = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: qualite.debit, audioBitsPerSecond: 128000 });
    const son = new BandeSon(audio, sortie, seance, seance.projet.volume);
    let zero = 0, lance = 0, parti = false, raf = 0, termine = false, images = 0, debutFichier = 0, derniereImage = -1, enPause = false, garde = 0, dernierSigne = performance.now();
    const ranger = () => {
      termine = true; cancelAnimationFrame(raf); clearInterval(garde); son.arreter(); fond.stop(); fond.disconnect();
      document.removeEventListener('visibilitychange', surVisibilite); signal?.removeEventListener('abort', annuler);
      flux.getTracks().forEach((p) => p.stop()); if (audio.state === 'suspended') audio.resume().catch(() => {});
    };
    const echouer = (e) => { if (termine) return; ranger(); try { if (enr.state !== 'inactive') enr.stop(); } catch { /* déjà arrêté */ } ko(e); };
    const annuler = () => echouer(new DOMException('Annulé', 'AbortError'));
    // Onglet caché : le navigateur ne dessine plus. On met tout en pause plutôt que de figer l'image.
    const surVisibilite = async () => {
      if (termine) return;
      if (document.hidden) { if (!enPause) { enPause = true; if (enr.state === 'recording') enr.pause(); await audio.suspend().catch(() => {}); surPause(true); } }
      else if (enPause) { await audio.resume().catch(() => {}); if (termine || document.hidden) return; dernierSigne = performance.now(); if (enr.state === 'paused') enr.resume(); enPause = false; garderAllume(); surPause(false); }
    };
    enr.ondataavailable = (e) => { if (e.data?.size) morceaux.push(e.data); };
    enr.onerror = (e) => echouer(e.error ?? new Error('erreur de l’enregistreur'));
    enr.onstop = async () => {
      if (termine) return; const duree = audio.currentTime - debutFichier; ranger();
      try {
        let blob = new Blob(morceaux, { type: enr.mimeType || type });
        const format = await vraiFormat(blob);
        if (blob.size < 2000 || !format) throw new Error('le fichier obtenu est vide');
        if (format === 'webm') blob = await ajouterDureeWebm(blob, duree);
        ok({ blob: new Blob([blob], { type: `video/${format}` }), format, type: enr.mimeType || type, duree: seance.duree, cadence: images / seance.duree });
      } catch (e) { ko(e); }
    };
    const image = () => {
      if (termine) return;
      raf = requestAnimationFrame(image); if (enPause) return;
      if (!parti) { // Chrome ne démarre qu'en recevant une image neuve : on redessine la première en attendant
        dernierSigne = performance.now(); dessinerInstant(ctx, seance, 0, env, f.l, f.h);
        if (audio.currentTime - lance > 2) partir();
        return;
      }
      const t = audio.currentTime - zero; dernierSigne = performance.now();
      if (t >= seance.duree) { cancelAnimationFrame(raf); clearInterval(garde); if (enr.state !== 'inactive') enr.stop(); return; }
      if (t - derniereImage < 0.029) return; // 30 images par seconde suffisent
      derniereImage = t; images++; dessinerInstant(ctx, seance, Math.max(0, t), env, f.l, f.h); surProgres(Math.max(0, t) / seance.duree);
    };
    const partir = () => { if (termine || parti) return; parti = true; zero = audio.currentTime + 0.05; son.demarrer(zero, 0); };
    enr.onstart = partir;
    const surveiller = () => {
      garde = setInterval(() => { // son interrompu (appel…) : on relance ; blocage durable : on abandonne proprement
        if (enPause || document.hidden) return;
        if (audio.state !== 'running') audio.resume().catch(() => {});
        if (performance.now() - dernierSigne > 15000) echouer(new Error('l’enregistrement s’est bloqué'));
      }, 1000);
    };
    document.addEventListener('visibilitychange', surVisibilite); signal?.addEventListener('abort', annuler);
    if (signal?.aborted) { annuler(); return; }
    try { enr.start(1000); lance = debutFichier = audio.currentTime; raf = requestAnimationFrame(image); surveiller(); } catch (e) { echouer(e); }
  });
}
