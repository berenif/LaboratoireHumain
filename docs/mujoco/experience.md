# Accueillir le petit compagnon

Trois agents ont évalué séparément l’Atelier, Présence et les parcours transversaux, y compris les rapports P1 et P2. Leurs 178 observations initiales regroupent les commandes qui se comportent de la même façon. Un même parcours peut avoir été étudié sous plusieurs angles. Chacune des 36 activités et chacun des cinq défis a sa propre note.

Chaque agent a ensuite réévalué ses priorités, soit 26 observations au total. Il a noté sur 5 la **facilité**, la **clarté du retour** et la **douceur**. Ces appréciations aident à choisir des améliorations et ne mesurent pas la satisfaction d’un panel de visiteurs.

## Changements retenus

- Le premier geste reste visible jusqu’à la prise quand l’espace le permet. L’aide explique comment jouer, relâcher et retrouver la séance.
- Les deux pièces partagent un décor ensoleillé et un fond neutre au choix. Les terrains spéciaux et les vues de mesure conservent leur fond neutre. Les objets du décor sont visuels et ne modifient aucune collision.
- Les commandes de Présence restent accessibles au repos. Les 41 fiches précisent le geste et le moment où agir. Ouvrir le carnet pendant un jeu suspend sa progression.
- Les commandes au clavier retrouvent leur point de départ. Les rapports indiquent comment sortir d’une recherche vide et conservent le relevé sélectionné si une importation échoue.

Après la seconde lecture, la poignée du cerceau a été agrandie et placée en haut de la cible. Le carnet indique désormais « Partie en pause » et distingue « Recommencer » de « Commencer ». Sur les petits écrans, le bouton de fermeture de l’aide reste accessible pendant le défilement. En cas d’échec au démarrage, le bouton de rechargement prend le focus et remplace les consignes de jeu. Les observations des agents ci-dessous restent celles des versions qu’ils ont examinées.

## Atelier

La première scène attire le regard vers le sourire et les pattes. Sur téléphone, il faut ouvrir Simulation pour lire comment les saisir. À 390 px, les valeurs des appuis ont déjà remplacé le conseil initial. Les principales priorités sont de montrer un premier geste, de laisser le temps de comprendre les commandes et de faciliter le retour au jeu libre.

Notes de la version initiale `19b9666`, sur 5. **F/R/D** désigne la facilité de prise en main, la clarté du retour et la douceur ressentie. Un 1 indique un obstacle majeur, un 3 un usage possible avec effort et un 5 une interaction évidente ou particulièrement accueillante. Ces notes sont des appréciations de conception.

**T** indique un parcours essayé dans Chromium. **L** indique une lecture de l’interface et du code. Pour des commandes identiques, le test porte sur un exemple. Le contrôle a couvert les vues de 320 × 568 à 1366 × 830, dont le paysage à 844 × 390. Il ne qualifie ni les performances sur téléphone réel ni les résultats des modèles physiques.

### Arrivée, manipulation et caméra

| Interaction | F/R/D | Vérification | Point à conserver ou à améliorer |
|---|---|---|---|
| Chargement, réveil et animation du salut | 4/3/3 | T | Conserver le démarrage spontané et remplacer le nom du moteur par un accueil bref. |
| Premier geste sur les pattes | 2/3/3 | T | Afficher un geste simple près de la scène, puis laisser la place aux mesures. |
| Présence, retour à l’Atelier | 4/4/4 | T | Conserver la séance et expliquer où les souvenirs se créent. |
| Le retrouver, invitation après un premier contact | 4/4/5 | L | Garder le rappel du geste appris sans attirer continuellement le regard. |
| Survol, choix d’un membre ou d’une cible | 4/4/4 | T | Garder le nom du membre et les contours autour des pattes. |
| Saisir, soulever, relâcher une main | 4/5/5 | T | Conserver le gant et le regard qui suit la prise. |
| Tirer le torse, un bras ou une jambe, marcher et courir | 3/4/4 | L | Expliquer que la distance du geste règle l’allure. |
| Prévisualiser une traction en pause avec Ctrl | 2/3/3 | L | Rendre le geste repérable dans l’aide consacrée à la prise. |
| Annuler la prise ou la traction avec Échap | 4/4/4 | T | Protéger la sélection quand on ferme simplement une feuille mobile. |
| Pousser au disque, maintenir les flèches et relâcher | 4/4/3 | T | Garder l’effort en N et expliquer la différence entre le point vert et le disque. |
| Rotation, déplacement, sélection avec O, H, V et les flèches | 3/4/3 | T | Réunir les raccourcis dans une seule rubrique. |
| Glisser le fond, déplacer avec Maj, pincer ou utiliser la molette | 4/4/4 | L | Expliquer la différence entre toucher le compagnon et toucher le fond. |
| Vues, zoom, recentrage et touches +, −, 0 | 4/4/4 | T | Garder un retour immédiat au cadrage initial, même en portrait. |
| Masquer ou réafficher l’inspecteur avec F | 4/3/3 | T | Synchroniser l’état annoncé après F, Analyse et un changement de largeur. |
| Simulation et Analyse sur téléphone | 4/3/3 | T | Annoncer la fenêtre et retrouver la commande d’origine à la fermeture. |
| Couches rapides et liste complète, L | 4/4/3 | T | Garder les couleurs et les formes associées aux forces, appuis, traces, axes et autres repères. |
| Expressions, pelage, géométries avec G | 4/4/4 | T | Préserver le réglage de détail et le choix d’un mouvement réduit. |
| Masquer toutes les couches | 4/4/3 | T | Distinguer une scène épurée de la désactivation des expressions. |
| Aide, raccourcis et fermeture par Échap | 2/3/2 | T | Remplacer les neuf paragraphes successifs par des réponses courtes classées par geste. |
| Accès aux sources et licences | 3/3/3 | L | Garder le lien lisible sous les rubriques d’aide. |

