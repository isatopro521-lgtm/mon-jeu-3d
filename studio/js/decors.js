// Décors animés, entièrement dessinés par le code.
// Repère : le petit côté de l'image mesure toujours 720 unités.
import { TAU, alea, lerp, melange, rond, ovale, rect, arrondi, poly, trait, degrade } from './dessin.js';

const HEURES = {
  jour: { ciel: ['#4fb3e8', '#a9def5', '#e9f7f4'], teinte: ['#ffffff', 0], nuage: '#ffffff' },
  soir: { ciel: ['#4b3b8f', '#e0668a', '#ffc27a'], teinte: ['#c2456a', 0.24], nuage: '#ffc9c2' },
  nuit: { ciel: ['#0d1238', '#232a68', '#454a92'], teinte: ['#151a52', 0.56], nuage: '#4a4f92' },
};

function monde(heure) {
  const h = HEURES[heure] ?? HEURES.jour;
  return { ...h, heure, nuit: heure === 'nuit', c: (x) => (h.teinte[1] ? melange(x, h.teinte[0], h.teinte[1]) : x) };
}

function ciel(ctx, L, H, t, m, { nuages = 4, bas = H, astreX = 0.78 } = {}) {
  ctx.fillStyle = degrade(ctx, 0, bas, ...m.ciel);
  ctx.fillRect(0, 0, L, H);
  if (m.nuit) {
    const a = alea(7);
    for (let i = 0; i < 70; i++) {
      ctx.globalAlpha = 0.45 + 0.5 * Math.sin(t * (1 + a() * 2) + i) ** 2;
      rond(ctx, a() * L, a() * bas * 0.8, 1 + a() * 2.2, '#fff7d8');
    }
    ctx.globalAlpha = 1;
    const x = L * astreX, y = H * 0.17;
    rond(ctx, x, y, 74, 'rgba(255,244,200,.12)');
    rond(ctx, x, y, 46, '#fff1c4');
    rond(ctx, x - 14, y - 8, 9, '#f0dc9e'); rond(ctx, x + 14, y + 14, 6, '#f0dc9e');
  } else {
    const x = L * astreX, y = m.heure === 'soir' ? bas * 0.72 : H * 0.17;
    const r = 52 + Math.sin(t * 1.3) * 2;
    rond(ctx, x, y, r * 2, 'rgba(255,240,170,.22)');
    rond(ctx, x, y, r * 1.45, 'rgba(255,240,170,.3)');
    rond(ctx, x, y, r, m.heure === 'soir' ? '#ffe08a' : '#ffe45c');
  }
  const b = alea(21);
  for (let i = 0; i < nuages; i++) {
    const e = 0.7 + b() * 0.8, y = H * (0.07 + b() * 0.24);
    const x = ((b() * (L + 400) + t * (7 + b() * 12)) % (L + 400)) - 200;
    ctx.globalAlpha = m.nuit ? 0.5 : 0.9;
    nuage(ctx, x, y, e, m.nuage);
  }
  ctx.globalAlpha = 1;
}

function nuage(ctx, x, y, e, c) {
  ctx.beginPath();
  for (const [dx, dy, r] of [[-52, 8, 26], [-20, -8, 36], [22, -4, 32], [54, 10, 24]]) {
    ctx.moveTo(x + dx * e + r * e, y + dy * e); ctx.arc(x + dx * e, y + dy * e, r * e, 0, TAU);
  }
  ctx.rect(x - 54 * e, y + 6 * e, 110 * e, 28 * e);
  ctx.fillStyle = c; ctx.fill();
}

/** Collines : bande ondulée jusqu'en bas. */
function vallon(ctx, L, H, y, ampli, periode, phase, couleur) {
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= L + 20; x += 20) {
    ctx.lineTo(x, y + Math.sin(x / periode + phase) * ampli + Math.sin(x / periode * 2.3 + phase * 2) * ampli * 0.3);
  }
  ctx.lineTo(L + 20, H); ctx.closePath(); ctx.fillStyle = couleur; ctx.fill();
}

function sapin(ctx, x, y, h, c, tronc, neige) {
  rect(ctx, x - h * 0.045, y - h * 0.16, h * 0.09, h * 0.17, tronc);
  for (let i = 0; i < 3; i++) {
    const b = y - h * (0.12 + i * 0.25), l = h * (0.3 - i * 0.065);
    poly(ctx, c, x - l, b, x + l, b, x, b - h * 0.4);
    if (neige) poly(ctx, neige, x - l * 0.42, b - h * 0.23, x + l * 0.42, b - h * 0.23, x, b - h * 0.4);
  }
}

