# R29 · Intégrité de R26 et sensibilité de l’impact

## Protocole avant simulation, 13 décembre 2026

**I. Répétabilité.** Hypothèse réfutable, modifier uniquement le journal et
son contrôle ne modifie aucune des huit dynamiques R26. Une nouvelle série
F01–F08 depuis les resets, plus une reprise de F04 au pas 9 600. Budget de
105 600 intégrations, zéro prédiction. Comparer les tableaux décompressés
à 800 Hz, les 233 valeurs intégrables à chaque point de reprise, et les
huit verdicts recalculés. Toute différence doit être rapportée. Une erreur
d’intégrité invalide la qualification, même si la chute est bien visible.
Ne pas substituer une réussite de diagnostic à un verdict du protocole.

**II. Impact F06.** Hypothèse réfutable, sur les 1,25 ms de l’impact,
raffiner le temps modifie l’impulsion normale davantage que resserrer
la tolérance du solveur. Critère primaire, comparer la variation absolue
d’impulsion normale entre h et h/8 à celle entre 1e-14 et 1e-16 à h
inchangé. Contrôle positif par limitation à une itération. Exiger que la
référence reproduise d’abord exactement les vitesses de sortie archivées.
Vérifier la convergence des différences successives h, h/2, h/4, h/8.
Consigner aussi l’impulsion tangentielle, les bilans linéaire et angulaire
et le nombre d’itérations. Entrées motrices et force mondiale à la main
tenues uniquement pendant cet intervalle. États initiaux identiques acquis
en rejouant depuis le checkpoint 8 240. Budget de 300 intégrations et zéro
prévision, sans optimisation ni décision en ligne. L’audit rationnel porte
sur l’intervalle d’origine. Aucun autre pas de temps ne peut le requalifier.

## Résultats de la répétition

Les 407 entrées du manifeste de la revue du 13 décembre ont été contrôlées
par SHA-256, soit 210 404 336 octets. L’archive F a été créée sous Node
24.22.3. Les commandes de cette répétition utilisent Node 26.15.0, MuJoCo
WASM 3.17.0, le XML gelé et le contrôleur R26 de la révision 573a57c.
Les dépendances locales étaient déjà installées. L’horloge est celle des
intervalles de 1,25 ms.

| Vérification | Mesure |
|---|---|
| Traces neuves identiques aux anciennes après décompression | 102 400/102 400 intervalles et 3 200/3 200 pour la reprise F04 |
| État natif, 233 valeurs à chaque checkpoint | 140/140 identiques, dont 4 en reprise |
| Verdicts recalculés | 8/8 identiques aux verdicts archivés, 7 PASS et F06 INCONCLUSIVE |
| Reprise de F04 au pas 9 600 | Les 4 blocs compressés et les 4 checkpoints sont identiques au suffixe du nouvel essai |
| Navigateur Chromium, essai calibré | 55/55 valeurs finales identiques à F04, 59,72 images/s, temps simulé / temps mural 0,9954 |
| Navigateur Chromium, geste souris | 59,87 images/s, rapport 0,9970, vitesse finale 0,0173 mm/s |
| Contrôle indépendant des deux pieds | 102 408 reconstructions cinématiques, état terminal inclus pour chaque essai |
| Tests ciblés | 22 réussis, aucune omission ni échec |

La première tentative avec Edge s’est arrêtée avant toute trajectoire,
au démarrage du sous-processus de navigateur. Les deux parcours ont ensuite
été mesurés dans Chromium Headless Shell fourni avec Playwright. La
comparaison navigateur porte sur la fin du calibrage. Le geste souris reste
sensible au rythme des événements. Ces observations concernent le paquet
R26/R28 disponible pendant la répétition, avant l’intégration graphique R29.

**Répétition finale.** La première série est conservée dans `integrite/serie`. Après stabilisation du contrôle des fins de ligne des sources auxiliaires, une deuxième exécution de 105 600 intégrations et le contrôle Chromium ont été réalisés avec le paquet incluant R29. Utiliser **`integrite/serie-finale`** pour relire avec les sources livrées. Les rapports `repetition-finale.json`, `acceptation-finale.json` et `appuis-finaux.json` documentent cette deuxième série. Mêmes verdicts et mêmes états. Le seuil 128 ε et le moteur de R26 restent intacts. Les fréquences du tableau ci-dessus sont celles de la première répétition.

