# Reject-rule audit (owner rule 2a of 11 Dec 2026)

Read-only audit of every rule that can reject an attempt. Nothing was implemented, no test was run, no footage was opened. Branch `job/reject-audit`, built on `dev-hemanth` at 7a5fb77.

Owner rule 2a: no rule may reject an attempt on a single noisy frame. A minimum, maximum, first or last frame, or one threshold crossing must become sustained evidence (a low percentile, a minimum duration, or a share of frames). When unsure the result is AMBER with a reason, not a rejection.

## How to read this file

- **Class**: `SINGLE_FRAME` = a min, max, first, last, one crossing, or a threshold on one frame (including "one bad frame breaks a required run"). `SUSTAINED` = a share, percentile, duration or median over a window. `NON_FRAME` = no frame evidence (missing lines, clip too short, plausibility bound, profile). `DISABLED` = the code path exists but cannot fire.
- **Pass-biased** (a note inside the Class cell): the statistic is an extreme that noise can only push toward passing (for example a minimum that must stay above a limit). It is SINGLE_FRAME in form but a correct attempt is not at risk from noise.
- **Small count** (a note inside the Class cell): the rule also needs very few frames (the number is given).
- **Filter**: what is applied to the signal before the rule reads it. Landmark smoothing is OFF for every test: `LANDMARK_SMOOTHING_ENABLED = false` (src/core/landmarkSmoother.js:27), so all pose landmarks are raw MediaPipe values. The only filters are the per-test 3- or 5-frame median filters named in each row.
- **RC** = REJECTION_CLASS from src/protocol/rejections.js: `tech` = technical (no attempt used), `foul` = athlete_foul (uses an attempt). A false rejection of a `foul` code costs the athlete the one permitted attempt (KHOJ Test 9 ruling C23), a `tech` code costs a retake and time.
- Constants proposed below are **invented, tune from calibration**. None of them comes from a handbook clause or a measurement. Existing amber codes are named as they are in src/core/reasons.js. A code marked **(new)** does not exist yet and would need an entry in reasons.js, rejections.js (not needed for amber) and both languages.
- Line numbers are in `ios/iphone-pwa/` (index.html unless a path is given), at 7a5fb77.

## 0. Rules that apply to every test

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| G1 | the code of one frame's gate (GATE_*, TOO_CLOSE, TOO_FAR, POSTURE_NOT_DETECTED) | Fewer than 8 frames passed the per-frame posture gate: the attempt is rejected, and the REASON is taken from ONE frame: the last frame that has a gate, any frame flagged `isWrongExercise`, or the last frame with a distance error | index.html:2422-2430 | NON_FRAME for the count (small count: 8 frames, about 0.3 s at 30 fps, 0.8 s at 10 fps); SINGLE_FRAME for the choice of reason | The count is frame-rate dependent. The reason is whatever the last (or one odd) frame said, so a final-frame glitch gives the athlete a wrong instruction | tech (all gate codes are tech in the table) | Keep the rejection (no usable evidence). Count usable time instead of frames: `MIN_USABLE_MS = 1000` (invented), and take the reason from the most frequent gate code among the failing frames (the mode), not the last or any one |

Frame-level gates (per-frame, upstream of the scorers; they DROP a frame, they do not reject an attempt, except through G1): GATE_HEIGHT_OUT_OF_RANGE (:1902, a single frame whose wall-mark height is under 85 or over 215 cm is dropped), GATE_FULL_BODY (:2215, any of 8 landmarks under visibility 0.45: the athlete in the air, with motion blur, can lose frames here and the vertical jump needs 3 ground frames each side and 2 consecutive air frames), GATE_FULL_BODY_SIDE / GATE_BJ_NOT_UPRIGHT / GATE_TURN_SIDEWAYS (:2271-2313, visibility 0.40 and 0.35 per frame), GATE_SITREACH_SIDE_PROFILE / GATE_HANDS_NOT_VISIBLE / GATE_NOT_SEATED / GATE_LYING_FLAT (:2060-2082), GATE_SITUP_SIDE_PROFILE and GATE_SITUP_STANDING (src/measure/situps.js:74, :91), GATE_MULTIPLE_PEOPLE (:5441). Each is a one-frame threshold on raw landmarks. They are not counted below; the effect of dropped frames is noted in the rows that suffer from them.

## 1. Height (test 1)

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| H1 | HEIGHT_UNSTEADY | The range of the middle 60 % (20th to 80th percentile) of the readings in the steadiest window (55 % of the frames, at least 6) is over `HEIGHT_VALID_SPREAD_CM` = 5.0 | index.html:2441-2462, :2482; src/measure/bands.js:24 | SUSTAINED (small count: a window of 6 frames when only 8 are usable) | Raw head-top and scale readings, no smoothing. The best-window search and the trimmed range already discard walk-in and step-out frames. Noise is unlikely to give 5 cm over a trimmed window | tech | Keep. Optional: AMBER (existing HEIGHT_SPREAD) up to `HEIGHT_AMBER_SPREAD_CM = 8.0` (invented) and reject above. Low priority |

Weight (test 2): no rule. The result is a typed value; computeAttemptResultCore returns null for it (index.html:3059). Range checks on the typed weight were not found; see "Could not determine".

## 2. Sit and Reach (test 3), src/measure/sitReach.js `scoreSitReach`

