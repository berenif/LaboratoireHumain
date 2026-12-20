# Compléments exploratoires

## Limiter la reprise au deuxième pas

La [série principale](plan.md) de 64 impulsions compare la suite libre à l’interdiction de tout nouveau pas après la première réception. Elle donne 59 arrêts stricts et quatre chutes en suite libre contre 35 arrêts stricts et 23 chutes en maintien. Le témoin à 180° montre trois placements. La différence entre commandes englobe le rapprochement ultérieur.

Après cette lecture et avant le calcul complémentaire, [figer l’empreinte des 64 lignes initiales](second-supplement.json). Rejouer les trois mondes (libre, maintien et contrôle sans instrumentation) et exiger la même empreinte globale. Dans un quatrième monde, laisser le contrôleur décider du premier mouvement après réception. Dès son déclenchement, interdire les suivants avec la même règle que pour le maintien. Contrôler le préfixe jusqu’à la fin de cette deuxième commande et compter les placements réels à part. Comparer les trois politiques sur les mêmes 64 impulsions, sans supprimer les tentatives qui échouent à poser le pied. Garder les mêmes mesures de dérive, de collision et d’arrêt. Ce complément décrit les mêmes cas et ne constitue pas un groupe indépendant.

## Distinguer le transfert mécanique et la stabilisation

Les 16 séquences initiales réussissent après une seconde calme. La poussée au relais, au transfert commandé ou 40 ou 160 intervalles plus tard provoque 16 rechutes par condition. À 400 intervalles, huit séquences réussissent. Dans les 16 cas, la variation de charge de cinq points est mesurable indépendamment de la commande de transfert.

Après cette lecture et avant les calculs suivants, [figer l’empreinte des six conditions initiales](restart-supplement.json). Rejouer les 16 séquences et exiger la même empreinte globale. Ajouter le premier changement de cinq points de la part de charge droite par rapport au relais, même si le transfert commandé existe. Tester aussi le premier instant de 200, 400 et 600 intervalles calmes consécutifs (0,25, 0,50 et 0,75 s), après au moins quatre secondes depuis la fin de la poussée initiale comme dans le témoin. Garder la même définition du calme, le même temps maximal, les mêmes forces et les mêmes verdicts. Ces mesures décrivent les 16 couples connus. Elles ne servent ni à choisir un nouveau réglage du produit ni à annoncer un délai sûr pour un autre geste.