function ville(ctx, L, H, t, m) {
  const sol = H * 0.74, { c } = m;
  ciel(ctx, L, H, t, m, { bas: sol });
  const allume = m.heure !== 'jour';
  for (const [graine, hMax, lMin] of [[3, 0.52, 70], [11, 0.36, 105]]) {
    const a = alea(graine), loin = graine === 3;
    const tons = loin ? ['#9dc0d8', '#8fb0cc', '#a9c6d6'] : ['#e98f6f', '#f3c46b', '#5f9ea0', '#d8738a', '#7e8fc9'];
    for (let x = -20; x < L;) {
      const l = lMin + a() * 70, h = H * hMax * (0.55 + a() * 0.45);
      const mur = c(tons[Math.floor(a() * tons.length)]);
      rect(ctx, x, sol - h, l, h, mur);
      rect(ctx, x - 4, sol - h, l + 8, 10, melange(mur, '#1a1030', 0.18));
      const pas = loin ? 26 : 38;
      for (let fy = sol - h + 28; fy < sol - 60; fy += pas * 1.25) {
        for (let fx = x + 13; fx < x + l - pas * 0.6; fx += pas) {
          const lum = a();
          const vive = allume && lum > 0.4 && Math.sin(t * 0.3 + lum * 60) > -0.92;
          rect(ctx, fx, fy, pas * 0.5, pas * 0.66, vive ? '#ffe28a' : melange(mur, '#24305e', allume ? 0.45 : 0.3));
        }
      }
      if (!loin) {
        const store = a() > 0.5 ? '#ffffff' : '#ffd166';
        rect(ctx, x + l * 0.2, sol - 34, l * 0.6, 34, melange(mur, '#24305e', 0.55));
        for (let i = 0; i < 6; i++) rect(ctx, x + l * (0.14 + i * 0.12), sol - 46, l * 0.12 + 1, 14, c(i % 2 ? store : '#d1495b'));
      }
      x += l + (loin ? 6 : 12);
    }
  }
  rect(ctx, 0, sol, L, H, c('#d9d4cf'));
  rect(ctx, 0, sol, L, 9, c('#f1ede8'));
  const rue = H * 0.9; // rue et voiture qui passe
  rect(ctx, 0, rue, L, H, c('#5c5f73'));
  for (let x = 0; x < L; x += 120) rect(ctx, x + 20, rue + (H - rue) * 0.55, 62, 6, c('#f4e7b0'));
  for (const x of [L * 0.08, L * 0.94]) {
    rect(ctx, x - 5, sol - 170, 10, 190, c('#3c3f58'));
    arrondi(ctx, x - 20, sol - 196, 40, 32, 12, allume ? '#ffe9a3' : c('#e8eef5'));
    if (allume) rond(ctx, x, sol - 180, 66, 'rgba(255,230,150,.16)');
  }
  const tour = L + 500, vx = ((t * 170) % tour) - 250, vy = sol + 4;
  ctx.save(); ctx.translate(vx, vy);
  arrondi(ctx, -72, -30, 144, 34, 14, c('#2fa39a'));
  arrondi(ctx, -40, -58, 84, 40, 16, c('#2fa39a'));
  arrondi(ctx, -30, -51, 30, 22, 6, c('#d8f3ff')); arrondi(ctx, 6, -51, 28, 22, 6, c('#d8f3ff'));
  for (const x of [-42, 42]) { rond(ctx, x, 5, 15, '#2a2438'); rond(ctx, x, 5, 6, '#c9c6d6'); }
  rond(ctx, 70, -14, 6, '#fff2b0');
  ctx.restore();
}

function foret(ctx, L, H, t, m) {
  const sol = H * 0.74, { c } = m;
  ciel(ctx, L, H, t, m, { nuages: 2, bas: sol, astreX: 0.62 });
  vallon(ctx, L, H, sol - 130, 18, 170, 1, c('#8cc7a1'));
  let a = alea(5);
  for (let i = 0; i < 16; i++) sapin(ctx, (i + a() * 0.7) * L / 15, sol - 30, 210 + a() * 130, c('#4d9d7c'), c('#6d5140'));
  vallon(ctx, L, H, sol - 34, 9, 120, 2, c('#5fae6a'));
  a = alea(9);
  for (let i = 0; i < 9; i++) { // arbres ronds qui se balancent
    const x = (i + 0.2 + a() * 0.6) * L / 8.6 - 30, h = 190 + a() * 170, y = sol + a() * 26;
    const b = Math.sin(t * 0.9 + i) * 5, v = c(['#2f8f5b', '#3aa766', '#257a52'][i % 3]);
    if (x > L * 0.2 && x < L * 0.78 && h > 250) continue;
    trait(ctx, c('#7a5238'), 20, x, y, x + b * 0.4, y - h * 0.55);
    rond(ctx, x + b, y - h * 0.78, h * 0.25, v);
    rond(ctx, x - h * 0.17 + b, y - h * 0.6, h * 0.19, v);
    rond(ctx, x + h * 0.17 + b, y - h * 0.6, h * 0.19, v);
    rond(ctx, x - h * 0.07 + b, y - h * 0.86, h * 0.07, melange(v, '#ffffff', 0.16));
  }
  vallon(ctx, L, H, sol + 16, 6, 90, 0, c('#7cc46c'));
  a = alea(14);
  for (let i = 0; i < 26; i++) {
    const x = a() * L, y = sol + 40 + a() * (H - sol - 40), b = Math.sin(t * 2 + i) * 3;
    trait(ctx, c('#4f9d50'), 4, x, y, x - 6 + b, y - 15); trait(ctx, c('#4f9d50'), 4, x, y, x + 6 + b, y - 17);
  }
  for (const [x, e] of [[0.13, 1], [0.87, 1.25], [0.3, 0.7]]) {
    const y = sol + (H - sol) * 0.75;
    arrondi(ctx, x * L - 7 * e, y - 22 * e, 14 * e, 24 * e, 6, c('#fff3dd'));
    ctx.beginPath(); ctx.ellipse(x * L, y - 20 * e, 26 * e, 21 * e, 0, Math.PI, TAU); ctx.fillStyle = c('#e4504f'); ctx.fill();
    for (const [dx, dy] of [[-12, -28], [3, -34], [14, -26]]) rond(ctx, x * L + dx * e, y + dy * e, 4 * e, c('#fff3dd'));
  }
  a = alea(33);
  for (let i = 0; i < 18; i++) { // feuilles ou lucioles
    const x = (a() * L + t * (12 + a() * 20) + Math.sin(t + i) * 30) % (L + 40) - 20, y = sol * (0.3 + a() * 0.75) + Math.sin(t * 1.4 + i * 2) * 22;
    if (m.nuit) { ctx.globalAlpha = 0.4 + 0.6 * Math.sin(t * 2.4 + i * 1.7) ** 2; rond(ctx, x, y, 10, 'rgba(240,255,140,.25)'); rond(ctx, x, y, 4, '#f4ff9c'); ctx.globalAlpha = 1; }
    else if (i < 9) ovale(ctx, x, y, 9, 4, c('#d6e26a'), t * 2 + i);
  }
}

