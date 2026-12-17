# Du pas de rattrapage à la marche

La [fiche d’état](../status.md) conserve les résultats et le [journal des essais](../status.md#journal-des-essais) explique les décisions. Les [travaux ouverts](../../TODO.md) donnent les priorités et les critères de sortie. Avant chaque nouveau calcul, fixer les entrées, les cas réservés, les critères et le budget. Conserver les résultats négatifs.

## Équilibre 360° et relevage

Le [banc de freinage](../reproduction.md#rejouer-les-arrêts) juge séparément la progression, l’arrêt et le retour au calme. Le [bilan des changements](../status.md#contrôle-du-freinage) compare les directions qui posaient problème, les mouvements au contact et la reprise de marche après GetUp.

1. **Ajuster le pas en vol.** La [réception révisée](../status.md#réception-et-arrêt) atteint les objectifs de marche, d’arrêt et de glissement sur les trois séries sans mémoriser un point d’appui. Le [rattrapage expérimental](mouvement.md) tient compte de la charge et du temps de vol restant. Conserver les [paires publiées](../evidence/mouvement/README.md), y compris les dégradations de qualité. Réserver d’autres délais et directions avant une nouvelle modification. Comparer à effort reçu identique et conserver les [critères de réception](../reproduction.md#comparer-le-glissement-sous-charge).
2. **Vérifier la symétrie des pas.** À l’étape `2942724`, la [rotation commune](../reproduction.md#tourner-le-mannequin-et-la-poussée-ensemble) conserve les instants de décollage sur les huit essais. À 1° et 359°, le premier pied est pourtant le même. Comparer une réflexion gauche-droite complète et une translation de la scène, puis mesurer l’effet du choix du premier pied sur les sollicitations presque axiales.
3. **Mesurer l’apport du second pas.** Les [deux annulations de R29](../experiments/r29-I.md) montrent qu’une marge instantanée peut disparaître dès la première commande. Sur le contrôleur 360°, comparer, à partir de la même première réception, arrêt et second pas. Mesurer l’écart entre normale demandée et normale résolue, les collisions, la dérive cumulée et le calme final.
4. **Éprouver le relais après GetUp.** Les [16 reprises](../reproduction.md#repartir-et-prolonger-une-marche) attendent le retour au calme. Avancer progressivement la perturbation suivante jusqu’au premier transfert après le relevage, sans réinitialiser. Distinguer une tentative de relevage avortée, une rechute après retour du contrôle et un arrêt refusé.

Après tout changement, reprendre les quatre séries de marche et vérifier les [critères inchangés](mesures.md#lire-une-marche-en-mode-360). Réserver d’autres angles et instants de coupure avant de régler la commande. Le scénario à départ connu et les dix pas natifs restent des références distinctes.

## Après la validation du rattrapage

- **V3**. Documenter les licences des mouvements humains, la correspondance des axes et la transformation des poses en mouvements réalisables sous les contraintes de contact. La référence simulée de V1 sert à tester les calculs.
- **V4**. Une fois les mesures reproductibles et le contrôle adaptatif validé sur une nouvelle réserve, évaluer des corrections motrices apprises et bornées. Conserver la comparaison à force égale avec le contrôleur figé. Aucun entraînement n’a été lancé pour V1 ou V2.
- **V5**. Séparer les intentions de résister, suivre, relâcher, récupérer, atteindre et s’accroupir des mécanismes de maintien de l’équilibre.

## Traction de la main et nécessité du pas

À course de cible égale, [R30](r30.md) récupère plus souvent que R29 en pas demandé sur la réserve B. Le déplacement de la main change la force du ressort. À force imposée, le maintien suffit sur les vingt historiques de C. La [chronologie à 33 cm](r30.md#chronologie-des-six-chutes-à-33-cm) sépare deux problèmes à vérifier sur de nouveaux efforts. Garder les réserves B et V closes.

1. Repartir du même état à la prise et appliquer les mêmes forces au même point matériel. Comparer maintien, transfert et pas avec un observateur indépendant. Sous traction prolongée, suivre la dérive du porteur avant la pose. Après un lâcher en vol, suivre les nouvelles décharges après réception pour les deux mains.
2. Comparer la pose sur place et la pose avancée après une préparation commune. Refaire ensuite les essais avec le ressort pour mesurer l’effet de l’interaction. Une réduction des saturations avant la réception ne suffit pas à attribuer un gain à la longueur du pas.
3. Confronter les marges prévues aux contacts résolus, en particulier lors des changements de hauteur ou de moment cinétique. Comparer une approximation à charge variable à une dynamique inverse contrainte si l’écart mesuré le justifie. Suivre les temps p95 et p99 de toute la boucle.

Les cartes de récupérabilité doivent réserver une classe aux cas non concluants et une autre aux points non testés. Un échec de toutes les politiques essayées borne les capacités du banc. Il n’établit pas à lui seul l’absence de solution dynamique.
