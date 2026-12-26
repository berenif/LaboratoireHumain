# Travaux ouverts

[État du projet](docs/status.md) · [Feuille de route](docs/mujoco/roadmap.md) · [Reproduction](docs/reproduction.md) · [Registre des preuves](docs/evidence/README.md)

Le [bilan P1](docs/evidence/p1/README.md) distingue les résultats du protocole, les compléments exploratoires et les pièces manquantes. La [qualification du guidage](docs/evidence/p1/qualification.md) reste limitée par la couverture de course et six comparaisons historiques indisponibles. Le profil de coordination demeure expérimental.

Pour les nouvelles expériences, fixer les entrées, les témoins, le budget et les critères avant réglage. Garder les cas connus comme tests de régression et réserver de nouvelles entrées pour la validation. Cocher une tâche en reliant son résultat, y compris si l’hypothèse est rejetée.

## P0 · Vérifier la version distribuée

- [x] **Intégrer les tests de coordination au [workflow MuJoCo](.github/workflows/mujoco.yml).** [Les deux suites Node](docs/reproduction.md#vérifier-la-coordination) vérifient le paquet construit. Les [virages à 31 et 35 N](tests/coordination-replay.test.mjs) gardent les trajectoires du témoin et zéro intervalle guidé. [Contrôles de la demande de fusion](https://github.com/berenif/LaboratoireHumain/pull/17/checks).
- [x] **Automatiser le [parcours A/B dans Chromium](scripts/verify-coordination-ui.mjs).** Le test contrôle le choix de **Référence CMU** après l’ouverture avec le compagnon, la désactivation sans changement de pose, l’exemple, les courbes et le message de couverture insuffisante. Après rechargement, il réimporte la paire et [retrouve les deux bilans](docs/status.md#contrôles-de-cette-révision) hors temps de calcul.
- [ ] **Retrouver les pièces manquantes de la [qualification CMU](docs/evidence/p1/qualification.md#six-comparaisons-historiques-indisponibles).** Les [nouvelles exécutions et leur lecteur](docs/evidence/p1/reproduction.md) séparent les résultats par allure et par commande. Pour achever le contrôle historique du disque, il manque les signatures du premier guidage et les entrées des 24 et 80 virages directs ainsi que des 16 virages en traction.
- [ ] **Établir les droits de redistribution des [poids GetUp](ASSET_CREDITS.md).** Consigner les conditions applicables à `student.bin` pour Git, Pages et le HTML autonome. Si les droits restent indéterminés, définir et tester une distribution sans les poids avec un message explicite sur le relevage indisponible.

## P0 · Traiter les échecs connus

- [ ] **Reprendre les [trois nouvelles chutes de V2](docs/evidence/mouvement/README.md#trois-chutes-nouvelles).** Rejouer `validation/176`, `267` et `360`. Tester séparément la marge de 65 ms en intervalles entiers et le choix du pied de relais. Sur une nouvelle série à force identique, comparer pertes de réussite, glissement et saturation sous effort aux [critères actuels](docs/mujoco/mesures.md#lire-une-marche-en-mode-360). Garder le témoin disponible.
- [x] **Expliquer les compromis du [guidage CMU](docs/evidence/p1/similarite.md#quand-les-contacts-et-les-saturations-apparaissent).** Les 1 950 intervalles de contact de l’exemple incluent 1 480 intervalles avec saturation. Les contacts augmentent sur les 27 autres tractions. Les asymétries varient selon le geste.
- [ ] **Distinguer les [échecs de R30 à 33 cm](docs/mujoco/r30.md#chronologie-des-six-chutes-à-33-cm).** Sur de nouveaux efforts imposés, mesurer la dérive du porteur avant la pose (A39 et A40) et les décharges après réception (A31 et A32). Comparer au maintien à force identique. Conserver A37 et A38 comme non concluants.
- [ ] **Tester la [nécessité du pas](docs/mujoco/roadmap.md#traction-de-la-main-et-nécessité-du-pas).** Repartir du même état, appliquer les mêmes forces au même point matériel et comparer maintien, transfert et pas déclenché en ligne avec un observateur indépendant. Rechercher un cas où seul le pas réussit, ou publier l’absence de gain dans le domaine testé. Garder les réserves V de R29 et B de R30 hors réglage.
- [ ] **Étendre le contrôle numérique de [F06](docs/mujoco/integrite.md#f06-résolution-locale-et-discrétisation).** Aligner la détection d’impact et vérifier la convergence sur la trajectoire entière. Publier cette analyse séparément du verdict historique `INCONCLUSIVE` à l’intervalle 8 504, avec son seuil de 128 ε.

## P1 · Étendre la validation

- [x] **Reproduire la préparation des [références CMU](docs/evidence/p1/cmu.md).** La conversion retrouve les sept doublons sur 194 candidats, les 389 et 349 cycles et les empreintes des deux banques et du profil.
- [x] **Vérifier la [course à vitesse comparable](docs/evidence/p1/similarite.md).** À ±0,15 m/s, un seul sujet initial convient. Deux recherches supplémentaires portent le total à deux sujets, 13 cycles et 189 foulées appariées. La course reste insuffisamment couverte. La marche satisfait les huit critères.
- [x] **Étendre les [parcours sur terrain](docs/evidence/p1/terrain.md).** Sur 432 entrées, 68 atteignent la cible et s’arrêtent. Les [résultats par parcours](docs/evidence/p1/terrain.csv) distinguent préparation, choc, sortie, chute, arrêt et projections de glisse. Les deux témoins à 24 cm confirment le choc.
- [x] **Vérifier la [symétrie gauche-droite](docs/evidence/p1/symetrie.md).** Les sept départs du même pied persistent quand on reflète l’état et l’effort. Inverser aussi la préférence de départ dans le banc donne 180 premiers pieds opposés et les mêmes dates pour les 10 358 poses. L’écart maximal de pic de glissement reste sous 3 × 10⁻¹⁰ mm.
- [x] **Mesurer l’apport du [second pas](docs/evidence/p1/second.md).** À première réception identique, la deuxième commande apporte 24 arrêts supplémentaires et évite 19 chutes sur 64 essais. La [lecture indépendante des séparations](docs/evidence/p1/second.md#huit-gains-sans-deuxième-pose-comptée) explique les huit gains sans nouvelle pose comptée.
- [x] **Avancer la sollicitation après [GetUp](docs/evidence/p1/restart.md).** Dix départs pour chacune des 16 séquences, sans remise à zéro. Le transfert mesuré donne 16 rechutes, le départ après 250 ms de calme donne 16 réussites avec au moins quatre secondes depuis le premier lâcher.
- [x] **Compléter l’[inventaire des archives](docs/evidence/p1/archives.md).** 30 chemins retrouvés et vérifiés sur empreintes, soit 21 contenus distincts. Les trois originaux de traction d’octobre restent explicitement indisponibles.

## P2 · Adaptabilité, apprentissage et intentions

- [x] **Préparer et tester la [mesure mobile](docs/evidence/p2/mobile.md).** Cadence, boucle complète, entrées, percentiles 95 et 99, marche et GetUp hors ligne dans les navigateurs. Export JSON local.
- [ ] **Mesurer sur appareils physiques.** Conserver modèle, système, navigateur et relevés des deux parcours. Les essais tactiles émulés ne qualifient aucun téléphone.
- [x] **Éprouver d’autres [morphologies](docs/evidence/p2/README.md#effet-de-la-morphologie).** Sept corps, 76 marches avec arrêt sur 84, cinq chutes. Vérification du profil et retrait des aides propres au modèle d’origine.
- [x] **Préparer [V4](docs/evidence/p2/README.md#v4--apprentissage-sous-contraintes) après validation du témoin.** Correction bornée, retrait et comparaison à force égale. Coût des bras en baisse de 3,01 % sur les 24 paires réservées.
- [x] **Distinguer [les intentions de V5](docs/evidence/p2/README.md#v5--intentions-de-la-main).** Huit contrastes résister et suivre à force égale, avec vérification de l’arrêt. Les six réponses atteignent les objectifs des 48 essais réservés.
- [ ] **Adapter les consignes à la taille.** Les [144 tractions sur six variantes](docs/evidence/p2/README.md#tractions-sur-les-autres-corps) révèlent quatre flexions trop faibles du petit modèle et deux marches trop courtes du grand. Évaluer des consignes relatives à la posture de départ sur de nouvelles entrées.
