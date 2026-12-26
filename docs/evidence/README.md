# Registre des preuves

[État du projet](../status.md) · [Reproduction](../reproduction.md) · [Archives disponibles](#ce-qui-reste-accessible)

## Dépendances des études

Les journaux de mouvement, P1 et P2 enregistrent l’empreinte du verrou npm entier. Le [verrou du 23 décembre](npm-85050d0.json) est la copie exacte de [celui de la révision `85050d0`](https://github.com/berenif/LaboratoireHumain/blob/85050d06bd13c9f6f6ebf5747cf7aecd32d7bcdc/package-lock.json). Il sert à relire les journaux. Pour installer les dépendances, utiliser `npm ci` à la racine avec le [verrou actuel](../../package-lock.json).

La mise à jour du 26 décembre remplace jsdom 26.1.0 par 29.1.1 pour les tests d’interface sous Node. Elle apporte parse5 8.1.1, qui corrige [GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84). Le moteur, les bibliothèques du navigateur et Playwright conservent leurs versions et leurs empreintes.

Le [lecteur des sources](../../scripts/study-sources.mjs) compare les fichiers à leurs empreintes enregistrées. Pour le changement de verrou, il contrôle séparément l’archive, l’empreinte du nouveau fichier et les entrées de simulation, de rendu et de test navigateur. Les [tests de provenance](../../tests/study-sources.test.mjs) vérifient le refus des autres écarts. Les nouveaux calculs enregistrent l’empreinte du verrou qu’ils utilisent.

## Validation étendue

Le [bilan P2](p2/README.md) compare sept morphologies, une correction des bras et six réponses à la traction. Le [plan](p2/protocol.json) précède le réglage. Le [lecteur](../../scripts/p2/verify.mjs) vérifie les empreintes et les critères des 264 résultats initiaux et des [144 tractions complémentaires](../experiments/p2-transfert.md). Les [mesures mobiles](p2/mobile.md) restent séparées des verdicts physiques.

Le [bilan P1](p1/README.md) réunit les [références CMU](p1/cmu.md), la [couverture par allure](p1/similarite.md), les [parcours sur terrain](p1/terrain.md), les [180 couples en miroir](p1/symetrie.md), le [second pas](p1/second.md), les [sollicitations après GetUp](p1/restart.md) et l’[inventaire des archives](p1/archives.md). Les [commandes de reproduction](p1/reproduction.md) séparent l’examen des pièces publiées du recalcul complet.

## Coordination humaine

Le dossier [`coordination/`](coordination/) documente le profil CMU et la comparaison A/B introduits à [`d691345`](https://github.com/berenif/LaboratoireHumain/commit/d691345589159354018e42bb7adb8a75315b7878). [`31ea198`](https://github.com/berenif/LaboratoireHumain/commit/31ea198b69312db7a9661d52d0de8e89d6c337e5) active la coordination dans l’interface. Les dossiers `coordination-…-2026-10-…` concernent les expériences antérieures.

| Pièce du dépôt | Ce qu’on peut en tirer |
|---|---|
| [Provenance et droits](../../ASSET_CREDITS.md), [manifeste CMU](coordination/cmu-manifest.json) | 194 enregistrements candidats, dont 7 doublons. Chaque ligne indique le sujet, le mouvement, le groupe et les empreintes. Les fichiers BVH originaux sont externes. |
| [Développement](coordination/development.json) et [profil moteur](../../web/mujoco/cmu-profile.js) | 112 enregistrements sur 27 sujets, 389 cycles retenus. Le paquet livre les courbes du profil. Le résumé indique aussi les atterrissages et les écrêtages par axe. |
| [Validation](coordination/validation.json) et [banque compressée](../../web/mujoco/cmu-validation.json.gz) | 75 enregistrements, 349 cycles sur 15 sujets. Les 320 cycles de marche et 29 de course servent à la mesure. Seule une partie est comparable à une simulation donnée. |
| [Protocole principal](coordination/protocol.json) et [complément pour le disque](coordination/steering-protocol.json) | Référence `e8ce5f6`, séparation des sujets, critères de similarité et de sûreté, entrées et effectifs attendus. Ces plans ne contiennent pas les verdicts de chaque essai. |
| [Virage tardif à 31 N](coordination/late-turn.geste.json), [diagnostic des deux trajectoires](coordination/late-turn-diagnostic.json) et [virage à 35 N](coordination/steering-fall.geste.json) | Deux cas directs rejoués dans les [tests](../../tests/coordination-replay.test.mjs). Le retour à la commande témoin conserve les trajectoires. Le second cas avait provoqué une chute avec les premières variantes guidées. |

**Pourquoi 15 sujets en validation ?** Le protocole en réserve 16. Les six enregistrements du sujet 105 reproduisent ceux du sujet 91. Le manifeste les classe parmi les doublons. Après dédoublonnage, les groupes de développement et de validation ne partagent aucun identifiant de sujet, aucune empreinte de mouvement ni aucune empreinte de squelette.

**Nouvelles exécutions.** La [conversion depuis les BVH](p1/cmu.md) reproduit les banques et le profil. Le [bilan de qualification](p1/qualification.md) distingue les journaux nouvellement calculés des témoins antérieurs V1/V2 sous `Balance`. Le lecteur vérifie les critères de similarité et du disque qu’autorisent les entrées disponibles. Six comparaisons historiques restent indisponibles. Le [contrôle de l’atelier](../reproduction.md#vérifier-la-coordination) permet de refaire une paire.

## Mouvement et rattrapage adaptatif

Le [dossier des mesures V1 et V2](mouvement/README.md) contient les conditions initiales, les empreintes par construction, les journaux par essai et les comparaisons à force égale. Les archives de marche et du disque ci-dessous restent celles des expériences antérieures. La [procédure de reproduction](../mujoco/mouvement.md) permet de contrôler les nouveaux résultats sans aucune archive privée.

Le [journal d’activation](mouvement/activation.json) relie les huit virages avec et sans rattrapage aux versions mesurées. Le [manifeste du terrain](mouvement/terrain.json) relie ces 16 essais **sur sol plat** aux sources qui ajoutent le relief. Les essais de franchissement sont dans [`terrain-walk.test.mjs`](../../tests/terrain-walk.test.mjs).

## Campagne de marche sous Linux

L’archive externe `LaboratoireHumain-Mesures.zip` est distincte du clone. Les chemins ci-dessous partent de son dossier `mesures`. Son fichier `SHA256SUMS` permet de contrôler les fichiers après extraction. Les mesures de la [marche à force imposée](../status.md#réception-et-arrêt) et les [gestes du disque](../status.md#pousser-le-torse-avec-le-disque) sont conservés séparément.

| Fichier | SHA-256 |
|---|---|
| `initial/original.sha256` | `853ae575719f3962850f15816a49cb533f0549088f5e9b68e08681ebcc0d3a45` |
| `ref/sources.sha256` | `8e25672c0cb005144e1c29497358576e0e064cc10bbd9388d3a2e9e6f1782b1f` |
| `candidate/sources.sha256` | `da290ad1d0ce64ed7f7323f39579ea316a0cbe2018588e57ac8f4acbc5cdcd1a` |
| `grid.cases` | `bc04d56cf27ac0747065d4c2123ada015d11612e1a51e6073659079b37bf1d7b` |
| `reserve.cases` | `d97dd4e6bd0293856a48d7b1669d0cd075616b8bb3624b87a258a62de4f7f7f8` |
| `long.cases` | `6dd4f1e1dfe882b58f9332e35436631210c29ac91af5bbb27e949414d6ff92aa` |
| [`balance-360.json`](balance-360.json) | `0c00c55b3489653715a73e2547495fcedf8ba3c506dc1d603439dcfe573578be` |
| `runs/appuis.json` | `d56561cf1a6ef281b90828e62f550af25fb06e6d27699f1162ae1fc4805eee1b` |
| `runs/transferts.json` | `5ac55e7b4f259845000c2eaeb5477b5c03120f1c5eaf4e99e8fc26a72a5d9de3` |
| `runs/traces-completes.jsonl` | `36e7ae24bebad82a691eaad57f0fdbf39901701765d1721a2f5818aa30df487a` |
| [`gestures/bilan.json`](gestes-disque.json) | `35b6c700f024551de01ffbd2453db913b21bb9a8c1da554012789ca97076b297` |

Le dossier `initial` donne les révisions, les empreintes de départ et deux fichiers vides, `original-status` et `original-diff`. La comparaison oppose la tête initiale `78f37a6` dans `ref` à la commande figée à `0e60fc9` dans `candidate`. Les 24 entrées de `development.cases` ont la même empreinte que `development-inputs.jsonl` ci-dessous. Les sélections réservées portent le numéro 0. Elles ont été fixées avant réglage et leurs résultats ouverts après la grille.

Pour retrouver une paire, prendre le même numéro de ligne dans le fichier d’entrées et dans les fichiers `.out` et `.slip` des deux versions. Par exemple, chercher le même identifiant dans `ref/grid.out`, `ref/grid.slip`, `candidate/grid.out` et `candidate/grid.slip`. Le [protocole de contrôle](../reproduction.md#vérifier-les-journaux-complets) précise le rôle des synthèses et des répétitions. Les `.trace-index` signent les CSV décompressés des appuis sélectionnés.

Pour les [six directions de réglage](../status.md#réception-sur-les-six-directions-de-réglage), les [six diagnostics de grille](../status.md#six-paires-à-revoir-sur-la-grille), les [cinq poussées courtes](../status.md#cinq-paires-à-revoir-sur-la-réserve-courte) et les [six poussées longues](../status.md#six-paires-à-revoir-sur-la-réserve-longue), `check-traces.py` reconstitue `runs/traces-completes.jsonl` à partir des 46 CSV. Les positions en temps sont en intervalles de 1,25 ms. Le champ `offset` des CSV prend la valeur zéro au premier intervalle sans poussée.

Dans le [rapport de campagne](balance-360.json), chercher `series.grid`, `series.reserve` ou `series.long`, puis `reference.sha256` et `candidate.sha256`. Le champ `physics` signe le fichier `.out` et `contact` le fichier `.slip`. Les listes `refused` recensent les refus, `worst` les dix plus fortes hausses et `mostAddedTravel` les cumuls à revoir. Les empreintes de la série de réglage sont sous `repeats`.

Le dossier `historique` conserve une comparaison supplémentaire avec `4faae61`. Après une interruption du calcul, le lecteur a vérifié et conservé 508 marches de la première version et 552 de la seconde. Il a reproduit les quatre dernières marches complètes de chaque préfixe avant de continuer. Les fichiers de grille de `historique/candidate` sont rigoureusement identiques à ceux de `ref`. Les refus des prototypes et les reprises ciblées se trouvent dans `essais`.

## Réception et glissement

Les [résultats de développement](../status.md#réception-et-arrêt) du 16 décembre 2026 comparent la [posture initiale instrumentée](https://github.com/berenif/LaboratoireHumain/commit/4faae61ffc74e9725ff9f96ba72349862dc15ea0) et la [réception révisée](https://github.com/berenif/LaboratoireHumain/commit/e08a206b63f75dcbb77cae4efa4c19b9df0e1811). Les deux paquets ont été construits séparément sous Windows x64, Node 26.15.0, MuJoCo WASM 3.17.0, à 800 Hz. L’ordre des [24 entrées](../../scripts/balance-cases.mjs) est fixé par `--series=development`. Les fichiers JSON Lines emploient UTF-8 et LF avec saut final.

| Fichier dans le dossier `paired` de l’archive de travail `LaboratoireHumain-checks.zip` | SHA-256 |
|---|---|
| `development-inputs.jsonl` | `f402c87ef9dee0becfcdc3962b8c0879315075f2bb8317c608c342f79f1eacce` |
| `development-a.jsonl` | `c48c908bfb2b07b518c8cad02ed97724fe085f5fb8a09458bf94167ebd79a337` |
| `development-a-slip.jsonl` | `ba5039414c2f5ee179bbb983bc475108a3ef2df7dd200ab415bf7076fee2d397` |
| `development-b.jsonl` | `5a03afc7399e167e6f10fc8b70e641434677af3f45384b13023435e337087d0e` |
| `development-b-slip.jsonl` | `9539549a6622266108ac10add41ab36afe255bd0e468475ab9a63c738ad2e705` |

L’archive est livrée séparément du dépôt. `manifest.json` donne les versions, les empreintes des commandes, du modèle, des ressources et des répétitions. Les traces sélectionnées de `development-traces` gardent les deux simulations à 800 Hz. Pour les reconstituer, utiliser les [commandes de comparaison](../reproduction.md#comparer-le-glissement-sous-charge).

Les essais intermédiaires sont conservés à part. Sur la grille, la référence coordonnée donne 1 428 arrêts stricts. Le premier essai de réception (`pilot132`) donne 1 400 marches continues et 1 414 arrêts stricts, dont 26 chutes parmi les refus. Le second (`pilot213`) est incomplet. Aucun de ces deux essais ne valide la révision publiée.

## Marche dans 360 directions

Le 15 décembre 2026, les [quatre séries de marche](../status.md#contrôle-des-directions-intermédiaires) ont été calculées avec les [sources b9745a2](https://github.com/berenif/LaboratoireHumain/commit/b9745a255073a5271bf64796bbe18d51a4661681), MuJoCo 3.17.0 WASM et Node 26.15.0 sous Windows. Les 1 440 essais comprennent 21 312 000 intervalles à 800 Hz, préparation comprise. Les reprises instrumentées et les essais en rotation sont hors décompte.

| Poussée au torse | SHA-256 des 360 résultats du banc |
|---|---|
| 35 N pendant 5 s | `6e9bcba5b752b5380f29dadd605252563d5b855379878b30ca6643c6a9c7a5ce` |
| 35 N pendant 20 s | `aa4824997188dfe5517da3b1d72972a42f807bd8f6df7fcd7ad7ae9b14698c9d` |
| 45 N pendant 5 s | `807a72813de07f41fc8b8370d8a03002412d71d90aecee5a1f1ca127a8e4207c` |
| 45 N pendant 20 s | `aeca337267623dea1e193b8a8663a1b152364c54b7dad777afa10853df3625e7` |

Utiliser la [commande de reproduction](../reproduction.md#vérifier-le-freinage-à-deux-angles) avec les 360 angles. Pour chaque série, concaténer dans l’ordre de 0° à 359° les résultats individuels de `simulate` sérialisés par `JSON.stringify` en UTF-8, avec un saut de ligne LF après chacun, dernier compris. La sortie en ligne de commande de `check-balance.mjs` ajoute des champs. Ces empreintes portent sur les résultats par essai et excluent les états intermédiaires. Leur vérification nécessite un nouveau calcul distinct de `npm run docs:check`.

Le [banc de freinage](../reproduction.md#rejouer-les-arrêts) conserve cette définition. Les empreintes suivantes viennent de `--series=grid` avec le même moteur et la même version de Node. Elles permettent de distinguer la [correction du freinage](../status.md#contrôle-du-freinage) et le travail sur la posture.

| Poussée au torse | Freinage intermédiaire [2942724](https://github.com/berenif/LaboratoireHumain/commit/2942724dac261a9c1c7d7ed5c750665f9780ff42) |
|---|---|
| 35 N pendant 5 s | `c71d76288813e946b61932904b900d58aefc518a0d2e2a3f555eb55a64292991` |
| 35 N pendant 20 s | `814e02d763135d543bde7f74a1077bf1fefffb8c1f69ec7c71eb5b312a57cf1d` |
| 45 N pendant 5 s | `9205d18ef3f8b8d2a95701216174dc8ad9ce78746cd188b5cb598d83b4f69664` |
| 45 N pendant 20 s | `cf90c0bfda2c52fe9d5d6f4f43bb0e89f113b5847c023a2b01c6418bbab18af2` |

## Vérifier les résultats de décembre

Le [registre JSON](registre.json) rattache chaque identifiant au moteur, au modèle, au protocole, à la révision de référence et au fichier à relire. Les empreintes SHA-256 attestent l’identité locale des octets. Elles ne constituent ni une signature indépendante ni une nouvelle validation physique.

**Relecture du 15 décembre.** Le contrôle avec les trois racines externes a vérifié 877 fichiers des lots R26, R28 et R29. La [relecture des traces R30](../reproduction.md#relire-les-forces-et-les-épisodes-dappui) a reproduit à l’octet près les trois registres A, B et C et les six CSV de vols et de charges.

| Lot | Données et provenance | Lecture |
|---|---|---|
| R26, fusion 573a57c | [407 fichiers externes](r26-sha256.csv), 210 404 336 octets, copie de la reprise du 12 décembre dans la revue du 13. Empreintes recalculées. Node 24.22.3 pour les trajectoires d’origine. | `R26.cases.F04` donne le verdict de référence et son empreinte. Les mesures annexes sont des analyses dérivées. Voir [état](../status.md), [commandes](../reproduction.md) et [seuils](../mujoco/mesures.md). |
| R27, diagnostic | Sondes et réintégrations reproduites dans la livraison R28. Les mesures sont conservées dans `preuves/lecture-neuve/Diagnostic.md` et `preuves/reproduction.json`. | Les [comparaisons D01 à D03](../experiments/r28-bilan.md) séparent l’établissement de la posture et la restriction d’action. |
| R28, branche 5ebfd78 | 283 suffixes à 800 Hz, groupés en dix plans, sur un préfixe de 8 000 intervalles de F04. | `R28.series.H.cases.P10auto` donne le geste, les deux contrôles, le verdict et le SHA-256 de `H/P10auto/result.json`. Voir les colonnes `R28.columns`, les [critères](../experiments/r28-protocol.md) et le [plan H](../experiments/r28-H.json). |
| R29, candidat H et sondes | [Registre R29](r29.json), H, M et V dans `essais`, I et J dans `frontiere`. | 140 verdicts épinglés, dont 112 pour H, M et V et 28 pour I et J. `results` donne classe, verdict, chute, saturation et SHA-256 du résultat. J applique les ablations documentées par le banc à la source H. |

Les emplacements ci-dessous sont relatifs à **Documents/Codex/2026-12-13** sur la machine de la revue. Les noms courts du registre reprennent ces deux racines. Un clone Git ne fournit aucun de ces répertoires.

- `revue/outputs/preuves` correspond à `recup-re-le-d-pot-laboratoirehumain/outputs/preuves`. Les scripts de relecture et leurs résultats sont dans le dossier voisin `annexes`.
- `R28/outputs/preuves` correspond à `x20-reprends-mon-projet-de-simulation/outputs/preuves`. Les liens externes au dépôt dans le bilan R28 visent la livraison d’origine. Le champ `livraisonR28` du [catalogue](archives.json) donne les empreintes des fichiers associés.

Dans R26, `inputsSHA256` restitue le journal de l’essai. `gitSHA256` ajoute les empreintes des octets Git au commit de fusion, dont les lecteurs, les évaluateurs et les entrées GetUp. La présence d’un fichier dans ce second ensemble ne prouve pas son exécution. Dans R28, `sourceSHA256` provient du registre d’exécution, `planSHA256` du document Git. Les révisions indiquent les jalons de la série. Quand une sonde a évolué avant son commit, se reporter aux octets exécutés. Les traces R28 complètes ont leurs propres contrôles dans la livraison.

Pour contrôler aussi les 407 fichiers R26, les 10 registres et les 283 résultats R28, remplacer les deux arguments par les dossiers de preuves originaux. Le premier seul permet de vérifier R26. Le contrôle n’écrit aucun fichier.

```sh
npm run docs:check -- ../revue/outputs/preuves ../R28/outputs/preuves
```

## Livraison R29

La racine contenant le clone et l’atlas est le troisième argument facultatif du contrôle. Après construction, depuis le dépôt livré, avec les deux premiers chemins adaptés aux sources originales, on peut vérifier aussi les empreintes des bibliothèques, résultats, vidéos et rapports R29.

~~~sh
node scripts/check-docs.mjs ../revue/outputs/preuves ../R28/outputs/preuves ..
~~~

Le manifeste extérieur `SHA256.txt` couvre les fichiers livrés, dont les blocs volumineux, les incidents et les sources du dépôt. Les répertoires techniques `.git`, `.sites-runtime` et `node_modules` sont exclus, ainsi que le manifeste lui-même. Depuis le dépôt livré, `node scripts/r29-manifest.mjs ..` vérifie les octets et signale séparément les ajouts. Un changement de fichier après la livraison doit être distingué des résultats initiaux. Les [instructions de relecture](../reproduction.md) séparent les deux préfixes des groupes.

## Lâchers R30

Le [protocole A et B](../experiments/r30-protocole.md) compare les deux commandes pour une même course de cible. Chaque ligne des CSV décrit une simulation. Les JSON de relecture regroupent les paires et leurs empreintes.

| Série | Synthèse suivie par Git | Relecture | Intervalles contrôlés | Intervalles refusés |
|---|---|---|---:|---:|
| Développement A | [88 simulations](../experiments/r30-A.csv) | [44 paires](r30-A.json) | 588 352 | 7 |
| Réserve B | [64 simulations](../experiments/r30-B.csv) | [32 paires](r30-B.json) | 392 352 | 1 |

Dans le JSON, `summary` est le SHA-256 du CSV de synthèse. Pour retrouver une simulation, chercher par exemple `A31-R30` dans `measures`. Le champ `raw` identifie le CSV par intervalle **décompressé**, `trajectory` les positions, vitesses et commandes successives et `final` les positions et vitesses finales. Les traces compressées et les résultats détaillés par essai restent externes au clone.

Les refus touchent six paires de A, dont deux intervalles sur A25, et une paire de B, B17. Les listes `totals.gains`, `totals.losses` et `totals.inconclusive` permettent de vérifier le [bilan](../status.md#lâcher-r30). Les [commandes de reproduction](../reproduction.md#lâchers-r30) distinguent le contrôle des trois CSV avec Node seul, la lecture des traces, une nouvelle simulation et la [contre-épreuve C](../experiments/r30-efforts.md).

### Séparations et reprises de charge

Le [bilan R30](../mujoco/r30.md) et les [empreintes de référence](r30-sources.json) accompagnent les trois calculs. La série C soumet six commandes aux forces issues de dix situations de A.

| Série | Mesures par essai | Séparations | Plages de charge bilatérale | Empreintes |
|---|---|---|---|---|
| A · 44 paires | [88 lignes](../experiments/r30-A.csv) | [3 550](../experiments/r30-A-vols.csv) | [306](../experiments/r30-A-charges.csv) | [Lecture A](r30-A.json) |
| B · 32 paires | [64 lignes](../experiments/r30-B.csv) | [2 104](../experiments/r30-B-vols.csv) | [227](../experiments/r30-B-charges.csv) | [Lecture B](r30-B.json) |
| C · 20 forces et 6 commandes | [120 lignes](../experiments/r30-C.csv) | [3 002](../experiments/r30-C-vols.csv) | [323](../experiments/r30-C-charges.csv) | [Lecture C](r30-C.json) |

Les index des CSV expérimentaux commencent à 0 à la prise. Multiplier par 1,25 ms pour obtenir le temps relatif. Chaque séparation continue de garde positive et de charge sous 1 N a une ligne, y compris les pertes très brèves au cours d’une chute. La fin est exclue. L’avance est signée selon la direction de la traction, la distance est la norme du déplacement horizontal. Le champ `charge_bilaterale_i` donne la fin des 40 premiers intervalles consécutifs au-dessus de 30 N par pied après la séparation. Un champ vide indique que cette condition n’a pas été observée. Le journal des charges ne conserve que les plages d’au moins 40 intervalles.

Le décompte des exécutions complètes donne 1 854 304 intégrations avec préparation, dont 1 335 904 intervalles depuis les prises. C inclut 20 recalculs des sources de A, omis des tableaux de relecture pour éviter un doublon. Une interruption de session a précédé l’enregistrement du dernier témoin de pose de C. Seul ce témoin, A40 sous effort R30, a été repris depuis le modèle initial, après vérification des empreintes du plan et de la bande de forces. Les contrôles ont ensuite porté sur les 140 traces de C. Aucun état interrompu n’a été injecté dans le moteur.

Les traces détaillées compressées et les bandes de force restent hors du dépôt. Les lecteurs [A et B](../../scripts/r30-review.mjs) et [C](../../scripts/r30-review-forces.mjs) recalculent les épisodes, les charges, les impulsions, les pressions disponibles et le calme à partir des CSV. Ils conservent les contrôles d’intégration et les bornes articulaires des JSON d’origine. Les empreintes de trajectoire portent aussi sur la préparation. Les [tests physiques R30](../../tests/r30-physics.test.mjs) reproduisent directement les trajectoires des deux mains à 33 cm et les quatre témoins de maintien associés.

## Ce qui reste accessible

L’[audit P1 des objets Git](p1/archives.md) vérifie et permet de restaurer 30 chemins correspondant à 21 contenus distincts. Les trois pièces originales de traction d’octobre restent indisponibles. Les nouvelles simulations ne les remplacent pas.

Les [entrées GetUp et SLOW](../../web/mujoco/local-getup/README.md) sont suivies par Git. Les poids, l’entrée et la référence mesurée sont contrôlés par [le vérificateur de paquet](../../scripts/verify-mujoco-package.mjs). Les [archives des essais d’octobre](https://github.com/berenif/LaboratoireHumain/tree/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/evidence) conservent les traces, vidéos et points de reprise qui étaient suivis par Git. Les [données de test](../fixtures/), les profils et les registres utilisés par les scripts restent disponibles dans le clone. Le [bilan des archives de traction](../experiments/reprise-archives.md) détaille les trois originaux d’octobre manquants et le [manifeste du 17 octobre](publication-2026-10-17.md) les exclusions antérieures.

Le [catalogue des chemins](archives.json) recense **222 cibles absentes** à la révision `573a57c`, soit 335 occurrences dans les documents de l’époque. La clé `n` compte ces occurrences. Pour retrouver les documents qui les citaient, consulter l’[index historique](../README.md#archives).

- 201 chemins relèvent des sorties locales ignorées par Git. La règle d’exclusion est vérifiable, l’existence des originaux reste inconnue.
- 11 fichiers sont retrouvables dans Git. Utiliser `git show REVISION:CHEMIN` avec la révision et le chemin exacts de l’index. Pour contrôler le SHA-256, lire les octets bruts du blob Git. Les anciens guides peuvent désigner une autre version du même fichier.
- Cinq références absolues d’un ancien exécuteur ne sont pas portables. Quatre références de documentation de Rapier ne sont pas retrouvées dans le sous-ensemble importé.
- Le [rapport de prévision B compressé](coordination-prototype-2026-10-12/native-run/002-B-planning-000.json.gz) correspond au chemin historique sans suffixe gzip. L’ancienne ancre Pages renvoie désormais au [guide de sa révision](https://github.com/berenif/LaboratoireHumain/blob/f8d1fbef3d28e7e5f4c0ca56d4437a19950fe07c/README.md#deploy-to-github-pages).

`npm run docs:check` vérifie les liens Markdown locaux en ligne hors blocs clôturés, les ancres de titres simples, les commandes npm des guides, les clés R26, R28 et R29 ainsi que les plans et manifestes associés. Il compare les absences historiques au catalogue. Les URL externes, citations textuelles, variantes complexes de Markdown et données externes non fournies échappent à ce contrôle. La [procédure](../reproduction.md) sépare les vérifications locales des nouvelles intégrations.

## Sources récupérables dans Git

Les liens suivants visent les dernières révisions de modification retrouvées avant la suppression. Les empreintes complètes figurent dans le catalogue. Le dépôt local complet permet aussi de vérifier chaque blob sans accès réseau.

| Fichier historique | Révision | Début du SHA-256 |
|---|---|---|
| [scripts/capture-physics-baseline.mjs](https://github.com/berenif/LaboratoireHumain/blob/493d887afe044838f2615102fc882aaea8c53aad/scripts/capture-physics-baseline.mjs) | 493d887a | 1bff46daeac6 |
| [scripts/evaluate-standing-h8.mjs](https://github.com/berenif/LaboratoireHumain/blob/493d887afe044838f2615102fc882aaea8c53aad/scripts/evaluate-standing-h8.mjs) | 493d887a | ec86a93b004e |
| [tests/balance-controller.test.mjs](https://github.com/berenif/LaboratoireHumain/blob/186b747d89ec634a024ba4d7cc6c3c6da7c674f1/tests/balance-controller.test.mjs) | 186b747d | 2d801df3b032 |
| [scripts/protocol-five-cycle-acceptance.mjs](https://github.com/berenif/LaboratoireHumain/blob/60b9e010773560968fad3a18ddb27a8cb9a768e6/scripts/protocol-five-cycle-acceptance.mjs) | 60b9e010 | 2b0be1c53a60 |
| [src/character/physics-settings.ts](https://github.com/berenif/LaboratoireHumain/blob/493d887afe044838f2615102fc882aaea8c53aad/src/character/physics-settings.ts) | 493d887a | 5a94b944a7af |
| [src/character/EmbodiedCharacter.ts](https://github.com/berenif/LaboratoireHumain/blob/186b747d89ec634a024ba4d7cc6c3c6da7c674f1/src/character/EmbodiedCharacter.ts) | 186b747d | 1740416d75ee |
| [scripts/probe-standing-causality.mjs](https://github.com/berenif/LaboratoireHumain/blob/493d887afe044838f2615102fc882aaea8c53aad/scripts/probe-standing-causality.mjs) | 493d887a | 047ef627b727 |
| [rust/crates/model/data/canonical-v1.json](https://github.com/berenif/LaboratoireHumain/blob/186b747d89ec634a024ba4d7cc6c3c6da7c674f1/rust/crates/model/data/canonical-v1.json) | 186b747d | 083c13b2cce2 |
| [src/character/CoordinatedStandingController.ts](https://github.com/berenif/LaboratoireHumain/blob/8c32e8f5b0dd7e41a6b4950e5497b4bebe51921a/src/character/CoordinatedStandingController.ts) | 8c32e8f5 | e38250ce02a4 |
| [scripts/standing-distal-preview.mjs](https://github.com/berenif/LaboratoireHumain/blob/493d887afe044838f2615102fc882aaea8c53aad/scripts/standing-distal-preview.mjs) | 493d887a | b2c564dd735c |
| [scripts/standing-coupled-speed.mjs](https://github.com/berenif/LaboratoireHumain/blob/493d887afe044838f2615102fc882aaea8c53aad/scripts/standing-coupled-speed.mjs) | 493d887a | 24f2124671a8 |
