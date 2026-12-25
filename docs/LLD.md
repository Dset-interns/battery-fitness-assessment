# Low-level design

AthleteIQ, the SAI battery test app and its sync service. This document describes what the code does today. Where something is
designed or partly built but not in use, the text says **planned** and says what is missing. File paths are relative to the
repository root; the web app is under `ios/iphone-pwa/` and its modules under `ios/iphone-pwa/src/` (written `src/` below).
Thresholds are the values in the code; none is a validated accuracy figure (see [MODEL_CARDS.md](MODEL_CARDS.md) and
[VALIDATION.md](VALIDATION.md)). Results are stored as structured data (`resultSchema` 2: reasons, method and audit as codes with parameters, translated when shown, merged 3 Dec), which this document does
not describe in detail: **structured results, see docs/reviews/structured-results** and the catalogue in `src/core/reasons.js`. A shorter description of the whole system is in
[HLD.md](HLD.md).

Contents: A module map, B state machines, C per-test model integration, D video pipeline, E integrity and storage, F sync queue
and uploader, G report generation, H API and database, I error cases, J threat model.

**Status in one table** (what exists, and whether the page uses it today):

| Part | Built and tested | In use by the page today |
|---|---|---|
| Measurement modules, limits, video quality, calibration | yes | yes |
| Recording store (`src/storage/attemptStore.js`: journal, pieces, read-back, recovery) | yes | yes |
| Signed declaration (`declaration.js`, `signer.js`, `gps.js`, `position.js`) | yes | yes: signed on the phone and kept with the attempt |
| State store (`src/storage/stateStore.js`: one IndexedDB record per athlete) | yes | **planned**: the page still keeps the state in one `localStorage` string |
| Sealing (`src/integrity/seal.js`: AES-256-GCM) | yes | **planned**: the Keystore-wrapped key and the wiring are not built |
| Sync queue, backoff, upload plan, resumable uploader (`src/sync/*`) | yes, including against the real backend in tests (`tests/sync/runner_backend.test.js`) | yes: `runSync` (`src/sync/runner.js`) is started by the page when the phone comes back online, every 30 s, after a result is saved and by "Sync now"; **never run on a phone** |
| Server: sync, per-device tokens, declaration verification, resumable upload, de-identified export, withdrawal | yes | partly (sync and the legacy media upload; see F and H) |

---

## A. Module map

The page started as one file. Logic that decides a result has been moved out of `ios/iphone-pwa/index.html` into modules under `src/`.
The rule: **anything that decides a number, a rule or a state is a pure function in `src/`** (no DOM, no clock, no global state; the
clock and the random source are passed in), and the page only wires it to the camera, the screen and the store. Each module is
unit-tested under `tests/<folder>/` with synthetic data only; `npm run verify` runs them all.

| Folder | Modules and what each does |
|---|---|
| `src/core` | `numeric.js` (median, percentile), `geometry.js` (landmark points, angles, the side chain), `result.js` (`fail`), `i18n.js` (`t(en, hi)`), `log.js` (structured log ring), `cues.js` (ready, go, stop sounds), `format.js`, `build-info.js`, `types.js` (JSDoc types) |
| `src/measure` | `situpCounter.js` (the sit-up state machine and result), `situps.js` (the per-frame posture gate), `motionTiming.js` (`sprintAnalyze`, `shuttleAnalyze`, `enduranceAnalyze`, `camMove`), `sprintFinish.js` (the torso finish read by pose, `refineFinish`), `frameMotion.js` (grey frames, camera shift `sprShift`, `sprMotion`), `verticalJump.js` (named thresholds, the side-on check), `calibration.js` (when a scale reference may be trusted, `cameraMoved`), `confidence.js` (caps from frame rate and device tier), `best.js` (which attempt counts) |
| `src/protocol` | `profiles.js` and `active.js` (the protocol profile switch, default `KHOJ_2026`: attempts, sit-up window, ball weight, endurance distance), `limits.js` (recording length and size per test, near-maximum warning, still-hold), `videoQuality.js` (the 720p and 27 fps rule), `storage.js` (is there room to record), `targets.js` |
| `src/storage` | `attemptStore.js` (journalled recording, read-back, crash recovery), `stateStore.js` (athlete records; see E) |
| `src/integrity` | `declaration.js` (canonical JSON, the declaration, DER to raw, verification), `signer.js` (asks the Keystore bridge to sign and checks the answer), `gps.js` and `position.js` (location sidecar), `sha256.js` (SHA-256 in pieces), `seal.js` (AES-GCM sealing) |
| `src/sync` | `queue.js` (the reducer), `backoff.js`, `uploadPlan.js`, `uploader.js` |
| `src/export` | `pilotCsv.js` (the pilot CSVs), `legs.js` (shuttle legs for the report) |
| `src/models` | `manifest.js` (generated: SHA-256 and size of the two pose models), `verify.js` (`fetchVerified`: refuse a missing or altered file) |
| `src/about` | `about.js` (what the About screen shows about the model) |

**What is still in `index.html`, and why.** The screens (`SCR.*`) and actions (`ACT`), the capture loop (`renderCapture`: camera, frame
loop, recorder, overlay), the router (`nav`, history), the pose evaluators of the four pose tests (`evalHeight`, `evalSitReach`,
`evalJump`, `evalBroadJump`) and their scorer `computeAttemptResultCore`, the ball analyser `ballAnalyze`, the calibration panels, the
report and PDF builders (`recordBody`, `pdfAthlete`) and the sync button. They are still there because they are entangled with the
canvas and the page state. Moving them is **planned** and follows the rule above: each is moved together with its tests, never
without. `ios/iphone-pwa/sw.js` lists the modules for the offline cache, and `tests/build_files.test.js` fails when a module the page
imports is missing from that list.

**The protocol profile switch.** Rules that differ between the SAI handbook (KHOJ, October 2026) and the Concept Note v3.0 live only in
`src/protocol/profiles.js` (`rulesFor(profile, athlete)`); the active profile is set in `src/protocol/active.js`. No other file
hard-codes a sit-up window, an endurance distance, a ball weight or an attempt count.

---

## B. State machines

### B1. The battery and the session

The page keeps the route in its state (`state.route`) and shows the screen `SCR.<route>`. Moving is `nav(route)`; the back button goes
to a fixed parent (`PARENT[route]`). The session is `state.session = {mode, athleteIds, startedAt, date}`, created by `ACT.startsession`.
The order of the battery is one of two traversals, `getTraversal()`: **athlete-wise** (each athlete does the whole battery, then the
next) or **test-wise** (each test is done by every athlete, then the next test). In individual mode the order is always athlete-wise. A
test cell is `${athleteId}:${testKey}`; its result is `state.results[cell]`.

```mermaid
stateDiagram-v2
    [*] --> home
    home --> login: assessor name and centre
    home --> register: add athlete
    register --> consent: saveath (athlete stored first)
    consent --> setup: consentsave (signed, items ticked)
    consent --> consent: incomplete, not saved
    setup --> session: startsession (INDIVIDUAL or COACH, ATHLETE_WISE or TEST_WISE)
    session --> cell: open (athlete, test)
    cell --> capture: camera test
    cell --> manual: weight or typed height
    capture --> saved: attempt counted
    capture --> cell: cancelled, or not stored (nothing counted)
    manual --> saved
    saved --> session: next cell in the traversal
    session --> reports: all cells done, or view report
    reports --> report: one athlete
    session --> cell: retest
```

An athlete without a signed consent cannot be added to a session (`ACT.pick` sends them to `consent`); under-18s need a parent or
guardian as the signer. The consent items `assess`, `video` and `data` are required; `parentHeight` and `location` are optional.

**Resume.** The state is written by `persist()` into `localStorage` (key `sai_ios_state_v5`) after each change and read at start, so a
restart shows the saved route and session. A recording in progress is a separate store and is recovered separately (D and I). Moving
the state into IndexedDB, one record per athlete (`stateStore.js`), is **planned** (E).