### Simulation et terrain

| Interaction | F/R/D | Vérification | Point à conserver ou à améliorer |
|---|---|---|---|
| Réinitialiser avec R et saluer pendant deux secondes | 4/4/4 | T | Préciser qu’il fait ensuite une pause, sans perdre le terrain. |
| Changer de corps ou de contrôleur | 3/2/3 | T | Annoncer le retour au départ au changement de corps. |
| Assistance du disque et rattrapage adaptatif | 3/3/3 | T | Séparer la limitation de la force et la correction des appuis. |
| Coordination humaine sur le corps de référence | 3/4/3 | T | Préciser le corps requis et les conditions du guidage. |
| Choisir poussée ou traction, cible et direction | 4/4/3 | T | Rappeler que ces directions restent fixes quand on tourne la caméra. |
| Intensité, déplacement, durée et instant du lâcher | 4/4/3 | T | Faire annoncer les unités avec chaque valeur, y compris au clavier. |
| Appliquer un effort, P, maintenir et relâcher | 4/4/3 | T | Donner un exemple doux et préciser comment interrompre la poussée. |
| Aide sur les perturbations | 2/3/2 | T | Distinguer le geste libre, le disque et la programmation de l’effort. |
| Terrain avec T, six reliefs, paramètre et adhérence | 5/4/4 | T | Conserver les croquis et les conseils propres au relief choisi. |
| Appliquer le terrain et revenir au sol plat | 4/4/3 | T | Rendre explicite la remise en pause et le changement de modèle. |
| Adaptabilité et Mesure mobile, navigation entre les deux | 3/3/3 | T | Distinguer l’essai sur le mannequin de la mesure de l’appareil. |
| Morphologie, correction des bras et intention | 3/4/3 | L | Conserver les explications du réglage à côté de la commande. |
| Essayer en marche ou choisir une main et une force | 3/4/3 | L | Rappeler les trois phases et le bilan attendu. |
| Appliquer et quitter P2 | 4/3/3 | L | Signaler la réinitialisation et le retour des scénarios de référence. |
| Mesurer la marche ou le relevage, toucher le fond, nommer et exporter | 3/3/2 | L | Mettre en avant les six touches et l’export avant l’essai suivant. |

### Scénarios, marche et défi

