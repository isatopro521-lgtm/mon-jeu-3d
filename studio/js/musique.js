// Musique et petites voix, fabriquées note par note avec Web Audio (aucun enregistrement, donc aucun droit d'auteur).
import { alea } from './dessin.js';

// accords : notes MIDI, une mesure chacun. basse / arp / batterie : 8 croches par mesure.
export const AMBIANCES = {
  aucune: { nom: 'Aucune musique' },
  joyeuse: { nom: 'Joyeuse', bpm: 122, accords: [[60, 64, 67], [67, 71, 74], [69, 72, 76], [65, 69, 72]], basse: 'x..x..x.', arp: 'x.xxx.xx', grosse: 'x...x...', caisse: '..x...x.', charley: 'xxxxxxxx', timbre: 'pince', densite: 0.55, graine: 4 },
  douce: { nom: 'Douce', bpm: 78, accords: [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [55, 59, 62, 67]], basse: 'x.......', arp: 'x.x.x.x.', timbre: 'cloche', nappe: 0.05, densite: 0.35, graine: 8 },
  aventure: { nom: 'Aventure', bpm: 132, accords: [[62, 65, 69], [58, 62, 65], [65, 69, 72], [60, 64, 67]], basse: 'x.xxx.xx', arp: 'x..x..x.', grosse: 'x..x..x.', caisse: '....x...', charley: 'x.x.x.x.', timbre: 'cor', nappe: 0.045, densite: 0.6, graine: 15 },
  mystere: { nom: 'Mystère', bpm: 92, accords: [[57, 60, 64], [56, 60, 63], [57, 60, 65], [52, 56, 59]], basse: 'x...x...', arp: 'x..x..x.', charley: '..x...x.', timbre: 'pince', nappe: 0.04, densite: 0.3, graine: 23 },
  suspense: { nom: 'Suspense', bpm: 104, accords: [[52, 55, 59], [52, 55, 60], [53, 57, 60], [51, 54, 59]], basse: 'xxxxxxxx', arp: '....x..x', grosse: 'x.......', timbre: 'cloche', nappe: 0.055, densite: 0.2, graine: 31 },
  espace: { nom: 'Espace', bpm: 100, accords: [[57, 64, 69, 71], [53, 60, 65, 69], [60, 67, 72, 74], [55, 62, 67, 71]], basse: 'x..x....', arp: 'xxxxxxxx', grosse: 'x.......', caisse: '....x...', timbre: 'synthe', nappe: 0.05, densite: 0.3, graine: 42 },
  fete: { nom: 'Fête', bpm: 128, accords: [[57, 60, 64], [65, 69, 72], [60, 64, 67], [67, 71, 74]], basse: '.x.x.x.x', arp: 'x.xx.xx.', grosse: 'x.x.x.x.', caisse: '..x...x.', charley: '.x.x.x.x', timbre: 'synthe', densite: 0.6, graine: 57 },
  rigolote: { nom: 'Rigolote', bpm: 116, accords: [[60, 64, 67], [62, 65, 69], [67, 71, 74], [60, 64, 67]], basse: 'x...x...', arp: '..x...x.', charley: '..x...x.', timbre: 'bois', densite: 0.7, graine: 66 },
};
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

let contexte = null;
/** Le contexte audio est unique ; il doit être réveillé depuis un clic. */
export async function reveillerAudio() {
  const Classe = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Classe) return null;
  if (!contexte || contexte.state === 'closed') contexte = new Classe({ latencyHint: 'playback' });
  if (contexte.state !== 'running') await Promise.race([contexte.resume().catch(() => {}), new Promise((r) => setTimeout(r, 700))]);
  return contexte;
}

const memoires = new WeakMap(); // bruit et réverbération, préparés une fois par contexte
function materiel(ctx) {
  let m = memoires.get(ctx); if (m) return m;
  const a = alea(99), n = ctx.sampleRate, bruit = ctx.createBuffer(1, n, n), b = bruit.getChannelData(0);
  for (let i = 0; i < n; i++) b[i] = a() * 2 - 1;
  const salle = ctx.createBuffer(2, Math.floor(n * 1.4), n);
  for (let c = 0; c < 2; c++) { const d = salle.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (a() * 2 - 1) * (1 - i / d.length) ** 3; }
  m = { bruit, salle }; memoires.set(ctx, m); return m;
}

