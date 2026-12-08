# Tunable numbers

Every number below is **our own design**: the rulings, the handbook and the Concept Note do not give it. Each is a named constant in the code, with the reason in a comment. **All of them are marked "tune from pilot"**: they are first guesses that keep a result from being claimed more precise than the phone could make it, and the pilot of 5 Dec and the device runs are where they get their real values.

How to read the last column: *what to look at* is the measurement that tells you whether the number is right; *how to change it* is the one place to change it (tests that pin the number must be changed with it, on purpose).

## Scale references and the camera

| Name | File | Value | Why this value | What to look at, and how to change it | Status |
|---|---|---|---|---|---|
| `CALIBRATION_MAX_AGE_MS` | `src/measure/calibration.js` | 2 h | A reference is set per station for one session; an older one means the phone or the station has probably moved. Two hours covers a session. | Do assessors lose a good reference to the clock? Count "reference is old" messages in the pilot. Change the constant. | tune from pilot |
| (rule) reference expires on a **new session** or a **camera move** | `calibrationState` | on | Owner decision 2 Dec. A new session is `state.session.startedAt`; a reference with no session stamp counts as another session (fails closed). | Not a number. | decided |
| `CAMERA_MOVE_MAX_FRACTION` | `src/measure/calibration.js` | 0.02 of the frame width or height | 2% is about 14 px of a 720 px frame, and about 5 cm on the wall at 2.5 m: less than a lean on the stand, more than sensor noise. Only a sideways or up-down shift is seen, not a turn or a zoom. | False alarms (a still phone flagged as moved) and misses (a moved phone not flagged). Log entry `CALIB_CAMERA_MOVED`. Change the constant. | tune from pilot |
| `VIDEO_REQUIRED` (1280×720, 30 fps) | `src/protocol/videoQuality.js` | 720 / 1280 / 30 | Concept Note 6.3 and 9.1 item 5 (second-hand): at least 720p at 30 fps. Not ours to tune. | n/a | fixed |
| `BLOCK_BELOW_FPS` | same | 27 fps | Owner decision 2 Dec: a delivered picture below 1280×720, or a measured frame rate under 27 fps, blocks the recording with a bilingual message. The frame rate is measured from the frames the decoder shows over 2.5 s, so it jitters. | The device probe results: which phones sit between 24 and 30 fps, and how much the 2.5 s measurement jitters on a real phone. | **confirm from probe** |
| `FULL_FPS_FROM` | same | 29 fps | 27 up to (not including) 29 fps is allowed and a green result is capped at amber with the reason; 29 and above counts as 30 (cameras deliver 29.97). The owner wrote "27 to 29 fps"; read as [27, 29). | Same. | **confirm from probe** |

## Capture limits and the hold

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `NEAR_MAX_SHARE`, `NEAR_MAX_FLOOR_SEC` | `src/protocol/limits.js` | 10 % of the maximum, at least 5 s | C27 asks to "warn near the limit" without a number. 3 s on a 30 s clip is too little to act on; 5 s on a 17 minute run is far too little. | Do assessors act on the countdown? Change the constants. | tune from pilot |
| `HOLD_REQUIRED.height` | `src/protocol/limits.js` | 3 s and 18 valid frames | The 10 s is the shortest clip, not the hold. The measurement reads the steadiest window of at least 6 valid frames; 3 s keeps the median on a few dozen frames even at a low frame rate. The athlete is not asked to stand still for 10 s. | Height spread against the tape in the pilot; if it is noisy, raise the seconds. Change the constant. | tune from pilot |

