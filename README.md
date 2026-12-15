# Laboratoire Humain

Un mannequin de 16 corps et 21 moteurs réagit aux prises de la main et aux poussées dans le navigateur. MuJoCo **3.17.0 WASM** calcule les contacts et le mouvement. L’application démarre en **Équilibre 360° · GetUp**, en pause.

[Ouvrir l’atelier](https://berenif.github.io/LaboratoireHumain/) · [Jouer au Duel d’équilibre](https://berenif.github.io/LaboratoireHumain/#duel) · [Commandes et interface](docs/mujoco/atelier.md) · [Lire les courbes et le CSV](docs/mujoco/enregistrement.md)

## Rattraper un déséquilibre

Appuyer sur **Espace**. Laisser passer la première réception, puis observer une dizaine de secondes sans intervenir. Les bras descendent près du bassin. La charge passe doucement d’une jambe à l’autre sans que les pieds quittent le sol. La courbe **Charges plantaires** permet de voir ce transfert.

Dans **Simulation**, choisir le torse, **Arrière droite**, **100 N** et **100 ms**. Observer le pied droit, puis le retour du pied gauche. Pour essayer une chute, passer à **120 N** pendant **400 ms** et laisser la simulation tourner. Après une traction manuelle, relâcher la prise pour permettre le relevage.

Pour marcher, choisir **Avant (+X)** et **25 N**, puis garder **Maintenir la poussée** enfoncé. Le bras opposé accompagne la jambe qui avance. Relâcher pour s’arrêter. Essayer aussi de tirer une main horizontalement et de changer progressivement de direction. Le mannequin ajuste le prochain appui à partir du mouvement du corps et de la force de la prise. Une petite impulsion peut se résorber sur place. Les scénarios R26 à R30 conservent leurs commandes d’origine.

**Comment juger l’arrêt ?** La dernière version valide les [24 marches et arrêts de développement](docs/status.md#réception-et-arrêt). Le glissement médian du pied chargé sur une demi-seconde passe de 19,43 à 16,50 mm. Les vérifications sur la grille entière et les deux séries réservées restent ouvertes.

## Quand lâcher ?

**[Revoir la manche A31](https://berenif.github.io/LaboratoireHumain/#duel/r30/G/33/3360)** pour commencer sans avoir à viser. Le navigateur recalcule la traction de la main gauche à 33 cm et le lâcher à 2,20 s. Choisir **Revoir ×0,5** pour observer le pas ou **Rejouer** pour prendre la main.

| Pour essayer | Geste à faire |
|---|---|
| [Duel d’équilibre](docs/mujoco/duel.md) · J | À 33 cm, suivre le pied bleu de R30. Toucher **Lâcher** ou appuyer sur **D** en plein vol, au plus près de 30 mm d’avance. Les deux ressorts se coupent ensemble. |
| [Défi](docs/mujoco/jeu.md) · D | Avec R29, attendre que le pied se repose et reprenne du poids. Appuyer sur **D** dès la réception. |
| [Scénarios](docs/mujoco/atelier.md#comparer-deux-lâchers-précoces) · S | Comparer les deux essais **Lâcher précoce**. Le ressort se coupe automatiquement après 2,20 s de traction. |

**Que change R30 ?** Sur les [32 paires réservées](docs/status.md#lâcher-r30), R30 retrouve l’équilibre 32 fois et R29 en pas demandé 12 fois. Après contrôle numérique, il reste 19 gains, 12 égalités et une paire non concluante. R30 modifie la posture pendant la traction, avant le lâcher. À cible identique, la force peut donc changer. [Lire un exemple dans les mesures](docs/mujoco/mesures.md#lire-les-lâchers-r30).

**Et si les pieds restaient au sol ?** Après une manche, choisir **Mesures** puis **Tester le maintien**. Le laboratoire réapplique les forces de chaque main à deux nouveaux mannequins sans demande de pas. Dans la [série à force imposée](docs/mujoco/r30.md), R29 automatique tient sans soulever les pieds sur les 20 historiques essayés. R30 récupère 14 fois. Deux des six échecs de R30 restent non concluants au contrôle numérique.

## Quand faut-il faire un pas ?

À 25 cm de déplacement de cible vers l’avant, R26 fait un pas et retrouve deux appuis. Depuis le même état, un témoin sans pas tient aussi. À force identique de 30 puis 40 N, R28 réussit avec un pas. R29 tient sans pas, en ramenant la saturation continue de 187,5 à 1,25 ms. Sur 24 gestes réservés proches de l’avant, R29 passe les 24 essais, R26 en passe 12. La nécessité d’un pas reste à démontrer.

[Rapport R29 et décision d’appui](docs/mujoco/r29.md) · [Bibliographie et contre-revue](docs/mujoco/science.md) · [Modèle biomécanique](docs/mujoco/biomecanique.md) · [Carte et validation](docs/experiments/r29-M.md)

[État des résultats](docs/status.md) · [Bilan R26](docs/experiments/reprise-bilan.md) · [Bilan R28](docs/experiments/r28-bilan.md) · [Preuves et empreintes](docs/evidence/README.md)

## Essayer en local

Installer Node ≥ 22.13 et npm. Sous Windows, ouvrir [Lancer.cmd](Lancer.cmd) pour préparer le premier démarrage. Après une mise à jour des sources, reconstruire avec `npm run build` avant de relancer.

Sur toutes les plateformes, on peut installer, vérifier et lancer le projet depuis la racine du dépôt, sans compilation Rust.

```sh
npm ci
npm run test:portable
npm start
```

Ouvrir [le laboratoire](http://127.0.0.1:5185/). Le contrôle portable construit le paquet, vérifie les contrats et réintègre les témoins du Duel.

- Sélectionner un membre ou le tirer directement. Faire glisser le fond pour tourner, pincer ou utiliser la molette pour zoomer. La prise de charge est visible au démarrage.
- Ouvrir **Scénarios** (S) et essayer **R29 · Automatique**. Après les 16 secondes, réinitialiser (R), puis choisir **R29 · Pas demandé** dans **Scénarios**. À la fin du second essai, ouvrir **Analyse** (A) et choisir **Comparer à l’essai précédent**. Les deux cibles sont à 33 cm. La force dépend du mouvement de la main.
- **R26 · Rattrapage** conserve la traction de 25 cm. R28 reste accessible dans **Simulation**. Le bouton **Couches** (L) affiche les repères et les mesures.
- **GetUp · Départ connu** charge explicitement une entrée enregistrée. **Continuer SLOW** poursuit le même monde après un maintien observé.

Sept cas R26 sur huit satisfont le contrat historique. Une chute reste non concluante au contrôle numérique. En [Équilibre 360°](docs/status.md#équilibre-à-360-et-relevage), le mannequin peut marcher sous effort, freiner au lâcher et se relever après certaines chutes. Les essais portent sur un seul modèle, sur sol plat. La fidélité aux gestes humains reste à mesurer.

[Guide de lecture](docs/README.md) · [Reproduction et Chromium](docs/reproduction.md) · [Travaux ouverts](TODO.md) · [Crédits](ASSET_CREDITS.md) · [Archives](docs/README.md#archives)