Filters: reach median-5 (`rAll`, :258), knee angle median-3 (`kneeSm`, :259), trunk angle median-3 (`trunkSm`, :260). `handLegRatio` and every hand, foot and heel reading are raw per frame. Hold search: `sitReachBestHold` (:142-158).

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| S1 | SITREACH_NO_REACH | Fewer than `SITREACH_MIN_REACH_FRAMES` = 5 reaching frames, or the 88th percentile of the reach under -18 cm | :267-269 | SUSTAINED (small count: 5 frames) | The per-frame reaching test uses the RAW `handLegRatio` (:267) next to the filtered reach and trunk. The 5-frame count is far below the 2 s hold, so it is not the binding rule | tech | Keep. Filter `handLegRatio` with a median-5 like the reach |
| S2 | SITREACH_SITTING_STILL | 88th minus 12th percentile of the reach (capped) under `SITREACH_MIN_EXCURSION_CM` = 5.0 | :261-263, :270; src/measure/bands.js:38 | SUSTAINED | Percentiles on a median-5 series | tech | Keep |
| S3 | SITREACH_HOLD_NOT_HELD | No 2 s run in which EVERY frame is a "reaching" frame (raw `handLegRatio` >= 0.68, reach >= -18, trunk <= 78), with no gap over 400 ms, and a 10th-to-90th percentile spread of the reach <= 3.5 cm | :275-276, :142-158 | SINGLE_FRAME (one non-reaching frame cuts the run; the spread part is SUSTAINED) | The run test is per frame on a raw ratio: one frame with the wrist or fingertip landmark jumping (or a frame the gate dropped, at low fps) splits a 2.6 s hold into two runs under 2 s. The 3.5 cm spread over 2 s on a raw fingertip is close to the jitter (about 2.5 sigma). Best window is chosen among all windows, which helps | foul | Require a SHARE, not every frame: `SITREACH_HOLD_MIN_REACHING_SHARE = 0.90` (invented) of the frames in the 2 s window, bridging non-reaching gaps up to 150 ms (`SITREACH_HOLD_BRIDGE_MS`, invented). If the best window has a share of at least 0.6 but fails the 0.9 or the spread, AMBER `SITREACH_HOLD_UNVERIFIED` (new) with the median of that window; reject only below 0.6 |
| S4 | SITREACH_KNEES | Minimum knee angle over the hold, minimum over all reaching frames, and share of bad hold frames | :281-286 | SINGLE_FRAME | median-3 | foul | **DONE** (being fixed by the orchestrator; not touched here) |
| S5 | SITREACH_UNEVEN_REACH | Median wrist offset along the leg over the hold (at least 3 readings and 50 % of the frames) over `SITREACH_WRIST_MAX_CM` = 5.0 | :289-291 | SUSTAINED | Raw, median over 2 s. The far wrist is often occluded in a side view and the model guesses it: a bias, not noise, so the median does not remove it | foul | Keep the median. Reject only when the median is over 2 x the limit (10 cm, `SITREACH_WRIST_REJECT_CM`, invented) and over the limit in 70 % of the hold frames; between 5 and 10 cm AMBER (existing SITREACH_HANDS_UNVERIFIED) |
| S6 | SITREACH_FINGERTIPS_NOT_ALIGNED | Median index-fingertip offset over `SITREACH_FINGERTIP_MAX_CM` = 5.0 (a scale reference must exist) | :292-295 | SUSTAINED | Raw index tips are small landmarks with larger jitter than wrists; median over 2 s | foul | Same as S5: `SITREACH_FINGERTIP_REJECT_CM = 10` (invented), AMBER (SITREACH_HANDS_UNVERIFIED) between |
| S7 | SITREACH_PALMS_NOT_DOWN | `PALM_TILT_REJECT_AT` = Infinity | :296-297; :81 | DISABLED | Never fires (owner decision 8 Dec); amber only | foul | Keep disabled (this is the pattern the other rules should follow) |
| S8 | SITREACH_TOES_NOT_UP | Median foot elevation over the hold under `TOES_NOT_UP_BELOW_DEG` = 35 | :299-301 | SUSTAINED | The heel to toe segment is short, so single-frame angle noise is large (about 10 degrees); the median over 2 s and the lenient 35 degrees leave room. A toe hidden by the other foot is a bias | foul | Keep |
| S9 | SITREACH_HEELS_TOO_WIDE | Median heel gap over 1.5 x 30 cm (`HEEL_GAP_TOLERANCE_RATIO` = 0.5), scale reference required | :303-307 | SUSTAINED | A side view under-reads the gap, so only a clear case rejects | foul | Keep |
| S10 | SITREACH_BOUNCING | At least `BOUNCE_MIN_CYCLES` = 2 swings (max, min, max within 1000 ms, each swing at least `BOUNCE_MIN_AMPLITUDE_CM` = 3.0), from the first reaching frame to the end of the hold | :309-320; :164-203 | SINGLE_FRAME (turning points are single-sample extremes; the 3 cm amplitude is a two-sample difference) | Median-5 only. The segment starts at the FIRST reaching frame, so the legitimate approach and its wobbles are included. The 3 cm limit was set on raw landmarks (TUNABLES); if fingertip jitter after median-5 is near 1.5 cm rms, two 3 cm swings in 1 s is plausible. Unmeasured, see "Could not determine" | foul | `BOUNCE_REJECT_CYCLES = 3` (invented), AMBER at exactly 2 with `SITREACH_BOUNCE_SUSPECTED` (new); read only the hold window plus 1.5 s before it (`BOUNCE_LOOKBACK_MS`, invented) |
| S11 | SITREACH_JERKY | Maximum, over all windows of at least 250 ms, of the forward reach speed over `SUDDEN_MAX_SPEED_CM_S` = 75 | :309-322; :207-216 | SINGLE_FRAME (a max over pairs of single samples) | Median-5 removes a glitch of at most 2 frames. A fingertip landmark that jumps to the other hand or the knee for 3 or more frames gives 19 cm in 250 ms. One such glitch rejects | foul | Require the speed over at least 2 non-overlapping 250 ms windows: `SUDDEN_MIN_WINDOWS = 2` (invented), or the median of the three fastest windows; a single fast window gives AMBER `SITREACH_JERK_SUSPECTED` (new) |

Already AMBER (good pattern): SITREACH_MOTION_UNVERIFIED when the frame rate is under `MOTION_MIN_FPS` or the segment is under 5 frames (:316, :347); SITREACH_HANDS_UNVERIFIED, TOES_UNVERIFIED, PALMS_UNVERIFIED, KNEE_UNVERIFIED, HEEL_LINE_UNVERIFIED when a check lacks readings (`readings()`, :237-241, at least 3 readings and 50 % share).

