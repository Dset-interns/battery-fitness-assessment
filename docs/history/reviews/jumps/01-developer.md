# Job `jumps` (items 3 and 6): developer report

Branch `job/jumps`, worktree `/Users/harshitharp/bfa-jumps`, from `dev-hemanth` 5927c7c. Item 8 (medicine ball release point) is after the freeze and was **not touched**.

## Task, requirement IDs, acceptance tests

| Item | Task | Requirement rows (docs/matrix/requirements.json) | Handbook text the tests are named from |
|---|---|---|---|
| 3 Broad jump | Measure from the TAKE-OFF LINE (tapped on the screen like the sprint lines) to the rear heel, not from the athlete's toe. Line not set: AMBER with a reason. Reject a toe over the line at take-off. | K-5.2, K-5.7 (HANDBOOK_AUDIT B5.3, B5.7) | Test 5: "The athlete stands behind a line marked on the ground"; "The measurement is taken from take- off line to the nearest point of contact on the landing (back of the heels)" |
| 6 Vertical jump | Check the heels stay down during the standing reach (AMBER with a reason if not). The audit also gave this job the hidden-elbow silent pass, which is done too (AMBER). | K-4.2, K-4.3, K-4.4 (V4.3, V4.4) | Test 4: "dominant arm raised and stretched completely above the head"; "touch the marked scale ... without raising heels" |

Acceptance tests (all written first, from the handbook text, clause in the name): `tests/measure/broadJump.test.js`, `tests/protocol/jumpRules.test.js`, `tests/measure/verticalJumpHeels.test.js`, `tests/jumps/broad_jump_page.test.js`, `tests/jumps/vertical_jump_heels.test.js`, `e2e/tests/camera-takeoff-line.spec.mjs`.

## Tests first, and how they failed before the change

Run before any production code (new files only, the existing ones untouched):

| File | Tests | Before the change |
|---|---|---|
| `tests/jumps/broad_jump_page.test.js` | 17 | 16 failed, 1 passed |
| `tests/jumps/vertical_jump_heels.test.js` | 13 | 10 failed, 3 passed (the 3 are "flat heels are green" cases that were already true) |
| `tests/measure/verticalJumpHeels.test.js` | 11 | 11 failed (the functions did not exist) |
| `tests/measure/broadJump.test.js` | 23 | suite could not load (module `broadJump.js` did not exist) |
| `tests/protocol/jumpRules.test.js` | 6 | suite could not load (module `jumpRules.js` did not exist) |

So 37 failing tests plus 29 that could not run; afterwards 70 of 70 pass. Existing tests changed because behaviour deliberately changed (not weakened, made stricter): `tests/pages/result_reasons_page.test.js` (the two broad-jump blocks now supply `hasToes/hasHeels` and a take-off line, since without them the result is correctly amber), `tests/pages/calibration_page.test.js` (the pinned green rule for the broad jump now also requires no other amber reason), `tests/core/core_reasons.test.js` (the list of foul codes gains `BJ_TOE_OVER_LINE`), `tests/helpers/gen.js` (`jumpFrames` gains `heelRaisePx`, `elbowSeen` and the options `heelRaiseCm`, `heelsSeen`, `elbowSeen`).

## What changed and why

### Broad jump, take-off line (item 3)

