// La machine à histoires : des règles et des textes variés écrits à la main. Rien n'est envoyé nulle part.
// Dans les textes : {h} héros, {a} ami, {v} troisième personnage ; {de:h} = « de Lou » ou « d'Alba » ;
// {h?content|contente} s'accorde ; {lieu} = « dans la forêt ».
import { alea, borne, caracteres } from './dessin.js';
import { MODELES } from './persos.js';
import { creerProjet, creerEpisode, creerScene, creerRole, creerPerso, creerTexte, creerObjet } from './projet.js';

export const LIEUX = {
  ville: { nom: 'La ville', en: 'en ville', vers: 'foret' }, foret: { nom: 'La forêt', en: 'dans la forêt', vers: 'chateau' },
  plage: { nom: 'La plage', en: 'à la plage', vers: 'ocean' }, campagne: { nom: 'La campagne', en: 'à la campagne', vers: 'foret' },
  espace: { nom: 'L’espace', en: 'dans l’espace', vers: 'desert' }, chambre: { nom: 'La maison', en: 'à la maison', vers: 'campagne' },
  ecole: { nom: 'L’école', en: 'à l’école', vers: 'ville' }, neige: { nom: 'La montagne', en: 'à la montagne', vers: 'foret' },
  chateau: { nom: 'Le château', en: 'au château', vers: 'campagne' }, ocean: { nom: 'Le fond de l’eau', en: 'au fond de l’eau', vers: 'plage' },
  desert: { nom: 'Le désert', en: 'dans le désert', vers: 'plage' }, spectacle: { nom: 'Le théâtre', en: 'au théâtre', vers: 'ville' },
};