## 3. Vertical Jump (test 4), index.html:2649-2905 and src/measure/verticalJump.js

Filters: median-3 on foot height, hip height, hip x and shoulder height (:2650-2653); the fingertip `tipRaw` and `armUp` are RAW. Floor = 75th percentile over +/- 20 frames (:2662). Candidates are all airborne runs; the attempt is rejected only when NO candidate survives, and the reason is chosen by priority from flags set by any run (:2860-2869). `heels`/`arm` checks are amber (already correct).

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| V1 | VJ_PHONE_MOVED | Pitch range or roll range (max minus min) over the window from 1 s before take-off to 0.5 s after landing is over 4 degrees (the body-rise tests have passed) | :2707-2714, :2804 | SINGLE_FRAME (peak-to-peak of raw sensor samples; at least 3 samples) | Raw device-orientation samples; no filter. A hand-held phone, or the shock of a landing on the stand, gives one or two outlying samples | tech | Compare the MEDIAN tilt of the 1 s before take-off with the median of the 0.5 s after landing: `VJ_PHONE_TILT_MEDIAN_SHIFT_DEG = 4` (keep the number, new statistic); a range-only exceedance gives AMBER `VJ_CAMERA_SHIFT_SUSPECTED` (new) |
| V2 | VJ_MOVED_TOWARD_CAMERA | Body size (shoulder-to-foot px) 25 frames after landing differs from 25 frames before take-off by over 10 % (median of each) | :2799-2802, :2806 | SUSTAINED | Medians over 25 frames, but the window before take-off holds the countermovement crouch and the one after holds the landing crouch, both of which shorten shoulder-to-foot. A foul code on an engineering inference | foul | Use the 75th percentile of the size in each window (`VJ_SIZE_UPRIGHT_PCT = 0.75`, invented) to read the upright size. Reject over 20 % (`VJ_SIZE_REJECT_RATIO = 0.20`, invented); between 10 and 20 % AMBER `VJ_SIZE_CHANGED` (new) |
| V3 | VJ_NO_TAKEOFF | The deepest hip position (max of the median-3 hip height) in the 1.2 s before take-off, minus the standing hip (lower of the two 25th percentiles), is under 4.0 cm | :2796-2798, :2808 | SINGLE_FRAME (a max over a window); pass-biased | Noise can only add dip. The risk is a real jump with little hip drop (arm-swing jumps, children). The "dip" is not a handbook rule (engineering guard, :2790) | tech | Convert to AMBER `VJ_DIP_NOT_SEEN` (new) when the rise tests pass: a rejection for a missing countermovement is a rule the handbook does not state |
| V4 | VJ_RUNUP | Median hip x after landing differs from the median before take-off by over 30 cm | :2760, :2812 | SUSTAINED | Medians over up to 25 frames on median-3 hip x. Body sway toward the camera axis is possible | foul | Keep the median. AMBER `VJ_DRIFT_SUSPECTED` (new) between 30 and 45 cm (`VJ_DRIFT_REJECT_CM = 45`, invented) |
| V5 | VJ_NO_STANDING_REACH | No run, within 6 s before take-off, of at least 1000 ms in which EVERY frame has the arm up (raw per-frame test: wrist 22 % of body height above the shoulder, elbow angle at least 145 degrees, wrist and index visibility at least 0.4), a finite fingertip and the ankle on the floor, and in which the raw fingertip peak-to-peak is at most 3.0 cm | :2676-2697, :2822; src/measure/verticalJump.js:12-16; evalJump :2229-2251 | SINGLE_FRAME (one frame failing `okFrame` ends the run; peak-to-peak is max minus min of raw tips) | Raw landmarks, no filter. One frame with the elbow angle at 144 degrees, a visibility dip, or the tip switching to the other arm breaks the run. A 3.0 cm range over 1 s of a raw fingertip is at or near its jitter | **foul** (uses the attempt) | Bridge dropouts of up to 200 ms (`VJ_REACH_BRIDGE_MS`, invented); require `VJ_REACH_MIN_SHARE = 0.80` (invented) of the frames in the 1 s window; measure the hold as the 10th-to-90th percentile range (keep 3.0 cm). If no window passes but the arm was up in at least half the frames of the 3 s before take-off, AMBER `VJ_STANDING_REACH_UNVERIFIED` (new), standing reach = median of the best window. Reject only when the arm was up in under 20 % of that time |
| V6 | VJ_TIP_NOT_VISIBLE | Fewer than 3 finite fingertip readings between 2 frames before take-off and 2 frames after landing | :2821-2824 | SUSTAINED (small count: 3 frames) | Raw; the fingertip is often lost at the apex (above the frame or hidden). A 12 fps clip has 4 to 6 frames in that window | tech | Keep (nothing to measure), but use a share of the window: `VJ_APEX_TIP_MIN_SHARE = 0.5` (invented), minimum 2 frames |
| V7 | VJ_REACH_NOT_ABOVE | Jump reach (standing tip minus the mean of the 2 highest apex tips) under 3.5 cm or over 130 cm | :2825-2830 | SINGLE_FRAME (the mean of the top 2 samples; the upper bound is hit by one wild tip sample, which is half-weighted into the mean) | Raw tip; top-2 mean halves a single spike but does not remove it. The 3.5 cm floor is the real "no jump" test | tech | Use the median of the 3 highest apex tips when at least 5 are available (`VJ_APEX_TIPS_N = 3`, invented). Over 130 cm: AMBER `VJ_REACH_IMPLAUSIBLE` (new) is not possible (the number is wrong), so keep the technical rejection for that case |
| V8 | VJ_HEELS_RAISED | Median heel raise over the 1 s standing-reach window over `VJ_HEEL_RAISE_MAX_CM` = 4.0 (seen in at least 50 % of the frames) | :2837, :2875-2878; src/measure/verticalJump.js:55-72 | SUSTAINED | Median over at least 1 s; unseen heels are AMBER (VJ_HEELS_NOT_SEEN). Threshold invented; the heel and toe landmark disagree by 1 to 2 cm on a flat foot | tech | Keep |
| V9a | VJ_NO_JUMP (and the others by priority) | No airborne run of at least 2 consecutive frames below the floor by `liftThrPx` = max(3.2 cm, 2.6 % of the shoulder-to-foot length), at least 0.06 s above the threshold, flight at most 0.75 s | :2667-2668, :2721-2777 | SUSTAINED (small count: 2 frames and 60 ms) | Foot height median-3. Both ankles must rise (max of the two y). A low jump by a child (about 5 cm) sits near the 3.2 cm threshold. At 10 fps a 60 ms run is a single frame period, so the "2 frames" rule is the binding one | tech | Keep. Express in time only (`VJ_MIN_AIR_MS = 60`, existing 0.06 s) so it does not depend on frame rate |
| V9b | VJ_NO_JUMP | At least 3 frames before the run and 3 after it (`sIdx >= 3`, `eIdx <= n - 4`), at least 2 grounded frames in each side window, floors within 6 cm | :2729, :2757 | NON_FRAME (small count: 3, 2) | A clip cut early, or frames dropped by GATE_FULL_BODY around take-off and landing, removes the jump. Both sides need grounded frames: a jump at the very start or end of the recording is lost | tech | Keep (cannot score without ground contact). Replace "3 frames" by `VJ_GROUND_CONTEXT_MS = 250` (invented) |
| V9c | VJ_NO_JUMP | Foot clearance, hip rise and shoulder rise from the apex (minimum of the median-3 series and the mean of the two raw lowest) at least 3.5 cm each, centre-of-mass rise at least 3.8 cm, foot clearance at least 3.8 cm | :2778-2794, :2804-2810 | SINGLE_FRAME (apex is a min over the run); pass-biased | A single frame that is too high only helps the athlete; the rule needs hips and shoulders to rise as well, which a flat-footed small jump does not | tech | Keep |

