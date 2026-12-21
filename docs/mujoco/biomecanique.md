# Quel corps se trouve derrière les 21 moteurs ?

**Verdict du 13 décembre 2026.** La répartition inertielle du mannequin R26 reproduit celle de solides homogènes. Son pied, sa force et sa coordination demandent une validation distincte avant toute comparaison à l’humain. Un point essentiel pour la décision d’appui est la différence entre la longueur visible du pied, la région en contact et la part de cette région accessible avec 20 N·m à la cheville.

[Tableaux numériques complets](anatomie.json) · [Calcul et assertions](../../scripts/r29-anatomie.mjs) · [Cadre scientifique](science.md) · [MJCF source](../../rust/crates/model/data/getup-humanoid.xml) · [Bilan R26](../experiments/reprise-bilan.md)

## Objet et reproduction

Les valeurs de cette page décrivent le modèle d’origine. La [comparaison P2](../evidence/p2/README.md#effet-de-la-morphologie) modifie séparément les dimensions des segments, les proportions ou la masse avant compilation. Les poids GetUp et le guidage CMU restent désactivés pour les variantes.

Le [constructeur du paquet](../../scripts/build-mujoco-mvp.mjs) retire des inclusions et matériaux de présentation. L’audit porte sur le XML ainsi produit et les tableaux effectivement compilés par MuJoCo WASM 3.17.0, avec gravité de 9,81 m/s² vers −Z, intégrateur Euler, période de 1,25 ms. La racine du torse est libre et les 21 pivots commandés occupent les vitesses 6 à 26. Les 28 coordonnées comprennent un quaternion. Les paramètres des anciennes variantes Rapier ou des essais natifs de marche ne participent pas au calcul.

Depuis la racine, après installation des dépendances, la deuxième commande suffit pour le contrôle statique. La troisième ajoute le diagnostic des sept blocs de fin de F04 si la série locale est présente. Un autre répertoire F04 peut lui être substitué.

~~~sh
npm run build
node scripts/r29-anatomie.mjs
node scripts/r29-anatomie.mjs ../integrite/serie/F04
~~~

Le JSON conservé vient des originaux F04 de la revue du 13 décembre. La réexécution sur la nouvelle série a donné le même objet, empreintes des sept blocs comprises. L’outil lit des copies hors ligne, recalcule la cinématique et les contacts géométriques, puis utilise les forces archivées. Il exécute zéro intégration. Le contrôle [d’intégrité](integrite.md) reste distinct. Le script s’arrête si le XML change, si l’identité des moteurs ou la structure attendue échoue, ou si les propriétés de masse ne se reconstruisent pas. Les nombres du rapport sont arrondis à onze chiffres significatifs.

## Masse, centres et inerties

Masse totale lue dans le moteur, **40,84402122 kg**, poids **400,67985 N**. Les coordonnées du centre sont locales au corps. Les inerties principales sont données au centre du solide. Le tableau regroupe les homologues sans additionner leurs masses. Les signes suivent l’ordre droit puis gauche. Le [JSON](anatomie.json) donne pour chacun l’orientation du repère inertiel en quaternion w, x, y, z.

| Corps | kg par corps | % de la masse | Centre local en mm | Moments principaux en 10⁻³ kg·m² |
|---|---:|---:|---|---|
| Torse | 5,854 | 14,33 | −3,86 / 0 / −46,37 | 51,274 / 31,967 / 31,149 |
| Tête | 3,054 | 7,48 | 0 / 0 / 0 | 9,894 / 9,894 / 9,894 |
| Taille basse | 2,262 | 5,54 | 0 / 0 / 0 | 9,853 / 9,853 / 3,746 |
| Bassin | 6,616 | 16,20 | −20 / 0 / 0 | 52,318 / 52,318 / 24,322 |
| Cuisse × 2 | 4,752 | 11,63 | 0 / ±5 / −170 | 74,952 / 74,952 / 8,227 |
| Jambe sous le genou × 2 | 2,756 | 6,75 | 0 / 0 / −150 | 32,608 / 32,608 / 3,190 |
| Pied × 2 | 1,131 | 2,77 | 35 / ∓10 / 0 | 6,446 / 5,944 / 0,903 |
| Bras × 2 | 1,661 | 4,07 | 80 / ∓80 / −80 | 15,906 / 15,906 / 1,286 |
| Avant-bras × 2 | 0,961 | 2,35 | 90 / ±90 / 90 | 8,402 / 8,402 / 0,450 |
| Main × 2 | 0,268 | 0,66 | 0 / 0 / 0 | 0,172 / 0,172 / 0,172 |

**Contrôle indépendant de la formule d’inertie.** Le calcul récupère les extrémités et rayons compilés puis reconstruit les volumes à 1 000 kg/m³, valeur par défaut du [MJCF](https://mujoco.readthedocs.io/en/3.17.0/XMLreference.html#body-geom). Pour un cylindre de longueur ℓ et masse C, fermé par deux hémisphères de rayon r et masse totale S, les moments sont

- I∥ = (C/2 + 2S/5) r².
- I⊥ = C(3r² + ℓ²)/12 + S(2r²/5 + ℓ²/4 + 3rℓ/8).

Le tenseur orienté vaut I⊥ Id + (I∥ − I⊥) uuᵀ pour l’axe unitaire u. La somme au centre composite ajoute m(‖d‖² Id − ddᵀ) pour chaque décalage d. La comparaison à R diag(I) Rᵀ dans le monde donne des écarts absolus maximaux de 3,56 × 10⁻¹⁵ kg, 2,23 × 10⁻¹⁶ m et 4,43 × 10⁻¹⁷ kg·m². Les 16 triplets sont positifs et respectent les inégalités triangulaires.

Cette cohérence interne inclut le recouvrement des deux capsules du pied dont les volumes sont additionnés. La densité uniforme est une hypothèse géométrique. Une calibration sur des personnes demanderait des repères anatomiques compatibles, des centres et rayons de giration mesurés et une population explicitée, comme le souligne le problème de changement de repères étudié par [de Leva, 1996](https://doi.org/10.1016/0021-9290%2895%2900178-6).

## Dimensions et articulations

Au repos XML, l’enveloppe verticale mesure **1,5655 m**. La tête culmine à 1,780 m dans le monde car le point inférieur de la semelle démarre à **214,47 mm au-dessus du sol**. Le centre global initial est à (17,47 / 0 / 1 067,27) mm. À la saisie de F04, après 10 s de simulation, il est à (−35,02 / 0 / 834,91) mm et son abscisse relative aux origines de pied vaut −17,99 mm. Utiliser l’état après établissement pour les paires de contrôle. Le démarrage comporte sa propre réception.

Les distances entre pivots au repos valent 383,13 mm de la hanche au genou, 330,00 mm du genou à la cheville Y, 311,77 mm de l’épaule au coude et autant du coude au centre de la main. Les hanches sont séparées de 200 mm, les épaules de 340 mm. Les axes X et Y de cheville passent respectivement 40 et 80 mm au-dessus de l’origine du pied. La tête est solidaire du torse, chaque sphère de main de son avant-bras. Il manque notamment cou mobile, poignets, doigts, orteils et une troisième rotation propre à l’épaule.

| Pivot, axes locaux avant normalisation | Bornes en degrés | Pic moteur absolu en N·m | Raideur K | Amortissement D |
|---|---|---:|---:|---:|
| Abdomen Z, Y, X | −45…45, −75…30, −35…35 | 40, 40, 40 | 8, 4, 4 | 2 |
| Hanche X, Z, Y, axes X et Z inversés à gauche | −25…5, −30…25, −110…20 | 40, 40, 120 | 4, 4, 8 | 2 |
| Genou −Y | −160…2 | 80 | 1 | 0,2 |
| Cheville Y puis (1, 0, 0,5) | −20…45, −50…50 | 20, 20 | 6, 3 | 0,2 |
| Épaule D (2, 1, 1), (0, −1, 1) | −85…60 sur les deux | 20 | 1 | 0,2 |
| Épaule G (2, −1, 1), (0, 1, 1) | −60…85 sur les deux | 20 | 1 | 0,2 |
| Coude D (0, −1, 1), G (0, −1, −1) | −90…50 | 40 | 0 | 0,2 |

Unités de K et D en N·m/rad et N·m·s/rad. Inertie ajoutée de 0,01 kg·m² par pivot. Les axes obliques sont normalisés et suivent la chaîne. En particulier, agir sur la cheville X produit aussi une composante de lacet. Les bornes MJCF ont une dynamique de contrainte souple, un dépassement reste mesurable.

Le moteur direct donne τ = gear × u pour −1 ≤ u ≤ 1, sans état d’activation. Les termes passifs −K(q − q₀) − D q̇ sont séparés du budget moteur. Il manque les différences entre raccourcissement et allongement, la dépendance de la force maximale à la posture et à la vitesse, le délai de recrutement et la fatigue. Une variante physiologique pourrait reprendre les mesures articulaires d’[Anderson, Madigan et Nussbaum, 2007](https://doi.org/10.1016/j.jbiomech.2007.03.022) après transformation des axes et contrôle des unités. Elle devrait conserver un fichier, une identification et des essais séparés.

## Contacts et réserve réelle

Chaque pied associe deux capsules de rayon 27 mm dont les axes vont de x = −70 à +140 mm. L’enveloppe extérieure atteint 264 × 114 mm. À la saisie F04 les quatre contacts du pied droit sont à x ≈ −70 et +140 mm, avec 75,36 N sur chacun des deux points arrière et 24,81 N sur chacun des deux points avant. Les deux pieds portent chacun 200,34 N. Leur cheville Y développe alors −4,49 N·m.

L’ordre de grandeur 20/Fz représente un bras de levier statique, soit environ 100 mm sous la demi-charge et 50 mm sous le poids entier. Dès l’appui simple cette valeur est bien moindre que les 140 mm disponibles vers l’avant au départ. Le poids du pied, la réaction tangentielle à distance de la cheville, les termes passifs et l’accélération modifient ce calcul. Pour autoriser un pas, évaluer le moment demandé dans le repère du pivot et le couple déjà mobilisé.

- À priorité égale le [mélange des paramètres de contact](https://mujoco.readthedocs.io/en/3.17.0/modeling.html#contact-parameters) retient les maxima de dimension et de frottement. Le corps déclare 1 et 0,7, le plan 3 et 1. Les 33 884 points chargés de F04 ont bien une dimension 3 et μ₁ = μ₂ = 1. Réduire uniquement le frottement de la semelle à 0,5 laisserait μ effectif à 1. Le premier contact donne solref = (0,0175, 1) et solimp = (0,9, 0,97, 0,002, 0,5, 2).
- Dans la base de contact de la pyramide, ρ = (|Ft₁|/μ₁ + |Ft₂|/μ₂)/Fn. Sur F04, 378 observations ponctuelles d’au moins 1 N atteignent ρ ≥ 1 − 10⁻⁸, aucune ne dépasse 1 + 128 ε machine. Cette proximité concerne un point et un instant. Le moment de lacet global dépend des bras des forces tangentielles. Il n’y a aucun couple de torsion indépendant au point. Le calcul euclidien de friction seul peut masquer la saturation.
- Sur trois copies statiques de la saisie à 0°, 45° et 90°, les huit bases de contact ramenées dans le repère original coïncident à 3,2 × 10⁻¹⁶ près. Ce contrôle isole l’orientation des tangentes du plan et des capsules. Il ne valide ni le contrôleur ni le mouvement complet en rotation.
- Tous les masques de collision valent 1, sans paire prédéclarée ni exclusion explicite. Le [filtrage de MuJoCo](https://mujoco.readthedocs.io/en/3.17.0/computation/index.html#collision-detection) écarte 7 des 171 paires internes de géométries appartenant au même groupe soudé et 22 entre parent et enfant. Il reste 142 paires candidates avant examen spatial. Les contacts internes éventuels entre géométries corporelles sont de dimension 1. Aucun contact interne retrouvé au cours des 4 800 instantanés F04. Ce résultat ne garantit ni absence d’intersection des voisins filtrés ni faisabilité d’un pas croisé.

## Glissement et chronologie de F04

Pour chaque point sous un pied portant au moins 1 N, on repère le point matériel correspondant dans le pied à t, puis on calcule son déplacement horizontal à t + Δt, pondéré par la fraction de charge du point à t. Le trajet somme les normes, le déplacement net somme les vecteurs. L’approximation suit les points instantanés de contact souple. Elle ne suit ni le centre de pression ni une marque de peinture unique.

| Pied | Trajet cumulé | Déplacement net X / Y |
|---|---:|---:|
| Droit, porteur | 12,47 mm | +0,22 / −0,93 mm |
| Gauche | 16,92 mm | +16,30 / +0,14 mm |

Le pied gauche cumule 6,26 mm avant sa séparation et 10,66 mm après son retour. Le vol principal occupe [1 365, 2 124[ à partir de la saisie. Les glissements sous charge s’ajoutent donc au mouvement observé pendant le vol. La garde minimale du pied sur la fenêtre vaut −0,868 mm, cohérente avec l’existence de contacts souples.

Les positions et vitesses archivées reconstruisent exactement les relevés de centre de masse et de vitesse, et les 21 commandes restituent les couples enregistrés. Pour les 4 799 intervalles dont les deux états sont dans les blocs, l’erreur cumulée ΔP − ∑FΔt vaut (+60,0 / −87,4 / −158,1) µN·s. L’équivalent en moment cinétique autour du centre global vaut (+23,0 / −38,3 / −9,7) µN·m·s. Les forces incluent le poids, les contacts de sol et l’effort au centre de la main. Le poids ne produit aucun moment au centre global.

**Contre-épreuve de synchronisation.** Même fenêtre intérieure de 4 798 intervalles. On décale uniquement la série d’efforts dans le calcul de l’impulsion. La moyenne quadratique est celle de la norme du résidu vectoriel par intervalle.

| Efforts associés à [i, i+1[ | Résidu linéaire en µN·s | Résidu angulaire en µN·m·s |
|---|---:|---:|
| i − 1 | 2 288,71 | 724,65 |
| i | **17,03** | **5,89** |
| i + 1 | 2 289,44 | 724,44 |

L’alignement courant réduit l’erreur de plus de deux ordres de grandeur. Les réactions du dernier intervalle restent les seules disponibles pour la commande suivante. Ces bilans discrets impliquent une géométrie variable et une intégration de premier ordre. Leur résidu ne remplace pas le test numérique R26. Le verdict F06 demeure séparé.