function plage(ctx, L, H, t, m) {
  const mer = H * 0.46, sable = H * 0.69, { c } = m;
  ciel(ctx, L, H, t, m, { bas: mer });
  ctx.fillStyle = degrade(ctx, mer, sable, c('#1f8fc4'), c('#4fd0cf')); ctx.fillRect(0, mer, L, H - mer);
  const a = alea(4);
  for (let i = 0; i < 26; i++) {
    const y = mer + 8 + a() * (sable - mer - 20), x = (a() * L + Math.sin(t * 0.8 + i) * 22), l = 24 + a() * 60;
    trait(ctx, 'rgba(255,255,255,.38)', 3, x, y, x + l, y);
  }
  const bx = L * 0.24 + Math.sin(t * 0.2) * 40, by = mer + 12 + Math.sin(t * 1.5) * 3; // voilier
  ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(t * 1.5) * 0.04);
  poly(ctx, c('#d1495b'), -44, 0, 44, 0, 30, 20, -32, 20); rect(ctx, -2, -86, 5, 88, c('#6d5140'));
  poly(ctx, c('#ffffff'), 6, -82, 6, -8, 46, -8); poly(ctx, c('#ffd166'), -5, -70, -5, -8, -34, -8);
  ctx.restore();
  const vague = Math.sin(t * 0.9) * 10; // écume qui va et vient
  vallon(ctx, L, H, sable - 12 + vague, 7, 80, t * 0.25, 'rgba(255,255,255,.85)');
  vallon(ctx, L, H, sable + 2 + vague * 0.6, 7, 80, t * 0.25, c('#efcf93'));
  vallon(ctx, L, H, sable + 26, 6, 130, 1, c('#fbe2ab'));
  ctx.save(); ctx.translate(L * 0.05, H * 0.95); // palmier
  ctx.rotate(Math.sin(t * 0.8) * 0.03);
  ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(10, -190, 74, -330); ctx.lineTo(92, -322); ctx.quadraticCurveTo(38, -180, 22, 0);
  ctx.fillStyle = c('#a9774a'); ctx.fill();
  for (let i = 0; i < 7; i++) {
    const an = -2.9 + i * 0.52 + Math.sin(t * 1.1 + i) * 0.05;
    const ex = 82 + Math.cos(an) * 160, ey = -326 + Math.sin(an) * 90 + 52;
    ctx.beginPath(); ctx.moveTo(82, -326);
    ctx.quadraticCurveTo(82 + Math.cos(an) * 90, -326 + Math.sin(an) * 110 - 22, ex, ey);
    ctx.quadraticCurveTo(82 + Math.cos(an) * 80, -326 + Math.sin(an) * 80 + 16, 82, -326);
    ctx.fillStyle = c(i % 2 ? '#2f9e62' : '#3db674'); ctx.fill();
  }
  rond(ctx, 72, -316, 13, c('#7a4a2c')); rond(ctx, 94, -312, 13, c('#8a5634'));
  ctx.restore();
  ctx.save(); ctx.translate(L * 0.89, H * 0.9); ctx.rotate(0.16); // parasol
  rect(ctx, -4, -230, 8, 240, c('#f4efe6'));
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.moveTo(0, -250); ctx.arc(0, -178, 108, Math.PI + i * Math.PI / 6, Math.PI + (i + 1) * Math.PI / 6); ctx.closePath();
    ctx.fillStyle = c(i % 2 ? '#ffffff' : '#ef5d74'); ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 3; i++) { // mouettes
    const x = ((t * 34 + i * 170) % (L + 200)) - 100, y = H * 0.24 + i * 26 + Math.sin(t + i) * 8, f = Math.sin(t * 5 + i) * 8;
    trait(ctx, c('#ffffff'), 5, x - 22, y - f, x, y, x + 22, y - f);
  }
}

function campagne(ctx, L, H, t, m) {
  const sol = H * 0.7, { c } = m;
  ciel(ctx, L, H, t, m, { bas: sol });
  vallon(ctx, L, H, sol - 110, 34, 210, 0.5, c('#a7d9a0'));
  vallon(ctx, L, H, sol - 56, 26, 160, 3, c('#83c97f'));
  const mx = L * 0.2, my = sol - 60; // moulin
  poly(ctx, c('#fff4e2'), mx - 42, my, mx + 42, my, mx + 26, my - 170, mx - 26, my - 170);
  poly(ctx, c('#c94f4f'), mx - 36, my - 166, mx + 36, my - 166, mx, my - 214);
  arrondi(ctx, mx - 13, my - 42, 26, 42, 12, c('#7a5238')); rond(ctx, mx, my - 92, 10, c('#7fb6d6'));
  ctx.save(); ctx.translate(mx, my - 156); ctx.rotate(t * 0.7);
  for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); rect(ctx, -3, 0, 6, 122, c('#7a5238')); rect(ctx, 3, 28, 24, 90, c('#fffaf0')); }
  rond(ctx, 0, 0, 9, c('#7a5238')); ctx.restore();
  const gx = L * 0.84, gy = sol - 14; // grange
  rect(ctx, gx - 84, gy - 104, 168, 104, c('#d1584f'));
  poly(ctx, c('#6b3d46'), gx - 100, gy - 98, gx - 62, gy - 156, gx + 62, gy - 156, gx + 100, gy - 98);
  rect(ctx, gx - 30, gy - 66, 60, 66, c('#fff4e2')); trait(ctx, c('#d1584f'), 6, gx - 26, gy - 62, gx + 26, gy - 4); trait(ctx, c('#d1584f'), 6, gx + 26, gy - 62, gx - 26, gy - 4);
  vallon(ctx, L, H, sol + 2, 8, 190, 2, c('#94d36b'));
  for (let x = 10; x < L; x += 74) rect(ctx, x, sol - 14, 11, 58, c('#fffaf0'));
  rect(ctx, 0, sol, L, 9, c('#fffaf0')); rect(ctx, 0, sol + 20, L, 9, c('#fffaf0'));
  const a = alea(8);
  for (let i = 0; i < 40; i++) {
    const x = a() * L, y = sol + 62 + a() * (H - sol - 66), b = Math.sin(t * 1.8 + i) * 4;
    trait(ctx, c('#5aa348'), 3, x, y, x + b, y - 20);
    const f = c(['#ff7a93', '#ffd84d', '#ffffff', '#9f86ff'][i % 4]);
    for (let p = 0; p < 5; p++) rond(ctx, x + b + Math.cos(p * TAU / 5) * 5.5, y - 22 + Math.sin(p * TAU / 5) * 5.5, 4.6, f);
    rond(ctx, x + b, y - 22, 3.6, c('#f29b38'));
  }
}

