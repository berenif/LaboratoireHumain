# Compléments exploratoires

## Limiter la reprise au deuxième pas

La [série principale](plan.md) de 64 impulsions compare la suite libre à l’interdiction de tout nouveau pas après la première réception. Elle donne 59 arrêts stricts et quatre chutes en suite libre contre 35 arrêts stricts et 23 chutes en maintien. Le témoin à 180° montre trois placements. La différence entre commandes englobe le rapprochement ultérieur.

Après cette lecture et avant le calcul complémentaire, [figer l’empreinte des 64 lignes initiales](second-supplement.json). Rejouer les trois mondes (libre, maintien et contrôle sans instrumentation) et exiger la même empreinte globale. Dans un quatrième monde, laisser le contrôleur décider du premier mouvement après réception. Dès son déclenchement, interdire les suivants avec la même règle que pour le maintien. Contrôler le préfixe jusqu’à la fin de cette deuxième commande et compter les placements réels à part. Comparer les trois politiques sur les mêmes 64 impulsions, sans supprimer les tentatives qui échouent à poser le pied. Garder les mêmes mesures de dérive, de collision et d’arrêt. Ce complément décrit les mêmes cas et ne constitue pas un groupe indépendant.
