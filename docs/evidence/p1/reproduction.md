# Vérifier et reproduire P1

[Résultats](README.md) · [Plan initial](plan.md) · [Compléments](supplements.md) · [Empreintes](hashes.json) · [Répétition](repetition.json) · [Programmes](../../../scripts/p1/)

Les mesures utilisent le simulateur de `cbb0c30`, à 800 Hz, et des programmes de mesure ajoutés ensuite. Utiliser **la révision qui contient ces programmes et leurs résultats**. Les deux environnements de calcul sont Linux x64, Node 24.22.3 et 22.13.0. Exécuter les commandes depuis la racine du dépôt.

## Contrôle local rapide

```sh
npm ci
npm run test:p1
npm run verify:p1
npm run reports:p1
```

Après installation des dépendances, ces commandes fonctionnent hors connexion dans une copie sans historique Git. La construction recrée `web/dist`. Les tests exercent notamment deux BVH, les seuils de pose et d’arrêt, les changements de commande, l’appariement et les refus de journaux tronqués ou modifiés.

Le [lecteur](../../../scripts/p1/verify.mjs) relit les 4 011 lignes des neuf journaux, les tests, les reçus de conversion, l’inventaire et les contrôles historiques. Il recalcule les critères, les résultats et les dix CSV, puis vérifie leurs empreintes et leurs octets. Il ne relance ni les milliers de simulations ni la recherche dans tout Git. Les signatures des trajectoires sont enregistrées au moment du calcul. Les recalculer exige une nouvelle exécution physique.

Une sortie de code zéro indique que le bilan vérifié correspond aux mesures. Un échec de critère physique peut donc figurer dans une lecture réussie. `passed` et `failed` qualifient les seuils, `insufficient` signale une couverture humaine trop faible et `unavailable` une comparaison impossible faute de pièce. `?` dans le terminal correspond à une valeur absente. La décision globale est dans `criteria.promote` de [results.json](results.json).

Ouvrir `outputs/p1.html` directement dans un navigateur. Les données et les dix téléchargements sont embarqués. La génération vérifie un fichier déjà présent et refuse de le remplacer s’il est différent. Pour choisir une autre destination, utiliser `node scripts/p1/render.mjs outputs/autre-bilan.html` après construction.

Dans les grilles de terrain, de second pas et de reprise, appuyer sur **Tab** pour rejoindre la case choisie. Les flèches changent de case. Les touches **Début** et **Fin** parcourent la ligne. Avec **Ctrl**, elles vont à la première ou à la dernière case de la grille. Pour imprimer une rubrique, choisir d’abord les filtres et ouvrir les détails souhaités. Les tableaux défilants s’étendent à l’impression.

Le contrôle du rapport dans Chromium est facultatif en local. Utiliser le navigateur de Playwright ou fournir `CHROMIUM_PATH` pointant vers un exécutable local. Le test fournit uniquement le fichier HTML à Chromium déconnecté, comme pour le contrôle de l’atelier autonome. Il ouvre directement la rubrique « Contrôles A/B », la recharge, parcourt les huit rubriques à trois largeurs et compare les dix exports aux empreintes publiées. Toute autre ressource demandée fait échouer le contrôle.

```sh
npx playwright install --only-shell chromium
npm run test:p1-report
```

## Résultat de la répétition technique

Les neuf séries et les deux suites d’équilibre ont été **exécutées à nouveau** sous Node 22.13.0 après leur calcul sous Node 24.22.3. Les deux calculs utilisent Linux x64, les mêmes entrées et les mêmes sources de simulation, de mesure et de test. Chaque série conserve sa révision de départ. Le [reçu comparatif](repetition.json) distingue les deux exécutions. Ses cinq listes `delta` sont vides.

- Les 4 011 lignes JSONL et les neuf fichiers gzip concordent octet par octet. Les 2 160 marches et les 1 054 gestes du disque figurent dans ces effectifs.
- Pour chaque contrôleur, les 133 intitulés et verdicts correspondent dans l’ordre. Le temps d’exécution et le texte de diagnostic des tests restent hors comparaison.
- La relecture des deux jeux de journaux donne le même `results.json` et les dix mêmes CSV. Le [lecteur](../../../scripts/p1/verify.mjs) contrôle notamment l’unicité des [clés de ligne](tableaux.md) après conversion en texte. Les 44 empreintes des données et des produits figurent dans [hashes.json](hashes.json).

Cette répétition vérifie le calcul sur deux versions de Node avec le même moteur WASM. Elle ne modifie ni les effectifs du protocole, ni les réserves, ni la couverture humaine. Les six comparaisons historiques indisponibles restent distinctes de ce contrôle.

