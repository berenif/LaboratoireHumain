# Mesurer sur un téléphone

[Atelier](../../mujoco/atelier.md#adaptabilité-p2) · [Études P2](README.md) · [Reproduction](../../reproduction.md#refaire-les-expériences-p2)

**Aucun téléphone physique n’a encore été mesuré.** Sur cette machine Linux, la médiane des cadences de trois marches dans Chromium passe de 3,78 à 9,02 images/s. Le temps simulé reste en retard. Le test suivant sert à mesurer le résultat sur le matériel visé.

## Parcours sur appareil

1. Ouvrir l’atelier dans le navigateur du téléphone, en portrait et au premier plan. Pour travailler hors ligne, utiliser le [document autonome](../../reproduction.md#atelier-interactif) dans un navigateur capable d’exécuter son JavaScript et son WebAssembly. Si le gestionnaire de fichiers n’offre qu’un aperçu, charger le document entier dans le navigateur depuis une adresse autorisée, puis couper le réseau. Relever le modèle, le système, le navigateur, le niveau de batterie et le mode économie d’énergie.
2. Partir d’une page neuve avec les calques par défaut. Choisir **Simulation → Adaptabilité → Mesure mobile → Marche et arrêt · 11 s**. La mesure remplace la prise en cours, rétablit le corps de référence sur sol plat et fixe la vitesse à 1×. Le scénario contient 2 s de stabilisation, 5 s à 45 N vers 152°, puis 4 s d’arrêt. Attendre la réouverture du panneau.
3. Pendant la marche, toucher six fois une zone libre de la scène, à distance du corps et des commandes. Pour étudier un glissement du doigt, faire une série distincte. Garder la même orientation et éviter tout changement d’onglet, de vitesse ou de réseau.
4. Vérifier l’arrêt stable et les six touchers. Renseigner **Appareil et système** si souhaité, sans numéro de série ni donnée personnelle. Toucher **Télécharger le relevé JSON** avant de démarrer la mesure suivante. Le nom du fichier contient le parcours et l’heure de téléchargement en temps universel.
5. Choisir **GetUp · 14,25 s**, refaire les six touchers et vérifier la mention « Maintien observé ». Sauvegarder le second relevé. Ce scénario part d’une entrée connue. Il ne valide pas le relevage à partir de toute chute.
6. Faire trois passages en gardant les conditions constantes. Distinguer la première ouverture des reprises à chaud. Conserver aussi les passages lents et les erreurs. Dans le [rapport P2](../../reproduction.md#refaire-les-expériences-p2), onglet **Mesure mobile**, ouvrir les JSON ensemble pour voir chaque trace et exporter la comparaison en CSV. Comparer les médianes par appareil, scénario et condition.

Pour essayer le lecteur sans appareil, utiliser **Voir les quatre relevés hors ligne**. Choisir ensuite **Effacer les relevés** avant d’ouvrir les mesures d’un téléphone.

Garder la même étiquette pour les passages à comparer. Le lecteur calcule les médianes à partir de trois passages distincts, complets et réussis avec la même étiquette, le même navigateur, le même contrôleur, les mêmes conditions de départ et la même suite de types d’entrée. Il vérifie la durée et le nombre d’intégrations du parcours. Dans un même groupe, il signale un doublon si les échantillons des images et des entrées sont identiques, même après un changement du nom de fichier. Les passages exclus restent numérotés dans le tableau et le CSV. Un relevé sans étiquette est traité séparément.

Un essai complet et comparable a `complete=true`, `failed=false`, `interrupted=false`, `benchmark.issues=[]` et aucun échantillon omis. Les changements de fenêtre, de connexion, les pauses ou le lâcher anticipé sont signalés. Comparer aussi les conditions de début et de fin. Ne pas traiter une mesure interrompue comme une réussite. Une interruption système brutale peut empêcher le téléchargement.

Le [relevé](../../../web/mujoco/mobile-performance.js) reste dans la page jusqu’à son export. Il conserve les 4 096 dernières images et jusqu’à 2 048 entrées associées, avec les compteurs d’omission. Une entrée sans horodatage utilisable, au-delà de 256 événements en attente ou sans rendu avant une pause compte aussi comme omise. Le fichier contient l’agent utilisateur du navigateur, la langue, les dimensions, le scénario, la configuration, les temps, le type d’événement et l’étiquette facultative. Il ne stocke ni coordonnées du doigt ni caractères saisis. L’import du rapport est local.

## Lire les chiffres

- **Images/s et temps réel** utilisent la somme des intervalles entre soumissions. À 0,50×, 11 secondes simulées prennent 22 secondes. Le nombre d’intégrations par seconde réelle varie aussi avec le pas du scénario. GetUp utilise une autre cadence pendant le relevage.
- **Boucle** inclut intégration, contrôleur, observation, enregistrement et préparation du rendu et de l’interface. Les tranches de simulation entre deux images sont ajoutées une seule fois. L’intervalle entre images inclut aussi l’attente du navigateur. Les deux valeurs peuvent différer.
- **Entrée → image** va de l’horodatage de l’événement au retour du rendu qui suit sa réception. **Entrée → écoute** s’arrête au début de la prise en charge par la page. Ni l’instant du contact physique ni celui de l’affichage par la dalle ne sont observés. L’émulation des événements dépend du moteur.
- Les **p95 et p99** utilisent le rang entier supérieur dans la série triée. Sur 12 événements, ces deux rangs correspondent au maximum. Les tableaux donnent les deux durées en millisecondes, séparées par une barre oblique.
- `readyMS` va du début de la navigation à la première scène prête. `benchmark.prepareMS` mesure la préparation de chaque essai. Ces coûts sont séparés de la cadence pendant l’essai. `offline` reflète le signal du navigateur. Le banc automatique vérifie aussi qu’aucune ressource distante n’est demandée.

## Comparaison de la marche dans Chromium

Debian 13 x64, quota de quatre processeurs, Chromium 156.0.8078.79 sans interface, WebGL2 avec SwiftShader, 390 × 844 pixels CSS, densité 3, émulation tactile. La [sonde extérieure](../../../scripts/p2/compare-mobile.mjs) entoure la boucle des deux versions sur serveur local et inclut le travail programmé entre images. Elle effectue six touchers à partir de 2,5 s simulées. Même navigateur ouvert à neuf pour chaque essai, mêmes options par défaut, même marche guidée. Les lignes suivent l’ordre des essais. [Données par image et par entrée](mobile/comparaison.json).

| Version | Images | Images/s | Temps réel | Intervalle p95 / p99 | Boucle p95 / p99 | Entrée p95 / p99 |
|---|---:|---:|---:|---:|---:|---:|
| a646e68 · 1 | 112 | 5,23 | 0,51× | 273,8 / 462,3 | 235,4 / 317,9 | 861,7 / 861,7 |
| P2 · 1 | 197 | 10,01 | 0,56× | 173,3 / 316,6 | 141,5 / 207,2 | 530,2 / 530,2 |
| P2 · 2 | 192 | 7,66 | 0,44× | 221,5 / 360,0 | 181,4 / 232,0 | 367,7 / 367,7 |
| a646e68 · 2 | 112 | 3,43 | 0,34× | 419,3 / 514,1 | 364,4 / 495,5 | 1 280,6 / 1 280,6 |
| a646e68 · 3 | 111 | 3,78 | 0,37× | 443,4 / 722,3 | 330,5 / 622,0 | 1 043,2 / 1 043,2 |
| P2 · 3 | 208 | 9,02 | 0,48× | 236,9 / 407,7 | 149,9 / 213,6 | 667,3 / 667,3 |

Les médianes du temps réel passent de 0,37× à 0,48×, celles du p95 de boucle de 330,5 à 149,9 ms et celles du p95 d’entrée de 1 043,2 à 530,2 ms. Les six passages terminent les 8 800 intégrations, marchent et s’arrêtent, avec le même pic de glissement chargé de 22,4375 mm. Trois paires sur un hôte partagé ne caractérisent ni les performances soutenues ni le débit d’un GPU mobile.

## Deux parcours hors ligne

Un passage par parcours et par navigateur sur le même hôte. Les liens donnent les quatre exports directement lisibles dans le rapport. Le [banc tactile](../../../scripts/p2/bench.mjs) déclenche les touchers dès le démarrage de l’essai. Sa mesure interne et son calendrier sont différents de ceux de la sonde extérieure. Les séries se lisent séparément.

Le nom du document autonome chronométré porte le préfixe d’empreinte `be46e899852c`. Les ajustements ultérieurs des textes, du panneau sur écran étroit et du compteur d’entrées omises changent cette empreinte. Les quatre relevés ci-dessous conservent leurs douze entrées prévues.

| Moteur et scénario | Images | Images/s | Temps réel | Intervalle p95 / p99 | Boucle p95 / p99 | Entrée p95 / p99 |
|---|---:|---:|---:|---:|---:|---:|
| [Chromium · marche](mobile/chromium-walk.json) | 187 | 10,45 | 0,61× | 147,1 / 253,7 | 108,9 / 180,2 | 550,7 / 550,7 |
| [Chromium · GetUp](mobile/chromium-rise.json) | 231 | 15,28 | 0,94× | 99,8 / 146,5 | 72,3 / 116,2 | 282,8 / 282,8 |
| [WebKit · marche](mobile/webkit-walk.json) | 135 | 6,89 | 0,56× | 187,0 / 259,0 | 158,0 / 202,0 | 64,0 / 64,0 |
| [WebKit · GetUp](mobile/webkit-rise.json) | 183 | 9,15 | 0,71× | 147,0 / 210,0 | 49,0 / 118,0 | 68,0 / 68,0 |

L’atelier autonome arrive à la première scène en 5,28 s sous Chromium et 4,84 s sous WebKit 26.0. Chromium reçoit le seul HTML en mémoire et WebKit le lit sur disque. Le réseau est bloqué pour les ressources des deux parcours. Les deux marches valident l’arrêt après 8 800 intégrations et les deux relevages valident le maintien après 10 200 intégrations. Chaque export contient 12 entrées tactiles sans omission. Le [test des archives](../../../tests/p2-mobile.test.mjs) recalcule les percentiles et les cadences depuis les échantillons.

Les changements incluent la réutilisation des vues fixes de la mémoire WASM, une seule lecture des contacts pour les deux observateurs et une réduction réversible de la résolution et du détail des maillages sous charge. Sur écran étroit ou pointeur tactile principal, le calcul est borné par image et peut reprendre par tranches de 16 intégrations au plus entre deux rendus. La simulation peut donc prendre du retard tout en préservant les pas physiques et les observations. La [parité numérique](../../../tests/p2-mobile.test.mjs) est testée séparément.
