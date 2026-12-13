# Quand faut-il changer d’appui ?

**Revue critique du 13 décembre 2026.** La décision la mieux fondée consiste à tester ce que les deux pieds peuvent encore produire, puis à confronter le temps disponible au temps de décharge, de transport et de reprise de charge de chaque jambe. Un point de capture hors d’une semelle peut justifier une alerte. À lui seul, il ne démontre ni l’impossibilité de rester en place ni la viabilité du pas.

[Modèle mesuré](biomecanique.md) · [Conventions](mesures.md) · [Décideur R28](../../web/mujoco/r28.js) · [Protocole discriminant R29](../experiments/r29-A.json) · [Feuille de route](roadmap.md)

## 1. Quel résultat faut-il expliquer ?

Sur le [banc R28](../experiments/r28-bilan.md), une main subit une traction de 30 N, portée brièvement à 40 N. Le maintien finit debout tout en enfreignant les limites de dérive et de saturation. Le transfert seul mène à la chute. La préparation suivie d’un pas respecte le contrat. Les trois parcours reçoivent la même force en fonction du temps, avec des trajectoires de main différentes. Le pied a déjà décollé lorsque débute le supplément de 10 N. Les témoins atteignent une limite avant la réception. Le gain peut donc provenir de la posture, du transfert, de la coordination pendant le vol ou du placement final.

Il faut distinguer quatre questions.

1. **Possibilité mécanique.** Quelles accélérations peuvent produire les appuis à cet instant avec les moteurs et le frottement disponibles ?
2. **Viabilité future.** Au moins une suite de commandes admissibles permet-elle encore d’éviter la chute, même si la prise est relâchée ?
3. **Utilité expérimentale.** Une politique avec pas fait-elle mieux que les politiques sans pas essayées sur la même entrée ?
4. **Comportement humain.** Dans des conditions comparables, des personnes auraient-elles choisi ce geste, ce pied et ce délai ?

Les essais appariés répondent surtout à la troisième question. Une solution calculée sur un modèle réduit étaye les deux premières dans ses hypothèses. La quatrième requiert des observations sur sujets.

## 2. Ce que montrent les expériences humaines

