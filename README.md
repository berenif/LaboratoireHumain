# Laboratoire Humain

## Rattrapage sous traction · branche expérimentale R26

Avec Node 22.13+ et npm, exécuter `npm ci`, `npm run test:portable` puis
`npm start`. Ouvrir [le laboratoire local](http://127.0.0.1:5185/).
Au départ en pause, **Essai de traction · 25 cm** lance la manipulation
calibrée. Pour une saisie libre, sélectionner **Rattrapage · expérimental**,
cocher **Diagnostic** et démarrer. Les modes Passif, Équilibre et GetUp
restent distincts. La traction excessive provoque une chute dont un
sous-pas d'impact reste hors tolérance.

Consulter le [bilan R26](docs/experiments/reprise-bilan.md) pour les résultats,
limites et commandes de reproduction. Les notes historiques ci-dessous
décrivent le périmètre antérieur à cet ajout.

## Active MVP: MuJoCo/WASM

The default app now uses the official, pinned MuJoCo 3.17.0 WASM distribution.
The existing GetUp mannequin and compact capsule rendering are retained.
The app provides real contacts, passive and double-support balance modes,
grab/pull/release, push, pause, reset and camera controls. The experimental
**Essai GetUp** button runs the validated known-entry fall/get-up scenario;
**Continuer SLOW** continues from its live final state. This is not arbitrary-fall
recovery or walking. During the scripted scenario, unrestricted interactions
are unavailable; pause and camera remain available.

```sh
npm ci
npm run test:portable  # builds and checks the package, UI and offline diagnostics
npm start        # loopback-only: http://127.0.0.1:5185
node scripts/verify-mujoco-package.mjs # pure package/policy checks, zero physics
# npm test runs additional physical Chromium tests; it is not a packaging check.
```

No Rust/WASM SDK build is needed for the active app. Runtime assets are local;
there is no CDN or telemetry. See [MVP notes](web/mujoco/README.md).
The build contains all known-entry runtime inputs under `web/dist`; serving the
repository root is unnecessary. Source backup and deployment are separate: a
public GitHub repository does not make the owner-private Sites app public.
Packaging checks preserve the previously validated controller byte-for-byte;
they do not repeat or broaden its physical validation.

**Recommencer** clears the on-screen report and re-enables **Essai GetUp**
in interactive sessions. The scene displays the last measured ground forces
under the left (G) and right (D) feet. The [first-step notes](docs/experiments/first-step-status.md)
explain how to check the offline diagnostics and which evidence is still missing.

Legacy features and evidence remain preserved in the repository, with
`build:legacy`, `start:legacy`, and `test:legacy` commands. They are outside the
new MVP's active path. The following documentation describes that **historical
Rapier application**, not current MuJoCo capabilities.

---


An experimental physical human simulation. **Rust/WASM is the only application runtime**: Leptos provides the UI, wgpu renders with WebGPU or WebGL2, and Rapier runs in a dedicated WASM worker. JavaScript handles browser events and worker transport.

Requires Node 22.13+, npm, rustup and a browser with WebGPU or WebGL2.

```sh
npm ci
npm run setup:rust   # pinned Rust compiler, WASM target, Trunk and wasm-bindgen
npm run build
npm start           # http://127.0.0.1:5185
```

`npm run dev` builds and starts the same application; restart it after source changes. `npm run preview` serves the existing build. `npm run build:pages` builds the `/LaboratoireHumain/` mount into `rust/dist/pages`. The `build:rust` and `preview:rust` aliases remain compatible.

Drag the body to pull, drag empty space to orbit, and scroll to zoom. Space pauses, P triggers the physical striker, R resets, G toggles the ground, F focuses the body and Home resets the camera. The UI includes terrain stations, heading, region, renderer and quality controls. Live measurements are visible; `window.__lhRust.diagnostics` exposes worker and rendering diagnostics.

Grabs now deliver bounded external point forces into the GetUp multibody instead of changing a link velocity cache that the solver overwrote. The [native before/after evidence](docs/evidence/grab-multibody-2026-10-19.json) demonstrates hand-to-torso propagation and force removal on release. [Actual desktop WebGL2 browser verification](docs/evidence/browser-validation-2026-10-19.json) now covers physical hand dragging, release, pointer cancellation, blur, re-grab and reset, with native browser recordings. Auto checks a real WebGPU render submission before selecting that backend and falls back to WebGL2 when it cannot execute; explicit WebGPU reports the failure. These checks do not qualify recovery or real-time performance.

The [current-model contract audit](docs/evidence/getup-fixture-contracts-2026-10-19.json) distinguishes incompatible historical fixtures from current physical failures. Measured-contact joint balance passes bounded native and actual-browser standing trials. The corrected [free-root COM mapping](docs/evidence/getup-root-com-mapping-2026-10-19.json) also passes the unchanged ballistic-COM gate, including [three-heading browser observations](docs/evidence/browser-root-com-validation-2026-10-19.json). An explicit [800 Hz, 3+1 solver profile](docs/evidence/getup-3plus1-qualification-2026-10-19.json) passes native quiet-standing and bounded perturbation gates; three rendered, unencoded [33-second browser trials](docs/evidence/browser-3plus1-validation-2026-10-19.json) average 0.999× physical/wall speed on this desktop/headless executor. The public default profile remains unchanged. Mobile performance, latency tails and the broader historical native suite remain unqualified.

```sh
npm test                 # JavaScript tooling/fixture tests, no physical campaign
npm run verify:smoke     # built app; one trajectory, at most 5 simulated seconds
npm run verify:grab      # built app; real-pointer pull/release and interruption regression
npm run test:rust        # native workspace tests
npm run lint:rust        # Rust format and native/WASM Clippy
```

Install the smoke-test browser with `npx playwright install chromium`. `RUST_BROWSER_EXECUTABLE` can select an existing Chromium executable; `RUST_BROWSER_CHANNEL` supports an installed browser channel. `npm run verify:rust` runs the separate, extensive physical/release qualification and is **not currently passing**.

**Physical status:** pretrained recovery remains opt-in, and public recovery and corrective stepping stay disabled. The explicit [unit-root recovery experiment](docs/evidence/getup-unit-root-rotation-2026-10-19.json) passes four fresh native fixtures and four subsequent 30-second holds with every original 800 Hz standing predicate intact. Its [actual-WASM results](docs/evidence/browser-unit-root-rotation-recovery-2026-10-19.json) are tracked separately: three fixtures complete 30-second holds, while back reaches the unchanged 25-second deadline without standing. Earlier [consistent-budget browser results](docs/evidence/browser-consistent-solver-budget-2026-10-19.json) retain the separate quaternion-domain failure that motivated this experiment. No four-pose browser, repeated-cycle, 24-pose, impact-recovery or release qualification is claimed. Source-policy redistribution rights remain unresolved. Automatic CI checks the application; publication requires the separate accepted-artifact workflow. No deployment is implied by a build.

A native-only [stationary balance experiment](docs/experiments/getup-stationary-balance.md) exposes GetUp-style residual actions, a fixed-location objective and contact-aware evaluation for future SAC fine-tuning. A [bounded CPU SAC pilot](docs/evidence/getup-stationary-balance-pilot-2026-10-17/README.md) trained an experimental candidate, which was rejected on all four held-out comparisons. No learned stationary-balance controller is enabled in the application.

A [bounded actual-WASM frozen-feature adaptation pilot](docs/experiments/getup-wasm-policy-adaptation.md) also rejected its single candidate: the original BACK case retained zero qualifying measured interval, despite improvement on one narrowly related heldout state and preserved belly holds. The local correction head remains default-off; no trained weights are embedded or published.

Source lives in `rust/crates/`, with browser assets in `rust/browser/` and build/test helpers in `scripts/`. The legacy TypeScript application is retained in Git history. Existing reports and immutable experiment records under `docs/` are historical evidence, not current build instructions; start with this README.

## Full interface with the explicit recovery demo

The complete interface remains in `rust/crates/browser` and `rust/crates/renderer`.
The compact view is an alternate diagnostic, not a replacement for grabbing,
terrain stations, camera, rendering or metrics. `?mode=recovery` selects the
separate tested V3 worker/profile and a declared prone start; normal protocol and
playground retain their default worker. Switching between these variants or
resetting Recovery explicitly begins a new page trial. No recovery action resets
the world. Recovery’s rear strike requires current standing and a three-second
wait. Arbitrary pulls, impacts, terrain recovery and corrective walking are not
made qualified by the narrow two-cycle result.

`node scripts/build-restored-browser.mjs <verified-V3-assets> <new-output>` builds
one current default worker and the full frontend in the existing shared target,
then copies the hash-pinned V3 artifact separately. It never rebuilds or overwrites
that tested artifact. The homepage preserves both original modes and adds the
Recovery mode; `/minimal/` shares the same recovery binary. See the compact
[measured scope](rust/browser/minimal/README.md), not a full-MVP acceptance claim.