function espace(ctx, L, H, t) {
  const sol = H * 0.74;
  ctx.fillStyle = degrade(ctx, 0, H, '#120a33', '#2c1660', '#5b2a86'); ctx.fillRect(0, 0, L, H);
  const a = alea(2);
  for (let i = 0; i < 110; i++) {
    const v = a(), x = (((a() * L - t * (3 + v * 9)) % L) + L) % L, y = a() * sol;
    ctx.globalAlpha = 0.4 + 0.6 * Math.sin(t * (1 + v) + i) ** 2;
    rond(ctx, x, y, 0.8 + v * 2.2, v > 0.8 ? '#ffd9a0' : '#ffffff');
  }
  ctx.globalAlpha = 1;
  const px = L * 0.8, py = H * 0.24; // planète à anneaux
  ctx.save(); ctx.translate(px, py); ctx.rotate(-0.35);
  ctx.lineWidth = 15; ctx.strokeStyle = '#ffcf7d';
  ctx.beginPath(); ctx.ellipse(0, 0, 138, 34, 0, Math.PI, TAU); ctx.stroke();
  rond(ctx, 0, 0, 78, '#f2798f');
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 78, 0, TAU); ctx.clip();
  rect(ctx, -90, -34, 180, 17, '#ffa49a'); rect(ctx, -90, 10, 180, 24, '#e0607f'); rond(ctx, 40, 34, 90, 'rgba(60,10,80,.2)'); ctx.restore();
  ctx.lineWidth = 15; ctx.strokeStyle = '#ffcf7d';
  ctx.beginPath(); ctx.ellipse(0, 0, 138, 34, 0, 0, Math.PI); ctx.stroke(); ctx.restore();
  rond(ctx, L * 0.16, H * 0.2, 34, '#62d2c3'); rond(ctx, L * 0.16 - 10, H * 0.2 - 6, 8, '#8ee8d9'); rond(ctx, L * 0.16 + 12, H * 0.2 + 12, 6, '#48b0a5');
  const f = (t % 5) / 0.9; // étoile filante
  if (f < 1) { const x = lerp(L * 0.15, L * 0.6, f), y = lerp(H * 0.05, H * 0.32, f); ctx.globalAlpha = 1 - f; trait(ctx, '#ffffff', 4, x, y, x - 90, y - 54); ctx.globalAlpha = 1; }
  const fx = ((t * 60) % (L + 700)) - 200, fy = H * 0.42 + Math.sin(t) * 22; // fusée
  ctx.save(); ctx.translate(fx, fy); ctx.rotate(Math.cos(t) * 0.12);
  const fl = 34 + Math.sin(t * 30) * 9;
  poly(ctx, '#ffb13d', -40, -10, -40, 10, -40 - fl, 0); poly(ctx, '#fff2a8', -40, -5, -40, 5, -40 - fl * 0.5, 0);
  poly(ctx, '#ef5d74', -40, -12, -14, -12, -46, -32); poly(ctx, '#ef5d74', -40, 12, -14, 12, -46, 32);
  ovale(ctx, 4, 0, 50, 17, '#f5f3ff'); ctx.beginPath(); ctx.moveTo(30, -14); ctx.quadraticCurveTo(48, -8, 54, 0); ctx.quadraticCurveTo(48, 8, 30, 14); ctx.fillStyle = '#ef5d74'; ctx.fill();
  rond(ctx, 10, 0, 9, '#62d2c3'); ctx.restore();
  vallon(ctx, L, H, sol, 14, 160, 1, '#8f86c4'); vallon(ctx, L, H, sol + 22, 8, 120, 2, '#aaa1db');
  for (const [x, y, r] of [[0.12, 0.5, 44], [0.38, 0.82, 58], [0.7, 0.45, 38], [0.9, 0.8, 52]]) {
    const cy = sol + 26 + (H - sol - 26) * y; ovale(ctx, x * L, cy, r, r * 0.32, '#8a80c0'); ovale(ctx, x * L, cy + 4, r * 0.84, r * 0.24, '#7a70b2');
  }
}

