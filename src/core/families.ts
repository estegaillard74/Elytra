import type { Allele, Family, FamilyId, Locus, Rarity, Stats } from './types';

function a(id: string, label: string, dominance: number, extra: Partial<Allele> = {}): Allele {
  return { id, label, dominance, mutant: false, ...extra };
}

function m(id: string, label: string, dominance: number, extra: Partial<Allele> = {}): Allele {
  return { id, label, dominance, mutant: true, rare: true, ...extra };
}

/** Une espèce : même dominance pour toutes (elles ne se croisent pas entre elles). */
function sp(
  id: string,
  label: string,
  rarity: Rarity,
  powerText: string,
  extra: Partial<Allele> & { stats?: Partial<Stats> } = {},
): Allele {
  const { stats, ...rest } = extra;
  return {
    id,
    label,
    dominance: 1,
    mutant: false,
    rarity,
    powerText,
    statBonus: stats,
    // une espèce rare ou légendaire grandit deux fois moins vite
    rare: rarity === 'rare' || rarity === 'legendaire' ? true : undefined,
    beauty: 0,
    ...rest,
  };
}

function especes(alleles: Allele[]): Locus {
  return { id: 'espece', label: 'Espèce', alleles, fixed: true };
}

function speciesList(loci: Locus[]): Family['species'] {
  const locus = loci.find((l) => l.fixed)!;
  return locus.alleles.map((x) => ({ name: x.label, when: { espece: x.id } }));
}

const ALL = (v: number): Partial<Stats> => ({ force: v, vitesse: v, endurance: v, agilite: v });

const tailleScarabee: Locus = {
  id: 'taille',
  label: 'Taille',
  alleles: [
    a('moyenne', 'Moyenne', 2),
    a('petite', 'Petite', 1, { statBonus: { vitesse: 5, endurance: -3 } }),
    a('grande', 'Grande', 1, { statBonus: { endurance: 5, vitesse: -3 } }),
    m('geante', 'Géante', 1, { statBonus: { endurance: 8, force: 4, vitesse: -5 } }),
  ],
};

// ---------- Scarabées ----------

