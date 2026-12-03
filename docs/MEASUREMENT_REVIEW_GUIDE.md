# Measurement review guide

For a computer-vision reviewer who has **not seen the code**. It says, for each of the 10 battery tests, where the measurement lives, the maths, every threshold and where it comes from, when the result is green, amber or red, which tests prove it, and what is known to be weak. It ends with a checklist of what to verify by hand on real footage.

## Ground rules for this guide

- **Nothing here was measured on a person.** The app has never been run against real athletes (docs/VALIDATION.md, Known_Issues KI-002, KI-003). Every number in a worked example comes from a synthetic generator (`tests/helpers/gen.js`) or from hand arithmetic, and each example says which. Where I say "own design", the number is a first guess made by the team and has not been tuned on footage.
- **No accuracy figure is claimed.** `src/protocol/targets.js` holds the production targets of Concept Note v3.0 section 2 (second-hand; the Concept Note is not on the build machine). They are goals, not results.
- Real footage may only be analysed by local scripts that print numbers (CLAUDE.md hard rules). `tools/validation/sprint_check.mjs` is one such script. Nobody, including this guide's author, has opened a video or photo of a person.
- **Sources of truth**, in order: Hackathon Conflict Rulings C01 to C59, the SAI "Talent Hunt - KHOJ, October 2026" handbook (clauses written K-test.item, for example K-9.13), then the Concept Note v3.0 and Final Submission Requirements. Protocol switches between KHOJ and the Concept Note live in `src/protocol/profiles.js`; the active one is `KHOJ_2026` (`src/protocol/active.js`).
- **Own-design numbers** are listed in `docs/TUNABLES.md` when they have been named; several are still bare numbers inside `computeAttemptResultCore` (TUNABLES, "Not yet named constants", matrix row S-CONST.1 is Partly). I mark each threshold below as: a clause or ruling, **TUNABLES** (own design, named, listed), or **own design, inline** (own design, not yet named or listed).

## 1. How a measurement is made (the pipeline)

1. **Pose per frame.** The browser runs a MediaPipe pose model (`pose_landmarker_full.task`, in `ios/iphone-pwa/vendor/mediapipe`) and gets 33 landmarks per person, each `{x, y, visibility}` normalised to 0..1 (y grows downward). `src/core/geometry.js` turns them into pixels (`P`), tests visibility (`vis`: visible enough and not on the frame edge), measures angles (`angleDeg`: the angle at the middle point, 0 to 180 degrees) and picks the better-seen side of the body (`sideChain`). Landmark numbers used below: 0 nose, 2 and 5 eyes, 7 and 8 ears, 11 and 12 shoulders, 13 and 14 elbows, 15 and 16 wrists, 19 and 20 index fingertips, 23 and 24 hips, 25 and 26 knees, 27 and 28 ankles, 29 and 30 heels, 31 and 32 toes (foot index). Left numbers are odd, right even.
2. **Per-frame evaluators** in `ios/iphone-pwa/index.html` turn landmarks into one record per frame and decide `postureOk`: `evalHeight`, `evalSitReach`, `evalJump`, `evalBroadJump`, and (in `src/measure/situps.js`) `evalSitUps`. The three timed runs and the ball do not use pose to measure: the capture loop makes motion records `{t, e, n, cx, gm}` (`src/measure/frameMotion.js`, `ballBlobs` in the page); the 30 m and shuttle add the torso position `tx` from pose near the finish line.
3. **The scorer** `computeAttemptResultCore(test, athlete, recordedFrames, fps, calib, opts)` in `ios/iphone-pwa/index.html` (grep `// ---------------- TEST` for the sections: 1 Height, 3 Sit and Reach, 7 30 m, 8 Shuttle, 6 Ball, 10 800 m, 4 Vertical Jump, 5 Broad Jump, 9 Sit-ups). It first drops frames with `postureOk` false; **fewer than 8 usable frames gives a rejection** that names the last gate that failed (`TOO_CLOSE`, `TOO_FAR`, a `GATE_*` code, or `POSTURE_NOT_DETECTED`). `computeAttemptResult` wraps it and gives any rejection without a kind the kind `nothing`.
4. **Three caps** are applied in `finishRecording` after scoring, in this order, each only ever turning GREEN into AMBER and adding a reason: `applyShortClip` (`src/protocol/limits.js`), `applyPhoneLimits` (`src/measure/confidence.js`), `applyVideoQuality` (`src/protocol/videoQuality.js`). Details in section 2.
5. **Best attempt** (`src/measure/best.js`, `bestAttempt`): the highest valid value for reach, jumps, ball and sit-ups, the lowest for the three timed runs, and for Height the latest valid reading. A tie keeps the earlier attempt.
6. **Storage.** A result is data only (`resultSchema` 2): `valid`, `value`, `unit`, `confidence`, `reasons` (`{code, params}`), `method`, `audit`, `rejectKind`. Words are produced from `src/core/reasons.js` at display time, English and Hindi (KI-007). Every non-green result carries at least one reason code (KI-006; enforced by `tests/result_reasons_page.test.js`).

