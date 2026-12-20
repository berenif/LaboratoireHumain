# Refaire les références CMU

[Résultats P1](README.md) · [Plan initial](../coordination/protocol.json) · [Empreintes obtenues](references.json) · [Sources du convertisseur](../../../scripts/coordination/)

**Les deux banques et le profil distribué sont reproductibles depuis les BVH identifiés.** Le programme est une reconstruction. Le code de la première conversion et son journal d’exécution restent indisponibles. Les empreintes et les courbes déjà publiées ont servi à retrouver les conventions de conversion. Cette identité d’octets ne valide donc pas, à elle seule, le choix des axes, la qualité des appuis ou le caractère humain du mouvement.

## Reproduction depuis les enregistrements

Les 286 prises ont été traitées deux fois sous Linux x64. Les reçus [Node 24.22.3](references.json) et [Node 22.13.0](references-node22.json) diffèrent uniquement par les versions de Node et zlib. Tous les produits, y compris les trois banques gzip et le profil, coïncident octet par octet.

Exécuter les commandes à la racine du projet avec Git et une de ces deux versions de Node. Choisir deux répertoires neufs. La sélection partielle évite de télécharger les autres mouvements quand le serveur prend en charge le filtre de blobs.

```sh
npm ci
npm run build
mkdir -p outputs
git clone --filter=blob:none --no-checkout https://github.com/una-dinosauria/cmu-mocap.git outputs/cmu
git -C outputs/cmu sparse-checkout set --no-cone '/*' '!/*/'
git -C outputs/cmu checkout --detach 09a07f54f3bbb58797325f009282d0b2048a2871
node scripts/coordination/convert.mjs outputs/cmu --paths > outputs/cmu-paths.txt
git -C outputs/cmu sparse-checkout set --no-cone --stdin < outputs/cmu-paths.txt
node scripts/coordination/convert.mjs outputs/cmu outputs/conversion
```

Le [générateur](../../../scripts/coordination/convert.mjs) vérifie la révision, l’index, la notice et le blob Git de chaque fichier lu. Il écrit dans le nouveau dossier, sans modifier le paquet. Les comparaisons portent sur le manifeste, les deux résumés, les empreintes des banques compressées et le module JavaScript complet. Une autre bibliothèque de compression peut produire des octets gzip différents. Le [reçu](references.json) donne aussi les empreintes JSON après décompression pour le diagnostic. Les empreintes d’archive restent exigées.

Pour une vérification hors connexion après construction, `npm run verify:p1` contrôle les sources locales, les groupes, les axes, les courbes, les effectifs et les empreintes. `npm run test:p1` réexécute notamment la conversion sur [deux BVH témoins](../../../tests/fixtures/coordination/) issus des deux groupes. Refaire les 286 conversions exige la collection externe.

## Sélection et séparation

Le [lecteur BVH](../../../scripts/coordination/bvh.mjs) applique la description du protocole à l’index dans son ordre d’origine. Il retire la première trame en T de chaque prise et vérifie l’ordre et la largeur des canaux. L’empreinte du mouvement porte sur les nombres double précision, en petit-boutiste, trame après trame. Celle du squelette porte sur le JSON ordonné des triplets `[nom, parent, décalage]`, avec le parent de la racine à `null`.

Les 16 sujets réservés entraînent avec eux tout sujet relié par mouvement ou squelette, jusqu’à fermeture transitive. On conserve ensuite la première occurrence de chaque mouvement. Sur **194 candidats**, `103_07` répète `93_07`. Les prises 10, 17, 27, 29, 31 et 34 du sujet 105 répètent celles du sujet 91. Le sujet 105 n’apporte donc aucune prise distincte. Les [187 prises restantes](../coordination/cmu-manifest.json) n’ont aucun sujet, mouvement ou squelette commun entre groupes.

| Groupe | Prises | Sujets | Trames utiles | Touchers | Marche | Course | Cycles |
|---|---:|---:|---:|---:|---:|---:|---:|
| [Développement](../coordination/development.json) | 112 | 27 | 69 901 | 790 | 364 | 25 | 389 |
| [Validation](../coordination/validation.json) | 75 | 15 | 73 807 | 672 | 320 | 29 | 349 |

## Des canaux aux angles