## Timed runs

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `POSE_WINDOW_MS` | `src/measure/sprintFinish.js` | ±500 ms | Owner decision 2 Dec: the pose is read only within 0.5 s of the approximate crossing. | `pose_minus_motion_ms` in `tools/validation/sprint_check.mjs`. | decided |
| `POSE_LEAD_MS`, `POSE_TRAIL_MS` | same | 650 ms, 650 ms | The live loop cannot know the crossing in advance, so it starts the pose when the motion centre is predicted to reach the line within 650 ms (the window plus a margin, since the motion centre runs ahead of the torso) and keeps it 650 ms after. | `pose_frames` per clip: too few means the window is too short for a slow phone. Change the constants. | tune from pilot |
| `POSE_MIN_VISIBILITY` | same | 0.5 | A landmark below the model's own 0.5 visibility is not used for the torso. | How often `finish_source` falls back to `motion` with `no_pose`. | tune from pilot |
| `POSE_MAX_GAP_MS` | same | 250 ms | The two pose frames that bracket the crossing may be at most this far apart: 250 ms is 1.5 m at 6 m/s, too far to trust a straight-line interpolation. | A slow phone that reads the pose every 300 ms never gives a torso time; raise it only with evidence that the error stays small. | tune from pilot |
| `POSE_MAX_DISAGREE_MS` | same | 650 ms | A pose crossing further than this from the motion crossing is believed to be the wrong person or a bad detection. | `pose_minus_motion_ms` on real clips: the usual gap is the lead of the motion centre (about 100 to 200 ms). | tune from pilot |
| `VERTEX_BAND` | `src/measure/motionTiming.js` | 0.03 of the course | The shuttle's turn time is the middle of the time spent within 3 % (30 cm of 10 m) of the line end. With very unequal legs (1.8 s next to 4.5 s) the method is off by up to 0.13 s; realistic legs (2 to 3.6 s) are read within 0.12 s. | Legs against a stopwatch on real runs. | tune from pilot |
| `HANDHELD_PCT` | `src/measure/motionTiming.js` | 0.4 % of the frame width | Above this spread of the per-frame shift the phone was clearly moving and the result is amber. Moved from the page unchanged. | `camera_move_pct` in `sprint_check.mjs` on stand-mounted and hand-held clips. | tune from pilot |
| `READY_AT_MS`, `GO_AT_MS` | `src/core/cues.js` | 1500 ms, 3500 ms | The handbook fixes no timing for "ready" and "go"; the lead-in lets the athlete lie down. | Do athletes start together with "go"? Change the constants. | tune from pilot |
| `TIME_EPS_MS` | `src/measure/situpCounter.js` | 1e-6 ms | A frame exactly on the end of the sit-up window is inside it; this allows for the rounding of adding times. Not a tuning value; listed so it is not mistaken for one. | none | fixed |

## Phone limits and the jumps

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `MIN_FPS_FOR_GREEN` | `src/measure/confidence.js` | height 5, sit-and-reach 8, jumps 30, ball 25, 30 m 25, shuttle 25, sit-ups 10, 800 m 15 fps | The frame rate at which each test can still be placed to one frame. A phone below it is capped at amber (Concept Note 8.2: confidence includes frame rate and device tier). | `fps_effective` against the error of the same attempt in the pilot CSV. Change the table. | tune from pilot |
| `DYNAMIC_POSE_TESTS` | same | vertical and broad jump | On a CPU-only phone the pose model is too slow to follow a jump; those two are capped at amber. | `tier` and `pose_ms` in the pilot CSV. | tune from pilot |
| `SIDE_ON_MAX_SHOULDER_RATIO`, `MIN_SIDE_ON_SHARE` | `src/measure/verticalJump.js` | 0.55; 70 % of frames | The shoulder gap divided by the shoulder-to-hip distance is about 0.8 square-on and under 0.4 side-on; 0.55 is between. | Real jump clips, side-on and not. | tune from pilot |
| `STANDING_REACH_HOLD_MS` | same | 1000 ms | Matches the on-screen instruction ("hold 1 second"). | n/a | fixed to the instruction |
| `STANDING_REACH_MAX_DRIFT_CM`, `STANDING_REACH_MAX_BEFORE_JUMP_MS` | same | 3 cm; 6 s | How still the reach must be, and how recent. | Real jump clips. | tune from pilot |

