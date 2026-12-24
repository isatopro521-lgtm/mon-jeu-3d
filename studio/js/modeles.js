// Modèles prêts à l'emploi : une création complète en un clic, à personnaliser ensuite.
import { creerProjet, creerEpisode, creerScene, creerRole, creerPerso, creerTexte, creerObjet } from './projet.js';

const P = (r, o) => creerPerso(r, { y: 0.82, ...o });
const T = creerTexte, O = creerObjet;
const bandeau = (t, o) => T(t, { style: 'legende', effet: 'fondu', y: 0.925, ...o });
const S = (o, ...elements) => creerScene({ ...o, elements });

export const MODELES_PROJET = {
  anniversaire: {
    nom: 'Anniversaire', aide: 'Une fête, un gâteau, un prénom à changer', creer() {
      const lou = creerRole('fille', 'Lou'), ours = creerRole('ours', 'Miel'), robot = creerRole('robot', 'Boulon');
      return creerProjet({ type: 'court', titre: 'Joyeux anniversaire !', distribution: [lou, ours, robot], episodes: [creerEpisode({ musique: 'fete', scenes: [
        S({ decor: 'uni', couleur: '#ff8fa3', duree: 4, transition: 'iris' }, O('🎈', { effet: 'pluie', y: 0.8 }), T('C’est un grand jour !', { effet: 'vague', y: 0.4, couleur: '#ffd24a' }), P(ours, { x: 0.5, y: 0.95, taille: 0.8, action: 'danser' })),
        S({ decor: 'chambre', duree: 5.5, transition: 'glisse' }, P(lou, { x: 0.3, trajet: 'entre', replique: 'Chut… Tout le monde est prêt ?' }), P(robot, { x: 0.72, miroir: true, replique: 'Bip ! Ballons gonflés. Bougies allumées.' })),
        S({ decor: 'campagne', duree: 6, transition: 'volet' }, O('🎉', { effet: 'pluie', y: 0.1 }), O('🎂', { x: 0.5, y: 0.62, taille: 1.5, effet: 'pulse' }), P(ours, { x: 0.16, action: 'sauter' }), P(robot, { x: 0.84, miroir: true, action: 'danser' }), T('Joyeux anniversaire Camille !', { effet: 'pop', y: 0.2, taille: 0.8, couleur: '#ffd24a' })),
        S({ decor: 'uni', couleur: '#7c61d9', duree: 4, transition: 'fondu' }, O('💖', { x: 0.5, y: 0.26, effet: 'pulse', taille: 1.3 }), T('On t’embrasse très fort', { effet: 'vague', y: 0.58, taille: 0.85 })),
      ] })] });
    },
  },
  histoire: {
    nom: 'Histoire courte', aide: 'Un petit conte en quatre scènes', creer() {
      const mina = creerRole('garcon', 'Nino'), dragon = creerRole('dragon', 'Braise');
      return creerProjet({ type: 'film', titre: 'Le dragon qui avait froid', distribution: [mina, dragon], episodes: [creerEpisode({ musique: 'douce', scenes: [
        S({ decor: 'neige', heure: 'jour', duree: 6 }, P(mina, { x: 0.35, y: 0.8, trajet: 'entre', replique: 'Tiens ! D’où vient cette fumée ?' }), bandeau('Tout en haut de la montagne, il neigeait depuis trois jours.')),
        S({ decor: 'neige', heure: 'soir', duree: 7, transition: 'glisse' }, P(dragon, { x: 0.7, y: 0.8, miroir: true, taille: 1.2, action: 'trembler', humeur: 'triste', replique: 'Je n’arrive plus à cracher du feu. J’ai trop froid…' }), P(mina, { x: 0.3, y: 0.8, humeur: 'surpris', replique: 'Un dragon… enrhumé ?' })),
        S({ decor: 'chambre', heure: 'nuit', duree: 7 }, P(dragon, { x: 0.68, y: 0.84, miroir: true, taille: 1.1, replique: 'Oh ! Une soupe et une écharpe !' }), P(mina, { x: 0.32, y: 0.84, replique: 'Reste ici ce soir. Il y a de la place.' }), O('🧣', { x: 0.5, y: 0.6, effet: 'flotte', taille: 0.8 })),
        S({ decor: 'campagne', heure: 'jour', duree: 6, transition: 'iris' }, P(dragon, { x: 0.64, y: 0.78, action: 'voler', miroir: true }), P(mina, { x: 0.32, y: 0.82, action: 'sauter', replique: 'Reviens me voir au printemps !' }), bandeau('Depuis, chaque hiver, un dragon vient prendre la soupe.', { effet: 'machine' })),
      ] })] });
    },
  },
  annonce: {
    nom: 'Annonce', aide: 'Un événement, une date, un lieu', creer() {
      const r = creerRole('robot', 'Boulon');
      return creerProjet({ type: 'court', titre: 'Mon annonce', distribution: [r], episodes: [creerEpisode({ musique: 'joyeuse', scenes: [
        S({ decor: 'spectacle', duree: 4, transition: 'glisse' }, O('📣', { x: 0.5, y: 0.52, effet: 'pulse', taille: 1.4 }), T('Grande nouvelle !', { effet: 'pop', y: 0.25, couleur: '#ffd24a' })),
        S({ decor: 'ville', duree: 6, transition: 'volet' }, P(r, { x: 0.28, replique: 'Tout le quartier est invité à la fête !' }), O('🎪', { x: 0.75, y: 0.6, taille: 1.7, effet: 'rebondit' })),
        S({ decor: 'uni', couleur: '#2fa39a', duree: 5.5, transition: 'iris' }, T('Samedi à 15 h', { y: 0.32, effet: 'pop' }), bandeau('Place du marché · Entrée libre', { y: 0.58, taille: 1.2, couleur: '#ffd24a' })),
        S({ decor: 'ville', heure: 'soir', duree: 4 }, P(r, { x: 0.5, action: 'danser' }), O('✨', { effet: 'pluie' }), T('On vous attend !', { y: 0.2, effet: 'vague' })),
      ] })] });
    },
  },
  blague: {
    nom: 'Blague', aide: 'Une question, un silence, une chute', creer() {
      const c = creerRole('chat', 'Biscuit'), o = creerRole('monstre', 'Zloup');
      return creerProjet({ type: 'court', format: '9:16', titre: 'La blague du jour', distribution: [c, o], episodes: [creerEpisode({ musique: 'rigolote', scenes: [
        S({ decor: 'ecole', duree: 5.5, transition: 'coupe' }, P(c, { x: 0.3, y: 0.86, replique: 'Que fait une fraise sur un cheval ?' }), P(o, { x: 0.74, y: 0.86, miroir: true, humeur: 'neutre' })),
        S({ decor: 'ecole', duree: 3.5, transition: 'coupe' }, P(c, { x: 0.3, y: 0.86 }), P(o, { x: 0.74, y: 0.86, miroir: true, humeur: 'surpris', replique: 'Euh…' }), O('❓', { x: 0.74, y: 0.5, effet: 'rebondit' })),
        S({ decor: 'uni', couleur: '#ffb13d', duree: 4.5, transition: 'coupe' }, P(c, { x: 0.5, y: 0.86, taille: 1.4, action: 'rire', replique: 'Tagada tagada tagada !' }), O('🍓', { effet: 'pluie', y: 0.1 })),
        S({ decor: 'ecole', duree: 4, transition: 'iris' }, P(c, { x: 0.3, y: 0.86, action: 'rire' }), P(o, { x: 0.74, y: 0.86, miroir: true, action: 'rire' }), T('HA HA HA', { effet: 'vague', y: 0.3, couleur: '#ffd24a' })),
      ] })] });
    },
  },
  voeux: {
    nom: 'Carte de vœux', aide: 'Neige, douceur et bons souhaits', creer() {
      const m = creerRole('mamie', 'Mamie Jo'), f = creerRole('fille', 'Zoé');
      return creerProjet({ type: 'court', titre: 'Mes vœux', distribution: [m, f], episodes: [creerEpisode({ musique: 'douce', scenes: [
        S({ decor: 'neige', heure: 'soir', duree: 6, transition: 'fondu' }, P(m, { x: 0.34, replique: 'Encore une belle année qui commence.' }), P(f, { x: 0.68, miroir: true, action: 'sauter' })),
        S({ decor: 'neige', heure: 'nuit', duree: 5, transition: 'iris' }, O('✨', { effet: 'pluie' }), T('Bonne année !', { effet: 'vague', y: 0.3, couleur: '#ffd24a', taille: 1.15 }), P(f, { x: 0.5, action: 'saluer' })),
        S({ decor: 'chambre', heure: 'nuit', duree: 5 }, P(m, { x: 0.3, y: 0.86, action: 'saluer' }), P(f, { x: 0.7, y: 0.86, miroir: true, action: 'saluer' }), bandeau('Santé, joie et plein de chocolats', { y: 0.1, taille: 1.15 })),
      ] })] });
    },
  },
  vierge: {
    nom: 'Page blanche', aide: 'Une scène vide, tout est à inventer', creer: () => creerProjet({ type: 'court', titre: 'Ma vidéo', episodes: [creerEpisode({ scenes: [creerScene()] })] }),
  },
};