const scarabeeLoci: Locus[] = [
  especes([
    sp('commun', 'Scarabée commun', 'commune', 'Aucun : équilibré, parfait pour débuter.'),
    sp('rouleCrotte', 'Roule-crotte', 'commune', 'Mange les crottes de son enclos : il reste propre.', {
      power: 'mangeCrottes', stats: { endurance: 8, vitesse: -2 }, beauty: 2, look: { couleur: 'noir', cornes: 'courte' }, extras: ['boule'],
    }),
    sp('coccinelle', 'Coccinelle porte-bonheur', 'commune', 'Plus de chances de mutation pour les bébés de son enclos.', {
      power: 'mutation', stats: { vitesse: 5, force: -6 }, beauty: 6, look: { couleur: 'rouge', motif: 'taches', cornes: 'aucune', taille: 'petite' }, extras: ['ronde'],
    }),
    sp('cetoine', 'Cétoine émeraude', 'commune', 'Reflets métalliques : attire les visiteurs.', {
      stats: { vitesse: 6 }, beauty: 10, look: { couleur: 'vert', reflets: 'metallique', cornes: 'aucune' },
    }),
    sp('rhino', 'Rhino des souches', 'peu-commune', 'Sa charge frappe encore plus fort.', {
      power: 'chargeForte', stats: { force: 10, vitesse: -6 }, beauty: 6, look: { cornes: 'longue', couleur: 'brun' },
    }),
    sp('cerfVolant', 'Cerf-volant des chênes', 'peu-commune', 'Pince : l\'adversaire ne peut pas esquiver.', {
      power: 'pince', stats: { force: 6, agilite: 2 }, beauty: 8, look: { cornes: 'aucune', couleur: 'brun' }, extras: ['mandibules'],
    }),
    sp('lanterne', 'Lanterne des haies', 'peu-commune', 'Vit la nuit et éclaire son enclos : tout le monde y est mieux.', {
      power: 'lumiere', stats: { agilite: 6 }, beauty: 8, nocturnal: true, look: { couleur: 'brun', cornes: 'aucune', taille: 'petite' }, extras: ['lueur'],
    }),
    sp('bombardier', 'Bombardier fumant', 'peu-commune', 'Talent « Jet brûlant » : traverse la protection de l\'adversaire.', {
      power: 'jet', stats: { vitesse: 6 }, beauty: 6, look: { couleur: 'bleu', cornes: 'aucune' }, extras: ['bombardier'],
    }),
    sp('hercule', 'Hercule des forêts', 'rare', 'Sa charge assomme : l\'adversaire perd un tour.', {
      power: 'assomme', stats: { force: 16, endurance: 6, vitesse: -6 }, beauty: 15, look: { cornes: 'longue', taille: 'geante', couleur: 'jaune' }, extras: ['hercule'],
    }),
    sp('goliath', 'Goliath tigré', 'rare', 'Encaisse : prend un quart de dégâts en moins.', {
      power: 'encaisse', stats: { endurance: 16, force: 6, vitesse: -8 }, beauty: 12, look: { couleur: 'blanc', motif: 'rayures', taille: 'geante', cornes: 'courte' },
    }),
    sp('atlas', 'Atlas à trois cornes', 'rare', 'Ne recule jamais : frappe plus fort quand il est blessé.', {
      power: 'rage', stats: { force: 12, agilite: -2 }, beauty: 12, look: { cornes: 'triple', couleur: 'noir', reflets: 'metallique' },
    }),
    sp('girafe', 'Girafe des feuilles', 'rare', 'Long cou : les visiteurs l\'adorent.', {
      stats: { agilite: 12, force: -4 }, beauty: 18, look: { couleur: 'rouge', cornes: 'aucune' }, extras: ['cou'],
    }),
    sp('bijou', 'Bijou arc-en-ciel', 'rare', 'Le plus brillant : vaut très cher et attire les visiteurs.', {
      stats: { vitesse: 10 }, beauty: 25, look: { reflets: 'irise', couleur: 'vert', cornes: 'aucune' },
    }),
    sp('titan', 'Titan à mandibules', 'legendaire', 'Le meilleur partout et le plus beau ; grandit lentement.', {
      stats: ALL(14), beauty: 40, look: { couleur: 'jaune', motif: 'taches', taille: 'geante', cornes: 'aucune' }, extras: ['grandesMandibules'],
    }),
  ]),
  {
    id: 'couleur',
    label: 'Couleur',
    alleles: [
      a('brun', 'Brun', 3), a('vert', 'Vert', 2), a('rouge', 'Rouge', 1), a('bleu', 'Bleu', 1),
      a('noir', 'Noir', 1), a('jaune', 'Jaune', 1), a('blanc', 'Blanc', 1), m('or', 'Or', 2),
    ],
  },
  {
    id: 'reflets',
    label: 'Reflets',
    alleles: [a('mat', 'Mat', 2), a('metallique', 'Métallique', 1), m('irise', 'Irisé', 1)],
  },
  {
    id: 'cornes',
    label: 'Cornes',
    alleles: [
      a('aucune', 'Aucune', 3),
      a('courte', 'Courte', 2, { statBonus: { force: 4 } }),
      a('longue', 'Longue', 1, { statBonus: { force: 8 } }),
      m('triple', 'Triple', 2, { statBonus: { force: 12 } }),
    ],
  },
  tailleScarabee,
  {
    id: 'motif',
    label: 'Motif',
    alleles: [a('uni', 'Uni', 2), a('taches', 'Taches', 1), m('rayures', 'Rayures', 1)],
  },
];

const scarabee: Family = {
  id: 'scarabee',
  label: 'Scarabées',
  baseStats: { force: 30, vitesse: 30, endurance: 30, agilite: 30 },
  foods: ['pomme', 'seve', 'miel'],
  talent: 'charge',
  talentText: 'Charge : dégâts ×1,8 (cornes ou mandibules)',
  nocturnal: false,
  loci: scarabeeLoci,
  species: speciesList(scarabeeLoci),
};