### B2. One test's capture

Each camera test goes through the same states in `renderCapture`; what differs is what "set up" and "stop" mean.

```mermaid
stateDiagram-v2
    [*] --> Opening: renderCapture
    Opening --> CameraFailed: getUserMedia refused, or no camera
    CameraFailed --> Opening: Try again
    CameraFailed --> [*]: enter by hand (weight, height) or back
    Opening --> SetUp: stream playing, video quality read
    SetUp --> SetUp: tap lines or reference, level the phone
    SetUp --> Ready: declaration ticked, lines set, video not blocked, room to store
    Ready --> Recording: Start (journal written, recorder started)
    Recording --> Finishing: Stop (after 2 s), maximum length, or the test's own auto-stop
    Recording --> Cancelled: Cancel
    Cancelled --> [*]: pieces, journal and video deleted
    Finishing --> NotStored: video could not be written or read back
    NotStored --> [*]: message, attempt NOT counted
    Finishing --> Analysed: video stored and verified
    Analysed --> Signed: SHA-256 of the stored video, location sidecar, signature
    Signed --> Counted: attempt written to the state, journal removed
    Counted --> [*]: screen saved; a retake is possible within the permitted attempts
```

The checks that gate **Ready** are in `readyOk()`: both confirmations and the assessor's name (`declOk`), the lines for the timed and ball
tests (`linesOk`), `videoAction(vq) !== "block"` (D), and `storageSt.state !== "full"`. **Recording** ends at the first of: the Stop
button (enabled after 2 s); the test's maximum from `limits.js` (`durationState` is `at_max`); the Height hold being met
(`holdProgress(...).done`); the Sit & Reach auto-stop, which applies only after a steady 2 s hold with straight knees has been seen live (live steadiness tolerance 4.5 cm, 1 cm looser than the 3.5 cm of the final scoring, because live values are not smoothed), the recording has reached the test's minimum (`minSec`), and ends at the first of two conditions: (a) the athlete has not been "reaching" for 600 ms (`satBack`; reaching means the posture is accepted, the reach pose is held and the reach is within 10 cm of the best hold so far), or (b) 4 s have passed since the best hold was last improved by more than 1 cm while the athlete is still holding within 1.5 cm of it (`stillHolding`); while the athlete is moving, only (a) can stop the recording;
the sit-up window ending (`time_up`); or, for the timed and ball tests, 1.5 s (ball 3 s, endurance 2.5 s) after the analyser has found
the finish or the landing. A recording shorter than the test's minimum is still analysed, and the result is capped at amber with the
reason (ruling C27). An attempt that the analysis rejects (`valid: false`) is still stored with its video; it counts as one of the
permitted attempts only if the rejection is a rule foul, and a capture failure is a free retake (`rejectKind`, set in
`computeAttemptResult`).

### B3. Sit-up counting (`src/measure/situpCounter.js`)

One incremental machine, `stepSitUpCount(state, frame)`, runs frame by frame while the athlete performs and again over the recorded
frames for the final score (`scoreSitUpFrames`), so the live count and the final count cannot disagree. Frames come from the posture gate
`evalSitUps` (`situps.js`); frames that fail the gate are skipped. Angles are smoothed with a 3-frame median.

```mermaid
stateDiagram-v2
    [*] --> WAIT
    WAIT --> DOWN: flat on the back after go (torso 28 deg or less, hip 104 deg or more)
    DOWN --> DOWN: flat again, aborted rise cleared
    DOWN --> UP: top of the curl (torso 46 deg or more, hip 90 deg or less)
    UP --> DOWN: flat again, judgeRep counts the rep or fouls it
    DOWN --> [*]: frame time after go plus window, time_up
    UP --> [*]: frame time after go plus window, rep in progress not counted
```

Rise tracking starts when the torso passes 32 degrees; an elbow driven back down by more than 0.25 of the torso length marks a 2b
push-off. A frame before "go" is never counted, and a rep begun before "go" is ignored.

**The clock** is the frame time, not a timer. `goMs` is set by the page when it plays "go" (`startSitUpCues`: "ready" at `READY_AT_MS` =
1.5 s and "go" at `GO_AT_MS` = 3.5 s after Start, both own design); the window is `rules(athlete).sitUpWindowSec` (45 s under KHOJ). The
first frame later than `goMs + window` ends the set (`time_up`) even if no pose is visible; the page then plays "stop" and finishes the
recording 0.7 s later. **`judgeRep`** decides a finished rep (flat, curl, flat) from its frames:

| Foul label | Rule (KHOJ Test 9) | Test in the code |
|---|---|---|
| `2a` | fingers clasped behind the neck | median wrist-to-ear distance above 0.85 of the torso length (`WRIST_EAR_MAX_RATIO`) |
| `2b-pushoff` | no elbow push-off from the floor | the elbow dropped back by more than 0.25 of the torso length while the torso rose (`PUSHOFF_DROP_RATIO`) |
| `2b-partial` | full curl | torso range from lowest to highest under 24 deg (`MIN_CURL_RANGE_DEG`) |
| `2b-knees` | elbows reach the knees | nearest elbow-to-knee distance above 0.68 of the thigh (`ELBOW_KNEE_MAX_RATIO`) |
| `2c` | elbows and back return flat | at the end of the rep the elbow is more than 0.55 of the torso length above its flat height (`ELBOW_FLAT_TOLERANCE_RATIO`) |

A foul voids that rep only. A knee angle over 90 degrees never cancels a rep: the set is shown amber with the measured angle (owner
answer of 30 Nov). With no counted rep the result is rejected with a reason (no usable frames, never lay flat, no curl cycle, or every rep
fouled). Each threshold is a named constant with its source in the file header and in [TUNABLES.md](TUNABLES.md).

### B4. Shuttle turns (`shuttleAnalyze` in `src/measure/motionTiming.js`)

The athlete is followed by the motion centre. With `p = (cx - startX) / (finishX - startX)`, `p = 0` is the start line and `p = 1` the
far line (10 m). The analyser reads frames from the first movement and steps through seven phases. A turn is reached at `p >= 0.88` (or
`p <= 0.15`) and left at `p <= 0.7` (or `p >= 0.3`), so jitter near a line cannot advance the phase twice.

```mermaid
stateDiagram-v2
    [*] --> P0: first movement found (sprPrelude)
    P0 --> P1: p 0.88 or more, far line
    P1 --> P2: p 0.7 or less, turn 1 time read
    P2 --> P3: p 0.15 or less, start line
    P3 --> P4: p 0.3 or more, turn 2 time read
    P4 --> P5: p 0.88 or more, far line again
    P5 --> P6: p 0.7 or less, turn 3 time read
    P6 --> Done: p 0 or less, torso over the start line
    P6 --> [*]: recording ends first, error turns with the lengths seen
```

A turn's time is the middle of the time spent within 0.03 of the course length of the extreme (`VERTEX_BAND`); the finish is the crossing of
the start line, interpolated between the two frames around it. The clock stops at that last crossing; `refineFinish` (`sprintFinish.js`)
replaces it by the moment the torso midpoint crosses, when the pose was read near the line (see C). The **legs** are the four spans between
the start, the three turn times and the finish, so they add up to the total exactly. A dip below `p = 0` at the middle turn does not stop
the clock. The time must be 7 to 30 s. The result is always amber, because a hand touching the line cannot be seen from video. The known
error of the leg split is KI-001.

### B5. The upload queue (`src/sync/queue.js`, `backoff.js`)

Each item (a consent, results, a video, a photo, a sidecar) has an id fixed by what it is, so adding it twice does nothing. Its state
changes only through `recordOutcome` and `retryByHand`.

```mermaid
stateDiagram-v2
    [*] --> pending: enqueue (a video or sidecar with an unsigned declaration is refused)
    pending --> done: ok
    pending --> waiting: retryable failure (no connection, 408, 425, 429, 5xx except 501)
    pending --> failed: rejected for its content (400, 401, 403, 404, 409, 413, 422)
    waiting --> waiting: tried again and failed again, wait grows
    waiting --> done: ok
    waiting --> failed: 12th failure, or a status that is not retryable
    failed --> pending: retryByHand
    done --> [*]
```

