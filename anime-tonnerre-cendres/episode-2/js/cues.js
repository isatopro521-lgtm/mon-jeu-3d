// Chronologie partagee image / son de l'episode 2 (AUCUNE dependance : lue aussi par Node pour le son).
// Tout est exprime par plan : [nom, duree]. Les repliques, bruitages et sections musicales sont places
// relativement au debut d'un plan, ce qui permet de retoucher une duree sans tout recaler a la main.
export const DECOUPAGE = [
  // --- ouverture a froid (ville de nuit)
  ['monte', 1.7], ['recap', 2.9], ['ville', 2.0], ['introRoko', 3.3], ['introZena', 2.5], ['kaelDefi', 2.3],
  ['c1_a', 1.3], ['c1_b', 1.2], ['c1_c', 1.4], ['c1_d', 1.5], ['c1_e', 1.8], ['c1_f', 1.6],
  ['gagPose', 3.0], ['menace', 1.8], ['vorax', 2.6], ['punition', 4.0], ['pensee', 2.7],
  // --- generique
  ['generique', 5.6],
  // --- temple
  ['temple', 1.3], ['introMalvera', 3.5], ['kaelQuestion', 2.9], ['malveraFlammes', 2.8], ['silence', 1.8], ['yeux', 1.1],
  // --- combat 2 (Kael domine)
  ['c2_a', 1.3], ['c2_b', 1.0], ['c2_feinte', 3.4], ['c2_signe', 2.3], ['c2_lame', 2.4], ['c2_chaines', 2.0], ['c2_gravite', 1.8], ['c2_noir', 0.9],
  ['eyecatch', 1.3],
  // --- creux, revelation, souvenir
  ['creux', 4.3], ['revelation', 2.6], ['yeuxMira', 1.4], ['souvenir', 5.6],
  // --- transformation
  ['eveil', 1.2], ['charge', 3.6], ['explosionForme', 1.0], ['heros', 2.4],
  // --- combat final (arene au-dessus des nuages)
  ['envol', 1.2], ['arene', 1.2], ['ciel', 2.8], ['touche', 2.9], ['liberation', 2.3], ['protege', 3.1], ['dispute', 3.9],
  ['nuit', 2.8], ['avantChoc', 1.2], ['lumiere', 2.4], ['choc', 3.6], ['fin', 2.0],
  // --- accalmie, menace, fin
  ['couchant', 2.9], ['ventre', 2.0], ['ombre', 5.3], ['miraCorrompue', 2.3], ['choque', 1.5], ['aSuivre', 1.6],
  ['ending', 2.6], ['prochain', 6.2],
];
export const T0 = {}; export const T1 = {};
let _t = 0; for (const [n, d] of DECOUPAGE) { T0[n] = Math.round(_t * 1000) / 1000; _t += d; T1[n] = Math.round(_t * 1000) / 1000; }
export const DUREE = Math.round(_t * 100) / 100;
const at = (plan, dt) => Math.round((T0[plan] + dt) * 1000) / 1000;