/** Mélodie de 4 mesures, tirée des accords : toujours la même pour une ambiance donnée. */
function melodie(am) {
  const a = alea(am.graine), motif = Array.from({ length: 16 }, () => [a(), a()]), notes = [];
  for (let i = 0; i < 64; i++) { // 8 mesures, phrase A A' : reconnaissable sans être répétitive
    const [p, q] = motif[i % 16], accord = am.accords[Math.floor(i / 8) % 4];
    const temps = i % 8 === 0 ? 0.95 : i % 2 === 0 ? am.densite : am.densite * 0.45;
    notes.push(p < temps && !(i >= 56 && i % 8 > 4) ? accord[Math.floor(q * accord.length)] + (q * 7 % 1 > 0.7 ? 12 : 0) + 12 : null);
  }
  return notes;
}

export class BandeSon {
  constructor(ctx, sortie, seance, volume = 0.7) {
    this.ctx = ctx; this.sortie = sortie; this.seance = seance; this.volume = volume; this.minuteur = 0;
    this.am = AMBIANCES[seance.musique]; this.muette = !this.am?.bpm;
    if (!this.muette) { this.pas = 60 / this.am.bpm / 2; this.air = melodie(this.am); }
  }

  /** Joue à partir de l'instant `depuis` du film, à l'heure `quand` du contexte audio. */
  demarrer(quand, depuis) {
    this.arreter();
    const { ctx } = this, { salle } = materiel(ctx), fin = quand + this.seance.duree - depuis;
    this.zero = quand - depuis;
    const maitre = this.maitre = ctx.createGain(), compresseur = ctx.createDynamicsCompressor();
    maitre.gain.setValueAtTime(0.0001, ctx.currentTime); maitre.gain.setValueAtTime(0.0001, quand); maitre.gain.linearRampToValueAtTime(1, quand + 0.06);
    if (fin - 1.4 > quand + 0.1) { maitre.gain.setValueAtTime(1, fin - 1.4); maitre.gain.linearRampToValueAtTime(0.0001, fin); }
    this.musique = ctx.createGain(); this.musique.gain.value = this.volume;
    this.voix = ctx.createGain(); this.voix.gain.value = 0.5;
    const echo = ctx.createConvolver(); echo.buffer = salle; const dose = ctx.createGain(); dose.gain.value = 0.16;
    this.musique.connect(maitre); this.musique.connect(echo); echo.connect(dose); dose.connect(maitre); this.voix.connect(maitre);
    maitre.connect(compresseur); compresseur.connect(this.sortie); this.compresseur = compresseur;
    this.prochainPas = this.muette ? Infinity : Math.max(0, Math.ceil(depuis / this.pas - 0.001));
    this.prochaineVoix = this.seance.voix.findIndex((v) => v.t >= depuis); if (this.prochaineVoix < 0) this.prochaineVoix = Infinity;
    this.preparer(); this.minuteur = setInterval(() => this.preparer(), 90);
  }

  preparer() { // programme les notes un peu à l'avance
    const limite = this.ctx.currentTime + 0.6 - this.zero;
    while (this.prochainPas * this.pas < Math.min(limite, this.seance.duree)) { this.jouerPas(this.prochainPas, this.zero + this.prochainPas * this.pas); this.prochainPas++; }
    while (this.prochaineVoix < this.seance.voix.length && this.seance.voix[this.prochaineVoix].t < limite) {
      const v = this.seance.voix[this.prochaineVoix++], q = this.zero + v.t;
      this.note(q, v.f, 0.085, v.onde === 'triangle' ? 0.34 : v.onde === 'sine' ? 0.32 : 0.1, v.onde, this.voix, { glisse: 0.86, filtre: 2400 });
    }
  }

