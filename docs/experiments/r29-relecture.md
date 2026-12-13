# R29 · Relecture des appuis et du gel

Le [lecteur](../../scripts/r29-relecture.mjs) travaille sur les fichiers du [banc](../../scripts/r29-lab.mjs), sans charger les commandes ni effectuer d’intégration. Il réutilise le [contrat R28](../../scripts/r28-verdict.mjs) pour comparer les verdicts et reconstruit indépendamment les contacts, le porteur, la chronologie de la force et les épisodes des deux pieds. Exécuter après construction du paquet MuJoCo, depuis la racine du dépôt.

~~~sh
node scripts/r29-relecture.mjs ../essais ../Relecture.json H M V
node scripts/r29-relecture.mjs ../essais ../Relecture.json --verify H M V
~~~

La première commande exige une sortie neuve. La seconde compare le rapport existant à un nouveau calcul sur les mêmes séries dans le même ordre. Conserver séparément le SHA-256 du rapport. Les données volumineuses doivent comporter le répertoire `prefix`, les registres de chaque série, leurs copies sources et les répertoires d’essai. Le code de sortie concerne la cohérence documentaire et numérique des enregistrements. Un échec physique ou une erreur numérique correctement déclarés restent visibles.

## Questions vérifiées

- Le préfixe de 8 000 intervalles décompressé et les 233 composantes intégrables sont épinglés par empreinte. Les cas sans transformation doivent partir du même état. Translation, rotation, frottement différent et précharge excluent la qualification. Les 120 intervalles de précharge sont contrôlés séparément. Le compteur `transformed` les sépare de la répartition des verdicts.
- Les plans doivent correspondre aux registres et les copies sources à leurs empreintes. H, M et V doivent employer la commande de H au commit `dda6527`. Les empreintes des commandes, du modèle, du moteur et des lecteurs sont comparées entre séries. Le banc peut évoluer séparément.
- Les poses archivées alimentent des copies cinématiques. Le lecteur vérifie centres, vitesses, moment cinétique, point de prise, positions et vitesses de pied, garde reconstruite sur les extrémités des deux capsules et correspondance spatiale des points chargés. Il recalcule les normales par corps et compare la force externe aux empreintes. Le seuil de 10⁻¹⁰ dans les unités SI concerne uniquement l’identité des mesures dérivées. Les critères historiques restent inchangés.
- Le porteur est le pied le plus chargé sur les 50 dernières ms de la fenêtre de réponse de 500 ms. Le dernier échantillon de force non nulle donne une estimation du lâcher à la borne suivante. Si la force est toujours nulle, aucune date physique n’est identifiable. Pour la station sans entrée, le calcul aveugle prend l’origine et le calcul conventionnel conserve la date du plan. `changed` indique un désaccord sur la classe ou le verdict. Le rapport entier recalculé avec la date conventionnelle doit coïncider avec le résultat enregistré.
- `flights` conserve chaque intervalle continu où la charge est inférieure à 1 N et la garde strictement positive, avec hauteur, excursion et durée. Le classement situe les épisodes par rapport au premier vol significatif et à la chute. `unloadedDouble` recense les intervalles annoncés « Double appui » dont un pied reste sous 1 N, avec la part réellement séparée. Les compteurs `additional` et `falseDouble` dénombrent des essais concernés. Aucun seuil de vol supplémentaire ne réécrit le verdict historique.

## Contrôle de développement

Sur G, 22 essais ont reproduit les verdicts, 14 PASS et 8 FAIL. La lecture aveugle ne change ni classe ni verdict. Aucun vol supplémentaire autour du pas significatif. Un cas annoncé en double appui, G/X déjà rejeté, présente 25 ms de séparation à droite et 20 ms à gauche, avec recouvrement. Une copie de G/P modifiée de 10 µm à l’indice 10 sur la garde droite est refusée avant émission du rapport.

Ce contrôle ne recalcule ni le solveur de contact ni le certificat d’Euler, dont il relit les observations enregistrées. Avant constitution du premier manifeste, certaines altérations corrélées de plusieurs champs peuvent échapper au contrôle. La comparaison ultérieure au rapport conservé détecte aussi les changements d’octets des traces hors des grandeurs utilisées. Il s’agit d’une preuve de cohérence locale, sans signature indépendante.
