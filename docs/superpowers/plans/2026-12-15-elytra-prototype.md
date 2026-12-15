# Élytra — premier prototype jouable : plan de construction

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un prototype jouable sur iPhone via un lien GitHub Pages : élever, soigner et croiser scarabées et mantes (génétique étape 1 + microscope), marché avec insectes mystère, une course et un combat interactifs, carnet de découvertes, temps hors ligne, sauvegarde.

**Architecture:** Toutes les règles vivent dans `src/core/` en TypeScript pur (aucun import de Phaser), testées avec Vitest et pilotées par un générateur aléatoire à graine. `src/render/` transforme un génome en SVG réaliste (chaîne de caractères, testable). `src/scenes/` et `src/ui/` affichent l'état avec Phaser et n'appellent que les fonctions du cœur.

**Tech Stack:** Phaser 4.3, TypeScript 5.x (strict), Vite 8, Vitest 5, Playwright (test de fumée), GitHub Actions → GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-15-elytra-design.md`

## Global Constraints

- Langue de tout le texte affiché : français. Le mot « Evolution », les dessins et la musique de l'original ne doivent apparaître nulle part.
- Écran vertical, taille de référence 390×844, `Phaser.Scale.FIT` + `CENTER_BOTH` ; toute zone tactile ≥ 44×44 px.
- Fond sombre et naturel, insectes en style réaliste (référence : style B, https://claude.ai/artifact/S5bKvZGxFA2yGtcPjK8U7B).
- Aucun insecte ne meurt pendant que le jeu est fermé ; une défaite en arène ne tue jamais.
- Un seul œuf par croisement.
- Boutique officielle : statistiques toujours visibles. Insectes mystère et sauvages : statistiques cachées jusqu'à la loupe ou l'observation.
- Pas de « drogue » : seulement des vitamines sans danger.
- `src/core/**` n'importe jamais `phaser` ; tout hasard passe par `Rng` (jamais `Math.random` dans le cœur).
- Sauvegarde dans `localStorage`, clé `elytra.save.v1`.
- Site servi sous `/elytra/` (option `base` de Vite).

## Valeurs fixées par ce plan (le spec les laissait au constructeur)

| Sujet | Valeur |
|---|---|
| Temps en jeu | 1 jour de jeu = 120 000 ms réelles à ×1 ; vitesses ×1, ×2, ×4 ; `?test=1` dans l'URL multiplie par 20 |
| Temps hors ligne | 1 jour de jeu = 1 800 000 ms (30 min) ; plafond 12 h réelles = 24 jours |
| Croissance | œuf 1 j → larve 2 j → adulte à 3 j ; espèces rares ×2 |
| Durée de vie | 120 jours ; hors ligne, l'âge ne dépasse jamais 118 j |
| Reproduction | deux adultes de même famille, sexes opposés ; femelle au repos 2 j après une ponte ; mâle sans repos |
| Jauges | 0–100. Par jour en jeu : faim −30, bien-être −15 (−5 de plus par déchet présent) ; santé −10/j si faim < 20 ou bien-être < 20, sinon +5/j ; mort si santé = 0 (en jeu seulement) |
| Plancher hors ligne | faim, bien-être, santé jamais sous 40 |
| Statistiques | force, vitesse, endurance, agilité, 1–100 |
| Héritage d'une statistique | moyenne des parents + tirage uniforme dans [−8, +10], arrondi, puis au moins `min(parents) − 5`, borné [1, 100] |
| Entraînement | +1 à +3 sur une stat choisie, une séance par jour, bonus total ≤ +20 par stat, non transmis |
| Mutation | 5 % par naissance, +5 % par naissance sans nouveauté dans la famille, max 30 %, retour à 5 % après une nouveauté |
| Argent de départ | 500 |
| Microscope | débloqué après 3 naissances, coûte 300 |
| Loupe | 80, puis 15 par insecte révélé ; observation : révélé seul après 3 jours dans l'habitat |
| Vendeur de passage | arrive chaque jour de jeu, reste 1 jour, 3 offres ; 50 % d'insectes mystère vendus à 60 % de leur valeur ; 8 % des mystères sont exceptionnels (+30 sur chaque stat, bornée à 100) |
| Cadeau mantes | à la première éclosion de scarabée : le vendeur offre un couple de mantes (une seule fois) |
| Prix de vente | `40 + somme(stats)/2 + 50 × nb de gènes mutants exprimés + 20 × trophées`, arrondi |
| Ligue 1 | 3 adversaires de course, 3 de combat, stats 25–45 ; gain course 60, combat 80 ; pari jusqu'à tout l'argent, gain ×2 |

---

## File Structure

```
index.html, vite.config.ts, tsconfig.json, package.json, vitest.config.ts, playwright.config.ts
public/manifest.webmanifest, public/icon-192.png, public/icon-512.png
.github/workflows/deploy.yml
src/main.ts                    configuration Phaser, liste des scènes
src/core/rng.ts                générateur à graine
src/core/types.ts              types partagés (Insect, Genome, Stats, GameState…)
src/core/families.ts           données des familles, gènes, versions, effets, espèces
src/core/genetics.ts           apparence, aperçu des chances, héritage, mutation
src/core/lifecycle.ts          âge, stades, jauges, mort, entraînement, vitamines
src/core/time.ts               avance du temps en jeu et hors ligne
src/core/state.ts              nouvelle partie, sauvegarde, chargement
src/core/economy.ts            boutique, vendeur, insectes mystère, loupe, vente
src/core/race.ts               simulation de course
src/core/fight.ts              simulation de combat
src/core/codex.ts              carnet de découvertes
src/core/actions.ts            actions du joueur (nourrir, nettoyer, croiser…) sur GameState
src/render/insectSvg.ts        génome → SVG réaliste
src/render/textures.ts         SVG → texture Phaser (chargement à la volée, cache)
src/ui/widgets.ts              bouton, jauge, panneau, barre du haut
src/scenes/BootScene.ts, HabitatScene.ts, MarketScene.ts, ArenaScene.ts, RaceScene.ts, FightScene.ts, CodexScene.ts
tests/core/*.test.ts, tests/render/*.test.ts, tests/e2e/smoke.spec.ts
```

---

### Task 1: Projet, générateur à graine et mise en ligne

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `vitest.config.ts`, `index.html`, `public/manifest.webmanifest`, icônes, `.github/workflows/deploy.yml`, `src/main.ts`, `src/scenes/BootScene.ts`, `src/core/rng.ts`
- Test: `tests/core/rng.test.ts`

**Interfaces:**
- Produces: `class Rng { constructor(seed: number); next(): number /* [0,1) */; int(min: number, max: number): number /* bornes incluses */; pick<T>(xs: readonly T[]): T; chance(p: number): boolean; get state(): number; static fromState(s: number): Rng }` (algorithme mulberry32, l'état est un entier 32 bits sérialisable).

- [ ] **Step 1: Write the failing test** — `rng.test.ts` : deux `Rng(42)` donnent la même suite de 5 `next()` ; `int(1,6)` sur 1 000 tirages reste dans [1,6] et sort chaque valeur ; `Rng.fromState(r.state)` reprend exactement la suite.
- [ ] **Step 2:** `npx vitest run tests/core/rng.test.ts` → FAIL (module absent).
- [ ] **Step 3:** Initialiser le projet (`npm create vite@latest` gabarit vanilla-ts, puis `npm i phaser@4.3.0`, `npm i -D vitest@5 @playwright/test`), `base: '/elytra/'` dans Vite, `tsconfig` strict. `index.html` : `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">`, `apple-mobile-web-app-capable`, lien vers le manifeste (nom « Élytra », `display: standalone`, `orientation: portrait`, fond `#1C1F1A`). `BootScene` affiche « Élytra » centré. Implémenter `Rng`.
- [ ] **Step 4:** `npx vitest run` → PASS ; `npm run build` → réussit sans erreur TypeScript.
- [ ] **Step 5:** `deploy.yml` : à chaque push sur `main`, `npm ci && npm run build`, puis `actions/upload-pages-artifact` (dossier `dist`) et `actions/deploy-pages`. Activer Pages en mode « GitHub Actions » : `gh api -X POST repos/estegaillard74/elytra/pages -f build_type=workflow` (si refusé, noter pour Esteban : Settings › Pages › Source : GitHub Actions).
- [ ] **Step 6: Commit** — `git commit -m "Projet Phaser + Vite, générateur à graine, mise en ligne Pages"`

