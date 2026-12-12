# Transfert du poids et premier pas sous traction

## Hypothèse physique

**Charger immédiatement le futur porteur peut accélérer le corps dans le mauvais sens.** Lors de l’initiation volontaire d’un pas, [Honeine et coll.](https://www.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2016.00445/full) observent d’abord un déplacement du centre de pression vers le futur pied libre. Le centre de masse accélère alors vers le porteur. La flexion du genou porteur et l’abduction de la hanche opposée y contribuent.

Sous perturbation latérale, [Maki, McIlroy et Perry](https://www.sciencedirect.com/science/article/pii/0021929095000534) montrent que choisir le pied déjà déchargé raccourcit le délai de décollage, mais peut imposer un trajet plus complexe. Lors de tractions à la taille, les jeunes adultes de l’étude de [Mille et coll.](https://pubmed.ncbi.nlm.nih.gov/15890438/) font souvent un pas latéral avec le pied initialement chargé. Choisir le pied selon la direction, la charge et la portée disponible. Ces expériences ne reproduisent pas une traction à la main.

## Choix de commande à tester

| Approche | Intérêt et limites physiques | Coût attendu par commande |
|---|---|---|
| Position et vitesse du centre de masse | Détectent le sens du mouvement. Un même écart de position peut appeler une poussée ou un freinage. | Somme sur les corps |
| [Point de capture et DCM](https://elib.dlr.de/96741/) | Anticipent la sortie de l’appui. La hauteur variable et les rotations du tronc réduisent la précision du modèle pendulaire. | Quelques opérations par axe |
| [Dynamique inverse du corps entier](https://arxiv.org/abs/1410.7284) | Coordonne couples, posture et forces admissibles. Les contacts souples peuvent différer des contraintes rigides prévues. Voir [TSID](https://github.com/stack-of-tasks/tsid). | Résolution sous contraintes à chaque cycle |
| [Commande prédictive à horizon variable](https://arxiv.org/abs/2010.08198) | Vérifie la faisabilité de la pose selon sa durée et les capacités de la jambe. Voir [reactive_planners](https://github.com/machines-in-motion/reactive_planners). | Optimisation sur horizon réduit, à chronométrer dans le navigateur |

Privilégier une seule boucle de retour sur la DCM, avec répartition de charge et coordination articulaire. [Caron, Kheddar et Tempier](https://arxiv.org/abs/1809.07073) et leur [implémentation HRP-4](https://github.com/stephane-caron/lipm_walking_controller) illustrent ce découpage. Les coûts ci-dessus sont qualitatifs.

## Vérifications expérimentales

1. Orienter l’axe horizontal du pied libre vers le porteur au début du test et le garder fixe. Mesurer la position projetée du centre de masse `c`, sa vitesse `v`, la hauteur `h` et le centre de pression `p` issu des contacts au sol. Avec `ω = √(g/h)`, la composante divergente est `ξ = c + v/ω`.
2. À hauteur et moment cinétique constants, une traction horizontale `F` à hauteur `z` ajoute un moment `zF`. Le bilan donne `p_eff = p − zF/(mg)` et `a ≈ ω²(c − p_eff)`. Une poussée vers le porteur exige alors `p_eff < c`. Vérifier ce signe contre la somme des forces horizontales mesurées. En cas de traction verticale ou de forte rotation, utiliser le bilan complet.
3. Raccourcir transitoirement la jambe porteuse par flexion coordonnée si le mouvement initial le demande. Inverser le décalage de pression pour freiner, en observant la DCM. Mesurer les deux normales, la hausse durable de charge du porteur et son glissement. Un pic d’impact ne suffit pas.
4. Après validation du transfert, extrapoler sur le temps restant avant la pose avec `ξ(T) ≈ p_eff + exp(ωT)(ξ − p_eff)` si la pression effective reste constante. [Khadiv et coll.](https://arxiv.org/abs/1704.01271) motivent l’ajustement conjoint de la durée et de la position. Réévaluer au relâchement, écarter les poses inaccessibles ou croisées et confirmer la réception par les contacts réels.
