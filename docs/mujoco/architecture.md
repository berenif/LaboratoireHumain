# Architecture de la simulation MuJoCo

L’[interface](../../web/mujoco/app.js) coordonne le temps mural, les sessions et les transitions entre direct et relecture. Chaque monde avance d’un intervalle par sous-pas. La cadence d’affichage ne définit ni la durée d’un contact ni la fréquence de commande.

Les modules de l’[atelier](atelier.md) séparent le rendu et la projection (`stage.js`), la capture du pointeur (`pointer.js`), les calques (`overlay.js`), les observations bornées (`recorder.js`), l’inspecteur et ses courbes (`inspector.js`, `plot.js`). La [lecture de la mémoire](enregistrement.md) ne restaure aucun état dans le moteur. Pendant GetUp, chaque décision échue est intégrée et observée dans l’ordre, même lorsque plusieurs intervalles de commande tombent dans la même image.

## Données et construction

Le [constructeur](../../scripts/build-mujoco-mvp.mjs) copie le moteur officiel épinglé par [npm](../../package-lock.json) et les modules dans `web/dist`. Il enlève du [MJCF GetUp](../../rust/crates/model/data/getup-humanoid.xml) les inclusions visuelles et attributs de matériau. Le modèle dynamique conserve la racine libre, 21 pivots, 16 corps massifs et les contacts. Les longueurs et masses sont en mètres et kilogrammes. Les angles des plages XML sont en degrés, les états moteurs en radians. La construction ne compile aucun crate Rust.

Le modèle de référence, le réseau étudiant, l’état d’entrée et la référence mesurée sont liés physiquement dans `getup-assets`. Si le système refuse le lien, une copie exclusive est créée. La comparaison finale octet par octet refuse un fichier différent. Ne jamais éditer ces sorties liées. Les [crédits](../../ASSET_CREDITS.md) et les [empreintes](../evidence/README.md) indiquent les sources. Les poids proviennent de [GetUp à 5ad52fb](https://github.com/tianxintao/get_up_control/tree/5ad52fbe1b5b7c56522a1aa10ccf17fb81c0d79e). Les droits de redistribution n’ont pas été établis par ces essais.

## Contrôle interactif

[Physics.step](../../web/mujoco/engine.js) efface commandes et torseurs externes, appelle le propriétaire de la commande, applique la prise ou la poussée, vérifie les valeurs finies puis exécute un seul `mj_step`. Les charges sont lues après la résolution. Un état non fini interrompt l’essai. Pause et perte de focus coupent la saisie manuelle. **Réinitialiser** (R) ouvre une nouvelle prise.

Le [disque](../../web/mujoco/push-pad.js) transforme le geste selon l’azimut de la caméra. Le mode direct transmet chaque variation au torse. L’assistance limite la rotation de la force à 1,4 rad/s. Si le cap demandé s’écarte de plus de 0,55 rad du cap appliqué, elle coupe la poussée. Elle attend un cap stable à 0,08 rad près pendant 120 ms et, comme au premier départ, 80 ms sur deux appuis de plus de 30 N, tête au-dessus de 1,4 m et vitesse du centre de masse sous 3 cm/s. Le lâcher annule toute demande, même en attente. L’assistance modifie la force externe et ne commande aucun moteur.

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

## Deux chemins de relevage

En **Équilibre 360° · GetUp**, la simulation reste à 800 Hz dans le même monde. Au premier mouvement libre, [le chargeur](../../web/mujoco/balance-getup.js) vérifie les empreintes de `student.bin`, `reference.json` et `getup-v1.json`. En cas d’échec, la station et la marche restent disponibles. La réinitialisation permet une nouvelle tentative de chargement.

Après la chute, le contrôleur attend la fin de la prise ou de la poussée maintenue et un appui au sol autre que les pieds. Il choisit le point de départ dans la référence SLOW et le côté du mouvement selon la posture observée. Le réseau ajuste les cibles à 40 Hz, les moteurs reçoivent leurs commandes à 800 Hz. Lors du retour à la station, [Balance](../../web/mujoco/balance.js) utilise le pied le plus chargé pour préparer le rapprochement. Le [banc](mesures.md#lire-une-marche-en-mode-360) distingue l’entrée en relevage, le retour au calme et la réussite du geste initial.

### Chemin GetUp et SLOW

L’[essai GetUp](../../web/mujoco/local-getup/cycle.js) crée un monde dédié et restaure une seule fois les 233 composantes de l’entrée mesurée, avant le premier intervalle. Les prises, poussées libres et changements de mode sont indisponibles pendant le cycle. La caméra et la pause restent utilisables.

1. Chute passive pendant 2 s à 200 Hz. Le passage à 800 Hz exige une chute observée et conserve l’état complet.
2. Pendant 8,5 s, le [réseau SLOW](../../web/mujoco/local-getup/slow.js) émet un résidu à 40 Hz à partir des états et références, dont une anticipation de 125 ms. Les correcteurs articulaires actualisent la commande à chaque sous-pas. Les cibles dérivent d’un essai WEAK en échec.
3. Observation de 3,75 s. Le cycle se termine en pause après 10 200 intégrations, ou plus tôt sur échec. La [continuation](../../web/mujoco/local-getup/continuation.js) utilise l’état final vivant pendant 5 s, avec une poussée déclarée de 15 N vers +X pendant 150 ms après une seconde calme.

L’observateur échantillonne à 40 Hz et associe la dernière réaction résolue à la géométrie actualisée, avec un décalage d’un sous-pas. Il faut distinguer ce protocole du [contrat R26](../experiments/reprise-protocol.md) et des essais natifs antérieurs.
