# État du projet au 26 décembre 2026

[Acquis](#domaines-bien-implémentés) · [Limites](#limites-et-travaux-en-cours) · [À démarrer](#chantiers-à-démarrer) · [Contrôles de cette révision](#contrôles-de-cette-révision) · [Reproduction](reproduction.md) · [Liste des tâches](../TODO.md)

**L’atelier MuJoCo permet de provoquer, mesurer et rejouer un déséquilibre.** La [validation P1](evidence/p1/README.md) étend les mesures aux reliefs, à la symétrie des pas et aux reprises après chute. Le guidage améliore les huit mesures de marche du protocole CMU. Les contacts entre segments augmentent sur les 27 tractions. La course manque encore de sujets comparables.

À l’ouverture de [l’atelier](mujoco/atelier.md), le **Petit compagnon** de 1,22 m salue le visiteur et la simulation continue en **Équilibre 360° · GetUp**. **R** ou le lien [#pause=1](https://berenif.github.io/LaboratoireHumain/#pause=1) permet de partir en pause à t = 0. Le disque assisté et le rattrapage adaptatif sont actifs. Pour retrouver le guidage humain en jeu libre, sélectionnez **Référence CMU** sur sol plat normal. Les [comparaisons A/B](mujoco/coordination.md) utilisent toujours ce corps de 1,57 m.

Les résultats ci-dessous restent attachés à leur modèle et à leur protocole. Les campagnes sur le corps de référence et les sept morphologies P2 ne qualifient pas le [petit compagnon](../web/mujoco/README.md#équilibre-et-marche).

## Domaines bien implémentés

Chaque constat vaut pour le modèle, les entrées et les critères indiqués dans la dernière colonne.

| Domaine | Fonction disponible | Vérification et portée |
|---|---|---|
| Simulation et manipulation | 16 corps, 21 moteurs, gravité et contacts MuJoCo WASM 3.17.0. Prise, poussée, pause, caméra, réinitialisation et relecture. | [Architecture](mujoco/architecture.md) et [parcours Chromium](../scripts/verify-mujoco-mvp.mjs). Les mesures utilisent les corps physiques dans les deux vues. |
| Petit compagnon | Manipulation, marche, freinage et relevage sur le modèle de 1,22 m. Les deux pièces partagent le pelage et les réglages de décor. | [Essais physiques](../tests/compact.test.mjs), [rendu et perte de contexte WebGL](../scripts/verify-companion.mjs). Le décor ne modifie aucun contact. |
| [Présence](mujoco/presence.md) | 36 activités, cinq défis à deux et des souvenirs enregistrés dans le navigateur. | [Catalogue et gestes](../tests/presence-activities.test.mjs), [mémoire locale](../tests/presence-relationship.test.mjs) et [parcours en navigateur](../scripts/verify-presence-activities.mjs). |
| Marche et freinage | Pas alternés, réception et arrêt sous poussée au torse. Traction libre de la main ou du torse jusqu’à la course. | [2 160 marches et arrêts stricts](#réception-et-arrêt) dans chacune des deux versions de la campagne à force imposée sur sol plat. La [course sous traction](mujoco/mesures.md#course-sous-traction-libre) possède ses propres tests. |
| Disque et observation | Force demandée et reçue, répétition avec ou sans assistance, observation à 800 Hz, glissement et reprise de charge. | [280 gestes assistés réussis](#pousser-le-torse-avec-le-disque) avec des interruptions possibles. [2 292 comparaisons](evidence/mouvement/README.md#contrôles-complémentaires) retrouvent le même résultat physique avec et sans l’observateur V1/V2. |
| Analyse et partage local | Historique, superposition, CSV, PNG, JSON de geste, bilan et [paire A/B](mujoco/enregistrement.md#conserver-une-paire-ab). Le [fichier autonome](reproduction.md#atelier-interactif) embarque les ressources. | La relecture des images consulte des poses. Le calcul A/B réintègre les commandes dans deux mondes. Les [tests de relecture](../tests/coordination-replay.test.mjs) contrôlent leur séparation. |
| Scénarios de référence | Tractions R26, R28, R29 et R30, [défi de lâcher R29](mujoco/jeu.md), [GetUp à entrée connue et continuation SLOW](mujoco/architecture.md#chemin-getup-et-slow). | Les [registres](evidence/README.md) conservent les verdicts et les refus numériques. Les scénarios rétablissent le sol de référence. |

## Limites et travaux en cours

| Domaine | Résultat et limite observée | Ce qui manque |
|---|---|---|
| Coordination humaine | Sur les [30 gestes du protocole](evidence/p1/similarite.md), l’erreur angulaire de marche passe de 17,63° à 14,29°. En course, seul le sujet 111 fournit des cycles compatibles dans la banque initiale. | Obtenir des cycles de course indépendants à vitesse comparable. Même le [complément exploratoire](evidence/p1/cmu.md#recherche-de-course-lente) n’atteint que deux sujets sur les trois requis. |
| Virages directs | Sur [574 entrées inédites](#rattraper-un-virage-sous-poussée-continue), V2 passe de 179 à 504 réussites. Il reste 65 chutes, dont [trois nouvelles](evidence/mouvement/README.md#trois-chutes-nouvelles). | Tester la relève du pied porteur et la marge de 65 ms sur de nouveaux gestes, en conservant les dégradations de qualité. |
| Terrain | [432 essais](evidence/p1/terrain.md) dont 54 refus dès la préparation. Les 68 essais avec cible et arrêt ont tous lieu à adhérence normale. Sur pente, la glisse tangentielle cumulée dépasse la glisse horizontale de 0,30 %. | Comprendre les échecs de préparation et de franchissement sur surfaces étroites ou glissantes. Les écarts de glisse dépendent de la pente. |
| Relevage libre | Sur [16 reprises après GetUp](evidence/p1/restart.md), pousser dès la variation de charge de cinq points entraîne 16 rechutes. Les 16 séquences réussissent dès 250 ms de calme, après au moins quatre secondes depuis le premier lâcher. | Tester d’autres angles et sols avant de généraliser ce délai. |
| Décision de pas | [R30 sur B](#lâcher-r30) récupère 32 fois sur 32 à cible imposée. Sur C, à force imposée, le maintien réussit 20 fois sur 20 et R30 seulement 14. [F06](#témoins-r26) reste non concluant. | Établir quand le pas devient nécessaire avec des témoins à force égale. Étendre le contrôle numérique au-delà de l’impact local. |
| Reproduction et diffusion | Le [workflow MuJoCo](reproduction.md#accessible-après-installation) relit les mesures P1 et P2 et teste les deux rapports autonomes avant publication. L’[audit Git](evidence/p1/archives.md) retrouve 30 chemins sur empreintes. | Six comparaisons historiques du [disque](evidence/p1/qualification.md) et les trois originaux de traction d’octobre restent indisponibles. Les [droits de redistribution des poids GetUp](../ASSET_CREDITS.md) restent à établir. |

## Chantiers à démarrer

- **Mesurer sur appareils physiques.** Utiliser les [deux parcours mobiles](evidence/p2/mobile.md) et vérifier l’ouverture hors ligne sur téléphone.
- **Étendre la validation.** Réserver d’autres angles et intensités sur les morphologies où la marche échoue. Vérifier la robustesse de V4 et V5 avant tout changement des options par défaut.

La [liste des tâches](../TODO.md) propose un ordre et des critères de fin.

## Contrôles de cette révision

### Atelier et Présence

La [version du 23 décembre](https://github.com/berenif/LaboratoireHumain/commit/85050d06bd13c9f6f6ebf5747cf7aecd32d7bcdc) relève et élargit la vue sur téléphone. La [revue des interactions mobiles](mujoco/experience-mobile.md) décrit les gestes au doigt, la moufle et le décor. Les [mesures simulées de Présence](mujoco/presence.md#mesure-mobile-simulée) utilisent un processeur ralenti et un rendu logiciel. Elles ne donnent pas la cadence d’un téléphone physique.

Le [guide de reproduction](reproduction.md#accessible-après-installation) sépare les tests Node du compagnon et des activités des parcours Chromium. Les contrôles datés ci-dessous décrivent les révisions indiquées.

### Adaptabilité P2 du 21 décembre 2026

Sur les [144 tractions complémentaires](evidence/p2/README.md#tractions-sur-les-autres-corps), toutes les variantes s’arrêtent. Le petit modèle manque les quatre objectifs de flexion et le grand avance trop peu sous 8 N dans deux essais. Ces résultats sont exploratoires.

Le [protocole P2](experiments/p2-protocole.md) et les [264 résultats reproduits](evidence/p2/README.md) couvrent trois expériences. Les sept corps réussissent 76 marches avec arrêt sur 84. La correction V4 baisse de 3,01 % le coût des bras dans la réserve de 24 paires. Huit pics de glissement augmentent. Sous une même traction, résister donne zéro pas et suivre en donne huit à dix. Les 48 essais de validation V5 atteignent leur objectif et l’arrêt.

Les [options de l’atelier](mujoco/atelier.md#adaptabilité-p2) restent séparées de la commande de démarrage. La [mesure mobile](evidence/p2/mobile.md) fonctionne dans les parcours tactiles émulés. Aucun téléphone physique n’a été mesuré.

### Validation P1 du 21 décembre 2026

Les [sept études](evidence/p1/README.md) utilisent les mêmes sources de simulation que `cbb0c30`. Les résultats distinguent les entrées prévues, les contrôles historiques et les [analyses complémentaires](evidence/p1/supplements.md). Les [31 tests P1](evidence/p1/reproduction.md#contrôle-local-rapide) passent sous Linux x64 avec Node 22.13.0 et 24.22.3. Les deux versions retrouvent les mêmes banques et le même profil à partir des 286 premiers BVH. Le contrôle de 24 prises supplémentaires donne aussi un journal identique.

La [répétition technique](evidence/p1/reproduction.md#résultat-de-la-répétition-technique) donne neuf journaux identiques, soit 4 011 lignes. Les 133 verdicts par contrôleur, le bilan et les dix CSV concordent. Les [contrôles historiques](evidence/p1/reproduction.md#refaire-les-contrôles-externes) retrouvent les 30 chemins et les mêmes événements pour les treize versions à 94°.

Sous Chromium 156.0.8078.79, le [test du rapport](../scripts/p1/test-report.mjs) consulte les huit sections aux largeurs de 320, 390 et 1 320 pixels. Il vérifie la navigation au clavier, la largeur des tableaux à l’impression et les dix téléchargements CSV hors ligne. Ces essais utilisent des fenêtres redimensionnées sur ordinateur.

### Contrôles de `31ea198`

Vérifications locales du 20 décembre 2026 sur `31ea198`, sous Linux x64 avec Node 24.22.3, npm 11.19.1 et Chromium 156.0.8078.79. Les [commandes de reproduction](reproduction.md#accessible-après-installation) distinguent les contrôles locaux de ceux lancés par GitHub.

| Contrôle | Résultat et portée |
|---|---|
| Documents et paquet | `docs:check` ne signale aucune erreur. `test:portable` vérifie le paquet et les contrats portables. Les 51 premiers tests Node et les 133 tests d’équilibre passent. L’audit des originaux d’octobre exige des archives séparées. |
| Physique des scénarios | `test:physics` retrouve les états et les charges de la [référence](../tests/studio-physics.json) pour sept essais, soit 89 600 intégrations. Le refus numérique de [F06](mujoco/integrite.md#f06-résolution-locale-et-discrétisation) se reproduit au 8 504ᵉ intervalle. |
| Mouvement et rattrapage | `test:movement`, `test:adaptive` et `test:r29` passent. `verify:observer` et `verify:movement` confirment les [journaux V1/V2](evidence/mouvement/README.md) par relecture. Les campagnes complètes n’ont pas été relancées. |
| Coordination | Les [24 tests Node](reproduction.md#vérifier-la-coordination) passent. Les virages directs à 31 et 35 N conservent les trajectoires du témoin sans guidage. Les valeurs publiées pour [l’exemple de traction](mujoco/coordination.md#exemple-mesuré-le-20-décembre-2026) concordent dans Node et Chromium aux arrondis indiqués. Le [test Chromium](../scripts/verify-coordination-ui.mjs) retrouve les deux bilans après rechargement et réimportation, hors temps de calcul. |
| Navigateur | `npm test`, `test:studio`, `test:game`, `test:interaction` et `test:offline` passent. Le défi couvre sept tailles d’écran. Le [fichier autonome](reproduction.md#atelier-interactif) fonctionne sans requête externe pendant l’essai. Le tactile est émulé. |

## Repères pour lire les campagnes

Les premiers essais de marche utilisent les sources [Équilibre 360° · b9745a2](https://github.com/berenif/LaboratoireHumain/commit/b9745a255073a5271bf64796bbe18d51a4661681), qui incluent le [banc à force imposée](https://github.com/berenif/LaboratoireHumain/commit/2f839536715d96df6a24763c022ef8b67d65579d). Le [contrôle du freinage](#contrôle-du-freinage) compare cette référence et la commande révisée. R26 a rejoint `main` à la [fusion 573a57c](https://github.com/berenif/LaboratoireHumain/commit/573a57c1ea5b75e58bc0afb7752f6f879ec23352). R27 est un diagnostic local. R28 et R29 désignent les candidats étudiés.

L’[atelier](mujoco/atelier.md) propose **Équilibre 360° · GetUp** à l’ouverture. Ses indicateurs, courbes et images échantillonnées sont des aides à la lecture. Les verdicts des campagnes restent ceux des registres.

## Équilibre à 360° et relevage

Le [banc de rattrapage](../scripts/check-balance.mjs) sépare trois résultats. Le mannequin peut rester sur place, déplacer un pied et retrouver deux appuis, ou tomber puis se relever. Une chute suivie d’un relevage reste une chute dans le bilan des pas.

### Station et marche coordonnées

**Station.** Une fois les deux pieds chargés et le corps calme, la commande intègre la différence de charge mesurée sous les pieds. Elle décale légèrement la cible du centre de masse le long de la ligne des appuis pour soulager la jambe la plus sollicitée. Une prise, une poussée ou une perte d’appui interrompt ce transfert. Aucun cycle d’animation ni tirage aléatoire ne décide du changement de côté.

**Marche.** Une poussée presque axiale laisse partir la jambe la moins chargée. Une poussée latérale peut exiger d’ouvrir l’appui du côté du déséquilibre. Les bras répondent au décalage réel des jambes et à sa variation. Le tronc et le bassin tournent en sens opposés. La flexion des bras augmente avec le déséquilibre. Une main déjà levée peut céder au ressort sans être aussitôt rabattue vers la hanche.

**Pose du pied.** Le [contrôleur](../web/mujoco/balance.js) estime le point de capture à partir du mouvement du centre de masse et du moment cinétique. Il tient compte de l’effort appliqué et du pied resté au sol. La courbe de chaque pas sert de guide. Tant que le pied libre est dégagé et qu’il reste plus de 65 ms pour freiner, sa destination peut changer. Le [calcul des couples](../web/mujoco/balance-dynamics.js) adapte aussi la pente du pied à sa vitesse et à la garde prévue avant contact. Les 21 moteurs agissent à 800 Hz. Le mannequin reste libre à la racine.

| Geste dans les [tests de posture](reproduction.md#équilibre-à-360) | Observation |
|---|---|
| Station de 2 à 16 s | Le centre de masse balaie 20,47 mm latéralement par rapport au milieu des pieds. Les deux appuis restent au-dessus de 100 N. Aucun pas. |
| Même poussée vers l’avant de 35 N après 4,5 puis 9 s | Le premier pied qui se dégage change avec la charge. Il s’agit du pied droit puis du gauche. |
| Poussée de 35 N vers l’avant pendant 5 s | Le poignet droit parcourt 152,2 mm d’avant en arrière par rapport à l’épaule. Les deux bras accompagnent la jambe opposée. |
| Poussée de 35 N, direction déviée de 40° vers la gauche après 105 ms | Dans les deux simulations, la position du pied gauche déjà en vol est identique avant la déviation. À la première reprise de charge, les positions latérales diffèrent de 115,4 mm. Les deux marches se terminent debout. |
| Prise de la main gauche haute dès le départ puis traction vers l’arrière à 18 cm/s | La force atteint 23,91 N. La marche se poursuit sous la prise. Les deux appuis se stabilisent après le lâcher. |

**Amplitude sous faible effort.** Les trois essais commencent de face après deux secondes de station. La colonne de droite donne l’avance du centre de masse à la coupure de la poussée au torse. Sous 5 N, la dérive maximale du pied chargé passe de 81,78 à 1,47 mm. Ces mesures décrivent une réponse à la charge. Elles ne constituent pas une validation biomécanique de la marche humaine.

| Poussée de 5 s vers l’avant | Référence `b9745a2` | Nouvelle posture |
|---|---:|---:|
| 5 N | 1,022 m | 0,549 m |
| 15 N | 1,012 m | 0,760 m |
| 25 N | 1,058 m | 1,086 m |

### Réception et arrêt

**Les 2 160 marches restent continues et les 2 160 arrêts passent les mêmes critères dans les deux versions.** Le glissement typique et celui des cas les plus sévères diminuent dans chaque série. La réception et l’amortissement de la rotation du pied suffisent ici. La commande ne mémorise donc pas de point d’ancrage de la semelle.

La comparaison sur Linux part de [`78f37a6`](https://github.com/berenif/LaboratoireHumain/commit/78f37a6cd94649b8ad7daec32ed71c85a1b801c3). Cette version possède déjà le freinage, la marche coordonnée et une première correction de la réception. La commande révisée est figée à `0e60fc9`. Le [protocole](reproduction.md#comparer-le-glissement-sous-charge) fixe le mannequin, le sol, les entrées et l’observateur. Chaque poussée arrive directement au torse après 2 s au repos. Le contrôleur connaît la force actuelle et découvre son interruption au lâcher. L’assistance du disque reste hors du banc.

#### Résultats des trois séries

Le [pic de glissement](mujoco/mesures.md#glissement-sous-charge-pendant-une-demi-seconde) est la plus grande distance parcourue sous charge par les contacts d’un pied sur une demi-seconde. Le [rapport de campagne](evidence/balance-360.json) classe chaque version séparément et utilise les valeurs non arrondies. La colonne de droite compte les paires dans lesquelles le pic baisse ou augmente. Les 24 marches de réglage font partie de la grille. Les deux séries réservées ont été ouvertes après le gel de la commande et la réussite de la grille.

| Poussées | Marches et arrêts par version | Pic médian en mm | Moyenne des 5 % les plus élevés en mm | Baisses / hausses |
|---|---:|---:|---:|---:|
| Grille, 5 ou 20 s | 1 440 / 1 440 | 15,32 → 14,84 (−3,12 %) | 30,75 → 28,22 (−8,23 %, 72 pics) | 1 100 / 340 |
| Réserve courte, 4 à 5 s | 360 / 360 | 15,59 → 14,90 (−4,44 %) | 29,95 → 27,23 (−9,09 %, 18 pics) | 283 / 77 |
| Réserve longue, 16 à 20 s | 360 / 360 | 15,43 → 14,82 (−3,99 %) | 30,67 → 27,75 (−9,52 %, 18 pics) | 268 / 92 |

Chaque arrêt comprend au moins une seconde continue de calme dans les quatre secondes suivant le lâcher. Aucune marche ne requiert de relevage ni d’appui sur une autre partie du corps. Les maxima ci-dessous peuvent provenir d’essais différents. La dérive suit le repère du pied, le pic suit les contacts de la semelle. La dérive maximale après la coupure augmente légèrement sur la grille et sur les poussées longues.

| Maximum par série | Dérive sur appui ≤ 50 mm | Dérive après lâcher ≤ 50 mm | Excursion du centre de masse ≤ 35 cm | Dernier décollage ≤ 1,5 s |
|---|---:|---:|---:|---:|
| Grille | 40,89 → 33,28 | 23,30 → 23,33 | 22,50 → 22,15 | 1,245 → 1,24625 |
| Courte | 41,20 → 31,09 | 20,06 → 17,46 | 21,96 → 21,72 | 1,2425 → 1,21875 |
| Longue | 42,66 → 31,08 | 17,71 → 19,24 | 22,50 → 22,05 | 1,260 → 1,255 |

Le solveur n’a signalé ni refus ni reprise de la consigne initiale. Le nombre d’intervalles avec au moins un moteur en butée augmente. Il passe de 5 583 415 à 5 636 538 sur 19 008 000 pour la grille, de 574 842 à 578 341 sur 2 447 340 pour la réserve courte et de 1 976 233 à 1 988 073 sur 6 335 614 pour les poussées longues. Les limites des moteurs et le frottement sont inchangés.

#### Charge et mouvement des deux pieds

Un pic plus bas peut masquer un glissement étalé dans le temps ou une modification du pied porteur. Parmi les 1 100 baisses sur la grille, le cumul des deux semelles augmente 33 fois, la durée de charge diminue 569 fois et le pied du pic change 32 fois. Sur les 283 baisses de la réserve courte, ces nombres sont 5, 150 et 13. Sur les 268 baisses de la réserve longue, ils sont 4, 131 et 16. Ces groupes peuvent se recouvrir.

Les [mesures complémentaires](evidence/README.md#campagne-de-marche-sous-linux) donnent les moyennes suivantes. On additionne les charges des deux pieds et leurs durées respectives. Une seconde sur deux pieds compte pour deux secondes de charge. La vitesse moyenne est le cumul des deux trajets divisé par cette durée pour chaque essai.

| Série | Cumul en mm | Charge en s | Impulsion normale en N·s | Vitesse en mm/s | Avance au lâcher en m |
|---|---:|---:|---:|---:|---:|
| Grille | 317,26 → 295,10 | 25,071 → 25,069 | 6 603,98 → 6 604,17 | 11,82 → 11,02 | 1,946 → 1,945 |
| Courte | 133,38 → 124,98 | 13,829 → 13,831 | 3 400,37 → 3 400,41 | 9,64 → 9,04 | 0,706 → 0,705 |
| Longue | 442,11 → 412,51 | 32,835 → 32,842 | 8 807,05 → 8 807,25 | 13,46 → 12,56 | 2,802 → 2,800 |

Le pic, le cumul, la vitesse et le cumul par mètre d’avance diminuent ensemble sur 1 060 marches de la grille, 277 de la réserve courte et 263 de la longue. Sur la grille, les 100 premières ms de chaque mise en charge représentent en moyenne 45,72 puis 44,44 mm de trajet cumulé. La suite de ces appuis représente 271,54 puis 250,66 mm. Le gain se prolonge donc au-delà de la réception.

Le [transfert de pression](mujoco/mesures.md#vérifier-le-transfert-de-poids) reste visible. À 15° ou moins des axes avant et arrière, le contact moyen se déplace de plus de 100 mm dans le sens de la marche sur tous les appuis retenus des deux versions. En marche avant, il va du talon vers la pointe. Pour la marche arrière, le sens est inversé.

| Série | Vers l’avant, médiane en mm | Appuis | Vers l’arrière, médiane en mm | Appuis |
|---|---:|---:|---:|---:|
| Grille | 139,56 → 139,54 | 3 895 → 3 895 | 168,11 → 168,12 | 4 862 → 4 862 |
| Courte | 139,21 → 139,01 | 281 → 282 | 160,05 → 160,48 | 378 → 378 |
| Longue | 136,96 → 136,61 | 1 642 → 1 643 | 166,66 → 166,94 | 1 518 → 1 516 |

Ces résultats portent sur un seul mannequin et un seul sol plat. Le transfert de pression fournit un indice de déroulé. Il reste à comparer le mouvement à celui de personnes réelles et à éprouver la commande sur d’autres corps et d’autres sols.

#### Réception sur les six directions de réglage

Dans le dernier centimètre de descente, la [commande](../web/mujoco/balance.js) repère la partie la plus basse de la semelle. Le [solveur](../web/mujoco/balance-dynamics.js) estime sa vitesse tangentielle à l’arrivée, rotation et freinage déjà prévu compris. Au-delà de 0,25 m/s, il augmente progressivement l’effort de freinage. Le raccord quintique conserve son point de pose. Le contact ou la fin de l’effort coupe la correction. En cas de refus, le solveur réessaie la consigne initiale avant l’unique intégration.

Le pied chargé amortit aussi sa rotation autour de la verticale. Le maintien supplémentaire diminue quand l’écartement latéral observé ou prévu passe de 33 à 37 cm. La hanche garde ainsi de la marge pour transférer le poids à l’autre jambe. Une correction trop forte faisait perdre l’alternance des pas à 68° et provoquait des chutes à 69° et 72° sous 45 N. La version figée termine les 27 vérifications ciblées, y compris ces cas. Ces répétitions servent à surveiller les régressions.

Les deux versions réussissent les 24 marches et arrêts. Les trois répétitions donnent une dispersion maximale de **0 mm**. Les résultats physiques restent identiques sans l’observateur. Le [pic sur une demi-seconde](mujoco/mesures.md#glissement-sous-charge-pendant-une-demi-seconde) baisse dans 18 paires, chaque fois avec une baisse du cumul et de la vitesse moyenne sous charge. Dans les six autres, la plus grande hausse vaut 0,162 mm (+1,57 % à `24/0/35/4000`). La médiane passe de 16,50 à 15,64 mm et la moyenne des deux pics les plus élevés de 28,46 à 22,58 mm.

| Entrée à reprendre dans [Marche et arrêt](mujoco/atelier.md#marche-et-arrêt) | Vitesse au premier toucher | Trajet des 100 premières ms chargées | Suite de cet appui | Pic de l’essai |
|---|---:|---:|---:|---:|
| `152/0/45/4000` | 941 → 790 mm/s | 8,58 → 7,02 mm | 19,05 → 15,42 mm | 27,63 → 22,44 mm |
| `208/0/45/4000` | 800 → 708 mm/s | 7,67 → 6,56 mm | 20,79 → 16,02 mm | 28,46 → 22,58 mm |

À 24° et 336° sous 45 N pendant 5 s, le dernier décollage révisé survient 0,804 et 0,803 s après le lâcher. L’excursion du centre de masse vaut 3,46 et 2,92 cm. Ces prises ne reproduisent plus les pas tardifs des premiers essais.

À 35 N en marche arrière pendant 20 s, le mouvement autour du lâcher augmente malgré la baisse du pic. La fenêtre commence 250 ms avant la coupure et finit 750 ms après. Le pied droit à 168° et le gauche à 192° restent chargés à travers la coupure.

| Entrée | Pic sur 0,5 s | Trajet des deux pieds autour du lâcher | Excursion après lâcher | Retour au calme |
|---|---:|---:|---:|---:|
| `168/0/35/16000` | 14,68 → 13,95 mm | 11,17 → 11,82 mm | 9,29 → 16,61 cm | 1,070 → 1,349 s |
| `192/0/35/16000` | 13,05 → 12,20 mm | 10,78 → 11,87 mm | 9,59 → 15,66 cm | 0,998 → 1,325 s |

#### Six paires à revoir sur la grille

Le [lecteur de traces](reproduction.md#revoir-les-contacts-à-800-hz) retrouve les deux versions à chaque intervalle. Les identifiants ci-dessous s’ouvrent aussi dans l’atelier avec **M → Réglages précis**. La seconde valeur de chaque comparaison correspond à la nouvelle commande.

| Entrée | Ce que montre le contact |
|---|---|
| `155/0/45/4000` | Le plus grand pic de la référence passe de 36,81 à 26,53 mm sur le pied gauche. Il touche au même instant (196,25 ms), à 817 au lieu de 917 mm/s. Pendant les 100 premières ms de charge, le trajet passe de 9,10 à 7,83 mm. La suite de cet appui passe de 27,71 à 18,70 mm. |
| `118/0/45/4000` | Le plus grand pic révisé vaut 31,00 mm contre 33,00 mm. La vitesse au toucher (955 mm/s) et les 100 premières ms sous charge (13,75 mm) restent identiques. La différence apparaît plus tard sur l’appui gauche. |
| `327/0/45/4000` | La plus forte hausse vaut 1,70 mm (+8,81 %). Elle concerne le pied gauche dans la première demi-seconde. Le droit touche pendant ce transfert. Son trajet sur les 100 premières ms chargées double, de 3,01 à 6,08 mm. Les deux cumuls augmentent. La poussée de 20 s donne le même pic. |
| `236/0/35/16000` | Le pic baisse de 13,61 à 12,03 mm mais le cumul des deux pieds augmente de 489,17 à 498,35 mm. Entre 250 ms avant le lâcher et 750 ms après, le trajet passe de 9,30 à 23,72 mm. À la coupure, la charge est passée de deux pieds au seul pied droit. Le temps de retour au calme passe de 1,11 à 1,36 s. |
| `156/0/45/4000` | La dérive maximale de la grille révisée atteint 33,28 mm contre 38,23 mm sur la même entrée. La semelle gauche touche à 813 au lieu de 908 mm/s. Le trajet en début d’appui baisse de 9,28 à 8,08 mm, puis de 26,20 à 21,43 mm sur le reste de l’appui. |
| `107/0/45/4000` | Le dernier décollage passe de 1,23375 à 1,24625 s, le plus tardif de la grille révisée. L’excursion passe de 16,27 à 16,13 cm. Le trajet des deux pieds autour du lâcher reste voisin de 7 mm. |

Sur les 720 couples de poussées de 5 et 20 s, les deux durées donnent les mêmes pas confirmés, les mêmes débuts de charge et les mêmes appuis terminés avant la première coupure. Ce contrôle couvre 10 855 pas confirmés sur la version révisée. Le choix du freinage reste lié à la disparition effective de la force.

#### Cinq paires à revoir sur la réserve courte

Les demi-degrés, l’orientation initiale et les instants de coupure de cette réserve font varier le transfert de poids au lâcher.

| Entrée | Ce que montre le contact |
|---|---|
| `155.5/180/45/3635` | Le plus grand pic de la référence passe de 37,82 à 27,22 mm. Au premier toucher, la vitesse de la semelle gauche baisse de 900 à 796 mm/s. Elle glisse de 7,71 mm pendant les 100 premières ms chargées puis de 19,51 mm sur la suite de cet appui. La dérive maximale de l’essai baisse de 41,20 à 31,09 mm. |
| `116.5/0/45/3892` | Le plus grand pic révisé vaut 30,29 mm contre 31,76 mm. Sur le premier appui gauche, les deux versions donnent un toucher à 906 mm/s et 13,10 mm de glissement sur les 100 premières ms. Le trajet sur la suite de l’appui baisse de 19,03 à 17,56 mm. |
| `160.5/0/40/3520` | La plus forte hausse vaut 2,71 mm (+17,00 %). Le pire intervalle de la référence commence à 0,48 s sur le pied droit. Le pic révisé commence 1,25 ms après le lâcher sur le gauche. La dérive après lâcher passe de 4,52 à 17,46 mm. Un pas supplémentaire porte le total à 19. Le retour au calme passe de 1,50 à 1,93 s. |
| `11.5/180/45/3907` | Le pic baisse de seulement 0,011 mm. Le cumul augmente de 90,08 à 93,34 mm et l’excursion après lâcher de 2,36 à 12,07 cm. |
| `162.5/90/35/3794` | La révision donne son décollage le plus tardif à 1,219 s contre 0,945 s sur la même entrée. Le retour au calme avance de 1,713 à 1,631 s. Le trajet autour du lâcher baisse de 44,00 à 40,91 mm. |

À 160,5°, la première réception gauche s’améliore. La vitesse baisse de 407 à 376 mm/s et le glissement initial de 6,32 à 5,10 mm. Le cumul des deux pieds sur tout l’essai baisse aussi, de 200,30 à 198,90 mm. Le problème apparaît plus tard. De 250 ms avant le lâcher à 750 ms après, les deux pieds parcourent 42,59 mm contre 25,95 mm. Le gauche repasse au-dessus de 30 N après 279 ms. La charge retombe sous le seuil pendant deux intervalles puis remonte après 404 ms. La même fenêtre de 0,5 s inclut ces deux reprises.

#### Six paires à revoir sur la réserve longue

Les 180 couples en miroir reçoivent les mêmes intensités pendant les mêmes durées. Pour chaque version, 173 couples commencent par des pieds opposés. L’écart absolu médian entre les pics d’un couple passe de 1,355 à 1,364 mm, le plus grand de 10,325 à 6,698 mm. Sur la révision, ce dernier correspond à `142.6544/0/40/12929` et `217.3456/0/40/12929`.

La [réflexion complète P1](evidence/p1/symetrie.md) explique les sept départs du même pied. L’échange des poses et des charges conserve la préférence gauche en cas d’égalité. Inverser aussi cette préférence dans le banc donne 180 premiers pieds opposés et reproduit les trois dates des 10 358 poses. L’écart maximal entre pics tombe sous 3 × 10⁻¹⁰ mm. Le [banc du second pas](evidence/p1/second.md) utilise d’autres impulsions. Sur 64 premières réceptions identiques, autoriser une nouvelle commande fait passer les arrêts stricts de 35 à 59 et les chutes de 23 à 4.

| Entrée | Ce que montre le contact |
|---|---|
| `155.7006/0/45/13509` | Le pic le plus élevé de la référence passe de 39,37 à 27,07 mm (−31,24 %). La semelle gauche touche à 789 au lieu de 917 mm/s. Le trajet sur les 100 premières ms chargées passe de 9,41 à 7,63 mm. La dérive maximale passe de 42,66 à 31,08 mm. Le cumul des deux pieds diminue de 117,30 mm sur 65 pas. |
| `204.2994/0/45/13509` | Dans la direction miroir, le pic passe de 29,22 à 24,64 mm. La nouvelle commande fait un pas de plus. Le dernier décollage passe de 0,9675 à 1,255 s, le plus tardif de la réserve longue. |
| `116.0879/90/45/14405` | Le pic le plus élevé de la révision vaut 30,53 mm contre 31,00 mm sur le pied gauche. L’excursion passe de 6,27 à 18,34 cm et le délai de retour au calme de 1,12 à 1,68 s. |
| `202.0292/0/35/13815` | La plus forte hausse en distance vaut 3,42 mm (+24,32 %). Le pic passe de 14,07 à 17,49 mm. Le cumul des deux pieds baisse de 625,14 à 568,05 mm. Le retour au calme passe de 1,01 à 1,92 s. |
| `298.5721/37/35/15784` | La plus forte hausse en proportion vaut 25,55 % (+2,63 mm). Le pic du pied droit passe de 10,29 à 12,92 mm. La nouvelle fenêtre commence 148,75 ms avant le lâcher. Le cumul des deux pieds augmente de 350,43 à 364,00 mm. |
| `61.4279/37/35/15784` | Dans la direction miroir, le pic baisse de 16,87 à 15,93 mm mais le cumul augmente de 357,46 à 371,79 mm. Les deux orientations terminent en 55 pas au lieu de 56. |

À 202,0292°, le maximum de la référence se situe sur le pied gauche dans la première demi-seconde de poussée. Celui de la révision survient au freinage sur le pied droit. Dans le rapport, sélectionner cet essai puis **Appuis à 800 Hz → Droit → Pic révisé**. De 5 ms avant la coupure à 495 ms après, la semelle droite parcourt 1,80 mm sur l’appui en cours, puis 15,69 mm au total pendant les deux reprises de charge à 271,25 et 397,5 ms. Entre les deux reprises, la charge repasse sous 30 N pendant trois intervalles de 1,25 ms. Le calcul conserve les trajets à travers ces interruptions et le lâcher. La dérive après lâcher atteint 17,44 mm contre 3,38 mm.

#### Première révision de la réception

La [commande e08a206](https://github.com/berenif/LaboratoireHumain/commit/e08a206b63f75dcbb77cae4efa4c19b9df0e1811) adapte le premier pas au décalage du centre de masse quand la pression nécessaire dépasse le milieu du pied extérieur. En vol, un raccord quintique donne ensemble position, vitesse et accélération horizontales. La vitesse finale tient compte de la rotation de la semelle. La correction cesse au contact ou au lâcher. Le solveur peut reprendre la consigne initiale avant l’unique intégration du pas de temps.

Au freinage, le pied chargé reste au sol tant que sa largeur utile suffit. Après la reprise de charge, un second appui peut partir plus tôt si le point de capture dépasse encore les chevilles. Les essais à 214° et 217° avec lâcher à 4,35 s ont montré pourquoi il faut mesurer le décollage réel. La commande de levée peut précéder la séparation de plusieurs intervalles.

**Résultats de développement sur sol plat.** La [référence coordonnée](https://github.com/berenif/LaboratoireHumain/commit/1fb3f71cf036b05a1762f4e44cfaa78cfd54844a) comprend déjà les bras et le guidage du pied. Le [même observateur](mujoco/mesures.md#glissement-sous-charge-pendant-une-demi-seconde) mesure les 24 paires à 24°, 152°, 168° et leurs miroirs, sous 35 ou 45 N pendant 5 ou 20 s. Trois répétitions donnent une dispersion nulle. Les verdicts physiques sont identiques avec et sans observation.

| Mesure | Référence | Réception révisée |
|---|---:|---:|
| Marches continues et arrêts stricts | 24/24 | 24/24 |
| Glissement médian sur 0,5 s | 19,43 mm | 16,50 mm (−15,1 %) |
| Moyenne des deux plus grands scores | 34,33 mm | 28,46 mm (−17,1 %) |
| Distance cumulée moyenne des deux semelles | 438,47 mm | 397,75 mm |
| Dérive maximale du repère chargé | 44,09 mm | 30,25 mm |
| Dérive maximale après le lâcher | 15,24 mm | 9,59 mm |
| Excursion maximale du centre de masse | 16,65 cm | 16,86 cm |
| Dernier décollage le plus tardif après lâcher | 1,021 s | 1,095 s |

À 152° sous 45 N, la vitesse tangentielle du premier toucher passe de 1,29 à 0,94 m/s. Le glissement des 100 premières ms sous charge passe de 10,73 à 8,58 mm. À 208°, il passe de 9,89 à 7,67 mm, mais le reste du premier appui passe de 20,03 à 20,79 mm. À 168° et 192° sous 35 N pendant 20 s, le cumul des deux pieds entre 250 ms avant le lâcher et 750 ms après passe respectivement de 25,62 à 11,17 mm et de 29,90 à 10,78 mm.

**Limites.** Le pic baisse dans 22 paires. Il augmente de 0,12 mm dans les deux autres (`24/0/45/4000` et `24/0/45/16000`). Dans `152/0/45/4000`, le pic baisse mais le cumul augmente de 0,21 mm. Sur les 24 essais, la durée moyenne en charge, additionnée sur les deux pieds, passe de 24,90 à 25,07 s. Aucun refus du solveur. Les tests suivent le déroulé du pied dans les deux sens de marche. Les gains mesurés ici ont été obtenus sans mémoire tangentielle du contact.

**Reprise sur Linux.** Les [24 essais de réglage](evidence/README.md#réception-et-glissement) retrouvent les empreintes Windows des deux versions pour les verdicts et les contacts. Sur la grille complète, la première correction fait passer le nombre d’arrêts stricts de 1 428 à 1 440 et les chutes de 8 à 0. La médiane passe de 18,98 à 15,32 mm et la moyenne des 72 pics les plus élevés de 47,76 à 30,75 mm. Les résultats de droite servent de référence à la campagne suivante. Les contrôles historiques ci-dessous concernent d’autres versions.

### Pousser le torse avec le disque

**Pour reproduire les deux essais initiaux**, revenir au sol plat normal et décocher **Coordination humaine expérimentale** dans **Simulation**. Ouvrir [Marche et arrêt](mujoco/atelier.md#marche-et-arrêt) (M), puis **Geste du disque → Quart de tour**. Décocher **Rattrapage adaptatif · essai** et choisir **Avec aide**. Dans le bilan (B), ouvrir **Refaire le geste** et choisir **Sans aide**. Le premier essai coupe la poussée pendant 1,34 s, fait six pas et freine debout. Le second transmet les 35 N pendant les 3 s complètes. Le mannequin tombe après deux pas. Sur **Virage progressif**, les deux essais font 14 pas et s’arrêtent avec le même pic de 13,12 mm.

Le [banc du disque](reproduction.md#essais-du-disque) compare 280 demandes identiques avec et sans assistance sur la commande figée. Il vérifie la direction reçue et l’arrêt. Pour un lâcher en plein virage, la poussée doit en plus rester continue. Ces gestes ont servi au développement. Leurs résultats ne comptent dans aucune série à force imposée.

| Geste | Essais | Réussis avec aide | Réussis sans aide | Chutes sans aide |
|---|---:|---:|---:|---:|
| Départs, changements de cap et impulsions (`basic`) | 25 | 25 | 15 | 9 |
| Virages à différents instants du pas (`turns`) | 39 | 39 | 24 | 14 |
| Virages en miroir (`mirrors`) | 72 | 72 | 22 | 48 |
| Demi-tours progressifs (`curves`) | 32 | 32 | 32 | 0 |
| Variations d’intensité (`ramps`) | 32 | 32 | 30 | 2 |
| Efforts légers (`fine`) | 32 | 32 | 32 | 0 |
| Déplacements du centre vers le bord (`launch`) | 16 | 16 | 11 | 5 |
| Lâchers en plein virage (`bend`) | 16 | 16 | 16 | 0 |
| Changement de cap et d’intensité (`mixed`) | 16 | 16 | 16 | 0 |
| **Ensemble** | **280** | **280** | **198** | **78** |

Les deux modes atteignent le cap demandé 280 fois. Avec aide, aucun essai ne tombe. La dérive maximale en charge vaut 40,75 mm et l’excursion après lâcher atteint 21,94 cm. Sans aide, quatre arrêts debout dépassent 50 mm de dérive. Il s’agit de `basic-9` (244,70 mm), `turns-24` (52,77 mm), `mirrors-8` (51,19 mm) et `mirrors-38` (59,74 mm). Le [relevé par série](evidence/gestes-disque.json) conserve les numéros de tous les refus, à partir de 1.

**Ce que change l’aide.** Elle diffère le départ 16 fois et interrompt puis reprend la force sur 125 gestes. L’attente atteint 2,066 s dans `mirrors-41`. La médiane du rapport entre impulsion reçue et demandée vaut 93,41 %. Le plus petit rapport vaut 40,32 % (`mirrors-25`). Les transferts réussis peuvent donc correspondre à une poussée bien moindre. Le pic de glissement peut aussi augmenter. Pour `mixed-1`, les deux essais réussissent avec environ 163 N·s. L’aide fait passer le nombre de pas de 11 à 12 et le pic de 10,33 à 13,52 mm.

### Rattraper un virage sous poussée continue

La [campagne de mouvement](evidence/mouvement/README.md) reproduit les résultats ci-dessus avec le contrôleur initial. Le [premier jalon](evidence/mouvement/observateur.md) mesure l’appui, le glissement, les articulations et les gestes à 800 Hz. Le [deuxième](mujoco/mouvement.md#v2--rattrapage-adaptatif) réoriente le pied en vol ou prépare le pas suivant et coordonne le tronc et les bras. Le rattrapage est activé par défaut dans l’atelier. On peut le désactiver avant l’effort, indépendamment de l’aide du disque.

Sur les 280 gestes sans aide, il conserve les 198 réussites et en gagne 63. Les chutes sur les virages et miroirs passent de 62 à 7, sous la totalité de l’effort demandé. Les 280 gestes assistés et les 2 160 marches avec arrêt conservent toutes leurs réussites. Parmi les [574 quarts de tour nouveaux](evidence/mouvement/README.md#validation-après-le-gel-du-contrôleur), 504 réussissent contre 179. Trois réussites initiales deviennent des chutes. Dans certains gestes réussis, le glissement et la saturation augmentent. Les chiffres de marche et du disque historique gardent leur réglage d’origine.

### Résultats en manipulation libre

Référence `b9745a2` sur sol plat à 800 Hz, après deux secondes de station. Les angles partent de l’avant du corps. Les [commandes et critères](reproduction.md#équilibre-à-360) permettent de répéter chaque balayage. Le contrôle de l’arrêt vérifie aussi la dérive du pied chargé et le délai du dernier pas.

| Sollicitation | Observation |
|---|---|
| 15 N pendant 150 ms au torse | 72 directions espacées de 5°. Maintien sur place dans les 72 essais. |
| 100 N pendant 100 ms au torse, mannequin tourné de 37° | 360 directions à 1° d’intervalle. Dans chaque essai, au moins un pas dans le sens demandé puis un arrêt debout, sans chute. |
| 100 N pendant 150 ms au torse | Les 360 directions donnent un à trois pas, dont au moins un dans le sens de la poussée. Les 360 arrêts sont validés. |
| 100 N pendant 200 ms au torse | 360 rattrapages sur 360, avec un à quatre pas mesurés. |
| 120 N pendant 400 ms au torse | Les 360 essais à 1° d’intervalle se terminent en station calme après GetUp dans le même monde. Le banc compte 361 chutes et 361 relevages. À 94°, le mannequin retombe et se relève une seconde fois. |
| 35 N pendant 5 s au torse | Marche continue puis arrêt validé dans les 360 directions. Le centre de masse avance de 0,58 à 1,18 m sous effort. Il se déplace encore de 17 cm au maximum après le lâcher. |
| 45 N pendant 20 s au torse | Les 36 arrêts espacés de 10° passent, avec une dérive maximale de 4,7 cm sur cette grille. À 1° d’intervalle, [347 arrêts sur 360](#contrôle-des-directions-intermédiaires) passent. |
| Cible en mouvement à 18 cm/s pendant 6 s | 360 directions pour chacune des deux mains et le torse. Marche continue et arrêt validé dans les 1 080 essais. |
| Cible de main fixe après une montée de 0,5 s | À 33 cm, 329 des 360 directions par main provoquent un pas dans le sens demandé. À 50 cm, les 360 en provoquent un. Tous les essais finissent debout. |
| Maintien pendant une minute | 15 poussées à 15, 25 ou 35 N et 15 tractions sur le torse ou les mains, sur cinq angles par condition. Les 30 marches sont continues et les arrêts validés. Sous traction, le centre de masse suit entre 10,74 et 10,80 m pour 10,80 m de course. |
| 120 N maintenus pendant 4,5 s | Huit chutes dans huit directions à 45° d’intervalle. Les huit relevages après lâcher aboutissent à une station calme. La marche est comptée comme interrompue. |
| Enchaînement dans le même monde | Huit séquences comprenant une marche, un rattrapage, une chute, un relevage, une nouvelle marche et une traction continue. Les huit se terminent debout, sans deuxième chute. |

Ces essais couvrent un modèle et un sol donnés. Une chute reste possible sous une charge excessive ou si la prise change brutalement. Une marche validée permet de petits mouvements des pieds chargés. Leur dérive inclut les rotations de la semelle. Le relevage peut nécessiter plusieurs tentatives.

### Contrôle des directions intermédiaires

**15 décembre 2026.** Les 1 440 marches sont continues et finissent au calme, sans chute ni relevage. **1 409 arrêts sont validés.** Les 31 refus se situent tous entre les multiples de 10°. À 45 N pendant 20 s, le banc valide les 36 arrêts de la grille initiale et 311 des 324 arrêts supplémentaires.

Le plan initial comparait 35 N pendant 5 s à 45 N pendant 20 s. Les pas tardifs à 23°, 24° et 29° ont motivé deux séries supplémentaires pour faire varier la force et la durée séparément. Chaque série couvre les angles entiers de 0° à 359°. Chaque essai repart d’un monde neuf avec deux secondes de station. Le contrôleur et les [critères](mujoco/mesures.md#lire-une-marche-en-mode-360) restent inchangés. Voir la [commande de reproduction](reproduction.md#vérifier-le-freinage-à-deux-angles) et les [empreintes des résultats](evidence/README.md#marche-dans-360-directions).

| Poussée au torse | Arrêts validés | Dernier décollage plus de 1,5 s après le lâcher | Dérive du pied chargé supérieure à 5 cm |
|---|---:|---|---|
| 35 N pendant 5 s | 360/360 | Aucun | Aucune |
| 35 N pendant 20 s | 352/360 | Aucun | 161°, 164°, 167°, 168°, 192°, 193°, 196°, 199° |
| 45 N pendant 5 s | 350/360 | 24°, 35°, 325°, 336° | 151° à 153° et 207° à 209° |
| 45 N pendant 20 s | 347/360 | 23°, 24°, 29°, 331°, 336°, 337°, 359° | 151° à 153° et 207° à 209° |

**Quand la limite est-elle franchie ?** Les 31 reprises avec suivi des appuis ont redonné les résultats complets du banc. Chaque refus a un seul motif.

- Les 11 derniers décollages tardifs ont lieu pendant la phase « Rapprochement ». À 24° sous 45 N, ils surviennent 1,738 s après une poussée de 5 s et 2,029 s après une poussée de 20 s.
- Sous 45 N, les mêmes six directions dépassent 50 mm entre 0,451 et 0,534 s après le début de la poussée, quelle que soit sa durée. Modifier seulement le freinage arriverait trop tard pour ces 12 essais.
- Sous 35 N pendant 20 s, les huit dépassements surviennent entre 0,50 et 0,54 s **après le lâcher**, sur un appui déjà chargé avant la coupure. À 168°, une mesure qui redémarre au lâcher donne 46,91 mm et manque le dépassement sur l’appui entier.

**Que mesure la dérive ?** Sur quatre reprises de 20 s, le repère du pied se déplace davantage que les [points de contact chargés](mujoco/mesures.md#dérive-du-pied-et-mouvement-au-contact). Le tableau s’arrête au maximum de dérive. Les deux directions de chaque ligne donnent les mêmes valeurs arrondies, à gauche puis à droite. Une rotation du pied contribue au déplacement de son repère.

| Force et directions | Du début d’appui au maximum, depuis le début de l’effort | Dérive du repère | Déplacement net au contact | Distance cumulée au contact |
|---|---|---:|---:|---:|
| 45 N à 152° et 208° | 0,1775 à 0,54875 s | 52,45 mm | 26,03 mm | 32,67 mm |
| 35 N à 168° et 192° | 19,6925 à 21,0275 s | 62,44 mm | 21,13 mm | 28,09 mm |

**Le résultat dépend-il de l’orientation ?** Dans [huit essais complémentaires](reproduction.md#tourner-le-mannequin-et-la-poussée-ensemble) sous 45 N pendant 20 s, le premier pied à décoller est toujours le gauche, à 58,75 ms. À 359°, le deuxième décollage intervient à 396,25 ms sans rotation et à 392,50 ms après une rotation commune de 90°. Le délai du dernier pas change assez pour modifier le verdict. Une valeur négative indique un départ avant la coupure.

| Direction relative | Orientation 0° | Orientation 37° | Orientation 90° | Orientation 180° |
|---|---:|---:|---:|---:|
| 1° | −67,50 ms | 1 323,75 ms | 748,75 ms | −71,25 ms |
| 359° | **2 046,25 ms · refus** | −57,50 ms | 953,75 ms | 1 488,75 ms |

Les reprises et les rotations sont hors du total de 1 440. Ces mesures décrivent des directions et des instants précis sur sol plat. Elles ne donnent pas une probabilité de réussite sur un geste libre.

### Contrôle du freinage

**Étape intermédiaire [2942724](https://github.com/berenif/LaboratoireHumain/commit/2942724dac261a9c1c7d7ed5c750665f9780ff42).** Les quatre séries de 360 directions donnent 1 440 marches continues sans chute et 1 440 arrêts validés, contre 1 409 arrêts validés avec `b9745a2`. La dérive maximale est de 40,84 mm et le dernier décollage le plus tardif arrive 1,364 s après la coupure. Les mesures de cette section et les [empreintes de cette étape](evidence/README.md#marche-dans-360-directions) précèdent les changements de posture au repos et en marche.

**Plan fixé le 15 décembre, avant réglage.** Partir des refus à 24°, 152° et 168° et des rotations à 359°. Conserver le modèle, les efforts, les 800 Hz et tous les [critères de marche et d’arrêt](mujoco/mesures.md#lire-une-marche-en-mode-360). Refaire les quatre séries de 360 directions à 35 et 45 N pendant 5 et 20 s. Vérifier séparément la progression, la dérive sur l’appui entier, le dernier décollage et le calme final.

Réserver 360 autres essais pour comparer la version initiale et la commande retenue, sans les utiliser pour le réglage. Pour `i` de 0 à 359, prendre la direction relative `i + 0,5` degrés, une poussée de `35 + 5 × (i mod 3)` N, une orientation du corps de `[0, 37, 90, 180][i mod 4]` degrés et une durée de `3 200 + (137 × i mod 800)` intervalles. Chaque essai commence dans un monde neuf après deux secondes de station.

**Trois mécanismes distincts.** Le [contrôle rapide](reproduction.md#rejouer-les-arrêts) croise les trois directions avec les quatre couples force-durée. Les douze marches et les douze arrêts passent. Les valeurs ci-dessous portent sur les essais de 20 s.

| Cas | Référence | Commande révisée | Modification |
|---|---:|---:|---|
| 24°, 45 N · dernier décollage après coupure | 2,029 s | 0,933 s | Déclencher le pas de freinage avant de rester en bascule sur les talons. |
| 152°, 45 N · dérive maximale | 52,45 mm | 33,37 mm | Lever davantage le premier pied quand il recule et s’écarte à la fois. Le contact commence à 197,5 ms au lieu de 177,5 ms. |
| 168°, 35 N · dérive maximale | 62,44 mm | 16,75 mm | Garder le pied droit chargé et déplacer le gauche quand le point de capture reste entre eux, près du droit. |

**Mouvement au contact.** Reprendre les [quatre essais instrumentés](#contrôle-des-directions-intermédiaires) en suivant le point matériel de chaque contact chargé jusqu’au maximum de dérive. Chaque ligne donne les mêmes valeurs arrondies dans les deux directions. L’appui et la durée de mesure peuvent changer avec la commande.

| Poussée de 20 s | Fenêtre révisée depuis le début de la poussée | Déplacement net au contact, avant → après | Distance cumulée au contact, avant → après |
|---|---|---:|---:|
| 45 N à 152° et 208° | 0,1975 à 0,46875 s | 26,03 → 11,11 mm | 32,67 → 32,18 mm |
| 35 N à 168° et 192° | 19,6925 à 20,11625 s | 21,13 → 9,60 mm | 28,09 → 13,33 mm |

À 152°, le déplacement net diminue fortement, alors que la distance cumulée change de moins de 0,5 mm. Le premier pied bouge encore pendant la réception. À 168°, le pied gauche est déchargé plus tôt. Le [seuil sur le repère du pied](mujoco/mesures.md#dérive-du-pied-et-mouvement-au-contact) reste à 50 mm sur chaque appui entier.

**Rotation du geste.** Sous 45 N pendant 20 s, le [contrôle à quatre orientations](reproduction.md#tourner-le-mannequin-et-la-poussée-ensemble) donne huit marches et huit arrêts validés. Aux orientations 0°, 37°, 90° et 180°, les instants coïncident au pas de 1,25 ms pour une même direction relative. Le premier décollage est à 58,75 ms. À 1°, le deuxième est à 391,25 ms et le dernier à 901,25 ms après la coupure. À 359°, ces deux délais sont de 396,25 et 941,25 ms. La rotation commune et la réflexion gauche-droite sont deux contrôles différents.

**Repartir après GetUp.** À 94°, la référence `b9745a2` compte deux chutes et trois tentatives. La version `2942724` compte un relevage et deux tentatives. Dès `1fb3f71`, une seule tentative suffit. Le [rejeu de treize révisions](evidence/p1/restart.md#pourquoi-deux-tentatives-à-94-dans-le-bilan-antérieur) date cette évolution. Dans les [16 séquences de référence](reproduction.md#repartir-et-prolonger-une-marche), la poussée suivante commence après une seconde calme. Les 16 marches sont continues, les 16 arrêts sont validés et aucune seconde chute ne survient. Le [contrôle de 160 départs](evidence/p1/restart.md#résultats-par-instant) avance la poussée jusqu’au relais, sans réinitialiser.

### Journal des essais

| Étape | Observation | Décision |
|---|---|---|
| Point de départ | Après deux secondes de station, une poussée au torse de 100 N pendant 100 ms fait chuter R29 à 135°, 180° et 225° sur huit directions espacées de 45°. Son déclenchement de pas est limité au secteur avant. | Estimer le déséquilibre horizontal à partir du centre de masse, de sa vitesse et du moment cinétique. Examiner aussi les instants sans prise. |
| Premier essai | Sur les mêmes huit directions, le pied avance en vol et reprend du poids huit fois. Seuls six essais finissent avec une seconde entière de calme. À ±90°, un sursaut tardif dépasse le seuil de vitesse. Certaines tractions à 33 cm produisent un pas opposé à la traction lors du lâcher. | Réduire l’écartement maximal, adoucir la correction près des butées et distinguer l’effort prolongé de l’impulsion. |
| Chutes provoquées | À 120 N pendant 400 ms, huit chutes sur huit sont suivies d’un retour au calme dans le même monde au premier essai. | Réutiliser la commande SLOW de GetUp depuis la pose mesurée au sol. Vérifier la reprise de l’équilibre par une nouvelle poussée. |
| Deuxième appui | Après un grand pas latéral, le pied chargé pouvait décoller de nouveau alors que le corps revenait déjà vers le centre. Dans Chromium, huit poussées successives de 100 N pendant 100 ms ont ensuite donné seize pas sans chute. À 150 ms, huit des 24 essais isolés ont encore provoqué une chute. | Tenir compte de la largeur et du décalage des pieds. Transférer le poids vers le pied avancé avant de rapprocher l’autre. Réexaminer la durée du vol pour les poussées longues. |
| Relais après GetUp | Dans une série intermédiaire de 40 essais, les 40 finissent debout. Deux des huit chutes provoquées demandent pourtant un second relevage, à 135° et 270°. Un tronc vertical peut encore laisser le centre de masse trop en avant. | Contrôler la charge des deux pieds, la vitesse et la position projetée du centre de masse avant de rendre la commande au maintien debout. |
| Effort prolongé | Les premiers pas alternés permettent de suivre la poussée. Au lâcher, poursuivre la même trajectoire de pied peut entraîner une chute du côté opposé. Sur huit directions à 35 N pendant 5 s, le freinage en vol a ensuite permis 11 à 15 pas sous effort et huit arrêts debout. | Freiner le pied libre dès la coupure de la poussée et attendre la charge mesurée. Tester aussi des lâchers à différentes phases du pas. |
| Traction de la main | À 18 cm/s pendant 6 s, la version intermédiaire suit la cible sur huit directions. Elle dépasse parfois une cible qui s’est arrêtée. Un enchaînement dans le navigateur révèle aussi une chute après deux changements de direction. | Suivre la vitesse de la cible pendant le glissement. Distinguer une cible immobile et une force maintenue. Vérifier la posture avant la poussée suivante. |
| Instant du lâcher | Sur six angles entre 60° et 135°, dix instants de coupure et deux intensités de 35 et 45 N, la première marche a donné 20 chutes sur 120. Reculer le pied suiveur a évité ces chutes sur la même grille, avec quatre arrêts encore trop lents. D’autres angles et 50 N font réapparaître des chutes. | Mesurer le déplacement après lâcher et la dérive de chaque pied sous charge. Vérifier les directions obliques durant tout le cycle. |
| Glissement à l’écran | Huit des douze gestes de souris se terminent debout dans la première série. Tirer de 33 cm d’un coup fait parfois tomber le mannequin avant qu’il puisse suivre. | Borner la vitesse horizontale de la cible du ressort. Conserver les trajectoires des essais programmés. |
| Traction continue | Après limitation de la vitesse, les douze gestes passent dans Chromium, à 16 et 33 cm, dans les deux sens, sur le torse et les deux mains. Les 216 essais de simulation à 14, 18 et 20 cm/s, sur 24 directions par point de prise, finissent debout. | Conserver 18 cm/s dans l’atelier. Vérifier aussi les efforts dès la pose de départ, au-dessus du sol. |
| Poussées de 20 s | Lors du réglage du pied suiveur, les 24 angles par intensité à 15, 25 et 35 N donnent une marche puis un arrêt debout. À 45 N, deux chutes persistent à 150° et 210°. | Comparer les cibles de pas calculées avec et sans l’effort appliqué. Vérifier que la marge au lâcher laisse aussi assez de portée pour continuer la marche. |
| Dérive en diagonale | Le suivi de vitesse seul échoue sur six des 72 tractions de 20 s. À 45° sur le torse, la force atteint 137 N malgré la vitesse constante de la cible. | Utiliser aussi l’écart entre le trajet du centre de masse et celui de la prise. Les 72 répétitions portées à 35 s finissent debout. |
| Freinage et départ | Neuf instants de coupure entre 2,50 et 3,19 s, 19 angles de 0 à 180° et deux forces (35 et 45 N) donnent 342 arrêts sans chute dans le banc de réglage. Trois des 72 tractions lancées en vol se terminent en chute. | Limiter la portée par rapport au point de capture sans poussée. Mesurer aussi la composante verticale du ressort au premier contact. |
| Prise au départ | En suivant la descente initiale du centre de masse jusqu’à 0,45 s, les 72 tractions horizontales lancées en vol se terminent debout. Le contrôle Chromium du scénario GetUp signale un chargement de ressources dès l’ouverture. | Préparer le réseau de relevage au premier mouvement libre. Le contrôle du départ connu passe de nouveau, y compris les 14 200 intégrations et la réinitialisation. |
| Balayage à 1° | À 35 N pendant 5 s, les 360 marches restent continues et finissent debout. Dix dépassent le délai de dernier pas ou la dérive admise du pied chargé. À 50 cm de traction programmée, le pied arrière dérive parfois de 7 cm. | Réduire légèrement la portée des pas de marche dans l’axe du corps. Comparer un pas de rattrapage plus long sous traction et un amortissement accru du pied posé. |
| Portée et freinage | Un pas de rattrapage plus long ramène la dérive sous 5 cm sur les vingt tractions de contrôle. Augmenter l’amortissement seul laisse encore cinq dépassements sur quatorze. La portée de marche révisée réduit la dérive maximale à 2,8 cm, avec quatre derniers pas tardifs sur 360. | Garder le pas plus long sous traction et anticiper le freinage quand le centre de masse revient vers les talons. |
| Impulsion prolongée | À 100 N pendant 200 ms, le premier essai fait chuter le mannequin dans 30 des 36 directions. En mesurant la position du point de capture dès la réception et en libérant le second pied si nécessaire, les 72 directions espacées de 5° finissent debout. | N’engager ce second pas qu’après reprise de charge du pied avancé. Refaire le balayage à 1° et contrôler séparément les chutes provoquées. |
| Appui latéral | Élargir le premier pas à 41 cm d’écart donne de bons arrêts sur les chocs longs mais décharge parfois le pied porteur lors d’un choc de 100 ms. | Limiter d’abord l’écartement à 39 cm. Après 100 ms de vol, ajouter progressivement jusqu’à 2 cm si la force persiste. |
| Marche sous 45 N | Après accélération du premier pas et du recul, les 36 directions testées pendant 20 s finissent debout. Sur deux diagonales, la dérive dépasse encore 5 cm d’environ un demi-millimètre. | Réduire la durée du premier pas jusqu’à 175 ms à 45 N. Garder la limite de dérive et répéter les lâchers. |
| Vérification des contacts | À 100 ms de poussée, le test latéral retrouve le premier appui chargé dans les deux sens. La prise de mesure distingue désormais une interruption sous effort d’un pas tardif après le lâcher. | Garder le suivi de l’appui indépendant du message affiché en cas de difficulté du solveur. Exclure les chutes du critère de marche continue. |
| Reprise après une chute | Une station calme après GetUp peut encore laisser les pieds écartés de 39 cm. Dans huit enchaînements, les huit poussées suivantes provoquent alors une deuxième chute. | Garder le pied le plus chargé comme appui pour rapprocher l’autre. Rejouer les huit enchaînements et garder ce cas dans les tests. |
| Réception du premier pas | Après 150 ms de poussée à 100 N, 13 directions sur 360 dépassent les limites d’arrêt malgré une fin debout. | Avancer le départ du second pied quand le point de capture dépasse l’appui chargé de 2,5 cm vers l’avant ou de 3 cm vers l’arrière. Les 360 arrêts passent avec les mêmes critères. |
| Contrôle du 15 décembre | Les [quatre séries à 1°](#contrôle-des-directions-intermédiaires) révèlent 20 dérives et 11 décollages tardifs. À 359°, tourner ensemble le corps et la force change le verdict sans changer le premier pied. | Conserver les seuils. Examiner séparément le premier transfert, l’appui au lâcher et le rapprochement. Comparer les charges dès le deuxième pas en tournant la scène. |
| Origine de l’écart en rotation | À 359° sous 45 N, une rotation commune de 90° change les commandes dès le tout premier intervalle de préparation. La première différence de charge de plus de 0,001 N apparaît à l’indice 165. L’écart atteint 3,67 N au premier intervalle de poussée. | Pendant les 380 premières ms, projeter la correction de cheville et l’inclinaison de hanche dans les axes de départ du mannequin. Garder la préparation de face et les sources historiques de R26 intactes. |
| Freinage près des talons | À 24° après 5 s sous 45 N, le transfert commence 1,244 s après la coupure. Après 20 s, le point de capture reste en arrière, un pas de rattrapage part à 1,229 s et le rapprochement à 2,029 s. | Déclencher plus tôt le rattrapage vers l’arrière. Comparer les lâchers à différentes phases avec la même limite de 1,5 s. |
| Première réception en reculant | À 152° sous 45 N, le premier pied touche le sol à 177,5 ms, alors que sa course horizontale est encore rapide. Réduire la portée de 10 % dans l’axe laisse trois dépassements sur douze directions. | Vérifier ensemble la hauteur du pied libre et la dérive au contact. Une pose plus large aide sous 45 N mais laisse un dépassement à 43 N dans les essais intermédiaires. |
| Choix du pied au lâcher | Sur 230 coupures à 35 et 45 N avec un premier pas élargi, une commande plus précoce vers l’avant réduit la dérive mais provoque deux chutes, à 126° et 130°. Le pied que le contrôleur veut soulever porte alors l’essentiel du poids. | Écarter cette variante. Quand le point de capture reste à l’intérieur des appuis, essayer de conserver le pied chargé comme porteur et corriger avec le pied opposé. |
| Garde du pied en reculant | Lever davantage le pied sur tout le secteur arrière réduit la dérive à 152°. Mais à 180° sur la première seconde, la dérive maximale passe de 16 à 29 mm. | Proportionner la garde supplémentaire à la plus petite des composantes de recul et d’écartement. À 180°, la garde reste alors inchangée. |
| Rechute à 94° | Après le retour de GetUp, le transfert dépasse sa cible de quelques millimètres. Au bout de 1,3 s, la commande annule le transfert puis tente dans le même intervalle de lever le pied qui porte environ 360 N. Le simple retour au centre évite la rechute, mais la poussée suivante fait tomber le mannequin. | Si le point de capture reste entre la cible et l’appui chargé, rapprocher l’autre pied. En cas d’abandon, rétablir aussi la cible centrale et remettre à zéro le délai avant un nouveau pas. Vérifier la marche suivante dans le même monde. |
| Rattrapage V2 · 17 décembre | Les [virages à force imposée](#rattraper-un-virage-sous-poussée-continue) gagnent en stabilité. Trois réussites de la commande initiale deviennent des chutes sur la série réservée. | [Activer le rattrapage par défaut](https://github.com/berenif/LaboratoireHumain/commit/b3f76388e959d49e2ae2d7ed6b187397f64584d4) et garder le témoin sélectionnable. |
| Terrain · 17 décembre | La surface peut changer de hauteur entre le pied porteur et le prochain appui. | [Adapter la garde et la cible du pas](https://github.com/berenif/LaboratoireHumain/commit/e8ce5f6a98fced269247fb87c0c8957579a3023d). Garder le sol plat pour les scénarios de référence. |
| Disque et profil CMU · 18 décembre | Lors d’un quart de tour à 35 N, retirer le guidage au changement de direction n’a pas suffi à éviter une [nouvelle chute](evidence/coordination/steering-protocol.json). | Réserver la commande témoin dès la prise du disque sans aide. [Tester la trajectoire entière](../tests/coordination-replay.test.mjs). |
| Coordination · 20 décembre | Le [profil expérimental](mujoco/coordination.md) et la relecture A/B sont disponibles. La couverture humaine dépend de l’allure et de la vitesse observées. | [Activer le profil au démarrage](https://github.com/berenif/LaboratoireHumain/commit/31ea198b69312db7a9661d52d0de8e89d6c337e5) et vérifier le retour à `Balance` sans déplacer le mannequin. |
| Validation P1 · 21 décembre | Les huit critères de marche sont atteints. La [course](evidence/p1/similarite.md) ne réunit que deux sujets compatibles, même avec les compléments. Les contacts entre segments augmentent sur les 27 tractions. | [Conserver le statut expérimental](evidence/p1/qualification.md). La campagne ne change ni la commande ni les options de départ. |
| Adaptabilité P2 · 21 décembre | Les [sept corps et les intentions](evidence/p2/README.md) réagissent différemment à force égale. | Conserver les réglages P2 dans le panneau d’expériences. |
| Petit compagnon · 22 décembre | [Le corps compact](../web/mujoco/compact.js) devient le choix de départ de l’atelier et de Présence. | Garder le modèle de référence pour les comparaisons CMU et les anciens fichiers sans indication de corps. |

Ces observations de développement ne modifient aucun verdict historique. Les essais à cible de main identique peuvent exercer des forces différentes. Les essais de poussée utilisent la même force prescrite.

## Capacités et limites

| Mode et version | Départ et sollicitation | Observation, preuve et limite |
|---|---|---|
| Passif · 494674c | Pose de départ, gravité, prise ou poussée | Le [test Chromium](../scripts/verify-mujoco-mvp.mjs) cible la manipulation et les contacts. Aucun maintien actif. |
| Équilibre · 265a638 | 10 s debout, poussée au centre du tronc de 15 N pendant 150 ms selon +X, −X ou +Y | [Trois réussites rapportées](experiments/atelier-2026-10.md#double-support-validation) selon les critères propres à ce mode. Journaux locaux absents du clone. Aucun pas testé. |
| GetUp et SLOW · 5dc93fa | Entrée restaurée, chute passive puis référence issue de WEAK. Continuation et poussée calibrée | [Parcours navigateur rapporté](../web/mujoco/local-getup/README.md#complete-live-browser-journey-24-october-2026), 14 200 intégrations. Les entrées sont suivies. L’échec historique `af04325` reste consigné. Aucun relevage général. |
| Rattrapage · R26 | Station de 10 s, ressort à la main, sol horizontal | [Sept PASS sur huit](experiments/reprise-bilan.md). Série non qualifiée. Le choix du côté dépend de la main. |
| Témoins · R27 | Même préparation R26, actions restreintes | À 25 cm, [D01 à D03](experiments/r28-bilan.md) réussissent avec pas, en station et en transfert. Le pas est possible. Sa nécessité reste à établir. |
| Décision · R28, candidat cb2dc0a | Départ commun F04. Ressort ou force prescrite à la main | [H/P10auto, H/P10hold, H/P10transfer](experiments/r28-bilan.md) distinguent pas accepté, station rejetée malgré le retour au calme et transfert en chute à 30 puis 40 N. Le pas commence avant le renforcement. Deux lâchers anticipés à 33 cm font chuter R28. |

## Lâcher R30

Le [protocole](experiments/r30-protocole.md) compare **R29 en pas demandé** à **R30 en pas adaptatif**. Les deux essais de chaque paire partagent les mêmes positions et vitesses à la prise, la course de la cible et l’instant du lâcher. R30 adapte la posture avant la coupure du ressort. La force exercée sur la même main peut donc différer d’un essai à l’autre.

| Série | Paires | Récupérations R29 | Récupérations R30 | Gains R30 | Égalités | Pertes R30 | Non concluantes |
|---|---:|---:|---:|---:|---:|---:|---:|
| [A · développement](experiments/r30-A.csv) | 44 | 16 | 44 | 22 | 16 | 0 | 6 |
| [B · réserve](experiments/r30-B.csv) | 32 | 12 | 32 | 19 | 12 | 0 | 1 |

Les récupérations comptent les essais qui satisfont le critère physique. Les gains, égalités et pertes exigent en plus que les deux trajectoires passent le contrôle d’Euler. Dans la [réserve B](evidence/r30-B.json), R29 chute sur B17 et R30 récupère, mais un intervalle de R29 échoue au contrôle. B17 reste non concluante. La réserve est close.

Le [plan C](experiments/r30-efforts.md) reprend dix cas connus de A pour isoler l’effet de la force. Sur les [vingt historiques rejoués](mujoco/r30.md), R29 automatique et le maintien réussissent chaque fois sans séparation des pieds. R30 récupère 14 fois. La [relecture des six chutes à 33 cm](mujoco/r30.md#chronologie-des-six-chutes-à-33-cm) distingue deux chutes après le lâcher et quatre avant, dont deux non concluantes au contrôle numérique. Cette contre-épreuve ne constitue pas une nouvelle réserve.

Les [deux scénarios de lâcher](mujoco/atelier.md#comparer-deux-lâchers-précoces) appliquent le même déplacement de cible. Le [banc C](mujoco/r30.md#c-à-force-imposée) rejoue les forces mesurées. Les [mesures](mujoco/mesures.md#lire-les-lâchers-r30) distinguent récupération, avance du pied et reprise de charge. Une récupération peut réussir sans pas.

## Décision R29

Le [candidat gelé](mujoco/r29.md) part de F04 et réexamine les deux porteurs en ligne. À 33 cm, il reste en station. Le comparateur avec pas avance de 37,69 mm et se recharge. Le lâcher à 2,20 s pendant ce pas mène à une chute. Dans les [24 paires réservées](experiments/r29-M.md), 24 PASS en station avec R29 contre 12 PASS avec R26 selon le même lecteur R28. La grille de huit directions donne neuf stations acceptées, dix rejets debout et cinq chutes. Aucune preuve de nécessité du pas automatique ni de récupération multi-pas.

Les [évaluateurs renforcés](mujoco/integrite.md) retrouvent les huit verdicts d’origine. La [seconde lecture](experiments/r29-relecture.md) sépare cinématique, charge et consigne. Les registres [R29](evidence/r29.json) et [R26–R28](evidence/README.md) indiquent les sources et les empreintes.

## Témoins R26

Chaque ligne correspond à 12 800 intégrations. Les [preuves originales](evidence/README.md) et la [méthode de calcul](mujoco/mesures.md) permettent de séparer le contrat historique et les observations supplémentaires.

| Cas | Déplacement de cible | Verdict historique | Observation |
|---|---|---|---|
| F01 | 0 | PASS | Station calme |
| F02 | 5 cm gauche | PASS | Station sans pas |
| F03 | 15 cm gauche | PASS | Transfert |
| F04 | 25 cm gauche | PASS | Avance en vol de 63,40 mm |
| F05 | 25 cm droite | PASS | Avance en vol de 63,40 mm |
| F06 | 180 cm gauche | INCONCLUSIVE | Chute observée, intervalle 8504 refusé, rapport exact au seuil ≈ 1,12531668 |
| F07 | 25 cm gauche, lâcher à 1,60 s | PASS | Flexion annulée, séparation pendant 1 028,75 ms dont 503,75 ms sous la phase « Double appui » |
| F08 | 25 cm gauche, lâcher à 2,20 s | PASS | Pose achevée, nouvelle séparation de 330 ms après réception |

Le contrôle de reprise F04 porte sur quatre blocs de traces et la comparaison navigateur sur les 28 positions et 27 vitesses finales du parcours calibré. Les échecs de R26 et R28 restent distincts des [archives manquantes d’octobre](experiments/reprise-archives.md).

La [marche native du 19 octobre](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/experiments/getup-ten-step-video-corrections-2026-10-19.md) utilise une variante du modèle et une commande différente. Les dix pas ne qualifient aucune marche en ligne dans ce navigateur. La [comparaison avec des captures CMU](mujoco/coordination.md) mesure des écarts sur des cycles sélectionnés. Le dépôt ne fournit pas de validation clinique ni d’essais sur téléphone physique.

[Reproduire](reproduction.md) · [Résultats Rapier](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/status-archive.md) · [Index](README.md)