export const GENRES = {
  aventure: {
    nom: 'Aventure', musique: 'aventure', heures: ['jour', 'jour', 'soir'],
    intro: ['Ce matin-là, {lieu}, l’aventure n’avait pas pris de vacances.', 'Il était une fois {h}, {lieu}, avec des baskets toutes neuves.', 'Certains collectionnent les timbres. {h}, ce sont les aventures.'],
    salut: ['Salut ! Aujourd’hui, je sens qu’il va se passer quelque chose.', 'Je suis {h?prêt|prête} ! À quoi ? On verra bien !', 'Un sac, une gourde, un sandwich. Rien ne peut m’arrêter.'],
    route: ['Et les voilà partis, sans carte ni plan B.', 'Trois collines et deux ampoules plus tard…', 'Le chemin était long. Le sandwich, beaucoup moins.'],
    blague: ['Tu es {h?sûr|sûre} que c’est par là ?', 'Si on se perd, je garde le goûter.', 'Je n’ai pas peur. Mes genoux, si.'],
    morale: ['Le courage, c’est avancer même avec les genoux qui tremblent.', 'La plus belle boussole, c’est un ami qui marche à côté.', 'Et demain ? Demain, on recommence !'],
  },
  comedie: {
    nom: 'Comédie', musique: 'rigolote', heures: ['jour', 'jour', 'jour'],
    intro: ['{Lieu}, tout était calme. Beaucoup trop calme.', 'Voici {h}. Son talent : compliquer les choses simples.', 'Tout commence {lieu}, avec une chaussette à l’envers.'],
    salut: ['Bonjour ! Aujourd’hui, promis, je ne casse rien.', 'J’ai un plan génial. Enfin… j’ai un plan.', 'Je me suis {h?levé|levée} du bon pied. L’autre dort encore.'],
    route: ['Ils partirent en courant. Dans la mauvaise direction.', 'Après une courte pause goûter de deux heures…', 'Le plan était parfait. Il est resté sur la table.'],
    blague: ['C’est normal que ça fasse ce bruit ?', 'J’ai suivi ton plan. C’est bien ça, le problème.', 'Je ris parce que je n’ai rien compris.'],
    morale: ['Quand tout va de travers, il suffit de pencher la tête.', 'Rater ensemble, c’est déjà réussir à moitié.', 'Aucune chaussette n’a été blessée dans ce film.'],
  },
  mystere: {
    nom: 'Mystère', musique: 'mystere', heures: ['soir', 'nuit', 'nuit'],
    intro: ['Ce soir-là, {lieu}, une ombre passa sans faire de bruit.', '{Lieu}, chaque détail peut être un indice.', 'On raconte qu’{lieu}, les secrets ne dorment jamais.'],
    salut: ['Chut… J’ai entendu quelque chose.', 'Mon carnet est ouvert. L’enquête aussi.', 'Une question me gratte : qui a fait ça ?'],
    route: ['Une piste. Puis une autre. Puis une énorme flaque.', 'Ils suivirent les traces, à pas de loup.', 'La lampe clignota. Une fois. Deux fois.'],
    blague: ['Je suspecte tout le monde. Même la plante verte.', 'Élémentaire ! Enfin, je crois.', 'Et si on enquêtait plutôt demain matin ?'],
    morale: ['Affaire classée. Le carnet peut dormir.', 'La vérité était là depuis le début, juste sous leur nez.', 'Un mystère résolu, dix nouvelles questions.'],
  },
  sf: {
    nom: 'Science-fiction', musique: 'espace', heures: ['nuit', 'nuit', 'soir'],
    intro: ['An 3042. {Lieu}, les grille-pains savent chanter.', 'Dans un futur pas si lointain, {lieu}…', 'Journal de bord {de:h}. Jour 1. Tout clignote.'],
    salut: ['Mes capteurs indiquent une journée bizarre.', 'Système prêt. Chaussures à réaction… presque prêtes.', 'Ici {h}. Je vous reçois cinq sur cinq !'],
    route: ['Vitesse lumière enclenchée. Enfin, vitesse trottinette.', 'Ils traversèrent trois galaxies et un rond-point.', 'Le radar fit « bip ». Puis « bip bip ». Puis « miaou ».'],
    blague: ['Quel est ce bouton rouge ? Oups.', 'D’après mes calculs, nous avons faim.', 'J’avais demandé une fusée avec climatisation.'],
    morale: ['Même au bout des étoiles, on n’est jamais seul.', 'Le futur appartient à ceux qui appuient sur les bons boutons.', 'Fin de transmission. Bip.'],
  },
  conte: {
    nom: 'Conte', musique: 'douce', heures: ['jour', 'soir', 'nuit'],
    intro: ['Il était une fois, {lieu}, un cœur grand comme la lune.', 'Dans un pays où les nuages racontent des histoires, vivait {h}.', 'Il y a très longtemps, ou peut-être hier, {lieu}…'],
    salut: ['Le vent m’a {h?réveillé|réveillée} avec une chanson.', 'Aujourd’hui, les fleurs parlent plus fort que d’habitude.', 'J’ai fait un rêve. Et si je le suivais ?'],
    route: ['Ils marchèrent jusqu’où le ciel touche la terre.', 'Une luciole leur montra le chemin.', 'Sept pas de géant, et cent petits pas.'],
    blague: ['Les arbres nous écoutent. Dis-leur bonjour.', 'Sur mon chemin, même les cailloux sont polis.', 'Il faut frapper trois fois. Ou quatre, je ne sais plus.'],
    morale: ['Et depuis ce jour, la lune sourit un peu plus fort.', 'Un petit geste peut allumer tout un ciel.', 'Ils vécurent heureux, et eurent beaucoup d’histoires.'],
  },
  frousse: {
    nom: 'Petite frousse', musique: 'suspense', heures: ['soir', 'nuit', 'nuit'],
    intro: ['Minuit moins une. {Lieu}, une porte grinça.', 'Personne n’allait jamais là-bas. Personne, sauf {h}.', 'Le vent soufflait {lieu}. Le vent… ou autre chose ?'],
    salut: ['Il y a quelqu’un ? Dites non, s’il vous plaît.', 'Même pas peur ! Enfin, juste un orteil.', 'Ce n’est rien. C’est le vent. Le vent qui respire…'],
    route: ['Plus ils avançaient, plus il faisait noir.', 'Crac ! C’était une branche. Probablement.', 'Trois pas en avant, deux pas en arrière.'],
    blague: ['Passe devant, moi je surveille l’arrière.', 'Quelqu’un tient ma main. C’est toi, hein ?', 'Je propose de crier maintenant, ce sera fait.'],
    morale: ['Les monstres ont surtout besoin qu’on leur dise bonjour.', 'La peur rétrécit quand on allume la lumière.', 'Dors bien… et vérifie quand même sous le lit.'],
  },
};

