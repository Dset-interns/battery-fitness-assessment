# Models

The only learned models in the app are the two MediaPipe Pose Landmarker models below. Everything else the app measures with is classical
code and is described in `docs/MODEL_CARDS.md`. The files are committed so that the app works with no network and so that an evaluator who
rebuilds the APK from this repository gets the same bytes.

| File | Bytes | SHA-256 | Card |
|---|---|---|---|
| `pose_landmarker_full.task` | 9,398,198 | `4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad` | [pose_landmarker_full.md](pose_landmarker_full.md) |
| `pose_landmarker_lite.task` | 5,777,746 | `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a` | [pose_landmarker_lite.md](pose_landmarker_lite.md) |

`SHA256SUMS` lists the hashes. They are checked three times: by the tests (`tests/project/models.test.js`), by the Android build (a build with a
changed file fails), and by the app each time it loads a model (a changed file stops the pose tests with a message instead of running). The
page never fetches a model from the network. The pose runtime (`../vendor/mediapipe/`, MediaPipe Tasks Vision 0.10.14) has its own
`SHA256SUMS` and is checked by the tests and the Android build.

In the submission ZIP this folder is delivered as `/models/`.