## 4. Standing Broad Jump (test 5), index.html:2914-3044 and src/measure/broadJump.js

Filters: median-3 on ankle x, toe x, heel x, hip x, foot y, ankle spread and knee angle (:2921-2927). Toe, heel and ankle spread landmarks are raw before that. Take-off and landing indices come from the single frame of peak hip speed (:2933-2947), so every rule below inherits that anchor.

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| B0 | (feeds B1 to B5, no code of its own) | `impulseIdx` = the frame of the maximum hip speed; take-off and landing are where the speed falls under max(35 cm/s, 25 % of that maximum) | :2930-2952 | SINGLE_FRAME (a max over frames; `dtSec` is floored at 0.016 so a fast frame pair inflates it) | Median-3 removes a 1-frame glitch but not 2 | n/a | Take the indices from the longest run of frames over the speed threshold, not from the frame of the maximum (`BJ_IMPULSE_MIN_RUN = 3`, invented) |
| B1 | BJ_NO_HORIZONTAL | Horizontal travel under 25 cm (ankle or hip) or hip travel under 20 cm, from medians of the pre-window and post-window | :2954-2967 | SUSTAINED (small count: the pre-window can be 2 frames, the post-window 2 to 12) | Medians; sound if the indices are right (B0) | tech | Keep. Windows by time: `BJ_WINDOW_MS = 500` minimum (invented) |
| B2 | BJ_WALKUP | The median ankle x of the first up to 5 frames of the CLIP, compared with the pre-take-off window, shows more than 25 cm forward | :2969-2976 | SUSTAINED (small count: the first 5 frames) | Compares with the start of the recording, not with the moment before the jump. An athlete who is still stepping to the line, or settling the feet when the recording starts (the usual start), is read as a walk-up | **foul** (uses the attempt) | Measure the speed in a window just before take-off (`BJ_WALKUP_WINDOW_MS = 1500`, invented): foot displacement in the 1.5 s ending 0.5 s before take-off. Over 25 cm in at least 60 % of that window is the foul; 25 cm up to 50 cm in a shorter part gives AMBER `BJ_WALKUP_SUSPECTED` (new) |
| B3 | BJ_TWO_FOOT (a) | Median ankle spread (x) over the pre-window above 26 cm | :2980, :2987 | SUSTAINED (small count: 2 to 12 frames) | Ankle x in a side view: the two ankles overlap, so the occluded one is guessed; a staggered stance reads as spread | foul | Use the median over a window of at least 500 ms; AMBER `BJ_FEET_APART_SUSPECTED` (new) up to 40 cm |
| B3 | BJ_TWO_FOOT (b) | Median ankle spread over the first 12 frames after landing above 28 cm | :2981, :2987 | SUSTAINED | The window starts at the landing frame and includes the settle and the first recovery step; many legitimate landings have one foot ahead | foul | Start the window 300 ms after landing (`BJ_END_SETTLE_MS = 300`, invented), and AMBER (as above) rather than reject |
| B3 | BJ_TWO_FOOT (c) | 90th percentile of the spread between take-off and landing above 38 cm AND foot clearance under 2.2 cm | :2982-2987 | SUSTAINED (a percentile; the clearance is a min over the window, pass-biased) | Reasonable | foul | Keep |
| B3 | BJ_TWO_FOOT (d) | Peak hip speed under 55 cm/s | :2987 | SINGLE_FRAME (the max; a low maximum is the failure, so it is pass-biased) | Mislabelled: a slow jump is not a "two-foot" foul. It can only fire when B1 has passed, so it is rare | foul | Move to AMBER `JUMP_SLOW` (new) or drop; keep the 55 cm/s number only as a documented floor |
| B4 | BJ_STEPPED_BACK | The minimum (or maximum, by direction) of the ankle x over ALL frames from the landing to the END of the clip, compared with the median at landing, is more than 15 cm back | :2991-3000 | SINGLE_FRAME (a min over an unbounded window of median-3 values) | There is no time limit after landing. If the recording continues while the athlete walks back to the line or off the mat (the normal ending), the walk-back is read as "stepped back". Also a 2-frame landmark glitch at the ankle gives it | **foul** (uses the attempt) | Limit to `BJ_STEPBACK_WINDOW_MS = 1500` after landing (invented), use the 10th percentile (`BJ_STEPBACK_PCT = 0.10`) instead of the minimum, and require the excursion for at least `BJ_STEPBACK_MIN_MS = 200`; between 15 and 30 cm AMBER `BJ_STEP_BACK_SUSPECTED` (new) |
| B5 | BJ_TOE_OVER_LINE | Median near-side toe at take-off is over the tapped line by more than `BJ_TOE_OVER_LINE_REJECT_CM` = 3.0 | src/measure/broadJump.js:113-122; index.html:3022-3023 | SUSTAINED (a median of the pre-window; small count: 2 to 12 frames) | Median, camera-side toe only, which is correct. The 3 cm limit equals the toe landmark jitter plus the line-tap and parallax error, all unmeasured. Invented limit (TUNABLES) | **foul** | Reject only when the 25th percentile of the near-toe-over values in the pre-window is over the limit (`BJ_TOE_OVER_MIN_SHARE = 0.75`, invented, i.e. three quarters of the frames over), otherwise the existing BJ_TOE_NEAR_LINE amber. Re-tune the 3 cm from footage |

