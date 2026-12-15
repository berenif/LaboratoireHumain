# Du pas de rattrapage à la marche

La [fiche d’état](../status.md) conserve les résultats et le [journal des essais](../status.md#journal-des-essais) explique les décisions. Les [travaux ouverts](../../TODO.md) donnent les priorités et les critères de sortie. Avant chaque nouveau calcul, fixer les entrées, les cas réservés, les critères et le budget. Conserver les résultats négatifs.

## Équilibre 360° et relevage

Le mannequin alterne déjà les pas sous effort et peut reprendre la marche après une chute dans le même monde. Les [essais à un degré d’intervalle](../status.md#contrôle-des-directions-intermédiaires) montrent pourquoi il faut juger séparément la progression, l’arrêt et le retour au calme. Commencer par [deux cas reproductibles](../reproduction.md#vérifier-le-freinage-à-deux-angles).

1. **Limiter la dérive sous charge.** À 152° sous 45 N, examiner le premier transfert de poids. À 168° sous 35 N pendant 20 s, examiner l’appui qui traverse le lâcher. Comparer la rotation du pied et la répartition des normales sur la semelle. Suivre ensemble la [dérive et le déplacement au contact](mesures.md#dérive-du-pied-et-mouvement-au-contact) en gardant le seuil sur le repère.
2. **Expliquer les pas tardifs.** À 24°, distinguer le temps de préparation du rapprochement et le délai entre la commande et le décollage. À 359°, [tourner le geste entier](../reproduction.md#tourner-le-mannequin-et-la-poussée-ensemble) conserve le premier pied mais change le verdict. Comparer les contacts et les consignes dans le repère du corps dès le deuxième pas, avant de modifier la commande au lâcher.
3. **Mesurer l’apport du second pas.** Les [deux annulations de R29](../experiments/r29-I.md) montrent qu’une marge instantanée peut disparaître dès la première commande. Sur le contrôleur 360°, comparer, à partir de la même première réception, arrêt et second pas. Mesurer l’écart entre normale demandée et normale résolue, les collisions, la dérive cumulée et le calme final.
4. **Éprouver le relais après GetUp.** À 94°, une poussée de 120 N pendant 400 ms a été suivie de deux relevages. Examiner l’écartement des pieds et la charge au retour en station. Varier ensuite le délai et la direction de la prochaine perturbation sans réinitialiser. Garder la première chute au bilan, même après un retour au calme.

Après tout changement, reprendre les quatre séries de marche et vérifier les [critères inchangés](mesures.md#lire-une-marche-en-mode-360). Réserver d’autres angles et instants de coupure avant de régler la commande. Le scénario à départ connu et les dix pas natifs restent des références distinctes.

## Traction de la main et nécessité du pas

À course de cible égale, [R30](r30.md) récupère plus souvent que R29 en pas demandé sur la réserve B. Le déplacement de la main change la force du ressort. À force imposée, le maintien suffit sur les vingt historiques de C. La [chronologie à 33 cm](r30.md#chronologie-des-six-chutes-à-33-cm) sépare deux problèmes à vérifier sur de nouveaux efforts. Garder les réserves B et V closes.

1. Repartir du même état à la prise et appliquer les mêmes forces au même point matériel. Comparer maintien, transfert et pas avec un observateur indépendant. Sous traction prolongée, suivre la dérive du porteur avant la pose. Après un lâcher en vol, suivre les nouvelles décharges après réception pour les deux mains.
2. Comparer la pose sur place et la pose avancée après une préparation commune. Refaire ensuite les essais avec le ressort pour mesurer l’effet de l’interaction. Une réduction des saturations avant la réception ne suffit pas à attribuer un gain à la longueur du pas.
3. Confronter les marges prévues aux contacts résolus, en particulier lors des changements de hauteur ou de moment cinétique. Comparer une approximation à charge variable à une dynamique inverse contrainte si l’écart mesuré le justifie. Suivre les temps p95 et p99 de toute la boucle.

Les cartes de récupérabilité doivent réserver une classe aux cas non concluants et une autre aux points non testés. Un échec de toutes les politiques essayées borne les capacités du banc. Il n’établit pas à lui seul l’absence de solution dynamique.
