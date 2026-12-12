# P0 · Qualification locale de la vitesse intégrée

Le nouvel audit hors ligne est dans [reprise-numeric.mjs](../../scripts/reprise-numeric.mjs).
Il borne, après chaque appel, l’erreur des 27 vitesses effectivement renvoyées
par MuJoCo vis-à-vis du système Euler exact construit sur les entrées binaires
de cet appel. Il est indépendant du solveur LDLᵀ du moteur et de la
reconstruction QR historique. Aucun seuil n’est ajusté aux écarts mesurés.
Les 90 sous-pas historiques restent non qualifiés faute des données nécessaires.

## Quelle équation et à quel instant

Dans [MuJoCo 3.17.0, mj_step et mj_EulerSkip](https://github.com/google-deepmind/mujoco/blob/3.17.0/src/engine/engine_forward.c#L1370-L1445),
le champ `qacc` contient l’accélération de dynamique directe. L’intégrateur du
modèle amorti utilise une accélération auxiliaire. Pour le XML livré, posons
`D = diag(dof_damping)`, `h = 0,00125 s`, `s = qfrc_smooth`,
`c = qfrc_constraint`, `H = M + h D`.

- Au début de l’intervalle, `M qacc ≈ s + c` et `c ≈ Jᵀ λ`. La seconde
  vérification exploite l’ensemble des lignes denses `efc_J` et `efc_force`,
  y compris les limites articulaires. L’amortissement à la vitesse courante
  figure déjà dans les forces passives de `s`.
- Pour l’incrément de vitesse, l’équation est `H Δv = h (s+c)`. Le terme
  diagonal tient compte du changement de vitesse. Aucun second terme
  `−D v` n’est ajouté aux forces.
- Conserver `time`, `qpos` et `qvel` par **copie** avant le pas. Appeler
  `auditEuler(physics, before)` dès le retour de `physics.step()`, avant
  tout recalcul cinématique ou dynamique. À ce moment, `mj_fullM`, les
  réactions, les forces et `qacc` concernent le début de l’intervalle.
  Les positions généralisées, les vitesses et l’horloge concernent la fin.
  La pose du torse dans `xpos` et `xmat` doit encore correspondre à la pose
  initiale de la base libre. Une actualisation de la géométrie vient ensuite.
- Les trois translations et les 21 angles doivent être égaux au résultat
  binaire de `q₀ + h v₁`, avec le décalage d’indice après le quaternion.
  Le [calcul de position du moteur](https://github.com/google-deepmind/mujoco/blob/3.17.0/src/engine/engine_support.c#L661-L690)
  traite la rotation séparément. L’audit reconstruit `q₀ ⊗ exp(h ω_local/2)`
  avec multiplication à droite, compare les quatre composantes, vérifie les
  normes unitaires et la rotation locale vers le monde. Ces contrôles
  trigonométriques sont des tests de cohérence à `128 ε`. L’horloge doit
  coïncider exactement avec l’addition binaire attendue.

## Borne indépendante a posteriori

Le résidu exact de la **sortie native** est `r = H (v₁ − v₀) − h (s+c)`.
Il s’agit d’un bilan de quantité de mouvement généralisée, sans appel au
solveur natif pour la vérification. Pour `v★ = v₀ + H⁻¹ h (s+c)`, l’erreur
`e = v₁ − v★` satisfait `H e = r`. Le script procède comme suit.

1. Construire un inverse approché `B` par Cholesky dense en JavaScript. Sa
   précision est libre. Une matrice non symétrique, une factorisation
   invalide, des valeurs hors domaine ou un modèle incompatible font échouer
   l’audit.
2. Encadrer chaque composante de `r` par un centre et un rayon. Les sommes
   utilisent les transformations sans erreur TwoProduct et TwoSum
   [détaillées par Ogita, Rump et Oishi](https://doi.org/10.1137/030601818).
   Les produits par les vitesses initiales et finales sont accumulés
   séparément et la partie basse de `h D` est conservée.
3. Majorer `ρ = ‖I − B H‖∞` et chaque composante de `|B r|` en incluant
   les erreurs de l’observateur. Si `ρ ≥ 1`, aucune conclusion positive.
   Sinon, par série de Neumann,
   `κ∞(H) ≤ ‖H‖∞ ‖B‖∞ / (1 − ρ)` et `‖e‖∞ ≤ E = ‖B r‖∞ / (1 − ρ)`.
   L’identité `e = B r + (I − B H) e` donne ensuite
   `|eᵢ| ≤ |(B r)ᵢ| + ρ E`. Cette forme préserve les compensations entre
   degrés de liberté.
4. Chaque borne doit rester au plus égale à
   `128 ε max(1, |v₁ᵢ|)`, où `ε = Number.EPSILON`. On utilise ici une
   échelle au plus égale à l’ancienne échelle max incluant la vitesse
   reconstruite. `velocityRatio` est le maximum des rapports. Une valeur
   supérieure à 1 suffit à refuser la qualification et ne démontre pas à
   elle seule une anomalie du moteur.

### Marge des calculs de vérification

Arithmétique JavaScript binary64, arrondi au plus proche, sous-normaux
progressifs, produits et additions séparés. En posant `u = ε / 2`,
le majorant relatif usuel pour une chaîne de k opérations élémentaires
est `γₖ = k u / (1 − k u)` appliqué à la somme des magnitudes.

- Les entrées et les coefficients de `B` sont limités à `10⁴⁰` en valeur
  absolue. Un facteur de magnitude inférieure à `10⁻¹²⁰` est ignoré dans
  les produits compensés. Chaque produit omis contribue au plus `10⁻⁸⁰`.
  Les autres produits se situent dans le domaine normal du dédoublement
  de Dekker. La marge additive `10⁻⁷⁴` couvre les omissions sur au plus
  129 termes, les sous-normaux et le cas d’un `h D` minuscule.
- Le cumul de la partie basse contient au plus 258 additions. Si `T`
  est la somme calculée des magnitudes des corrections et `y` le centre
  final du produit scalaire, `512 ε (T + |y|) + 10⁻⁷⁴` domine
  `γ₂₅₈ T / (1 − γ₂₅₈)`, l’arrondi de la dernière addition et celui
  du rayon. Le même procédé couvre les résidus de masse et de contrainte.
- Pour `I − B H`, 27 termes par entrée, une diagonale obtenue en deux
  opérations de même signe et 27 entrées par somme de ligne donnent
  moins de 64 arrondis en chaîne par terme. Le supplément
  `128 ε (1 + ‖B‖∞ ‖H‖∞)` domine `γ₆₄` fois cette échelle. Pour chaque
  produit `B r`, l’incertitude `|B| rayon` s’ajoute à `128 ε` fois
  la somme des produits absolus. Les majorants non négatifs sont gonflés
  par `1 + 512 ε` avec la même marge additive pour couvrir le calcul des
  normes, des produits, des divisions et les arrondis des bornes elles-mêmes.
  Ces suppléments augmentent **l’erreur à comparer** au seuil fixe.
- Les contrôles auxiliaires de masse et de contrainte utilisent des résidus
  normalisés par `max(1, ‖M‖∞ ‖qacc‖∞ + ‖s‖∞ + ‖c‖∞)` et
  `max(1, ‖|Jᵀ| |λ|‖∞ + ‖c‖∞)`. Le même facteur de sécurité couvre
  les normes de 128 lignes au plus. Les deux rapports doivent être
  inférieurs ou égaux à `128 ε`. Les valeurs absolues restent disponibles.

## Vérifications et limites

`node --test tests/reprise-numeric.test.mjs` réalise quatre groupes de tests
sans intégration, dont une référence rationnelle exacte par entiers longs,
27 perturbations de vitesse indépendantes, une masse couplée, des erreurs
de force, de repère et d’horloge et une matrice singulière.

Le contrôle de développement P0 numérique était plafonné à 2 000 intégrations,
zéro prédiction et 180 s CPU. Il a utilisé 1 840 intégrations MuJoCo WASM
3.17.0 avec Node 24.22.3, sans prédiction ni optimisation. Deux inspections
de 500 et 200 pas ont vérifié l’accès à la matrice et aux contraintes.
Deux essais neufs de 500 et 640 pas en mode Équilibre ont ensuite passé
les 1 140 audits. Le second saisit le centre de la main 16 à l’indice 320,
avance la cible de 1 mm sur X à chaque indice de 320 à 519 et relâche à 580.
Les maxima des deux essais sont `E ≤ 8,045 × 10⁻¹⁵`, rapport `≤ 0,231`,
`ρ ≤ 2,103 × 10⁻¹⁰`, `κ∞(H) ≤ 7 388`, résidu de masse
`≤ 4,635 × 10⁻¹¹` et résidu de contrainte `≤ 1,478 × 10⁻¹²`.
Ces essais d’instrumentation ne constituent pas une qualification du pas.

La borne concerne la résolution locale du système linéaire et l’addition
de vitesse sur les **données binaires fournies**. Elle ne couvre ni l’écart
entre modèle humain et réalité, ni l’erreur de discrétisation sur un horizon,
ni l’optimalité du solveur de contact. Les vérifications supplémentaires
détectent une partie des incohérences d’entrée. L’audit reste séparé du
contrôle interactif et ne modifie aucun état du mannequin.