Already AMBER (good pattern): BJ_TOE_NEAR_LINE, BJ_FAR_TOE_OVER_LINE, BJ_TOE_NOT_SEEN, BJ_HEEL_NOT_SEEN, TAKEOFF_LINE_NOT_SET, TAKEOFF_LINE_UNVERIFIED, TRAVEL_DISAGREE.

## 5. Medicine Ball Throw (test 6), index.html:3473-3516 (`ballAnalyze`) and :2590-2615

Frames are blobs from background subtraction, not pose. The page frames are always `postureOk: true` (:5375).

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| M1 | LINES_NOT_SET_BALL | Start line, reference or its length missing, or the lines under 0.15 of the frame apart | :3474-3476 | NON_FRAME | n/a | tech | Keep |
| M2 | RECORDING_TOO_SHORT_BALL | Fewer than 10 frames | :3477 | NON_FRAME (small count: 10) | n/a | tech | Keep; express as `BALL_MIN_CLIP_MS = 700` (invented) |
| M3 | SCENE_CHANGED | Median of the foreground share in the first 8 frames over 0.15 | :3480 | SUSTAINED (baseline only, 8 frames) | A bump or a person walking through in the first second makes the baseline "shaken". Median over 8 frames | tech | Keep |
| M4 | BALL_NOT_SEEN | No track of at least 4 points with forward progress of at least 0.8 m | :3498-3505 | SUSTAINED (small count: 4 points) | Blob tracking with a distance gate; a small, fast ball can be lost for more than 4 frames at low frame rates | tech | Keep; the count by time (`BALL_TRACK_MIN_MS = 150`, invented) |
| M5 | BALL_NO_LANDING | First frame at which the blob bottom is at or below the ground line (within 0.3 ball diameters) and the blob is not rising | :3506-3509 | SINGLE_FRAME (first threshold crossing) | Raw blob bottom; a hand, shoe or shadow blob joined to the ball can trigger the crossing early (and then M6 fires on the range), or never | tech | Require the condition in 2 consecutive track points (`BALL_LAND_MIN_POINTS = 2`, invented). If the track ends within 3 tolerances of the ground line without a crossing, AMBER `BALL_LANDING_ESTIMATED` (new) with the last point |
| M6 | BALL_DISTANCE_NOT_REALISTIC | Landing distance under 1.2 m or over 25 m | :3513 | NON_FRAME (a plausibility bound on the output of one crossing, M5) | Inherits the M5 noise | tech | Keep above 25 m. Under 1.2 m the number is more likely a false early crossing than a real throw; keep the rejection but only after M5 is made sustained |

## 6. 30 m Sprint (test 7), src/measure/motionTiming.js and index.html:2532-2560

Frames are motion records `{t, e, n, cx, gm}`; no pose except the optional torso crossing (sprintFinish.js, which never rejects: it falls back to the motion centre and the result is AMBER). The centroid `cx` is read as the median of 3 (`c(i)`, motionTiming.js:85).

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| T1 | LINES_NOT_SET_SPRINT | Lines missing, in the same place, or under 0.2 of the width apart | motionTiming.js:60-66 | NON_FRAME | n/a | tech | Keep |
| T2 | RECORDING_TOO_SHORT_SPRINT | Fewer than 20 frames | motionTiming.js:67 | NON_FRAME (small count: 20) | n/a | tech | Keep; `MOTION_MIN_CLIP_MS = 1500` (invented) |
| T3 | PHONE_NOT_STEADY | Median global motion `gm` of the first `nb` frames (15 %, 8 to 24) over 8 | motionTiming.js:72-74 | SUSTAINED (baseline only) | Median over at least 8 frames. Only the start is judged: a phone that moves later is HAND_HELD amber, which is right | tech | Keep |
| T4 | NO_START | No run of 3 consecutive frames above the noise threshold (`hi`), with at least 6 changed cells, one of the three with the centroid within 0.2 of the width of the start line, after the baseline | motionTiming.js:76-80 | SUSTAINED (small count: 3 frames, 0.1 s at 30 fps, 0.3 s at 10 fps) | The noise floor `hi` is learnt from the first 15 % of the clip: an athlete already moving there raises it. The start line must be within 20 % of the width of the athlete | tech | Express the 3 frames as `START_MIN_MS = 100` (invented). Keep otherwise |
| T5 | NO_FINISH | The first frame that has a centroid is already past the finish line, or no frame crosses the finish line | motionTiming.js:100-106 | SINGLE_FRAME (first frame and one crossing of a median-3 centroid) | Centroid of motion, median-3. Not reaching the line (clip cut early, finish line near the frame edge) is a real condition; a false EARLY crossing by another mover is not rejected here, it gives a wrong time that is caught only by T6 | tech | Keep the rejection (no number without a finish). Require 2 consecutive frames past the line for the crossing (`FINISH_CONFIRM_FRAMES = 2`, invented) so a stray mover does not produce a short time |
| T6 | TIME_NOT_REALISTIC | Time under 2.5 s or over 20 s | index.html:2540 | NON_FRAME (plausibility bound on the output of the single start and finish events) | A symptom of a false start or finish event | tech | Keep (a known-wrong number must not be stored). Cite the source of 2.5 and 20 in TUNABLES (not checked here) |

