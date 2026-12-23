// Couche 2D dessinee par-dessus la 3D : eclairs en zigzag, lignes de vitesse, pluie, braises,
// etincelles d'impact, sous-titres, noms d'attaque geants (toujours dans l'ecran), titres.
import * as THREE from 'three';
import { rng, clamp, smooth, EASE, hash } from './util.js';

const v3 = new THREE.Vector3();
export class FX2D {
  constructor(ctx, W, H) { this.c = ctx; this.W = W; this.H = H; this.s = W / 1080; }
  raz() { this.c.setTransform(1, 0, 0, 1, 0, 0); this.c.clearRect(0, 0, this.W, this.H); this.c.setTransform(this.s, 0, 0, this.s, 0, 0); }
  // projection monde -> pixels (repere 1080x1920)
  proj(p, camera, vp = [0, 0, 1, 1]) {
    v3.copy(p).project(camera);
    return { x: (vp[0] + (v3.x * 0.5 + 0.5) * vp[2]) * 1080, y: (1 - (vp[1] + (v3.y * 0.5 + 0.5) * vp[3])) * 1920, z: v3.z };
  }

  // ---------- eclair ----------
  _zig(ax, ay, bx, by, R, rug, prof, out) {
    if (prof === 0) { out.push([bx, by]); return; }
    const mx = (ax + bx) / 2 + (R() - 0.5) * rug * Math.hypot(bx - ax, by - ay), my = (ay + by) / 2 + (R() - 0.5) * rug * Math.hypot(bx - ax, by - ay);
    this._zig(ax, ay, mx, my, R, rug, prof - 1, out); this._zig(mx, my, bx, by, R, rug, prof - 1, out);
  }
  eclair(ax, ay, bx, by, seed, { w = 6, col = '#58b8ff', coeur = '#ffffff', rug = 0.45, prof = 5, branches = 2, glow = 26 } = {}) {
    const g = this.c; const R = rng(seed);
    const pts = [[ax, ay]]; this._zig(ax, ay, bx, by, R, rug, prof, pts);
    const trace = (P, lw, c, blur) => { g.lineJoin = 'miter'; g.lineCap = 'round'; g.strokeStyle = c; g.lineWidth = lw; g.shadowColor = col; g.shadowBlur = blur; g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (const p of P) g.lineTo(p[0], p[1]); g.stroke(); };
    trace(pts, w * 2.6, 'rgba(10,20,60,0.85)', 0);   // trait d'encre
    trace(pts, w * 1.8, col, glow);
    trace(pts, w * 0.7, coeur, 0);
    for (let b = 0; b < branches; b++) {
      const i = 1 + Math.floor(R() * (pts.length - 2)); const [x, y] = pts[i];
      const a = Math.atan2(by - ay, bx - ax) + (R() - 0.5) * 2.2; const L = Math.hypot(bx - ax, by - ay) * (0.15 + R() * 0.3);
      const bp = [[x, y]]; this._zig(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, R, rug, 3, bp);
      trace(bp, w * 1.4, 'rgba(10,20,60,0.8)', 0); trace(bp, w * 0.9, col, glow * 0.6); trace(bp, w * 0.35, coeur, 0);
    }
    g.shadowBlur = 0;
  }
  // eclairs qui crepitent autour de points du corps (projetes)
  crepite(points, t, n, seed, opts) {
    const f = Math.floor(t * 12); // change toutes les 2 images
    const R = rng(seed + f * 31);
    for (let i = 0; i < n; i++) {
      const a = points[Math.floor(R() * points.length)], b = points[Math.floor(R() * points.length)];
      if (!a || !b) continue;
      const ox = (R() - 0.5) * 140, oy = (R() - 0.5) * 140;
      this.eclair(a.x + ox * 0.3, a.y + oy * 0.3, b.x + ox, b.y + oy, seed + f * 7 + i, { w: 3 + R() * 3, prof: 4, branches: 1, ...opts });
    }
  }