## Rejouer une entrée

Après `npm ci`, on peut recalculer une entrée précise et en vérifier chaque mesure sans relancer la série. Utiliser l’identifiant exact, en respectant les majuscules. Le rapport donne la commande associée au parcours, au couple ou à la séquence sélectionnée. L’onglet « Contrôles A/B » l’affiche pour une recherche exacte ou un résultat unique.

```sh
npm run replay:p1 -- boundary/0
npm run replay:p1 -- long/4-5 second/180-100-160 restart/94-0
npm run replay:p1 -- example pull/16/0.55 validation/176 getUp/0
```

Le [programme](../../../scripts/p1/replay.mjs) accepte les 3 947 identifiants des huit séries du lanceur. Il vérifie d’abord les entrées et les sources de chaque journal concerné. Il exécute ensuite toutes les conditions de l’entrée dans MuJoCo puis compare l’empreinte de sa ligne JSONL, saut de ligne compris. Un choc ou une chute reproduits à l’identique donnent une relecture réussie. `long/4` rejoue les trois contrôleurs de la poussée fixe. `long/4-5` rejoue les cinq conditions de la comparaison en miroir.

Les lignes de `flights` reprennent les 64 identifiants de `second`. La commande ciblée recalcule les conditions de `second`. Le contrôle indépendant des séparations reste une opération de série, décrite ci-dessous. La relecture ciblée laisse les journaux et tableaux intacts.

## Recalculer les simulations

Prévoir plusieurs heures de calcul. Garder les sources, le paquet construit, Node et le dossier des sorties stables pendant toute l’exécution. Utiliser un dossier neuf, distinct de `docs/evidence/p1`. La commande suivante exécute les huit séries pilotées par le lanceur, puis le contrôle des séparations du pied et les deux suites d’équilibre.

```sh
set -e
npm run build
mkdir -p outputs
mkdir outputs/calcul-p1
for serie in fixed pad getUp similarity terrain symmetry second restart
do
  node scripts/p1/run.mjs "$serie" outputs/calcul-p1 --workers=4
done
node scripts/p1/flights.mjs outputs/calcul-p1
node scripts/p1/qualification.mjs outputs/calcul-p1
node scripts/p1/verify.mjs --logs outputs/calcul-p1 --out outputs/lecture-p1
node scripts/p1/repetition.mjs outputs/calcul-p1 outputs/comparaison-p1.json
cmp docs/evidence/p1/results.json outputs/lecture-p1/results.json
```

`--workers` règle le parallélisme de chaque série sans changer l’ordre du journal. Les entrées terminées se trouvent dans `<série>.parts`. Après une interruption avant la publication du journal, reprendre **uniquement la série interrompue**, par exemple avec `node scripts/p1/run.mjs fixed outputs/calcul-p1 --workers=2 --resume`. Le lanceur vérifie les sources, l’environnement, l’entrée et la somme de chaque ligne conservée. Pour un essai court, `--limit=2` dans un autre dossier marque le journal incomplet. Le lecteur refuse ce sous-ensemble.

Les mesures complémentaires du second pas et de la reprise incluent leurs témoins initiaux. La relecture exige [l’empreinte des 64 lignes initiales](second-supplement.json) et [celle des 16 séquences initiales](restart-supplement.json). Le [contrôle des séparations](../../../scripts/p1/flights.mjs) demande la série `second` complète dans le même dossier et compare à nouveau les trajectoires. Les suites d’équilibre produisent `Balance.tap`, `GuidedBalance.tap` et [un reçu normalisé](qualification.json) qui conserve tous les intitulés et verdicts.

`--out` écrit le bilan dans un nouveau dossier. Avec `--logs`, les empreintes des manifestes dépendent de la version de Node et de la révision Git locale. `repetition.mjs` compare les exécutions par groupes. Dans `delta`, `metadata` compare uniquement les entrées et les sources, `data` les effectifs et les octets JSONL, `gzip` les conteneurs, `tests` les verdicts ordonnés et `products` le bilan et les dix CSV. Une liste vide signifie que tous les éléments du groupe concordent. Les versions et révisions restent dans les deux reçus. Une seconde exécution des mêmes commandes n’ajoute aucun sujet ni essai indépendant.

## Lire les journaux

Pour analyser les CSV directement, consulter les [clés et conventions des dix tableaux](tableaux.md).

Pour le disque, `physics.csv` distingue `requestedTicks` (durée demandée), `appliedTicksA`, `appliedTicksB` et `appliedDeltaTicks` (B moins A). Diviser les intervalles par 800 pour obtenir des secondes. Le filtre « Durées de poussée distinctes » affiche les gestes pour lesquels l’assistance a laissé la poussée active pendant des durées différentes. La recherche d’un identifiant exact affiche les deux temps appliqués et l’écart en millisecondes. Aucun de ces compteurs ne donne à lui seul l’impulsion mécanique.

