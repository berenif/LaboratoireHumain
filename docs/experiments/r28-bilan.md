> **Archive locale du 13 décembre 2026.** Les liens hors dépôt visent le dossier de livraison R28 d’origine. Voir [sa localisation et les empreintes](../evidence/README.md) et la [procédure actuelle](../reproduction.md).

# R28 · Quand le pas aide-t-il à récupérer ?

13 décembre 2026 · Laboratoire Humain · MuJoCo 3.17.0 WASM à 800 Hz · branche locale `exp/r28-decision-appui`

**Sur une traction avant de 30 N renforcée à 40 N pendant le vol, la stratégie avec pas est la seule des trois à respecter les limites.** Le pied avance de 38,0 mm et le double appui reste calme pendant les 1,89 dernières secondes. Le transfert seul mène à la chute. La station seule finit debout, mais elle dépasse la durée de saturation autorisée et la limite de dérive d’un pied. Le résultat se répète avec l’autre main et quand on décale le renforcement de 40 ms.

**Aucun essai valide n’établit que le pas sauve une situation où les deux témoins tombent.** L’avantage mesuré porte sur la stratégie complète, préparation du corps comprise. La zone observée est étroite. Un lâcher précoce ou un très petit changement d’angle peut suffire à la quitter.

[Comparer les 283 trajectoires et les courbes](../../../Comparatif.html) · [Mesures complètes](../../../Mesures.csv) · [Captures du navigateur](../../../navigateur/Comparaison.html) · [Registre des expériences](r28-protocol.md)

## Essayer la branche locale

