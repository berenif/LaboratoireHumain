# Atelier du mouvement

[Ouvrir l’atelier](https://berenif.github.io/LaboratoireHumain/) · [Architecture](architecture.md) · [Données et relecture](enregistrement.md) · [Reproduire](../reproduction.md)

Dans le [Défi](jeu.md), lâcher après la réception. Dans le [Duel](#duel-déquilibre), viser une avance du pied pendant le vol. Pour observer le même geste sans avoir à choisir l’instant du lâcher, utiliser les [scénarios](#comparer-deux-lâchers-précoces).

## Essayer en une minute

1. Appuyer sur Espace. Les pieds descendent sur le sol et les deux charges apparaissent. La position de départ est celle du modèle, avec environ 21,5 cm de garde.
2. Sélectionner un membre. Pour le tirer, faire glisser le point de prise. Échap ou le relâchement coupe la prise. À l’arrêt, Ctrl + glisser permet d’observer la cible en restant en pause.
3. Dans **Simulation**, appliquer une poussée au torse. Choisir le segment, la direction, les newtons et la durée. Pour une traction, choisir la main, la distance de cible et le délai de lâcher. Le ressort monte en 0,5 s. La distance parcourue par la main et la force résultante dépendent de la réponse du mannequin.
4. Mettre en pause, faire défiler les images avec la barre temporelle et revenir au direct. Un pas manuel avance de 20 ms, ou d’une décision de 25 ms dans le scénario **GetUp · Départ connu**.
5. Pour comparer, réinitialiser avec R. Ouvrir les scénarios avec S, choisir **R29 · Automatique**, laisser finir, réinitialiser puis jouer **R29 · Pas demandé**. Les deux essais de 16 s partagent la cible à 33 cm après 10 s de station. Dans **Analyse**, superposer les essais. Revenir vers 11 s et observer la charge du pied gauche. Un même déplacement de cible peut produire des forces différentes. Le contour rose est la prise précédente, à temps simulé comparable.

Une nouvelle réinitialisation remplace la référence précédente. Exporter le CSV avant de perdre la prise souhaitée. Un clic sur la courbe ne change aucun état physique.

## Rattrapage dans toutes les directions

En **Équilibre 360° · GetUp**, attendre deux secondes puis essayer **100 N pendant 100 ms** au torse. La liste propose les quatre axes horizontaux et leurs diagonales. Une prise à la souris ou au doigt permet aussi de solliciter un membre entre ces directions. Dans **Couches**, suivre le centre de masse et les appuis. Quand un pied a freiné le déplacement, le mannequin peut rapprocher l’autre pour préparer la sollicitation suivante.

Pour faire marcher le mannequin, choisir le torse et **25 N**. Garder **Maintenir la poussée** enfoncé, puis relâcher le bouton. Au clavier, placer le focus sur ce bouton et maintenir **Espace** ou **Entrée**. **Échap** coupe la poussée maintenue. Le réglage de durée ne concerne que **Appliquer la poussée**.

On peut aussi saisir une main ou le torse et tirer horizontalement. À partir de 8 cm dans la scène, garder le pointeur décalé fait avancer la cible du ressort à 18 cm/s, même au bord de l’écran. Le mannequin alterne les appuis pour suivre le geste. Au lâcher, il freine le pied libre et peut encore poser un pied pour stabiliser sa posture. Les tractions programmées conservent leur distance fixe.

Pour observer un relevage, essayer **Arrière droite**, **120 N** et **400 ms**, puis **Appliquer la poussée**. Laisser tourner la simulation et relâcher toute prise ou poussée maintenue. Suivre la phase **GetUp · relevage**, puis le retour en **Station**. Le mannequin part de sa pose au sol et peut avoir besoin de plusieurs tentatives. Le scénario séparé **GetUp · Départ connu** restaure son entrée enregistrée.

Si l’atelier indique **Relevage indisponible**, utiliser le site en HTTPS ou le [serveur local](../../README.md#essayer-en-local), puis réinitialiser avec R pour relancer la vérification des ressources au premier mouvement. Le maintien de l’équilibre reste disponible.

Une fin debout peut cacher un dernier pas tardif ou une chute suivie d’un relevage. Pour retrouver la chronologie, [lire le CSV](enregistrement.md#suivre-une-chute-en-mode-360). Pour qualifier une marche et son arrêt, consulter les [mesures par direction](../status.md#contrôle-des-directions-intermédiaires).

## Duel d’équilibre

1. Ouvrir **Duel** avec J. Choisir la main et une cible à 33 cm, puis **Lancer le duel**. Après deux secondes, la traction commence. À gauche, R29 reçoit une demande de pas. À droite, R30 adapte sa posture et son pas.
2. Suivre le pied bleu de R30. Le jeu passe au ralenti (×0,25) dès que le vol est confirmé. Appuyer sur **D** ou **Lâcher** dans la zone verte. Les deux ressorts se coupent ensemble.
3. Attendre les trois secondes d’observation. Pour marquer, R30 doit éviter la chute, tout appui hors des pieds et tout arrêt de commande, puis rester [au calme pendant la dernière seconde](mesures.md#lire-les-lâchers-r30). Le résultat de R29 ne change pas le score.
4. Choisir **Au lâcher** (cible), puis **Mesures** (graphique) pour comparer les forces. Avec **Tester le maintien**, observer la réponse de deux témoins sans demande de pas aux mêmes forces. Leur tableau donne accès au [CSV des quatre essais](enregistrement.md#export-du-duel).
5. Pour ne garder que la manche, fermer les mesures et utiliser la flèche de téléchargement avant de rejouer ou de quitter le Duel. Le [guide du Duel](duel.md) détaille les mesures et la relecture.

| Course de la cible à la main | Avance à viser pour le pied de R30 |
|---:|---:|
| 15 cm | 16 ± 6 mm |
| 27 cm | 23 ± 5 mm |
| 33 cm | 30 ± 4 mm |

Le premier vol est confirmé après 50 ms de garde positive avec moins de 1 N sous le pied levé et au moins 30 N sous l’autre. Une fois l’équilibre retrouvé, une visée exacte rapporte 100 points, une visée au bord de la zone 50. Un lâcher hors zone, hors du premier vol confirmé ou automatique après 4,5 s de traction donne zéro. **P** suspend la manche et permet de s’entraîner sans enregistrer de record. Voir les [règles de calcul](../../web/mujoco/duel.js).

## Comparer deux lâchers précoces

1. Au départ en pause, ouvrir **Scénarios** (S) et choisir **R29 · Lâcher précoce**. Attendre la fin des 16 s simulées.
2. Réinitialiser (R), rouvrir **Scénarios** et choisir **R30 · Lâcher précoce**. Laisser finir le second essai.
3. Ouvrir **Analyse** (A) et activer **Comparer à l’essai précédent**. Examiner **Force extérieure · N** autour de **12,20 s**, puis **Charges plantaires · N** après le lâcher. La référence rose correspond à R29.

Les deux scénarios préparent le mannequin pendant 10 s, puis tirent la main gauche pendant 2,20 s avec une cible à 33 cm. Dans le [cas A41](../experiments/r30-A.csv), qui reprend ces réglages, R29 chute et R30 retrouve l’équilibre. Le banc observe les trois premières secondes après la coupure. L’atelier en montre 0,8 s de plus.

## Navigation

| Intention | Souris, clavier ou tactile |
|---|---|
| Comparer les deux pas | J ou Duel, D pour lâcher, P pour suspendre, Échap pour revenir à l’atelier |
| Tourner | Glisser sur le fond, flèches ou menu des vues |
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
| Mouvement | Transitions courtes des commandes, réduction avec la préférence système. Les poses proviennent des corps simulés. Aucune interpolation esthétique des articulations. |

Le rendu Three.js WebGL 2 associe les éléments de surface à chaque corps et conserve un sol fixe. Une projection Canvas de secours simplifie le volume si WebGL est indisponible. Le calcul du ressort, les contacts et les contrôleurs restent indépendants de ce choix. Le rendu peut ralentir sur un appareil peu puissant. Observer les fréquences réelles avant de confondre une cadence visuelle faible avec un déplacement ralenti.

## Ce que l’on peut conclure

Les deux charges sont des réactions résolues, la garde est une grandeur géométrique et le choix d’appui est une commande. La DCM et la marge anticipée restent des estimations. Une séparation visible sur une image ne qualifie pas un pas. Les fenêtres de 2 400 images sont destinées à l’exploration. Pour une question sur un intervalle de 1,25 ms, consulter les [mesures originales](mesures.md). Les limites de R29, les tractions arrière et les lâchers en vol sont décrits dans le [bilan de décision](r29.md).
