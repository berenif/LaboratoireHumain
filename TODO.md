# Travaux ouverts

[Résultats actuels](docs/status.md) · [Feuille de route](docs/mujoco/roadmap.md)

Le [bilan R29](docs/mujoco/r29.md) couvre la station sous traction modérée, les premiers tests de repère et la [sensibilité locale de F06](docs/mujoco/integrite.md). Les [lâchers R30](docs/status.md#lâcher-r30) montrent un gain face au pas demandé de R29 sur la réserve B. Sur les vingt efforts issus de A et rejoués dans la [série C](docs/mujoco/r30.md), le maintien suffit chaque fois. La question ouverte porte sur une nouvelle famille d’efforts où le maintien échoue.

| Priorité | Question | Prérequis | Critère de sortie |
|---|---|---|---|
| P0 | Le pas est-il nécessaire ? | États initiaux identiques, forces rejouées au même point matériel, observateur indépendant | Démontrer un pas déclenché en ligne qui réussit quand les témoins échouent. Garder V de R29 et B de R30 hors réglage. Préparer une nouvelle série indépendante. Toute défaite d’un témoin doit être physiquement et numériquement interprétable. |
| P0 | La réception tient-elle au lâcher à effort identique ? | Partir des pertes à 33 cm dans la [série C](docs/experiments/r30-C.csv). Distinguer [séparation, reprise de charge et calme](docs/mujoco/mesures.md#lire-les-lâchers-r30). | Expliquer les pertes face au maintien et tester la généralisation sur des cas indépendants. Vérifier les nouvelles pertes de charge pour chaque main après la première réception. Conserver les échecs et les paires non concluantes. |
| P0 | Que signifie le refus de F06 ? | Garder le contrôle de référence à 128 ε | Étendre la convergence locale à la trajectoire entière avec détection d’impact alignée. Conserver le verdict original. |
| P1 | Le choix de pied dépend-il de la scène ? | Repère horizontal du corps et symétrie des sollicitations | Vérifier les décisions et les écarts des traces en translation, rotation et miroir, puis sous asymétrie initiale. |
| P1 | Une seconde prise d’appui peut-elle aider ? | Première réception chargée et contrôlée | Obtenir deux vols alternés physiquement distincts dans une histoire continue, avec bilan des dérives cumulées et calme final. |
| P2 | Peut-on réutiliser ces gestes hors du banc ? | Protocole gelé et chronométrage par appareil | Mesurer les latences et le coût complet en navigateur, les limites sur mobile puis l’écart aux mouvements humains. |
| Archivage | Les originaux manquants existent-ils encore ? | [Index de provenance](docs/evidence/README.md) | Identifier par empreinte ou laisser explicitement indisponible. Ne jamais substituer une nouvelle exécution à un original. |
