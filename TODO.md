# Travaux ouverts

[Résultats actuels](docs/status.md) · [Feuille de route](docs/mujoco/roadmap.md)

Le [bilan R29](docs/mujoco/r29.md) couvre la station sous traction modérée, les premiers tests de repère et la [sensibilité locale de F06](docs/mujoco/integrite.md). Les [lâchers R30](docs/status.md#lâcher-r30) montrent un gain face au pas demandé de R29 sur la réserve B. Sur les vingt efforts issus de A et rejoués dans la [série C](docs/mujoco/r30.md), le maintien suffit chaque fois. La question ouverte porte sur une nouvelle famille d’efforts où le maintien échoue.

| Priorité | Question | Prérequis | Critère de sortie |
|---|---|---|---|
| P0 | Le pas est-il nécessaire ? | États initiaux identiques, forces rejouées au même point matériel, observateur indépendant | Démontrer un pas déclenché en ligne qui réussit quand les témoins échouent. Garder V de R29 et B de R30 hors réglage. Préparer une nouvelle série indépendante. Toute défaite d’un témoin doit être physiquement et numériquement interprétable. |
| P0 | À quel moment R30 perd-il l’équilibre à force imposée ? | [Relecture des deux mains à 33 cm](docs/mujoco/r30.md#chronologie-des-six-chutes-à-33-cm). A31 et A32 chutent après la réception. Dans A39 et A40, la commande s’arrête avant la pose et le lâcher. A37 et A38 restent non concluants. | Sur de nouveaux efforts, vérifier séparément la dérive du porteur avant la pose et les décharges après réception. Comparer au maintien à force identique. Conserver les refus numériques et les échecs. |
| P0 | Que signifie le refus de F06 ? | Garder le contrôle de référence à 128 ε | Étendre la convergence locale à la trajectoire entière avec détection d’impact alignée. Conserver le verdict original. |
| P1 | Le choix de pied dépend-il de la scène ? | Repère horizontal du corps et symétrie des sollicitations | Vérifier les décisions et les écarts des traces en translation, rotation et miroir, puis sous asymétrie initiale. |
| P1 | Une seconde prise d’appui peut-elle aider ? | Première réception chargée et contrôlée | Obtenir deux vols alternés physiquement distincts dans une histoire continue, avec bilan des dérives cumulées et calme final. |
| P2 | Peut-on réutiliser ces gestes hors du banc ? | Protocole gelé et chronométrage par appareil | Mesurer les latences et le coût complet en navigateur, les limites sur mobile puis l’écart aux mouvements humains. |
| Archivage | Les originaux manquants existent-ils encore ? | [Index de provenance](docs/evidence/README.md) | Identifier par empreinte ou laisser explicitement indisponible. Ne jamais substituer une nouvelle exécution à un original. |