  jouerPas(i, q) {
    const { am, pas } = this, c = i % 8, accord = am.accords[Math.floor(i / 8) % 4], x = (m) => m?.[c] === 'x';
    if (x(am.basse)) this.note(q, hz(accord[0] - 24 + (c === 6 ? 7 : 0)), pas * 1.5, 0.26, 'triangle', this.musique, { filtre: 700 });
    if (x(am.arp)) this.note(q, hz(accord[(i * 2 + Math.floor(i / 8)) % accord.length]), pas * 1.6, 0.075, am.timbre === 'synthe' ? 'square' : 'triangle', this.musique, { filtre: 1900 });
    if (am.nappe && c === 0) for (const n of accord) for (const desaccord of [-5, 5]) this.note(q, hz(n), pas * 8.3, am.nappe * 0.5, 'sawtooth', this.musique, { filtre: 900, attaque: pas * 2, desaccord });
    const n = this.air[i % 64]; if (n !== null) this.lead(q, hz(n), pas);
    if (x(am.grosse)) this.note(q, 118, 0.24, 0.55, 'sine', this.musique, { glisse: 0.36 });
    if (x(am.caisse)) this.bruit(q, 0.15, 0.17, 1700);
    if (x(am.charley)) this.bruit(q, 0.045, c % 2 ? 0.035 : 0.06, 7500);
  }

  lead(q, f, pas) {
    const m = this.musique;
    switch (this.am.timbre) {
      case 'cloche': this.note(q, f, 1.5, 0.12, 'sine', m); this.note(q, f * 3.01, 0.5, 0.025, 'sine', m); break;
      case 'cor': this.note(q, f / 2, pas * 2.2, 0.075, 'sawtooth', m, { filtre: 1300, attaque: 0.05 }); this.note(q, f, pas * 2.2, 0.07, 'triangle', m, { attaque: 0.05 }); break;
      case 'synthe': this.note(q, f, pas * 1.8, 0.05, 'sawtooth', m, { filtre: 2600 }); this.note(q, f, pas * 1.8, 0.05, 'sawtooth', m, { filtre: 2600, desaccord: 9 }); break;
      case 'bois': this.note(q, f, 0.2, 0.2, 'sine', m); this.note(q, f * 4, 0.05, 0.05, 'sine', m); break;
      default: this.note(q, f, 0.42, 0.15, 'triangle', m, { filtre: 3200 });
    }
  }

  note(q, f, d, vol, onde, sortie, { filtre = 0, attaque = 0.006, glisse = 0, desaccord = 0 } = {}) {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain(), debut = Math.max(q, ctx.currentTime);
    o.type = onde; o.frequency.setValueAtTime(f, debut); o.detune.value = desaccord;
    if (glisse) o.frequency.exponentialRampToValueAtTime(f * glisse, debut + d);
    g.gain.setValueAtTime(0.0001, debut); g.gain.linearRampToValueAtTime(vol, debut + attaque); g.gain.exponentialRampToValueAtTime(0.0001, debut + Math.max(attaque + 0.02, d));
    if (filtre) { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = filtre; o.connect(b); b.connect(g); } else o.connect(g);
    g.connect(sortie); o.start(debut); o.stop(debut + d + 0.05);
  }

  bruit(q, d, vol, frequence) {
    const { ctx } = this, s = ctx.createBufferSource(), g = ctx.createGain(), b = ctx.createBiquadFilter(), debut = Math.max(q, ctx.currentTime);
    s.buffer = materiel(ctx).bruit; b.type = 'highpass'; b.frequency.value = frequence;
    g.gain.setValueAtTime(vol, debut); g.gain.exponentialRampToValueAtTime(0.0001, debut + d);
    s.connect(b); b.connect(g); g.connect(sortie(this)); s.start(debut, (q * 7) % 0.5, d + 0.02);
  }

  arreter() {
    clearInterval(this.minuteur); this.minuteur = 0;
    const { maitre, compresseur, ctx } = this; if (!maitre) return;
    this.maitre = null;
    try { maitre.gain.cancelScheduledValues(ctx.currentTime); maitre.gain.setTargetAtTime(0, ctx.currentTime, 0.015); } catch { /* contexte fermé */ }
    setTimeout(() => { maitre.disconnect(); compresseur.disconnect(); }, 120);
  }
}
const sortie = (b) => b.musique;
