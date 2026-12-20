# Reprendre la marche après GetUp

[Retour au bilan](README.md) · [Plan initial](plan.md) · [Complément de charge et de calme](supplements.md) · [160 observations](restart.csv) · [Journal](restart.jsonl.gz) · [Sources](restart.json)

**Une poussée dès le relais ou le premier transfert de poids provoque 16 rechutes sur 16.** Une demi-seconde après le transfert commandé, 8 séquences sur 16 réussissent. Les 16 réussissent après un quart de seconde de calme consécutif, soit 0,75 s plus tôt qu’avec l’attente initiale d’une seconde. La règle des quatre secondes minimales depuis la fin de la poussée initiale est conservée pour toutes les conditions au calme. Il ne faut donc pas transposer ces 250 ms à un départ chronométré depuis le relais.

## Mesurer un départ sans réinitialisation

Le [banc](../../../scripts/p1/restart.mjs) reprend les [16 couples de directions](../../reproduction.md#repartir-et-prolonger-une-marche). Huit commencent par la chute à 94° et repartent dans les huit directions de 0 à 315° par pas de 45°. Les huit autres commencent dans ces directions et repartent à +135°. Les angles restent exprimés dans le monde, même si le mannequin a tourné.

Après deux secondes debout, la poussée de 120 N au torse dure 320 intervalles à 800 Hz. L’intervalle zéro est celui de son début. Le premier effort cesse, le mannequin tombe puis GetUp intervient. Chaque condition repart du début de la séquence et conserve le même monde pendant la chute, le relevage et la sollicitation suivante. Avant la poussée de 35 N pendant 4,5 s, le [lecteur](../../../scripts/p1/restart-report.mjs) contrôle la signature de chaque préfixe par rapport à une exécution sans cette seconde poussée. L’observation se poursuit quatre secondes après la fin de la marche demandée. La seconde calme du témoin et les résultats des 16 reprises correspondent au banc `simulate`. Le rattrapage adaptatif reste désactivé.

- **Relais.** Premier retour de GetUp au contrôleur d’équilibre (`rises`). Les tentatives successives à l’intérieur de GetUp sont comptées séparément.
- **Transfert commandé.** Première entrée dans `memory.returning` ou premier rapprochement si celui-ci débute dans le même intervalle. Cet événement est présent dans les 16 séquences.
- **Transfert mesuré.** Première variation d’au moins cinq points de la fraction de charge normale droite par rapport au relais. L’événement précède la commande dans les 16 séquences, de 95 à 556 intervalles. Il s’agit d’un changement de répartition observé, qui peut aussi résulter d’une oscillation.
- **Calme.** GetUp terminé, tête au-dessus de 1,4 m, deux pieds au-dessus de 30 N, aucun autre appui, inclinaison sous 0,2 rad et vitesse du centre de masse sous 0,03 m/s. Le compteur repart de zéro à chaque interruption. Le délai minimal de quatre secondes s’applique aussi aux durées abrégées.

## Résultats par instant

Chaque ligne comporte les mêmes 16 séquences avec départ effectif. Les deux colonnes de droite distinguent la marche continue et l’arrêt strict. Dans cette série, ils réussissent sur les mêmes séquences. Un échec de marche avec chute reste compté même après un second relevage.

| Départ | Délai médian depuis le relais (ms) | Tentatives | Avortées | En cours | Relais | Rechutes | Marches | Arrêts |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Relais | 0 | 32 | 0 | 0 | 32 | 16 | 0 | 0 |
| Transfert commandé | 285 | 32 | 0 | 0 | 32 | 16 | 0 | 0 |
| Transfert + 50 ms | 335 | 32 | 0 | 0 | 32 | 16 | 0 | 0 |
| Transfert + 200 ms | 485 | 33 | 1 | 1 | 31 | 16 | 0 | 0 |
| Transfert + 500 ms | 785 | 25 | 1 | 1 | 23 | 8 | 8 | 8 |
| 1 s calme · témoin | 2 953,75 | 16 | 0 | 0 | 16 | 0 | 16 | 16 |
| Transfert mesuré · complément | 162,5 | 32 | 0 | 0 | 32 | 16 | 0 | 0 |
| 0,25 s calme · complément | 2 203,75 | 16 | 0 | 0 | 16 | 0 | 16 | 16 |
| 0,50 s calme · complément | 2 453,75 | 16 | 0 | 0 | 16 | 0 | 16 | 16 |
| 0,75 s calme · complément | 2 703,75 | 16 | 0 | 0 | 16 | 0 | 16 | 16 |

Sur les 160 exécutions, **250 tentatives** donnent 246 relais, deux abandons et deux tentatives encore en cours à la fin de la fenêtre. Chaque exécution compte une chute initiale. Les 88 rechutes viennent ensuite. Le passage d’une trame GetUp absente à une trame active ouvre une tentative. Le compteur est confronté à `getup.attempts` pendant l’exécution. Le retour en attente avant le relais est un abandon. À +200 ms pour `135° → 270°` et +500 ms pour `0° → 135°`, une nouvelle tentative reste ouverte après un abandon.

À +500 ms, les huit rechutes concernent `94° → 0°, 45°, 90°, 135° ou 180°`, `0° → 135°`, `270° → 45°` et `315° → 90°`. Après une chute à 94°, l’instant de départ est commun aux huit directions. Le pied droit est à 0 N et le gauche à environ 430 N. La réussite dépend aussi de la direction de la poussée suivante.

Les quatre conditions complémentaires ont été définies après lecture des six premières. Le [reçu initial](restart-supplement.json) est retrouvé exactement en retirant leurs mesures. Les 16 couples gardent leur rôle de régression. Cette recherche ne valide pas un délai sûr pour des sollicitations nouvelles.

## Pourquoi deux tentatives à 94° dans le bilan antérieur

Le [rejeu historique](../../../scripts/p1/history94.mjs) vérifie séparément le temps précédant la reprise. Même poussée à 94°, même préparation, même version du moteur et mêmes poids. Les modules du banc et du contrôleur proviennent des 13 révisions indiquées dans le [journal des tentatives](history94.json). Les nouvelles mesures datent le comportement rapporté en décembre.

| Version de la commande | Chutes | Tentatives | Abandons | Relais | Fin de la seconde calme |
|---|---:|---:|---:|---:|---:|
| `b9745a2` | 2 | 3 | 1 | 2 | 15,11375 s |
| `2942724` | 1 | 2 | 1 | 1 | 9,62250 s |
| `1fb3f71` et les 10 versions suivantes testées jusqu’à `cbb0c30` | 1 | 1 | 0 | 1 | 6,44000 s |

La version `2942724` conserve le premier abandon (intervalles 1 101 à 3 202) puis le relais de la deuxième tentative (3 775 à 5 985) et évite la nouvelle chute de `b9745a2`. À partir de `1fb3f71`, les onze trajectoires jusqu’au calme sont identiques. La tentative commence à 862, le relais arrive à 2 789, la variation de charge à 2 922, le transfert commandé à 3 017 et le départ du témoin à 5 152. La signature de cette trajectoire coïncide avec le préfixe des huit reprises au calme à 94°. Ces comparaisons situent le changement entre versions sans en isoler la cause mécanique.
