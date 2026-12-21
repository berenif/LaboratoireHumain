# Parcours sur terrain

[Retour au bilan](README.md) · [Grille fixée avant calcul](plan.json) · [434 lignes par parcours](terrain.csv) · [Journal](terrain.jsonl.gz) · [Sources](terrain.json)

**68 essais sur 432 atteignent la cible et s’arrêtent, tous avec une adhérence normale.** Treize autres franchissements sont suivis d’une chute. Ces résultats portent sur des commandes imposées et des durées déterminées à l’avance. Les trois gestes n’ont ni la même durée ni la même force appliquée. Cette grille ne mesure pas une limite universelle de franchissement.

## Franchissements et incidents

Chaque réglage donne 27 essais. Les trois coefficients de frottement sont 1, 0,25 et 0,05, les caps 0°, −11° et +11° par rapport à +X. Les gestes sont le disque assisté à 35 N, une traction de la main gauche à 24 cm et une traction de la main droite à 50 cm. Le [banc](../../../scripts/p1/terrain.mjs) emploie `GuidedBalance` avec rattrapage adaptatif. Le guidage CMU reste à zéro pendant toute la grille. Les résultats décrivent la marche sur relief du paquet testé.

| Réglage | Départs | Cibles | Chocs | Sorties | Chutes | Arrêts | Cible et arrêt | Sans incident |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Haies de 6 cm | 27 | 9 | 11 | 1 | 20 | 7 | 7 | 7 |
| Haies de 12 cm | 27 | 9 | 10 | 1 | 18 | 9 | 9 | 6 |
| Haies de 16 cm | 27 | 0 | 21 | 1 | 27 | 0 | 0 | 0 |
| Marches de 3 cm | 27 | 9 | 7 | 3 | 18 | 9 | 9 | 9 |
| Marches de 7 cm | 27 | 9 | 12 | 1 | 20 | 7 | 7 | 7 |
| Marches de 10 cm | 27 | 0 | 21 | 1 | 27 | 0 | 0 | 0 |
| Poutre de 18 cm | 9 | 0 | 9 | 9 | 9 | 0 | 0 | 0 |
| Poutre de 30 cm | 27 | 1 | 20 | 17 | 26 | 1 | 1 | 1 |
| Poutre de 48 cm | 27 | 5 | 16 | 12 | 21 | 6 | 3 | 3 |
| Dalles espacées de 4 cm | 27 | 1 | 15 | 12 | 22 | 5 | 1 | 1 |
| Dalles espacées de 12 cm | 27 | 0 | 19 | 13 | 24 | 3 | 0 | 0 |
| Dalles espacées de 20 cm | 27 | 0 | 13 | 10 | 25 | 2 | 0 | 0 |
| Pente −9° | 18 | 8 | 1 | 1 | 12 | 6 | 6 | 6 |
| Pente −5° | 18 | 12 | 3 | 3 | 9 | 9 | 9 | 9 |
| Pente +5° | 18 | 9 | 0 | 0 | 9 | 9 | 9 | 9 |
| Pente +9° | 18 | 9 | 0 | 0 | 11 | 7 | 7 | 7 |
| **Ensemble** | **378** | **81** | **178** | **85** | **298** | **80** | **68** | **65** |

Les colonnes comptent des essais et peuvent se recouper. **Cible** exige que le jalon précède toute sortie. **Arrêt** exige de rester debout jusqu’à la fin des quatre secondes après relâchement, les deux pieds au-dessus de 30 N, le centre de masse à moins de 0,03 m/s et l’inclinaison sous 0,2 rad, sans autre appui pendant toute la dernière seconde. Douze arrêts ont lieu sans atteindre la cible. **Sans incident** exige aussi l’absence de choc, de sortie ou d’autre appui pendant le parcours. Les trois arrêts avec cible et choc ont lieu sur les haies de 12 cm, avec la main gauche, aux trois caps. Le seul parcours complet sur dalles est `stones/4/normal/0/1`.

| Adhérence | Départs sur 144 | Cibles | Chocs | Sorties | Chutes | Arrêts | Cible et arrêt |
|---|---:|---:|---:|---:|---:|---:|---:|
| Normale | 135 | 75 | 49 | 25 | 57 | 78 | 68 |
| Réduite | 135 | 6 | 77 | 22 | 133 | 2 | 0 |
| Verglas | 108 | 0 | 52 | 38 | 108 | 0 | 0 |

## Lire une ligne

Le temps zéro est le début prévu du geste, après 1 600 intervalles de préparation. Une unité vaut 1,25 ms. La [relecture](../../../scripts/p1/terrain-report.mjs) sépare les 54 chutes de préparation des 298 chutes sur parcours. Six états de départ échouent chacun neuf fois **avant** que la commande puisse les différencier. Le lecteur vérifie l’identité des neuf signatures de chaque groupe.