  // ---------- lignes de vitesse ----------
  radiales(cx, cy, t, { n = 90, r0 = 330, col = 'rgba(255,255,255,0.9)', ink = false, seed = 4 } = {}) {
    const g = this.c; const f = Math.floor(t * 12); const R = rng(seed + f * 13);
    g.fillStyle = ink ? 'rgba(10,6,16,0.85)' : col;
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, r1 = r0 * (0.8 + R() * 0.8), w = 2 + R() * 9;
      const R2 = 1800;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      g.lineTo(cx + Math.cos(a + w / R2) * R2, cy + Math.sin(a + w / R2) * R2);
      g.lineTo(cx + Math.cos(a - w / R2) * R2, cy + Math.sin(a - w / R2) * R2);
      g.closePath(); g.fill();
    }
  }
  paralleles(angle, t, { n = 40, col = 'rgba(255,255,255,0.75)', seed = 8, epais = 1 } = {}) {
    const g = this.c; const f = Math.floor(t * 12); const R = rng(seed + f * 17);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    g.strokeStyle = col; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const off = (R() - 0.5) * 2600, L = 200 + R() * 700, pos = (R() - 0.5) * 2400;
      const cx = 540 - dy * off + dx * pos, cy = 960 + dx * off + dy * pos;
      g.lineWidth = (1 + R() * 5) * epais; g.beginPath(); g.moveTo(cx - dx * L / 2, cy - dy * L / 2); g.lineTo(cx + dx * L / 2, cy + dy * L / 2); g.stroke();
    }
  }

  // ---------- meteo ----------
  pluie(t, k, angle = 0.18) {
    if (k <= 0) return; const g = this.c; const f = Math.floor(t * 24);
    const R = rng(1000 + f); g.strokeStyle = 'rgba(200,210,255,0.55)'; g.lineCap = 'round';
    for (let i = 0; i < 160 * k; i++) {
      const x = R() * 1300 - 110, y = R() * 2000 - 40, L = 40 + R() * 70;
      g.lineWidth = 1 + R() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(angle) * L, y + Math.cos(angle) * L); g.stroke();
    }
    // eclaboussures au sol (bas de l'ecran)
    g.strokeStyle = 'rgba(220,225,255,0.5)';
    for (let i = 0; i < 25 * k; i++) { const x = R() * 1080, y = 1500 + R() * 420; g.beginPath(); g.ellipse(x, y, 6 + R() * 8, 2 + R() * 2, 0, 0, Math.PI * 2); g.stroke(); }
  }
  braises(t, k, { col = '255,150,80', seed = 3, n = 50, monte = 1 } = {}) {
    if (k <= 0) return; const g = this.c; const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const x0 = R() * 1080, sp = 40 + R() * 120, ph = R() * 30, sz = 2 + R() * 4;
      const y = ((1920 + 100 - ((t + ph) * sp * monte) % 2100) + 2100) % 2100 - 50;
      const x = x0 + Math.sin((t + ph) * 1.3) * 40;
      const tw = 0.5 + 0.5 * Math.sin((t + ph) * 9);
      g.fillStyle = `rgba(${col},${(0.4 + 0.6 * tw) * k})`; g.shadowColor = `rgb(${col})`; g.shadowBlur = 10;
      g.beginPath(); g.arc(x, y, sz, 0, Math.PI * 2); g.fill();
    }
    g.shadowBlur = 0;
  }

  // ---------- impacts ----------
  etincelle(x, y, taille, seed, { col = '#ffe680', ink = true, pics = 12 } = {}) {
    const g = this.c; const R = rng(seed);
    const etoile = (r0, r1, fill) => {
      g.beginPath();
      for (let i = 0; i < pics * 2; i++) {
        const a = (i / (pics * 2)) * Math.PI * 2 + R() * 0.12; const r = i % 2 ? r0 * (0.5 + R() * 0.3) : r1 * (0.6 + R() * 0.6);
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      g.closePath(); g.fillStyle = fill; g.fill();
    };
    if (ink) { g.save(); g.translate(0, 0); etoile(taille * 0.55, taille * 1.15, 'rgba(12,8,20,0.95)'); g.restore(); }
    etoile(taille * 0.45, taille, col);
    etoile(taille * 0.25, taille * 0.6, '#ffffff');
    // eclats lineaires
    g.strokeStyle = '#ffffff'; g.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const a = R() * Math.PI * 2, r1 = taille * (1.1 + R() * 0.6), r2 = r1 + taille * (0.3 + R() * 0.7);
      g.lineWidth = 2 + R() * 4; g.beginPath(); g.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); g.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); g.stroke();
    }
  }
  flashRadial(x, y, r, col, a) {
    const g = this.c; const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${col},${a})`); rg.addColorStop(0.3, `rgba(${col},${a * 0.6})`); rg.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = rg; g.fillRect(0, 0, 1080, 1920);
  }
  voile(col, a) { if (a <= 0) return; const g = this.c; g.fillStyle = `rgba(${col},${a})`; g.fillRect(0, 0, 1080, 1920); }
  bandes(k) { // bandes cinema
    if (k <= 0) return; const g = this.c; g.fillStyle = '#050308'; const h = 170 * k; g.fillRect(0, 0, 1080, h); g.fillRect(0, 1920 - h, 1080, h);
  }

  // ---------- textes ----------
  _texte(txt, x, y, { font = 'Dela', taille = 64, fill = '#ffffff', trait = '#0b0712', ep = 12, align = 'center', ombre = true, maxW = 900, inclinaison = 0, grad = null } = {}) {
    const g = this.c; g.save(); g.translate(x, y); if (inclinaison) g.transform(1, 0, inclinaison, 1, 0, 0);
    let t = taille; g.font = `${t}px ${font}`; let w = g.measureText(txt).width;
    if (w > maxW) { t = t * maxW / w; g.font = `${t}px ${font}`; w = maxW; }
    g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (ombre) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(txt, 6, 8); }
    g.lineWidth = ep * t / taille; g.strokeStyle = trait; g.strokeText(txt, 0, 0);
    if (grad) { const gr = g.createLinearGradient(0, -t / 2, 0, t / 2); grad.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; } else g.fillStyle = fill;
    g.fillText(txt, 0, 0);
    g.restore(); return t;
  }
  // sous-titre : nom au-dessus, replique en dessous ; apparait mot a mot (k = progression 0..1)
  sousTitre(nom, txt, couleur, k, alpha = 1) {
    const g = this.c; g.save(); g.globalAlpha = alpha;
    const x = 500, y = 1400;
    // etiquette du nom (bandeau incline)
    g.font = '44px Bangers'; const wn = g.measureText(nom).width + 50;
    g.save(); g.translate(x - 410, y - 92); g.transform(1, 0, -0.25, 1, 0, 0);
    g.fillStyle = '#0b0712'; g.fillRect(-6, -30, wn + 12, 64); g.fillStyle = couleur; g.fillRect(0, -24, wn, 52); g.restore();
    this._texte(nom, x - 410 + 25, y - 90, { font: 'Bangers', taille: 44, fill: '#ffffff', ep: 7, align: 'left', ombre: false, maxW: 600 });
    // texte (revelation progressive mot par mot)
    const mots = txt.split(' '); const nm = Math.max(1, Math.ceil(mots.length * clamp(k * 1.6 + 0.15)));
    const vis = mots.slice(0, nm).join(' ');
    g.font = '66px Dela';
    // retour a la ligne si besoin
    const lignes = []; let cur = '';
    for (const m of mots) { const t2 = cur ? cur + ' ' + m : m; if (g.measureText(t2).width > 860 && cur) { lignes.push(cur); cur = m; } else cur = t2; }
    lignes.push(cur);
    let restant = vis.length;
    lignes.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, restant)); restant -= l.length + 1;
      if (part) this._texte(part, x - 420, y + i * 84, { font: 'Dela', taille: 66, ep: 13, align: 'left', maxW: 880 });
    });
    g.restore();
  }
  // nom d'attaque geant : ajuste pour TOUJOURS tenir dans l'ecran (marges 80 px)
  attaque(lignes, k, { couleurs = [[0, '#ffffff'], [0.5, '#9fe0ff'], [1, '#2c7dff']], trait = '#06122e', y = 760, secousse = 0, seed = 1 } = {}) {
    const g = this.c; if (k <= 0) return;
    const R = rng(seed + Math.floor(k * 24));
    const sc = 0.6 + 0.4 * EASE.back(clamp(k * 3));
    lignes.forEach((l, i) => {
      g.save();
      const ox = (R() - 0.5) * secousse, oy = (R() - 0.5) * secousse;
      g.translate(540 + ox, y + i * 190 + oy); g.scale(sc, sc);
      this._texte(l, 0, 0, { font: 'Dela', taille: 170, ep: 26, grad: couleurs, trait, maxW: 900 / sc * 0.98, inclinaison: -0.12 });
      g.restore();
    });
  }
  titre(k, k2) {
    const g = this.c; if (k <= 0) return;
    g.save(); g.globalAlpha = clamp(k);
    // fond pinceau
    g.fillStyle = 'rgba(8,4,14,0.75)'; g.beginPath(); g.moveTo(0, 760); g.lineTo(1080, 700); g.lineTo(1080, 1130); g.lineTo(0, 1190); g.fill();
    const s = 0.8 + 0.2 * EASE.back(clamp(k * 1.5));
    g.translate(540, 900); g.scale(s, s);
    this._texte('TONNERRE', 0, -60, { font: 'Dela', taille: 150, ep: 24, grad: [[0, '#ffffff'], [0.5, '#a6e4ff'], [1, '#2f7dff']], trait: '#071230', maxW: 920 });
    this._texte('& CENDRES', 0, 100, { font: 'Dela', taille: 140, ep: 24, grad: [[0, '#f4d8ff'], [0.5, '#b25cff'], [1, '#3a0a6a']], trait: '#12041e', maxW: 920 });
    g.restore();
    if (k2 > 0) { g.save(); g.globalAlpha = clamp(k2); this._texte('— ÉPISODE 1 —', 540, 1110, { font: 'Bangers', taille: 64, ep: 9, fill: '#ffd27a', maxW: 800 }); g.restore(); }
  }
  pave(txt, k, sous = '') { // "MONTE LE SON !"
    const g = this.c; if (k <= 0) return;
    g.save(); const s = EASE.back(clamp(k * 2.5)); g.translate(540, 420); g.rotate(-0.06); g.scale(s, s);
    g.fillStyle = '#0b0712'; g.fillRect(-430, -105, 860, 210); g.fillStyle = '#ffde3a'; g.fillRect(-418, -93, 836, 186);
    g.restore();
    g.save(); g.translate(540, 420); g.rotate(-0.06); g.scale(s, s);
    this._texte(txt, 0, -10, { font: 'Dela', taille: 104, ep: 0, fill: '#0b0712', ombre: false, maxW: 780 });
    if (sous) this._texte(sous, 0, 66, { font: 'Bangers', taille: 40, ep: 0, fill: '#0b0712', ombre: false, maxW: 760 });
    g.restore();
  }
  aSuivre(k) {
    if (k <= 0) return; const g = this.c; g.save(); g.globalAlpha = clamp(k);
    this._texte('À suivre…', 540 + (1 - EASE.out(clamp(k))) * 200, 1500, { font: 'Bangers', taille: 110, ep: 14, fill: '#ffffff', maxW: 800, inclinaison: -0.1 });
    g.restore();
  }
}
