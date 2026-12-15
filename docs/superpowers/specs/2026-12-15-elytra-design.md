# Document de conception : jeu d'élevage et d'évolution d'insectes

Nom provisoire : **Élytra** (à confirmer par Esteban).
Date : 15 décembre 2026. Rédigé à partir du brainstorming avec Esteban et de la recherche sur le jeu Flash « Evolution » (FreeWorldGroup, 2007).

## 1. Intention

Esteban a adoré le jeu Flash « Evolution » : élever des scarabées, les nourrir, les croiser pour obtenir un scarabée ultime, les faire courir et combattre. Ce jeu n'est plus jouable, et il était court, très dépendant du hasard et limité à un seul type d'insecte.

On fait un jeu **original** du même genre, jouable dans le navigateur et surtout sur iPhone, qui soit **plus poussé, avec beaucoup plus d'insectes, plus de choix, et qui dure beaucoup plus longtemps** (ses mots).

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Une boucle élever → croiser → découvrir → entraîner → compétition qui reste intéressante pendant des mois.
- Plusieurs familles d'insectes, chacune avec ses talents.
- Une génétique qui récompense la réflexion, pas seulement la chance.
- Jouable confortablement au doigt sur iPhone, par petites sessions.
- Style visuel réaliste.

**Non-objectifs (pour l'instant)**
- Multijoueur en ligne, comptes, classement mondial.
- Achats intégrés, publicité.
- Application sur l'App Store (le jeu est un site web, ajoutable à l'écran d'accueil).

**Anti-objectifs (ce qui serait un échec même si ça marche)**
- Copier l'original : pas de nom « Evolution », pas ses dessins, pas sa pyramide de 5 scarabées avec ses pourcentages, pas sa musique.
- Un jeu qui punit l'absence : aucun insecte ne meurt pendant que le jeu est fermé.
- Un hasard frustrant comme dans l'original (« il me faudrait des années »), sans moyen de progresser par la réflexion.
- Des statistiques cachées partout, sans aucun moyen de les découvrir.
- Du contenu inadapté aux jeunes joueurs (l'original avait une « drogue » de croissance : on la remplace).

## 3. Contraintes

- Navigateur, iPhone d'abord (Safari, écran vertical), doit aussi marcher sur ordinateur.
- Gratuit à héberger, accessible par un simple lien.
- Esteban n'est pas développeur : il juge sur ce qu'il voit et joue.
- Sauvegarde sur l'appareil.

## 4. Approches envisagées

### Technique
| Approche | Avantages | Inconvénients |
|---|---|---|
| **Phaser 4 + TypeScript, mis en ligne sur GitHub Pages** (retenu) | Moteur de jeu 2D fait pour le navigateur, très bien supporté sur iPhone, animations et scènes faciles, hébergement gratuit | Demande un peu de structure |
| Page web simple sans moteur | Très léger | Animations de course et de combat plus pénibles à faire |
| Godot exporté pour le web | Éditeur puissant | Lourd à charger sur iPhone, pas idéal pour un prototype via un lien |

Choix fait par Claude (Esteban s'intéresse au résultat, pas à l'outil).

### Graphismes
| Approche | Avantages | Inconvénients |
|---|---|---|
| **Insectes assemblés à partir de leurs gènes** (retenu) : chaque partie (corps, carapace, reflets, cornes, pattes, ailes, antennes) est dessinée en couches vectorielles réalistes et choisie ou colorée selon les gènes | Des milliers de variantes, chaque mutation se voit, cohérent avec la génétique | Demande un soin particulier pour rester réaliste |
| Une image fixe par espèce | Joli et simple | Impossible d'avoir des milliers de variantes, les mutations ne se voient pas |

Le style réaliste a été choisi par Esteban sur la planche de styles (style B).

## 5. La boucle de jeu

1. **S'occuper** de ses insectes (nourrir, enrichir leur habitat, soigner, nettoyer).
2. **Croiser** deux adultes compatibles de la même famille → œufs → larves → adultes.
3. **Découvrir** : chaque nouveau caractère ou nouvelle espèce s'inscrit dans le carnet.
4. **Entraîner** et **choisir** les meilleurs.
5. **Concourir** en course et en combat pour gagner de l'argent, des trophées et monter de ligue.
6. **Débloquer** de nouveaux lieux, de nouvelles familles, de nouveaux outils.

## 6. Les familles d'insectes

Plusieurs familles, chacune avec un talent dominant. Les croisements ne se font qu'à l'intérieur d'une famille.

| Famille | Talent | Particularité |
|---|---|---|
| Scarabées | Polyvalents, très bons au combat, cornes | Famille de départ |
| Mantes | Combat (attaques rapides, contre-attaques) | 2e famille du prototype |
| Papillons | Course volante | Ailes aux motifs très variés |
| Fourmis | Épreuves d'équipe | Se gèrent en colonie |
| Guêpes, criquets, phasmes… | À définir | Familles ajoutées plus tard |

**Premier prototype : scarabées et mantes.**

Chaque famille contient plusieurs **espèces** (par exemple, chez les scarabées : scarabée commun, cétoine, lucane, scarabée rhinocéros, et des espèces rares obtenues par croisement). Les espèces et leurs noms sont originaux.

## 7. La génétique (par étapes)

Chaque insecte porte des **gènes**. Deux types :

- **Caractères visibles** (couleur de base, motif, reflets métalliques, forme et taille des cornes ou des pattes ravisseuses, forme de la carapace, taille). Chaque caractère a deux versions du gène, une venant de chaque parent ; certaines versions sont **dominantes**, d'autres **récessives** (cachées tant qu'elles ne sont pas en double).
- **Statistiques** : force, vitesse, endurance, agilité. Héritées comme une moyenne des parents avec un peu de variation, puis améliorées par l'entraînement (l'entraînement ne se transmet pas).

