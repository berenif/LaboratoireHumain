# Qualité du mouvement

## V1 · Observer un effort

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
| `behaviour.force` | Intégrale des normes demandées et livrées en N·s, intervalles manquants, inattendus ou avec une erreur vectorielle supérieure à 10⁻¹⁰ N. Le banc direct exige en outre l’égalité exacte à chaque intervalle. Une pince à ressort n’impose aucune force. |
| `falls`, `firstFallS`, `stableStop`, `quietAfterS` | Chutes et début du calme final après lâcher. Le calme exige une seconde continue, deux charges supérieures à 30 N, tête au-dessus de 1,40 m, inclinaison sous 0,2 rad et vitesse du centre de masse sous 0,03 m/s. La stabilité exclut aussi une chute ou un autre appui. Le verdict strict `measurement.stop` conserve ses contrôles de dérive, d’excursion et de dernier pas. |
| `quality.meanStepS`, `strides` | Temps moyen entre deux poses de pieds opposés. Une foulée relie deux poses du même pied. Les asymétries temporelle et spatiale divisent l’écart absolu des deux moyennes par leur demi-somme. |
| `doubleSupportS`, `meanDoubleSupportS` | Durée cumulée avec les deux pieds au-dessus de 30 N. La moyenne ne prend que les épisodes complets entre deux sorties du double appui, hors attente initiale et épisode final incomplet. |
| `torsoYawRangeRad`, `rmsJerkRadS3` | Étendue du lacet déroulé du tronc et racine de la moyenne des carrés de la dérivée troisième des angles. La seconde différence des vitesses articulaires à 800 Hz, sans filtrage, est sensible aux impacts. |
| `armLegCorrelation` | Corrélation de Pearson entre la somme des deux angles `shoulder2` et la différence droite moins gauche des angles `hip_y`. Les axes des épaules sont opposés dans ce modèle. Une valeur positive traduit une avance du bras opposé. Une variance nulle ne donne aucune corrélation. |

La qualité de marche porte sur la demande active avant la première chute. Pour observer une pose, le pied doit avoir déjà porté du poids, rester dégagé d’au moins 8 mm sous 1 N pendant 10 ms, puis reprendre plus de 30 N pendant 10 ms. La pose est datée au début de la recharge. Cette mesure inclut de petits pas de correction. Le compteur historique conserve ses exigences de durée et de distance.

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

Aucun enregistrement humain n’est livré. Sans référence humaine compatible, `humanAvailable` vaut `false`. La provenance, la licence et la correspondance anatomique de données externes restent à vérifier. Ni la régularité des foulées ni la fluidité simulée n’établissent une ressemblance humaine.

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