La [cinématique](../../../scripts/coordination/kinematics.mjs) compose les rotations locales BVH en degrés dans l’ordre Z, Y, X. Elle les propage de parent en enfant avec des quaternions. Les coordonnées du monde deviennent `(Z, X, Y)`, avec le troisième axe vertical. Les positions sont converties en mètres par `0,0254 / 0,45`. Le centre utilisé pour la vitesse humaine est le milieu des deux hanches. Le modèle MuJoCo construit fournit l’ordre, les directions et les bornes des 21 articulations. Les mesures d’angle sont en radians.

| Partie | Définition des voies |
|---|---|
| Tronc | Le repère du bassin suit les hanches et la verticale de la racine. Celui du thorax suit les épaules et le vecteur racine–milieu des épaules. La rotation relative tient compte de l’inclinaison de taille `2 atan(0,002)`. Les voies sont `abdomen_y`, `abdomen_z` et `abdomen_x`. |
| Hanches et genoux | Corriger l’axe de cuisse par l’orientation du segment et l’écart latéral du modèle. Décomposer la rotation par rapport au bassin en X, Z et Y. Inverser les deux premiers signes à gauche. Le genou reçoit l’opposé de l’angle entre cuisse et jambe. |
| Chevilles | Estimer le tangage et le roulis médians à plat, séparément par prise et par pied. Projeter la semelle par rapport à la jambe sur les axes Y et `(1, 0, 0.5)` normalisé. Quand aucune pose à plat ne convient, garder la calibration nulle pour le pied concerné. Cela arrive dans `09_10` et `141_01`, en développement. |
| Bras | Projeter le bras dans le thorax sur les axes normalisés `(2, s, 1)`, `(0, −s, 1)` et la direction de repos `(1, −s, −1)`, avec `s = 1` à droite et `−1` à gauche. L’angle du coude est corrigé de `acos(−1/3)`. |

Les 21 valeurs sont écrêtées aux bornes du MJCF avant interpolation. Chaque axe est compté séparément à chaque trame. Le développement donne 102 540 écrêtages sur 1 467 921 valeurs. La validation en donne 127 845 sur 1 549 947, dont 31 821 pour `right_ankle_y`. Les [résumés par prise](../coordination/) conservent les zéros. Les lacets continus du bassin et des épaules servent aux corrélations et restent hors des 21 axes d’erreur. Les hauteurs de bassin et levées de pieds du profil tiennent compte du rapport des longueurs de jambe.

## Appuis et cycles

Chaque marqueur a son propre niveau de sol au quantile 3 %. La vitesse spatiale emploie les positions à deux trames de part et d’autre, bornées aux extrémités. L’appui est estimé quand la cheville est à moins de 37 mm et sous 0,80 m/s ou que l’orteil est à moins de 29 mm et sous 0,72 m/s. Quatre trames confirment l’appui, huit sa perte. La date revient au début de la série confirmée. Un appui commençant dans les neuf premières trames ne crée pas de toucher. La calibration à plat exige l’appui et des hauteurs sous 25 et 18 mm. Ce sont des estimations cinématiques, sans mesure de force humaine.

La [découpe](../../../scripts/coordination/cycles.mjs) suit deux touchers successifs du même pied, avec un seul toucher opposé entre 30 et 70 % du cycle. La durée admise est de 0,65 à 3,5 s en marche, de 0,45 à 3,5 s en course. La vitesse horizontale nette doit être comprise entre 0,2 et 5 m/s. Le changement de lacet des épaules ne dépasse pas 0,55 rad et l’écart moyen au cap 0,60 rad. L’allure initiale vient du libellé de la prise. Une [interpolation linéaire](../../../web/mujoco/motion-reference.js) fournit 101 positions de phase, extrémités comprises. Les banques conservent les angles à cinq décimales, le pied et le temps d’origine.

## Du développement au profil

Le [calcul du profil](../../../scripts/coordination/profile.mjs) emploie exclusivement les 389 cycles de développement avant arrondi des courbes. Pour cette étape seulement, ramener les cycles gauches à droite avec les signes du modèle, placer le toucher opposé à mi-cycle et centrer les lacets et la hauteur du bassin. Estimer la moyenne et quatre harmoniques sur 100 positions périodiques. Les classes de vitesse ont un pas de 0,25 m/s en marche et de 0,80 m/s en course. À distance normalisée `d`, garder `|d| ≤ 1,25` et pondérer par `exp(−d²)`. Le poids cumulé d’un sujet est limité à une unité par classe. Les comparaisons A/B conservent les côtés et les temps réels.

