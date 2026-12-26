# Reproduire les observations

Depuis la racine du dépôt. Les dossiers de sortie doivent être neufs. Garder les [originaux identifiés par leurs empreintes](evidence/README.md) séparés de tout résultat recalculé. Une relecture ne relance pas le contrôleur.

## Accessible après installation

Utiliser Git, npm et Node.js 24 LTS ou 22 à partir de 22.13.0. Prévoir un accès au registre ou un cache conforme au [fichier de verrouillage](../package-lock.json). Les [dépendances des études](evidence/README.md#dépendances-des-études) expliquent le passage à jsdom 29. Pour l’installation et la carte des sources, voir [Contribuer](../CONTRIBUTING.md). Les deux suites suivantes utilisent Node et le paquet MuJoCo construit localement. Elles incluent des simulations courtes et la relecture des mesures publiées. Elles ne relancent aucune campagne complète.

```sh
npm ci
npm run check
npm run check:companion
```

Dans un clone, le [contrôle documentaire](../scripts/check-docs.mjs) appelle `git ls-files`. Dans `LaboratoireHumain-Sources.zip`, il vérifie les empreintes du fichier `SHA256SUMS` après extraction, sans Git. Pour modifier les sources, utiliser un clone ou lancer `git init` dans le dossier extrait. Une archive ZIP téléchargée depuis GitHub ne comporte pas ce manifeste.

Le [workflow MuJoCo](../.github/workflows/mujoco.yml) exécute ces deux suites dans des dossiers séparés sous Ubuntu avec Node 22.13.0. Dans un même clone, les lancer successivement car elles écrivent dans `web/dist/`. Pour isoler une étape, consulter le tableau. Les commandes `test:balance`, `test:coordination`, `test:coordination-ui` et `test:r29` s’utilisent après `npm run build`.

| Vérification locale | Ce qu’elle couvre | Dans le workflow MuJoCo |
|---|---|---|
| `npm run docs:check` et `npm run lint` | Liens internes, ancres, commandes des guides, scripts npm, workflows et registres R26 à R30. `lint` ajoute la syntaxe JavaScript. Les originaux externes exigent leurs propres dossiers. | Oui, via `check` |
| `npm run test:portable` | Construction, empreintes, parité du réseau et des correcteurs, contrats algébriques, terrain, équilibre et témoins R29 et R30. L’audit d’octobre exigeant des archives reste séparé. | Oui, via `check` |
| `npm run test:terrain` et `npm run test:balance` | Contacts, parcours sur relief, marche, disque, traction et relevage | Oui, via `test:portable` |
| [`npm run test:coordination`](#vérifier-la-coordination) | Profil, tâches motrices, retour au témoin, import et réintégration de commandes A/B | Oui |
| [`npm run test:p1` et `npm run verify:p1`](evidence/p1/reproduction.md) | Conversion sur deux BVH, observateurs, critères et relecture des 4 011 lignes des neuf journaux P1 | Oui |
| [`npm run replay:p1 -- boundary/0`](evidence/p1/reproduction.md#rejouer-une-entrée) | Recalcul d’essais désignés par identifiant et comparaison des lignes aux journaux | Un témoin dans `test:p1` |
| [`npm run test:p2` et `npm run verify:p2`](#refaire-les-expériences-p2) | Corps, correction V4, intentions V5, comparaison de trajectoires, lecture des 264 simulations, des 144 tractions complémentaires et des relevés mobiles | Oui |
| `npm run test:r29` et `node --test tests/studio-recorder.test.mjs tests/challenge.test.mjs` | Décisions R28 et R29, intégrité, enregistrement et défi de lâcher | Oui |
| `npm run test:tools` | Copies GetUp, serveur local, provenance des dépendances et planches de traction | Oui, via `check` |
| `npm run test:compact` | Dimensions du compagnon, appuis, freinage, relevage, pelage, moufle et relecture | Oui, via `check:companion` |
| [`npm run test:presence:node` et `npm run test:presence:activities:node`](mujoco/presence.md#vérification) | Comportement, apprentissage, mémoire et parcours physiques des activités et des défis | Oui, via `check:companion` |
| `npm run verify:observer` et `npm run verify:movement` | Construction et relecture des [journaux V1 et V2](evidence/mouvement/README.md), sans nouvelle simulation | Oui, via `npm run check:movement` dans `check` |
| `npm run test:movement` et `npm run test:adaptive` | Tests de l’observateur, de la référence et des virages, avec de nouvelles intégrations | Oui, via `check:movement` |
| `npm run test:legacy` | Outils et contrats de la version historique, avec Node et Python 3, sans compilation Rust | Oui, après `check` |

### Vérifier le site avant publication

Avec [Chromium installé](#navigateur), la tâche `application` enchaîne les contrôles suivants. `npm run build:pages` vérifie le paquet puis génère les deux rapports directement dans le site. Les tests ouvrent les mêmes fichiers que ceux destinés à la publication.

```sh
npm test
npm run test:comfort
npm run test:getup-parity
npm run build:pages
npm run test:coordination-ui
node scripts/p1/test-report.mjs web/dist/p1.html
node scripts/p2/test-report.mjs web/dist/p2.html
node scripts/p2/test-ui.mjs
node scripts/p2/bench.mjs --dpr 1
```

Les [contrôles P1](../scripts/p1/test-report.mjs) et [P2](../scripts/p2/test-report.mjs) vérifient la consultation des rapports hors ligne et le téléchargement des CSV. Le [parcours tactile](../scripts/p2/test-ui.mjs) et le [banc mobile](../scripts/p2/bench.mjs) testent l’interface, la marche et GetUp avec un écran émulé.

Une demande de fusion exécute les contrôles sans déployer. Sur `main`, après la réussite des deux tâches et hors demande de fusion, GitHub Pages publie `web/dist/`. Le [workflow historique Rust](../.github/workflows/deploy-pages.yml) reste manuel et indépendant.

Pour conserver les rapports séparément, utiliser `npm run reports:p1` et `npm run reports:p2`. Les fichiers restent dans `outputs/`. Les commandes `npm run test:p1-report` et `npm run test:p2-ui` construisent et vérifient ces exemplaires locaux. Une nouvelle construction de l’application remet les deux rapports de `web/dist/` à part dans `web/proofs/build-preserved/`, avec leur empreinte dans le nom.

### Refaire la validation P1

Le [guide de reproduction P1](evidence/p1/reproduction.md) sépare la relecture locale, la conversion CMU et l’examen des 24 prises supplémentaires, les simulations et l’audit de l’historique Git. Pour parcourir les résultats avec les données incluses dans le dépôt, lancer `npm run reports:p1` et ouvrir `outputs/p1.html`. Les résultats restent distincts des originaux historiques.

### Refaire les expériences P2

Consulter le [protocole](experiments/p2-protocole.md), les [résultats](evidence/p2/README.md) et le [parcours sur téléphone](evidence/p2/mobile.md). Les mesures navigateur et les simulations à pas fixe ont des journaux séparés.

1. `npm run verify:p2` relit les fichiers avec leurs empreintes, recalcule chaque critère, la sélection du gain V4 et la validation sur les cas réservés. `npm run test:p2` refait aussi des simulations témoins et vérifie la cohérence des mesures navigateur.
2. `npm run reports:p2` produit le rapport autonome `outputs/p2.html`. Ouvrir ce fichier dans un navigateur. Les trois études y sont incluses. Dans **Mesure mobile**, importer les exports d’un appareil ou les quatre exemples du [banc hors ligne](evidence/p2/mobile.md#deux-parcours-hors-ligne). Pour conserver plusieurs versions du rapport, indiquer un fichier neuf, par exemple `npm run reports:p2 -- outputs/p2-bis.html`.
3. Pour répéter les 264 simulations, choisir un dossier neuf. La [campagne](../scripts/p2/study.mjs) utilise jusqu’à trois travailleurs. Elle vérifie d’abord les 12 témoins, ajuste le gain sur le développement, puis écrit le modèle avant la validation. Le contrôle final exige les mêmes valeurs et empreintes de trajectoires, jusqu’au dernier bit. Les originaux ont été calculés sous Linux x64 avec Node 24.22.3.

```sh
npm run study:p2 -- outputs/p2-repeat
npm run verify:p2 -- outputs/p2-repeat
```

Le [complément exploratoire](experiments/p2-transfert.md) garde la commande figée et combine les six autres morphologies avec les deux mains, les six réponses et les deux forces de l’atelier. Les 144 essais s’exécutent en série. Les fichiers de la campagne initiale restent indépendants.

```sh
npm run transfer:p2 -- outputs/p2-transfer
npm run verify:p2 -- --transfer outputs/p2-transfer
```

Les contrôles suivants nécessitent Playwright. Exécuter chaque mesure seule et garder les réglages de la machine constants. Le banc construit le fichier HTML autonome, actionne les boutons de l’atelier, contrôle le résultat physique et écrit les JSON et les captures dans le dossier indiqué. L’option `--online` sert le paquet construit depuis un serveur local. `--only walk` et `--only rise` isolent un scénario.

```sh
npx playwright install --with-deps chromium webkit
npm run test:p2-ui
node scripts/p2/test-report.mjs --browser webkit
node scripts/p2/test-ui.mjs --offline --all-bodies --out outputs/p2-corps
npm run bench:p2 -- --browser chromium --dpr 3 --out outputs/p2-chromium
npm run bench:p2 -- --browser webkit --dpr 3 --out outputs/p2-webkit
```

L’option `--all-bodies` rejoue sur les sept corps à 320 × 568 pixels la poussée qui provoque quatre chutes. La suite ordinaire rejoue ce cas sur la petite taille. Les deux vérifient les verdicts, la durée, le coût des bras et le pic de glissement.

Le [test du rapport P2](../scripts/p2/test-report.mjs) télécharge les huit CSV des études, puis vérifie l’accès direct à `#mobile` et cinq autres exports dans une page neuve. Chromium fonctionne avec le réseau désactivé. Sous WebKit 26.0 Linux, le mode hors ligne forcé de Playwright empêche même la lecture des fichiers locaux sélectionnés. Le banc ouvre donc le rapport sur disque, bloque les requêtes HTTP et vérifie que le seul chargement est celui du HTML. Les tests de marche et de relevage de l’atelier conservent le mode hors ligne forcé.

Pour la [comparaison avec a646e68](evidence/p2/mobile.md#comparaison-de-la-marche-dans-chromium), construire séparément cette révision avec `npm ci` et `npm run build` dans un second dossier. Copier son `web/dist` dans `outputs/p2-before` de la version courante. Lancer la même [sonde](../scripts/p2/compare-mobile.mjs) depuis la version courante après `npm run build`. Utiliser des noms neufs à chaque passage. Inverser l’ordre pour la deuxième paire.

```sh
node scripts/p2/compare-mobile.mjs --dist outputs/p2-before --out outputs/avant-1.json
node scripts/p2/compare-mobile.mjs --dist web/dist --out outputs/apres-1.json
```

### Vérifier la coordination

Depuis la racine, après `npm ci`, construire les modules réellement utilisés par le navigateur. On peut omettre `npm run build` si `test:portable` vient de construire le paquet.

```sh
npm run build
npm run test:coordination
```

Les [tests du contrôleur](../tests/coordination-controller.test.mjs) vérifient notamment la compatibilité des axes, le bras tenu et le retour à la commande initiale lorsqu’une résolution échoue. Les [tests de relecture](../tests/coordination-replay.test.mjs) contrôlent le [journal des commandes](mujoco/enregistrement.md#conserver-une-paire-ab) et les trajectoires des virages directs à 31 et 35 N. Dans chaque cas, les deux trajectoires doivent retrouver l’empreinte du témoin et garder `activeTicks = 0`. B indique `direct-pad`.

Pour contrôler aussi l’interface, installer le navigateur de Playwright une fois, puis lancer le parcours. Sur un poste déjà équipé de Chromium, on peut définir [`CHROMIUM_PATH`](#navigateur) et omettre l’installation.

```sh
npx playwright install --only-shell chromium
npm run test:coordination-ui
```

Le [test Chromium](../scripts/verify-coordination-ui.mjs) sert `web/dist` sous `/LaboratoireHumain/` sur un port local libre. Il ouvre le compagnon en pause avec `#pause=1`, sélectionne **Référence CMU** et vérifie le changement de contrôleur après deux secondes de réception, les trois courbes de foulée et le message **Insuffisant** en course. Il télécharge la paire, recharge la page, importe le fichier et relance les deux simulations. Les commandes et les bilans doivent rester identiques, sauf le temps de calcul `stepMs`.

Après publication, pour tester le site avec ce même parcours depuis Bash, utiliser `SITE=https://berenif.github.io/LaboratoireHumain/ npm run test:coordination-ui`. Le navigateur lit la paire localement.

Pour [refaire l’exemple de traction](mujoco/coordination.md#exemple-mesuré-le-20-décembre-2026), exécuter ce bloc dans Bash après la construction. Il vérifie l’empreinte de la banque compressée contre son résumé, appelle le lecteur de l’atelier, puis simule les deux mondes. La sortie JSON contient les mêmes rubriques que **Exporter la paire**. Le temps par intervalle dépend du poste.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {balanceLab} from './scripts/check-balance.mjs'
import {exampleTape, ReplayPair} from './web/dist/command-replay.js'
import {cmuProfile} from './web/dist/cmu-profile.js'
import {comparisonFile} from './web/dist/coordination-file.js'
import {humanBank} from './web/dist/reference-bank.js'

const bytes = readFileSync('web/dist/cmu-validation.json.gz')
const summary = JSON.parse(readFileSync('docs/evidence/coordination/validation.json', 'utf8'))
assert.equal(createHash('sha256').update(bytes).digest('hex'), summary.bankSHA256)
const lab = await balanceLab()
lab.bank = await humanBank(cmuProfile.target.axes, () => new Response(bytes))
assert.equal(lab.bank?.cycles.length, summary.cycles)
const tape = exampleTape(true)
const pair = new ReplayPair(lab, tape)
try {
  while (pair.advance()) {}
  console.log(comparisonFile(tape, null, pair.results()))
} finally {
  pair.dispose()
}
JS
```

Lire `results[0]` pour A et `results[1]` pour B. Vérifier `controller`, `profile`, `coordination.activeTicks`, `behaviour.falls` et `stop.passed`. Dans `human`, vérifier séparément `walk.sufficient` et `run.sufficient` avant de convertir `rmseRad` en degrés. Le [registre CMU](evidence/README.md#coordination-humaine) précise ce qu’il manque pour reproduire toute la campagne.

### Équilibre à 360°

Le [banc de rattrapage](../scripts/check-balance.mjs) produit une ligne JSON par essai. Il utilise `Balance` sans coordination CMU, avec `adaptiveRecovery: false` par défaut. Dans l’atelier, choisir **Référence CMU** sur sol plat normal et décocher **Coordination humaine expérimentale** et **Rattrapage adaptatif · essai** pour retrouver ces réglages. **Une commande qui se termine sans erreur peut contenir des chutes et des arrêts refusés.** Lire les [critères de marche et d’arrêt](mujoco/mesures.md#lire-une-marche-en-mode-360) avant de compter les succès.

Les [tests de posture](../tests/balance.test.mjs) utilisent le même modèle. Pour les isoler après construction, lancer `node --test --test-name-pattern="station, soulager|opposé|allégée|en plein pas|effort léger|impulsion latérale|vol initial" tests/balance.test.mjs`. Les valeurs affichées concernent le centre de masse par rapport aux pieds, la course du poignet par rapport à l’épaule, la position du pied à sa remise en charge et la distance parcourue sous poussée. La position du pied est prise au premier intervalle au-dessus de 30 N. La qualification d’un pas complet demande en plus une charge maintenue.

Sans option, le banc teste cinq gestes dans huit directions, soit 40 essais. Les angles augmentent de l’avant vers la gauche du mannequin. `--degrees` fixe le pas angulaire, en degrés. `--yaw=37` tourne le mannequin et la sollicitation de 37° avant le départ. `--baseline` remplace le contrôleur 360° par R29.

| Sollicitation | Options à ajouter à `node scripts/check-balance.mjs` |
|---|---|
| 15 N au torse pendant 150 ms, 72 directions | `--only=mild --degrees=5` |
| 100 N pendant 100 ms, mannequin tourné, 360 directions | `--only=push --degrees=1 --yaw=37` |
| 100 N pendant 150 ou 200 ms | `--only=push --seconds=.15 --degrees=1` puis remplacer `.15` par `.2` |
| 120 N pendant 400 ms, puis relevage | `--only=fall --degrees=1` |
| Cible fixe à 33 ou 50 cm après une montée de 0,5 s | `--only=pull --degrees=1` ou `--only=strong --degrees=1`. Refaire avec `--hand=right` pour la main droite. |
| Marche sous 35 N pendant 5 s | `--only=walk --degrees=1` |
| Marche sous 45 N pendant 20 s | `--only=walk --newtons=45 --seconds=20 --degrees=10` pour les 36 angles initiaux. Passer à `--degrees=1` pour les 360 angles. |
| Poussée maintenue jusqu’à la chute, huit directions | `--only=walk --newtons=120 --seconds=4.5` |
| Cible à 18 cm/s pendant 6 s | `--only=drag --degrees=1` pour la main gauche. Refaire avec `--hand=right` puis avec `--body=torso`. |

Chaque essai commence par deux secondes de station. Le banc contrôle les efforts externes, les limites des commandes, la continuité de la pose et l’identité du monde. L’observation se poursuit quatre secondes après la coupure. Si GetUp est intervenu, elle peut durer jusqu’à 30 s après la coupure pour obtenir une seconde de calme. Le champ `stop.timeToQuiet` mesure le délai jusqu’au début de la dernière période calme. Il vaut `null` si celle-ci dure moins d’une seconde.

#### Rejouer les arrêts

Le [banc de freinage](../scripts/check-balance-stops.mjs) appelle le même `simulate` pour chaque marche. Après construction, commencer par les trois directions qui distinguent le pas tardif, la première réception et l’appui en cours au lâcher. Chaque commande produit les résultats individuels sur la sortie standard et les effectifs et empreintes sur la sortie d’erreur. Le code de sortie vaut 1 dès qu’au moins une marche ou un arrêt est refusé. Les autres essais sont conservés.

| Série | Commande | Entrées |
|---|---|---|
| Vérification rapide | `node scripts/check-balance-stops.mjs` | 24°, 152° et 168° sous 35 puis 45 N, pendant 5 et 20 s, soit 12 essais |
| Grille à 1° | `node scripts/check-balance-stops.mjs --series=grid --workers=6` | Les quatre mêmes conditions, de 0° à 359° |
| Angles et lâchers décalés | `node scripts/check-balance-stops.mjs --series=reserve --workers=6` | Les 360 [entrées fixées avant réglage](status.md#contrôle-du-freinage), avec rotation commune du corps et de l’effort |

Réduire `--workers` pour limiter les calculs simultanés. Les lignes restent ordonnées par série et direction. Chaque ligne donne le groupe, la direction relative, l’orientation, la force, la durée et le champ `result`. Comparer les [empreintes](evidence/README.md#marche-dans-360-directions) sur ce dernier champ uniquement. Les campagnes complètes sont distinctes des tests automatiques.

#### Comparer le glissement sous charge

Le [générateur](../scripts/balance-cases.mjs) fournit aussi `--series=development` (les 12 vérifications rapides et leurs miroirs) et `--series=long` (180 paires). `--list` écrit les seules entrées. Pour le jeu long, la graine `0x5e17c0de` initialise xorshift32. Dans chacun des 15 secteurs de 12° entre 0 et 180°, tirer un angle par combinaison de 35, 40 et 45 N avec 0°, 37°, 90° et 180° de lacet initial. Écarter les angles entiers et demi-entiers et ajouter leur miroir. Les deux membres partagent le même lâcher entre 12 800 et 15 999 intervalles, tiré par tranche puis mélangé. La série `reserve` reste celle à demi-degrés de 4 à 5 s.

La référence de la campagne sur Linux est [`78f37a6`](https://github.com/berenif/LaboratoireHumain/commit/78f37a6cd94649b8ad7daec32ed71c85a1b801c3), tête de la branche principale au départ. Elle contient la [première révision de la réception](https://github.com/berenif/LaboratoireHumain/commit/e08a206b63f75dcbb77cae4efa4c19b9df0e1811), le guidage en vol, le mouvement des bras et le freinage. Le témoin historique [`4faae61`](https://github.com/berenif/LaboratoireHumain/commit/4faae61ffc74e9725ff9f96ba72349862dc15ea0) reproduit la posture de [`1fb3f71`](https://github.com/berenif/LaboratoireHumain/commit/1fb3f71cf036b05a1762f4e44cfaa78cfd54844a) avant cette réception. Il sert à retrouver les résultats antérieurs.

La commande à éprouver a été figée à `0e60fc9aa6103e175b3b0a5a12deec8d43ad0e2a`. Utiliser la même version de Node pour les deux constructions. Chaque répertoire doit avoir son propre `web/dist`. L’option `--baseline` sélectionnerait R29. Les sollicitations du banc arrivent directement au torse, indépendamment de l’assistance du disque.

Pour préparer les deux dossiers depuis un dépôt Git contenant la révision de départ, on peut utiliser ces commandes Bash. Le calcul du 16 décembre a utilisé Node 24.22.3, npm 11.19.1, Debian 13 x86-64 et MuJoCo 3.17.0 WASM.

```sh
mkdir ../avant
git archive 78f37a6cd94649b8ad7daec32ed71c85a1b801c3 | tar -xf - -C ../avant
(cd ../avant && npm ci && npm run build)
npm ci
npm run build
```

Dans chaque version, après `npm ci`, lancer les commandes ci-dessous dans des fichiers neufs. Remplacer `a` par `b` pour le candidat. Avec la référence, conserver aussi les sorties des séries dont le code est 1. Utiliser un terminal qui conserve les octets UTF-8 lors de la redirection, par exemple PowerShell 7.4 ou ultérieur.

```sh
npm run build
node scripts/check-balance-stops.mjs --series=development --workers=1 --slip-out=a-dev-slip.jsonl > a-dev.jsonl 2> a-dev.log
node scripts/check-balance-stops.mjs --series=grid --workers=6 --slip-out=a-grid-slip.jsonl > a-grid.jsonl 2> a-grid.log
node scripts/check-balance-stops.mjs --series=reserve --workers=6 --slip-out=a-reserve-slip.jsonl > a-reserve.jsonl 2> a-reserve.log
node scripts/check-balance-stops.mjs --series=long --workers=6 --slip-out=a-long-slip.jsonl > a-long.jsonl 2> a-long.log
```

Avant réglage, répéter `development` avec trois puis quatre travailleurs et une dernière fois sans `--slip-out`. Vérifier l’égalité exacte des résultats physiques. Pour chaque entrée, calculer le plus grand score moins le plus petit des trois relevés. Le maximum de ces 24 écarts donne la tolérance en mm, ici zéro. Réserver les deux dernières séries à une version figée. Si les résultats servent ensuite au réglage, les conserver comme régressions et passer au numéro suivant de `--round` pour les deux versions des séries réservées.

Réunir les fichiers de chaque paire puis exécuter le [comparateur](../scripts/compare-balance-stops.mjs) pour chaque série avec le même numéro. Il vérifie la présence et l’ordre des entrées, les [fenêtres de mesure](mujoco/mesures.md#glissement-sous-charge-pendant-une-demi-seconde) et les verdicts. Un identifiant encode direction, lacet, force et durée en intervalles à 800 Hz. `refused` liste les refus et `worst` les dix plus fortes hausses de glissement. Le code de sortie vaut 1 si un arrêt ou une marche du candidat échoue, si le solveur reste indisponible après reprise ou si l’un des deux gains est insuffisant.

```sh
node scripts/compare-balance-stops.mjs --series=development --noise=0 a-dev.jsonl a-dev-slip.jsonl b-dev.jsonl b-dev-slip.jsonl
node scripts/compare-balance-stops.mjs --series=grid --noise=0 a-grid.jsonl a-grid-slip.jsonl b-grid.jsonl b-grid-slip.jsonl
node scripts/compare-balance-stops.mjs --series=reserve --noise=0 a-reserve.jsonl a-reserve-slip.jsonl b-reserve.jsonl b-reserve-slip.jsonl
node scripts/compare-balance-stops.mjs --series=long --noise=0 a-long.jsonl a-long-slip.jsonl b-long.jsonl b-long-slip.jsonl
```

#### Vérifier les journaux complets

Le [lecteur de campagne](../scripts/verify-balance-evidence.mjs) vérifie séparément les deux constructions, les répétitions, chaque empreinte de groupe et les verdicts. Il recalcule les six gains sans arrondi et conserve les refus. Le dossier de mesures contient une liste `.cases` par série, ainsi que deux répertoires `ref` et `candidate`. Dans cet exemple Bash, le dépôt courant contient le candidat et `../avant` la référence. Préparer les deux avec `npm ci` et `npm run build`. Utiliser des fins de ligne LF pour reproduire les empreintes des scripts et du verrou npm.

```sh
data="$PWD/../mesures"
mkdir "$data" && mkdir "$data/ref" "$data/candidate"
for set in anchors development grid reserve long; do
  node scripts/check-balance-stops.mjs --series="$set" --list > "$data/$set.cases"
done
node scripts/verify-balance-evidence.mjs --fingerprint=../avant > "$data/ref/sources.sha256"
node scripts/verify-balance-evidence.mjs --fingerprint=. > "$data/candidate/sources.sha256"
```

Exécuter le bloc suivant depuis chaque version, en réglant `out` sur le répertoire correspondant. Garder la variable absolue `data` du même terminal. Les deux commandes sans observateur permettent de vérifier les 12 témoins et l’absence d’effet de la mesure. L’ordre des trois répétitions peut changer. Le lecteur vérifie les scores essai par essai et conserve la dispersion mesurée.

```sh
out="$data/candidate"  # ou "$data/ref" pour la référence
node scripts/check-balance-stops.mjs --series=anchors --workers=2 > "$out/anchors.out" 2> "$out/anchors.summary"
node scripts/check-balance-stops.mjs --series=development --workers=4 > "$out/plain.out" 2> "$out/plain.summary"
run_series() {
  node scripts/check-balance-stops.mjs --series="$1" --workers="$3" --slip-out="$out/$2.slip" > "$out/$2.out" 2> "$out/$2.summary"
}
run_series development dev1 3
run_series development dev2 1
run_series development dev3 4
run_series grid grid 4
```

Depuis le candidat, ajouter `--through=development` ou `--through=grid` à la commande de lecture ci-dessous pour examiner les seules séries déjà terminées. Un bilan partiel porte toujours `complete=false`. Une fois le candidat figé et la grille vérifiée, appeler `run_series reserve reserve 4` puis `run_series long long 4` dans chaque version en conservant le bon `out`.

```sh
node scripts/verify-balance-evidence.mjs --data="$data" --reference=../avant > "$data/rapport.json"
```

Pour contrôler un rapport existant, remplacer la redirection par `--check="$data/rapport.json"`. Pour une nouvelle série indépendante, passer le même `--round` au générateur, au banc et au lecteur. Le numéro concerne uniquement `reserve` et `long`. Les enregistrements refusés restent dans leurs fichiers d’origine.

Dans la campagne sur Linux, les deux constructions partagent les mêmes dépendances installées. Les 26 fichiers comparés comprennent le verrou npm, le banc, le modèle, les ressources et le moteur. Seules les empreintes de `web/dist/balance.js` et `web/dist/balance-dynamics.js` changent. Le lecteur vérifie aussi l’identité des 24 entrées de développement avec les lignes homologues de chaque grille.

Les constructions qui importent la commande de course incluent aussi `web/dist/pull-gait.js` dans le relevé des empreintes. Les rapports historiques gardent leurs 26 fichiers.

Pour **contrôler les enregistrements livrés** sans refaire les simulations, extraire [l’archive de mesures](evidence/README.md#campagne-de-marche-sous-linux) à côté du projet. Préparer les deux constructions comme ci-dessus. Les commandes suivantes partent du dépôt et utilisent le dossier extrait sans y écrire.

```sh
data="$PWD/../mesures"
(cd "$data" && sha256sum --quiet -c SHA256SUMS)
node scripts/verify-balance-evidence.mjs --data="$data" --reference=../avant --check="$data/balance-360.json"
cmp docs/evidence/gestes-disque.json "$data/gestures/bilan.json"
```

Le dossier `relecture` contient aussi les calculs répétés avec le compteur de l’atelier et l’observateur en parallèle. Le dossier `atelier` conserve les essais séparés du fichier HTML dans le navigateur. Les commandes du fichier `LIRE-MOI.md` de l’archive reconstruisent les tableaux et la page interactive à partir de ces enregistrements.

#### Revoir les contacts à 800 Hz

Le [lecteur de traces](../scripts/trace-balance.mjs) relance uniquement les identifiants demandés avec le banc de la construction désignée. Il vérifie les sources, puis exige l’égalité du résultat physique entier et de la mesure de glissement avant d’écrire le CSV compressé. Il refuse d’écraser un CSV existant. Les empreintes portent sur le CSV décompressé, avec séparateur virgule, point décimal, UTF-8 et LF.

```sh
ids="152/0/45/4000 208/0/45/4000 24/0/45/4000 336/0/45/4000 168/0/35/16000 192/0/35/16000"
node scripts/trace-balance.mjs --build=../avant --records="$data/ref/dev1" $ids > "$data/ref/dev1.trace-index"
node scripts/trace-balance.mjs --build=. --records="$data/candidate/dev1" $ids > "$data/candidate/dev1.trace-index"
```

Dans `dev1.traces`, `tick` compte les intervalles depuis la poussée et `offset` depuis le lâcher. Une valeur de −200 désigne le début des 250 ms qui précèdent le lâcher. Chaque ligne associe la charge résolue à la pose actualisée en fin d’intervalle. Positions et gardes sont en m, vitesses du centre de masse en m/s et forces en N. `saturated` compte les moteurs en butée et `retried` indique un retour à la consigne initiale. Les suffixes 7 et 10 désignent respectivement les pieds droit et gauche. `cop_x` donne l’abscisse locale du contact moyen en mm et `approach` la vitesse tangentielle avant le contact en mm/s. `mm`, `dx`, `dy` donnent la distance et les composantes signées sous charge en mm, `window` le cumul glissant dès que 400 intervalles sont disponibles. Pour une autre série, remplacer `dev1` par son nom et choisir ses identifiants.

#### Vérifier le freinage à deux angles

Ces huit essais reprennent les [comparaisons de force et de durée](status.md#contrôle-des-directions-intermédiaires). Avec les sources `b9745a2`, les quatre arrêts à 35 N passent. À 45 N, le dernier pas est tardif à 24° et la dérive dépasse 5 cm à 152°, pour les deux durées. Les huit arrêts passent avec la commande révisée. Les durées sont en secondes et les distances en mètres. Pour refaire les quatre séries complètes sur une révision antérieure au banc de freinage, remplacer `[24, 152]` par `Array.from({length:360}, (_, i) => i)` puis comparer les [empreintes par série](evidence/README.md#marche-dans-360-directions).

```sh
node --input-type=module -e "
import { balanceLab, simulate } from './scripts/check-balance.mjs'
import { createHash } from 'node:crypto'
const lab = await balanceLab()
const angles = [24, 152]
for (const [newtons, seconds] of [[35, 5], [35, 20], [45, 5], [45, 20]]) {
  const hash = createHash('sha256')
  let marches = 0, arrets = 0, chutes = 0, relevages = 0, calmes = 0
  for (const degrees of angles) {
    const [r] = simulate(lab, [{degrees, newtons, seconds, sustained:true}])
    hash.update(JSON.stringify(r) + '\n')
    marches += Number(r.walking.continuous)
    arrets += Number(r.stop.ok)
    chutes += Number(r.fall)
    relevages += Number(r.getup)
    calmes += Number(r.steady)
    if (r.walking.continuous && r.stop.ok) continue
    console.log(degrees, r.stop)
  }
  console.log({newtons, seconds, marches, arrets, chutes, relevages, calmes,
    sha256:hash.digest('hex')})
}"
```

Pour dater un dépassement, suivre `plantedDrift` dans le [banc](../scripts/check-balance.mjs). Dès que la charge dépasse 30 N, mémoriser la position horizontale du pied en début d’intervalle. Mesurer le déplacement à chaque fin d’intervalle jusqu’à une charge ≤ 30 N. La première distance > 0,05 m donne l’instant `(i + 1) / 800` depuis le début de l’effort. Pour un pas tardif, relever `c.state.phase` après `checkedStep` à l’indice `Math.round(800 * steps.at(-1).lift)`. Le JSON donne les maxima et les instants de décollage. La phase et le premier franchissement demandent de suivre l’exécution du banc.

#### Tourner le mannequin et la poussée ensemble

Le troisième argument de `simulate` tourne le mannequin et l’effort d’un même angle. Garder les directions relatives de 1° et 359°. Le pied 10 est le gauche, le 7 est le droit. Les deux premiers temps sont comptés depuis le début de la poussée, le dernier depuis la coupure.

```sh
node --input-type=module -e "
import { balanceLab, simulate } from './scripts/check-balance.mjs'
const lab = await balanceLab()
for (const yaw of [0, 37, 90, 180]) for (const degrees of [1, 359]) {
  const [r] = simulate(lab, [{degrees, newtons:45, seconds:20, sustained:true}], yaw)
  console.log(yaw, degrees, r.steps[0].foot, r.steps[0].lift, r.steps[1].lift,
    r.stop.lastLift, r.stop.ok)
}"
```

#### Repartir et prolonger une marche

Le [test de reprise](../tests/balance.test.mjs) passe plusieurs gestes à un même appel de `simulate` pour conserver le monde après la chute. Pour les essais isolés d’une minute, fixer `seconds` à 60 et répéter les poussées de 15, 25 et 35 N à 0°, 66°, 135°, 180° et 270°. Pour les tractions, utiliser `speed:0.18` et les corps 16, 13 et 1 à 0°, 45°, 95°, 180° et 300°.

Pour les 16 enchaînements du [contrôle du freinage](status.md#contrôle-du-freinage), utiliser les directions du monde initial. Le mannequin peut changer d’orientation pendant le relevage. Vérifier les compteurs cumulés et le verdict de la marche séparément. La chute initiale reste au bilan.

```sh
node --input-type=module -e "
import { balanceLab, simulate } from './scripts/check-balance.mjs'
const lab = await balanceLab()
const angles = Array.from({length:8}, (_, i) => 45*i)
for (const angle of angles) for (const [fall, walk] of [[94, angle], [angle, (angle+135)%360]]) {
  const [a, b] = simulate(lab, [
    {degrees:fall, newtons:120, seconds:0.4},
    {degrees:walk, newtons:35, seconds:4.5},
  ])
  console.log(fall, walk, a.fall, a.steady, b.falls, b.rises, b.walking.continuous, b.stop.ok)
}"
```

### Navigateur

Après `npm run build` ou `npm run build:pages`, `npm start` sert uniquement `web/dist` sur [127.0.0.1:5185](http://127.0.0.1:5185/). Arrêter avec Ctrl+C. Les tests utilisent par défaut le Chromium de Playwright. Pour choisir un autre exécutable, définir `CHROMIUM_PATH` dans le terminal. Depuis la racine du dépôt, installer Chromium si nécessaire puis lancer les tests. Sur un système Linux sans les bibliothèques nécessaires, utiliser `npx playwright install --with-deps --only-shell chromium` comme dans le workflow.

```sh
npx playwright install --only-shell chromium
npm test
npm run test:comfort
```

[`npm test`](../scripts/verify-mujoco-mvp.mjs) reconstruit le paquet, observe le démarrage automatique du compagnon et vérifie l’ouverture en pause avec `#pause=1`. Il passe du bureau au format téléphone en portrait puis en paysage et vérifie que la caméra se relève sans déplacer le compagnon. De retour au format bureau, il sélectionne **Référence CMU**, passe de `GuidedBalance` à `Balance`, puis réactive le profil sans changement de pose. Il exerce aussi les contacts, la traction, le relâchement et les réinitialisations. Pour conserver les captures dans un dossier précis, définir `MUJOCO_PROOFS` avant le lancement.

[`npm run test:comfort`](../scripts/verify-comfort.mjs) vérifie la navigation au clavier sur petit écran, le partage du décor et de la moufle, la pause pendant la lecture du carnet et le retour à l’atelier. Pour contrôler le dialogue A/B, lancer [`npm run test:coordination-ui`](#vérifier-la-coordination) après construction ou suivre le [parcours manuel](mujoco/coordination.md#faire-une-comparaison).

#### Petit compagnon et Présence

- [`npm run test:companion`](../scripts/verify-companion.mjs) compare les niveaux de pelage dans les deux pièces, avec WebGL et Canvas, au doigt et à la souris. Il simule aussi une perte du contexte WebGL sur téléphone en pause.
- `npm run test:presence` et `npm run test:presence:activities` ajoutent les parcours navigateur aux [tests Node de Présence](mujoco/presence.md#vérification). Pour observer deux minutes simulées sans intervention, utiliser `npm run test:presence -- --observe`. Après construction, `node scripts/verify-presence.mjs observe` lance cette seule observation.
- `npm run test:presence:offline` vérifie les activités dans le fichier autonome qui ouvre Présence. Pour construire ce fichier sans lancer les tests, utiliser `npm run build:presence:offline`.

#### Comparaisons historiques R26 et R28

Les parcours navigateur [R26](../scripts/reprise-browser.mjs) et [R28](../scripts/r28-browser.mjs) supposent l’interface du 13 décembre 2026. À cette date, l’atelier s’ouvrait en pause à t = 0 avec R29 déjà sélectionné. Dans l’atelier actuel, le démarrage automatique désactive le bouton R26 et le contrôle initial de R28 échoue. Pour tester l’interface actuelle, utiliser `npm run test:studio`.

Pour rejouer ces deux parcours, partir d’un clone contenant la [révision `106d5ab`](https://github.com/berenif/LaboratoireHumain/tree/106d5ab7b219ce52d1c8debddef9b79c2ecb4782). Depuis la racine, créer une archive de travail dans un emplacement neuf. Git reprend les sources de décembre et ajoute les trois fichiers npm du clone actuel. Les versions de MuJoCo, de Three.js, des ressources et de Playwright sont identiques. Les 34 fichiers construits ont été comparés octet par octet avec ceux obtenus à partir du verrou d’origine.

```sh
git -c core.autocrlf=false archive --format=zip --prefix=atelier-106d5ab/ --add-file=package.json --add-file=package-lock.json --add-file=.npmrc --output=../atelier-106d5ab.zip 106d5ab7b219ce52d1c8debddef9b79c2ecb4782 scripts web rust/browser rust/crates/model/data rust/crates/sim/data/getup-policy
```

Extraire le ZIP à côté du clone, puis lancer les commandes suivantes **dans le dossier extrait `atelier-106d5ab/`**, une à la fois. Choisir des dossiers de résultats neufs. Cette ancienne construction utilise des liens physiques pour les poids GetUp. Ne pas modifier les fichiers générés.

```sh
npm ci
npx playwright install --only-shell chromium
npm run build
npm run test:recovery -- ../navigateur-r26-neuf
node scripts/r28-browser.mjs ../navigateur-r28-neuf r28 --with-trial
```

Le premier parcours mesure l’essai calibré et une traction à la souris. Le second contrôle la pose finale de F04 et quatre glissers. Ces tests intègrent de la physique. Une réussite ne qualifie ni tous les profils de traction ni le cycle complet GetUp.

### Atelier interactif

Après installation de Chromium, exécuter les suites séparément. Éviter les essais simultanés pendant les mesures de temps.

```sh
npm run test:studio
npm run test:physics
npm run test:game
npm run test:interaction
npm run test:offline
node scripts/bench-studio.mjs ../mesure-atelier.json
```

La première suite vérifie les sept formats, le tactile, les essais, GetUp, l’analyse et les exports. La seconde compare les intégrations et les réactions par corps à la référence locale 05f5bf1. F06 conserve son rejet numérique au pas 8 504. La troisième suite teste le [Défi avec R29](mujoco/jeu.md) et contrôle les poses finales par réintégration indépendante.

La [suite interactive](../scripts/verify-balance-ui.mjs) teste la poussée au disque, le virage, le freinage et les interruptions à la souris, au clavier et au toucher. Elle compare la marche guidée à 152° sous 45 N pendant 5 s à une exécution indépendante du banc Node. Elle vérifie aussi la première pause après 1 600 intervalles, la possibilité de reprendre la main en cours de descente, le lâcher précoce sur téléphone, les ralentis, le retour au direct sans changement de pose et les valeurs exportées dans le CSV. Pour un geste du disque, la suite vérifie la réouverture du JSON après rechargement, deux répétitions en direct et une reprise avec aide.

Un geste court commence aussi au premier intervalle, avant le contact. La suite contrôle l’absence d’effort avec aide, la reprise après 1,5 s, l’export du [délai exact](mujoco/enregistrement.md#conserver-un-geste-du-disque), la comparaison des deux modes et l’ouverture d’une nouvelle comparaison après changement du départ.

**Fichier autonome.** `npm run build:offline` produit un seul HTML dans `outputs/`. Son nom porte les douze premiers chiffres hexadécimaux de son empreinte SHA-256. La [construction](../scripts/build-offline.mjs) conserve les modules ES et embarque les ressources binaires compressées. Le navigateur doit prendre en charge les cartes d’importation, WebAssembly, Web Crypto et `DecompressionStream`. Les notices sont accessibles sous **Aide → Sources et licences**.

Le [test hors ligne](../scripts/verify-offline.mjs) donne à Chromium le seul document initial en mémoire, avec le réseau désactivé. Il exige zéro autre requête, ouvre la marche par le fragment `#marche=152/0/45/4000`, vérifie le glissement avec le banc Node et contrôle la pose après le ralenti. Il exécute aussi les 10 200 intégrations du scénario GetUp, les 4 000 de sa suite et le quart de tour du disque après vérification du curseur. Sous Chromium, il vérifie aussi le virage sous 45 N sans aide, d’abord avec le réglage par défaut, puis avec le rattrapage désactivé. Les règles propres au navigateur pour ouvrir un fichier local dépendent du poste.

Pour reprendre ce contrôle avec les deux autres moteurs de Playwright, installer les navigateurs et leurs bibliothèques, puis lancer les commandes suivantes. Pour ces deux essais, le test fournit le seul document autorisé et coupe le réseau aussitôt après sa réception. Une coupure avant réception empêche même la navigation interceptée dans Firefox.

```sh
npx playwright install firefox webkit
npm run test:offline -- --browser=firefox
npm run test:offline -- --browser=webkit
```

Sous WebKit 26.0 en mode hors ligne simulé, la lecture d’un `Blob` en mémoire par `stream()` peut échouer avec `NotReadableError`. La construction transmet directement les octets compressés à `Response` pour alimenter `DecompressionStream`. Cette opération conserve les octets du modèle et la commande de marche. Ces essais sur ordinateur ne couvrent pas le matériel ni les politiques d’ouverture de fichiers de chaque téléphone.

#### Essais du disque

Pour les mesures de mouvement, les [relectures V1 et V2](mujoco/mouvement.md) utilisent les journaux du dépôt. Après `npm ci`, lancer `npm run verify:movement` pour vérifier les deux campagnes, les marches et les comparaisons, puis `npm run reports:movement` pour produire les trois pages hors ligne. Les [résultats appariés](evidence/mouvement/README.md) distinguent les gestes de développement des virages à délai réservé.

Les [fichiers importables](mujoco/enregistrement.md#conserver-un-geste-du-disque) conservent le premier intervalle de la demande. Dans la page de résultats, ouvrir **Gestes du disque**, puis **Essayer dans l’atelier** pour réutiliser le même délai. **Écart à l’écran** sélectionne les gestes dont le bilan ou la dérive diffère à la précision affichée entre Node et Chromium. Les résultats numériques avant arrondi restent dans l’archive.

Pour examiner le premier intervalle où les deux calculs diffèrent, ouvrir `atelier/precision.json` dans les mesures. Le script `atelier/tests/precision.mjs` fournit les mêmes commandes aux mêmes modules sous Node et Chromium. Il vérifie d’abord la mesure Node contre celle de la campagne. Il compare ensuite les empreintes des commandes motrices, positions, vitesses, accélérations et forces extérieures de chaque intervalle. Une deuxième intégration indépendante jusqu’à la première différence conserve les premiers nombres qui divergent et les appels mathématiques correspondants. L’essai `basic-4/direct` illustre cette [précaution de lecture](mujoco/mesures.md#comparer-un-bilan-du-navigateur-au-banc).

Le [banc du disque](../scripts/check-pad.mjs) applique les mêmes gestes avec ou sans assistance. Pour préserver les séries historiques, il sélectionne la commande initiale. Ajouter `--adaptive` pour utiliser le rattrapage activé par défaut dans l’atelier. L’option `--direct` supprime l’assistance indépendamment du choix du contrôleur. La série `basic` comprend 25 gestes, dont les départs avant contact, les changements de direction après 105 ms, les arcs et les petites impulsions. La série `turns` ajoute 39 virages à différents moments du pas. Les angles du geste sont en degrés dans le plan de la vue, l’azimut de la caméra est en radians. Les champs `applied`, `onTarget` et les transitions de force sont exprimés en pas de 1/800 s depuis le geste. Il faut atteindre le cap final pendant au moins 100 ms au total et réussir l’arrêt sans chute, relevage ni refus du solveur. Un seul échec suffit à renvoyer le code 1. Les journaux gardent les échecs. L’assistance change la poussée réellement reçue. Aucune de ces séries ne compte dans la validation à force imposée.

```sh
node scripts/check-pad.mjs --series=basic > disque.jsonl
node scripts/check-pad.mjs --series=turns > virages.jsonl
node scripts/check-pad.mjs --series=basic --direct > disque-direct.jsonl
node scripts/check-pad.mjs --series=turns --direct > virages-directs.jsonl
```

Les [séries supplémentaires](../scripts/pad-cases.mjs) comprennent 72 virages en miroir (`mirrors`), 32 demi-tours progressifs (`curves`), 32 changements d’intensité (`ramps`) et 32 poussées légères (`fine`). Les entrées du disque sont mises à jour à chaque intervalle. Les trois séries de 16 gestes `launch`, `bend` et `mixed` reproduisent les positions successives d’un pointeur à 30 ou 60 Hz. Dans `bend`, le lâcher intervient en plein virage. Au lieu d’un maintien final, le contrôle exige un effort sans coupure et moins de 0,1 rad d’écart sur le dernier cap. `--list` donne les gestes avant exécution. `requestedNs` et `deliveredNs` intègrent les intensités demandées et reçues en N·s. `limited` compte les intervalles avec une intensité réduite mais non nulle.

Au départ, l’assistance attend 80 ms avec plus de 30 N par pied, moins de 26 cm entre les chevilles, la tête à plus de 1,40 m, une vitesse du centre de masse inférieure à 2 cm/s et sa projection à moins de 25 mm du milieu des pieds. Après la première commande, elle limite les changements de cap à 1,4 rad/s et la hausse de l’intensité à 65 N/s. La réduction et le lâcher restent immédiats.

L’effort se coupe si le geste s’écarte de plus de 0,55 rad ou si la demande dépasse l’intensité possible de plus de 6 N en dessous de 25 N et de plus de 12 N au-delà. Pour reprendre, il faut à nouveau 80 ms sur les appuis et une demande stable à 0,08 rad et 2 N près pendant 120 ms. Ces attentes peuvent se chevaucher.

Pour contrôler les [280 demandes](status.md#pousser-le-torse-avec-le-disque) sans relancer la physique, décompresser l’archive des mesures dans `../mesures`. Après la construction, exécuter les commandes Bash suivantes depuis le dépôt. Le lecteur contrôle les sources, les entrées, les intervalles d’effort, le cap, les arrêts et les compteurs par série. Dans le [bilan](evidence/gestes-disque.json), chaque empreinte `measurements` porte sur le fichier de verdicts de la série avec LF final.

```sh
node ../mesures/gestures/relire.mjs | cmp - docs/evidence/gestes-disque.json
```

#### Performances

Le banc de performances ouvre un essai à pas demandé sous Chromium à 1 440 × 900. Régler la variable BENCH_DIST sur une autre construction pour mesurer le même parcours antérieur. Les temps de dessin synchrones excluent la présentation GPU.

### Nouvelles trajectoires

Lancer séparément un exemple F04, sa relecture et une reprise depuis un checkpoint de ce même essai. La reprise produit uniquement les quatre dernières secondes. Conserver moteur, versions de Node, configuration et octets de sources identiques.

```sh
node scripts/reprise-run.mjs ../essai-neuf recovery .25 L 10 6
node scripts/reprise-verdict.mjs ../essai-neuf
node scripts/reprise-run.mjs ../suffixe-neuf recovery .25 L 10 6 ../essai-neuf/checkpoint-9600.json.gz
```

Pour exécuter les huit cas R26 et une reprise, puis la série H de R28 à force imposée depuis le même préfixe, réserver 105 600 intégrations pour la première commande et 129 600 pour la seconde. La série R26 seule ne fabrique pas le rapport navigateur. Les anciennes commandes R28 visant `../preuves` supposent le dossier de livraison d’origine.

```sh
node scripts/reprise-series.mjs ../serie-neuve
node scripts/r28-lab.mjs ../H-neuf docs/experiments/r28-H.json ../serie-neuve/F04
```

Le lecteur suivant écrit les verdicts manquants de la série neuve et vérifie la reprise. En ajoutant le dossier original comme second argument à la première commande, on compare aussi les traces et états. Pour la deuxième commande, préparer [l’atelier du 13 décembre](#comparaisons-historiques-r26-et-r28) à côté du clone, jusqu’à `npm run build` inclus. Depuis la racine du clone, `--prefix` lance le parcours Chromium dans ce dossier. Le rapport alimente la synthèse. Le refus numérique de F06 reste attendu.

```sh
node scripts/reprise-compare.mjs ../serie-neuve
npm --prefix ../atelier-106d5ab run test:recovery -- ../serie-neuve/navigateur
node scripts/reprise-acceptance.mjs ../serie-neuve
```

## Exige les preuves originales de R26

Après construction, remplacer `../preuves` par le chemin vers les données de la **revue R26**. Le [registre](evidence/README.md) donne les deux racines locales. Les deux premières commandes ne simulent rien. La troisième reconstruit la matrice sur une copie de l’état d’impact. La quatrième requiert Python 3 et sa bibliothèque standard. Choisir un chemin neuf pour la redirection, en UTF-8.

```sh
node scripts/reprise-verdict.mjs ../preuves/F07
node scripts/reprise-acceptance.mjs ../preuves
node scripts/reprise-impact.mjs ../preuves/F06 > ../impact-neuf.json
python -B scripts/reprise-exact.py ../impact-neuf.json
```

Lire le champ `verdict`. F07 réussit l’annulation de flexion sans valider de pas. La synthèse historique sort avec le code **1**, sept PASS, F06 INCONCLUSIVE, `exactReplay=true` et `browserMatches=true`. Un message d’erreur d’intégrité ou de données absentes ne reproduit pas ce résultat. Le calcul rationnel exact donne `passed=false` sur l’intervalle 8504. Pour les durées et les états de départ, relire les traces avec le script externe `node ../annexes/mesures.mjs ../preuves` depuis la copie du dépôt de la revue.

## Candidat R29

La [synthèse](mujoco/r29.md) distingue les contrôles historiques et les comparaisons R29. Utiliser Node 26.15.0 pour se rapprocher des conditions de mesure. Reconstruire avec `npm run build`, puis lancer `npm start` ou ouvrir [Lancer.cmd](../Lancer.cmd) sous Windows. Pour les deux essais de 33 cm, partir de [l’atelier en pause](http://127.0.0.1:5185/#pause=1) ou appuyer sur **R** avant le premier essai. **Réinitialiser** (R) rétablit le départ entre eux.

### Relectures de la livraison sans intégration

Exécuter depuis le dépôt, sans réécrire les preuves. Les fichiers de sortie qui se terminent par `-neuf` doivent être absents. Le lecteur de métriques crée aussi son JSON voisin. La dernière commande régénère l’atlas et requiert les séries principales et la frontière. Les vidéos doivent rester dans leur dossier relatif.

~~~sh
npm run test:r29
node scripts/r29-anatomie.mjs ../integrite/serie-finale/F04
node scripts/r29-relecture.mjs ../essais ../Relecture.json --verify H M V
node scripts/r29-relecture.mjs ../frontiere ../frontiere/Relecture.json --verify I
node scripts/r29-relecture.mjs ../frontiere ../frontiere/Controle-J.json --verify J
node scripts/r29-alertes.mjs .. ../Alertes-neuf.json
node scripts/r29-metrics.mjs ../essais ../Mesures-neuf.csv A A2 B C D E F F2 G H M V
node scripts/r29-metrics.mjs ../frontiere ../Limites-neuf.csv I J
node scripts/r29-atlas.mjs .. ../Atlas-neuf.html
~~~

`essais/prefix` vient du F04 original de la revue. `frontiere/prefix` vient de F04 de la répétition finale, avec les nouveaux en-têtes de provenance. Les 233 composantes natives et les 8 000 observations de départ sont identiques. Les empreintes des conteneurs de checkpoint sont différentes. Les lecteurs les vérifient séparément. Les [sources exécutées](evidence/README.md) et les registres de chaque cycle documentent les variantes antérieures au gel. Rejouer les plans A à G avec le contrôleur actuel ne reproduirait pas les variantes historiques.

### Nouvelles intégrations à partir du dépôt

La première commande prépare un F04 neuf et conserve la simulation entière, dont les dix premières secondes forment le préfixe. Si le départ diffère, le banc s’arrête. Pour l’ensemble complet, prévoir 672 480 intégrations supplémentaires après F04. Le nom `prefix` permet au lecteur de reconnaître le départ commun. Les cinq commandes de simulation n’écrivent pas dans les preuves existantes. La dernière vérification requiert Chromium, comme indiqué plus haut.

~~~sh
mkdir ../banc-neuf
node scripts/reprise-run.mjs ../banc-neuf/prefix recovery .25 L 10 6
node scripts/r29-lab.mjs ../banc-neuf/H docs/experiments/r29-H.json ../banc-neuf/prefix
node scripts/r29-lab.mjs ../banc-neuf/M docs/experiments/r29-M.json ../banc-neuf/prefix
node scripts/r29-lab.mjs ../banc-neuf/V docs/experiments/r29-V.json ../banc-neuf/prefix
node scripts/r29-lab.mjs ../banc-neuf/I docs/experiments/r29-I.json ../banc-neuf/prefix
node scripts/r29-lab.mjs ../banc-neuf/J docs/experiments/r29-J.json ../banc-neuf/prefix
node scripts/r29-relecture.mjs ../banc-neuf ../Lecture-neuve.json H M V I J
node scripts/r29-browser.mjs ../navigateur-r29-neuf ../banc-neuf/H
~~~

Les temps muraux, dates et empreintes des journaux dépendent de la machine. Comparer les vecteurs, les traces, les verdicts, la version de Node et les codes exécutés. Ne réutiliser V pour aucun ajustement. Les [vidéos](mujoco/integrite.md) se calculent à partir des états enregistrés avec Chromium et FFmpeg doté de libx264. Exemple supplémentaire sur le faux départ à 40,5 cm.

~~~sh
node scripts/r29-video.mjs ../annulation-neuve.mp4 ../frontiere/I/5-auto ../frontiere/J/5-cancel "Faux départ · cible à 40,5 cm" "H · Retour progressif" "J · Reprise bilatérale"
~~~

## Lâchers R30

### Vérifier les synthèses du clone

Depuis la racine, comparer les SHA-256 des trois CSV aux empreintes des [registres A, B et C](evidence/README.md#lâchers-r30). Ce contrôle complète `npm run docs:check`. Il fonctionne avec Node seul et affiche le nombre de paires pour A et B et le nombre d’historiques de force pour C.

```sh
node -e "
const fs = require('node:fs')
const {createHash} = require('node:crypto')
for (const s of ['A', 'B', 'C']) {
  const csv = fs.readFileSync('docs/experiments/r30-' + s + '.csv')
  const ref = require('./docs/evidence/r30-' + s + '.json')
  const hash = createHash('sha256').update(csv).digest('hex')
  require('node:assert/strict').equal(hash, ref.summary)
  console.log(s, ref.totals?.pairs ?? ref.traces.length)
}"
```

Avec les fichiers du dépôt, la commande affiche `A 44`, `B 32` et `C 20`. Elle vérifie les octets des synthèses. La relecture ci-dessous permet de vérifier les mesures à partir des traces.

### Relire les essais au ressort

Les [synthèses et empreintes](evidence/README.md#lâchers-r30) se consultent dès le clonage. Pour contrôler chaque intervalle sans lancer MuJoCo, indiquer au [lecteur](../scripts/r30-review.mjs) un dossier complet de A ou B. Il doit contenir `plan.json`, `results.json`, `summary.csv` et, pour chaque simulation, le JSON individuel et le CSV compressé. Remplacer les chemins d’entrée par ceux des archives disponibles. Omettre le second argument pour ne créer aucun fichier.

```sh
node scripts/r30-review.mjs ../serie-A ../lecture-A-neuve.json
node scripts/r30-review.mjs ../serie-B ../lecture-B-neuve.json
```

Le lecteur recalcule les séparations, les reprises de charge et le calme. Il reprend les refus d’Euler consignés dans les JSON. Comparer les totaux et les empreintes avec les registres [A](evidence/r30-A.json) et [B](evidence/r30-B.json).

### Relire les forces et les épisodes d’appui

Avec les trois dossiers complets, vérifier les bandes de forces et les 140 traces de C, puis reconstituer les listes des séparations et des plages de charge bilatérale. La [lecture de C](../scripts/r30-review-forces.mjs) utilise le registre A pour vérifier les sources. L’[export des épisodes](../scripts/r30-episodes.mjs) vérifie les synthèses et les identifiants de trajectoire avant de lire les événements consignés dans les JSON. Comparer les six CSV obtenus aux [listes publiées](evidence/README.md#lâchers-r30).

```sh
node scripts/r30-review-forces.mjs ../serie-C ../lecture-C-neuve.json
node scripts/r30-episodes.mjs ../serie-A ../serie-B ../serie-C ../episodes-neufs
```

Pour retrouver la [chronologie des six chutes à 33 cm](mujoco/r30.md#chronologie-des-six-chutes-à-33-cm), filtrer les trois CSV de C sur la source `R29` et la commande `R30`. Relier les lignes par identifiant, source et commande. Pour chaque main, retenir le premier vol avec `garde_max_mm >= 8`, puis chercher la plage bilatérale contenant les 40 intervalles qui précèdent `charge_bilaterale_i`. Sa borne `fin_exclue_i` donne le premier intervalle de décharge si la plage prend fin avant la simulation. Les instants de lâcher figurent dans le [plan C](experiments/r30-efforts.md).

Les charges exactes et les positions exigent les traces détaillées. Dans `A39-R29-R30.csv.gz`, relever `Dx_m` et `Dy_m` à l’entrée en phase `Transfert` (indice 189) et mesurer la distance horizontale à ce point aux indices 1 987 et 1 988. Pour A40, utiliser `Gx_m` et `Gy_m`. Dans A31 et A32, lire respectivement `gauche_N` et `droite_N` à 2 105, puis refaire la lecture avec la source `R30` à 2 123.

### Refaire les simulations

Depuis la racine après installation, choisir des dossiers de sortie inexistants. Chaque série repart du modèle. Le dernier argument du [banc au ressort](../scripts/r30-experiment.mjs) règle le nombre de tâches parallèles de 1 à 8. Répéter B ne crée aucune nouvelle réserve.

```sh
npm run build
node scripts/r30-experiment.mjs A ../r30-A-neuf 2
node scripts/r30-review.mjs ../r30-A-neuf
node scripts/r30-experiment.mjs B ../r30-B-neuf 2
node scripts/r30-review.mjs ../r30-B-neuf
```

Le [banc C](../scripts/r30-forces.mjs) peut se lancer séparément après construction. Il vérifie ses 20 trajectoires sources contre le registre A du dépôt, puis rejoue chaque historique sur six commandes. Il ne lit aucun dossier de B.

```sh
node scripts/r30-forces.mjs ../r30-C-neuf
```

Prévoir 873 600 intégrations, sources comprises. Dans `summary.csv`, regrouper les 120 lignes par `id` et `source`. Pour comparer le pas demandé au pas adaptatif, sélectionner par exemple `A31`, source `R29`, puis les commandes `step` et `R30`. Si l’une des deux lignes a `refused > 0`, la paire reste non concluante. Sinon, comparer les valeurs de `ok`. Répéter avec la source `R30` pour voir l’effet d’un autre historique de force. Le [plan C](experiments/r30-efforts.md) décrit les six commandes.

Les calculs initiaux ont utilisé Node 26.15.0, MuJoCo 3.17.0 et une machine little-endian. Les [empreintes de référence](evidence/r30-sources.json) couvrent le modèle, le moteur, les sources et les résultats. L’empreinte `trajectory` concatène à chaque intervalle positions, vitesses et commandes des moteurs en Float64, préparation comprise. Des différences numériques entre environnements peuvent rompre une égalité bit à bit. Conserver les divergences pour analyse.

## Vérifier les budgets GetUp du 21 octobre 2026

Les [tests de budget](../scripts/getup-qualification-budget.test.mjs) et de [taille des sauvegardes](../scripts/getup-qualification-checkpoint-budget.test.mjs) utilisent le [plan de qualification](../scripts/getup-qualification-plan.json) de la révision [`0195331`](https://github.com/berenif/LaboratoireHumain/tree/0195331af03c5485d696c08884d1292af7059aa3). Ces 24 tests sont distincts de `npm run test:legacy`. Sur les sources actuelles, le contrôle des empreintes signale `controller.rs`, modifié depuis cette expérience. Conserver les empreintes du plan.

Depuis un clone qui contient cette révision, créer une archive à côté du dépôt, dans un emplacement libre. La commande conserve les fins de ligne des sources originales.

```sh
git -c core.autocrlf=false archive --format=zip --prefix=getup-0195331/ --output=../getup-0195331.zip 0195331af03c5485d696c08884d1292af7059aa3 scripts rust/crates/sim/src rust/crates/model/data docs/evidence/profiles
```

Extraire le ZIP puis exécuter la commande suivante **dans le dossier extrait `getup-0195331/`**. Node suffit. Ces tests vérifient les limites de calcul et de mémoire sans lancer de simulation ni compiler Rust.

```sh
node --test scripts/getup-qualification-budget.test.mjs scripts/getup-qualification-checkpoint-budget.test.mjs
```

## Archives absentes

`node scripts/verify-pull-horizon-contract.mjs` en mode strict exige trois [archives de traction d’octobre](experiments/reprise-archives.md) absentes. Le code **1** est ici une indisponibilité de preuve. Le [contrôle Équilibre](../scripts/verify-mujoco-balance.mjs) attend aussi les fichiers locaux `balance-protocol.json` et `balance-ledger.json`. Les rapports GetUp suivent un [protocole distinct](../web/mujoco/local-getup/README.md).

[État des résultats](status.md) · [Conventions](mujoco/mesures.md) · [Historique des contrôles Rapier](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/validation.md)
