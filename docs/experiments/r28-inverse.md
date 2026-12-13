# R28 · Dynamique inverse instantanée

L'essai de `web/mujoco/r28-inverse.js` demande si la saturation provient de la répartition des efforts après le calcul des accélérations. Quand on l'active, il remplace cette résolution dans la commande de récupération. Il garde les tâches de posture, tronc, pieds et centre de masse. Les accélérations de pied restent des objectifs pondérés. Le solveur ne fixe aucun point du corps dans le monde.

## Problème résolu

Les inconnues sont les 27 accélérations généralisées et quatre coefficients positifs ou nuls par point de contact pied-sol détecté par MuJoCo à l'instant courant. Les lignes correspondantes du jacobien des contraintes `efc_J` sont les arêtes de la pyramide de friction de chaque point. Avec les huit points habituels du double appui, le programme quadratique comporte 59 inconnues.

On forme le vecteur d'efforts généralisés

~~~
b = M a + qfrc_bias − qfrc_passive − J_mainᵀ F_main − J_solᵀ λ
~~~

La poussée externe éventuelle entre aussi dans ce bilan. La traction intervient intégralement sur tous les axes, y compris les articulations du bras. R26 en compensait 60 % sur les six dernières articulations. La comparaison entre solveurs inclut donc cette différence.

Les six premières composantes de b doivent être nulles. Les 21 autres sont les couples articulaires, éliminés algébriquement du programme et bornés par les rapports moteurs du modèle. La positivité de λ impose la friction pyramidale et le caractère unilatéral des réactions. Pour chaque butée supérieure on exige aussi `a ≤ 35² (q_max − q) − 70 v`, avec le signe symétrique pour la butée inférieure. Cette contrainte locale sur l'accélération demandée ne garantit pas l'amplitude réellement observée.

Le critère des tâches R26 est complété par la somme des carrés des coefficients de friction, de poids 0,0002, et par le carré du moment de charge latérale de chaque pied autour du décalage souhaité par R26, de poids 0,25. Tant qu'un contact est détecté, le minimum souhaité sur le futur pied libre est de 6 N en transfert puis décroît pendant les 35 premières millisecondes de flexion. Un coût de poids 0,1 favorise la décharge pendant la flexion et l'avancée. Après une réception établie, le minimum au retour sous traction atteint 9 % du poids. Ces quantités concernent la répartition calculée. Seuls les couples sont envoyés à MuJoCo.

Le solveur utilise une factorisation de Cholesky et une méthode d'ensemble actif sur le dual. Il arrête la recherche après 120 itérations au plus. `residual` est le maximum des écarts absolus aux égalités et des violations positives des inégalités dans leurs unités respectives. Un écart supérieur à 10⁻⁶, un problème incompatible ou une absence de convergence invalide le calcul. En ce cas, `ok` est faux et le solveur rend des commandes nulles pour cet intervalle. Une borne de couple active est comptée exactement à la saturation, même si les derniers bits du produit scalaire sont arrondis vers l'intérieur.

## Portée et contrôle

Le solveur n'intègre aucune trajectoire. Il ne modélise ni la loi de compliance du sol, ni les éventuels efforts de butée ou d'auto-contact, ni l'évolution future des contacts. Les réactions qu'il calcule sont des demandes réalisables au sens de ses contraintes instantanées. Les normales et forces tangentielles de chaque pied doivent être comparées aux forces mesurées **sur le même intervalle** après `mj_step`. Un faible résidu de résolution ne mesure ni cette différence ni l'erreur numérique d'intégration.

Après `npm run build`, lancer `node --test tests/r28-inverse.test.mjs`. Deux tests algébriques vérifient le retrait d'une borne, la saturation et l'incompatibilité. Le test MuJoCo utilise une instance statique indépendante à la pose F04 de 10 s et deux forces virtuelles pour relire le bilan de translation et les bornes moteurs. Ces tests effectuent zéro sous-pas physique et zéro prédiction de trajectoire.
