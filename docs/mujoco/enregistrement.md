# Lire une prise dans l’atelier

La relecture montre les poses enregistrées pendant la simulation. Le curseur choisit la dernière image à l’instant demandé ou avant celui-ci. Il ne fait jamais avancer MuJoCo, ne réinstalle aucun état et n’interpole pas les articulations. Revenir au direct retrouve l’état courant de la simulation.

Le champ `body` de l’image et la colonne `corps` du CSV indiquent la morphologie. Un geste du disque conserve son modèle dans `morphology`. Si le champ manque, l’atelier emploie la référence historique. Pour une comparaison CMU, le fichier A/B distingue le corps des essais (`reference`) du corps d’origine de la commande (`tape.morphology`).

Une prise libre contient au plus **2 400 images**. L’historique retient des images espacées d’au moins 10 ms de simulation, plus l’image courante. En mode 360°, pendant la mesure d’un effort, l’enregistreur capture aussi des poses intermédiaires tous les 16 pas de calcul si nécessaire. **Marche et arrêt** adapte la taille de l’historique à la durée programmée, jusqu’à 3 602 places pour 36 secondes. Une fois la mémoire pleine, les images et les repères les plus anciens sortent de la fenêtre. Exporter le CSV avant une longue continuation pour conserver le début de l’essai.

Les repères temporels signalent la première **image observée** après un changement. Une séparation exige une garde positive et une charge inférieure à 1 N sur le même pied. « Charge » signale le passage à 3 N ou plus. Les transitions entre deux images peuvent échapper à la prise. Pour mesurer la durée d’un vol, certifier une réception ou étudier une saturation brève, utiliser les [journaux par intervalle](mesures.md) et les [lecteurs de référence](../reproduction.md).

## Choisir un export