// ---------- Mantes ----------

const manteLoci: Locus[] = [
  especes([
    sp('pres', 'Mante des prés', 'commune', 'Aucun : la mante de base.'),
    sp('geante', 'Mante géante', 'peu-commune', 'Ses éclairs frappent plus fort.', {
      power: 'eclairFort', stats: { force: 10, agilite: -4 }, beauty: 4, look: { taille: 'grande' },
    }),
    sp('feuilleMorte', 'Mante feuille-morte', 'peu-commune', 'Camouflée : l\'adversaire la touche moins.', {
      power: 'esquive', stats: { agilite: 6 }, beauty: 6, look: { couleur: 'brun' }, extras: ['feuille'],
    }),
    sp('fantome', 'Mante fantôme', 'peu-commune', 'Très vive : touche plus souvent.', {
      power: 'premier', stats: { agilite: 10, force: -4 }, beauty: 6, look: { couleur: 'brun', taille: 'petite' }, extras: ['crete'],
    }),
    sp('licorne', 'Mante licorne', 'rare', 'Sa corne lui donne le talent « Charge » des scarabées.', {
      power: 'licorne', stats: { force: 8 }, beauty: 12, extras: ['corneTete'],
    }),
    sp('ocelles', 'Mante à ocelles', 'rare', 'Ses ailes à yeux effraient : l\'adversaire perd son premier tour.', {
      power: 'peur', stats: { vitesse: 8 }, beauty: 12, look: { ailes: 'ocellees' },
    }),
    sp('orchidee', 'Mante orchidée', 'rare', 'Attire des mouches gratuites dans son enclos, et les visiteurs.', {
      power: 'mouches', beauty: 20, look: { couleur: 'rose' }, extras: ['petales'],
    }),
    sp('fleurDiable', 'Fleur du diable', 'legendaire', 'La meilleure mante : ses ailes font peur, l\'adversaire perd un tour.', {
      power: 'peur', stats: ALL(12), beauty: 35, look: { couleur: 'blanc', ailes: 'ocellees' }, extras: ['petales', 'diable'],
    }),
  ]),
  {
    id: 'couleur',
    label: 'Couleur',
    alleles: [a('vert', 'Vert', 3), a('brun', 'Brun', 2), a('rose', 'Rose', 1), m('blanc', 'Blanc', 1)],
  },
  {
    id: 'pattes',
    label: 'Pattes',
    alleles: [
      a('normales', 'Normales', 2),
      a('larges', 'Larges', 1, { statBonus: { force: 6 } }),
      m('epineuses', 'Épineuses', 1, { statBonus: { force: 10 } }),
    ],
  },
  {
    id: 'taille',
    label: 'Taille',
    alleles: tailleScarabee.alleles.filter((x) => x.id !== 'geante'),
  },
  {
    id: 'ailes',
    label: 'Ailes',
    alleles: [
      a('courtes', 'Courtes', 2),
      a('longues', 'Longues', 1, { statBonus: { vitesse: 6 } }),
      m('ocellees', 'Ocellées', 1, { statBonus: { vitesse: 4, agilite: 4 } }),
    ],
  },
];

const mante: Family = {
  id: 'mante',
  label: 'Mantes',
  baseStats: { force: 32, vitesse: 28, endurance: 24, agilite: 36 },
  foods: ['ver', 'mouche', 'proie'],
  talent: 'eclair',
  talentText: 'Éclair : deux attaques',
  nocturnal: false,
  loci: manteLoci,
  species: speciesList(manteLoci),
};

// ---------- Araignées ----------

