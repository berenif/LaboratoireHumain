# Feuille de route de la simulation MuJoCo

La [fiche d’état](../status.md) distingue les résultats acquis, les limites et les travaux à démarrer. Les [tâches prioritaires](../../TODO.md) proposent les prochaines actions. Pour chaque campagne, fixer les entrées, les cas réservés, les critères et le budget avant de modifier la commande. Conserver les résultats négatifs et le [journal des décisions](../status.md#journal-des-essais).

## Jalons et décisions

| Étape | Point de départ | Décision proposée |
|---|---|---|
| V1 · Observation | [Mesures à 800 Hz](../evidence/mouvement/observateur.md), comparaisons de cycles et contrôles de neutralité de la mesure. | Conserver ces témoins quand l’observateur ou les contacts évoluent. |
| V2 · Rattrapage | [Activé par défaut](mouvement.md#v2--rattrapage-adaptatif), avec trois réussites perdues sur les 574 nouveaux gestes directs. | Tester séparément la marge avant contact et le choix du pied de relais. |
| V3 · Références humaines | [Conversion BVH reproduite](../evidence/p1/cmu.md), huit critères de marche atteints. | Garder le profil expérimental. La [course à vitesse comparable](../evidence/p1/similarite.md) manque encore de sujets et les contacts entre segments augmentent. |
| Marche sur relief | [432 essais, deux témoins à 24 cm](../evidence/p1/terrain.md). Les 68 succès avec arrêt exigent tous une adhérence normale dans cette grille. | Séparer la stabilité avant effort du franchissement et de l’arrêt sur de nouveaux parcours. |
| V4 et V5 | [Correction des bras et intentions](../evidence/p2/README.md) après 12 nouvelles marches de référence réussies. | Garder les options expérimentales pendant l’extension des essais. |

Les étapes V1 à V5 structurent le travail sur le mouvement. Les séries R26 à R30 étudient une autre question, la décision de changer d’appui sous traction. Le [relevage SLOW](architecture.md#deux-chemins-de-relevage) utilise déjà un réseau distinct.

## Coordination humaine et terrain

**Conserver la séparation des sujets.** La [conversion reproductible](../evidence/p1/cmu.md) retrouve les sept doublons, les 389 cycles de développement, les 349 cycles de validation et le profil. Pour la course, viser de nouvelles prises indépendantes avec suspension à la vitesse mesurée du mannequin, environ 0,93 à 1,28 m/s sur les commandes appariées. Conserver la banque initiale et le plafond de consigne de 1,7 m/s.

**Interpréter le guidage.** Le [bilan de qualification](../evidence/p1/qualification.md) sépare marche, course, disque direct, disque assisté, transitions et retour de GetUp. La [chronologie des contacts et saturations](../evidence/p1/similarite.md#quand-les-contacts-et-les-saturations-apparaissent) localise les contacts de l’exemple et montre leur augmentation sur les 27 tractions. Conserver ces témoins si la commande des bras évolue. Les six comparaisons qui demandent des pièces historiques restent ouvertes.

**Distinguer préparation et parcours.** La [grille sur relief](../evidence/p1/terrain.md) comprend 54 échecs avant toute commande. Pour de nouvelles expériences, varier séparément l’appui initial, le coefficient de frottement et le moment du lâcher. Garder les [témoins de collision](../../tests/terrain-walk.test.mjs). Sur pente, mesurer la glisse des mêmes points matériels dans le plan tangent et à l’horizontale.

## Équilibre 360° et relevage

Le [banc de freinage](../reproduction.md#rejouer-les-arrêts) juge séparément la progression, l’arrêt et le retour au calme. Le [bilan des changements](../status.md#contrôle-du-freinage) compare les directions qui posaient problème, les mouvements au contact et la reprise de marche après GetUp.

1. **Ajuster le pas en vol.** La [réception révisée](../status.md#réception-et-arrêt) atteint les objectifs de marche, d’arrêt et de glissement sur les trois séries sans mémoriser un point d’appui. Le [rattrapage expérimental](mouvement.md) tient compte de la charge et du temps de vol restant. Conserver les [paires publiées](../evidence/mouvement/README.md), y compris les dégradations de qualité. Réserver d’autres délais et directions avant une nouvelle modification. Comparer à effort reçu identique et conserver les [critères de réception](../reproduction.md#comparer-le-glissement-sous-charge).
2. **Distinguer réflexion et rotation.** La [rotation commune](../reproduction.md#tourner-le-mannequin-et-la-poussée-ensemble) conserve les instants de décollage sur les huit essais historiques. Les [180 paires P1](../evidence/p1/symetrie.md) comparent la réflexion de la commande seule, la réflexion de l’état complet, l’inversion de la préférence de départ et une translation témoin.
3. **Distinguer commande et pose.** À histoire identique, la [deuxième commande](../evidence/p1/second.md) apporte 24 arrêts supplémentaires sur 64 impulsions. Dans huit gains, la recharge interrompue empêche de compter une seconde pose. Garder les traces des séparations en plus du nombre de pas. La nécessité du pas sous traction reste une question distincte.
4. **Préserver le témoin après GetUp.** Les [160 reprises](../evidence/p1/restart.md) comprennent 16 rechutes sur 16 au premier transfert et 16 réussites sur 16 après 250 ms de calme, toujours au moins quatre secondes après le premier lâcher dans cette dernière condition. Vérifier de nouvelles séquences avant de changer la règle de départ.

Après tout changement, reprendre les quatre séries de marche et vérifier les [critères inchangés](mesures.md#lire-une-marche-en-mode-360). Réserver d’autres angles et instants de coupure avant de régler la commande. Le scénario à départ connu et les dix pas natifs restent des références distinctes.

## Après la validation du rattrapage

- **V4 · Corrections motrices apprises et bornées.** La [première correction](../evidence/p2/README.md#v4--apprentissage-sous-contraintes) concerne six articulations des bras. Conserver le retour au témoin dans les cas de perte d’appui ou de refus du solveur. Avant d’élargir son domaine, réserver de nouveaux efforts et mesurer les dégradations locales de glissement.
- **V5 · Intentions.** Les [premières tractions comparables](../evidence/p2/README.md#v5--intentions-de-la-main) séparent résister et suivre, avec arrêt strict dans les deux cas. Étudier d’autres directions, la décision de relâcher et les conditions où un pas devient nécessaire.

## Portée et diffusion

Mesurer le coût de la boucle entière sur [appareils physiques](../evidence/p2/mobile.md). Distinguer les parcours P2 sur le corps de référence des [mesures de Présence avec le petit compagnon](presence.md#mesure-mobile-simulée). Les [changements de proportions et de masses](../evidence/p2/README.md#effet-de-la-morphologie) entraînent cinq chutes sur cette série. Tester la compatibilité des aides sur chaque nouveau modèle. En parallèle, clarifier les droits de redistribution des poids GetUp et conserver la [provenance des expériences](../evidence/README.md#ce-qui-reste-accessible).

## Traction de la main et nécessité du pas

À course de cible égale, [R30](r30.md) récupère plus souvent que R29 en pas demandé sur la réserve B. Le déplacement de la main change la force du ressort. À force imposée, le maintien suffit sur les vingt historiques de C. La [chronologie à 33 cm](r30.md#chronologie-des-six-chutes-à-33-cm) sépare deux problèmes à vérifier sur de nouveaux efforts. Garder les réserves B et V closes.

1. Repartir du même état à la prise et appliquer les mêmes forces au même point matériel. Comparer maintien, transfert et pas avec un observateur indépendant. Sous traction prolongée, suivre la dérive du porteur avant la pose. Après un lâcher en vol, suivre les nouvelles décharges après réception pour les deux mains.
2. Comparer la pose sur place et la pose avancée après une préparation commune. Refaire ensuite les essais avec le ressort pour mesurer l’effet de l’interaction. Une réduction des saturations avant la réception ne suffit pas à attribuer un gain à la longueur du pas.
3. Confronter les marges prévues aux contacts résolus, en particulier lors des changements de hauteur ou de moment cinétique. Comparer une approximation à charge variable à une dynamique inverse contrainte si l’écart mesuré le justifie. Suivre les temps p95 et p99 de toute la boucle.

Les cartes de récupérabilité doivent réserver une classe aux cas non concluants et une autre aux points non testés. Un échec de toutes les politiques essayées borne les capacités du banc. Il n’établit pas à lui seul l’absence de solution dynamique.
