# Apport du deuxième pas

[Retour au bilan](README.md) · [Plan initial](plan.md) · [Compléments datés](supplements.md) · [192 observations](second.csv) · [Journal des 64 impulsions](second.jsonl.gz) · [Sources](second.json)

**Autoriser un nouveau départ après réception fait passer les arrêts stricts de 35 à 59 sur 64, et les chutes de 23 à 4.** Les 24 gains comprennent les 19 chutes évitées. Aucune réussite n’est perdue. Le contrôleur libre donne les mêmes verdicts individuels que la commande limitée à un nouveau départ. Le point commun est la possibilité de reprendre l’appui. Le nombre de poses finalement comptées diffère.

## Comparaison à histoire égale

Le [banc](../../../scripts/p1/second.mjs) part de deux secondes debout. Quatre impulsions au torse sont croisées avec les 16 angles du plan. Toutes les forces sont imposées dans le repère du monde, sans assistance ni adaptation. La fenêtre se termine quatre secondes après la fin de la poussée. Les 64 premières réceptions sont confirmées entre les intervalles 161 et 200, sans commande de pas encore en cours à ce moment.

- **Libre (`unmodified`).** Commande de référence. Une quatrième exécution sans lecture des normales prévues produit la même trajectoire sur tous les intervalles.
- **Maintien (`hold`).** Après la première pose confirmée par l’observateur, empêcher les nouveaux départs de rattrapage et de rapprochement. L’équilibre, le solveur et les contacts avec le sol restent actifs. Aucun pied n’est fixé à une position.
- **Un départ de plus (`only`).** Complément exploratoire. Autoriser la première commande suivante puis fermer la même possibilité. Les 64 essais comportent deux commandes en tout. Le préfixe reste identique à la suite libre jusqu’à la fin du second mouvement commandé.

Les trois mondes donnent la même signature de trajectoire jusqu’à la réception, les mêmes charges à cet instant et le même effort. La décision peut intervenir à partir de l’intervalle suivant. Le [lecteur](../../../scripts/p1/second-report.mjs) retrouve aussi l’empreinte des trois exécutions du plan initial, avant ajout de la condition limitée. Le comptage des placements repose sur la physique et ignore les phases annoncées par le contrôleur.

| Impulsion · 16 angles | Maintien · arrêts / chutes | Un départ de plus · arrêts / chutes | Libre · arrêts / chutes |
|---|---:|---:|---:|
| 100 N, 160 intervalles | 12 / 3 | 16 / 0 | 16 / 0 |
| 100 N, 143 intervalles | 13 / 2 | 15 / 0 | 15 / 0 |
| 100 N, 177 intervalles | 5 / 9 | 14 / 2 | 14 / 2 |
| 112 N, 159 intervalles | 5 / 9 | 14 / 2 | 14 / 2 |
| **Ensemble** | **35 / 23** | **59 / 4** | **59 / 4** |

Les quatre chutes communes aux deux suites avec reprise surviennent à 90° et 270° pour les deux dernières impulsions du tableau. À 0° pour 100 N et 143 intervalles, les trois politiques retrouvent le calme mais échouent aux seuils de dérive de 50 mm. Le maximum est de 50,80 mm en maintien et 50,56 mm dans les deux autres suites.

## Ce que mesure le second placement

| Mesure sur les 64 impulsions | Maintien | Un départ de plus | Libre |
|---|---:|---:|---:|
| Deux placements confirmés ou plus | 0 | 45 | 60 |
| Dernière seconde calme | 41 | 60 | 60 |
| Durée calme finale médiane (s) | 2,278 | 3,227 | 2,837 |
| Chutes après la première pose | 23 | 4 | 4 |
| Relevages achevés dans la fenêtre | 0 | 1 | 1 |
| Chutes supplémentaires après une première chute | 0 | 0 | 0 |
| Essais avec choc entre segments | 23 | 4 | 4 |
| Intervalles avec choc entre segments | 17 311 | 3 011 | 3 011 |
| Essais avec appui autre que le pied | 23 | 4 | 4 |
| Intervalles avec autre appui | 43 467 | 6 281 | 6 281 |
| Trajet cumulé des origines chargées, médiane (mm) | 42,44 | 24,55 | 25,22 |
| Glisse cumulée, médiane (mm) | 40,54 | 26,93 | 27,05 |
| Trajet cumulé avant chute ou autre appui, médiane (mm) | 30,51 | 24,55 | 25,22 |
| Glisse cumulée avant chute ou autre appui, médiane (mm) | 29,62 | 26,93 | 27,05 |
| Erreur absolue moyenne de normale, médiane (N) | 3,85 | 3,83 | 3,90 |
| Pic d’erreur absolue de normale, médiane (N) | 53,88 | 164,84 | 172,74 |