### Task 2: Familles, gènes et apparence

**Files:**
- Create: `src/core/types.ts`, `src/core/families.ts`, `src/core/genetics.ts` (partie apparence)
- Test: `tests/core/genetics.test.ts`

**Interfaces:**
- Produces (dans `types.ts`) :
  - `type FamilyId = 'scarabee' | 'mante'`, `type Sex = 'M' | 'F'`, `type StatKey = 'force' | 'vitesse' | 'endurance' | 'agilite'`, `type Stats = Record<StatKey, number>`
  - `interface Allele { id: string; label: string; dominance: number; mutant: boolean; statBonus?: Partial<Stats>; rare?: boolean }`
  - `interface Locus { id: string; label: string; alleles: Allele[] }`
  - `type Genome = Record<string, [string, string]>` (identifiants de versions, une par parent)
  - `interface Family { id: FamilyId; label: string; loci: Locus[]; baseStats: Stats; foods: string[]; talent: 'charge' | 'eclair'; species: { name: string; when: Record<string, string> }[] }`
- Produces (dans `genetics.ts`) : `expressed(family: Family, genome: Genome): Record<string, Allele>` ; `speciesName(family: Family, genome: Genome): string` ; `randomGenome(family: Family, rng: Rng, opts?: { allowMutant?: boolean }): Genome` ; `FAMILIES: Record<FamilyId, Family>` (exporté par `families.ts`).