/** Fenêtre d'intérieur : on y voit le ciel de l'heure choisie. */
function fenetre(ctx, x, y, l, h, t, m, cadre) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, l, h); ctx.clip(); ctx.translate(x, y);
  ctx.fillStyle = degrade(ctx, 0, h, ...m.ciel); ctx.fillRect(0, 0, l, h);
  if (m.nuit) { rond(ctx, l * 0.7, h * 0.3, 18, '#fff1c4'); const a = alea(3); for (let i = 0; i < 12; i++) rond(ctx, a() * l, a() * h, 1.6, '#fff'); }
  else nuage(ctx, ((t * 9) % (l + 160)) - 80, h * 0.4, 0.6, m.nuage);
  ctx.restore();
  ctx.lineWidth = 12; ctx.strokeStyle = cadre; ctx.strokeRect(x, y, l, h);
  trait(ctx, cadre, 8, x + l / 2, y, x + l / 2, y + h); trait(ctx, cadre, 8, x, y + h / 2, x + l, y + h / 2);
}

function interieur(m) { // la lumière reste allumée : teinte plus douce que dehors
  const k = m.nuit ? 0.3 : m.teinte[1] * 0.6;
  return (x) => (k ? melange(x, m.teinte[0], k) : x);
}

function chambre(ctx, L, H, t, m) {
  const sol = H * 0.72, c = interieur(m);
  rect(ctx, 0, 0, L, sol, c('#ffd9c7'));
  for (let x = 0; x < L; x += 88) rect(ctx, x, 0, 44, sol, c('#ffcdb8'));
  rect(ctx, 0, sol - 20, L, 20, c('#fff6ee'));
  rect(ctx, 0, sol, L, H, c('#c98f63'));
  for (let i = 0; i < 6; i++) { const y = sol + (H - sol) * (i / 6) ** 1.4 + 3; trait(ctx, c('#b57d53'), 3, 0, y, L, y); }
  const fx = L * 0.5, fy = H * 0.14;
  fenetre(ctx, fx - 100, fy, 200, 190, t, m, c('#fffaf2'));
  for (const s of [-1, 1]) poly(ctx, c('#5bb8a8'), fx + s * 136, H * 0.1, fx + s * 60, H * 0.1, fx + s * 112, fy + 214, fx + s * 136, fy + 214);
  ovale(ctx, L * 0.5, sol + (H - sol) * 0.56, Math.min(330, L * 0.42), 58, c('#7c86d9')); ovale(ctx, L * 0.5, sol + (H - sol) * 0.56, Math.min(270, L * 0.34), 44, c('#99a2ea'));
  const lx = L * 0.02; // lit
  arrondi(ctx, lx - 30, sol - 128, 40, 168, 12, c('#8a5a3c')); arrondi(ctx, lx - 10, sol - 50, 236, 76, 16, c('#ffffff'));
  arrondi(ctx, lx + 56, sol - 58, 176, 88, 20, c('#ef7f8f')); for (let i = 0; i < 4; i++) rond(ctx, lx + 88 + i * 38, sol - 14 + (i % 2) * 18, 8, c('#ffd6da'));
  arrondi(ctx, lx + 2, sol - 78, 70, 36, 16, c('#fff2c9'));
  const ex = L - 170; // étagère
  arrondi(ctx, ex, sol - 236, 146, 240, 8, c('#8a5a3c'));
  for (let r = 0; r < 3; r++) {
    rect(ctx, ex + 10, sol - 226 + r * 76, 126, 66, c('#6f452d'));
    const a = alea(40 + r);
    for (let x = ex + 14; x < ex + 118;) { const l = 10 + a() * 9, h = 36 + a() * 24; rect(ctx, x, sol - 160 + r * 76 - h, l, h, c(['#5bb8a8', '#ffd166', '#ef7f8f', '#7c86d9', '#ffffff'][Math.floor(a() * 5)])); x += l + 2; }
  }
  const b = Math.sin(t * 0.8) * 0.1; // mobile suspendu
  ctx.save(); ctx.translate(L * 0.2, 0); ctx.rotate(b); trait(ctx, c('#b98d78'), 3, 0, 0, 0, 96);
  ctx.translate(0, 96); ctx.rotate(-b * 2); trait(ctx, c('#b98d78'), 4, -52, 0, 52, 0);
  rond(ctx, -52, 26, 15, c('#ffd166')); rond(ctx, 0, 38, 18, c('#7c86d9')); rond(ctx, 52, 26, 15, c('#5bb8a8')); ctx.restore();
}

function ecole(ctx, L, H, t, m) {
  const sol = H * 0.72, c = interieur(m);
  rect(ctx, 0, 0, L, sol, c('#d5ecdf')); rect(ctx, 0, sol - 120, L, 120, c('#8fc4ae')); rect(ctx, 0, sol - 124, L, 8, c('#fffaf0'));
  rect(ctx, 0, sol, L, H, c('#e0bf8f'));
  for (let i = -8; i < 10; i++) trait(ctx, c('#d1ad79'), 3, L / 2 + i * 80, sol, L / 2 + i * 170, H);
  const tl = Math.min(560, L * 0.62), tx = L / 2 - tl / 2, ty = H * 0.13, th = Math.min(270, sol - ty - 60);
  arrondi(ctx, tx - 14, ty - 14, tl + 28, th + 28, 10, c('#a9744a')); rect(ctx, tx, ty, tl, th, c('#2c6b58'));
  ctx.save(); ctx.globalAlpha = 0.85; ctx.strokeStyle = '#f2fff8'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.font = '700 44px "Comic Sans MS", "Chalkboard SE", cursive'; ctx.fillStyle = '#f2fff8'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('2 + 3 = 5', tx + 30, ty + 66); ctx.fillText('A b c', tx + 34, ty + th - 34);
  const sx = tx + tl - 90, sy = ty + 78;
  ctx.beginPath(); ctx.arc(sx, sy, 34, 0, TAU); ctx.stroke();
  for (let i = 0; i < 8; i++) { const an = i * TAU / 8 + t * 0.2; trait(ctx, '#ffe27a', 5, sx + Math.cos(an) * 46, sy + Math.sin(an) * 46, sx + Math.cos(an) * 62, sy + Math.sin(an) * 62); }
  ctx.restore();
  if (L > 900) fenetre(ctx, 40, H * 0.14, 170, 190, t, m, c('#fffaf0'));
  const hx = L > 900 ? L - 130 : L - 62, hy = L > 900 ? H * 0.22 : H * 0.07, hr = L > 900 ? 54 : 40; // horloge
  rond(ctx, hx, hy, hr, c('#ef7f6b')); rond(ctx, hx, hy, hr * 0.82, '#fffdf5');
  trait(ctx, '#2a1230', 6, hx, hy, hx + Math.sin(t * 0.05) * hr * 0.4, hy - Math.cos(t * 0.05) * hr * 0.4); trait(ctx, '#2a1230', 4, hx, hy, hx + Math.sin(t) * hr * 0.62, hy - Math.cos(t) * hr * 0.62);
  for (const x of [L * 0.1, L * 0.9]) { // pupitres
    arrondi(ctx, x - 78, sol - 26, 156, 20, 6, c('#c98a52')); rect(ctx, x - 66, sol - 8, 10, 74, c('#7d879c')); rect(ctx, x + 56, sol - 8, 10, 74, c('#7d879c'));
    rect(ctx, x - 40, sol - 38, 48, 12, c('#5f8fd9')); rect(ctx, x - 34, sol - 48, 40, 10, c('#ffd166')); rond(ctx, x + 42, sol - 38, 13, c('#e4504f'));
  }
}