## 7. 4 x 10 m Shuttle Run (test 8), motionTiming.js:134-171 and index.html:2563-2587

Shares T1 to T4 and T6 (limits 7 s and 30 s, index.html:2571). Adds:

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| SH1 | SHUTTLE_TURNS | The centroid must pass the points 0.88 (far line), 0.70 (leaving it), 0.15 (near line), 0.30 and 0.88, 0.70, then reach 0.0 (the start line) in this order; any step not seen means fewer than 4 legs | motionTiming.js:140-157 | SINGLE_FRAME (each step is one frame crossing a fixed fraction of the course; no duration) | Median-3 centroid of motion (the whole-body blob), which lags the torso and rarely reaches the exact line. If the athlete turns at 0.85 of the course (the tapped far line is a little beyond the athlete's real turn) the 0.88 step is never taken and the attempt is rejected. The constants are not cited | tech | Detect the turn as a direction reversal of at least 0.5 of the course, with the turn time at the extreme (as `vertexTime` already does); `SHUTTLE_TURN_REACH = 0.80` (invented, lowered from 0.88). If 3 turns and the final crossing are seen but one of the turns is not, AMBER `SHUTTLE_TURN_NOT_SEEN` (new) with the time unchanged |

The shuttle result is always AMBER (`SHUTTLE_LINES_UNVERIFIED`, index.html:2574), which is the right pattern.

## 8. 800 m Endurance Run (test 10), motionTiming.js:176-203 and index.html:2618-2642

Shares T1 to T4. Limits for time: 80 s to 1020 s (index.html:2626).

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| E1 | RUN_LAPS_SEEN | Fewer crossings of the line than laps (2 or 4) after the first 8 s | motionTiming.js:182-196 | SINGLE_FRAME (each lap is one crossing event of a median-3 centroid, after being armed 3 % behind the line) | The runner can be hidden by others, the centroid can jump to another runner, or the phone can lose the runner for a lap. One missed crossing rejects the whole 800 m, which is the longest test to repeat. Several runners in frame also create extra crossings (a wrong, earlier finish that only T6 catches) | tech | Keep the count rule (no honest number without every lap). If exactly one lap is missing and the gap between two seen crossings is within 1.7 to 2.3 times the median lap, AMBER `RUN_LAP_INFERRED` (new): do not invent a time; instead keep the rejection but add the seen crossings to the log for manual timing. Marked as "not sure this is allowed", see below |
| E2 | `uneven` | (not a rejection) laps differ by more than 1.8 x, or a later lap under 20 s: AMBER LAPS_UNEVEN | motionTiming.js:200 | (AMBER already) | | n/a | Keep |

## 9. Sit-ups (test 9), src/measure/situpCounter.js, src/measure/situps.js, index.html:3047-3057

Filters: torso, hip and knee angles are median-3 (`med3`, situpCounter.js:202); the wrist, elbow and heel readings are RAW. The attempt is rejected only when NO rep counted (`sitUpResult`, :397-407); rule fouls otherwise void ONE rep and the count continues. Per-rep rows are listed because one voided good rep lowers the score.

| # | Code | Rule | Evidence | Class | Noise and filter | RC | Proposed change |
|---|------|------|----------|-------|------------------|----|-----------------|
| U1 | SITUP_AGE_NEEDED | Concept Note profile with no age | index.html:3049-3050 | NON_FRAME | n/a | tech | Keep |
| U2 | SITUP_NO_FRAMES | No usable frame after "go" | situpCounter.js:398 | NON_FRAME | n/a | tech | Keep |
| U3 | SITUP_NEVER_FLAT | The lowest median-3 torso angle after "go" above 20 degrees, or the highest hip angle under 102 | situpCounter.js:400 | SINGLE_FRAME (a min and a max); pass-biased | Noise can only help. The risk is a systematic offset (camera elevated) not jitter | foul | Keep; consider AMBER with the count if a rep cycle exists |
| U4 | SITUP_NO_CYCLE | No rep finished: a rep needs one median-3 frame at torso at least 46 and hip at most 75, followed by one flat frame (torso at most 20 and hip at least 104) | situpCounter.js:249-276, :401 | SINGLE_FRAME (one frame decides the start of the rise and one the end) | Median-3. A child or a weak athlete who does not reach 46/75 degrees has no cycle: that is the rule working (technical). A frame dropped by the gate in the top position loses nothing because the state machine waits | tech | Keep |
| U5 | SITUP_ALL_FOULED | Reps happened and every one of them was voided by a rule (2a, 2b, 2c) | situpCounter.js:402 | SUSTAINED (aggregate of the rows below) | See per-rep rows | foul | Keep, once the per-rep rows below are sustained |
| U6 | SITUP_ALL_INCOMPLETE | Reps happened and every one had the elbows not near the knees | situpCounter.js:403 | SUSTAINED (aggregate) | See below | foul | Keep |
| R1 | rule 2a (REP_FOUL) | 80th percentile of the wrist-to-ear distance in the rep over `WRIST_EAR_MAX_RATIO` = 0.45 (the wrist seen in at least 30 % of the frames) | situpCounter.js:300-302 | SUSTAINED (a percentile) | Raw wrist and ear; percentile over a whole rep of 1 to 3 s | (rep) | Keep |
| R2 | rule 2b partial | Curl range (max torso minus min torso) under `MIN_CURL_RANGE_DEG` = 24 | situpCounter.js:303-304 | SINGLE_FRAME (max minus min of median-3 samples); pass-biased | Unreachable with the other gates (26 degrees are already needed). A backstop | (rep) | Keep |
| R3 | rule 2b push-off | At least `PUSHOFF_MIN_FRAMES` = 3 consecutive frames with the torso over 15 degrees above its own flat angle and the elbow within 0.25 torso lengths of the heel line | situpCounter.js:259-266, :309 | SUSTAINED (small count: 3 frames, 0.1 s at 30 fps, 0.3 s at 10 fps) | Raw elbow height, median-3 torso. At 10 to 15 fps three frames is 0.2 to 0.3 s: the same body movement is judged differently by frame rate. A fast legitimate rise can keep the elbow low for 3 frames | (rep) | Use time and share: `PUSHOFF_MIN_MS = 250` (invented) and at least 60 % of the risen frames planted (`PUSHOFF_MIN_SHARE`, invented); one frame of a gap does not reset the run |
| R4 | rule 2b forward | Maximum elbow-ahead-of-shoulder over the moving frames under `ELBOW_FORWARD_MIN_RATIO` = 0.10 | situpCounter.js:310 | SINGLE_FRAME (a max); pass-biased | Noise can only help | (rep) | Keep |
| R5 | incomplete rep | Minimum elbow-to-knee distance over the rise above `ELBOW_KNEE_MAX_RATIO` = 0.68 | situpCounter.js:313-314 | SINGLE_FRAME (a min); pass-biased | Raw elbow; one frame is enough to pass | (rep) | Keep |
| R6 | rule 2c | Minimum elbow height over the last `END_ELBOW_WINDOW_MS` = 400 ms of the rep above 0.25 torso lengths | situpCounter.js:316-318 | SINGLE_FRAME (a min); pass-biased | Raw elbow and heel line; a frame with the elbow low passes | (rep) | Keep |

Already AMBER (good pattern): SITUP_2A/2B/2C_UNVERIFIED and SITUP_INCOMPLETE_UNVERIFIED when a landmark is seen in under 30 % of the frames, SITUP_FRAMES_MISSING when under 70 % of the frames were usable, SITUP_HEEL_GAP and SITUP_HEEL_GAP_UNVERIFIED, KNEE_OVER.

## 10. Files with no reject path

- src/measure/sprintFinish.js: no rejection; every failure falls back to the motion finish and the result is AMBER (FINISH_FROM_MOTION_CENTRE with a reason).
- src/measure/heightVertex.js: verdicts and amber reasons only.
- src/measure/measuredHeight.js: returns a number or null (a scale for the sit-up heel check, which is then amber).
- src/measure/attempts.js: ATTEMPTS_FULL and RETAKE_* are procedural refusals of an action, not of a measurement. NON_FRAME, not counted.
- src/protocol/jumpRules.js, retake.js, rejections.js: data only.

## 11. Counts

Counted from the tables by a script (one row per rule or sub-rule of a code; G1 is counted once).

| Class | Rows | Of which pass-biased |
|-------|------|----------------------|
| SINGLE_FRAME | 21 (B0 is a feeder with no code of its own, so 20 reject) | 8 (V3, V9c, B3d, U3, R2, R4, R5, R6) |
| SUSTAINED | 26 | 1 (B3c) |
| NON_FRAME | 10 | n/a |
| DONE (Sit and Reach knees, S4) | 1 | n/a |
| DISABLED (palms, S7) | 1 | n/a |

That is 59 rows of rules that can reject, plus E2 (an AMBER already, not a rejection). The timed-run rows T1 to T4 and T6 are written once and apply, under their own codes, to the shuttle (LINES_NOT_SET_SHUTTLE, RECORDING_TOO_SHORT_SHUTTLE, PHONE_NOT_STEADY, NO_START, TIME_NOT_REALISTIC) and the 800 m (LINES_NOT_SET_RUN, RECORDING_TOO_SHORT_RUN, PHONE_NOT_STEADY, NO_START, TIME_NOT_REALISTIC_RUN); counted once. SINGLE_FRAME rejections that are NOT pass-biased, which are the ones that matter for noise: 12 (S3, S10, S11, V1, V5, V7, B4, M5, T5, SH1, E1, U4) of which 5 are athlete fouls that use the attempt (S3, S10, S11, V5, B4) and 7 are technical (V1, V7, M5, T5, SH1, E1, U4).

## 12. Rules that need too few frames

| Rule | Frames needed | At 30 fps | At 10 fps | Row |
|------|---------------|-----------|-----------|-----|
| Usable frames for any test | 8 | 0.27 s | 0.8 s | G1 |
| Height steady window | 6 (the trimmed range then covers 4 values) | 0.2 s | 0.6 s | H1 |
| Sit and Reach reaching frames | 5 | 0.17 s | 0.5 s | S1 |
| Sit and Reach readings of a check | 3 | 0.1 s | 0.3 s | `readings()` (amber) |
| Vertical jump air run | 2 frames and 60 ms | 0.07 s | 0.2 s | V9a |
| Vertical jump ground context | 3 each side, 2 grounded each side | 0.1 s | 0.3 s | V9b |
| Vertical jump apex tips | 3 | 0.1 s | 0.3 s | V6 |
| Broad jump pre- and post-windows | 2 (minimum) | 0.07 s | 0.2 s | B1, B3, B5 |
| Broad jump walk-up baseline | first 5 frames | 0.17 s | 0.5 s | B2 |
| Ball: clip, track | 10 frames; 4 points | 0.33 s; 0.13 s | 1.0 s; 0.4 s | M2, M4 |
| Timed runs: clip | 20 frames | 0.67 s | 2 s | T2 |
| Timed runs: start | 3 consecutive frames | 0.1 s | 0.3 s | T4 |
| Sit-up push-off | 3 consecutive frames | 0.1 s | 0.3 s | R3 |

Recording is blocked under 27 fps (BLOCK_BELOW_FPS, src/protocol/videoQuality.js:15), so the 10 fps column only applies if the POSE rate (not the video rate) falls that low, which is likely on a slow phone because the pose model runs per frame. The pose rate in the field was not measured here. The frame counts mean different times at different frame rates; the app's effective frame rate is recorded per attempt (`fpsEffective`). A time-based constant would make the same movement judged the same way on every phone.

## 13. Priority list: the 10 single-frame rules most likely to reject a correct attempt on a field day

Ranked by how likely a correct attempt is rejected by landmark noise, with the cost (a `foul` uses the attempt).

1. **V5 VJ_NO_STANDING_REACH** (foul): the 1 s standing reach needs every frame to pass four raw per-frame tests and a 3.0 cm raw fingertip range. Fix: bridge dropouts up to 200 ms, 80 % share, 10th-to-90th percentile range, AMBER `VJ_STANDING_REACH_UNVERIFIED` when the arm was mostly up.
2. **B4 BJ_STEPPED_BACK** (foul): the minimum over all frames to the end of the clip, so the usual walk-back after landing is a foul. Fix: 1.5 s window, 10th percentile, 200 ms minimum, AMBER up to 30 cm.
3. **S3 SITREACH_HOLD_NOT_HELD** (foul): one non-reaching frame (raw `handLegRatio`) cuts the 2 s run. Fix: 90 % share and 150 ms bridging, AMBER when at least 60 % of the window reaches.
4. **B5 BJ_TOE_OVER_LINE** (foul): 3 cm limit at the level of toe jitter plus line-tap error. Fix: reject only when 75 % of the take-off frames are over; otherwise the existing amber; re-tune from footage.
5. **B2 BJ_WALKUP** (foul): compares with the first 5 frames of the clip, so foot settling at the line counts. Fix: a 1.5 s window just before take-off, 60 % share, AMBER up to 50 cm.
6. **B3 BJ_TWO_FOOT** (foul): the landing spread is read in the 12 frames starting at landing (settle and recovery step) from an occluded side-view ankle. Fix: start 300 ms after landing, AMBER `BJ_FEET_APART_SUSPECTED`.
7. **S11 SITREACH_JERKY** (foul): the maximum over all windows, killed only by a glitch of 1 or 2 frames. Fix: at least 2 windows over 75 cm/s, otherwise AMBER `SITREACH_JERK_SUSPECTED`.
8. **S10 SITREACH_BOUNCING** (foul): two 3 cm turning points counted from the first reaching frame, on a series filtered only by median-5. Fix: reject at 3 cycles, AMBER at 2, read the hold plus 1.5 s only.
9. **V2 VJ_MOVED_TOWARD_CAMERA** (foul): body-size ratio read across the take-off crouch and the landing crouch at 10 %. Fix: 75th percentile of the size, reject over 20 %, AMBER from 10 to 20 %.
10. **V1 VJ_PHONE_MOVED** (tech): peak-to-peak of raw tilt over 4 degrees, one outlying sample is enough. Fix: median-before versus median-after, AMBER when only the range exceeds.

Next in line (not in the top 10): V7 VJ_REACH_NOT_ABOVE (the top-2 tip mean and the 130 cm bound), SH1 SHUTTLE_TURNS (absolute 0.88 reach, uncited), E1 RUN_LAPS_SEEN (one missed crossing), M5 BALL_NO_LANDING (first crossing), R3 the sit-up push-off (3 frames), V3 VJ_NO_TAKEOFF (a rule the handbook does not state), G1 (reason from one frame).

## 14. What could not be determined

1. **The real jitter of each landmark.** Every "close to the jitter" statement (fingertip peak-to-peak in V5, S3 spread, S10 bounce amplitude, B5 toe limit) is reasoning from the filters and the constants, not a measurement. It needs a local script that prints per-landmark standing-still jitter (cm, rms and 10th-to-90th range) from the team's own footage, numbers only.
2. **How often `armUp`, wrist or index visibility flickers in a real standing reach** (V5), and how often `handLegRatio` flickers in a real hold (S3). Same method.
3. **Which gate frames are dropped in flight** (GATE_FULL_BODY at visibility 0.45, and the broad-jump gates) and whether they remove the take-off or the landing frames that V9b needs.
4. **Whether the motion centroid `cx` reaches the exact finish and turn lines** in the timed tests (SH1, T5), and how the real `gm` and `e` noise behave (T3, T4): the units of `gm` (limit 8) and `e` are defined in the capture loop and were not traced.
5. **The sources of several constants** (2.5 to 20 s, 7 to 30 s, 80 to 1020 s, the 0.88, 0.70, 0.15, 0.30 shuttle fractions, 0.8 m ball progress, 1.2 to 25 m) are not cited in the files read. TUNABLES.md was not searched for each.
6. **Weight (test 2) manual-entry range checks**: a grep found none in computeAttemptResultCore; a check at the entry screen was not traced.
7. **Frame-level gate thresholds** (the GATE_* list in section 0) were counted and located but not each read; whether any of them can empty a whole attempt on a correct posture (for example the height-range gate for a child under 85 cm) was not checked against the target age range.
8. **Several proposed new amber codes need a decision** whether they are allowed by the rulings (for example an AMBER for a missed lap in E1: no number can be computed, so the proposal there is only to log the seen crossings). Not decided here.
9. **Height when no usable frame has a reading** (`withCm` empty, index.html:2435): `median([])` is NaN (src/core/numeric.js:6) and `spread` is 0, so by reading the code `valid` is true and the value NaN. Not run; a one-line guard is needed. Surprising, and a bug rather than a rejection rule.