Données (versions non mutantes d'abord ; dominance : plus grand = dominant ; les mutantes ne sortent que par mutation) :
- Scarabée — `couleur` : brun 3, vert 2, rouge 1, bleu 1, *or* (mutant, 2) ; `reflets` : mat 2, métallique 1, *irisé* (mutant, 1) ; `cornes` : aucune 3, courte 2 (+4 force), longue 1 (+8 force), *triple* (mutant, 2, +12 force) ; `taille` : moyenne 2, petite 1 (+5 vitesse, −3 endurance), grande 1 (+5 endurance, −3 vitesse), *géante* (mutant, 1, +8 endurance, +4 force, −5 vitesse) ; `motif` : uni 2, taches 1, *rayures* (mutant, 1). Stats de base 30/30/30/30. Talent `charge`.
- Mante — `couleur` : vert 3, brun 2, rose 1, *blanc* (mutant, 1) ; `pattes` : normales 2, larges 1 (+6 force), *épineuses* (mutant, 1, +10 force) ; `taille` : comme le scarabée sans « géante » ; `ailes` : courtes 2, longues 1 (+6 vitesse), *ocellées* (mutant, 1, +4 vitesse, +4 agilité). Stats de base 32/28/24/36. Talent `eclair`.
- Espèces : au moins 4 par famille, choisies par la première règle `when` qui correspond (dernière règle = espèce commune, `when` vide). Noms originaux au choix du constructeur ; règle rare (`rare: true` sur une version utilisée) → croissance ×2 (Task 4).

- [ ] **Step 1: Write the failing test** — `expressed` d'un scarabée `cornes: ['aucune','longue']` donne `aucune` ; `['longue','longue']` donne `longue` ; à dominance égale, la première version du couple l'emporte ; `randomGenome` avec `allowMutant` absent ne produit aucune version `mutant: true` sur 200 tirages ; `speciesName` renvoie l'espèce commune pour un génome tout dominant.
- [ ] **Step 2:** `npx vitest run tests/core/genetics.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter les données et les trois fonctions.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Familles, gènes et apparence"`

### Task 3: Croisement, aperçu et mutations

**Files:**
- Modify: `src/core/genetics.ts`, `src/core/types.ts`
- Test: `tests/core/breeding.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces :
  - dans `types.ts` : `interface Insect { id: string; name: string; family: FamilyId; sex: Sex; genome: Genome; inherited: Stats; training: Stats; bornDay: number; ageDays: number; needs: { faim: number; bienEtre: number; sante: number }; statsHidden: boolean; observedDays: number; exceptional: boolean; restUntilDay: number; lastTrainingDay: number; trophies: number; alive: boolean; parents?: [string, string] }`
  - `previewOdds(family: Family, a: Genome, b: Genome): Record<string, { allele: Allele; p: number }[]>` — probabilités exactes d'apparence par gène (4 combinaisons équiprobables), triées par `p` décroissant, sans les mutations.
  - `canBreed(a: Insect, b: Insect, today: number): { ok: true } | { ok: false; reason: string }` — raisons en français : « Pas de la même famille », « Il faut un mâle et une femelle », « Pas encore adulte », « La femelle se repose ».
  - `breed(mother: Insect, father: Insect, ctx: { rng: Rng; today: number; mutationChance: number; newId: () => string }): { egg: Insect; mutated: string | null }` — un seul œuf ; chaque gène reçoit une version au hasard de chaque parent ; avec probabilité `mutationChance`, un gène au hasard reçoit une version mutante de ce gène ; stats héritées selon la règle du tableau ; `statsHidden: false` ; `restUntilDay = today + 2` sur la mère (renvoyée modifiée via l'objet passé).
  - `nextMutationChance(current: number, novelty: boolean): number` — 0,05 après une nouveauté, sinon `min(current + 0,05, 0,30)`.

- [ ] **Step 1: Write the failing test** — `previewOdds` de deux scarabées `cornes ['aucune','longue']` donne `aucune 0,75 / longue 0,25` ; `canBreed` refuse deux mâles, une larve, une femelle avec `restUntilDay > today` ; `breed` avec `mutationChance: 0` sur 500 graines : toutes les stats de l'œuf ≥ `min(parents) − 5` et ≤ 100, aucun gène mutant ; avec `mutationChance: 1`, exactement un gène porte une version mutante ; `nextMutationChance(0.3, false) === 0.3`, `nextMutationChance(0.2, true) === 0.05`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implémenter. **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Croisement à un œuf, aperçu des chances, mutations"`

### Task 4: Cycle de vie, jauges et entraînement

**Files:**
- Create: `src/core/lifecycle.ts`
- Test: `tests/core/lifecycle.test.ts`

**Interfaces:**
- Consumes: `Insect`, `Family`, `Stats`.
- Produces :
  - `stage(insect: Insect, family: Family): 'oeuf' | 'larve' | 'adulte'` — seuils 1 j / 3 j, ×2 si l'espèce exprimée est rare.
  - `effectiveStats(insect: Insect, family: Family): Stats` — hérité + entraînement + bonus des versions exprimées, borné [1,100].
  - `advanceInsect(insect: Insect, days: number, ctx: { offline: boolean; droppings: number }): Insect` — renvoie une copie : âge, jauges et mort selon le tableau. Hors ligne : jauges bornées à ≥ 40, âge ≤ 118, jamais `alive = false`. En jeu : mort si santé = 0 ou âge ≥ 120.
  - `feed(insect: Insect, food: FoodId): Insect` avec `type FoodId = 'pomme' | 'seve' | 'grillon' | 'mouche' | 'vitamine'` : pomme faim +25 (scarabée), sève faim +20 bien-être +10 (scarabée), grillon faim +30 (mante), mouche faim +15 bien-être +10 (mante), vitamine santé +10 et vieillit l'œuf ou la larve de 0,5 j sans dépasser l'âge adulte. Une nourriture d'une autre famille est refusée (`Error('Il ne mange pas ça')`).
  - `train(insect: Insect, stat: StatKey, today: number, rng: Rng): Insect` — +1 à +3, refusé si déjà entraîné aujourd'hui ou bonus ≥ 20, refusé hors stade adulte.

- [ ] **Step 1: Write the failing test** — après `advanceInsect(…, 1, {offline:false, droppings:0})` faim baisse de 30 ; avec 2 déchets bien-être baisse de 25 ; faim à 10 pendant 10 jours en jeu → `alive === false` ; les mêmes 10 jours `offline: true` → vivant, jauges ≥ 40 ; âge 117 + 5 jours hors ligne → âge 118 et vivant ; `train` deux fois le même jour → `Error` ; `feed` grillon à un scarabée → `Error`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implémenter. **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Cycle de vie, jauges, nourriture, entraînement"`

### Task 5: État de partie, temps et sauvegarde

**Files:**
- Create: `src/core/state.ts`, `src/core/time.ts`
- Test: `tests/core/state.test.ts`, `tests/core/time.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces :
  - `interface Dropping { id: string; x: number; y: number }`, `interface PlacedFood { id: string; food: FoodId; x: number; y: number }`
  - `interface GameState { version: 1; seed: number; rngState: number; day: number /* fractionnaire */; speed: 1 | 2 | 4; money: number; insects: Insect[]; foods: PlacedFood[]; droppings: Dropping[]; inventory: Record<string, number>; mutationChance: Record<FamilyId, number>; births: number; microscope: boolean; loupe: boolean; mantisGiftDone: boolean; vendor: VendorVisit | null; codex: Codex; lastSeenMs: number; nextId: number }` (`VendorVisit` et `Codex` définis aux Tasks 6 et 9 ; les déclarer ici dans `types.ts` dès maintenant avec la forme donnée là-bas).
  - `newGame(seed: number, nowMs: number): GameState` — 500 d'argent, 2 scarabées adultes (âge 5 j, un M, une F, génomes aléatoires sans mutant, stats visibles), 2 pommes posées dans l'habitat.
  - `serialize(s: GameState): string`, `deserialize(json: string): GameState | null` (null si version inconnue ou JSON invalide), `saveGame(s, storage: Storage)`, `loadGame(storage: Storage): GameState | null`.
  - `tickOnline(s: GameState, realMs: number, testMode: boolean): GameState` — avance `day` de `realMs × speed × (testMode ? 20 : 1) / 120000`, applique `advanceInsect` (offline false), fait apparaître un déchet par insecte adulte vivant et par jour entier écoulé, et fait apparaître/partir le vendeur (Task 6).
  - `applyOffline(s: GameState, nowMs: number): { state: GameState; days: number }` — jours = `min(nowMs − lastSeenMs, 12 h) / 1 800 000`, `advanceInsect` avec `offline: true`, éclosions comprises, aucun déchet créé hors ligne.

- [ ] **Step 1: Write the failing test** — `newGame` : 2 insectes de sexes opposés, argent 500 ; `deserialize(serialize(s))` égale `s` ; `deserialize('{')` → null ; `tickOnline(s, 120000, false)` avance `day` d'exactement 1 à ×1 et de 20 en mode test ; `applyOffline` avec 3 jours réels d'absence → `days === 24`, aucun insecte mort même tous à faim 0 au départ.
- [ ] **Step 2:** → FAIL. **Step 3:** Implémenter. **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "État de partie, temps en jeu et hors ligne, sauvegarde"`

### Task 6: Économie, vendeur, insectes mystère, loupe

**Files:**
- Create: `src/core/economy.ts`
- Test: `tests/core/economy.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces :
  - `interface Offer { id: string; insect: Insect; price: number; mystery: boolean }`, `interface VendorVisit { arrivesDay: number; leavesDay: number; offers: Offer[]; gift?: Insect[] }`
  - `SHOP_ITEMS: Record<string, { label: string; price: number }>` — pomme 5, sève 8, grillon 10, mouche 8, vitamine 20, branche 40, écorce 40, loupe 80, microscope 300.
  - `shopInsects(s: GameState): Offer[]` — 2 scarabées communs visibles à 120 (et 2 mantes à 150 une fois le cadeau reçu).
  - `rollVendor(s: GameState, rng: Rng): VendorVisit` — 3 offres ; chacune mystère avec p = 0,5 ; mystère : `statsHidden: true`, prix = 60 % de `insectValue`, exceptionnel avec p = 0,08.
  - `insectValue(insect: Insect, family: Family): number` — formule du tableau, calculée sur les vraies stats même cachées.
  - `buy(s: GameState, itemOrOffer: string | Offer): GameState` — `Error('Pas assez d\'argent')` sinon ; le microscope exige `births ≥ 3` (`Error('Le microscope se débloque après 3 naissances')`).
  - `sell(s: GameState, insectId: string): GameState`
  - `reveal(s: GameState, insectId: string): GameState` — exige la loupe, coûte 15, met `statsHidden: false`.
  - `mantisGift(s: GameState, rng: Rng): GameState` — si `!mantisGiftDone`, ajoute un couple de mantes visibles comme `gift` du vendeur et met `mantisGiftDone = true` ; appelé par l'éclosion du premier œuf de scarabée.
  - Observation : dans `tickOnline`, un insecte caché présent depuis 3 jours (`observedDays ≥ 3`) devient visible.

- [ ] **Step 1: Write the failing test** — sur 2 000 visites à graines différentes : part des mystères entre 45 % et 55 %, part des exceptionnels parmi eux entre 5 % et 11 %, chaque exceptionnel a toutes ses stats ≥ 30 de plus que sans bonus ou à 100 ; `buy` sans argent → `Error` ; `reveal` sans loupe → `Error`, avec loupe → argent −15 et stats visibles ; `sell` ajoute exactement `insectValue` ; le cadeau de mantes ne se produit qu'une fois.
- [ ] **Step 2:** → FAIL. **Step 3:** Implémenter. **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Boutique, vendeur de passage, insectes mystère, loupe, vente"`

### Task 7: Course

**Files:**
- Create: `src/core/race.ts`
- Test: `tests/core/race.test.ts`

**Interfaces:**
- Produces :
  - `interface Racer { id: string; name: string; stats: Stats; isPlayer: boolean }`
  - `interface RaceState { length: 100; lanes: [number, number, number] /* modificateurs −0.1 | 0 | +0.1 */; positions: number[]; laneOf: number[]; sprintGauge: number; sprintLeft: number; sprintUsed: boolean; time: number; finished: string[] }`
  - `newRace(racers: Racer[], playerLane: 0 | 1 | 2, rng: Rng): RaceState` — couloirs tirés au hasard, adversaires placés dans les autres couloirs.
  - `stepRace(r: RaceState, racers: Racer[], dt: number, rng: Rng): RaceState` — vitesse = `(4 + vitesse/20) × (1 + couloir)` m/s, ×0,85 après 60 m si endurance < 40 ; jauge de sprint du joueur se remplit en 3 s ; adversaires sprintent une fois au hasard après 50 m à 60 %.
  - `triggerSprint(r: RaceState): RaceState` — une fois : bonus `+60 % × jauge` pendant 2 s.
  - Les modificateurs de couloir sont visibles avant le départ (l'écran les affiche, Task 12).

- [ ] **Step 1: Write the failing test** — le plus rapide gagne sans sprint ; un sprint à jauge pleine fait gagner un joueur à 6 points de vitesse de moins que l'adversaire sur la même graine ; `triggerSprint` deux fois ne donne qu'un bonus ; la course se termine (tous dans `finished`) en moins de 60 s simulées.
- [ ] **Step 2:** → FAIL. **Step 3:** Implémenter. **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Simulation de course avec couloirs et sprint"`

### Task 8: Combat

**Files:**
- Create: `src/core/fight.ts`
- Test: `tests/core/fight.test.ts`

**Interfaces:**
- Produces :
  - `type FightAction = 'attaquer' | 'esquiver' | 'defendre' | 'talent'`
  - `interface Fighter { id: string; name: string; family: FamilyId; stats: Stats; hasHorns: boolean; hp: number; maxHp: number; talentCooldown: number }`
  - `makeFighter(insect: Insect, family: Family): Fighter` — `maxHp = 50 + endurance`.
  - `availableActions(f: Fighter): FightAction[]` — `talent` seulement si `talentCooldown === 0` et (mante, ou scarabée avec cornes).
  - `resolveTurn(player: Fighter, enemy: Fighter, playerAction: FightAction, rng: Rng): { player: Fighter; enemy: Fighter; log: string[]; winner: 'player' | 'enemy' | null }` — dégâts `5 + force/5` ; chance de toucher `0,75 + (agiA − agiD)/200` bornée [0,3 ; 0,95] ; `esquiver` : chance adverse ×0,4 ce tour, pas de dégâts infligés ; `defendre` : dégâts reçus ×0,5 et +5 PV ; talent `charge` ×1,8 dégâts, `eclair` deux attaques ; recharge 3 tours ; l'adversaire choisit au hasard (attaquer 60 %, défendre 20 %, esquiver 10 %, talent 10 % si dispo) ; journal en français.
  - `applyFightResult(s: GameState, insectId: string, won: boolean, reward: number, bet: number): GameState` — défaite : santé −20 mais jamais sous 10, `alive` inchangé ; victoire : `trophies + 1`, argent `+ reward + bet` ; défaite : argent `− bet`.

- [ ] **Step 1: Write the failing test** — `talent` absent pour un scarabée sans cornes ; 300 combats d'un insecte à 80 partout contre un à 30 partout en attaquant toujours → victoire ≥ 90 % ; `applyFightResult` défaite avec santé 15 → santé 10 et vivant ; le pari se gagne ×2 (argent + mise) et se perd.
- [ ] **Step 2:** → FAIL. **Step 3:** Implémenter. **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Simulation de combat au tour par tour"`

### Task 9: Carnet de découvertes et actions du joueur

**Files:**
- Create: `src/core/codex.ts`, `src/core/actions.ts`
- Test: `tests/core/codex.test.ts`, `tests/core/actions.test.ts`

**Interfaces:**
- Produces :
  - `interface Codex { seen: Record<FamilyId, { species: string[]; alleles: string[] }>; ancestors: { name: string; family: FamilyId; species: string; diedDay: number }[] }`
  - `recordInsect(c: Codex, insect: Insect, family: Family): { codex: Codex; novelty: boolean }` — ajoute l'espèce et les versions exprimées ; `novelty` vrai si l'une est nouvelle.
  - `codexProgress(c: Codex): { found: number; total: number }` — total = nombre d'espèces + nombre de versions de toutes les familles.
  - `actions.ts` (chaque fonction renvoie un nouvel état ou lève une `Error` au message français) : `placeFood(s, food, x, y)`, `eatNearbyFood(s)` (appelé par la scène : un insecte dont la faim < 70 mange la nourriture de sa famille la plus proche), `cleanDropping(s, id)`, `doBreed(s, motherId, fatherId)` (appelle `breed`, compte `births`, met à jour `mutationChance` via `recordInsect`/`nextMutationChance`, déclenche `mantisGift` au premier scarabée éclos), `doTrain(s, id, stat)`, `rename(s, id, name)` (1–16 caractères), `buryDead(s)` (déplace les morts vers `codex.ancestors`).
  - Les nouveaux nés et les insectes achetés passent par `recordInsect` à leur éclosion ou arrivée.

- [ ] **Step 1: Write the failing test** — `recordInsect` deux fois le même insecte : `novelty` vrai puis faux ; `doBreed` incrémente `births`, consomme une naissance et ajoute exactement un œuf ; la première éclosion de scarabée ajoute un cadeau de mantes ; `rename(s, id, '')` → `Error` ; `buryDead` vide les morts de `insects` et les ajoute aux ancêtres.
- [ ] **Step 2:** → FAIL. **Step 3:** Implémenter. **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Carnet de découvertes et actions du joueur"`

### Task 10: Dessin réaliste des insectes

**Files:**
- Create: `src/render/insectSvg.ts`, `src/render/textures.ts`
- Test: `tests/render/insectSvg.test.ts`

**Interfaces:**
- Consumes: `Family`, `Genome`, `expressed`, `stage`.
- Produces :
  - `insectSvg(family: Family, genome: Genome, opts: { stage: 'oeuf' | 'larve' | 'adulte'; size: number }): string` — SVG autonome, `viewBox="0 0 200 220"`, vue de dessus, tête en haut. Scarabée : pattes articulées (polylignes à 3 segments), antennes, pronotum, élytres avec `radialGradient` (reflet clair en haut à gauche → couleur → presque noir), ligne de suture, cornes selon la version (aucune / courte / longue / triple), échelle selon la taille (petite 0,85, moyenne 1, grande 1,12, géante 1,25), taches ou rayures en surimpression à 35 % d'opacité, `métallique` = reflet plus large et plus clair, `irisé` = second dégradé linéaire décalé en teinte. Mante : tête triangulaire, long prothorax, pattes ravisseuses repliées (larges et épineuses selon le gène), ailes sur l'abdomen (longues, ocellées avec deux yeux), couleur selon le gène. Œuf : ovale crème veiné ; larve : corps segmenté en C de la couleur de base. Palette de référence : celle du style B (brun `#C99A5B → #7A4E24 → #2B170A`, bleu-vert métallique `#B8FFF1 → #2FB3A1 → #145A6B → #071E2A`).
  - Les identifiants internes du SVG (`id` des dégradés) sont préfixés par un hachage du génome pour ne jamais entrer en collision.
  - `ensureInsectTexture(scene: Phaser.Scene, family: Family, genome: Genome, stage, size): Promise<string>` — clé = hachage ; si absente, `scene.load.svg(key, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), { width: size, height: size * 1.1 })`, `scene.load.once(COMPLETE)`, `scene.load.start()` ; renvoie la clé.

- [ ] **Step 1: Write the failing test** (`npm i -D happy-dom`, `environment: "happy-dom"` pour `tests/render`) — le SVG est du XML valide (`new DOMParser()` en environnement `happy-dom` de Vitest, aucun `parsererror`) ; il contient `radialGradient` ; deux génomes qui ne diffèrent que par `cornes` donnent des SVG différents ; `triple` produit 3 chemins de corne (marqués `data-part="corne"`) ; le même génome donne toujours le même SVG ; aucun `id` ne se répète entre deux SVG de génomes différents.
- [ ] **Step 2:** → FAIL. **Step 3:** Implémenter. **Step 4:** → PASS.
- [ ] **Step 5:** Générer une planche de contrôle `npm run sheet` (script Node qui écrit `dist-sheet/index.html` avec 12 génomes variés des deux familles) et la regarder ; corriger tant qu'un insecte n'a pas l'air réaliste ou qu'une mutation ne se voit pas à 120 px.
- [ ] **Step 6: Commit** — `git commit -m "Dessin réaliste des insectes à partir des gènes"`

### Task 11: Habitat (écran principal)

**Files:**
- Create: `src/ui/widgets.ts`, `src/scenes/HabitatScene.ts`
- Modify: `src/main.ts`, `src/scenes/BootScene.ts`
- Test: `tests/e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: tout le cœur, `ensureInsectTexture`.
- Produces : `widgets.ts` : `button(scene, x, y, label, onTap, opts?)` (≥ 44 px de haut), `gauge(scene, x, y, w, value, color)`, `panel(scene, x, y, w, h)`, `topBar(scene, state)` (argent, jour, vitesse ×1/×2/×4, boutons Marché, Arène, Carnet). Navigation : `scene.scene.start('Market' | 'Arena' | 'Codex' | 'Habitat')`, l'état est partagé par `this.registry.get('state') as GameState`.

Comportement :
- `BootScene` : `loadGame(localStorage)` sinon `newGame(Date.now() ^ 0x9e3779b9, Date.now())`, puis `applyOffline` ; si des jours ont passé, un panneau « Pendant ton absence : … » (œufs éclos, croissance) s'affiche dans l'habitat.
- Habitat (fond sombre façon terrarium de bocal) : insectes qui se déplacent lentement, déchets à toucher pour nettoyer, nourriture posée. Un plateau en bas : choisir une nourriture de l'inventaire puis toucher l'habitat pour la poser.
- Toucher un insecte ouvre sa fiche : dessin, nom, espèce, âge, stade, sexe, jauges, stats (ou « ??? » si cachées, avec bouton « Loupe (15) » si la loupe est achetée), gènes visibles ; avec le microscope, les deux versions de chaque gène, la version cachée en italique. Boutons : Nourrir (vitamine), Entraîner (choisir la stat), Renommer, Vendre (prix affiché), Croiser.
- « Croiser » : choisir le partenaire parmi les adultes compatibles ; écran d'aperçu avec les chances par gène (`previewOdds`), bouton « Pondre ». À l'éclosion : petite animation et message, et si `novelty` « Nouveau dans le carnet ! ».
- `tickOnline` toutes les 250 ms, `eatNearbyFood`, `buryDead` avec message ; sauvegarde à chaque action et toutes les 10 s, et sur `visibilitychange`.

- [ ] **Step 1: Write the failing test** — `smoke.spec.ts` (Playwright, viewport 390×844, `npm run preview`) : la page charge, un `canvas` existe, aucune erreur dans la console après 3 s, et après rechargement la sauvegarde `elytra.save.v1` existe dans `localStorage`.
- [ ] **Step 2:** `npx playwright test` → FAIL.
- [ ] **Step 3:** Implémenter les widgets et l'habitat.
- [ ] **Step 4:** `npx playwright test` → PASS ; capture d'écran 390×844 de l'habitat et d'une fiche ouverte, relue à l'œil (texte lisible, rien de coupé).
- [ ] **Step 5: Commit** — `git commit -m "Habitat : soins, fiches, croisement, éclosion"`

### Task 12: Marché, Arène, Course, Combat, Carnet

**Files:**
- Create: `src/scenes/MarketScene.ts`, `ArenaScene.ts`, `RaceScene.ts`, `FightScene.ts`, `CodexScene.ts`
- Modify: `src/main.ts`, `tests/e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: Tasks 6–11.

Comportement :
- Marché : onglet Boutique (`SHOP_ITEMS`, `shopInsects`) et onglet Vendeur (offres du jour avec leur heure de départ ; les mystères s'affichent avec une silhouette et « Statistiques inconnues », les autres avec dessin + stats ; le cadeau de mantes en premier avec « Offert ! »). Achat/vente avec messages d'erreur du cœur affichés tels quels.
- Arène : liste des 3 adversaires de course et 3 de combat de la ligue 1 (stats toujours visibles), choix de l'insecte du joueur (adulte, santé ≥ 30), mise optionnelle.
- Course : vue de dessus, 3 couloirs avec leur terrain affiché (sable −10 %, herbe, pierre +10 %) et choix du couloir avant le départ ; bouton « Sprint » avec sa jauge ; résultat, gain, retour.
- Combat : deux insectes face à face, barres de PV, 4 boutons d'action (talent grisé si indisponible), journal des 3 derniers messages, résultat via `applyFightResult`.
- Carnet : progression `found/total`, par famille la grille des espèces et des versions (silhouette grise si non découverte), puis la galerie des ancêtres.

- [ ] **Step 1: Write the failing test** — étendre `smoke.spec.ts` : depuis l'habitat, toucher « Marché » puis « Arène » puis « Carnet » ne produit aucune erreur console (positions des boutons fixées dans `topBar`, exposées par `data-testid` sur un calque DOM invisible ou par coordonnées constantes exportées de `widgets.ts`).
- [ ] **Step 2:** → FAIL. **Step 3:** Implémenter les cinq écrans. **Step 4:** → PASS ; captures 390×844 de chaque écran relues à l'œil.
- [ ] **Step 5: Commit** — `git commit -m "Marché, arène, course, combat et carnet"`

### Task 13: Mise en ligne et essai sur iPhone

- [ ] **Step 1:** `npx vitest run && npx playwright test && npm run build` → tout passe.
- [ ] **Step 2:** Pousser sur `main` ; vérifier que le workflow « deploy » réussit (`gh api repos/estegaillard74/elytra/actions/runs?per_page=1`) et que `https://estegaillard74.github.io/elytra/` répond 200.
- [ ] **Step 3:** Parcours complet en mode test (`?test=1`) à 390×844 : nourrir, nettoyer, croiser, voir éclore, recevoir les mantes, acheter un mystère et le révéler, gagner une course et un combat, ouvrir le carnet ; fermer, rouvrir 2 minutes plus tard et voir le message d'absence.
- [ ] **Step 4:** Envoyer le lien à Esteban avec la marche à suivre pour l'ajouter à l'écran d'accueil.

---

## Review Focus

- Sauvegarde ancienne ou abîmée dans `localStorage` (JSON tronqué, version différente) : le jeu démarre une nouvelle partie au lieu de planter, sans écraser la sauvegarde illisible (la copier sous `elytra.save.broken`). → test dans Task 5 : `loadGame` sur `'{"version":99}'` renvoie null et `BootScene` crée une partie ; la clé `elytra.save.broken` contient l'ancienne valeur.
- Horloge du téléphone reculée ou absence négative (`nowMs < lastSeenMs`) : aucun jour hors ligne, rien ne casse. → test dans Task 5 : `applyOffline` avec `nowMs = lastSeenMs − 1h` → `days === 0`.
- Le dernier insecte meurt ou est vendu, et plus aucun couple n'est possible : le joueur n'est pas bloqué (la boutique vend toujours des scarabées communs, et si l'argent < 120 et aucun insecte, un couple de départ est offert). → test dans Task 9 : `sell` du dernier insecte avec 0 € → l'état contient un couple offert.
- Safari iPhone en arrière-plan : la sauvegarde doit se faire à `visibilitychange` (iOS ne déclenche pas toujours `beforeunload`), et le retour applique le temps hors ligne. → couvert par Task 11 (sauvegarde sur `visibilitychange`) ; ajouter au test e2e : déclencher `visibilitychange` puis vérifier `localStorage`.
- Toucher deux fois très vite (achat, croisement) : pas de double achat ni de double ponte. → test dans Task 6 et Task 9 : `buy` d'une même offre deux fois → la seconde lève `Error('Déjà vendu')` ; `doBreed` deux fois le même jour avec la même femelle → la seconde refusée par le repos.