const araigneeLoci: Locus[] = [
  especes([
    sp('epeire', 'Épeire des jardins', 'commune', 'Sa toile attrape des mouches gratuites dans son enclos.', {
      power: 'mouches', beauty: 4, look: { motif: 'croix', couleur: 'brun' },
    }),
    sp('sauteuse', 'Sauteuse rayée', 'commune', 'Grand bond : sprint plus puissant en course.', {
      power: 'grandBond', stats: { vitesse: 8, endurance: -4 }, beauty: 4, look: { motif: 'rayures', couleur: 'noir', taille: 'petite' }, extras: ['grosYeux'],
    }),
    sp('loup', 'Araignée-loup', 'commune', 'Porte ses petits : souvent deux œufs.', {
      power: 'portee', stats: { endurance: 4 }, beauty: 2, look: { couleur: 'gris', poils: 'velus' },
    }),
    sp('mygaleRose', 'Mygale rose', 'peu-commune', 'Calme et solide : vit une fois et demie plus longtemps.', {
      power: 'longevite', stats: { endurance: 8, vitesse: -4 }, beauty: 8, look: { couleur: 'roux', poils: 'velus', taille: 'grande' },
    }),
    sp('fleur', 'Araignée-fleur', 'peu-commune', 'Couleur de fleur : très belle pour les visiteurs.', {
      stats: { agilite: 8 }, beauty: 12, look: { couleur: 'jaune', taille: 'petite' }, extras: ['crabe'],
    }),
    sp('paon', 'Sauteuse paon', 'peu-commune', 'Danse pour les visiteurs : beaucoup plus de pièces.', {
      stats: { agilite: 6 }, beauty: 25, look: { taille: 'petite' }, extras: ['eventail', 'grosYeux'],
    }),
    sp('veuve', 'Veuve d\'ébène', 'rare', 'Venin : sa toile empoisonne aussi.', {
      power: 'venin', stats: { force: 6 }, beauty: 12, look: { couleur: 'noir', motif: 'sablier' },
    }),
    sp('mygaleBleue', 'Mygale bleue', 'rare', 'Poils urticants : l\'adversaire perd de l\'agilité.', {
      power: 'urticant', stats: { endurance: 6 }, beauty: 18, look: { couleur: 'bleu', poils: 'velus', taille: 'grande' },
    }),
    sp('mygaleGeante', 'Mygale géante', 'rare', 'La plus grosse et la plus forte des araignées.', {
      stats: { force: 14, endurance: 8, vitesse: -6 }, beauty: 10, look: { couleur: 'brun', poils: 'velus', taille: 'geante' },
    }),
    sp('tisseuse', 'Tisseuse dorée', 'legendaire', 'Tisse de la soie d\'or : des pièces chaque jour.', {
      power: 'soieOr', stats: ALL(10), beauty: 30, look: { couleur: 'jaune', motif: 'rayures', poils: 'dores' }, extras: ['longuesPattes'],
    }),
  ]),
  {
    id: 'couleur',
    label: 'Couleur',
    alleles: [
      a('brun', 'Brun', 3), a('gris', 'Gris', 2), a('noir', 'Noir', 2), a('roux', 'Roux', 1),
      a('jaune', 'Jaune', 1), a('bleu', 'Bleu', 1), m('blanc', 'Blanc', 1),
    ],
  },
  {
    id: 'poils',
    label: 'Poils',
    alleles: [
      a('ras', 'Ras', 2),
      a('velus', 'Velus', 1, { statBonus: { endurance: 4 } }),
      m('dores', 'Dorés', 1, { statBonus: { agilite: 4, endurance: 2 } }),
    ],
  },
  {
    id: 'motif',
    label: 'Motif',
    alleles: [a('uni', 'Uni', 2), a('croix', 'Croix', 1), a('rayures', 'Rayures', 1), m('sablier', 'Sablier', 1)],
  },
  tailleScarabee,
];

const araignee: Family = {
  id: 'araignee',
  label: 'Araignées',
  baseStats: { force: 32, vitesse: 30, endurance: 26, agilite: 34 },
  foods: ['ver', 'mouche', 'proie'],
  talent: 'toile',
  talentText: 'Toile : l\'adversaire perd son prochain tour',
  nocturnal: true,
  loci: araigneeLoci,
  species: speciesList(araigneeLoci),
};

// ---------- Scorpions ----------

