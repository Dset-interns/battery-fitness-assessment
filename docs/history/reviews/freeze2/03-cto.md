# CTO gate: integration/freeze2 (sitreach, jumps), HEAD 83765e9, 8 Dec 2026

Read: both `01-developer.md` / `02-senior.md` pairs (including Round 2), `git diff --stat dev-hemanth..HEAD`, and these by line range: `rejections.js` diff, `sw.js` diff, Known_Issues diff, `scoreSitReach` (lines 254-369), `broadJump.js`, `jumpRules.js`, `standingReachBefore` and the vertical result (`index.html` 2641-2671, 2775-2850), broad jump step 5 (2960-3000), the `finishRecording` call (5405-5411), and the matrix rows K-3.x, K-4.2/3/4, K-5.2/7, R-C31. I did not re-run anything. The orchestrator reports verify green (1425 tests, matrix check passed) and Playwright 49/49. No video or photo was opened.

## Does it move us toward a complete, compliant, accurate submission? Yes.
- **Fails closed.** Every check that cannot be done gives AMBER with a reason. Green needs an empty reason list (`sitReach.js:365`, `index.html:2994`). A missing tick box reads as `false`. A missing or unplaceable line is `not_set` or `unverified`. Toes not seen means no foul is raised. The second standing-reach try forces the heel result to `raised` or `unverified`, so it can never give green. Both profiles keep `verticalHeelsDownChecked: true`. An unclassified code still uses an attempt.
- **Tick box `#chkSrSetup`.** I endorse it as the default build. KHOJ step 1 cannot be seen by a side camera, so the assessor's word, stored per attempt as `AUDIT_SITREACH_SETUP_CONFIRMED`, is the only honest source. It removes only `SITREACH_V_HEEL_GAP_UNVERIFIED`. A clearly wide gap is still rejected when the scale comes from a tapped reference.
- **Fouls.** `REJECTION_CLASS` now holds 19 athlete fouls and 64 technical codes. That matches TUNABLES. The six `SITREACH_*` codes and `BJ_TOE_OVER_LINE` are cited to their steps. `PALMS_NOT_DOWN` is classified but cannot be raised (KI-013).
- **Tip-toe is now amber, not a foul.** I endorse this. Standing on the toes raises the standing reach, so the stored jump can only read low. The athlete gains nothing, the amber says why, and the assessor can retake.
- **Merge seams.** The call at `index.html:5408` passes `sitReachSetupConfirmed`, `takeOffLine` and `goMs`. `writeSitTrace` is kept at 5411. `sw.js` has one cache (v20) and all four new modules.

## Gaps found (none blocks the merge into dev-hemanth)
1. **Perspective can cause false `BJ_TOE_OVER_LINE` fouls.** This was not raised in review. The line is stored as one vertical x, but on a side view the floor tape runs away from the camera and appears slanted. `leadToe` takes the more forward of the two toes (`index.html:2965`). When the line is off the frame centre, the far foot's toe is shifted toward the centre, which is forward. Rough geometry with the camera 3 m away, the line 0.5 to 1 m off centre and feet 20 cm apart: about 3 to 6 cm. The foul tolerance is 3 cm, so a foul (one lost attempt) is possible with the toes exactly on the line. Where the assessor taps along the slanted tape adds the same kind of error. The synthetic tests cannot show any of this. **Owner decision before 11 Dec:** (a) use only the camera-side toe for the foul, (b) make the foul amber-only until validation, as was done for the palms, or (c) keep it and rely on the set-up in the brief. Recommend (a) plus the set-up.
2. **Rejecting on an assumed scale is inconsistent.** `FINGERTIPS_NOT_ALIGNED` and `HEELS_TOO_WIDE` are not raised without a tape reference. `UNEVEN_REACH`, `BOUNCING`, `JERKY` and `BJ_TOE_OVER_LINE` still are. The effect is small (it scales with the error of the assumed scale), but the policy should be one rule, stated in TUNABLES.
3. **The validation numbers are not in the pilot CSV.** `pilotCsv.js` exports reason codes and labels, not audit parameters. Missing: `toeOverLineCm` for valid jumps, the heel raise below 4 cm, the Sit and Reach check medians (foot angle, palm tilt, peak speed, bounces), and the tick state (only inferable from a missing reason). Every "tune from validation" number in this batch depends on these.
4. **Matrix evidence is stale, though no status changes.** R-C31 still says "zero-point arithmetic not tested". K-4.4 (Done) does not mention the second try without the ankle filter. K-4.3 lacks "value is low by about the heel lift" (senior n1). K-5.2 says there is "no end-to-end test of the tap", but `camera-takeoff-line.spec` exists. That spec does not score a jump.
5. **Known_Issues has no entry for the jumps.** Missing: the vertical-line and perspective assumption, the single cm/px scale, the understated tip-toe value, the ankle standing in for an unseen landing heel, and the line persisting across sessions.
6. **Untested wiring.** No e2e ticks the box and then checks the stored audit. The `BJ_TOE_OVER_LINE` log line has no test. No e2e scores a broad jump.
7. **Still open from the reviews:** removing the 23 cm field (D3); the 75 cm/s jerk and the bounce limits (false-foul risk); `preFloor` on a lifted ankle (senior n3); the green rate for Sit and Reach will be low (far knee and second fingertip are hidden).

## Risk to 20 Dec: medium-high, almost all validation
The code risk is low. Every new number is invented. Gap 1 can cost athletes attempts in the field test, and gap 3 means the field test cannot yet produce the tables the thresholds need.

## New tasks for the plan
- T-F8 (before 11 Dec) Owner decides gap 1. Then add a regression test with two toes at different depths, and the fix.
- T-F9 (before 12 Dec) Pilot CSV: add an `audit_params` column, or named columns: `toe_over_line_cm`, `vj_heel_raise_cm`, `sr_foot_deg`, `sr_palm_tilt`, `sr_peak_speed`, `sr_bounces`, `sr_setup_confirmed`.
- T-F10 Fix the R-C31, K-4.3, K-4.4 and K-5.2 evidence. Add the KI entries for the jumps (gap 5).
- T-F11 One rule for rejecting on an assumed scale (gap 2), with tests.
- T-F12 Add an e2e that ticks the box, records Sit and Reach and checks the audit. Add a stub-`logEvent` test for the foul log.
- T-F13 Run the field validation in `FIELD_TEST_BRIEF.md`. Report false fouls and amber rates per constant, with n.

APPROVED TO MERGE
