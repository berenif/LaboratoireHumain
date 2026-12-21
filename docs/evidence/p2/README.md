# Adaptabilité P2

[Protocole avant réglage](../../experiments/p2-protocole.md) · [Plan numérique](protocol.json) · [Atelier](../../mujoco/atelier.md#adaptabilité-p2) · [Mesure mobile](mobile.md) · [Reproduction](../../reproduction.md#refaire-les-expériences-p2)

**La morphologie change le résultat à effort égal.** La même poussée à 45 N fait tomber quatre des six variantes et laisse le témoin debout. Sur le corps de référence, une petite correction apprise réduit le coût des bras de 3,01 % sur les marches de validation. À force égale sur la main, résister donne zéro pas et suivre en donne huit à dix.

Le protocole initial couvre 264 simulations. Un [complément exploratoire](#tractions-sur-les-autres-corps) ajoute 144 tractions à réglage inchangé. Les sept corps sont des variations d’un modèle mécanique. Les valeurs ne permettent aucune conclusion clinique ni recommandation pour une personne.

## Méthode

La révision de référence est [a646e68](https://github.com/berenif/LaboratoireHumain/commit/a646e68ad58cc2ffde8689108d4654a4f89ba631). Le [banc](../../../scripts/p2/trial.mjs) part du MJCF distribué. Chaque essai commence avec un monde neuf, deux secondes sans effort, puis la sollicitation et quatre secondes après le lâcher. À la prise, les deux pieds portent plus de 30 N chacun. Balance avec rattrapage V2 sert de témoin sur sol plat normal. Le guidage CMU et le relevage automatique sont absents du banc. Les 12 [marches du témoin](reference.json) réussissent avant l’apprentissage.

À chaque intégration, le banc contrôle le temps, la continuité de la pose par `mj_integratePos`, la vitesse avant et après la commande, les 21 commandes normalisées, les six degrés libres sans actionneur et les torseurs effectivement appliqués. La mesure indépendante [BalanceMeter](../../../web/mujoco/balance-meter.js) évalue la marche et l’arrêt à 800 Hz. Le [lecteur](../../../scripts/p2/verify.mjs) recalcule leurs critères à partir des mesures sans arrondi.

Les journaux contiennent trois empreintes SHA-256 par simulation. `start` couvre positions et vitesses avant l’effort, `forceHash` couvre tous les torseurs extérieurs, `trace` couvre les positions, vitesses et commandes à chaque intervalle depuis le début de l’effort, jusqu’au bilan compris. La répétition complète sous Linux x64 et Node 24.22.3 retrouve les résultats et les empreintes des 264 simulations. Le [manifeste](manifest.json) identifie les fichiers relus, les sources du banc, le moteur et la commande. Les répétitions ne grossissent aucun effectif.

## Effet de la morphologie

Une série de 12 sollicitations identiques par corps donne 84 essais, témoin inclus. Les [variantes](bodies.json) utilisent les mêmes limites, directions, couples moteurs et semelles. Le [générateur](../../../web/mujoco/morphology.js) modifie le XML avant compilation. MuJoCo recalcule les positions, masses et inerties des segments, puis normalise la masse totale. La garde initiale de 214,47 mm est conservée. La taille est la distance verticale entre les extrémités des géométries compilées dans la pose de départ. Le [test de géométrie](../../../tests/p2-controller.test.mjs) la compare à la valeur affichée.

| Corps | Taille (cm) | Masse (kg) | Marche | Arrêt | Les deux | Chutes | Pic moyen (mm) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Référence | 156,55 | 40,84 | 12 | 12 | 12 | 0 | 17,59 |
| Segments hors pieds −5 % | 149,26 | 40,84 | 10 | 9 | 9 | 2 | 33,25 |
| Segments hors pieds +5 % | 163,84 | 40,84 | 11 | 11 | 11 | 1 | 21,32 |
| Masse −10 % | 156,55 | 36,76 | 10 | 11 | 10 | 1 | 18,61 |
| Masse +10 % | 156,55 | 44,93 | 12 | 12 | 12 | 0 | 17,91 |
| Bras +12 % | 156,55 | 40,84 | 12 | 12 | 12 | 0 | 15,79 |
| Jambes +5 %, tronc raccourci | 156,55 | 40,84 | 11 | 10 | 10 | 1 | 27,87 |

**76 marches avec arrêt sur 84.** Le pic mesure le plus grand glissement chargé sur 0,5 s. Sa moyenne inclut les échecs. Les angles ci-dessous sont relatifs à l’orientation du départ.

- À 66,3125° et 45 N, chute pour les deux tailles, le corps allégé et les jambes allongées. À 246,3125° et 45 N, le petit modèle chute aussi.
- À 336,3125° et 45 N, le petit modèle et les jambes allongées marchent mais dépassent les 50 mm de dérive sous charge, avec 57,87 et 65,59 mm.
- À 96,3125° et 35 N, le corps allégé s’arrête mais perd l’alternance des pieds.

La [vérification géométrique du profil](../../../web/mujoco/gait-profile.js) accepte le témoin et les deux changements de masse. Elle rejette les quatre changements de longueur. La masse échappe à ce test géométrique. Par précaution, les **six** variantes utilisent Balance avec V2, sans guidage, sans correction V4 et sans les poids de relevage appris sur le corps d’origine. Un retour à la référence restaure le choix des options. Le seuil d’arrêt garde la tête au-dessus de 1,40 m sur tous les corps. Les 12 cas par variante ne suffisent pas à recommander une morphologie.

## V4 · Apprentissage sous contraintes

Sur le corps de référence, la [correction](../../../web/mujoco/arm-correction.js) rapproche les cibles des six articulations des bras de leurs angles mesurés. Un seul coefficient est appris par recherche discrète hors ligne. La consigne supplémentaire est limitée à 0,05 rad par articulation avec une croissance de 0,5 rad/s et une marge de 0,025 rad avant les butées. Le solveur conserve ses contraintes. En cas de refus, la commande initiale est recalculée avant l’unique intégration. Au lâcher, en perte d’appui ou hors domaine, la correction se retire immédiatement.

L’[apprentissage](../../../scripts/p2/learn.mjs) compare cinq gains sur 12 marches de [développement](training.json), soit 60 simulations. Pour chaque gain, le coût d’une marche est la moyenne pendant la poussée de la somme des carrés des six commandes normalisées des bras. Chaque marche a le même poids. Le [gain retenu](model.json) vaut **0,25**, pour un coût de 0,264309 contre 0,272881 à gain nul. Ce coût décrit l’effort de commande. Il ne mesure ni la dépense métabolique ni la ressemblance à une marche humaine.

Le réglage figé est appliqué à 24 autres entrées, soit 48 simulations de [validation](validation.json). Les efforts reçus et les états de départ sont identiques dans chaque paire.

| Indicateur avant arrondi | Témoin | V4 | Limite prévue pour V4 |
|---|---:|---:|---|
| Marches avec arrêt | 24/24 | 24/24 | Toutes |
| Coût moyen | 0,275426 | 0,267145 | Baisse ≥ 1 % |
| Intervalles avec saturation d’au moins un moteur | 40,226 % | 40,027 % | Hausse ≤ 1 point |
| Moyenne des pics (mm) | 15,275 | 15,241 | Hausse ≤ 5 % |
| Pire pic (mm) | 25,673 | 25,595 | Hausse ≤ 10 % |

Le coût baisse dans les 24 paires, de 1,62 à 7,25 % par paire. Le pic de glissement augmente dans **8 paires** avec une hausse maximale de 0,2141 mm. Les bornes de correction sont respectées sur les 84 955 intervalles actifs, sans refus de la correction. L’option reste désactivée par défaut. Elle porte uniquement sur la marche sous poussée horizontale maintenue au torse de 35 à 45 N, hors disque et traction. Les [tests du repli](../../../tests/p2-controller.test.mjs) provoquent aussi un refus artificiel. L’atelier n’ajuste jamais le gain sur les gestes de l’utilisateur.

## V5 · Intentions de la main

Le [choix d’intention](../../../web/mujoco/hand-intent.js) distingue cinq préférences et un mode automatique. L’état d’équilibre reste prioritaire. L’[essai de traction](../../../web/mujoco/hand-trial.js) déplace la cible du ressort à partir de la vitesse mesurée au centre matériel de la main. Le contrôleur ignore le calendrier. Les consignes de posture ou de vitesse changent, l’effort est contrôlé à chaque intervalle. L’écart maximal sur les forces de validation est inférieur à 8 × 10⁻¹⁵ N pour une tolérance de 10⁻⁹ N. L’arithmétique du ressort permet de petites différences entre les empreintes de force.

Les 24 essais de [développement](hands-development.json) couvrent 8 et 12 N vers l’avant. Les 48 essais de [validation](hands-validation.json) couvrent 7, 9, 11 et 13 N, de −6 à +6°, entre 2,8 et 3,2 secondes, sur les deux mains. Chaque série comporte six réponses par traction. Toutes exigent l’[arrêt strict](../../mujoco/mesures.md#lire-une-marche-en-mode-360).

| Intention | Critère supplémentaire | Observation sur les huit tractions de validation |
|---|---|---|
| Résister | Zéro pas, excursion horizontale ≤ 5 cm | Zéro pas, 1,15 à 2,01 cm |
| Suivre | Marche continue | 8 à 10 pas, 42,7 à 95,2 cm d’avance |
| Atteindre | Portée supplémentaire relative à l’épaule ≥ 10 cm au lâcher | 20,29 à 20,46 cm |
| S’accroupir | Abaissement du centre de masse ≥ 4 cm au lâcher | 6,74 à 6,75 cm |
| Reprendre appui | Arrêt seul | Zéro pas, les deux pieds restent disponibles |
| Choix automatique | Arrêt seul, publier les choix | Résister puis atteindre puis suivre, 7 à 9 pas |

**48 objectifs atteints sur 48.** Dans les huit paires résister et suivre, les réponses diffèrent sous la même traction et finissent toutes deux en équilibre. Ces résultats ne démontrent ni la nécessité d’un pas ni une intention humaine. Le sélecteur automatique applique des règles causales avec 100 ms de confirmation, sauf danger. Les tractions fortes, verticales, sur relief et les gestes libres ne sont pas couverts par cette validation. Les six corps modifiés restent exploratoires pour V5.

## Tractions sur les autres corps

**Les six variantes s’arrêtent dans les 144 essais, mais atteignent 138 objectifs.** Le [protocole complémentaire](../../experiments/p2-transfert.md) reprend les deux forces de l’atelier sur les deux mains, avec les six réponses. Les [résultats supplémentaires](transfer.json) conservent les mêmes contraintes mécaniques et les mêmes critères. Les 24 tractions de développement sur la référence sont réutilisées pour comparaison. La validation de V5 reste limitée aux 48 tractions réservées sur le corps de référence.

Les quatre colonnes de distances sont des moyennes sur quatre gestes par intention, échecs compris. L’excursion et l’avance portent sur le centre de masse. La portée est relative à l’épaule. La descente est mesurée par rapport à la hauteur juste avant la prise.

| Corps | Objectifs sur 24 | Résister · excursion (cm) | Suivre · avance (m) | Atteindre · gain (cm) | S’accroupir · descente (cm) |
|---|---:|---:|---:|---:|---:|
| Référence · développement | 24 | 1,579 | 0,674 | 20,371 | 6,746 |
| Petite taille | 20 | 1,482 | 0,723 | 20,314 | 3,654 |
| Grande taille | 22 | 1,606 | 0,193 | 20,431 | 7,376 |
| Masse −10 % | 24 | 1,717 | 0,672 | 20,366 | 6,754 |
| Masse +10 % | 24 | 1,467 | 0,674 | 20,376 | 6,737 |
| Bras +12 % | 24 | 1,608 | 0,664 | 20,583 | 6,877 |
| Jambes +5 % | 24 | 1,570 | 0,680 | 20,372 | 5,786 |

- **Petite taille.** Les quatre flexions font descendre le centre de masse d’environ 3,65 cm. Elles manquent le seuil de 4 cm. V5 emploie la même cible verticale absolue pour tous les corps.
- **Grande taille.** Sous 8 N, le mannequin fait neuf pas de chaque côté testé, mais avance de 11,44 cm à droite et de 11,55 cm à gauche. Le minimum est de 20 cm. À 12 N, l’avance dépasse 27 cm sur les deux mains.

Les poses et vitesses à la prise retrouvent celles du témoin de marche de même morphologie orienté à 0°. Aucun essai ne présente de chute, d’appui hors pied ou d’indisponibilité du solveur. Sur une composante de la force reçue, l’écart maximal est inférieur à 1,6 × 10⁻¹⁴ N. Les échecs restent visibles dans le [rapport autonome](../../reproduction.md#refaire-les-expériences-p2) sous **Intentions V5 → Atelier · sept corps**. La commande et les seuils sont restés figés.

Les deux exécutions du complément sous Linux x64, avec Node 24.22.3 puis 22.13.0, donnent un fichier `transfer.json` identique octet par octet. La relecture dans Chromium retrouve aussi les deux types d’objectif manqué à 8 N sur la main gauche et les quatre chutes sous la poussée à 66,3125°.
