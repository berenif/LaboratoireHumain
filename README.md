# Laboratoire Humain

Un mannequin de 16 corps et 21 moteurs réagit aux prises de la main et aux poussées dans le navigateur. MuJoCo **3.17.0 WASM** calcule les contacts et le mouvement. L’application démarre en **Équilibre 360° · GetUp**, en pause.

[Essayer cette version](#essayer-en-local) · [Commandes et interface](docs/mujoco/atelier.md) · [Lire les courbes et le CSV](docs/mujoco/enregistrement.md) · [Version publiée](https://berenif.github.io/LaboratoireHumain/)

## Rattraper un déséquilibre

Cliquer sur **Poser les pieds**. Après deux secondes, l’atelier se met en pause sur les deux appuis. On peut alors pousser le mannequin ou tirer une main. **R** rétablit la position de départ.

**Pour franchir des haies**, ouvrir **Terrain** (T) à côté de la caméra. Choisir **Haies**, garder **10 cm** et cliquer sur **Appliquer et réinitialiser**. Passer en **Profil droit** et poser les pieds. Pousser le disque bleu vers la droite (+X) ou tirer une main dans cette direction. Le mannequin ajuste ses pas au relief. Essayer aussi les marches de **5 cm** ou la pente à **+4°** puis **−4°** dans le [menu Environnement](docs/mujoco/atelier.md#changer-de-terrain).

**Pour passer de la marche à la course**, saisir une main ou le torse et tirer horizontalement. Éloigner le pointeur pour accélérer, le ramener vers le point de départ pour ralentir. Relâcher pour freiner. La vitesse affichée en m/s est celle du centre de masse dans le plan du sol.

Pour observer la station debout, appuyer sur **Espace** et laisser passer une dizaine de secondes sans intervenir. Les bras descendent près du bassin. La charge passe doucement d’une jambe à l’autre sans que les pieds quittent le sol. La courbe **Charges plantaires** permet de voir ce transfert.

Dans **Simulation**, choisir le torse, **Arrière droite**, **100 N** et **100 ms**. Observer le pied droit, puis le retour du pied gauche. Pour essayer une chute, passer à **120 N** pendant **400 ms** et laisser la simulation tourner. Après une traction manuelle, relâcher la prise pour permettre le relevage.

Pour marcher, **glisser le disque bleu** et garder le geste jusqu’à la mise en appui. S’éloigner du centre augmente la force au torse jusqu’à 45 N. Tourner doucement pour changer de cap, relâcher pour freiner. Au clavier, sélectionner le disque avec Tab et maintenir les flèches. Un virage ou une hausse brusque de la force peut interrompre la poussée le temps de reprendre appui. Pour transmettre le geste sans délai, désactiver **Assistance du disque** dans **Simulation**.

Après le lâcher, cliquer sur le compteur de pas puis **Revoir le geste du disque**. Le point vert indique la direction de la poussée reçue. La courbe **Force extérieure** dans **Analyse** compare la demande du disque à la force réellement appliquée. Pour mesurer l’effet de l’assistance, choisir **Refaire le geste** une fois avec aide et une fois sans aide. Ouvrir **Comparer avec et sans aide** dans le bilan.

Pour essayer un geste enregistré, choisir **Marche et arrêt → Geste du disque**. **Virage progressif** conserve la poussée dans la courbe. Pour retrouver les mesures initiales de **Quart de tour**, décocher **Rattrapage adaptatif · essai** et comparer l’arrêt avec aide à la chute sans aide. Faire glisser le curseur avant de lancer l’essai pour voir comment la direction change. La touche **B** ouvre le bilan. Les [essais du disque](docs/status.md#pousser-le-torse-avec-le-disque) montrent les effets de l’aide sur le temps de réponse et la force reçue.

Le [rattrapage adaptatif](docs/mujoco/mouvement.md#v2--rattrapage-adaptatif) est **activé par défaut**. Choisir **Virage sous 45 N → Sans aide**. Dans le bilan, ouvrir **Refaire le geste**, décocher le rattrapage et choisir encore **Sans aide**. Le tableau **Comparer les rattrapages** montre les deux réponses à la même poussée. Le réglage reste expérimental. Sur 574 nouveaux virages, les réussites passent de 179 à 504, avec [trois nouvelles chutes](docs/evidence/mouvement/README.md).

Pour conserver son propre mouvement, choisir **Exporter → Dernier geste du disque · JSON**. [Rouvrir le fichier](docs/mujoco/enregistrement.md#conserver-un-geste-du-disque) dans **Marche et arrêt → Geste du disque**. **Départ du geste** permet aussi de pousser dès le départ en l’air ou de laisser au mannequin le temps de prendre appui. Les exemples commencent après 2 s.

**Analyse → Qualité du mouvement** donne la durée des pas, la symétrie des foulées, la glisse, la saturation des moteurs et la réponse à un changement de cap. [Lire les mesures à 800 Hz et comparer une référence facultative](docs/mujoco/mouvement.md). Le bilan du dernier effort s’exporte en JSON.

Pour essayer la coordination humaine, ouvrir **Analyse → Comparer la coordination A/B** puis **Simuler les deux essais**. L’exemple fait marcher, courir puis ralentir le mannequin sous la traction de la main gauche. La **Coordination humaine expérimentale** est activée au démarrage. Pour revenir au contrôleur témoin, la décocher dans **Simulation → Équilibre 360°** entre deux efforts. Le disque sans aide conserve le témoin. La course manque encore de [références CMU](docs/evidence/coordination/cmu-manifest.json) à vitesse comparable selon le [protocole](docs/evidence/coordination/protocol.json).

Pour imposer un effort précis, choisir **Avant (+X)** et **25 N** dans **Simulation**, puis garder **Maintenir la poussée** enfoncé. Le bras opposé accompagne la jambe qui avance. Le mannequin ajuste le prochain appui à partir du mouvement du corps et de la force reçue. Une petite impulsion peut se résorber sur place. Les scénarios R26 à R30 conservent leurs commandes d’origine.

**Pour reproduire une marche**, ouvrir [Marche et arrêt](docs/mujoco/atelier.md#marche-et-arrêt) avec la touche M. Essayer 152°, 45 N et 5 s. Appuyer sur **Lâcher** à tout moment ou attendre la coupure. Le compteur de pas ouvre le bilan. **Voir le pic** montre au ralenti le pied qui a le plus glissé sur une demi-seconde. **Revoir le lâcher** permet de suivre le freinage.

**Comment juger l’arrêt ?** Sur sol plat, les deux versions de la [campagne de réception](docs/status.md#réception-et-arrêt) réussissent les 2 160 marches et arrêts stricts à force imposée. Sur la grille de 1 440 essais, le glissement médian sur une demi-seconde baisse de 15,32 à 14,84 mm. La moyenne des 72 plus grands pics baisse de 30,75 à 28,22 mm. Ces deux mesures baissent aussi sur chacune des deux séries réservées. Le pic augmente dans certaines directions. Pour en voir un exemple, saisir `327/0/45/4000` dans **Réglages précis**. L’effet du rattrapage adaptatif est mesuré dans une [campagne distincte](docs/evidence/mouvement/README.md).

## Comparer deux lâchers

Dans **Scénarios** (S), essayer successivement les deux [lâchers précoces](docs/mujoco/atelier.md#comparer-deux-lâchers-précoces). Après une réinitialisation entre les essais, ouvrir **Analyse** (A) pour superposer les prises.

**Que change R30 ?** Sur les [32 paires réservées](docs/status.md#lâcher-r30), R30 retrouve l’équilibre 32 fois et R29 en pas demandé 12 fois. Après contrôle numérique, il reste 19 gains, 12 égalités et une paire non concluante. R30 modifie la posture pendant la traction, avant le lâcher. À cible identique, la force peut donc changer. [Lire un exemple dans les mesures](docs/mujoco/mesures.md#lire-les-lâchers-r30).

**Et si les pieds restaient au sol ?** Dans la [série à force imposée](docs/mujoco/r30.md), R29 automatique tient sans soulever les pieds sur les 20 historiques essayés. R30 récupère 14 fois. Deux des six échecs de R30 restent non concluants au contrôle numérique.

## Quand faut-il faire un pas ?

À 25 cm de déplacement de cible vers l’avant, R26 fait un pas et retrouve deux appuis. Depuis le même état, un témoin sans pas tient aussi. À force identique de 30 puis 40 N, R28 réussit avec un pas. R29 tient sans pas, en ramenant la saturation continue de 187,5 à 1,25 ms. Sur 24 gestes réservés proches de l’avant, R29 passe les 24 essais, R26 en passe 12. La nécessité d’un pas reste à démontrer.

[Rapport R29 et décision d’appui](docs/mujoco/r29.md) · [Bibliographie et contre-revue](docs/mujoco/science.md) · [Modèle biomécanique](docs/mujoco/biomecanique.md) · [Carte et validation](docs/experiments/r29-M.md)

[État des résultats](docs/status.md) · [Bilan R26](docs/experiments/reprise-bilan.md) · [Bilan R28](docs/experiments/r28-bilan.md) · [Preuves et empreintes](docs/evidence/README.md)

## Essayer en local

Installer Node ≥ 22.13 et npm. Sous Windows, ouvrir [Lancer.cmd](Lancer.cmd) pour préparer le premier démarrage. Le lanceur reconstruit l’atelier à chaque ouverture.

Sur toutes les plateformes, on peut installer, vérifier et lancer le projet depuis la racine du dépôt, sans compilation Rust.

```sh
npm ci
npm run test:portable
npm start
```

Ouvrir [le laboratoire](http://127.0.0.1:5185/). Le contrôle portable construit le paquet, vérifie les contrats et réintègre les témoins R29 et R30.

**Pour emporter l’atelier**, lancer `npm run build:offline` après l’installation. Ouvrir le fichier HTML indiqué dans `outputs/` avec un navigateur récent. Il inclut le moteur, le modèle, le relevage et les mesures. Si le navigateur interdit les fichiers locaux ou limite Web Crypto, utiliser le lanceur ci-dessus. Les [droits de redistribution des poids](ASSET_CREDITS.md) restent à vérifier avant toute publication.

- Sélectionner un membre ou le tirer directement. Faire glisser le fond pour tourner, pincer ou utiliser la molette pour zoomer. La prise de charge est visible au démarrage.
- Ouvrir **Scénarios** (S) et essayer **R29 · Automatique**. Après les 16 secondes, réinitialiser (R), puis choisir **R29 · Pas demandé** dans **Scénarios**. À la fin du second essai, ouvrir **Analyse** (A) et choisir **Comparer à l’essai précédent**. Les deux cibles sont à 33 cm. La force dépend du mouvement de la main.
- **R26 · Rattrapage** conserve la traction de 25 cm. R28 reste accessible dans **Simulation**. Le bouton **Couches** (L) affiche les repères et les mesures.
- **GetUp · Départ connu** charge explicitement une entrée enregistrée. **Continuer SLOW** poursuit le même monde après un maintien observé.

Sept cas R26 sur huit satisfont le contrat historique. Une chute reste non concluante au contrôle numérique. En [Équilibre 360°](docs/status.md#équilibre-à-360-et-relevage), le mannequin peut marcher sous effort, freiner au lâcher et se relever après certaines chutes. Les résultats de référence portent sur un seul modèle, sur sol plat. La fidélité aux gestes humains reste à mesurer.

[Guide de lecture](docs/README.md) · [Reproduction et Chromium](docs/reproduction.md) · [Travaux ouverts](TODO.md) · [Crédits](ASSET_CREDITS.md) · [Archives](docs/README.md#archives)
