# Mesurer un changement d’appui

[Protocole R26](../experiments/reprise-protocol.md) · [Calcul numérique](../experiments/reprise-numeric.md) · [Hypothèses initiales](../experiments/reprise-recherche.md) · [Protocole R28](../experiments/r28-protocol.md) · [Preuves](../evidence/README.md)

## Repères, grandeurs et temps

Dans la pose de référence, +X pointe vers l’avant, +Y vers la gauche et +Z vers le haut. Corps 7 et 10 pour les pieds droit et gauche, 13 et 16 pour les mains droite et gauche. Dans les traces R26, `L` est la normale du porteur désigné et `F` celle du pied opposé. Sur F04, le porteur est le pied droit. Les réactions positives sont en newtons. Les moments sont en N·m et les impulsions en N·s.

- Le centre de masse global est `c = Σ mᵢ rᵢ / Σ mᵢ`. Sa vitesse est celle du sous-arbre complet. Avant la saisie, `cₓ − (x₇ + x₁₀)/2` vaut −17,99 mm pour R26 et +52,49 mm pour R0-main. L’écart de 70,48 mm compromet une attribution directe du succès au pas. Pour comparer une décision, partir d’un état commun, mémoire et historique de contacts compris.
- L’origine d’un pied est la position de son corps rigide. La garde de la semelle entière prend le minimum sur toutes ses capsules du point terminal le plus bas moins le rayon. Une variation de l’origine inclut l’effet de la rotation. Le glissement exige la vitesse tangentielle du point matériel chargé, `v + ω × (p − r)`, intégrée durant le contact. Distinguer distance cumulée et déplacement net.
- Lors d’une prise, `f = borne₁₈₀(120 (cible − p) − 12 (p − p₋)/h)`. La borne porte sur la norme. Le moment en O est `(p − O) × f`. Une cible de 25 cm n’impose aucune force précise. Une force identique à la main n’impose ni le même moment ni le même travail `Σ fᵢ · (pᵢ₊₁ − pᵢ)`.
- [MuJoCo](../../web/mujoco/engine.js) intègre à `h = 1/800 s` dans ces essais. L’intervalle `n` part de l’état à `nh`. La commande, la pose, le contact résolu et la force du journal se rapportent au début. La vitesse intégrée et `nextROM` se rapportent à la fin. La commande disponible à l’instant suivant lit donc les réactions de l’intervalle précédent. L’écran peut manquer des transitions.
- Dans le banc R26, `i = n − 8000`. La prise commence après 10 s et les intervalles sont demi-ouverts. La trajectoire complète en compte 12 800. Une reprise à `n = 9600` ne contient que les 3 200 derniers. Les synthèses décimées ne suffisent pas à certifier une durée.

## Interpréter le sol et le mouvement

Pour des forces ponctuelles sur sol horizontal, le centre de pression au plan z = 0 vaut `Σ(pₕ Fz − pz Fₕ) / ΣFz`. L’indice h désigne ici les composantes horizontales. Le calcul est indéfini en l’absence de charge. Il faut inclure les moments de contact supplémentaires si le modèle en transmet. L’impulsion externe, gravité comprise, se compare à `m Δv`. Le moment cinétique autour du centre de masse varie selon la somme des moments extérieurs en ce point. Un résidu peut provenir de la discrétisation et du traitement implicite de l’amortissement.

Pour un pendule à hauteur constante sur sol plat, `ω₀ = √(g/cz)` et `ξ = cₕ + vₕ/ω₀`. La distance signée à la frontière de l’enveloppe convexe des contacts chargés est positive à l’intérieur. Une projection dans une seule direction ne donne qu’une marge sur cet axe. R28 ajoute `β = (pz fₕ − (pₕ − cₕ) fz)/(mg)` à ξ pour approcher la pression nécessaire sous traction. La hauteur, la variation du moment cinétique et la disparition de l’effort au lâcher limitent cette approximation. Voir les [erreurs observées](../experiments/r28-dcm.md).

## Seuils par usage