/** Film présent à la première visite. */
export function projetExemple() {
  const alba = creerRole('fille', 'Alba', { c1: '#2fa39a' }), plume = creerRole('fantome', 'Plume'), pixel = creerRole('robot', 'Pixel');
  return creerProjet({ titre: 'La lune a perdu ses pantoufles', auteur: 'Fabobine', distribution: [alba, plume, pixel], episodes: [creerEpisode({ musique: 'douce', scenes: [
    S({ decor: 'chambre', heure: 'nuit', duree: 6.5 }, P(alba, { x: 0.42, y: 0.86, trajet: 'entre', replique: 'Tu as entendu ? Quelqu’un pleure… là-haut.' }), P(plume, { x: 0.72, y: 0.84, miroir: true, humeur: 'surpris' }), bandeau('Ce soir-là, impossible de dormir.', { y: 0.08 })),
    S({ decor: 'campagne', heure: 'nuit', duree: 8, transition: 'iris' }, P(plume, { x: 0.68, y: 0.8, miroir: true, replique: 'C’est la lune ! Elle a froid aux pieds.' }), P(alba, { x: 0.3, y: 0.8, humeur: 'surpris', replique: 'La lune a des pieds ? Il faut l’aider !' })),
    S({ decor: 'espace', duree: 6, transition: 'glisse' }, P(alba, { x: 0.4, y: 0.86, action: 'voler', trajet: 'traverse' }), P(plume, { x: 0.62, y: 0.8, trajet: 'traverse' }), bandeau('Avec un drap et beaucoup d’élan, ils décollèrent.')),
    S({ decor: 'espace', duree: 8, transition: 'volet' }, P(pixel, { x: 0.72, y: 0.82, miroir: true, replique: 'Bip. J’ai trouvé deux objets tout doux. À qui sont-ils ?' }), P(alba, { x: 0.32, y: 0.82, action: 'repos', replique: 'Les pantoufles de la lune !' }), O('🥿', { x: 0.52, y: 0.62, effet: 'rebondit' })),
    S({ decor: 'campagne', heure: 'nuit', duree: 6.5 }, O('✨', { effet: 'pluie' }), P(alba, { x: 0.3, y: 0.8, action: 'danser' }), P(plume, { x: 0.52, y: 0.8, action: 'danser' }), P(pixel, { x: 0.74, y: 0.8, action: 'danser', miroir: true }), bandeau('Et cette nuit-là, la lune a brillé jusqu’au petit-déjeuner.', { effet: 'machine' })),
  ] })] });
}
