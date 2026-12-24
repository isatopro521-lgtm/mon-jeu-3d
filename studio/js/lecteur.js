// Lecture d'une séance sur un canvas, synchronisée sur l'horloge audio.
import { dessinerInstant } from './rendu.js';
import { BandeSon, reveillerAudio } from './musique.js';
import { FORMATS } from './projet.js';

/** Donne au canvas la bonne taille pour le format ; echelle 1 = petit côté de 720 px. */
export function reglerCanvas(canvas, format, echelle = 1) {
  const f = FORMATS[format], l = Math.round(f.l * echelle / 2) * 2, h = Math.round(f.h * echelle / 2) * 2;
  if (canvas.width !== l || canvas.height !== h) { canvas.width = l; canvas.height = h; }
  return f;
}

export class Lecteur {
  constructor(canvas, { surTemps = () => {}, surFin = () => {}, surEtat = () => {} } = {}) {
    Object.assign(this, { canvas, surTemps, surFin, surEtat, t: 0, joue: false, jeton: 0, muet: false });
    this.ctx = canvas.getContext('2d');
    this.surVisibilite = () => { if (document.hidden && this.joue) this.pause(); };
    document.addEventListener('visibilitychange', this.surVisibilite);
  }

  charger(seance, env, t = 0) {
    this.pause(); this.seance = seance; this.env = env; this.t = Math.min(t, seance.duree);
  }

  dessiner() { const f = FORMATS[this.seance.projet.format]; dessinerInstant(this.ctx, this.seance, this.t, this.env, f.l, f.h); }

  aller(t) { const jouait = this.joue; this.pause(); this.t = Math.max(0, Math.min(t, this.seance.duree)); this.dessiner(); this.surTemps(this.t); if (jouait) this.jouer(); }

  async jouer() {
    if (this.joue) return;
    if (this.t >= this.seance.duree - 0.05) this.t = 0;
    this.joue = true; const jeton = ++this.jeton; this.surEtat(true);
    const audio = this.muet ? null : await reveillerAudio();
    if (jeton !== this.jeton) return;
    const depart = this.t, avecSon = audio?.state === 'running';
    let zero;
    if (avecSon) {
      zero = audio.currentTime + 0.06;
      this.son = new BandeSon(audio, audio.destination, this.seance, this.seance.projet.volume); this.son.demarrer(zero, depart);
    } else zero = performance.now() / 1000;
    const image = () => {
      if (jeton !== this.jeton) return;
      if (avecSon && audio.state !== 'running') { this.pause(); return; } // appel téléphonique, casque débranché…
      const t = depart + Math.max(0, (avecSon ? audio.currentTime : performance.now() / 1000) - zero);
      this.t = Math.min(t, this.seance.duree); this.dessiner(); this.surTemps(this.t);
      if (t >= this.seance.duree) { this.pause(); this.surFin(); return; }
      this.raf = requestAnimationFrame(image);
    };
    this.raf = requestAnimationFrame(image);
  }

  pause() {
    this.jeton++; cancelAnimationFrame(this.raf); this.son?.arreter(); this.son = null;
    if (this.joue) { this.joue = false; this.surEtat(false); }
  }
  basculer() { if (this.joue) this.pause(); else this.jouer(); }
  detruire() { this.pause(); document.removeEventListener('visibilitychange', this.surVisibilite); }
}
