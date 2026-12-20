# Coordination, vitesse et effets du guidage

[Retour au bilan](README.md) · [Protocole](../coordination/protocol.json) · [Préparation BVH](cmu.md) · [Paires CMU](pairs.csv) · [Commandes](commands.csv) · [Journal](similarity.jsonl.gz) · [Sources](similarity.json)

**La marche satisfait les huit critères de comparaison aux captures humaines. La course reste insuffisamment couverte.** Sur les 30 commandes du protocole, l’erreur angulaire de marche passe de 17,63° à 14,29° (−18,90 %). L’effet a un coût visible sur les contacts entre segments. L’amélioration angulaire ne garantit pas non plus un arrêt dans la distance voulue.

## Groupes et appariement

Le [banc](../../../scripts/p1/similarity.mjs) rejoue les mêmes changements de commande avec `Balance` (A), `GuidedBalance` (B) et le guidage désactivé. Rattrapage adaptatif actif. Deux secondes de préparation, huit secondes d’effort et quatre secondes après relâchement pour les commandes principales. Les 27 tractions appliquent neuf consignes de 0,40 à 1,70 m/s à chacun des trois points (torse et mains). Le déplacement horizontal demandé en mètres est `0,08 + 0,42 × (v − 0,14) / (1,70 − 0,14)` vers +X, à l’origine du segment. Les poussées de 25, 35 et 45 N s’appliquent au torse vers +X. Les quatre transitions gardent leurs propres calendriers. L’exemple de l’atelier reste à part.

Le [lecteur](../../../scripts/p1/compare.mjs) recalcule la similarité à partir des cycles enregistrés et des banques vérifiées. Par commande et par pied, apparier A et B dans l’ordre. Une foulée éligible commence au moins 1,5 s après le début du geste, comporte une seule pose opposée et garde la même allure dans les deux simulations. La course exige 20 ms de suspension continue. Utiliser les vitesses mesurées du centre de masse. Pour chaque sujet de validation, retenir au plus un cycle de même pied et allure à ±0,15 m/s des **deux** vitesses, au plus près de leur moyenne. Aucun miroir ni ajustement de phase. Un cycle humain peut servir plusieurs fois. Le seuil des cycles humains porte sur des cycles distincts.

| Groupe | Sujets | Cycles humains | Foulées A/B | Comparaisons avec un sujet | Couverture |
|---|---:|---:|---:|---:|---|
| Minimum par allure | 3 | 10 | 10 | — | Les trois seuils sont nécessaires |
| Marche initiale | 11 | 69 | 340 | 1 899 | Suffisante |
| Course initiale | 1 | 7 | 189 | 189 | Insuffisante |
| Course supplémentaire seule | 1 | 6 | 161 | 161 | Insuffisante |
| Course initiale et complément | 2 | 13 | 189 | 350 | Insuffisante |

La marche provient de 21 commandes, avec les sujets 16, 26, 32, 37, 69, 91, 111, 120, 136, 139 et 143. Les neuf autres commandes contribuent à la course. Pour ces foulées, A atteint 0,932 à 1,283 m/s et B 0,937 à 1,271 m/s. Le plafond de consigne à 1,7 m/s est inchangé. Le seul sujet initial compatible est le 111. Parmi les [candidats supplémentaires](run-candidates.json), seul le 56 apporte des cycles à la vitesse mesurée. La sélection complémentaire inclut des prises mixtes avec des sauts. Elle fournit une borne exploratoire. Les effectifs de la banque initiale et le verdict restent séparés de cette analyse.

