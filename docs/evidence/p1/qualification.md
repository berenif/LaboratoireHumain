# Qualification du guidage CMU

[Bilan P1](README.md) · [Protocole initial](../coordination/protocol.json) · [Complément pour le disque](../coordination/steering-protocol.json) · [Critères recalculés](results.json) · [Essais physiques](physics.csv) · [Reproduction](reproduction.md)

**Le profil reste expérimental.** La [marche](similarite.md) satisfait les seuils de vitesse, de couverture et les huit critères de comparaison aux captures humaines. La course manque encore de sujets indépendants à vitesse comparable. Six comparaisons du complément demandent des pièces historiques indisponibles. Les nouvelles exécutions conservent les groupes du protocole et les réglages du simulateur de `cbb0c30`. Elles ne constituent pas les journaux originaux de décembre.

| Domaine | Résultat | Décision |
|---|---|---|
| Physique | 133 tests, 2 160 marches et arrêts, aucune nouvelle chute en virage ou en transition, aucune réussite de virage perdue, retour au témoin à la désactivation | Six critères atteints |
| Disque et historiques | Signatures préservées sur 582 + 96 gestes directs, zéro intervalle guidé en direct, 133 tests par contrôleur. Six comparaisons sans pièces d’origine | Qualification incomplète |
| Assistance | 280 gestes historiques réussis, aucune chute nouvelle ni réussite perdue sur 96 nouveaux gestes, guidage actif sur 108 gestes au total | Quatre critères atteints |
| Marche | 11 sujets, 69 cycles humains et 340 foulées appariées dans le groupe initial | Couverture et huit critères atteints |
| Course | Un sujet et sept cycles humains dans le groupe initial, 189 foulées appariées. Un deuxième sujet dans le complément | Couverture insuffisante |

Sur **3 253 entrées**, les 3 218 du [tableau physique](physics.csv) et les 35 [commandes de coordination](commands.csv), le guidage désactivé reproduit toutes les signatures de trajectoire de A. B active le guidage sur 573 entrées et 3 838 039 intervalles. Ces effectifs comprennent les transitions, les quatre chutes imposées et l’exemple. Ils ne décrivent pas 3 253 gestes indépendants.

## Ce qui est comparé

Le [banc de mesure](../../../scripts/p1/measure.mjs) exécute trois mondes pour chaque entrée. A utilise `Balance`, B utilise `GuidedBalance` et le troisième instancie `GuidedBalance` avec guidage désactivé. Le rattrapage adaptatif reste actif dans les trois mondes. Le contrôle de désactivation exige l’identité avec A dès le premier intervalle de préparation. Une signature de trajectoire différente entre A et B est attendue quand le guidage intervient. Une différence de verdict se compte séparément.

