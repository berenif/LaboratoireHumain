# Lire une prise dans l’atelier

La relecture montre les poses observées à l’écran. Le curseur choisit la dernière image enregistrée à l’instant demandé ou avant celui-ci. Il ne fait jamais avancer MuJoCo, ne réinstalle aucun état et n’interpole pas les articulations. Revenir au direct retrouve l’état courant de la simulation.

Une prise contient au plus **2 400 images**. L’historique retient des images espacées d’au moins 10 ms de simulation, plus l’image courante. À 60 images par seconde et à vitesse normale, cela représente environ 40 secondes. Une fois la mémoire pleine, les images et les repères les plus anciens sortent de la fenêtre. Exporter le CSV avant une longue continuation pour conserver le début de l’essai.

Les repères temporels signalent la première **image observée** après un changement. Une séparation exige une garde positive et une charge inférieure à 1 N sur le même pied. « Charge » signale le passage à 3 N ou plus. Les transitions entre deux images peuvent échapper à la prise. Pour mesurer la durée d’un vol, certifier une réception ou étudier une saturation brève, utiliser les [journaux par intervalle](mesures.md) et les [lecteurs de référence](../reproduction.md).

## Suivre une chute en mode 360°

Dans le CSV de l’atelier, le mode `omni` désigne **Équilibre 360° · GetUp**. Repérer le premier passage de `chute_signalee` à 1, puis lire `phase`, `gauche_N` et `droite_N` jusqu’à la fin. Le signal peut revenir à 0 après le relevage. La dernière ligne seule peut donc masquer une chute. Pour une marche longue, vérifier que le début de l’effort figure encore dans la fenêtre enregistrée.

Le [banc à 800 Hz](mesures.md#lire-une-marche-en-mode-360) compte séparément le pas, la marche continue et l’arrêt. Ses champs `walking.continuous` et `stop.ok` figurent dans les résultats JSON du banc. Le CSV de l’atelier conserve les images observées.

## Export du Duel

Le [lien de relecture](duel.md#retrouver-la-même-manche) enregistre la main, la distance et l’instant du lâcher pour reconstruire une manche. Les exports CSV conservent les valeurs mesurées pendant cette exécution.

Le [Duel](atelier.md#duel-déquilibre) conserve une ligne par intervalle de 1,25 ms pour les deux mannequins. Les colonnes `R29_` et `R30_` partagent le même index. La relecture 3D conserve une pose tous les huit intervalles, ainsi que les poses au lâcher et à la fin.

1. Repérer l’unique ligne où `dernier_intervalle_tire` vaut 1. Comparer `R29_traction_N` et `R30_traction_N` sur cette ligne. La suivante est la première sans ressort.
2. Pour retrouver le même instant dans **Mesures**, soustraire les deux secondes de préparation à `fin_s`. Un lâcher à 4,20 s dans le fichier apparaît à 2,20 s sur la courbe. Le graphique convertit les radians en degrés et les m/s en cm/s.
3. Pour lire l’avance pendant le vol, filtrer `R30_pied_en_vol` sur 10 (gauche) ou 7 (droit). Après la pose, `R30_avance_mm` conserve sa dernière valeur et le code du pied revient à 0. Le même principe vaut pour R29.

**Exemple à 33 cm, main gauche.** Pour un lâcher exactement à 2,20 s de traction, la ligne `intervalle = 3359` donne 38,14 N pour R29 et 32,51 N pour R30. L’avance de R30 vaut alors 32,51 mm. Elle atteint 32,64 mm juste avant la pose. La visée se juge au lâcher. Un clic à un autre instant donne d’autres valeurs.

Dans **Mesures**, **Tester le maintien** donne accès à un deuxième export. Il conserve les colonnes d’origine et ajoute les préfixes `maintien_effort_R29_` et `maintien_effort_R30_`. Comparer les composantes de traction d’un témoin à celles de sa source à chaque intervalle. Le [guide du Duel](duel.md#exporter) précise les colonnes et les unités.

Le CSV du Duel utilise le point-virgule et la virgule décimale. Les [synthèses du banc R30](mesures.md#lire-les-lâchers-r30) ont une ligne par simulation et des conventions différentes. Les sections suivantes décrivent l’enregistreur de l’atelier.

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
2. Après rafraîchissement cinématique, appeler `rec.capture(physics, mode, recovery, getup)`. Ce retour est l’image courante. Une nouvelle capture au même instant remplace la précédente. Les caches de vitesse du sous-arbre sont calculés par `mj_subtreeVel` sans intégration.
3. Lire `rec.frames`, `rec.markers` et `rec.truncated` pour afficher la fenêtre. `rec.at(t)` utilise une recherche binaire, retourne le premier ou le dernier échantillon hors fenêtre et renvoie `null` si la prise est vide. Avant de superposer deux prises, vérifier que les deux couvrent bien l’instant comparé.
4. `rec.csv()` produit un CSV UTF-8 avec marque d’ordre des octets, séparateur point-virgule et virgule décimale. Les champs `qpos_0` à `qpos_27` et `qvel_0` à `qvel_26` suivent l’ordre natif MuJoCo. La racine utilise trois coordonnées en mètres, un quaternion w, x, y, z, trois vitesses linéaires et trois vitesses angulaires. Les 21 pivots utilisent des radians et des radians par seconde. L’export ne contient pas la mémoire complète du contrôleur ni les 233 composantes d’un point de reprise.

## Vérification

Depuis la racine du dépôt, après installation des dépendances, lancer les [tests de l’observateur](../../tests/studio-recorder.test.mjs).

~~~sh
npm run build
node --test tests/studio-recorder.test.mjs
~~~

La comparaison avec la [référence initiale](../../tests/studio-physics.json) couvre les 12 800 états complets du cas R29 avec pas demandé. L’observateur y prélève une image tous les dix intervalles, en plus de la pose initiale. Un contrôle indépendant reconstruit les deux extrémités de chacune des 19 géométries depuis le repère de son corps et les paramètres locaux. Les tests exercent aussi la fenêtre glissante, les cas dégénérés du contour, la poussée et le passage de la chute passive au relevage SLOW.
