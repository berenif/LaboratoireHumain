# Lire et croiser les dix CSV

**Les 60 194 lignes ont des unités différentes.** Une seule poussée peut avoir trois politiques de commande, plusieurs poses et plusieurs contacts. Commencer par choisir ce qu’on veut compter. À l’importation, conserver les identifiants en texte, la virgule comme séparateur et le point décimal. Une cellule vide signale une valeur absente ou sans objet. Les booléens sont écrits `true` ou `false`.

## Identifier une ligne

Chaque combinaison de la dernière colonne est unique dans son fichier. Pour compter les commandes physiques, garder un seul `id` par série. Les identifiants d’un même cas permettent de joindre plusieurs fichiers.

| Tableau | Lignes | Observation | Colonnes de la clé |
|---|---:|---|---|
| [physics.csv](physics.csv) | 3 218 | Une entrée du banc physique | `id` |
| [commands.csv](commands.csv) | 70 | Une commande de coordination et une allure | `id, gait` |
| [pairs.csv](pairs.csv) | 2 249 | Une foulée simulée appariée à une référence humaine | `sample, id, gait, foot, index, subject` |
| [example.csv](example.csv) | 769 | Une plage par moteur ou paire de segments | `controller, kind, key, start` |
| [terrain.csv](terrain.csv) | 434 | Un parcours ou un témoin | `id` |
| [symmetry.csv](symmetry.csv) | 720 | Une transformation du couple long | `id, condition` |
| [placements.csv](placements.csv) | 51 815 | Une pose confirmée | `id, condition, rank` |
| [second.csv](second.csv) | 192 | Une impulsion et une politique | `id, condition` |
| [flights.csv](flights.csv) | 567 | Un épisode de séparation, accepté ou refusé | `id, foot, lift` |
| [restart.csv](restart.csv) | 160 | Un couple de directions et un départ après GetUp | `id, condition` |

Les dates entières sont en intervalles à 800 Hz, soit 1,25 ms par intervalle. Les suffixes `S`, `M`, `Mm` et `N` désignent respectivement les secondes, les mètres, les millimètres et les newtons. `speedMS` et `maxDeltaMS` sont en **m/s**. Les pieds numériques sont `7` à droite et `10` à gauche. Dans les comparaisons de coordination, `A` désigne `Balance` et `B`, `GuidedBalance`.

## Commandes et trajectoires

Dans **physics**, les groupes `grid`, `reserve` et `long` couvrent les 2 160 marches. Le groupe `getUp` contient les quatre chutes imposées suivies d’une marche. Pour les 1 054 gestes du disque, `assist` distingue les 678 directs des 376 assistés. Le cap initial est exprimé en degrés pour `yawDeg` et en radians pour `yawRad`. Les directions `degrees`, `from` et `to` sont en degrés.

- `passA` et `passB` appliquent les critères de la série. `stopA` et `stopB` portent sur l’arrêt. Pour GetUp, la première chute fait partie de la consigne. Les champs `recovery` décrivent cette phase. Les compteurs de chute et de relevage de la fin de séquence sont cumulatifs.
- `quietS` donne le délai entre la fin de la poussée et le début du calme final. `calmS`, dans les autres tableaux, donne la **durée** de calme en fin de fenêtre. `driftM` et `postDriftM` mesurent des maxima sous charge. `excursionM` mesure le déplacement maximal du centre de masse après lâcher.
- `sameAB` compare les signatures de trajectoire de A et B. `disabledIdentical` compare le témoin au guidage désactivé. `guidedTicks` compte les intervalles guidés en B. Pour les gestes du disque, `appliedDeltaTicks` vaut `appliedTicksB − appliedTicksA`. La durée d’application peut changer sous assistance, même à consigne identique.

Dans **commands**, chaque commande figure deux fois, en `walk` et `run`. `body` vaut 1 pour le torse, 13 pour la main droite et 16 pour la main gauche. `speedMS` est ici la vitesse demandée. `n` compte les foulées A/B appariées pour ce geste et cette allure. `sufficient` teste la couverture locale. Le calcul du verdict global reprend tous les appariements. Les chutes, saturations, asymétries, glissements et arrêts sont répétés sur les deux lignes. `rejectedA` et `rejectedB` donnent les motifs de refus de l’arrêt.

## Appariements et contacts

Dans **pairs**, sélectionner `sample=primary` pour les 30 commandes du protocole. Les quatre transitions et l’exemple ont leur bilan distinct dans `commands`. La sélection `sample=supplement` contient 161 comparaisons supplémentaires de course. `inPooled=true` retrouve le regroupement exploratoire, avec 350 comparaisons mais seulement 189 foulées A/B. Ce champ reste vide pour la marche.

