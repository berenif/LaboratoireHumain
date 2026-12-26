# Outils du laboratoire

Lancer les commandes depuis la **racine du dépôt** après `npm ci`. Les [scripts npm](../package.json) préparent les fichiers dont les outils ont besoin. Le [guide de reproduction](../docs/reproduction.md) détaille les prérequis, les durées et les limites des études.

## Construire et examiner le site

| Point d’entrée | Fichiers à consulter |
|---|---|
| `npm run dev` | La [construction](build-mujoco-mvp.mjs) assemble le modèle, le moteur WASM et les [ressources du navigateur](studio-assets.mjs) dans `web/dist/`. Le [serveur local](serve-rust-preview.mjs) sert aussi les anciennes versions Rust. |
| `npm run build:pages` | Le [contrôle du paquet](verify-mujoco-package.mjs) vérifie la liste des fichiers et les empreintes des données avant la création des rapports [P1](p1/render.mjs) et [P2](p2/render.mjs). |
| `npm run build:offline` et `npm run build:presence:offline` | Le [générateur HTML](build-offline.mjs) incorpore les ressources et les [modules ES](embedded-modules.mjs). Chaque fichier ouvre l’une des deux pièces. |
| `npm run lint` | Le [contrôle documentaire](check-docs.mjs) vérifie les liens, commandes et registres de preuves. Le [contrôle de syntaxe](check-js.mjs) analyse les fichiers JavaScript sans les exécuter. |
| `npm test` et `npm run test:comfort` | Le [parcours de démarrage](verify-mujoco-mvp.mjs) et les [essais de navigation](verify-comfort.mjs) utilisent le paquet construit et [Chromium](../docs/reproduction.md#navigateur). |

## Choisir une vérification

| Besoin | Point de départ |
|---|---|
| Lire les résultats d’une étude | `npm run verify:p1` et `npm run verify:p2` recalculent les tableaux à partir des journaux, sans recréer les trajectoires. Voir les lecteurs [P1](p1/verify.mjs) et [P2](p2/verify.mjs). |
| Contrôler GetUp sans avancer le temps | `npm run test:getup-parity` compare les [réseaux](getup-browser-parity.mjs) sur des entrées enregistrées. |
| Refaire des simulations | `npm run test:physics` compare sept [scénarios](check-studio-physics.mjs) à leurs références. Pour rejouer une entrée P1, suivre la [procédure par identifiant](../docs/evidence/p1/reproduction.md#rejouer-une-entrée). |
| Examiner une paire de commandes | Les [outils de coordination](coordination/) préparent les références CMU. Le [test A/B](verify-coordination-ui.mjs) vérifie le passage par un fichier JSON puis le calcul des deux trajectoires. |
| Vérifier le compagnon et Présence | `npm run check:companion` lance les [tests Node](../tests/). Les contrôles du [pelage](verify-companion.mjs), de la [mémoire](verify-presence.mjs) et des [activités](verify-presence-activities.mjs) utilisent Chromium. |

## Expériences archivées

Les scripts de recherche conservent leurs noms et leurs emplacements quand les protocoles ou les empreintes y font référence. Des outils `run-*`, `audit-*` et `verify-*` supposent des fichiers locaux aujourd’hui absents du clone. Avant de relancer une manipulation, consulter le [registre des preuves](../docs/evidence/README.md) et le [protocole correspondant](../docs/experiments/).

Les parcours [R26](reprise-browser.mjs) et [R28](r28-browser.mjs) supposent un démarrage en pause avec R29 sélectionné. Pour `npm run test:recovery` et les glissers de R28, préparer [l’atelier du 13 décembre](../docs/reproduction.md#comparaisons-historiques-r26-et-r28) dans un dossier séparé. Pour l’interface actuelle, utiliser `npm run test:studio`.

Les cinq scripts `render-pull-*-proof.mjs` lisent un dossier contenant `ledger.json` et `trace.ndjson.gz`. Le [lecteur commun](pull-contact-sheet.mjs) choisit les observations enregistrées les plus proches des instants demandés. Il refuse un essai incomplet ou une planche existante. Travailler dans une copie sous `outputs/` pour conserver les originaux.

Les outils Rust et les scripts de qualification Windows concernent les [versions historiques](../docs/README.md#archives). La construction MuJoCo utilise leurs données locales sans lancer ces outils. Pour les deux fichiers `getup-qualification*.test.mjs`, suivre la [procédure du 21 octobre](../docs/reproduction.md#vérifier-les-budgets-getup-du-21-octobre-2026) afin de retrouver le contrôleur dont ils vérifient l’empreinte.
