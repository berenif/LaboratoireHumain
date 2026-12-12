# P0 · Recherche des archives du 12 décembre 2026

## Périmètre et résultat

La recherche a porté sur les chemins et noms des autres sessions Documents/Codex, de Downloads et de OneDrive local, puis sur l’historique Git disponible. Les deux copies de LaboratoireHumain-Reprise.zip ont le même SHA-256 `3d1ec633a985c2b86e676dd902d7eeb2c8517bf2667df7c627652e32def8d9f7`. Leur catalogue contient cinq entrées, le correctif, une notice et trois comptes rendus. Aucun autre dossier de preuves n’a été identifié dans ces emplacements. Cette recherche locale ne couvre pas d’éventuels espaces distants privés ou d’anciens exécuteurs.

Le clone complet contient 25 branches distantes, 425 commits distants et le commit local `3cfbd67`. Aucun des 4 296 blobs Git examinés, y compris 85 gzip, ne possède le SHA-256 attendu du checkpoint `3bf174a791649512792b8dea38acbacb54094e509d75b526d26ea43dc1311304`. La règle `/web/proofs/*` de `.gitignore` s’applique aux trois chemins. Aucun objet nommé sous `web/proofs/pull-*` n’a été retrouvé.

- `web/proofs/pull-gravity-frame-001/final.json.gz` est absent. L’état à 10,90875 s, la mémoire de saisie et les compteurs d’origine ne sont pas restaurables ici.
- `web/proofs/pull-native-horizon-001-qualified/executed-sources.json` est absent. La liste et les empreintes des archives des sources effectivement exécutées restent inconnues.
- `web/proofs/pull-native-horizon-001-qualified/closure.json` est absent. Les seuls blobs réunissant les trois noms de compteurs recherchés sont deux versions du vérificateur.

## Contrôles indépendants

Pour les 37 fichiers JSON dont le nom contient « manifest » à la révision `3cfbd67`, les huit références à six archives incluses ont passé la décompression gzip et le contrôle SHA-256. Elles concernent des expériences de coordination antérieures. Le manifeste de publication du 17 octobre signale aussi 97 archives GetUp volontairement exclues. Aucune de leurs empreintes n’apparaît parmi ces blobs Git.

Les six empreintes de sources de `docs/experiments/pull-horizon-contract-pure.json` correspondent aux octets Git de `4f02fe2` et de `6746d86`. Le correctif `3cfbd67` modifie quatre de ces sources. Ce reçu de réparation algébrique ne prouve donc pas l’identité des sources du lancement clos. Le contrôle historique strict doit demeurer en échec tant que ses archives originales manquent.

Le script `audit-archives.mjs`, exécuté depuis la racine du dépôt avec Node, produit l’inventaire JSON en sortie standard sans lancer le moteur. Il lit les références distantes déjà récupérées et le commit local figé. Les nombres de branches et d’objets dépendent des références présentes dans le clone.