Les contacts, trajectoires cumulées et normales portent sur la fenêtre après première réception. Un contact exige plus de 0,1 N. Une somme d’intervalles prend l’union des contacts de la catégorie. Par pied chargé au-dessus de 30 N, le trajet somme les distances horizontales de l’origine du pied, la glisse celles des points matériels au contact pondérées par leurs charges. Additionner les pieds avant de prendre la médiane des essais. Un relevage et une chute peuvent allonger le trajet, d’où les deux lignes limitées à la période debout. L’arrêt strict emploie la dérive **maximale depuis chaque mise en charge**, distincte de ces cumuls.

La normale prévue est la composante verticale du dernier torseur d’appui résolu, zéro pour un pied absent de la liste d’appui. L’écart absolu porte sur la réaction mesurée du même intervalle. Sa moyenne divise la somme des deux pieds par deux fois le nombre d’intervalles résolus. Les intervalles sans solution, dont ceux de GetUp, restent hors du calcul. Les reprises réduisent le trajet médian tout en augmentant fortement le pic médian d’erreur de normale.

### Témoin à 180°

Pour 100 N pendant 160 intervalles, la première pose est confirmée à 183. La deuxième commande débute à 188 et la pose est confirmée à 375. Le temps zéro est celui de la poussée, à 800 Hz.

| Suite | Poses | Trajet / glisse après réception (mm) | Premier signal de chute | Calme final (s) | Arrêt |
|---|---:|---:|---:|---:|---|
| Maintien | 1 | 698,97 / 482,94 | 859 | 0 | Échec |
| Un départ de plus | 2 | 19,49 / 19,08 | Aucun | 3,29375 | Réussi |
| Libre | 3 | 21,93 / 21,21 | Aucun | 2,93250 | Réussi |

Le troisième placement de la suite libre n’est donc pas nécessaire pour réussir ce cas sous la même poussée. Ces résultats ne démontrent pas qu’aucune autre stratégie de maintien ou de transfert ne pourrait réussir.

## Huit gains sans deuxième pose comptée

[Les 567 séparations](flights.csv) · [Journal indépendant](flights.jsonl.gz) · [Sources](flights.json) · [Recomptage](../../../scripts/p1/flight-report.mjs)

Dans la suite limitée, **16 des 24 gains** comportent une deuxième pose confirmée. Pour 11 de ces 16 gains, la séparation du pied a déjà commencé avant la confirmation du premier appui. Les huit autres gains demandent de regarder les séparations rejetées. Un [second observateur](../../../scripts/p1/flights.mjs) retrouve les mêmes 64 trajectoires intégrales sans instrumentation des normales prévues et les mêmes 109 placements confirmés, pied et dates compris.

Un épisode commence quand la semelle est au-dessus du sol et la charge sous 1 N. Le compteur exige 40 intervalles consécutifs de garde à 8 mm ou plus, un soutien opposé supérieur à 1 N pendant toute la séparation, un déplacement horizontal d’au moins 30 mm et une recharge continue de 40 intervalles au-dessus de 30 N. Une nouvelle séparation interrompt la candidature de la précédente. Les dates sont des indices d’intervalle depuis la poussée.

| Angle · N · durée | 1ʳᵉ réception | Levée | Commande | Toucher | Trajet (mm) | Garde ≥ 8 mm (int.) | Recharge > 30 N (int.) |
|---|---:|---:|---:|---:|---:|---:|---:|
| 165° · 100 · 160 | 169 | 164 | 174 | 311 | 296,18 | 85 | 6 |
| 165° · 100 · 177 | 169 | 164 | 174 | 309 | 326,23 | 81 | 5 |
| 195° · 100 · 177 | 174 | 177 | 179 | 318 | 323,16 | 86 | 3 |
| 217° · 100 · 177 | 182 | 187 | 187 | 314 | 278,99 | 74 | 5 |
| 143° · 112 · 159 | 184 | 182 | 185 | 321 | 308,57 | 84 | 3 |
| 165° · 112 · 159 | 161 | 159 | 166 | 300 | 324,52 | 80 | 5 |
| 195° · 112 · 159 | 165 | 162 | 170 | 308 | 326,41 | 84 | 6 |
| 217° · 112 · 159 | 178 | 177 | 183 | 315 | 294,78 | 79 | 4 |

Pour ces huit gains, le premier mouvement du pied commandé satisfait la garde, le soutien et le trajet. La charge ne tient que 3 à 6 intervalles consécutifs avant une brève séparation supplémentaire. Cette dernière mesure au plus 0,68 mm de haut et 8,10 mm de déplacement horizontal, puis la recharge tient 40 intervalles. Aucun des deux épisodes ne satisfait toutes les conditions. Six de ces huit premières levées commencent avant la réception. Le gain s’attribue donc à la **politique autorisée après la réception**. Le seul comptage des poses ne suffit pas pour l’expliquer.
