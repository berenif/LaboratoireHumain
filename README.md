# Laboratoire Humain

[Ouvrir l’atelier](https://berenif.github.io/LaboratoireHumain/) · [Présence](https://berenif.github.io/LaboratoireHumain/presence.html) · [Rapport P1](https://berenif.github.io/LaboratoireHumain/p1.html) · [Rapport P2](https://berenif.github.io/LaboratoireHumain/p2.html) · [Essayer en local](#essayer-en-local) · [Documentation](docs/README.md) · [État du projet](docs/status.md) · [Tâches prioritaires](TODO.md)

Poussez le mannequin, tirez une main ou changez le sol pour observer comment il retrouve ses appuis. **MuJoCo 3.17.0 WASM** simule dans le navigateur un corps articulé de 16 segments et 21 moteurs. En **Équilibre 360° · GetUp**, la commande et les mesures avancent à 800 Hz.

Pour jouer avec lui, ouvrez **[Présence](#présence)** dans la barre du haut. Levez sa main gauche en la tirant ou en maintenant **Maj + ↑**. Relâchez-la et regardez le geste qu’il reprend de lui-même. Lors d’une visite suivante, choisissez **Le retrouver**. Il peut vous tendre cette même main.

Les deux pièces s’ouvrent avec le **petit compagnon de 1,22 m**. Dans l’atelier, le sélecteur **Corps en jeu libre** permet aussi de retrouver la référence de 1,57 m et son guidage CMU. Les sept morphologies P2, les essais scientifiques et les anciens fichiers gardent leur modèle. Les nouvelles prises et les exports indiquent le corps utilisé. La comparaison A/B rejoue les commandes sur le corps de référence.

L’atelier démarre automatiquement. Le mannequin regarde son poignet, lève les yeux et baisse le bras. **Espace** met la simulation en pause ou la reprend. **R** revient en pause au début sur le terrain choisi.

## Où en est le projet ?

| Au 21 décembre 2026 | État observé |
|---|---|
| [Bien implémenté](docs/status.md#domaines-bien-implémentés) | Manipulation, marche et freinage sur sol plat, relecture, mesures et exports. Les deux versions de la campagne de réception réussissent chacune les 2 160 marches et arrêts prescrits. |
| [À consolider](docs/status.md#limites-et-travaux-en-cours) | Les virages brusques causent encore des chutes. Sur [432 parcours](docs/evidence/p1/terrain.md), 68 atteignent la cible et s’arrêtent. La [comparaison CMU](docs/evidence/p1/similarite.md) manque de sujets de course à vitesse comparable. |
| [Adaptabilité P2](docs/evidence/p2/README.md) | Sept corps, une correction des bras apprise hors ligne et cinq réponses à la traction, avec choix automatique. Les mesures sur téléphone physique restent à faire. |

La [feuille de route](docs/mujoco/roadmap.md) explique les étapes de recherche. La [liste des tâches](TODO.md) donne les priorités et les critères de fin.

## Essayer P2

Dans **Simulation → Adaptabilité**, choisir **Résister** puis **Essayer**. Refaire la traction à la même main et à la même force avec **Suivre**. Le [bilan](docs/mujoco/atelier.md#adaptabilité-p2) indique les pas, l’avance, la portée et l’arrêt. Pour tirer vous-même, sélectionner **Choix automatique**, puis **Appliquer et réinitialiser**.

**Essayer en marche · 35 N** rejoue la même poussée sur le corps choisi. Sur le corps de référence, comparer le coût des bras avec et sans V4. Les expériences sont facultatives. **Mesure mobile** propose une marche et un relevage avec [export local sur téléphone](docs/evidence/p2/mobile.md). Pour consulter les résultats hors ligne, `npm run reports:p2` produit `outputs/p2.html`.

## Essayer en local

Installer **Node.js ≥ 22.13** et npm. Depuis la racine du dépôt, exécuter les commandes suivantes. Sous Windows, [Lancer.cmd](Lancer.cmd) prépare aussi les dépendances à la première ouverture et reconstruit l’atelier à chaque lancement.

```sh
npm ci
npm run dev
```

Ouvrir [127.0.0.1:5185](http://127.0.0.1:5185/). `npm run dev` construit puis sert `web/dist`. Pour servir une construction existante, utiliser `npm start`. La simulation utilise les données du modèle présentes dans `rust/` sans compiler Rust.

**Hors ligne.** Après installation, `npm run build:offline` produit un fichier HTML dans `outputs/` avec les deux pièces, le moteur, le mannequin, GetUp et les références CMU. Pour ouvrir directement la pièce de jeu, lancez `npm run build:presence:offline`. Si le navigateur limite les fichiers locaux ou Web Crypto, utilisez le serveur local. Les [droits de redistribution des poids GetUp](ASSET_CREDITS.md) restent à établir.

## Décor et prise en main

Soulevez doucement une patte, puis relâchez-la. Le bouton **?** vous aide à explorer les autres gestes. Dans Présence, ouvrez **Gestes** ou **Souvenirs** en cours de partie pour prendre le temps de lire. Le jeu attend la fermeture du carnet.

Dans **Atelier → Couches** ou **Présence → Gestes → Main et décor**, choisissez **Moufle seule**, **Avec manche** ou **Anneau discret**. Le cœur cousu aide à suivre la main. L’anneau laisse voir la prise. Les deux pièces partagent le réglage, ainsi que le choix entre **Pièce ensoleillée** et **Fond neutre**. Le tapis et le mobilier font partie du décor et ne modifient aucune collision.

Pour examiner une traction en pause sur téléphone, choisissez **Couches → Tirer en pause → Aperçu seul** puis faites glisser une patte. Sur ordinateur, vous pouvez aussi maintenir **Ctrl** pendant le geste.

Consultez la [revue mobile et ses notes avant et après](docs/mujoco/experience-mobile.md) ou la [première revue des interactions](docs/mujoco/experience.md).

## Pelage du Petit compagnon

Le pelage est visible sur ordinateur et sur téléphone, y compris avec le rendu Canvas. **Automatique** affiche le pelage détaillé sur ordinateur et utilise moins de mèches sur mobile. Pour afficher toutes les mèches sur téléphone, choisissez **Détaillé** dans **Atelier → Couches → Pelage** ou **Présence → Gestes → Pelage**. Sur un écran haute densité, mettez le compagnon en pause pour mieux voir les poils fins. Si les gestes manquent de fluidité, choisissez **Léger**. Les deux pièces partagent ce choix. Le navigateur le conserve entre les visites quand le stockage local est disponible.

Pour examiner les contacts, appuyez sur **G** dans l’atelier. Les [volumes de collision](docs/mujoco/architecture.md) restent ceux de la simulation à 800 Hz. Le pelage, les pattes et les expressions suivent la pose enregistrée.

## Présence

Une fois le serveur lancé, [ouvrez Présence](http://127.0.0.1:5185/presence.html). Laissez-lui le temps de vous remarquer. Glissez doucement sur son front ou sur une joue, puis changez de sens. Les mèches suivent votre doigt et se remettent en place. Il peut vous tendre la joue pour une autre caresse. Effleurez une antenne et suivez son regard. Si une luciole passe, guidez-la près de sa patte sans la saisir.

Dans **Gestes → Jeu libre → Jouets**, choisissez **La balle**, **Le ballon léger** ou **Le culbuto**. Tirez la balle suspendue sur le côté et lâchez-la. Tapotez le ballon pour le garder en l’air à deux. Poussez la tête du culbuto, puis essayez le même geste plus bas. Les jeux de balle retrouvent le pendule automatiquement. Le choix du jouet reste dans cet onglet jusqu’au rechargement ou au recentrage.

Tirez une main pour marcher ensemble ou posez votre doigt sur sa tête pour l’apaiser. Pour viser son bras sur téléphone, ouvrez **Gestes → Jeu libre**, choisissez **Épaule**, **Coude** ou **Avant-bras** et touchez le point doré du côté qui vous intéresse. Retrouvez les [commandes et leur effet physique](docs/mujoco/presence.md) dans **Gestes** (G).

Dans **Gestes**, choisissez parmi **36 activités et cinq défis à deux**. Ouvrez la fiche pour voir le geste, puis choisissez **Commencer**. Essayez **La poignée de main secrète**. Levez sa main droite, tapotez sa paume gauche et attendez qu’il présente sa main droite pour la dernière tape. **Échap** ou la croix de l’activité vous rend la main pour explorer librement.

En jeu libre, essayez une caresse suivie d’une petite tape sur la paume gauche. Recommencez une autre fois. Après deux séquences distinctes, il peut commencer votre rituel à votre retour et attendre votre réponse. Une interruption ou un silence ne valide pas les retrouvailles.

**Souvenirs** (J) raconte vos rencontres. Il retient dans ce navigateur douze moments, trois gestes et six suites de deux à quatre signes. Vous pouvez lui proposer de revoir, d’inverser ou de finir une suite. Il garde aussi jusqu’à six rituels découverts ensemble, les premières réussites et les records au-delà des douze derniers moments. Sa confiance, sa fatigue, votre rythme et vos réponses influencent les invitations. Il peut aussi revenir vers la balle et vous la lancer de lui-même.

**Espace** suspend ou reprend la scène, **R** le recentre en conservant ses souvenirs et **F** bascule en plein écran. Le lien **Atelier** retrouve votre séance. Les deux pièces partagent le modèle à 800 Hz. Les essais de l’atelier restent indépendants de sa mémoire.

## Rattraper un déséquilibre

| Essai | Geste à essayer |
|---|---|
| Station debout | Laisser tourner dix secondes. Suivre le transfert de poids dans **Analyse → Charges plantaires**. |
| Pas de rattrapage | Dans **Simulation**, pousser le torse vers **Arrière droite** à **100 N pendant 100 ms**. Observer le pied droit puis le retour du gauche. |
| Prise libre | Tirer doucement une main ou un pied. Observer le regard, puis la charge de l’autre pied avant la flexion du genou. |
| Marche et course | Maintenir une traction horizontale d’environ 28 cm sur un bras ou de 8 cm sur le torse. Éloigner le pointeur pour accélérer, le ramener vers le départ pour ralentir et relâcher pour freiner. La vitesse affichée est celle du centre de masse. |
| Effort imposé | Choisir le torse, **Avant (+X)** et **25 N**, puis garder **Maintenir la poussée** enfoncé. |
| Chute et relevage | Essayer **Arrière droite**, **120 N pendant 400 ms**. Relâcher toute prise pour laisser GetUp tenter le relevage depuis la chute réelle. |
| [Terrain](docs/mujoco/atelier.md#changer-de-terrain) | Appuyer sur **T**, choisir **Haies** à **10 cm**, puis **Appliquer et réinitialiser**. En **Profil droit**, poser les pieds et pousser le disque bleu vers la droite (+X). Essayer aussi l’escalier à 5 cm ou la pente à ±4°. |
| [Marche et arrêt](docs/mujoco/atelier.md#marche-et-arrêt) | Appuyer sur **M**, choisir **152°, 45 N, 5 s**. Attendre la coupure ou cliquer sur **Lâcher**. Ouvrir le bilan avec **B** et choisir **Voir le pic** ou **Revoir le lâcher**. |

Glisser sur le fond pour tourner, pincer ou utiliser la molette pour zoomer. **L** ouvre les couches et **G** montre les volumes de collision. Les mesures portent sur ces volumes, même quand les membres du mannequin paraissent plus courts.

## Comparer les commandes

Sélectionner **Référence CMU** dans **Simulation** pour reproduire les essais historiques. Sur ce corps, les [trois options de départ](docs/mujoco/atelier.md#choisir-les-réglages-de-départ) sont cochées dans **Simulation**. Pour isoler leur effet, changer un seul réglage entre deux essais.

- **Assistance du disque.** Glisser le disque bleu pour pousser le torse jusqu’à 45 N, ou maintenir les flèches quand le disque a le focus. L’aide peut suspendre la poussée. Pour retrouver les [essais initiaux](docs/status.md#pousser-le-torse-avec-le-disque), décocher la coordination humaine et le rattrapage adaptatif. Dans **Marche et arrêt → Geste du disque → Quart de tour**, comparer **Avec aide** et **Sans aide**. La courbe **Force extérieure** distingue demande et force reçue.
- **Rattrapage adaptatif.** Choisir **Virage sous 45 N → Sans aide**. Dans le bilan, ouvrir **Refaire le geste**, décocher le rattrapage et choisir encore **Sans aide**. Sur les [574 virages inédits de V2](docs/evidence/mouvement/README.md#validation-après-le-gel-du-contrôleur), les réussites passent de 179 à 504, avec trois nouvelles chutes.
- **Coordination humaine expérimentale.** Dans **Analyse → Comparer la coordination A/B**, choisir **Exemple · marche et course** puis **Simuler les deux essais**. Le [guide A/B](docs/mujoco/coordination.md) explique ce que mesurent les écarts aux captures CMU. Décocher la coordination entre deux efforts rétablit le témoin `Balance`. Le disque sans aide et les terrains modifiés écartent le guidage CMU.

**Analyse → Qualité du mouvement** donne notamment la durée des pas, la symétrie des foulées, la glisse et la saturation. Pour conserver un essai, [choisir le bon export](docs/mujoco/enregistrement.md#choisir-un-export). Le geste du disque permet de varier l’assistance. La paire A/B conserve les commandes et le terrain pour refaire les deux simulations.

**Comment juger l’arrêt ?** La [campagne sur sol plat](docs/status.md#réception-et-arrêt) compare deux commandes antérieures au guidage CMU. Sur la grille de 1 440 essais, le pic médian de glissement sur une demi-seconde baisse de 15,32 à 14,84 mm. La moyenne des 72 plus grands pics baisse de 30,75 à 28,22 mm. Certaines directions se dégradent. L’identifiant `327/0/45/4000` dans **Réglages précis** reprend l’une de ces sollicitations. Lire les [critères de marche et de freinage](docs/mujoco/mesures.md#lire-une-marche-en-mode-360) avant de comparer des versions.

## Comparer deux lâchers

Dans **Scénarios** (S), essayer successivement les deux [lâchers précoces](docs/mujoco/atelier.md#comparer-deux-lâchers-précoces) avec **R** entre les essais. Ouvrir **Analyse** (A) pour superposer les prises. Pour choisir soi-même l’instant du lâcher, essayer le [défi R29](docs/mujoco/jeu.md) avec **D**.

Sur les [32 paires réservées](docs/status.md#lâcher-r30), R30 retrouve l’équilibre 32 fois et R29 en pas demandé 12 fois. Après contrôle numérique, il reste 19 gains, 12 égalités et une paire non concluante. À déplacement de cible identique, la réponse de la main modifie la force du ressort. Sur les [20 historiques à force imposée](docs/mujoco/r30.md#c-à-force-imposée), R29 automatique tient chaque fois sans soulever les pieds et R30 récupère 14 fois.

## Quand faut-il faire un pas ?

À 25 cm de déplacement de cible vers l’avant, R26 fait un pas et retrouve deux appuis. Depuis le même état, un témoin sans pas tient aussi. Sur 24 paires réservées proches de l’avant, R29 passe les 24 essais et R26 en passe 12. **La nécessité du pas reste à démontrer.**

- [R26](docs/status.md#témoins-r26) conserve sept réussites sur huit et un refus numérique. [R28](docs/experiments/r28-bilan.md) étudie le choix entre station, transfert et pas.
- Dans **Scénarios**, comparer **R29 · Automatique** puis **R29 · Pas demandé** avec **R** entre les deux. Les cibles sont à 33 cm. Le [rapport R29](docs/mujoco/r29.md) explique le choix d’appui.
- **GetUp · Départ connu** restaure une entrée enregistrée. **Continuer SLOW** poursuit le même monde après un maintien observé. [Distinguer ce scénario du relevage libre](docs/mujoco/architecture.md#deux-chemins-de-relevage).

## Vérifier le projet

Après `npm ci`, contrôler les documents, construire le paquet et tester les commandes depuis la racine.

```sh
npm run docs:check
npm run test:compact
npm run test:portable
npm run test:coordination
npm run test:p1
npm run verify:p1
npm run verify:movement
```

Avec Chromium installé, `npm run test:comfort` vérifie la navigation au clavier sur petit écran, le partage du décor et la suspension d’une partie pendant la lecture du carnet.

`npm run test:companion` vérifie les deux niveaux de pelage dans les deux pièces, avec WebGL et Canvas, au doigt et à la souris. Il compare les pixels d’une même pose après un changement de qualité et un déplacement dans l’enregistrement. Dans Présence, il simule aussi une perte du contexte WebGL sur téléphone et vérifie que le pelage reste visible en pause.

Le contrôle portable construit le paquet et teste le terrain, l’équilibre et les témoins physiques R29/R30. `test:coordination` vérifie ensuite le guidage et le retour au témoin. Avec Chromium installé, `npm run test:coordination-ui` rejoue la [comparaison A/B](docs/reproduction.md#vérifier-la-coordination) et contrôle l’export puis la réimportation. Ces deux vérifications de coordination précèdent la publication sur GitHub Pages.

Avec Chromium installé (`npx playwright install chromium`), `npm run test:presence` vérifie aussi l’apprentissage, la balle, les appuis, les retrouvailles, l’effacement et la navigation. Pour contrôler deux minutes de simulation sans intervention dans le navigateur, lancer `npm run test:presence -- --observe`. Les [36 activités et cinq défis](docs/mujoco/presence.md#essayer-les-36-activités) ont leurs propres vérifications physiques et parcours au clavier, à la souris et au toucher dans `npm run test:presence:activities`. La commande `npm run test:presence:offline` rejoue les parcours sur le fichier autonome.

`npm run test:presence:life` vérifie les caresses, les deux rendus du pelage, les jouets et les initiatives spontanées. `npm run test:presence:layouts` parcourt six tailles d’écran avec WebGL et Canvas. `npm run test:presence:standalone` exerce le document autonome sans réseau, y compris avec le stockage refusé. Voir les [conditions de mesure et les commandes de performance](docs/mujoco/presence.md#mesure-mobile-simulée).

**[Validation P1](docs/evidence/p1/README.md).** La marche satisfait les huit critères de comparaison aux captures CMU. La course manque encore de sujets comparables. `verify:p1` recalcule ce bilan, les mesures sur relief, les appuis et les reprises après chute. Pour explorer les essais et télécharger les tableaux sans connexion, lancer `npm run reports:p1` puis ouvrir `outputs/p1.html`.

`verify:movement` relit les journaux V1/V2. Pour les autres essais Chromium, les campagnes complètes et les archives externes, suivre le [guide de reproduction](docs/reproduction.md).

[Architecture](docs/mujoco/architecture.md) · [Biomécanique](docs/mujoco/biomecanique.md) · [Revue scientifique](docs/mujoco/science.md) · [Preuves et empreintes](docs/evidence/README.md) · [Crédits](ASSET_CREDITS.md) · [Archives](docs/README.md#archives)
