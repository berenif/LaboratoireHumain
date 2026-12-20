# Inventaire des archives

[Retour au bilan](README.md) · [Périmètre Git](scope.json) · [Inventaire et empreintes](archives.json) · [Catalogue d’origine](../archives.json) · [Recherche du 12 décembre](../../experiments/reprise-archives.md)

**30 chemins restaurés et vérifiés, pour 21 contenus distincts.** Les trois pièces de traction d’octobre restent indisponibles. L’inventaire daté du 20 décembre complète les recherches précédentes. Il porte sur les objets accessibles depuis les références figées et les trois chemins de travail indiqués. Il ne permet aucune conclusion sur les fichiers d’un autre ordinateur, un historique inaccessible ou les objets jamais ajoutés à Git.

## Recherche dans Git

Le [lecteur des objets Git](../../../scripts/p1/archives.mjs) part de 32 têtes de branches, 17 têtes de demandes de fusion déjà représentées et aucune étiquette. L’historique non tronqué comprend 530 révisions et 8 939 objets, dont 5 270 blobs. Le parcours des racines et des fusions, sans détection de renommage, associe les différents noms à un même blob. Au total, 3 235 chemins distincts sont répertoriés.

Le calcul lit les octets de chaque blob et vérifie aussi le contenu des 93 flux gzip détectés par leur en-tête. Aucun en-tête ZIP n’a été trouvé. Les résultats distinguent un chemin, un contenu décompressé et une correspondance des octets originaux. Une archive retrouvée doit avoir le SHA-256 attendu et la taille attendue lorsqu’elle est connue. L’empreinte de l’index ordonné figure dans `stats.indexSHA256`.

| Source | Contrôle | Résultat |
|---|---|---|
| Catalogue de `573a57c` | 335 occurrences de 222 chemins | 11 fichiers Git et une archive gzip conformes aux 12 empreintes publiées |
| Versions des manifestes | 39, dont 37 à `71bf8bf` | Les 8 références à 6 archives incluses correspondent aux octets Git et se décompressent |
| [Exclusions du 17 octobre](../publication-2026-10-17-raw-manifest.json) | 97 archives gzip | Aucune correspondance |
| [R26](../r26-sha256.csv) | 407 entrées, 325 empreintes distinctes | 11 fichiers `controller.js`, deux contenus distincts |
| [R28](../registre.json) | 293 entrées et 19 fichiers de livraison | Aucun original identifié par ces empreintes |
| [R29](../r29.json) | 173 entrées et 4 sources de construction | Seul `web/dist/engine.js` est retrouvé parmi ces 177 entrées |

Les 210 chemins du catalogue sans empreinte restent répartis entre 201 sorties locales ignorées, cinq chemins absolus non portables et quatre références non retrouvées. La présence d’un contrôleur ou d’un moteur ne permet pas de reconstituer les journaux d’une exécution.

## Trois pièces de traction

| Chemin demandé | Identité vérifiable | Verdict |
|---|---|---|
| `web/proofs/pull-gravity-frame-001/final.json.gz` | SHA-256 `3bf174a791649512792b8dea38acbacb54094e509d75b526d26ea43dc1311304` | Indisponible. Aucun blob brut ni contenu gzip correspondant |
| `web/proofs/pull-native-horizon-001-qualified/executed-sources.json` | Liste originale des archives exécutées et empreinte inconnues | Indisponible. Aucun manifeste candidat de la forme demandée |
| `web/proofs/pull-native-horizon-001-qualified/closure.json` | Empreinte inconnue. Compteurs de clôture attendus 90, 0 et 0 | Indisponible. Les trois blobs qui mentionnent ces compteurs sont des scripts |

Les recherches par nom et par forme JSON complètent la recherche d’empreintes. Une ressemblance de structure ne suffirait pas pour authentifier une pièce. Les six sources du [reçu algébrique](../../experiments/pull-horizon-contract-pure.json) correspondent aux révisions `4f02fe2` et `6746d86`. Quatre diffèrent à `71bf8bf`. Aucun de ces contrôles ne prouve l’identité des sources du lancement clos.

## Refaire l’audit

Utiliser un clone complet du dépôt contenant les identifiants de [scope.json](scope.json), avec les révisions d’origine toujours accessibles. Le calcul du bilan courant est possible dans un clone superficiel avec `npm run verify:p1`. La recherche complète ci-dessous demande les objets historiques. Exécuter depuis la racine, dans des chemins de sortie neufs.

```sh
mkdir -p outputs
node scripts/p1/archives.mjs > outputs/inventaire-p1.json
cmp docs/evidence/p1/archives.json outputs/inventaire-p1.json
node scripts/p1/restore.mjs outputs/retrouves-p1
(cd outputs/retrouves-p1 && sha256sum --check --quiet SHA256SUMS)
```

Le [restaurateur](../../../scripts/p1/restore.mjs) relit chaque blob identifié, contrôle ses octets et sa décompression éventuelle, puis écrit sous le nouveau dossier, avec un fichier `SHA256SUMS`. L’extraction vérifiée comprend 12 chemins du catalogue, six archives de manifestes, 11 entrées R26 et une entrée R29. Aucun fichier ne remplace un original manquant dans `web/proofs`.

Le contrôle portable `node scripts/verify-pull-horizon-contract.mjs --portable` réussit ses 18 vérifications sans les archives. Le contrôle strict `node scripts/verify-pull-horizon-contract.mjs` s’arrête sur leur absence. L’état à 10,90875 s, la mémoire de saisie et les compteurs d’origine restent inconnus.