function neige(ctx, L, H, t, m) {
  const sol = H * 0.72, { c } = m;
  ciel(ctx, L, H, t, m, { bas: sol, nuages: 3 });
  for (const [x, h, l] of [[0.12, 300, 260], [0.5, 370, 330], [0.9, 280, 280]]) {
    const X = x * L, Y = sol - 30; poly(ctx, c('#93b7dc'), X - l, Y, X, Y - h, X + l, Y);
    poly(ctx, c('#ffffff'), X - l * 0.3, Y - h * 0.7, X, Y - h, X + l * 0.3, Y - h * 0.7, X + l * 0.12, Y - h * 0.62, X, Y - h * 0.72, X - l * 0.14, Y - h * 0.6);
  }
  vallon(ctx, L, H, sol - 48, 20, 180, 2, c('#d6e8f7'));
  const a = alea(6);
  for (let i = 0; i < 11; i++) sapin(ctx, (i + a() * 0.6) * L / 10, sol - 14 - a() * 26, 130 + a() * 100, c('#3f8574'), c('#6d5140'), c('#f7fcff'));
  const X = L * 0.83, Y = sol + 6; // chalet
  rect(ctx, X - 86, Y - 104, 172, 104, c('#a4683f')); for (let i = 1; i < 5; i++) trait(ctx, c('#8c5532'), 3, X - 86, Y - i * 21, X + 86, Y - i * 21);
  rect(ctx, X + 34, Y - 196, 26, 60, c('#8c5532')); poly(ctx, c('#f7fcff'), X - 112, Y - 96, X, Y - 184, X + 112, Y - 96, X + 96, Y - 84, X, Y - 160, X - 96, Y - 84);
  arrondi(ctx, X - 66, Y - 74, 46, 42, 5, '#ffe28a'); arrondi(ctx, X + 12, Y - 70, 42, 70, 6, c('#6b3d2a'));
  for (let i = 0; i < 4; i++) { const k = (t * 0.3 + i / 4) % 1; ctx.globalAlpha = 0.5 * (1 - k); rond(ctx, X + 47 + Math.sin(k * 5) * 12, Y - 204 - k * 90, 10 + k * 20, '#ffffff'); }
  ctx.globalAlpha = 1;
  vallon(ctx, L, H, sol, 12, 220, 0.4, c('#eef7ff')); vallon(ctx, L, H, sol + (H - sol) * 0.45, 8, 170, 2.4, c('#ffffff'));
  const b = alea(12);
  for (let i = 0; i < 90; i++) {
    const v = 40 + b() * 60, y = (b() * H + t * v) % (H + 20) - 10, x = (b() * L + Math.sin(t * 0.8 + i) * 24 + L) % L;
    rond(ctx, x, y, 2 + v / 26, 'rgba(255,255,255,.9)');
  }
}

