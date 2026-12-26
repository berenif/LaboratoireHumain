# Laboratoire Humain

[État du projet](status.md) · [Liste des tâches](../TODO.md) · [Feuille de route](mujoco/roadmap.md) · [Contribuer](../CONTRIBUTING.md) · [Vérifications](reproduction.md) · [Registre des preuves](evidence/README.md)

La [fiche d’état](status.md) distingue les [domaines bien implémentés](status.md#domaines-bien-implémentés), les [limites observées](status.md#limites-et-travaux-en-cours) et les [chantiers à démarrer](status.md#chantiers-à-démarrer). Les rapports d’expérience conservent les réglages et résultats de leur version.

## Essayer l’atelier

[Installer et lancer](../README.md#essayer-en-local) · [Gestes et raccourcis](mujoco/atelier.md) · [Mesures, historique et export CSV](mujoco/enregistrement.md)

- **Petit compagnon** · [Choisir le corps, le décor et le pelage](mujoco/atelier.md#choisir-les-réglages-de-départ). Voir les [interactions](mujoco/experience.md) et la [revue mobile](mujoco/experience-mobile.md).
- **Présence** · [Jouer, lui apprendre un geste et retrouver ses souvenirs](mujoco/presence.md).
- **Équilibre 360° · GetUp** · [Faire un pas, marcher et se relever](mujoco/atelier.md#rattrapage-dans-toutes-les-directions) dans le mode qui s’ouvre au démarrage. [Lire les résultats par direction](status.md#équilibre-à-360-et-relevage).
- **Coordination humaine** · [Choisir les trois réglages de départ](mujoco/atelier.md#choisir-les-réglages-de-départ), [simuler une paire A/B](mujoco/coordination.md) et [conserver ses commandes](mujoco/enregistrement.md#conserver-une-paire-ab).
- **Terrain** · [Régler la pente, les obstacles et l’adhérence](mujoco/atelier.md#changer-de-terrain). [Lire les mesures sur un relief](mujoco/enregistrement.md#mesures-sur-un-relief).
- **Qualité du mouvement** · [Observer un virage, comparer des cycles et reproduire les mesures](mujoco/mouvement.md).
- **Adaptabilité P2** · [Changer de corps, tester V4 et choisir une intention](mujoco/atelier.md#adaptabilité-p2), [lire les résultats](evidence/p2/README.md) et [mesurer sur téléphone](evidence/p2/mobile.md).
- **Défi** · [Lâcher après réception](mujoco/jeu.md) avec R29.
- **Scénarios** · [Comparer deux lâchers précoces](mujoco/atelier.md#comparer-deux-lâchers-précoces) au même instant.
- **GetUp · Départ connu** · [Restaurer une entrée enregistrée](../web/mujoco/local-getup/README.md) puis poursuivre avec SLOW. En manipulation libre, le relevage part de la chute qui vient de se produire.

## Comprendre les résultats

Pour suivre un lâcher de bout en bout, partir des [mesures de la paire A31](mujoco/mesures.md#lire-les-lâchers-r30), puis lire le [décompte des gains sur la réserve B](status.md#lâcher-r30).

| Série | Question | Rapports et données |
|---|---|---|
| [Validation P1](evidence/p1/README.md) | Comment contrôler les sept études et les résultats négatifs ? | [Relecture et rapport hors ligne](evidence/p1/reproduction.md), [symétrie](evidence/p1/symetrie.md), [second pas](evidence/p1/second.md), [reprise après GetUp](evidence/p1/restart.md), [archives](evidence/p1/archives.md) |
| Coordination CMU | Quelles foulées sont comparables aux captures humaines ? | [Exemple A/B](mujoco/coordination.md#lire-les-écarts-aux-captures-cmu), [conversion BVH](evidence/p1/cmu.md), [critères et effets du guidage](evidence/p1/similarite.md), [qualification](evidence/p1/qualification.md) |
| Marche et course sur relief | Quels obstacles ont été franchis dans les tests ? | [Préparation du prochain appui](mujoco/architecture.md#appuis-sur-un-relief), [parcours témoins](../tests/terrain-walk.test.mjs), [grille de 432 essais et deux témoins](evidence/p1/terrain.md) |
| Virages sous effort | Quand le rattrapage adaptatif évite-t-il une chute ? | [Paires, pertes et limites](evidence/mouvement/README.md), [observateur, références et banc de validation](mujoco/mouvement.md) |
| Équilibre 360° | Pourquoi certains arrêts sont-ils refusés malgré le retour au calme ? | [Quatre séries à 360 directions](status.md#contrôle-des-directions-intermédiaires), [critères de marche et d’arrêt](mujoco/mesures.md#lire-une-marche-en-mode-360), [journal des essais](status.md#journal-des-essais) |
| R30 | Que change l’adaptation du pas avant le lâcher ? | [Bilan des trois séries](mujoco/r30.md), [protocole A et B](experiments/r30-protocole.md), [résultats](evidence/README.md#lâchers-r30), [plan C à force imposée](experiments/r30-efforts.md) |
| R29 | Dans quelles directions le mannequin tient-il sans faire de pas ? | [Décision d’appui](mujoco/r29.md), [candidat H](experiments/r29-H.md), [carte M et validation V](experiments/r29-M.md), [registre](evidence/r29.json) |
| R27 et R28 | Quand la station ou le transfert suffisent-ils ? | [Bilan des essais](experiments/r28-bilan.md), [contraintes](experiments/r28-contraintes.md), [dynamique inverse](experiments/r28-inverse.md) |
| R26 | Comment mesurer le premier pas sous traction ? | [Bilan](experiments/reprise-bilan.md), [protocole](experiments/reprise-protocol.md), [contrôles numériques](mujoco/integrite.md) |

L’[architecture](mujoco/architecture.md) explique quand les contacts sont lus et comment la commande agit sur les moteurs. L’[audit biomécanique](mujoco/biomecanique.md) et la [revue scientifique](mujoco/science.md) précisent les limites du modèle.

## Vérifier et poursuivre

1. Commencer par les [contrôles du clone](reproduction.md#accessible-après-installation). Après construction, [reproduire deux arrêts à 24° et 152°](reproduction.md#vérifier-le-freinage-à-deux-angles). Avec Node seul, [vérifier les synthèses R30](reproduction.md#vérifier-les-synthèses-du-clone) à partir des CSV et des empreintes du dépôt.
2. Pour relire une trajectoire ou lancer une nouvelle simulation, suivre la [procédure de reproduction](reproduction.md). Le [registre des preuves](evidence/README.md) indique les fichiers externes nécessaires à chaque relecture.
3. Consulter les [travaux ouverts](../TODO.md), la [feuille de route](mujoco/roadmap.md) et la [procédure de sauvegarde des expériences](experiments/durable-experiment-backups.md).

## Archives

La [documentation à la révision `782fbfd`](https://github.com/berenif/LaboratoireHumain/tree/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs) conserve les rapports de septembre et d’octobre, les journaux et les médias suivis par Git. Les fichiers nécessaires aux tests et aux contrôles d’intégrité restent dans le dépôt courant.

- **TypeScript, Rust et Rapier** · [Index historique](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/README-archive.md), [guide Rust](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/README-archive.md), [verdicts](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/status-archive.md) et [chronologie](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/TODO-archive.md).
- **MuJoCo** · [Atelier d’octobre 2026](experiments/atelier-2026-10.md), [essais de marche native](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/experiments/getup-source-cadenced-ten-steps.md), [correction du 19 octobre](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/experiments/getup-ten-step-video-corrections-2026-10-19.md) et [premier prototype de traction](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/experiments/first-step-status.md).
- **Preuves** · [Règles de conservation](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/evidence.md), [dossiers des essais](https://github.com/berenif/LaboratoireHumain/tree/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/evidence) et [inventaire des originaux manquants](experiments/reprise-archives.md).
