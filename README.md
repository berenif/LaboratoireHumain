# Laboratoire Humain

Un mannequin de 16 corps et 21 moteurs réagit aux prises de la main et aux poussées dans le navigateur. MuJoCo **3.17.0 WASM** calcule les contacts et le mouvement. L’application démarre en **Passif**, en pause.

**Quand faut-il faire un pas ?** À 25 cm de déplacement de cible vers l’avant, R26 fait un pas et retrouve deux appuis. Depuis le même état, un témoin sans pas tient aussi. À force identique de 30 puis 40 N, R28 réussit avec un pas. R29 tient sans pas, en ramenant la saturation continue de 187,5 à 1,25 ms. Sur 24 gestes réservés proches de l’avant, R29 passe les 24 essais, R26 en passe 12. Les tractions arrière et les lâchers en vol restent difficiles.

[Rapport R29 et décision d’appui](docs/mujoco/r29.md) · [Bibliographie et contre-revue](docs/mujoco/science.md) · [Modèle biomécanique](docs/mujoco/biomecanique.md) · [Carte et validation](docs/experiments/r29-M.md)

[État des résultats](docs/status.md) · [Bilan R26](docs/experiments/reprise-bilan.md) · [Bilan R28](docs/experiments/r28-bilan.md) · [Preuves et empreintes](docs/evidence/README.md)

## Essayer en local

Depuis la racine du dépôt, avec Node ≥ 22.13 et npm, sans compilation Rust.

```sh
npm ci
npm run test:portable
npm start
```

Ouvrir [le laboratoire](http://127.0.0.1:5185/). Le contrôle portable construit le paquet et vérifie des contrats sans intégrer de trajectoire.

- **Traction de 33 cm** propose **Automatique** et **Avec pas**. À l’arrêt initial, cliquer sur l’un des deux boutons. Chaque essai démarre aussitôt et dure 16 s. Choisir **Recommencer** entre les deux. Le second mode demande la préparation du pas à R29. Le premier conserve ici deux appuis.
- **Essai de traction · 25 cm** démarre R26 depuis la même pause initiale. Observer la charge de chaque pied, puis choisir **Recommencer**.
- **Décision d’appui · R28** permet une saisie libre. Cocher **Diagnostic**, démarrer, attendre dix secondes et tirer une main vers la droite de la vue initiale. La cible de la souris entraîne un ressort.
- **Essai GetUp** remplace explicitement l’état initial par une entrée connue. **Continuer SLOW** poursuit le même monde après un maintien observé.

Sept cas R26 sur huit satisfont le contrat historique. Une chute reste non concluante au contrôle numérique. Le relevage depuis une chute quelconque, la marche continue dans le navigateur et la fidélité aux gestes humains restent ouverts.

[Guide de lecture](docs/README.md) · [Reproduction et Chromium](docs/reproduction.md) · [Travaux ouverts](TODO.md) · [Crédits](ASSET_CREDITS.md) · [Ancien guide Rust](README-archive.md)
