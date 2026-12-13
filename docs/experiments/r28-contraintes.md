# R28 · Quel effort manque en premier ?

**Sur D05, D08 et D10, le moteur de flexion de la cheville droite atteint 20 N·m en premier.** Le centre de pression demandé est encore dans le polygone des contacts. Aucun point chargé n'a encore épuisé sa marge de frottement. Le report de poids augmente la normale droite alors que la traction de la main impose un moment vers l'avant. Les deux appuis offrent alors des possibilités de répartition que le transfert réduit. D09, vers +30°, suit une autre séquence.

## Chronologie depuis la saisie

Toutes les dates sont en secondes. Le premier rejet du tableau est le franchissement d'une limite physique R26, indépendamment de la commande et du verdict final du geste. L'arrêt est le premier intervalle sans commande. La chute réutilise le critère R26 de hauteur ou d'orientation du torse. Le contact hors pied est mesuré séparément.

| Cas | Premier moteur à la limite | Première arête de friction | Première sortie du CoP demandé | Première butée | Premier rejet physique | Arrêt | Chute | Contact hors pied |
|---|---:|---:|---:|---:|---|---:|---:|---:|
| D01 | 1,5025 | 1,515 | — | — | — | — | — | — |
| D02 et D03 | — | — | — | — | — | — | — | — |
| D05 | 0,75125 | 1,3525 | 1,7575 | 1,555 | Saturation à 1,00125 | 1,9775 | 2,3575 | 2,50375 |
| D07 | 2,8075 | 1,58625 | 2,705 | — | — | — | — | — |
| D08 | 0,80375 | 1,43125 | 1,8775 | 3,30875 | Saturation à 1,05375 | 3,785 | 4,28625 | 4,2575 |
| D09 | 2,0775 | 1,64875 | 2,06625 | 2,1125 | Amplitude à 2,1125 | — | — | — |
| D10 | 0,9675 | 1,33375 | 1,725 | 2,75625 | Saturation à 1,2175 | 2,6825 | 3,1125 | 3,185 |

Une arête de friction atteinte localement est compatible avec la poursuite du mouvement. On utilise les tangentes de chaque contact MuJoCo, avec la somme des deux efforts tangentiels absolus divisés chacun par le produit de son coefficient de frottement et de la normale. On relève la première valeur ≥ 1 − 10⁻⁸ sur un point d'au moins 1 N. La sortie du CoP est une distance de plus de 0,1 mm à l'enveloppe convexe des points des pieds chargés à plus de 0,1 N. Ce sont deux repères de diagnostic. Les critères de qualification restent ceux de R26. Le CoP mesuré est le barycentre des normales des pieds. On associe l'état initial et la commande à la réaction résolue sur le même intervalle de 1,25 ms.

Avant le premier plafonnement moteur, la fraction maximale de la pyramide utilisée atteint 41,7 % sur D05, 56,6 % sur D08 et 75,8 % sur D10. Les marges articulaires minimales sont encore de 3,61°, 3,32° et 2,33°. D09 sollicite au contraire une arête de friction du pied gauche, puis demande un CoP extérieur et sature d'abord la hanche droite. Son retour debout laisse intact le rejet pour amplitude et pour saturation.

## Les 100 ms de part et d'autre du premier plafonnement

Couple demandé puis transmis à la cheville droite en N·m. La colonne des normales donne les valeurs droite et gauche en N. Les deux abscisses du CoP sont en mm monde. Les vecteurs de vitesse du centre de masse et de moment cinétique autour de celui-ci suivent les axes X, Y, Z en m/s et kg·m²/s.

| Cas et instant | Couple | Normales | X demandé / mesuré | Vitesse | Moment cinétique |
|---|---:|---:|---:|---|---|
| D05 −100 ms | 14,59 / 14,59 | 179 / 221 | 61,04 / 60,94 | 0,015 · −0,107 · 0,004 | 0,841 · −0,266 · −0,018 |
| D05 à 0,75125 s | 20,06 / 20 | 271 / 129 | 59,26 / 58,97 | 0,012 · −0,109 · 0,000 | 0,796 · −0,214 · 0,022 |
| D05 +100 ms | 23,03 / 20 | 312 / 85 | 60,27 / 52,42 | 0,018 · −0,081 · −0,010 | 0,603 · −0,171 · 0,058 |
| D08 −100 ms | 16,15 / 16,15 | 246 / 155 | 45,03 / 44,95 | 0,014 · −0,112 · 0,002 | 0,851 · −0,255 · 0,000 |
| D08 à 0,80375 s | 20,03 / 20 | 330 / 71 | 43,56 / 43,34 | 0,011 · −0,101 · −0,001 | 0,714 · −0,171 · 0,029 |
| D08 +100 ms | 21,29 / 20 | 348 / 52 | 45,13 / 41,60 | 0,012 · −0,070 · −0,006 | 0,485 · −0,098 · 0,044 |
| D10 −100 ms | 19,56 / 19,56 | 384 / 18 | 38,06 / 37,97 | 0,009 · −0,085 · −0,002 | 0,562 · −0,108 · 0,032 |
| D10 à 0,9675 s | 20,01 / 20 | 373 / 28 | 39,27 / 39,14 | 0,007 · −0,055 · −0,003 | 0,374 · 0,000 · 0,038 |
| D10 +100 ms | 21,87 / 20 | 344 / 53 | 44,36 / 39,23 | 0,008 · −0,039 · −0,011 | 0,340 · −0,051 · 0,045 |

