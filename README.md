# Laboratoire Humain

Un mannequin de 16 corps et 21 moteurs réagit aux prises de la main et aux poussées dans le navigateur. MuJoCo **3.17.0 WASM** calcule les contacts et le mouvement. L’application démarre en **R29 automatique**, en pause.

[Ouvrir l’atelier](https://berenif.github.io/LaboratoireHumain/) · [Commandes, interface et choix visuels](docs/mujoco/atelier.md) · [Lire les courbes et le CSV](docs/mujoco/enregistrement.md)

**Quand faut-il faire un pas ?** À 25 cm de déplacement de cible vers l’avant, R26 fait un pas et retrouve deux appuis. Depuis le même état, un témoin sans pas tient aussi. À force identique de 30 puis 40 N, R28 réussit avec un pas. R29 tient sans pas, en ramenant la saturation continue de 187,5 à 1,25 ms. Sur 24 gestes réservés proches de l’avant, R29 passe les 24 essais, R26 en passe 12. Les tractions arrière et les lâchers en vol restent difficiles.

[Rapport R29 et décision d’appui](docs/mujoco/r29.md) · [Bibliographie et contre-revue](docs/mujoco/science.md) · [Modèle biomécanique](docs/mujoco/biomecanique.md) · [Carte et validation](docs/experiments/r29-M.md)

[État des résultats](docs/status.md) · [Bilan R26](docs/experiments/reprise-bilan.md) · [Bilan R28](docs/experiments/r28-bilan.md) · [Preuves et empreintes](docs/evidence/README.md)

## Quand lâcher ?

Ouvrir **Défi** (trophée ou touche D), choisir une main et regarder le pas. Relâcher avec **D** lorsque le poids revient sur les deux pieds. Un lâcher prématuré peut encore faire tomber le mannequin. Le [jeu de précision](docs/mujoco/jeu.md) propose trois tractions, un ralenti du geste et un record par main et par distance.

## Essayer en local

Sous Windows, ouvrir **Lancer.cmd**. Pour une installation depuis les sources, utiliser Node ≥ 22.13 et npm à la racine du dépôt. Aucune compilation Rust n’est nécessaire.

```sh
npm ci
npm run test:portable
npm start
```

Ouvrir [le laboratoire](http://127.0.0.1:5185/). Le contrôle portable construit le paquet et vérifie des contrats sans intégrer de trajectoire.

- Sélectionner un membre ou le tirer directement. Faire glisser le fond pour tourner, pincer ou utiliser la molette pour zoomer. La prise de charge est visible au démarrage.
- Ouvrir **Scénarios** (S) et essayer **R29 · Automatique**. Après les 16 secondes, réinitialiser (R), puis choisir **R29 · Pas demandé**. Dans **Analyse** (A), choisir **Comparer deux essais**. Les deux cibles sont à 33 cm. La force dépend du mouvement de la main.
- **R26 · Rattrapage** conserve la traction de 25 cm. R28 reste accessible dans **Simulation**. Le bouton **Couches** (L) affiche les repères et les mesures.
- **GetUp · Départ connu** charge explicitement une entrée enregistrée. **Continuer SLOW** poursuit le même monde après un maintien observé.

Sept cas R26 sur huit satisfont le contrat historique. Une chute reste non concluante au contrôle numérique. Le relevage depuis une chute quelconque, la marche continue dans le navigateur et la fidélité aux gestes humains restent ouverts.

[Guide de lecture](docs/README.md) · [Reproduction et Chromium](docs/reproduction.md) · [Travaux ouverts](TODO.md) · [Crédits](ASSET_CREDITS.md) · [Ancien guide Rust](README-archive.md)