### Évaluateurs et contre-revue

- [Exécution](../../scripts/reprise-run.mjs). Auparavant un essai long
  sans incident pouvait être déclaré qualifié alors que la réponse exigée
  n’avait jamais été observée. Le journal reste désormais provisoire,
  avec « qualified » faux et « requiresReview » vrai. Les forces appliquées
  doivent viser la main prévue, sans couple ajouté à son centre. Le registre
  conserve les empreintes des fichiers produits et des dépendances du calcul.
- [Verdict](../../scripts/reprise-verdict.mjs). Les sources, le mode,
  la tolérance, les compteurs, les blocs, le quaternion entre échantillons,
  la pose terminale et la présence du défaut numérique sont revérifiés.
  Un dossier incomplet ou modifié peut provoquer un arrêt explicite.
  Le processus rend 1 si l’objectif n’est pas établi. Le contrat original
  [R26](../experiments/reprise-protocol.md) reste inchangé.
- [Synthèse](../../scripts/reprise-acceptance.mjs). L’ancien agrégat
  F06 vérifiait seulement une chute et zéro incident numérique, ce qui
  laissait passer une intégrité défaillante. La synthèse exige désormais
  FALL_OBSERVED, objectif rempli, contrôles d’intégrité et lâcher valides
  pour F06, PASS et calme final pour les autres cas. Elle vérifie aussi la
  provenance de la reprise, les deux parcours navigateur et les identités
  de configuration. Son code 1 est ici le résultat attendu.
- L’ancien producteur est reconnu par son empreinte exacte et les archives
  F [par leur empreinte agrégée](../../scripts/reprise-evidence.mjs).
  Une nouvelle campagne vérifie ses propres empreintes hors du contrôleur.
  Un digest contresigné par aucun tiers ne protège pas contre une réécriture
  coordonnée du producteur, du registre et des mesures. Conserver le registre
  externe de la livraison. Seules les variations de fin de ligne des cinq scripts auxiliaires identifiés sont reconstruites explicitement lors de la comparaison des fichiers d’un clone à ceux du registre. Les empreintes du contrôleur, du producteur, du modèle, du moteur et de l’audit numérique restent strictes. Les tests injectent notamment une chute sans
  preuve externe, un lâcher fautif, un quaternion discontinu et des données
  navigateur incohérentes. Ils ne démontrent pas l’absence de tout autre défaut.
- Le contrôle cinématique séparé recalcule les positions et la vitesse du
  centre de masse depuis q et dq, les origines des pieds, les distances
  au sol des capsules dans le monde, le point de saisie et la vitesse
  du pied porteur. Les charges sont les sommes des forces verticales des
  contacts enregistrés. Cette contre-lecture ne résout pas une seconde fois
  le problème de contact. L’observateur n’utilise ni la phase ni le côté
  saisi pour découper les épisodes.

### Séparations et appuis

Une séparation exige simultanément une garde strictement positive et une
charge sous 1 N. Le conflit d’annonce exige 20 intervalles consécutifs
sous 1 N pendant « Double appui ». Les intervalles sont demi-ouverts, avec
zéro à la prise. La hauteur est la plus grande garde de la semelle entière.