| Source primaire et situation | Observation | Conséquence pour les essais |
|---|---|---|
| [Horak et Nashner, 1986](https://doi.org/10.1152/jn.1986.55.6.1369), translation du support de longueur variable | Les réponses privilégiant la cheville ou la hanche dépendent de la surface disponible. Les supports intermédiaires produisent des coordinations mixtes. | Réduire expérimentalement l’autorité de cheville par la charge et la position du contact, puis mesurer le relais des hanches et du tronc. Permettre le mélange des actions. |
| [McIlroy et Maki, 1993](https://doi.org/10.1016/0304-3940%2893%2990891-N), pas compensatoires provoqués | L’ajustement postural anticipé typique d’un départ volontaire peut manquer ou varier fortement, notamment face à une perturbation nouvelle. | Séparer l’impulsion préparatoire active de la décharge passive. Le temps de confirmation imposé par le protocole local demeure une convention expérimentale. |
| [Maki, McIlroy et Perry, 1996](https://doi.org/10.1016/0021-9290%2895%2900053-4), plateforme, huit directions, dix jeunes adultes | Dans les réponses avec pas à une déstabilisation latérale, la jambe allégée par la perturbation se déplace dans 96 % des cas. | Inclure la charge initiale et sa dérivée dans le coût de libération. Ne pas convertir cette fréquence en règle universelle. |
| [Mille et coll., 2003](https://doi.org/10.1152/jn.00974.2002), traction inattendue vers l’avant | La frontière de déclenchement du pas se déplace vers les chevilles quand la vitesse de traction augmente, avec des limites et des différences liées à l’âge. | À amplitude finale égale, varier la rampe et décrire la réponse en fonction de l’état du corps. Une courbe de déclenchement observée ne certifie pas une impossibilité dynamique. |
| [Mille et coll., 2005](https://doi.org/10.1016/j.clinbiomech.2005.03.004), tractions latérales à la taille | Les jeunes participants déplacent souvent la jambe initialement chargée. Les personnes plus âgées recourent davantage aux croisements et aux pas multiples, avec davantage de collisions entre membres. | Le choix le plus rapide peut imposer un détour ou un croisement. Comparer les deux jambes à trajectoire accessible et dégagement vérifiés. |
| [Forghani, Preuss et Milner, 2017](https://doi.org/10.1016/j.jelekin.2016.12.003), perturbations du bras | Des réponses musculaires posturales directionnelles apparaissent dès 50 à 110 ms. Le mouvement mécanique se propage différemment des activations musculaires. | Mesurer séparément début de force, réponse logicielle, réponse motrice, transfert de charge puis décollage. Les 251,25 ms au seuil F04 ne sont pas une latence électromyographique. |
| [Forghani, Preuss et Milner, 2017, seconde étude](https://doi.org/10.1016/j.neuroscience.2017.03.062), variation de la largeur de station | Modifier la largeur change les activations des jambes sous perturbation médiolatérale malgré une cinématique de main comparable. L’effet dépend de la direction. | À même main et même effort, déplacer la charge initiale et varier l’écartement. Le point d’application apporte un moment mécanique, le côté de prise ne prescrit pas la jambe. |
| [Avalos, Shah et Rosenblatt, 2026](https://doi.org/10.1007/s00221-026-07328-4), perturbations au sol et en hauteur | L’influence de la menace posturale sur les caractéristiques du pas diffère entre la zone de déclenchement et celle où le pas devient nécessaire selon leur protocole. | Distinguer réponse préférée et nécessité mécanique. Le mannequin ne représente ni peur ni intention. |

La différence entre plateforme mobile et traction à la taille explique pourquoi il serait fragile de choisir a priori la jambe la plus ou la moins chargée. Elle ne permet pas d’isoler l’effet du seul point d’application entre études où changent aussi les sujets, les consignes et le profil d’effort.

### Contrôle neuromusculaire

[Welch et Ting, 2008](https://doi.org/10.1152/jn.01110.2007) ont reconstruit l’activité posturale à partir d’un retour retardé sur la cinématique du centre de masse lors de translations du support. [Jakubowski et coll., 2025](https://doi.org/10.1152/jn.00367.2024) distinguent des composantes temporelles des couples de hanche, de genou et de cheville à quatre amplitudes de translation arrière. La séparation entre réponse mécanique initiale et retour neuronal dépend de l’articulation dans leur modèle. Ces reconstructions laissent plusieurs architectures possibles.

Le mannequin reçoit ses états articulaires et l’effort calculé à la prise à chaque sous-pas. Il n’a ni estimation sensorielle bruitée, ni dynamique musculaire, ni relation physiologique couple–angle–vitesse. Une simulation à 800 Hz n’implique aucune validité neuromusculaire. Pour une variante future, identifier d’abord raideur et amortissement passifs, bornes directionnelles et délai sur une cohorte. Vérifier séparément les paramètres de masse et la capacité articulaire comme dans l’[audit du modèle](biomecanique.md). Comparer ensuite les distributions de latences, efforts relatifs au poids, distances en longueurs de jambe et temps en unités de √(ℓ/g), sur d’autres personnes. Une force mesurée à la main, la consigne autorisant ou interdisant le pas, les forces sous chaque pied et la cinématique du corps entier sont essentielles.

## 3. Du bilan mécanique à un indicateur prédictif

### Efforts et moments autour du centre global

Dans un repère inertiel direct où z pointe vers le haut, c est le centre de masse, h = c_z, m la masse, R la réaction résultante du sol, N = R_z, f la force appliquée au point a et H le moment cinétique autour de c. Chaque point de contact i de position rᵢ transmet Rᵢ. Le modèle pied–plan actuel ne transmet aucun couple ponctuel indépendant.

~~~text
P = m v                            Ṗ = R + f − mg e_z
Ḣ = Σ (rᵢ − c) × Rᵢ + (a − c) × f
p = Σ (rᵢ,xy Rᵢ,z − rᵢ,z Rᵢ,xy) / N
CMP = c_xy − h R_xy / N
~~~

p est le centre de pression au plan z = 0. Le CMP est l’intersection de ce plan et de la droite passant par c parallèle à R. Si N est nul, ces deux points sont indéfinis. Leur différence isole le moment du **sol** autour de c. En posant τ = (a − c) × f, elle vaut ((Ḣ_y − τ_y), −(Ḣ_x − τ_x))/N. Il faut donc retrancher le moment de la main avant d’attribuer cet écart à une action du sol. [Popovic, Goswami et Herr, 2005](https://doi.org/10.1177/0278364905058363) distinguent ces points lors de la marche à plat. [Orin, Goswami et Lee, 2013](https://doi.org/10.1007/s10514-013-9341-4) donnent la matrice qui relie les vitesses généralisées à la quantité de mouvement et au moment cinétique du corps articulé.

En éliminant les forces horizontales du sol, on obtient pour h et N strictement positifs

~~~text
m h c̈_xy = N (c_xy − p) + a_z f_xy − (a_xy − c_xy) f_z + (−Ḣ_y, Ḣ_x).
~~~

Cette identité résume les leviers de [Hof, 2007](https://doi.org/10.1016/j.jbiomech.2005.12.016) autour des appuis, des contre-rotations segmentaires et des efforts externes. Un mouvement interne des bras modifie la répartition des moments et les interactions avec le sol. Les couples internes seuls ne créent aucune impulsion linéaire globale. Une stratégie de hanche ou de bras doit conserver une marge pour freiner ensuite les segments. H est un état, Ḣ un moment résultant. Substituer l’un à l’autre serait une erreur d’unité.

### XCoM, point de capture et DCM

[Hof, Gazendam et Sinke, 2005](https://doi.org/10.1016/j.jbiomech.2004.03.025) proposent le centre de masse extrapolé et sa marge à la frontière de la base d’appui. Leur longueur pendulaire est assimilée ici à la hauteur du centre. Le [pendule inversé linéaire de Kajita et coll.](https://doi.org/10.1109/IROS.2001.973365) impose une contrainte géométrique de mouvement. Dans la réduction horizontale sur sol plat avec h et N constants, on peut écrire

~~~text
ω² = N / (m h)                 ξ = c_xy + v_xy / ω
β = [a_z f_xy − (a_xy − c_xy) f_z + (−Ḣ_y, Ḣ_x)] / N
ξ̇ = ω (ξ − p + β)
ξ(t + T) = p − β + exp(ωT) [ξ(t) − p + β]    si p et β sont constants
~~~

Sans action de la main ni variation de H et avec N = mg, ξ est le point où une pression fixe annule le mode divergent du pendule. [Pratt et coll., 2006](https://doi.org/10.1109/ICHR.2006.321385) étendent le raisonnement à une région de capture en présence d’un volant inertiel. [Englsberger, Ott et Albu-Schäffer, 2015](https://doi.org/10.1109/TRO.2015.2405592) développent une commande tridimensionnelle de la composante divergente du mouvement, ou DCM. La formule scalaire locale ne reproduit pas tout ce contrôleur.

R28 prend ω = √(g/h), néglige Ḣ dans β et divise par mg. Cette approximation est utile à court terme. À hauteur variable, dériver ξ introduit aussi −v_xy ω̇/ω². Remplacer h au fil de l’eau ne suffit pas pour obtenir la capture à hauteur variable étudiée par [Caron, Escande, Lanari et Mallein, 2019](https://doi.org/10.1109/TRO.2019.2923971). Leur optimisation couple position de pression et évolution verticale dans un modèle réduit démontré en simulation.

**Ordre de grandeur local.** Avec h ≈ 0,835 m à la prise F04, ω ≈ 3,43 s⁻¹. Un écart initial de 5 mm sur le mode divergent devient environ 7 mm à 100 ms et 26 mm à 480 ms à paramètres figés. Une traction horizontale de 30 N à 1,25 m représente environ 94 mm de correction de pression pour 400,68 N de poids. L’annulation brutale du terme de main peut dépasser en amplitude toute la correction instantanée disponible à une seule cheville. Ce calcul de sensibilité ne prédit pas la trajectoire après lâcher.

### Marge et faisabilité

La marge de stabilité géométrique est la distance signée de ξ à la frontière de l’enveloppe convexe des points chargés, positive à l’intérieur. Une seconde marge évalue ξ + β. Conserver les deux pour identifier la part de la traction. Pour une enveloppe dégénérée, publier une marge positive serait trompeur. Une projection unique dans le sens de la force peut manquer la sortie latérale ou arrière.

Le [cône des torseurs de contact de Caron, Pham et Nakamura](https://arxiv.org/abs/1501.04719) couple frottement, position de pression et réserve de lacet pour une surface rectangulaire. Les capsules R26 créent des points discrets. Construire plutôt le torseur comme somme des forces aux points mesurés, dans les pyramides locales avec normales positives. Vérifier séparément la transmission aux articulations et le glissement. L’[audit F04](biomecanique.md) montre que des contacts atteignent déjà la frontière de leur pyramide alors que l’ensemble retrouve le calme.

## 4. Prévoir un ou plusieurs changements d’appui

Dans le modèle retenu, le noyau de viabilité est l’ensemble des états depuis lesquels il existe une politique admissible qui reste dans les contraintes indéfiniment, sous les hypothèses fixées de perturbation. Exiger la robustesse à toutes les perturbations d’une famille impose de préciser cette famille et l’information disponible à la commande. La capturabilité en N pas exige de pouvoir s’arrêter en N pas au plus. Une marche viable peut ne jamais s’arrêter.

[Koolen et coll., théorie](https://doi.org/10.1177/0278364912452673) analysent trois modèles réduits. [Pratt et coll., application M2V2](https://doi.org/10.1177/0278364912452762) évaluent la commande sur un robot de membres inférieurs. Une carte échantillonnée donne des succès et échecs de politiques particulières, sous un historique de perturbation. Pour annoncer « plusieurs pas nécessaires », il faudrait à la fois un succès multi-pas et une borne d’impossibilité du pas unique dans le domaine annoncé. À défaut, employer « échec en un pas » ou « récupération observée en plusieurs pas ».

[La planification de Khadiv et coll.](https://arxiv.org/abs/1704.01271) exploite exp(ωT) pour réestimer durée et pose avec une borne sur le décalage entre DCM et pied à l’arrivée. La garantie tient au modèle et à ses limites de temps et de portée. [Daneshmand et coll., 2021](https://arxiv.org/abs/2010.08198) ajoutent une projection de la dynamique du pied libre, les couples et le frottement du porteur dans une commande à horizon variable sur Bolt. [Griffin et coll., 2023](https://arxiv.org/abs/2307.11968) traitent explicitement la portée, la durée de transfert et le croisement sur Nadia en simulation et sur matériel. Leur solution ne lève pas les contraintes de collision du mannequin.

Pour un pied candidat j, le délai jusqu’à l’appui utile inclut décharge, transport **et** reprise de charge. Borner le temps de décharge à partir de la charge mesurée et d’une pente réalisable validée, puis comparer la région atteignable à l’échéance à celle requise pour la capture. L’anticipation doit inclure le mouvement du pied déjà engagé, la largeur restante, l’orientation et le temps de freinage avant contact. Les caps de déplacement du décideur R28 sont des choix de conception. Ils ne constituent pas une carte cinématique des configurations sans collision.

## 5. Comparer les architectures

Les coûts ci-dessous sont structurels. La physique tourne à 800 Hz, soit 1,25 ms par intervalle en temps réel, rendu et collecte mémoire à partager. Les performances publiées sur une machine native ne garantissent pas ce budget dans un navigateur.

| Approche | Hypothèses et résistance aux perturbations | Coût et intérêt WASM |
|---|---|---|
| R26, seuil de force et état sagittal | Bon témoin reproductible. Position initiale, axe monde et choix de pied prescrit réduisent la généralité. | Comparaisons scalaires, puis résolution articulaire dense. À conserver pour mesurer les écarts. |
| R28, pression prédite et comparaison des porteurs | Réagit au bras de levier et à la charge. L’hypothèse de maintien de l’effort rompt au lâcher. | Calcul algébrique très court. Tester plusieurs hypothèses avec les mêmes mesures avant d’ajouter un solveur. |
| Petit programme quadratique de durée et placement | Pendule linéaire, appui connu durant le transport. Peut réagir à une nouvelle traction si du temps reste. Aucun modèle complet de collision. | Deux petits problèmes continus, un par jambe, éventuellement à cadence réduite. Rejeter une solution qui utilise une variable d’écart sur une contrainte physique. |
| Dynamique inverse corps entier et programmes hiérarchisés | [Herzog et coll.](https://doi.org/10.1007/s10514-015-9476-6) montrent sur humanoïde commandé en couple l’intérêt du contrôle de quantité de mouvement, y compris en appui simple. Risque d’incohérence si le contact réel est souple. | Factorisations répétées. Avec huit contacts, le [QP local R28](../experiments/r28-inverse.md) possède déjà 59 inconnues. Priorités strictes à distinguer d’un seul coût pondéré. |
| Commande prédictive linéaire | [Wieber, 2006](https://www.cs.cmu.edu/~cga/ew/wieber-humanoids.pdf) exploite un horizon glissant de contraintes d’appui. Anticipation des changements planifiés, risque d’erreur sur les efforts futurs. | Le coût croît avec les nœuds. Envisager une cadence de planification indépendante du suivi moteur. |
| Hauteur variable ou contacts implicites | Le pendule à hauteur variable traite la poussée verticale. [Esteban et coll., prépublication 2025](https://arxiv.org/abs/2502.15630) utilisent un modèle réduit pour guider un MPC à contacts implicites sur Achilles simulé à 50 Hz. Le calendrier peut évoluer, avec risque de minima locaux. | Problème non linéaire, coût variable. Comparateur hors ligne avant tout portage en temps réel. |
| Régions de pose disjointes | [Xiang, Pant et Hereid, prépublication v2 de 2026](https://arxiv.org/abs/2603.07400v2) réévaluent durée et zones atteignables avec le temps de vol restant sur Digit, en simulation et sur matériel. | Leurs moyennes annoncées de 11,4 et 4,0 ms concernent le planificateur dans deux conditions différentes. Le problème mixte entier serait disproportionné pour le sol plat actuel. |

**Contrôle corps entier à tester si l’allocateur devient limitant.** Résoudre M(q) v̇ + b = Sᵀτ + Jᵀλ + Jₐᵀf + τ_passif. Imposer les six équations non motorisées, les bornes moteurs et les pyramides positives avant les objectifs de quantité de mouvement, de trajectoire et de posture. Comparer la charge prévue à la charge obtenue après résolution de MuJoCo, point par point. La dynamique du pied comprend J̇v. Contraindre une accélération dans le calcul d’une référence ne doit jamais verrouiller le pied dans le moteur.

### Quatre implémentations de référence examinées

Lecture du code et des dépôts, sans exécution de leurs bancs ni importation de dépendances. Les liens désignent des branches publiques ou des archives, dont la version peut évoluer.

- [Reactive Planners, formulation](https://github.com/machines-in-motion/reactive_planners/blob/master/src/dcm_vrp_planner.cpp) et [exécution](https://github.com/machines-in-motion/reactive_planners/blob/master/src/dcm_reactive_stepper.cpp). La première calcule des bornes exponentielles, pondère pose, temps et décalage, puis expose quatre variables d’écart. La seconde estime une durée minimale et utilise le temps restant pour actualiser la trajectoire. Enregistrer ces écarts évite de confondre convergence et faisabilité.
- [Contrôleur HRP-4 de Caron](https://github.com/stephane-caron/lipm_walking_controller/blob/master/src/Stabilizer.cpp). Le stabilisateur expose séparément les coûts du torseur total, des couples de cheville et de la répartition de charge. Reprendre cette séparation pour attribuer les saturations. Le dépôt original est archivé.
- [TSID, formulation accélérations et forces](https://github.com/stack-of-tasks/tsid/blob/master/src/formulations/inverse-dynamics-formulation-acc-force.cpp). Les tâches de mouvement, de force et de régularisation des contacts sont assemblées à part. Les efforts externes mesurés entrent dans les lignes motorisées et libres. Une transposition demanderait de vérifier le signe et la base des jacobiens MuJoCo.
- [MuJoCo MPC, échantillonnage](https://github.com/google-deepmind/mujoco_mpc/blob/main/mjpc/planners/sampling/planner.cc). Des copies de données physiques et des simulations de politiques candidates sont utilisées pour choisir les actions bornées. Intérêt comme oracle limité hors ligne. Compter chaque intégration prédictive et son coût mémoire avant d’envisager l’exécution interactive.

## 6. Contre-revue indépendante du choix

La critique a été transmise au développement à partir du code R28 et des résultats antérieurs, avant la comparaison R29. Elle porte sur l’attribution des causes et sur les conditions susceptibles de faire rejeter une recommandation.

| Proposition | Objection vérifiable | Expérience discriminante |
|---|---|---|
| Déclencher dès que la pression de capture sort du support | La projection R28 n’évalue qu’une direction. À l’inverse, les neuf témoins en station de la [série B](../experiments/r28-dcm.md) gardent une pression intérieure aux quatre instants retenus, mais deux échouent aux autres critères. | Évaluer la marge géométrique en 2D et la réserve de cheville séparément. Publier les faux positifs et les faux négatifs hors réglage. |
| Le score de couple choisit le meilleur pied | Dans [R28](../../web/mujoco/r28.js), le terme de couple de chaque candidat vaut mg × abs(mx − 0,032). Il est identique des deux côtés et s’annule dans la différence. La réserve bilatérale utilise une charge estimée. | Comparer chaque option à sa normale mesurée, à sa propre capacité, au délai de décharge du pied opposé et à une largeur réalisable. Tester une asymétrie initiale où la main reste la même. |
| Le supplément de 10 N prouve qu’il fallait avancer | La préparation a déjà changé les couples et la vitesse avant réception. La force est égale, le moment et le travail peuvent différer. | À partir d’histoires identiques jusqu’au décollage, opposer pose sur place et avancée. Conserver la règle des 30 mm pour le geste et publier à part le retour au calme. |
| Il faut prolonger la traction dans la prédiction | Sur les [29 trajectoires B sans défaut numérique](../experiments/r28-dcm.md), à 100 ms avant lâcher le terme de main donne 2,61 mm d’erreur moyenne contre 5,14 mm à ξ constant. Sur les fenêtres franchissant le lâcher, 4,94 contre 4,92 mm. | Prévoir simultanément maintien et disparition de l’effort à 80–100 ms, sans donner au décideur l’instant réel du lâcher. Rapporter l’erreur par événement et par trajectoire. |
| Le solveur le plus complet devrait régler la décharge | La [variante inverse R28](../experiments/r28-bilan.md) converge mais demande parfois une normale quasi nulle là où le moteur donne encore 81,68 N. La compensation des bras change aussi entre variantes. | Conserver la même compensation et le même état avant de comparer deux répartiteurs. Mesurer l’écart d’effort, les dépassements de couple et le coût p99. |
| Après l’engagement, terminer toujours le même pas | Le témoin mémorise sa première décision et l’engagement en début de transfert. La présence d’une main saisie n’implique pas que la force continue. | Réévaluer le choix tant que le pied porte encore. Après décollement, borner la correction par le temps restant et vérifier l’appui réel après réception. Tester lâcher, inversion et seconde traction. |

**Recommandation expérimentale.** Conserver d’abord le calcul de couples éprouvé et comparer un petit nombre d’actions explicites. Suivre en continu la marge arrière comme la marge avant, les charges et la durée de saturation. Une action reste candidate tant que ses contraintes sont compatibles avec les mesures. Si toutes échouent, signaler « hors capacité des actions évaluées ». Réserver le terme de chute observée aux événements physiques et le statut non concluant aux défauts d’intégrité ou de calcul. Porter un nouvel optimiseur dans le navigateur seulement après un bénéfice apparié sur des cas réservés. Ces recommandations et les capacités effectivement démontrées du [projet](../status.md) ont des niveaux de preuve différents.

## Portée de la recherche

Revue ciblée, sans méta-analyse. Les recherches ont croisé les notices PubMed, les publications et manuscrits d’auteurs en robotique, les prépublications identifiées comme telles, les sources C++ et la documentation [MuJoCo 3.17.0](https://mujoco.readthedocs.io/en/3.17.0/computation/index.html). Les observations humaines tirées de résumés publics sont limitées aux résultats qui y sont décrits. Aucun seuil clinique, aucune estimation de population et aucune équivalence des délais entre études n’en sont déduits. Aucun jeu de données humain apparié à la traction F04 n’a servi à cet audit.
