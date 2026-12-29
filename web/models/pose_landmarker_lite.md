# Model card: MediaPipe Pose Landmarker (lite)

| | |
|---|---|
| File | `pose_landmarker_lite.task` |
| Size | 5777746 bytes |
| SHA-256 | `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a` |
| Format | MediaPipe task bundle, float16 weights |
| Provider | Google (MediaPipe). Downloaded unchanged on 2026-11-09 from `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task` |
| Runtime | MediaPipe Tasks Vision 0.10.14 (WebAssembly), bundled in `../vendor/mediapipe/` |
| Licence | Apache 2.0 for MediaPipe and its published model files, per Google's model card. **Not re-verified offline: check Google's card before submission.** |
| Fine-tuning | None. We use Google's weights as published and have trained nothing. |
| Our data | None. No athlete data was used to build or tune the model. |

## What it does in the app
The fallback model: smaller and faster, less accurate. Used on the GPU if the full model cannot start, then on the CPU.

## Input and output
- Input: one video frame (camera or a recorded clip). Runs in `VIDEO` mode on the phone; no frame leaves the device.
- Output per frame: 33 body landmarks (normalised x, y, z and a visibility score), up to 2 people, and a body segmentation mask.
- Settings used (`index.html`, `ensureMediaPipeLoaded`): 2 people, detection, presence and tracking confidence 0.55, segmentation masks on.
  The delegate is the GPU, falling back to the CPU.

## Training data and disclosure (Concept Note 7.1 and 7.2)
The training data is Google's and is described only in Google's published model card for BlazePose GHUM 3D, which we have not reproduced. We
cannot state its composition, and it was not collected in India. This is a disclosure of a pre-trained model, not a claim about its fairness.

## Where it is used
Height, Sit and Reach, Vertical Jump, Broad Jump and Sit-ups. The 30 m run, shuttle, 800 m run and ball throw do not use it.

## Measured
Not yet measured on its own. The device probe (`tools/probe`) records its load time and time per frame on each phone.

## Known limits
- **Not validated on Indian athletes or on children.** The accuracy of every result built on it is unmeasured until the field validation is done.
- The model was designed for upright poses. Lying poses (sit-ups) are our expectation of a weaker case; this is to be measured, not assumed.
- It has no skull-top landmark and no fingertip landmark beyond the index tip; the app works around both and states the limits in the result.
- Loose clothing, strong backlight and a second person close to the athlete can move landmarks.
