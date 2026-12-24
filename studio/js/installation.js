// Installation de Fabobine sur l'écran d'accueil, et service worker commun au site.

export const estInstallee = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/** Devine l'appareil. Les iPad récents se présentent comme un Mac : on regarde s'il y a un écran tactile. */
export function appareil(nav = navigator) {
  const ua = nav.userAgent;
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
  const ios = ipad || /iPhone|iPod/.test(ua), android = /Android/.test(ua);
  const integre = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Snapchat|Line\/|Twitter|LinkedInApp|Pinterest|MicroMessenger/i.test(ua)
    || (android && /; wv\)/.test(ua)) || (ios && /AppleWebKit/.test(ua) && !/Safari\//.test(ua) && !estInstallee());
  const autre = ios && /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua);
  return { type: ipad ? 'ipad' : ios ? 'iphone' : android ? 'android' : 'ordinateur', ios, integre, autre, macSafari: !ios && /Macintosh/.test(ua) && /Version\/.*Safari/.test(ua), firefox: /Firefox/.test(ua) };
}

// Chrome et Edge préviennent quand l'installation en un clic est possible : on garde l'invitation.
let invite = null; const ecouteurs = new Set(), prevenir = () => ecouteurs.forEach((f) => f());
export let vientDInstaller = false;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e; prevenir(); });
addEventListener('appinstalled', () => { invite = null; vientDInstaller = true; prevenir(); });
export const installationDirecte = () => invite !== null;
export const quandInstallationChange = (f) => ecouteurs.add(f);
export async function installer() {
  if (!invite) return false;
  const i = invite; invite = null; await i.prompt(); const { outcome } = await i.userChoice; prevenir(); return outcome === 'accepted';
}

/** Le service worker à la racine du site s'occupe du jeu et du studio : il rend Fabobine utilisable hors ligne. */
export function activerHorsLigne() {
  if (!('serviceWorker' in navigator) || new URLSearchParams(location.search).has('debug')) return;
  const enregistrer = () => navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url)).catch((e) => console.warn('Mode hors ligne indisponible', e));
  if (document.readyState === 'complete') enregistrer(); else addEventListener('load', enregistrer);
}
