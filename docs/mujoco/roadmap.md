# Feuille de route de la simulation MuJoCo

La [fiche d’état du 20 décembre 2026](../status.md) distingue les résultats acquis, les limites et les travaux à démarrer. Les [tâches prioritaires](../../TODO.md) proposent les prochaines actions. Pour chaque campagne, fixer les entrées, les cas réservés, les critères et le budget avant de modifier la commande. Conserver les résultats négatifs et le [journal des décisions](../status.md#journal-des-essais).

## Jalons et décisions

| Étape | Point de départ | Décision proposée |
|---|---|---|
| V1 · Observation | [Mesures à 800 Hz](../evidence/mouvement/observateur.md), comparaisons de cycles et contrôles de neutralité de la mesure. | Conserver ces témoins quand l’observateur ou les contacts évoluent. |
| V2 · Rattrapage | [Activé par défaut](mouvement.md#v2--rattrapage-adaptatif), avec trois réussites perdues sur les 574 nouveaux gestes directs. | Tester séparément la marge avant contact et le choix du pied de relais. |
| V3 · Références humaines | [Profil CMU et relecture A/B](coordination.md) disponibles, couverture humaine incomplète. | Achever la reproduction des données et la qualification par allure avant de conclure à un gain de fidélité. |
| Marche sur relief | Pentes, escaliers, haies, poutre, dalles et adhérence réglable. | Étendre les parcours mesurés et définir les critères adaptés au terrain. |
| V4 et V5 | Pistes de recherche pour la locomotion et les intentions. | Définir les expériences après validation du contrôleur de référence sur de nouvelles entrées. |

Les étapes V1 à V5 structurent le travail sur le mouvement. Les séries R26 à R30 étudient une autre question, la décision de changer d’appui sous traction. Le [relevage SLOW](architecture.md#deux-chemins-de-relevage) utilise déjà un réseau distinct.

## Coordination humaine et terrain

**Reproduire les données CMU.** Les [crédits](../../ASSET_CREDITS.md), le [manifeste](../evidence/coordination/cmu-manifest.json), le profil de développement et la banque de validation sont présents. Documenter et rendre exécutables la suppression des doublons, la séparation des sujets, la transformation des axes BVH, les écrêtages et la construction des cycles. Comparer les résultats aux empreintes publiées.

**Vérifier le guidage.** Suivre le [protocole principal](../evidence/coordination/protocol.json) et le [complément pour le disque](../evidence/coordination/steering-protocol.json). Garder séparés marche, course, disque direct, disque assisté, transitions et retour de GetUp. Pour chaque allure suffisamment couverte, vérifier le rapport des erreurs angulaires B/A ≤ 0,90, les écarts de coordination, les à-coups, la durée, la symétrie et le glissement. L’[exemple A/B](coordination.md#exemple-mesuré-le-20-décembre-2026) montre pourquoi un meilleur angle moyen ne suffit pas.

**Étendre les parcours.** Conserver les [essais de franchissement](../../tests/terrain-walk.test.mjs), y compris le choc à 24 cm. Réserver d’autres hauteurs, directions, adhérences et instants de lâcher. Pour la poutre et les dalles, mesurer le maintien sur la surface utile, la garde et la reprise d’appui. Comparer la glisse horizontale à sa composante tangentielle sur une pente avant de transposer les seuils du sol plat. L’influence CMU reste nulle sur terrain modifié.

## Équilibre 360° et relevage

Le [banc de freinage](../reproduction.md#rejouer-les-arrêts) juge séparément la progression, l’arrêt et le retour au calme. Le [bilan des changements](../status.md#contrôle-du-freinage) compare les directions qui posaient problème, les mouvements au contact et la reprise de marche après GetUp.

1. **Ajuster le pas en vol.** La [réception révisée](../status.md#réception-et-arrêt) atteint les objectifs de marche, d’arrêt et de glissement sur les trois séries sans mémoriser un point d’appui. Le [rattrapage expérimental](mouvement.md) tient compte de la charge et du temps de vol restant. Conserver les [paires publiées](../evidence/mouvement/README.md), y compris les dégradations de qualité. Réserver d’autres délais et directions avant une nouvelle modification. Comparer à effort reçu identique et conserver les [critères de réception](../reproduction.md#comparer-le-glissement-sous-charge).
2. **Vérifier la symétrie des pas.** À l’étape `2942724`, la [rotation commune](../reproduction.md#tourner-le-mannequin-et-la-poussée-ensemble) conserve les instants de décollage sur les huit essais. À 1° et 359°, le premier pied est pourtant le même. Comparer une réflexion gauche-droite complète et une translation de la scène, puis mesurer l’effet du choix du premier pied sur les sollicitations presque axiales.
3. **Mesurer l’apport du second pas.** Les [deux annulations de R29](../experiments/r29-I.md) montrent qu’une marge instantanée peut disparaître dès la première commande. Sur le contrôleur 360°, comparer, à partir de la même première réception, arrêt et second pas. Mesurer l’écart entre normale demandée et normale résolue, les collisions, la dérive cumulée et le calme final.
4. **Éprouver le relais après GetUp.** Les [16 reprises](../reproduction.md#repartir-et-prolonger-une-marche) attendent le retour au calme. Avancer progressivement la perturbation suivante jusqu’au premier transfert après le relevage, sans réinitialiser. Distinguer une tentative de relevage avortée, une rechute après retour du contrôle et un arrêt refusé.

Après tout changement, reprendre les quatre séries de marche et vérifier les [critères inchangés](mesures.md#lire-une-marche-en-mode-360). Réserver d’autres angles et instants de coupure avant de régler la commande. Le scénario à départ connu et les dix pas natifs restent des références distinctes.

## Après la validation du rattrapage

- **V4 · Corrections motrices apprises et bornées.** Une fois les mesures reproductibles et le contrôle adaptatif validé sur une nouvelle réserve, définir les bornes, le retour au témoin et la comparaison à force égale avec la commande figée. Aucun entraînement de locomotion n’a été lancé pour V1 ou V2.
- **V5 · Intentions.** Séparer les intentions de résister, suivre, relâcher, récupérer, atteindre et s’accroupir des mécanismes de maintien de l’équilibre. Commencer par comparer les réponses à une même traction avec deux intentions explicites.

## Portée et diffusion

Mesurer le coût de la boucle entière sur appareils physiques, puis les effets de changements de proportions et de masses. Les profils actuels vérifient les dimensions du mannequin. Un autre modèle peut donc conduire à un retour au témoin. En parallèle, clarifier les droits de redistribution des poids GetUp et conserver la [provenance des expériences](../evidence/README.md#ce-qui-reste-accessible).

## Traction de la main et nécessité du pas

À course de cible égale, [R30](r30.md) récupère plus souvent que R29 en pas demandé sur la réserve B. Le déplacement de la main change la force du ressort. À force imposée, le maintien suffit sur les vingt historiques de C. La [chronologie à 33 cm](r30.md#chronologie-des-six-chutes-à-33-cm) sépare deux problèmes à vérifier sur de nouveaux efforts. Garder les réserves B et V closes.

1. Repartir du même état à la prise et appliquer les mêmes forces au même point matériel. Comparer maintien, transfert et pas avec un observateur indépendant. Sous traction prolongée, suivre la dérive du porteur avant la pose. Après un lâcher en vol, suivre les nouvelles décharges après réception pour les deux mains.
2. Comparer la pose sur place et la pose avancée après une préparation commune. Refaire ensuite les essais avec le ressort pour mesurer l’effet de l’interaction. Une réduction des saturations avant la réception ne suffit pas à attribuer un gain à la longueur du pas.
3. Confronter les marges prévues aux contacts résolus, en particulier lors des changements de hauteur ou de moment cinétique. Comparer une approximation à charge variable à une dynamique inverse contrainte si l’écart mesuré le justifie. Suivre les temps p95 et p99 de toute la boucle.

Les cartes de récupérabilité doivent réserver une classe aux cas non concluants et une autre aux points non testés. Un échec de toutes les politiques essayées borne les capacités du banc. Il n’établit pas à lui seul l’absence de solution dynamique.