| Produit | SHA-256 des octets |
|---|---|
| [Manifeste](../coordination/cmu-manifest.json) | `80c58f74105b95841efa4a13fbd5b6c936eb70de100866bd077c92bfb9e93ddc` |
| [Banque de développement](cmu-development.json.gz) | `cbfa1f41d4700a7cfe416dd503416cd6399f3ccf749d91a9e68a6a8194eac612` |
| [Banque de validation](../../../web/mujoco/cmu-validation.json.gz) | `a72c794009718e18441a82b46514b24458d15e4122d655947c7a641f716a02c4` |
| [Profil cmu-v1-25f7d1770884](../../../web/mujoco/cmu-profile.js) | `f76576dea796c4d4481e655b46a8af6839ec84554e8a8fefef59966f56fbb719` |

## Recherche de course lente

Le [complément](plan.json) ajoute 92 prises dont la description contient un mot de course, jogging ou trot. Quatre doublons et trois prises reliées au développement sont écartés. Les 85 autres donnent 793 cycles examinés. Les [motifs individuels](run-candidates.json) sont exclusifs, le premier refus l’emporte.

| Premier motif | Cycles |
|---|---:|
| Nombre de touchers opposés, durée, phase ou vitesse générale | 462 |
| Virage ou écart des épaules au cap | 237 |
| Vitesse hors de 0,25 à 1,85 m/s | 35 |
| Rectitude inférieure à 97 %, variation du cap supérieure à 15° ou variation de vitesse supérieure à 30 % | 28 |
| Suspension estimée inférieure à 20 ms | 24 |
| [Candidats conservés](cmu-extension.json.gz) | 7 |

Six cycles proviennent des vignettes `56_05`, `56_07` et `56_08`. Le septième vient de `86_06` à 1,748 m/s. Ces prises contiennent aussi des sauts ou d’autres gestes. La suspension seule ne garantit pas la course. Le sujet 86 ne satisfait aucun appariement à ±0,15 m/s des deux simulations. Même en acceptant tous les candidats, le regroupement atteint **deux sujets, 13 cycles humains et 189 paires simulées**. Le minimum de trois sujets reste hors d’atteinte dans cette recherche. La banque livrée demeure celle du groupe initial.

## Deuxième recherche sur les descriptions accolées

La première sélection cherchait des mots entiers. Des descriptions comme `RunningStraight`, `StartJog` ou `RunThrough` ne contiennent pas de séparateur. Un [second examen](supplements.md#vérifier-les-descriptions-cmu-sans-espace) fixé après la première lecture ajoute les [24 prises identifiées](running-labels.json) par une séparation entre minuscule et majuscule. Il porte le total des prises vérifiées à **310**. Les deux groupes initiaux et le premier complément sont inchangés.

| Sujet | Prises | Contrôle |
|---|---:|---|
| 78 | 6 | Huit cycles observés. Sept refus de vitesse, un refus de virage. Les huit vitesses vont de 3,789 à 4,513 m/s. |
| 102 | 5 | Les prises 05, 06, 07, 08 et 10 dupliquent respectivement les prises 06, 07, 08, 10 et 12 du sujet 78. |
| 104 | 13 | Sujet du développement, exclu de toute comparaison de validation. |

Le [journal de contrôle](running-screen.json) contient les empreintes des 24 prises, les liens, les mesures et les raisons de rejet. Aucune référence supplémentaire n’est compatible. Le [lecteur](../../../scripts/p1/compare.mjs) retrouve zéro appariement pour ce seul groupe. La réunion redonne les résultats précédents à l’identique, y compris les huit métriques. Les champs `similarity.supplement.labelsOnly` et `withLabels` de [results.json](results.json) les conservent.

Pour compléter la conversion initiale dans le même dépôt CMU, exécuter les commandes suivantes. Le programme contrôle la révision Git, les octets et les liens de sujet, de mouvement et de squelette sur les trois sélections. Sur les deux versions de Node, le fichier obtenu est identique, SHA-256 `c2f1ca6850d74a1dd3df7e0f396e8f855e4d0f1585e3a6720e8239b808d560f8`.

```sh
node scripts/coordination/labels.mjs outputs/cmu --paths > outputs/cmu-chemins-complets.txt
git -C outputs/cmu sparse-checkout set --no-cone --stdin < outputs/cmu-chemins-complets.txt
node scripts/coordination/labels.mjs outputs/cmu outputs/autres-courses.json
cmp docs/evidence/p1/running-screen.json outputs/autres-courses.json
```

[Attribution et conditions d’utilisation](../../../ASSET_CREDITS.md). The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