- **Tap.** The sprint line tapping is reused, not copied: the handler block `if (isSprint) {` became `if (isSprint || isBroad) {` (`index.html`, the capture screen, grep `isBroad`). The broad jump gets a small "Set up the take-off line" card with the same `btnSetStart`, `sprintStatus`, `btnSprintReset` ids; the line is stored as `state.trackLines.broad_jump.startX` (a share of the frame width) and the picture it was tapped on is saved with `trackRefSave("broad_jump")`, exactly as the sprint lines are. Still two `pointerdown` handlers on the canvas.
- **Moved phone.** Once a second before recording `checkLineMoved()` (next to `checkCameraMoved`) compares the live picture with the saved one (`sprShift`, `cameraMoved`, the existing 2 percent limit) and moves the drawn line with the picture; the status line turns amber when the picture no longer matches. The line is drawn on the live view (`drawSprintLines`, label TAKE-OFF LINE / टेक-ऑफ़ रेखा).
- **Placing the line.** At the first recorded frame (the frame all later pose frames are aligned to by `alignPose`) the page calls `resolveTakeOffLine` (pure) with the shift of that frame against the saved picture; the result `{status, xPx}` goes to the scorer as `opts.takeOffLine`.
- **Scoring** (`computeAttemptResultCore`, broad jump, step 5): `assessTakeOffLine` (pure, `src/measure/broadJump.js`) returns the distance, where it was measured from, the toe-over-line distance, the foul if any and the amber reasons. Distance = (rear heel at landing, median of the 12 frames after) minus (line), in the jump direction, times the scale. A lead toe (median of the 12 frames before take-off) more than 3 cm over the line is rejected as the foul `BJ_TOE_OVER_LINE` (`foul: true` in reasons.js, number of cm in the reason). The old toe-to-heel distance still feeds the travel sanity check (`TRAVEL_DISAGREE`), whatever the line.
- **Stored result.** `METHOD_BJUMP_LINE` and `AUDIT_BJUMP_LINE` (codes and numbers, no text) when measured from the line; the old `METHOD_BJUMP`/`AUDIT_BJUMP` when it fell back to the toe. Old stored results are untouched.
- **Protocol switch.** New `src/protocol/jumpRules.js`: `KHOJ_2026` = `take_off_line`; `CONCEPT_NOTE_V3` = `athlete_toe` (the behaviour from before, marked unverified: the Concept Note text is not on this machine). Only the profile in `active.js` decides.

### Vertical jump, heels and elbow (item 6)