Chaque ligne de `<série>.jsonl.gz` contient l’identifiant, l’entrée et `result`. Les fichiers `<série>.json` enregistrent la configuration MuJoCo, les sources et les empreintes. `records.sha256` porte sur le JSONL décompressé, avec fin de ligne LF après chaque enregistrement. [hashes.json](hashes.json) donne aussi la somme des fichiers compressés et des produits publiés. Les chemins de ce fichier sont relatifs au dossier du bilan.

| Série | Lignes | Contenu et lecture |
|---|---:|---|
| [fixed](fixed.json) | 2 160 | Marche et arrêt à effort fixe, grille puis deux réserves |
| [pad](pad.json) | 1 054 | 582 gestes directs de validation, 280 assistés historiques, 96 nouveaux gestes dans chacun des deux modes |
| [getUp](getUp.json) | 4 | Chute provoquée, relevage, marche et arrêt dans le même monde |
| [similarity](similarity.json) | 35 | 30 gestes principaux, quatre transitions et l’exemple de l’atelier |
| [terrain](terrain.json) | 434 | 432 entrées de grille et deux témoins de collision à 24 cm |
| [symmetry](symmetry.json) | 180 | Cinq conditions par couple, trois dates par pose |
| [second](second.json) | 64 | Histoire commune, témoin, maintien et limite à une nouvelle commande |
| [flights](flights.json) | 64 | Autre lecture des séparations dans la condition limitée |
| [restart](restart.json) | 16 | Six départs initiaux et quatre départs complémentaires par séquence |

Pour les quatre premières séries, `result` suit l’ordre `Balance`, `GuidedBalance`, guidage désactivé. À chaque intervalle, la [signature physique](../../../scripts/p1/measure.mjs) intègre les octets successifs des positions, vitesses, commandes, forces externes et efforts articulaires des moteurs. Les comptes d’activité correspondent à un poids de guidage strictement positif. Les autres bancs indiquent leurs propres témoins et origines temporelles dans les fiches de résultats.

Les [tableaux dérivés](README.md) sont en UTF-8, avec virgule comme séparateur, point décimal et champ vide pour une mesure absente. Les indices d’intervalle sont entiers. Un intervalle vaut 1,25 ms. La fin d’une plage est exclue. Les temps en secondes et les distances en millimètres ont les suffixes `S` et `Mm`. Une mesure non disponible ne vaut jamais zéro.

## Refaire les contrôles externes

- [Reconstituer les banques CMU](cmu.md#reproduction-depuis-les-enregistrements) depuis les 286 premiers BVH. Après conversion, ajouter `--cmu outputs/conversion` à la commande de relecture avec `--out` dans un dossier neuf. Le [second contrôle des libellés](cmu.md#deuxième-recherche-sur-les-descriptions-accolées) vérifie séparément 24 autres prises.
- [Examiner les objets Git et restaurer les fichiers identifiés](archives.md#refaire-laudit) avec l’historique complet. Les archives absentes restent signalées.
- Pour [rejouer les treize versions à 94°](restart.md), utiliser la révision `85050d0` dans un dossier séparé. Ce programme historique exige [le verrou npm d’origine](../README.md#dépendances-des-études) à la racine. Il extrait les modules de chaque révision, vérifie les éléments communs et produit `history94.json`. La comparaison octet par octet du reçu complet exige Node 24.22.3.

```sh
git worktree add --detach ../lh-historique-p1 85050d06bd13c9f6f6ebf5747cf7aecd32d7bcdc
cd ../lh-historique-p1
npm ci --ignore-scripts
npm run build
mkdir -p outputs
node scripts/p1/history94.mjs outputs/historique-p1
cmp docs/evidence/p1/history94.json outputs/historique-p1/history94.json
```

Les deux versions de Node retrouvent le même [inventaire Git](archives.json) et les mêmes 30 chemins et contenus restaurés. Le fichier `SHA256SUMS` du restaurateur a pour SHA-256 `093304a1282bf5d6deb612a4e4239e4aa67941043ffeda32465bac5d6bb8f157`. Pour les treize versions à 94°, seul le champ `node` diffère entre le [reçu sous Node 24.22.3](history94.json) et celui sous Node 22.13.0, d’empreinte `8157eb127bf01d3e23b2ad5a90cd3bb99e2699e43edc40ec29105e8d180745a4`. La commande, les sources, les événements, les résultats et les signatures physiques concordent.