function chateau(ctx, L, H, t, m) {
  const sol = H * 0.73, { c } = m, X = L * 0.5, Y = sol - 26;
  ciel(ctx, L, H, t, m, { bas: sol, astreX: 0.86 });
  vallon(ctx, L, H, sol - 80, 26, 200, 1.5, c('#9ac8ae'));
  const p = c('#d9cfe6'), o = c('#bfb2d3'), toit = c('#5a6fc4'), allume = m.heure !== 'jour';
  const e = Math.min(1, L / 900);
  ctx.save(); ctx.translate(X, Y); ctx.scale(e, e);
  const tour = (x, l, h) => {
    rect(ctx, x - l / 2, -h, l, h, p); rect(ctx, x + l * 0.22, -h, l * 0.28, h, o);
    poly(ctx, toit, x - l * 0.66, -h, x + l * 0.66, -h, x, -h - l * 1.25);
    arrondi(ctx, x - 11, -h + 34, 22, 40, 11, allume ? '#ffe28a' : c('#6f6390'));
    const my = -h - l * 1.25; trait(ctx, c('#7a5238'), 4, x, my + 6, x, my - 44);
    ctx.beginPath(); ctx.moveTo(x, my - 44);
    for (let i = 0; i <= 6; i++) ctx.lineTo(x + i * 8, my - 44 + Math.sin(t * 5 - i * 0.9) * 4 * (i / 6));
    for (let i = 6; i >= 0; i--) ctx.lineTo(x + i * 8, my - 22 + Math.sin(t * 5 - i * 0.9) * 4 * (i / 6));
    ctx.fillStyle = c('#ef5d74'); ctx.fill();
  };
  tour(-130, 80, 296); tour(130, 80, 296);
  rect(ctx, -300, -150, 600, 150, p); for (let x = -300; x < 300; x += 50) rect(ctx, x + 6, -178, 32, 30, p);
  tour(0, 104, 270); tour(-300, 92, 206); tour(300, 92, 206);
  arrondi(ctx, -46, -112, 92, 150, 46, c('#5b3a2c')); for (let i = -1; i < 2; i++) trait(ctx, c('#7a5238'), 5, i * 24, -96, i * 24, 0);
  for (const x of [-200, 200]) arrondi(ctx, x - 14, -104, 28, 50, 14, allume ? '#ffe28a' : c('#6f6390'));
  ctx.restore();
  vallon(ctx, L, H, sol - 22, 7, 180, 0, c('#7fc27a'));
  poly(ctx, c('#efd9a7'), X - 44 * e, sol - 26, X + 44 * e, sol - 26, X + L * 0.2, H, X - L * 0.2, H);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = X + s * (L * 0.2 + i * L * 0.12), y = sol + 24 + i * 16; rond(ctx, x, y - 26, 34, c('#3f9c62')); rond(ctx, x - 10, y - 34, 5, c('#ff8fa3')); rond(ctx, x + 12, y - 22, 5, c('#ffd84d')); rond(ctx, x, y - 12, 5, c('#ffffff')); }
}

function ocean(ctx, L, H, t, m) {
  const sol = H * 0.78, { c } = m;
  ctx.fillStyle = degrade(ctx, 0, H, c('#4fd3dc'), c('#1c8fc0'), c('#175a99')); ctx.fillRect(0, 0, L, H);
  for (let i = 0; i < 6; i++) { // rayons de lumière
    const x = L * (i / 5) + Math.sin(t * 0.3 + i) * 40; ctx.globalAlpha = Math.max(0, (m.nuit ? 0.05 : 0.12) + 0.05 * Math.sin(t * 0.7 + i * 2));
    poly(ctx, '#ffffff', x - 20, 0, x + 44, 0, x - 60, sol, x - 210, sol);
  }
  ctx.globalAlpha = 1;
  vallon(ctx, L, H, sol - 80, 26, 130, 2, c('#2676ac'));
  const a = alea(17), tons = ['#ffb13d', '#ff7a93', '#ffe45c', '#b79bff', '#ffffff'];
  for (let i = 0; i < 10; i++) {
    const s = a() > 0.5 ? 1 : -1, v = 24 + a() * 46, e = 0.6 + a() * 0.9, y = H * (0.1 + a() * 0.6) + Math.sin(t * 1.2 + i) * 10;
    let x = (a() * (L + 160) + t * v) % (L + 160) - 80; if (s < 0) x = L - x;
    ctx.save(); ctx.translate(x, y); ctx.scale(s * e, e); const q = Math.sin(t * 8 + i) * 8, f = c(tons[i % 5]);
    poly(ctx, f, -20, 0, -44, -18 + q, -44, 18 + q); ovale(ctx, 0, 0, 30, 18, f); ovale(ctx, -3, 0, 6, 17, 'rgba(255,255,255,.45)');
    rond(ctx, 16, -4, 5, '#ffffff'); rond(ctx, 17, -4, 2.6, '#2a1230'); ctx.restore();
  }
  vallon(ctx, L, H, sol, 9, 140, 1, c('#e8d79f'));
  for (let i = 0; i < 9; i++) { // algues
    const x = L * (0.03 + i * 0.12), y = sol + 16 + (i % 3) * 14, h = 110 + (i * 53) % 100; if (i > 2 && i < 6) continue;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x + k * 15, y); for (let j = 1; j <= 8; j++) ctx.lineTo(x + k * 15 + Math.sin(t * 1.6 + j * 0.7 + i) * j * 2.6, y - (h - k * 22) * j / 8); ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.strokeStyle = c(k % 2 ? '#2f9e76' : '#45ba84'); ctx.stroke(); }
  }
  for (const [x, f] of [[0.24, '#ff7a93'], [0.8, '#ff9f5a']]) { const X = x * L, Y = sol + 26; for (const [dx, h] of [[-26, 46], [0, 74], [24, 54]]) { trait(ctx, c(f), 15, X, Y, X + dx, Y - h); rond(ctx, X + dx, Y - h, 11, c(f)); } }
  for (let i = 0; i < 26; i++) { const k = (t * (0.08 + a() * 0.1) + a()) % 1, r = 3 + a() * 9; ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(a() * L + Math.sin(t * 2 + i) * 8, H * (1 - k), r, 0, TAU); ctx.stroke(); }
}

