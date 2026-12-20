# Travaux ouverts

[État au 20 décembre 2026](docs/status.md) · [Feuille de route](docs/mujoco/roadmap.md) · [Reproduction](docs/reproduction.md) · [Registre des preuves](docs/evidence/README.md)

**Prochaine priorité · rendre la qualification CMU reproductible.** Les tests automatiques couvrent le contrôleur livré par défaut et le parcours A/B. Il reste à publier les résultats détaillés du protocole complet. Les priorités suivantes s’appuient sur les résultats de [`31ea198`](https://github.com/berenif/LaboratoireHumain/commit/31ea198b69312db7a9661d52d0de8e89d6c337e5).

Pour les nouvelles expériences, fixer les entrées, les témoins, le budget et les critères avant réglage. Garder les cas connus comme tests de régression et réserver de nouvelles entrées pour la validation. Cocher une tâche en reliant son résultat, y compris si l’hypothèse est rejetée.

## P0 · Vérifier la version distribuée

- [x] **Intégrer les tests de coordination au [workflow MuJoCo](.github/workflows/rust-rework.yml).** [Les deux suites Node](docs/reproduction.md#vérifier-la-coordination) vérifient le paquet construit. Les [virages à 31 et 35 N](tests/coordination-replay.test.mjs) gardent les trajectoires du témoin et zéro intervalle guidé. [Contrôles de la demande de fusion](https://github.com/berenif/LaboratoireHumain/pull/17/checks).
- [x] **Automatiser le [parcours A/B dans Chromium](scripts/verify-coordination-ui.mjs).** Le test contrôle le démarrage guidé, la désactivation sans changement de pose, l’exemple, les courbes et le message de couverture insuffisante. Après rechargement, il réimporte la paire et [retrouve les deux bilans](docs/status.md#contrôles-de-cette-révision) hors temps de calcul.
- [ ] **Rendre la [qualification CMU](docs/evidence/README.md#coordination-humaine) vérifiable.** Retrouver ou produire séparément les journaux du protocole principal et du complément pour le disque. Livrer un lecteur qui recalcule les effectifs, chutes, pertes, empreintes et écarts par allure, avec un verdict pour chaque critère. Distinguer les nouvelles exécutions des originaux.
- [ ] **Établir les droits de redistribution des [poids GetUp](ASSET_CREDITS.md).** Consigner les conditions applicables à `student.bin` pour Git, Pages et le HTML autonome. Si les droits restent indéterminés, définir et tester une distribution sans les poids avec un message explicite sur le relevage indisponible.

## P0 · Traiter les échecs connus

- [ ] **Reprendre les [trois nouvelles chutes de V2](docs/evidence/mouvement/README.md#trois-chutes-nouvelles).** Rejouer `validation/176`, `267` et `360`. Tester séparément la marge de 65 ms en intervalles entiers et le choix du pied de relais. Sur une nouvelle série à force identique, comparer pertes de réussite, glissement et saturation sous effort aux [critères actuels](docs/mujoco/mesures.md#lire-une-marche-en-mode-360). Garder le témoin disponible.
- [ ] **Expliquer les compromis du [guidage CMU](docs/mujoco/coordination.md#exemple-mesuré-le-20-décembre-2026).** Localiser dans le temps les 1 950 intervalles de contact entre segments et les saturations de l’exemple guidé. Vérifier sur d’autres tractions, des deux mains, si l’asymétrie et les contacts augmentent aussi. Rapporter ces mesures avec l’erreur angulaire.
- [ ] **Distinguer les [échecs de R30 à 33 cm](docs/mujoco/r30.md#chronologie-des-six-chutes-à-33-cm).** Sur de nouveaux efforts imposés, mesurer la dérive du porteur avant la pose (A39 et A40) et les décharges après réception (A31 et A32). Comparer au maintien à force identique. Conserver A37 et A38 comme non concluants.
- [ ] **Tester la [nécessité du pas](docs/mujoco/roadmap.md#traction-de-la-main-et-nécessité-du-pas).** Repartir du même état, appliquer les mêmes forces au même point matériel et comparer maintien, transfert et pas déclenché en ligne avec un observateur indépendant. Rechercher un cas où seul le pas réussit, ou publier l’absence de gain dans le domaine testé. Garder les réserves V de R29 et B de R30 hors réglage.
- [ ] **Étendre le contrôle numérique de [F06](docs/mujoco/integrite.md#f06-résolution-locale-et-discrétisation).** Aligner la détection d’impact et vérifier la convergence sur la trajectoire entière. Publier cette analyse séparément du verdict historique `INCONCLUSIVE` à l’intervalle 8 504, avec son seuil de 128 ε.

## P1 · Étendre la validation

- [ ] **Reproduire la préparation des [références CMU](docs/evidence/coordination/cmu-manifest.json).** Documenter la conversion BVH, les axes, l’écrêtage et la séparation des sujets. À partir des sources identifiées, retrouver les 7 doublons sur 194 candidats, les 389 cycles de développement et les 349 cycles de validation. Contrôler les empreintes des fichiers obtenus.
- [ ] **Couvrir la course à vitesse comparable.** Rechercher des cycles indépendants compatibles avec la [consigne plafonnée à 1,7 m/s](docs/mujoco/atelier.md#rattrapage-dans-toutes-les-directions). Conserver le groupe initial. Pour chaque allure, documenter au moins 3 sujets, 10 cycles humains et 10 foulées appariées à ±0,15 m/s, ou maintenir le verdict insuffisant. Appliquer ensuite tous les [critères du protocole](docs/evidence/coordination/protocol.json).
- [ ] **Étendre les [parcours sur terrain](tests/terrain-walk.test.mjs).** Réserver une grille de hauteurs, largeurs, écarts, angles et adhérences, avec poutre et dalles. Publier par parcours les franchissements, chocs, sorties, chutes et arrêts. Comparer glisse horizontale et glisse tangentielle sur pente. Garder le choc à 24 cm comme cas limite.
- [ ] **Vérifier la [symétrie gauche-droite](docs/status.md#six-paires-à-revoir-sur-la-réserve-longue).** Sur 180 couples longs, 173 commencent par des pieds opposés. Refléter aussi la pose et les charges initiales. Comparer le premier pied, les instants de pose et les pics de glissement pour isoler l’effet de la commande.
- [ ] **Mesurer l’apport du [second pas](tests/balance.test.mjs).** À histoire identique jusqu’à la première réception, comparer la suite avec et sans second pas. Relever les dérives cumulées, les collisions, les rechutes et le calme final.
- [ ] **Avancer la sollicitation après [GetUp](docs/reproduction.md#repartir-et-prolonger-une-marche).** Partir des 16 enchaînements qui attendent le calme. Avancer la poussée jusqu’au premier transfert de poids sans réinitialiser. Compter séparément tentatives, rechutes et reprises de marche.
- [ ] **Compléter l’[inventaire des archives](docs/evidence/README.md#ce-qui-reste-accessible).** Vérifier les originaux retrouvés par empreinte, notamment les trois fichiers de traction d’octobre. Laisser les pièces non identifiées explicitement indisponibles.

## P2 · Démarrer de nouveaux travaux

- [ ] **Mesurer l’atelier sur téléphones physiques.** Décrire appareil, navigateur et parcours. Relever latence de saisie, coût de la boucle aux percentiles 95 et 99, cadence de rendu et fonctionnement hors ligne avec GetUp.
- [ ] **Éprouver d’autres [morphologies](docs/mujoco/biomecanique.md).** Définir les variations de masses et de proportions, puis documenter la compatibilité du profil, le retour au témoin et les résultats des mêmes marches et arrêts.
- [ ] **Préparer V4 après validation du témoin.** Fixer les bornes des corrections apprises, la règle de retrait et le protocole de comparaison à force égale avant tout entraînement de locomotion.
- [ ] **Définir un premier essai V5.** Sous une même traction, distinguer les intentions de résister et de suivre. Fixer un critère observable pour chaque intention et conserver les [critères d’équilibre communs](docs/mujoco/roadmap.md#après-la-validation-du-rattrapage).
