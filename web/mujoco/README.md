# Application interactive MuJoCo

[Démarrage et vérifications](../../docs/reproduction.md) · [État actuel](../../docs/status.md) · [Architecture](../../docs/mujoco/architecture.md)

Le paquet autonome combine les modules de commande et les entrées GetUp locales. La construction privilégie les liens physiques, puis emploie une copie exclusive sur les systèmes incompatibles. Les octets de chaque ressource sont comparés à la source. Une destination déjà présente et différente arrête la construction. Ne jamais modifier les entrées liées par l’intermédiaire du dossier généré.

## Équilibre et marche

Le panneau facultatif [Adaptabilité P2](../../docs/mujoco/atelier.md#adaptabilité-p2) permet de changer de corps, de rejouer une marche avec ou sans correction des bras et de comparer les réponses à une traction de la main. Il contient aussi les [parcours de mesure mobile](../../docs/evidence/p2/mobile.md).

Présence et l’atelier s’ouvrent avec le **Petit compagnon**. Dans l’atelier, le sélecteur **Corps en jeu libre** permet aussi de choisir **Référence CMU** sur sol plat en mode **Équilibre 360° · GetUp**. Avec le corps de référence, décocher **Coordination humaine expérimentale** entre deux efforts rétablit [`Balance`](balance.js). L’assistance du disque et le rattrapage adaptatif ont leurs [propres réglages](../../docs/mujoco/atelier.md#choisir-les-réglages-de-départ).

[`compact.js`](compact.js) prépare le MJCF avant compilation. Le tronc et les membres passent à 76,4 % de leur taille initiale. La géométrie des pieds conserve les deux axes de cheville et les capsules de contact. La densité des semelles maintient la part de masse de chaque pied. MuJoCo recalcule les inerties. Le corps mesure alors 1,221 m et pèse 40,844 kg. La consigne de hauteur du centre de masse au repos se situe autour de 0,646 m. Le contrôleur adapte aussi la cadence, l’écartement des pieds, la flexion au freinage et la portée des bras. GetUp conserve les poids du réseau local. Le contrôleur ramène les observations linéaires à l’échelle de l’entraînement et vérifie le relevage sur les deux appuis réels du petit corps.

Le [test physique du compagnon](../../tests/compact.test.mjs) fait partie de `npm run test:compact`. Il vérifie les dimensions compilées, la marche, le freinage, les deux mains, la flexion et la reprise d’appui après des chutes vers l’avant, l’arrière et le côté. Les essais P2 conservent les [sept corps publiés](morphology.js). Les comparaisons calibrées utilisent la référence, y compris si le journal de commandes provient du petit compagnon.

La [comparaison A/B](../../docs/mujoco/coordination.md) réintègre les commandes dans deux mondes. Le [profil moteur](cmu-profile.js) et la [banque de validation](reference-bank.js) sont indépendants. Sur le disque sans aide ou un [terrain modifié](../../docs/mujoco/atelier.md#changer-de-terrain), le profil ne guide pas le mouvement. Les [tests de coordination](../../docs/reproduction.md#vérifier-la-coordination) utilisent les fichiers générés dans `web/dist`.

Le [guide de l’atelier](../../docs/mujoco/atelier.md#rattrapage-dans-toutes-les-directions) explique la poussée maintenue et la traction à la souris. Le relevage automatique utilise la pose réelle au sol. Web Crypto vérifie les trois ressources GetUp, y compris dans le [fichier hors ligne](../../docs/reproduction.md#atelier-interactif). Si leur vérification échoue, l’équilibre reste disponible et l’interface signale l’absence de relevage.

Le disque bleu dirige la poussée par rapport à la caméra. [Marche et arrêt](../../docs/mujoco/atelier.md#marche-et-arrêt) impose une direction par rapport au mannequin. Dans les deux cas, le compteur ouvre le bilan des pas, des glissements et du retour au calme. Le calcul à 800 Hz reste indépendant de la cadence de relecture.

## Lâcher précoce R30

Sélectionner **R30 · Pas adaptatif** dans **Simulation** pour une prise libre avec ce contrôleur. Le [guide de l’atelier](../../docs/mujoco/atelier.md#comparer-deux-lâchers-précoces) décrit les scénarios à lâcher programmé. Le [Défi](../../docs/mujoco/jeu.md) conserve ses règles de réception avec R29.

Le [rapport R30](../../docs/mujoco/r30.md) distingue les essais au ressort et ceux à effort imposé.

## Option locale R29

À t = 0 en pause, **Automatique** et **Pas demandé** démarrent deux essais de 16 s à cible identique. Cliquer sur **Réinitialiser** pour revenir explicitement au départ entre deux essais. Le ressort intervient après dix secondes et lâche après 3,8 s. Le premier mode tient ici en station. Le second demande un déplacement du pied, sous les conditions physiques de décharge, de garde et de réception. La force délivrée dépend de la main. Le bouton de 25 cm conserve R26.

En manipulation libre, choisir R29 dans **Simulation**. Les [couches de diagnostic et la relecture](../../docs/mujoco/atelier.md) restent indépendantes de la prise. La marge affichée à 100 ms est une estimation de pression. Le message « Hors capacité estimée » ne certifie pas la chute. Consulter les [limites](../../docs/mujoco/r29.md) et les [commandes de reproduction](../../docs/reproduction.md).

## Option locale R28

Le mode **Décision d’appui · R28** charge `r28.js`. Il remplace la référence
de tâche de la commande de récupération. Le moteur, le modèle et la boucle
qui applique les couples restent communs à R26. Le solveur de
`r28-inverse.js` est une variante du banc uniquement. Le bouton calibré
reste associé à R26. Le [bilan](../../docs/experiments/r28-bilan.md)
décrit les gestes mesurés, les échecs et les limites de la comparaison.

## Option locale R26

Le mode Rattrapage intégré à main charge `recovery.js`. Il contrôle les moteurs
dans le chemin existant de Physics.step. Le fichier `engine.js` et les
modules GetUp conservent leurs empreintes. L'ancien `pull-step.js` demeure
hors du paquet. Le bouton de traction ne déplace que la cible du ressort.
Le bloc historique qui suit concerne les modes antérieurs. Voir le
[bilan et les limites](../../docs/experiments/reprise-bilan.md).

## Notices historiques des modes, octobre 2026

Les indications de construction, d’hébergement et d’accès aux preuves ci-dessous décrivent les expériences à leur date. Voir la [procédure actuelle](../../docs/reproduction.md) avant de les reproduire.

`npm ci` then `npm run build && npm start` opens a local preview at
http://127.0.0.1:5185. No SDK or Rust build is required for this path.
`npm test` runs the Chromium interaction checks (Playwright dev dependency;
set CHROMIUM_PATH if Chromium is not /usr/bin/chromium).

The pinned official `@mujoco/mujoco` 3.17.0 single-thread WASM and JavaScript
are served locally. There are no CDN calls, telemetry, recordings, remote APIs
or model downloads at runtime. The server binds only to loopback. Deployment
and external sharing are separate actions, not performed by these scripts.

The existing GetUp MJCF remains the source: 16 massive bodies, 21 hinge
actuators, 800 Hz timestep, unchanged geometry, collisions, limits, passive
parameters and actuator definitions. The build removes only visual includes
and named material attributes, because rendering reuses the existing compact
capsule renderer and app styles. MuJoCo's contact solver is not Rapier, and
old Rapier verdicts do not qualify this engine.

The default remains passive (`ctrl=0`). The optional Balance mode uses only
the 21 existing joint actuators: bounded posture PD, COM position/velocity
feedback on ankles and torso inclination feedback on hips. No root force,
gravity compensation, contact injection or state overwrite is used. Walking
and recovery from arbitrary falls are not implemented. The separate known-entry
GetUp scenario is described below. A measured fall (torso below 0.65 m or upright
cosine below 0.4 after 0.5 s) latches passive commands until reset/mode change.
The original reset starts above the floor and includes a short landing; no
initial-state correction was made to hide this transient. User drag applies a bounded spring/damper force
at the selected body point, including its moment around body COM; release,
blur, pointer cancellation, pause and reset clear the grab. Push is a finite
60 ms user force on the torso. Only explicit reset or the announced initial restoration for Essai GetUp changes
qpos directly; no state is restored during that scenario or its live continuation.
The app starts paused. Drag empty space to orbit; use wheel/buttons to zoom.

The main view uses the same 3D capsule positions and depth-sorted projection
as the previous compact renderer, now reading MuJoCo geometry transforms.
This is not a prerecorded animation. Body contacts and joint dynamics run in
WASM. The build includes the small app modules, the existing GetUp sequencer and
reader, CSS, model, pinned WASM, frozen student and two measured runtime inputs.
It does not include the teacher, videos, other checkpoints or experiment traces.

Legacy Impact, Playground, Recovery, terrains and controllers are preserved
in `rust/` and Git, outside this MVP's active path. Use `build:legacy`,
`start:legacy`, `test:legacy` with their original toolchain. Return reference:
`local/rapier-before-mujoco-ea21723`; unlaunched029 work retained in d82bf4d.
No historical proof, video, checkpoint or local toolchain was deleted.

Browser acceptance covers real contacts, physical drag/release, push, pause,
camera, focus-loss release and 25 consecutive resets. Local screenshots and
machine-readable results are under web/proofs (gitignored). MuJoCo tick counts
are reported separately; Rapier history remains 45,735 ticks.

## Double-support validation

Frozen push: 15 N for 0.150 s at torso COM, world +X, −X and +Y.
Each case starts from the same reset, stands for 10 s and settles for 5 s
after the push. Criteria after the first second: torso tilt <20 degrees,
feet-only support, both foot loads >1 N, horizontal foot displacement <30 mm,
continuous saturation <0.25 s, final COM speed <0.03 m/s.

All three passed with the final controller. Maximum tilt 9.55 degrees;
maximum horizontal foot displacement 0.614 mm; minimum individual foot load
158.4 N. Final speed below 0.052 mm/s. No saturation after the first second;
initial landing can reach the unchanged torque limits. Quiet posture retains
about 7.95 degrees torso inclination: this is limited balance, not perfectly
vertical tracking or a general recovery controller.

`node scripts/verify-mujoco-balance.mjs` performs the fixed numeric protocol;
it refuses to overwrite its final proof. `node scripts/verify-mujoco-balance-browser.mjs`
checks the actual interface in Chromium. `npm test` preserves passive MVP tests.
The existing screenshot-based test needed scrolling back to the canvas before
its final focus-loss grab; controls now make the sidebar taller.

No physical phone was tested. No walking, recovery or robustness beyond the
three frozen pushes is claimed. The passive rollback is
`local/mujoco-passive-mvp-494674c`.

Accounting: web/proofs/balance-ledger.json retains all measured runs. One
legacy passive-browser test failed before its final counter was persisted;
its integration count is unknown and explicitly recorded as such. The
confirmed cumulative MuJoCo count is therefore a lower bound, not an exact
total. Rapier remains frozen at 45,735 ticks.

## Packaged known-entry GetUp

The hosted app exposes Essai GetUp without a query string. It explicitly restores
one known initial state, runs 2 s passive fall, 8.5 s SLOW and 3.75 s observation,
then pauses with its report. Continuer SLOW uses that same live world and the
existing bounded continuation, including its announced 15 N +X test pulse.
There is no Balance handoff or new controller. The completed local browser
journey validated 14,200 steps with the pause/camera/resume interruption; see
[the recorded scope](local-getup/README.md#complete-live-browser-journey-24-october-2026).
Historical failed and incomplete trials remain separate. No phone validation
or general recovery guarantee follows from this one known-entry journey.

`npm run build` produces a self-contained `web/dist`. Its `getup-assets` inputs
are hard links to immutable tracked sources to avoid duplicating weights in the
workspace; the output can be packaged as ordinary file bytes. A stale, differing
linked asset causes a clear build error instead of overwriting its source.

`node scripts/verify-mujoco-package.mjs` checks hashes, paths, the unchanged
controller regions and existing student/PD fixtures without physical steps.
The packaging change also passed a Chromium load from dist alone: visible
button, all assets fetched, exact 233-value initial state on an unstepped clone,
and camera/pause state unchanged. No new dynamic test or clean install was run
for this packaging change. Deployment is a separate owner-private Sites action.

## Mobile layout acceptance (24 October 2026)

The same Pause and camera elements now share a compact sticky toolbar; GetUp
and Continue follow the scene, with the known-entry state replacement warning
always visible. Long explanations use native details/summary; the recorded
reports remain outside the collapsed section. Landscape uses two columns with
a viewport-height scene instead of a 500 px minimum. Touch targets are at least
44 × 44 CSS pixels. No application handlers, physics, model or policies changed.

`node scripts/verify-mujoco-mobile-layout.mjs <new-proof-directory>` checks
360×800, 390×844, 844×390 and 1366×900 in installed Chromium. It never clicks
Start, GetUp, Push or Reset: camera, details and scrolling leave time, qpos/qvel,
forces and counters unchanged at zero steps. The report is an explicitly
labelled DOM layout fixture, not a simulated or restored result. The test checks
control identities, bounds and the rendered mannequin; portrait and landscape
screenshots were inspected. This is touch emulation, not a real Android test.
The optional LH_PLAYWRIGHT_MODULE and CHROMIUM_PATH select existing tooling.