const scorpionLoci: Locus[] = [
  especes([
    sp('pierres', 'Scorpion des pierres', 'commune', 'Aucun : le scorpion de base.'),
    sp('sables', 'Scorpion des sables', 'commune', 'Aime la chaleur : plus fort si son enclos dépasse 28 °C.', {
      power: 'chaleur', stats: { vitesse: 6 }, beauty: 2, look: { couleur: 'jaune', pinces: 'fines' },
    }),
    sp('ecorce', 'Scorpion d\'écorce', 'commune', 'Agile et grimpeur : l\'adversaire le touche moins.', {
      power: 'esquive', stats: { agilite: 8, force: -2 }, beauty: 2, look: { couleur: 'jaune', pinces: 'fines', taille: 'petite' },
    }),
    sp('bleu', 'Scorpion bleu des forêts', 'peu-commune', 'Grosses pinces : prend un quart de dégâts en moins.', {
      power: 'encaisse', stats: { endurance: 8 }, beauty: 6, look: { couleur: 'bleu', pinces: 'larges' },
    }),
    sp('empereur', 'Scorpion empereur', 'peu-commune', 'Grand et calme : se fait des amis deux fois plus vite.', {
      power: 'calme', stats: { force: 8, endurance: 6, vitesse: -4 }, beauty: 8, look: { couleur: 'noir', pinces: 'geantes', taille: 'grande' },
    }),
    sp('queueFeu', 'Queue-de-feu', 'rare', 'Le poison le plus puissant.', {
      power: 'veninFort', stats: { force: 6 }, beauty: 10, look: { couleur: 'jaune', queue: 'epaisse' },
    }),
    sp('lunaire', 'Scorpion lunaire', 'legendaire', 'Brille même sans lampe : éclaire son enclos, le plus beau.', {
      power: 'lumiere', stats: ALL(12), beauty: 40, look: { couleur: 'blanc' }, extras: ['lueurBleue'],
    }),
  ]),
  {
    id: 'couleur',
    label: 'Couleur',
    alleles: [a('brun', 'Brun', 3), a('noir', 'Noir', 2), a('jaune', 'Jaune', 2), a('bleu', 'Bleu', 1), m('blanc', 'Blanc', 1)],
  },
  {
    id: 'pinces',
    label: 'Pinces',
    alleles: [
      a('normales', 'Normales', 2),
      a('fines', 'Fines', 1, { statBonus: { agilite: 4 } }),
      a('larges', 'Larges', 1, { statBonus: { force: 5 } }),
      m('geantes', 'Géantes', 1, { statBonus: { force: 10 } }),
    ],
  },
  {
    id: 'queue',
    label: 'Queue',
    alleles: [
      a('normale', 'Normale', 2),
      a('longue', 'Longue', 1, { statBonus: { agilite: 3, force: 2 } }),
      m('epaisse', 'Épaisse', 1, { statBonus: { force: 8 } }),
    ],
  },
  tailleScarabee,
];

const scorpion: Family = {
  id: 'scorpion',
  label: 'Scorpions',
  baseStats: { force: 34, vitesse: 26, endurance: 34, agilite: 28 },
  foods: ['ver', 'mouche', 'proie'],
  talent: 'dard',
  talentText: 'Dard : poison pendant 3 tours',
  nocturnal: true,
  loci: scorpionLoci,
  species: speciesList(scorpionLoci),
};

// ---------- Sauteurs : grillons, criquets, sauterelles ----------