Une [seconde recherche](cmu.md#deuxième-recherche-sur-les-descriptions-accolées) sur 24 prises omises par la recherche de mots entiers ne fournit aucune référence à ajouter. Les cycles indépendants observés dans ce lot sont tous au-dessus de 3,78 m/s.

### Vérifier les paires

Le [tableau des paires](pairs.csv) contient 2 249 lignes. Sélectionner `sample=primary` pour les 1 899 comparaisons de marche et les 189 de course initiales, `sample=supplement` pour les 161 comparaisons de course supplémentaires. La sélection `inPooled=true` retrouve les 350 comparaisons de course du regroupement sans dupliquer de ligne. Une foulée simulée est identifiée par la commande, le pied et le rang `index`, attribué avant d’exclure le démarrage. Une référence humaine est identifiée par `record`, `foot` et `start`.

Le [contre-calcul](../../../scripts/p1/pair-audit.mjs) regroupe les références par sujet, vérifie les deux distances de vitesse et trie les références admissibles. Il exige le même choix que l’atelier. Il recalcule les corrélations sur signaux centrés et les erreurs par ligne. La racine de la moyenne des carrés de `rmseRadA` ou `rmseRadB` redonne le résultat global de l’allure. Les écarts absolus de durée et de corrélation prennent la moyenne simple des valeurs définies. Les deux méthodes concordent à moins de 10⁻¹⁰ avant arrondi.

## Les huit critères

Calcul effectué avant arrondi. L’erreur angulaire est la racine de la moyenne des carrés sur 21 axes, 101 instants de phase et toutes les comparaisons retenues. Les erreurs de corrélation bras-jambe et épaules-bassin ainsi que l’erreur de durée sont des écarts absolus moyens aux références. Pour les asymétries, les à-coups articulaires non filtrés et la glisse, prendre la moyenne des essais ayant au moins une paire pour l’allure. Le pic par essai de glissement chargé porte sur 0,5 s. Les seuils de course ci-dessous restent descriptifs faute de couverture.

| Mesure | Condition | Marche A | Marche B | Marche | Course A | Course B | Seuil de course |
|---|---|---:|---:|---|---:|---:|---|
| Erreur angulaire (rad) | B ≤ 0,90 A | 0,307629 | 0,249481 | Atteint | 0,340930 | 0,327265 | Manqué |
| Bras-jambe | B < A | 0,285791 | 0,152626 | Atteint | 0,204947 | 0,129392 | Atteint |
| Épaules-bassin | B < A | 1,177750 | 0,504127 | Atteint | 0,263780 | 0,273011 | Manqué |
| À-coups (rad/s³) | B < A | 13 288,13 | 10 636,49 | Atteint | 33 145,59 | 33 630,29 | Manqué |
| Durée (s) | B ≤ A | 0,786689 | 0,776575 | Atteint | 0,432602 | 0,434011 | Manqué |
| Asymétrie temporelle | B ≤ A | 0,002118 | 0,001894 | Atteint | 0,008654 | 0,008820 | Manqué |
| Asymétrie spatiale | B ≤ A | 0,014457 | 0,014041 | Atteint | 0,028638 | 0,029652 | Manqué |
| Pic de glisse (mm) | B ≤ A | 9,10236 | 8,46769 | Atteint | 13,86196 | 14,14483 | Manqué |

Le rapport B/A de l’erreur angulaire est de 0,81098 en marche et de 0,95992 en course. Même avec le complément, l’erreur de course passerait de 0,358868 à 0,344967 rad. Seul l’écart bras-jambe atteindrait son seuil. Les valeurs par axe, les effectifs et tous les critères figurent dans `similarity.primary` et `similarity.supplement` de [results.json](results.json).

## Arrêts et chutes

| Série | Commandes | Chutes A / B | Arrêts réussis A / B | Intervalles guidés B |
|---|---:|---:|---:|---:|
| Tractions et poussées principales | 30 | 0 / 0 | 15 / 15 | 197 284 |
| Transitions | 4 | 0 / 0 | 1 / 1 | 27 801 |
| Exemple | 1 | 0 / 0 | 1 / 1 | 10 298 |

Les 35 trajectoires et les cycles du guidage désactivé sont identiques à A. B est actif au moins une fois sur chacun des 35 gestes. Aucune réussite d’arrêt ne change de camp. Les 15 tractions à partir de 1 m/s de consigne échouent exclusivement sur l’excursion du centre de masse après relâchement, limitée à 0,35 m. Elle vaut 0,392 à 0,746 m dans A et 0,364 à 0,747 m dans B. Même cause pour `transition/1`, `transition/2` et `transition/3`. Seule `transition/0` satisfait tous les critères d’arrêt. Les trois poussées réussissent. Les [lignes par commande](commands.csv) répètent les valeurs physiques pour chaque allure. Compter une seule fois chaque identifiant.

## Quand les contacts et les saturations apparaissent

[Exemple dans l’atelier](../../mujoco/coordination.md#exemple-mesuré-le-20-décembre-2026) · [769 plages datées](example.csv)

Sur cette traction de la main gauche, l’erreur de marche passe de 17,62° à 14,04° et la glisse de 24,55 à 23,42 mm. L’asymétrie de durée monte de 0,08 à 0,66 %, celle de longueur de 0,58 à 3,16 %. Les contacts du mannequin guidé occupent **1 950 intervalles**, dont **1 480** coïncident avec la saturation d’au moins un moteur. Une réaction entre deux segments supérieure à 0,1 N suffit pour le contact. Une saturation est l’événement indiqué par le solveur pour un moteur. Les nombres suivants sont les unions des intervalles, sans double compte en cas de simultanéité.

| Depuis la prise | Consigne | Contacts B | Saturations A | Saturations B | Les deux dans B |
|---|---|---:|---:|---:|---:|
| 0 à 7 s | 31,5 cm | 1 569 | 3 061 | 3 569 | 1 333 |
| 7 à 10 s | 50 cm | 67 | 1 931 | 2 002 | 50 |
| 10 à 12 s | 18 cm | 296 | 725 | 703 | 81 |
| 12 à 16 s | Relâché | 18 | 92 | 126 | 16 |
| **Total** | | **1 950** | **5 809** | **6 400** | **1 480** |

Aucun contact entre segments dans A. Dans B, la main droite touche la cuisse droite (`5-13`) pendant 1 916 intervalles répartis en 110 plages entre 1,2175 et 12,02375 s, et le bassin (`4-13`) pendant 34 intervalles en trois plages entre 8,3275 et 9,45875 s. Les premières saturations apparaissent à 0,15 s dans les deux mondes. La dernière plage se termine à 12,345 s dans A et 12,27125 s dans B. Dans B, les deux moteurs de hanche sur X occupent respectivement 1 372 et 1 398 intervalles, les deux chevilles sur Y 1 227 et 1 095. Le [fichier des plages](example.csv) donne le moteur ou la paire de segments et les bornes, fin exclue. `start` et `end` incluent les 1 600 intervalles de préparation. `fromS` et `toS` prennent la prise pour origine.

### Les deux mains et le torse

Pour chaque point, les deux premières colonnes sont l’erreur de marche sur les commandes appariées. Les quatre dernières comptent les gestes où B dépasse A, sur les neuf tractions du point, toutes vitesses confondues.

| Point de traction | Erreur A (rad) | Erreur B (rad) | Asymétrie de durée ↑ | Asymétrie de longueur ↑ | Contacts ↑ | Saturations ↑ |
|---|---:|---:|---:|---:|---:|---:|
| Torse | 0,312277 | 0,225496 | 6/9 | 2/9 | 9/9 | 6/9 |
| Main droite | 0,306981 | 0,261948 | 6/9 | 7/9 | 9/9 | 3/9 |
| Main gauche | 0,307123 | 0,260362 | 6/9 | 4/9 | 9/9 | 3/9 |

Les contacts augmentent sur **les 27 tractions**, avec zéro intervalle en A pour chacune. L’augmentation des asymétries dépend du point et de la consigne. Les décomptes de hausses et la moyenne du protocole répondent à deux questions différentes. Une moyenne peut diminuer quand plusieurs petites hausses s’accompagnent de baisses plus grandes. Les résultats décrivent la comparaison des commandes sur ces gestes, sans isoler un lien de cause à effet entre contact et erreur angulaire.
