# Low-level design

Everything below is read from `ios/iphone-pwa/index.html` and `backend/`. Thresholds are the values in the code today; none is a
validated figure (see [MODEL_CARDS.md](MODEL_CARDS.md)).

## The web app

One file, no framework. Sections: tokens and components (CSS), print layout, the engine (pose helpers, per-test analysers,
`computeAttemptResult`), the UI layer (screens in `SCR.*`, actions in `ACT`), and the router with history handling.

**State** (`localStorage`, key `sai_ios_state_v5`): `athletes[]` (with `consent`, parental height), `results["athleteId:testKey"]`
(best attempt plus `attemptsHistory[]`), `session`, `sequencing`, `trackLines` (per timed test), `sync`, `assessor`, `theme`, `lang`.
**Media** (IndexedDB `bfa_media`, store `media`): attempt videos `v:athlete:test:n:stamp`, the scale photo `p:athlete:weight`, consent
signatures `s:athlete:consent:stamp`. An attempt keeps only metadata (key, duration, size, declaration, uploaded).

**Attempt result**: `{valid, value, unit, confidence GREEN|AMBER|RED, method, audit[], video?}`. A rejection has `valid:false`,
`value:null`, and the reason in `method` and `audit`.

**Capture** (`renderCapture`): `getUserMedia` (60 fps asked for the 30 m run, shuttle and ball tests; 30 fps for the pose tests and the endurance run), `MediaRecorder` on the
raw stream with a bitrate derived from the test's size limit (700 kbps for the endurance run), stop allowed after 2 s and the attempt
evaluated even if short, auto-stop at the test's maximum (17 minutes for endurance). Recording is disabled until the declaration is
confirmed and, for the timed and ball tests, the lines are set.

## Tests

### Pose tests (MediaPipe Pose Landmarker, full model with lite and CPU fallbacks, segmentation masks on)

