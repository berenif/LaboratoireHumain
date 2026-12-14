# R30 · Le pied peut-il encore rattraper un lâcher ?

Protocole fixé le 14 décembre 2026 à partir de la version 5662c1e. Le [jeu de précision](../mujoco/jeu.md) et les [qualifications R29](../mujoco/r29.md) gardent leurs propres règles.

## Hypothèse et comparaison

Lors d'une traction vers l'avant, le corps se penche en arrière. À la suppression du ressort, la cheville du porteur peut manquer de couple pour freiner le recul. Examiner si le pied encore en vol peut trouver un appui plus utile ou si le corps peut réorganiser le partage des charges après la pose.

Conserver le modèle, le pas de 1,25 ms, les limites des 21 moteurs, la gestion des contacts et les arrêts R29. Aucun accès du contrôleur au temps programmé du lâcher, à la suite du geste ou à son score. R29 en pas demandé est le témoin. Privilégier une réponse déclenchée uniquement après la disparition de la traction, avec égalité des états et des forces jusqu'au lâcher. Si la préparation change avant cet instant, le signaler et comparer les efforts séparément. Une même cible ne suffit pas à garantir une force identique.

## Séries

Repartir à chaque fois du modèle MuJoCo d'origine. Deux secondes de préparation sauf indication contraire. Ressort de l'atelier à l'origine de la main, cible déplacée sur une rampe quintique puis maintenue. Temps de lâcher depuis le début de la traction. Poursuivre trois secondes complètes après le lâcher. Les deux mains se testent séparément.

- Développement libre sur les trois profils de jeu de 15, 27 et 33 cm. Examiner entre autres 2,20 s et 3,00 s à 33 cm, deux chutes R29 connues. Garder les sorties sans chute à 3,80 s comme témoins tardifs. Vérifier également l'essai de l'atelier avec 10 s de préparation et lâcher à 2,20 s.
- Réserve B, ouverte une seule fois après gel du candidat. Chaque ligne du tableau fournit quatre lâchers et deux mains, soit 32 paires de simulations. L'angle est compté depuis +X vers le côté de la main tirée. Les obliques sont de petites variations, sur le même mannequin. Aucun cas de la série V ou des archives ne sert de nouvel essai réservé.

| Cible (cm) | Montée (s) | Angle (°) | Lâchers après la prise (s) |
|---:|---:|---:|---|
| 18 | 1,25 | 0 | 1,97 · 2,48 · 3,08 · 3,66 |
| 24 | 0,85 | −3 | 1,84 · 2,35 · 2,88 · 3,52 |
| 30 | 0,65 | 3 | 1,77 · 2,16 · 2,74 · 3,46 |
| 34 | 0,55 | 0 | 1,91 · 2,29 · 2,86 · 3,64 |

## Lecture avant toute conclusion

Compter séparément chute, autre appui, absence de pas, séparation, reprise de charge, nouvelle perte et calme final. Pour le critère principal, exiger un état fini, aucune chute ni contact non plantaire de normale supérieure à 0,1 N depuis la prise, aucune coupure du contrôleur et, sur la dernière seconde entière, plus de 30 N par pied, moins de 0,2 rad d'inclinaison du tronc et une vitesse du centre de masse inférieure à 0,03 m/s. Un maintien peut satisfaire ce critère sans pas. Publier les gains et les pertes par rapport au témoin.

Suivre chaque séparation de chaque pied avec garde positive et normale inférieure à 1 N sur le même intervalle. Horodater le premier retour puis les 40 intervalles consécutifs de charge bilatérale au-dessus de 30 N. Publier les excursions et la direction du pied, l'écart de pression, les saturations continues, les limites articulaires, la dérive du porteur et les pointes de charge. Contrôler numériquement l'intégration avec le [lecteur Euler](reprise-numeric.md) à 128 ε. Signaler séparément chaque refus et exclure les paires non concluantes de l'attribution d'un gain certifié.

Il s'agit d'une expérience de commande pour le jeu. Même une amélioration sur B ne démontre ni la nécessité d'un pas, ni une capacité générale de rattrapage, ni un comportement humain validé.

