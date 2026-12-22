# Présence

[Atelier](atelier.md) · [Démarrer en local](../../README.md#essayer-en-local) · [Ouvrir la pièce en local](http://127.0.0.1:5185/presence.html)

Dans l’atelier, choisissez **Présence**. À votre retour, **Le retrouver** rappelle votre dernière activité. Les essais de l’atelier restent séparés de ses souvenirs. Dans la pièce de jeu, le mannequin peut vous proposer sa paume ou s’intéresser à la balle de lui-même. Laissez-lui le temps de finir de freiner ou de reprendre ses appuis. Si vous intervenez, le contact prend le dessus sur ce qu’il préparait.

## Faire connaissance

| Geste à la souris ou au doigt | Au clavier | Ce qu’on peut observer |
|---|---|---|
| Tirez la balle sur le côté et lâchez-la. | B | Il suit sa course du regard. Il doit la toucher et la faire repartir pour compter un renvoi. Quand il vous regarde à nouveau, relancez-la. |
| Levez sa main, gardez-la en hauteur un instant puis lâchez. | Maintenez ↑ pour sa droite ou Maj + ↑ pour sa gauche. | Il examine sa paume et essaie de reproduire le mouvement avec le même bras. |
| Essayez de l’autre main. Touchez ensuite la première paume. | M pour sa droite, Maj + M pour sa gauche. | S’il se sent en confiance, il peut vous montrer le geste appris de ce côté après son salut. |
| Gardez sa main dans la vôtre sans la tirer. | M ou Maj + M | En confiance, il peut répondre à votre salut en soulevant sa paume contre la traction du ressort. |
| Tirez sa main sur le côté puis relâchez. | Maintenez ← ou → | Il se tourne et marche avec vous. Le souvenir inclut les pas de freinage. |
| Après la marche, choisissez **Rappeler la balle** ou attendez. | B pour le treuil | Le fil s’enroule et le chariot ramène l’attache. Sans réponse, il baisse la main. S’il en a l’énergie, il peut aller chercher la balle tout seul. |
| Baissez une main et maintenez la traction. | Maintenez ↓ ou Maj + ↓ | Il plie les genoux quand la traction vers le bas est assez forte. |
| Glissez sur son torse. | P | Il réagit selon l’effort reçu. Une poussée brusque peut le mettre sur ses gardes. |
| Touchez sa paume ou posez doucement le doigt sur sa tête. | C pour la tête | Sa tension diminue. Il peut vous proposer de reprendre sa main. |

**Échap** interrompt une prise ou ferme le carnet. **G** ouvre le guide et **J** les souvenirs. **Espace** suspend ou reprend la scène. **F** bascule en plein écran si le navigateur le permet. **R** replace le mannequin et la balle au départ, en conservant ses souvenirs.

**Atelier** retrouve la simulation, la caméra et la relecture laissées dans l’autre pièce. La pièce masquée ne fait pas tourner un deuxième moteur. Après une fermeture complète, Présence reprend avec les pieds au sol là où vous vous êtes arrêtés, dans la même direction. La prise du visiteur est relâchée.

## Ce qu’il garde d’une visite

Le choix de la main, la fréquence des jeux et les contacts brusques ou rassurants influencent sa confiance et ses initiatives. Des caresses rapprochées le calment tout de suite. Elles ont moins d’effet sur la confiance que des gestes espacés. Une surprise isolée s’estompe plus vite que la méfiance après plusieurs poussées. Le carnet regroupe les contacts semblables rapprochés et garde jusqu’à douze moments, une pensée sur la dernière absence prolongée et sa dernière réussite personnelle.

Il retient jusqu’à trois gestes. Pour chacun, il garde le côté, les angles atteints par son bras et le temps de montée. Refaire un geste le rend plus familier. Quand il en apprend un quatrième, il privilégie les gestes souvent répétés et en conserve un de chaque main si possible. Son énergie et son humeur font varier le rythme qu’il préfère retrouver. Après une nuit, il peut vous montrer le dernier geste appris puis en reprendre un plus ancien.

Quand la page est masquée ou fermée, le navigateur conserve une date et l’état du personnage. Au retour, le modèle utilise le temps écoulé et l’heure locale pour calculer son repos et faire avancer un projet. Une sortie de moins de trente secondes ne déclenche pas de nouvelles retrouvailles. Après une nuit, il peut s’éveiller puis proposer un jeu familier. Après des semaines, il reprend contact plus prudemment. La pause suspend cette évolution.

Essayez de lui apprendre un geste de la main droite. Après une heure en journée, vous pouvez le retrouver en train de le refaire. S’il se sent en confiance, il tente ensuite de le reproduire à gauche ou de l’enchaîner avec un autre geste connu. Si vous quittez la pièce entre les deux, il garde sa progression. Un nouveau contact peut le faire changer d’idée.

Vous pouvez aussi partir en pleine partie. Il garde l’emplacement de la balle et se rappelle à combien de renvois vous en étiez. Tant que vous continuez à jouer ensemble, il peut reprendre cet échange pendant une journée. Il peut lui-même remettre la balle en mouvement pour attirer votre regard. Seuls les renvois consécutifs après vos lancers font avancer la série. Si vous partez au moment où il demande votre aide, il peut vous retrouver au même endroit et vous montrer à nouveau la balle.

La page fermée n’exécute aucun calcul physique. Au retour, le pendule et le chariot reprennent leur course pour une brève interruption. Après amortissement, la balle reste suspendue à son point d’équilibre. Une courte simulation à 800 Hz amène le personnage dans le mouvement choisi. Un geste réussi doit déplacer la main et atteindre les angles visés. Jouer seul demande de toucher la balle et de la faire repartir. Le carnet distingue ces réussites de vos rencontres. L’absence ne crée aucun contact imaginaire avec vous.

Les données sont locales au navigateur et à l’adresse de la page, sous la clé `laboratoire-humain/presence-v1`. Elles ne sont envoyées à aucun serveur. Les onglets de même origine relisent la mémoire commune. Si le navigateur refuse le stockage, le carnet l’indique et les souvenirs restent accessibles pendant la séance. **Souvenirs → Effacer les souvenirs → Tout effacer** supprime l’historique, les préférences et les gestes appris.

## Ce que calcule la simulation

- Le [contrôleur](../../web/mujoco/presence-behavior.js) demande des postures au solveur d’équilibre. Les gestes volontaires restent soumis aux couples des moteurs, à la gravité et aux contacts du sol. Les yeux, les traits du visage, les doigts et les antennes complètent la pose au rendu.
- Les [prises et pressions](../../web/mujoco/presence-interaction.js) passent par les mêmes contraintes au clavier, à la souris et au toucher. Le modèle commande les 21 moteurs et intègre un pas toutes les 1,25 ms de temps simulé.
- Pendant sa [marche autonome](../../web/mujoco/presence-stride.js), il choisit la direction et l’allure en fonction de la distance à la balle. Il freine puis cherche à la frapper de la paume. Le carnet distingue les pas qu’il vient de faire seul de ceux que vous avez faits ensemble. Le pas demande un décollage du pied, plus de 3 cm de déplacement et une reprise de charge supérieure à 30 N pendant 50 ms.
- La [balle](../../web/mujoco/presence-ball.js) de 160 g est suspendue par un fil extensible. Les contacts avec les sphères et capsules du mannequin exercent une force opposée au même point sur le corps. Le treuil déplace l’attache et modifie la longueur libre du fil.
- La [mémoire](../../web/mujoco/presence-memory.js) et les décisions de jeu sont propres à cette pièce. Les essais, les enregistrements et les comparaisons de l’atelier restent indépendants de vos rencontres.

## Vérification

Depuis la racine du dépôt, après installation des dépendances et de Chromium, lancez `npm run test:presence`. Les [tests du modèle](../../tests/presence-life.test.mjs) mesurent notamment le lever des deux bras, la flexion, les forces de contact et le déplacement de la balle. Le [parcours navigateur](../../scripts/verify-presence.mjs) utilise de vrais événements souris, doigt et clavier. Il avance uniquement l’horloge civile pour tester une nuit d’absence. Avec `npm run test:presence -- --observe`, une observation de deux minutes complète ces essais.

Pour jouer sans réseau, `npm run build:presence:offline` produit un fichier HTML autonome qui ouvre Présence. `npm run build:offline` ouvre d’abord l’atelier. Les deux fichiers contiennent les deux pièces. Les règles de stockage des fichiers locaux varient selon le navigateur. Un serveur local avec une adresse stable facilite les retrouvailles.