- **Height**: pixel-to-cm from the wall reference (a sticky note of known size, a photo, or taps), head vertex from the segmentation mask. Corrected after testing on real people: the head is compared with the mark in rows corrected for the phone's tilt; a tapped mark is trusted for the session but rejected if the phone is moved or turned; the scale of a tapped mark comes from the floor or the heels, not from an assumed note size; a height outside 85 to 215 cm is rejected. An optional printed A4 marker (`a4_marker.html`) gives the scale directly.
- **Sit & Reach**: knees straight ≥ 165° and not lifted; hands within 5 cm of each other; reach measured from the **heel**, score = 23 cm + reach (the tape's 23 cm mark is the heel line); the score is the farthest steady hold of 2 s (10th to 90th percentile within 3.5 cm), so recording length does not matter; the recording stops 0.6 s after the athlete sits back, or 4 s after the hold.
- **Vertical jump**: the index fingertip of the raised arm (wrist above the shoulder by 0.22 × shoulder-to-ankle, elbow ≥ 145°). **Standing reach** = a 0.4 s hold with the arm raised, ankles within 3.2 cm of the floor, fingertip steady within 3 cm. **Jump reach** = the highest fingertip in the airborne window (median of the two highest readings, at least 3 visible frames). Score = jump reach − standing reach, 3.5 to 130 cm. The airborne window needs both ankles, hips and shoulders to rise together; drift over 30 cm from the take-off spot is a foul; flight ≤ 0.75 s. Ankle lift is a cross-check: a gap beyond +25 or −12 cm downgrades to amber.
- **Broad jump**: two-foot take-off and landing, no walk-up, no stepping or falling backward after landing; take-off line (lead toe) to the rear-most heel at landing. Body travel is a cross-check only: the result is green only when it agrees.
- **Sit-ups**: state machine supine (torso ≤ 28° and hip ≥ 104°) → curl (torso ≥ 46° and hip ≤ 90°) → supine. Count window 45 s from the first valid frame. Knees must be at most 100° (handbook: under 90°, plus 10° for pose noise). Fouls per rep: **2a** fingers not clasped (wrist-to-ear ratio > 0.85), **2b** elbow pushed off the floor or partial curl or elbows not reaching the knees, **2c** elbows and back not returned flat. There is no resting rule.

### Video-motion tests (no pose model; a phone on a stand or held in the hand)

Frames are drawn to a 256 px wide canvas (512 for the ball) and compared with the previous frame (or a background model).

**Hand-held phone.** The programme's setting has no equipment, so a coach may hold the phone. `sprShift` measures how far each frame
has moved against a reference frame: row and column brightness profiles in eight bands per axis, matched over a range of 9% of the
frame to a fraction of a pixel (parabola through the best three costs); the median of the bands is used, so an athlete covering one
or two bands does not fool it, and an axis with too little texture counts as no shift. The reference frame is saved with the tapped
lines (`sai_trackref_<test>`), so a phone moved between athletes still finds them. `sprMotion` interpolates the previous frame to the
current frame's position before it compares them, and reports positions in the reference frame's coordinates; the ball's background
model is compared the same way. The lines are drawn where they are on the ground now. The jump tests align each recorded frame the
same way (`alignPose`: vertical shift for the vertical jump, horizontal for the broad jump). The spread of the shift over the
recording (`camMove`, per cent of the frame width) above 0.4 rates a timing or ball result amber and says it was hand-held.

- **30 m run** (`sprintAnalyze`): per frame the share of pixels that changed by more than 22 grey levels and their centre. Noise floor from the first 8 to 24 frames. **Start** = first run of 3 frames above the floor near the start line, walked back across gaps of up to 2 frames. **Finish** = the motion centre crossing the finish line, interpolated between frames. Rejected if the phone moved (mean frame change > 8), no start or finish is seen, or the time is outside 2.5 to 20 s.
- **Shuttle** (`shuttleAnalyze`): position p along the course (0 start line, 1 far line). Phases: reach p ≥ 0.88, return to ≤ 0.7, reach ≤ 0.15, leave ≥ 0.3, reach ≥ 0.88, return ≤ 0.7, then cross p ≤ 0. Finish = that last crossing; a dip below 0 on the middle turn does not stop the clock. Time 7 to 30 s. Always amber.
- **Endurance** (`enduranceAnalyze`): one line; the direction is the side the athlete starts on. A crossing is counted after the centre has been 3% of the frame behind the line. Crossings within 8 s of the start are the departure and are dropped; the last lap's crossing stops the clock (2 laps of 400 m or 4 of 200 m). Time 1:20 to 17:00. Amber if the laps are very uneven (longest > 1.8 × shortest, or a lap under 20 s).
- **Medicine ball** (`ballAnalyze`): a background model learned while idle and frozen at record start. Foreground blobs beyond 1.2 m past the throw line, sized 0.2 to 4 × a ball of 0.22 m, compact (aspect 0.35 to 2.8, fill ≥ 0.35), linked frame to frame into a path (gate 20 m/s × frame time + 2 diameters). The path needs at least 4 points and 0.8 m of progress. **Landing** = the first point whose bottom reaches the ground line between the two tapped marks (within 0.3 diameter), interpolated between frames. Distance = along-lane offset from the line, scaled by the marker's distance. 1.2 to 25 m. Amber if the landing is beyond 1.6 × the marker distance or the tracking is sparse.

All lines and marks are fractions of the frame width, in the reference frame's coordinates, and are kept per test until reset.

## Report and PDF

`recordBody(athlete)` renders the 4b layout once and is used for the phone view and the A4 page (`pdfAthlete`). BMI (`bmiH`) is shown from height and weight; the adult bands (18.5, 25, 30) only for age 18 and over. Print uses `#print-root` and `@page A4`; in the Android app `window.AndroidBridge.print()` opens the system print screen.

## Backend

`backend/app/main.py`, `models.py`, `deid.py`, `security.py`. Contract in `backend/openapi.json`, schema in `backend/schema.sql`
(both generated by `backend/scripts/export_contract.py`). A sync is applied in one transaction and is idempotent: athletes by
(device, local id), consents by signing time, attempts by attempt id. The server recomputes each result from the attempts with the
handbook's rule (highest for jumps, throws and sit-ups, lowest time for the 30 m run, shuttle and endurance, latest valid for height).
The de-identified result counts every attempt of the same pseudonym, so one person on two phones is one subject.

## Android shell

`app/webapp`: `WebAppActivity` answers requests for `https://appassets.androidplatform.net/*` from `assets/www`, with the types a
module script and WebAssembly need; it forwards the camera permission and the file chooser, and exposes `AndroidBridge.print` and
`saveFile`. See [`../app/BUILD.md`](../app/BUILD.md).

---

# Skeleton to fill (2 Dec)

Parts of the text above predate the split of the page into modules under `ios/iphone-pwa/src/` and the new capture rules; it is rewritten section by section. The final LLD is 10 to 20 pages (`docs/DOCUMENT_SCHEDULE.md`). Each heading says what goes in it and when.

## A. Module map
`src/core`, `src/measure`, `src/protocol`, `src/export`, `src/integrity`, `src/sync`, `src/models`, `src/about`; what stays in index.html and why; the rule that logic moves out. *(9 Dec)*

## B. State machines (diagrams)
1. The battery and the session (individual, coach, athlete-wise, test-wise, resume). *(6 Dec)*
2. Each test's capture state: lines set, declaration, countdown, recording, auto-stop, analysis, accepted or rejected, retake. *(6 Dec)*
3. **Sit-up counting** (`situpCounter.js`): flat, rising, top, falling, counted or fouled; the "ready, go, stop" clock. *(6 Dec; the code exists)*
4. **Shuttle turns** (`shuttleAnalyze`): out, turn, back, turn, out, turn, back, crossing; the legs. *(6 Dec; the code exists)*
5. The upload queue: pending, waiting, done, failed. *(after block C6)*

## C. Per-test model integration
For each of the ten tests: input (pose landmarks or motion records), the modules that read them, the thresholds (each in TUNABLES.md), the output and the confidence rules. *(8 Dec)*

## D. Video pipeline
Camera request, the 1280×720 and 27 fps rule, recording with a bitrate budget, limits and countdown, the declaration, per-record IndexedDB storage with quota handling, SHA-256 in pieces, deletion after a confirmed sync. *(after block C1; 10 Dec)*

## E. Integrity and storage
Canonical JSON, the signed declaration, the location sidecar, AES-GCM sealing with a Keystore-wrapped key, what fails closed. *(after block C3 and C5; 12 Dec)*

## F. Sync queue
Item states, backoff and Retry-After, the upload set (C42), resumable chunked upload, idempotence and the rule that synced results are never overwritten: corrections append and keep the audit trail. *(after block C6; 14 Dec)*

## G. Report generation
Hindi and English report card, KHOJ names and units, shuttle legs, PDF through the print service, the 10 s budget. *(10 Dec)*

## H. API and database
OpenAPI summary, authentication (per-device keys), the ER diagram, migrations, indexes for the 500 ms response target. *(after block D; 14 Dec)*

## I. Error cases and how each is handled
Crash and resume, storage full, permission denied (camera, location), athlete leaving the frame, dark or bright video, more than one person, low frame rate, a moved camera, a failed signature, a failed sync, an altered stored file. For each: what the assessor sees (both languages), what is logged. *(skeleton 6 Dec; final 14 Dec)*

## J. Threat model
Assets, entry points, trust boundaries, threats and mitigations (tampering with a clip, forged declaration, replay, a stolen phone, a rogue device key, data in transit and at rest), and what is not defended. *(10 Dec)*
