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

## Jumps: take-off line and heels (job jumps, KHOJ Tests 4 and 5)

The handbook gives no number for any of these. Each is invented and marked `tune from validation`; the field validation of 12 to 15 Dec should report, for each, how often it fired on correct attempts (numbers only).

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `BJ_TOE_OVER_LINE_REJECT_CM` | `src/measure/broadJump.js` | 3 cm | The toe of the foot nearer the camera over the take-off line by more than this at take-off is the foul `BJ_TOE_OVER_LINE`; between 0 and this the result is amber `BJ_TOE_NEAR_LINE`. The far foot never causes a foul (amber `BJ_FAR_TOE_OVER_LINE`). The allowance is for the pose model's own error at the toe (the toe landmark's jitter) so that a toe on the line is not rejected on a reading error. | Toe-over-line readings on correct attempts (should be at or under 0), and on a deliberate toe-over attempt. | tune from validation Field validation must list false fouls on correct jumps (the numbers are in the log entry BJ_TOE_OVER_LINE). A foul costs the attempt. |
| `BJ_NEAR_FOOT_MIN_Z_GAP` | `src/measure/broadJump.js` | 0.03 (pose z units) | Two feet whose median depths differ by less than this are not told apart by depth; the better-seen foot over the window is then the camera-side foot. The foot is chosen once per attempt. | Median z of each foot at take-off on attempts filmed from each side; how often depth and the visibility choice disagree. | tune from validation |
| `BJ_LINE_MAX_OFFSET_CM` | same | 60 cm | A tapped line further than this from the athlete's lead toe (either side) is not taken as this athlete's take-off line (a wrong tap, or a phone that moved by more than the picture comparison saw): amber `TAKEOFF_LINE_UNVERIFIED`, measured from the toe, never a foul. | How far behind the line athletes stand in practice. | tune from validation |
| `BJ_MIN_FOOT_SEEN_SHARE` | same | 0.5 of the frames | The toes must have been read (not replaced by the ankle) in at least this share of the 12 frames before take-off, and the heels in this share of the 12 frames after landing, or `BJ_TOE_NOT_SEEN` / `BJ_HEEL_NOT_SEEN` (amber). | How often the toe and heel landmarks are seen at 0.35 visibility on the test phone. | tune from validation |
| `VJ_HEEL_RAISE_MAX_CM` | `src/measure/verticalJump.js` | 4 cm | During the standing reach the heel landmark may be at most this far above the toe landmark (median over the frames of the hold) and count as "heels down". A flat foot reads about 1 to 2 cm (the two landmarks are not at one height); standing on the toes reads several. Over it: the technical rejection `VJ_HEELS_RAISED` (no attempt used; owner decision 9 Dec). Heels not seen: amber `VJ_HEELS_NOT_SEEN`. | Heel-over-toe readings on flat-footed standing reaches and on deliberate tip-toe reaches. | tune from validation |
| `VJ_MIN_STANDING_SEEN_SHARE` | same | 0.5 of the frames | The heels (and the elbow of the raised arm) must have been read in at least this share of the standing-reach frames, or `VJ_HEELS_NOT_SEEN` / `VJ_ARM_NOT_VERIFIED` (amber). | As above. | tune from validation |
| (rule) heels and elbow checks never reject | `computeAttemptResult` | amber only | Owner brief of 8 Dec: heels not down is "AMBER with a reason". | n/a | owner decision |
| (existing, noted) 4 cm knee dip before a vertical jump | `computeAttemptResult` | 4 cm (`dipCm < 4.0`, `VJ_NO_TAKEOFF`) | Not in the handbook text ("forceful extension of knees"); left as it is, see `docs/HANDBOOK_AUDIT.md` D4. | Not changed in this job. | tune from validation |

