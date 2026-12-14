# Duel d’équilibre

[Jouer au duel](https://berenif.github.io/LaboratoireHumain/#duel) · [Expérience R30](r30.md) · [Atelier](atelier.md) · [Défi après réception](jeu.md)

Pour regarder une manche complète, ouvrir [le cas A31](https://berenif.github.io/LaboratoireHumain/#duel/r30/G/33/3360). Choisir **Revoir ×0,5** ou revenir **Au lâcher**. Le ressort se coupe exactement après 2,20 s de traction.

## Une première manche

1. Dans l’atelier, ouvrir **Duel** ou appuyer sur **J**. Choisir la main tirée et la course de la cible. Pour commencer, essayer 33 cm.
2. Lancer le duel. Les deux mannequins partent de la pose du modèle, au-dessus du sol. Après 2 s de simulation, un ressort tire chaque main vers l’avant. L’anneau au bout de la ligne montre la cible. Orange suit le pas demandé de R29, bleu le pas adaptatif de R30.
3. Quand le pied bleu décolle, le temps passe au quart de la vitesse. Regarder la règle. Au centre de la zone verte, toucher **Lâcher** ou appuyer sur **D**. Le geste coupe les deux ressorts avant l’intégration suivante.
4. Attendre les trois secondes d’observation. La précision ne rapporte des points que si R30 retrouve l’équilibre. La chute du mannequin orange ne change jamais le score.
5. Choisir **Au lâcher** pour retrouver la dernière image en traction. Avec **Mesures**, agrandir la seconde qui précède et celle qui suit le lâcher. Essayer **Avance en vol** puis **Tester le maintien**.

Le [défi du trophée](jeu.md) demande de lâcher après la réception. Le duel se joue pendant le vol. Les deux modes gardent des records distincts.

## Cible de la main et mouvement du pied

| Course de la cible | Montée | Avance à viser | Zone acceptée |
|---:|---:|---:|---:|
| 15 cm | 1,4 s | 16 mm | 10 à 22 mm |
| 27 cm | 1 s | 23 mm | 18 à 28 mm |
| 33 cm | 0,5 s | 30 mm | 26 à 34 mm |

La course en centimètres correspond au déplacement horizontal de la cible du ressort. Chaque cible part de la main de son mannequin. La distance parcourue par la main et la force appliquée peuvent différer. Les valeurs en newtons sous la scène indiquent la traction et les réactions normales des pieds gauche et droit. Au bilan, la traction affichée reprend la dernière valeur avant coupure. Les charges des pieds restent celles de l’image présentée.

L’avance en millimètres est la différence de position selon +X de l’origine du corps du pied, depuis le début de la première séparation confirmée. Pour la confirmer, il faut 40 intervalles consécutifs de 1,25 ms avec une garde strictement positive, une charge inférieure à 1 N sur ce pied et au moins 30 N sur l’autre. La garde et la position sont prises au début de l’intervalle et la réaction pendant ce même intervalle. Le vol se termine dès que la garde devient nulle ou négative, ou que la charge atteint 1 N. Une nouvelle séparation ne rouvre pas la fenêtre de visée.

## Points et équilibre

- Un lâcher avant le vol confirmé, après le retour, hors de la zone ou automatique donne zéro. Sans intervention, les ressorts se coupent après 4,5 s de traction. La zone est inclusive. Les calculs utilisent la mesure complète avant arrondi à l’écran.
- R30 doit finir sans chute, sans appui autre que les pieds et sans interruption de commande depuis la prise. Sur chacun des 800 derniers intervalles, les deux charges doivent dépasser 30 N, le tronc rester sous 0,2 rad et la vitesse du centre de masse sous 0,03 m/s. Le tableau affiche la durée continue de calme jusqu’à la fin des trois secondes.
- Si toutes les conditions sont remplies, retirer de 100 l’entier le plus proche de 50 fois l’écart absolu divisé par la demi-largeur de la zone. La cible exacte rapporte 100 points, une limite 50. À 33 cm, un lâcher à 28 mm vaut 75 points si la récupération est validée.
- La touche **P**, la perte de focus ou l’ouverture de l’aide pendant la manche la suspendent. Reprendre en entraînement conserve les points et exclut le record. Le ralenti automatique fait partie de la règle. Les records sont conservés en mémoire par main et par distance jusqu’au rechargement de la page.

Les deux mondes avancent sur le même compteur entier. Sur une machine lente, le temps de simulation peut prendre plus de temps réel. Aucun intervalle n’est sauté pour accélérer une manche. Glisser sur un mannequin tourne les deux caméras. La touche **0** les recentre. Le son est facultatif. **Atelier** ou **Échap** ferme le duel et laisse le travail initial en pause.

## Relire et comparer

La barre de relecture utilise les poses conservées à 100 Hz, plus les poses exactes au lâcher et à la fin. La relecture à demi-vitesse commence une seconde avant le lâcher. **Mesures** lit les intervalles à 800 Hz à partir de la prise, avec les temps indiqués depuis la prise. Le trait vert repère le dernier intervalle en traction. La commande **Voir en 3D** revient à l’image disponible à cet instant ou immédiatement avant. L’interface indique le décalage. Les segments de courbe manquants de l’avance correspondent aux périodes hors du premier vol.

**Tester le maintien** lance deux nouvelles simulations depuis le début du modèle. Chaque témoin utilise la commande de maintien de R29 et reçoit, intervalle par intervalle, les trois composantes de force enregistrées du côté correspondant. La position du point matériel de la main évolue librement. Il n’y a plus de ressort en rétroaction. Le calcul vérifie chaque force appliquée et celle communiquée au contrôleur. Un maintien peut échouer ou laisser un pied se soulever. La colonne « Pied séparé » cumule ici toute séparation positive sous 1 N, même sur un seul intervalle. Les témoins ne modifient ni la manche ni son score.

## Retrouver la même manche

Après la manche, ouvrir **Mesures** et utiliser **Copier le lien** (icône de chaîne sur téléphone). Si le navigateur refuse la copie, il suffit de copier l’adresse sélectionnée. Le lien reprend l’adresse du laboratoire sans les paramètres de recherche. Pour le partager avec une autre personne, utiliser la version publique. Une adresse locale en `127.0.0.1` désigne la machine qui ouvre le lien.

Dans `#duel/r30/G/33/3360`, G désigne la main gauche, 33 la course de la cible en centimètres et 3 360 le nombre d’intervalles écoulés depuis le départ du modèle. Après les 1 600 intervalles de préparation, il reste 1 760 intervalles de traction, soit 2,20 s. Les liens acceptent G ou D, 15, 27 ou 33 cm et une coupure entre 1 601 et 5 200 inclus. La dernière valeur correspond au lâcher automatique.

Le navigateur refait les deux simulations et affiche le bilan. Les forces, les poses, la pause éventuelle et le score de la partie d’origine ne figurent pas dans le lien. Le calcul du maintien reste facultatif. Une relecture ne change aucun record. **Réglages** et **Rejouer** reviennent à une partie ordinaire. Le lien dépend de la version des calculs disponible à l’ouverture. Pour archiver les mesures exactes, conserver aussi le CSV et la révision du code.

## Exporter

Le bouton de téléchargement de la manche fournit un CSV UTF‑8 à séparateur point-virgule et décimale française. L’export du maintien ajoute les deux témoins. Changer les réglages, rejouer ou quitter remplace les données de la manche. Exporter d’abord si elles doivent être conservées.

| Champs | Signification |
|---|---|
| `intervalle`, `debut_s`, `fin_s` | Index depuis 0 et bornes temporelles depuis le départ du modèle. La prise commence à l’index 1 600. |
| `main`, `cible_cm`, `objectif_mm`, `tolerance_mm` | Côté de la main, course de la cible de la manche et visée du pied. |
| `dernier_intervalle_tire`, `auto` | Marqueur unique de fin de traction et indication d’un lâcher automatique. |
| Préfixes `R29_`, `R30_` | Relevés originaux. Les préfixes `maintien_effort_R29_` et `maintien_effort_R30_` identifient les témoins. |
| `traction_N`, `traction_x_N`, `traction_y_N`, `traction_z_N` | Norme et composantes de la force de la main dans le repère du monde. |
| `gauche_N`, `droite_N`, `garde_G_m`, `garde_D_m` | Réactions normales résolues et gardes de départ. |
| `pied_en_vol`, `avance_mm` | 10 pour le pied gauche, 7 pour le droit et 0 hors vol confirmé. L’avance reste vide avant confirmation puis conserve sa dernière valeur à la pose. |
| `inclinaison_rad`, `vitesse_m_s` | Angle du tronc et norme de la vitesse du centre de masse en fin d’intervalle. |
| `chute`, `autre_appui`, `arret_controleur` | Indicateurs persistants dès la première occurrence depuis la prise. |
| `calme_intervalles` | Nombre d’intervalles consécutifs calmes après le lâcher. |

Ces mesures de jeu décrivent un mannequin mécanique. Pour les contrôles numériques de laboratoire et leurs exclusions, consulter le [rapport R30](r30.md) et les [commandes de reproduction](../reproduction.md).
