# État expérimental au 15 décembre 2026

Les essais de marche du 15 décembre utilisent les sources [Équilibre 360° · b9745a2](https://github.com/berenif/LaboratoireHumain/commit/b9745a255073a5271bf64796bbe18d51a4661681), qui incluent le [Duel et le banc à force imposée](https://github.com/berenif/LaboratoireHumain/commit/2f839536715d96df6a24763c022ef8b67d65579d). R26 a rejoint `main` à la [fusion 573a57c](https://github.com/berenif/LaboratoireHumain/commit/573a57c1ea5b75e58bc0afb7752f6f879ec23352). R27 est un diagnostic local. R28 et R29 désignent les candidats étudiés.

L’[atelier](mujoco/atelier.md) propose **Équilibre 360° · GetUp** à l’ouverture. Ses indicateurs, courbes et images échantillonnées sont des aides à la lecture. Les verdicts des campagnes restent ceux des registres.

## Équilibre à 360° et relevage

Le [banc de rattrapage](../scripts/check-balance.mjs) sépare trois résultats. Le mannequin peut rester sur place, déplacer un pied et retrouver deux appuis, ou tomber puis se relever. Une chute suivie d’un relevage reste une chute dans le bilan des pas.

### Résultats en manipulation libre

Essais au sol plat à 800 Hz, après deux secondes de station. Les angles partent de l’avant du corps. Les [commandes et critères](reproduction.md#équilibre-à-360) permettent de répéter chaque balayage. Le contrôle de l’arrêt vérifie aussi la dérive du pied chargé et le délai du dernier pas.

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

Ces observations de développement ne modifient aucun verdict historique. Les essais à cible de main identique peuvent exercer des forces différentes. Les essais de poussée utilisent la même force prescrite.

## Capacités et limites

| Mode et version | Départ et sollicitation | Observation, preuve et limite |
|---|---|---|
| Passif · 494674c | Pose de départ, gravité, prise ou poussée | Le [test Chromium](../scripts/verify-mujoco-mvp.mjs) cible la manipulation et les contacts. Aucun maintien actif. |
| Équilibre · 265a638 | 10 s debout, poussée au centre du tronc de 15 N pendant 150 ms selon +X, −X ou +Y | [Trois réussites rapportées](../web/mujoco/README.md#double-support-validation) selon les critères propres à ce mode. Journaux locaux absents du clone. Aucun pas testé. |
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

Le [Duel d’équilibre](mujoco/duel.md) permet de lâcher en vol et de rejouer les forces observées sur un témoin de maintien. Les [mesures](mujoco/mesures.md#lire-les-lâchers-r30) distinguent récupération, avance du pied et reprise de charge. Une récupération peut réussir sans pas.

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

La [marche native du 19 octobre](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/experiments/getup-ten-step-video-corrections-2026-10-19.md) utilise une variante du modèle et une commande différente. Les dix pas ne qualifient aucune marche en ligne dans ce navigateur. Aucune validation sur téléphone physique ni sur cohorte humaine.

[Reproduire](reproduction.md) · [Résultats Rapier](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/status-archive.md) · [Index](README.md)