Pour retrouver les **11 sujets, 69 cycles humains et 340 foulées A/B de marche**, filtrer les 1 899 lignes `primary` et `walk`. Compter séparément les valeurs distinctes de `subject`, les triplets `record, foot, start` et les triplets `id, foot, index`. Une prise humaine peut servir à plusieurs commandes. Une foulée peut convenir à plusieurs sujets.

`startA` et `startB` sont des temps en secondes depuis le début du geste, `start` la date dans la prise humaine après retrait de la trame d’étalonnage. `speedA` et `speedB` sont les vitesses observées, `speedMS` celle de la référence humaine et `maxDeltaMS` le plus grand des deux écarts absolus. Pour retrouver l’erreur angulaire d’une allure, prendre la racine de la moyenne des carrés de `rmseRadA`, puis de `rmseRadB`. Une moyenne des erreurs par commande donnerait des poids différents.

Dans **example**, `start` et `end` sont des dates entières depuis le début de l’enregistrement, préparation de 1 600 intervalles comprise. `fromS` et `toS` sont en secondes depuis la prise. La fin est exclue. Pour le guidage, former l’union des intervalles `contacts` puis celle des `saturation`. Leur intersection contient 1 480 intervalles. Additionner les durées des moteurs compterait plusieurs fois les saturations simultanées.

## Reliefs et miroir

Dans **terrain**, écarter `boundary=true` pour retrouver les 432 parcours. `value` est en degrés pour la pente et en centimètres pour les autres réglages. Le début prévu de l’effort fixe l’intervalle zéro. Les 54 lignes `setup=true` ont une chute à une date négative. Elles restent dans le dénominateur de la grille. Les 378 départs peuvent cumuler choc, sortie et chute.

L’intersection `target=true` et `stopped=true` contient 68 essais, dont 65 avec `clean=true`. Pour la pente, limiter la comparaison aux départs sur `kind=slope`. Pour chaque pied, additionner les colonnes `SlopeTangentMm` et `SlopeHorizontalMm` séparément, puis comparer les deux sommes sur les mêmes contacts. Les colonnes `PeakMm` donnent des pics par fenêtre et ne s’additionnent pas.

Dans **symmetry**, `opposite` inverse l’effort, `mirror` reflète aussi l’état initial et `mirrorTie` inverse en plus la préférence de départ à égalité. `translated` déplace le mannequin en conservant l’effort. `firstMatches` demande le pied opposé dans les trois premières comparaisons et le même pied dans la dernière. `firstTouch` et `maxTouch` sont des écarts absolus en intervalles. `peakTick` date le début de la fenêtre de glisse maximale de 400 intervalles. Les dates partent du début de la poussée.

Dans **placements**, comparer `original` à une seule autre condition à la fois en joignant `id, rank`. Le rang commence à 1. Conserver les rangs sans partenaire. `lift` marque le début de la séparation, `touch` le premier toucher et `loaded` la fin des 40 intervalles de recharge au-dessus de 30 N. `advanceM` projette le déplacement sur l’axe de poussée. `travelM` est la distance horizontale entre les deux positions.

## Second pas et reprise

Dans **second**, rapprocher `hold`, `only` et `unmodified` par `id` sur 64 impulsions. `gate` date la première réception confirmée, `prefix` vérifie la trajectoire commune jusqu’à cet instant. `launch` date la commande suivante. `placed` compte les poses confirmées, y compris la première. Un pied peut être déjà en l’air à `gate`. Les temps sont comptés depuis le début de l’impulsion.

Après `gate`, `travelMm` et `slipMm` cumulent respectivement le trajet des origines chargées et la glisse au contact des deux pieds. Les colonnes `upright` limitent ces cumuls à la période précédant la première chute ou un autre appui. `absErrorNs` intègre l’erreur absolue des normales en N·s. `meanErrorN` et `peakErrorN` utilisent les intervalles résolus. `stop` applique les seuils de dérive maximale et de calme.

Dans **flights**, chaque ligne reprend la condition `only`. `high` et `reload` donnent les plus longues séries continues atteignant les seuils de garde et de recharge. `reloaded` date la fin de la recharge. `missed` conserve tous les refus, séparés par `+`. `gain` qualifie l’impulsion entière. Pour retrouver les huit gains sans deuxième pose confirmée, filtrer `gain=true` et `placements=1` puis dédoublonner `id`.

Dans **restart**, le début de la poussée provoquant la chute fixe l’intervalle zéro. `handoffTick` date le relais de GetUp, `shareTick` le premier changement de cinq points de charge et `transferTick` le transfert commandé dans la séquence de référence. `startTick` date la poussée de reprise et `afterHandoff` son délai depuis le relais. `extra` distingue les quatre horaires complémentaires des six initiaux. `falls` inclut la chute imposée. `repeated` compte les nouvelles chutes après le départ choisi. `attempts` compte toutes les tentatives GetUp, y compris celles avortées ou encore en cours. `strict` exige la marche et l’arrêt.
