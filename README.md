# Laboratoire Humain

[Ouvrir l’atelier](https://berenif.github.io/LaboratoireHumain/) · [Jouer dans Présence](https://berenif.github.io/LaboratoireHumain/presence.html) · [Rapport P1](https://berenif.github.io/LaboratoireHumain/p1.html) · [Rapport P2](https://berenif.github.io/LaboratoireHumain/p2.html)

Tirez doucement une main, poussez le torse ou changez le sol. **Laboratoire Humain** simule un corps articulé dans votre navigateur avec MuJoCo 3.17.0 en WebAssembly. En mode **Équilibre 360° · GetUp**, la commande et les mesures avancent à 800 Hz sur un modèle de 16 segments et 21 moteurs.

![Le Petit compagnon dans l’atelier, avec les charges sous les pieds et les réglages de simulation](docs/mujoco/atelier.jpg)

- Dans **[l’atelier](docs/mujoco/atelier.md)**, observez les appuis, ralentissez une prise et comparez deux essais. La simulation démarre dès l’ouverture. **Espace** la suspend ou la reprend. **R** revient au début en pause.
- Dans **[Présence](docs/mujoco/presence.md)**, levez la main gauche du compagnon avec **Maj + ↑** puis relâchez-la. Il peut reprendre le geste de lui-même. **G** ouvre les 36 activités et les cinq défis à deux. **J** ouvre les souvenirs conservés dans ce navigateur.

Les deux pièces s’ouvrent avec le **Petit compagnon** de 1,22 m. Pour essayer le guidage issu des captures de mouvement de Carnegie Mellon (CMU), ouvrez **Simulation** et remplacez **Petit compagnon** par **Référence CMU**. Les [comparaisons A/B](docs/mujoco/coordination.md) utilisent ce modèle de 1,57 m, même pour des commandes enregistrées avec le compagnon.

## Essayer en local

Installez **Node.js 24 LTS** et npm. Node.js 22 à partir de 22.13.0 convient aussi. Depuis la racine du dépôt, lancez les commandes suivantes.

```sh
npm ci
npm run dev
```

Ouvrez [l’atelier](http://127.0.0.1:5185/), [l’atelier en pause](http://127.0.0.1:5185/#pause=1) ou [Présence](http://127.0.0.1:5185/presence.html). Arrêtez le serveur avec **Ctrl + C**. Sous Windows, [Lancer.cmd](Lancer.cmd) installe les dépendances à la première ouverture et reconstruit l’atelier à chaque lancement.

`npm run dev` construit puis sert `web/dist/` sur la boucle locale. Pour servir une construction existante, utilisez `npm start`. Après une modification, relancez `npm run build` et rechargez la page. La construction lit les données de `rust/` sans compiler Rust.

| Version | Commande | Résultat |
|---|---|---|
| Le site avec les deux rapports | `npm run build:pages` | `web/dist/` avec `p1.html` et `p2.html`, à ouvrir avec `npm start` |
| Un fichier autonome qui ouvre l’atelier | `npm run build:offline` | `outputs/LaboratoireHumain-<empreinte>.html` |
| Un fichier autonome qui ouvre Présence | `npm run build:presence:offline` | `outputs/Presence-<empreinte>.html` |

Les [deux fichiers autonomes](docs/reproduction.md#atelier-interactif) contiennent les deux pièces, le moteur et les données de simulation. Si le navigateur limite les fichiers locaux ou Web Crypto, utilisez le serveur local. Les [droits de redistribution des poids GetUp](ASSET_CREDITS.md) restent à établir.

## Premiers essais

| Objectif | Geste |
|---|---|
| [Rattraper un déséquilibre](docs/mujoco/atelier.md#rattrapage-dans-toutes-les-directions) | Attendez deux secondes. Dans **Simulation**, poussez le torse vers **Arrière droite** à **100 N pendant 100 ms**. Observez le transfert de charge entre les pieds. |
| [Marcher et freiner](docs/mujoco/atelier.md#marche-et-arrêt) | Appuyez sur **M**, choisissez **152°, 45 N, 5 s** puis ouvrez le bilan avec **B**. Recommencez en lâchant plus tôt. |
| [Changer de terrain](docs/mujoco/atelier.md#changer-de-terrain) | Appuyez sur **T**, choisissez **Haies** à **10 cm** puis **Appliquer et réinitialiser**. En **Profil droit**, poussez le disque bleu vers la droite. |
| [Comparer deux réactions](docs/mujoco/atelier.md#adaptabilité-p2) | Dans **Simulation → Adaptabilité**, essayez **Résister** puis **Suivre** avec la même main et la même force. Comparez les pas et l’arrêt. |
| [Jouer à deux](docs/mujoco/presence.md#cinq-défis-à-deux) | Dans **Gestes**, choisissez **La poignée de main secrète**. Levez sa main droite, tapotez sa paume gauche et attendez qu’il présente sa main droite. |

Dans l’atelier, **G** montre les volumes de collision. **L** ouvre les couches, le décor et les options de pelage. **A** ouvre l’analyse. Pour conserver un geste, consultez le [guide des exports](docs/mujoco/enregistrement.md#choisir-un-export).

## Lire les résultats

Les résultats valent pour les corps, commandes et critères de chaque étude. Sur [432 parcours en relief](docs/evidence/p1/terrain.md), 68 atteignent la cible et s’arrêtent. La [comparaison aux captures CMU](docs/evidence/p1/similarite.md) satisfait les huit critères de marche, mais manque encore de sujets comparables en course. Les [essais P2](docs/evidence/p2/README.md) comparent sept morphologies. Les [mesures sur téléphone physique](docs/evidence/p2/mobile.md) restent à faire.

[État du projet](docs/status.md) · [Documentation](docs/README.md) · [Architecture](docs/mujoco/architecture.md) · [Registre des preuves](docs/evidence/README.md) · [Travaux ouverts](TODO.md)

## Vérifier le projet

Après `npm ci`, lancez `npm run lint` pour contrôler les guides, les commandes, les registres et la syntaxe JavaScript. Pour reproduire les deux suites Node du [workflow MuJoCo](.github/workflows/mujoco.yml), lancez successivement `npm run check` et `npm run check:companion`.

Pour tester le démarrage, les manipulations et la navigation des deux pièces dans Chromium, exécutez ensuite ces commandes.

```sh
npx playwright install --only-shell chromium
npm test
npm run test:comfort
```

[Contribuer](CONTRIBUTING.md) · [Reproduire les essais et les rapports](docs/reproduction.md) · [Crédits et licences des ressources](ASSET_CREDITS.md) · [Archives](docs/README.md#archives)