function desert(ctx, L, H, t, m) {
  const sol = H * 0.7, { c } = m;
  ciel(ctx, L, H, t, m, { bas: sol, nuages: 1, astreX: 0.25 });
  for (const [x, h] of [[0.62, 210], [0.8, 150]]) { const X = x * L; poly(ctx, c('#eab565'), X - h * 1.1, sol, X, sol - h, X + h * 1.1, sol); poly(ctx, c('#cf924b'), X + h * 0.25, sol, X, sol - h, X + h * 1.1, sol); }
  vallon(ctx, L, H, sol - 26, 28, 230, 0.6, c('#f4c878')); vallon(ctx, L, H, sol + 20, 18, 190, 2.8, c('#f8d791'));
  for (const [x, y, e] of [[0.07, 0.4, 1.25], [0.94, 0.5, 1.1], [0.4, 0, 0.55]]) { // cactus
    ctx.save(); ctx.translate(x * L, sol + 20 + (H - sol) * y * 0.6); ctx.scale(e, e); ctx.rotate(Math.sin(t + x * 9) * 0.015); const v = c('#3f9d6b');
    trait(ctx, v, 36, 0, 0, 0, -140); trait(ctx, v, 22, 0, -56, -44, -56, -44, -98); trait(ctx, v, 22, 0, -76, 42, -76, 42, -122);
    for (let i = 0; i < 5; i++) { trait(ctx, c('#dff2c6'), 3, -8, -26 - i * 24, -4, -30 - i * 24); trait(ctx, c('#dff2c6'), 3, 6, -34 - i * 24, 10, -38 - i * 24); }
    rond(ctx, 0, -160, 10, c('#ff7a93')); ctx.restore();
  }
  const bx = ((t * 80) % (L + 400)) - 100, by = sol + 70 - Math.abs(Math.sin(t * 3)) * 22; // buisson qui roule
  ctx.save(); ctx.translate(bx, by); ctx.rotate(t * 3.2); ctx.strokeStyle = c('#a8743c'); ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(0, 0, 25, 9 + i * 3, i * 0.7, 0, TAU); ctx.stroke(); } ctx.restore();
}

function spectacle(ctx, L, H, t) {
  const sol = H * 0.74;
  ctx.fillStyle = degrade(ctx, 0, sol, '#2b1245', '#5a1f5e'); ctx.fillRect(0, 0, L, H);
  const a = alea(5);
  for (let i = 0; i < 40; i++) { const x = (i % 10 + 0.5) * L / 10, y = (Math.floor(i / 10) + 0.6) * sol / 4.6; ctx.globalAlpha = 0.25 + 0.6 * Math.max(0, Math.sin(t * 2.4 - (i % 10) * 0.6 + a())); rond(ctx, x, y, 6, '#ffd166'); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = degrade(ctx, sol, H, '#c98246', '#8a5230'); ctx.fillRect(0, sol, L, H - sol);
  for (let i = -8; i <= 8; i++) trait(ctx, 'rgba(70,30,20,.35)', 3, L / 2 + i * 70, sol, L / 2 + i * 150, H);
  rect(ctx, 0, sol, L, 7, '#ffcf7d');
  [['#ff7ab0', 0.28], ['#ffe27a', 0.5], ['#6fe0e8', 0.72]].forEach(([c, x], i) => { // projecteurs
    const cx = L * x + Math.sin(t * 0.8 + i * 2) * L * 0.13; ctx.globalAlpha = 0.22; poly(ctx, c, L * x - 14, 0, L * x + 14, 0, cx + 120, H * 0.86, cx - 120, H * 0.86); ovale(ctx, cx, H * 0.86, 124, 30, c); ctx.globalAlpha = 1;
  });
  const lr = Math.min(190, L * 0.15); // rideaux
  for (const s of [0, 1]) for (let i = 0; i < 5; i++) { const x = s ? L - (i + 1) * lr / 5 : i * lr / 5, on = Math.sin(t * 0.9 + i) * 5; poly(ctx, i % 2 ? '#c81f4e' : '#a0153c', x, 0, x + lr / 5 + 1, 0, x + lr / 5 + 1 + on, H * 0.9, x + on, H * 0.9); }
  const n = Math.ceil(L / 130); for (let i = 0; i < n; i++) ovale(ctx, (i + 0.5) * L / n, 0, L / n / 2 + 3, 72, i % 2 ? '#c81f4e' : '#b0183f'); rect(ctx, 0, 0, L, 20, '#ffcf7d');
}

function uni(ctx, L, H, t, m, options) {
  const f = options.couleur || '#ff8fa3';
  ctx.fillStyle = degrade(ctx, 0, H, melange(f, '#ffffff', 0.25), melange(f, '#1a1030', 0.12)); ctx.fillRect(0, 0, L, H);
  const a = alea(19), tons = [melange(f, '#ffffff', 0.55), melange(f, '#ffe45c', 0.6), melange(f, '#1a1030', 0.25)];
  for (let i = 0; i < 46; i++) {
    const x = a() * L, y = (a() * (H + 60) + t * (22 + a() * 40)) % (H + 60) - 30, r = 6 + a() * 10, an = t * (0.6 + a()) + i;
    ctx.save(); ctx.translate(x + Math.sin(t + i) * 12, y); ctx.rotate(an); if (i % 3) rect(ctx, -r, -r * 0.4, r * 2, r * 0.8, tons[i % 3]); else rond(ctx, 0, 0, r * 0.7, tons[0]); ctx.restore();
  }
}

export const DECORS = {
  ville: { nom: 'Ville', f: ville }, foret: { nom: 'Forêt', f: foret }, plage: { nom: 'Plage', f: plage },
  campagne: { nom: 'Campagne', f: campagne }, espace: { nom: 'Espace', f: espace, sansHeure: true },
  chambre: { nom: 'Chambre', f: chambre }, ecole: { nom: 'École', f: ecole }, neige: { nom: 'Neige', f: neige },
  chateau: { nom: 'Château', f: chateau }, ocean: { nom: 'Sous l’eau', f: ocean }, desert: { nom: 'Désert', f: desert },
  spectacle: { nom: 'Spectacle', f: spectacle, sansHeure: true }, uni: { nom: 'Confettis', f: uni, sansHeure: true },
};

export function dessinerDecor(ctx, L, H, t, nom, heure = 'jour', options = {}) {
  ctx.save();
  (Object.hasOwn(DECORS, nom) ? DECORS[nom] : DECORS.campagne).f(ctx, L, H, t, monde(heure), options);
  ctx.restore();
}
