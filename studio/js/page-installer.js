// La page « Installer » : les bonnes étapes pour l'appareil détecté.
import { el, bouton, choixBoutons, toast } from './ui.js';
import { appareil, estInstallee, installationDirecte, quandInstallationChange, installer, activerHorsLigne } from './installation.js';

const zone = document.getElementById('installer'), a = appareil();
let vue = a.type, installee = false;

// Dessins simples et neutres : on montre l'idée, pas une copie d'un écran réel.
function dessin(...formes) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('aria-hidden', 'true');
  for (const [balise, attributs, texte] of formes) { const f = document.createElementNS(ns, balise); for (const [k, v] of Object.entries(attributs)) f.setAttribute(k, v); if (texte) f.textContent = texte; s.append(f); }
  return s;
}
const T = { fill: 'none', stroke: '#2a1230', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, F = { ...T, stroke: '#b0183f', 'stroke-width': 5 };
const appli = (x, y, c) => ['rect', { x, y, width: 16, height: 16, rx: 4, fill: c }];
const tel = ['rect', { ...T, x: 24, y: 8, width: 52, height: 84, rx: 9, fill: '#fff' }], tab = ['rect', { ...T, x: 10, y: 16, width: 80, height: 68, rx: 8, fill: '#fff' }];
const fleche = (x, y, k = 1) => [['path', { ...F, d: `M${x} ${y}v${-17 * k}m${-6 * k} ${6 * k}l${6 * k} ${-6 * k}l${6 * k} ${6 * k}` }], ['path', { ...F, d: `M${x - 6 * k} ${y - 7 * k}h${-4 * k}v${14 * k}h${20 * k}v${-14 * k}h${-4 * k}` }]];
const D = {
  partagerIphone: () => dessin(tel, ['path', { ...T, 'stroke-width': 3, d: 'M25 68h50' }], ...fleche(50, 82, 0.8), ['circle', { cx: 50, cy: 80, r: 17, fill: 'none', stroke: '#ffd24a', 'stroke-width': 4 }]),
  partagerIpad: () => dessin(tab, ['path', { ...T, 'stroke-width': 3, d: 'M11 38h78' }], ...fleche(72, 31, 0.6), ['circle', { cx: 72, cy: 28, r: 14, fill: 'none', stroke: '#ffd24a', 'stroke-width': 4 }]),
  liste: () => dessin(['rect', { x: 10, y: 14, width: 80, height: 72, rx: 10, fill: '#fff' }], ['path', { ...T, stroke: '#c9b4c6', d: 'M20 29h36M20 71h36' }], ['rect', { x: 10, y: 38, width: 80, height: 24, fill: '#ffd24a' }], ['path', { ...T, d: 'M20 50h34' }], ['rect', { ...T, 'stroke-width': 3, x: 68, y: 42, width: 16, height: 16, rx: 4 }], ['path', { ...T, 'stroke-width': 3, d: 'M76 46v8M72 50h8' }]),
  ajouter: () => dessin(['rect', { x: 10, y: 20, width: 80, height: 60, rx: 10, fill: '#fff' }], ['rect', { x: 52, y: 26, width: 34, height: 15, rx: 7.5, fill: '#b0183f' }], ['text', { x: 69, y: 36.5, 'text-anchor': 'middle', 'font-size': 8, 'font-weight': 700, fill: '#fff', 'font-family': 'sans-serif' }, 'Ajouter'], ['image', { href: 'icones/icone-192.png', x: 18, y: 47, width: 26, height: 26 }], ['path', { ...T, stroke: '#c9b4c6', d: 'M54 55h28M54 66h18' }]),
  menu: () => dessin(tel, ...[18, 25, 32].map((y) => ['circle', { cx: 66, cy: y, r: 2.6, fill: '#b0183f' }]), ['circle', { cx: 66, cy: 25, r: 14, fill: 'none', stroke: '#ffd24a', 'stroke-width': 4 }]),
  barre: () => dessin(tab, ['path', { ...T, 'stroke-width': 3, d: 'M11 36h78' }], ['rect', { x: 18, y: 22, width: 48, height: 8, rx: 4, fill: '#e6d3de' }], ['path', { ...F, 'stroke-width': 3.5, d: 'M76 20v9m-4-4l4 4 4-4M71 32h10' }], ['circle', { cx: 76, cy: 26, r: 12, fill: 'none', stroke: '#ffd24a', 'stroke-width': 4 }]),
  accueil: () => dessin(tel, appli(32, 20, '#e6d3de'), appli(52, 20, '#e6d3de'), appli(32, 42, '#e6d3de'), ['image', { href: 'icones/icone-192.png', x: 51, y: 41, width: 18, height: 18 }]),
  lien: () => dessin(tel, ['circle', { ...T, cx: 50, cy: 46, r: 18 }], ['path', { fill: '#b0183f', d: 'M58 38l-5 11-11 5 5-11z' }]),
};
const etape = (d, titre, texte) => el('li', {}, d, el('div', {}, el('strong', {}, titre), texte));

const conseil = () => el('p', { class: 'alerte' }, el('strong', {}, 'Installe avant de créer. '), 'Sur iPhone et iPad, l’application installée a son propre rangement, séparé de celui de Safari. Si tu as déjà des créations ici, ouvre-les, touche « Sauvegarder dans un fichier », puis « Restaurer un fichier » dans l’application.');
function copierLien() {
  const url = new URL('installer.html', location.href).href;
  const dire = () => toast('Lien copié. Colle-le dans Safari.');
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(dire, () => prompt('Copie ce lien :', url)); else prompt('Copie ce lien :', url);
}

function pas() {
  const ici = vue === a.type;
  if (ici && a.integre) return [el('h2', {}, a.ios ? 'Ouvre d’abord cette page dans Safari' : 'Ouvre d’abord cette page dans ton navigateur'), el('p', {}, 'Tu es dans le navigateur d’une autre application. Il ne permet pas d’installer Fabobine.'), el('ol', { class: 'etapes' },
    etape(D.menu(), `Touche le menu, puis « Ouvrir dans ${a.ios ? 'Safari' : 'le navigateur'} »`, 'Le menu est souvent représenté par trois points ou une boussole.'), etape(D.lien(), 'Sinon, copie le lien', `Colle-le ensuite dans ${a.ios ? 'Safari' : 'Chrome'}.`)), bouton('Copier le lien', copierLien, { ico: 'copie', classe: 'principal gros-bouton' })];
  if (vue === 'iphone' || vue === 'ipad') return [el('h2', {}, `Installer sur ton ${vue === 'ipad' ? 'iPad' : 'iPhone'}`), ici && a.autre && el('p', { class: 'aide' }, 'Tu n’es pas dans Safari. Ces étapes marchent souvent ici aussi ; si tu ne trouves pas, ouvre cette page dans Safari.'), el('ol', { class: 'etapes' },
    etape(vue === 'ipad' ? D.partagerIpad() : D.partagerIphone(), '1. Touche Partager', `Le carré avec une flèche, ${vue === 'ipad' ? 'en haut à droite' : 'en bas de l’écran'}. Il est parfois rangé dans le menu « … ».`),
    etape(D.liste(), '2. « Sur l’écran d’accueil »', 'Fais défiler la liste vers le bas si besoin.'), etape(D.ajouter(), '3. Touche Ajouter', 'L’icône Fabobine apparaît sur ton écran d’accueil. C’est fini !')),
    el('p', { class: 'aide' }, 'Apple demande de faire ces trois gestes soi-même : aucun bouton ne peut les remplacer.'), conseil()];
  if (vue === 'android') return [el('h2', {}, 'Installer sur Android'), el('ol', { class: 'etapes' }, etape(D.menu(), '1. Ouvre le menu du navigateur', 'Les trois points ou les trois traits, en haut ou en bas.'), etape(D.liste(), '2. « Installer l’application »', 'Ou « Ajouter à l’écran d’accueil », selon le navigateur.'), etape(D.accueil(), '3. Confirme', 'L’icône Fabobine apparaît avec tes applications.'))];
  if (ici && a.macSafari) return [el('h2', {}, 'Installer sur Mac'), el('ol', { class: 'etapes' }, etape(D.partagerIpad(), '1. Clique sur Partager', 'Le carré avec une flèche, en haut de Safari. Ou bien le menu Fichier.'), etape(D.ajouter(), '2. « Ajouter au Dock »', 'Puis clique sur Ajouter. Il faut macOS Sonoma ou plus récent.')), conseil()];
  return [el('h2', {}, 'Installer sur ordinateur'), el('ol', { class: 'etapes' }, etape(D.barre(), '1. Cherche l’icône d’installation', 'Dans Chrome ou Edge, à droite de la barre d’adresse. Sinon : menu, puis « Installer ».'), etape(D.ajouter(), '2. Confirme', 'Fabobine s’ouvre dans sa propre fenêtre.')), ici && a.firefox && el('p', { class: 'aide' }, 'Firefox ne propose pas toujours l’installation sur ordinateur. Ajoute la page à tes marque-pages, ou ouvre-la dans Chrome ou Edge.')];
}

function afficher() {
  let contenu;
  if (estInstallee() || installee) contenu = [el('h2', {}, 'Fabobine est installée'), el('p', {}, 'Tu la trouveras avec tes autres applications.'), el('a', { class: 'btn principal gros-bouton', href: './' }, 'Ouvrir Fabobine')];
  else if (installationDirecte() && vue === a.type) contenu = [el('h2', {}, 'Prête à installer'), el('p', {}, 'Un seul bouton, puis confirme.'), bouton('Installer Fabobine', installer, { ico: 'telecharger', classe: 'principal gros-bouton' })];
  else contenu = pas();
  zone.replaceChildren(...contenu.filter(Boolean));
}
addEventListener('appinstalled', () => { installee = true; afficher(); });
quandInstallationChange(afficher);
document.getElementById('choix-appareil').append(choixBoutons('Appareil', { iphone: 'iPhone', ipad: 'iPad', android: 'Android', ordinateur: 'Ordinateur' }, vue, (v) => { vue = v; afficher(); zone.scrollIntoView({ block: 'start' }); }));
// Android sait dire si l'application est déjà là ; les autres navigateurs, non.
navigator.getInstalledRelatedApps?.().then((l) => { if (l.length) { installee = true; afficher(); } }).catch(() => {});
afficher(); activerHorsLigne();
