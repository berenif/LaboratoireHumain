> Archive du module de traction `pull-step.js`, hors paquet. Voir le [bilan R26](reprise-bilan.md) et la [fiche actuelle](../status.md).

# First step under arm traction · 12 December 2026

Base revision `6746d862d44f3379a041f855c8debf16bce18db2`. The current app uses
MuJoCo 3.17.0. The balance controller, GetUp model, student, observer and SLOW
policy are unchanged. The experimental step controller stays outside the app.

## Interactive checks

The scene shows the last solved vertical ground loads for the left foot (10)
and right foot (7) in newtons. This is a sample from the last contact solve.
The rendered pose may already be one integration step later. The display uses
the GetUp observer's 3 N per-body threshold, including non-foot support.
This indicator does not establish quiet stance, flight, clearance or a step.
The research guard uses separate thresholds, including 1 N support over 25 ms.

Reset returns the interactive app to pause, closes the report and allows
another explicit start. Instrumented and checkpoint runs retain their guards.
In Chrome, balance showed 201 N on each side at displayed time 0.95 s.
One GetUp interruption at 75 substeps, reset and a second start paused at
10 substeps confirmed the button and report transitions. At 360 × 800 the
passive view showed 119 N under each foot at 0.28 s. The 390 × 844 check was
visual at rest. These are brief UI checks in desktop Chrome, including narrow
frames. The times displayed are rounded. No new complete GetUp journey, phone
benchmark or optimizer trial was conducted.

## Reproduce the checks

After `npm ci`, run `npm run test:portable`. This builds the app, checks the
frozen assets, runs 18 algebra checks and exercises the UI handlers, contact
reader and archive checks. Some tests use MuJoCo for static poses. No test in
this command integrates physics. The synthetic loads are UI fixtures only.
`python3 -B scripts/run-pull-native-horizon.py --check` adds seven callback
checks with NumPy and SciPy installed.

The offline scripts now load the experimental module from source. They read
individual ground contacts separately from the compact release totals, using
the convention from `4f02fe2`. No detailed reader is shipped to the app.

## Research still open

The [last horizon attempt](../../web/mujoco/pull-step.md#native-dynamic-horizon001--inconclusive-90-forecast-steps-no-real-ticks)
stopped at forecast 90 of 400 under a constant command. The archived account
reports 13.217 mm of motion toward the free foot. The trial ended before a
complete evaluation. Its velocity discrepancy cannot be reconstructed from
the saved final state. A later algebraic repair did not certify the native solve.

1. For the strict archive check run `node scripts/verify-pull-horizon-contract.mjs`.
   It needs `web/proofs/pull-gravity-frame-001/final.json.gz` and the
   `executed-sources.json`, referenced source archives and `closure.json` in
   `web/proofs/pull-native-horizon-001-qualified/`. These are absent from this
   checkout. Portable mode explicitly skips this check.
2. Establish an independent bound on the implicit velocity solve before
   qualifying trajectories. The historical launchers remain pinned. A new
   search needs its own inputs and accounting. Without the checkpoint it also
   needs a fresh, documented starting state.
3. Test 5 mm of movement toward the right support in world and foot-relative
   coordinates over 0.5 s, with lateral drift arrested and all original guards.
   Then verify left foot unloading, clearance, landing and stabilization under
   traction. This remains separate from recovery after arbitrary falls and
   repeated walking in real time.
