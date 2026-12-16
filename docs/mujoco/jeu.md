# Quand lâcher ?

[Ouvrir le jeu dans l’atelier](https://berenif.github.io/LaboratoireHumain/) · [Voir les commandes](atelier.md) · [Comparer aux expériences de laboratoire](r29.md)

Ce guide décrit le **Défi** avec R29. Pour comparer R29 et R30, essayer les [deux lâchers précoces](atelier.md#comparer-deux-lâchers-précoces).

## Jouer

Ouvrir **Scénarios** puis **Défi · Quand lâcher ?**, ou appuyer sur D. Choisir une distance et une main. Le mannequin descend sur le sol et le ressort se tend après deux secondes. Pendant la traction, regarder la charge des pieds sous la scène. Un pied se soulève, puis se repose. **Appuyer sur Lâcher ou sur D** quand son poids revient. Le but est de lâcher au plus tôt après la réception et de finir debout, au calme. Relâcher avant le retour de charge peut entraîner une chute retardée.

**Ralenti** montre les poses à partir de 0,75 s avant le lâcher à la moitié de la vitesse normale. **Direct** restaure la vitesse antérieure et la dernière pose calculée. **Rejouer** réinitialise explicitement le monde avec la même main et le même profil. **Quitter** conserve la prise consultable dans Analyse. Une manche interrompue ne donne aucun résultat. La réinitialisation standard R reste accessible. Passer par **Défi** pour changer de profil ou de côté.

## Comment naît le mouvement

Seule la cible de la traction est programmée. Elle avance selon une rampe quintique, puis reste en place jusqu’à la décision du joueur. Les mêmes articulations, contacts, actionneurs et limites que dans l’atelier déterminent le déplacement observé. R29 en mode pas demandé prépare le transfert. La vitesse du pied, sa trajectoire, la distribution de charge et l’issue dépendent de la simulation. Les trois secondes après le lâcher sont intégrées, même si le premier instant paraît stable.

| Déplacement de cible | Durée de montée | Réception confirmée à partir du début de la manche |
|---|---:|---:|
| 15 cm | 1,4 s | 5,24125 s |
| 27 cm | 1 s | 4,87125 s |
| 33 cm | 0,5 s | 4,66125 s |

Ces exemples proviennent des deux mains avec lâcher à 5,8 s dans les [tests déterministes](../../tests/challenge.test.mjs). Le délai part de la confirmation de réception. Un lâcher précoce peut changer l’instant de retour du pied. La préparation de deux secondes et les durées de montée sont propres au divertissement. Les scénarios R26 et R29 conservent leurs dix secondes de préparation.

## Règles à 800 Hz

Le [juge de jeu](../../web/mujoco/challenge.js) lit les intervalles en nombres entiers, à partir de la prise, quel que soit le nombre d’images affichées.

1. Un pied doit présenter une garde positive et moins de 1 N pendant 40 intervalles consécutifs sur l’autre pied chargé à au moins 30 N. On mesure le déplacement horizontal de l’origine du pied pendant cette séparation. Le minimum de jeu est de 30 mm.
2. La réception est confirmée après 40 intervalles consécutifs avec au moins 30 N sous chaque pied. Le repère de partage demande en plus au moins un quart de la charge sous chacun pendant 40 intervalles. Ce repère donne un indice. Le mannequin peut encore chuter.
3. Le lâcher doit suivre la réception. Sans intervention dans les 4,5 s de traction, le ressort se libère automatiquement et le délai est dépassé. La manche dure au plus 9,5 s simulées.
4. Une chute ou un appui sur une autre partie du corps fait perdre la manche. Les 320 derniers intervalles doivent montrer au moins 30 N par pied, moins de 12° d’inclinaison du tronc et une vitesse du centre de masse inférieure à 0,12 m/s. Le résultat dépend de la trajectoire entière jusqu’à la fin.
5. Le record est le plus petit délai simulé gagnant après réception, pour une main et une distance. La pause et le changement de vitesse permettent de s’entraîner sans record. Un seul onglet conserve les records en mémoire jusqu’au rechargement.

Cette règle ludique est indépendante des verdicts des campagnes R26 et R29. Les différences de latence, de souris ou d’écran influent sur le moment où le navigateur reçoit l’action. La valeur n’est pas une mesure du temps de réaction humain.

## Revue et limites

La première revue indépendante du déploiement 106d5ab a relevé l’attente, le démarrage sans prise de charge et l’absence de décision du joueur. Le cahier des charges a proposé le geste de lâcher. La contre-revue a montré qu’à 33 cm et à 3 s de traction les deux pieds touchent déjà le sol mais qu’une chute reste possible. L’itération suivante a séparé les signaux de réception, de partage et de calme. Une seconde passe dans Chromium a corrigé le décompte, l’intention du contrôleur et les boutons sur petit écran.

L’exploration de 49 paires de tractions gauche et droite a servi à choisir les trois profils. Ses critères exploratoires diffèrent du score simplifié présenté ici. Une extension motrice des bras après abandon du contrôleur a été écartée. Sur les deux chutes testées, les mains arrivaient après la cuisse et certaines variations augmentaient les pics de contact. Aucun mouvement de protection artificiel n’a été ajouté.

Pour situer la démarche, une [étude des réponses à deux perturbations différentes](https://pubmed.ncbi.nlm.nih.gov/32927127/) rappelle l’importance de la forme de la sollicitation. [DeepMimic](https://xbpeng.github.io/projects/DeepMimic/) associe des exemples de mouvement à des objectifs physiques. Le défi conserve ici le seul contrôle R29. Il n’emploie aucun mouvement humain capturé et ne démontre ni fidélité humaine ni valeur clinique. Le modèle a 16 corps, sans cou articulé indépendant ni doigts. Les limites du pas unique, de la symétrie et du lâcher en vol restent visibles.

## Reproduire

Après [installation de Chromium](../reproduction.md), lancer `npm run test:game`. Les [tests du navigateur](../../scripts/verify-game.mjs) reprennent séparément, depuis zéro, l’intervalle exact du lâcher de chaque manche dans MuJoCo. Ils contrôlent les positions, les vitesses et les instants de levée, de réception et de partage. La variable d’environnement SITE peut désigner la publication GitHub Pages pour contrôler la version en ligne avec le même script.