**Mutations** : à chaque naissance, faible chance qu'un gène change pour une version nouvelle (couleur rare, corne inédite…). Certaines mutations ne s'obtiennent que dans certains lieux ou avec certains objets.

**Étape 1, au début** : le joueur voit seulement l'apparence et les statistiques. Avant un croisement, un aperçu indique ce qui est **possible** (par exemple « 50 % de chances d'avoir des reflets »).
**Étape 2, le microscope** (débloqué en progressant) : révèle les gènes cachés de chaque insecte. On peut alors planifier des lignées pour faire ressortir des caractères récessifs rares.
**Plus tard** : d'autres outils de labo (couveuse qui augmente les chances de mutation, etc.).

**Contre la frustration** : chaque croisement donne un seul œuf, pour que chaque naissance compte ; la femelle se repose peu entre deux pontes pour garder un bon rythme ; le bébé peut être meilleur ou moins bon que ses parents, mais jamais catastrophique ; la chance de mutation augmente un peu après plusieurs naissances sans nouveauté.

## 8. Soins et besoins

- Trois jauges : **faim**, **bien-être**, **santé**.
- La nourriture dépend de la famille (fruits et sève pour les scarabées, petites proies vivantes pour les mantes…). Certaines nourritures donnent du bien-être ou soignent.
- L'habitat se décore d'objets qui donnent du bien-être (branches, écorces, cachettes). Ils ne sont pas « obligatoires ».
- Les déchets se nettoient d'un geste.
- Pas de « drogue » : les vitamines accélèrent un peu la croissance, sans danger.
- Un insecte vieillit et finit par mourir de vieillesse ; on peut le garder en souvenir dans le carnet (galerie des ancêtres). Une négligence prolongée **pendant qu'on joue** peut le rendre malade puis le tuer.

## 9. Le temps

- Le temps avance en jeu (bouton pour accélérer).
- **Jeu fermé, le temps continue pour les choses agréables** : croissance, éclosion des œufs, récolte de nourriture (par exemple un arbre à fruits qui produit). Pendant l'absence, les jauges ne descendent pas sous un seuil sans danger : **personne ne meurt**.
- Le gain hors ligne est plafonné (par exemple 12 heures) pour garder l'intérêt de revenir.

## 10. Courses et combats (interactifs)

