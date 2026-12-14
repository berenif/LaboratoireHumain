# État expérimental au 14 décembre 2026

R26 a rejoint `main` à la [fusion 573a57c](https://github.com/berenif/LaboratoireHumain/commit/573a57c1ea5b75e58bc0afb7752f6f879ec23352). R27 est un diagnostic local. Les références R28 et R29 désignent les candidats étudiés. Le [Duel et le banc à force imposée](https://github.com/berenif/LaboratoireHumain/commit/0694b7c6060345c720700c9f962c3fdeea4ad706) figurent dans les sources. La version déployée peut différer.

L’[atelier](mujoco/atelier.md) propose R29 automatique à l’ouverture. Ses indicateurs, courbes et images échantillonnées sont des aides à la lecture. Les verdicts des campagnes restent ceux des registres.

## Capacités et limites

| Mode et version | Départ et sollicitation | Observation, preuve et limite |
|---|---|---|
| Passif · 494674c | Pose de départ, gravité, prise ou poussée | Le [test Chromium](../scripts/verify-mujoco-mvp.mjs) cible la manipulation et les contacts. Aucun maintien actif. |
| Équilibre · 265a638 | 10 s debout, poussée au centre du tronc de 15 N pendant 150 ms selon +X, −X ou +Y | [Trois réussites rapportées](../web/mujoco/README.md#double-support-validation) selon les critères propres à ce mode. Journaux locaux absents du clone. Aucun pas testé. |
| GetUp et SLOW · 5dc93fa | Entrée restaurée, chute passive puis référence issue de WEAK. Continuation et poussée calibrée | [Parcours navigateur rapporté](../web/mujoco/local-getup/README.md#complete-live-browser-journey-24-october-2026), 14 200 intégrations. Les entrées sont suivies. L’échec historique `af04325` reste consigné. Aucun relevage général. |
| Rattrapage · R26 | Station de 10 s, ressort à la main, sol horizontal | [Sept PASS sur huit](experiments/reprise-bilan.md). Série non qualifiée. Le choix du côté dépend de la main. |
| Témoins · R27 | Même préparation R26, actions restreintes | À 25 cm, [D01 à D03](experiments/r28-bilan.md) réussissent avec pas, en station et en transfert. Le pas est possible. Sa nécessité reste à établir. |
| Décision · R28, candidat cb2dc0a | Départ commun F04. Ressort ou force prescrite à la main | [H/P10auto, H/P10hold, H/P10transfer](experiments/r28-bilan.md) distinguent pas accepté, station rejetée malgré le retour au calme et transfert en chute à 30 puis 40 N. Le pas commence avant le renforcement. Deux lâchers anticipés à 33 cm font chuter R28. |

## Lâcher R30

Le [protocole](experiments/r30-protocole.md) compare **R29 en pas demandé** à **R30 en pas adaptatif**. Les deux essais de chaque paire partagent les mêmes positions et vitesses à la prise, la course de la cible et l’instant du lâcher. R30 adapte la posture avant la coupure du ressort. La force exercée sur la même main peut donc différer d’un essai à l’autre.

| Série | Paires | Récupérations R29 | Récupérations R30 | Gains R30 | Égalités | Pertes R30 | Non concluantes |
|---|---:|---:|---:|---:|---:|---:|---:|
| [A · développement](experiments/r30-A.csv) | 44 | 16 | 44 | 22 | 16 | 0 | 6 |
| [B · réserve](experiments/r30-B.csv) | 32 | 12 | 32 | 19 | 12 | 0 | 1 |

Les récupérations comptent les essais qui satisfont le critère physique. Les gains, égalités et pertes exigent en plus que les deux trajectoires passent le contrôle d’Euler. Dans la [réserve B](evidence/r30-B.json), R29 chute sur B17 et R30 récupère, mais un intervalle de R29 échoue au contrôle. B17 reste non concluante. La réserve est close.

Le [plan C](experiments/r30-efforts.md) reprend dix cas connus de A pour isoler l’effet de la force. Sur les [vingt historiques rejoués](mujoco/r30.md), R29 automatique et le maintien réussissent chaque fois sans séparation des pieds. R30 récupère 14 fois. Deux des six échecs de R30 restent non concluants au contrôle numérique. Cette contre-épreuve ne constitue pas une nouvelle réserve.

Le [Duel d’équilibre](mujoco/duel.md) permet de lâcher en vol et de rejouer les forces observées sur un témoin de maintien. Les [mesures](mujoco/mesures.md#lire-les-lâchers-r30) distinguent récupération, avance du pied et reprise de charge. Une récupération peut réussir sans pas.

## Décision R29

Le [candidat gelé](mujoco/r29.md) part de F04 et réexamine les deux porteurs en ligne. À 33 cm, il reste en station. Le comparateur avec pas avance de 37,69 mm et se recharge. Le lâcher à 2,20 s pendant ce pas mène à une chute. Dans les [24 paires réservées](experiments/r29-M.md), 24 PASS en station avec R29 contre 12 PASS avec R26 selon le même lecteur R28. La grille de huit directions donne neuf stations acceptées, dix rejets debout et cinq chutes. Aucune preuve de nécessité du pas automatique ni de récupération multi-pas.

Les [évaluateurs renforcés](mujoco/integrite.md) retrouvent les huit verdicts d’origine. La [seconde lecture](experiments/r29-relecture.md) sépare cinématique, charge et consigne. Les registres [R29](evidence/r29.json) et [R26–R28](evidence/README.md) indiquent les sources et les empreintes.

## Témoins R26

Chaque ligne correspond à 12 800 intégrations. Les [preuves originales](evidence/README.md) et la [méthode de calcul](mujoco/mesures.md) permettent de séparer le contrat historique et les observations supplémentaires.

| Cas | Déplacement de cible | Verdict historique | Observation |
|---|---|---|---|
| F01 | 0 | PASS | Station calme |
| F02 | 5 cm gauche | PASS | Station sans pas |
| F03 | 15 cm gauche | PASS | Transfert |
| F04 | 25 cm gauche | PASS | Avance en vol de 63,40 mm |
| F05 | 25 cm droite | PASS | Avance en vol de 63,40 mm |
| F06 | 180 cm gauche | INCONCLUSIVE | Chute observée, intervalle 8504 refusé, rapport exact au seuil ≈ 1,12531668 |
| F07 | 25 cm gauche, lâcher à 1,60 s | PASS | Flexion annulée, séparation pendant 1 028,75 ms dont 503,75 ms sous la phase « Double appui » |
| F08 | 25 cm gauche, lâcher à 2,20 s | PASS | Pose achevée, nouvelle séparation de 330 ms après réception |

Le contrôle de reprise F04 porte sur quatre blocs de traces et la comparaison navigateur sur les 28 positions et 27 vitesses finales du parcours calibré. Les échecs de R26 et R28 restent distincts des [archives manquantes d’octobre](experiments/reprise-archives.md).

La [marche native du 19 octobre](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/experiments/getup-ten-step-video-corrections-2026-10-19.md) utilise une variante du modèle et une commande différente. Les dix pas ne qualifient aucune marche en ligne dans ce navigateur. Aucune validation sur téléphone physique ni sur cohorte humaine.

[Reproduire](reproduction.md) · [Résultats Rapier](https://github.com/berenif/LaboratoireHumain/blob/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs/status-archive.md) · [Index](README.md)