| Interaction | F/R/D | Vérification | Point à conserver ou à améliorer |
|---|---|---|---|
| Scénarios avec S, réinitialiser et choisir | 3/3/2 | T | Replacer le focus sur le premier choix disponible après la remise à zéro. |
| Essais R26, R29, R30, lâchers précoces et suivi du protocole | 3/4/3 | T | Conserver la durée et les étapes, mettre l’objectif avant le numéro du protocole. |
| Impulsion au torse | 3/3/2 | L | Rendre le déclenchement immédiat explicite. |
| Départ connu GetUp, limites et suite SLOW | 2/4/2 | L | Décrire la pose initiale et les conditions nécessaires à la suite. |
| Marche avec M, boussole, angle, miroir | 4/5/4 | T | Conserver l’orientation visuelle et le libellé de direction. |
| Force, durée, orientation initiale et identifiant précis | 3/4/3 | T | Garder les réglages fins derrière une rubrique et montrer un identifiant valide. |
| Lancer, interrompre ou attendre l’arrêt | 4/4/4 | T | Garder Lâcher visible et expliquer les quatre secondes d’observation. |
| Geste du disque, trois modèles et import JSON | 4/4/3 | T | Conserver les noms concrets et l’aperçu avant lancement. |
| Parcourir le geste, régler le départ, changer de modèle | 4/4/3 | T | Signaler le passage d’une consigne à la suivante avec les flèches. |
| Avec aide, sans aide et rattrapage | 3/4/3 | T | Distinguer les deux aides indépendantes et annoncer le risque de chute. |
| Bilan avec B, critères et appuis gauche et droit | 3/4/3 | T | Exposer d’abord le résultat, puis les valeurs détaillées. |
| Revoir le lâcher et quitter l’extrait avec Échap | 4/4/4 | T | Conserver la lecture ralentie et le retour à la prise entière. |
| Revoir le pic, chaque pied et le geste du disque | 3/4/3 | L | Garder le repère du pied en orange pendant la mesure. |
| Comparer les aides, refaire, changer le départ et reprendre les réglages | 3/4/3 | L | Séparer les décisions du prochain essai des résultats de la prise actuelle. |
| Défi avec D, règles, distance et choix de main | 4/4/4 | T | Conserver les trois étapes et l’avertissement de réinitialisation. |
| Lâcher avec D, compte à rebours, résultat et record | 4/5/3 | T | Donner un conseil pour le prochain essai en cas de chute. |
| Ralenti, rejouer et quitter le défi | 5/4/4 | T | Garder les mesures et la même main lors d’une nouvelle manche. |

### Temps, mesures et fichiers

| Interaction | F/R/D | Vérification | Point à conserver ou à améliorer |
|---|---|---|---|
| Pause, reprise, image suivante et vitesse | 5/4/4 | T | Conserver les verbes adaptés à la phase et la vitesse choisie. |
| Relire la prise, début, fin et images avec les flèches | 4/4/3 | T | Expliquer que la relecture parcourt les poses enregistrées. |
| Retour au direct | 3/3/3 | T | Distinguer le retour à la dernière pose et la reprise de la simulation. |
| Lecture des huit courbes, fenêtre de six secondes et sélection d’un instant | 4/4/3 | T | Conserver les unités et signaler que la courbe commande la relecture. |
| Comparer des prises et masquer la référence | 2/3/2 | T | Montrer les prérequis avant le clic, au lieu de les limiter à un message temporaire. |
| Qualité du mouvement, articulations, contacts, virages, couples et marqueurs | 3/4/2 | L | Laisser les mesures détaillées repliées et garder les marqueurs accessibles. |
| Charger et retirer une référence de marche | 3/3/3 | L | Garder le retour de validation et rendre le focus à la commande de chargement. |
| Ouvrir la comparaison de coordination A/B | 3/4/3 | T | Expliquer quand le dernier effort ou un exemple est disponible. |
| A/B, choisir un exemple, une commande ou une paire et calculer | 3/4/3 | L | Conserver la progression et les limites de comparaison. |
| A/B, lecture synchronisée, caméra, vitesse et curseur | 4/4/3 | L | Garder une horloge commune et identifier les deux vues. |
| A/B, foulée, axe, pose du pied et export de la paire | 3/4/3 | L | Rapprocher l’instant affiché du mouvement étudié. |
| Capturer en PNG et télécharger les mesures CSV | 4/4/3 | T | Afficher une consigne de reprise si le navigateur ne génère pas l’image. |
| Export JSON du mouvement ou du geste | 3/4/3 | L | Indiquer comment réutiliser le fichier et quel effort il contient. |
| Perte de focus, mise en arrière-plan ou erreur de chargement | 3/3/3 | L | Préserver la pause automatique et proposer une action de reprise explicite. |

**Contrôle après modification.** Chromium a affiché puis retiré le conseil après une prise. Le salut s’est arrêté à 2,000 s. Le clavier a permis de fermer l’aide, de restaurer l’inspecteur avec Analyse et d’atteindre le premier scénario après réinitialisation. À 390 px, Échap a rendu le focus à la scène ou à la commande d’ouverture selon le parcours. La traction annonçait bien 33 cm et 3,8 s dans les attributs accessibles. Ces contrôles portent sur le comportement de l’interface.

### Deuxième avis sur neuf parcours prioritaires

Même grille F/R/D, après modification. J’ai repris ces parcours dans Chromium en rendu Canvas, à 320 × 568, 390 × 844 et 1101 × 768. Les notes reflètent mon appréciation de cette seconde visite.

