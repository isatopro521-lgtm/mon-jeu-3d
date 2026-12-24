// Briques d'interface. Aucun innerHTML : les textes de l'utilisateur passent toujours par textContent.
import { dessinerPerso } from './persos.js';
import { typo } from './dessin.js';

export function el(balise, props = {}, ...enfants) {
  const n = document.createElement(balise);
  for (const [cle, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (cle.startsWith('on')) n.addEventListener(cle.slice(2), v);
    else if (cle === 'class') n.className = v;
    else if (cle === 'cle') n.dataset.cle = v; // sert à retrouver le focus après un réaffichage
    else if (cle.includes('-') || cle === 'role' || cle === 'for' || cle === 'list') n.setAttribute(cle, v === true ? 'true' : v);
    else n[cle] = v;
  }
  n.append(...enfants.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false).map((x) => (typeof x === 'string' ? typo(x) : x)));
  return n;
}

const TRACES = {
  lecture: 'M7 4l13 8-13 8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', plus: 'M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z',
  gauche: 'M15.5 4L7 12l8.5 8 1.9-2L11 12l6.4-6z', droite: 'M8.5 4L17 12l-8.5 8-1.9-2L13 12 6.6 6z',
  fermer: 'M6.4 4.6L12 10.2l5.6-5.6 1.8 1.8L13.8 12l5.6 5.6-1.8 1.8L12 13.8l-5.6 5.6-1.8-1.8L10.2 12 4.6 6.4z',
  corbeille: 'M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7zm4 2v8h1.6v-8zm3 0v8h1.6v-8z', copie: 'M8 3h12v13h-3v5H4V8h4zm2 2v3h7v6h1V5zM6 10v9h9v-9z',
  telecharger: 'M11 3h2v9l3.5-3.5L18 10l-6 6-6-6 1.5-1.5L11 12zM4 18h16v3H4z', partager: 'M12 2l5 5-1.4 1.5L13 5.9V15h-2V5.9L8.4 8.5 7 7zM5 10h4v2H7v8h10v-8h-2v-2h4v12H5z',
  annuler: 'M9 5v4c7 0 11 3 11 10-2-4-5-5.500-11-5.500V18L3 11.500z', crayon: 'M4 16.500L15.500 5l3.500 3.500L7.500 20H4zM17 3.500l3.500 3.500-1 1L16 4.500z',
  plein: 'M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z', suivant: 'M5 4l10 8-10 8zM17 4h3v16h-3z', precedent: 'M19 4L9 12l10 8zM4 4h3v16H4z',
  son: 'M4 9h4l5-5v16l-5-5H4zM16 8c2 2 2 6 0 8l1.500 1.500c3-3 3-8 0-11z', muet: 'M4 9h4l5-5v16l-5-5H4zM16 9.500l1.500-1.500L19 10l2-2 1 1.500-2 2.500 2 2-1.500 1.500-2-2-2 2L15 14l2-2z',
  menu: 'M12 4a2 2 0 100 4 2 2 0 000-4zm0 6a2 2 0 100 4 2 2 0 000-4zm0 6a2 2 0 100 4 2 2 0 000-4z', baguette: 'M4 18L15 7l2 2L6 20zM17 3l.8 2.200L20 6l-2.200.8L17 9l-.8-2.200L14 6l2.200-.8zM8 3l.6 1.600L10 5l-1.400.6L8 7l-.6-1.400L6 5l1.400-.4zM19 12l.6 1.600L21 14l-1.400.6L19 16l-.6-1.400L17 14l1.400-.4z',
  de: 'M5 3h14l2 2v14l-2 2H5l-2-2V5zm3 3.500a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm8 0a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm-4 4a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm-4 4a1.500 1.500 0 100 3 1.500 1.500 0 000-3zm8 0a1.500 1.500 0 100 3 1.500 1.500 0 000-3z',
};
export function icone(nom) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ico');
  p.setAttribute('d', TRACES[nom]); p.setAttribute('fill-rule', 'evenodd'); s.append(p); return s;
}
/** Bouton avec icône ; sans texte visible, `titre` sert de libellé. */
export function bouton(texte, action, { ico, classe = '', titre, ...reste } = {}) {
  return el('button', { type: 'button', class: `btn ${classe}`, onclick: action, title: titre, 'aria-label': texte ? undefined : titre, ...reste }, ico && icone(ico), texte && el('span', {}, texte));
}

