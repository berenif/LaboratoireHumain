# Application interactive MuJoCo

[Démarrage et vérifications](../../docs/reproduction.md) · [État actuel](../../docs/status.md) · [Architecture](../../docs/mujoco/architecture.md)

Modifiez les sources de ce dossier et relancez `npm run build` avant de tester. La [liste des ressources](../../scripts/studio-assets.mjs) indique les modules et les licences copiés dans `web/dist/`. [L’atelier](app.js) et [Présence](presence.js) partagent [le démarrage du modèle compact](live-session.js), [le décor](playroom.js) et [les préférences de rendu](display-choice.js).

Le paquet autonome combine les modules de commande et les entrées GetUp locales. La [copie des ressources](../../scripts/copy-runtime-asset.mjs) compare les octets à la source et détache les anciens liens physiques. Une destination déjà présente et différente arrête la construction. Les [tests du paquet](../../tests/build-assets.test.mjs) vérifient que l’édition d’une copie laisse l’original intact.

## Équilibre et marche

Le panneau facultatif [Adaptabilité P2](../../docs/mujoco/atelier.md#adaptabilité-p2) permet de changer de corps, de rejouer une marche avec ou sans correction des bras et de comparer les réponses à une traction de la main. Il contient aussi les [parcours de mesure mobile](../../docs/evidence/p2/mobile.md).

Présence et l’atelier s’ouvrent avec le **Petit compagnon**. Dans l’atelier, le sélecteur **Corps en jeu libre** permet aussi de choisir **Référence CMU** sur sol plat en mode **Équilibre 360° · GetUp**. Avec le corps de référence, décocher **Coordination humaine expérimentale** entre deux efforts rétablit [`Balance`](balance.js). L’assistance du disque et le rattrapage adaptatif ont leurs [propres réglages](../../docs/mujoco/atelier.md#choisir-les-réglages-de-départ).

[`compact.js`](compact.js) prépare le MJCF avant compilation. Le tronc et les membres passent à 76,4 % de leur taille initiale. La géométrie des pieds conserve les deux axes de cheville et les capsules de contact. La densité des semelles maintient la part de masse de chaque pied. MuJoCo recalcule les inerties. Le corps mesure alors 1,221 m et pèse 40,844 kg. La consigne de hauteur du centre de masse au repos se situe autour de 0,646 m. Le contrôleur adapte aussi la cadence, l’écartement des pieds, la flexion au freinage et la portée des bras. GetUp conserve les poids du réseau local. Le contrôleur ramène les observations linéaires à l’échelle de l’entraînement et vérifie le relevage sur les deux appuis réels du petit corps.

Le [test physique du compagnon](../../tests/compact.test.mjs) fait partie de `npm run test:compact`. Il vérifie les dimensions compilées, la marche, le freinage, les deux mains, la flexion et la reprise d’appui après des chutes vers l’avant, l’arrière et le côté. Les essais P2 conservent les [sept corps publiés](morphology.js). Les comparaisons calibrées utilisent la référence, y compris si le journal de commandes provient du petit compagnon.

La [comparaison A/B](../../docs/mujoco/coordination.md) réintègre les commandes dans deux mondes. Le [profil moteur](cmu-profile.js) et la [banque de validation](reference-bank.js) sont indépendants. Sur le disque sans aide ou un [terrain modifié](../../docs/mujoco/atelier.md#changer-de-terrain), le profil ne guide pas le mouvement. Les [tests de coordination](../../docs/reproduction.md#vérifier-la-coordination) utilisent les fichiers générés dans `web/dist`.

Le [guide de l’atelier](../../docs/mujoco/atelier.md#rattrapage-dans-toutes-les-directions) explique la poussée maintenue et la traction à la souris. Le relevage automatique utilise la pose réelle au sol. Web Crypto vérifie les trois ressources GetUp, y compris dans le [fichier hors ligne](../../docs/reproduction.md#atelier-interactif). Si leur vérification échoue, l’équilibre reste disponible et l’interface signale l’absence de relevage.

Le disque bleu dirige la poussée par rapport à la caméra. [Marche et arrêt](../../docs/mujoco/atelier.md#marche-et-arrêt) impose une direction par rapport au mannequin. Dans les deux cas, le compteur ouvre le bilan des pas, des glissements et du retour au calme. Le calcul à 800 Hz reste indépendant de la cadence de relecture.

## Lâcher précoce R30

Sélectionner **R30 · Pas adaptatif** dans **Simulation** pour une prise libre avec ce contrôleur. Le [guide de l’atelier](../../docs/mujoco/atelier.md#comparer-deux-lâchers-précoces) décrit les scénarios à lâcher programmé. Le [Défi](../../docs/mujoco/jeu.md) conserve ses règles de réception avec R29.

Le [rapport R30](../../docs/mujoco/r30.md) distingue les essais au ressort et ceux à effort imposé.

## Option locale R29

Après **Réinitialiser** (R), à t = 0 en pause, **Automatique** et **Pas demandé** démarrent deux essais de 16 s à cible identique. Cliquer sur **Réinitialiser** pour revenir explicitement au départ entre deux essais. Le ressort intervient après dix secondes et lâche après 3,8 s. Le premier mode tient ici en station. Le second demande un déplacement du pied, sous les conditions physiques de décharge, de garde et de réception. La force délivrée dépend de la main. Le bouton de 25 cm conserve R26.

En manipulation libre, choisir R29 dans **Simulation**. Les [couches de diagnostic et la relecture](../../docs/mujoco/atelier.md) restent indépendantes de la prise. La marge affichée à 100 ms est une estimation de pression. Le message « Hors capacité estimée » ne certifie pas la chute. Consulter les [limites](../../docs/mujoco/r29.md) et les [commandes de reproduction](../../docs/reproduction.md).

## Option locale R28

Le mode **Décision d’appui · R28** charge `r28.js`. Il remplace la référence
de tâche de la commande de récupération. Le moteur, le modèle et la boucle
qui applique les couples restent communs à R26. Le solveur de
`r28-inverse.js` est une variante du banc uniquement. Le bouton calibré
reste associé à R26. Le [bilan](../../docs/experiments/r28-bilan.md)
décrit les gestes mesurés, les échecs et les limites de la comparaison.

## Option locale R26

Le mode Rattrapage intégré à main charge `recovery.js`. Il contrôle les moteurs
dans le chemin existant de Physics.step. Le fichier `engine.js` et les
modules GetUp conservent leurs empreintes. L'ancien `pull-step.js` demeure
hors du paquet. Le bouton de traction ne déplace que la cible du ressort.
Le bloc historique qui suit concerne les modes antérieurs. Voir le
[bilan et les limites](../../docs/experiments/reprise-bilan.md).

## Archives

Les [notices d’octobre 2026](../../docs/experiments/atelier-2026-10.md) décrivent le mode passif initial, les essais sur deux appuis et les contrôles de l’ancienne interface mobile. Les [notes GetUp et SLOW](local-getup/README.md) distinguent le scénario à entrée connue du relevage en jeu libre.
