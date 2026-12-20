# Symétrie gauche-droite

[Bilan P1](README.md) · [Plan](plan.json) · [Banc de réflexion](../../../scripts/p1/symmetry.mjs) · [Journal](symmetry.jsonl.gz) · [Comparaisons](symmetry.csv) · [Toutes les poses](placements.csv)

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