export const PROBLEMES = {
  gateau: {
    nom: 'Un gâteau volé', objet: '🎂', cible: 'le gâteau', troisieme: [['Croquette', 'ours'], ['Gloups', 'monstre'], ['Moustache', 'chat']],
    titres: ['{h} et le gâteau envolé', 'Qui a croqué le gâteau ?', 'L’affaire de la dernière part'],
    annonce: ['{h} ! Le gâteau a disparu ! Il reste une seule miette !', 'Catastrophe ! On a volé le gâteau de la fête !'],
    reaction: ['Quoi ? Même la cerise ? C’en est trop !', 'Pas de panique. On va retrouver ce gâteau !'],
    indice: ['Regarde ! Des miettes… Elles font un chemin !', 'De la crème sur cette pierre. C’est tout frais.'],
    rencontre: ['Moi ? Un gâteau ? Quel gâteau ? *rot* Pardon.', 'Je voulais juste une part. Puis une autre. Puis toutes…'],
    defi: ['Tu as de la crème jusqu’aux oreilles, {v} !', 'Et cette bougie dans ta main, alors ?'],
    regret: ['Personne ne m’invite jamais aux fêtes…', 'Je suis {v?désolé|désolée}. J’avais si faim, et j’étais si {v?seul|seule}.'],
    idee: ['Alors viens ! On en prépare un encore plus gros !', 'Tu sais quoi ? On va cuisiner tous les trois.'],
    fete: ['Trois étages, et du chocolat partout !', 'C’est le meilleur gâteau du monde. Et on l’a fait nous-mêmes !'],
  },
  etoile: {
    nom: 'Une étoile tombée', objet: '⭐', cible: 'l’étoile', troisieme: [['Brume', 'fantome'], ['Zibou', 'alien'], ['Ombeline', 'sorciere']],
    titres: ['{h} et l’étoile tombée', 'La nuit où il manqua une étoile', 'Rendez-la au ciel !'],
    annonce: ['{h}, regarde ! Une étoile est tombée du ciel !', 'Il manque une étoile là-haut ! Elle est tombée tout près !'],
    reaction: ['Il faut la remettre à sa place avant l’aube.', 'Pauvre petite. Elle a perdu son chemin.'],
    indice: ['De la poussière dorée ! Elle est passée par ici.', 'Ça brille là-bas ! Suivons la lumière.'],
    rencontre: ['Cette étoile est à moi ! Elle éclaire enfin ma maison.', 'N’approchez pas ! Sans elle, j’ai peur du noir.'],
    defi: ['Mais le ciel est tout triste sans elle, {v}.', 'Une étoile ne se garde pas dans une boîte.'],
    regret: ['Je sais… Mais mes nuits sont si sombres.', 'Je ne voulais pas faire de mal. Juste un peu de lumière.'],
    idee: ['Et si on laissait ta fenêtre ouverte sur elle, chaque soir ?', 'Prends ma lampe. Et l’étoile te fera un clin d’œil la nuit !'],
    fete: ['Regardez ! Elle brille encore plus qu’avant !', 'Elle nous fait un clin d’œil ! Vous avez vu ?'],
  },
  machine: {
    nom: 'Une machine folle', objet: '⚙️', cible: 'la machine', troisieme: [['Bip-7', 'robot'], ['Turbo', 'robot'], ['Zinzin', 'alien']],
    titres: ['{h} contre la machine à bêtises', 'Panique dans les boulons', 'Le robot qui voulait danser'],
    annonce: ['La machine est devenue folle ! Elle peint tout en violet !', '{h}, au secours ! Le robot a mangé la télécommande !'],
    reaction: ['Il doit y avoir un bouton « stop » quelque part !', 'Je m’en occupe. Quelqu’un a un tournevis ?'],
    indice: ['Un boulon… et une vis. Elle perd ses pièces !', 'Écoute ce bruit. Elle est juste derrière !'],
    rencontre: ['Bip ! Interdiction de s’amuser sans moi !', 'Zzzt ! Je ne m’arrêterai jamais ! Jamais… bip.'],
    defi: ['{v}, pourquoi tu fais toutes ces bêtises ?', 'Calme-toi ! On peut te réparer !'],
    regret: ['On me demande de travailler, jamais de jouer. Bip…', 'Mon programme dit « triste ». Je ne sais pas l’éteindre.'],
    idee: ['Alors on change le programme : aujourd’hui, on danse !', 'Et si on ajoutait un bouton « récréation » ?'],
    fete: ['Bouton récréation activé ! Musique !', 'Il danse mieux que nous ! C’est presque vexant.'],
  },
  bruit: {
    nom: 'Un bruit étrange', objet: '👣', cible: 'le bruit', troisieme: [['Grouf', 'monstre'], ['Bouh', 'fantome'], ['Patapouf', 'ours']],
    titres: ['{h} et le bruit de minuit', 'Ça a fait « boum »', 'Quelque chose a bougé'],
    annonce: ['Tu as entendu ? Ça a fait… BOUM. Et puis « aïe ».', '{h} ! Il y a un bruit bizarre depuis ce matin !'],
    reaction: ['Un bruit, ça se suit. En route !', 'On va voir. Ensemble. En se tenant la main.'],
    indice: ['Une empreinte. Énorme. Avec… une pantoufle ?', 'Ces traces sont toutes fraîches. Et toutes rondes.'],
    rencontre: ['BOUH ! Euh… pardon, c’est l’habitude.', 'Aïe, mon pied ! J’ai encore cogné la table…'],
    defi: ['C’est toi qui fais tout ce bruit, {v} ?', 'Attends… Tu as plus peur que nous !'],
    regret: ['Je cherche ma peluche. Sans elle, je ne dors pas.', 'J’essayais juste de frapper à la porte poliment.'],
    idee: ['On va t’aider à la chercher. À trois, c’est plus rapide !', 'Reste avec nous ce soir, on a du chocolat chaud.'],
    fete: ['Plus un bruit… sauf nos rires !', 'Le voilà, le vrai bruit de minuit : la fête !'],
  },
  tresor: {
    nom: 'Une carte au trésor', objet: '🗺️', cible: 'le trésor', troisieme: [['Barbe-Mousse', 'pirate'], ['Capitaine Crampe', 'pirate'], ['Flamèche', 'dragon']],
    titres: ['{h} et la carte à l’envers', 'Le trésor {de:v}', 'Une croix sur la carte'],
    annonce: ['{h} ! J’ai trouvé une carte ! Avec une croix dessus !', 'Cette carte était dans une bouteille ! C’est un trésor !'],
    reaction: ['Un trésor ? J’attrape ma pelle !', 'Tourne-la… Voilà. Maintenant, elle est à l’endroit.'],
    indice: ['Dix pas vers le gros rocher. C’est écrit !', 'La croix est ici. Creusons !'],
    rencontre: ['Halte-là ! Ce trésor m’appartient depuis cent ans !', 'Mille tonnerres ! Qui ose toucher à mon coffre ?'],
    defi: ['Cent ans ? Et tu ne l’as jamais ouvert, {v} ?', 'Alors dis-nous ce qu’il y a dedans !'],
    regret: ['J’ai perdu la clé… et je n’ai personne à qui le dire.', 'Je n’en sais rien. J’ai oublié. C’est un peu gênant.'],
    idee: ['Je crois que la clé est dans ton chapeau.', 'Ouvrons-le ensemble, et on partage tout !'],
    fete: ['Des milliers de billes ! Et un mot : « jouez ! »', 'Le vrai trésor, c’est ce goûter géant !'],
  },
  tempete: {
    nom: 'Une tempête arrive', objet: '⛈️', cible: 'la tempête', troisieme: [['Nimbus', 'dragon'], ['Rafale', 'fantome'], ['Mirabelle', 'sorciere']],
    titres: ['{h} contre la tempête', 'Le jour où le vent s’est fâché', 'Parapluie et courage'],
    annonce: ['Une énorme tempête arrive ! Les parapluies s’envolent !', '{h}, regarde ce nuage ! Il a l’air vraiment fâché !'],
    reaction: ['Un nuage fâché ? Allons lui parler.', 'Mettons tout le monde à l’abri, puis on file là-haut !'],
    indice: ['Le vent vient de là. Et… il chante faux ?', 'Un éclair ! La source est juste derrière.'],
    rencontre: ['Je souffle, je souffle, et personne ne m’écoute !', 'ATCHOUM ! Pardon. C’est ça, la tempête : un rhume.'],
    defi: ['C’est donc toi qui fais tout ce vent, {v} !', 'Tu as décoiffé toute la région !'],
    regret: ['On ferme toujours les volets quand j’arrive.', 'J’ai le nez qui coule depuis lundi…'],
    idee: ['Viens souffler sur nos cerfs-volants ! On t’attendait.', 'Un bon mouchoir, une soupe, et tout ira mieux.'],
    fete: ['Le soleil revient ! Et regardez cet arc-en-ciel !', 'Jamais un cerf-volant n’est monté si haut !'],
  },
  concours: {
    nom: 'Un grand concours', objet: '🏆', cible: 'la coupe', troisieme: [['Paillette', 'chat'], ['Maestro', 'robot'], ['Tornade', 'dragon']],
    titres: ['{h} et la coupe en or', 'Le concours le plus drôle du monde', 'Deux pieds gauches'],
    annonce: ['{h}, le grand concours de danse, c’est aujourd’hui !', 'Je nous ai inscrits au concours ! Dans dix minutes !'],
    reaction: ['Mais… j’ai deux pieds gauches !', 'Dix minutes ? C’est neuf de trop. On y va !'],
    indice: ['Un, deux, trois… Aïe. Ça, c’était mon pied.', 'Et si on inventait notre propre danse ?'],
    rencontre: ['Hé hé ! La coupe est déjà pour moi, mes petits.', 'Personne ne danse mieux que moi. Personne !'],
    defi: ['On verra ça sur la piste, {v} !', 'Peut-être. Mais nous, on s’amuse !'],
    regret: ['Moi, je répète {v?tout seul|toute seule} depuis des années…', 'Gagner sans personne à qui le dire, c’est pas drôle.'],
    idee: ['Alors danse avec nous ! À trois, on sera géniaux !', 'Montre-nous ton pas secret, on te montre le nôtre !'],
    fete: ['Premier prix pour la danse la plus bizarre !', 'On a gagné ! Enfin, on a surtout bien ri !'],
  },
  rire: {
    nom: 'Un rire perdu', objet: '🎈', cible: 'le rire', troisieme: [['Grognon', 'monstre'], ['Madame Soupir', 'mamie'], ['Sans-Bruit', 'fantome']],
    titres: ['{h} et le rire perdu', 'La journée sans blagues', '{v?Celui|Celle} qui ne riait jamais'],
    annonce: ['{h}, plus personne ne rit ! Même les chatouilles ne marchent plus !', 'Mon rire a disparu ! Écoute : « ha. » Tu vois ?'],
    reaction: ['Un rire, ça ne disparaît pas. Ça se cache.', 'Vite, ma boîte à blagues ! Elle est… vide ?'],
    indice: ['Écoute ! Un « hi hi » tout petit, derrière l’arbre.', 'Un nez rouge par terre. On approche !'],
    rencontre: ['Je garde tous les rires. Ils sont bien au calme.', 'Chut ! Ici, il est interdit de rigoler.'],
    defi: ['{v}, quand as-tu ri pour la dernière fois ?', 'Même pas un petit sourire ? Là, au coin ?'],
    regret: ['Je crois que… je ne sais plus comment on fait.', 'On a ri de moi, un jour. Alors j’ai tout enfermé.'],
    idee: ['Nous, on ne rit pas de toi. On rit avec toi !', 'Regarde bien : je vais éternuer avec une nouille !'],
    fete: ['HA HA HA ! Ça chatouille, de rire !', '{v?Il|Elle} rit ! {v?Il|Elle} rit ! Et maintenant, on ne peut plus l’arrêter !'],
  },
};

