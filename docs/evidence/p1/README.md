# Validation P1 du Laboratoire Humain

[Rapport interactif](https://berenif.github.io/LaboratoireHumain/p1.html) · [État du projet](../../status.md) · [Critères de qualification](qualification.md) · [Reproduction](reproduction.md) · [Résultats JSON](results.json) · [Empreintes SHA-256](hashes.json)

**Le guidage satisfait les huit critères de marche. La couverture de course reste insuffisante.** Les 30 commandes du protocole réduisent l’erreur angulaire de marche de 17,63° à 14,29°. Les contacts entre segments augmentent sur les 27 tractions. Le profil garde son statut expérimental. Cette campagne ne modifie ni les réglages ni le code du simulateur de `cbb0c30`.

## Les sept études

| Question | Ce que les mesures établissent |
|---|---|
| [1. Refaire la conversion CMU](cmu.md) | 194 candidats, sept doublons, 389 cycles de développement et 349 de validation. Les banques compressées et le profil retrouvent les empreintes publiées. |
| [2. Comparer les allures à vitesse égale](similarite.md) | À ±0,15 m/s des deux simulations, la marche couvre 11 sujets, 69 cycles humains et 340 foulées appariées. En course, un sujet initial et un sujet supplémentaire sont compatibles. Le seuil est de trois. |
| [3. Franchir puis s’arrêter](terrain.md) | 68 des 432 essais atteignent la cible et s’arrêtent, dont 65 sans incident. Tous ces arrêts avec cible exigent l’adhérence normale dans la grille. Les deux témoins à 24 cm rencontrent la haie. |
| [4. Inverser le geste et la pose](symetrie.md) | Refléter la pose et les charges laisse sept départs du même pied. Inverser aussi la préférence de départ dans le banc donne 180 premiers pieds opposés et les mêmes dates pour les 10 358 poses appariées. |
| [5. Autoriser une deuxième commande](second.md) | Sur 64 premières réceptions communes, les arrêts stricts passent de 35 à 59, les chutes de 23 à 4. Dans huit gains, le second mouvement échoue au critère de recharge. |
| [6. Avancer le départ après GetUp](restart.md) | 16 rechutes sur 16 au premier transfert mesuré. Les 16 séquences passent avec 250 ms de calme et au moins quatre secondes après le lâcher initial. Ce délai reste à éprouver sur d’autres gestes. |
| [7. Chercher les originaux](archives.md) | L’audit de 530 révisions retrouve 30 chemins correspondant à 21 contenus distincts. Aucune des trois pièces de traction d’octobre n’est authentifiée. |

Ces résultats proviennent de **nouvelles exécutions**. Le [plan](plan.md) précède les mesures. Les [analyses complémentaires](supplements.md), décidées après des premières observations, gardent leurs propres témoins. Chacun des deux contrôleurs passe les 133 tests d’équilibre, les 2 160 marches et arrêts fixes et les 376 gestes assistés. Sur les 678 gestes directs, les 89 chutes et les six autres échecs d’arrêt sont communs aux deux contrôleurs. La [qualification](qualification.md) explique pourquoi ces contrôles physiques ne permettent pas de conclure à une fidélité générale du mouvement.

La [répétition complète](reproduction.md#résultat-de-la-répétition-technique) sous Node 22.13.0 retrouve les 4 011 lignes des neuf journaux de Node 24.22.3, les verdicts des tests et les dix CSV, sans ajouter d’essai indépendant.

## Vérifier et explorer

Depuis la racine du dépôt, avec Node 22.13.0 ou 24.22.3 et les dépendances installées par `npm ci`.

```sh
npm run test:p1
npm run verify:p1
npm run reports:p1
npm run replay:p1 -- boundary/0
```

Ouvrir `outputs/p1.html` directement. Le rapport fonctionne hors ligne. Il permet de choisir une allure ou un sujet CMU, de dater une saturation, de filtrer les paires en miroir et de comparer chaque départ après chute. Le [guide de reproduction](reproduction.md) décrit le recalcul des neuf journaux, les contrôles d’intégrité et la [répétition technique](repetition.json). Un même essai rejoué ne gonfle aucun effectif.

## Dix tableaux à consulter ou à télécharger

Le [guide des colonnes et des jointures](tableaux.md) indique les clés de ligne, les unités et les origines temporelles. Il explique notamment comment retrouver les effectifs de marche, les contacts simultanés et les gains sans deuxième pose confirmée.

| Fichier | Unité d’une ligne |
|---|---|
| [physics.csv](physics.csv) | Une entrée des 2 160 marches, 1 054 gestes du disque ou quatre relevages. Les colonnes A, B et guidage désactivé portent sur la même entrée. Pour le disque, les temps de poussée demandés et appliqués figurent en intervalles à 800 Hz. |
| [commands.csv](commands.csv) | Une des 35 commandes de coordination et une allure. Les mesures physiques sont communes aux deux allures. |
| [pairs.csv](pairs.csv) | Une foulée A/B comparée à un cycle humain. Filtrer `sample` pour distinguer groupe initial et complément. |
| [example.csv](example.csv) | Une plage de contact ou de saturation de l’exemple. Les plages peuvent se chevaucher. |
| [terrain.csv](terrain.csv) | Un parcours de la grille ou un témoin à 24 cm, y compris les échecs de préparation. |
| [symmetry.csv](symmetry.csv) | Un couple long et une transformation comparée à l’original. |
| [placements.csv](placements.csv) | Une pose dans une des cinq conditions, datée à 800 Hz. |
| [second.csv](second.csv) | Une impulsion et une politique de commande après première réception. |
| [flights.csv](flights.csv) | Une séparation du pied, avec les raisons éventuelles du refus de pose. |
| [restart.csv](restart.csv) | Un couple de directions et un instant de départ. |

Les [documents historiques](../README.md) et les [crédits des données](../../../ASSET_CREDITS.md) gardent leur portée propre. Les conclusions valent pour ce mannequin, ces surfaces et ces commandes.