| Cas, pied gauche | Indices | Durée | Pic de garde | Dont « Double appui » |
|---|---|---:|---:|---:|
| F04 | [1365, 2124[ | 948,75 ms | 24,041 mm | 0 ms |
| F07 | [1340, 2163[ | 1 028,75 ms | 0,615 mm | 503,75 ms |
| F08 premier vol | [1365, 2124[ | 948,75 ms | 24,041 mm | 0 ms |
| F08 nouvelle séparation | [2292, 2556[ | 330 ms | 0,108 mm | 0 ms |

F07 annule la flexion au lâcher à l’indice 1280. Dès 1296 la charge gauche
passe durablement sous 1 N. Le retour dure 480 intervalles par construction,
puis annonce les deux pieds à 1760 sans confirmation de charge. En l’absence
de consigne de vol, la tâche du pied amortit sa vitesse mais ne ramène pas
son altitude vers le sol. La séparation réelle persiste jusqu’à 2163.
F08 achève une réception initiale, puis perd la charge sous 1 N dès 2180
pendant le retour. Le critère de réception examine une fenêtre antérieure
et ne garantit pas la persistance du contact. Ces mécanismes expliquent
l’écart de classement. Ils ne suffisent pas à attribuer la perte mécanique
à une consigne unique. Les deux épisodes parasites atteignent moins de
1 mm et ne constituent pas des pas de transport.

Sur F04, la dérive maximale de l’origine porteuse reste à 3,414 mm.
La distance intégrée de glissement des points matériels atteint 12,493 mm
à droite et 16,152 mm à gauche. Ce dernier indicateur intègre, pour une
charge totale du pied supérieure à 30 N, la moyenne des normes des vitesses
tangentielles J(q) dq aux points de contact, pondérée par leurs charges.
Il cumule les allers-retours sur les six secondes de l’essai. Il n’est
donc pas comparable directement au seuil historique de dérive d’origine.

## F06, résolution locale et discrétisation

Le calcul rationnel avec Python 3.14 retrouve exactement un dépassement
sur la composante 8, indexée à partir de zéro, à la fin de l’intervalle
8 504. Le rapport erreur/seuil vaut 1,1253166803966155, pour une borne
calculée de 1,1253166807847408. La plus grande erreur absolue sur les
27 composantes est de 4,6854 × 10⁻¹⁴. Les positions et vitesses de sortie
ne sont jamais corrigées. Le système vérifié est (M+hD) Δv = h(s+c),
avec s les efforts lisses et c les contraintes. Voir le
[contrat d’arrondi](../experiments/reprise-numeric.md).

Le rejeu depuis 8 240 reproduit l’état natif complet après l’impact. Le
[diagnostic](../../scripts/reprise-convergence.mjs) consomme 283 intégrations
au total, dont 264 pour ce rejeu. Sur chaque copie initialisée juste avant
l’impact, les 21 commandes et la force à la main sont tenues sur 1,25 ms.
La première charge hors pied provient de la jambe gauche (corps 9,
3 764,09 N) avec 1 492,97 N sous le pied gauche. L’écart d’amplitude de
hanche à 208 et la dérive à 221 précèdent cette charge à 503. Le défaut
local à 504 ne peut expliquer ces premiers écarts.

| Sous-pas sur 1,25 ms | Impulsion verticale du sol (N·s) | Norme du résidu linéaire (N·s) | Norme du résidu angulaire (N·m·s) |
|---:|---:|---:|---:|
| 1 | 6,571327 | 0,070513 | 0,019117 |
| 2 | 6,494692 | 0,035081 | 0,009533 |
| 4 | 6,463172 | 0,017548 | 0,004772 |
| 8 | 6,449110 | 0,008780 | 0,002388 |

Les résidus valent ΔP − Σ hᵢ Fᵢ et ΔL₀ − Σ hᵢ M₀ᵢ dans un repère inertiel
fixe, avec P = m v et L₀ = H au centre de masse + c × P. On somme le poids,
la force à la main et les contacts sol, avec leurs bras de levier au début
de chaque sous-pas. Les forces internes s’annulent dans ce bilan global.
Leur effet numérique et les variations de géométrie restent présents dans
la mise à jour discrète.

Les tolérances de 10⁻⁸ à 10⁻¹⁶ testées à h fixe donnent trois itérations et
les mêmes 233 valeurs binaires. Une itération imposée porte l’impulsion
verticale à 31,5493 N·s. Le diagnostic détecte donc une résolution tronquée.
Le raffinement temporel modifie l’impulsion de 0,122217 N·s, contre zéro
pour le resserrement de tolérance. Les différences successives décroissent
de 0,076635 à 0,031520 puis 0,014062 N·s. L’hypothèse locale est corroborée.
Le pic de charge total augmente légèrement au dernier raffinement.
L’amélioration des bilans globaux ne prouve ni convergence sur toute la
chute ni conformité numérique du pas historique. F06 reste non concluante.

## Reproduire et conserver

Depuis la racine du dépôt, après installation des dépendances. Choisir
une destination neuve. La répétition avec comparaison aux archives exige
le dossier « preuves » de la revue. Sans ce dossier, omettre le dernier
argument de la commande de comparaison. Chromium doit être installé pour
Playwright ou désigné par CHROMIUM_PATH. Pour le parcours navigateur R26,
préparer [l’atelier du 13 décembre](../reproduction.md#comparaisons-historiques-r26-et-r28)
à côté du clone, jusqu’à `npm run build` inclus. Les commandes ci-dessous
se lancent depuis le clone actuel.

~~~sh
npm run build
node --test tests/reprise-integrite.test.mjs tests/reprise-verdict.test.mjs tests/reprise-numeric.test.mjs tests/r28-verdict.test.mjs
node scripts/reprise-series.mjs ../nouvelle-serie
node scripts/reprise-compare.mjs ../nouvelle-serie ../preuves
node scripts/reprise-observe.mjs ../nouvelle-serie
npm --prefix ../atelier-106d5ab run test:recovery -- ../nouvelle-serie/navigateur
node scripts/reprise-acceptance.mjs ../nouvelle-serie
node scripts/reprise-impact.mjs ../nouvelle-serie/F06 > ../impact-neuf.json
python -B scripts/reprise-exact.py ../impact-neuf.json
node scripts/reprise-convergence.mjs ../nouvelle-serie/F06
~~~

La comparaison renvoie un succès si les trajectoires se répètent.
L’acceptation doit toujours refuser la série contenant F06. Lancer les
commandes séparément. Les données de cette livraison sont à côté du dépôt
dans « integrite ». Le sous-dossier « serie » contient les contrôles neufs,
« chromium » les captures et mesures des deux parcours. Les fichiers
« historique.json », « nouvelle.json », « repetition.json », « appuis.json »,
« impact.json », « exact.json » et « convergence.json » séparent relecture,
expérience physique et diagnostics. Ils ne sont pas inclus dans un clone.

## Vidéos synchronisées du banc R29

Le [rendu](../../scripts/r29-video.mjs) utilise les q et dq enregistrés
par le banc R29. Le calcul cinématique est isolé sur une copie de
visualisation. Aucun contrôleur n’est chargé, aucun intervalle n’est
réintégré. Les deux états natifs initiaux et les horloges de lâcher doivent
coïncider. Le rendu compare les forces enregistrées avec les sommes aux
contacts. Chaque vidéo de 12 secondes montre les six secondes physiques
depuis la prise, au ralenti × 0,5. Les 300 images reprennent les intervalles
0, 16, …, 4784 à 25 images par seconde. La cadence ne permet pas de trancher
les contacts brefs. Les seuils restent évalués sur les 4 800 intervalles.

La vue générale est une projection oblique des capsules et sphères du XML.
Les vignettes des semelles isolent la projection verticale dans le plan XZ
du monde. Les barres de charge sont graduées jusqu’à 450 N et la valeur
affichée reste celle des contacts. La garde inclut la pénétration permise
par le contact compliant. Le déplacement en vol est la composante X fournie
par le lecteur du banc. Le verdict final agrège tous les critères du banc,
y compris la réception. Dans « P-place », le mannequin se stabilise malgré
l’échec du critère de transport.

Depuis la racine du dépôt, disposer de Chromium pour Playwright et de
FFmpeg avec libx264 dans le PATH ou à l’emplacement indiqué par FFMPEG_PATH.
Les dossiers du banc sont nécessaires. Utiliser des noms de sortie neufs.

~~~sh
node scripts/r29-video.mjs ../videos/01-R26-maintien.mp4 ../essais/A/F04 ../essais/A/fixe "Traction à la main gauche · cible à 25 cm" "R26 · Pas avant" "R26 · Maintien sur place"
node scripts/r29-video.mjs ../videos/02-R28-transport.mp4 ../essais/A2/P-place ../essais/A2/P-r28 "Traction à la main gauche · 30 N puis 40 N" "R28 · Pose sur place" "R28 · Pas avant"
~~~

Chaque fichier MP4 possède un registre compagnon « .mp4.json » avec les
empreintes des entrées, du script de rendu, du modèle et du fichier encodé.
La version de Chromium et les polices peuvent changer le rendu d’un système
à l’autre sans changer la trajectoire.