const PRENOMS = { f: ['Lou', 'Alba', 'Mina', 'Zoé', 'Inès', 'Nour', 'Suzie', 'Jade'], m: ['Tom', 'Sacha', 'Nino', 'Malo', 'Ilyès', 'Oscar', 'Léon', 'Basile'] };
const SURNOMS = { robot: ['Boulon', 'Pixel'], chat: ['Biscuit', 'Caramel'], ours: ['Nounouille', 'Miel'], monstre: ['Gribouille', 'Zloup'], alien: ['Xilo', 'Bliip'], dragon: ['Braise', 'Tison'], fantome: ['Plume', 'Courant-d’Air'], pirate: ['Sabord', 'Tangage'], sorciere: ['Abracada', 'Citrouille'], mamie: ['Mamie Rose', 'Mamie Jo'] };

/** Choisit une valeur au hasard. */
const tirer = (a, l) => l[Math.floor(a() * l.length)];
export function prenomPour(modele, a = Math.random, sauf = []) {
  const l = (SURNOMS[modele] ?? PRENOMS[MODELES[modele].genre]).filter((x) => !sauf.includes(x));
  return tirer(a, l.length ? l : ['Pistache']);
}
export function tirageComplet(a = Math.random) {
  const modele = tirer(a, Object.keys(MODELES).filter((m) => m !== 'mamie' || a() > 0.5));
  return { genre: tirer(a, Object.keys(GENRES)), modele, nom: prenomPour(modele, a), accord: MODELES[modele].genre, lieu: tirer(a, Object.keys(LIEUX)), probleme: tirer(a, Object.keys(PROBLEMES)) };
}

