import type { Allele, Family, FamilyId, Locus } from './types';

function a(id: string, label: string, dominance: number, extra: Partial<Allele> = {}): Allele {
  return { id, label, dominance, mutant: false, ...extra };
}

function m(id: string, label: string, dominance: number, extra: Partial<Allele> = {}): Allele {
  return { id, label, dominance, mutant: true, rare: true, ...extra };
}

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

const scarabee: Family = {
  id: 'scarabee',
  label: 'Scarabées',
  baseStats: { force: 30, vitesse: 30, endurance: 30, agilite: 30 },
  foods: ['pomme', 'seve', 'miel'],
  talent: 'charge',
  nocturnal: false,
  loci: [
    {
      id: 'couleur',
      label: 'Couleur',
      alleles: [a('brun', 'Brun', 3), a('vert', 'Vert', 2), a('rouge', 'Rouge', 1), a('bleu', 'Bleu', 1), m('or', 'Or', 2)],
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
  ],
  species: [
    { name: 'Cornu trident', when: { cornes: 'triple' } },
    { name: 'Colosse des souches', when: { taille: 'geante' } },
    { name: 'Rhinocéros des haies', when: { cornes: 'longue' } },
    { name: 'Cétoine bocagère', when: { reflets: 'metallique' } },
    { name: 'Bousier du jardin', when: {} },
  ],
};

const mante: Family = {
  id: 'mante',
  label: 'Mantes',
  baseStats: { force: 32, vitesse: 28, endurance: 24, agilite: 36 },
  foods: ['grillon', 'mouche', 'proie'],
  talent: 'eclair',
  nocturnal: false,
  loci: [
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
  ],
  species: [
    { name: 'Mante fantôme', when: { couleur: 'blanc' } },
    { name: 'Mante épineuse', when: { pattes: 'epineuses' } },
    { name: 'Mante à ocelles', when: { ailes: 'ocellees' } },
    { name: 'Mante orchidée', when: { couleur: 'rose' } },
    { name: 'Mante des prés', when: {} },
  ],
};

export const FAMILIES: Record<FamilyId, Family> = { scarabee, mante };
