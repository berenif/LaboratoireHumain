# Lire Laboratoire Humain

## Essayer

[Lâcher en vol dans le Duel](mujoco/atelier.md#duel-déquilibre) · [Lâcher après réception dans le Défi](mujoco/jeu.md) · [Atelier, gestes et raccourcis](mujoco/atelier.md) · [Mesures, historique et export](mujoco/enregistrement.md)

Le [démarrage](../README.md#essayer-en-local) ouvre l’application MuJoCo. La [fiche d’état](status.md) distingue les modes livrés, les expériences locales et leurs limites. L’[architecture](mujoco/architecture.md) explique qui commande les moteurs et quand les contacts sont lus.

## Comprendre la décision

Pour comparer R29 et R30, commencer par les [deux scénarios de lâcher précoce](mujoco/atelier.md#comparer-deux-lâchers-précoces). Suivre ensuite le [calcul sur A31](mujoco/mesures.md#lire-les-lâchers-r30) et le [décompte des gains sur la réserve B](status.md#lâcher-r30).

Lire le [rapport R29](mujoco/r29.md), la [revue scientifique](mujoco/science.md), l’[audit du modèle](mujoco/biomecanique.md) et les [contrôles de R26](mujoco/integrite.md). La [carte expérimentale](experiments/r29-M.md) distingue les rejets debout des chutes.

## Vérifier

1. Choisir entre [vérification statique, nouvelle intégration et relecture](reproduction.md).
2. [Vérifier les deux synthèses R30](reproduction.md#vérifier-les-synthèses-du-clone) avec Node seul. Les traces détaillées de décembre restent externes au clone. Le [registre des preuves](evidence/README.md) indique les fichiers nécessaires pour les relire.
3. Recalculer une durée de vol avec la [fiche de mesures](mujoco/mesures.md). Lire ensuite les [travaux ouverts](../TODO.md) et les [étapes expérimentales](mujoco/roadmap.md).

## Retrouver une expérience

Chaque ligne renvoie au rapport d’une génération. Les récapitulatifs et les relectures des mêmes traces ne comptent aucune nouvelle intégration.

| Génération | Question et décision | Dossier de référence |
|---|---|---|
| TypeScript et Rapier, septembre | H1–H31, les corrections de charge et d’impulsion suppriment-elles la dérive ? Des causes locales sont identifiées, sans station longue qualifiée. | [H8](standing-h8-evaluation.md), [H31](standing-h31-contract.md), [précision](small-impulse-diagnostic.md) |
| TypeScript et Rapier | H32–H51, que changent la géométrie, les inerties et les limites ? Des corrections locales passent, les trois stations prolongées échouent. | [H38](standing-h38-contract.md), [H51](standing-h51-contract.md) |
| TypeScript et Rapier | H52–H73, l’anticipation respecte-t-elle les vitesses ? Le coût et les échecs de station persistent. H74–H80 testent d’autres répartitions sous contraintes. Les trois derniers candidats sont rejetés. | [H66](standing-h66-contract.md), [H77](standing-h77-contract.md), [clôture H78–H80](standing-h78-h80-contract.md), [validation](validation.md) |
| Rust et Rapier, octobre | Retournement, chaîne d’appui et redressement. Zéro relevage sur 96 histoires du 11 octobre. Le prototype de coordination ultérieur s’arrête sur ses prévisions. | [Retargeting](rust-recovery-coordinated-retarget-2026-10-11.md), [coordination](coordination-architecture-review-2026-10-12.md), [budget clos](evidence/coordination-prototype-2026-10-12/budget-final-review.md) |
| Rust et Rapier | Le passage natif → WASM change-t-il les verdicts de récupération ? Le profil optionnel échoue encore sur le dos en navigateur. | [Comparaison](evidence/browser-unit-root-rotation-recovery-2026-10-19.json), [ancien guide](../README-archive.md) |
| MuJoCo natif, expérimental | Dix pas alternés suivis de calme sont rapportés sur une variante hanches et genoux. L’alignement reste partiel. | [Essais antérieurs](experiments/getup-source-cadenced-ten-steps.md), [correction du 19 octobre](experiments/getup-ten-step-video-corrections-2026-10-19.md) |
| MuJoCo WASM, octobre | Passif, Équilibre et GetUp sur une entrée connue. Le prototype antérieur de traction reste hors du paquet. | [Notice](../web/mujoco/README.md), [GetUp et SLOW](../web/mujoco/local-getup/README.md), [traction historique](experiments/first-step-status.md) |
| MuJoCo WASM, décembre | R26 démontre un pas avant. R27 oppose des témoins sans pas. R28 compare les actions, dont les cas où le transfert suffit. | [R26](experiments/reprise-bilan.md), [R27 et R28](experiments/r28-bilan.md), [contraintes](experiments/r28-contraintes.md), [dynamique inverse](experiments/r28-inverse.md) |
| MuJoCo WASM, R29 | Quelle part de la traction est récupérable en station ? Comparaison d’actions, allocation des moments, limites en vol, essais réservés. | [Gel H](experiments/r29-H.md), [matrice M et validation V](experiments/r29-M.md), [registre](evidence/r29.json) |
| MuJoCo WASM, R30 | Le pas adaptatif permet-il de récupérer après un lâcher précoce ? A et B comparent deux réponses au ressort. C impose les mêmes efforts à six commandes. | [Protocole A et B](experiments/r30-protocole.md), [plan C](experiments/r30-efforts.md), [données](evidence/README.md#lâchers-r30), [reproduction](reproduction.md#lâchers-r30) |

Pour remonter à l’ancienne navigation, consulter l’[index archivé](README-archive.md), le [journal des verdicts](status-archive.md), la [chronologie des tâches](../TODO-archive.md) et les [règles historiques de conservation](evidence.md).