const elision = (nom) => (/^[aeiouàâäéèêëîïôöûù]/i.test(nom) ? 'd’' : 'de ');
export function accorder(modele, qui, lieu) {
  const majuscule = (s) => s[0].toUpperCase() + s.slice(1);
  return modele
    .replace(/\{([hav])\?([^|}]*)\|([^}]*)\}/g, (_, q, m, f) => (qui[q]?.genre === 'f' ? f : m))
    .replace(/\{de:([hav])\}/g, (_, q) => elision(qui[q].nom) + qui[q].nom)
    .replace(/qu’\{lieu\}/g, () => (/^[aeiouà]/i.test(lieu) ? `qu’${lieu}` : `que ${lieu}`))
    .replace(/\{lieu\}/g, () => lieu).replace(/\{Lieu\}/g, () => majuscule(lieu))
    .replace(/\{([hav])\}/g, (_, q) => qui[q].nom);
}
const TEINTES = ['#ef5d74', '#3b8fd1', '#ffb13d', '#2fa39a', '#7c61d9', '#e2743c', '#5fae4a', '#d14f9b'];

/**
 * Fabrique un épisode. choix : { genre, lieu, probleme }. Les rôles h, a, v viennent de la distribution.
 * court : version en 5 scènes. suivre : fin ouverte.
 */