## Storage, integrity and sync (block C)

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `RESERVE_BYTES` | `src/protocol/storage.js` | 50 MB | Room kept free beyond the clip itself (the result record, the log, the next attempt's start); a recording does not start if one clip plus this does not fit. | Phones that refuse to record with space left: `STORAGE_ROOM` entries in the log. | tune from pilot |
| `WARN_CLIPS` | same | 3 | Warn when fewer than three more clips of the largest size for that test would fit. | Same. | tune from pilot |
| recorder piece interval | `index.html` (`recorder.start(1000)`) | 1000 ms | How often the recorder emits a piece that is also written to storage, so a kill loses at most the last piece. Under the load of frame analysis the browser can emit every few seconds (seen 3 s in the end-to-end test). | `VIDEO_PIECE_NOT_SAVED` entries and the size of the piece gaps on the Narzo. | tune from pilot |
| `MAX_FIX_AGE_MS`, `MAX_GOOD_ACCURACY_M` | `src/integrity/gps.js` | 60 s; 100 m | A position older than 60 s at the moment of recording does not say where the test was done; one less accurate than 100 m is kept but flagged. | Real fixes on the Narzo. | tune from pilot |
| `BASE_DELAY_MS`, `MAX_DELAY_MS`, `MAX_ATTEMPTS`, `MAX_RETRY_AFTER_MS` | `src/sync/backoff.js` | 2 s; 15 min; 12 tries; 1 h | First wait, longest wait, tries before an item is parked for the assessor, and the longest server `Retry-After` obeyed. The 30 s reconnection target (U-SYNC.12) needs the first tries to be quick. | Time to drain the queue after reconnection in the demo run. | tune from pilot |

## Result bands (green or amber)

One constant is used by the band, by the reason that says why the result is amber, and by the migration of old records (`src/core/migrate.js`), so the three cannot drift apart. `tests/result_reasons_page.test.js` pins each on its edge: a value exactly on the limit is green with no reason, a value just past it is amber with exactly one reason.

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `HEIGHT_GREEN_SPREAD_CM` | `src/measure/bands.js` | 3.5 cm | Largest spread of the readings in the steadiest window for a green height. Own design, a first guess written into the page before the standards; no handbook, ruling or Concept Note number. Moved here unchanged. | Spread of the height readings against the tape in the pilot. Change the constant. | tune from pilot |
| `HEIGHT_VALID_SPREAD_CM` | same | 5 cm | A height whose readings spread more than this is not accepted as a result: rejected as a free retake (`HEIGHT_UNSTEADY`). Own design, moved unchanged. | Same. | tune from pilot |
| `HEIGHT_GREEN_ROLL_DEG` | same | 10 degrees | Largest median head tilt for a green height. Own design, moved unchanged. | The `headRoll` readings against the tape in the pilot. | tune from pilot |
| `GREEN_FRAME_MS` | same | 40 ms | Largest analysis time per frame for a green 30 m or 800 m result. Own design, moved unchanged. | `frame_ms` against the error of the same run in the pilot CSV. | tune from pilot |
| `GREEN_MAX_GAPS` | same | 6 | Most tracking gaps between the start and the finish for a green 30 m result. Own design, moved unchanged. | Same. | tune from pilot |
| `GREEN_MIN_START_RATIO` | same | 1.5 times the noise | Smallest ratio of the start signal to the noise for a green 30 m or 800 m result. Own design, moved unchanged. | Same. | tune from pilot |
| `BALL_GREEN_FRAME_MS` | same | 45 ms | Largest analysis time per frame for a green ball throw. Own design, moved unchanged. | Same, on ball clips. | tune from pilot |
| `SITREACH_MIN_EXCURSION_CM` | same | 5 cm | A forward reach under this is read as "sitting still", not a reach: rejected as a free retake. Own design, moved unchanged. | Reach excursions in the pilot. | tune from pilot |
| `VJ_CROSS_MAX_CM`, `VJ_CROSS_MIN_CM` | same | +25 cm, -12 cm | The jump reach minus the ankle lift must lie between these for the fingertip and ankle readings to agree (`crossCheckAgrees`); outside, the result is amber with `CROSS_CHECK_DISAGREE`. Own design, moved unchanged. | The two readings on real jump clips. | tune from pilot |
| `BJ_TRAVEL_MIN_RATIO`, `BJ_TRAVEL_MAX_RATIO` | same | 0.65, 1.05 of the body's travel | The toe-to-heel distance must be within these shares of the distance the body travelled (`travelAgrees`); outside, the result is amber with `TRAVEL_DISAGREE`. Own design, moved unchanged. | Same, on real broad-jump clips. | tune from pilot |

Values moved here from the page without change (job structured-results, round 2).

## Sit and Reach (job sitreach, KHOJ Test 3)

The numbers that come from the handbook are in `src/protocol/sitReach.js` (profile `KHOJ_2026`) and are **not** tunable: the 0 to 53 cm scale, the 23 cm heel line, the 2 s hold, the heel gap of about 30 cm. Everything below is in `src/measure/sitReach.js`, is **invented**, and is marked **tune from validation** (field validation 12 to 15 Dec): a first guess that was never measured on a real athlete. "Existing" means the number was an inline literal in `index.html` and is now named, unchanged.

| Name | Value | Rule it serves | Why this value | Status |
|---|---|---|---|---|
| `SITREACH_REACH_MIN_LEG_RATIO`, `SITREACH_REACH_MAX_TRUNK_DEG`, `SITREACH_REACH_MIN_CM`, `SITREACH_MIN_REACH_FRAMES` | 0.68, 78 degrees, -18 cm, 5 frames | what counts as a reaching frame | existing (inline in the page before) | tune from validation |
| `SITREACH_HOLD_SPREAD_CM`, `SITREACH_HOLD_MAX_GAP_MS`, `SITREACH_LIVE_HOLD_SPREAD_CM` | 3.5 cm, 400 ms, 4.5 cm | steadiness of the 2 s hold | existing; the live auto-stop is 1 cm looser because live values are not smoothed | tune from validation |
| `SITREACH_KNEE_STRAIGHT_DEG`, `SITREACH_KNEE_REACH_MIN_DEG`, `SITREACH_KNEE_FOUL_SHARE` | 165, 162 degrees, 15 % | knees straight | existing | tune from validation |
| `SITREACH_WRIST_MAX_CM` | 5 cm | two hands together (wrists) | existing | tune from validation |
| `SITREACH_MIN_CHECK_FRAMES`, `SITREACH_MIN_CHECK_SHARE` | 3 frames, 50 % of the hold | a check is "verified" only if this many frames carry a reading | the old two-hand check used 3 readings; 50 % is a guess | tune from validation |
| `SITREACH_LM_MIN_VIS` | 0.5 | visibility of a landmark used by the new checks | the page uses 0.35 to 0.55 for its other landmarks | tune from validation |
| `TOES_UP_MIN_DEG`, `TOES_NOT_UP_BELOW_DEG` | 55, 35 degrees above the floor | toes pointing upwards | 90 is a foot standing upright, a relaxed foot falls back to about 60 to 70. At or above 55 is read as up; below 35 (nearly flat) is rejected; between them is amber, not a foul. | tune from validation |
| `HEEL_GAP_TOLERANCE_RATIO` | 0.5 (reject above 45 cm) | heels about 30 cm apart | "approximately 30 cm" has no tolerance in the handbook. A side view can only under-read the gap (the gap is across the picture), so only a gap beyond 45 cm in the picture is a clear violation; anything smaller proves nothing and stays amber. | tune from validation |
| `SITREACH_FINGERTIP_MAX_CM` | 5 cm | fingertips aligned | same as the old wrist rule | tune from validation |
| `PALM_TILT_OK_MAX`, `PALM_TILT_REJECT_AT` | 0.15, off (infinity) | palms facing downwards | thumb-to-little-finger height over hand length: about 0 for a flat hand seen from the side (palm down and palm up alike), about 0.4 for a hand on its edge. The pose model's thumb and little-finger points are noisy, so a tilt above 0.15 is amber (SITREACH_PALMS_UNVERIFIED) and never rejected until validation numbers exist (owner decision 8 Dec). | tune from validation |
| `BOUNCE_MIN_AMPLITUDE_CM`, `BOUNCE_MAX_CYCLE_MS`, `BOUNCE_MIN_CYCLES` | 3 cm, 1000 ms, 2 swings | no bouncing | landmark noise is about 1 cm; a bounce takes well under a second; one hesitation is allowed | tune from validation |
| `SUDDEN_MAX_SPEED_CM_S`, `SUDDEN_WINDOW_MS` | 75 cm/s over 250 ms | no sudden forward movement | a slow reach of 27 cm in 3 s is 9 cm/s; 75 is more than eight times that | tune from validation |
| `MOTION_MIN_FPS` | 8 fps | bounce and jerk can be seen | the Sit and Reach row of `MIN_FPS_FOR_GREEN` (`src/measure/confidence.js`; imported, not copied) | tune from validation |

## Migration of stored results

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `LEGACY_BACKUP_MAX_CHARS` | `src/core/migrate.js` | 600 000 characters | The raw state of schema 1 is kept under a second key before the migrated state replaces it. The copy sits in the same `localStorage` and doubles what the state uses, so a larger state is migrated without a copy (log entry `MIGRATE_BACKUP_SKIPPED`). Own design; the real size of a state on a phone is not known yet. | Entries `MIGRATE_BACKUP_SKIPPED` and `MIGRATE_BACKUP_FAILED` after the first run on the Narzo. Change the constant. | tune from pilot |

## Not yet named constants (to do)

These thresholds are in the code from before the standards were set and are not yet named constants with a source comment (matrix row S-CONST.1 is Partly because of them). They are first guesses too and belong on this list once named:

- the motion analysers' start and noise thresholds in `src/measure/motionTiming.js` (5 × the median absolute deviation, a floor of 0.0004, the shake limit of 8, the 3-frame start rule, the 8 s lap-departure window, the 1.8× lap-time spread);
- the Height rules in `computeAttemptResultCore`: the plateau window of 55 % of the frames and at least 6 (the spread and roll limits are named in `src/measure/bands.js`, see "Result bands");
- the broad-jump rules and the ball tracker's blob sizes (the Sit and Reach numbers are now named: see "Sit and Reach").

Sit-up angles (`FLAT_TORSO_MAX_DEG` and the others in `src/measure/situpCounter.js`) come from the handbook's wording with margins for pose noise; each constant cites its handbook clause. They are tuned from the pilot footage like the rest.
