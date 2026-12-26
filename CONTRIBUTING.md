# Contribuer à Laboratoire Humain

[Installer et lancer l’atelier](README.md#essayer-en-local) · [Architecture](docs/mujoco/architecture.md) · [Reproduire les essais](docs/reproduction.md) · [Travaux ouverts](TODO.md)

## Préparer une modification

Utilisez Git, npm et Node.js 24 LTS ou 22 à partir de 22.13.0. Depuis la racine, lancez `npm ci` puis `npm run dev`. L’atelier et Présence utilisent le même paquet. Après une modification, relancez `npm run build` dans un second terminal puis rechargez la page. Le serveur ne surveille pas les fichiers.

| Emplacement | Rôle |
|---|---|
| [web/mujoco](web/mujoco/README.md) | Sources de [l’atelier](web/mujoco/app.js), de [Présence](web/mujoco/presence.js), des contrôleurs et du rendu. |
| [scripts](scripts/README.md) | [Construction](scripts/build-mujoco-mvp.mjs), [liste des ressources](scripts/studio-assets.mjs), rapports et vérifications. Déclarez les nouveaux modules du navigateur dans la liste des ressources. |
| [tests](tests/) | Tests Node et cas de référence. Plusieurs suites importent directement le paquet construit. |
| [docs](docs/README.md) | Guides en français, [protocoles](docs/experiments/), [résultats et empreintes](docs/evidence/README.md). |
| [rust](rust/) | Sources de la version historique et données encore nécessaires à MuJoCo, dont le [modèle](rust/crates/model/data/getup-humanoid.xml) et le [réseau GetUp](rust/crates/sim/data/getup-policy/). |

**Modifiez les sources dans `web/mujoco/`.** La construction vérifie les quatre entrées GetUp et détache les anciens liens physiques dans `web/dist/getup-assets/`. Si la construction signale une ressource différente, conservez-la séparément et vérifiez sa provenance avant de reconstruire.

## Choisir les contrôles

| Modification | Commandes depuis la racine |
|---|---|
| Texte, liens ou commandes | `npm run docs:check` vérifie les guides et les registres sans charger le moteur. |
| JavaScript ou outillage | `npm run lint` ajoute une vérification de syntaxe des sources, scripts et tests. `npm run test:tools` contrôle les copies de ressources, le serveur local et les planches de traction. |
| Physique, enregistrement ou études | `npm run check` lance les contrôles de l’atelier sous Node, dont les tests portables et les relectures P1 et P2. |
| Petit compagnon ou Présence | `npm run check:companion` teste le corps, le rendu, la mémoire et les activités sous Node. |
| Interface | Installez Chromium avec `npx playwright install --only-shell chromium`. Lancez `npm test` puis `npm run test:comfort`. Les [suites spécialisées](docs/reproduction.md#navigateur) couvrent les autres parcours. |
| Site distribué | `npm run build:pages` puis `npm start` pour ouvrir l’atelier, Présence et les rapports [P1](http://127.0.0.1:5185/p1.html) et [P2](http://127.0.0.1:5185/p2.html). |

Lancez les commandes de construction et de test l’une après l’autre dans un même dossier. Elles partagent `web/dist/`. Les [deux tâches du workflow MuJoCo](.github/workflows/mujoco.yml) disposent chacune de leur propre clone. Une demande de fusion exécute les contrôles sans publier le site.

Pour modifier un [workflow](.github/workflows/), indiquez la révision complète des actions et leur version en commentaire. Si vous avez installé [actionlint](https://github.com/rhysd/actionlint), lancez `actionlint` à la racine. Sa [configuration](.github/actionlint.yaml) reconnaît le poste Windows réservé aux qualifications historiques.

Pour l’ancienne application, `npm run test:legacy` contrôle les outils avec Node et Python 3. La compilation Rust dispose de ses propres commandes `npm run lint:rust`, `npm run test:rust`, `npm run build:rust` et `npm run build:rust:pages`. Consultez les [archives](docs/README.md#archives) pour le contexte de ces essais. Le développement de l’atelier MuJoCo ne demande aucune compilation Rust.

## Préserver les données de référence

- Gardez les résultats recalculés dans un dossier neuf sous `outputs/`. Les fichiers de `web/dist/`, les caches et les captures locales restent hors Git. Parmi les [fichiers suivis dans web/proofs](web/proofs/), seules [l’entrée WEAK](web/proofs/getup-weak-seed10/weak-final.json) et [la référence SLOW](web/proofs/getup-continuous-slow/reference.json) entrent dans le paquet.
- Pour une expérience, consignez les entrées, le témoin, les critères, le budget et les cas réservés avant le réglage. Publiez aussi les échecs et les limites. Conservez les originaux et leurs empreintes. Le [registre](docs/evidence/README.md) indique les archives externes nécessaires à certaines vérifications.
- En cas de changement du moteur, du modèle, d’une dépendance ou d’un seuil, identifiez les séries concernées et actualisez leur documentation. Le [verrou npm](package-lock.json) entre dans les [contrôles de provenance](docs/evidence/README.md#dépendances-des-études). Après une mise à jour, lancez `npm audit`, `npm run test:tools` et les lecteurs concernés. Vérifiez les [droits sur les ressources](ASSET_CREDITS.md) avant redistribution.

## Proposer la modification

Vérifiez `git status --short` et `git diff --check`. Dans la [demande de fusion](.github/pull_request_template.md), décrivez le comportement vérifié, les commandes exécutées et les limites restantes. Distinguez relecture de journaux, nouvelles simulations, tests navigateur et mesures sur appareil physique.