export function ecrireEpisode({ genre, lieu, probleme }, { h, a: ami, v }, { graine = Math.floor(Math.random() * 1e9), court = false, suivre = false, ...reste } = {}) {
  const a = alea(graine), G = GENRES[genre], P = PROBLEMES[probleme], L = LIEUX[lieu], qui = { h, a: ami, v };
  const dire = (l) => accorder(tirer(a, l), qui, L.en);
  const tempsPour = (...textes) => borne(1.1 + textes.reduce((s, x) => s + 0.55 + caracteres(x).length * 0.062, 0), 4, 12);
  const [h1, h2, h3] = G.heures, ailleurs = genre === 'sf' && lieu !== 'espace' ? 'espace' : L.vers;
  const narre = (texte, o) => creerTexte(texte, { style: 'legende', effet: 'fondu', y: 0.925, taille: 0.95, ...o });
  const passage = () => tirer(a, ['fondu', 'glisse', 'iris', 'volet']);
  const scene = (o, ...elements) => creerScene({ transition: passage(), ...o, elements });
  const P1 = (r, o) => creerPerso(r, { y: 0.8, ...o });
  const scenes = [];

  const intro = dire(G.intro), salut = dire(G.salut);
  scenes.push(scene({ decor: lieu, heure: h1, duree: Math.max(tempsPour(salut) + 1.2, 1.5 + intro.length * 0.06) },
    P1(h, { trajet: 'entre', action: tirer(a, ['saluer', 'repos']), replique: salut }), narre(intro)));

  const annonce = dire(P.annonce), reaction = dire(P.reaction);
  scenes.push(scene({ decor: lieu, heure: h1, duree: tempsPour(annonce, reaction) + 0.8 },
    P1(ami, { x: 0.68, miroir: true, humeur: 'surpris', trajet: 'entre', action: 'courir', replique: annonce }),
    P1(h, { x: 0.3, humeur: tirer(a, ['surpris', 'neutre']), replique: reaction }), creerObjet(P.objet, { x: 0.5, y: 0.2, effet: 'pulse', taille: 0.9 })));

  if (!court) {
    const route = dire(G.route), indice = dire(P.indice), blague = dire(G.blague);
    scenes.push(scene({ decor: ailleurs, heure: h2, duree: Math.max(4.5, 1.6 + route.length * 0.065) },
      P1(ami, { x: 0.4, action: tirer(a, ['marcher', 'courir']), trajet: 'traverse' }), P1(h, { x: 0.6, action: 'marcher', trajet: 'traverse' }), narre(route)));
    scenes.push(scene({ decor: ailleurs, heure: h2, duree: tempsPour(indice, blague) },
      P1(h, { x: 0.36, humeur: 'surpris', replique: indice }), P1(ami, { x: 0.72, miroir: true, humeur: tirer(a, ['neutre', 'content']), replique: blague }),
      creerObjet(tirer(a, ['👣', '✨', '🔎']), { x: 0.54, y: 0.76, effet: 'pulse', taille: 0.6 })));
  }

  const rencontre = dire(P.rencontre), defi = dire(P.defi), regret = dire(P.regret), idee = dire(P.idee);
  scenes.push(scene({ decor: ailleurs, heure: h3, duree: tempsPour(rencontre, defi) + 0.6 },
    P1(v, { x: 0.74, miroir: true, taille: 1.18, trajet: 'entre', humeur: 'fache', replique: rencontre }),
    P1(h, { x: 0.36, humeur: 'surpris', replique: defi }), P1(ami, { x: 0.15, action: 'trembler', humeur: 'surpris', taille: 0.95 })));
  scenes.push(scene({ decor: ailleurs, heure: h3, duree: tempsPour(regret, idee) },
    P1(v, { x: 0.7, miroir: true, taille: 1.18, humeur: 'triste', replique: regret }), P1(h, { x: 0.32, replique: idee }),
    creerObjet('💡', { x: 0.32, y: 0.12, effet: 'pulse', taille: 0.55 })));

  const fete = dire(P.fete);
  const joie = [P1(ami, { x: 0.2, action: 'danser' }), P1(v, { x: 0.8, miroir: true, taille: 1.12, action: tirer(a, ['danser', 'rire']) }), P1(h, { x: 0.5, action: 'sauter', replique: fete })];
  scenes.push(scene({ decor: lieu, heure: h1 === 'soir' ? 'soir' : 'jour', duree: tempsPour(fete) + 1.6 }, creerObjet(tirer(a, ['🎉', '✨', '🎈']), { effet: 'pluie', y: 0.12 }), ...joie));

  if (suivre) {
    const secret = accorder(tirer(a, ['Attends… Tu as entendu ça ?', 'Oh oh. On nous a laissé une lettre…', 'Ce n’est pas fini. Regarde le ciel !', 'Qui a éteint la lumière ?']), qui, L.en);
    scenes.push(scene({ decor: lieu, heure: 'nuit', duree: tempsPour(secret) + 1.4 }, P1(h, { x: 0.38, humeur: 'surpris', replique: secret }), P1(ami, { x: 0.66, miroir: true, humeur: 'surpris', action: 'trembler' }), creerObjet(tirer(a, ['✉️', '🗝️', '👁️', '🌀']), { x: 0.52, y: 0.22, effet: 'flotte' })));
  } else {
    const morale = dire(G.morale);
    scenes.push(scene({ decor: lieu, heure: 'soir', duree: Math.max(4.5, 2 + morale.length * 0.06) }, P1(h, { x: 0.42, action: 'saluer' }), P1(ami, { x: 0.64, action: 'saluer' }), narre(morale, { effet: 'machine' })));
  }
  for (const s of scenes) s.duree = Math.round(borne(s.duree, 3, 16) * 2) / 2;
  return creerEpisode({ titre: accorder(tirer(a, P.titres), qui, L.en), musique: G.musique, suivre, scenes, ...reste });
}

