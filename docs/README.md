# Laboratoire Humain

## Essayer l’atelier

[Installer et lancer](../README.md#essayer-en-local) · [Gestes et raccourcis](mujoco/atelier.md) · [Mesures, historique et export CSV](mujoco/enregistrement.md)

- **Équilibre 360° · GetUp** · [Faire un pas, marcher et se relever](mujoco/atelier.md#rattrapage-dans-toutes-les-directions) dans le mode qui s’ouvre au démarrage. [Lire les résultats par direction](status.md#équilibre-à-360-et-relevage).
- **Qualité du mouvement** · [Observer un virage, comparer des cycles et reproduire les mesures](mujoco/mouvement.md).
- **Défi** · [Lâcher après réception](mujoco/jeu.md) avec R29.
- **Scénarios** · [Comparer deux lâchers précoces](mujoco/atelier.md#comparer-deux-lâchers-précoces) au même instant.
- **GetUp · Départ connu** · [Restaurer une entrée enregistrée](../web/mujoco/local-getup/README.md) puis poursuivre avec SLOW. En manipulation libre, le relevage part de la chute qui vient de se produire.

## Comprendre les résultats

La [fiche d’état](status.md) distingue les modes disponibles, les essais locaux et leurs limites. Pour suivre un lâcher de bout en bout, partir des [mesures de la paire A31](mujoco/mesures.md#lire-les-lâchers-r30), puis lire le [décompte des gains sur la réserve B](status.md#lâcher-r30).

| Série | Question | Rapports et données |
|---|---|---|
| Virages sous effort | Quand le rattrapage adaptatif évite-t-il une chute ? | [Paires, pertes et limites](evidence/mouvement/README.md), [observateur, références et banc de validation](mujoco/mouvement.md) |
| Équilibre 360° | Pourquoi certains arrêts sont-ils refusés malgré le retour au calme ? | [Quatre séries à 360 directions](status.md#contrôle-des-directions-intermédiaires), [critères de marche et d’arrêt](mujoco/mesures.md#lire-une-marche-en-mode-360), [journal des essais](status.md#journal-des-essais) |
| R30 | Que change l’adaptation du pas avant le lâcher ? | [Bilan des trois séries](mujoco/r30.md), [protocole A et B](experiments/r30-protocole.md), [résultats](evidence/README.md#lâchers-r30), [plan C à force imposée](experiments/r30-efforts.md) |
| R29 | Dans quelles directions le mannequin tient-il sans faire de pas ? | [Décision d’appui](mujoco/r29.md), [candidat H](experiments/r29-H.md), [carte M et validation V](experiments/r29-M.md), [registre](evidence/r29.json) |
| R27 et R28 | Quand la station ou le transfert suffisent-ils ? | [Bilan des essais](experiments/r28-bilan.md), [contraintes](experiments/r28-contraintes.md), [dynamique inverse](experiments/r28-inverse.md) |
| R26 | Comment mesurer le premier pas sous traction ? | [Bilan](experiments/reprise-bilan.md), [protocole](experiments/reprise-protocol.md), [contrôles numériques](mujoco/integrite.md) |

L’[architecture](mujoco/architecture.md) explique quand les contacts sont lus et comment la commande agit sur les moteurs. L’[audit biomécanique](mujoco/biomecanique.md) et la [revue scientifique](mujoco/science.md) précisent les limites du modèle.

## Vérifier et poursuivre

1. Après installation et construction, [reproduire deux arrêts à 24° et 152°](reproduction.md#vérifier-le-freinage-à-deux-angles). Avec Node seul, [vérifier les synthèses R30](reproduction.md#vérifier-les-synthèses-du-clone) à partir des CSV et des empreintes du dépôt.
2. Pour relire une trajectoire ou lancer une nouvelle simulation, suivre la [procédure de reproduction](reproduction.md). Le [registre des preuves](evidence/README.md) indique les fichiers externes nécessaires à chaque relecture.
3. Consulter les [travaux ouverts](../TODO.md), la [feuille de route](mujoco/roadmap.md) et la [procédure de sauvegarde des expériences](experiments/durable-experiment-backups.md).

## Archives

La [documentation à la révision `782fbfd`](https://github.com/berenif/LaboratoireHumain/tree/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs) conserve les rapports de septembre et d’octobre, les journaux et les médias suivis par Git. Les fichiers nécessaires aux tests et aux contrôles d’intégrité restent dans le dépôt courant.

- **TypeScript, Rust et Rapier** · [Index historique](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/README-archive.md), [guide Rust](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/README-archive.md), [verdicts](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/status-archive.md) et [chronologie](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/TODO-archive.md).
- **MuJoCo** · [Essais de marche native](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/experiments/getup-source-cadenced-ten-steps.md), [correction du 19 octobre](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/experiments/getup-ten-step-video-corrections-2026-10-19.md) et [premier prototype de traction](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/experiments/first-step-status.md).
- **Preuves** · [Règles de conservation](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/evidence.md), [dossiers des essais](https://github.com/berenif/LaboratoireHumain/tree/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/evidence) et [inventaire des originaux manquants](experiments/reprise-archives.md).