// Repliques : [plan, decalage, id, perso, texte (sous-titre exact), options]
const R = [
  ['recap', 0.35, 'n1', 'narrateur', 'Précédemment : la chute de Vorax.'],
  ['introRoko', 0.3, 'r1', 'roko', 'Je suis Roko, le géant des Cendres !'],
  ['introZena', 0.25, 'z1', 'zena', 'Et moi Zéna, la lame des Cendres !'],
  ['kaelDefi', 0.2, 'k1', 'kael', 'Deux contre moi ? Trop facile !'],
  ['c1_c', 0.05, 'r_hah', 'roko', null],
  ['c1_d', 0.0, 'r2', 'roko', 'Pas mal…'],
  ['c1_e', 0.0, 'k2', 'kael', 'Je ne fais que commencer !'],
  ['c1_b', 0.1, 'z_hah', 'zena', null],
  ['c1_f', 0.3, 'k_hah', 'kael', null],
  ['gagPose', 0.7, 'r3', 'roko', 'Coup final : le poing des—', { coupe: 1.55 }],
  ['vorax', 0.3, 'v7', 'vorax', 'Maîtresse… pardonnez-moi.'],
  ['punition', 0.1, 'ma1', 'malvera', 'Toi… tu ne sers plus à rien.'],
  ['punition', 3.3, 'v_ugh', 'vorax', null],
  ['pensee', 0.45, 'kt1', 'kael', '(Cette pression… qui est-elle ?)', { pensee: true, horsChamp: true }],
  ['generique', 0.15, 'n0', 'narrateur', null],
  ['introMalvera', 0.3, 'ma0', 'malvera', 'Je suis Malvéra, la Reine des Cendres.'],
  ['kaelQuestion', 0.15, 'k4', 'kael', 'Vorax… c\'est toi qui l\'as brûlé ?'],
  ['malveraFlammes', 0.1, 'ma3', 'malvera', 'Je lui ai donné ses flammes.'],
  ['c2_a', 0.15, 'k_hah', 'kael', null],
  ['c2_feinte', 0.55, 'ma8', 'malvera', 'Bien trop lent, petit éclair.'],
  ['c2_signe', 0.35, 'kc1', 'kael', 'LAME DU TONNERRE !', { cri: true }],
  ['c2_lame', 0.75, 'ma4', 'malvera', 'Inutile.'],
  ['c2_gravite', 0.4, 'k_ugh', 'kael', null],
  ['creux', 1.4, 'k8', 'kael', 'Je… ne peux pas… abandonner.'],
  ['revelation', 0.2, 'ma5', 'malvera', 'Ton pouvoir vient de Mira.'],
  ['yeuxMira', 0.15, 'k5', 'kael', 'Mira… ?'],
  ['souvenir', 0.6, 'm2', 'mira', 'Garde ma lumière, d\'accord ?'],
  ['souvenir', 3.7, 'kj', 'kael_enfant', 'Je te le promets !'],
  ['charge', 0.1, 'k6', 'kael', 'Pour nous deux… je me relève !'],
  ['explosionForme', 0.05, 'k_cri', 'kael', null],
  ['ciel', 0.4, 'k10', 'kael', 'Maintenant, à mon tour !'],
  ['touche', 0.15, 'ma10', 'malvera', 'Du sang ? Le mien ?'],
  ['liberation', 0.1, 'ma7', 'malvera', 'Assez joué.'],
  ['protege', 0.5, 'v9', 'vorax', 'Ne crois pas que je fais ça pour toi.'],
  ['dispute', 0.1, 'v11', 'vorax', 'Touche pas à mon adversaire !'],
  ['dispute', 2.4, 'k11', 'kael', 'C\'est mon combat !'],
  ['nuit', 0.4, 'mac', 'malvera', 'NUIT ÉTERNELLE !', { cri: true }],
  ['lumiere', 0.1, 'kc2', 'kael', 'LUMIÈRE JUMELLE !', { cri: true }],
  ['fin', 0.3, 'ma_rire', 'malvera', null],
  ['couchant', 0.6, 'v10', 'vorax', 'Pas mal, pour un débutant.'],
  ['ventre', 0.85, 'v12', 'vorax', 'Sérieusement ?'],
  ['ombre', 1.3, 'om1', 'ombre', 'Le vrai combat… commence maintenant.'],
  ['miraCorrompue', 0.3, 'm3', 'mira', 'Kaël…'],
  ['choque', 0.1, 'k7', 'kael', 'Mira… ?!'],
  ['prochain', 0.4, 'n2', 'narrateur', 'Prochain épisode : Mira se réveille !'],
  ['prochain', 4.3, 'n3', 'narrateur', 'Ne manquez pas la suite !'],
];
export const VOIX_CUES = R.map(([p, dt, id, perso, texte, o = {}]) => ({ id, t: at(p, dt), perso, texte, pasDeTexte: !texte, ...o }));