| Interaction | Avant | Après | Observation et limite restante |
|---|---|---|---|
| Réveil du compagnon | 4/3/3 | 4/4/5 | Le tapis et la lumière de la pièce attirent le regard vers son visage. Le chargement ne donne pas de durée. |
| Premier geste sur les pattes | 2/3/3 | 4/4/5 | À 390 px, le conseil tient sur deux lignes et s’efface dès la prise. À 320 × 568 il reste masqué pour dégager les mains. |
| Aide et raccourcis | 2/3/2 | 4/4/4 | Les six rubriques donnent un accès direct aux gestes. La liste des touches exige encore de faire défiler sur téléphone. |
| Simulation et Analyse sur téléphone | 4/3/3 | 4/5/4 | Échap retrouve la scène après A et le bouton d’origine après un clic. Le panneau masque encore une grande partie du compagnon. |
| Masquer l’inspecteur avec F | 4/3/3 | 4/5/4 | L’état annoncé suit la fermeture et la réouverture avec A. L’icône seule demande d’apprendre le raccourci. |
| Régler une traction | 4/4/3 | 4/5/4 | Les libellés accessibles suivent le réglage, ici 34 cm et 3,9 s. Les réglages restent sous le premier écran mobile. |
| Aide sur les perturbations | 2/3/2 | 4/4/4 | L’exemple à 25 N précède les détails du ressort. Il faut encore retrouver le corps et le mode demandés. |
| Scénarios après remise à zéro | 3/3/2 | 4/4/3 | Le clavier atteint directement le premier choix disponible. Les codes R26 à R30 restent à découvrir. |
| Comparaison de deux prises | 2/3/2 | 3/4/3 | La marche à suivre apparaît avant le clic. Il faut toujours enregistrer deux prises séparées par une réinitialisation. |

## Présence

**Le point le plus sensible est le temps de lecture.** Pendant « Tape m’en cinq », ouvrir Souvenirs consommait 0,86 s sur les 7 s accordées en une seconde de lecture. Après correction, le chronomètre est resté fixe et la tape a été réussie au retour. En jeu libre, le carnet continue de suivre l’humeur du compagnon.

Les notes portent sur la version initiale `19b9666`. Chaque triplet donne la **facilité**, la **clarté du retour** et la **douceur** sur 5. Une note de 1 signale un obstacle important, 3 une interaction compréhensible après essai et 5 une expérience immédiate et rassurante. Il s’agit d’un jugement de conception.

Dans Chromium, j’ai ouvert, lancé et quitté les 41 fiches avec le toucher émulé à 360 × 740 et les animations réduites. J’ai aussi examiné les écrans à 650 × 345 et 1 200 × 810. Sur ordinateur, j’ai essayé la caresse, la pause, le recentrage, le passage entre les deux volets du carnet, l’annulation de l’effacement et la réussite de « Tape m’en cinq ». Les autres conditions de réussite, les variantes de gestes et les souvenirs avancés ont été évalués à partir du code. Les notes ne mesurent ni un taux de réussite ni des performances sur téléphone physique.

### Jouer librement et consulter le carnet

