# Architecture de la simulation MuJoCo

L’[interface](../../web/mujoco/app.js) coordonne le temps mural, les sessions et les transitions entre direct et relecture. Chaque monde avance d’un intervalle par sous-pas. La cadence d’affichage ne définit ni la durée d’un contact ni la fréquence de commande.

Les modules de l’[atelier](atelier.md) séparent le rendu et la projection (`stage.js`), la capture du pointeur (`pointer.js`), les calques (`overlay.js`), les observations bornées (`recorder.js`), l’inspecteur et ses courbes (`inspector.js`, `plot.js`). La [lecture de la mémoire](enregistrement.md) ne restaure aucun état dans le moteur. Pendant GetUp, chaque décision échue est intégrée et observée dans l’ordre, même lorsque plusieurs intervalles de commande tombent dans la même image.

L’[expression du mannequin](../../web/mujoco/expression.js) est calculée à chaque capture, à partir de la vitesse du centre de masse, de l’effort appliqué et des appuis. La relecture retrouve ainsi le même regard et le même rebond, même en remontant le temps. Seules les coques affichées se déplacent. La sélection, les mesures et la vue des géométries physiques utilisent les poses d’origine.

## Données et construction

Le [constructeur](../../scripts/build-mujoco-mvp.mjs) copie le moteur officiel épinglé par [npm](../../package-lock.json) et les modules dans `web/dist`. Il enlève du [MJCF GetUp](../../rust/crates/model/data/getup-humanoid.xml) les inclusions visuelles et attributs de matériau. Le modèle dynamique conserve la racine libre, 21 pivots, 16 corps massifs et les contacts. Les longueurs et masses sont en mètres et kilogrammes. Les angles des plages XML sont en degrés, les états moteurs en radians. La construction ne compile aucun crate Rust.

