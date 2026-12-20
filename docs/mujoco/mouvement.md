# Qualité du mouvement

[Coordination CMU et A/B](coordination.md) · [Résultats et limites](../evidence/mouvement/README.md) · [V1 et référence facultative](#v1--observer-un-effort) · [V2 et essai interactif](#v2--rattrapage-adaptatif) · [Reproduction complète](#reproduire-les-campagnes)

L’atelier combine aujourd’hui trois fonctions. **V1** observe le mouvement, **V2** peut corriger un virage et la **coordination CMU** peut guider la locomotion régulière. Les campagnes V1 et V2 présentées ici ont précédé l’intégration des captures humaines. Pour comparer une marche au témoin avec le profil actuel, suivre le [guide A/B](coordination.md#faire-une-comparaison).

Pour vérifier les [journaux publiés](../evidence/mouvement/README.md) après `npm ci`, lancer `npm run verify:movement`. Ce contrôle reconstruit le paquet et relit les mesures, sans intégration physique. Pour générer les trois pages autonomes, lancer `npm run reports:movement`. Une seconde exécution vérifie les fichiers existants sans les écraser.

- **`outputs/rattrapages.html`** montre côte à côte les huit quarts de tour sous 45 N. La construction réintègre les seize trajectoires, compare leurs empreintes à 800 Hz et leurs bilans avant d’enregistrer les poses à 100 Hz. Choisir le délai et le sens du virage, puis **Rejouer**. Les boutons **Pose** rejoignent la première et la deuxième reprises d’appui détectées chez le mannequin adaptatif. **Pieds** et **Collisions** montrent les semelles du modèle physique.
- **`outputs/pertes.html`** rejoue les trois réussites perdues en validation. Le sélecteur propose le numéro du cas, la poussée, le sens du virage et son délai. Les boutons bleus visent les quatre commandes de correction et le bouton orange la première chute. Les poses vertes correspondent aux véritables reprises de charge. L’affichage à 200 Hz place les virages au bon instant, y compris pour les délais de 25 ms non multiples de 10 ms.
- **`outputs/virages.html`** permet de parcourir les 582 paires par force, angle et délai, puis de télécharger la consigne pour l’atelier. La construction utilise les journaux sans refaire la simulation.
- **`outputs/exemples/`** contient quatre gestes importables et une référence de simulation. À +90° sous 45 N, `debut.geste.json` vise le début du pas gauche à 105 ms, `double.geste.json` le double appui à 250 ms et `fin.geste.json` la fin du pas à 2 300 ms. Le geste à 105 ms dure trois secondes au total. Les deux autres gardent la poussée trois secondes après le virage.

Après génération, `npm run test:movement-pages` contrôle les trois pages avec Chromium hors ligne. Si nécessaire, définir `CHROMIUM_PATH` comme pour les [autres essais dans le navigateur](../reproduction.md#navigateur).

Pour un navigateur qui interdit l’ouverture de fichiers locaux, exécuter `node scripts/serve-rust-preview.mjs outputs 5185` depuis la racine du dépôt après génération. Ouvrir `http://127.0.0.1:5185/virages.html`, `http://127.0.0.1:5185/rattrapages.html` ou `http://127.0.0.1:5185/pertes.html`. Arrêter le serveur local avec Ctrl+C.

**Pour une simulation complète avec GetUp**, le navigateur doit permettre de vérifier les trois ressources de relevage avec Web Crypto. Un aperçu intégré à une page vide peut ne pas donner accès à cette fonction. Si l’atelier signale que le relevage est indisponible, les mesures prises après une chute peuvent changer. Lancer `npm run build:offline` et ouvrir le fichier HTML produit via le même serveur local à `http://127.0.0.1:5185/` en précisant son nom. Le test Chromium `npm run test:offline` compare les deux exécutions du virage de 45 N aux journaux, y compris la saturation des moteurs après la chute.

La [synthèse en anglais](../../scripts/assessment-movement.mjs) utilise les mesures et des vues de `rattrapages.html` et `pertes.html`. Après `npm run reports:movement`, lancer `node scripts/assessment-movement.mjs` avec Chromium pour écrire `outputs/Recovery.pdf`. Pour une nouvelle sortie, indiquer comme premier argument un autre nom de fichier dans le même dossier. La synthèse est propre aux journaux publiés. Le script vérifie leurs empreintes avant de reprendre les commentaires sur les écarts.

## V1 · Observer un effort

Le jalon autonome `codex/movement-observer` comprend les [résultats initiaux groupés](../evidence/mouvement/observateur.md) et les 560 gestes mesurés. Après `npm ci`, la commande `npm run verify:observer` contrôle ce journal de V1 dans les deux versions. Les tests physiques se lancent avec `npm run test:movement`.

Dans **Équilibre 360° · GetUp**, choisir un geste dans **Marche et arrêt** ou manipuler le mannequin. **Analyse → Qualité du mouvement** suit l’effort à 800 Hz. La relecture montre le bilan accumulé à l’instant affiché. **Exporter → Qualité du dernier effort · JSON** conserve le bilan du dernier effort en direct, même si le curseur de relecture est ailleurs. Le CSV et le JSON du geste gardent leurs formats.

[L’observateur](../../web/mujoco/movement-observer.js) commence au premier intervalle de demande, y compris si le disque attend le premier appui. Il suit aussi les quatre secondes après le lâcher. Un nouvel effort ouvre une autre mesure. Le [bilan historique](mesures.md#lire-une-marche-en-mode-360) commence au premier effort livré et garde seul la décision de réussite.

Les lectures s’effectuent avant la commande pour la pose et la demande, après la résolution pour les forces de contact, puis après l’actualisation de la cinématique pour le déplacement. L’observateur ne modifie aucune commande et ne lance aucune intégration. Les deux lecteurs ont des accumulateurs distincts et partagent le [calcul du déplacement des semelles](../../web/mujoco/plantar-motion.js). Le [banc indépendant](../../scripts/balance-slip.mjs) vérifie la même grandeur par un autre calcul.

### Lire les mesures

Les distances sont en mètres, les temps en secondes, les angles en radians et les forces en newtons sauf indication contraire dans le nom du champ. Les vecteurs sont dans les axes du monde. Le temps zéro correspond à la première demande. Un intervalle dure 1,25 ms. Une valeur indisponible vaut `null`.

| Champ | Mesure |
|---|---|
| `physical.loadedSlipMm`, `peakSlipMm` | Déplacement horizontal du point matériel en contact, pondéré par sa part de la charge du pied au-dessus de 30 N. Cumul par pied et plus grand cumul d’un pied sur une fenêtre de 0,5 s. |
| `minMarginRad`, `limitTicks` | Plus petite distance signée à une borne du MJCF, puis nombre d’intervalles avec au moins un dépassement. Les limites MuJoCo sont souples. |
| `saturationTicks`, `saturationFraction` | Intervalles où au moins une commande normalisée atteint 1 en valeur absolue à 10⁻⁸ près. La fraction porte sur toute l’observation, chute éventuelle comprise. Les 21 axes sont détaillés dans `joints`. |
| `nonFootTicks`, `selfContactTicks` | Intervalles avec contact au sol hors semelle ou contact entre segments au-dessus de 0,1 N. `peakContactN` donne les pics par paire de corps, 0 désignant le sol. |
| `behaviour.force` | Intégrale des normes des poussées demandées et livrées en N·s, intervalles manquants, inattendus ou avec une erreur vectorielle supérieure à 10⁻¹⁰ N. Le banc direct exige en outre l’égalité exacte à chaque intervalle. L’observateur exclut la traction du ressort de ces compteurs. Pour la suivre en direct, utiliser `force_ext_N` dans le [CSV de la prise](enregistrement.md). |
| `falls`, `firstFallS`, `stableStop`, `quietAfterS` | Chutes et début du calme final après lâcher. Le calme exige une seconde continue, deux charges supérieures à 30 N, tête au-dessus de 1,40 m, inclinaison sous 0,2 rad et vitesse du centre de masse sous 0,03 m/s. La stabilité exclut aussi une chute ou un autre appui. Le verdict strict `measurement.stop` conserve ses contrôles de dérive, d’excursion et de dernier pas. |
| `quality.meanStepS`, `strides` | Temps moyen entre deux poses de pieds opposés. Une foulée relie deux poses du même pied. Les asymétries temporelle et spatiale divisent l’écart absolu des deux moyennes par leur demi-somme. |
| `doubleSupportS`, `meanDoubleSupportS` | Durée cumulée avec les deux pieds au-dessus de 30 N. La moyenne ne prend que les épisodes complets entre deux sorties du double appui, hors attente initiale et épisode final incomplet. |
| `torsoYawRangeRad`, `rmsJerkRadS3` | Étendue du lacet déroulé du tronc et racine de la moyenne des carrés de la dérivée troisième des angles. La seconde différence des vitesses articulaires à 800 Hz, sans filtrage, est sensible aux impacts. |
| `armLegCorrelation` | Corrélation de Pearson entre la somme des deux angles `shoulder2` et la différence droite moins gauche des angles `hip_y`. Les axes des épaules sont opposés dans ce modèle. Une valeur positive traduit une avance du bras opposé. Une variance nulle ne donne aucune corrélation. |

La qualité de marche porte sur la demande active avant la première chute. Pour observer une pose, le pied doit avoir déjà porté du poids, rester dégagé d’au moins 8 mm sous 1 N pendant 10 ms, puis reprendre plus de 30 N pendant 10 ms. La pose est datée au début de la recharge. Cette mesure inclut de petits pas de correction. Le compteur historique conserve ses exigences de durée et de distance.

L’[observateur de l’atelier](../../web/mujoco/gait-analysis.js) ajoute au bilan les rubriques suivantes. Les journaux historiques V1 et V2 gardent leur format d’origine.

| Champ du bilan | Lecture |
|---|---|
| `controller`, `profile`, `adaptiveRecovery` | Contrôleur, identifiant du profil disponible et choix du rattrapage au début de l’effort. |
| `coordination.weight`, `activeTicks`, `fallback`, `reason` | Influence à l’instant lu, nombre d’intervalles avec influence positive, motif de retour au témoin et état courant. Un poids nul à l’arrêt peut suivre plusieurs secondes de guidage. |
| `coordination.gait`, `speedMS`, `phase`, `leftShare` | Allure observée, vitesse sur la foulée, phase du cycle et fraction de charge à gauche. |
| `human.walk`, `human.run` | Comparaison avec la banque CMU, effectifs et [seuils de couverture](coordination.md#lire-les-écarts-aux-captures-cmu). |
| `reference` | Comparaison distincte avec le fichier personnel chargé avant l’effort. |

### Changements de cap

`turns` contient une entrée à chaque variation horizontale de la demande d’au moins 0,12 rad en un intervalle. Le signe positif va de +X vers +Y. Les angles sans unité dans le geste d’entrée et `angleDeg` sont en degrés. Le champ `support` provient des charges connues juste avant la commande. `inFlight` demande une garde positive et une charge inférieure à 1 N. Le pied du pas prévu peut encore toucher le sol. La phase `early` correspond à plus de 65 ms avant la fin nominale du pas, `late` aux 65 dernières ms. Sans pas programmé, la phase est `double` ou `unplanned`.

L’erreur de capture retranche au point de capture le milieu des pieds plus 6 mm vers l’avant du mannequin. Le [calcul](../../web/mujoco/movement-state.js) tient compte de la hauteur et du moment cinétique. La demande actuelle, la précédente et la force appliquée proviennent du même essai. Les deux emplacements suivants, le contact observé et le retour à l’appui utilisent uniquement les lectures ultérieures. Un nouveau virage ou une chute clôt le suivi du virage précédent.

`measuredLandingS` date le premier contact dépassant 1 N du pied dégagé. `landingErrorS` soustrait la prévision à cette observation. Le rapport compare plusieurs seuils de la durée programmée aux contacts réellement survenus dans les 65 ms. Il s’agit d’un diagnostic de calendrier. Une autre durée de freinage demande une nouvelle simulation.

`stableSupportS` date le début de 50 ms de double appui après une pose, ou après 200 ms si la perturbation a été absorbée sur place. La tête reste au-dessus de 1,40 m, l’inclinaison sous 0,2 rad et le sol libre de tout autre appui. Le point de capture reste dans la largeur des pieds augmentée de 22 mm de chaque côté et à moins de 60 mm de la ligne des pieds dans le sens longitudinal. Ce retour dynamique autorise une vitesse de marche. Les cas sans reprise observée sont dénombrés séparément.

## Comparer une référence facultative

Charger un fichier dans **Analyse → Qualité du mouvement → Référence de marche** avant l’effort, ou utiliser `--reference=chemin.json`. Le fichier reste local. L’[entrée MotionReference](../../web/mujoco/motion-reference.js) accepte des temps en secondes strictement croissants, des angles en radians ou degrés sur les mêmes axes à chaque pose et des reprises d’appui ordonnées dans l’intervalle couvert. Exemple synthétique minimal pour un seul axe.

```json
{
  "metadata": {
    "id": "exemple synthétique",
    "source": "simulation",
    "skeleton": "getup-humanoid",
    "angleUnit": "rad",
    "timeUnit": "s"
  },
  "samples": [
    {"time": 0, "angles": {"left_hip_y": -0.15}},
    {"time": 0.4, "angles": {"left_hip_y": 0.10}},
    {"time": 0.8, "angles": {"left_hip_y": -0.15}}
  ],
  "contacts": [
    {"time": 0, "foot": "left"},
    {"time": 0.4, "foot": "right"},
    {"time": 0.8, "foot": "left"}
  ]
}
```

La source déclarée peut être `human` ou `simulation`. La comparaison requiert les conventions articulaires de `getup-humanoid` et au moins un axe commun. Elle associe les cycles complets par pied dans l’ordre chronologique. Les angles sont interpolés linéairement de 0 à 100 % de chaque cycle par pas de 1 %. Le rapport donne les effectifs observés, disponibles et appariés, les erreurs quadratiques moyennes avec racine par axe et au total, les écarts de durée et de phase du contact opposé, et les corrélations des deux séries. L’écart signé vaut mesure moins référence. S’il manque un des quatre axes, la comparaison de coordination reste indisponible.

`reference.humanAvailable` décrit uniquement la référence personnelle. Il peut valoir `false` alors que la [banque CMU intégrée](../evidence/README.md#coordination-humaine) fournit des cycles dans `human.walk`. Pour tout fichier externe, vérifier la provenance, la licence et la correspondance anatomique. Ni la régularité des foulées ni la fluidité simulée n’établissent une ressemblance humaine.

### Vérifier la comparaison avec deux cycles simulés

Après la construction, `node scripts/example-movement.mjs` [recrée les exemples](../../scripts/example-movement.mjs). Dans **Analyse → Qualité du mouvement**, charger `outputs/exemples/simulation.reference.json`. Ouvrir `outputs/exemples/reference.geste.json` dans **Marche et arrêt → Geste du disque**, choisir **Sans aide** avec le rattrapage désactivé et attendre l’arrêt.

La référence contient 1 051 poses et quatre contacts alternés de `turns/3`, soit un cycle complet de chaque pied. Le banc Node vérifie que les 21 axes, les dates et les corrélations retrouvent une erreur nulle sur l’essai source et que la trajectoire physique est inchangée. Des arrondis peuvent distinguer les calculs du navigateur et de Node. Ce test vérifie la chaîne de mesure sur une référence simulée.

## Reproduire V1

Après `npm ci`, lancer les tests, puis les huit quarts de tour sans aide. La commande historique renvoie 1 si un geste échoue, même quand son rapport est complet.

```sh
npm run test:movement
node scripts/check-pad.mjs --series=highlights --direct --diagnostics --trajectory --out=huit.json
node scripts/check-movement.mjs --series=all --workers=4 --check-observer --out=avant
node scripts/verify-movement.mjs avant
```

Sans les nouvelles options, `check-pad.mjs` conserve le JSONL et les verdicts historiques. `--diagnostics` ajoute la mesure, `--out` produit un rapport JSON complet. Pour les campagnes, `--out` désigne un préfixe libre. Le [banc parallèle](../../scripts/check-movement.mjs) écrit un bilan JSON et un journal JSONL compressé, dans l’ordre des entrées. Le lecteur contrôle l’empreinte sur le JSONL décompressé, les demandes, leur ordre, les comptages et les verdicts. Les indices dans les identifiants commencent à zéro.

Avec `--check-observer`, deux simulations neuves comparent le bilan complet et une empreinte de la trajectoire à chaque intervalle depuis le début de la simulation. Les octets de `qpos`, `qvel`, `ctrl`, `xfrc_applied` et `qfrc_actuator` alimentent SHA-256 dans cet ordre. Le rapport distingue les changements de cap des gestes entiers. Un geste peut contenir plusieurs changements. Le bilan par groupe compte alors chaque événement avec l’issue du geste correspondant.

## V2 · Rattrapage adaptatif

Le **rattrapage adaptatif est activé par défaut**. Pour un geste libre en mode 360°, décocher **Assistance du disque** pour transmettre toute la demande. Pour retrouver la commande de V1, désactiver aussi **Rattrapage adaptatif · essai** et **Coordination humaine expérimentale** avant l’effort. Le choix reste le même après une remise à zéro et revient au réglage par défaut au rechargement de la page. Le rapport de mouvement mémorise le réglage de l’effort observé.

### Comparer deux essais à l’écran

1. Dans **Marche et arrêt → Geste du disque**, ouvrir **Virage sous 45 N**. Le mannequin se stabilise pendant deux secondes. L’effort passe de +X à +Y au bout de 250 ms, puis dure encore trois secondes.
2. Laisser le rattrapage adaptatif coché et choisir **Sans aide**. Attendre la fin des quatre secondes de freinage.
3. Ouvrir le bilan, puis **Refaire le geste**. Décocher **Rattrapage adaptatif au prochain essai** et choisir à nouveau **Sans aide**.
4. Ouvrir **Comparer les rattrapages**. Vérifier les 146,25 N·s demandés sur les 2 600 intervalles, l’arrêt, le glissement, le retour à l’appui, la saturation et la coordination. La poussée reçue additionne les normes des forces multipliées par la durée de l’intervalle.

Le tableau associe deux simulations neuves du même fichier, au même instant de départ, à assistance égale. Le tableau **Comparer avec et sans aide** garde le même réglage de rattrapage. Changer le départ, le contrôleur, le profil ou la demande sépare les bilans. Pour isoler l’effet de l’assistance, [désactiver la coordination](atelier.md#choisir-les-réglages-de-départ) dans les deux essais. Le [fichier du virage](../../web/mujoco/virage-45.geste.json) conserve les deux vecteurs exacts de `turns/2`, y compris l’arrondi de la projection à 90°. Aucun réglage du contrôleur ne figure dans les consignes exportées.

### Décisions de commande

`new Balance(p, {assets})` active le rattrapage. Passer `adaptiveRecovery: false` pour le désactiver. Le [disque](../../web/mujoco/push-pad.js) conserve la décision d’aider, donc aussi la possibilité de retarder ou suspendre la poussée en mode assisté. Le [rattrapage](../../web/mujoco/turn-recovery.js) reçoit la force courante, la force précédente, la pose, les vitesses, la phase du pas et les charges connues. Il n’a pas accès au geste enregistré, à son temps de lâcher ni au bilan. Le point de capture et la limite de fin de vol sont communs au contrôleur et à l’observateur. Ce dernier reste facultatif.

Le rattrapage concerne une marche en cours sous poussée maintenue au torse, sans pince. Il demande une rupture de cap supérieure à 0,55 rad sur un intervalle et au moins 20 N avant et après cette rupture. Il se désengage au-dessus de 60 N, sous 64 cm de hauteur du centre de masse ou au-delà de 48 cm d’erreur de capture. L’observateur décrit aussi les changements plus faibles, dès 0,12 rad. Le contrôleur projette le point de capture sous l’effet du moment de la poussée présente. Il borne la pression à la semelle porteuse et prolonge le mouvement divergent du pendule jusqu’à la pose estimée.

- **En début de pas**, une fois la semelle libre, un raccord quintique déplace la cible en limitant la correction selon le temps restant. Un deuxième changement de cap reprend la position, la vitesse et l’accélération de la consigne en cours. Le raccord se termine 15 ms avant la fin nominale du pas.
- **Dans les 65 dernières millisecondes prévues**, la cible reste fixe. La reprise de charge déclenche une nouvelle évaluation du pas suivant.
- **En appui**, le choix du pied combine l’écart résiduel prévu à la pose, la distance à parcourir et la charge mesurée de chaque côté. Le porteur doit reprendre plus de 30 N avant le départ d’un pas correctif. Le temps de transfert passe progressivement de 12 à 80 ms entre 25 et 38 cm d’écartement.
- **Pour un écart latéral important**, un pas chassé peut libérer les deux semelles brièvement. Il peut commencer après 10 ms, ou 35 ms si le moment de la poussée déplace aussi la pression longitudinale de plus de 6 cm. La tâche de course existante retire les deux appuis du calcul des couples pendant la suspension. La force appliquée au torse continue.

Dans les 4 mm autour de la zone de pression utilisable, la marche peut simplement changer de pied de départ. Une poussée vers le porteur pendant le vol peut masquer un écart. Dans ce cas, le contrôleur suit la reprise de charge jusqu’au pas suivant ou pendant 50 ms. En l’absence de pas engagé, le transfert ordinaire absorbe les petits écarts longitudinaux, sous 30 mm ou sous 85 mm si la vitesse horizontale est inférieure à 6 cm/s ou si les deux semelles ne sont pas encore chargées.

Le bras opposé accompagne l’avancée de la jambe. L’inclinaison s’oppose au changement de poussée et diminue après le premier pas. Les cibles des pieds sont projetées dans la portée de la hanche et bornées entre 15 et 39 cm d’écartement transversal. Ces valeurs concernent les **consignes**. Les contacts et les butées articulaires du modèle restent souples. Le rapport mesure les écarts réels, y compris les marges négatives.

La mémoire conserve la direction du changement, un résidu plafonné à 30 cm et le pas envisagé. Elle expire après quatre pas ou 830 ms. Le lâcher, un retour à l’équilibre, une nouvelle entrée, la réinitialisation et le passage à GetUp l’effacent. Il n’y a ni déplacement direct de la base ni ajout d’une force de redressement. Les contrôles du banc vérifient à chaque intervalle la poussée appliquée, les commandes, l’absence d’actionneur sur la base et la cohérence entre la vitesse et la pose intégrée.

Avec `--adaptive` et les diagnostics, le banc ajoute `movement.decisions`. Ce journal échantillonne les changements de décision, à l’indice `tick` depuis la demande. La charge `loadsN` est celle connue avant la commande. `residualM`, `targetM`, `redirectM`, `pending` et `relay` décrivent l’écart, la destination, son décalage, le pas envisagé et la jambe de relais. Les poses physiques figurent séparément dans `turns[].placements`. Une décision n’implique ni contact ni récupération.

### Faire un essai court

Après `npm ci`, lancer les tests de chaque étape. Les commandes `check-pad` peuvent retourner 1 en raison des verdicts. Les deux fichiers JSON conservent aussi les échecs.

```sh
npm run test:movement
npm run test:adaptive
node scripts/check-pad.mjs --series=highlights --direct --trajectory --out=huit-avant.json
node scripts/check-pad.mjs --series=highlights --direct --adaptive --trajectory --out=huit-apres.json
```

Pour vérifier le réglage de l’atelier, exécuter `node scripts/check-movement-default.mjs` après la construction. Le [contrôle](../../scripts/check-movement-default.mjs) rejoue les huit virages sans passer l’option à `Balance`, puis avec `false`. Il compare les empreintes des trajectoires et les résultats complets aux deux versions mesurées. Le [journal d’activation](../evidence/mouvement/activation.json) identifie les deux versions de `balance.js` par SHA-256. Les campagnes antérieures conservent leurs propres empreintes.

Sur la version qui adapte les pas au relief, `node scripts/check-movement-default.mjs --terrain` rejoue ces mêmes seize essais sur sol plat. Une fois leurs résultats vérifiés, la commande produit les [empreintes du contrôleur de terrain](../evidence/mouvement/terrain.json). `npm run verify:movement` vérifie ce lien avec les campagnes historiques. Pour mesurer la garde, la pose et l’équilibre sur les obstacles, lancer `npm run test:terrain`.

## Reproduire les campagnes

Utiliser une même version de Node pour toutes les constructions. Les empreintes publiées ont été obtenues avec Node 24.22.3 sous Linux x64. Commencer dans le dépôt qui contient ces instructions, après `npm ci`. Les commandes suivantes supposent Bash et des chemins de sortie libres. Les deux versions se testent indépendamment avec `npm run test:movement` pour V1 et `npm run test:adaptive` pour V2.

Pour une relecture des résultats ou pour les tests, les seules sources de V2 suffisent. Pour une nouvelle campagne avec les révisions historiques, utiliser un dépôt Git contenant les révisions ci-dessous. Les instantanés sans historique permettent de vérifier les journaux fournis. Seul un dépôt Git permet de dater de nouveaux essais par l’identifiant de leur révision.

### Retrouver le point de départ

Construire la révision de départ, lancer les tests d’équilibre et reproduire les huit virages avant les campagnes complètes. Le [lecteur des essais initiaux](../../scripts/check-movement-origin.mjs) utilise les modules de cette révision pour les huit simulations. La seconde commande de lecture vérifie leur répétition parmi les 39 virages, puis les empreintes des 18 groupes du disque et des trois journaux de marche. Les échecs attendus du disque direct renvoient 1.

```sh
npm run build
git worktree add --detach ../origine 636b5ca
(cd ../origine && npm ci && npm run build && npm run test:balance)
mkdir -p mesures/origine mesures/adaptatif
node scripts/check-movement-origin.mjs --reference=../origine --highlights > mesures/origine/first-eight.out
for serie in basic turns mirrors curves ramps fine launch bend mixed
do
  (cd ../origine && node scripts/check-pad.mjs --series="$serie" --direct) > "mesures/origine/$serie-direct.out" || test "$?" = 1
  (cd ../origine && node scripts/check-pad.mjs --series="$serie") > "mesures/origine/$serie-assist.out"
done
for serie in grid reserve long
do
  (cd ../origine && node scripts/check-balance-stops.mjs --series="$serie" --workers=4) > "mesures/origine/stops-$serie.out"
done
node scripts/check-movement-origin.mjs --reference=../origine --runs=mesures/origine --out=mesures/origine.json
```

### Comparer deux campagnes

Pour reproduire les comparaisons historiques, les bancs en ligne de commande sélectionnent explicitement le contrôleur initial en l’absence de `--adaptive`. Le paramètre `--adaptive` ne change que le contrôleur. `--direct` choisit l’absence d’assistance. Sans `--direct`, `check-movement` mesure les deux modes. Les deux exécutions doivent utiliser les mêmes versions de Node, du moteur et du modèle. Chaque préfixe désigne de nouveaux fichiers. Les exécutions physiques sont nettement plus longues que la relecture.

```sh
git worktree add --detach ../observation b6e90c4
(cd ../observation && npm ci && npm run build && npm run test:movement)
mesures="$PWD/mesures"
(cd ../observation && node scripts/check-movement.mjs --series=all --workers=4 --check-observer --out="$mesures/avant")
node scripts/check-movement.mjs --series=all --workers=4 --out=mesures/temoin
node scripts/check-movement.mjs --series=all --workers=4 --adaptive --check-observer --out=mesures/apres
node scripts/compare-movement.mjs --before=mesures/avant --after=mesures/apres --out=mesures/comparaison.json
```

La comparaison recalcule les verdicts, contrôle les entrées complètes et vérifie que les états avant le premier changement de cap coïncident. `lost` indique les réussites perdues et `newFalls` les nouvelles chutes. Une chute évitée peut laisser un arrêt non conforme. `all` mesure l’ensemble, `bothPassed` les paires réussies des deux côtés et `changedBothPassed` celles dont la trajectoire change parmi ces doubles réussites. Les moyennes portent sur des valeurs disponibles des deux côtés. L’écart signé vaut adaptatif moins initial. Les échelles de saturation et de corrélation sont sans unité. La durée du retour à l’appui est appariée par geste et par intervalle du changement de cap.

`avant` provient de V1. `temoin` utilise V2 avec l’option éteinte. La vérification d’ensemble confronte aussi ces deux journaux ligne par ligne. `byResponse` regroupe les gestes selon le type de correction observé. `lostCases` donne les critères échoués et les écarts physiques pour chaque réussite perdue. Les groupes sont descriptifs, chaque réponse dépendant elle-même du déséquilibre initial.

### Sensibilité à la date de contact

Sur les seules entrées historiques, le [test de la marge](../../scripts/check-landing-guard.mjs) reprend les gestes dont une pose est prévue dans plus de 65 ms et au plus 85 ms. Il apparie les trajectoires adaptatives déjà mesurées à 65 ms à deux exécutions neuves à 85 ms, avec puis sans observateur. Les étiquettes de phase de l’observateur restent celles de V1, à 65 ms. Seule la fenêtre de redirection du contrôleur change. Les colonnes `earlyButWithin65ms` et `lateButBeyond65ms` comparent chaque seuil prévisionnel à la même échéance physique de 65 ms.

```sh
node scripts/check-landing-guard.mjs mesures
node scripts/check-landing-guard.mjs mesures --check
```

### Grille réservée

Fixer les paramètres avant d’exécuter cette grille. Pour chaque intensité et chaque sens, le délai prend les 97 valeurs de 100 à 2 500 ms par pas de 25 ms. La poussée au torse commence après deux secondes de mise en appui dans la direction +X. Elle tourne de +90° ou −90° en un seul intervalle puis continue trois secondes. La série comporte 582 entrées. Huit reproduisent exactement les quarts de tour de 45 N du banc initial. `overlap` permet de contrôler ces répétitions et `unseen` donne les résultats sur les 574 entrées restantes.

```sh
node scripts/check-movement.mjs --series=validation --direct --workers=4 --check-observer --out=mesures/validation-avant
node scripts/check-movement.mjs --series=validation --direct --workers=4 --check-observer --adaptive --out=mesures/validation-apres
node scripts/compare-movement.mjs --before=mesures/validation-avant --after=mesures/validation-apres --out=mesures/validation.json
node scripts/inspect-movement.mjs mesures 4
node scripts/inspect-movement.mjs mesures --check
node scripts/summarize-movement.mjs mesures
node scripts/render-movement.mjs mesures/virages.html mesures
node scripts/render-turns.mjs mesures/rattrapages.html mesures
node scripts/render-turns.mjs mesures/pertes.html mesures --losses
node scripts/verify-movement-pages.mjs mesures mesures
```

Ouvrir `virages.html` localement. Chaque case présente une paire, les mesures physiques et les placements. **Prochaine réussite perdue** parcourt les régressions. **Appuis et décisions du contrôleur** permet de comparer les corrections aux emplacements mesurés. **Mesures par période** sépare les écarts avant et après le virage, puis après le lâcher. **Télécharger le geste** produit un JSON compatible avec l’atelier. Les deux vecteurs proviennent du journal sans conversion en degrés. Le fichier ne contient ni pose ni ordre moteur.

Les [tableaux de consultation](../../scripts/summarize-movement.mjs) sont indépendants du CSV de l’atelier. Dans `groupes.csv`, filtrer sur une seule `dimension` avant de sommer les effectifs. Chaque événement contribue une fois à chacune des quatre dimensions et une fois à leur combinaison. `validation.csv` associe sur une ligne les mesures du contrôleur initial et du contrôleur adaptatif. Les cases vides correspondent aux valeurs manquantes. Les temps de chute et de pose partent du virage, le calme final du lâcher. Les positions XY sont en mètres. `known` repère les répétitions.

`reprises.csv` associe les deux contrôleurs pour chaque changement de cap direct historique. Le couple `id` et `event` distingue les virages successifs du même geste. L’état des appuis est donné pour chaque version car les trajectoires ont pu diverger dès le premier virage. Le verdict porte sur l’ensemble du geste.

Dans `reprises.csv` et `validation.csv`, `stepsDuring` compte combien des deux premières poses ont été confirmées avant le lâcher. `stableTiming` indique si les 50 ms d’appui stable sont entièrement sous poussée (`during`), à cheval sur le lâcher (`overlap`), commencent au lâcher (`atRelease`) ou plus tard (`afterRelease`). `unobserved` indique que la mesure a pris fin sans appui stable, par exemple lors d’une chute ou d’un autre virage. Les comparaisons portent sur les intervalles entiers de 1,25 ms.

Les champs `correctionFeet` et `correctionMs` de `validation.csv` donnent la succession des pieds commandés et les délais depuis le virage. Le champ `onStance` désigne la surveillance d’un transfert vers la jambe porteuse. Le [diagnostic des écarts](../evidence/mouvement/ecarts.json) identifie les répétitions du même pied, les durées à la frontière des 65 ms et deux sous-groupes de réussites communes. Ces regroupements descriptifs ont été choisis après la validation. Les paramètres du contrôleur sont restés figés.

Le [découpage par période](../../scripts/inspect-movement.mjs) réintègre les 582 paires sans changer les paramètres du contrôleur. Chaque calcul doit retrouver le bilan et l’empreinte de toute la trajectoire. Une seconde empreinte avant le virage vérifie l’identité des deux simulations jusqu’à l’intervalle précédant le changement. Les huit répétitions sont exclues de toutes les synthèses par période.

Les bornes, en millisecondes depuis le virage, sont le début de la demande, 0, 250, 830, 3 000 et 7 000. La première période de 250 ms couvre le début du rattrapage. La deuxième se termine à l’horizon de sa mémoire. La troisième se termine au lâcher. La dernière comprend le freinage et le relevage éventuel. Ces bornes fixes servent à comparer les essais. Les décisions effectives dépendent de l’état physique et peuvent se terminer plus tôt.

[`periodes.csv`](../evidence/mouvement/periodes.csv) associe cinq lignes à chaque paire de la grille. L’intervalle commence à `fromMs` inclus et finit à `toMs` exclu. Les bornes sont relatives au virage. La période 0 est entièrement commune aux deux contrôleurs. La colonne `changed` compare la trajectoire complète. Pour retrouver les six transferts examinés dans le [bilan](../evidence/mouvement/README.md#quand-le-glissement-augmente), filtrer sur `known=false`, `status=retained`, `changed=true`, `phase=double`, `forceN=45` et `angleDeg=90`. Comparer chaque période séparément. Les colonnes `saturationTicks_` suivies du nom de l’axe donnent son nombre d’intervalles à la borne.

Les durées de saturation et de dépassement sont mesurées en intervalles de 1,25 ms. La saturation d’un axe et celle de l’ensemble sont comptées séparément. Deux moteurs peuvent atteindre leur limite au même instant. Les deux pieds sont dits déchargés lorsque chacun reçoit moins de 1 N. Une décharge peut correspondre à une suspension ou à une chute. Le couple maximal par période est rapporté à la limite physique du moteur, égale à sa réduction en valeur absolue pour une commande unitaire. Les corrélations ne sont calculées que pendant la demande, avant la première chute, pour deux signaux de variance non nulle.

### Marches prescrites

Après fixation du contrôleur adaptatif, reprendre les mêmes entrées et le même ordre. Le [comparateur](../../scripts/compare-movement-stops.mjs) vérifie les empreintes des six groupes de 360 marches contre l’archive. Chaque ligne conserve le résultat initial et le résultat adaptatif s’il diffère, ou l’indication explicite qu’ils sont identiques.

```sh
npm run build
for serie in grid reserve long
do
  node scripts/check-balance-stops.mjs --series="$serie" --workers=4 --adaptive \
    --slip-out="mesures/adaptatif/stops-$serie.slip" > "mesures/adaptatif/stops-$serie.out"
done
node scripts/compare-movement-stops.mjs --reference=../origine --before=mesures/origine \
  --after=mesures/adaptatif --contacts=mesures/adaptatif --out=mesures/marches
node scripts/compare-movement-stops.mjs --check=mesures/marches
node scripts/verify-movement-evidence.mjs mesures --check-build
```

Le dernier contrôle exige une même révision pour les campagnes V2 et des empreintes identiques pour le contrôleur, le modèle et le moteur. Les scripts de sensibilité et d’analyse par période indiquent séparément leur révision et celle du contrôleur. Le contrôle recalcule les synthèses et vérifie chaque journal adaptatif de contacts et de glissement contre les empreintes historiques. Pour relire les fichiers d’une autre construction, omettre `--check-build`.

### Reproduire aussi les identifiants de révision

Les commandes précédentes inscrivent la révision du répertoire courant dans les nouveaux manifestes. Pour retrouver aussi les identifiants publiés, construire trois exemplaires supplémentaires avec les mêmes dépendances.

```sh
git worktree add --detach ../controle b616c34
git worktree add --detach ../marge 04a204c
git worktree add --detach ../periodes d9bcc29
for dossier in ../controle ../marge ../periodes
do
  (cd "$dossier" && npm ci && npm run build)
done
```

Dans les commandes de campagne, garder les mêmes répertoires de données en utilisant leurs chemins absolus. Remplacer le préfixe `node scripts/` selon le tableau suivant. Conserver les répertoires `../origine` et `../observation` pour le point de départ et V1.

| Commande | Préfixe à utiliser |
|---|---|
| `check-movement.mjs` pour le témoin, V2 et les deux séries de validation | `node ../controle/scripts/` |
| `check-balance-stops.mjs` pour V2, puis `compare-movement-stops.mjs` | `node ../controle/scripts/` |
| `check-landing-guard.mjs` | `node ../marge/scripts/` |
| `inspect-movement.mjs` | `node ../periodes/scripts/` |

Les commandes de comparaison, de vérification finale et de création des pages peuvent rester dans la version courante. Les scripts de mesure lisent la révision de leur propre dépôt. Les fichiers d’entrée et la version du contrôleur physique sont contrôlés séparément.