## Storage, integrity and sync (block C)

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `RESERVE_BYTES` | `src/protocol/storage.js` | 50 MB | Room kept free beyond the clip itself (the result record, the log, the next attempt's start); a recording does not start if one clip plus this does not fit. | Phones that refuse to record with space left: `STORAGE_ROOM` entries in the log. | tune from pilot |
| `WARN_CLIPS` | same | 3 | Warn when fewer than three more clips of the largest size for that test would fit. | Same. | tune from pilot |
| recorder piece interval | `index.html` (`recorder.start(1000)`) | 1000 ms | How often the recorder emits a piece that is also written to storage, so a kill loses at most the last piece. Under the load of frame analysis the browser can emit every few seconds (seen 3 s in the end-to-end test). | `VIDEO_PIECE_NOT_SAVED` entries and the size of the piece gaps on the Narzo. | tune from pilot |
| `MAX_FIX_AGE_MS`, `MAX_GOOD_ACCURACY_M` | `src/integrity/gps.js` | 60 s; 100 m | A position older than 60 s at the moment of recording does not say where the test was done; one less accurate than 100 m is kept but flagged. | Real fixes on the Narzo. | tune from pilot |
| `BASE_DELAY_MS`, `MAX_DELAY_MS`, `MAX_ATTEMPTS`, `MAX_RETRY_AFTER_MS` | `src/sync/backoff.js` | 2 s; 15 min; 12 tries; 1 h | First wait, longest wait, tries before an item is parked for the assessor, and the longest server `Retry-After` obeyed. The 30 s reconnection target (U-SYNC.12) needs the first tries to be quick. | Time to drain the queue after reconnection in the demo run. | tune from pilot |

## Sit-ups (job situps, STEP2 brief J-E)

Source of every row: the KHOJ handbook, Test 9 ("Sit-Ups"), or the STEP2 brief of 7 Dec (the five starting values and the 30% share were given by the owner's review), or our own design where it says so. Status "tune from validation" means a first value: tune it by replaying recorded traces with `tools/validation/situp_replay.mjs` (the trace is written by debug builds only). Constants are in `src/measure/situpCounter.js` (all) and `src/measure/situps.js` (the three visibility and direction numbers); `SITUP_THRESHOLDS` lists the ones a replay can change.

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `FLAT_TORSO_MAX_DEG` | `situpCounter.js` | 20 degrees (was 28) | Lying flat: the torso is at most this far above the floor. Starting value from the STEP2 brief (J-E). | Torso angle while lying flat on real traces; does the athlete reach it between reps? Change the constant (tests pin it). | tune from validation |
| `TOP_HIP_MAX_DEG` | same | 75 degrees (was 90) | Top of the curl: the hip angle at most this. Starting value from the STEP2 brief. | Hip angle at the top on real traces. | tune from validation |
| `PUSHOFF_TORSO_RISE_DEG` | same | 15 degrees | 2b push-off (owner reading of 8 Dec): the elbow stays within `ELBOW_FLAT_TOLERANCE_RATIO` of the heel line after the torso has risen this many degrees above that rep's own flat angle (the median of its flat frames). Our own starting value: from a flat angle of 8 degrees it is a torso of 23 degrees, where the shoulder is about 0.25 of the torso length (sin 23 minus sin 8) off the floor, the same height as the elbow tolerance, so an elbow still at floor level then is carrying the weight; it is also above the 3 to 4 degrees of pose noise. | `2b-pushoff` fouls on real clean reps (false fouls) and on shown push-offs (misses), by replay. | tune from validation |
| `PUSHOFF_DROP_RATIO` | same | 0.35 | From the teammate's review. **Not used by anything**: its meaning ("drop" of what, as a share of what) is to be confirmed by the teammate, and the owner ruled that it must not be reused as a torso rise. Kept defined so the review's number is not lost; not in `SITUP_THRESHOLDS`. | Ask the teammate. | meaning to be confirmed |
| `ELBOW_FLAT_TOLERANCE_RATIO` | same | 0.25 of the torso length | The elbow is "at floor level" when at most this far above the heel line (the ankle when the heel is not seen). Used for the push-off (planted) and for 2c. Starting value from the STEP2 brief. | The elbow height above the floor line while lying, on real traces. | tune from validation |
| `WRIST_EAR_MAX_RATIO` | same | 0.45 of the torso length (was 0.85, median) | 2a: the 80th percentile of the wrist-to-ear distance in a rep above this means the hands left the neck. Starting value from the STEP2 brief. | Wrist-to-ear distances with the hands clasped, on real traces. | tune from validation |
| `WRIST_EAR_PERCENTILE` | same | 0.8 | 2a uses the 80th percentile of the rep, not the median (STEP2 brief). | Same. | tune from validation |
| `MIN_LANDMARK_SHARE` | same | 30 % of the frames | A rule check needs its landmark in at least this share of the frames it looks at: the wrist in the rep's frames (30% is from the STEP2 brief), the elbow in the rep's moving frames and the heel in the frames before the first rise (the same share, our own choice). Under it the check is "could not be done": amber with a reason. | `SITUP_2A/2B/2C_UNVERIFIED` and `SITUP_HEEL_GAP_UNVERIFIED` rates on real sets. | tune from validation |
| `MIN_USABLE_FRAME_SHARE` | same | 70 % of the frames after "go" | Our own design: a set where more than 30% of the frames had no usable pose may have missed reps or fouls, so it is amber (`SITUP_FRAMES_MISSING`). | Share of unusable frames on real sets. | tune from validation |
| (note) the rep's flat angle | `situpCounter.js` | median of the last 30 flat frames | The baseline of the push-off rise is the median of the smoothed torso angle of the last 30 frames classed flat (torso at most `FLAT_TORSO_MAX_DEG`), which include the lowering frames just after a rep ends and the first frames of the next rise; with little rest between reps it reads high, which makes the push-off test less sensitive (a missed foul, never a wrong one). Not changed unless the traces show it matters. | `2b-pushoff` on quick reps in the replay. | note |
| `PUSHOFF_MIN_FRAMES` | same | 3 frames | Our own design: a push-off needs this many frames in a row (about 0.1 s at 30 fps), so one noisy frame is not a foul. | Same as `PUSHOFF_TORSO_RISE_DEG`. | tune from validation |
| `GAP_REPS` | `situpCounter.js` | 3 reps | Our own design: the heel-to-buttocks readings are taken from the frames of the first 3 reps (the heel and the buttocks do not move in a set), so a missed or partial first rep does not leave the check without a reading. In `SITUP_THRESHOLDS`, so a replay can change it. | Share of sets where the buttocks are found, with 1, 3 and 5 reps, on real traces. | tune from validation |
| `MIN_HEIGHT_CM`, `MAX_HEIGHT_CM` | `measuredHeight.js` | 90, 220 cm | A saved height outside this is a bad reading and would scale the heel check wrongly: the same limits the page already applies to Test 1 (`refHeightInfo` in `index.html`). Not our tuning. | n/a | fixed (same as the page) |
| `MIN_BUTTOCK_SAMPLES` | same | 3 frames | Our own design: the rear of the body outline (the buttocks) must be read in at least this many frames of the first 3 reps, else the heel check is amber (`SITUP_WHY_NO_BUTTOCK`). | Share of sets where the buttocks are found, on real traces. | tune from validation |
| `BUTTOCK_BAND_RATIO` | `situps.js` | 0.15 of the torso length | Our own design: the buttocks are the end of the body outline (segmentation mask), away from the feet, at the rows within this distance above and below the hip, read only once the athlete is curled up (lying flat the outline at that row runs on to the head). Owner decision of 8 Dec: heel to the buttocks, not the hip joint; no sourced hip-to-buttock offset exists, so none is used. | Heel-to-buttocks distance against a tape on real sets. | tune from validation |
| `MIN_OUTLINE_ROWS` | `bodyOutline.js` | 3 rows | Our own design: the outline must be found on this many rows of the band. | Same. | tune from validation |
| `ELBOW_FORWARD_MIN_RATIO` | same | 0.10 of the torso length | Our own design: at some point in the rise the elbow is at least this far ahead of the shoulder toward the knees ("bring both elbows forward"). | `2b-forward` fouls on real clean reps. | tune from validation |
| `END_ELBOW_WINDOW_MS` | same | 400 ms | Our own design: 2c reads the lowest elbow height in the last 400 ms of the rep. | `SITUP_2C_UNVERIFIED` and `2c` fouls on real sets. | tune from validation |
| `FLAT_HIP_MIN_DEG`, `TOP_TORSO_MIN_DEG`, `MIN_CURL_RANGE_DEG`, `ELBOW_KNEE_MAX_RATIO` | same | 104, 46, 24 degrees; 0.68 of the thigh | Own design from the first pilot (margins for pose noise around K-9.2 and K-9.7), unchanged by this job. `ELBOW_KNEE_MAX_RATIO` is the limit of an INCOMPLETE rep (owner decision of 8 Dec: elbows that do not reach the knees are not a sit-up; not a 2b foul). With the starting values above `MIN_CURL_RANGE_DEG` can no longer fire (the gates already ask for a curl of 26 degrees). | Real traces. | tune from validation |
| `CORE_MIN_VISIBILITY`, `RULE_MIN_VISIBILITY` | `situps.js` | 0.38, 0.35 | Least visibility of the gate landmarks and of the elbow, wrist, ear and heel. Moved here unchanged. | Real traces. | tune from validation |
| `MIN_DIRECTION_RATIO` | `situps.js` | 0.05 of the torso length | Our own design: the foot must be at least this far from the hip along the floor for the "toward the knees" direction of the elbow-forward reading to be known. | Real traces. | tune from validation |
| `HEEL_BUTTOCK_MAX_CM` | `situpCounter.js` | 30 cm | KHOJ Test 9: "heels not more than 30cms (12 inches) from the buttocks". Measured to the rear of the body outline (the buttocks), see `BUTTOCK_BAND_RATIO`. | n/a | fixed (handbook) |
| `KNEE_AMBER_DEG` | same | 90 degrees | KHOJ Test 9: "the angle at the knees should be less than 90 degrees"; owner answer of 30 Nov: flag amber, never cancel a rep. | n/a | fixed (handbook) |
| `LEG_SEGMENT_SHARE` | `situpCounter.js` | 0.475 of standing height | Hip to ankle as a share of height, for the scale from the athlete's MEASURED height (Test 1, camera, this session; a typed height does not count): the value the broad jump already uses in `index.html` (line 2889: "Winter 2009", a comment only; no table is in the repository). **Source not re-checked:** from the standard segment table (thigh 0.245 plus leg 0.246 of height) the sum is 0.491, which is 3% above 0.475; with 0.475 the distances read about 3% short (a gap over 30 cm is flagged slightly late). Not changed here because the broad jump shares the number; to be re-checked against the book by the owner. | The heel distance against a tape in the pilot. | tune from validation; source to be re-checked |

## Result bands (green or amber)

One constant is used by the band, by the reason that says why the result is amber, and by the migration of old records (`src/core/migrate.js`), so the three cannot drift apart. `tests/result_reasons_page.test.js` pins each on its edge: a value exactly on the limit is green with no reason, a value just past it is amber with exactly one reason.

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `HEIGHT_GREEN_SPREAD_CM` | `src/measure/bands.js` | 2.0 cm (was 3.5 cm until 8 Dec 2026) | Largest spread of the readings in the steadiest window for a green height. Own design, no handbook, ruling or Concept Note number. Owner decision of 8 Dec 2026, on the proposal in `docs/reviews/height/01-developer.md`: 3.5 cm lets through frame noise of about 2 cm sigma (single frames wandering by about 4 cm) against the +-1 cm target (Concept Note 2); 2.0 cm corresponds to sigma of about 1.4 cm if the noise were independent (`tools/validation/height_spread_sim.mjs`, synthetic). Green is a statement about repeatability only, not accuracy. | Field validation must report whether green heights are within +-1 cm of the tape and the green rate (the share of height attempts that come out green) with the number of athletes and attempts; set the value from that, not from the simulation. Change the constant. | tune from validation |
| `HEIGHT_GREEN_SPREAD_CM_LEGACY` | same | 3.5 cm | The limit of the builds before 8 Dec 2026. Used only by `src/core/migrate.js` to explain an old text record by the rule it was made under (an old amber with a spread of 2.1 cm must not be given a spread reason it never had). The scorer does not read it. | Not tuned: history. | fixed (history) |
| `HEIGHT_VALID_SPREAD_CM` | same | 5 cm | A height whose readings spread more than this is not accepted as a result: rejected as a technical problem (`HEIGHT_UNSTEADY`); it uses no attempt and Height has no limit. Own design, moved unchanged. | Same. | tune from pilot |
| `HEIGHT_GREEN_ROLL_DEG` | same | 10 degrees | Largest median head tilt for a green height. Own design, moved unchanged. | The `headRoll` readings against the tape in the pilot. | tune from pilot |
| `GREEN_FRAME_MS` | same | 40 ms | Largest analysis time per frame for a green 30 m or 800 m result. Own design, moved unchanged. | `frame_ms` against the error of the same run in the pilot CSV. | tune from pilot |
| `GREEN_MAX_GAPS` | same | 6 | Most tracking gaps between the start and the finish for a green 30 m result. Own design, moved unchanged. | Same. | tune from pilot |
| `GREEN_MIN_START_RATIO` | same | 1.5 times the noise | Smallest ratio of the start signal to the noise for a green 30 m or 800 m result. Own design, moved unchanged. | Same. | tune from pilot |
| `BALL_GREEN_FRAME_MS` | same | 45 ms | Largest analysis time per frame for a green ball throw. Own design, moved unchanged. | Same, on ball clips. | tune from pilot |
| `SITREACH_MIN_EXCURSION_CM` | same | 5 cm | A forward reach under this is read as "sitting still", not a reach: rejected as a technical problem (`SITREACH_SITTING_STILL`); it uses no attempt. Own design, moved unchanged. | Reach excursions in the pilot. | tune from pilot |
| `VJ_CROSS_MAX_CM`, `VJ_CROSS_MIN_CM` | same | +25 cm, -12 cm | The jump reach minus the ankle lift must lie between these for the fingertip and ankle readings to agree (`crossCheckAgrees`); outside, the result is amber with `CROSS_CHECK_DISAGREE`. Own design, moved unchanged. | The two readings on real jump clips. | tune from pilot |
| `BJ_TRAVEL_MIN_RATIO`, `BJ_TRAVEL_MAX_RATIO` | same | 0.65, 1.05 of the body's travel | The toe-to-heel distance must be within these shares of the distance the body travelled (`travelAgrees`); outside, the result is amber with `TRAVEL_DISAGREE`. Own design, moved unchanged. | Same, on real broad-jump clips. | tune from pilot |

Values moved here from the page without change (job structured-results, round 2).

## Height: vertex and head checks (job height, 7 Dec 2026)

KHOJ Test 1 says the ruler "touches the vertex of the head". The handbook gives no number for any check below. All are **invented, tune from validation** (status `tune from validation`: validate against a tape or stadiometer on real athletes, with consent, before any claim). `tests/measure/heightVertex.test.js` and `tests/height_vertex_page.test.js` pin each one on its edge.

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `VERTEX_SEARCH_CROWN_MULT` | `src/measure/heightVertex.js` | 2.0 times the estimated eye-to-crown distance | The mask top is looked for this far above the eyes. It replaces the old +-10 % band (1.08 and 0.88 times) that silently dropped a mask that was a little off. Wide enough to take a head with thick hair, narrow enough to leave out a hat brim, a raised hand or the background (those give an estimate instead). | The mask top against the estimate on clips with a known tape height (`vertexSource` and the audit `vertex`). Change the constant. | tune from validation |
| `VERTEX_DISAGREE_MAX_CM` | same | 3 cm (median over the frames) | A mask top and a body-proportion estimate further apart than this make the result amber (`HEIGHT_VERTEX_DISAGREE`). The mask is kept; it is not replaced. A guess: it has to sit above the noise of the estimate and well below a hat or a hair bun. | The gap between the two against the tape on the same clips. If amber is too frequent on bare heads, the estimate is the weak side: raise this or fix the regression. Change the constant. | tune from validation |
| `VERTEX_MASK_MIN_SHARE` | same | 0.8 of the frames | The share of frames of an attempt whose head top came from the mask for the vertex to count as measured. Same share as the posture check of the page. Below it the head top is an estimate and the result is never green. | Share of mask frames on real clips. Change the constant. | tune from validation |
| `HEAD_LANDMARK_MIN_SHARE` | same | 0.8 of the frames | The share of frames in which the ears (head roll) and the eyes (head top) were seen for those checks to count as done. Below it the result is amber with `HEIGHT_HEAD_ROLL_UNVERIFIED` or `HEIGHT_EYES_NOT_SEEN`. | How often the ears and eyes are seen at 2.5 m on the pilot phones. Change the constant. | tune from validation |

Validation requirement for Height (owner decision of 8 Dec 2026): the validation report (`tools/validation`, `docs/VALIDATION.md`) must show, for the attempts the app rates GREEN, whether the height error against the tape or stadiometer is within +-1 cm (the Concept Note target) and by how much it is not, and must report the green rate: the share of height attempts that are green, and the reasons of the rest (`HEIGHT_VERTEX_ESTIMATED`, `HEIGHT_SPREAD`, `HEIGHT_HEAD_ROLL_UNVERIFIED`, `HEIGHT_EYES_NOT_SEEN`, ...), with the number of athletes and attempts. No accuracy claim is made from the spread limit. Ears or eyes not seen cost a green: this stays fail-closed (a check that cannot be done is amber with a reason); if the green rate turns out too low because of it, tune `HEAD_LANDMARK_MIN_SHARE` from the data, do not remove the check. When the mask and the estimate disagree the mask value is kept and the result is amber with `HEIGHT_VERTEX_DISAGREE`.

## Attempts and retakes

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `KHOJ_ATTEMPTS` | `src/protocol/profiles.js` | 3 (Sit and Reach, Vertical Jump, Broad Jump, Medicine Ball), 2 (30 m), 1 (Shuttle, Sit-ups, 800 m), no limit with the latest value standing (Height, Weight) | Handbook Tests 3 to 10, one sentence each (docs/reviews/attempts/01-developer.md has the table). Height and Weight: the handbook gives no number; owner decision 8 Dec (Concept Note 5.1 re-measurement, 5.2 fewer entry errors). Medicine Ball: owner decision 8 Dec: stays 3, the organiser question (docs/ORGANISER_QUESTIONS.md (f)) is open. | Not ours to tune. | fixed (owner decision 8 Dec) |
| `REJECTION_CLASS` | `src/protocol/rejections.js` | 19 athlete fouls, 65 technical codes; an unclassified code uses an attempt | Owner decision 8 Dec: technical rejections use no attempt, athlete fouls do, by reason code. The grouping of the individual codes is mine; the list is in docs/reviews/attempts/01-developer.md. | Which attempts assessors set aside by hand in the pilot (CSV `retake_reason`) shows codes that should be moved. | owner review pending |
| `RETAKE_REASON_CODES` | `src/protocol/retake.js` | six reasons: interrupted, equipment, recording problem, start signal, reading misread or mistyped, other | Ruling C23 and Tests 6 and 9 give only "not a fair opportunity" and "valid reasons such as faults or interruptions". The six are the app's own grouping so the audit says why. | The reasons the assessors actually pick in the pilot; add or merge in that one file (and the catalogue). | invented, tune from validation |
| (rule) no cap on retakes per test | `src/measure/attempts.js` | none | Owner decision 8 Dec (C23 gives the assessor the decision). Every retake is in the audit, on the report card and in the CSV (`attempt_status`, `retake_reason`). | Count `retaken` rows per assessor in the pilot CSV. | fixed (owner decision 8 Dec) |
| `SYNC_MAX_ATTEMPTS` | `src/sync/attemptRows.js` | 12 | The server accepts at most 12 attempts per test (`ResultIn.attempts`, docs/API_Spec.yaml). | Change together with the API. | fixed |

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

## Load test (`backend/scripts/load_test.py`, `backend/LOAD_TEST.md`)

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `DEFAULT_BUDGET_MS` | `backend/scripts/load_test.py` | 500 ms at the 95th percentile of `POST /v1/sync` | The 500 ms comes from requirement U-SYNC.11 ("API response under 500 ms", owner checklist, from the Concept Note). It does not say which percentile or which endpoint: **p95 and sync are the team's engineering choice, not a programme figure.** | The first run on PostgreSQL (`backend/LOAD_TEST.md`). Change the default or pass `--budget-ms`. | engineering choice; not measured |
| `DEFAULT_MAX_ERROR_PCT` | same | 0.1 percent of sync requests | **No source in the programme documents: the team's engineering choice** for "almost no failed syncs"; it is judged on the sync endpoint alone, so clean reads cannot dilute it. | Same. Change the default or pass `--max-error-pct`. | engineering choice; not measured |

## Report PDF and BMI scale (`src/export/pageSvg.js`, `src/core/bmiScale.js`)

| Name | File | Value | Why | What to look at / how to change | Status |
|---|---|---|---|---|---|
| `REPORT_DPI` | `src/export/pageSvg.js` | 150 dpi (A4 = 1240 x 1754 px) | Owner order of 9 Dec 2026 ("about 150 dpi"). Text stays crisp when read on a phone or printed, at about 250 to 300 KB a page. | File size and the time on the phones (`PDF_REPORT_SAVED` `ms`, `bytes`). Change the constant; `tests/export/pageSvg.test.js` pins it. | decided |
| `REPORT_JPEG_QUALITY` | same | 0.85 | Owner order of 9 Dec 2026 ("about 0.85"). | Same. | decided |
| `MIN_FIT_SCALE` | same | 0.75 | **Developer's judgement, no source.** A page taller than A4 is shrunk to fit; the smallest text is 6.4 pt, so 0.75 gives 4.8 pt, about the least that stays legible at 150 dpi. Below it the PDF is refused (the print screen opens). | The `scales` in the `PDF_REPORT_SAVED` log entry on each phone: on the laptop's fonts an English page needs 0.80 to 0.81, a Hindi one 0.86 to 0.87. If the phones show less than 0.8, the report layout needs tightening, not this number. | tune from pilot |
| `BMI_EDGES` | `src/core/bmiScale.js` | 18.5, 25, 30 kg/m² | Owner order of 9 Dec 2026 (the universal scale of ruling C44: under 18.5, 18.5 to 25, 25 to 30, over 30). A score on an edge is in the band above. | Not ours to tune; changes only if the organisers answer question (c) otherwise. | fixed |
| `BMI_AXIS` | same | 14 to 36 kg/m² | Display only: where the marker is drawn. A score off the axis is pinned to its end. | n/a | display |

## Not yet named constants (to do)

These thresholds are in the code from before the standards were set and are not yet named constants with a source comment (matrix row S-CONST.1 is Partly because of them). They are first guesses too and belong on this list once named:

- the motion analysers' start and noise thresholds in `src/measure/motionTiming.js` (5 × the median absolute deviation, a floor of 0.0004, the shake limit of 8, the 3-frame start rule, the 8 s lap-departure window, the 1.8× lap-time spread);
- the Height rules in `computeAttemptResultCore`: the plateau window of 55 % of the frames and at least 6 (the spread and roll limits are named in `src/measure/bands.js`, see "Result bands");
- the broad-jump rules and the ball tracker's blob sizes (the Sit and Reach numbers are now named: see "Sit and Reach").

Sit-up thresholds have their own section above ("Sit-ups"); each constant cites its handbook clause or the STEP2 brief, and they are tuned from recorded traces like the rest.