Le modèle de référence, le réseau étudiant, l’état d’entrée et la référence mesurée sont liés physiquement dans `getup-assets`. Si le système refuse le lien, une copie exclusive est créée. La comparaison finale octet par octet refuse un fichier différent. Ne jamais éditer ces sorties liées. Les [crédits](../../ASSET_CREDITS.md) et les [empreintes](../evidence/README.md) indiquent les sources. Les poids proviennent de [GetUp à 5ad52fb](https://github.com/tianxintao/get_up_control/tree/5ad52fbe1b5b7c56522a1aa10ccf17fb81c0d79e). Les droits de redistribution n’ont pas été établis par ces essais.

## Contrôle interactif

[Physics.step](../../web/mujoco/engine.js) efface commandes et torseurs externes, appelle le propriétaire de la commande, applique la prise ou la poussée, vérifie les valeurs finies puis exécute un seul `mj_step`. Les charges sont lues après la résolution. Un état non fini interrompt l’essai. Pause et perte de focus coupent la saisie manuelle. **Réinitialiser** (R) ouvre une nouvelle prise.

En mode 360°, la [traction libre](../../web/mujoco/pull-gait.js) convertit l’écart horizontal du pointeur en une consigne de vitesse et oriente le ressort depuis la prise réelle. Le choix du pas tient compte de l’élan mesuré et du point de capture. Avec la vitesse, le double appui raccourcit puis la jambe porteuse décolle avant la pose de l’autre pied. Le [solveur](../../web/mujoco/balance-dynamics.js) ne compte aucun appui pendant cette suspension. Le lâcher coupe le ressort dès l’intervalle suivant et les moteurs finissent le freinage. Les essais à cible programmée gardent leur propre trajectoire.

Le [disque](../../web/mujoco/push-pad.js) transforme le geste selon l’azimut de la caméra. Le mode direct transmet chaque variation au torse. Avec l’assistance, le corps doit d’abord rester 80 ms sur les deux pieds chargés à plus de 30 N. La tête dépasse 1,4 m, la vitesse du centre de masse reste sous 2 cm/s et sa projection est à moins de 25 mm du milieu des pieds. Les pieds sont à moins de 26 cm l’un de l’autre.

Au départ, le disque transmet l’intensité demandée. Tant que la poussée continue, l’aide limite sa hausse à 65 N/s et sa rotation à 1,4 rad/s. Elle coupe la force si le cap demandé prend plus de 0,55 rad d’avance ou si la hausse dépasse la rampe de plus de 6 N sous 25 N, 12 N au-delà. La reprise exige à nouveau une station stable et 120 ms de demande stable à 0,08 rad et 2 N près. Les baisses d’intensité et le lâcher sont immédiats. Un lâcher annule aussi la demande en attente. L’aide agit sur la force externe, sans commander les moteurs.

**Revoir** lit les images et les forces de la prise. **Refaire** relance le monde physique. [PadGesture et GestureTrial](../../web/mujoco/walk-trial.js) conservent la demande dans les axes du monde à chaque changement de consigne, avec son indice à 800 Hz. Cela inclut les demandes pendant une reprise d’appui. Deux reprises partent après les mêmes 1 600 intervalles de mise en charge. Le [bilan](../../web/mujoco/walk-ui.js) les juxtapose si les commandes et la durée correspondent exactement. Le geste libre initial peut partir d’une autre posture et reste hors de cette comparaison.

L’[essai guidé](../../web/mujoco/walk-ui.js) garde son [calendrier](../../web/mujoco/walk-trial.js) dans l’interface. L’orientation initiale est définie à temps nul après réinitialisation, avant la création du contrôleur, comme sur le banc. Ensuite, seule la force courante est communiquée à la physique. La pause suspend l’avancement du calendrier. Le pas de lâcher se décide avant l’intégration suivante. Le disque et son assistance restent hors de ce chemin de commande.

En mode 360°, le [compteur](../../web/mujoco/balance-meter.js) copie la pose initiale des pieds, lit les points et forces de contact résolus dans le rappel de `Recovery.step`, puis calcule le déplacement après rafraîchissement. Il conserve deux fenêtres circulaires de 400 distances et des agrégats. Il ne lit aucune échéance et ne transmet aucune correction au contrôleur. Le [banc Node](../../scripts/balance-slip.mjs) réalise sa propre mesure et conserve les appuis détaillés.

| Chemin | Propriétaire de la commande et limites |
|---|---|
| Passif | Commandes nulles. Gravité, amortissement, raideurs, interactions et contacts restent actifs. |
| Équilibre 360° · GetUp | [Balance](../../web/mujoco/balance.js) estime le point de capture dans le plan des pieds à partir du centre de masse, de sa vitesse et du moment cinétique. Sous poussée continue, les pas alternent en fonction du transfert de charge. Sous traction, la course et la vitesse de la cible du ressort corrigent la longueur et la direction des pas. Le [calcul des couples](../../web/mujoco/balance-dynamics.js) limite les efforts pour chaque appui. Après une chute, le [relevage](../../web/mujoco/balance-getup.js) utilise SLOW depuis la pose au sol, sans réinitialiser le monde. |
| Équilibre | Régulation articulaire proportionnelle et dérivée, corrections des chevilles et hanches, écrêtage aux limites des actionneurs. Les contrôles de chute désactivent la commande. |
| Rattrapage R26 | [Recovery](../../web/mujoco/recovery.js) prend possession de `Physics.control`, resserre la tolérance de résolution de 10⁻⁸ à 10⁻¹⁴ et la restaure à la sortie. Avant 0,38 s, il réutilise Équilibre avec correction des genoux. Ensuite, il calcule les tâches à 800 Hz. |
| Décision R29 | [Decision](../../web/mujoco/r29.js) reprend la boucle de R26 et la géométrie des candidats de R28, calcule deux prédictions à 100 ms et répartit les moments en station. Le [rapport](r29.md) précise les limites de la décision, les règles de réception et les variantes du banc. |
| Pas adaptatif R30 | [AdaptedStep](../../web/mujoco/r30.js) dérive de R29 en pas demandé. Sous traction de la main, la consigne de posture évolue avant le lâcher. À la coupure, la commande tient compte de l’avance déjà acquise et amortit le retour en station. Le contact reste résolu par MuJoCo. |
| Décision R28 | [AdaptiveRecovery](../../web/mujoco/r28.js) hérite du même calcul des couples. Il remplace la définition des tâches et arbitre entre maintien, transfert et pas. La commande 360° réutilise le [solveur quadratique](../../web/mujoco/r28-inverse.js) de R28 avec ses propres contraintes d’appui. |
| Traction de référence | Le bouton 25 cm sélectionne R26 et pilote la cible du ressort. L’ancien [pull-step.js](../../web/mujoco/pull-step.js) est exclu du paquet. |

Dans R26, une traction avant dominante au-delà de 8 N associée à un déplacement divergent de plus de 8 mm ou une vitesse avant de plus de 20 mm/s déclenche le transfert. Le porteur est opposé à la main. Le suivi de la charge précède la flexion, puis viennent avancée, pose et retour. Les [mesures](mesures.md) distinguent ces phases des observations. Après 0,5 s, le tronc à 20° ou un appui hors pied entraîne une coupure. Une perte du porteur pendant 20 intervalles sous 1 N ou une dérive d’au moins 25 mm depuis son ancrage coupe aussi la commande. Une hauteur de tronc sous 0,65 m ou un cosinus vertical sous 0,4 déclenche l’indicateur de chute après le délai initial. Le moteur continue d’intégrer.

Les tâches combinent posture, tronc, pieds et centre de masse par moindres carrés amortis à 27 inconnues. Chaque accélération cartésienne vérifie `a = J q̈ + J̇ q̇`. Les six équations de la base flottante guident une distribution souhaitée des réactions. Les appels `mj_applyFT` du contrôleur projettent ces efforts dans un tampon. Seuls les 21 actionneurs reçoivent une commande bornée. Les réactions réellement délivrées peuvent donc différer des demandes, même quand un solveur de [dynamique inverse converge](../experiments/r28-inverse.md).

R28 estime la pression requise à partir de la composante divergente et du moment de traction. Il compare deux porteurs selon la charge mesurée, le déplacement latéral, le lacet et la largeur disponible. La pression est projetée sur une direction, la réserve de cheville est approchée et l’engagement dépend d’une persistance du risque. Direction et longueur sont réévaluées en vol. Le calcul conserve des préférences vers l’avant et des termes dans le repère monde. Une [comparaison avec témoins](../experiments/r28-bilan.md) reste nécessaire pour juger l’intérêt d’un pas.

## De la poussée au premier contact

Pendant une poussée maintenue, [Balance](../../web/mujoco/balance.js) estime les variations de force et de cap à partir des entrées déjà reçues. Un filtre de 70 ms amortit les variations entre deux événements de souris. Les changements brusques annulent la prévision correspondante. Une hausse progressive peut ajouter jusqu’à 6 cm au déplacement de pression prévu. La rotation anticipée est limitée à 0,4 rad. Ces deux termes sont nuls sous force constante. Ils peuvent réorienter un pas en vol tant qu’il reste plus de 65 ms pour freiner.

La commande de marche choisit le pied, la durée, la garde et la destination. Quand la semelle est dégagée, un raccord quintique relie position, vitesse et accélération horizontales au but. Il tient compte de la vitesse que la rotation du pied donne au point bas de la semelle. Une seconde courbe finit le freinage si le contact tarde. Faute de temps ou de portée latérale, le pas garde sa trajectoire initiale.

Dans le dernier centimètre et les 65 dernières millisecondes d’un raccord, le [solveur](../../web/mujoco/balance-dynamics.js) mesure aussi la vitesse du point bas à partir de sa jacobienne. Une tâche souple complète le freinage quand la vitesse tangentielle prévue à l’arrivée dépasse 25 cm/s. La commande nominale reste disponible si le calcul échoue. Une seconde résolution éventuelle précède l’unique intégration. Les deux refus successifs entraînent le traitement habituel d’un appui indisponible.

Au sol, la commande amortit le lacet et prévoit la séparation verticale de la semelle sur trois intervalles en appui simple et quatre en double appui. De 33 à 37 cm d’écartement mesuré ou prévu, elle revient progressivement au maintien d’origine pour que la jambe suivante puisse reprendre la charge. La bascule du talon à la pointe reste libre. La commande ne conserve aucune position de contact à retrouver. La coupure de l’effort désactive le raccord dès l’intervalle suivant et rend la priorité au freinage.

## Deux chemins de relevage

En **Équilibre 360° · GetUp**, la simulation reste à 800 Hz dans le même monde. Au premier mouvement libre, [le chargeur](../../web/mujoco/balance-getup.js) vérifie les empreintes de `student.bin`, `reference.json` et `getup-v1.json`. En cas d’échec, la station et la marche restent disponibles. La réinitialisation permet une nouvelle tentative de chargement.

Après la chute, le contrôleur attend la fin de la prise ou de la poussée maintenue et un appui au sol autre que les pieds. Il choisit le point de départ dans la référence SLOW et le côté du mouvement selon la posture observée. Le réseau ajuste les cibles à 40 Hz, les moteurs reçoivent leurs commandes à 800 Hz. Lors du retour à la station, [Balance](../../web/mujoco/balance.js) utilise le pied le plus chargé pour préparer le rapprochement. Le [banc](mesures.md#lire-une-marche-en-mode-360) distingue l’entrée en relevage, le retour au calme et la réussite du geste initial.

### Chemin GetUp et SLOW

L’[essai GetUp](../../web/mujoco/local-getup/cycle.js) crée un monde dédié et restaure une seule fois les 233 composantes de l’entrée mesurée, avant le premier intervalle. Les prises, poussées libres et changements de mode sont indisponibles pendant le cycle. La caméra et la pause restent utilisables.

1. Chute passive pendant 2 s à 200 Hz. Le passage à 800 Hz exige une chute observée et conserve l’état complet.
2. Pendant 8,5 s, le [réseau SLOW](../../web/mujoco/local-getup/slow.js) émet un résidu à 40 Hz à partir des états et références, dont une anticipation de 125 ms. Les correcteurs articulaires actualisent la commande à chaque sous-pas. Les cibles dérivent d’un essai WEAK en échec.
3. Observation de 3,75 s. Le cycle se termine en pause après 10 200 intégrations, ou plus tôt sur échec. La [continuation](../../web/mujoco/local-getup/continuation.js) utilise l’état final vivant pendant 5 s, avec une poussée déclarée de 15 N vers +X pendant 150 ms après une seconde calme.

L’observateur échantillonne à 40 Hz et associe la dernière réaction résolue à la géométrie actualisée, avec un décalage d’un sous-pas. Il faut distinguer ce protocole du [contrat R26](../experiments/reprise-protocol.md) et des essais natifs antérieurs.
