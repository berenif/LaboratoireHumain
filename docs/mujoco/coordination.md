# Comparer la coordination humaine

[Atelier](atelier.md) · [Données et protocole](../evidence/README.md#coordination-humaine) · [Vérifier avec Node et Chromium](../reproduction.md#vérifier-la-coordination) · [État du projet](../status.md)

En **Équilibre 360° · GetUp**, le mannequin peut s’aider de profils de marche et de course issus de captures de mouvement de Carnegie Mellon (CMU). Les contacts mesurés règlent la phase de la foulée. Le profil propose des cibles aux moteurs. MuJoCo calcule le mouvement, y compris les glissades et les chutes.

**La coordination est expérimentale.** Pour l’utiliser en direct, sélectionner **Référence CMU** dans **Simulation**. Le modèle compact possède sa propre commande. Les deux essais A/B utilisent le modèle de référence, y compris pour des commandes enregistrées avec le petit compagnon. Sur le modèle de référence, cette option est cochée par défaut depuis [`31ea198`](https://github.com/berenif/LaboratoireHumain/commit/31ea198b69312db7a9661d52d0de8e89d6c337e5). Pour retrouver le témoin `Balance`, décocher **Coordination humaine expérimentale** dans **Simulation** entre deux efforts. Le rattrapage adaptatif reste réglé séparément.

## Faire une comparaison

1. Ouvrir **Analyse** (A) puis **Comparer la coordination A/B**. Choisir **Exemple · marche et course**, même si l’atelier propose déjà un effort enregistré. Garder le rattrapage adaptatif actif.
2. Cliquer sur **Simuler les deux essais**. Deux mondes repartent du même état. À 2 s, le pointeur tire la main gauche vers l’avant. À 9 s, la traction accélère, puis ralentit à 12 s. Le lâcher à 14 s laisse 4 s pour observer le freinage.
3. Lire d’abord **Chutes**, **Critères d’arrêt** et **Dérive sous charge**. Vérifier le temps pendant lequel le profil a agi. Un temps nul peut expliquer deux réponses identiques.
4. Si la couverture le permet, ouvrir **Comparer les foulées et les erreurs par articulation**. Choisir une foulée et un axe. La courbe verte en pointillés représente la moyenne des sujets CMU retenus pour cette paire. **Revoir la pose du pied en A** replace les deux vues au même instant.
5. Pour refaire le calcul, choisir **Exporter la paire · JSON**, puis **Fichier de commandes…**. Le lecteur [reconstruit le terrain et les commandes](enregistrement.md#conserver-une-paire-ab) et recalcule les deux bilans.

**A** utilise `Balance`. **B** utilise `GuidedBalance` avec le même réglage de rattrapage que A, quel que soit le choix du contrôleur en direct. Les deux reçoivent les mêmes commandes du pointeur, du disque ou de poussée.

**Une même commande peut produire deux efforts différents.** Avec le disque assisté, le moment de la poussée dépend des appuis. Avec un ressort, la position de la main modifie la traction. Les [compteurs `behaviour.force`](mouvement.md) excluent le ressort. Ils restent donc à zéro dans l’exemple, même quand la main est tirée.

## Quand le profil agit

| Situation | Réponse attendue dans B |
|---|---|
| Traction libre, marche à cap fixe ou disque assisté sur sol plat normal | Le guidage dépend de la vitesse, de la direction et des reprises d’appui. Il épargne le bras tenu. |
| Changement de cap, choc, freinage ou rattrapage | L’influence décroît. Elle peut reprendre une fois les appuis réguliers. |
| Disque sans aide | Retour au témoin dès la prise (`direct-pad`), même si la coordination est cochée. Le rattrapage V2 peut toujours agir. |
| Relief ou adhérence modifiée, y compris sur sol plat | Le poids du profil reste nul. La commande de terrain garde la priorité. |
| Profil absent ou incompatible | `Balance` assure la commande. Si le solveur refuse les tâches guidées, il réessaie sans ces tâches dans le même intervalle. |
| Banque de comparaison indisponible | Les mesures physiques restent lisibles. Le profil moteur et la banque de mesure sont deux ressources distinctes. |

**Virage tardif · 31 N** sert de contrôle. Le disque sans aide tourne de 90° vers la gauche à 7,61875 s de simulation. Le [journal](../evidence/coordination/late-turn-diagnostic.json) et le [test de relecture](../../tests/coordination-replay.test.mjs) retrouvent les mêmes trajectoires et le même arrêt dans A et B. Ce cas vérifie le retour au témoin. Il ne mesure aucun gain du guidage.

## Lire les écarts aux captures CMU

Le [calcul](../../web/mujoco/gait-analysis.js) distingue la **marche** de la **course** par la présence d’au moins 20 ms de suspension continue pendant le cycle. Il associe les cycles du même pied dans l’ordre, avec une seule pose du pied opposé. Les cycles qui commencent avant 1,5 s d’effort sont écartés. La vitesse est celle du centre de masse sur le cycle.

Pour chaque paire A/B, un même cycle CMU doit être à **±0,15 m/s des deux vitesses**, pour le même pied et la même allure. Le calcul retient au plus un cycle par sujet, le plus proche de la vitesse moyenne de A et B. Il compare les 21 axes sur 101 instants de la foulée, sans miroir ni recherche de décalage. La racine de l’erreur quadratique moyenne (RMSE) est en radians dans le JSON et en degrés à l’écran. La courbe moyenne sert à visualiser la foulée. Le calcul des écarts utilise chaque référence retenue.

| Indication | Interprétation |
|---|---|
| **Insuffisant** | Pour cette allure, il faut au moins **3 sujets**, **10 cycles humains distincts** et **10 foulées simulées appariées**. Même si le JSON contient un chiffre, vérifier `human.walk.sufficient` ou `human.run.sufficient` avant de l’interpréter. |
| **Indisponible** | La banque de validation n’a pas pu être lue ou vérifiée. Le choix d’une [référence personnelle](mouvement.md#comparer-une-référence-facultative) relève d’une autre comparaison. |
| Écart affiché | Les effectifs suffisent pour cette comparaison. Une erreur angulaire plus faible peut coexister avec davantage d’asymétrie ou de saturation. |

En direct, le bilan utilise les foulées de la seule prise. En A/B, il faut des foulées compatibles dans **les deux** simulations. Les effectifs peuvent donc changer.

## Exemple mesuré le 20 décembre 2026

[Relecture de l’exemple](../reproduction.md#vérifier-la-coordination) sur `31ea198`, Linux x64, Node 24.22.3, MuJoCo WASM 3.17.0, profil `cmu-v1-25f7d1770884`. La préparation et l’effort représentent 14 400 intégrations par monde, freinage compris. Le bilan en observe 12 800 à partir de la prise.

| Mesure | A · Témoin | B · Profil CMU |
|---|---:|---:|
| Chutes et arrêt | 0, arrêt réussi | 0, arrêt réussi |
| Intervalles guidés sur les 12 800 observés | 0 | 10 298 |
| Marche, erreur angulaire sur 18 foulées, 29 cycles CMU et 11 sujets | 17,62° | 14,04° |
| Course, 11 foulées, 5 cycles CMU et 1 sujet | Insuffisant | Insuffisant |
| Pic de glissement sur 0,5 s | 24,55 mm | 23,42 mm |
| Asymétrie de durée des foulées | 0,08 % | 0,66 % |
| Asymétrie de longueur des foulées | 0,58 % | 3,16 % |
| Intervalles avec au moins un moteur saturé | 5 809 | 6 400 |
| Intervalles avec contact entre corps du mannequin | 0 | 1 950 |

Sur cette traction, l’écart angulaire de marche et le pic de glissement baissent. Les asymétries, la saturation et les contacts entre segments augmentent. Les compteurs portent sur des intervalles de 1,25 ms. Un contact continu peut en occuper plusieurs.

La [chronologie de l’exemple](../evidence/p1/similarite.md#quand-les-contacts-et-les-saturations-apparaissent) retrouve les 1 950 intervalles de contact. La main droite touche sa cuisse pendant 1 916 intervalles et le bassin pendant 34. Une saturation coïncide avec 1 480 de ces intervalles. Les contacts augmentent aussi sur les 27 autres tractions, des deux mains et du torse. Les asymétries varient selon le geste.

Sur les [30 commandes du protocole](../evidence/p1/similarite.md), 11 sujets de marche fournissent 69 cycles humains distincts pour 340 foulées appariées. L’erreur angulaire passe de 17,63° à 14,29° et les huit critères de marche sont atteints. En course, même en incluant les candidats supplémentaires, seuls deux sujets sont compatibles. Le [bilan de qualification](../evidence/p1/qualification.md) maintient donc le statut expérimental du profil.