/** Fabrique une création entière : { genre, modele, nom, accord, lieu, probleme }. */
export function fabriquer(choix, { type = 'film', graine = Math.floor(Math.random() * 1e9), ...options } = {}) {
  const a = alea(graine ^ 0x5bd1e995), P = PROBLEMES[choix.probleme];
  const nom = choix.nom.trim() || prenomPour(choix.modele, a);
  const h = creerRole(choix.modele, nom, { genre: choix.accord });
  const [nomV, modeleV] = tirer(a, P.troisieme.filter(([n]) => n !== nom));
  const modeleA = tirer(a, Object.keys(MODELES).filter((m) => m !== choix.modele && m !== modeleV));
  const ami = creerRole(modeleA, prenomPour(modeleA, a, [nom, nomV]));
  const v = creerRole(modeleV, nomV);
  if (['fille', 'garcon'].includes(choix.modele)) h.c1 = tirer(a, TEINTES);
  if (['fille', 'garcon'].includes(modeleA)) { ami.c1 = tirer(a, TEINTES.filter((c) => c !== h.c1)); ami.peau = tirer(a, ['#f2c19d', '#a86a45', '#d99a6c', '#7a4a33']); }
  const episode = ecrireEpisode(choix, { h, a: ami, v }, { graine, court: type === 'court', suivre: type === 'serie' });
  const titre = type === 'serie' ? tirer(a, [`Les aventures ${elision(nom)}${nom}`, `${nom} et ${ami.nom}`, `${nom}, tout un monde`]) : episode.titre;
  return creerProjet({ type, titre, distribution: [h, ami, v], episodes: [episode], ...options });
}

