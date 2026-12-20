# Compléments exploratoires

## Limiter la reprise au deuxième pas

La [série principale](plan.md) de 64 impulsions compare la suite libre à l’interdiction de tout nouveau pas après la première réception. Elle donne 59 arrêts stricts et quatre chutes en suite libre contre 35 arrêts stricts et 23 chutes en maintien. Le témoin à 180° montre trois placements. La différence entre commandes englobe le rapprochement ultérieur.

Après cette lecture et avant le calcul complémentaire, [figer l’empreinte des 64 lignes initiales](second-supplement.json). Rejouer les trois mondes (libre, maintien et contrôle sans instrumentation) et exiger la même empreinte globale. Dans un quatrième monde, laisser le contrôleur décider du premier mouvement après réception. Dès son déclenchement, interdire les suivants avec la même règle que pour le maintien. Contrôler le préfixe jusqu’à la fin de cette deuxième commande et compter les placements réels à part. Comparer les trois politiques sur les mêmes 64 impulsions, sans supprimer les tentatives qui échouent à poser le pied. Garder les mêmes mesures de dérive, de collision et d’arrêt. Ce complément décrit les mêmes cas et ne constitue pas un groupe indépendant.

## Distinguer le transfert mécanique et la stabilisation

Les 16 séquences initiales réussissent après une seconde calme. La poussée au relais, au transfert commandé ou 40 ou 160 intervalles plus tard provoque 16 rechutes par condition. À 400 intervalles, huit séquences réussissent. Dans les 16 cas, la variation de charge de cinq points est mesurable indépendamment de la commande de transfert.

Après cette lecture et avant les calculs suivants, [figer l’empreinte des six conditions initiales](restart-supplement.json). Rejouer les 16 séquences et exiger la même empreinte globale. Ajouter le premier changement de cinq points de la part de charge droite par rapport au relais, même si le transfert commandé existe. Tester aussi le premier instant de 200, 400 et 600 intervalles calmes consécutifs (0,25, 0,50 et 0,75 s), après au moins quatre secondes depuis la fin de la poussée initiale comme dans le témoin. Garder la même définition du calme, le même temps maximal, les mêmes forces et les mêmes verdicts. Ces mesures décrivent les 16 couples connus. Elles ne servent ni à choisir un nouveau réglage du produit ni à annoncer un délai sûr pour un autre geste.

## Vérifier les séparations du pied non comptées comme pas

Sur les 24 arrêts gagnés en autorisant une deuxième commande, huit n’ont qu’une pose comptée. Diagnostic décidé après cette lecture. Rejouer **les 64 essais** de la condition `only` sans l’instrumentation des normales prévues et exiger les trajectoires intégrales de [la série déjà mesurée](second.json), empreinte des lignes `71416db2acf1d69520cc67e0d7b5322acd56547c0aada4b7b60b3dd43787cf48`. Décrire toute séparation des deux pieds, y compris les épisodes commencés avant la réception. Recompter les 40 intervalles à 8 mm, le soutien opposé, le déplacement de 30 mm et les 40 intervalles de recharge au-dessus de 30 N. Retenir tous les motifs de refus simultanés. Exiger les mêmes poses, aux mêmes dates, que le compteur de l’atelier. Conserver les seuils inchangés.

## Retrouver les tentatives internes à 94°

Le [bilan de décembre](https://github.com/berenif/LaboratoireHumain/blob/78f37a6cd94649b8ad7daec32ed71c85a1b801c3/docs/status.md) distingue deux tentatives internes pour un relevage à 94°. La nouvelle série enregistre une tentative avant la reprise au calme. Pour dater cette différence, appliquer la poussée de 120 N pendant 0,4 s après deux secondes de préparation, jusqu’au premier calme du banc. Rejouer la révision du bilan, les sept révisions intermédiaires qui ont changé le banc ou les modules physiques concernés et `cbb0c30`. Employer les modules de chaque révision et le même moteur. Ne pas solliciter la marche dans cette vérification de l’état qui précède le second effort. Une différence entre versions ne suffit pas pour l’attribuer à un réglage particulier.

Les neuf révisions donnent la même trajectoire et une seule tentative. Vérifier également les quatre versions du contrôleur antérieures au bilan, de `b9745a2` à `e08a206`. Exiger l’empreinte `2400443ca2b30cd92050462c1cb2e32c4f8f302472213a67b83ba902b6cb4df2` sur les neuf lignes déjà mesurées.

## Reproductibilité sur le moteur de l’intégration continue

La conversion BVH donne les mêmes octets sous Node 22.13.0 et 24.22.3. Rejouer aussi les neuf journaux physiques complets et les deux listes de tests sous Node 22.13.0 dans un dossier vide. Comparer les lignes JSONL ordonnées, les signatures complètes des trajectoires, les verdicts et les tableaux dérivés aux exécutions sous Node 24.22.3. Garder les reçus de provenance séparés des valeurs physiques. Publier tout écart, même s’il ne change pas la décision du protocole. Les relectures des mêmes entrées ne changent aucun effectif.

## Vérifier les descriptions CMU sans espace

Après la lecture des résultats du premier complément, l’index révèle des mots accolés comme `RunningStraight`, `JogThrough` et `StartRun`. Avant de lire ces mouvements, [figer les 24 prises](running-labels.json) trouvées en séparant une minuscule ASCII de la majuscule suivante et en appliquant la même expression de course. Exclure les 286 prises déjà traitées. Le sujet 104 a participé au développement. Les sujets 78 et 102 demandent le contrôle des liens de mouvement et de squelette.

Vérifier sur les 310 prises l’indépendance vis-à-vis du développement, les doublons et les liens indirects. Garder les deux banques initiales et la première sélection complémentaire intactes. Appliquer les mêmes seuils géométriques, de suspension et de vitesse, sans accélérer ni ralentir les mouvements. Publier la sélection, les refus et les éventuels cycles. Tester la couverture des 30 commandes avec ce deuxième complément, seul et en réunion. Même un résultat favorable resterait exploratoire.