| Usage | Condition |
|---|---|
| Interface | Étiquette « Deux pieds » si chaque charge atteint 3 N et aucun autre corps n’atteint 3 N. Une phase « Double appui » ne certifie aucune charge. |
| Équilibre 360° · GetUp | Le [banc de marche](#lire-une-marche-en-mode-360) distingue le pas mesuré, la progression sous effort, l’arrêt et le retour au calme après chute. |
| R26, après établissement | Inclinaison du tronc <20°, aucun contact non plantaire >0,1 N, porteur sous 1 N pendant moins de 20 intervalles contigus, saturation continue inférieure à 200 intervalles. Dérive du porteur depuis la prise <25 mm. |
| Transfert R26 | Sur 400 intervalles, progression ≥5 mm vers le porteur en monde et en relatif, vitesse terminale dans ce sens ou nulle, inclinaison finale ≤ initiale, norme angulaire ≤0,2 rad/s. Hausse de la charge moyenne du porteur sur 40 échantillons et majorité de la charge. |
| Avant flexion R26 | Pied à libérer <15 N et porteur >100 N pendant au moins 75 ms. Durée de transfert au plus 2,3 s. |
| Vol et déplacement R26 | Garde strictement positive et charge <1 N. Garde ≥8 mm pendant au moins 50 ms, avance ≥30 mm au cours d’un même vol continu. Flexion ≤0,7 s, avancée ≤0,6 s et pose ≤0,8 s. |
| Réception et calme R26 | Charge reçue >30 N pendant au moins 50 ms, retour ≤0,6 s. Pendant au moins la dernière seconde après lâcher, deux charges >30 N, tronc <0,2 rad, vitesse du centre de masse <0,03 m/s. |
| GetUp · Départ connu | Autre horloge et [autres critères](../../web/mujoco/local-getup/cycle.js). En observation, réception bilatérale à ≥3 N par pied, au moins 80 % du poids total, aucun autre appui à 3 N. Le calme final inclut tête >1,4 m, tronc <20°, vitesse <0,05 m/s et norme angulaire <0,5 rad/s pendant 40 échantillons. |
| Audit Euler | Avec D diagonal des amortissements et s les forces lisses, `(M+hD) Δv = h (s+Jᵀλ)`. Le contrôle compare chaque erreur de vitesse à `128 ε max(1, abs(vᵢ))`. La tolérance de convergence du solveur de contact est distincte. F06 dépasse le seuil à l’intervalle 8504, composante 8. |

Pour le [lecteur R26](../../scripts/reprise-verdict.mjs), les phases participent à la qualification du pas. Le [lecteur R28](../../scripts/r28-verdict.mjs) infère l’action depuis les traces, vérifie le freinage et projette l’avance sur la traction initiale. La [contre-lecture](../../scripts/r28-blind.mjs) reconstruit le côté porteur et le lâcher à partir des charges et de l’effort.

## Lire une marche en mode 360°

Le [banc](../../scripts/check-balance.mjs) suit les pieds à 800 Hz dès le début de la sollicitation. Le champ `steps` contient les pas mesurés à partir des contacts. Le compteur `reportedSteps` vient du contrôleur et peut inclure des gestes antérieurs dans un enchaînement. Les [images de l’atelier](enregistrement.md) peuvent manquer un contact bref.

| Question | Critère du banc |
|---|---|
| Le pied a-t-il fait un pas ? | Pendant la séparation, garde positive, charge < 1 N et pied opposé au-dessus de 1 N. La garde doit atteindre au moins 8 mm pendant 50 ms consécutives. Entre le premier et le dernier intervalle en vol, le déplacement horizontal doit atteindre 30 mm. Le pied doit ensuite reprendre plus de 30 N pendant 50 ms consécutives. |
| Un pas va-t-il dans le sens demandé ? | `headingStep` exige au moins un pas dont la projection sur l’axe de l’effort atteint 20 mm et dont la direction s’écarte de 45° au plus de cet axe. |
| La marche est-elle continue ? | `walking.continuous` exige l’alternance des pieds et au moins quatre pas avec une avance projetée ≥ 20 mm. Au plus 1,5 s sépare ces décollages, en comptant aussi l’attente initiale et le temps jusqu’au lâcher. À la coupure, le centre de masse doit avoir avancé de 20 cm et chaque pied de 10 cm au moins. Une chute, un relevage ou un autre appui sous effort interrompt la marche. Un pas engagé avant le lâcher peut se terminer après. |
| Le mannequin finit-il au calme ? | `steady` exige une dernière seconde entière avec la tête au-dessus de 1,40 m, le tronc à moins de 0,2 rad, la vitesse du centre de masse sous 0,03 m/s et plus de 30 N par pied, sans autre appui ni relevage en cours. |
| L’arrêt est-il validé ? | `stop.ok` exige le calme final et exclut toute chute, tout relevage ou appui autre que les pieds depuis le début de la sollicitation. Après la coupure, l’excursion horizontale du centre de masse reste ≤ 35 cm et le dernier pas mesuré doit commencer dans les 1,5 s au plus. La dérive du repère de chaque pied sous charge continue > 30 N reste ≤ 5 cm sur l’essai et sur la période après coupure. Un pivot peut déplacer ce repère. |

**Exemple à 24°.** Sous 45 N pendant 20 s, le mannequin marche puis retrouve le calme. Avec `b9745a2`, le dernier décollage intervient 2,029 s après la coupure. La ligne donne donc `walking.continuous=true`, `steady=true` et `stop.ok=false`. Avec le [freinage intermédiaire `2942724`](../status.md#contrôle-du-freinage), le dernier décollage intervient à 0,933 s et les trois champs sont vrais. Dans le [test à deux angles](../reproduction.md#vérifier-le-freinage-à-deux-angles), lire `stop.lastLift` en secondes par rapport à la coupure. Une valeur négative situe le dernier décollage avant celle-ci. La valeur `null` indique qu’aucun pas n’a été mesuré.

### Course sous traction libre

En course, les deux semelles peuvent quitter le sol ensemble. Pour une traction libre continue, le [compteur de l’atelier](../../web/mujoco/balance-meter.js) accepte aussi un appui opposé au-dessus de 30 N pendant au moins 50 ms consécutives au cours de la séparation. Les critères de garde, de déplacement et de reprise de charge restent les mêmes. Les essais guidés et le disque gardent la règle d’appui continu.

Le bilan indique la vitesse horizontale maximale du centre de masse et le nombre de suspensions pendant la prise. Après le premier appui, il faut que les deux semelles soient dégagées et les deux charges sous 1 N pendant au moins 20 ms. La mention **Course** décrit la phase demandée par la commande. Le [test de course](../../tests/pull-gait.test.mjs) mesure aussi la vitesse moyenne dans la direction du geste et vérifie l’alternance des pieds.

La [comparaison CMU](coordination.md#lire-les-écarts-aux-captures-cmu) classe chaque foulée d’après la suspension observée et calcule sa vitesse à partir du déplacement horizontal du centre de masse entre deux poses du même pied. La consigne de traction, la pointe de vitesse du bilan et la vitesse sur une foulée sont trois grandeurs distinctes.

### Mouvement du corps au repos et en marche

Pour la [station et la marche coordonnées](../status.md#station-et-marche-coordonnées), mesurer le transfert latéral avec `cᵧ − (y₇ + y₁₀)/2` et les normales de chaque pied, après la première réception. Un transfert peut changer la jambe la plus chargée sans qu’aucun pied ne décolle.

Pour une marche de face, comparer les différences `x₁₀ − x₇` et `(x₁₃ − x₁₁) − (x₁₆ − x₁₄)`. Des signes identiques indiquent que le bras opposé accompagne la jambe avancée. Les positions des poignets sont mesurées par rapport à leurs épaules pour séparer le balancement des bras du déplacement d’ensemble. Le [test de coordination](../../tests/balance.test.mjs) compte les intervalles pendant lesquels les pieds sont décalés de plus de 55 mm. Il compare aussi le signe des rotations du torse et du bassin autour de la verticale.

Pour le changement de direction, partir deux fois du même état. Comparer les positions du pied au dernier intervalle commun, avant de changer la force, puis à la première reprise de charge de chaque essai. Les deux réceptions peuvent se produire à des instants différents. La mesure donne l’écart latéral entre les poses, sans inclure le mouvement du pied suivant.

Sous une poussée maintenue, [la commande de marche](../../web/mujoco/balance.js) estime la vitesse de rotation et la montée en force à partir des deux dernières demandes réellement appliquées. Le filtrage utilise une constante de temps de 70 ms. La rotation déplace la cible de pression dans la direction tangentielle sur un horizon de 160 ms, avec un angle limité à 0,4 rad. La hausse de force est extrapolée sur 240 ms dans la limite de 6 cm de déplacement de pression. Si le point de capture risque de dépasser le prochain appui, le pied libre peut prolonger sa course de 9 cm au plus, jusqu’au début du freinage de la semelle. Ces horizons décrivent des estimations locales. La commande ignore les prochaines positions du pointeur et l’instant du lâcher.

Les [gestes du disque](../../scripts/pad-cases.mjs) séparent l’effet de cette anticipation de celui de l’interface. En direct, les forces correspondent aux positions du pointeur. Avec assistance, le geste peut provoquer une montée progressive ou une reprise d’appui. Les essais guidés et le banc d’arrêt maintiennent leur propre effort exact.

### Dérive du pied et mouvement au contact

`stop.maxDrift` prend le maximum sur chaque appui continu. Pour `stop.postDrift`, le banc reprend une origine au lâcher si le pied est déjà chargé. À 168° sous 35 N pendant 20 s, l’essai initial `b9745a2` donne 62,44 mm sur l’appui entier et 46,91 mm avec cette seconde origine. Le premier dépassement suffit à refuser l’arrêt. À l’étape `2942724`, les deux maxima passent à 16,75 et 4,27 mm.

Pour la [comparaison sur quatre essais](../status.md#contrôle-des-directions-intermédiaires), suivre l’appui du premier intervalle au-dessus de 30 N jusqu’au maximum de dérive. À chaque intervalle, avant de rafraîchir la pose, relever la position `p` de chaque contact pied-sol dans `contact.pos` et sa force normale positive avec `mj_contactForce`. Si le pied passe de la position et rotation `(x, R)` à `(x′, R′)`, le même point matériel arrive en `x′ + R′ Rᵀ (p − x)`.

Projeter chaque déplacement sur le sol et le pondérer par la part de charge normale du contact dans celle du pied à cet intervalle. La norme de la somme des vecteurs donne le déplacement net. La somme de leurs normes donne la distance cumulée. Les points chargés peuvent changer à chaque intervalle. Ces deux mesures complémentaires laissent le seuil de 5 cm sur le repère du pied inchangé.

### Glissement sous charge pendant une demi-seconde

Avec `--slip-out`, [l’observateur](../../scripts/balance-slip.mjs) suit les points matériels de la même façon, du premier intervalle de poussée jusqu’à quatre secondes après le lâcher. Chaque distance compte si le total du pied dépasse 30 N. Sinon l’intervalle contribue zéro. Ni un bref allègement ni le lâcher n’effacent les contributions antérieures. Un pivot immobile au contact compte zéro. Un aller-retour de 10 mm dans la même fenêtre compte 20 mm.

Le score d’un essai est le plus grand cumul, en mm, sur toutes les fenêtres complètes de 400 intervalles consécutifs de l’un ou l’autre pied. `slip.foot` désigne ce pied et `slip.start` le premier intervalle de la fenêtre, à partir de zéro. Une trace incomplète est refusée. Le fichier des verdicts physiques reste indépendant et conserve les deux seuils de dérive.

| Champ par pied | Lecture |
|---|---|
| `mm`, `net` | Distance totale et déplacement vectoriel cumulé, en mm |
| `loadedTicks`, `impulseNs`, `allImpulseNs` | Durée au-dessus de 30 N en intervalles de 1,25 ms, impulsion normale sous cette charge et sur tous les contacts |
| `meanMMs`, `peakMMs` | Vitesses moyenne et maximale sous charge, en mm/s |
| `releaseMM` | Distance de 250 ms avant le lâcher à 750 ms après |
| `stances` | Épisodes avec au moins une prise de charge, du premier contact résolu positif au dernier intervalle chargé inclus (`end` exclu) |

Dans un épisode, `contact` et `loaded` distinguent le toucher et le premier dépassement de 30 N. `approachMMs` suit les points du premier contact sur l’intervalle précédent, rotation comprise. `earlyMM` cumule les 100 premières ms à partir de la prise de charge. `laterMM` couvre le reste de l’appui, y compris tout l’appui déjà engagé à l’origine du test. `postMM` conserve la partie après le lâcher. Les abscisses locales du centre de pression (`firstX`, `lastX`, `minX`, `maxX`, en mm) servent à vérifier que la pression peut se déplacer du talon à la pointe. Sa course dépend aussi du sens de la marche.

[Comparer les versions](../../scripts/compare-balance-stops.mjs) séparément sur la grille et sur chaque série réservée. Au sein de chaque version, classer les scores sans arrondi. La médiane et la moyenne des 5 % les plus élevés doivent chacune diminuer de plus que la plus grande dispersion entre répétitions. Examiner aussi le cumul sur les deux pieds, le temps en charge, les impulsions, les pas et l’avance. Un score global en baisse peut masquer une aggravation locale.

Le [compteur de l’atelier](../../web/mujoco/balance-meter.js) refait les mesures en ligne, avec une mémoire de 400 intervalles par semelle. Il ne conserve aucun point matériel au-delà de son intervalle. Il suit séparément les deux pics, la distance cumulée, le déplacement net, le temps, l’impulsion et l’abscisse locale du centre de pression. Les [tests de concordance](../../tests/balance-meter.test.mjs) confrontent les résultats aux mesures du banc, y compris pendant une chute. Le graphe et le CSV échantillonnent ces mesures à la cadence de l’enregistreur. Les fenêtres et les maxima utilisent tous les pas de calcul à 800 Hz.

### Vérifier une baisse de glissement

Lire ensemble le pic, le cumul et le temps en charge de chaque pied. Le pied du pic peut changer. Les deux semelles peuvent aussi glisser moins à un instant et davantage sur toute la marche. Dans le [rapport des essais](../status.md#réception-et-arrêt), les paires qui présentent ces effets restent dans la série. Un écart de signe favorable sur le seul pic ne démontre pas une amélioration de tout l’appui.

1. Additionner les deux cumuls et les deux durées de charge. Une seconde sur deux appuis compte pour deux secondes de charge. La vitesse moyenne sous charge est le rapport de ces sommes. Vérifier aussi l’impulsion et l’avance du centre de masse au lâcher.
2. Repérer les éventuels transferts en additionnant les trajets des deux pieds **dans chaque même fenêtre** de 0,5 s puis en prenant le maximum. Additionner deux pics séparés dans le temps donnerait une autre grandeur.
3. Refaire le calcul par pied sur 0,25 s puis 1 s au seuil habituel de 30 N. Reprendre ensuite 0,5 s avec des seuils stricts de 20 N puis 50 N. Enfin, pour chaque contact de charge positive, y compris sous le seuil, multiplier le trajet par sa charge. Diviser la somme par l’impulsion normale totale pour obtenir une vitesse pondérée par la charge en mm/s.

Ces lectures complémentaires testent la sensibilité à la durée du mouvement et à l’allègement du pied. Elles conservent les mêmes intégrations et les mêmes points matériels. Seul le pic individuel à 30 N sur 0,5 s intervient dans les deux critères de glissement par série.

### Vérifier le transfert de poids

Dans les [tests de marche](../../tests/balance.test.mjs), la première pose doit correspondre à un contact mesuré. Un intervalle de vol peut se terminer dans la commande avant la prise de charge réelle. La reprise d’appui demande 40 intervalles consécutifs au-dessus de 30 N. Les essais de grande ouverture vérifient aussi le retour de la jambe opposée.

Pour examiner le déroulé, prendre les appuis dont le premier contact survient après 0,5 s, qui se terminent avant le lâcher et qui couvrent au moins 100 ms entre la première et la dernière charge. Lire `lastX − firstX` vers l’avant et l’opposé vers l’arrière. Ce déplacement signé du centre de pression complète son étendue `maxX − minX`. Un déplacement du centre de pression peut se produire sans que la semelle glisse. À 0° et 180° sous 35 N pendant 5 s, le test demande plus de 100 mm dans le sens de la marche pour chaque appui retenu sur chaque pied.

Sur les séries complètes, examiner séparément les pas à 15° ou moins de l’avant et ceux à 15° ou moins de l’arrière, relativement au mannequin. Le bilan compte les appuis et donne leur déplacement médian de pression. Les grands angles latéraux ne se prêtent pas à la même interprétation du déroulé. Une trajectoire du centre de pression ne suffit pas pour conclure à la fidélité du mouvement humain.

### Lire les efforts du disque

Les efforts libres n’ont pas d’axe de marche imposé. Le [bilan des reprises](atelier.md) compare l’arrêt et les mesures des deux pieds. Les N·s de poussée reçue additionnent la norme de la force au torse multipliée par 1,25 ms à chaque intervalle. Les demi-tours ne s’annulent donc pas. Cette grandeur est distincte de l’impulsion normale mesurée sous les pieds. L’attente compte tous les intervalles avec demande et sans force, y compris avant le premier départ. Si l’aide interrompt la force, les fenêtres de glissement continuent. Le lâcher final du disque déclenche les quatre secondes d’observation.

Le [départ du geste](enregistrement.md#conserver-un-geste-du-disque) fixe le premier intervalle de demande. Le compteur ouvre ses fenêtres à la première poussée **reçue**. La préparation avant le geste et les éventuelles attentes avant cette poussée sont donc deux délais différents. Un geste entièrement retenu par l’aide ne donne ni pas attribuables à la poussée ni verdict d’arrêt. L’atelier conserve la demande pour la rejouer.

### Comparer un bilan du navigateur au banc

L’identifiant de marche ou le fichier du disque fixe l’entrée de l’essai. Vérifier aussi [le contrôleur, le rattrapage et l’assistance](atelier.md#choisir-les-réglages-de-départ), le terrain, l’adhérence, le départ et la coupure. Le banc `check-balance.mjs` utilise par défaut `Balance` sans rattrapage adaptatif. Les [critères sur relief](enregistrement.md#mesures-sur-un-relief) restent exploratoires. Lire d’abord la présence d’une chute, le recours à GetUp, les pas, l’arrêt et le pied du pic. Les décimales affichées ne servent jamais à décider du respect d’un seuil.

Les durées sont comptées en intervalles de 1,25 ms. Pour comparer le dernier décollage affiché à la milliseconde, retrouver le nombre entier d’intervalles depuis le lâcher, puis diviser par 800 et arrondir une seule fois. La soustraction de deux dates déjà converties en secondes peut changer le dernier chiffre si l’instant tombe à une demi-milliseconde de la valeur affichée. Le champ **Aucun** signifie que la marche s’est terminée sans nouveau décollage à partir de la coupure.

La dispersion entre répétitions se mesure avec la **même** version du moteur JavaScript. Avec les mêmes fichiers MuJoCo, deux moteurs peuvent calculer une fonction trigonométrique avec un écart sur le dernier chiffre. Dans la [relecture du disque](../reproduction.md#essais-du-disque), la quatrième entrée de `basic` sans aide donne un premier écart de commande à l’intervalle 305. Les deux calculs signalent la chute. Sur le mouvement complet, le pic s’affiche à 156,45 mm dans les deux cas. Le cumul des semelles atteint 665,2 mm avec Node et 665,1 mm avec Chromium. Un contact ultérieur peut amplifier un tel écart.

## Mesures et contrôles R29

Le [dictionnaire des 98 colonnes](../experiments/r29-metriques.md) précise les intervalles de vol, la vitesse tangentielle aux points chargés, la séparation entre travail positif et négatif, les résidus d’impulsion et le coût de calcul. La [relecture cinématique](../experiments/r29-relecture.md) utilise les positions des deux semelles et les normales physiques. Une phase « Double appui » ne qualifie aucun contact à elle seule. Une marge DCM mesurée sur la position courante et la marge de pression [prévue à 100 ms](r29.md) peuvent avoir des signes opposés. Les temps d’appui au seuil de 3 N et les temps de séparation à moins de 1 N avec garde positive sont des observables distinctes.

## Lire les lâchers R30

Dans les synthèses [A](../experiments/r30-A.csv) et [B](../experiments/r30-B.csv), rapprocher les deux lignes de même `id`. L’intervalle 0 commence à la prise, après `prep_s` secondes de préparation. Le lâcher intervient à `hold_s × 800`. Un intervalle dure 1,25 ms.

Le [critère de récupération](../experiments/r30-protocole.md) exige **une dernière seconde entière au calme**. Pendant chacun des 800 derniers intervalles, la charge de chaque pied doit dépasser 30 N, l’inclinaison du tronc rester sous 0,2 rad et la vitesse du centre de masse sous 0,03 m/s. Il faut aussi éviter toute chute, coupure de commande ou réaction normale supérieure à 0,1 N sur un autre corps depuis la prise. Aucune avance minimale du pied n’est exigée.

| Champ | Ce que mesure le [lecteur](../../scripts/r30-observer.mjs) |
|---|---|
| `flights` | Nombre de séparations des deux pieds, comptées pied par pied. Un intervalle de garde positive avec une normale inférieure à 1 N suffit. |
| `first8mm_i` | Début de la première séparation dont la garde maximale atteint 8 mm. Le premier franchissement de 8 mm peut survenir plus tard. Une case vide reste compatible avec de petites séparations. |
| `contact_i`, `advance_mm` | Premier intervalle hors de cette séparation et avance projetée sur l’axe de traction entre le premier et le dernier intervalle séparés. Le pied peut encore être peu chargé. |
| `both_i` | Borne de fin des 40 premiers intervalles consécutifs après cette séparation avec plus de 30 N par pied. Une nouvelle décharge reste possible. |
| `fall_i`, `cut_i`, `other_i` | La chute est datée à la fin de l’intervalle détecté (`i + 1`). La coupure de commande et le premier appui hors pied prennent l’indice de début (`i`). |
| `quiet_ms`, `recovered` | Durée continue de calme jusqu’à la fin des trois secondes après lâcher et résultat du critère physique (1 en cas de récupération). |
| `force_N`, `norm_Ns` | Maximum de la norme de la traction et intégrale de cette norme. La dernière valeur avant coupure figure dans `forceAtReleaseN` du [registre](../evidence/README.md#lâchers-r30). |
| `num_rejected` | Intervalles refusés au contrôle d’Euler, préparation comprise. Un seul refus suffit à rendre la paire non concluante pour le [décompte des gains](../status.md#lâcher-r30). |

**Exemple A31.** Après 2 s de préparation, le ressort tire la main gauche vers une cible à 33 cm. Le lâcher intervient 2,20 s plus tard. Chez R30, le pied se sépare sur `[1326, 2083[`, soit `(2083 − 1326) × 1,25 = 946,25 ms`. Il avance de 32,64 mm. La charge bilatérale est confirmée à l’indice 2 123 et le calme terminal dure 1 542,5 ms. R29 en pas demandé retrouve aussi les deux charges à l’indice 2 132, puis chute. Les [forces au lâcher](../evidence/r30-A.json) valent 38,14 N pour R29 et 32,51 N pour R30. Pour les [scénarios de l’atelier](atelier.md#comparer-deux-lâchers-précoces) avec 10 s de préparation, lire A41.

**Exemple B25.** Dans le [CSV de la réserve](../experiments/r30-B.csv), la traction de R30 culmine à 33,55 N. Le [registre B](../evidence/r30-B.json) indique 33,13 N juste avant le lâcher. R30 récupère malgré trois nouvelles séparations après la reprise de charge (`postLoadFlights = 3`). Les quatre séparations comptées ne correspondent donc pas à quatre pas.

## Recalculer F04

Lire les traces compressées en ordre numérique, en conservant une seule ligne par indice. Les 4 800 lignes depuis la prise doivent être consécutives. Les instants ci-dessous sont relatifs à la prise.

| Événement | i | Temps en s |
|---|---:|---:|
| Détection | 201 | 0,25125 |
| Flexion commandée | 1 335 | 1,66875 |
| Premier intervalle séparé | 1 365 | 1,70625 |
| Avancée commandée | 1 503 | 1,87875 |
| Pose commandée | 1 871 | 2,33875 |
| Premier intervalle hors vol | 2 124 | 2,65500 |
| Retour | 2 165 | 2,70625 |
| Phase Double appui | 2 645 | 3,30625 |
| Lâcher | 3 040 | 3,80000 |
| Début du calme terminal | 3 049 | 3,81125 |

Le vol compte `2124 − 1365 = 759` intervalles, soit 948,75 ms. L’avance vaut `1000 × (free[2123].x − free[1365].x)` en mm, soit 63,40 mm. La garde culmine à 24,04 mm. Après les 50 ms de réception, la charge redescend à 23,94 N. Le calme final dure 2,18875 s.

F07 annule la flexion. Le pied gauche se sépare pourtant sur [1340, 2163[, avec une garde maximale de 0,615 mm, une charge nulle et une avance de −0,39 mm. Sur 503,75 ms de ce vol, la phase est déjà « Double appui », déclenchée dans R26 après 0,6 s de retour. F08 présente un second épisode [2292, 2556[ de 330 ms à 0,108 mm maximum, sans charge. Les deux épisodes restent sous le seuil de franchissement. Le calme terminal et les verdicts historiques sont conservés.
