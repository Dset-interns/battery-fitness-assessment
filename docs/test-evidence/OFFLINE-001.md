# OFFLINE-001: the pose AI loads from the app's own files, offline, and refuses a tampered model

**Date:** 2026-12-01. **Run by:** the lead engineer. **Script:** `tools/evidence/offline_check.mjs` (`npm run evidence:offline -- [--tamper] [--hi]`).
**Environment:** desktop Chrome (headless) with the fake camera, no footage and no person involved. The script serves `ios/iphone-pwa/` from a local
server, blocks **every** request that is not to that server, and bypasses the service worker so each request is visible.

## What it checks
1. A normal start of a pose test (Sit-ups, capture screen) loads the pose runtime and the full model from local files only, the pose AI runs
   (the HUD shows live pose feedback and a frame rate), and **no request leaves the page** and **no error or Content Security Policy violation is raised**.
2. The same with the full model served with **one byte changed**: the app must refuse it and say so, in English and in Hindi, without any
   fallback to another copy.

## Result

| Mode | Language | Pose AI | Message shown | Local files loaded | Remote requests | Errors or policy violations |
|---|---|---|---|---|---|---|
| normal | English | running, 20 fps | "Step into the frame (or point at your 150 cm yellow sticky note)." | `vision_bundle.mjs`, `pose_landmarker_full.task`, `vision_wasm_internal.js`, `vision_wasm_internal.wasm` | none | none |
| normal | Hindi | running, 21 fps | Hindi equivalent | the same four | none | none |
| tampered model | English | refused | "The pose-AI file is damaged. Reinstall the app." | `vision_bundle.mjs`, `pose_landmarker_full.task` | none | none |
| tampered model | Hindi | refused | "पोज़ AI फ़ाइल खराब है। ऐप दोबारा इंस्टॉल करें।" | the same two | none | none |

A second, build-time check (`./gradlew :webapp:assembleDebug`): with one byte of `pose_landmarker_lite.task` changed, `verifyModelChecksums` fails the build
("SHA-256 of ... is d87b0493..., but SHA256SUMS says ..."); with the file restored the build passes.

## What it does not show
- It is desktop Chrome, not an Android WebView on a phone. The phone check is part of the adb smoke test (not yet written) and the device probe (`tools/probe`).
- The fake camera shows no person, so it proves the model loads and runs, not that it measures anything correctly.
- The pose runtime files (`vendor/mediapipe`) are verified at build time and by the tests, not at each load.

## Backing automated tests
`tests/project/models.test.js` (checksums, manifest, fail-closed loading, both languages), `tests/project/offline_static.test.js` (no remote URL anywhere, the Content Security
Policy, the service worker and Gradle lists), `tests/project/build_files.test.js`.