`reconnected()` brings items that were waiting only for the network forward to a random moment within 15 s; `src/sync/schedule.js` then starts runs at +1 s and +16 s and, after every run that ends partial, at the moment the next waiting item is due (at most 30 s), so the longest wait is about 16 s. Details are in F.

---

## C. Per-test model integration

Two families. **Pose tests** (Height, Sit & Reach, Vertical jump, Broad jump, Sit-ups) run the MediaPipe Pose Landmarker on each frame in
`onFrame`. The runtime and both models ship with the app; the full model is used with a lite and a CPU fallback; up to two people are
detected, because a helper holds the knees or the feet; segmentation masks are on. **Video-motion tests** (30 m run, Shuttle, 800 m run,
Medicine ball) use no pose model for timing: frames are drawn to a 256 px wide grey canvas (512 px for the ball) and compared with the
previous frame (`frameMotion.js`: `sprGray`, `sprMotion`, `sprShift`). The two timed runs call the pose model only near the finish
(`sprintFinish.js`), the hybrid required by ruling C48: the clock stops when the **torso** crosses the line. Weight is typed from the
scale with a photo of the display.

| # | Test | Input | Where the logic is | Output and units | Confidence rules |
|---|---|---|---|---|---|
| 1 | Height | pose landmarks and segmentation mask; the A4 sheet on the wall (the only scale, 23 Dec 2026) | `src/tests/height/heightFrame.js` (one frame), `src/tests/height/heightResult.js` (the recording), wired by `evalHeight` and `computeAttemptResultCore` in `index.html`; the hold in `limits.js` (`HOLD_REQUIRED.height`) | cm; a wall-mark reading outside 85 to 215 cm is refused as implausible | green needs all four: a measured reference method (tape, person, wall mark, 150 cm note or A4 marker, not the assumed camera distance), a spread of the middle 60 percent of the readings of the steadiest window of at most 3.5 cm, a median head roll of at most 10 degrees, and the standing posture verified in at least 80 percent of the frames; otherwise amber. A spread over 5 cm rejects the attempt (red, no number). That the reference is fresh and for this picture is decided before the analysis by `calibrationState` (`calibration.js`) |
| 2 | Weight | typed value, photo of the display | `index.html`: `saveManual` (typed, no analysis) | kg | no analysis, so no band from analysis |
| 3 | Sit & Reach | pose landmarks, 2 people allowed | `index.html`: `evalSitReach`, `sitReachBestHold`; the athlete chosen by `pickAthlete` | cm read from the heel line (tape zero at 23 cm) | knees straight (165 deg or more) and hands within 5 cm, else foul; score is the farthest steady 2 s hold; green needs a reference, otherwise amber |
| 4 | Vertical jump | pose landmarks | `index.html`: `evalJump`; named thresholds in `verticalJump.js` (`STANDING_REACH_HOLD_MS` 1000, `STANDING_REACH_MAX_DRIFT_CM` 3, side-on check) | cm (3.5 to 130): jump reach minus standing reach | green needs a scale reference (`calib`), a fingertip-versus-ankle cross-check inside the guard (`crossOk`: the fingertip rise may exceed the ankle lift by at most 25 cm and fall short of it by at most 12 cm), and side-on posture in at least 70 percent of frames (`sideOnShare`; a recording with no shoulder reading at all is not held against the athlete); otherwise amber. Also amber on a low frame rate or a CPU-only phone (`confidence.js`) |
| 5 | Broad jump | pose landmarks | `index.html`: `evalBroadJump` | cm: take-off line to rear-most heel | green needs a scale reference (`calib`) and `travelAgrees`: the toe-to-heel distance must be between 0.65 and 1.05 times the travel of the body centre; otherwise amber |
| 6 | Medicine ball | motion frames at 512 px; throw line and marker tapped | `index.html`: `ballAnalyze` (background model, blobs, path, first ground contact) | cm (1.2 to 25 m) | amber if the landing is beyond 1.6 times the marker distance, tracking is sparse, or the phone moved |
| 7 | 30 m run | motion frames; start and finish lines tapped | `motionTiming.js`: `sprintAnalyze`; `sprintFinish.js`: `refineFinish` | s (2.5 to 20 s) | green needs the pose finish, 40 ms per frame or better, at most 6 tracking gaps, a start signal at least 1.5 times the noise and a steady phone; otherwise amber |
| 8 | Shuttle | motion frames; start and far lines tapped | `motionTiming.js`: `shuttleAnalyze` (B4) | s (7 to 30 s) and four legs | always amber |
| 9 | Sit-ups | pose landmarks, 2 people allowed (the partner) | `situps.js`, `situpCounter.js` (B3) | reps in the window | green; amber when the knees are over 90 deg; rejected with no valid rep |
| 10 | 800 m run | motion frames; one line tapped; lap length 200 or 400 m | `motionTiming.js`: `enduranceAnalyze` | s (80 to 1020 s) | amber if laps are uneven (longest over 1.8 times the shortest, or a lap under 20 s), frames are slow, or the phone moved |

**What the video-motion analysers read.** `sprPrelude` (shared) takes the noise floor from the first 8 to 24 frames (the median plus a
multiple of the median absolute deviation) and refuses a recording with fewer than 20 frames, with global motion above 8 (`shake`), or
with no movement for 3 frames near the start line (`nostart`); it then walks back across gaps of up to 2 frames to where the movement
began. The 30 m finish is the motion centre crossing the finish line, interpolated between frames, then refined by `refineFinish`: the pose
is read in a window of 0.5 s either side of the crossing (`POSE_WINDOW_MS`), and the torso time is used only when at least two frames
bracket the line no more than 250 ms apart and the result lies within 650 ms of the motion crossing; otherwise the motion time stands and
the result is amber with the reason (`FINISH_REASONS`: `no_pose`, `too_few`, `no_crossing`, `gap`, `disagree`). The 800 m run counts a
crossing once the motion centre has been 3 percent of the frame behind the line, ignores crossings within 8 s of the start, and stops at
the last lap needed. All lines are fractions of the frame width, in the coordinates of a saved reference frame.

**Hand-held phone.** `sprShift` measures how far each frame has moved against the reference frame saved with the tapped lines (row and
column brightness profiles in eight bands, the median of the bands, to a fraction of a pixel). `sprMotion` and the ball's background model
are compared after that shift is removed, and the jump tests align each frame (`alignPose`). The spread of the shift over the recording
(`camMove`) above 0.4 percent of the frame width (`HANDHELD_PCT`) rates a timing or ball result amber and says it was hand-held.

**Phone limits.** After the analysis, `confidence.js` caps a green result at amber when the frame rate the analysis really saw
(`effectiveFps`, from the frame times) is below the test's minimum (`MIN_FPS_FOR_GREEN`: 25 for the runs and the ball, 30 for the jumps, 10
for sit-ups, 15 for the 800 m run, 5 and 8 for Height and Sit & Reach; one fps of tolerance), or when the phone ran the pose model on the
CPU for a jump (`deviceTier`). It never raises a confidence. Which attempt counts is decided by `best.js`: the latest for Height, the
lowest time for the three runs, the highest value for the rest. The number of attempts per test comes from the profile
(`permittedAttempts`). The constants are listed with their sources in [TUNABLES.md](TUNABLES.md); none has been validated against real
athletes (KI-002, KI-003). The model cards are in [MODEL_CARDS.md](MODEL_CARDS.md).

---

## D. Video pipeline

1. **Camera request** (`startStream`): `getUserMedia` with an ideal size of 1280 by 720 and an ideal frame rate of 60 for the 30 m run,
   the shuttle and the ball, 30 for the pose tests and the endurance run. A refusal shows a message with the settings to change and a
   button to try again; a missing camera shows "No camera found" (`VW.capFail`).