- **Course** : les insectes partent automatiquement selon leurs statistiques ; le joueur a une jauge de sprint à déclencher au bon moment et peut choisir un couloir. Les papillons auront des courses volantes.
- **Combat** : au tour par tour rapide. À chaque tour, le joueur choisit une action (attaquer, esquiver, se défendre, talent spécial de la famille ou de l'espèce). Les statistiques et les caractères (cornes longues, pattes ravisseuses) changent les actions possibles.
- On voit toujours les statistiques de l'adversaire avant de s'engager.
- **Paris** possibles en plus, pour gagner de l'argent.
- Défaite : l'insecte est fatigué ou légèrement blessé, jamais tué.

## 11. Économie

- Une monnaie. Une loupe, achetée tôt, révèle les statistiques d'un insecte mystère ou sauvage contre un peu d'argent ; sinon on les découvre en l'observant quelques jours. Les insectes sauvages capturés arrivent eux aussi avec des statistiques inconnues.
- **Boutique** : nourriture, objets d'habitat, outils, et quelques insectes aux statistiques toujours visibles, à prix normal.
- **Vendeurs de passage** : insectes parfois rares, présents un temps limité, certains montrent tout, d'autres vendent des insectes « mystère », moins chers, aux statistiques cachées : un pari, et parfois un insecte exceptionnel s'y cache.
- **Vente** de ses insectes : le prix dépend de la rareté, des statistiques et des trophées.
- Gains : courses, combats, paris, ventes, défis du carnet.

## 12. Univers et progression

- Un **jardin qui s'agrandit** : on commence avec un bocal, puis on débloque une serre, une forêt, un désert, une jungle, une grotte…
- Chaque lieu a ses **insectes sauvages** à capturer (nouveau sang pour les croisements) et ses **ligues** de course et de combat, de plus en plus dures, avec un champion à battre.
- Le **carnet de découvertes** recense toutes les espèces, couleurs, motifs et mutations trouvés.
- **Objectif principal** : battre le champion de chaque lieu et créer l'insecte légendaire de chaque famille.
- **Mode sans fin** ensuite : records, défis du jour, mutations ultra-rares, carnet à compléter à 100 %.

## 13. Style visuel

- Réaliste, inspiré du style B de la planche de styles (https://claude.ai/artifact/S5bKvZGxFA2yGtcPjK8U7B) : vraies proportions, carapaces brillantes, pattes articulées, fond sombre et naturel.
- Les insectes sont vus de dessus dans l'habitat, de profil ou de dessus pendant les courses et combats (au choix du constructeur).
- *Choix de Claude* : les insectes sont dessinés par le code, en couches vectorielles (dégradés pour les reflets, pattes articulées), au niveau de détail de la planche de styles. Pas d'images toutes faites dans le prototype ; si le rendu ne suffit pas, on pourra ensuite passer à des morceaux dessinés à la main et teintés par les gènes.
- Grandes zones tactiles (44 px au moins), lisible sur iPhone en vertical.
- Musique et sons originaux ou libres de droits.

## 14. Technique

- Phaser 4 + TypeScript, outil de construction Vite.
- Hébergé sur GitHub Pages, dans un dépôt du compte GitHub d'Esteban (estegaillard74), créé par Claude avec son accord ; installable sur l'écran d'accueil de l'iPhone.
- Sauvegarde automatique sur l'appareil.
- Code organisé pour que la génétique, l'économie et les règles soient testables à part, sans affichage.

## 15. Premier prototype jouable (périmètre)

But : qu'Esteban puisse jouer sur son iPhone via un lien et juger si la boucle est amusante.

*Choix de Claude sur le rythme* : réglé pour qu'une première séance de 20 à 30 minutes montre déjà une naissance, une mutation probable, une course et un combat ; puis le jeu se joue par petites séances sur plusieurs jours (croissances plus longues pour les espèces rares, gain hors ligne plafonné à 12 h). Un réglage « vitesse de test » caché permet d'accélérer tout le temps du jeu pendant les essais.

*Choix de Claude pour les mantes* : un couple de mantes est offert (par un vendeur de passage) après la première éclosion de scarabées, donc dès la première séance.

Contient :
- Le bocal de départ avec 2 scarabées (un mâle, une femelle) et un peu d'argent.
- Soins : faim, bien-être, santé, nourriture, nettoyage.
- Croisement avec aperçu des possibilités, un œuf par croisement, croissance.
- Génétique étape 1 (caractères visibles + statistiques + mutations) pour scarabées et mantes ; microscope débloquable.
- Insectes dessinés à partir de leurs gènes, style réaliste.
- Une boutique, un vendeur de passage (avec des insectes mystère), la loupe, la vente.
- Une course et un combat interactifs contre des adversaires de la première ligue.
- Le carnet de découvertes (première version).
- Temps hors ligne selon la règle du §9.
- Sauvegarde automatique.

Ne contient pas encore : les autres lieux, les autres familles, le mode sans fin, la musique.

## 16. Laissé au constructeur

- Les valeurs exactes (prix, durées, chances, statistiques).
- La liste précise des gènes et de leurs versions.
- Les noms des espèces.
- La mise en page des écrans, en respectant les règles iPhone ci-dessus.

## 17. Questions ouvertes

- Le nom du jeu (« Élytra » est provisoire).
