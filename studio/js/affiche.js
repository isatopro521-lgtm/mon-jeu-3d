// Affiches de cinéma fabriquées par le code : décor, héros et titre de la création.
import { hachage, borne, degrade, ajuster, contraste, arrondi, POLICE, TAU, clair, poly } from './dessin.js';
import { dessinerDecor } from './decors.js';
import { dessinerPerso } from './persos.js';
import { TYPES } from './projet.js';

export function dessinerAffiche(canvas, projet, images = new Map()) {
  const ctx = canvas.getContext('2d'), L = 720, H = 1080, e = canvas.width / L;
  ctx.setTransform(e, 0, 0, e, 0, 0); ctx.globalAlpha = 1;
  const g = hachage(projet.titre + projet.creeLe), scenes = projet.episodes[0].scenes, scene = scenes[g % scenes.length];
  const bandes = ['#7a1236', '#1d4e63', '#4b2a7a', '#8a3a12', '#14594f'], ton = bandes[g % bandes.length], titreEnHaut = (g >> 4) % 2 === 0;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L, H); ctx.clip();
  const image = scene.fond && images.get(scene.fond);
  if (image) { const k = Math.max(L / image.naturalWidth, H / image.naturalHeight); ctx.drawImage(image, (L - image.naturalWidth * k) / 2, (H - image.naturalHeight * k) / 2, image.naturalWidth * k, image.naturalHeight * k); }
  else dessinerDecor(ctx, L, H, 1.2, scene.decor, scene.heure, { couleur: scene.couleur });
  if ((g >> 2) % 3 === 0) { ctx.save(); ctx.globalAlpha = 0.28; ctx.translate(L / 2, H * 0.62); for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); poly(ctx, clair(ton, 0.6), 0, 0, -110, -1300, 90, -1300); } ctx.restore(); }
  const roles = projet.distribution.slice(0, 3), humeurs = ['content', 'surpris', 'neutre'], y = titreEnHaut ? H * 0.97 : H * 0.78;
  const poses = [['saluer', 0.36, 3.1], ['repos', 0.76, 2.1], ['repos', 0.14, 1.7]];
  for (let i = roles.length - 1; i >= 0; i--) dessinerPerso(ctx, L * (roles.length === 1 ? 0.5 : poses[i][1]), y - i * 26, poses[i][2], roles[i], { t: 0.62, action: i === 0 ? ['saluer', 'parler', 'repos', 'danser'][(g >> 6) % 4] : poses[i][0], humeur: humeurs[(g + i) % 3], miroir: i === 1 });
  const v = degrade(ctx, titreEnHaut ? 0 : H, titreEnHaut ? H * 0.42 : H * 0.55, ton, ton + '00'); ctx.fillStyle = v; ctx.fillRect(0, titreEnHaut ? 0 : H * 0.55, L, H * 0.45);
  const a = ajuster(ctx, projet.titre || 'Sans titre', L * 0.86, 270, 112, 900), encre = contraste(ton) === '#ffffff' ? '#ffd24a' : '#2a1230';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = a.taille * 0.16; ctx.strokeStyle = '#2a1230';
  const h = a.lignes.length * a.interligne, y0 = titreEnHaut ? 56 + a.interligne / 2 : H - 100 - h + a.interligne / 2;
  a.lignes.forEach((l, i) => { ctx.strokeText(l, L / 2, y0 + i * a.interligne); ctx.fillStyle = encre; ctx.fillText(l, L / 2, y0 + i * a.interligne); });
  const n = projet.episodes.length, info = projet.type === 'serie' ? `Série · ${n} épisode${n > 1 ? 's' : ''}` : TYPES[projet.type];
  ctx.font = `800 34px ${POLICE}`; const l = ctx.measureText(info).width + 44, yb = titreEnHaut ? y0 + h - a.interligne / 2 + 42 : H - 50;
  arrondi(ctx, L / 2 - l / 2, borne(yb - 27, 0, H - 60), l, 54, 27, '#2a1230'); ctx.fillStyle = '#ffffff'; ctx.fillText(info, L / 2, borne(yb, 27, H - 33) + 2);
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.strokeRect(7, 7, L - 14, H - 14);
  ctx.restore();
}