2. **Video quality** (`src/protocol/videoQuality.js`: `checkVideo`, `videoAction`, `applyVideoQuality`). The size comes from the track
   settings; the frame rate is measured from the frames the video element decodes over 2.5 s (`readVideoQuality`). A size below 1280 by
   720 (either way up) or a measured rate below `BLOCK_BELOW_FPS` = 27 **blocks** recording; 27 up to 29 (`FULL_FPS_FROM`) allows it and
   caps a green result at amber with the reason; 29 and above counts as 30. A fact that cannot be read is not counted against the phone.
   The 27 and 29 are "confirm from the probe" (KI-003).
3. **Room to store** (`src/protocol/storage.js: storageState`): `navigator.storage.estimate()` against the largest clip the test may
   produce (the megabyte table in `limits.js` with its 50 percent tolerance) plus a 50 MB reserve. `full` blocks recording; `low` (fewer
   than 3 clips left) warns; `unknown` is not counted as full. The page also asks the browser for persistent storage.
4. **Declaration**: before Start the athlete (or the parent or guardian of a minor) and the coach each tick that the recording is live and
   unedited, and the assessor's name must be present (ruling C43). The ticks are kept for the athlete and test, so a retake needs no
   re-ticking.
5. **Limits and countdown** (`src/protocol/limits.js`): minimum and maximum seconds per test (Concept Note 6.3.1), 17 minutes for the
   endurance run (ruling C38), a warning within 10 percent of the maximum (at least 5 s), the recording stops itself at the maximum
   (C27), and size never rejects a clip (C37).
6. **Recording** (`startRecorder`): `MediaRecorder` on the raw stream, with the first type from `mp4;avc1`, `mp4`, `webm;vp9`, `webm;vp8`,
   `webm` that the phone supports; a bitrate derived from the test's size limit (600 kbps to 2.5 Mbps, 700 kbps for the endurance run);
   one piece every second.
7. **Per-record IndexedDB storage** (`src/storage/attemptStore.js`; database `bfa_media`, store `media`, the `VDB` wrapper in the page). The
   life of one recording, and what is on disk after each step:

   | Step | Function | Written | State after a kill |
   |---|---|---|---|
   | 1 begin | `beginRecord` | journal `j:<key>` | recording |
   | 2 pieces | `saveChunk`, each second | `c:<key>:<n>`, journal updated | recording (at most the last second is lost) |
   | 3 finalize | `finalizeRecord` | whole video `<key>`, **read back and its size compared**; journal set to stored; pieces deleted | stored |
   | 4 commit | `commitResult` | the result into the app state, then the journal removed | committed |

   **No video, no result:** a result is counted only after step 3 succeeded. A failed piece is logged and is not fatal (the recorder still
   holds it in memory and step 3 writes the whole video). A write refused for lack of room raises `StorageError("STORE_FULL")`, any other
   write failure `STORE_FAILED`, and a read-back that differs `STORE_VERIFY`; the attempt is then not counted and the assessor is told.
   After a restart `recover` finds every journal and puts it right: it joins pieces into a video, keeps a stored video that has no counted
   result as an unfinished recording (a free retake), and removes a finished journal and orphan pieces. Running it twice does no harm.
   The location sidecar is stored next to the video as `<key>:gps`, under the same athlete, so withdrawal removes it too.
8. **SHA-256 in pieces** (`src/integrity/sha256.js`, `sha256Blob`): the stored video is hashed a chunk at a time, so a 200 MB endurance video
   is not loaded whole into memory. The hash goes into the signed declaration (E).
9. **Deletion after a confirmed sync**: a video may leave the phone **only** when the server has confirmed the same SHA-256 and size that
   the signed declaration carries (`canDeleteLocal` in `src/sync/queue.js`, which fails closed). The sync run asks it after every confirmed
   upload; the page deletes the video only if the assessor ticked "delete it from this phone" under Server sync (off by default), marks the attempt
   `video.uploaded` and saves that first, and then removes the stored file and sets `video.localDeleted`. The other deletions are the roster's bin
   button (an athlete's data, which also queues the withdrawal on the server) and discarding a cancelled recording.

---

## E. Integrity and storage

**Canonical JSON** (`canonicalJson` in `src/integrity/declaration.js`): keys sorted, no whitespace, strings as `JSON.stringify` writes them.
It refuses what has no stable form (undefined, NaN, Infinity, functions, Dates, cycles) and non-ASCII keys. The signed bytes are these
bytes, sent with the signature, so the server verifies exactly what was signed and never rebuilds the form.

**The declaration** (`buildDeclaration`) names the athlete (local id), test, attempt number and recording time; says that the athlete or
parent and the assessor confirmed it; names the assessor; carries the video's SHA-256, size, type and duration; carries either the SHA-256
of the location sidecar or the reason there is no fix; and names the app build and, optionally, the result's value, unit and band. It
**fails closed**: without both confirmations, a well-formed 64-hex video hash, a positive size, a known test, and either a location hash
or a reason, it throws a `DECL_*` error and nothing is signed. The layout version is `DECLARATION_VERSION`.

**Signing** (`signer.js: signDeclaration`; contract in [BRIDGE_SIGNING.md](BRIDGE_SIGNING.md)). The page asks the Android bridge
(`ensureSigningKey`, `signDeclaration`) to sign the canonical bytes with an ECDSA P-256 key that lives in the Android Keystore and never
leaves it (StrongBox when the phone has one). The page then **checks the answer itself**: the signature must be well-formed DER
(`derToRaw`), the public key a 65-byte uncompressed point, and the signature must verify (`verifySignature`, Web Crypto) against those
exact bytes; otherwise the result is `SIGN_VERIFY_FAILED`. With no bridge (a browser, the iPhone build), a failing bridge or a refused
declaration, the result is `{signed: false, reason}`; the page stores the attempt as **unsigned** with that reason, and `enqueue` refuses to
queue an unsigned attempt's video. The native side (`app/webapp/src/main/java/com/batteryfitness/webapp/BridgeCrypto.kt`,
`KeystoreSigner.kt`) is written and JVM-tested; it **has not been run on a phone** (the run is to be recorded in
`docs/test-evidence/KEYSTORE-001.md`).

**Location sidecar** (`gps.js`, `position.js`). The position is read only for a person who ticked the optional location item; for everyone
else the phone is never asked. `buildSidecar` returns a canonical-JSON file (latitude and longitude to 6 decimals, accuracy and time,
flagged if worse than 100 m) whose hash goes into the declaration, or one of the reasons `consent_not_given`, `permission_denied`,
`position_unavailable`, `timeout` (a fix more than 60 s old at recording time does not count). The test carries on without a fix.

**What the server does with it** (`backend/app/declaration.py`, called from the sync route). The declaration must be signed by a key the
device registered (`KEY_NOT_REGISTERED` otherwise); the signature must verify; it must describe this athlete, test, attempt and video size.
The verdict (`declaration_ok`, `declaration_reason`) and the video hash are stored with the attempt. F and H show how the upload uses them.
The page now registers the phone's signing key with `PUT /v1/devices/{id}/signing-key` before the results (`registerSigningKey` in `index.html`; a 409 means
another key is registered and an administrator must replace it) and sends each attempt's signed declaration next to the result (`declarationOut` in
`src/sync/attemptRows.js`; the older declaration is still sent inside `video`). An attempt whose declaration is unsigned is sent without its video. Only the
Android app has the Keystore bridge, so a browser sends results only. **Not yet run against a real Keystore on a phone.**

