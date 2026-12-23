# Software and source credits

The experimental locomotion profile and comparison cycles come from the [Carnegie Mellon University Motion Capture Database](https://mocap.cs.cmu.edu/) via [Bruce Hahne’s 2010 BVH conversion](https://github.com/una-dinosauria/cmu-mocap/tree/09a07f54f3bbb58797325f009282d0b2048a2871). The [usage notice](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/READMEFIRST.txt#L169-L183) permits research and commercial use worldwide. The converter imposes no additional restrictions.

The [P1 conversion notes](docs/evidence/p1/cmu.md) document the derived cycle banks, including the exploratory running sample. The [BVH test fixtures](tests/fixtures/coordination/) contain compressed copies of recordings `02_01` and `111_24` from the revision credited above. The [manifest](docs/evidence/coordination/cmu-manifest.json) gives the original paths and SHA-256 digests.

> The data used in this project was obtained from mocap.cs.cmu.edu.  The database was created with funding from NSF EIA-0196217.

The GetUp policy is attributed to [get_up_control at 5ad52fb](https://github.com/tianxintao/get_up_control/tree/5ad52fbe1b5b7c56522a1aa10ccf17fb81c0d79e). The [adapter record](web/mujoco/local-getup/README.md) distinguishes the failed WEAK experiment from the SLOW controller and [tracked runtime inputs](docs/evidence/README.md). Redistribution rights remain unverified.

The active MVP uses the official Google DeepMind MuJoCo JavaScript/WASM package, pinned in package-lock.json (Apache-2.0; notice in web/mujoco/LICENSE-MuJoCo.txt). Its capsule projection is adapted from the existing compact browser renderer. The preserved historical runtime uses Leptos, wgpu and Rapier in Rust/WASM. Exact dependency versions are recorded in `rust/Cargo.lock`; vendored Rapier notices are retained under `rust/vendor/rapier3d/`. Browser test tooling is pinned in `package-lock.json`.

The humanoid and environment geometry are procedural. Experimental recovery references and their source attribution are preserved in the [archived experiment reports](https://github.com/berenif/LaboratoireHumain/tree/782fbfd9cada4e586fd8c3a0cd14d424282b2192/docs) and the provenance records alongside the Rust data. They do not establish physical qualification.

The current renderer uses [Three.js](https://threejs.org/) r180 (MIT). The illustrated playroom backdrop was generated with OpenAI for this project. The interface uses [Nunito](https://github.com/googlefonts/nunito) (Latin variable font from Fontsource 5.3.1, SIL Open Font License 1.1) and [Inter](https://rsms.me/inter/) (SIL Open Font License 1.1) through Fontsource and [Lucide](https://lucide.dev/) icons (ISC and MIT). The build bundles the dependencies and license notices locally. The retired React, Vinext and JavaScript Rapier application remains in Git history.