/** Écrit un nouvel épisode avec la distribution de la série (complétée si besoin). */
export function episodeSuivant(projet, choix, options = {}) {
  const graine = options.graine ?? Math.floor(Math.random() * 1e9), a = alea(graine ^ 0x9e3779b9), d = projet.distribution;
  while (d.length < 2) { const m = tirer(a, Object.keys(MODELES).filter((x) => !d.some((r) => r.modele === x))); d.push(creerRole(m, prenomPour(m, a, d.map((r) => r.nom)))); }
  const [h, ami] = d;
  let v = null;
  // si un personnage connu convient, il revient une fois sur deux ; sinon une nouvelle tête arrive dans la série
  const genres = PROBLEMES[choix.probleme].troisieme.map(([, m]) => m), connus = d.slice(2).filter((r) => genres.includes(r.modele));
  if (connus.length && a() < 0.5) v = tirer(a, connus);
  if (!v) { const l = PROBLEMES[choix.probleme].troisieme, neufs = l.filter(([, m]) => !d.some((r) => r.modele === m)), [n, m] = tirer(a, neufs.length ? neufs : l);
    v = d.slice(2).find((r) => r.nom === n) ?? creerRole(m, n);
    if (!d.includes(v) && d.some((r) => r.modele === m)) { v.c1 = tirer(a, TEINTES.filter((c) => c !== v.c1)); v.c2 = tirer(a, TEINTES.filter((c) => c !== v.c1)); } // pas de sosie
    if (!d.includes(v)) d.push(v); }
  return ecrireEpisode(choix, { h, a: ami, v }, { ...options, graine });
}
