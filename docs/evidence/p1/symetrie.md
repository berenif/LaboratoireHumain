# Symétrie gauche-droite

[Bilan P1](README.md) · [Plan](plan.json) · [Banc de réflexion](../../../scripts/p1/symmetry.mjs) · [Journal](symmetry.jsonl.gz) · [Comparaisons](symmetry.csv) · [Toutes les poses](placements.csv) · [Sources et empreintes](symmetry.json)

**Les sept départs du même pied s’expliquent par la préférence gauche de la commande.** Sur les 180 couples, refléter la pose et les charges en plus de la poussée laisse ces sept départs inchangés. Dans le banc, inverser aussi la préférence de départ suffit pour obtenir 180 premiers pieds opposés. Les 10 358 poses sont alors en miroir, aux mêmes intervalles de décollage, de toucher et de recharge. La version distribuée reste inchangée.

## Les cinq conditions

Reprendre dans leur ordre les 360 poussées de la [réserve longue](../mouvement/marches.json). Deux directions complémentaires à 360° forment un couple. L’intensité, la durée et l’orientation du mannequin sont identiques dans le couple. Chaque essai commence par deux secondes de station, avec `Balance`, sans adaptation ni guidage CMU. L’effort au torse et les quatre secondes après lâcher gardent la durée du banc initial. Le premier intervalle de poussée vaut zéro.

| Condition | État au départ | Effort | Premier pied attendu par rapport à la référence |
|---|---|---|---|
| `original` | Station initiale | Direction du premier membre du couple | Référence |
| `opposite` | Station initiale | Direction du second membre | Opposé |
| `mirror` | Réflexion dans le plan sagittal | Direction du second membre | Opposé |
| `mirrorTie` | Même réflexion | Même effort, préférence de départ inversée en cas d’égalité | Opposé |
| `translated` | Translation de +0,37 m en X et −0,23 m en Y | Direction du premier membre | Même pied |

La réflexion échange les appuis et leurs charges. Elle transforme la pose, le quaternion de base, les vitesses, les accélérations conservées par le solveur, les commandes et la mémoire du contrôleur. La rotation libre est locale, les translations sont exprimées dans le monde. Les indices des moteurs et des coordonnées viennent du modèle. La [relecture](../../../scripts/p1/symmetry-report.mjs) contrôle la correspondance par nom d’articulation et par signe. Le banc vérifie aussi les positions et vitesses de chaque corps après mise à jour cinématique, avant d’appliquer la force.

Le choix initial dépend d’abord de la composante latérale de la direction unitaire dans le repère du corps. Sa valeur absolue doit dépasser 0,05. À défaut, le pied allégé peut partir si `ease > 0.20` et `|load| > 0.06`. Sinon, sans pied précédent, la [commande](../../../web/mujoco/balance.js) choisit le gauche. La variante `mirrorTie` prend le droit dans ce dernier cas. La règle d’alternance après un pas reste identique. Ce changement est limité au banc. La catégorie `tie` désigne le recours à la préférence par défaut, même si les charges physiques ne sont pas strictement égales.

## Résultats des 180 couples

Les **900 essais** passent les critères de marche continue et d’arrêt strict, sans chute. Pour les deux conditions initiales, les 360 relectures retrouvent les pieds, les trois dates de chaque pose et les verdicts de la réserve longue. Les écarts aux pics archivés restent inférieurs à 10⁻⁹ mm. Les [51 815 poses](placements.csv) comprennent les cinq conditions, dont les témoins.

| Comparaison avec l’original | Premier pied attendu / 180 | Couples avec toutes les dates identiques | Rangs appariés | Sans partenaire | Côté inattendu | Touchers au même instant |
|---|---:|---:|---:|---:|---:|---:|
| Effort seul | 173 | 0 | 10 344 | 54 | 414 | 308 |
| État et effort | 173 | 173 | 10 357 | 1 | 385 | 9 980 |
| Avec préférence inversée | 180 | 180 | 10 358 | 0 | 0 | 10 358 |
| Translation | 180 | 180 | 10 358 | 0 | 0 | 10 358 |

La comparaison des dates inclut les rangs de côté inattendu. Un couple sans partenaire pour un seul rang ne peut pas avoir toutes les dates identiques. Les écarts de temps ci-dessous portent sur les touchers appariés, les écarts de glisse sur les 180 paires de pics.

| Comparaison | Écart médian de toucher (ms) | Maximum (ms) | Écart médian de pic (mm) | Maximum (mm) | Même début de fenêtre / 180 |
|---|---:|---:|---:|---:|---:|
| Effort seul | 20 | 1 325 | 1,36354 | 6,69798 | 77 |
| État et effort | 0 | 57,5 | 4,39 × 10⁻¹² | 0,97670 | 175 |
| Avec préférence inversée | 0 | 0 | 4,29 × 10⁻¹² | 2,57 × 10⁻¹⁰ | 180 |
| Translation | 0 | 0 | 3,83 × 10⁻¹² | 9,18 × 10⁻¹¹ | 180 |

