# Virages et rattrapage sous effort continu

[Guide de l’atelier et méthode](../../mujoco/mouvement.md) · [Reproduire les campagnes](../../mujoco/mouvement.md#reproduire-les-campagnes) · [Disque historique](../gestes-disque.json) · [Marches historiques](../balance-360.json)

Ce rapport compare deux versions de `Balance` sur sol plat, avant le guidage CMU. Pour retrouver les conditions de mesure, [désactiver la coordination humaine](../../mujoco/atelier.md#choisir-les-réglages-de-départ). Les [comparaisons A/B avec des cycles humains](../../mujoco/coordination.md) font l’objet d’un protocole distinct.

Le mannequin réussit **261 gestes directs sur 280**, contre 198 avec la commande initiale. Aucune des 198 réussites initiales n’est perdue. Sur les 111 virages et miroirs, les chutes passent de **62 à 7**. Les huit quarts de tour à 45 N aboutissent tous à un arrêt validé. La force au torse reste égale à la consigne à chaque pas de physique.

**Le rattrapage reste expérimental.** Sur les 574 quarts de tour nouveaux, il évite 332 chutes mais en introduit trois. Sept réussites conservées coûtent davantage de glissement et de saturation, dont six transferts en double appui à +90° sous 45 N. La [comparaison par période](#quand-le-glissement-augmente) distingue les corrections des effets d’une chute. Le réglage est resté figé après ouverture de la grille. Il faudra vérifier toute nouvelle correction sur d’autres gestes.

- [V1](observateur.md) mesure les appuis et les trajectoires avec la commande initiale. Les 2 292 comparaisons avec et sans observateur des deux jalons retrouvent les mêmes états physiques, les mêmes commandes et les mêmes verdicts.
- [V2](../../mujoco/mouvement.md#v2--rattrapage-adaptatif) ajuste le pied libre, le pas suivant, les bras et le tronc selon les charges et le point de capture. Le disque assisté et GetUp restent disponibles indépendamment.
- [Consulter les mesures](#retrouver-un-essai) ou [recréer les trois pages hors ligne](../../mujoco/mouvement.md) pour rejouer les huit virages, examiner les trois nouvelles chutes et parcourir la grille complète.

## Gestes du disque

Le rattrapage est **activé par défaut** dans l’atelier. Choisir **Marche et arrêt → Geste du disque → Virage sous 45 N**, puis **Sans aide**. Décocher le rattrapage dans **Refaire le geste**, choisir encore **Sans aide** et ouvrir **Comparer les rattrapages**. La poussée demandée reste entière dans les deux essais.

| Critère historique | Initial | Adaptatif |
|---|---:|---:|
| Réussites sans aide | 198 / 280 | **261 / 280** |
| Chutes sans aide | 78 | **19** |
| Chutes sur les 111 virages et miroirs | 62 | **7** |
| Réussites avec aide | 280 / 280 | 280 / 280 |
| Intervalles directs avec erreur vectorielle | 0 / 850 318 | 0 / 850 318 |
| Réussites sur les huit quarts de tour à 45 N | 3 / 8 | **8 / 8** |

Les 198 réussites directes initiales restent acquises. Le contrôleur évite 59 chutes et récupère les quatre arrêts précédemment refusés sans chute. Parmi les virages et miroirs, 55 chutes sur 62 sont évitées, soit une réduction de 88,7 % pour un objectif de 25 %. Les sept chutes restantes sont `turns/32`, `mirrors/22`, `mirrors/47`, `mirrors/54`, `mirrors/55`, `mirrors/62` et `mirrors/63`.

| Série | Essais | Réussites initiales → adaptatives | Chutes initiales → adaptatives |
|---|---:|---:|---:|
| Départs et changements de cap | 25 | 15 → 20 | 9 → 5 |
| Virages | 39 | 24 → 38 | 14 → 1 |
| Miroirs | 72 | 22 → 66 | 48 → 6 |
| Courbes | 32 | 32 → 32 | 0 → 0 |
| Variations d’intensité | 32 | 30 → 30 | 2 → 2 |
| Efforts légers | 32 | 32 → 32 | 0 → 0 |
| Départs rapides | 16 | 11 → 11 | 5 → 5 |
| Lâchers en virage | 16 | 16 → 16 | 0 → 0 |
| Cap et intensité | 16 | 16 → 16 | 0 → 0 |

Sur les 280 gestes assistés, aucune trajectoire ne change. Le disque conserve ses attentes et ses interruptions et applique une force pendant 699 968 des 850 318 intervalles demandés. Les deux séries directes livrent la force sans interruption, avec une erreur vectorielle maximale nulle, même en cas de chute.

### Retour à l’appui sous poussée

Les 63 nouveaux succès directs comprennent chacun un seul changement de cap. Dans les 63 cas, les deux premières poses sont confirmées sous la poussée. Dans **62 cas sur 63**, les 50 ms de double appui stable sont aussi acquises avant le lâcher, contre 16 avec le contrôleur initial sur les mêmes entrées. Dans le dernier cas (`turns/2`), cette période commence exactement au lâcher.

Sur les [132 changements de cap de 124 gestes directs](reprises.csv), la reprise stable sous effort passe de 64 à 110 événements. Avec le rattrapage, une autre reprise commence au lâcher, six plus tard et quinze restent sans appui stable observé. Un appui transitoire ne garantit pas la réussite finale. Un nouveau virage peut aussi interrompre l’observation avant une deuxième pose.

### Huit quarts de tour directs à 45 N

Les temps des deux premières reprises de charge et du début de l’appui stable sont mesurés depuis le virage, en millisecondes. G et D désignent les pieds gauche et droit. Les poses peuvent concerner deux fois le même pied. Le retour à l’appui est indépendant du compteur de pas. Un transfert sur place peut satisfaire ce critère avant une pose.

| Délai | Cap | Initial | Adaptatif | Pose 1 | Pose 2 | Appui stable | Pic de glissement initial → adaptatif, mm |
|---:|---:|---|---|---:|---:|---:|---:|
| 250 ms | +90° | Chute | Réussite | G 148,75 | D 240 | 3 000 | 63,06 → 38,29 |
| 250 ms | −90° | Réussite | Réussite | D 561,25 | G 871,25 | 200 | 21,24 → 21,24 |
| 600 ms | +90° | Réussite | Réussite | G 1 783,75 | D 2 368,75 | 3 051,25 | 15,51 → 15,51 |
| 600 ms | −90° | Chute | Réussite | D 136,25 | G 255 | 527,5 | 65,30 → 27,41 |
| 1 050 ms | +90° | Chute | Réussite | G 130 | D 262,5 | 461,25 | 102,67 → 37,20 |
| 1 050 ms | −90° | Réussite | Réussite | D 1 153,75 | G 1 465 | 1 153,75 | 14,49 → 14,49 |
| 2 300 ms | +90° | Chute | Réussite | G 23,75 | G 163,75 | 780 | 59,42 → 37,46 |
| 2 300 ms | −90° | Chute | Réussite | G 23,75 | D 201,25 | 572,5 | 104,35 → 36,41 |

À 250 ms et +90°, les corrections commencent sous la poussée. Le premier double appui qui satisfait les critères de stabilité commence au lâcher. À 600 ms et +90°, il débute 51,25 ms après le lâcher dans les deux versions. À 2 300 ms, le pas gauche est déjà engagé. Le contact se produit après 23,75 ms, pour une prévision de 46,25 ms. La correction laisse cette première pose en place, puis le pied suivant dépend du sens de la poussée.

### Conditions au changement de cap

Les 132 changements directs détectés comprennent des gestes à plusieurs ruptures. Les colonnes comptent des **événements** associés au verdict du geste. La charge mesurée et la phase programmée sont deux lectures du même ensemble. Un pied en début de pas peut encore porter du poids. Les [groupes de V1](avant.json) et [de V2](apres.json) détaillent aussi les intensités, les angles et les combinaisons des quatre variables dans `results.direct.by` et `results.direct.groups`.

| État initial | Événements | Réussites initiales → adaptatives | Chutes initiales → adaptatives | Appuis stables observés, initial → adaptatif |
|---|---:|---:|---:|---:|
| Charge à droite | 46 | 18 → 42 | 26 → 4 | 23 → 40 |
| Charge à gauche | 43 | 20 → 41 | 21 → 2 | 24 → 36 |
| Deux pieds chargés | 43 | 24 → 42 | 19 → 1 | 23 → 41 |
| Début de pas | 54 | 16 → 50 | 34 → 4 | 28 → 48 |
| Fin de pas | 19 | 10 → 17 | 9 → 2 | 10 → 15 |
| Double appui sans pas programmé | 42 | 23 → 41 | 19 → 1 | 22 → 40 |
| Autre état sans pas programmé | 17 | 13 → 17 | 4 → 0 | 10 → 14 |

### Qualité des réussites conservées

Sur les 198 gestes réussis des deux côtés, 191 trajectoires restent identiques. Les sept autres sont des miroirs. L’effet moyen sur ces sept cas est distinct du gain lié aux chutes évitées.

| Mesure appariée sur les sept gestes modifiés | Initial | Adaptatif |
|---|---:|---:|
| Pic moyen de glissement sur 0,5 s | 28,11 mm | 21,20 mm |
| Cumul moyen des deux pieds | 143,59 mm | 128,06 mm |
| Intervalles avec au moins un moteur à sa borne | 23,9 % | 21,9 % |
| Délai moyen de reprise d’appui | 704 ms | 559 ms |
| Corrélation moyenne bras et jambes | 0,397 | 0,335 |

La moyenne masque des évolutions opposées. Sur `mirrors/1` (35 N, +40° après 100 ms), la redirection avance le retour à l’appui de 107,5 ms, mais le pic de glissement augmente de 24,11 à 27,84 mm. La saturation passe de 20,79 à 22,82 %. L’axe `right_hip_x` atteint sa borne pendant 841 intervalles au lieu de 769. Sur `mirrors/61`, la reprise d’appui passe de 691 à 1 105 ms malgré un pic inchangé. Quatre des sept corrélations diminuent.

Les butées articulaires de MuJoCo restent souples. Parmi les 198 réussites communes, 186 ont au moins une marge négative dans chaque version. Le maximum de dépassement, 3,58° sur `basic/7`, reste identique. Les 63 nouvelles réussites franchissent elles aussi une butée souple, au plus de 2,89°. Les 261 réussites adaptatives ne présentent aucun contact au sol hors pied au-dessus du seuil observé.

### Conserver la marge de 65 ms

Sur les 73 virages directs lors d’un pas programmé, 66 permettent de dater le contact du pied en vol. Chez le contrôleur initial, la pose survient en moyenne 18,53 ms avant la fin programmée. L’erreur absolue moyenne vaut 19,58 ms. Sept prévisions classées en début de pas sur 50 à 65 ms aboutissent déjà à un contact dans les 65 ms. Décaler le seuil à 85 ms n’en laisserait qu’une sur 42, mais classerait deux autres poses comme tardives alors que le contact est plus éloigné.

L’[essai de sensibilité](frontiere.json) modifie réellement le seuil sur les huit gestes historiques dont la durée restante prévue est comprise entre 65 ms exclues et 85 ms incluses. Les huit réussissent avec 65 ms et six avec 85 ms. La marge élargie entraîne une dérive en charge de 51,19 mm sur `mirrors/7` et une chute sur `mirrors/56`, sans nouveau gain. Le seuil reste à **65 ms** pour la validation. Cette comparaison locale ne prouve pas qu’il soit optimal ailleurs.

## Marches et arrêts prescrits

Les [2 160 paires](marches.json) conservent toutes la marche continue et l’arrêt strict pendant les contrôles de V2. Les journaux physiques sont identiques à ceux du contrôleur initial. Le SHA-256 du relevé indépendant des contacts de V2 correspond à l’archive pour chacune des trois séries. La poussée couvre 20 878 954 intervalles par version. Aucun changement de cap n’est demandé.

| Série | Durée de poussée | Réussites par version | Médiane des pics | Moyenne des 5 % de pics les plus élevés |
|---|---|---:|---:|---:|
| Angles entiers | 5 ou 20 s | 1 440 / 1 440 | 14,84 mm | 28,22 mm |
| Demi-degrés | 4 à moins de 5 s | 360 / 360 | 14,90 mm | 27,23 mm |
| Directions en miroir | 16 à moins de 20 s | 360 / 360 | 14,82 mm | 27,75 mm |

La colonne des pics porte sur une fenêtre glissante de 0,5 s. Les deux versions ont donc les mêmes valeurs pour chaque entrée. Les deux séries réservées de marche appartiennent au banc antérieur. La grille des quarts de tour ci-dessous est une expérience distincte.

## Validation après le gel du contrôleur

![Résultats appariés des 582 virages, selon la force, le sens et le délai avant le quart de tour](delais.svg)

Les 97 délais par ligne sont espacés de 25 ms. Chaque case représente deux simulations indépendantes avec la même consigne. Dans [le relevé par essai](validation.csv), `known` repère les huit répétitions d’entrées historiques. Pour chacune, les deux contrôleurs reproduisent les trajectoires et les verdicts déjà enregistrés. Les lignes à 35, 40 et 45 N ci-dessous incluent ces huit répétitions dans le total. Seule la ligne « Nouvelles entrées » les exclut.

| Série | Paires | Réussites initiales → adaptatives | Chutes initiales → adaptatives | Gains | Pertes | Chutes évitées | Nouvelles chutes |
|---|---:|---:|---:|---:|---:|---:|---:|
| 35 N | 194 | 76 → 187 | 118 → 7 | 112 | 1 | 112 | 1 |
| 40 N | 194 | 61 → 167 | 132 → 25 | 108 | 2 | 109 | 2 |
| 45 N | 194 | 45 → 158 | 149 → 33 | 113 | 0 | 116 | 0 |
| **Grille complète** | **582** | **182 → 512** | **399 → 65** | **333** | **3** | **337** | **3** |
| **Nouvelles entrées** | **574** | **179 → 504** | **394 → 65** | **328** | **3** | **332** | **3** |

Les deux contrôleurs ont reçu l’effort complet pendant les **2 002 080 intervalles** de la grille par version, dont 1 976 160 hors répétitions. L’erreur vectorielle maximale est nulle. Sur les 328 réussites gagnées hors répétitions, 327 retrouvent l’appui stable pendant la poussée. Dans `validation/555`, il débute au lâcher. Cinq chutes évitées se terminent par un refus de l’arrêt strict. La dérive en charge dépasse 50 mm sur `validation/200` (87,40 mm), `202` (77,15 mm), `452` (51,22 mm), `533` (59,59 mm) et `560` (61,00 mm).

### Influence de la phase et du sens

Le tableau exclut les huit répétitions. Le sens décrit le côté vers lequel tourne la force. Un pied en début de pas peut encore toucher le sol. La phase correspond à la prévision au moment du virage.

| État au virage | Paires | Réussites initiales → adaptatives | Chutes initiales → adaptatives | Gains | Pertes |
|---|---:|---:|---:|---:|---:|
| Début de pas, vers le pied libre | 120 | 0 → 72 | 120 → 46 | 72 | 0 |
| Début de pas, vers le porteur | 120 | 21 → 116 | 98 → 4 | 98 | 3 |
| Fin de pas, vers le pied libre | 33 | 0 → 24 | 33 → 6 | 24 | 0 |
| Fin de pas, vers le porteur | 33 | 25 → 30 | 8 → 3 | 5 | 0 |
| Double appui sans pas engagé | 268 | 133 → 262 | 135 → 6 | 129 | 0 |

Le groupe le plus fragile reste le début du pas vers le pied libre, avec 46 des 65 chutes. Les **trois pertes** appartiennent au groupe opposé. Parmi les 306 prévisions de contact, 285 contacts sont datables avant adaptation et 302 après. L’erreur absolue moyenne vaut respectivement 21,11 et 20,88 ms. Sur les poses observées en début de pas, 14 sur 223 puis 32 sur 240 surviennent déjà dans les 65 ms. La correction peut elle-même modifier l’instant du contact.

### Trois chutes nouvelles

Les [trois pertes](validation.json) sont des quarts de tour vers le pied en charge. Les temps en millisecondes partent du virage, sauf le délai qui commence à la demande. Le glissement correspond au pic sur 0,5 s, initial puis adaptatif. Une case vide marque une reprise stable non observée.

| Cas | Poussée | Délai | Porteur | Pose prévue → contact | Appui stable avec V2 | Chute avec V2 | Pic en mm |
|---|---|---:|---|---:|---:|---:|---:|
| 176 | 35 N, +90° | 2 300 | Gauche | 113,75 → 90 | | 2 183,75 | 11,6 → 116,2 |
| 267 | 40 N, −90° | 1 000 | Droit | 66,25 → 41,25 | 922,5 | 2 641,25 | 30,7 → 148,1 |
| 360 | 40 N, +90° | 2 175 | Gauche | 65 → 40 | | 1 827,5 | 27,2 → 192,4 |

Dans chacun de ces essais, la commande réoriente le pied libre, puis ordonne quatre corrections successives de ce même pied en moins de 620 ms. Le résidu prévu à la première correction reste inférieur à 4 mm. À la quatrième, il vaut respectivement 9,06, 20,59 et 20,27 mm. Ces ordres ne garantissent pas quatre poses. Un seul autre essai présente cette séquence, `validation/391`, où les deux contrôleurs tombent. Sur `267`, les 50 ms d’appui stable ne suffisent pas à maintenir la marche jusqu’au lâcher.

Le cas `360` met aussi en évidence une imprécision à la frontière. Une durée nominale de 65 ms est représentée par `0.06500000000003184` s sur `360` et `361`, donc classée en début de pas. Pour `200` et `201`, elle vaut `0.06499999999998046` s et interdit la redirection. Deux décisions diffèrent ainsi pour moins d’un intervalle physique. Le [diagnostic](ecarts.json) conserve les quatre valeurs et les ordres successifs. Il faudra tester une comparaison en intervalles entiers et le choix du pied de relais sur une nouvelle série. Ces observations ne permettent pas d’attribuer une chute à un paramètre isolé.

## Qualité du mouvement sur les 574 entrées nouvelles

Les statistiques suivantes portent sur une seule simulation par réglage pour chaque entrée. Une chute peut augmenter le glissement, le temps aux limites et la saturation. Pour distinguer ces effets, la table sépare les 176 doubles réussites puis les **25** dont la trajectoire change. Les 151 autres sont identiques à chaque pas. Les variations médianes et les comptes portent sur ces 25 essais, en retranchant la mesure initiale de la mesure adaptative. « Hausse » et « baisse » décrivent le sens de la variation, sans jugement de qualité.

| Mesure moyenne | 574 paires | 176 doubles réussites | 25 modifiées | Médiane des variations sur 25 | Hausse / baisse |
|---|---:|---:|---:|---:|---:|
| Pic chargé sur 0,5 s, mm | 86,78 → 37,78 | 14,18 → 14,43 | 17,63 → 19,38 | 0 | 10 / 12 |
| Glissement cumulé des deux pieds, mm | 429,53 → 192,89 | 100,46 → 103,26 | 99,75 → 119,41 | +1,68 | 15 / 10 |
| Intervalles saturés, % | 28,24 → 25,10 | 22,66 → 22,59 | 22,74 → 22,19 | −0,84 point | 9 / 16 |
| Marge articulaire minimale, ° | −4,217 → −2,008 | −0,659 → −0,714 | −0,570 → −0,957 | −0,029 | 9 / 16 |
| Corrélation bras et jambes | 0,268 → 0,264 | 0,302 → 0,293 | 0,363 → 0,302 | −0,002 | 12 / 13 |
| Dérivée troisième des angles, valeur efficace en rad/s³ | 16 425 → 12 477 | 8 361 → 8 565 | 8 547 → 9 980 | −203 | 12 / 13 |
| Reprise stable depuis le virage, ms | 626 → 590 (183 paires) | 636 → 588 | 933 → 594 | −23,75 | 12 / 13 |
| Calme depuis le lâcher, ms | 1 215 → 1 223 (177 paires) | 1 212 → 1 221 | 1 203 → 1 263 | +66,25 | 14 / 11 |

Un délai absent ne vaut jamais zéro. L’appui stable est observé 185 puis 511 fois, le calme final 180 puis 509 fois. Les deux dernières moyennes générales ne portent que sur les paires où les deux mesures existent. La reprise demande 50 ms de double appui contrôlé. Le calme demande une seconde de faible vitesse. La saturation porte sur la durée entière, y compris les quatre secondes après lâcher. La coordination et la dérivée troisième des angles portent sur le mouvement sous poussée avant la première chute. La dérivation sans filtrage amplifie les chocs.

Chaque essai des deux séries présente au moins une marge articulaire négative. La plus faible vaut −13,10° avant et −13,94° après adaptation. Même parmi les nouvelles réussites, `validation/204` atteint −5,42° et 69,13 mm de pic chargé. Les butées du modèle sont souples. Les marges concernent la pose physique mesurée. Toutes les commandes restent bornées et le solveur conserve ses contraintes de couple.

### Quand le glissement augmente

Le [diagnostic des écarts](ecarts.json) sépare après coup les six doubles réussites modifiées à +90° sous 45 N en double appui (`486`, `488`, `490`, `544`, `546` et `548`) des 19 autres. Ce choix descriptif ne définit aucun seuil de réussite.

| Mesure moyenne | Six transferts à 45 N | Dix-neuf autres doubles réussites modifiées |
|---|---:|---:|
| Glissement cumulé | 93,09 → 179,41 mm | 101,85 → 100,46 mm |
| Pic chargé | 14,49 → 35,82 mm | 18,62 → 14,19 mm |
| Saturation | 21,86 → 24,51 % | 23,02 → 21,46 % |
| Reprise stable | 2 211 → 544 ms | 529 → 610 ms |
| Calme après lâcher | 1 451 → 1 483 ms | 1 125 → 1 193 ms |
| Corrélation bras et jambes | 0,276 → 0,599 | 0,390 → 0,208 |
| Marge articulaire minimale | −0,482° → −1,628° | −0,598° → −0,746° |
| Dérivée troisième des angles | 7 397 → 17 207 rad/s³ | 8 910 → 7 698 rad/s³ |

Dans les six transferts, le double appui revient plus vite, mais le pic, le cumul, la saturation et les à-coups augmentent à chaque fois. À eux seuls, ces six gestes ajoutent 518 mm de glissement cumulé. Les 19 autres en retirent 26 mm au total. Dans ce deuxième groupe, le retour à l’appui ralentit de 81 ms en moyenne et la corrélation baisse dans 13 cas sur 19.

Le septième cas qui augmente à la fois le cumul, le pic et la saturation est `409`, à −90° sous 45 N après 350 ms. Le cumul passe de 90,33 à 103,91 mm et la saturation de 21,65 à 23,86 %. Le double appui commence 40 ms plus tôt.

### Ce qui se passe sous poussée

La [contre-mesure à 800 Hz](periodes.csv) reproduit la trajectoire de chacune des 582 paires et confirme l’identité des deux contrôleurs jusqu’au dernier intervalle avant le virage. Sur les trois secondes qui suivent, soit exactement 2 400 intervalles par essai, la saturation augmente sur la grille hors répétitions. L’évolution est différente si les deux contrôleurs réussissent.

| Essais hors répétitions | Paires | Glissement cumulé de 0 à 3 s | Intervalles saturés de 0 à 3 s | Part de ces 3 s avant la première chute |
|---|---:|---:|---:|---:|
| Ensemble | 574 | 119,82 → 101,70 mm | 24,85 → 44,55 % | 50,97 → 93,83 % |
| Doubles réussites | 176 | 61,48 → 64,02 mm | 44,34 → 44,31 % | 100 → 100 % |
| Dont les 25 modifiées | 25 | 64,65 → 82,56 mm | 44,95 → 44,76 % | 100 → 100 % |
| Dont les six transferts à 45 N et +90° | 6 | 40,09 → 124,20 mm | 40,30 → 51,38 % | 100 → 100 % |
| Gains | 328 | 142,85 → 96,48 mm | 16,39 → 47,87 % | 29,32 → 100 % |
| Pertes | 3 | 76,86 → 129,79 mm | 46,54 → 48,33 % | 100 → 73,92 % |
| Deux échecs | 67 | 162,22 → 224,98 mm | 14,11 → 28,74 % | 25,98 → 48,29 % |

Une fraction élevée de saturation signale peu de réserve sur au moins un moteur. La première commande passe plus de temps au sol en attendant le lâcher. La comparaison sur l’essai complet traduit aussi l’activité du relevage. Après le lâcher, la saturation moyenne sur les 574 entrées passe de 29,78 à 8,38 %. Les maxima de couple rapportés aux limites physiques restent inférieurs ou égaux à 1.

### Où se concentrent les écarts

Pour les six transferts de double appui à +90° sous 45 N, les deux versions ont déjà cumulé 44,50 mm avant le virage. V2 commande immédiatement le pied gauche. Le tableau donne ensuite les moyennes **dans chaque période**. Les trois réussites perdues sont présentées à côté pour distinguer un coût précoce d’une glisse liée à la chute.

| Après le virage | Glissement des six transferts | Saturation des six transferts | Glissement des trois pertes | Saturation des trois pertes |
|---|---:|---:|---:|---:|
| 0 à 250 ms | 1,87 → 48,82 mm | 64,75 → 100 % | 20,97 → 5,25 mm | 96,83 → 46,33 % |
| 250 à 830 ms | 2,56 → 21,49 mm | 0,79 → 63,72 % | 13,13 → 6,45 mm | 47,27 → 60,27 % |
| 830 à 3 000 ms | 35,66 → 53,88 mm | 48,04 → 42,48 % | 42,75 → 118,09 mm | 40,55 → 45,37 % |
| 3 000 à 7 000 ms, après lâcher | 8,49 → 10,71 mm | 5,27 → 2,74 % | 7,12 → 612,85 mm | 3,85 → 52,47 % |

- **Transferts réussis.** Dans les six cas, 76,3 % du supplément total de glissement se concentre dans les 830 premières millisecondes. Pendant les 250 premières, la moyenne des inclinaisons maximales passe de 5,25 à 17,90°. Au moins une commande atteint sa borne à chacun des 1 200 intervalles. Les axes `left_shoulder1` et `left_shoulder2` cumulent 776 et 714 intervalles saturés, contre zéro au départ. Entre 250 et 830 ms, `right_hip_x` en cumule 801 et `abdomen_x` 431, contre zéro également. Plusieurs axes peuvent saturer simultanément. Une seule décharge simultanée des deux pieds sous 1 N est observée, pendant un intervalle du cas `546`.
- **Réussites perdues.** Pendant les 830 premières millisecondes, les trois pertes ont en moyenne 22,4 mm de glissement en moins avec V2. Les pieds ne se déchargent jamais simultanément dans cette période. Les trois chutes se produisent entre la fin de cette fenêtre et le lâcher. Environ 92 % du glissement supplémentaire survient **après** le lâcher. Ce cumul comprend la chute au sol et les tentatives de relevage. Il ne mesure donc pas à lui seul la qualité du premier appui.
- **Délais et coordination.** Parmi les 25 doubles réussites modifiées, le plus grand retard du retour à l’appui concerne `393` (63,75 → 780 ms). La saturation y augmente de 6,66 points, dont 302 intervalles supplémentaires entre 830 et 3 000 ms. Le plus grand retard du calme après lâcher concerne `178` (+690 ms). La plus forte baisse de corrélation concerne `197` (0,588 → −0,144). De 830 à 3 000 ms, elle y passe de 0,02 à −0,70 malgré une baisse du pic de glissement sur l’essai complet.
- **Suspension.** Sur 299 des 504 réussites inédites avec V2, les deux pieds passent simultanément sous 1 N au moins une fois pendant les 830 premières millisecondes. Dans la première fenêtre, la plus longue séquence mesurée vaut 53 intervalles, soit 66,25 ms. Ces séquences peuvent traverser une borne d’analyse. Le maximum par fenêtre ne mesure pas nécessairement la durée totale du vol.

L’effort aux épaules, la flexion lors de la réception et le relais du pied sont des pistes à éprouver. Ces mesures décrivent des associations. Aucun des sous-groupes repérés après examen des résultats n’a servi à modifier le contrôleur.

## Contrôles complémentaires

- **Activation par défaut.** Le [journal d’activation](activation.json) relie le contrôleur mesuré et la version activée par défaut. Les huit virages sans option reproduisent les huit trajectoires adaptatives. Avec `adaptiveRecovery: false`, les huit trajectoires initiales sont retrouvées. Le [contrôle](../../../scripts/check-movement-default.mjs) compare aussi les bilans et les verdicts. Les bancs historiques gardent le contrôleur initial sans `--adaptive`.
- **Observation.** Les 560 paires du disque V1, les 560 de V2 avec rattrapage, les 582 paires de chaque contrôleur en validation et les huit essais à 85 ms représentent 2 292 vérifications avec et sans lecture. Chacune conserve l’empreinte de la trajectoire et le verdict. Les 560 essais de V2 avec l’option éteinte conservent en outre les mesures et trajectoires de V1.
- **Référence.** Le [contrôle de comparaison](../../../scripts/example-movement.mjs) enregistre 1 051 échantillons sur 21 axes et apparie deux cycles avec leur propre trace simulée. L’erreur quadratique moyenne après extraction de la racine est nulle sous Node et inférieure à 10⁻¹² rad dans l’essai Chromium. Cette comparaison porte uniquement sur une référence simulée.
- **Commande et relevage.** Les 133 tests de marche, d’arrêt, d’assistance, de contacts et de relevage de `npm run test:balance` passent. Les [tests adaptatifs](../../../tests/turn-physics.test.mjs) vérifient aussi le lâcher et la remise à zéro en pleine correction, les changements répétés de cap et le retour à GetUp après une chute. Le [contrôle du studio](../../../scripts/verify-studio-getup.mjs) conserve le même monde pendant 10 200 intervalles de relevage et 4 000 de suivi.
- **Atelier.** Les essais de navigateur couvrent le chargement d’une référence, la comparaison de deux virages directs et l’export. Les pages autonomes relisent les trajectoires physiques. Leurs poses décimées servent à la consultation visuelle. Les bilans et les contrôles de force utilisent tous les intervalles à 800 Hz.

Les essais portent sur un mannequin et un sol. Les charges choisies et les changements de cap horizontaux ne couvrent ni les prises à la main, ni les chocs verticaux, ni la diversité des mouvements humains. Le rattrapage peut être désactivé avant l’effort. Aucun entraînement neuronal n’a été lancé.

## Protocole et traçabilité

Le modèle de 16 corps et 21 moteurs est simulé sous MuJoCo WASM 3.17.0, à 800 Hz, sur sol plat. Les conditions numériques figurent dans `physics` et les empreintes des entrées et des sources dans les manifestes. Toutes les simulations repartent du modèle initial. Le contrôle du disque direct confronte les trois composantes de l’effort demandé à la force appliquée à chaque intervalle, y compris les intervalles après lâcher. Il vérifie aussi les commandes bornées, l’absence d’actionnement de la base et la position réintégrée à partir de la vitesse.

1. **Origine, `636b5ca`**. Les huit quarts de tour directs ont été intégrés en premier. Les 18 journaux complets du disque et les trois journaux des marches ont ensuite reproduit les empreintes archivées. Le contrôle des sorties de V1, après retrait des seules données d’observation, retrouve aussi les octets de chaque journal du disque. Les résultats historiques restent dans leurs fichiers d’origine.
2. **V1, `b6e90c4`**. Le contrôleur initial est mesuré avec et sans observateur. Un essai fige l’empreinte SHA-256 des positions, vitesses, commandes, efforts externes et forces articulaires à chaque pas. Les deux exécutions doivent donner la même empreinte et le même bilan. La branche `codex/movement-observer` à `0465e5a` ajoute le sélecteur de test corrigé, la [synthèse de V1](observateur.md) et la relecture autonome du journal avec `npm run verify:observer`. La commande et l’observateur restent identiques.
3. **V2, contrôleur `b616c34`**. Les gestes historiques ont servi au développement. Les deux modes du disque sont repris avec le rattrapage actif et avec l’option désactivée. La sensibilité au seuil de contact est étudiée sur les gestes historiques uniquement. Le script de la révision `04a204c` conserve les entrées de cette contre-mesure dans le rapport. Les empreintes des sources contrôlent l’identité du moteur, du modèle et de tous les modules de commande.
4. **Validation après gel**. Dans chaque direction, on change le cap de +90° ou de −90° après 100 à 2 500 ms par pas de 25 ms, sous 35, 40 ou 45 N. La poussée démarre à deux secondes en +X, continue trois secondes après le virage, puis cesse pendant les quatre secondes du bilan. Les 582 paires incluent huit répétitions exactes. Les 574 autres mesurent la généralisation à des délais et intensités hors réglage. Ces essais déterministes sont voisins dans le temps et ne constituent pas 574 sujets indépendants.
5. **Analyse des écarts**. Le script de la révision `d9bcc29` réintègre chaque paire de validation après le gel, avec un découpage commun aux deux contrôleurs. L’empreinte avant le virage doit être identique entre les deux versions. Le bilan et l’empreinte à 800 Hz de chaque nouvel essai doivent reproduire le premier passage. Les mesures par période doivent reconstituer le glissement cumulé et les nombres d’intervalles avec saturation, dépassement des limites et appui hors pied.

Les gestes exigent le maintien du cap final, un arrêt strict, aucune chute, aucun relevage et aucun échec du solveur. Le lâcher en pleine rotation garde le critère historique de continuité et d’erreur angulaire. Les signaux de qualité restent distincts de ce verdict. Une hausse de la corrélation bras et jambes n’établit pas une meilleure coordination humaine. Aucune séquence humaine n’a été utilisée pour ces campagnes V1 et V2.

## Retrouver un essai

Le [tableau par groupes](groupes.csv) permet de filtrer les gestes historiques par charge, phase, force ou angle. Le [relevé des reprises d’appui](reprises.csv) donne les deux états physiques à chaque virage direct du disque. Le [tableau de validation par paire](validation.csv) associe les résultats des deux versions pour une même entrée, avec les deux poses de pied et le type de correction. Les durées de pose et de chute sont relatives au virage. Les délais de retour au calme partent du lâcher. Une case vide indique une mesure indisponible.

Les manifestes JSON contiennent les synthèses et les empreintes. Chaque fichier `.jsonl.gz` contient une ligne JSON par essai ou paire. L’empreinte `records.sha256` porte sur le texte décompressé avec LF final. Les indices commencent à zéro. Par exemple, `turns/2` est le troisième geste de la série `turns`. Les entrées avec et sans aide se distinguent par `assist`.

| Campagne | Synthèse | Essais individuels |
|---|---|---|
| Sorties de la révision initiale | [Origine](origine.json) | Les lignes historiques sont reconstituées à partir de V1 et des marches |
| V1 avec observateur | [Avant](avant.json) | [560 gestes](avant.jsonl.gz) |
| V2 avec option désactivée | [Témoin](temoin.json) | [560 gestes](temoin.jsonl.gz) |
| V2 avec option activée | [Après](apres.json) | [560 gestes](apres.jsonl.gz) |
| Appariement historique | [Comparaison](comparaison.json) | Identifiants des gains, pertes et chutes |
| Marge de fin de pas | [65 et 85 ms](frontiere.json) | Les huit contre-mesures sont incluses dans `results` |
| Marches et arrêts | [Trois séries](marches.json) | [2 160 paires et mesures des contacts](marches.jsonl.gz) |
| Validation initiale | [Avant](validation-avant.json) | [582 gestes](validation-avant.jsonl.gz) |
| Validation adaptative | [Après](validation-apres.json) | [582 gestes](validation-apres.jsonl.gz) |
| Appariement de validation | [Comparaison](validation.json) | `lostCases` indique les critères manqués |
| Écarts observés après validation | [Contacts et ordres successifs](ecarts.json) | `guardTies`, `repeatedFoot` et `changedBothPassed` |
| Contre-mesures par période | [Fenêtres et écarts](periodes.json) | [582 paires](periodes.jsonl.gz) |
| Mesures des deux contrôleurs dans chaque fenêtre | [2 910 lignes](periodes.csv) | Glissement, saturation des 21 axes, dépassements, contacts, inclinaison et coordination |

Depuis la racine du dépôt, après `npm ci`, exécuter `npm run verify:movement`. Pour lire un exemple sous Bash avec `gzip` et `jq`, utiliser la commande suivante.

```sh
gzip -dc docs/evidence/mouvement/apres.jsonl.gz | jq 'select(.id=="turns/2" and .assist==false) | .movement | {turns,decisions,physical,behaviour,quality,reference}'
```

`npm run reports:movement` reconstruit les trois pages hors ligne. La [notice](../../mujoco/mouvement.md) décrit aussi les unités, les critères d’appui et le format de référence.
