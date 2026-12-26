# Atelier du mouvement

[Essayer cette version](../../README.md#essayer-en-local) · [Architecture](architecture.md) · [Données et relecture](enregistrement.md) · [Reproduire](../reproduction.md) · [Version publiée](https://berenif.github.io/LaboratoireHumain/)

Commencer par [agir sur le mannequin](#rattrapage-dans-toutes-les-directions) ou [choisir une marche](#marche-et-arrêt). Les [scénarios](#comparer-deux-lâchers-précoces) permettent aussi de répéter une traction de la main. Le bouton **[Présence](presence.md)** permet de jouer avec lui et de lui apprendre un geste. L’atelier garde sa caméra et ses mesures pendant cette visite.

Dans **Analyse → Qualité du mouvement**, suivre la charge des pieds et la reprise d’appui. Pour [comparer la coordination A/B](coordination.md), choisir **Exemple · marche et course** puis **Simuler les deux essais**. Les [mesures initiales de V1](../evidence/mouvement/observateur.md) permettent de comparer les résultats par appui, phase, effort et changement de cap.

## Essayer en une minute

1. Le mannequin vous remarque dès l’ouverture et la simulation continue. **Espace** permet de faire une pause et de reprendre. Pour revoir le salut seul, appuyer sur **R** puis choisir **Le saluer**. La simulation s’arrête alors après deux secondes sauf si vous intervenez. Les liens de marche ou de geste et le lien `#pause=1` démarrent en pause.
2. Sélectionner un membre. Pour le tirer, faire glisser le point de prise. Échap ou le relâchement coupe la prise. À l’arrêt, Ctrl + glisser permet d’observer la cible en restant en pause.
3. Dans **Simulation**, appliquer une poussée au torse. Choisir le segment, la direction, les newtons et la durée. Pour une traction, choisir la main, la distance de cible et le délai de lâcher. Le ressort monte en 0,5 s. La distance parcourue par la main et la force résultante dépendent de la réponse du mannequin.
4. Mettre en pause, faire défiler les images avec la barre temporelle et revenir au direct. Un pas manuel avance de 20 ms, ou d’une décision de 25 ms dans le scénario **GetUp · Départ connu**.
5. Ouvrir **Marche et arrêt** (M), lancer un essai et attendre le bilan. Refaire le même essai en lâchant plus tôt. Dans **Analyse**, superposer les deux prises. Le contour rose montre la prise précédente au même temps simulé.

Une nouvelle réinitialisation remplace la référence précédente. Exporter le CSV avant de perdre la prise souhaitée. Un clic sur la courbe ne change aucun état physique.

Au départ, l’humanoïde bleu regarde son poignet, puis vous remarque. Ses antennes accompagnent le mouvement et son sourire change sous l’effort. Au repos, il respire et regarde parfois de côté. Poussez-le pour voir ses yeux s’ouvrir et ses bras s’écarter. Tirez une main pour observer le bras libre qui fait contrepoids. En marche, les épaules tournent à l’inverse du bassin. De profil, on voit la tête suivre le rebond du torse avec un léger retard, puis se stabiliser au lâcher.

La pause fige le mouvement et la relecture retrouve l’expression de chaque image. Dans **Couches** (L), désactivez **Expressions du mannequin** pour comparer la même pose sans les mouvements ajoutés. Les mesures restent identiques. La couche se désactive aussi lorsque le système demande de réduire les animations.

Les bras et les jambes suivent les articulations du modèle physique. Les doigts et les antennes sont animés sans ajouter de contacts physiques. Pour tirer une main, saisir la paume ou les doigts. La touche **G** montre les volumes de collision aux dimensions du modèle, avec la tête solidaire du torse. Les mesures et le CSV utilisent toujours les données de MuJoCo.

## Choisir les réglages de départ

L’atelier démarre avec le **Petit compagnon** de 1,22 m, sur **Sol plat** avec adhérence **Normale**. Dans **Simulation → Équilibre 360° · GetUp**, choisir **Référence CMU** pour revenir au modèle de 1,57 m. Le changement de corps relance la prise en pause. Seule Présence mémorise les gestes et les invitations.

Les deux pièces partagent les réglages **Atelier → Couches** et **Présence → Gestes → Main et décor**. Dans **Votre main**, choisir **Moufle seule**, **Avec manche** ou **Anneau discret** pour dégager la prise. La **Pièce ensoleillée** et le **Fond neutre** gardent les mêmes contacts. Les vues des appuis, du dessus et des volumes physiques ainsi que les terrains spéciaux utilisent un fond neutre.

Sur téléphone, la vue **Perspective** prend de la hauteur et élargit le cadre, en portrait comme en paysage. Faire glisser le fond pour tourner autour du compagnon. À deux doigts, pincer pour zoomer ou glisser pour déplacer le cadre. **Recentrer** (0) rétablit la vue de départ.

Pour examiner une traction sans relancer la simulation sur téléphone, choisir **Couches → Tirer en pause → Aperçu seul**, puis faire glisser une patte. Sur ordinateur, maintenir **Ctrl** pendant le geste.

Dans **Couches → Pelage**, garder **Automatique** pour adapter le nombre de mèches à l’écran, ou choisir **Détaillé** sur téléphone. **Léger** conserve les poils du contour. Pour afficher le centre de masse sur le compagnon, activer sa couche dans ce même panneau. La vue physique (**G**) montre les appuis mesurés.

Les trois options suivantes sont cochées sur le corps de référence. Sur le petit compagnon, les deux premières sont disponibles. Les régler entre deux efforts. **Réinitialiser** conserve les choix.

| Option | Effet | Pour isoler cet effet |
|---|---|---|
| Assistance du disque | Attend les appuis, limite la montée en force et les virages, peut suspendre la poussée. | Décocher la coordination CMU, garder le même rattrapage et rejouer le même geste **Avec aide** puis **Sans aide**. |
| Rattrapage adaptatif · essai | Corrige le pas et la posture lors d’un virage brusque, sans filtrer la force. | Refaire **Virage sous 45 N** deux fois **Sans aide** en changeant uniquement le [rattrapage](mouvement.md#comparer-deux-essais-à-lécran). |
| Coordination humaine expérimentale | Guide les mouvements réguliers à partir des profils CMU. Le profil reste inactif sur terrain modifié ou lorsque le disque est utilisé sans aide. | Utiliser [**Comparer la coordination A/B**](coordination.md#faire-une-comparaison). Pour revenir à `Balance` en direct, décocher cette seule option entre deux efforts. |

Pour retrouver les [gestes historiques du disque](../status.md#pousser-le-torse-avec-le-disque) et les réglages du [banc de marche](../reproduction.md#équilibre-à-360), sélectionner **Référence CMU** sur sol plat normal puis décocher **Coordination humaine expérimentale** et **Rattrapage adaptatif · essai**. Les scénarios R26 à R30 gardent leur propre commande.

## Adaptabilité P2

Ouvrir **Simulation → Adaptabilité**. Le panneau met la prise en pause. Le bouton de fermeture conserve la prise. **Appliquer et réinitialiser** installe les réglages sur un sol plat normal. Les boutons d’essai réinitialisent et démarrent immédiatement. Un deuxième essai remplace la prise de comparaison précédente.

1. **Comparer deux intentions.** Garder le corps de référence. Choisir **Résister**, **Main gauche**, **8 N**, puis **Essayer**. Après deux secondes de mise en charge, la traction monte en 0,4 s, dure trois secondes au total et cesse. Le bilan s’arrête quatre secondes plus tard. Refaire le même essai en choisissant **Suivre**. Dans **Analyse**, superposer les prises. Avec **Atteindre**, regarder le gain de portée par rapport à l’épaule. Avec **S’accroupir**, regarder la descente du centre de masse. **Reprendre appui** donne la priorité à l’équilibre.
2. **Tirer soi-même.** Choisir **Choix automatique** puis **Appliquer et réinitialiser**. Cliquer sur **Poser les pieds** avant de saisir une main. Essayer une petite traction, maintenir un geste horizontal ou tirer vers le bas. L’intention affichée peut changer avec l’effort, sa durée et les appuis. Relâcher pour observer le freinage. Une traction libre ne reproduit pas la force imposée de l’essai.
3. **Changer de corps.** Garder V4 décoché et choisir **Essayer en marche · 35 N** sur deux morphologies. Ce bouton rejoue la première entrée de comparaison, `6.3125/0/35/3213`. Pour retrouver un cas difficile, appliquer la morphologie puis ouvrir **Marche et arrêt** et reprendre `66.3125/90/45/3487`. Les dimensions concernent les géométries physiques visibles avec **G**. La longueur de jambe est mesurée de la hanche à la cheville et celle du bras de l’épaule au centre de la main.
4. **Mesurer la correction des bras.** Sur le corps de référence, refaire la marche à 35 N avec V4. Dans le bilan, comparer le coût moyen des commandes des bras et le temps de correction. La correction est inactive sur les tractions, les gestes au disque et les autres morphologies. Elle reste désactivée à l’ouverture.
5. **Mesurer sur téléphone.** Ouvrir **Mesure mobile** et suivre le [parcours de mesure](../evidence/p2/mobile.md). Les deux boutons de mesure reviennent au corps de référence et quittent P2.

Les essais P2 utilisent le rattrapage V2, sans guidage CMU. Les variantes physiques désactivent aussi le relevage automatique. **R** conserve les réglages de l’expérience. **Quitter P2 et réinitialiser** restaure le corps choisi en jeu libre et les options de commande précédentes. Les scénarios historiques, le relief et la comparaison de coordination redeviennent disponibles.

Le [bilan des expériences](../evidence/p2/README.md) détaille les objectifs. Un lâcher anticipé conserve la prise et signale l’interruption. Pour isoler l’intention, garder le même corps, la même main, la même intensité et la durée entière. Pour isoler la morphologie, conserver aussi l’intention et changer uniquement le corps. Dans le [rapport autonome](../reproduction.md#refaire-les-expériences-p2), **Intentions V5 → Atelier · sept corps** montre les 42 essais pour la main et la force choisies.

## Changer de terrain

Ouvrir **Terrain** (T) à côté de la caméra, ou toucher la montagne sur téléphone. L’atelier se met en pause. Choisir le relief et l’adhérence, puis **Appliquer et réinitialiser**. **Échap** ferme le menu en conservant la prise. **R** replace le mannequin au départ sur le terrain choisi.

Pour comparer montée et descente, choisir **Pente** à **+4°**, passer en **Profil droit** et cliquer sur **Poser les pieds**. Appliquer une poussée vers **Avant (+X)**. Refaire la même manipulation à **−4°**. Les flèches blanches indiquent toujours la montée. La vue **Parcours** montre les obstacles devant le mannequin.

| Terrain | Réglage | Disposition |
|---|---|---|
| Sol plat | Adhérence seule | Plan horizontal continu |
| Pente | De −12° à +12° | Rampe de 3,20 m sur 1,40 m, départ au milieu |
| Escalier | Marches de 1 à 12 cm de haut | Cinq marches de 32 cm de profondeur, la première à 32 cm du départ |
| Poutre | Largeur de 16 à 60 cm | Poutre de 4 m, à 16 cm du sol |
| Dalles | Écart de 2 à 25 cm | Huit dalles décalées, à 12 cm du sol |
| Haies | Hauteur de 2 à 24 cm | Trois barres fixes espacées de 72 cm |

MuJoCo calcule les contacts avec les faces et les arêtes. Un plancher sous les reliefs reçoit les chutes. Le réglage **Adhérence** s’applique à toutes les surfaces du terrain. Le coefficient de frottement vaut 1 en adhérence normale, 0,25 en adhérence réduite et 0,05 sur le verglas.

En **Équilibre 360° · GetUp**, l’adaptation est automatique. Choisir **Haies** à **10 cm**, garder l’adhérence normale et passer en **Profil droit**. Après **Poser les pieds**, sélectionner le disque bleu au clavier et maintenir la flèche droite pour pousser vers l’avant (+X) à **35 N**. Regarder la pointe se lever avant la barre puis le talon de la jambe arrière la dépasser. Refaire le trajet en tirant une main, d’abord à la marche puis en courant.

Sur l’**Escalier** à **5 cm**, le mannequin raccourcit le pas d’approche pour poser le pied sur la marche. Il ralentit la course pour transférer le poids d’un palier à l’autre. Sur la pente, les pieds s’inclinent avec le sol. Relâcher le geste en haut de l’escalier ou près du bout de la rampe.

Les commandes libres et **Marche et arrêt** utilisent le terrain en cours. Changer de relief ou quitter l’adhérence normale met l’influence CMU à zéro, même si la case reste cochée. Une haie trop haute, une mauvaise prise d’appui ou le verglas peuvent faire trébucher ou tomber le mannequin. Le relevage reste réglé pour le sol plat. Les [mesures sur un relief](enregistrement.md#mesures-sur-un-relief) sont expérimentales. Les scénarios R26 à R30, **GetUp · Départ connu** et le défi rétablissent le sol plat à adhérence normale.

## Rattrapage dans toutes les directions

En **Équilibre 360° · GetUp**, faire glisser le disque bleu **Pousser** pour appliquer une force horizontale au torse. Le haut du disque pointe vers le fond de la vue. Plus le geste s’éloigne du centre, plus la force augmente, jusqu’à 45 N. Garder la prise et tourner pour changer de cap. Revenir au centre ou relâcher pour couper l’effort. Le disque reste disponible sur téléphone sans ouvrir le volet **Simulation**.

Au clavier, sélectionner le disque avec Tab puis maintenir une ou deux flèches pour pousser à 35 N. Les flèches retrouvent leur rôle de rotation de la caméra en quittant le disque. Échap, la perte de focus et la pause libèrent la poussée manuelle.

**Assistance du disque** est activée au départ. Le bouton indique « Appuis… » et la force reste à 0 N le temps de se stabiliser sur les deux pieds. Tourner et augmenter la force progressivement pour marcher sans interruption. Lors d’un demi-tour ou d’une hausse brusque, le disque coupe la force et attend que le corps se recentre et que les pieds se rapprochent. Si le geste est toujours maintenu, la poussée reprend. Le lâcher coupe immédiatement la force et annule toute reprise en attente.

**Rattrapage adaptatif · essai** ajuste les appuis, les bras et le tronc sans modifier la force reçue. Le même réglage vaut pour le disque libre, les gestes chargés et les reprises. Le désactiver laisse le choix de coordination inchangé.

Pour transmettre chaque variation immédiatement, désactiver **Assistance du disque** dans **Simulation**. Le mannequin peut perdre l’équilibre, notamment si l’on pousse avant le premier contact avec le sol. Les autres commandes, la traction d’un membre et les essais guidés sont indépendants de ce réglage.

Pour une impulsion reproductible, attendre deux secondes puis essayer **100 N pendant 100 ms** au torse. La liste propose les quatre axes horizontaux et leurs diagonales. Une prise à la souris ou au doigt permet aussi de solliciter un membre entre ces directions. Dans **Couches**, suivre le centre de masse et les appuis. Quand un pied a freiné le déplacement, le mannequin peut rapprocher l’autre pour préparer la sollicitation suivante.

Pour faire marcher le mannequin, choisir le torse et **25 N**. Garder **Maintenir la poussée** enfoncé, puis relâcher le bouton. Au clavier, placer le focus sur ce bouton et maintenir **Espace** ou **Entrée**. **Échap** coupe la poussée maintenue. Le réglage de durée ne concerne que **Appliquer la poussée**.

**Pour guider un membre**, poser les pieds puis tirer doucement une main ou un pied, à la souris ou au doigt. Observer le regard et le bras libre. Le mouvement visé avant résistance est d’environ **22 cm pour la main** par rapport à l’épaule et **15 cm pour le pied** par rapport à la hanche. La posture, les butées et le sol peuvent réduire cette amplitude. Un geste brusque provoque une réaction plus rapide. Pour lever un pied, le mannequin charge d’abord l’autre jambe. Il cherche ensuite à reposer le pied, même si on le tient encore. Une traction vers l’autre jambe peut garder les deux pieds au sol. Pour voir l’effet de l’élan, changer de direction en plein geste ou lâcher le bras pendant qu’il monte.

**Pour marcher**, maintenir le pointeur à **28 cm** au moins du départ dans le plan horizontal en tenant un bras. La prise du torse garde le seuil de **8 cm**. Une traction surtout verticale ou une prise de jambe laisse au mannequin le choix du pas de rattrapage. Les essais de main du panneau **Adaptabilité** gardent la réponse P2 sélectionnée.

**Pour courir**, continuer à tirer horizontalement. Éloigner le pointeur accélère et allonge les pas jusqu’à la course. La consigne atteint son maximum de **1,7 m/s à 50 cm**. Pour voir la suspension entre deux appuis, essayer la vue de profil et le ralenti. La vitesse affichée en m/s indique le déplacement horizontal du centre de masse par seconde simulée.

Ramener le pointeur vers le point de départ pour ralentir sans lâcher la prise. Relâcher pour couper le ressort. Le mannequin peut encore faire plusieurs pas pour freiner. Après une course, il peut retrouver son équilibre tout en dépassant la limite de 35 cm du bilan d’arrêt. Les tractions programmées conservent leur distance fixe.

Pour observer un relevage, essayer **Arrière droite**, **120 N** et **400 ms**, puis **Appliquer la poussée**. Laisser tourner la simulation et relâcher toute prise ou poussée maintenue. Suivre la phase **GetUp · relevage**, puis le retour en **Station**. Le mannequin part de sa pose au sol et peut avoir besoin de plusieurs tentatives. Le scénario séparé **GetUp · Départ connu** restaure son entrée enregistrée.

Si l’atelier indique **Relevage indisponible**, utiliser le site en HTTPS ou le [serveur local](../../README.md#essayer-en-local), puis réinitialiser avec R pour relancer la vérification des ressources au premier mouvement. Le maintien de l’équilibre reste disponible.

Une fin debout peut cacher un dernier pas tardif ou une chute suivie d’un relevage. Pour retrouver la chronologie, [lire le CSV](enregistrement.md#suivre-une-chute-en-mode-360). Pour qualifier une marche et son arrêt, consulter les [mesures par direction](../status.md#contrôle-des-directions-intermédiaires).

## Marche et arrêt

1. Sélectionner les empreintes **Marche et arrêt** ou appuyer sur M. L’ouverture met la simulation en pause. Lancer l’essai réinitialise le mannequin. La prise précédente reste disponible pour la comparaison.
2. Glisser sur la boussole ou saisir un angle. Ici, 0° pointe vers l’avant du mannequin au départ, 90° vers sa gauche et 180° vers l’arrière, quelle que soit la caméra. Choisir 35, 40 ou 45 N et une des durées proposées, 5 ou 20 s.
3. Essayer **152°, 45 N, 5 s**. Les pieds prennent appui pendant 2 s. La poussée au torse s’arrête à 7 s. On peut la couper plus tôt avec **Lâcher** ou Échap. La pause suspend le temps simulé, y compris le délai restant. Le mannequin dispose ensuite de 4 s pour retrouver son équilibre.
4. Toucher le compteur de pas ou appuyer sur B, puis ouvrir **Critères de l’essai**. Le bilan indique les valeurs et les seuils de marche et d’arrêt séparément. Un lâcher précoce peut donner un arrêt stable après trop peu de pas pour valider la marche. Une chute reste un échec même si le mannequin se relève.
5. **Voir le pic** relit à 0,25× la demi-seconde où la semelle a le plus glissé. Le pied concerné passe en orange. Le compteur montre la distance déjà parcourue sous charge et le total des 400 intervalles. La caméra reste fixe par rapport au sol pendant le passage. **Revoir le lâcher** rétablit la vue précédente, commence 0,5 s avant la coupure et suit le freinage à 0,5×.
6. La bande orange agrandit le passage choisi. **Lire** le rejoue. Glisser le curseur pour s’arrêter à un instant précis. Avec le curseur sélectionné, les flèches gauche et droite parcourent les images enregistrées. Le bouton **Avancer d’une image** fonctionne aussi en pause.
7. La croix à droite du curseur ou Échap rétablit la prise entière à cet instant. **Au direct** revient à la simulation en pause. Ces actions rétablissent la caméra d’avant le gros plan.

La vue **Appuis** est aussi disponible dans le sélecteur de caméra. En direct, elle suit les deux pieds. Avec **Polygone de sustentation** activé, un anneau signale le centre des contacts pondéré par la charge au-dessus de 30 N par pied, en bleu à gauche et en vert à droite. Ce point peut se déplacer du talon à la pointe sans glissement. La relecture affiche les poses enregistrées sans interpolation. Le compteur final conserve la précision des mesures à 800 Hz.

**Rejouer une mesure.** Dans **Réglages précis**, coller un identifiant du banc, par exemple `214/0/45/3480`. La direction vaut 214° par rapport au mannequin, l’orientation initiale est de 0°, la poussée de 45 N dure 3 480 intervalles à 800 Hz, soit 4,35 s. On peut aussi modifier les réglages séparément. La direction accepte quatre décimales. L’orientation vaut 0°, 37°, 90° ou 180° dans le monde. La durée va de 1,25 ms à 30 s, par pas de 1,25 ms. **Reprendre les réglages** dans le bilan ouvre la configuration de l’effort effectivement reçu, même après un lâcher anticipé. Les identifiants reproduisent les entrées, pas une trajectoire enregistrée.

Pour rouvrir directement cet essai, ajouter `#marche=214/0/45/3480` à l’adresse de l’atelier avant de charger la page. Le lien ouvre le formulaire avec les valeurs indiquées. Vérifier la durée et choisir **Lancer l’essai**. Un identifiant invalide laisse le laboratoire à l’arrêt, sans ouvrir le formulaire.

Pour essayer l’autre côté à durée et force identiques, choisir **Reprendre les réglages** puis **Miroir**. Le bouton échange par exemple 152° et 208° en gardant l’orientation initiale. Les directions 0° et 180° sont déjà symétriques.

En manipulation libre, le compteur mesure aussi les poussées et les tractions. Changer de direction sans lâcher le disque garde le même bilan. Un nouvel effort en ouvre un autre. Le bilan de l’effort précédent reste lisible dans les images conservées. Seul l’essai guidé donne le verdict de marche continue, qui demande un axe de progression fixe.

Après un lâcher, ouvrir ce bilan et choisir **Revoir le geste du disque**. Le bouton bleu suit la demande. Le point vert sur sa couronne indique la direction réellement appliquée, et la valeur sous le disque donne la force en newtons. Si la poussée s’interrompt pour reprendre appui, le bouton devient blanc. Tourner la caméra recale les deux directions. Le passage commence au premier effort et va jusqu’à 2,25 s après le lâcher si les images sont disponibles. La lecture laisse le monde physique en pause.

Pour essayer les deux réglages du disque, ouvrir **Refaire le geste** dans le dernier bilan, puis choisir **Avec aide** ou **Sans aide**. Le laboratoire réinitialise le mannequin et lui soumet la même demande à chaque intervalle de 1,25 ms. Le geste conserve sa direction dans le monde même si la caméra a tourné. Il comprend les demandes pendant les pauses de l’assistance. **Lâcher** permet de le raccourcir. Après 4 s d’observation, ouvrir le bilan et essayer l’autre réglage.

**Départ du geste** fixe le temps entre la réinitialisation et la première demande. Les exemples et les reprises d’un geste libre commencent après 2 s par défaut. La posture peut différer de celle du geste libre d’origine. Pour essayer le même geste plus tôt ou plus tard, choisir **Refaire le geste → Changer le départ du geste**. On peut commencer immédiatement ou après 1,5, 2, 4 ou 9 s. Changer le départ ouvre une nouvelle comparaison.

Avec **Immédiat**, le mannequin est encore en l’air. En direct, la force s’applique dès le premier intervalle. Avec aide, le disque attend que les appuis soient stables. Si le geste se termine avant, le bouton **Aucune poussée** ouvre le choix du départ. Il reste possible d’exporter la demande.

Après deux reprises complètes du même geste avec les deux réglages, choisir **Comparer avec et sans aide**. La colonne de la reprise affichée est marquée en bleu. Lire la poussée reçue et l’attente avant de comparer les pas et le glissement. La poussée reçue additionne les intensités à 800 Hz en N·s, y compris quand la direction change. L’attente inclut le départ et toutes les pauses sans effort. Un lâcher anticipé commence une nouvelle comparaison avec le geste raccourci.

Dans **Marche et arrêt → Geste du disque**, le curseur parcourt les demandes avant la simulation. L’avant du mannequin est en haut du cadran, la gauche à 90°. Les points marquent les directions et intensités demandées, avec un échantillonnage sur les longs gestes. Les flèches gauche et droite passent d’une consigne à l’autre. La touche Fin montre le lâcher. Changer la position du curseur ne découpe pas le geste. Pour retrouver les résultats des exemples, garder **Après 2 s**.

Pour retrouver les mesures du tableau, choisir **Sol plat**, adhérence **Normale**, départ **Après 2 s** et désactiver la coordination humaine. Un changement de contrôleur ou de profil sépare les comparaisons du disque.

| Geste | Ce que l’on peut vérifier sur sol plat |
|---|---|
| [Virage progressif](../../web/mujoco/courbe.geste.json) | Enregistrement de 3,92 s à la souris. Une poussée de 35 N tourne de 70° en 1,68 s. L’aide reste active sans interrompre l’effort. Avec ou sans aide, la marche compte 14 pas et le pic vaut 13,12 mm. |
| [Quart de tour](../../web/mujoco/quart-de-tour.geste.json) | 35 N vers l’avant pendant une seconde puis vers la gauche pendant deux secondes. Décocher le rattrapage adaptatif pour retrouver la chute en direct. L’aide interrompt l’effort pendant 1,3375 s, puis l’arrêt passe les critères. Les poussées reçues diffèrent, 58,2 N·s avec aide et 105 N·s sans aide. |
| [Virage sous 45 N](../../web/mujoco/virage-45.geste.json) | 45 N vers l’avant pendant 250 ms, puis vers la gauche pendant trois secondes. Garder le rattrapage adaptatif et choisir **Sans aide**. Dans le bilan, décocher le rattrapage et refaire le geste, toujours sans aide. Comparer les appuis et les 2 600 intervalles de poussée directe. |

Le [guide du mouvement](mouvement.md) détaille les comparaisons entre contrôleurs, les indicateurs physiques et l’import facultatif d’une référence de marche.

Pour retrouver son propre geste plus tard, choisir **Exporter → Dernier geste du disque · JSON** avant de réinitialiser ou de fermer l’atelier. Dans **Marche et arrêt → Geste du disque**, choisir **Ouvrir un geste du disque · JSON**. Vérifier la durée et la force maximale puis choisir le réglage. La [lecture du fichier](enregistrement.md#conserver-un-geste-du-disque) laisse la simulation en pause jusqu’à ce choix.

Un lien peut aussi préparer un geste. Le fragment `#geste=` reçoit le texte du même JSON encodé avec `encodeURIComponent`. Il ne charge aucune adresse externe. L’atelier ouvre l’aperçu après validation et attend le choix **Avec aide** ou **Sans aide**. Pour les gestes longs, préférer le fichier aux liens dont la taille est limitée par le navigateur.

Dans **Analyse**, choisir **Force extérieure**. Si la prise contient un geste du disque, le tracé bleu donne l’intensité demandée et le vert l’intensité appliquée. Les deux courbes se recouvrent quand les intensités coïncident.

Dans le bilan, **Comparer les appuis** montre les deux pieds côte à côte. Revoir le pic du pied gauche ou droit avec **G** ou **D**. Un pic faible peut s’accompagner d’un grand cumul sur plusieurs pas. Examiner aussi la durée en charge et l’impulsion pour repérer un transfert du poids vers l’autre jambe.

Dans **Analyse**, choisir **Glissement sur 0,5 s** puis **Charges plantaires** pour situer le mouvement par rapport à la prise de charge. **Du talon à la pointe** suit le déplacement du centre de pression dans le repère de chaque pied. La valeur monte quand la charge se rapproche des orteils. Un pied peut ainsi se dérouler sans glisser. Le [CSV](enregistrement.md#mesures-de-léquilibre) conserve les courbes échantillonnées, les valeurs maximales et les verdicts. Les [critères du banc](mesures.md#lire-une-marche-en-mode-360) décrivent les seuils et leurs limites.

## Comparer deux lâchers précoces

1. Appuyer sur **R** pour revenir au départ en pause. Ouvrir **Scénarios** (S) et choisir **R29 · Lâcher précoce**. Attendre la fin des 16 s simulées.
2. Réinitialiser (R), rouvrir **Scénarios** et choisir **R30 · Lâcher précoce**. Laisser finir le second essai.
3. Ouvrir **Analyse** (A) et activer **Comparer à l’essai précédent**. Examiner **Force extérieure · N** autour de **12,20 s**, puis **Charges plantaires · N** après le lâcher. La référence rose correspond à R29.

Les deux scénarios préparent le mannequin pendant 10 s, puis tirent la main gauche pendant 2,20 s avec une cible à 33 cm. Dans le [cas A41](../experiments/r30-A.csv), qui reprend ces réglages, R29 chute et R30 retrouve l’équilibre. Le banc observe les trois premières secondes après la coupure. L’atelier en montre 0,8 s de plus.

## Navigation

| Intention | Souris, clavier ou tactile |
|---|---|
| [Marche et arrêt](#marche-et-arrêt) | M pour choisir la marche, Échap pour couper la poussée |
| Bilan de l’effort | B ou compteur de pas, y compris pendant le ralenti |
| [Défi de réception](jeu.md) | Scénarios ou D pour ouvrir puis D pour lâcher la main |
| Pousser et diriger | Glisser le disque bleu, ou maintenir les flèches sur le disque |
| Tourner | Glisser sur le fond, flèches hors du disque ou menu des vues |
| Déplacer le cadre | Maj + glisser, bouton secondaire, Maj + flèches ou translation à deux doigts |
| Zoomer ou recadrer | Molette, pincement, touches + et −, 0 pour recentrer |
| Démarrer, suspendre, avancer | Espace, puis point pour une image en pause |
| Conserver la scène ou explorer | F pour l’inspecteur, A pour l’analyse, L pour les couches et G pour les capsules |
| Examiner un geste | Sur téléphone, ouvrir le volet par la barre du bas, puis le fermer pour retrouver la scène |
| Capturer la scène | Sur téléphone, ouvrir le menu d’export et choisir **Vue actuelle · PNG** |
| Aide | ? affiche les raccourcis et les conventions |

## Audit et choix de direction

Sur la version locale 05f5bf1, le profil confondait les deux mains. La page occupait environ 1 882 px de haut sur un écran de 390 × 844. Les paramètres et le temps sortaient du champ. La pause pouvait mettre fin à un essai. Le diagnostic et les libellés de laboratoire exigeaient de connaître le contrôleur. En revanche, la prise physique au pointeur, les conditions explicites de départ et les cas calibrés donnaient des repères reproductibles.

| Piste examinée | Apport | Objection après revue |
|---|---|---|
| Régie sombre | Vecteurs lumineux et comparaison simultanée de nombreux signaux | Les courbes dominaient la silhouette. Des mains superposées restaient difficiles à distinguer. |
| Plein cadre | Manipulation immersive, large champ pour suivre la chute | Des réglages flottants masquaient le sol. La comparaison et les unités exigeaient plusieurs ouvertures. |
| Atelier clair | Ombres lisibles sur fond neutre, même point de vue entre essais, temps fixe et outils regroupés | L’inspecteur prend de la place. Il se masque avec F et devient un volet sur écran étroit. |

L’atelier clair réunit les actions immédiates sous le mannequin et laisse les unités près des mesures. Une vue oblique sépare les mains. Le bleu du mannequin garde la silhouette lisible sur le sol. La charge et la garde répondent à deux questions distinctes. Les ombres suggèrent la profondeur. Les contacts proviennent de MuJoCo.

## Références de conception

- Le [guide de navigation de Shapr3D](https://support.shapr3d.com/hc/en-us/articles/7873906073884-Keyboard-shortcuts-gestures-and-hotkeys) distingue rotation, déplacement et zoom. Ici le geste sur le fond et celui sur un membre ont des conséquences différentes. Un seuil de 3 px à la souris et 6 px au doigt protège la sélection.
- La [chronologie de Blender](https://docs.blender.org/manual/en/latest/editors/timeline.html) rapproche lecture, repères et curseur. L’atelier y ajoute un retour explicite au monde vivant qui reste suspendu pendant la consultation.
- Le [panneau Plot de Foxglove](https://docs.foxglove.dev/docs/visualization/panels/plot) donne un précédent pour le lien entre séries et temps. Les courbes partagent l’instant consulté et gardent leurs unités.
- Les [géométries de collision d’Isaac Sim](https://docs.isaacsim.omniverse.nvidia.com/6.0.1/physics/simulation_fundamentals.html) motivent un accès direct aux volumes qui portent les contacts. La touche G bascule sur les capsules.
- Les [détails d’interaction de Linear](https://linear.app/now/invisible-details) ont orienté le travail sur les états transitoires, l’aide contextuelle et l’accès clavier. Les commandes persistent pendant la manipulation.

## Système visuel

Les valeurs communes sont définies à la racine de [mvp.css](../../web/mujoco/mvp.css). Les icônes proviennent du même jeu, livré localement. Toute nouvelle commande doit nommer l’action et conserver les états de survol, pression, sélection, indisponibilité et focus.

| Élément | Convention |
|---|---|
| Texte | Inter variable local, chiffres tabulaires, corps de 14 px, actions de 13 px. Les mesures conservent leurs unités. |
| Surface | Papier blanc, encre #172233, secondaire #58677c, séparateurs #dde3eb, accent #2456d9 et sélection #edf3ff. |
| Structure | Gouttière bureau de 24 px, coins de 9 px, inspecteur de 335 à 392 px, hauteur de commande de base de 38 px. Sous 961 px, accès par volet. |
| Commandes | Action principale pleine, choix actif teinté, icônes de 18 px et contour clavier de 3 px. Les libellés et les formes complètent la couleur. |
| Temps | Direct et relecture portent des libellés distincts. Marqueurs de charge et séparation échantillonnés. La référence de comparaison est rose. |
| Mesures | Traits continus pour les forces, pointillés pour les estimations. La phase du contrôleur exprime son intention. L’étiquette d’appui dépend de la charge mesurée à partir de 3 N. |
| Mouvement | Les poses proviennent des corps simulés. La couche d’expression suit le temps de simulation et les appuis enregistrés, y compris en relecture. |

Le rendu Three.js WebGL 2 associe les éléments de surface à chaque corps et conserve un sol fixe. Si WebGL est indisponible, le [rendu Canvas](../../web/mujoco/human-canvas.js) projette le maillage du même personnage au niveau de détail choisi. Le calcul du ressort, les contacts et les contrôleurs restent indépendants de ce choix. Le rendu peut ralentir sur un appareil peu puissant. Observer les fréquences réelles avant de confondre une cadence visuelle faible avec un déplacement ralenti.

## Ce que l’on peut conclure

Les deux charges sont des réactions résolues, la garde est une grandeur géométrique et le choix d’appui est une commande. La DCM et la marge anticipée restent des estimations. Une séparation visible sur une image ne qualifie pas un pas. La relecture échantillonnée aide à explorer le mouvement. Pour une question sur un intervalle de 1,25 ms, consulter les [mesures originales](mesures.md). Les limites de R29, les tractions arrière et les lâchers en vol sont décrits dans le [bilan de décision](r29.md).