- [Poussées fixes](fixed.jsonl.gz). Le [manifeste](fixed.json) signe les sources et les 2 160 commandes. La réussite exige la marche continue et l’arrêt strict du [banc de freinage](../../../scripts/check-balance.mjs). Le lecteur recalcule l’arrêt et compare la signature du bilan complet de A à la partie `before` de chaque [marche archivée](../mouvement/marches.json).
- [Disque](pad.jsonl.gz). Le [manifeste](pad.json) distingue 582 gestes directs, 280 gestes assistés historiques et deux séries de 96 nouveaux gestes. Les 582 entrées incluent les huit recoupements signalés dans la [campagne adaptative](../mouvement/README.md). L’empreinte de A et le verdict sont comparés aux journaux [validation-apres](../mouvement/validation-apres.json) et [apres](../mouvement/apres.json). Le [banc du disque](../../../scripts/check-pad.mjs) exige un arrêt, la réponse à la direction demandée, aucune chute, aucun relevage et aucun intervalle d’appui indisponible. Le lecteur exploite le succès enregistré par ce banc. Les trajectoires restent distinctes des verdicts. L’aide peut limiter ou interrompre la force. Les comparaisons A/B conservent toujours le même réglage d’aide.
- [Tractions, poussées et transitions](commands.csv). Les 30 commandes principales déterminent la similarité. Les quatre transitions évaluent les chutes nouvelles. Les arrêts des 35 gestes, exemple compris, figurent [à part](similarite.md#arrêts-et-chutes). Le seuil de 2 160 marches et arrêts concerne uniquement la grille fixe et ses deux réserves.
- [Tests d’équilibre](qualification.json). Les 133 tests passent sous chacun des deux contrôleurs, sans exclusion. Le [lanceur](../../../scripts/p1/qualification.mjs) utilise les sept fichiers de `test:balance`. Le second passage redirige l’import de `Balance` du banc et des tests vers `GuidedBalance`. Le module guidé conserve sa classe de base d’origine. La liste des 133 intitulés est identique. Un test de régression réussi peut exiger la reproduction d’une chute connue.

## Les 2 160 poussées fixes

Toutes les marches passent les critères de continuité et d’arrêt strict dans les trois modes, sans chute. A reproduit l’empreinte des **2 160 bilans archivés**. Les trajectoires de B diffèrent de celles de A sur les 429 essais où le guidage intervient. Ces écarts ne coûtent aucune réussite sur cette grille.

| Poussées | Essais | Réussites A et B | Trajectoires identiques A/B | Guidés | Intervalles guidés | Pas A | Pas B |
|---|---:|---:|---:|---:|---:|---:|---:|
| 35 N · 5 s | 360 | 360 | 287 | 73 | 142 542 | 5 860 | 5 856 |
| 35 N · 20 s | 360 | 360 | 287 | 73 | 1 018 492 | 21 926 | 21 949 |
| 45 N · 5 s | 360 | 360 | 289 | 71 | 152 514 | 6 367 | 6 368 |
| 45 N · 20 s | 360 | 360 | 289 | 71 | 1 003 216 | 23 877 | 23 877 |
| Réserve courte | 360 | 360 | 289 | 71 | 118 467 | 5 575 | 5 575 |
| Réserve longue | 360 | 360 | 290 | 70 | 878 354 | 20 742 | 20 762 |
| **Ensemble** | **2 160** | **2 160** | **1 731** | **429** | **3 313 585** | **84 347** | **84 387** |

Sur 31 246 954 intervalles par contrôleur, le nombre de pas diffère sur 79 commandes. B effectue un pas de moins dans 27 cas, un de plus dans 38 cas, deux de plus dans 13 et trois de plus dans un seul. Les maxima d’arrêt sont les mêmes pour A et B. La dérive sous charge atteint 33,28 mm (`grid/876`), la dérive après lâcher 23,33 mm (`grid/1226`) et l’excursion 221,51 mm (`grid/830`). La dernière levée la plus tardive se produit 1,255 s après le lâcher (`long/305`).

La signature historique d’un bilan de marche porte sur les mesures sauvegardées. La signature de trajectoire des nouveaux essais couvre chaque intervalle de calcul. Comparer les bilans à l’archive ne permet pas de retrouver la signature de trajectoire du premier guidage.

## Résultats du disque

Les **1 054 gestes** donnent 959 réussites et 89 chutes sous chacun des trois contrôleurs. Les six échecs restants sont des dépassements de dérive sans chute. Les 862 gestes disposant d’une référence historique retrouvent tous la signature et le verdict de A. La désactivation du guidage reproduit A sur les 1 054 gestes. Le [tableau physique](physics.csv) donne les signatures et les durées pour chaque entrée.

| Série | Gestes | Réussites A | Réussites B | Chutes A | Chutes B | Identiques A/B | Guidés | Intervalles guidés |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Validation directe | 582 | 512 | 512 | 65 | 65 | 582 | 0 | 0 |
| Historique assisté | 280 | 280 | 280 | 0 | 0 | 268 | 12 | 15 135 |
| Nouveaux directs | 96 | 71 | 71 | 24 | 24 | 96 | 0 | 0 |
| Nouveaux assistés | 96 | 96 | 96 | 0 | 0 | 0 | 96 | 272 396 |
| **Ensemble** | **1 054** | **959** | **959** | **89** | **89** | **946** | **108** | **287 531** |

Aucun passage de A à B ne change le verdict de réussite ou de chute. Les **678 trajectoires directes** sont identiques, avec zéro intervalle guidé. Les **376 gestes assistés** réussissent. Les quatre contrôles propres à l’assistance passent. Le guidage intervient sur 108 gestes assistés dont les trajectoires changent. La [qualification historique de l’ensemble du disque](#six-comparaisons-historiques-indisponibles) reste incomplète.

## Les 678 gestes directs

### Les 582 quarts de tour de validation

Dans les trois modes, on compte **512 réussites, 65 chutes et cinq autres échecs d’arrêt**. Les 582 signatures de trajectoire et verdicts de A retrouvent les [lignes archivées du rattrapage adaptatif](../mouvement/validation-apres.jsonl.gz). B et guidage désactivé reproduisent toutes les mesures de A, avec zéro intervalle guidé sur 4 795 680 intervalles chacun, préparation et arrêt compris. Les 2 002 080 intervalles d’effort sont tous appliqués. La fenêtre contient 55 relevages achevés après les 65 chutes.

Pour les cinq essais sans chute ni arrêt strict, la relecture des mesures archivées identifie le même critère manqué. La dérive maximale d’un pied chargé dépasse 50 mm. Les autres critères d’arrêt passent.

| Essai | Dérive maximale (mm) | Calme final (s) |
|---|---:|---:|
| `validation/200` | 87,40 | 2,47250 |
| `validation/202` | 77,15 | 2,43125 |
| `validation/452` | 51,22 | 2,28000 |
| `validation/533` | 59,59 | 2,74375 |
| `validation/560` | 61,00 | 2,27750 |

Les [trois chutes de V2](../mouvement/README.md#trois-chutes-nouvelles) à `validation/176`, `267` et `360` restent présentes dans les trois modes. « Aucune chute nouvelle » compare ici le guidage à A sur le même rattrapage adaptatif. Le problème de V2 par rapport à V1 reste ouvert. Pour le constater, utiliser `npm run replay:p1 -- validation/176 validation/267 validation/360`.

### Les 96 nouveaux virages directs

Les 96 commandes donnent **71 réussites, 24 chutes et un échec d’arrêt sans chute** dans chaque mode. Avec ou sans guidage, les trajectoires restent identiques. Les 710 768 intervalles d’effort sont appliqués et aucun des 1 171 568 intervalles simulés n’est guidé.

| Effort | +60° | −60° | +120° | −120° | Total des réussites |
|---|---:|---:|---:|---:|---:|
| 29 N | 5 / 6 | 3 / 6 | 5 / 6 | 3 / 6 | 16 / 24 |
| 34 N | 6 / 6 | 6 / 6 | 6 / 6 | 3 / 6 | 21 / 24 |
| 39 N | 6 / 6 | 6 / 6 | 6 / 6 | 5 / 6 | 23 / 24 |
| 44 N | 4 / 6 | 3 / 6 | 2 / 6 | 2 / 6 | 11 / 24 |

Chaque case regroupe les six délais du [complément](../coordination/steering-protocol.json). Dans `fresh-direct/45`, le virage de −120° survient après 6,72375 s à 34 N. Le mannequin reste debout et finit par 2,38375 s de calme. La dérive sous charge atteint 81,93 mm, au-delà de 50 mm. Celle qui suit le lâcher reste à 2,11 mm. Seul le critère de dérive maximale échoue.

Pour vérifier les six arrêts manqués sans chute parmi les 678 commandes directes, lancer `node scripts/p1/direct-stops.mjs` après `npm run build`. Ce [diagnostic](../../../scripts/p1/direct-stops.mjs) réintègre le témoin et exige la même signature de trajectoire dans les trois modes. Pour les cinq cas de validation, il compare également la totalité des mesures à l’archive. Ces relectures ne modifient aucun effectif.

## Les 376 gestes assistés

Le [disque assisté](../../../web/mujoco/push-pad.js) peut suspendre la poussée lors d’un virage brusque puis attendre le retour d’un appui stable. A et B reçoivent les mêmes gestes. Une différence de posture peut cependant modifier la durée et les instants d’application de l’effort. Le protocole compare le fonctionnement avec assistance. Il ne permet pas d’attribuer un écart de glissement au seul guidage à force réalisée identique.

| Série | Demandé (s) | Appliqué A (s) | Appliqué B (s) | B plus court | Même durée | B plus long | Écart maximal absolu (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Historique assisté | 1 062,8975 | 874,960 | 874,960 | 0 | 280 | 0 | 0 |
| Nouveaux assistés | 888,460 | 750,455 | 753,580 | 32 | 0 | 64 | 491,25 |

Les trois premières durées cumulent les gestes de chaque série. Dans les 280 gestes historiques, les durées appliquées et les pics de glissement sont identiques pour A et B, y compris les douze trajectoires modifiées. Dans les 96 nouveaux gestes, l’écart médian en valeur absolue atteint **73,125 ms**. Les durées de B diminuent au maximum de 418,75 ms (`fresh-assisted/25`) et augmentent au maximum de 491,25 ms (`fresh-assisted/53`). Le cumul des durées appliquées augmente de 3,125 s.

Dans ces 96 gestes, le pic de glisse de B diminue 44 fois, reste inchangé 21 fois et augmente 31 fois. L’écart B moins A va de −9,040 mm (`fresh-assisted/84`) à +8,258 mm (`fresh-assisted/70`). Utiliser le filtre « Durées de poussée distinctes » du [rapport](reproduction.md), ou comparer `appliedTicksA`, `appliedTicksB` et les deux colonnes `peakMm` du CSV. Une égalité de temps ne démontre pas à elle seule une égalité des forces à chaque instant.

## Les quatre relevages du protocole

[Journal GetUp](getUp.jsonl.gz) · [Manifeste](getUp.json)

Après deux secondes de station, provoquer une chute avec une poussée de 350 N pendant 0,2 s. Après relevage et retour au calme, appliquer 25 N à 0° pendant cinq secondes dans le même monde. Les quatre directions passent dans les trois configurations. Chaque essai compte exactement une chute volontaire et un relevage, puis une marche continue et un arrêt strict. La commande guidée n’intervient que dans la séquence à 0°. Les trois autres trajectoires sont identiques entre A et B.

| Cap initial | Début du calme après le premier lâcher (s) | Pas A et B | Début du calme après la marche A (s) | B (s) | Intervalles guidés |
|---|---:|---:|---:|---:|---:|
| 0° | 5,24750 | 12 | 1,43500 | 1,43375 | 1 540 |
| 90° | 5,51250 | 14 | 1,16625 | 1,16625 | 0 |
| 180° | 5,99500 | 16 | 1,46500 | 1,46500 | 0 |
| 270° | 5,50250 | 16 | 1,06125 | 1,06125 | 0 |

Le délai est mesuré depuis le lâcher correspondant jusqu’au début de la dernière période calme d’au moins une seconde. Ces quatre séquences sont distinctes des [160 essais de reprise précoce](restart.md), qui utilisent 120 N puis 35 N.

## Six comparaisons historiques indisponibles

| Critère du complément | Effectif requis | Pièce manquante |
|---|---:|---|
| `previousTrialsIdentical` | 34 | Signatures du premier guidage sur 30 commandes et quatre transitions |
| `previousGetUpsIdentical` | 4 | Signatures du premier guidage sur les quatre relevages |
| `previousFixedPushesIdentical` | 2 160 | Signatures du premier guidage sur les poussées fixes |
| `preserveBaselineDirect.diagnostic` | 24 | Liste ordonnée des entrées du diagnostic |
| `preserveBaselineDirect.replication` | 80 | Liste ordonnée des entrées de réplication |
| `preservePullTurns` | 16 | Entrées et signatures attendues des virages en traction |

La révision `11a34a5a019f14d21cc3be19a4e520abfed506d9` indiquée par le complément ne figure pas dans l’[historique accessible](archives.md). Le 20 décembre 2026 à 22 h 49 UTC, une demande directe de cet objet au serveur Git du projet renvoie `upload-pack: not our ref`. Son identifiant et l’empreinte de son fichier de verrouillage ne permettent pas d’en reconstruire l’exécution. Le [lecteur](../../../scripts/p1/criteria.mjs) laisse les six valeurs mesurées à `null`. Le nombre de réussites actuel ne peut pas démontrer une identité avec cette première version.

Deux contrôles isolés restent exécutables avec `npm run test:coordination`. Les [tests de relecture](../../../tests/coordination-replay.test.mjs) retrouvent les trajectoires du témoin au [virage tardif de 31 N](../coordination/late-turn-diagnostic.json) et au [quart de tour de 35 N](../coordination/steering-fall.geste.json). Les deux mondes restent debout, s’arrêtent et comptent zéro intervalle guidé. Ces essais ne reconstituent pas les deux lots complets.