Après 100 ms, les écarts en X de 7,84, 3,53 et 5,13 mm sont cohérents avec les couples manquants de 3,03, 1,29 et 1,87 N·m pour une charge totale voisine de 400 N. Ce constat est local. La saturation brève sur D01 dure 40 ms et le pas réussit. La seule apparition d'une borne active ne prédit donc pas l'échec.

## Rotation du porteur et glissement

Pour chaque point de contact de position monde p, on calcule les coordonnées locales r = Rᵀ(p − O), où O et R sont l'origine et l'orientation du pied en début d'intervalle. On compare la position de **ce même point matériel** à la fin de l'intervalle. Son déplacement horizontal vaut la translation de l'origine plus la contribution de rotation (R' − R)r. Les vecteurs sont pondérés par les normales, tant que la charge du pied atteint au moins 1 N, puis additionnés depuis la saisie. Le trajet cumulé additionne les normes avant compensation. La migration du contact lors du roulement interdit d'interpréter le cumul comme le suivi d'une marque unique sur la semelle.

| Pied droit jusqu'à la coupure | Translation X, Y en mm | Contribution de rotation X, Y en mm | Glissement net en mm | Trajet cumulé en mm | Inclinaison du pied à l'arrêt |
|---|---|---|---:|---:|---:|
| D05, intervalles chargés seuls | +10,62 · −9,89 | +1,42 · +17,93 | 14,47 | 21,72 | 39,44° |
| D08 | −1,18 · −25,01 | +3,32 · +25,56 | 2,21 | 20,83 | 48,13° |
| D10 | −1,57 · −25,10 | +1,85 · +21,15 | 3,96 | 17,95 | 44,37° |

D08 franchit 25,04 mm depuis la saisie, soit 25,005 mm depuis le déclenchement utilisé par le contrôleur. La rotation compense presque totalement la translation latérale aux contacts. La cheville droite dépasse déjà sa limite d'environ 0,50° alors que le tronc reste à 1,34°. Le dernier intervalle encore commandé donne 345 / 38 N. À la coupure, la vitesse du centre de masse atteint 0,232 m/s. La commande s'interrompt 15 ms avant le lâcher. D05 perd effectivement son contact droit pendant les 25 ms qui précèdent sa coupure. La décomposition du déplacement ne modifie aucun seuil d'arrêt ou de qualification.

## Dynamique inverse, réactions prévues et observées

Les variantes Q remplacent le calcul des efforts par le [programme quadratique instantané](r28-inverse.md). Elles ont convergé pendant les 24 847 intervalles commandés, avec au plus 36 itérations et un résidu maximal de 5,95 × 10⁻¹² en arrondissant vers le haut. Les écarts ci-dessous couvrent tous ces intervalles. Les moyennes normales sont les moyennes des écarts absolus. Les écarts horizontaux sont les moyennes des distances entre les deux vecteurs de force horizontale. Les deux dernières colonnes donnent la plus longue saturation continue tous moteurs confondus et l'instant de chute observé.

| Cas | Intervalles | Normales D / G en N | Horizontal D / G en N | Plus grand écart de normale en N | Saturation en ms | Chute en s |
|---|---:|---:|---:|---:|---:|---:|
| Q01 · 25 cm | 4 800 | 0,30 / 0,68 | 0,42 / 0,33 | 81,68 | 356,25 | — |
| Q02 · 25 cm en station | 4 800 | 0,04 / 0,09 | 0,02 / 0,19 | 4,88 | 0 | — |
| Q05 · 30 cm | 2 749 | 0,57 / 1,05 | 1,14 / 0,77 | 76,34 | 1 542,5 | 3,89125 |
| Q08 · 25 cm à −15° | 3 399 | 5,48 / 0,70 | 2,79 / 0,33 | 138,51 | 851,25 | 4,24875 |
| Q20 · 20 N | 2 990 | 0,68 / 0,94 | 0,60 / 0,40 | 81,26 | 508,75 | 3,865 |
| Q25 · 25 N | 2 955 | 4,11 / 0,90 | 2,52 / 0,41 | 105,13 | 528,75 | 3,895 |
| Q30 · 30 N | 3 154 | 3,53 / 0,80 | 1,83 / 0,42 | 128,59 | 1 408,75 | 4,335 |

