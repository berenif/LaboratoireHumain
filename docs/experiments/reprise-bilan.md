> **Provenance.** La [fusion du 12 décembre](https://github.com/berenif/LaboratoireHumain/commit/573a57c1ea5b75e58bc0afb7752f6f879ec23352) a intégré R26 à main. Ce rapport conserve son contexte antérieur. Les preuves sont externes. Consulter le [registre](../evidence/README.md), les [mesures](../mujoco/mesures.md) et les [commandes actualisées](../reproduction.md).

# Premier pas sous traction de la main

**Laboratoire Humain · R26 · 12 décembre 2026**
Branche locale `exp/reprise-p0-p2` · MuJoCo 3.17.0 WASM · Node 24.22.3 · 800 Hz

Le mannequin avance le pied du côté de la main tirée et retrouve un double appui calme après lâcher. Le résultat porte sur un pas vers l'avant à partir du reset debout, sur le sol horizontal fourni. Sept essais complets sur huit satisfont leurs critères. La chute sous forte traction est visible dans les mesures mais échoue au contrôle numérique à l'impact. La série complète reste donc **non qualifiée**.

## Essayer

Au départ en pause, cliquer sur **Essai de traction · 25 cm**. Après dix secondes de station, la cible du ressort de la main gauche avance de 25 cm en 0,5 s. Le ressort est relâché après 3,8 s de saisie. Arrêt en pause à 16 s. **Recommencer** réarme l'essai. Aucune pose intermédiaire n'est lue sur disque.

Pour tirer soi-même, choisir **Rattrapage · expérimental**, cocher **Diagnostic** et démarrer. Après stabilisation, saisir une main cerclée. Dans la vue initiale, tirer horizontalement vers la droite en environ 0,5 s jusqu'à 25 cm affichés, maintenir la cible pendant la pose puis lâcher. Le plan de saisie suit la caméra après rotation. La saisie se fait au centre de la sphère de la main dans ce mode. Le pointeur n'est pas asservi à une trajectoire de réussite. La perte du focus ou la pause coupent la saisie.

## Mesures finales

Tous les essais F sont de nouvelles intégrations à partir du reset. La cible suit une rampe quintique en X monde. La colonne en cm décrit la cible, la force réellement appliquée varie avec la réponse du bras. Les maxima de tronc concernent la période après la première seconde et la dérive horizontale du pied porteur est mesurée depuis la saisie. Le calme final exige simultanément deux pieds à plus de 30 N, une inclinaison sous 0,2 rad et une vitesse du centre de masse sous 30 mm/s. Pour F01, la fenêtre finale de 2,2 s est identique à celle du lâcher des essais standards.

| Essai | Cible et main | Pic de force | Tronc max. | Dérive | Calme final | Verdict |
|---|---|---:|---:|---:|---:|---|
| F01 | Station | 0 N | 5,45° | <0,001 mm | 2,20 s | Réussi |
| F02 | 5 cm G | 4,17 N | 5,48° | 1,29 mm | 2,20 s | Réussi sans pas |
| F03 | 15 cm G | 12,94 N | 5,60° | 0,85 mm | 2,20 s | Transfert réussi |
| F04 | 25 cm G | 26,17 N | 10,18° | 3,41 mm | 2,189 s | Pas gauche réussi |
| F05 | 25 cm D | 26,17 N | 10,18° | 3,41 mm | 2,189 s | Pas droit réussi |
| F06 | 180 cm G | 143,68 N | 110,10° | 355,75 mm | 0 s | Chute observée, contrôle numérique échoué |
| F07 | 25 cm G, lâcher à 1,6 s | 22,46 N | 9,12° | 2,49 mm | 2,813 s | Pas annulé avant flexion |
| F08 | 25 cm G, lâcher à 2,2 s | 25,44 N | 10,15° | 1,56 mm | 2,164 s | Pose terminée après lâcher en vol |

### Comparaison au même déplacement de cible

La référence R0-main reprend Équilibre avec la cinématique synchronisée et la saisie au centre de la main. R0-tight utilise une convergence plus stricte des contraintes. Les deux tombent. Les contrôleurs ayant des dates de déclenchement distinctes, la fenêtre fixe [0,30 s, 0,80 s] après saisie donne une comparaison indépendante du déclencheur.

| Mesure | R0-main | R0-tight | F04 |
|---|---:|---:|---:|
| Progression latérale monde en fenêtre fixe | −0,676 mm | −0,676 mm | +30,73 mm |
| Progression relative en fenêtre fixe | −0,229 mm | −0,229 mm | +30,86 mm |
| Progression monde en 400 pas après détection | −0,782 mm | −0,782 mm | +25,53 mm |
| Progression relative après détection | −0,279 mm | −0,279 mm | +25,69 mm |
| Charge porteuse moyenne avant et en fin de fenêtre de détection | 197,9 → 192,3 N | 197,9 → 192,3 N | 203,6 → 233,6 N |
| Erreur rétrograde de masse maximale | 9,58 × 10⁻⁶ | 8,14 × 10⁻¹⁶ | 3,06 × 10⁻¹⁵ |
| Inclinaison maximale sur la période évaluée | 93,30° | 93,30° | 10,18° |

Le signe positif désigne le porteur. L'axe du repère relatif est fixé au cap horizontal du pied à la détection et son origine suit le pied. F03 atteint +25,45 mm en monde et +25,66 mm en relatif, avec 203,4 → 230,1 N sur le pied droit. Sur F04 le porteur se décharge initialement jusqu'à 116,1 N. La vitesse latérale vers lui atteint 112,81 mm/s, puis redescend à 110,98 mm/s à 0,5 s, soit 110,63 mm/s en relatif à cette date. Le freinage a commencé, la translation n'est pas terminée. Le tronc revient de 5,46° à 3,50° et sa vitesse angulaire vaut 0,1773 rad/s. La vitesse totale finale vaut 0,0199 mm/s.

### Du transfert au contact

Sur F04 et F05, la détection se produit 251,25 ms après la saisie. Le porteur dépasse 100 N pendant que l'autre pied reste sous 15 N durant 75 ms avant flexion. Le vol continu commence à 1,70625 s de saisie et dure 948,75 ms. La sole entière dépasse 8 mm avec moins de 1 N pendant 751,25 ms. La garde maximale atteint 24,04 mm. L'avance nette de 63,40 mm est mesurée uniquement entre les échantillons de ce vol. Le pas est lent et prudent. La réception dépasse 30 N pendant 50 ms, puis la charge repasse momentanément à 23,94 N avant la stabilisation. La saturation continue maximale vaut 40 ms. Le couple maximal observé après établissement est de 50,58 N·m et la marge articulaire minimale de 1,39°. Le porteur n'est jamais perdu.

F07 annule la flexion mais le pied libre s'allège jusqu'à une séparation de 0,615 mm. F08 présente un nouveau déchargement après réception, avec une séparation maximale de 0,108 mm sur cet épisode. Le critère de calme final passe dans les deux cas. Ces faibles rebonds et la durée du vol limitent le naturel du geste. L'essai ne valide ni une marche répétée, ni toutes les directions, ni toutes les morphologies. Une analyse du mouvement humain mesuré reste à faire.

## P0 et provenance

La révision distante vérifiée est `6746d862d44f3379a041f855c8debf16bce18db2`. Le correctif contrôlé par SHA-256 et `git apply --check --index` a permis de retrouver exactement `3cfbd673976e5dcc4d566e846cef44e351a8c673`. Aucun changement sur main ni publication. Les [recherches d'archives](reprise-archives.md) laissent trois preuves manquantes et une liste de sources inaccessible. La prédiction d'octobre s'était arrêtée à 90/400 et indiquait −13,217 mm. Elle portait sur l'avant-bras, un autre état et une commande constante. Ce chiffre est conservé séparément. Aucun redémarrage de l'optimiseur historique.

L'[audit numérique](reprise-numeric.md) borne localement l'erreur de vitesse de l'équation amortie sur les données binaires fournies. La convergence du solveur de contact est resserrée de 10⁻⁸ à 10⁻¹⁴ seulement dans le mode Rattrapage et dans R0-tight. Les seuils de contrôle sont inchangés. Sur F01 à F05, F07 et F08, 89 600 intervalles sur 89 600 passent. Sur F06, un des 12 800 échoue. Le contact non plantaire survient à 628,75 ms de saisie. La chute est détectée à 680 ms. Après perte d'appui, la commande est passive. Le coude gauche sort de 6,91° de sa limite souple au pire. Aucun écrêtage de l'état n'est effectué.

Pour l'intervalle 8504 de F06, le résidu local a été revérifié avec les forces de contraintes enregistrées et la matrice recalculée sur copie sans intégration. Le calcul rationnel exact donne un rapport erreur/seuil de **1,1253166804** sur la composante de vitesse généralisée 8, numérotation depuis zéro, contre une majoration de 1,1253166808. L'erreur maximale sur le vecteur est de 4,69 × 10⁻¹⁴. Cette sortie échoue au seuil de 128 ε. Le résultat ne permet pas de conclure à un défaut général du moteur. Les contacts d'impact extrêmes méritent une étude de convergence distincte.

## Architecture et cycles

Le [comparatif scientifique](reprise-recherche.md) et le [protocole](reprise-protocol.md) accompagnent le code. Une boucle unique estime la composante divergente du centre de masse, choisit le porteur opposé à la main pour une traction avant et calcule une cible de pose selon cette composante, la vitesse et la traction. Le pied suit une consigne d'accélération à retour d'état, sous surveillance de la charge et de la hauteur mesurées. Les déplacements de cible sont lissés, aucune trajectoire d'état n'est imposée. L'approximation pendulaire est utilisée pour la détection et la portée. Le calcul en ligne n'intègre aucune prédiction.

Le contrôleur résout des moindres carrés amortis à 27 inconnues. Il combine maintien du tronc, posture, retour du centre de masse et jacobiens des pieds avec termes convectifs. Les équations de la base flottante fournissent une répartition souhaitée des réactions et du moment de lacet. Les appels à `mj_applyFT` internes au contrôleur écrivent uniquement dans un tampon de projection des efforts. Seules les 21 commandes bornées sont transmises. Les contraintes de contact et le frottement sont résolus par MuJoCo. La répartition demandée est approchée, sans garantie de faisabilité. La masse, les articulations, les collisions et les coefficients de friction du modèle sont préservés.

| Cycle | Observation et décision |
|---|---|
| R0 | La tolérance de contact initiale ne qualifie pas tous les bilans de masse. R0-tight passe sans changer la chute de référence. |
| R1 | Les premières demandes de freinage sagittal saturent les chevilles. La posture plus reculée et la compliance du bras stabilisent le transfert. R1-Q1 valide la fenêtre de 400 pas. |
| R2 et V | Un premier pas enfreint les limites de hanche et de genou. Le freinage articulaire et le retour anticipé vers le centre permettent V04 et V05. La reprise en vol exige de recalculer la dynamique dérivée avant la première commande. |
| R3 et Q | Deux lâchers anticipés provoquent des chutes. La participation de l'épaule et la réduction du déplacement latéral les évitent. Q04 et Q05 restent refusés car le pied décolle deux intervalles avant la flexion. |
| R4 et F | Une demande résiduelle de 6 N durant le comptage de décharge, réduite en 35 ms à l'entrée de la flexion, évite ce départ anticipé. Les forces réelles restent libres. Les résultats F font foi. |

## Navigateur et reprise

Chromium headless 143.0.7499.4 en 1 440 × 960 sur cette machine, diagnostic et enregistrement activés. Essai calibré à 59,79 images/s, 3,40 ms de physique et commande par image en moyenne des fenêtres, 796,41 commandes/s murales et 0,9955 s simulée par seconde. La cadence en temps simulé reste 800 Hz. L'essai par pointeur Playwright sur la main gauche atteint 59,75 images/s, 3,07 ms/image, 796,10 commandes/s et 0,9951×. Les positions et vitesses finales de l'essai calibré sont identiques à F04. Ces mesures n'établissent aucune garantie pour un autre appareil. Quatre formats de fenêtre passent le contrôle de disposition. Aucun téléphone physique testé.

Les preuves figurent dans `../preuves` depuis la racine du dépôt. Chaque répertoire conserve la configuration, les empreintes des sources, les compteurs, le contrôleur, les checkpoints et les traces. Les essais courts de diagnostic sont sous-échantillonnés à 100 Hz sur disque et exclus de la qualification. Les traces finales F contiennent les 800 échantillons/s. Les données de pose et les contacts correspondent au début de l'intervalle, la marge `nextROM` à sa fin. Les checkpoints encodent les 233 valeurs de l'état d'intégration en binaire64, la mémoire du contrôleur et l'historique de saisie nécessaire. Une reprise ne produit qu'un suffixe, jamais un verdict autonome. La reprise F04 à 12 s reproduit les quatre blocs compressés suivants octet par octet.

### Vérifications

Dans la racine du dépôt, après installation des dépendances, utiliser des chemins de sortie neufs. La branche inclut le repli en copie exclusive vérifiée quand Windows interdit les liens physiques.

```sh
npm ci
npm run test:portable
npm start
# Dans un autre terminal, Chromium installé et CHROMIUM_PATH défini si nécessaire
npm test
npm run test:recovery
node scripts/reprise-run.mjs ../nouvel-essai recovery .25 L 10 6
node scripts/reprise-verdict.mjs ../nouvel-essai
node scripts/reprise-run.mjs ../nouvelle-reprise recovery .25 L 10 6 ../preuves/F04/checkpoint-9600.json.gz
node scripts/reprise-run.mjs ../nouveau-lacher recovery .25 L 10 6 - 2.2
node scripts/reprise-impact.mjs ../preuves/F06 > ../impact.json
python scripts/reprise-exact.py ../impact.json
node scripts/reprise-acceptance.mjs ../preuves
node scripts/verify-pull-horizon-contract.mjs
```

Le contrôle portable réussit avec 18 groupes algébriques et 16 tests Node, tout comme les sept tests de rappel Python et les essais Chromium. La contre-vérification de la série F sort volontairement en échec tant que F06 ne passe pas. Le contrôle historique strict échoue séparément, faute d'archives originales. `npm test` cible le MVP initial. Aucun nouveau cycle GetUp complet n'est revendiqué.

Le registre `../preuves/compteurs.json` recense **566 027 nouvelles intégrations** dont 521 520 pour les trajectoires et reprises hors navigateur, 1 840 pour la mise au point de l'audit et 42 667 dans les navigateurs. Zéro sous-pas prédictif et zéro appel SLSQP. Le compteur historique MuJoCo d'au moins 229 565 pas conserve sa part inconnue. Les 90 prévisions antérieures et les 45 735 pas Rapier restent séparés.