L’écart maximal de **6,69798 mm** sous inversion de l’effort seul correspond à `long/272-273`. Le pic passe de 25,91145 à 19,21347 mm. Quand la pose et les charges sont aussi réfléchies, le second pic atteint 25,91145 mm au pied opposé. Ainsi, l’écart initial de ce couple tient à la comparaison de deux poussées depuis la même station asymétrique. Sur l’ensemble des couples, les petits écarts résiduels du miroir complet sont du même ordre que ceux du témoin en translation. Les dates coïncident à la résolution de 1,25 ms. Cette observation ne garantit pas une symétrie analytique pour toute condition initiale.

### Les sept préférences par défaut

Pour ces sept couples, la composante latérale absolue à la décision reste inférieure à 0,039, et la valeur absolue de `load` à 0,033. Les deux seuils de choix latéral ou par allègement ne sont jamais franchis. Les deux poussées partent à gauche, même après échange des charges. Sur les 173 autres couples, la composante latérale dépasse 0,05. La variante de préférence ne change alors aucun octet de la signature de trajectoire de `mirror`.

| Couple | Direction initiale (°) | Force (N) | Poses de référence | Poses avec état et effort réfléchis | Écart maximal de toucher (ms) | Écart de pic (mm) |
|---|---:|---:|---:|---:|---:|---:|
| `long/4-5` | 1,5685 | 35 | 49 | 49 | 42,50 | 0,59268 |
| `long/14-15` | 1,3321 | 40 | 46 | 46 | 13,75 | 0,00839 |
| `long/336-337` | 178,6878 | 35 | 52 | 52 | 21,25 | 0,75582 |
| `long/340-341` | 179,9825 | 35 | 51 | 50 | 13,75 | 0,97670 |
| `long/342-343` | 177,8044 | 35 | 61 | 61 | 57,50 | 0,88066 |
| `long/346-347` | 178,7835 | 40 | 59 | 59 | 12,50 | 0,82286 |
| `long/354-355` | 178,9718 | 45 | 70 | 70 | 7,50 | 0,46371 |

Pour `long/340-341`, les deux premiers touchers ont lieu au même instant, tous deux à gauche. Avec l’état et l’effort réfléchis, la série contient une pose de moins. Après inversion de la préférence, elle retrouve les 51 dates et le pied opposé à chaque rang. `npm run replay:p1 -- long/340-341` [rejoue les cinq conditions](reproduction.md#rejouer-une-entrée).

## Exemple à 1,5685°

Pour `long/4-5`, le corps est orienté à 90°. Poussée de 35 N pendant 19,9075 s. Juste avant l’effort, les charges droite et gauche valent 196,47 et 204,05 N. La réflexion les échange. À l’intervalle 40, la composante latérale vaut environ ±0,02737. La commande initiale utilise sa préférence par défaut dans les cinq conditions.

| Condition | Premier pied | Décollage | Toucher | Charge confirmée | Pic de glisse (mm) |
|---|---|---:|---:|---:|---:|
| Original | Gauche | 48 | 190 | 230 | 11,72755 |
| Effort seul | Gauche | 48 | 191 | 231 | 10,98197 |
| État et effort | Gauche | 48 | 191 | 231 | 11,13487 |
| Avec préférence inversée | Droit | 48 | 190 | 230 | 11,72755 |
| Translation | Gauche | 48 | 190 | 230 | 11,72755 |

Les cinq essais comptent 49 poses et réussissent la marche et l’arrêt. À état et effort réfléchis, inverser le départ rétablit le pied opposé et avance le premier toucher de 1,25 ms.

## Lire les dates et la glisse

Les dates sont entières à 800 Hz. Le [compteur](../../../scripts/p1/steps.mjs) garde le début de la séparation (`lift`), le premier toucher (`touch`) et la borne de fin des 40 intervalles de recharge au-dessus de 30 N (`loaded`). Les poses sont comparées par rang depuis le début du geste, y compris les poses après relâchement. Aucun décalage n’est optimisé. Les rangs sans partenaire restent comptés dans `missing`. Dans [placements.csv](placements.csv), `rank` commence à 1, `foot` vaut 7 à droite et 10 à gauche. Les distances sont en mètres.

[Symmetry.csv](symmetry.csv) donne quatre comparaisons par couple. `degrees` et `yaw` sont la direction relative et le cap du mannequin de l’original, en degrés. `firstTouch` et `maxTouch` désignent des écarts absolus en intervalles. `peakTick` et `originalPeakTick` datent le début de la fenêtre de 400 intervalles qui maximise le cumul de glisse sous charge. L’écart de glisse est la différence absolue entre les deux pics, même si leurs fenêtres diffèrent.