**Réserves numériques.** Q08 présente deux échecs de l'audit Euler aux intervalles d'indice 3 476 et 3 502, après l'arrêt des commandes. Q20 en présente un à l'indice 2 831, pendant la commande et après le premier rejet pour saturation. Ces deux trajectoires restent non concluantes pour la qualification. Les mesures descriptives incluent ces intervalles lorsqu'ils sont dans la fenêtre considérée.

Sur Q01 à 2,70 s, la normale gauche demandée est pratiquement nulle et la normale réelle atteint 81,68 N. La faible erreur moyenne cache l'écart de réception. Sur Q05, l'erreur moyenne de distance du CoP diminue de 40,79 à 0,83 mm par rapport à D05 sur leurs durées de commande respectives. La saturation se prolonge et le mannequin tombe encore. Les histoires de force du ressort diffèrent et le calcul des efforts du bras a changé.

Avec l'historique de force imposé identique à 25 N, Q25 tombe à 3,895 s contre 2,20375 s sur N25P. Le travail de la main vaut −1,19 J contre +6,27 J. À 20 N, la première saturation moteur de Q20 arrive à 3,1525 s, après la reprise de charge gauche. La contrainte peut donc apparaître au retour. Aucune variante Q avec pas n'établit un bénéfice qualifié. Conserver cette résolution comme essai distinct.

## Cas de développement à 33 cm

Sur cette traction avant au ressort, les quatre essais finissent calmes. Ils diffèrent par les contraintes respectées. Le tableau donne la plus longue saturation continue de la cheville droite et l'instant de première violation.

| Campagne et stratégie | Plage en s | Durée en ms | Premier rejet |
|---|---|---:|---|
| D · Hhold · station | 0,37375 à 0,64750 | 273,75 | Saturation à 0,62375 s |
| D · Htransfer · transfert seul | 2,18750 à 2,48875 | 301,25 | Saturation à 2,43750 s |
| D · Hstep · pas | 1,33625 à 1,55625 | 220 | Cheville gauche en butée à 4,04125 s |
| E · H16 · pas avec référence corrigée après réception | 1,33625 à 1,55625 | 220 | Aucun |

H16 décolle à 1,66625 s. La station seule est donc déjà rejetée avant ce décollage. La différence de préparation du geste compte dans le résultat. Hstep et H16 parcourent exactement le même vol, avec 37,69 mm de progression projetée et 951,25 ms de vol. La réception chargée de 50 ms est acquise à 2,6675 s. Les commandes diffèrent pour la première fois au sous-pas suivant, à 2,66875 s. Au lâcher, l'abscisse du centre de pression demandé passe de −77,57 mm sur Hstep à −45,25 mm sur H16. Sur Hstep la cheville gauche franchit sa butée de 0,80° à 4,06 s. H16 garde une marge minimale toutes articulations confondues de 1,62°. Le gain observé porte sur le respect des limites lors d'une traction au ressort. Les deux témoins ont conservé l'équilibre.

## Relecture

Depuis la racine du dépôt construit, avec les preuves locales adjacentes, exécuter les quatre commandes suivantes.

~~~sh
node scripts/r28-constraints.mjs ../preuves/B ../preuves/contraintes
node scripts/r28-constraints.mjs ../preuves/C ../preuves/contraintes/force Q20 Q25 Q30
node scripts/r28-constraints.mjs ../preuves/D ../preuves/contraintes/appui-D Hhold Htransfer Hstep
node scripts/r28-constraints.mjs ../preuves/E ../preuves/contraintes/appui-E H16
~~~

Le lecteur consomme les 19 suffixes déjà calculés, soit 91 200 lignes. Il réalise zéro intégration et zéro prédiction. Il régénère les tables JSON, les séries dérivées à 800 Hz compressées et le graphique D08.svg. Chaque résumé de cas conserve les empreintes des six blocs de trace et de l'état terminal. Les couples demandés sont indexés par moteur, les couples transmis par coordonnée généralisée, avec correspondance lue dans le modèle.