- `evalJump` now reads, per frame, `heelRaisePx` (how far the heel landmark is above the toe landmark, in pixels; both legs seen: the smaller of the two; none seen: `null`) and `elbowSeen` (the raised arm's elbow). A hidden elbow still lets the arm be read, as before (the score needs the fingertip), but it is flagged.
- `standingReachBefore` now returns the frame range of the standing reach. On those frames `heelsDownAtStandingReach` (median heel-over-toe above 4 cm: raised; under half the frames with a reading: unverified) and `armVerifiedAtStandingReach` (elbow seen in at least half) run. Neither rejects: the score stands and the result is AMBER with `VJ_HEELS_RAISED` (height and limit), `VJ_HEELS_NOT_SEEN` or `VJ_ARM_NOT_VERIFIED`. Green now also needs none of these.
- Not changed, as instructed: the 4 cm knee dip (`VJ_NO_TAKEOFF`, owner decision D4 in the audit) is noted in `docs/TUNABLES.md` and left as it is.

### New reason codes (all with English and Hindi, Hindi marked `// NEW-HI`)

| Code | Kind | Meaning |
|---|---|---|
| `BJ_TOE_OVER_LINE` | reject, `foul: true` | lead toe more than 3 cm over the line at take-off (the attempts job classifies it later: it is an athlete foul) |
| `TAKEOFF_LINE_NOT_SET` | amber reason | no line: measured from the toe |
| `TAKEOFF_LINE_UNVERIFIED` | amber reason | line set but not trusted: phone moved, picture could not be compared, or the line is over 60 cm from the athlete |
| `BJ_TOE_NEAR_LINE` | amber reason | toe 0 to 3 cm over the line: foul cannot be told from a reading error |
| `BJ_TOE_NOT_SEEN` | amber reason | toes not read before take-off: the foul check was not done |
| `BJ_HEEL_NOT_SEEN` | amber reason | heels not read at landing: the ankle stood in |
| `VJ_HEELS_RAISED` | amber reason | heels above the toes by more than 4 cm at the standing reach |
| `VJ_HEELS_NOT_SEEN` | amber reason | heels not read at the standing reach |
| `VJ_ARM_NOT_VERIFIED` | amber reason | raised arm's elbow not read at the standing reach |
| `METHOD_BJUMP_LINE`, `AUDIT_BJUMP_LINE` | method, audit | result measured from the line |

Only one new rejection (`BJ_TOE_OVER_LINE`), and it has `foul: true`. No other reject code was added.

### Constants (all invented, "tune from validation", in `docs/TUNABLES.md`, new section "Jumps: take-off line and heels")

`BJ_TOE_OVER_LINE_REJECT_CM` 3, `BJ_LINE_MAX_OFFSET_CM` 60, `BJ_MIN_FOOT_SEEN_SHARE` 0.5 (`src/measure/broadJump.js`); `VJ_HEEL_RAISE_MAX_CM` 4, `VJ_MIN_STANDING_SEEN_SHARE` 0.5 (`src/measure/verticalJump.js`). The handbook gives no number for any of them. The 2 percent camera-moved limit is the existing `CAMERA_MOVE_MAX_FRACTION`.

## "Can't verify, so AMBER with a reason": every place it applies in this job

Broad jump:
1. Line not set: AMBER `TAKEOFF_LINE_NOT_SET`, measured from the toe.
2. Line set but no saved picture of the same size, or a picture too plain to measure a sideways shift: AMBER `TAKEOFF_LINE_UNVERIFIED`.
3. Picture moved by more than 2 percent since the line was tapped: AMBER `TAKEOFF_LINE_UNVERIFIED`.
4. Line more than 60 cm from the athlete's toe (wrong tap): AMBER `TAKEOFF_LINE_UNVERIFIED`, never a foul.
5. Toes not read before take-off (a heel-and-toe flag from the live frame; frames from an older build carry no flag and count as not read): AMBER `BJ_TOE_NOT_SEEN`; the foul check is not done and a stand-in point is never used to reject.
6. Heels not read at landing: AMBER `BJ_HEEL_NOT_SEEN` (this replaces the silent ankle substitution of audit row 11).
7. Toe 0 to 3 cm over the line: AMBER `BJ_TOE_NEAR_LINE`.

Vertical jump:
8. Heels raised at the standing reach: AMBER `VJ_HEELS_RAISED`.
9. Heel landmarks not read at the standing reach, or frames from an older build: AMBER `VJ_HEELS_NOT_SEEN`.
10. Elbow of the raised arm not read (replaces the silent "hidden elbow counts as straight", audit row 7): AMBER `VJ_ARM_NOT_VERIFIED`.

Where it does **not** apply yet (outside items 3 and 6, left as found): the broad jump's step-back check is still skipped when the tail after landing is short (audit row 12); the vertical jump with no tilt readings or no shoulder reading (audit rows 9 and 10); the broad jump's two-foot, walk-up and no-jump checks.

## Test results

- `npm run verify`: green on the first commit (949 tests, hygiene, matrix check, backend 106 passed) and on the final state: 63 test files, 979 tests passed, lint, types, hygiene, matrix check and backend all green.
- E2E with my own port `E2E_PORT=47495`, only the specs my diff touches: `e2e/tests/pose-jump.spec.mjs` 6 passed (the vertical jump is still green with the scripted skeleton; its heels and elbow are read), `e2e/tests/camera-takeoff-line.spec.mjs` 2 passed (en and hi: status says not set, tap, line saved with its picture, reset removes both). The full set is for the orchestrator.
- Synthetic data only. No video or photo was opened.

## Files and functions touched

- New: `ios/iphone-pwa/src/measure/broadJump.js` (`resolveTakeOffLine`, `assessTakeOffLine`, `seenShare`, 3 constants); `ios/iphone-pwa/src/protocol/jumpRules.js` (`jumpRulesFor`, `jumpRules`).
- `ios/iphone-pwa/src/measure/verticalJump.js`: `heelsDownAtStandingReach`, `armVerifiedAtStandingReach`, 2 constants.
- `ios/iphone-pwa/src/core/reasons.js`: block "Standing Broad Jump take-off line and Standing Vertical Jump heels" before `SITUP_AGE_NEEDED`; label for `AUDIT_BJUMP_LINE`.
- `ios/iphone-pwa/index.html`: imports (lines near the `verticalJump.js` import); `evalJump` (heel and elbow reading); `standingReachBefore` and the vertical result (reasons, green rule); broad jump step 5; capture screen (`isBroad`, the card, `refreshSprintStatus`, `checkLineMoved`, `drawSprintLines` label, first-frame `resolveTakeOffLine`, `finishRecording` options).
- `ios/iphone-pwa/sw.js`: the two new modules in `MODULES`, `CACHE` raised to `bfa-shell-v17`.
- `docs/TUNABLES.md`, `docs/matrix/requirements.json` (rows K-4.2, K-4.3, K-4.4, K-5.2, K-5.7) and the regenerated `docs/REQUIREMENTS_MATRIX.md`. Only the rows' own code citations were re-pointed; other citations into `index.html` have shifted by this change as by every other job (not re-mapped, as the brief says).
- Tests as listed above.
- `docs/HANDBOOK_AUDIT.md` is not edited (job `audit`'s file). Its rows B5.3, B5.7, V4.3, V4.4 and the silent-pass rows 7, 8, 11, 13 are now changed by this job: B5.3 and B5.7 move from MISSING/PARTLY to PARTLY (code and tests exist, not validated on real jumps); silent passes 7, 8, 11 and 13 are closed.

## Owner decisions needed

1. **Heel not read at landing: amber or retake?** Now: the ankle stands in for the heel, the number is kept, AMBER `BJ_HEEL_NOT_SEEN`. The ankle is about 8 to 12 cm from the back of the heel, so the number can be too short. Options: (a) as built; (b) reject as a free retake. Recommendation: (a) for the freeze (rule 12 says amber), review after field validation shows how often it happens.
2. **Line not set: allow recording?** Brief says AMBER with a reason, so recording is allowed and the screen shows an amber hint. The sprint tests block recording until the lines are set. Options: (a) as built; (b) block recording like the sprint. Recommendation: (a) now, (b) if the field validation shows assessors forgetting the line.
3. **Toe tolerance (3 cm) and the in-between amber.** The handbook gives no tolerance. Toe over by more than 3 cm is a foul; 0 to 3 cm is amber. Recommendation: keep, and report in the field validation how many correct attempts land in the amber band.
4. **The line outlives the athlete.** Like the sprint lines it stays set across athletes and sessions; only a moved picture (or Reset) voids it. A new session does not clear it. Option: clear it at "new session". Recommendation: leave, the picture check covers a moved phone.
5. **Heels-down limit (4 cm heel above toe) and "one heel up".** Invented; one heel up with the other down is not flagged (the smaller of the two readings is used) so a flickering far-foot landmark cannot flag a raised heel. Recommendation: keep for the freeze and calibrate on a few deliberate tip-toe versus flat reaches in the field validation.
6. **Concept Note profile.** `CONCEPT_NOTE_V3` keeps the old toe-based behaviour and says it is unverified. Nobody has read the Concept Note text for this test.
7. **Vertical jump, 4 cm dip (D4 of the audit).** Not changed; the handbook does not require a dip. Needs your decision with the audit.

## Known limits and things I was unsure about

- The take-off line is read as a vertical line in the picture (a camera side-on to the jump). Camera tilt and lens distortion are not corrected, same as the sprint lines.
- The scale is one cm per pixel for the whole frame (existing behaviour), so a line far from the athlete or a camera not square to the jump adds error; the 60 cm guard only catches gross errors.
- The toe and heel are the pose model's landmarks; "seen" means landmark visibility 0.35 or more (existing threshold in `evalBroadJump`). If only one heel is read, the other foot's heel is the same point, so a rearer unread heel is not seen. Not validated on real athletes: no number here is a measured accuracy.
- Heel and toe landmark heights are not at one height on a flat foot; the 4 cm limit is a guess about that offset until the field validation.
- The first recorded frame's shift against the saved picture is used for the whole attempt; a phone nudged during the jump is handled by the existing frame alignment (`alignPose`), not by the line.
- No end-to-end test of a full scored broad jump through the scripted skeleton: the fake pose only has a vertical-jump scenario. The scoring is tested through the page's scorer on synthetic frames, and the tap through the browser.
- Hindi strings are new and unreviewed by a native speaker (NEW-HI, KI-005).
- Merge notes: expect small conflicts in `index.html` (the import block near `verticalJump.js`, the capture screen), `sw.js` (`MODULES` line and the `CACHE` version: take the highest and add one), `tests/helpers/legacy.js` (the import line), `tests/core/core_reasons.test.js` (the foul list: keep every code), `tests/helpers/gen.js` and `reasons.js`.

## What is not done

- Item 8 (medicine ball release point): after the freeze, not touched.
- No validation on real jumps (that is the 12 to 15 Dec field validation: report, for each constant above, how often it fired on correct attempts, numbers only).
- The audit document and the compliance pages are not updated here.
- The attempts job must classify the new `BJ_TOE_OVER_LINE` (it carries `foul: true`); the amber codes are not rejections and need no classification.

## Round 2 (8 Dec, main session): answers to senior review round 1

- **M1 (heels raised, ankle):** confirmed by a test with a new generator option `ankleLiftsWithHeels` (the ankle rises with the heels while the arm is held, and is lowered during the dip): the real scorer gave **VJ_NO_STANDING_REACH, a foul** for a 10 cm tip-toe. Fixed in `index.html` (`standingReachBefore`): the standing reach is looked for with the ankles on the floor first; if none is found, a second try without that filter. A reach found that way is flagged `ankleUpAtReach`; the heel check then gives amber `VJ_HEELS_RAISED` (heels seen high) or amber `VJ_HEELS_NOT_SEEN` (a heel reading of "down" is not trusted when the ankles are up). The athlete is not rejected and no attempt is used. Tests: tip-toe is amber VJ_HEELS_RAISED with the same value as flat; ankles up and heels not seen is amber VJ_HEELS_NOT_SEEN; ankles 8 cm up with a heel reading of 1 cm is amber. Mutants: `raisedOrUnverified` made identity fails 1 test; removing the second try fails 3.
  **Owner decision (new):** a gross heel raise is now amber instead of the foul VJ_NO_STANDING_REACH. This follows the rule "can't verify is amber"; the handbook says "without raising heels", so the owner may want the foul. Risk of the second try: arm-up frames without the ankle filter could pair a reach with frames of the set-up; the 6 s window, the hold time and the drift limit still apply.
- **m1:** the foul's numbers (toe over line, scale, tape or not) are logged as `BJ_TOE_OVER_LINE` at the capture-screen call site; "false fouls on correct jumps" is added to the validation list in `docs/TUNABLES.md`. Owner decision 3 stands: a foul above 3 cm costs an attempt.
- **m2:** a test pins the profile that measures from the toe: no foul, measured from the toe, `BJ_TOE_NOT_SEEN` stays when the toes are not seen; the page drops `TAKEOFF_LINE_NOT_SET` for that profile (line 3026).
- **m3:** not tested beyond the source-pattern check; left to field validation (the take-off line is set on the first frame; check its x against the tape).
- **m4, m5:** at merge: `sw.js` cache above dev-hemanth's, `BJ_TOE_OVER_LINE` as `athlete_foul` in `REJECTION_CLASS`.