**Storage and sealing.** Today the state is one JSON string in `localStorage` and the media are in IndexedDB (D). Built and tested but
**not in use**: `stateStore.js` splits the state into a small `m` record (settings, session, the athlete order, tombstones) and one `a:<id>`
record per athlete. Each write is one atomic IndexedDB put, athlete records first and `m` last, so a kill leaves every athlete as before or
as after. A withdrawn athlete is entered as a tombstone in `m` before the record is deleted, so a crash cannot bring the athlete back. A
record over 512 K characters is refused, and `migrateLegacy` moves the old string across (the page may delete the old copy only after
reading the new one back). `seal.js` encrypts a stored file with AES-256-GCM, a fresh 12-byte nonce and the record's key as authenticated
data, and `open` fails closed (`SEAL_OPEN_FAILED`) if the nonce, data, tag or record key differs. The data key would be wrapped by a
Keystore key (`ensureStateWrapKey`, `wrapDataKey`, `unwrapDataKey` in BRIDGE_SIGNING.md); **those bridge methods are not built**, so
nothing is sealed today, and the About screen does not yet say "storage not encrypted" (planned).

**What fails closed today:** an unsigned declaration is never queued or accepted as signed; consent is required before an athlete joins a
session, and again by the server; a missing or altered pose model stops the pose tests (`fetchVerified`: `MODEL_MISSING`,
`MODEL_CORRUPT`); a video that cannot be stored is not counted.

---

## F. Sync queue and uploader

