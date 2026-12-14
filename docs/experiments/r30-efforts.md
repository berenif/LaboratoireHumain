# R30 · Comparaison à force de main imposée

Plan complémentaire C fixé après lecture de A et B. Le candidat et le critère demeurent ceux du [protocole de lâcher](r30-protocole.md). Cette contre-épreuve explicative réutilise des cas connus de A. La réserve B est close.

## Question

À course de cible identique, la réponse anticipée de R30 modifie la tension du ressort. Que reste-t-il du gain si chaque commande reçoit exactement les trois mêmes composantes de force, au même point matériel de la main, à chaque intervalle ? Un maintien, un transfert sans demande de pas ou une autre consigne de pose réussissent-ils aussi ?

## Plan avant calcul

- Conserver les deux mains des cinq cas de A ci-dessous. Après 2 s de préparation, rejouer les deux sources au ressort sans changement, puis enregistrer les efforts mondiaux sur les trois axes, jusqu'au lâcher. Exiger les empreintes des poses et des commandes de A. Prolonger chaque essai de 3 s après coupure.
- Construire **20 historiques de force** à partir de ces dix conditions et des deux sources. Les rejouer en boucle ouverte sur R29 en maintien, en transfert, en pas demandé et en automatique, puis sur R30 et sur un témoin de pose de R30. Budget de 20 essais sources et 120 relectures physiques. Aucun réglage. Garder les incidents numériques.
- Pour chaque historique, repartir du modèle public. Exiger l'identité des états à la prise et de chaque force appliquée à l'origine de la main. Le point matériel est commun, sa position dans le monde peut changer. Le contrôleur ne reçoit que l'effort courant. Le rejeu par la politique source doit reproduire exactement toute sa trajectoire. Les 21 moteurs et les contacts restent libres.
- Témoin de pose de R30. À partir du lâcher uniquement, si une consigne de pied libre existe encore, remplacer sa composante vers l'avant par celle du point de décollage. Conserver ses autres composantes, les gains et les limites. Exiger l'identité d'état au lâcher avec R30. Une consigne de pose sur place n'impose pas une pose réelle sur place. Si aucun changement de consigne n'est possible, signaler ce cas comme inactif.

| Conditions de A | Course (cm) | Montée (s) | Lâcher après prise (s) |
|---|---:|---:|---:|
| A03 et A04 | 15 | 1,40 | 2,60 |
| A15 et A16 | 27 | 1,00 | 2,40 |
| A31 et A32 | 33 | 0,50 | 2,20 |
| A37 et A38 | 33 | 0,50 | 3,00 |
| A39 et A40 | 33 | 0,50 | 3,80 |

## Attribution

Conserver le seuil de calme sur la dernière seconde entière, les contrôles d'intégration à 128 ε et le comptage des séparations de A. Comparer les résultats deux à deux en isolant toute paire avec au moins un refus. Publier l'avance et la garde mesurées ainsi que les saturations, la dérive, les limites et les coupures. Un maintien réussi sans vol important suffit à empêcher l'attribution du résultat à la nécessité d'un pas dans ce cas. L'échec de quelques témoins ne prouverait pas une impossibilité mécanique. Un historique de force imposé en boucle ouverte ne reproduit pas l'interaction d'une personne.