| Besoin | Commande | Données conservées |
|---|---|---|
| Montrer une pose ou étudier une courbe | **Exporter** → PNG ou CSV | Vue courante ou images échantillonnées de la prise, avec les mesures disponibles. |
| Lire la qualité du dernier effort | **Exporter → Qualité du dernier effort · JSON** | [Bilan à 800 Hz](mouvement.md#lire-les-mesures), choix de commande, profil et couverture CMU. Le fichier ne contient pas le calendrier à rejouer. |
| Varier l’assistance ou le départ | **Exporter → Dernier geste du disque · JSON** | [Demandes du disque](#conserver-un-geste-du-disque). Choisir à nouveau terrain, assistance et contrôleur dans **Marche et arrêt**. |
| Comparer deux contrôleurs sur les mêmes commandes | **Analyse → Comparer la coordination A/B → Exporter la paire · JSON** | Terrain, journal des commandes et deux bilans. Le dialogue A/B sait recalculer la paire. |

## Exporter une expérience P2

Le CSV d’une [prise P2](atelier.md#adaptabilité-p2) ajoute le corps, la taille et la masse, l’option V4, son activation à l’image, l’intention choisie, la réponse observée et, pendant les essais de main, le gain de portée et la descente du centre de masse. Le CSV d’une prise ordinaire conserve ses colonnes.

Le JSON **Qualité du dernier effort** ajoute `experiment` pour ces prises. Les durées de `actions`, `ticks` et `activeTicks` sont des nombres d’intervalles à 800 Hz pendant l’effort. Le coût `armEffort` utilise les six commandes des bras. Les résultats de la traction imposée figurent dans `hand`. Les valeurs de `hand.passed` restent nulles jusqu’à la fin ou en cas d’interruption. Le [relevé de performance](../evidence/p2/mobile.md) est un fichier distinct.

## Conserver une paire A/B

Après [simulation des deux essais](coordination.md#faire-une-comparaison), exporter la paire avant de fermer la fenêtre. Pour la rouvrir dans **Comparer la coordination A/B**, choisir **Fichier de commandes…** puis un fichier local de 16 Mio au plus. Vérifier la durée et les réglages affichés, puis cliquer sur **Simuler les deux essais**.

Le [format `laboratoire-humain/coordination-v1`](../../web/mujoco/coordination-file.js) contient trois parties.

- `tape` conserve le cap initial (`yaw`), le calendrier à 800 Hz depuis la remise à zéro et les changements de commande (`changes`). `onset` indique le début du dernier effort et `end` inclut 3 200 intervalles après le lâcher. Le [journal](../../web/mujoco/command-replay.js) enregistre notamment la demande avant assistance, les cibles de prise et les changements de rattrapage.
- `terrain` vaut `null` sur le sol de référence. Sinon, le lecteur régénère les volumes à partir de `id`, `value` et `surface`. Les formes éventuelles fournies par le fichier sont ignorées.
- `results` conserve les rapports A et B pour consultation. À l’import, le lecteur recalcule les deux essais avec le moteur et les profils installés. Conserver la révision du dépôt avec le fichier pour comparer des résultats dans le temps.

Les nouvelles prises libres de membre portent la valeur `limb-v3` dans le champ `interaction` de la première commande `drag`. Le [lecteur](../../web/mujoco/manual-replay.js) réapplique les positions du pointeur et recalcule les efforts et les appuis dans chaque monde. Les prises `limb-v2` conservent leur réponse initiale sans freinage anticipé des articulations en pas de rattrapage. Les enregistrements `limb-v1` utilisent le [contrôleur de leur version](../../web/mujoco/manual-interaction-v1.js). Les anciennes paires sans marqueur, les exemples de marche et les tractions programmées conservent leurs commandes d’origine.

Le dialogue A/B accepte aussi un `.geste.json`. Dans ce cas, il conserve la date du geste, utilise le sol plat normal, le **disque sans aide** et le rattrapage choisi lors de l’import. B revient alors au témoin. Pour étudier l’effet de l’assistance, rouvrir ce même fichier dans **Marche et arrêt**.

## Mesures sur un relief

Les trois dernières colonnes du CSV indiquent le terrain (`terrain`), son réglage avec unité (`reglage_terrain`) et l’adhérence (`adherence`). Le bilan du mouvement en JSON ajoute `terrain` dès que l’on quitte le sol plat normal. Sa valeur numérique `value` est en degrés pour la pente et en centimètres pour les obstacles. Pour reproduire un essai à partir d’un geste du disque ou d’un identifiant de marche, [régler le terrain](atelier.md#changer-de-terrain) séparément.

Sur un relief, la garde est la distance signée entre les capsules de la semelle et le solide le plus proche. Elle tient compte du flanc des obstacles. Les points d’appui conservent leur altitude. Les flèches de réaction et le repère du centre de pression utilisent le barycentre des contacts pondérés par leur force normale. Sur des surfaces de hauteurs différentes, ce repère peut se trouver entre les appuis, dans le vide.

La marge DCM utilise la hauteur du centre de masse au-dessus du terrain à sa verticale. La marge et la glisse restent mesurées dans le plan horizontal. Les critères de marche et d’arrêt ont été validés sur le sol plat de référence uniquement.

## Conserver un geste du disque

Après le lâcher, **Exporter → Dernier geste du disque · JSON** conserve les commandes du dernier geste de la prise, y compris pendant les attentes. Le fichier reste sur l’ordinateur. Le [lecteur](../../web/mujoco/walk-trial.js) utilise le délai de départ, la durée et les consignes du disque. Il ne charge ni pose, ni commande moteur, ni résultat. Le modèle, le contrôleur et le réglage de l’aide au moment de la nouvelle simulation déterminent la réponse.

Dans **Marche et arrêt → Geste du disque**, choisir **Ouvrir un geste du disque · JSON**. La lecture locale accepte les fichiers jusqu’à 16 Mio. Vérifier la durée et l’intensité maximale. Le curseur permet de consulter la consigne à chaque instant. Choisir **Avec aide** ou **Sans aide** relance la simulation après réinitialisation. **Choisir un autre geste** laisse la prise en place. Un fichier illisible ou une force hors limites ne lance aucun essai.

Les deux formats fixent `hz` à 800. `ticks` est le nombre total d’intervalles entre la première demande et le lâcher. Chaque élément de `commands` contient l’indice d’intervalle et les composantes X et Y de la force demandée au torse, en newtons dans le monde. Les indices partent de zéro et croissent strictement. La force reste constante jusqu’à l’indice suivant. Sa norme est positive et ne dépasse pas 45 N. Le lâcher coupe la force à l’indice `ticks` du geste.

- `laboratoire-humain/disque-v1` commence après 1 600 intervalles, soit 2 s. Il ne contient pas de champ `startTick`. C’est le format des gestes libres, des exemples et des reprises à 2 s.
- `laboratoire-humain/disque-v2` exige un champ `startTick`. Cet entier de 0 à 24 000 inclus donne le nombre d’intervalles simulés avant la première demande. Le choix **Départ du geste** reprend sa valeur exacte, même entre deux durées du menu. Un changement de délai écarte les anciens bilans de la comparaison.

Par exemple, le geste suivant demande 35 N vers l’avant, puis 35 N vers la gauche au bout d’une seconde. Le lâcher intervient après trois secondes. L’aide peut interrompre la poussée au changement de direction.

```json
{"format":"laboratoire-humain/disque-v1","hz":800,"ticks":2400,"commands":[[0,35,0],[800,0,35]]}
```

## Suivre une chute en mode 360°

Dans le CSV de l’atelier, le mode `omni` désigne **Équilibre 360° · GetUp**. Repérer le premier passage de `chute_signalee` à 1, puis lire `phase`, `gauche_N` et `droite_N` jusqu’à la fin. Le signal peut revenir à 0 après le relevage. La dernière ligne seule peut donc masquer une chute. Pour une marche longue, vérifier que le début de l’effort figure encore dans la fenêtre enregistrée.

## Mesures de l’équilibre

En mode 360°, le [compteur](../../web/mujoco/balance-meter.js) lit les deux semelles à chaque intervalle de 1,25 ms. L’écran et le CSV en montrent des échantillons. Une fenêtre de glissement se termine à l’instant indiqué par sa ligne. Un pic peut se produire entre deux images. Sa valeur et son heure de début restent enregistrées.

| Colonnes | Lecture |
|---|---|
| `effort_debut_s`, `effort_fin_s` | Premier effort effectif et lâcher dans le temps de la simulation. Le dernier bilan reste affiché jusqu’à l’effort suivant. |
| `assistance_disque`, `pause_disque_s` | Disque assisté (1), direct (0) ou autre entrée (vide). La pause cumule le temps sans poussée entre le premier effort et le lâcher du disque. La soustraire pour retrouver la durée effective de la poussée. |
| `disque_x_N`, `disque_y_N` | Poussée demandée dans le repère du monde, du premier effort au lâcher. Comparer à `force_ext_x_N` et `force_ext_y_N` pour voir le retard en virage ou une interruption de l’effort. Échantillonnage à la cadence des images enregistrées. |
| `essai_marche` | Identifiant du [geste guidé](atelier.md#marche-et-arrêt) après le lâcher effectif, au format `direction/orientation/force/intervalles`. |
| `gauche_…`, `droit_…` | Par pied au-dessus de 30 N, `cumul_mm` additionne les distances des contacts. `net_mm` donne la norme de leur somme vectorielle. `charge_s`, `vitesse_mm_s` et `impulsion_Ns` donnent la durée en charge, la vitesse moyenne et l’intégrale de la charge normale. `pic_mm` et `debut_pic_s` localisent la demi-seconde la plus glissante de ce pied. |
| `gauche_pression_x_mm`, `droit_pression_x_mm` | Abscisse locale du centre de pression de chaque semelle, positive vers les orteils. Vide hors mesure et sous 30 N ou à ce seuil. Les colonnes `cop_x_m` et `cop_y_m` situent le centre de pression global sur le sol. |
| `pas_confirmes`, `progression_lacher_m` | Pas rechargés, freinage compris. Pour l’essai guidé, avance du centre de masse sur l’axe choisi au moment du lâcher. |
| `glissement_gauche_500ms_mm`, `glissement_droit_500ms_mm` | Trajet cumulé des points chargés de chaque semelle sur les 400 derniers intervalles. Champs vides avant la première fenêtre complète et après les 4 s d’observation. |
| `pic_glissement_mm`, `pied_pic`, `debut_pic_s` | Plus grande valeur atteinte depuis le début de l’effort, pied droit (7) ou gauche (10) et début de la fenêtre dans le temps de la simulation. |
| `derive_m`, `derive_apres_m` | Déplacement maximal du repère d’un pied sous charge continue, puis en repartant du lâcher. Le repère peut se déplacer lors d’un pivot. |
| `excursion_m`, `dernier_lever_relatif_s` | Distance horizontale maximale du centre de masse à sa position au lâcher et début du dernier pas confirmé par rapport au lâcher. Une valeur négative indique un lever antérieur. |
| `calme_s`, `retour_calme_s` | Durée calme en cours et début de cette période depuis le lâcher dès qu’elle atteint une seconde. |
| `arret_strict`, `marche_continue` | Verdicts à la fin de l’observation. 1 signifie réussite et 0 signifie échec. La marche continue reste vide sans direction guidée. |
| `pas_progressifs`, `alternance`, `intervalle_max_s` | Dans le bilan guidé, nombre de pas engagés sous la poussée avançant d’au moins 2 cm, alternance de tous les pas engagés sous la poussée et plus longue attente entre deux avancées, bornes comprises. |
| `avance_gauche_m`, `avance_droit_m`, `marche_interrompue` | Avance de chaque pied au lâcher. La dernière colonne vaut 1 en cas de chute, de relevage ou d’appui hors pieds pendant la poussée guidée. |
| `appui_indisponible`, `nouvelles_resolutions`, `pas_satures` | Nombres d’intervalles physiques avec refus du solveur, reprise du calcul sans correction d’approche ou saturation d’au moins un moteur. Un refus signale une mesure à examiner même si les critères physiques passent. |

Le [banc indépendant](mesures.md#lire-une-marche-en-mode-360) produit `walking.continuous` et `stop.ok` dans ses résultats JSON. Les [tests du compteur](../../tests/balance-meter.test.mjs) comparent les deux observateurs sur les mêmes pas physiques, y compris lors d’une chute.

## Deux horloges

- `temps_s` indique l’heure du moteur à la pose affichée. Le scénario **GetUp · Départ connu** conserve l’heure de son entrée enregistrée. Pour juxtaposer deux prises qui ont des origines différentes, comparer leurs temps écoulés depuis un même événement.
- `reaction_s` indique le début du dernier intervalle résolu. À 800 Hz, il précède la pose affichée de 1,25 ms, y compris pendant un relevage en mode 360°. Pendant la chute passive du scénario **GetUp · Départ connu**, l’écart est de 5 ms. Les informations sans observation disponible restent vides.

## Dictionnaire des mesures

Le monde suit les axes du [modèle biomécanique](biomecanique.md). Dans la pose de référence, X pointe vers l’avant, Y vers la gauche du mannequin et Z vers le haut. Les suffixes des colonnes indiquent les unités SI.

| Groupe | Interprétation |
|---|---|
| Pose | Le centre de masse, sa vitesse, le moment cinétique global autour de ce centre et l’inclinaison du tronc proviennent de la cinématique à `temps_s`. La garde de chaque pied prend le point le plus bas des deux capsules, rayon compris. Une pénétration donne une garde négative. |
| Contacts | Le compteur inclut les contacts géométriques du modèle. La charge normale de chaque pied provient de la résolution. Un autre corps à au moins 3 N suffit à afficher « Autre appui ». « Deux pieds » exige au moins 3 N par pied en l’absence de cet autre appui. |
| Réactions | Une flèche par pied chargé représente la somme des forces de contact dans le repère monde, au barycentre des points pondérés par leur force verticale. Les composantes XYZ restent vides sans réaction vectorielle disponible. Les charges normales gauche et droite distinguent le zéro mesuré d’une valeur indisponible. |
| Centre de pression | Sur le plan horizontal, le point de pression plantaire vaut Σ(pₕ Fz − pz Fₕ) / ΣFz. Le calcul inclut les contacts des pieds de normale positive. Les contacts du MJCF de référence ne transmettent pas de couple ponctuel indépendant. Sans charge plantaire, le point est absent. |
| Contour et marge DCM | Le contour relie les contacts plantaires de normale supérieure à 0,1 N projetés au sol. Avec les valeurs du début de l’intervalle, ξ = cₕ + vₕ √(cz / 9,81). La marge est la distance au segment le plus proche, positive à l’intérieur, négative à l’extérieur. Un point ou un segment isolé ne possède pas d’intérieur. Sans point chargé, la marge est absente. La DCM repose sur un modèle de pendule à hauteur constante. |
| Effort extérieur | `force_ext_N` donne la norme de la résultante des forces utilisateur ou du scénario. Ses composantes incluent les poussées et la traction du ressort. Le point saisi et sa cible sont distincts. La distance de la cible à la main ne fixe pas à elle seule la force de traction. |
| Commande | Les couples appliqués sont les efforts moteurs généralisés aux 21 pivots. Le suffixe après `couple_` ou `demande_` indique le nom de l’articulation. La demande reste vide si le contrôleur ne l’expose pas. Les saturations comptent les commandes dont la valeur absolue atteint 1. |
| Stratégie | Phase, décision, porteur visé et signal de chute décrivent les sorties du contrôleur. Un indicateur de chute nul signifie qu’aucune chute n’a été signalée par cette voie. Certains modes, dont Passif, n’émettent pas ce signal. |
| Prédiction | Sous traction, R29 fournit sa marge de pression estimée à 100 ms et sa réserve sagittale approchée. Les valeurs dépendent d’hypothèses de hauteur et de pression constantes. Leur signe ne garantit ni chute ni récupération. Voir les [limites de R29](r29.md). |

Le scénario **GetUp · Départ connu** et sa continuation SLOW livrent les normales du dernier sous-pas avec la cinématique actualisée. Le cycle ne fournit pas les points et les bases de contact de cette résolution. L’observateur laisse donc le centre de pression, le contour, les flèches de réaction et la marge vides. Dans ce cas, la DCM, la garde et le compteur de contacts utilisent la cinématique actualisée.

## Intégration dans le navigateur

Le [module d’enregistrement](../../web/mujoco/recorder.js) fournit une classe `Recorder` par prise. Un nouveau départ explicite crée une nouvelle instance. Les tableaux de la pose sont des copies détachées du tas WASM. Traiter les images en lecture seule.

1. Sur le dernier sous-pas à afficher, appeler `recovery.step(() => rec.inspect(physics))`, y compris en mode 360°. En Passif ou Équilibre simple, appeler `rec.inspect(physics)` après `physics.step()` et avant `physics.forward()`. La lecture précède tout changement d’index des contacts. Le scénario **GetUp · Départ connu** et sa continuation conservent leur propre intégrateur et omettent cette inspection.
2. Après rafraîchissement cinématique, appeler `rec.capture(physics, mode, recovery, getup, measurement)`. Le cinquième paramètre est la copie facultative du bilan 360°. Ce retour est l’image courante. Une nouvelle capture au même instant remplace la précédente. Les caches de vitesse du sous-arbre sont calculés par `mj_subtreeVel` sans intégration.
3. Lire `rec.frames`, `rec.markers` et `rec.truncated` pour afficher la fenêtre. `rec.at(t)` utilise une recherche binaire, retourne le premier ou le dernier échantillon hors fenêtre et renvoie `null` si la prise est vide. Avant de superposer deux prises, vérifier que les deux couvrent bien l’instant comparé.
4. `rec.csv()` produit un CSV UTF-8 avec marque d’ordre des octets, séparateur point-virgule et virgule décimale. Les champs `qpos_0` à `qpos_27` et `qvel_0` à `qvel_26` suivent l’ordre natif MuJoCo. La racine utilise trois coordonnées en mètres, un quaternion w, x, y, z, trois vitesses linéaires et trois vitesses angulaires. Les 21 pivots utilisent des radians et des radians par seconde. L’export ne contient pas la mémoire complète du contrôleur ni les 233 composantes d’un point de reprise.

## Vérification

Depuis la racine du dépôt, après installation des dépendances, lancer les [tests de l’observateur](../../tests/studio-recorder.test.mjs).

~~~sh
npm run build
node --test tests/studio-recorder.test.mjs
~~~

La comparaison avec la [référence initiale](../../tests/studio-physics.json) couvre les 12 800 états complets du cas R29 avec pas demandé. L’observateur y prélève une image tous les dix intervalles, en plus de la pose initiale. Un contrôle indépendant reconstruit les deux extrémités de chacune des 19 géométries depuis le repère de son corps et les paramètres locaux. Les tests exercent aussi la fenêtre glissante, les cas dégénérés du contour, la poussée et le passage de la chute passive au relevage SLOW.
