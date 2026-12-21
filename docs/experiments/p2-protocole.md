# P2 · Protocole du 21 décembre 2026

[Plan numérique figé](../evidence/p2/protocol.json) · [Critères de marche et d’arrêt](../mujoco/mesures.md#lire-une-marche-en-mode-360)

## Conditions communes

Point de départ de chaque essai indépendant, sur sol plat normal, modèle XML au repos, vitesse nulle, 1 600 intégrations sans effort. MuJoCo WASM 3.17.0, 800 Hz, 21 actionneurs, témoin Balance avec rattrapage V2, sans guidage CMU. L’expérience s’arrête quatre secondes après la coupure. Une chute ou un appui hors pied reste un échec même après un relevage. Vérifier à chaque intervalle la continuité d’intégration, la base libre, les limites moteur, le point d’application et l’effort reçu. Garder les échecs. Les répétitions identiques de vérification ne comptent jamais comme nouvelles entrées.

## Marches et morphologies

Pour l’indice i à partir de zéro, angle relatif en degrés premier + i × pas, force et orientation initiale cycliques dans l’ordre du plan. Durée en intervalles 3 200 + ((137 i + décalage) modulo 800). Appliquer au centre du torse la même poussée horizontale pendant toute la durée. Angles distincts des grilles historiques entières et demi-entières. Le compteur à 800 Hz donne marche, arrêt, pas, progression, pic de glissement chargé sur 0,5 s et saturation. Garder le critère absolu de tête au-dessus de 1,40 m, même pour le petit modèle.

1. Vérifier les 12 entrées de référence avec le témoin inchangé **avant tout ajustement V4**. Exiger les 12 marches et arrêts. Sinon, bloquer l’apprentissage.
2. Sur les mêmes 12 entrées comparer six variantes symétriques au témoin. Varier séparément l’échelle des segments hors pieds (±5 %), la masse totale (±10 %), la longueur des bras (+12 %) ou celle des jambes (+5 % avec tronc raccourci à taille constante). Garder semelles, axes, plages et couples moteurs. Indiquer dimensions compilées, compatibilité géométrique du profil et retrait conservateur des politiques propres au corps d’origine. Budget de 84 essais, témoin compris. Étude descriptive, sans extrapolation aux personnes.

## V4 · Apprendre une correction de posture

Hypothèse testée sur les poussées horizontales maintenues au torse de 35 à 45 N, modèle d’origine sur sol plat normal, V2 actif. En marche sous charge, rapprocher la cible de chaque articulation du bras de son angle mesuré. Le résidu vaut gain × (angle mesuré − cible). Borner chaque résidu à ±0,05 rad et sa croissance à 0,5 rad/s, garder une marge de 0,025 rad dans les limites. Retrait immédiat en dehors du domaine, au lâcher, en perte d’appui, en cas de donnée invalide ou de refus du solveur. Un refus redonne la main au témoin avant l’unique intégration. Aucune modification du ressort, de l’effort extérieur, des appuis ni des contraintes du solveur.

Comparer les cinq gains du plan sur les 12 entrées de développement (60 simulations, 0 inclus). Minimiser la moyenne par essai de la somme des carrés des six commandes normalisées des bras, pendant l’effort. Ce coût mesure l’effort de commande, pas l’énergie musculaire. À égalité préférer le plus petit gain. Exiger tous les succès du témoin et du candidat, une baisse du coût d’au moins 1 %, au plus +5 % sur la moyenne des pics de glissement et +10 % sur le pire pic, et au plus +1 point de pourcentage de temps à saturation sous effort. Sans candidat admissible garder zéro. Geler le gain puis appliquer exactement ces tests sur 24 paires distinctes de validation (48 simulations). Un échec conserve les résultats et interdit l’activation du candidat dans l’atelier. L’option reste désactivée au démarrage même en cas de réussite.

## V5 · Intentions sous la même traction

Chaque triplet du plan donne newtons, direction monde en degrés et durée en intervalles. Même état avant prise et même point matériel au centre de la main. Monter par demi-cosinus sur 320 intervalles puis maintenir jusqu’à la coupure. Compenser le ressort à partir de la vitesse mesurée et vérifier la force réellement appliquée à 10⁻⁹ N près sur chaque axe. Ne communiquer ni la coupure ni le calendrier au contrôleur. Développement sur deux tractions par main, au plus dix itérations sur ces seuls cas, puis gel et une validation sur quatre nouvelles tractions par main, six intentions (48 simulations). 

Toutes les intentions exigent l’arrêt commun. **Résister** exige zéro pas et au plus 5 cm d’excursion horizontale du centre de masse pendant l’effort. **Suivre** exige la marche continue du compteur. Un contraste réussi demande les deux réussites dans la paire. **Atteindre** demande 10 cm supplémentaires de portée de la main par rapport à son épaule sur l’axe de traction à la coupure. **S’accroupir** demande un abaissement du centre de masse d’au moins 4 cm à la coupure. **Récupérer** rend la priorité aux appuis et se juge sur l’arrêt. **Automatique** publie les choix observés et l’arrêt. Ces deux derniers scores ne suffisent pas à démontrer la nécessité d’un pas ni une intention humaine.

## Mesure mobile

Mesurer dans l’atelier, en vitesse 1×, l’intervalle entre images, le coût de la boucle entière (physique, mesures, capture, soumission du rendu et interface), la cadence, le rapport temps simulé / temps mural et le délai des entrées jusqu’à l’image qui les traite. Publier effectifs, p95 et p99 par rang supérieur. Distinguer une soumission de rendu d’un affichage physique. Contrôler le hors-ligne avec le scénario GetUp à entrée connue. Réserver les mentions de téléphone physique aux relevés explicitement effectués sur appareil. Une émulation tactile, même à haute densité de pixels, qualifie le fonctionnement et le format du relevé.