| Interaction | F / R / D | Observation et priorité |
|---|---|---|
| Arriver et découvrir les prises | 3 / 4 / 4 | Le gant montre la prise. Expliquer le premier glisser et le lâcher. |
| Revenir après une absence | 4 / 5 / 5 | Préserver le réveil, le salut et la possibilité d’attendre. |
| Approcher la main et saisir | 4 / 5 / 5 | Laisser le regard et le gant guider le contact. |
| Caresser ou tapoter la tête | 4 / 5 / 5 | Distinguer une pose longue des tapes et proposer ce geste en premier. |
| Toucher une paume, saluer, serrer la main | 3 / 5 / 5 | Préciser qu’il faut garder la main immobile pour le salut. |
| Lever, mémoriser et rappeler une main | 3 / 4 / 5 | Distinguer les côtés et rappeler le rôle de Maj. |
| Enchaîner deux à quatre signes | 2 / 4 / 5 | Rendre la règle de répétition visible dans l’aide libre. |
| Marcher en tirant une main | 4 / 5 / 5 | Conserver le signal de lâcher et la réaction après la promenade. |
| Fléchir en abaissant une main | 3 / 4 / 4 | Dire quand le laisser se redresser. |
| Épaule, coude, avant-bras | 3 / 4 / 4 | Rendre les raccourcis E, D et A faciles à retrouver. |
| Cuisse, mollet, pied | 2 / 4 / 4 | Le pelage cache les articulations. Regrouper U, N et L avec les gestes de guidage. |
| Pousser le torse, chuter, se relever | 3 / 4 / 2 | Expliquer la surprise et le besoin de reprendre ses appuis. |
| Lancer, relancer et rappeler la balle | 4 / 5 / 4 | Préciser les deux rôles de B selon la distance. |
| Attendre une initiative ou une invitation | 4 / 5 / 5 | Garder les invitations facultatives et les commandes accessibles au repos. |
| Suspendre et reprendre | 4 / 5 / 4 | Donner le raccourci dans l’infobulle. |
| Recentrer | 3 / 4 / 3 | Rassurer sur la conservation des souvenirs avant de cliquer. |
| Entrer et sortir du plein écran | 4 / 2 / 3 | Un refus était silencieux. L’expliquer sans bloquer le jeu. |
| Revenir à l’atelier | 4 / 4 / 4 | Garder le lien disponible pendant les temps calmes. |
| Ouvrir Gestes et retrouver l’aide libre | 2 / 3 / 3 | Le réglage du pelage précédait les gestes. Mettre l’aide avant les familles. |
| Filtrer, déplier et commencer | 4 / 4 / 4 | Conserver la démonstration et nommer chaque bouton avec l’activité. |
| Régler le pelage | 4 / 4 / 3 | Ranger le choix visuel sous les activités. |
| Lire la progression et revoir une consigne | 3 / 4 / 3 | Rouvrir la bonne fiche pendant le jeu. |
| Accepter, changer d’idée ou refuser | 4 / 4 / 5 | Rappeler les trois choix et leurs touches. |
| Retirer un repère, partir et donner un signal | 3 / 4 / 4 | Préserver les boutons près du jeu et les raccourcis contextuels. |
| Reprendre, réessayer, rejouer ou continuer | 4 / 4 / 4 | Garder les propositions facultatives et le retour direct au jeu libre. |
| Interrompre la prise ou quitter le jeu | 4 / 4 / 4 | Expliquer les deux usages d’Échap. |
| Lire l’humeur, les moments et la confidentialité | 4 / 5 / 5 | Garder la voix du compagnon et la mention du stockage local. |
| Consulter Souvenirs pendant un défi | 2 / 2 / 2 | Suspendre le délai comme dans Gestes. |
| Relancer un favori ou un rituel | 4 / 4 / 5 | Conserver les gestes familiers à portée de main. |
| Revoir, inverser ou finir une suite | 4 / 4 / 5 | Garder le détail de chaque signe auprès de ses commandes. |
| Lire les réussites, premières fois et records | 4 / 5 / 5 | Préserver les dates et les petits récits. |
| Passer entre les volets, fermer et reprendre | 3 / 4 / 4 | Rendre le focus au déclencheur ou au jeu. |
| Effacer, annuler ou confirmer | 4 / 4 / 4 | Échap doit d’abord annuler le choix définitif. |
| Retrouver la scène après une erreur | 1 / 2 / 1 | Proposer de recharger la scène dans un langage simple. |

### Les 36 activités et les 5 défis

Pour chaque fiche, la dernière colonne indique la précision à apporter au premier essai. Les titres, les gestes physiques et les critères de réussite sont conservés.

| Contact et mouvement | F / R / D | Priorité |
|---|---|---|
| Tape m’en cinq | 4 / 5 / 5 | Attendre le signal, même si la main monte déjà. |
| Une tape sur l’épaule | 4 / 5 / 5 | Montrer le haut du bras et la touche de chaque côté. |
| Guider l’avant-bras | 3 / 4 / 4 | Relâcher à la première résistance. |
| Guider le coude | 3 / 4 / 4 | Laisser le temps à l’autre épaule de bouger. |
| Caresses et tapotements | 3 / 4 / 5 | Tenir le premier contact avant les deux tapes rapprochées. |
| Balancement | 4 / 4 / 4 | Guider les trois pressions en douceur. |

| Équilibre et coordination | F / R / D | Priorité |
|---|---|---|
| Lever un pied | 3 / 4 / 4 | Attendre le signal du transfert de poids. |
| Sur un pied | 3 / 5 / 4 | Lâcher dès le décollage pour voir la durée d’appui. |
| Changer d’appui | 3 / 4 / 4 | Maintenir une légère pression jusqu’au signal. |
| Flexions à deux | 4 / 5 / 4 | Attendre le redressement entre les essais. |
| Résister puis relâcher | 3 / 4 / 3 | Relâcher quand le bras se raidit. |
| Statue | 3 / 4 / 4 | Déclencher la marche avant « Stop ». |

| Signes et imitation | F / R / D | Priorité |
|---|---|---|
| Double salut | 4 / 5 / 5 | Insister sur la proximité des deux tapes. |
| Jeu du miroir | 4 / 5 / 5 | Maintenir puis libérer une main pour voir l’autre bras. |
| À votre rythme | 3 / 4 / 5 | Alterner les paumes et ménager une pause après les tapes. |
| Suivez le guide | 3 / 4 / 4 | Préciser que la droite du compagnon apparaît à gauche. |
| À l’envers | 3 / 4 / 4 | Expliquer comment commencer sans suite apprise. |
| À vous de finir | 3 / 4 / 5 | Distinguer l’apprentissage du dernier geste à compléter. |