let numero = 0;
export function champ(libelle, controle, aide) {
  controle.id ||= `champ-${++numero}`;
  return el('div', { class: 'champ' }, el('label', { for: controle.id }, libelle), controle, aide && el('p', { class: 'aide' }, aide));
}
export function liste(options, valeur, surChoix, props = {}) {
  const s = el('select', { onchange: () => surChoix(s.value), ...props }, Object.entries(options).map(([v, o]) => el('option', { value: v }, typeof o === 'string' ? o : o.nom)));
  s.value = valeur; return s;
}
/** Rangée de choix exclusifs (boutons à bascule). */
export function choixBoutons(nom, options, valeur, surChoix, cle) {
  return el('div', { class: 'choix', role: 'group', 'aria-label': nom }, Object.entries(options).map(([v, o]) => el('button', {
    type: 'button', class: 'puce', 'aria-pressed': String(v === valeur), cle: `${cle ?? nom}-${v}`,
    onclick(e) { for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); surChoix(v); },
  }, typeof o === 'string' ? o : o.nom)));
}
export function interrupteur(texte, coche, surChange, cle) {
  const c = el('input', { type: 'checkbox', checked: coche, cle, onchange: () => surChange(c.checked) });
  return el('label', { class: 'interrupteur' }, c, el('span', {}, texte));
}

/** Boîte de dialogue ; se ferme avec Échap, la croix ou dialogue.close(). */
export function dialogue(titre, contenu, { classe = '', surFerme, fermable = () => true } = {}) {
  const idTitre = `titre-${++numero}`;
  const d = el('dialog', { class: classe, 'aria-labelledby': idTitre },
    el('div', { class: 'boite' }, el('header', {}, el('h2', { id: idTitre }, titre), bouton('', () => { if (fermable()) d.close(); }, { ico: 'fermer', titre: 'Fermer', classe: 'rond' })), el('div', { class: 'corps' }, contenu)));
  d.addEventListener('cancel', (e) => { if (e.target === d && !fermable()) e.preventDefault(); });
  d.addEventListener('close', () => { d.remove(); surFerme?.(); });
  d.addEventListener('pointerdown', (e) => { if (e.target === d && fermable()) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
export function confirmer(titre, message, oui) {
  return new Promise((ok) => {
    let reponse = false;
    const d = dialogue(titre, [el('p', {}, message), el('div', { class: 'actions' }, bouton('Annuler', () => d.close(), { classe: 'discret' }), bouton(oui, () => { reponse = true; d.close(); }, { classe: 'danger' }))], { classe: 'petite', surFerme: () => ok(reponse) });
  });
}
export function demander(titre, libelle, valeur, max) {
  return new Promise((ok) => {
    let reponse = null;
    const saisie = el('input', { type: 'text', value: valeur, maxLength: max, autocomplete: 'off' });
    const f = el('form', { onsubmit(e) { e.preventDefault(); reponse = saisie.value.trim() || null; d.close(); } }, champ(libelle, saisie), el('div', { class: 'actions' }, bouton('Annuler', () => d.close(), { classe: 'discret' }), el('button', { class: 'btn principal' }, 'Valider')));
    const d = dialogue(titre, f, { classe: 'petite', surFerme: () => ok(reponse) }); saisie.focus(); saisie.select();
  });
}

let zone = null;
export function toast(message, { action, duree = 4500, alerte = false } = {}) {
  zone ??= el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  (document.querySelector('dialog[open]:last-of-type') ?? document.body).append(zone); // au-dessus d'une boîte ouverte
  const t = el('div', { class: `toast${alerte ? ' alerte' : ''}` }, el('span', {}, message), action && bouton(action.texte, () => { t.remove(); action.faire(); }, { classe: 'mini' }));
  zone.append(t); setTimeout(() => t.remove(), duree);
}
document.addEventListener('close', (e) => { if (zone && e.target.contains?.(zone)) document.body.append(zone); }, true);

export const mouvementReduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const minutes = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Petit portrait d'un rôle. */
export function portrait(role, cote = 64, pied = true) {
  const c = el('canvas', { width: cote * 2, height: cote * 2, 'aria-hidden': 'true' }), ctx = c.getContext('2d'); c.style.width = c.style.height = `${cote}px`;
  ctx.scale(cote / 32, cote / 32); if (pied) dessinerPerso(ctx, 32, 60, 0.25, role, { t: 1 }); else dessinerPerso(ctx, 30, 105, 0.5, role, { t: 1 });
  return c;
}

// --- Remise d'un fichier à l'utilisateur ------------------------------------------------------
export function partagePossible(fichier) { try { return !!navigator.canShare?.({ files: [fichier] }); } catch { return false; } }
export async function partager(fichier, titre) {
  try { await navigator.share({ files: [fichier], title: titre }); return true; }
  catch (e) { if (e.name !== 'AbortError') toast('Le partage n’a pas fonctionné. Essaie « Télécharger ».', { alerte: true }); return false; }
}
export function telecharger(fichier) {
  const url = URL.createObjectURL(fichier), a = el('a', { href: url, download: fichier.name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 120000);
}