**Upload set** (`uploadPlan.js: planUpload`, ruling C42): for each of the nine camera tests the video of the **best valid attempt**
(`best.js`), so at most nine videos and one photo (the weight display) per athlete. A test with no valid attempt sends no video (a rejected
attempt's clip stays on the phone). A best attempt whose clip was not stored is listed as `missing` rather than replaced by another.
There is no override.

**Queue** (`queue.js`, pure; the page would keep the list in storage). `enqueue` adds an item once and refuses a video or sidecar whose
declaration is unsigned (`unsigned_declaration`). `due` returns the items to try now, oldest first. `recordOutcome` applies the result of
a try. `reconnected` brings items that were waiting only for the network to within `RECONNECT_SPREAD_MS` = 15 s, so a sync follows within
the 30 s target; an item the server told to wait keeps its wait. `retryByHand` returns a failed item to `pending`, and `summary` counts by
state for the screen.

**Backoff** (`backoff.js`). The first wait is 2 s, doubling, capped at 15 minutes, with jitter between half and the whole step so phones
that return together do not retry together. The server's `Retry-After` (seconds or an HTTP date) is honoured, capped at an hour. After 12
failures (`MAX_ATTEMPTS`) the item is parked as failed. A network error, 408, 425, 429 and 5xx except 501 are retried; 400, 401, 403, 404,
409, 413 and 422 are not (the same request would get the same answer, and a 401 or 403 needs the key fixed).
Sync fix T1: a try that gets no answer at all (no connection; `isNoConnection`) lengthens the wait but is counted apart (`networkFailures`) and never toward the 12, so a phone out of range
does not park its queue. A withdrawal is never parked (`neverPark`): whatever the answer, it stays waiting (at most 15 minutes between tries) until the server confirms, and the sync card shows a
banner while one is waiting (`withdrawalsWaiting`). A withdrawal that an earlier build had parked as failed is made pending again at the start of the next run (`reviveWithdrawals`).

**Resumable chunked upload** (`uploader.js: uploadFile`; server side `backend/app/uploads.py`):

```mermaid
sequenceDiagram
    participant P as Phone (uploader.js)
    participant S as Server (uploads.py)
    P->>S: POST /v1/uploads (athlete, test, kind, key, attempt_id, size, sha256)
    S-->>P: 200 upload_id, offset, chunk_bytes (409 ALREADY_STORED if the same file is held)
    loop until offset equals size
        P->>S: PUT /v1/uploads/{id} with Content-Range bytes first-last/total
        S-->>P: 200 offset (409 with Upload-Offset: carry on from there, at most 5 times)
    end
    P->>S: POST /v1/uploads/{id}/complete
    Note over S: size and SHA-256 recomputed from the bytes on disk; for a video the verified declaration must name the same hash and size
    S-->>P: 200 confirmed, sha256, size_bytes
    Note over P: only a confirmation naming the same hash and size counts
```

A chunk must start exactly at the server's offset, a chunk already received is acknowledged harmlessly, and a body that is not the length
the range says (or is over 8 MiB) is refused. At completion a mismatch deletes the partial file and answers 422 (`SIZE_MISMATCH`,
`HASH_MISMATCH` or `DECLARATION_MISMATCH`). The uploader never throws: every failure becomes an outcome the queue understands (status
`null` means no connection).

**Idempotence and corrections.** A sync is one transaction and may be repeated: athletes are upserted by (device, local id), consents by
signing time, attempts by attempt id, and each result is recomputed from all the attempts (highest for jumps, throws and sit-ups, lowest
time for the runs, latest valid for height). The requirement that synced results are never overwritten and that corrections append with an
audit trail is **not met** (**planned**): a corrected value for the same attempt id replaces the stored one and no revision history is kept
(FSR-4.2.5).

**The page** runs `runSync` (`src/sync/runner.js`) through `syncRun` in `index.html`. Order: (1) withdrawals queued when an athlete was removed (`POST
/v1/athletes/{uid}/withdraw`); (2) the signing key, then the results of the athletes whose fingerprint changed since the server last received them
(`src/sync/fingerprint.js`), 50 to a request; (3) if the media option is ticked, the video of the attempt that counted in each camera test and the
weight photo (`mediaItemsFor`, `src/sync/mediaItems.js`: ruling C42, signed declarations only), one by one through `uploadFile` (resumable, confirmed by
hash and size). Every failure becomes a queue item with backoff and parking (`src/sync/queue.js`, `backoff.js`); the queue is kept in the state
(`state.sync.queue`). It starts when the phone comes back online (`reconnected` brings waiting items forward to a random moment within 15 s, and `schedule.js` runs again at +1 s, +16 s and whenever the next waiting item is due), every 30 s while there is
something unsent, a few seconds after a result is saved, and on "Sync now" (which also retries what failed). It stops at once, between files and between
chunks, when the camera screen opens. The old whole-file `POST /v1/media` was removed from the server on 9 Dec (owner decision): every upload goes through the signed, resumable route, which checks the device binding and the signed declaration.

---

## G. Report generation

The report is made on the phone from the stored results; no server is involved.

- **Card** (`recordBody(athlete, live)` in `index.html`) renders the A4 layout once and is used for the phone view and for the print page.
  It shows each test with its labels in the language chosen on the screen, from the stored results (the stored method and audit text is in the language of the screen it was made on, KI-007, until the structured results arrive), with the confidence band, the
  attempts and the rule audit, the BMI (`bmiH`, with the universal scale of `src/core/bmiScale.js`: the bands under 18.5, 18.5 to 25, 25 to 30 and over 30 for every age, as indicative, with a note under 18 that an age-and-sex reference is not applied; ruling C44), the consent and the signature lines.
  Test names and units follow the KHOJ handbook.
- **Shuttle legs** (`src/export/legs.js`): `validLegs` accepts exactly four positive numbers; `legRows` gives the rows (out, back, out,
  back) and the total, the sum to two decimals, shown beside the shuttle total; `legsCell` is the same for the pilot CSV.
- **PDF file** (`exportPdf` in `index.html`; `src/export/pdf.js`, `src/export/pageSvg.js`): the Download button makes a real PDF on the phone, with no library and no
  native change. Each A4 page (`pdfAthlete`, `pdfRoster`; the same `recordBody` as the card) becomes well-formed XHTML with its logos inlined, goes into an SVG
  `foreignObject` (`pageSvg`, so the engine's own fonts draw Devanagari), is drawn on a canvas of `rasterSize(REPORT_DPI)` pixels (1240 x 1754 at 150 dpi) and saved as a JPEG
  at `REPORT_JPEG_QUALITY` (0.85). `buildPdf` writes PDF 1.4: one A4 page per image (`/DCTDecode`), a cross-reference table, and an Info dictionary with the title only (no name, no
  id, no date). A page whose content is taller than the A4 box is shrunk to fit (`pageFitScale`, never below `MIN_FIT_SCALE`) so that the signature lines and the legs box are
  not cut off; below that scale the PDF is refused. The file is `report_<participantCode>_<date>.pdf` (no name): `NB.saveFile` in the Android app (Downloads), a download
  in a browser. Any failure gives a bilingual message, a `PDF_REPORT_FAILED` log entry (stage and reason code, no personal data) and then the old print path (`printPage`:
  `window.AndroidBridge.print()` in the Android app, `window.print()` in a browser; `@page A4` sets the paper). A save writes `PDF_REPORT_SAVED` with the pages, bytes,
  milliseconds and scales. The PDF is a picture: its text cannot be selected (KI-020). The consent page still uses the print path (`consentPage`, with the stored signature image).
- **Pilot CSV** (`src/export/pilotCsv.js`): result rows and an empty reference template, built from the stored attempts.
- **Time budget.** The target is a card within 10 seconds (Concept Note 6.1). On the development laptop (Chrome, synthetic data, `e2e/tests/report-pdf.spec.mjs`) the PDF for
  one athlete takes well under a second and the test fails above 10 000 ms. **Not measured on a phone**: the field team reads the time on each phone from the `PDF_REPORT_SAVED` entry
  (`ms`), KI-021; no phone figure is quoted.

---

## H. API and database

**API** (FastAPI: `backend/app/main.py`, `devices.py`, `uploads.py`; contract in `backend/openapi.json` and `docs/API_Spec.yaml`, generated
by `backend/scripts/export_contract.py`, with the `ApiKeyAuth` security scheme and each operation's scope). Authentication is the
`X-API-Key` header (`backend/app/security.py: require`), with two kinds of key. **Shared scoped keys** come from `BFA_KEYS` (`device`,
`export`, `admin`; `admin` passes every check; compared with `hmac.compare_digest`). **Per-device tokens** are issued once by an admin and
stored only as a SHA-256 (`device_tokens`); a token has scope `device` and is **bound to one device**, so a request naming another device's
id is refused with 403, and revoking a device's tokens stops them at once. The service answers 401 for a missing or invalid key, 403 for the
wrong scope or device, and 503 when no keys are configured.

| Method and path | Scope | Purpose |
|---|---|---|
| `GET /healthz`, `GET /v1/config` | none | `/healthz` is a **readiness** check: 200 when the database answers and the `devices` table exists, 503 otherwise (a missing schema, not a version check); use `/v1/config`, which does not touch the database, for liveness; `/v1/config` also gives the limits the app should respect |
| `POST /v1/sync` | device | athletes, signed consent, attempts; idempotent; an athlete without a complete consent is rejected with a reason and nothing of theirs is stored; the declaration of each attempt is verified and the verdict stored |
| `PUT /v1/devices/{id}/signing-key` | device | the phone registers its signing public key (the first is pinned) |
| `POST /v1/uploads`, `GET` and `PUT /v1/uploads/{id}`, `POST /v1/uploads/{id}/complete` | device | resumable chunked upload (F) |
| `GET /v1/deidentified/subjects`, `GET /v1/deidentified/results.csv`, `GET /v1/stats` | export | the de-identified zone only (and counts) |
| `GET /v1/athletes/{uid}` | admin | identity, consent history and media of one athlete |
| `DELETE /v1/athletes/{uid}` | admin | withdrawal of consent: erase the athlete everywhere |
| `POST /v1/athletes/{uid}/withdraw` | device | the same erase, asked by the phone that sent the athlete (the body carries its device id; another device is refused with 403, a device token must be that device's); 404 when the athlete is already gone |
| `POST /v1/admin/devices`, `DELETE /v1/admin/devices/{id}/tokens`, `POST /v1/admin/devices/{id}/signing-key` | admin | issue and revoke a device's tokens; replace its signing key |
| `POST /v1/admin/purge-expired` | admin | delete media past their retention date |

**Sync rules** (`_sync_once`). At most `BFA_MAX_BATCH_ATHLETES` (500) athletes per request (413). The three required consent statements must
be agreed and the signer must match the age (under 18 needs a parent or guardian), otherwise that athlete is rejected with a reason. A
signature image must be a PNG. Two requests that collide on a first insert are applied again, up to three times, then the service answers
503 with `Retry-After: 2`. The athlete's server id is a UUID5 of (device, local id). The de-identification gateway (`deid.py`) writes the
second zone on every sync: a pseudonym (HMAC-SHA256 under `BFA_PSEUDONYM_SECRET`, derived from the APAAR, Aadhaar or NSRS number when there
is one, so one person on two phones is one subject), an age band, gender, the assessment month, and the best result per test over all of
that person's attempts. The name, school, ID, signer, assessor, video key, free text and exact date are never copied.

**Database** (`backend/app/models.py`; PostgreSQL in production, SQLite for development and tests). There are two zones: the identified
zone (tables without a prefix, scope `admin`) and the de-identified zone (`deid_*`, scope `export`). The diagram below is generated from the
models, and `backend/tests/test_er_diagram.py` fails if it differs from them in a table, a column, a key marker, a foreign key or a cascade.
In a column list `UK` marks a column that belongs to a unique constraint, which may be a composite one (see the table after the diagram).

```mermaid
erDiagram
  devices {
    string id PK
    string assessor
    string app_version
    datetime first_seen
    datetime last_seen
  }
  device_keys {
    int id PK
    string device_id FK,UK
    string public_key_raw UK
    string alias
    bool hardware_backed
    datetime registered_at
    datetime revoked_at "nullable"
  }
  device_tokens {
    int id PK
    string device_id FK
    string token_sha256 UK
    string label
    datetime created_at
    datetime revoked_at "nullable"
  }
  uploads {
    string id PK
    string device_id
    string athlete_uid FK,UK
    string test_key
    string attempt_id "nullable"
    string key UK
    string kind
    string mime
    int size_bytes
    string sha256
    int offset
    string status
    text part_path
    datetime created_at
    datetime updated_at
  }
  athletes {
    string uid PK
    string device_id FK,UK
    string local_id UK
    string pseudonym
    string name
    int age_years
    string gender
    string school
    string id_type
    string id_number
    date assessment_date
    int mother_cm "nullable"
    string mother_source
    int father_cm "nullable"
    string father_source
    datetime created_at
    datetime updated_at
  }
  consents {
    int id PK
    string athlete_uid FK,UK
    int version
    datetime signed_at UK
    string signer_name
    string relationship
    bool minor
    bool item_assess
    bool item_video
    bool item_data
    bool item_parent_height
    bool item_location
    string assessor
    blob signature_png "nullable"
    datetime received_at
  }
  attempts {
    int id PK
    string athlete_uid FK,UK
    string test_key UK
    string attempt_id UK
    int attempt_no
    bool valid
    float value "nullable"
    string unit
    string confidence
    text method
    json audit
    string video_key "nullable"
    float video_duration_s "nullable"
    int video_size_bytes "nullable"
    json declaration "nullable"
    bool declaration_ok "nullable"
    string declaration_reason
    string video_sha256 "nullable"
    json reasons
    datetime received_at
  }
  results {
    int id PK
    string athlete_uid FK,UK
    string test_key UK
    string status
    float best_value "nullable"
    string unit
    string confidence
    int attempts_count
    datetime updated_at
  }
  media {
    int id PK
    string athlete_uid FK,UK
    string test_key
    string attempt_id "nullable"
    string kind
    string key UK
    string mime
    int size_bytes
    string sha256
    text path
    datetime uploaded_at
    datetime retain_until "nullable"
  }
  sync_log {
    int id PK
    string device_id
    datetime received_at
    int athletes_accepted
    int athletes_rejected
    int attempts_upserted
  }
  deid_subjects {
    string pseudonym PK
    int age_years
    string age_band
    string gender
    string assessment_month
    int mother_cm "nullable"
    int father_cm "nullable"
    datetime updated_at
  }
  deid_results {
    int id PK
    string pseudonym FK,UK
    string test_key UK
    string status
    float best_value "nullable"
    string unit
    string confidence
    int attempts_count
  }
  devices ||--o{ device_keys : "device_id (cascade)"
  devices ||--o{ device_tokens : "device_id (cascade)"
  athletes ||--o{ uploads : "athlete_uid (cascade)"
  devices ||--o{ athletes : "device_id"
  athletes ||--o{ consents : "athlete_uid (cascade)"
  athletes ||--o{ attempts : "athlete_uid (cascade)"
  athletes ||--o{ results : "athlete_uid (cascade)"
  athletes ||--o{ media : "athlete_uid (cascade)"
  deid_subjects ||--o{ deid_results : "pseudonym (cascade)"
```

Two links are not foreign keys, only values that match. `athletes.pseudonym` equals `deid_subjects.pseudonym` (and is not unique in
`athletes`: one person can be on several phones, which is the point). `uploads.device_id` and `sync_log.device_id` hold a device id with no
constraint.

| Unique constraint | Columns |
|---|---|
| `uq_device_key` | `device_id`, `public_key_raw` |
| `uq_athlete_device_local` | `device_id`, `local_id` |
| `uq_consent_athlete_time` | `athlete_uid`, `signed_at` |
| `uq_attempt` | `athlete_uid`, `test_key`, `attempt_id` |
| `uq_result` | `athlete_uid`, `test_key` |
| `uq_media` and `uq_upload_key` | `athlete_uid`, `key` |
| `uq_deid_result` | `pseudonym`, `test_key` |
| (one column) | `device_tokens.token_sha256` |

**Migrations.** Alembic (`backend/alembic.ini`, `backend/migrations/`). There is one revision so far, `0001`, written by hand from the
models; `backend/tests/test_migrations.py` fails if the models and the migration disagree. The URL comes from `DATABASE_URL`, the same
setting the service reads. On SQLite the service creates its tables at start-up. **On PostgreSQL it does not**: the schema is created only
by `alembic upgrade head`, which the compose stack runs as its own `migrate` step before the API starts. The migration has been run on
SQLite only, because there is no PostgreSQL on the development machine.

**Indexes for the 500 ms target.** Every foreign key to `athletes` and `devices` is indexed (`ix_<table>_athlete_uid`, `ix_<table>_device_id`),
`athletes.pseudonym` is indexed (the de-identified result reads every attempt of one pseudonym), `attempts` has
`ix_attempt_athlete_test (athlete_uid, test_key)`, and the unique constraints above also serve the upserts. Whether this meets 500 ms on
PostgreSQL under 50 concurrent phones is **not measured**. The procedure and an empty results table are in `backend/LOAD_TEST.md`.

**Deployment** (`backend/Dockerfile`, `backend/docker-compose.yml`). The image is built from `python:3.11.9-slim-bookworm`, runs as the
unprivileged user `bfa` (uid 10001), has a `HEALTHCHECK` on `/healthz`, keeps no key, password or database file (every secret is an
environment variable read at run time, and compose refuses to start when one is missing), and keeps the media in a volume (`/data/media`).
The stack is PostgreSQL (`postgres:16.4-alpine3.20`, with a healthcheck, a named volume and no published port), then `migrate`, then `api`.
`backend/tests/test_deploy_files.py` checks these rules on the files. **The stack has not been built or started**: Docker is not available
on the development machine.

---

## I. Error cases and how each is handled

"Logged" means an entry in the structured log (`src/core/log.js`): a ring of the last 200 entries kept **in memory**, shown on the About
screen, lost when the app is closed, and holding no names or ID numbers. A persistent log is **planned**. "Both languages" means the message
exists in English and Hindi through `t(en, hi)`; the Hindi has not been checked by a native speaker (KI-005).

| Case | How it is detected | What the assessor sees | What is logged | Status |
|---|---|---|---|---|
| **Crash or kill during a recording** | at the next start, `recover` (`attemptStore.js`) reads every journal | a notice: "n unfinished recording(s) found after the app closed. The video is kept; that attempt was not counted, so record it again." (both languages) | `RECORDINGS_RECOVERED` (warn, with how each was recovered), `RECORDING_JOURNALS_CLEANED` (info), `RECOVERY_FAILED` (error) | built; tested by stopping the store at every step; not yet run by killing the app on a phone |
| **Crash after the video was stored but before the journal was closed** | the journal says stored and a result exists | nothing: the journal is removed | `RECORDING_JOURNALS_CLEANED` | built |
| **Storage full, before recording** | `storageState` from `navigator.storage.estimate()` | a line on the capture screen with the free and the needed megabytes; the Record button stays disabled | `STORAGE_ROOM` (error when full, info when low) | built |
| **Storage full, during or after recording** | `StorageError` `STORE_FULL` from a write | "Storage is full: this attempt was not saved or counted. Free some space on the phone and record it again." (both languages); the camera screen closes | `VIDEO_STORE_FAILED` with the code; a failed piece: `VIDEO_PIECE_NOT_SAVED` | built |
| **The app state cannot be written** (localStorage full) | `persist()` has no guard | the failure surfaces as an error in the finishing step | `JOURNAL_CLOSE_FAILED`, a misleading name for this cause | **gap**: the planned fix is the state store (E) |
| **Camera permission denied, or no camera** | `getUserMedia` rejects | "Camera access is off", with the settings to change and Try again; or "No camera found"; for Weight and typed Height a button to enter the result by hand | none | **gap**: handled on screen, no log entry |
| **Location permission denied** | `position.js` failure `denied` | nothing: location is optional and the test carries on | recorded in the signed declaration as `no_fix: permission_denied` (also `consent_not_given`, `position_unavailable`, `timeout`) | built |
| **Athlete leaves the frame** | no pose, or the posture gate fails; for the runs `nostart` or `nofinish` | the live line "NO PERSON: Step into frame" or the gate's reason; Height shows "PAUSED, adjust distance" and its hold clock stops; Sit-ups skips the frames and the window still ends on the clock; a run with no start or finish seen is rejected ("Start not detected", "Finish line not crossed") with advice | the attempt's `meta` keeps the frame counts (`frames`, `usableFrames`); no log entry for the live message | built |
| **Dark or bright video** | **no dedicated detector exists** (no brightness check) | only indirectly: no pose found ("NO PERSON"), a rejection "Start not detected", or for the ball "Phone or lighting changed" | none | **planned**: a brightness check on the first frames; not built |
| **More than one person** | a second person visible on a pose test that does not expect a helper | "Multiple people: only the athlete may be in the frame". For Sit-ups and Sit & Reach two people are expected, and the athlete is the one lying with legs along the floor (`pickAthlete`). In the timed runs the person nearest the motion is read for the torso finish (`pickAthleteByMotion`) | none | built for the pose tests; **limit**: the motion tests cannot tell two runners apart ([MODEL_CARDS.md](MODEL_CARDS.md)) |
| **Low frame rate** | measured over 2.5 s (`checkVideo`), and later the rate the analysis saw (`effectiveFps`) | below 27 fps or 1280 by 720: recording blocked with the reason. 27 to 29: allowed, "rated amber". A slow analysis: "Reduced accuracy: frame rate n fps is under the m fps this test needs", amber | `CAMERA_VIDEO` (info: size, rate, action); the cap is in the result's audit | built; thresholds not yet checked on real phones (KI-003) |
| **Moved camera, or a hand-held phone** | `sprPrelude` (global motion above 8), `camMove` above 0.4 percent, `cameraMoved` for a calibration (2 percent shift) | a timed run: "Phone moved", rejected, "hold it still and record again". A hand-held recording: amber, and says hand-held. A calibration: the reference is void and must be set again | `CALIB_CAMERA_MOVED` (info) | built; only a shift is seen, not a turn or a zoom (KI-004) |
| **Phone rotated or turned** | the picture's shape differs from when the reference was set (`calibrationState` returns `size_changed`, aspect ratio over 1 percent different); for a tapped Height mark, the tilt sensor (`currentOrientation`: pitch, roll, and a heading change over 12 degrees) says the phone was moved or turned since the lock | "The picture changed since the reference was set: set it again" (both languages); the old reference is not used and the result falls back to the assumed-distance scale, amber; outside the camera screen a rotate overlay asks the user to hold the phone upright when it is in landscape | `CALIB_CAMERA_MOVED` (info) for a moved reference; no entry for the shape change | built; a turn or a zoom without a shift of the picture is not seen by the timing tests (KI-004) |
| **Failed signature** | `signDeclaration` returns `signed: false`, or `SIGN_VERIFY_FAILED` | the attempt is counted on the phone and marked unsigned with the reason | `DECLARATION_UNSIGNED` (warn, with the reason code) or `DECLARATION_FAILED` (error) | built; the video of an unsigned attempt is never queued; on the server `declaration_ok` is false with a reason and an upload is refused (422 `DECLARATION_NOT_VERIFIED`) |
| **Failed sync** | the fetch fails, or the server answers an error | "Not sent: could not reach the server. Check the address and the connection.", or "The server refused the key", or "Server error n" (both languages); the assessor presses Sync again | `SYNC_SIGNATURE_READ_FAILED` only; the server writes a `sync_log` row per accepted batch | built: the queue with backoff and parking (F); the status line shows what is waiting and what failed; **never run on a phone** |
| **Altered stored file** | a hash that differs from the declaration | on the **server**: completion answers 422 (`HASH_MISMATCH` or `DECLARATION_MISMATCH`) and the partial file is deleted. On the **phone**: nothing today | none on the phone | **gap**: `seal.js` would fail closed with `SEAL_OPEN_FAILED` but is not wired (E); the resumable upload compares the hash with the signed declaration on the server (J); the old `POST /v1/media` was removed on 9 Dec |
| **Pose model missing or altered** | `fetchVerified` (size, then SHA-256) | "The pose-AI file is damaged. Reinstall the app." or "could not be read"; the pose tests do not start | `POSE_START_FAILED` or `POSE_RUNTIME_MISSING` (error) | built; fails closed |
| **Recording cannot start** | no `MediaRecorder`, or `beginRecord` fails | "The recording could not start on this phone", or the storage message; nothing is counted | `NO_RECORDER`, `RECORDER_START_FAILED` or `VIDEO_STORE_FAILED` | built |
| **Short clip** | below the test's minimum | analysed; "Short clip: under n s, so this result is rated amber" | in the result's audit | built (ruling C27) |

---

## J. Threat model

**Assets.** The athletes' identity data and signed consents (mostly children's data); the attempt results; the videos and photos; the
declaration that binds an attempt to its video; the phone's signing key (in the Keystore); the API keys and device tokens; the pseudonym
secret; the de-identified dataset.

**Entry points.** The phone app and its local storage; the Android shell and its bridge (`AndroidBridge`); the sync API; the upload
endpoints; the export endpoints; the admin endpoints; the build and its files (the pose models, the vendor runtime, the APK).

**Trust boundaries.** (1) The assessor and athlete versus the app: the two confirmations are the control, and the app cannot know whether a
clip is live. (2) The WebView page versus the Keystore: the page can ask the bridge to sign but never holds the key. (3) The phone versus
the server: the server verifies the declaration and recomputes size and hash, and trusts nothing the phone says about them. (4) The
identified zone versus the de-identified zone: separate tables and API scopes, joined only by a pseudonym whose secret lives in the
server's configuration.

| Threat | What is built | What is not defended, or not yet built |
|---|---|---|
| **Tampering with a clip** after recording | the SHA-256 and size of the stored video are inside the signed declaration; the resumable upload recomputes both from the received bytes and refuses a mismatch; the read-back after storing catches a write error | on the phone nothing checks the file again before upload (sealing is not wired); the page's only upload is the resumable route, which refuses a video without a verified declaration and recomputes the hash and size on the server (the old `POST /v1/media` was removed on 9 Dec; KI-017 is fixed) |
| **A forged declaration** | ECDSA P-256 over canonical bytes; the server accepts only a key the device registered; the first registration is pinned and a replacement needs an admin; athlete, test, attempt and size are cross-checked | the page does not yet register its key or send the signed declaration, so today the server holds no verified declaration from a real phone; a phone without a Keystore signs nothing (it is **unsigned**, and never sent as signed) |
| **Passing off a pre-made video as a live attempt** | the live capture path: the recorder takes the camera stream, the journal and the piece timeline exist, and the athlete and the assessor each confirm | nothing in the code proves the camera saw a live scene: a phone filming a screen would be accepted. The control is the assessor and the audit of the stored video. **Not defended technically** |
| **Replay** of a sync or an upload | a sync is idempotent (an exact repeat changes nothing); an upload with the same key and a different hash or size is refused (409); a completed upload is acknowledged, not duplicated | there is no timestamp or nonce on a sync batch: an old batch replayed with the same attempt ids rewrites those attempts to the old values (the same gap as FSR-4.2.5: no append-only history) |
| **A stolen or lost phone** | the Keystore key is not exportable; there is no account on the phone; the roster's bin deletes an athlete's data | the local data is **not encrypted** (sealing is not wired), so anyone with the unlocked phone can read it; the sync key typed into the app is in the page state; there is no remote wipe |
| **A rogue or leaked device token** | per-device tokens are bound to one device id, stored only as a SHA-256, and revocable at once; the signing key is separate | a shared `device` key (from `BFA_KEYS`) works for any device id; the old `POST /v1/media`, which did not check the binding, was removed on 9 Dec (KI-017, fixed); every upload route checks it |
| **Data in transit** | the page's Content Security Policy allows only its own files and `https:` connections; the Android build forbids cleartext traffic | the compose stack does not terminate TLS itself, so it sits behind a TLS proxy or load balancer, or the service is given its own certificate (`BFA_TLS_CERT` and `BFA_TLS_KEY`, `python -m app.serve`; tested with a throw-away certificate, never on a deployed host); certificate pinning is not built |
| **Data at rest** | the server keeps the two zones in separate tables and scopes; media are files in a volume; separate PostgreSQL roles per zone are described in `backend/README.md` | the identity number (APAAR, Aadhaar-linked or NSRS) is encrypted in the database with AES-256-GCM under `BFA_DATA_KEY` (`app/crypto.py`; without the key it is stored as plain text and the service warns); the stack as shipped uses one database role and no disk encryption; media files are not encrypted (use an encrypted volume); the real retention period is not set (`BFA_RETENTION_DAYS` defaults to 0) |
| **Re-identification of the analytics data** | the pseudonym is an HMAC under a secret kept outside the analytics zone; name, school, ID, exact date and free text are never copied; a test asserts this | a small cell (one athlete of an age band, gender and month) can identify a person by itself; the secret must never change or leave the server |
| **Withdrawal of consent not completed** | `DELETE /v1/athletes/{uid}` removes the athlete, consent, attempts, results, media files and the de-identified subject (unless the person is still held under another phone) | the partial file of an unfinished upload is not removed (its `uploads` row is, by cascade; KI-018); copies already exported are outside the system; the phone's bin button does not touch a copy already synced |
| **Supply chain** | the pose models and runtime are pinned by SHA-256 and checked before use; tool versions are pinned; the release-hygiene checks scan for secrets and remote requests | the Python dependencies are lower-bounded, not pinned (`backend/requirements.txt`); the container base image is pinned by tag, not by digest |
| **Denial of service** | a sync batch is limited to 500 athletes, a file to `BFA_MAX_MEDIA_MB`, a chunk to 8 MiB; the service answers 503 with `Retry-After` when the database is busy | no rate limiting in the service (to be done at the proxy) |

**Not defended, stated plainly:** a determined assessor who wants to fake an attempt; a rooted phone that lets the page call the bridge with
chosen bytes (the Keystore signs what it is given, and the page decides what to ask it to sign); anyone holding the unlocked phone; and the
gaps in the right-hand column above. Each is also a row in [Known_Issues.md](Known_Issues.md) or the requirements matrix when it affects a
requirement.