| Marche et exploration | F / R / D | Priorité |
|---|---|---|
| Viens ici | 4 / 4 / 5 | Choisir le sol à quelques pas de lui. |
| Main dans la main | 3 / 5 / 5 | Lâcher après le premier pas guidé. |
| Suivre un chemin | 4 / 4 / 4 | Indiquer le nombre de repères et le départ. |
| Stop et encore | 3 / 4 / 3 | Attendre le premier pas puis l’arrêt complet. |
| Changer de direction | 2 / 4 / 3 | Choisir un point assez loin puis tourner après le premier pas. |
| Retour au cercle | 4 / 4 / 5 | Prévoir l’aller s’il est déjà au centre. |

| Balle et dalles | F / R / D | Priorité |
|---|---|---|
| De la main gauche | 3 / 4 / 4 | Attendre la balle du côté de sa main gauche. |
| Une main puis l’autre | 3 / 4 / 4 | Patienter avant le deuxième lancer. |
| Viser le cerceau | 3 / 4 / 4 | Distinguer le déplacement du cerceau et le lancer. |
| Renvoi tout doux | 2 / 4 / 3 | Donner un geste concret avant la vitesse visée. |
| Cible mobile | 3 / 4 / 4 | Dire quand lancer la balle. |
| Dalles lumineuses | 4 / 5 / 5 | Montrer le départ et le lien entre appui et lumière. |

| Habitudes et complicité | F / R / D | Priorité |
|---|---|---|
| Invitation à jouer | 4 / 5 / 5 | Nommer le choix « Autre idée » et la touche V. |
| Notre salut | 3 / 4 / 5 | Prévoir la caresse dans un rituel. |
| Apprendre une suite | 3 / 4 / 5 | Nommer « Terminer » après deux gestes. |
| Il s’entraîne | 5 / 4 / 5 | Autoriser une première observation sans souvenir. |
| Se réconcilier | 4 / 5 / 5 | Laisser une respiration avant le contact suivant. |
| Notre rituel | 3 / 4 / 5 | Expliquer le premier essai sans habitude. |

| Défis à deux | F / R / D | Priorité |
|---|---|---|
| La poignée de main secrète | 3 / 5 / 5 | Attendre qu’il présente sa main droite pour la dernière tape. |
| Le parcours d’équilibre | 2 / 4 / 4 | Compter les trois dalles, puis guider et lâcher le pied. |
| Ensemble au cerceau | 2 / 4 / 3 | Annoncer les trois renvois et le changement de cible. |
| Le duel d’imitation | 3 / 4 / 4 | Expliquer l’alternance jusqu’au sixième signe. |
| Une réaction inattendue | 3 / 4 / 2 | Laisser du temps pour rassurer le compagnon après la surprise. |

### Seconde lecture de neuf interactions prioritaires

Même grille F/R/D, du premier accueil à la reprise du jeu. J’ai refait les essais dans Chromium avec le rendu Canvas et les animations réduites. Pour les deux jeux mobiles ci-dessous, les notes concernent la fiche et le démarrage.

| Interaction | Avant | Après | Changement observé et limite restante |
|---|---|---|---|
| Arriver et découvrir les prises | 3/4/4 | 4/5/5 | Le tapis et la lumière donnent une place au compagnon. La consigne décrit le glisser et le lâcher. À 360 px, la balle reste près du bord gauche. |
| Ouvrir Gestes et retrouver l’aide libre | 2/3/3 | 5/4/5 | Le bouton vert reste visible. « Explorer librement » vient en premier. La liste dépliée demande encore plusieurs défilements sur téléphone. |
| Caresser la tête | 4/5/5 | 5/5/5 | Premier exemple de l’aide, réaction rassurante puis souvenir à la première personne. La commande C ne montre pas combien de temps tenir au doigt. |
| Revoir une consigne en cours de jeu | 3/4/3 | 4/5/4 | Gestes rouvre la fiche en cours. Fermer permet de reprendre, mais « Commencer » peut encore faire repartir le jeu du début. |
| Consulter Souvenirs pendant un défi | 2/2/2 | 5/4/5 | Le temps est resté fixe pendant la lecture. J’ai réussi la tape au retour. Aucune mention explicite de la suspension dans le carnet. |
| Rejouer ou continuer après une réussite | 4/4/4 | 4/5/5 | La coche, le mot « Réussi » et le choix « Double salut » distinguent clairement la fin du jeu. La proposition reste limitée à sept secondes. |
| Notre rituel | 3/4/5 | 4/5/5 | Sur mobile, la question et les choix « Accepter » et « Autre idée » restent lisibles. Le refus reste indiqué par une croix sans libellé visible. |
| Ensemble au cerceau | 2/4/3 | 3/4/4 | La fiche annonce les trois renvois et la première consigne isole le choix de la cible. La poignée du cerceau reste petite et proche de la balle. |
| Refus du plein écran | 4/2/3 | 4/4/4 | Un refus simulé explique qu’on peut continuer ici. Le message disparaît après 4,8 secondes. |

