# État expérimental au 13 décembre 2026

R26 a rejoint `main` à la [fusion 573a57c](https://github.com/berenif/LaboratoireHumain/commit/573a57c1ea5b75e58bc0afb7752f6f879ec23352). R27 est un diagnostic local. R28 est conservé à `5ebfd78` dans cette branche de recherche. Une intégration Git et une exécution locale ne permettent pas d’établir quelle version est déployée.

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

## Décision R29 en branche locale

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

La [marche native du 19 octobre](experiments/getup-ten-step-video-corrections-2026-10-19.md) utilise une variante du modèle et une commande différente. Les dix pas ne qualifient aucune marche en ligne dans ce navigateur. Aucune validation sur téléphone physique ni sur cohorte humaine.

[Reproduire](reproduction.md) · [Vieille fiche Rapier et ses ancres](status-archive.md) · [Index](README.md)