// Bruitages : [plan, decalage, type, force]
const B = [
  ['monte', 0.0, 'tonnerre', 1], ['monte', 0.05, 'stinger', 1],
  ['recap', 0.0, 'film', 1], ['recap', 1.0, 'film', 0.6], ['recap', 1.9, 'film', 0.6],
  ['ville', 0.0, 'pluie', 1], ['ville', 0.0, 'vent', 0.5],
  ['ville', 1.15, 'atterrit', 1], ['ville', 1.4, 'atterrit', 0.9], ['introRoko', 0.0, 'freeze', 1], ['introZena', 0.0, 'freeze', 1],
  ['c1_a', 0.1, 'whoosh', 1], ['c1_a', 0.55, 'whoosh', 0.8], ['c1_a', 0.75, 'impact', 1],
  ['c1_b', 0.0, 'shing', 0.8], ['c1_b', 0.55, 'parade', 1.1],
  ['c1_c', 0.45, 'teleport', 1], ['c1_c', 0.85, 'impactLourd', 1],
  ['c1_d', 0.9, 'whoosh', 0.8], ['c1_d', 1.15, 'impact', 1],
  ['c1_e', 1.35, 'elec', 0.9], ['c1_e', 1.45, 'rafale', 1.2],
  ['c1_f', 0.75, 'impactLourd', 1.3], ['c1_f', 0.85, 'mur', 1.2],
  ['gagPose', 2.25, 'bonk', 1.2], ['gagPose', 2.45, 'pouf', 1],
  ['menace', 0.0, 'drone', 1], ['menace', 0.3, 'tonnerre', 0.6], ['vorax', 0.0, 'pas', 0.6],
  ['punition', 2.2, 'feuNoir', 1.2], ['punition', 2.5, 'boomGrave', 0.8],
  ['pensee', 0.0, 'coeur', 0.8],
  ['generique', 0.0, 'stinger', 1.2],
  ['temple', 0.0, 'vent', 0.6], ['temple', 0.2, 'cloche', 0.7], ['introMalvera', 0.0, 'freeze', 1],
  ['silence', 0.0, 'vent', 0.4], ['silence', 0.3, 'coeur', 1], ['silence', 1.2, 'coeur', 1], ['yeux', 0.0, 'shing', 1],
  ['c2_a', 0.0, 'teleport', 1], ['c2_a', 0.3, 'rafale', 1], ['c2_b', 0.2, 'whoosh', 0.9], ['c2_b', 0.4, 'whoosh', 0.9], ['c2_b', 0.6, 'whoosh', 0.9],
  ['c2_feinte', 0.3, 'impact', 0.8], ['c2_feinte', 0.45, 'disparition', 0.8], ['c2_feinte', 0.8, 'teleport', 0.8],
  ['c2_signe', 0.0, 'cercle', 1], ['c2_signe', 1.8, 'montee', 0.8],
  ['c2_lame', 0.25, 'elecLong', 1], ['c2_lame', 0.45, 'parade', 1.4], ['c2_lame', 0.5, 'onde', 0.8],
  ['c2_chaines', 0.1, 'chaines', 1], ['c2_chaines', 1.2, 'whoosh', 1.2], ['c2_chaines', 1.45, 'mur', 1.4],
  ['c2_gravite', 0.0, 'gravite', 1.2], ['c2_gravite', 0.25, 'cratere', 1],
  ['c2_noir', 0.0, 'impactLourd', 1.4],
  ['eyecatch', 0.0, 'eyecatch', 1],
  ['creux', 0.0, 'pluie', 0.7], ['creux', 0.4, 'goutte', 1], ['creux', 2.9, 'goutte', 1],
  ['revelation', 0.0, 'drone', 0.6], ['souvenir', 0.0, 'souvenir', 1], ['souvenir', 1.9, 'soin', 1],
  ['eveil', 0.0, 'shing', 1], ['eveil', 0.1, 'elec', 0.8],
  ['charge', 0.0, 'montee', 1], ['charge', 0.9, 'onde', 0.9], ['charge', 1.8, 'onde', 1.0], ['charge', 2.5, 'tonnerre', 1.2], ['charge', 2.7, 'grondement', 1],
  ['explosionForme', 0.0, 'vroom', 1.4], ['explosionForme', 0.0, 'explosionAura', 1.2], ['explosionForme', 0.1, 'dragon', 1],
  ['envol', 0.0, 'teleport', 1], ['envol', 0.3, 'impactLourd', 1.4], ['envol', 0.35, 'whoosh', 1.2],
  ['arene', 0.0, 'vent', 0.8],
  ['ciel', 0.2, 'impact', 1], ['ciel', 0.6, 'impact', 1], ['ciel', 1.0, 'impact', 1.1], ['ciel', 1.6, 'impact', 1], ['ciel', 1.9, 'impact', 1.1], ['ciel', 2.3, 'impactLourd', 1.2],
  ['touche', 0.0, 'impactLourd', 1.3], ['touche', 0.0, 'onde', 0.8],
  ['liberation', 0.9, 'explosionAura', 1.1], ['liberation', 0.9, 'feuNoir', 1],
  ['protege', 0.0, 'whoosh', 1], ['protege', 0.25, 'parade', 1.3], ['protege', 0.25, 'feuNoir', 0.9], ['protege', 0.2, 'hexa', 0.8],
  ['dispute', 1.2, 'etincelle', 1], ['dispute', 1.6, 'etincelle', 1], ['dispute', 2.2, 'etincelle', 1],
  ['nuit', 0.0, 'cercle', 1], ['nuit', 0.0, 'gravite', 0.8], ['nuit', 1.4, 'dragon', 1.2],
  ['lumiere', 1.3, 'cercle', 1], ['lumiere', 1.9, 'dragon', 1.2], ['lumiere', 1.9, 'rayon', 1.2],
  ['choc', 0.0, 'choc', 1.4], ['choc', 0.0, 'rayon', 1.2], ['choc', 2.2, 'explosion', 1.6], ['choc', 2.9, 'boomLointain', 1.4],
  ['fin', 0.0, 'vent', 0.6], ['fin', 0.4, 'disparition', 1],
  ['couchant', 0.0, 'vent', 0.5], ['ventre', 0.2, 'ventre', 1],
  ['ombre', 0.0, 'coupe', 1], ['ombre', 0.1, 'coeur', 1.2], ['ombre', 0.8, 'coeur', 1.2], ['ombre', 0.0, 'drone', 1], ['ombre', 1.0, 'grondement', 1], ['ombre', 2.6, 'coeur', 1.3],
  ['miraCorrompue', 0.0, 'shing', 0.8], ['choque', 1.4, 'boomGrave', 1.4],
  ['ending', 0.0, 'stinger', 0.6], ['prochain', 0.0, 'stinger', 1], ['prochain', 1.8, 'impactLourd', 0.8], ['prochain', 3.0, 'elec', 0.8],
];
export const SFX = B.map(([p, dt, ty, g]) => [at(p, dt), ty, g]);

