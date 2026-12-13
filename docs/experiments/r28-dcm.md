# Vérification a posteriori de la composante divergente

## Protocole de lecture

Hypothèse soumise à la série B déjà exécutée. Le moment de traction devrait diminuer l’erreur d’un pendule à pression constante tant que la main est tirée. Un maintien de cette perturbation au-delà du lâcher devrait en revanche dégrader la prévision. Il faut aussi comparer au maintien de la composante divergente (déplacement prédit nul). Le diagnostic ne change ni les commandes ni les verdicts. Les cas réservés du protocole restent exclus de cette première lecture.

Budget de zéro intégration MuJoCo réelle ou prédictive. Pour chaque trajectoire terminée, 4 800 origines au plus et trois durées d’extrapolation algébrique, 50, 100 et 200 ms. L’erreur primaire est la moyenne des distances horizontales en mm sur les mêmes fenêtres glissantes, avant le lâcher, à cheval sur le lâcher et après. Les 200 premières ms après le lâcher sont également isolées afin que le repos prolongé ne masque pas les transitoires.

La seconde vérification porte sur la pression de maintien requise à 0,5 s de saisie, juste avant le lâcher, au lâcher et 100 ms après. On compare le signe de sa marge dans l’enveloppe convexe réelle des contacts et l’issue du maintien à deux pieds. Un point intérieur ne suffit pas à démontrer la réalisation des efforts par les moteurs.

```sh
node scripts/r28-dcm.mjs ../preuves/B ../preuves/dcm-B
```

Utiliser un chemin de sortie neuf. Le programme peut relire tout registre produit par `r28-lab.mjs`.

## Calcul

En horizontal, pour le centre de masse c, sa vitesse v, le point de saisie a et la force appliquée F, on pose

```text
ω = √(g / c_z)                     ξ = c_xy + v_xy / ω
β = (a_z F_xy − (a_xy − c_xy) F_z) / (mg)
Δξ(τ) ≈ (exp(ωτ) − 1) (ξ + β − p)
```

Le centre de pression p est la moyenne des points de contact des pieds pondérée par leurs normales. On fige p, ω et β à l’origine de chaque fenêtre. Le calcul sans moment fixe β à zéro. Le dernier témoin prédit Δξ nul. La référence à l’arrivée est la variation de ξ mesurée, avec la hauteur réelle à chaque extrémité. Le pendule ignore les changements de hauteur, la variation du moment cinétique et la redistribution future des charges. Il n’anticipe pas le lâcher.

La pression requise pour un ξ stationnaire est ξ + β. Sa marge signée vaut la distance au bord du polygone des contacts plantaires de charge individuelle >0,1 N, positive à l’intérieur. Segment et point n’offrent aucune marge positive. Le calcul ne garantit ni les couples disponibles ni le respect du frottement.

## Résultats B

Les 31 trajectoires donnent 357 579 fenêtres utilisables, les deux extrémités strictement avant l’arrêt de commande. Exclusion de 280 fenêtres recouvrant un intervalle sans audit réussi et de 160 sans pression initiale définie (charge totale ≤1 N). Les fenêtres qui se recouvrent ne constituent pas des répétitions indépendantes. Chaque fenêtre contribue avec le même poids. Les essais coupés tôt sont donc moins représentés.

Erreurs moyennes en mm, avec les durées **50 / 100 / 200 ms** dans chaque case.

| Origine et arrivée | ξ constant | Pression seule | Pression et moment |
|---|---:|---:|---:|
| Jusqu’au lâcher inclus | 2,82 / 5,55 / 10,70 | 12,60 / 27,49 / 66,23 | 1,01 / 2,72 / 9,02 |
| De part et d’autre du lâcher | 6,36 / 10,59 / 19,42 | 11,18 / 23,51 / 59,33 | 4,28 / 6,74 / 12,69 |
| À partir du lâcher | 1,37 / 2,41 / 3,58 | 1,05 / 2,10 / 4,37 | 1,05 / 2,10 / 4,37 |
| Dont les origines dans les 200 premières ms après lâcher | 6,63 / 12,75 / 23,62 | 4,16 / 9,91 / 27,50 | 4,16 / 9,91 / 27,50 |

**Sensibilité à l’audit.** En retirant entièrement Q08 et T10, les 29 trajectoires dont tous les intervalles sont audités confirment l’intérêt du moment avant lâcher. À 100 ms, erreur de 2,61 mm contre 27,29 sans moment et 5,14 à ξ constant. Sur les fenêtres franchissant le lâcher, l’avantage sur ξ constant disparaît (4,94 contre 4,92 mm). Pour les origines dans les 200 premières ms après lâcher, extrapoler à 200 ms donne 14,36 mm contre 8,36 à ξ constant. Ces écarts ne justifient pas de décider un pas sur cette seule extrapolation.

Les neuf essais de station seule placent ξ + β dans le polygone aux quatre instants retenus. Sept satisfont les contrôles. S10 et N30S retrouvent le calme mais sont rejetés pour saturation et dérive. Sur D08, à 3,78375 s, juste avant arrêt, les deux normales atteignent 345,21 et 38,34 N. La pression de maintien requise se situe déjà 49,16 mm hors du polygone. Une pression intérieure à 0,5 s (+77,54 mm) ne prédisait pas cette dégradation après un changement d’appui.

`marges.csv` conserve les mesures ponctuelles et `dcm.json` les empreintes des traces, les cas absents, les vecteurs en mm à des instants repères et les erreurs par groupe et trajectoire. Les moyennes de sensibilité emploient les champs `results[].errorsMM` filtrés par `qualifiedNumerics` et pondérés par `n`. Le groupe `earlyAfter` est inclus dans `after`.
