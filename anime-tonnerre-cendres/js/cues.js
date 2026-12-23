// Chronologie partagee entre l'image (navigateur) et le son (scripts Python/Node) : AUCUNE dependance.
export const DUREE = 70;

// Repliques (t = debut en secondes). pasDeTexte : cris sans sous-titre.
export const VOIX_CUES = [
  { id: 'v1', t: 3.7, perso: 'vorax', texte: '« Alors, Kaël… on tremble ? »' },
  { id: 'k1', t: 6.65, perso: 'kael', texte: '« Je tremble… d\'impatience. »' },
  { id: 'k_hah', t: 12.2, perso: 'kael', pasDeTexte: true },
  { id: 'v_hah', t: 15.25, perso: 'vorax', pasDeTexte: true },
  { id: 'k_hah', t: 16.72, perso: 'kael', pasDeTexte: true },
  { id: 'k_ugh', t: 20.95, perso: 'kael', pasDeTexte: true },
  { id: 'v2', t: 23.6, perso: 'vorax', texte: '« Trop lent. »' },
  { id: 'v3', t: 26.6, perso: 'vorax', texte: '« Reste à terre. C\'est fini. »' },
  { id: 'm1', t: 30.1, perso: 'mira', texte: '« Relève-toi, Kaël. Toujours. »' },
  { id: 'k2', t: 35.55, perso: 'kael', texte: '« Ce n\'est… pas fini ! »' },
  { id: 'k_cri', t: 38.15, perso: 'kael', pasDeTexte: true },
  { id: 'v4', t: 40.75, perso: 'vorax', texte: '« Cette foudre… impossible ! »' },
  { id: 'k_hah', t: 42.95, perso: 'kael', pasDeTexte: true },
  { id: 'v_cri', t: 46.3, perso: 'vorax', pasDeTexte: true },
  { id: 'v5', t: 48.45, perso: 'vorax', texte: '« BRASIER DU NÉANT ! »' },
  { id: 'k3', t: 51.55, perso: 'kael', texte: '« CROC DE FOUDRE… AZUR ! »' },
  { id: 'v_hah', t: 54.6, perso: 'vorax', pasDeTexte: true },
  { id: 'k_cri', t: 57.1, perso: 'kael', pasDeTexte: true },
  { id: 'v6', t: 61.95, perso: 'vorax', texte: '« Ce n\'était… que le début. »' },
];

// Bruitages : [t, type, force]
export const SFX = [
  [0.0, 'vent', 1], [0.35, 'tonnerre', 1], [0.5, 'stinger', 1], [2.6, 'tonnerre', 0.7],
  [9.4, 'shing', 1], [10.9, 'tension', 1],
  [11.3, 'whoosh', 1], [11.32, 'sol', 0.8], [11.7, 'whoosh', 0.8],
  [12.3, 'impactLourd', 1.2], [12.3, 'onde', 1], [12.45, 'elec', 0.6], [13.0, 'impact', 0.8],
  [13.4, 'glisse', 1],
  [15.4, 'whoosh', 0.6], [15.5, 'impact', 0.9], [15.95, 'whoosh', 0.6], [16.0, 'impact', 0.9], [16.45, 'whoosh', 0.7], [16.5, 'impact', 1], [16.95, 'whoosh', 0.6], [17.0, 'impact', 1], [17.45, 'impactLourd', 1],
  [18.0, 'whoosh', 1], [18.05, 'sol', 0.6], [18.7, 'impact', 1], [19.0, 'impact', 0.9], [19.3, 'impact', 1],
  [20.45, 'whoosh', 1.2], [20.7, 'impactLourd', 1.1], [21.0, 'cratere', 1.3], [21.0, 'onde', 1],
  [23.4, 'elec', 0.8], [23.45, 'whoosh', 0.9], [23.7, 'teleport', 1], [24.4, 'impactLourd', 1.1], [24.6, 'rocher', 1], [25.9, 'sol', 0.9],
  [29.0, 'souvenir', 1], [33.8, 'souvenir', 0.6],
  [34.2, 'elec', 0.6], [35.3, 'shing', 0.9], [35.6, 'elec', 0.9],
  [37.6, 'montee', 1], [38.2, 'explosionAura', 1.2], [38.2, 'onde', 1.2], [38.3, 'elecLong', 1],
  [42.6, 'teleport', 1], [43.0, 'impactLourd', 1.4], [43.0, 'onde', 1.2], [44.2, 'whoosh', 1.2], [44.25, 'glisse', 1], [45.0, 'cratere', 1],
  [46.2, 'feu', 1], [47.0, 'feuLong', 1],
  [50.4, 'elecLong', 1],
  [54.55, 'rayon', 1.2], [54.95, 'choc', 1.3], [57.1, 'rayon', 1],
  [58.6, 'explosion', 1.6],
  [61.4, 'vent', 0.6], [64.3, 'disparition', 1],
  [65.2, 'titre', 1], [67.6, 'shing', 0.6],
];

// Musique : sections [debut, fin, type]
export const MUSIQUE = [
  [0.0, 9.4, 'intro'],        // tambours sourds + nappe d'orage
  [9.4, 10.9, 'tension'],
  [10.9, 21.6, 'combat'],     // taiko rapides + cordes
  [21.6, 29.0, 'chute'],      // grave, sombre
  [29.0, 34.0, 'souvenir'],   // piano/boite a musique
  [34.0, 38.2, 'montee'],     // montee
  [38.2, 46.0, 'drop'],       // drop de la transformation
  [46.0, 54.5, 'charge'],
  [54.5, 58.6, 'final'],
  [58.6, 61.4, 'silence'],
  [61.4, 65.0, 'apres'],
  [65.0, 70.0, 'titre'],
];