// Musique : [plan debut, plan fin (exclu, debut de ce plan), type]
const M = [
  ['monte', 'ville', 'stingerIntro'],
  ['ville', 'c1_a', 'nuitTension'],
  ['c1_a', 'gagPose', 'combatRock'],     // combat 1 : rock / taiko ~170 BPM
  ['gagPose', 'menace', 'gag'],
  ['menace', 'generique', 'menace'],
  ['generique', 'temple', 'opening'],    // generique : theme de Kael
  ['temple', 'silence', 'temple'],
  ['silence', 'c2_a', 'silence'],
  ['c2_a', 'c2_noir', 'combatSombre'],   // combat 2 : lourd, choeur sombre, se delite
  ['c2_noir', 'creux', 'eyecatch'],
  ['creux', 'souvenir', 'creux'],
  ['souvenir', 'eveil', 'emotion'],      // piano / cordes
  ['eveil', 'explosionForme', 'montee'],
  ['explosionForme', 'protege', 'drop'], // drop de la transformation, theme de Kael en grand
  ['protege', 'nuit', 'duo'],            // themes de Kael et Vorax ensemble
  ['nuit', 'avantChoc', 'charge'],
  ['avantChoc', 'lumiere', 'silence'],   // silence total avant le choc
  ['lumiere', 'fin', 'final'],           // explosion musicale
  ['fin', 'ombre', 'apaise'],
  ['ombre', 'aSuivre', 'suspense'],
  ['aSuivre', 'ending', 'silence'],
  ['ending', 'prochain', 'ending'],
  ['prochain', null, 'prochain'],
];
export const MUSIQUE = M.map(([a, b, ty]) => [T0[a], b ? T0[b] : DUREE, ty]);
