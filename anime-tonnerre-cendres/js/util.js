// Petits outils mathematiques partages (aucune dependance navigateur : utilisable aussi sous Node).
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const remap = (x, a, b) => clamp((x - a) / (b - a));
export const DEG = Math.PI / 180;

// Courbes d'animation (t dans [0,1]).
export const EASE = {
  lin: (t) => t,
  in: (t) => t * t * t,                       // depart lent, arrivee seche
  out: (t) => 1 - Math.pow(1 - t, 3),         // impact puis amorti
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  snap: (t) => 1 - Math.pow(1 - t, 6),        // claque tout de suite
  back: (t) => { const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }, // depasse puis revient
  elastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1),
  hold: (t) => (t < 1 ? 0 : 1),
  step: (t) => (t < 0.5 ? 0 : 1),
};

// Hasard reproductible.
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
// Bruit 1D lisse.
export function noise1(x) { const i = Math.floor(x), f = x - i; const u = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), u) * 2 - 1; }