| Préparation échouée | Premier intervalle de chute |
|---|---:|
| Poutre 18 cm, normale | −373 |
| Poutre 18 cm, réduite | −522 |
| Pente −9°, verglas | −1 087 |
| Pente −5°, verglas | −830 |
| Pente +5°, verglas | −889 |
| Pente +9°, verglas | −1 095 |

Les incidents de préparation sont conservés dans `pre`, notamment les chocs des 27 essais sur la poutre de 18 cm et les 9 sorties en adhérence réduite. Les colonnes principales commencent au geste. Le journal s’arrête à la première chute. `appliedTicks` compte les intervalles avec force effective. Dans six essais du disque, elle est nulle sur une partie de la demande, sur la poutre de 18 cm sous verglas et la pente de −9° en adhérence normale.

- **Haies.** Les capsules des deux semelles, rayon compris, doivent dépasser chacune des trois faces arrière. Un pied qui longe le bord extérieur ou contourne une haie au niveau de son épaisseur produit une sortie.
- **Escalier.** Charger les cinq marches dans l’ordre et finir avec les deux pieds en appui sur la cinquième. Le sol de départ au-delà du premier nez de marche ou le passage latéral hors largeur comptent comme sortie.
- **Dalles.** Charger successivement les quatre dalles avant, avec l’un ou l’autre pied. Une charge sur le sol inférieur signale une sortie.
- **Poutre et pente.** Les origines des deux pieds doivent atteindre au moins 1 m en X, toutes deux en appui sur la face supérieure. Même règle de sortie par le sol inférieur.
- **Charge et choc.** Une charge exige plus de 30 N sur la surface concernée pendant au moins un intervalle. Un choc demande au moins 1 N sur une haie ou sur une face latérale (valeur absolue de la normale verticale inférieure à 0,9). `impacts` compte les épisodes contigus, `impactTicks` les intervalles, `peakImpactN` la plus forte réaction individuelle. Les autres contacts au sol gardent leur rôle de support. Une valeur de temps vide signifie que l’événement ne s’est pas produit dans la fenêtre.

## Glisse sur pente

Pour chaque contact du pied chargé sur la face supérieure, exprimer le point matériel dans le repère du pied, puis retrouver **ce même point** après une intégration. Pour son déplacement `d` et la normale initiale unitaire `n`, prendre la norme horizontale de `d` ou la norme de `d − (d·n)n`. Pondérer les distances par les forces normales du pied sur cette face et sommer sur les mêmes intervalles. Les pics portent sur 400 intervalles consécutifs, zéros inclus en l’absence d’appui. La différence de deux pics peut associer deux fenêtres différentes. Les colonnes contenant `Slope` isolent ce calcul des autres contacts. Aucun intervalle n’est imputé si le pied n’a jamais chargé la face.

| Pente | Intervalles-pieds chargés | Somme horizontale (mm) | Somme tangentielle (mm) | Écart des sommes | Écart médian par pied (mm) |
|---|---:|---:|---:|---:|---:|
| −9° | 86 275 | 9 383,74 | 9 444,73 | +0,65 % | +1,467 |
| −5° | 124 297 | 10 081,52 | 10 104,83 | +0,23 % | +0,511 |
| +5° | 121 517 | 9 182,26 | 9 177,03 | −0,06 % | −0,078 |
| +9° | 97 201 | 10 230,05 | 10 267,66 | +0,37 % | +0,952 |
| **72 essais, 144 pieds** | **429 290** | **38 877,57** | **38 994,26** | **+0,30 %** | **+0,632** |

Le cumul tangentiel peut être inférieur au cumul horizontal, car les deux projections écartent des composantes différentes. L’écart par pied va de −1,968 à +4,564 mm. Le plus grand est observé au pied gauche de `slope/9/slick/0/2`. Pour les pics sur une demi-seconde, la médiane des écarts est de +0,190 mm.

## Limite à 24 cm

Les deux contrôles hors grille demandent un choc supérieur à 10 N et une chute avant 2 s ou une abscisse du centre de masse inférieure à 0,45 m. Sur la première haie, `boundary/0` (disque 35 N) atteint **494,81 N**, chute à 0,995 s, abscisse 0,159 m. `boundary/2` (main droite, 50 cm) atteint **587,38 N**, chute à 1,0675 s, abscisse 0,340 m. Les deux vérifient le cas limite. Les [tests du paquet](../../../tests/terrain-walk.test.mjs), dont la traction de l’autre main, restent indépendants de ces deux observations.
