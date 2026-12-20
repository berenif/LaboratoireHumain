# V1 · Observer la réponse à une poussée

[Guide et définitions](../../mujoco/mouvement.md) · [Synthèse et empreintes](avant.json) · [560 essais individuels](avant.jsonl.gz) · [Archive du disque](../gestes-disque.json)

Le contrôleur initial réussit **198 gestes sur 280 sans aide**, avec 78 chutes dont 62 sur les virages et les miroirs. Quatre arrêts sont refusés sans chute. Avec aide, les 280 gestes réussissent. Dans les huit quarts de tour directs à 45 N, le mannequin réussit à −90° après 250 et 1 050 ms et à +90° après 600 ms. Les cinq autres essais se terminent par une chute.

Le mode direct transmet les trois composantes demandées pendant 850 318 intervalles sur 850 318, sans écart. Le mode assisté applique une force pendant 699 968 intervalles. Ces deux conditions physiques sont étudiées séparément.

## Changer de cap sans aide

L’observateur détecte 132 variations brusques sur 124 gestes. Chaque table répartit ces mêmes événements selon un critère. La réussite ou la chute est celle du geste entier. Un geste à plusieurs virages peut donc être compté plusieurs fois. Un appui peut revenir avant une nouvelle perte d’équilibre.

La colonne **Appuis** compte les reprises stables observées. **Délai** donne la moyenne en millisecondes depuis le virage, pour ces seules reprises. **Glisse** donne la moyenne des pics en millimètres sur une demi-seconde. **Saturation** mesure la part moyenne des intervalles où au moins un moteur atteint sa borne. Ces deux dernières mesures concernent le geste complet, chute comprise.

Le pied porteur dépend du dernier chargement mesuré. La phase dépend du calendrier prévu. Un pas commence parfois avant le déchargement de la semelle. Le début et la fin de pas sont séparés à 65 ms de la pose prévue.

### Pied en charge

| Pied en charge | Virages | Réussites | Chutes | Appuis | Délai (ms) | Glisse (mm) | Saturation |
|---|---:|---:|---:|---:|---:|---:|---:|
| Droit | 46 | 18 | 26 | 23 | 384 | 67,06 | 28,3 % |
| Double appui | 43 | 24 | 19 | 23 | 1 162 | 58,20 | 27,2 % |
| Gauche | 43 | 20 | 21 | 24 | 407 | 61,64 | 28,3 % |

### Phase du pas

| Phase du pas | Virages | Réussites | Chutes | Appuis | Délai (ms) | Glisse (mm) | Saturation |
|---|---:|---:|---:|---:|---:|---:|---:|
| Début de pas | 54 | 16 | 34 | 28 | 313 | 74,15 | 29,6 % |
| Double appui | 42 | 23 | 19 | 22 | 1 175 | 59,30 | 27,2 % |
| Fin de pas | 19 | 10 | 9 | 10 | 651 | 52,70 | 26,8 % |
| Autre, sans pas prévu | 17 | 13 | 4 | 10 | 423 | 43,65 | 25,7 % |

### Changement de cap

| Changement de cap | Virages | Réussites | Chutes | Appuis | Délai (ms) | Glisse (mm) | Saturation |
|---|---:|---:|---:|---:|---:|---:|---:|
| -160° | 6 | 1 | 5 | 2 | 156 | 98,79 | 31,8 % |
| -120° | 6 | 1 | 5 | 1 | 945 | 70,72 | 31,5 % |
| -90° | 13 | 5 | 7 | 6 | 447 | 57,48 | 27,9 % |
| -70° | 6 | 1 | 5 | 2 | 255 | 73,01 | 30,9 % |
| -55° | 6 | 2 | 4 | 4 | 246 | 83,14 | 29,9 % |
| -45° | 1 | 0 | 1 | 1 | 108 | 87,56 | 41,4 % |
| -40° | 6 | 4 | 1 | 6 | 292 | 47,77 | 23,7 % |
| -30° | 3 | 3 | 0 | 3 | 228 | 21,86 | 23,1 % |
| -25° | 6 | 6 | 0 | 6 | 1 789 | 13,72 | 21,5 % |
| -10,5° | 4 | 4 | 0 | 0 | — | 14,09 | 23,3 % |
| -10,11° | 4 | 4 | 0 | 4 | 918 | 14,09 | 23,3 % |
| +10,11° | 4 | 4 | 0 | 4 | 1 125 | 14,46 | 21,7 % |
| +10,5° | 4 | 4 | 0 | 0 | — | 14,46 | 21,7 % |
| +25° | 6 | 6 | 0 | 6 | 1 049 | 15,90 | 20,7 % |
| +30° | 3 | 3 | 0 | 3 | 241 | 21,86 | 23,2 % |
| +40° | 6 | 5 | 1 | 5 | 388 | 34,52 | 23,4 % |
| +45° | 1 | 0 | 0 | 1 | 2 047 | 90,30 | 28,6 % |
| +55° | 6 | 2 | 4 | 4 | 260 | 88,37 | 29,6 % |
| +70° | 6 | 1 | 5 | 2 | 198 | 85,52 | 31,6 % |
| +90° | 13 | 3 | 9 | 6 | 639 | 88,49 | 28,0 % |
| +120° | 6 | 1 | 5 | 1 | 1 479 | 76,35 | 32,5 % |
| +160° | 6 | 1 | 5 | 2 | 151 | 112,31 | 38,9 % |
| +180° | 10 | 1 | 9 | 1 | 410 | 100,24 | 31,8 % |

### Effort au virage

| Effort au virage | Virages | Réussites | Chutes | Appuis | Délai (ms) | Glisse (mm) | Saturation |
|---|---:|---:|---:|---:|---:|---:|---:|
| 35 N | 34 | 17 | 14 | 21 | 262 | 56,35 | 26,6 % |
| 40 N | 24 | 8 | 16 | 14 | 352 | 72,69 | 30,9 % |
| 40,97 N | 8 | 8 | 0 | 0 | — | 14,28 | 22,5 % |
| 44,58 N | 8 | 8 | 0 | 8 | 1 021 | 14,28 | 22,5 % |
| 45 N | 58 | 21 | 36 | 27 | 990 | 74,98 | 29,0 % |

## Vérifier V1

Dans les sources de V1, lancer les commandes suivantes avec Node 22.13 ou plus récent.

```sh
npm ci
npm run verify:observer
npm run test:movement
npm run test:balance
```

La [vérification du journal](../../../scripts/verify-movement-observer.mjs) relit les mesures, compare les empreintes des modules de lecture, du modèle et du moteur puis confronte les verdicts aux 18 séries archivées. Les deux exécutions de chaque geste, avec et sans observateur, ont la même empreinte de trajectoire et le même bilan. Les nouvelles intégrations des tests couvrent la chute, l’arrêt, l’attente avant poussée et l’interruption assistée.

Le manifeste conserve l’identité du contrôleur mesuré à la révision `b6e90c4`, les empreintes SHA-256 des entrées et des sources et les options de MuJoCo WASM 3.17.0 à 800 Hz. Les champs `results.direct.by` et `results.assisted.by` donnent les quatre dimensions. Les 106 combinaisons sans aide sont dans `results.direct.groups`. Le journal compressé contient un objet JSON par ligne. Dans chaque mode, `id` distingue les gestes en numérotant à partir de zéro.

La campagne V1 n’utilisait aucune capture humaine. Ses mesures de symétrie et de fluidité décrivent le modèle simulé. L’atelier propose depuis une [comparaison distincte avec les cycles CMU](../../mujoco/coordination.md).