Sur Windows, ouvrir [Lancer-R28.cmd](../../../Lancer-R28.cmd) dans le dossier livré, avec Node installé. Le paquet est déjà construit. Le serveur local ouvre [le laboratoire](http://127.0.0.1:5185/). Fermer la fenêtre du serveur pour l’arrêter.

1. Le mannequin démarre en **Passif**, en pause. Le bouton **Essai de traction · 25 cm** exige la pause à t = 0 et rejoue la référence R26. Revenir au départ pour changer d’essai.
2. Choisir **Décision d’appui · R28**, activer **Diagnostic**, puis **Démarrer**. Attendre 10 s pour comparer aux mesures. Saisir une main, glisser vers la droite en environ 0,5 s et relâcher 3,8 s après la saisie. Dans la vue initiale R28, la droite de l’écran correspond à +X. Après rotation, le geste suit la caméra.
3. Essayer 5 cm, 25 cm et 33 cm de déplacement de la cible. Le ressort applique un effort qui dépend du mouvement réel de la main. Le profil de force de 40 N est réservé au banc et se reproduit par les commandes ci-dessous.

![R28 dans Chromium, main gauche tirée à 33 cm, pied gauche en vol et porteur droit chargé](../../../navigateur/B3/ample-traction.png)

*Capture du glisser à la souris. Le pied droit porte 399 N, le gauche 0 N. Le comparatif à force imposée ci-dessous est une expérience distincte.*

## Même force à chaque sous-pas

Après 10 s de station, on tire la main gauche vers +X. La force monte de 0 à 30 N en 0,5 s. Un supplément de 10 N apparaît de 1,80 à 2,05 s, se maintient jusqu’à 2,38 s et disparaît à 2,63 s. Chaque rampe suit le polynôme 10u³ − 15u⁴ + 6u⁵. Lâcher à 3,80 s, fin d’observation à 6 s. Le banc remplace le ressort par une seule force physique au point matériel de saisie. Les trois variantes utilisent la même commande posturale de base et le même départ. On restreint uniquement les actions disponibles.

| Essai H/P10 | Saturation continue maximale | Calme final | Issue mesurée | Verdict |
|---|---:|---:|---|---|
| [Station seule](../../../preuves/H/P10hold/result.json) | 378,75 ms | 1,768 s | Debout, autre pied à 27,53 mm de son origine au maximum | Rejeté |
| [Transfert seul](../../../preuves/H/P10transfer/result.json) | 1 398,75 ms | 0 s | Chute à 3,6425 s | Rejeté |
| [Décision R28](../../../preuves/H/P10auto/result.json) | **187,50 ms** | **1,894 s** | Pas gauche, retour sur les deux pieds | **Accepté** |

Les 4 800 vecteurs d’effort de chaque essai donnent le même SHA-256 `18d867cdfde316a7957b2e6a19c956e7e2ff33dce4db12701b813d0079711f8b`. L’impulsion vaut 112,28125 N·s sur X. Le bras de levier et la vitesse de la main varient. Le moment est calculé par produit vectoriel et le travail par intégration de F·v au point d’application. O désigne l’origine du monde. Le CSV donne aussi les trois composantes intégrées autour du centre de masse.

| Variante | Pic de norme du moment en O (N·m) | Intégrale de My en O (N·m·s) | Travail (J) |
|---|---:|---:|---:|
| Station | 49,94 | 138,27 | 1,538 |
| Transfert | 50,59 | 130,94 | 55,558 |
| Décision R28 | 49,41 | 138,38 | 2,105 |

Le travail du transfert inclut la poursuite de la traction pendant la chute. Son rejet pour saturation intervient à 2,1325 s, la coupure de commande à 3,28125 s et le premier contact hors pied à 3,6675 s. La station franchit la limite de saturation à 2,32125 s et continue de fonctionner. L’arrêt, le rejet et la chute ont des horloges distinctes.

### Ce que fait réellement le pas

- En 0,5 s après la réponse, le centre de masse se rapproche du porteur droit de **25,63 mm dans le monde et 25,74 mm par rapport au pied**. La charge passe de 200,04 à 252,59 N. Les baisses de vitesse mesurées valent 1,90 et 2,32 mm/s. Le freinage reste modeste.
- Décharge de 110 ms. Décollage à 1,6625 s, vol continu de 0,940 s, garde d’au moins 8 mm pendant 741,25 ms et avance de 37,96 mm. La réception sous charge est confirmée sur 50 ms.
- Inclinaison maximale du tronc de 10,26°, dérive du porteur de 4,76 mm, marge articulaire minimale de 1,73°, couple absolu maximal de 56,92 N·m sur l’ensemble des moteurs. Le rapport de frottement atteint 1 à l’arrondi près. Il ne reste donc aucune marge locale à certains instants. Aucun intervalle numérique rejeté sur les trois essais.

Le décollage **précède** le supplément d’effort de 137,5 ms. R28 engage déjà le pas sous 30 N. La manœuvre profite ensuite de cette préparation. Ni le déclenchement optimal ni l’effet isolé de l’avancée du pied ne sont établis. Les deux témoins franchissent la limite avant la réception. Le gain de la stratégie existe donc déjà pendant la préparation ou le vol.

### Où le résultat se répète et où il disparaît

| Comparaison | Résultat |
|---|---|
| V/R10, main droite | Même classement et mêmes durées de saturation que H/P10 |
| V/U10 et V/V10, supplément décalé de 40 ms, deux mains | Pas accepté à 187,50 ms de saturation, station rejetée à 397,50 ms, transfert en chute à 3,71125 s |
| H/P8, P10, P12 et P14, pics de 38, 40, 42 et 44 N | Pas accepté aux quatre valeurs testées. La répétition V/R8 a un défaut numérique sur le témoin transfert |
| H/P16 et P19, pics de 46 et 49 N | Échec de la stratégie avec pas |
| H/Q10, même pic de 40 N, supplément à 3 s | Les trois stratégies sont rejetées. Avec pas, 336,25 ms de saturation malgré le retour au calme |

Les douze parcours des quatre triplets à 40 N, H/P10 et ses trois confirmations, passent l’audit numérique. Ces répétitions déterministes bornent des cas particuliers. Elles ne donnent aucune probabilité de récupération.

## Avec le ressort de la souris

À géométrie de cible identique, la station, le transfert et la stratégie complète déplacent différemment la main. À 33 cm, les pics respectifs sont de 32,50, 33,06 et 38,83 N. Le tableau donne la saturation continue maximale de l’ensemble des moteurs. Les signes d’angle concernent la main gauche, inversés pour la droite. Mesures identiques en miroir à la précision affichée.

| Cible, angle, rampe, lâcher | Station (ms) | Transfert (ms) | R28 avec pas (ms) | Résultat R28 |
|---|---:|---:|---:|---|
| F/H · 33 cm, 0°, 0,50 s, 3,80 s | 273,75 | 301,25 | **220,00** | Accepté |
| G/I · 32,7 cm, 0°, 0,51 s, 3,76 s | 258,75 | 262,50 | **168,75** | Accepté |
| G/J · 33,1 cm, +1°, 0,49 s, 3,72 s | 253,75 | 273,75 | **198,75** | Accepté |
| G/K · 33,1 cm, −1°, 0,49 s, 3,72 s | 315,00 | 350,00 | 282,50 | Rejeté |

Les témoins de ces quatre gestes finissent calmes. À 33 cm le maintien dépasse déjà la limite à 0,62375 s. Le pas commence à 1,66625 s, dure 0,95125 s et avance de 37,69 mm projetés sur la traction initiale. La marge articulaire minimale vaut 1,62°. Le porteur dérive de 5,74 mm, le tronc atteint 10,50° et le calme final dure 1,8875 s. À 34 cm, F/Wauto est rejeté.

Un contrôle séparé rejoue les trois composantes mesurées au ressort sur E/H16. F/RLauto retrouve exactement l’état final de F/HLauto. La station dépasse la dérive du deuxième pied et le transfert tombe. La copie miroir F/RRtransfer comporte un intervalle numérique hors tolérance. Ce groupe ne sert donc pas de confirmation principale.

**Tractions faibles et obliques.** Sur les seize gestes réservés GL/GR, les seize décisions passent, huit en station et huit en transfert. On a testé 23 cm à ±9° en 0,65 s, 27 cm à ±18° en 0,4 s, et 18 ou 26 N à ±6° en 0,7 s, avec les deux mains. Le transfert seul passe les seize essais. La station seule échoue sur deux. Ce groupe justifie de pouvoir renoncer au pas, sans établir la supériorité du décideur sur un transfert systématique.

## Reproduction du diagnostic et changement de décision

La copie du projet du 12 décembre a été conservée. Le SHA de `main` lu sur GitHub correspond à `573a57c1ea5b75e58bc0afb7752f6f879ec23352`, identique aux références locales. L’accès Git direct a échoué à la résolution de nom. Le connecteur GitHub a permis de vérifier la tête distante. Aucun envoi, aucune écriture sur `main`, aucun redéploiement. Le site privé existant s’est chargé en Passif, en pause. Les manipulations comparées ont eu lieu sur le paquet local.

Les dépendances déjà installées correspondaient aux versions attendues. Avant modification, la construction et les tests portables ont réussi. Les 14 essais D et les 4 contre-essais C de R27 ont été réintégrés depuis zéro. Les 294 et 84 fichiers de traces et états comparés sont identiques aux originaux. Les huit nouvelles reprises ciblées de B retrouvent les empreintes finales R27. [Diagnostic reproduit](../../../preuves/lecture-neuve/Diagnostic.md) · [Contrôle des empreintes](../../../preuves/reproduction.json)

| Geste initial, main gauche | R26 ou témoin R27 | R28, série V |
|---|---|---|
| 5 cm puis 15 cm, deux essais | — | Station puis transfert acceptés |
| F04 / D01, 25 cm droit | Pas accepté, 40 ms de saturation | Transfert accepté, 0 ms |
| D02 et D03, 25 cm | Station et transfert acceptés sans lever le pied | Même geste que V/C |
| D05, 30 cm droit | Chute à 2,3575 s | Pas accepté, 122,5 ms |
| D07, 25 cm à +15° | Pas accepté | Station acceptée |
| D08, 25 cm à −15° | Chute à 4,28625 s | Transfert accepté |
| D09, 25 cm à +30° | Debout, marge −1,83°, saturation 296,25 ms | Station acceptée |
| D10, 25 cm à −30° | Chute à 3,1125 s | Transfert accepté |

D01 retrouve F04 avec 25,53 mm de transfert dans le monde et 25,69 mm dans le repère du pied en 0,5 s. La vitesse vers le porteur diminue de 112,81 à 110,98 mm/s. Décollage à 1,70625 s, vol de 0,94875 s, avance de 63,4 mm sur X. D01, D02 et D03 donnent respectivement 26,17, 22,07 et 22,14 N de pic et 2,18875, 2,20 et 2,20 s de calme. Seules les transitions ont été limitées dans les témoins. Le bouton et le verdict historiques conservent le contrôle de régression à 25 cm.

### Quelle limite intervient en premier ?

Sur D05, D08 et D10, la cheville droite atteint 20 N·m à 0,75125, 0,80375 et 0,9675 s. La pression demandée est encore dans les appuis, la réserve de frottement est positive et la plus petite marge articulaire vaut encore respectivement 3,61°, 3,32° et 2,33°. À +100 ms, il manque 3,03, 1,29 et 1,87 N·m et l’écart de centre de pression en X atteint 7,84, 3,53 et 5,13 mm. Une saturation brève reste compatible avec un pas réussi. Sur D05 le pic avant arrêt est de 26,90 N. Le maximum de 91,77 N survient ensuite.

D08 dépasse la durée admissible de saturation à 1,05375 s. La commande coupe à 3,785 s sur 25,005 mm de dérive depuis le déclenchement. À cet instant, tronc à 1,34°, pied à 48,13°, vitesse du centre de masse de 0,232 m/s et dernières normales droite/gauche de 345/38 N. La rotation compense une grande partie de la translation aux contacts chargés. Leur glissement net pondéré vaut 2,21 mm pour 20,83 mm de trajet cumulé. Les quatre variantes qui poursuivent la commande après ce motif tombent aussi. Les coupures ont donc été conservées.

[Chronologie, vitesses, moment cinétique, couples et contacts](r28-contraintes.md) · [Courbes D08](../../../preuves/contraintes/D08.svg)

## Architecture testée et correction retenue

1. **Tester la répartition des efforts.** Un [programme quadratique instantané](r28-inverse.md) remplace la résolution habituelle au banc. Il résout conjointement accélérations et réactions dans les pyramides de friction, avec couples bornés par élimination et barrières articulaires. Sur 24 847 résolutions, toutes convergent. Pourtant Q01 demande une normale gauche quasi nulle à 2,70 s et MuJoCo mesure 81,68 N. La saturation passe de 40 à 356,25 ms. Q20, Q25 et Q30 finissent en chute, Q20 avec défaut numérique. La compensation du bras change aussi de 60 à 100 %. Cette variante reste expérimentale et hors de l’application.
2. **Tester la cause par la posture.** La série C ne modifie que la référence sagittale en fonction du moment. Le besoin en couple diminue dans plusieurs cas, mais un pas peut épuiser la marge arrière au lâcher. Le contrôle final recule la référence du centre de masse jusqu’à 36 mm, progressivement, pour la part du bras de levier équivalent qui excède 45 mm. Il agit exclusivement par les 21 actionneurs.
3. **Choisir les appuis.** [Le décideur R28](../../web/mujoco/r28.js) utilise l’orientation moyenne des pieds, figée au début du transfert. Il estime ξ = c + v√(h/g) et le décalage β = (zₘ Fₕ − (pₘ − c) Fz)/(mg) dans le plan horizontal. La projection de ξ + β sur les contacts et la réserve de couple des chevilles servent à évaluer le maintien. Les deux porteurs sont comparés selon charge, distance latérale, moment de lacet et largeur accessible. L’engagement du pas exige un risque persistant pendant 50 ms au début du transfert. Direction et portée de la pose sont réévaluées en vol, avec une portée demandée de 38 à 72 mm et une durée d’avancée de 0,37 à 0,53 s. Les corrections s’atténuent à la pose. La durée totale du vol inclut aussi flexion et descente.
4. **Récupérer après la pose.** À 33 cm, D/Hstep dépasse la butée de cheville de 0,80° après lâcher. Une fois la réception confirmée, E/H16 réduit progressivement le recul de 16 % de l’écart longitudinal gagné. Les premières trajectoires sont identiques jusqu’à 2,66875 s. Au lâcher, l’abscisse de pression demandée passe de −77,57 à −45,25 mm et la marge minimale devient +1,62°. Cette correction est retenue dans le candidat gelé.

Le moteur, les 16 corps, les inerties, les contacts, les frottements, les limites et les anciens modes dont GetUp sont conservés. Une seule boucle produit les couples. La restauration du banc partage uniquement l’état de départ. Le navigateur part de zéro. Aucun positionnement forcé, changement direct de vitesse, soutien extérieur ou verrouillage de pied n’intervient pendant le mouvement.

**Portée du modèle.** Sur les 29 trajectoires B sans défaut numérique, avant le lâcher à horizon de 100 ms, l’erreur moyenne sur ξ vaut 2,61 mm avec moment, 27,29 sans moment et 5,14 à ξ constant. Dans les 200 premières ms après le lâcher, à horizon de 200 ms, elle monte à 14,36 mm contre 8,36 à ξ constant. [Analyse pendulaire](r28-dcm.md). Aucune simulation prédictive supplémentaire n’a été ajoutée.

## Ce qui échoue encore

- À 33 cm, lâcher à 1,60 ou 2,20 s mène à la chute à 2,7675 ou 3,30625 s. La pression demandée repart vers l’arrière, autour de −88 et −105 mm en X. Dans la série X, réduire le recul de 24 mm laisse le mannequin debout sur ces deux cas mais crée 758,75 et 305 ms de saturation et une chute à 40 N. Cette modification est écartée. Les lâchers à 1,45 et 2,35 s restent réservés.
- À 25 cm en traction latérale de 90°, le mannequin tient mais un pied dérive de 29,83 mm. Vers l’arrière il tombe. Le décideur compare les directions dans le plan, mais l’autorisation du pas reste orientée vers l’avant et les tâches héritées utilisent encore les axes du monde. Plusieurs durées sont fixées. Les pas croisés et les enchaînements ne sont pas validés.
- À 180 cm, contact hors pied à 0,625 s et chute observée à 0,6875 s. L’audit d’un intervalle est hors tolérance avec un rapport de 1,1487. Le résultat V/I est numériquement indéterminé. L’échec distinct de R26 F06 reste inchangé à 1,1253 sur un intervalle sur 12 800. Aucune tolérance augmentée.
- Le pas reste lent. Aucune comparaison avec des mouvements humains et aucune conclusion sur le naturel. La prochaine expérience discriminante serait de comparer deux préparations identiques jusqu’au décollage, avec pose sur place ou avancée, puis de tester la capacité à freiner au lâcher sans saturer la cheville.

## Comment les résultats sont qualifiés

Le [lecteur physique](../../scripts/r28-verdict.mjs) travaille sur les états, efforts et contacts à 800 Hz. L’amplitude de cible et les phases ne choisissent ni le geste ni son verdict. Le départ de la fenêtre est la première force horizontale supérieure à 8 N avec, dans le sens de la perturbation, vitesse supérieure à 20 mm/s ou écart de ξ supérieur à 8 mm. L’avance est projetée sur la direction de force à cet instant.

- Pour le transfert, progression d’au moins 5 mm en 0,5 s dans les deux repères, charge porteuse en hausse sur des fenêtres de 40 échantillons, contrôle du tronc et de la vitesse angulaire. En plus des conditions terminales R26, une baisse monotone d’au moins 1 mm/s sur 10 ms ou une inversion de sens doit être visible dans chaque courbe de vitesse.
- Pour le pas, décharge sous 15 N pendant au moins 75 ms avec porteur au-dessus de 100 N, garde de 8 mm sous 1 N pendant au moins 50 ms, avance d’au moins 30 mm dans un vol continu, réception au-dessus de 30 N pendant au moins 50 ms, puis retour des deux charges. Les fenêtres temporelles maximales restent contrôlées.
- Tronc strictement sous 20°, dérive du porteur sous 25 mm mesurée depuis la saisie, pas de perte de charge de 25 ms ni de saturation continue de 250 ms, contrôles des moteurs, butées, contacts, frottement et audit numérique. Sans pas, le lecteur est conservateur et exige la dérive sous 25 mm pour les deux pieds. Même sans ce second contrôle, la station à 40 N échoue par saturation. Le calme final doit durer au moins une seconde après lâcher.
- Le banc indique initialement le porteur choisi, avec le pied opposé à la main en station. Une [contre-lecture à l’aveugle](../../../preuves/aveugle.json) détermine ce côté par la seule charge moyenne des 50 dernières ms de la fenêtre et retrouve le lâcher après le dernier effort non nul. Sur 283 essais, 27 choix de côté changent, **aucun verdict et aucune classification de geste ne changent**. C’est une analyse de sensibilité a posteriori.
- Une trajectoire cohérente peut être rejetée physiquement ou numériquement. Le franchissement d’une limite ne commande aucune intervention du lecteur. Un incident détecté par le contrôleur peut provoquer un retour anticipé ou une coupure. La chute est relevée séparément sur la hauteur ou l’orientation du tronc, puis confrontée aux contacts hors pied. Un mouvement de pied après la chute ne démontre aucun pas de récupération.

### Contrôles dans Chromium

Le site privé existant a été inspecté au chargement. Les mesures instrumentées sont locales dans Chromium 143.0.7499.4 en 1 440 × 960. Les glissers sont de vrais événements souris envoyés par Playwright, avec une rampe discrète en trente mouvements. Aucune pose du mannequin n’est injectée. La saisie, le lâcher, les deux mains, la pause et la reprise ont été contrôlés.

L’ancienne conversion de la vue initiale changeait de 9,05° au premier pixel de rotation, soit 39,34 mm transversaux sur 25 cm. R28 aligne la caméra initiale sur le repère du geste. Le même pivot change la direction de 0,458°, soit 2 mm. Les mains sont séparées à l’écran, y compris dans une fenêtre réduite à 390 × 844. Ce dernier contrôle ne qualifie pas le toucher physique.

Sur B3, dix ressources HTTP 200, WASM au type attendu, aucune erreur de page, console ou requête. Le bouton R26 reproduit les 55 valeurs finales de position et vitesse de F04 bit à bit. Les quatre glissers R28 donnent 59,99 à 60,00 images/s, 799,77 à 799,98 Hz muraux et 2,86 à 3,50 ms de physique par image. À 5 cm, maintien. À 25 cm, transfert symétrique sans décollage. À 33 cm, 57 images consécutives de vol et 37,92 mm d’avance en X puis environ 200 N sur chaque pied. Les images servent à observer le mouvement. Les durées et limites sont vérifiées sur les trajectoires à 800 Hz.

[Protocole et temps par essai](../../../navigateur/PROTOCOLE.md) · [Mesures brutes B3](../../../navigateur/B3/browser.json)

## Traçabilité et coûts

Les plans JSON dans `docs/experiments/r28-*.json` conservent hypothèse, critères, gestes réservés, budget et ordre des cas. Le banc enregistre le plan et les empreintes des sources avant les essais. D et E sont des prototypes. Le décideur est gelé pour F, GL, GR, H et V. X est une exploration ultérieure limitée au banc. Les 283 parcours comprennent des témoins, répétitions et essais conçus pour échouer. Un taux global confondrait leurs objectifs.

| Série | Objet | Parcours | Intégrations réelles / plafond | Acceptés | Intervalles numériques rejetés |
|---|---|---:|---:|---:|---:|
| B | Contraintes, témoins, dynamique inverse | 31 | 148 800 / 172 800 | 13 | 3 |
| C | Recul et efforts imposés | 21 | 100 800 / 100 800 | 10 | 1 |
| D | Choix du porteur et du geste | 34 | 163 200 / 163 200 | 15 | 2 |
| E | Marge après réception | 12 | 57 600 / 57 600 | 12 | 0 |
| F | Candidat gelé, ressort et historique rejoué | 36 | 172 800 / 172 800 | 5 | 2 |
| GL et GR | Gestes réservés, miroir | 66 | 316 800 / 316 800 | 50 | 0 |
| H | Recherche à force identique | 27 | 129 600 / 129 600 | 4 | 0 |
| V | Confirmations et limites | 40 | 192 000 / 192 000 | 17 | 2 |
| X | Sensibilité au recul avant lâcher | 16 | 76 800 / 76 800 | 5 | 0 |

Les 283 suffixes utilisent un préfixe F04 vérifié de 8 000 sous-pas. La [contre-lecture](../../../preuves/relecture/) confirme les 283 journaux et 1 981 checkpoints. Les dix intervalles hors tolérance concernent neuf essais, B/Q08 deux fois, B/T10, C/Q20, D/Gtransfer, D/Jauto, F/RRtransfer, F/Ptransfer, V/R8transfer et V/I. Ils restent visibles. Quatre nouveaux départs de zéro sur le paquet, F/HLauto, F/HRauto, GL/ILauto et GR/IRauto, reproduisent positions, vitesses, couples, charges et états natifs. [Contrôle des départs](../../../preuves/reset/registre.json)

**1 730 343 intégrations MuJoCo réelles, zéro sous-pas MuJoCo prédictif**. Le total inclut 230 400 pour la reprise R27, 1 358 400 pour les suffixes, 51 200 pour les quatre répétitions et 90 343 pour le navigateur. Les 357 579 fenêtres pendulaires sont des calculs algébriques sur les traces. Les preuves historiques réutilisées ne sont pas recomptées. [Compteurs](../../../preuves/compteurs.json)

Les tests portables passent avant et après modification, 16 tests et 18 contrôles algébriques. Les 13 nouveaux tests R28 passent. La relecture R26 conserve 7/8 avec reprise exacte et concordance navigateur. Les trois archives exigées par la vérification historique stricte manquent toujours. [Journal strict](../../../preuves/strict.log) · [Relecture R26](../../../preuves/acceptance-apres.log). Les contrôles effectués ne constituent pas une requalification intégrale de GetUp ou des travaux historiques.

## Reproduire depuis le dépôt

Conserver `preuves` et `navigateur` à côté du dépôt, comme dans cette livraison. Les commandes partent de la racine de `LaboratoireHumain`. Node 26.15.0 a servi aux mesures. Le projet requiert Node 22.13 ou supérieur. Sur une copie fraîche, installer les dépendances avant les tests. Les commandes de calcul réclament un dossier de sortie neuf afin de préserver les traces antérieures.

~~~sh
npm ci
npm run test:portable
node --test tests/r28-*.test.mjs
npm start
~~~

Arrêter le serveur avec Ctrl+C ou ouvrir une autre console pour les vérifications. La première et la deuxième commande ci-dessous signalent les deux défauts historiques connus. Les relectures ne lancent aucune intégration. Elles réécrivent uniquement leurs rapports dérivés.

~~~sh
node scripts/reprise-acceptance.mjs ../preuves/R26
node scripts/verify-pull-horizon-contract.mjs
node scripts/r28-review.mjs ../preuves B C D E F GL GR H V X
node scripts/r28-blind.mjs ../preuves ../preuves/aveugle-neuf.json
node scripts/r28-constraints.mjs ../preuves/B ../preuves/contraintes-neuves
node scripts/r28-constraints.mjs ../preuves/H ../preuves/contraintes-neuves/palier P10hold P10transfer P10auto
node scripts/r28-constraints.mjs ../preuves/V ../preuves/contraintes-neuves/lacher J K
node scripts/r28-dcm.mjs ../preuves/B ../preuves/dcm-neuve
node scripts/r28-report.mjs
~~~

Pour reprendre le diagnostic R27, les trois sondes originales sont incluses. Elles utilisent le moteur et la commande R26 préservés. Le registre conserve aussi le SHA de la branche exécutée.

~~~sh
node ../preuves/R27/sondes.mjs ../D-neuf
node ../preuves/R27/abandon.mjs ../C-neuf
node ../preuves/R27/lecture.mjs ../D-neuf ../C-neuf ../lecture-neuve
~~~

Pour refaire la comparaison à force imposée et ses confirmations, choisir H puis V. Pour les gestes au ressort, F a besoin de l’historique voisin `../preuves/E/H16`. GL et GR sont les séries réservées. Les registres et les traces neuves restent séparés de la livraison d’origine. La dernière commande refait quatre départs de zéro et les compare aux traces de référence.

~~~sh
node scripts/r28-lab.mjs ../preuves/H-neuf docs/experiments/r28-H.json
node scripts/r28-lab.mjs ../preuves/V-neuf docs/experiments/r28-V.json
node scripts/r28-lab.mjs ../preuves/F-neuf docs/experiments/r28-F.json
node scripts/r28-lab.mjs ../preuves/GL-neuf docs/experiments/r28-GL.json
node scripts/r28-lab.mjs ../preuves/GR-neuf docs/experiments/r28-GR.json
node scripts/r28-review.mjs ../preuves H-neuf V-neuf F-neuf GL-neuf GR-neuf
node scripts/r28-reset.mjs ../preuves/reset-neuf
~~~

Pour reconstruire un préfixe et exécuter H sans fichiers de preuve préexistants, utiliser les deux commandes suivantes. Le préfixe est pris au checkpoint 8 000 de F04.

~~~sh
node scripts/reprise-run.mjs ../prefix-neuf recovery .25 L 10 6
node scripts/r28-lab.mjs ../H-independant docs/experiments/r28-H.json ../prefix-neuf
~~~

Pour les versions antérieures du décideur, les sources sont sauvegardées dans chaque dossier de campagne. Les jalons Git sont `1348b40` pour B, `2c01636` pour C, `0805a9e` pour D, `c59aadf` pour E et `cb2dc0a` pour le candidat gelé. Extraire le jalon voulu dans un dossier distinct, installer et construire le paquet, puis employer le manifeste de cette version. X s’exécute sur la version finale du banc.

Pour la manipulation au pointeur, utiliser le Chromium installé pour Playwright ou définir `CHROMIUM_PATH` vers l’exécutable local. Le script démarre son propre serveur sur un port libre.

~~~sh
node scripts/r28-browser.mjs ../navigateur/B3-neuf r28 --with-trial
~~~

La branche et son historique local sont dans [le dépôt](../../). Le [bundle Git différentiel](../../../LaboratoireHumain-R28.bundle) permet aussi d’importer la branche dans une copie qui possède déjà le commit R26. Les preuves volumineuses et les captures restent en dehors de Git. Les liens de cette note vers les preuves supposent l’arborescence de la livraison.