## Navigation, accessibilité et rapports hors ligne

Sur téléphone, les deux pièces tenaient à l’écran. Le premier geste se découvrait difficilement, les commandes s’effaçaient au repos sur ordinateur et la lecture des souvenirs pouvait interrompre une partie. Les rapports permettaient déjà une exploration précise au clavier, mais la sortie d’un filtre vide demandait de retrouver le bon réglage.

Les notes de la version initiale `19b9666` expriment une appréciation de conception sur 5. **F/R/D** correspond à la facilité, à la clarté du retour et à la douceur. **T** indique un parcours essayé dans Chromium, **L** une inspection de l’interface et du code. Pour des commandes semblables, un exemple a été essayé. Les tests tactiles utilisent une émulation de 320 × 568 à 390 × 844 et les formats paysage 568 × 320 et 844 × 390, avec réduction des animations. Ils ne couvrent ni un téléphone physique ni un lecteur d’écran.

### Passer d’une pièce à l’autre

| Interaction | F/R/D | Vérification | Point à conserver ou à améliorer |
|---|---|---|---|
| Découvrir l’atelier sur petit écran | 3/2/3 | T | Proposer un geste simple dès l’arrivée et expliquer l’effet des essais sur les souvenirs. |
| Ouvrir Simulation ou Analyse puis revenir avec Échap | 4/4/3 | T | Conserver le retour au bouton activé. Depuis un raccourci sans bouton, redonner le focus à la scène. |
| Afficher l’aide ou les couches puis fermer | 3/3/3 | T | Regrouper les consignes, nommer les icônes et maintenir la fermeture à portée de pouce. |
| Mettre en pause au clavier ou au toucher | 4/4/4 | T | Préserver le libellé de reprise et laisser la pause accessible au repos. |
| Passer à Présence et revenir à l’atelier | 5/4/4 | T | Conserver le focus sur le lien de départ et le contexte de la simulation. |
| Retrouver la pièce avec Suivant | 4/4/4 | T | Garder les réglages et l’historique de chaque pièce. |
| Actualiser ou ouvrir une pièce dans un autre onglet | 4/3/3 | L | Respecter les liens natifs et signaler les souvenirs mis à jour ailleurs. |
| Pivoter le téléphone et retrouver les commandes | 4/4/3 | T | Maintenir les grandes cibles et le texte du guide à 320 px. |
| Attendre en observant le compagnon | 2/2/3 | L | Atténuer les commandes en gardant les boutons visibles et actifs. |
| Ouvrir Gestes, déplier un exemple et fermer | 3/4/4 | T | Donner la priorité au jeu et respecter les animations réduites. |
| Ouvrir Souvenirs ou Gestes au clavier et revenir | 4/4/4 | T | Replacer le focus sur le bouton d’origine ou la scène pendant une activité. |
| Lire les souvenirs au milieu d’un défi minuté | 2/1/1 | L | Suspendre le délai de réponse jusqu’au retour au jeu. |
| Refuser ou confirmer l’effacement local | 4/4/4 | L | Conserver le choix prudent par défaut et le retour d’Échap à la consultation. |
| Revenir après une mise en arrière-plan | 4/4/4 | L | Préserver l’état de pause et interrompre les prises devenues involontaires. |
| Récupérer après un refus du plein écran ou une erreur au démarrage | 2/1/2 | L | Afficher un message lisible dans la pièce et indiquer comment réessayer. |

### Rapports P1 et P2