Pure modules (no DOM, no clock): `src/measure/*.js`, `src/protocol/*.js`, `src/core/reasons.js`, `src/core/geometry.js`. The Height, Sit and Reach, Vertical Jump, Broad Jump and Ball scoring is still inline in the page (it cannot be imported, so the tests load it through `tests/helpers/legacy.js`, which compiles the page's functions in a sandbox).

### Red, amber, green, and the two kinds of rejection

| Band | Meaning in this app |
|---|---|
| GREEN | Measured against a reference in the picture with nothing flagged (`docs/MODEL_CARDS.md`: "engineering judgements, not statistical intervals"). |
| AMBER | A number is given, with at least one stated limit. |
| RED | Rejected: no number, one reason. `rejectKind` is `foul` (the athlete broke a rule, uses up an attempt) or `nothing` (capture failure, free retake). `foul` is set by `rejectKindOf` in `src/core/reasons.js` from the code. |

Caps common to every camera test:

| Cap | Rule | Constant and source |
|---|---|---|
| Short clip | A clip shorter than the test's minimum is analysed, never rejected, and a green becomes amber with `SHORT_CLIP`. Minimum seconds: Height 10, Sit and Reach 10, Vertical Jump 15, Broad Jump 15, Ball 15, 30 m 10, Shuttle 15, Sit-ups 30, 800 m 120. | `DURATION_SEC` in `src/protocol/limits.js`: Concept Note 6.3.1 (second-hand), behaviour from rulings C27 and C37. |
| Frame rate | Effective fps is `1000 / median gap between analysed frames` (`effectiveFps`), not the camera setting. Below the test's need minus 1 fps the green becomes amber with `FRAME_RATE_LOW`. Need: Height 5, Sit and Reach 8, jumps 30, ball 25, 30 m 25, shuttle 25, sit-ups 10, 800 m 15. | `MIN_FPS_FOR_GREEN`, `FPS_TOLERANCE` in `src/measure/confidence.js`: **TUNABLES**, own design. |
| Phone speed | Pose model on the CPU with the lite model (`deviceTier` = "low") caps the two jumps at amber with `POSE_ON_CPU`. An unknown tier is never penalised. | `DYNAMIC_POSE_TESTS`: **TUNABLES**, own design. |
| Video quality | Delivered picture below 1280x720 (either way up) blocks recording; measured fps under 27 blocks; 27 up to but not including 29 allows recording and caps green at amber with `VIDEO_BELOW_REQUIRED`; 29 and over counts as 30. | `VIDEO_REQUIRED` from Concept Note 6.3 and 9.1 (second-hand); `BLOCK_BELOW_FPS` 27 and `FULL_FPS_FROM` 29 are owner decisions of 2 Dec, **confirm from probe** (KI-003). |
| Hand-held | `camMove(frames)` is 100 times the standard deviation of the per-frame horizontal shift `gx` (frame fractions). Above 0.4 (per cent of frame width) the timed runs and the ball are amber with `HAND_HELD`. | `HANDHELD_PCT` in `src/measure/motionTiming.js`: **TUNABLES**, own design. |

### Scale: centimetres per pixel

Every distance test needs a conversion from pixels to centimetres. The page keeps a ladder:

| Source | How cm per pixel is found | Used by | Counts as "measured" (green allowed)? |
|---|---|---|---|
| `tape` | The assessor taps two points on a known length, types the length: `refCm / pixel distance`. Example by hand: 100 cm spanning 400 px gives 0.25 cm per px. | Sit and Reach, jumps, Height | yes |
| `person` | A reference person of known height is locked: `refCm / bodyPx`. | Sit and Reach, jumps, Height | yes |
| `wall` | Two taps: floor and a wall mark of known height. `cmPerPx = markCm / (floor row - mark row)`. | Height | yes |
| `sticky150` / `a4marker` | A wall mark (a 150 cm sticky note, or a printed A4 marker whose outer size is 27.0 x 18.0 cm with a white inside of 23 x 14 cm, or a plain A4 sheet 29.7 x 21.0 cm). The marker gives the scale directly; a tapped mark uses the floor and the mark (mark height divided by rows between them). | Height | yes |
| `distance` | Assumed camera distance (default 2.50 m) with a pinhole model: `cmPerPx = distance_cm x 1.3626 / frameHeightPx` in portrait (1.3626 is 34.61 / 25.4, a 35 mm-equivalent sensor and focal length the code assumes; I did not verify it). At 1280 px tall and 2.5 m this is 0.2661 cm per px (hand calculation). | Height fallback only | **no**: amber |
| none (no reference) | The scale is guessed from the athlete's height: Vertical Jump uses 0.78 x height divided by the shoulder-to-ankle pixels, Broad Jump 0.475 x height divided by the leg length in pixels, Sit and Reach 0.242 x height (tibia) divided by the tibia pixels. The height is the athlete's Height result (valid, 90 to 220 cm) or, if there is none, an age table (`ageTableHeightCm`, one value per age band and sex, not cited). The 0.78, 0.475 and 0.242 ratios are **own design, inline** (the code comment attributes 0.475 to Winter 2009; not checked). | jumps, Sit and Reach | **no**: amber with `NO_TAPE_REFERENCE`, `NO_TAPE_REFERENCE_AGE` or `SITREACH_NO_REFERENCE` |

Expiry (`src/measure/calibration.js`, `calibrationState`, `usableCalibration`): a stored reference is used only when **all** hold, checked in this order:

1. it has a positive `cmPerPx`, else `invalid`;
2. its method is not `distance` (that is `assumed`);
3. it is no older than **2 hours** (`CALIBRATION_MAX_AGE_MS`, own design, TUNABLES), has a time stamp, and is not from the future; otherwise `stale` (an unknown age fails closed);
4. it was set in **this session** (`state.session.startedAt`; a reference with no session stamp counts as another session and fails closed), otherwise `other_session` (owner decision of 2 Dec);
5. the picture has the same shape (aspect ratio within 1 per cent), otherwise `size_changed`;
6. the camera has not moved since it was set, otherwise `moved`. Movement is a shift of the picture against the small picture saved when the reference was set, of more than **2 per cent** of the width or height (`CAMERA_MOVE_MAX_FRACTION`, TUNABLES). It is measured on a 256 px wide grey picture, so the limit is about 5 px there. Only a shift is seen, not a turn or a zoom (KI-004), and a reference set from an uploaded photo has no picture to compare.

If the picture is the same shape at another resolution, `cmPerPx` is rescaled by `savedHeight / currentHeight`. Worked example, run through the real `usableCalibration`: a reference of 0.25 cm per px saved at 720x1280 is read as 0.1667 at 1080x1920 (0.25 x 1280 / 1920). A reference exactly 2 h old is `ok`; one millisecond older is `stale`. A shift of 5 px on the 256 px picture is not a move; 6 px is. (All of these are run in Node, not hand arithmetic.)

## 2. The ten tests

Format of each section: (a) where, (b) the maths with a worked example, (c) thresholds, (d) bands and reason codes, (e) tests, (f) limits. "Run" means I ran the real function in Node on synthetic data; "hand" means arithmetic by hand, which I also say whether it was checked against the code.

---

### Test 1: Height (KHOJ Test 1, K-1.1 to K-1.9; ruling C49)

**(a) Where.** Per frame: `evalHeight` in `ios/iphone-pwa/index.html`. Scoring: section `// ---------------- TEST 1: HEIGHT` of `computeAttemptResultCore`. Scale: `getCalib("height", W, H)`, `src/measure/calibration.js`. Hold and recording rules: `HOLD_REQUIRED.height`, `holdProgress` in `src/protocol/limits.js`.

**(b) Maths.**

Per frame, the top of the head (the "vertex") is estimated as the eye line minus a crown offset: `vertexY = eyeY - crownOffsetPx`, where `crownOffsetPx = 0.5 x (0.62 x headNeckPx) + 0.5 x (0.075 x anatomicalLegTorsoPx)` and `headNeckPx` is shoulder-middle minus eye line. When a segmentation mask is available and its top inside a band around the head lies at or above the model estimate (within 0.88 to 1.08 of the crown offset), the mask top replaces the estimate (`vertexSource` is `segmentation_mask`, else `joint_ratio_regression`). The code comment names a 2024 Sensors paper for the joint-ratio idea; I did not check that source.

Then the height in cm depends on the scale mode:

- With a wall mark (`sticky150`, `a4marker`): `cm = markCm + (markRow - vertexRow) x cmPerPx`, rows corrected for phone tilt (`levelRow`) when the tilt sensor gives pitch. Hand example: mark at 150 cm, head 40 px above the mark, 0.28 cm per px: 150 + 40 x 0.28 = **161.2 cm** (hand, same formula as the code, not run through the page).
- With `wall` (two taps): `cm = markCm + (yMark - vertexY) x (markCm / (yFloor - yMark))`.
- Full-body at an assumed distance (`distance`, `tape`, `person`): `cm = bodyPx x cmPerPx`, `bodyPx = soleY - vertexY`. Hand example: 650 px at 0.26613 cm per px (2.5 m, portrait 1280) = **172.99 cm**. With a `tape` or `person` scale the reference scale is used instead of the pinhole one.

The **plateau selector** (the scored number) works on the per-frame `cm` values of the usable frames: take the contiguous window of `max(6, round(0.55 x n))` frames whose 15th to 85th percentile spread is smallest; sort it, drop the lowest and highest 20 per cent, and the **median of the middle 60 per cent** is the height (rounded to 0.1 cm); `spread` is max minus min of that middle part. `valid = spread <= 5.0`. Run, real scorer: 6 frames walking back (166 to 170.5), 20 standing frames alternating 170.7 and 171.3, 4 frames stepping off at 173.5 (n = 30, window 17): value **170.7 cm**, green. Hand check: the 17 chosen frames are inside the standing block (9 values of 170.7, 8 of 171.3), the middle 11 give median 170.7 and spread 0.6 (hand, matches). A median of two alternating values lands on the lower or the upper one, so a jittery clip (spread near 3.5 cm) gives a value that is one of the two extremes: a run with alternating 168.2 and 171.8 returns 168.2 and is amber with `HEIGHT_SPREAD`.

**(c) Thresholds.**

| Rule | Value | Source |
|---|---|---|
| Plateau window | 55 per cent of frames, at least 6 | own design, inline (TUNABLES "not yet named") |
| Green spread | 3.5 cm | own design, inline |
| Valid spread | 5 cm | own design, inline |
| Head roll for green | 10 degrees (`headRoll` = angle of the ear-to-ear line to horizontal; 1.5 when ears are not visible) | own design, inline |
| Hold needed | 3 s of correct standing and 18 valid frames in total (not necessarily in one piece); the clip then runs on to its 10 s minimum | `HOLD_REQUIRED`, TUNABLES |
| Posture gates (each makes a frame unusable) | knee angle under 155 degrees, hip angle under 152 degrees, ankles less than 1.2 torso lengths below the hips, shoulders closer than 0.25 torso lengths horizontally (not facing the camera), head within 0.8 per cent of the top edge, feet within 0.8 per cent of the bottom edge, vertex or shoulders moving more than 1.2 per cent of the height or 1.5 per cent of the width between frames (the clock pauses), body pixel height under 28 per cent of the frame ("too far"), shoulder-to-ankle line leaning more than 14 per cent of body height, wall-mark height outside 85 to 215 cm | own design, inline |
| Distance zone (assumed-distance mode only) | heel row between 73.5 and 85.5 per cent of the frame height | own design, inline |
| Phone moved after a tapped mark was set | pitch or roll change over 6 degrees or yaw over 12 degrees | own design, inline |
| Camera distance default | 2.50 m (`state.cameraDistanceM`) | design default; the guide text says to hold the phone about 2.5 m from the wall |
| Posture verified | at least 80 per cent of frames had both hips and both ankles visible | own design, inline |

The protocol itself (bare feet, heels, buttocks and upper back to the wall, stretch up, hold a breath, units cm) is K-1.3 to K-1.9. The handbook's ruler lowered onto the head (K-1.8) is replaced by estimating the crown from landmarks or the mask; that is the app's method, not the handbook's.

**(d) Bands and reasons.** `valid` and `spread <= 5` required. GREEN only if the scale source is measured (`tape`, `person`, `wall`, `sticky150`, `a4marker`), spread at most 3.5 cm, head roll at most 10 degrees and the posture verified. Otherwise AMBER, and the reason list names each failed condition:

| Code | When (plain words) |
|---|---|
| `HEIGHT_NO_REFERENCE` | The scale is only the assumed camera distance. |
| `HEIGHT_SPREAD` | The steadiest readings still varied by more than 3.5 cm (shows the spread). |
| `HEIGHT_HEAD_ROLL` | The head was tilted by more than 10 degrees. |
| `HEIGHT_POSTURE_UNVERIFIED` | Legs were not in view (wall-mark mode only needs head and shoulders), so the standing posture was never checked. |
| `HEIGHT_UNSTEADY` (RED, free retake) | Spread over 5 cm: no number is stored. |
| `TOO_CLOSE`, `TOO_FAR`, `GATE_*` (RED) | Fewer than 8 usable frames; the code names the last gate (for example `GATE_FACE_CAMERA`, `GATE_NOT_UPRIGHT`, `GATE_HEAD_CUT_OFF`, `GATE_HOLD_STILL`, `GATE_WALL_MARK_MOVED`, `GATE_HEIGHT_OUT_OF_RANGE`, `GATE_FEET_BLOCKED`, `GATE_LEANING`). |

Then the common caps (section 1): Height fps need 5, short clip under 10 s.

**(e) Tests.** `tests/result_reasons_page.test.js`, describe "height": "green with a reference, steady", "amber on an assumed camera distance", "amber when the readings vary by more than 3.5 cm", "amber on a tilted head", "amber when the legs were not in view", "every cause is listed when several apply", "red and a free retake when the readings are not steady (more than 5 cm)". `tests/result_reasons_page.test.js`, describe "posture gate rejections" (distance errors, named gates). `tests/protocol/limits.test.js`, describe "the still-hold is not the recording minimum (Height)" (all four titles). `tests/height_hold_page.test.js`, "finishes from holdProgress..." and "shows the hold the athlete has to stand for...". `tests/measure/calibration.test.js` and `tests/calibration_page.test.js` (reference age, session, shape, camera move; "a stale Height reference falls back to the assumed camera distance..."). Nothing tests `evalHeight` itself on a landmark set, and nothing tests the vertex estimate: the per-frame `cm` values are given to the scorer as numbers.

**(f) Known limits.** Accuracy against a stadiometer is **not measured** (docs/VALIDATION.md; the Concept Note target is 1 cm, a production goal). The page text (`TX.limHair`) says untied hair can add 1 to 4 cm; I found no measurement behind that range. A `person` reference counts as a measured scale, so a mistyped reference height gives a confident wrong result. Height depends on a head-top estimate from landmarks (not a physical touch) and on the pinhole constants. The "not yet named constants" list in TUNABLES covers the plateau, spread and roll numbers.

---

### Test 2: Weight (KHOJ Test 2, K-2.1 to K-2.5)

**There is no camera measurement.** Weight is typed from the display of an electronic scale (`BATTERY_TESTS` entry `weight`, `mode: "Manual"`, `isPhoto: true`) with an optional photo of the display.

**(a) Where.** `saveManual()` in `ios/iphone-pwa/index.html`; photo shrink `shrinkPhoto` (longest edge 1280 px, JPEG quality 0.8); photo size band `WEIGHT_PHOTO_BYTES` (100 KB to 1 MB) in `src/protocol/limits.js`; storage of the photo in the local video database under key `p:<athlete>:weight`.

**(b) Formula.** `value = Math.round(typed kg)` (K-2.5). Must be above zero or the entry is refused. No worked example is needed; there is no computation beyond rounding (for example 52.6 is stored as 53).

**(c) Thresholds.** Only "above zero" (own design) and the photo band 100 KB to 1 MB (Concept Note 6.3.1, second-hand). No plausibility range is applied to a typed weight.

**(d) Band and reasons.** Always valid and GREEN, `reasons` empty, method `METHOD_MANUAL_ENTRY`, audit `AUDIT_MANUAL` ("The assessor entered N kg"). It is labelled as entered by the assessor on the report. There is no RED path in the code other than refusing a non-positive entry.

**(e) Tests.** `tests/result_reasons_page.test.js`, "manual entries: the page's saveManual entry shapes are in the catalogue". `tests/protocol/limits.test.js`, "the weight photo is 100 KB to 1 MB" and "a test with no camera limits (weight) has none". The rounding and the photo wiring have no dedicated test that I found.

**(f) Limits.** Nothing checks the typed number against the photo; docs/VALIDATION.md lists a photo-versus-typed transcription check as planned. The photo is stored but never read by the app. Rulings C03 and C39 allow weight to be manual.

---

### Test 3: Sit and Reach (KHOJ Test 3, K-3.1 to K-3.20; ruling C31)

**(a) Where.** Per frame: `evalSitReach`. Athlete choice when two people are in view (the handbook allows a helper holding the knees, K-3.10): `pickAthlete` (the person whose hip-to-ankle line is closest to horizontal; the score is the slope in degrees minus 5 times the normalised hip row, so a person lower in the picture is nudged ahead). Scoring: `// ---------------- TEST 3: SIT AND REACH`; the 2 s hold: `sitReachBestHold`.

**(b) Maths.** Per frame, using the better-seen side (`sideChain`):

- the leg axis is the unit vector from hip to ankle, `u`; `legLen = |hip - ankle|`;
- the fingertip (from the segmentation mask's farthest point along `u`, else the index-finger or wrist landmark) is projected on that axis from the toe point (landmark 31): `reachPx` (negative while short of the toes), `reachCm = reachPx x cmPerPx`;
- `heelOffsetCm = (toe - heel) projected on u x cmPerPx` (the foot length, from heel to toe);
- the tape reading is `score = boxOffset + reachCm + heelOffsetCm`, with `boxOffset = 23.0` cm (`state.boxZeroCm`, adjustable): the 23 cm mark sits on the heel line (K-3.4), so the reading at the fingertip is 23 cm plus the distance from the heel line to the fingertip.

The scorer reads per frame `reachCm` (median-filtered over 5 frames), `kneeDeg` and `trunkDeg` (median over 3), and:

1. a frame is "reaching" when `handLegRatio >= 0.68` (the fingertip is at least 68 per cent of the way from hip to ankle along the leg), `reachCm >= -18` and `trunkDeg <= 78`; fewer than 5 reaching frames, or a 88th-percentile reach under -18 cm, is `SITREACH_NO_REACH`;
2. the excursion `min(45, p88 - max(-35, p12))` of the reach must be at least 5 cm, else `SITREACH_SITTING_STILL`;
3. **hold** (`sitReachBestHold`): among reaching frames, an unbroken run of at least 2000 ms (no gap over 400 ms) whose 10th to 90th percentile range is at most 3.5 cm; its **median** is the held reach; of several holds the farthest wins; none gives `SITREACH_HOLD_NOT_HELD` (a foul);
4. during the hold the minimum knee angle must be at least 165 degrees, and the minimum over all reaching frames at least 162 degrees, and no more than 15 per cent of hold frames may be "knee up" (the knee more than 5.8 per cent of the leg length above the hip-ankle line, or the thigh pointing upward); otherwise `SITREACH_KNEES` (a foul);
5. both hands together: the median wrist offset along the leg axis, where both wrists are seen at 0.55 or better, must be at most 5 cm, else `SITREACH_UNEVEN_REACH` (a foul); fewer than 3 such frames means the rule was not checked (the code does not currently lower the band for that, even though a comment says it should; see section 4).

Worked example, **run through the real scorer** (10 fps frames, scale 0.25 cm per px tape reference): reach ramps from -17 cm to -4 cm over 3 s, then holds at -4.0 cm for 5 s; heel offset 24 cm; knees 175 degrees. Result: **43.0 cm**, green. Hand check: 23 + (-4.0) + 24 = 43.0 (matches). The same frames with the knee at 150 degrees: `SITREACH_KNEES`, no number. With the hold replaced by 6 cm bouncing: `SITREACH_HOLD_NOT_HELD`. With a hand offset of 9 cm: `SITREACH_UNEVEN_REACH`.

**(c) Thresholds.**

| Rule | Value | Source |
|---|---|---|
| Hold time | 2 s | K-3.13 (and the on-screen instruction) |
| Hold tolerance (10th to 90th percentile range) | 3.5 cm | own design, inline |
| Max gap in a hold | 400 ms | own design, inline |
| Heel line on the tape | 23 cm | K-3.4 (default of `boxZeroCm`) |
| Knees straight | 165 degrees at the hold, 162 over the reach | handbook says "fully extended and flat" (K-3.8); the numbers are own design, inline |
| Knee lift | 5.8 per cent of leg length, or thigh above the hip by 4 per cent | own design, inline |
| Two hands together | 5 cm | K-3.11 asks for hands on top of each other or side by side; the 5 cm is own design, inline |
| Reaching test | hand-leg ratio 0.68, trunk angle at most 78 degrees, reach at least -18 cm | own design, inline |
| Posture gates | seated: hip-ankle slope at most 34 degrees and leg length at least 14 per cent of the longest frame side; not lying: shoulder not more than 8 per cent of the leg length below the hip; landmark visibility 0.42 | own design, inline |
| Minimum movement | 5 cm excursion | own design, inline |
| Scale | tape or person reference, else athlete height x 0.242 over tibia pixels | section 1 |

**(d) Bands and reasons.** GREEN requires a measured reference (`calib` present and not `distance`); otherwise AMBER with `SITREACH_NO_REFERENCE`. RED codes: `SITREACH_NO_REACH`, `SITREACH_SITTING_STILL`, `SITREACH_HOLD_NOT_HELD`, `SITREACH_KNEES`, `SITREACH_UNEVEN_REACH` (the last three are fouls), plus the gates `GATE_SITREACH_SIDE_PROFILE`, `GATE_HANDS_NOT_VISIBLE`, `GATE_NOT_SEATED`, `GATE_LYING_FLAT`. Common caps: fps need 8, short clip under 10 s.

**(e) Tests.** `tests/characterisation/sitreach_hold.test.js`: "finds a steady 2.5 s hold and reports its median", "does not count a hold shorter than 2 s (1.8 s)", "does not count a slowly creeping reach (drift above 3.5 cm)", "takes the farthest of two valid holds", "breaks a hold at a gap in the data". `tests/result_reasons_page.test.js`, describe "sit and reach": "green with a reference, amber without one", "the rejections". Nothing tests `evalSitReach` on landmarks (mask fingertip, heel offset, knee-lift ratio, hand asymmetry); those values are supplied to the scorer as numbers.

**(f) Limits.** Not measured on real athletes. The sit-up and sit-and-reach athlete picker is the only protection against a helper in the picture. The fingertip comes from a 2D image, so an athlete not square-on to the camera gets a foreshortened reach. The scale without a reference comes from a tibia estimate; children's proportions differ (docs/VALIDATION.md, "Known risks"). The handbook's "tape between the legs, secured, not folded" cannot be checked. The reason text for `SITREACH_SITTING_STILL` says "hold your maximum reach for 1 to 2 s" while the rule is 2 s (message wording only).

---

### Test 4: Standing Vertical Jump (KHOJ Test 4, K-4.2 to K-4.11; ruling C21)

**(a) Where.** Per frame: `evalJump`. Scoring: `// ---------------- TEST 4: VERTICAL JUMP`. Pure helpers in `src/measure/verticalJump.js`: `isSideOn`, `sideOnShare`, `STANDING_REACH_*`, `SIDE_ON_MAX_SHOULDER_RATIO`, `MIN_SIDE_ON_SHARE`.

**(b) Maths.** The score is **jump reach minus standing reach**, both read at the raised fingertip (the index fingertip, landmark 19 or 20, of the arm that is raised above the shoulder by 22 per cent of the shoulder-to-ankle distance and has an elbow angle of at least 145 degrees). The same landmark is used for both readings, so a constant offset from the true middle fingertip cancels.

1. `cmPerPx` is the calibration reference, or `0.78 x refHeightCm / shToFootPx` (section 1).
2. A "floor" row is a running 75th percentile of the ankle row over +/-20 frames. The athlete is airborne when the ankle row is higher (smaller y) than floor by `liftThrPx = max(3.2 cm / cmPerPx, 0.026 x shToFootPx)`.
3. A candidate jump is an airborne run of at least 2 frames with at least 3 grounded frames before and 3 after, a floor difference between before and after of at most 6 cm, time above threshold at least 0.06 s and an implied flight of at most 0.75 s.
4. The apex of each of foot, hip and shoulder must rise by at least 3.5 cm (the foot clearance and the centre-of-mass rise, `0.55 x hipRise + 0.45 x shoulderRise`, by at least 3.8 cm).
5. **Standing reach** (`standingReachBefore`): within the 6 s before take-off, a run where the arm is up, the heels are down (ankle within 1.1 x the lift threshold of the floor) and the fingertip row moves by at most 3 cm for at least 1000 ms; its median row `stand.y`.
6. **Jump reach:** the fingertip row at the apex, the **mean of the two highest fingertip positions** (the median of the two smallest rows) between 2 frames before take-off and 2 frames after landing; at least 3 fingertip readings are required.
7. `jumpCm = (stand.y - apexTipY) x cmPerPx`. It must be between 3.5 and 130 cm.
8. Per recording the largest candidate `jumpCm` wins. A cross-check only: `crossDiffCm = jumpCm - footClearanceCm` must lie within -12 to +25 cm or the result is amber. The flight time (`flightSec`, from `sqrt(8h/g)`) is computed and reported in the method line but does **not** enter the score.

Worked example, **run through the real scorer** with `jumpFrames({})` (30 fps, 0.25 cm per px, a 0.5 s flight, tape reference): value **30.4 cm**, green. Hand check: a 0.5 s flight rises `g t^2 / 8 = 9.81 x 0.25 / 8 = 0.3066 m` = 30.66 cm, which is 122.6 px at 0.25 cm per px. The scorer reads the mean of the two highest fingertip frames: the apex frame at 122.6 px and its neighbour at about 120.4 px, mean 121.5 px = **30.38 cm** (hand; matches the run). So at 30 fps the apex is read about 0.27 cm (0.9 per cent) low on this synthetic jump, because the sampled frames straddle the apex. With a 0.6 s flight the run gives 44.0 cm (theory 44.1). With no tape reference the scale is estimated from age, and the same pixels give 28.8 cm and amber (`NO_TAPE_REFERENCE_AGE`).

**(c) Thresholds.**

| Rule | Value | Source |
|---|---|---|
| Score definition | jump reach minus standing reach | K-4.11, ruling C21 |
| From the spot, no shuffling or steps | hip drift over 30 cm between before and after is `VJ_RUNUP` (a foul) | K-4.7; the 30 cm is own design, inline |
| Standing reach hold | 1000 ms | `STANDING_REACH_HOLD_MS`, TUNABLES (matches the on-screen "hold 1 second") |
| Standing reach drift | 3 cm | `STANDING_REACH_MAX_DRIFT_CM`, TUNABLES |
| Standing reach recency | 6 s before take-off | `STANDING_REACH_MAX_BEFORE_JUMP_MS`, TUNABLES |
| Side-on | shoulder gap / shoulder-to-hip distance at most 0.55; at least 70 per cent of frames | `SIDE_ON_MAX_SHOULDER_RATIO`, `MIN_SIDE_ON_SHARE`, TUNABLES |
| Lift threshold, rise limits, floor difference, dt, flight cap, reach limits | 3.2 cm (and 2.6 per cent of shoulder-to-ankle), 3.5 and 3.8 cm, 6 cm, 0.06 s, 0.75 s, 3.5 to 130 cm | own design, inline |
| Camera bump | whole-picture tilt change over **4 degrees** in pitch or roll between 1 s before take-off and 0.5 s after landing (`VJ_PHONE_MOVED`) | own design, inline. `docs/MODEL_CARDS.md` and `docs/VALIDATION.md` say 1.5 degrees; the code says 4 (section 4) |
| Walked toward or away | shoulder-to-foot pixel size changes by more than 10 per cent between before and after (`VJ_MOVED_TOWARD_CAMERA`) | own design, inline |
| Countermovement | the hips must drop at least 4 cm in the 1.2 s before take-off (`VJ_NO_TAKEOFF`) | own design, inline |
| Cross-check band | -12 to +25 cm | own design, inline ("engineering guard, not a handbook rule" in the code) |
| Posture gate | shoulders, hips, knees and ankles visible at 0.45 | own design, inline |

**(d) Bands and reasons.** GREEN needs a measured reference, the cross-check within band and at least 70 per cent side-on frames. Amber reasons: `NO_TAPE_REFERENCE` (scale from the athlete's Height result), `NO_TAPE_REFERENCE_AGE` (from the age table), `CROSS_CHECK_DISAGREE`, `NOT_SIDE_ON`. Rejections, in the order the code chooses the one to report: `VJ_PHONE_MOVED`, `VJ_MOVED_TOWARD_CAMERA`, `VJ_NO_TAKEOFF` (all free retakes), `VJ_RUNUP` (foul), `VJ_NO_STANDING_REACH` (foul), `VJ_TIP_NOT_VISIBLE`, `VJ_REACH_NOT_ABOVE`, else `VJ_NO_JUMP`; gate `GATE_FULL_BODY`. Common caps: **fps need 30** (28.9 fps is capped, 29.0 is not; run), **CPU-only phone capped** (`POSE_ON_CPU`), short clip under 15 s, video quality.

**(e) Tests.** `tests/vertical_jump.test.js`: "a 0.5 s flight scores about 30.7 cm, within 2 cm, rated green...", "a longer flight scores more: 0.6 s is about 44 cm", "an arm that stretches 5 cm more than the body's own rise adds about 5 cm...", "the scale matters...", "an arm raised for 2 s before the dip is a standing reach", "an arm raised for only 0.3 s...is not", "an arm never raised is the same failure", "a person facing the camera (shoulder ratio 0.9) keeps the score but is rated amber...", "with no reference the scale comes from the athlete's height and the result is amber", "no knee bend before take-off...", "drifting 40 cm sideways is a foul...", "standing still scores nothing". `tests/measure/verticalJump.test.js`: the side-on and 1 s hold tests. `tests/result_reasons_page.test.js` describe "vertical jump" (every rejection and amber path, including the phone tilt and the walk toward the camera cases). `tests/measure/confidence.test.js` (fps and CPU caps). End to end with a scripted skeleton: `e2e/tests/pose-jump.spec.mjs` (read within a tolerance, never green without a tape, capped when facing the camera, no standing reach is a foul).

**(f) Limits.** Not measured on real jumps. The handbook has the athlete touch a chalked wall scale (K-4.3 to K-4.8); the app reads a fingertip from video, so it is exposed to fingertip landmark error at the apex, motion blur, and a hidden far-side arm (docs/VALIDATION.md). 30 fps can place the apex between frames (the page's `TX.limFps` says "a few cm low"; my synthetic run shows under 0.3 cm, but real motion blur is not modelled). All rejection numbers are unvalidated and "could reject real attempts" (VALIDATION.md). The scale without a tape reference depends on the 0.78 ratio and on a typed or tabulated height.

---

### Test 5: Standing Broad Jump (KHOJ Test 5, K-5.2 to K-5.8)

**(a) Where.** Per frame: `evalBroadJump`. Scoring: `// ---------------- TEST 5: STANDING BROAD JUMP`.

**(b) Maths.** All distances are horizontal pixels times `cmPerPx` (the reference, or `0.475 x refHeightCm / median leg length in pixels`, where the leg length is the mean of the left and right hip-to-ankle chains). Smoothed (3-frame median) hip x, ankle x, toe x, heel x and ankle spread are used.

1. Hip velocity per frame: `v = |dx hip| x cmPerPx / dt` (dt at least 16 ms). The jump impulse is the peak; take-off and landing are where the velocity stays at or above `max(35 cm/s, 25 per cent of the peak)` on each side.
2. Pre-jump window: the 12 frames before take-off; post-jump window: the 12 frames from landing. `dir = sign(hip end - hip start)`.
3. Rejections, in order: (i) `max(ankle travel, hip travel) < 25 cm` or hip travel under 20 cm: `BJ_NO_HORIZONTAL`; (ii) walked more than 25 cm in the frames before the pre-window, in the jump direction: `BJ_WALKUP` (foul); (iii) two-foot check: 90th-percentile ankle spread over 38 cm with under 2.2 cm vertical foot lift, or start spread over 26 cm, or end spread over 28 cm, or a peak hip speed under 55 cm/s: `BJ_TWO_FOOT` (foul); (iv) after landing, the rear ankle moved back more than 15 cm: `BJ_STEPPED_BACK` (foul).
4. **Score** = from the **lead toe** at take-off to the **rear-most heel** at landing, along the jump direction: `jumpCm = max(0, (landHeelX - startToeX) x dir x cmPerPx)`, using the median over the pre-window of the more forward of the two toes, and the median over the post-window of the more rearward of the two heels (K-5.7: "nearest point of contact, back of the heels").
5. A sanity band only: `centerTravelCm = 0.6 x ankle travel + 0.4 x hip travel`; the score should be between 0.65 and 1.05 of it, else amber with `TRAVEL_DISAGREE`.

Worked example, **run through the real scorer** (`tests/result_reasons_page.test.js` frame builder: a 600 px jump from x = 200 to 800 px, lead toe 20 px in front of the ankle, rear heel 15 px behind it, 0.25 cm per px tape): **141.3 cm**, green (audit: toe to heel 141.25, travel 150). Hand check: lead toe at take-off 200 + 20 = 220 px; rear heel at landing 800 - 15 = 785 px; (785 - 220) x 0.25 = **141.25 cm** (matches). Without a tape, with a 16-year-old male age-table height of 167 cm and a 300 px leg: 0.475 x 167 / 300 = 0.2644 cm per px, giving 565 x 0.2644 = 149.4 cm (hand, matches the run), amber `NO_TAPE_REFERENCE_AGE`: the same pixels give an 8 cm different answer, which is why no reference means amber.

**(c) Thresholds.** All **own design, inline** except the rule definitions: two-foot take-off and landing (K-5.3, K-5.4), distance to the back of the heels (K-5.7), no falling backward (K-5.4). Numbers: 25 and 20 cm minimum travel, 25 cm walk-up, 38, 26, 28 cm spread, 2.2 cm lift, 55 cm/s, 15 cm step-back, 35 cm/s and 25 per cent velocity thresholds, travel band 0.65 to 1.05. Posture gates: ankle at least 0.55 torso lengths below the hip; shoulder width over 0.46 and hip width over 0.28 of the torso length means facing the camera (`GATE_TURN_SIDEWAYS`); landmark visibility 0.40.

**(d) Bands and reasons.** GREEN needs a measured reference and the travel band. Amber: `NO_TAPE_REFERENCE`, `NO_TAPE_REFERENCE_AGE`, `TRAVEL_DISAGREE`. RED: `BJ_NO_HORIZONTAL` (free retake), `BJ_WALKUP`, `BJ_TWO_FOOT`, `BJ_STEPPED_BACK` (fouls), gates `GATE_BJ_NOT_UPRIGHT`, `GATE_TURN_SIDEWAYS`, `GATE_FULL_BODY_SIDE`. Common caps: fps need 30, CPU-only phone capped, short clip under 15 s.

**(e) Tests.** `tests/result_reasons_page.test.js`, describe "standing broad jump": "green with a tape reference; amber without one and when the toe and heel points disagree with the body's travel", "the rejections, the fouls counting as attempts". `tests/calibration_page.test.js`: "the Broad Jump takes a fresh reference", "the Broad Jump is rated green only with a reference: no reference means amber". `tests/measure/confidence.test.js` for the caps. The per-frame toe and heel landmarks are not tested; the tests feed `toeX`, `heelX` and so on directly.

**(f) Limits.** Not measured on real jumps. The heel landmark (29, 30) on a landing in sand or on a mat can be hidden or drift; the scorer uses medians over 12 frames after landing, so a slow settle, a fall, or the athlete walking out of frame contaminates it. A 2D camera sees only the horizontal component, so a camera not perpendicular to the jump line misreads the distance. The handbook sand pit and tape (K-5.1) are replaced by a floor reference in the frame. TUNABLES lists the broad-jump rules as "not yet named constants".

---

### Test 6: Backward Overhead Medicine Ball Throw (KHOJ Test 6, K-6.2 to K-6.11)

**(a) Where.** Detection: `ballGeom`, `ballBlobs` (ios/iphone-pwa/index.html). Tracking and landing: `ballAnalyze(fr, L)`. Scoring: `// ---------------- TEST 6: MEDICINE BALL THROW`. This test uses no pose model.

**(b) Maths.** The assessor taps the throw line and a marker on the ground, and chooses the marker's distance `refM` along the tape. In frame-width units, `pxm = |refX - lineX| / refM` (frame widths per metre); the ball is assumed 22 cm across (`diam = 0.22 x pxm`).

1. A background picture is learned while idle and frozen at recording start; a pixel is foreground when it differs from the background by more than 28 grey levels (either way). Connected foreground blobs between `0.2 x` and `4 x` the ball's area (floor of 4 and 40 px), with a width-to-height ratio between 0.35 and 2.8 and a fill of at least 0.35, are ball candidates. The throw zone (1.2 m past the line on the throwing side) is excluded, so the thrower is not tracked. More than 30 per cent of pixels changing in a frame discards the frame (a scene change).
2. Blobs are linked frame to frame into tracks (gate = `20 m/s x frame time x pxm + 2 diameters`, up to 4 missing frames, and a candidate may not move backward by more than half a diameter). The ball is the track with at least 4 points whose progress along the lane is at least 0.8 m and with the largest `points x progress`.
3. The ground line `G(x)` runs through the two tapped ground points. The landing is the first track point (after the first) whose blob bottom `y1` is at or below `G(x) - 0.3 diameter` and which is not rising by more than 0.2 diameter. The landing x is interpolated linearly between that point and the previous one where `y1 - G` crosses zero (clamped to the two points). Distance `m = (xLand - lineX) x dir / pxm`. It must lie between 1.2 m and 25 m. The stored value is `round(m x 100)` cm (K-6.11 asks metres and cm, shown as metres and cm by `fmtV`). Distance is "release point to first ground contact" in the handbook (K-6.10); the app measures from the tapped throw line, not the release point.

Worked example, **run through the real scorer** on a synthetic ball (`tests/result_reasons_page.test.js` builder: line at x = 0.10, marker at 0.50 with `refM` = 4 m, ground at y = 0.80, ball centre ending at x = 0.45, 30 fps): **342 cm**, green. Hand check: the naive answer, (0.45 - 0.10) / 0.10 = 3.50 m, is not what is read, because the landing is when the ball's bottom edge reaches the ground line, which happens at ball-centre x = 0.4419 on the first frame past the tolerance (frame 35: y1 = 0.7973, which is at or below 0.80 - 0.0066), and the interpolation clamps to that frame: (0.4419 - 0.10) / 0.10 = **3.42 m** (hand; matches 3.419 in the run). A continuous-time calculation would give about 3.44 m, so this synthetic case reads about 1.6 cm short of the true edge contact and 8 cm short of the ball-centre path end. `docs/MODEL_CARDS.md` states synthetic landings are within 1 to 6 cm; it is the team's own synthetic check.

**(c) Thresholds.** Rule: distance to where the ball first lands (K-6.10), ball weight from the profile (`ballKg`: male 2 kg, female 1 kg under KHOJ, K-6.5; not used in the measurement). Own design, inline (TUNABLES "ball tracker's blob sizes"): 22 cm ball diameter assumed, area 0.2 to 4 times, pixel threshold 28, 1.2 m throw zone, 0.8 m minimum progress, 4 points, 0.3 diameter landing tolerance, 1.2 to 25 m range, 30 per cent scene change, first 8 frames median foreground over 15 per cent means the phone or lighting moved. `beyond = m > 1.6 x refM`; `sparse = landing index under 4 or a gap of more than 2 frames at the landing`.

**(d) Bands and reasons.** GREEN unless any of: the ball landed beyond 1.6 times the marker distance (`BALL_BEYOND_MARKER`, the scale is extended past the marker), tracking was sparse near the landing (`BALL_SPARSE_TRACKING`), the analysis took over 45 ms a frame (`FRAME_TIME_HIGH`), or the phone was hand-held (`HAND_HELD`). RED, all free retakes: `LINES_NOT_SET_BALL`, `RECORDING_TOO_SHORT_BALL` (under 10 frames), `SCENE_CHANGED`, `BALL_NOT_SEEN` (not tracked beyond 1.2 m of the line), `BALL_NO_LANDING`, `BALL_DISTANCE_NOT_REALISTIC`. Common caps: fps need 25, short clip under 15 s.

**(e) Tests.** `tests/result_reasons_page.test.js`, describe "medicine ball": "green, then each cause of amber on its own" and "the rejections". Nothing else in `tests/` pins the ball tracker on its own; `ballBlobs` (image processing on real pixels) is not covered by a unit test that I found.

**(f) Limits.** Not measured on real throws (docs/MODEL_CARDS.md section 3). The reading is in the image plane: a landing well off the tape line is mis-scaled, there is no perspective or lens correction, and a ball that does not stand out from the ground or sky is not seen. The camera must see the whole flight. A bystander in the lane breaks the track. The 22 cm diameter is an assumption for both the 1 kg and 2 kg balls. The thrower is excluded only by the 1.2 m zone.

---

### Test 7: 30 m Run (KHOJ Test 7, K-7.2 to K-7.10; ruling C48)

**(a) Where.** Pure: `sprintAnalyze` and `sprPrelude`, `camMove`, `HANDHELD_PCT` in `src/measure/motionTiming.js`; the torso finish in `src/measure/sprintFinish.js` (`torsoMidX`, `pickAthleteByMotion`, `wantPose`, `torsoCrossing`, `refineFinish`, `finishAudit`). Scoring: `// ---------------- TEST 7: 30 M RUN`.

**(b) Maths.** Frames are `{t, e, n, cx, gm}`: `e` the share of pixels that changed, `n` changed cells, `cx` the motion centre across the frame (0..1), `gm` the global motion. The coach taps `startX` and `finishX` (fractions of the frame width, at least 0.2 apart).

- **Noise floor.** Over the first `nb = max(8, min(24, 0.15 x n))` frames: `b0 = median(e)`, `mad = median(|e - b0|)`; `hi = b0 + max(5 x mad, 0.0004)` (start threshold), `lo = b0 + max(2.5 x mad, 0.00015)`. If the median `gm` of those frames exceeds 8 the phone is not steady (`PHONE_NOT_STEADY`).
- **Start.** The first frame `i0` with `e > hi` for 3 consecutive frames, `n >= 6`, and a motion centre within 0.2 of the start line. The start `startT` walks back from `i0` to where `e` first rose above `lo`, bridging gaps of up to 2 frames (K-7.7: first movement).
- **Approximate finish.** The first frame whose motion centre (the median of three frames) has passed `finishX`, linearly interpolated: `motionFinishT`.
- **Torso finish (C48, K-7.8).** The pose model is read only around the crossing (`wantPose`: from 650 ms before the motion centre is predicted to reach the line to 650 ms after). In `torsoCrossing`, using frames with a torso x `tx` (the middle of the shoulder centre and the hip centre, both landmark pairs visible at 0.5 or better) within 750 ms (500 + 250) of `motionFinishT`, find the two consecutive frames that bracket the line, at most 250 ms apart, with the crossing not undone on the next frame, and interpolate `t = t_a + (lineX - tx_a)/(tx_b - tx_a) x (t_b - t_a)`. If that is within 650 ms of the motion crossing it is used (`finishSource = "pose"`), else the motion crossing stands in (reasons below). With two people in view, the athlete is the person whose torso is nearest the motion centre.
- `time = (finishT - startT) / 1000`.

Worked example, **run through the real `sprintAnalyze`** (`gen.js`: `motionFrames` at 30 fps, runner `overrunAt({T: 5, lead: 0.02})`, standing still behind x = 0.10 for 2 s, torso moving linearly from 0.10 to 0.90 in 5 s; pose on frames between 6.2 s and 7.7 s): `time = 5.000 s`, `finishSource = pose`, 43 pose frames, the torso crossing 125 ms after the motion centre's (`finishDeltaMs = 125`). Hand check: the torso crosses x = 0.90 at 2 + 5 = 7.000 s (matches), and the motion centre is generated 0.02 frame widths ahead of the torso, which at 0.16 frame widths per second is 0.125 s earlier, at 6.875 s (matches the run). Without pose frames the same clip reads **4.875 s** (the motion centre stands in) and the page marks it amber with `FINISH_FROM_MOTION_CENTRE`.

**(c) Thresholds.**

| Rule | Value | Source |
|---|---|---|
| Distance | 30 m, lines at least 0.2 frame widths apart | K-7.2 |
| Start | first movement | K-7.7, C48 |
| Finish | torso reaches the finish line | K-7.8, C48 |
| Pose window | +/-500 ms | `POSE_WINDOW_MS`, owner decision 2 Dec (TUNABLES "decided") |
| Pose lead and trail | 650 ms each | `POSE_LEAD_MS`, `POSE_TRAIL_MS`, TUNABLES |
| Landmark visibility | 0.5 | `POSE_MIN_VISIBILITY`, TUNABLES |
| Max gap between bracketing pose frames | 250 ms | `POSE_MAX_GAP_MS`, TUNABLES |
| Max pose-versus-motion disagreement | 650 ms | `POSE_MAX_DISAGREE_MS`, TUNABLES |
| Hand-held | 0.4 | `HANDHELD_PCT`, TUNABLES |
| Start and noise thresholds (5 x MAD, floor 0.0004, 3-frame rule, 0.2 start window, shake 8) | as above | own design, inline (TUNABLES "not yet named") |
| Green conditions | frame time at most 40 ms, tracking gaps (frames with fewer than 4 changed cells between start and finish) at most 6, start-signal ratio (peak energy in the 30 frames after the start divided by `hi`) at least 1.5 | own design, inline |
| Realistic time | 2.5 to 20 s | own design, inline (not in TUNABLES) |

**(d) Bands and reasons.** GREEN only if all of: torso finish, frame time at most 40 ms, at most 6 gaps, start ratio at least 1.5, not hand-held. Otherwise AMBER with one reason per failed condition: `FINISH_FROM_MOTION_CENTRE` (with the sub-reason: `no_pose` the pose AI was not read near the line, `too_few` fewer than two pose frames, `no_crossing` the torso not seen on both sides, `gap` frames too far apart, `disagree` more than half a second from the motion crossing), `FRAME_TIME_HIGH`, `TRACKING_GAPS`, `START_SIGNAL_WEAK`, `HAND_HELD`. RED, all free retakes: `LINES_NOT_SET_SPRINT`, `RECORDING_TOO_SHORT_SPRINT` (under 20 frames), `PHONE_NOT_STEADY`, `NO_START`, `NO_FINISH`, `TIME_NOT_REALISTIC`. Common caps: fps need 25 (a 20 fps run reads 5.00 s and is amber with `FRAME_TIME_HIGH`; run), short clip under 10 s.

**(e) Tests.** `tests/characterisation/motion.test.js`, describe "30 m run (sprintAnalyze) on a runner with a known time" (reads each time within a few frames, "pinned value for the 5.0 s case", "works when the runner goes right to left", "rejects lines that are not set or too close together", "rejects a recording that is too short", "reports no finish when the runner never reaches the line", "reports no start when nothing moves near the start line"). `tests/measure/sprintFinish.test.js`, every describe (`torsoMidX`, `pickAthleteByMotion`, `wantPose`, `torsoCrossing`, `refineFinish`, `sprintAnalyze with the pose (30 m)`, including the property test "is within a frame of the truth for any speed and any lead of the motion centre"). `tests/sprint_page.test.js`, describe "30 m result". `tests/result_reasons_page.test.js`, describe "timed runs" ("30 m: green with the torso at the line...", "slow analysis...", "the rejections"). `tests/sprint_summary.test.js` and `tools/validation/sprint_check.mjs` (the local script that prints numbers for the team's real clips). End to end: `e2e/tests/camera-sprint.spec.mjs` (a synthetic clip through the fake camera).

**(f) Known limits.** KI-002: the torso finish has **not** been compared with a stopwatch or gates on real clips; rows C48, K-7.8 and U-AI.21 stay Partly. The start is the first visible movement and can be picked up one or two frames late, so a time can read slightly short (the page's `TX.limSprint`, and VALIDATION.md "Known risks"). Resolution is one frame (about 33 ms at 30 fps). Another person or vehicle moving in view moves the motion centre (MODEL_CARDS section 2). The torso is the middle of the shoulder and hip centres, not the handbook's "vertical line of the torso"; for an athlete seen at an angle to the track the line geometry is not corrected for perspective.

---

### Test 8: 4 x 10 m Shuttle Run (KHOJ Test 8, K-8.3 to K-8.8; ruling C22)

**(a) Where.** `shuttleAnalyze` and `vertexTime` in `src/measure/motionTiming.js` (same prelude as the 30 m, `sprPrelude`); the last crossing is refined by `refineFinish` in `src/measure/sprintFinish.js`. Scoring: `// ---------------- TEST 8: 4 x 10 M SHUTTLE RUN`. Legs shown through `src/export/legs.js`.

**(b) Maths.** The athlete is followed by the motion centre. With `p = (cx - startX) / (finishX - startX)` (0 at the start line, 1 at the far line) the code runs a state machine over frames after the start:

| Phase | Enter when | Event |
|---|---|---|
| 0 to 1 | `p >= 0.88` | near the far line, begin collecting points |
| 1 to 2 | `p <= 0.7` | left the far line: first turn mark = middle of the time spent within 3 per cent of the extreme (`vertexTime`, `VERTEX_BAND` = 0.03 of the course) |
| 2 to 3 | `p <= 0.15` | near the start line |
| 3 to 4 | `p >= 0.3` | left it: second turn mark (extreme in the other direction) |
| 4 to 5 to 6 | `p >= 0.88` then `p <= 0.7` | third turn mark |
| 6 to 7 | `p <= 0` | last crossing of the start line, interpolated: the clock stops |

If the machine does not reach the end, the result is `SHUTTLE_TURNS` with the number of lengths seen. The four legs are the gaps between `[startT, mark1, mark2, mark3, finishT]`, so they add up to the total exactly. The finish is then refined with the torso crossing of the start line, as in the 30 m run. `time = (finishT - startT) / 1000`.

Worked example, **run through the real `shuttleAnalyze`** (`shuttleAt({leg: 2.7})`, a triangle wave, 30 fps): legs `[2.7, 2.7, 2.7, 2.7]`, total **10.80 s** (hand: 4 x 2.7 = 10.8; matches). With legs 2.4, 2.9, 2.6, 3.1 the run reads 2.417, 2.883, 2.600, 3.100 and total 11.00 (hand total 11.0; matches), within 0.02 s of each leg here.

**(c) Thresholds.** Handbook: the 10 m course (K-8.1), out and back, touching the line with one hand, repeated, the fourth run crossing the start line, 40 m in all (K-8.3 to K-8.6), one attempt (K-8.8, ruling C22). The handbook has two athletes at once (K-8.2); the app times one athlete at a time (the app's guide text). Own design, inline: phase thresholds 0.88, 0.7, 0.15, 0.3; realistic time 7 to 30 s; shuttle uses the same start noise rules as the 30 m. `VERTEX_BAND` 0.03: TUNABLES. Known accuracy of the turn method: KI-001.

**(d) Bands and reasons.** **Always AMBER** with `SHUTTLE_LINES_UNVERIFIED` (touching the lines cannot be verified from video), plus `FINISH_FROM_MOTION_CENTRE` when the torso was not read and `HAND_HELD` when the phone moved. The shuttle never reports `TRACKING_GAPS` or `START_SIGNAL_WEAK`. RED: `LINES_NOT_SET_SHUTTLE`, `RECORDING_TOO_SHORT_SHUTTLE`, `PHONE_NOT_STEADY`, `NO_START`, `SHUTTLE_TURNS`, `TIME_NOT_REALISTIC` (outside 7 to 30 s). Common caps: fps need 25 (irrelevant to an amber result), short clip under 15 s.

**(e) Tests.** `tests/measure/motionTiming.test.js`, describe "shuttle legs" (all seven titles, including "the four legs add up to the total exactly (to rounding)", "still reads a short or noisy turn: a runner who stops 5 percent short of each line", "legs are right at any start delay and run direction (property)"). `tests/characterisation/motion.test.js`, describe "4 x 10 m shuttle (shuttleAnalyze)". `tests/measure/sprintFinish.test.js`, describe "shuttleAnalyze with the pose (last crossing of the start line)". `tests/sprint_page.test.js` and `tests/situps_page_wiring.test.js`, describes "shuttle result". `tests/legs.test.js`. `tests/result_reasons_page.test.js`, "shuttle: always amber..." and "shuttle: the rejections".

**(f) Known limits.** KI-001: a leg can be off by up to 0.13 s when two neighbouring legs differ a lot (1.8 s next to 4.5 s, not a time anyone runs 10 m in); realistic legs of 2.0 to 3.6 s are within 0.12 s on synthetic data. KI-002 applies to the final crossing. The turn is inferred from the motion centre reversing, not from a hand touching the line, so a short turn (not reaching the far line) can still pass if `p` reaches 0.88. Handbook "two athletes at once" is not supported.

---

### Test 9: Sit-ups (KHOJ Test 9, K-9.1 to K-9.17)

**(a) Where.** Posture gate per frame: `evalSitUps` in `src/measure/situps.js` (also decides the athlete when two people are in view with `pickAthlete` in the page). Counting: ONE state machine, `newSitUpCount`, `stepSitUpCount`, `judgeRep`, `sitUpResult`, `scoreSitUpFrames` in `src/measure/situpCounter.js`, used frame by frame live (`#liveRepCount`, KI-008) and again for the final score, so live and final cannot disagree. Scoring entry: `// ---------------- TEST 9: SIT-UPS`, which asks `rules(athlete).sitUpWindowSec` (45 s under KHOJ, K-9.11; the Concept Note profile gives 30 s under 12 and 45 s from 12, and needs the age). The audible "ready" at 1.5 s and "go" at 3.5 s after pressing Start (`READY_AT_MS`, `GO_AT_MS` in `src/core/cues.js`, TUNABLES, own design) set `goMs`.

**(b) Maths.** Per frame, from the better-seen side chain (shoulder, hip, knee, ankle at visibility 0.38), in pixels:

- `torsoDeg = atan2(max(0, hip.y - shoulder.y), |shoulder.x - hip.x|)`: the angle of the shoulder-to-hip line above the horizontal (0 = flat on the back, 90 = sitting upright);
- `hipDeg` = angle at the hip between shoulder and knee; `kneeDeg` = angle at the knee between hip and ankle;
- `elbowKnee` = distance from the elbow to the knee divided by the thigh (hip to knee) length;
- `wristEar` = the smaller of wrist-to-ear and wrist-to-nose distances, divided by the torso length (hands at the neck are small);
- a frame is rejected as standing when the ankles are more than 0.70 of the leg length vertically below the hip (`GATE_SITUP_STANDING`, a wrong exercise).

Worked example for the angles, **run through the real `evalSitUps`** and checked by hand on a synthetic skeleton (720 x 1280 frame; `LYING_FLAT`: shoulder (0.22, 0.66), hip (0.40, 0.66), knee (0.52, 0.54), ankle (0.60, 0.66)): shoulder and hip are on the same row, so `torsoDeg = 0` (hand: atan2(0, 129.6) = 0). The vectors from the hip are to the shoulder (-129.6, 0) and to the knee (86.4, -153.6), whose lengths are 129.6 and 176.2, so `cos = -86.4 / 176.2 = -0.490`, `hipDeg = 119.4` degrees (hand; run gives 119.36). The knee angle between (-86.4, 153.6) and (57.6, 153.6) is 49.9 degrees (hand: cos = 18616 / 28912 = 0.644; run gives 49.91). Flat needs torso at most 28 and hip at least 104: yes. `CURLED_UP` gives torso 74.3 and hip 49.7 degrees, which is the curl state (torso at least 46 and hip at most 90).

The counter is a three-state machine (`WAIT`, `DOWN`, `UP`) on 3-frame-median-smoothed angles:

1. Nothing before `goMs` counts and a rep begun before it is ignored (K-9.9). A frame later than `goMs + window` ends the set (K-9.11), even a frame with no usable pose; a frame exactly on the end is inside. A rep still in progress at the stop is listed (`REP_IN_PROGRESS`) but not counted, and is not a foul.
2. **Flat** = `torsoDeg <= 28` and `hipDeg >= 104`. **Top of the curl** = `torsoDeg >= 46` and `hipDeg <= 90`. The rise starts when the torso exceeds 32 degrees. A rep **ends when the athlete is flat again** after having reached the top (K-9.8, rule 2c).
3. At the end the rep is judged (`judgeRep`), and each foul voids only that rep (K-9.16):
   - **2a** (K-9.13): median `wristEar` over the rep greater than 0.85 (the hands left the neck);
   - **2b push-off** (K-9.15): during the rise the elbow, after reaching its highest point, dropped back down by more than 25 per cent of the torso length;
   - **2b partial curl**: the torso range in the rep under 24 degrees;
   - **2b elbows not to the knees** (K-9.7): the smallest `elbowKnee` in the up phase over 0.68;
   - **2c** (K-9.14): at the end of the rep the elbow is still more than 55 per cent of the torso length above its median flat-on-the-floor height.
4. **Knee angle** (K-9.4, "less than 90 degrees"): per rep the 85th percentile of the smoothed knee angle; the set's knee is the largest over counted reps and the first flat frame. Over 90 degrees makes the **set amber** with the measured angle (`KNEE_OVER`); it **never cancels a rep** (owner answer of 30 Nov, matrix rows U-ANS.16 and U-ANS.17).

Worked example, **run through the real scorer** (`situpFrames({seconds: 50})`: one sit-up every 2.0 s, torso 8 to 62 degrees, hip down to 70, knee 80, 30 fps, 45 s window): **22 reps**, green. Hand check: with a 2 s period each rep ends when the athlete is flat again at about 2k seconds, so reps 1 to 22 end by 44 s and the 23rd would end near 46 s, after the 45 s window, so it is listed as `REP_IN_PROGRESS` and not counted (the run's audit ends with exactly that line). First rep audit: flat 8 degrees, curl 61.85 degrees (the 62 degree peak after smoothing), knee 80. With a 30 s window the same frames give 15 (the 15th ends exactly at 30.0 s and counts). With the knee at 150 degrees: 22 reps, amber `KNEE_OVER`. With the wrist ratio at 1.3 on every rep: 0 valid reps, RED `SITUP_ALL_FOULED`.

**(c) Thresholds.** All are named constants in `src/measure/situpCounter.js` and cite the handbook (TUNABLES: "come from the handbook's wording with margins for pose noise", tuned from pilot footage):

| Constant | Value | Source |
|---|---|---|
| `FLAT_TORSO_MAX_DEG`, `FLAT_HIP_MIN_DEG` | 28 degrees, 104 degrees | K-9.2 start position, with margin for pose noise |
| `TOP_TORSO_MIN_DEG`, `TOP_HIP_MAX_DEG` | 46, 90 | K-9.7 |
| `RISE_START_TORSO_DEG` | 32 | own design (times the push-off check) |
| `MIN_CURL_RANGE_DEG` | 24 | K-9.7 |
| `ELBOW_KNEE_MAX_RATIO` | 0.68 of thigh length | K-9.7 |
| `WRIST_EAR_MAX_RATIO` | 0.85 of torso length | K-9.13 |
| `PUSHOFF_DROP_RATIO` | 0.25 of torso length | K-9.15 |
| `ELBOW_FLAT_TOLERANCE_RATIO` | 0.55 of torso length | K-9.14 |
| `KNEE_AMBER_DEG` | 90 | K-9.4, owner answer of 30 Nov |
| `MIN_TORSO_PX` | 40 px | guard against a tiny torso |
| Window | 45 s (KHOJ) | K-9.11, `src/protocol/profiles.js` |
| `READY_AT_MS`, `GO_AT_MS` | 1500, 3500 ms | TUNABLES, own design |
| `TIME_EPS_MS` | 1e-6 ms | rounding allowance, not a tuning value |

Not checked by the app: heels within 30 cm of the buttocks (K-9.3), partner holds the feet (K-9.6), elbows squarely on the surface at the start (K-9.5) other than through the 2c rule.

**(d) Bands and reasons.** GREEN when at least one rep counted and the set's knee angle is at most 90 degrees. AMBER with `KNEE_OVER` otherwise. RED (`rejectKind` follows the code): `SITUP_AGE_NEEDED` (Concept Note profile without age), `SITUP_NO_FRAMES` ("go" never reached or no usable frame after it; a free retake), `SITUP_NEVER_FLAT`, `SITUP_NO_CYCLE`, `SITUP_ALL_FOULED` (foul); per-rep audit codes `REP_VALID`, `REP_VALID_KNEE_OVER`, `REP_FOUL` (with the foul parts `FOUL_2A`, `FOUL_2B_PUSHOFF`, `FOUL_2B_PARTIAL`, `FOUL_2B_KNEES`, `FOUL_2C`), `REP_IN_PROGRESS`; gates `GATE_SITUP_SIDE_PROFILE`, `GATE_SITUP_STANDING`. Common caps: fps need 10 (8 fps is capped, 10 is not), short clip under 30 s.

**(e) Tests.** `tests/measure/situpCounter.test.js`: every describe ("counting a clean set" including "counts 22 reps of the 2.0 s set in the 45 s window, rated green", "survives +-4 degrees of angle noise", "gives the same count at 15, 24, 30 and 60 frames per second"; "the count starts on 'go' (K-9.9)"; "the window ends the set (K-9.11)"; "knees over 90 degrees are flagged amber and never cancel a rep"; "fouls void only the rep they belong to (K-9.16)" with one test per foul 2a, 2b (three kinds) and 2c; "an aborted rise does not foul the next good rep"; "a set that cannot be counted says why"; "the live count and the final count are one machine"; "purity"; "properties"). `tests/characterisation/situps.test.js`: posture gate per frame (flat, curled, standing, sitting, legs straight, rotated picture) and "final sit-up scoring". `tests/situps_page_wiring.test.js` (the cues, "go" time, stop, live count in a status region, KI-008). `tests/cues.test.js`. `tests/result_reasons_page.test.js`, describe "sit-ups". End to end with a scripted skeleton: `e2e/tests/pose-situps.spec.mjs` (clean reps counted exactly, live and in the result; reps with hands off the neck not counted).

**(f) Known limits.** Not measured on real athletes, so the angles, ratios and fouls are not tuned on footage (the largest unknown: elbow and wrist landmarks while the athlete is on the floor and the hands are behind the head, which are often hidden or noisy). The angles are 2D projections, valid only side-on. Another person (the partner holding the feet) is in view; `pickAthlete` chooses the person closest to lying flat. Rule 2c depends on the elbow landmark's height relative to a running median of the flat elbow height, which a camera change of angle shifts. Heels-to-buttocks and the partner's hold are not checked. `docs/HANDBOOK_COMPLIANCE.md`, `docs/LLD.md`, `docs/REQUIREMENTS_CHECKLIST.md` and `docs/VALIDATION.md` still describe a 100 degree knee limit and a window from the first valid frame; the code uses 90 degrees (amber only) and "go" (section 4).

---

### Test 10: 800 m Endurance Run (KHOJ Test 10, K-10.2 to K-10.8; rulings C19, C38)

**(a) Where.** `enduranceAnalyze` in `src/measure/motionTiming.js`. Scoring: `// ---------------- TEST 10: 800 M ENDURANCE RUN`. Recording limit: `ENDURANCE_HARD_STOP_SEC` in `src/protocol/limits.js`.

**(b) Maths.** One fixed phone watches one line (start and finish, `lineX`). The coach picks the lap length: 400 m (2 laps) or 200 m (4 laps); `laps = 800 / lapM`.

1. The start is found as in the 30 m (first movement, `sprPrelude`, a single line).
2. The running direction is away from the side the athlete starts on. A crossing event happens when the motion centre goes from at least 0.03 frame widths behind the line (the arming condition) to the line or beyond, interpolated in time.
3. Events earlier than **8 s** after the start are dropped (the start departure). If fewer than `laps` events remain: `RUN_LAPS_SEEN` with the count seen.
4. `finishT` is the `laps`-th event; the lap times are the differences of the marks (the first lap includes the departure). `uneven` is true when the longest lap is over 1.8 times the shortest, or, with more than one lap, when any lap after the first is under 20 s.
5. `time = (finishT - startT) / 1000` s; shown as minutes and seconds (K-10.7).

Worked example, **run through the real `enduranceAnalyze`** (`lapsAt({lapSeconds: 90})`, fixed phone, the athlete in view for about 4 s around each pass of the line, 30 fps): two laps of 90 s read as **180.0 s**, lap times `[90, 90]`, not uneven (hand: 2 x 90 = 180; matches). With `lapM: 200` and 45 s laps, four laps read 180.0 s as `[45, 45, 45, 45]`.

**(c) Thresholds.** Distance 800 m (K-10.5; the Concept Note profile gives 1.6 km for 12 and over, `src/protocol/profiles.js`), one attempt (K-10.6), the stopwatch replaced by the video (K-10.7), recording stops itself at 17 minutes (ruling C38; the Concept Note's 900 s is kept in `ENDURANCE_CONCEPT_NOTE_MAX_SEC`). Minimum clip 120 s. Own design, inline: departure window 8 s, arming 0.03, 1.8 times lap ratio, 20 s lap floor, realistic time 80 to 1020 s, frame time at most 40 ms and start ratio at least 1.5 for green, `HANDHELD_PCT`.

**(d) Bands and reasons.** GREEN only if the laps are even, frame time is at most 40 ms, the start ratio is at least 1.5 and the phone is steady. AMBER reasons: `LAPS_UNEVEN`, `FRAME_TIME_HIGH`, `START_SIGNAL_WEAK`, `HAND_HELD`. RED (free retakes): `LINES_NOT_SET_RUN`, `RECORDING_TOO_SHORT_RUN`, `PHONE_NOT_STEADY`, `NO_START`, `RUN_LAPS_SEEN`, `TIME_NOT_REALISTIC_RUN` (outside 80 to 1020 s). Common caps: fps need 15, short clip under 120 s. There is no torso-at-the-line pose refinement for this test; the motion centre alone stops the clock.

**(e) Tests.** `tests/characterisation/motion.test.js`, describe "800 m run (enduranceAnalyze), one line, laps counted by crossings" ("2 laps of 400 m at 90 s a lap read as about 180 s", "4 laps of 200 m at 45 s a lap read as about 180 s", "asks for more recording when fewer laps than needed were seen"). `tests/result_reasons_page.test.js`, "800 m: green with even laps; amber when uneven, slow or hand-held", "800 m: the rejections". `tests/protocol/limits.test.js`, "the endurance run hard-stops at 17 minutes (C38), not at the Concept Note's 15" and "the endurance run warns 102 s before the 17 minute stop and stops at 1020 s". `tests/situps_page_wiring.test.js`, "the endurance run's hard stop is the 17 minutes of ruling C38...".

**(f) Known limits.** Not measured on real runs. Only the finish crossing of the last lap is timed, so a run where the athlete is hidden by other runners or leaves the view near the line gives `RUN_LAPS_SEEN`. Several athletes starting together (the handbook figure, K-10.8) are not separated: the app times one athlete at a time. The first-lap departure rule assumes the athlete crosses the line within 8 s of the first movement. The motion centre (not the torso) stops the clock, which is a lag of a fraction of a second on a 3 to 4 minute run, small against the target in `targets.js` (10 s, a production goal), but unmeasured.

---

## 3. Checklist: what to verify by hand on real footage

Use a local script that prints numbers (never an image of a person). Each line names the number to compare.

### Counting

- [ ] **Sit-up reps.** Two people count valid reps from the clip independently, with fouls marked and the rule (2a, 2b, 2c) written down. Compare with `audit` (`REP_VALID`, `REP_FOUL`, `REP_IN_PROGRESS`) and `value`. Disagreement by rep, not only by total.
- [ ] A rep that is begun before "go" or still going up at 45 s must not be counted. Confirm the cue time (`meta.goMs`) matches the sound on the clip.
- [ ] **Fouls.** For every `REP_FOUL`, check the foul is real: hands off the neck (2a, ratio 0.85), elbow push-off (2b, drop over 25 per cent of torso length), partial curl (range under 24 degrees), elbows not at the knees (0.68 of thigh), elbows not back flat (2c, 55 per cent of torso length). Also look for fouls the app cannot see: heels over 30 cm from the buttocks, partner not holding the feet.
- [ ] Two people in view: the app followed the athlete, not the partner (`pickAthlete`).
- [ ] **Laps.** 800 m: the number of line crossings after the first 8 s equals the laps needed; none was a runner other than the athlete.
- [ ] **Shuttle lengths.** Four lengths seen; the leg times add to the total; the far-line touches happened (the app cannot see them: that is why the result is always amber).
- [ ] **Jump attempts.** Which candidate jump was picked when more than one airborne run is in the clip (the largest wins); a hop or a walk is not a candidate.

### Angles

- [ ] **Torso angle (sit-ups).** Flat at 28 degrees or less, curl at 46 or more: compare `torsoDeg` per frame with an angle measured by hand on the same frame, side-on. Check the camera is perpendicular to the athlete; a 2D projection is only correct side-on.
- [ ] **Hip angle.** Flat 104 or more; top 90 or less.
- [ ] **Knee angle.** Sit-ups at most 90 degrees (amber above). Sit and Reach at least 165 during the hold. Height at least 155. Plot the knee line across the whole reach, not only the hold.
- [ ] Sit and Reach trunk angle (at most 78 while reaching) and the hand-to-leg ratio (at least 0.68): is the reach detected when the athlete is clearly reaching, not detected when sitting upright.
- [ ] Head roll in Height (at most 10 degrees) and the ear landmarks.
- [ ] Side-on stance for the jumps: shoulder ratio at most 0.55; look at the share of side-on frames (`NOT_SIDE_ON`).

### Timings

- [ ] **First movement.** Compare `startT` with the first visible movement by eye or a 120 fps reference clip. A late start of one or two frames shortens the time.
- [ ] **Torso at the line.** For the 30 m and the shuttle, compare the torso crossing (`finishT`, source `pose`) with gates or a high-speed camera. Print `pose_minus_motion_ms` (`finishDeltaMs`): about 100 to 200 ms is expected (TUNABLES); a value near 650 ms means the wrong person or a bad detection.
- [ ] How many pose frames fell in the window (`poseFrames`), and whether any bracketing pair was over 250 ms apart.
- [ ] **Legs.** Shuttle `legs` against a stopwatch per length; unequal legs may be off by up to 0.13 s (KI-001).
- [ ] **Laps.** 800 m `lapTimes` against split times; the first lap includes the departure.
- [ ] Effective fps (`meta.fpsEffective`) against the camera setting; frame time (`frameMs`) under 40 ms for green.
- [ ] Standing reach hold of 1 s and sit-and-reach hold of 2 s: measure the hold in the clip against the timestamps in the frames.
- [ ] Camera movement (`camMove` under 0.4) on a stand versus hand-held.
- [ ] Jump flight time and the apex: with 30 fps the apex can fall between frames.

### Scale conversion

- [ ] **Tape.** The two tapped points really are the stated length apart; recompute `cmPerPx = refCm / pixelDistance` by hand and compare with the stored `calib.cmPerPx`.
- [ ] **Wall mark.** The mark is at the stated height (measure it with a tape); the floor tap is at the heel line. For a printed A4 marker, the sheet measures 27.0 x 18.0 cm outside and 23 x 14 cm white inside, or the real dimensions were typed.
- [ ] **A4 / plain sheet.** The sheet is flat to the wall and square to the camera (the code rejects a skew outside 0.9 to 1.1).
- [ ] **Height as the scale.** For the jumps without a tape, the scale comes from the athlete's Height result (valid 90 to 220 cm) or an age table; confirm which (`NO_TAPE_REFERENCE` versus `NO_TAPE_REFERENCE_AGE`) and how far that height is from the athlete's real height. A 5 per cent error in height is a 5 per cent error in the jump.
- [ ] **Reference moved.** Compare the picture saved with the reference against the first frame of the clip: a shift over 2 per cent of the width or height voids the reference.
- [ ] **2 h rule.** A reference set more than 2 hours ago (to the millisecond: 2 hours is still fine, 2 hours and 1 ms is stale) is ignored, the result falls back to an estimated scale and is amber.
- [ ] **Session rule.** A reference from an earlier session (different `state.session.startedAt`, or no stamp) is ignored even if fresh. Check the stamp on the stored `calib`.
- [ ] **Picture shape.** A reference set in portrait is not used in landscape (aspect ratio mismatch); the same shape at another resolution is rescaled.
- [ ] **Ball.** The marker distance typed equals the measured distance on the tape; the throw line and marker taps are on the ground along the tape lane; the ball landed on the lane.

## 4. Where code and docs disagree (found while writing this guide)

| What | Docs say | Code says |
|---|---|---|
| Sit-up knee limit | `docs/HANDBOOK_COMPLIANCE.md` row 9, `docs/LLD.md` line 32, `docs/REQUIREMENTS_CHECKLIST.md` line 146, `docs/VALIDATION.md` line 52: knee limit 100 degrees, plus "count window from the first valid frame" | `KNEE_AMBER_DEG = 90`, amber only, never a foul (owner answer of 30 Nov); the window starts at "go" (`goMs`). A stale comment in `index.html` just above `evalBroadJump` (grep "so the limit used is 100") also says 100. |
| Vertical jump camera bump | `docs/MODEL_CARDS.md` line 49 and `docs/VALIDATION.md` line 51: tilt over 1.5 degrees | `phoneMovedAround` in the vertical jump section: pitch or roll change over **4 degrees** |
| Sit and Reach reason text | the rule is a 2 s hold (K-3.13; `SITREACH_HOLD_NOT_HELD`) | the catalogue text of `SITREACH_SITTING_STILL` says to hold the reach "1 to 2 s" |
| Sit and Reach two-hand rule | a comment in the scorer says GREEN must not be claimed when both wrists were not visible | the code computes `handsChecked` but does not use it: the band does not change |
| Plausibility limits for the timed runs | not in `docs/TUNABLES.md` | inline: 2.5 to 20 s (30 m), 7 to 30 s (shuttle), 80 to 1020 s (800 m) |
| Page text figures | `TX.limHair` ("untied hair can add 1 to 4 cm") and `TX.limFps` ("a few cm low") | no measurement behind either number in the repository |

Handbook rules the app deliberately or necessarily does not follow (not disagreements, but a reviewer should know): the wall chalk and touch scale of the Vertical Jump (K-4.3 to K-4.8) is replaced by a fingertip in video; the Height ruler (K-1.8) by landmarks; the Sit and Reach "no addition of 23 cm" (K-3.20) is satisfied by adding the 23 cm tape offset inside the geometry; two athletes at once in the shuttle (K-8.2) and several athletes in the 800 m (K-10.8) are timed one at a time; heels within 30 cm (K-9.3) and the partner holding the feet (K-9.6) are not checked.