const sauteurLoci: Locus[] = [
  especes([
    sp('chanteur', 'Grillon chanteur', 'commune', 'Son chant donne du bien-être à tout son enclos.', {
      power: 'chant', beauty: 2, look: { couleur: 'noir' }, extras: ['grillon'],
    }),
    sp('grillonBois', 'Grillon des bois', 'commune', 'Se reproduit vite : la femelle se repose un seul jour.', {
      power: 'reproRapide', stats: { force: -4, vitesse: 4 }, beauty: 2, look: { couleur: 'brun', taille: 'petite' }, extras: ['grillon'],
    }),
    sp('verte', 'Sauterelle verte', 'commune', 'Le plus long bond : sprint plus puissant en course.', {
      power: 'grandBond', stats: { agilite: 6 }, beauty: 4, look: { couleur: 'vert' }, extras: ['longuesAntennes'],
    }),
    sp('voyageur', 'Criquet voyageur', 'peu-commune', 'Expéditions plus courtes et mieux payées.', {
      power: 'voyageur', stats: { endurance: 8 }, beauty: 4, look: { couleur: 'brun', ailes: 'longues' },
    }),
    sp('courtiliere', 'Courtilière', 'peu-commune', 'Creuse : trouve parfois des pièces.', {
      power: 'creuse', stats: { force: 10, vitesse: -6 }, beauty: 6, look: { couleur: 'brun' }, extras: ['pelles'],
    }),
    sp('rose', 'Sauterelle rose', 'rare', 'Très belle : attire les visiteurs.', {
      stats: { agilite: 6 }, beauty: 20, look: { couleur: 'rose' }, extras: ['longuesAntennes'],
    }),
    sp('feuille', 'Sauterelle feuille', 'rare', 'Camouflée : l\'adversaire la touche moins.', {
      power: 'esquive', stats: { agilite: 8 }, beauty: 12, look: { couleur: 'vert' }, extras: ['feuille', 'longuesAntennes'],
    }),
    sp('arcEnCiel', 'Criquet arc-en-ciel', 'rare', 'Couleurs d\'alerte : l\'adversaire n\'ose pas attaquer au premier tour.', {
      power: 'peur', stats: { endurance: 6 }, beauty: 18, extras: ['arcenciel'],
    }),
    sp('weta', 'Wéta géant', 'legendaire', 'Fort comme un scarabée : charge en combat, bondit en course.', {
      power: 'colosse', stats: { force: 18, endurance: 10, agilite: 4 }, beauty: 25, look: { couleur: 'brun', taille: 'geante' }, extras: ['epines'],
    }),
  ]),
  {
    id: 'couleur',
    label: 'Couleur',
    alleles: [a('vert', 'Vert', 3), a('brun', 'Brun', 2), a('gris', 'Gris', 1), a('noir', 'Noir', 1), m('rose', 'Rose', 1)],
  },
  {
    id: 'pattes',
    label: 'Pattes sauteuses',
    alleles: [
      a('normales', 'Normales', 2),
      a('puissantes', 'Puissantes', 1, { statBonus: { vitesse: 5 } }),
      m('geantes', 'Géantes', 1, { statBonus: { vitesse: 8, force: 3 } }),
    ],
  },
  {
    id: 'ailes',
    label: 'Ailes',
    alleles: [
      a('courtes', 'Courtes', 2),
      a('longues', 'Longues', 1, { statBonus: { endurance: 4 } }),
      m('colorees', 'Colorées', 1, { statBonus: { agilite: 4, vitesse: 2 } }),
    ],
  },
  tailleScarabee,
];

const sauteur: Family = {
  id: 'sauteur',
  label: 'Sauteurs',
  baseStats: { force: 24, vitesse: 38, endurance: 28, agilite: 34 },
  foods: ['salade', 'pomme'],
  talent: 'bond',
  talentText: 'Bond : un coup qu\'on ne peut ni esquiver ni bloquer',
  nocturnal: false,
  loci: sauteurLoci,
  species: speciesList(sauteurLoci),
};

export const FAMILIES: Record<FamilyId, Family> = { scarabee, mante, araignee, scorpion, sauteur };
export const FAMILY_IDS = Object.keys(FAMILIES) as FamilyId[];

/** Les gènes qui se mélangent (tout sauf l'espèce). */
export function geneLoci(family: Family): Locus[] {
  return family.loci.filter((l) => !l.fixed);
}

export function speciesLocus(family: Family): Locus {
  return family.loci.find((l) => l.fixed)!;
}

/** L'espèce de base de la famille (la première). */
export function baseSpecies(family: Family): string {
  return speciesLocus(family).alleles[0].id;
}

export const RARITY_LABELS: Record<Rarity, string> = {
  commune: 'Commune',
  'peu-commune': 'Peu commune',
  rare: 'Rare',
  legendaire: 'Légendaire',
};