| Interaction | F/R/D | Vérification | Point à conserver ou à améliorer |
|---|---|---|---|
| Aller aux mesures avec Tab et Entrée | 5/5/4 | T | Conserver le lien d’évitement et la destination focalisable. |
| Parcourir les huit rubriques P1 et les quatre rubriques P2 | 4/3/3 | T | Synchroniser le titre de l’onglet avec chaque rubrique et rendre la sélection lisible. |
| Faire défiler un tableau étroit | 4/4/3 | T | Garder les colonnes d’identification et les intitulés visibles. |
| P1 · Changer d’allure, déplier les appariements et choisir un sujet | 4/4/3 | T | Conserver les effectifs et les réserves de couverture près du choix. |
| P1 · Choisir un instant de contact sur le graphe puis aux flèches | 4/5/3 | T | Reprendre ce passage naturel du toucher au clavier dans Symétrie. |
| P1 · Changer de terrain, de mesure ou de cellule | 4/4/3 | T | Conserver la légende et la cellule active lors du défilement. |
| P1 · Filtrer les paires, trier et chercher un identifiant | 3/2/2 | T | Annoncer l’absence de résultat près des filtres et proposer de les retirer ensemble. |
| P1 · Choisir une paire et un événement | 4/4/3 | T | Conserver les sélecteurs désactivés quand le résultat est vide. |
| P1 · Changer la condition de symétrie et examiner une pose | 3/3/3 | L | Après le toucher d’une barre, donner le focus au curseur de rang. |
| P1 · Comparer les politiques de second pas et lire la grille GetUp | 4/4/3 | T | Conserver les flèches et l’annonce du détail de la cellule choisie. |
| P1 · Filtrer les contrôles A/B et parcourir les pages | 3/3/2 | T | Annoncer le nombre d’essais et faciliter le retour à l’ensemble. |
| P1 · Consulter les archives | 3/2/2 | T | Éviter la sélection automatique d’un CSV d’appariements sans lien avec les archives. |
| P1 · Choisir un tableau et exporter le CSV | 4/4/3 | T | Garder les noms de fichier stables et le choix explicite. |
| P2 · Explorer une série de barres par morphologie | 2/2/2 | L | Rendre la série activable au clavier et au toucher et afficher les angles dans le tableau. |
| P2 · Choisir un corps et ne garder que les échecs | 4/3/3 | T | Expliquer quand tous les essais ont réussi et indiquer comment les revoir. |
| P2 · Filtrer les écarts de glissement V4 | 4/4/3 | T | Garder les unités et le signe des écarts. |
| P2 · Choisir série, main, traction et morphologie V5 | 4/4/3 | T | Conserver l’explication de la portée de l’export pour les sept corps. |
| P2 · Charger les quatre exemples et choisir un relevé | 5/4/4 | T | Conserver le transfert direct du focus et distinguer l’émulation d’un appareil réel. |
| P2 · Importer des relevés valides ou en double | 4/4/3 | L | Conserver l’analyse locale et le signalement des doublons. |
| P2 · Corriger un fichier JSON invalide | 3/3/2 | T | Conserver le relevé déjà choisi et rendre le focus à la commande d’import. |
| P2 · Effacer les relevés de la page | 4/3/3 | T | Rendre le focus à la commande d’ouverture et préserver les fichiers d’origine. |
| P2 · Télécharger les résultats filtrés | 4/4/3 | T | Garder la portée de l’export explicite et désactiver l’action à vide. |

### Huit priorités vérifiées après modification

Les notes avant et après suivent le même ordre **F/R/D**. Les nouveaux parcours ont été essayés dans Chromium.

| Interaction | Avant | Après | Changement observé | Limite restante |
|---|---|---|---|---|
| Fermer Analyse ou Simulation | 4/4/3 | 5/4/4 | À 320 px, Échap rend le focus à la scène après A ou au bouton qui a ouvert le panneau. | L’annonce du dialogue reste à vérifier avec un lecteur d’écran. |
| Observer le compagnon au repos | 2/2/3 | 5/4/5 | Après cinq secondes, les commandes s’atténuent et restent directement accessibles. | La lisibilité en plein soleil reste à vérifier. |
| Lire Souvenirs en pleine partie | 2/1/1 | 5/4/5 | Le temps et l’échéance sont restés fixes. Après Échap, une tape sur la paume a terminé le jeu. | Le contrôle a porté sur « Tape m’en cinq ». |
| P1 · Sortir d’une recherche vide dans Symétrie | 3/2/2 | 5/5/4 | Entrée réaffiche les 180 paires et rend le focus au champ de recherche. | Le tableau demande encore beaucoup de défilement sur téléphone. |
| P1 · Exporter depuis Archives | 3/2/2 | 4/4/4 | Le bouton reste désactivé jusqu’au choix explicite d’un tableau. | Les archives ne disposent pas de leur propre CSV. |
| P2 · Explorer une série de barres | 2/2/2 | 4/5/4 | Le toucher ou Entrée ouvre les douze poussées du corps choisi avec leurs angles. | La sélection porte sur la série entière. |
| P2 · Filtrer les échecs | 4/3/3 | 5/5/4 | Quand tous les essais réussissent, un message explique comment les revoir. | Il faut encore décocher le filtre. |
| P2 · Reprendre après un JSON invalide | 3/3/2 | 5/4/4 | Le relevé choisi reste affiché et le focus revient à l’import. | Le message ne localise pas la faute de syntaxe dans le fichier. |
