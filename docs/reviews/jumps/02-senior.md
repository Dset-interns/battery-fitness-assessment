# Senior review, job `jumps` (KHOJ Tests 4 and 5), round 1 of 2

Branch `job/jumps` (2c4317c, 1d23852), diff against `dev-hemanth`. Read: the developer report, the full diff of `src/measure/broadJump.js`,
`src/protocol/jumpRules.js`, `verticalJump.js`, `reasons.js`, the index.html hunks (evalJump, standingReachBefore, vertical result, broad jump step 5,
capture screen), the new and changed tests, the matrix and TUNABLES rows, and the handbook text for Tests 4 and 5. Per the orchestrator: `npm run verify`
(exit 0, 979 tests), simulations and Playwright were not re-run. No mutant was run. No video or photo was opened or read; synthetic data only.

## Hand check of the broad jump formula (one worked example)

dir +1, 0.25 cm/px, line at 252 px, lead toe 220 px, rear heel 785 px.
- Distance = (785 - 252) x 0.25 = 133.25, shown 133.3 (JS `toFixed(1)` on an exact tie rounds up). Matches the page test.
- Toe over line = (220 - 252) x 0.25 = -8 cm (behind): no foul. Toe at 3.00 cm over: `over > 3` is false, so amber `BJ_TOE_NEAR_LINE`. At 3.5 cm: foul. Mirrored (dir -1) checked by the same algebra.
- Line far from the toe: 60 cm limit, either side, only when the toes were seen; falls back to the toe, amber, never a foul. Correct.
- Shift sign: `resolveTakeOffLine` uses `xFrac + shift.x / w`; `drawSprintLines` uses `gx = G.x / w` added to the saved x. Same sign, same as the sprint lines. `frameW: W` is the same width `alignPose` uses. Correct.

## Checklist against the brief

- Tests from the handbook text, clause in the name: yes (Test 5 and Test 4 quotes in the describe names).
- Cannot-verify is amber with a reason: yes for all 10 cases the developer lists; I found no silent pass left in the broad jump line, toe and heel logic, nor in the elbow check (the elbow is now flagged in `evalJump` and capped in the scorer).
- No protocol number outside `src/protocol`: the choice of line or toe is behind `jumpRules()`; the numbers are named constants in the measure modules, listed in TUNABLES (all five, including `BJ_MIN_FOOT_SEEN_SHARE`) as "tune from validation". The existing 0.35/0.4 visibility and 145 degree numbers are untouched. Accepted.
- `BJ_TOE_OVER_LINE`: `reject`, `foul: true`, English and Hindi (NEW-HI), carries the cm; `core_reasons` foul list updated. It is NOT yet in `REJECTION_CLASS` (`src/protocol/rejections.js`): to be classified `athlete_foul` at merge (the table's unknown default is also `athlete_foul`, so it fails safe). Listed below as a merge action.
- Pure functions: `broadJump.js`, `verticalJump.js` additions and `jumpRules.js` are pure (no DOM, clock, state). The DOM work stays in index.html.
- Owner decisions: listed (7 items), none decided silently. No empty catch, no debug logging, no network, no secrets.
- Footage rule: nothing opens or reads video or photo. Confirmed.

## Findings

### MAJOR

**M1. The "heels raised" test cannot show the check works on a real raise; the standing-reach window filter will mostly turn a real tip-toe reach into `VJ_NO_STANDING_REACH` before the heel check runs.**
`tests/helpers/gen.js` (`jumpFrames`, the `heelRaisePx` line) lifts only `heelRaisePx`; `footY` (the ankle, `index.html:2168` and `:2652`) stays on the floor while the heels are "10 cm up". In `standingReachBefore` (`index.html:2672`) a frame is a standing-reach frame only if `Math.abs(footSm[k] - floorY) <= liftThrPx * 1.1`, i.e. the ankles within about 3.5 cm of the floor. A real tip-toe reach lifts the ankles roughly as much as the heels, so those frames drop out; the result is then a rejection (`VJ_NO_STANDING_REACH`, a foul) and `VJ_HEELS_RAISED` fires only for raises between 4 cm heel-over-toe and the ankle tolerance. So `tests/jumps/vertical_jump_heels.test.js` ("heels raised ... 10 cm ... amber") passes on an input the real scorer would not reach, and the matrix evidence for K-4.3 claims more than is shown. This is a test that hides real behaviour, not a wrong number.
Fix: (a) add a generator option that lifts `footY` by the same amount as the heels during the standing hold, and a test with it asserting the real outcome; (b) then either make the outcome what the brief says (AMBER `VJ_HEELS_RAISED`: take the heel window from frames where the arm is up and held, without the ankle-floor filter, or run the heel check on the arm-up frames before the take-off) or, if the foul is the intended outcome, document it in K-4.3 evidence and TUNABLES and put it in "Owner decisions" (amber versus VJ_NO_STANDING_REACH for a gross heel raise). State which in the round 2 report.

### MINOR

**m1. `index.html:3014-3017` (broad jump, foul before travel check).** `BJ_TOE_OVER_LINE` returns before `TRAVEL_DISAGREE` and the scale reason are looked at, so a mis-read toe landmark (which `travelAgrees` would flag) costs the athlete an attempt on an invented 3 cm. Not wrong against the brief, but it needs to be visible: add `toeOverLineCm`, `cmPerPx`, `toesSeen` share and whether `calib` was set to the structured log entry written when the foul is raised (a `logEvent("info", "BJ_TOE_OVER_LINE", ...)` at the capture-screen call site, numbers only), and add "false fouls on correct jumps" to the field validation list for `BJ_TOE_OVER_LINE_REJECT_CM`. Owner decision 3 should say "foul above 3 cm" costs an attempt.

**m2. `broadJump.js:76` and `index.html:3016-3021`, `athlete_toe` profile path untested.** With `CONCEPT_NOTE_V3` the line is `null`, no foul is possible, but `BJ_TOE_NOT_SEEN` is still pushed (it says the foul check was not done). Either skip it when `!byLine` like `TAKEOFF_LINE_NOT_SET`, or add a test that pins the current behaviour. A test that flips the profile (or calls `assessTakeOffLine` with `line: null` and `toesSeen: false`, expecting the intended codes) is needed either way.

**m3. No test of the first-frame wiring.** `takeOffAtStart = resolveTakeOffLine(...)` (`index.html` capture loop) is only checked by a source regex in `tests/jumps/broad_jump_page.test.js`, and the e2e does not record a jump. The pure function is tested, and I checked the sign and `frameW` by reading, but nothing fails if someone passes `frameW: gc.w`. Add one test that loads a saved picture, shifts it, and asserts the pixel x the scorer receives; or state in the round 2 report that this is left to the field validation.

**m4. `sw.js:12` `CACHE` is `bfa-shell-v17`; `dev-hemanth` is already at v18 or later.** At merge take the highest and add one, and add `jumpRules.js` and `broadJump.js` to `MODULES` if the merge drops them (`tests/project/build_files.test.js` will fail if so).

**m5. Merge actions for the orchestrator.** Add `BJ_TOE_OVER_LINE: "athlete_foul"` to `REJECTION_CLASS` in `src/protocol/rejections.js` (and the test that lists every foul code there), and re-point the matrix `index.html:` line citations after the merge.

### NIT

- `broadJump.js:81`: the foul reports `cm` via `toFixed(1)` after comparing the unrounded value, so 3.04 cm shows as "3.0 cm over" and is a foul while 3.0 is amber. Cosmetic; say "more than 3 cm" in the Hindi/English text or round before comparing.
- `tests/measure/broadJump.test.js` last test (`BJ_MIN_FOOT_SEEN_SHARE toBe(0.5)`) restates the constant; it cannot fail usefully. Drop it or test the edge (exactly half the frames seen counts as seen; one frame fewer does not) through `assessTakeOffLine`'s caller.
- `tests/pages/calibration_page.test.js` and the page tests pin source text with regexes; fragile on any reformat. Acceptable here because behaviour tests sit beside them.
- No NaN guard on `startToeX`/`landHeelX` in `assessTakeOffLine`; behaviour is as before (the value would be NaN and the existing scorer paths do not feed it NaN). A one-line `Number.isFinite` guard returning a reject is cheap.

## Verdict

CHANGES REQUIRED

---

# Round 2 (final)

Read: the round 2 section of the developer report, `git diff 1d23852..HEAD` (`standingReachBefore`, `raisedOrUnverified`, the call site, the `BJ_TOE_OVER_LINE` log line, `ankleLiftsWithHeels` in `tests/helpers/gen.js`, the new tests, matrix and TUNABLES edits). Per the orchestrator: `npm run verify` exit 0 (983 tests), plus two mutants (identity `raisedOrUnverified`: 1 fails; second try removed: 3 fail). I re-ran nothing. No video or photo was opened; synthetic data only.

## M1: closed

- The new generator option lifts `footY` with the heels during the hold and lowers it in the dip, which is what a real tip-toe does. The test goes through `L.computeAttemptResult` (the real page scorer), so it is the input the round 1 finding said was not covered. Developer confirmed the old code gave the foul `VJ_NO_STANDING_REACH` on it; now it is valid, AMBER, `["VJ_HEELS_RAISED"]`, params `{cm: 10, maxCm: 4}`. A real tip-toe is amber, not a foul.
- The second try (`standingReachBefore(sIdx, preFloor, true)`) runs only when the first (ankles on the floor) finds nothing, so every case that was found before is unchanged.
- It cannot give a green by itself. `ankleUpAtReach` forces the heel result through `raisedOrUnverified`: `raised` stays amber `VJ_HEELS_RAISED`, `down` becomes `unverified` (amber `VJ_HEELS_NOT_SEEN`), `unverified` stays. `index.html:2884-2885` turns each of those into a `whyAmber` reason. The window (6 s before take-off), the hold time (`STANDING_REACH_HOLD_MS`) and the drift limit still apply to the second try, and the loops still stop at `takeIdx`. The widest case is a pairing with set-up frames in which the ankles are off the floor and the arm is up and still for the hold time; the result is amber, never green. Tests: tip-toe, ankles up with heels not seen, ankles 8 cm up with a heel reading of 1 cm: all amber.
- No new silent pass found. What changed is that a gross heel raise, and a phone or floor shift that moves the ankle off `floorY` while the arm is held, give amber instead of the foul `VJ_NO_STANDING_REACH`. The phone-moved check is separate and unchanged.
- Log call (`index.html` ~5281): `logEvent("info", "BJ_TOE_OVER_LINE", {toeOverLineCm, cmPerPx, tape})`, numbers and one boolean, no names, no ids, no media. `logEvent` is imported (line 487). Closes round 1 m1. It has no test (acceptable, MINOR below).
- Owner decision (amber instead of the foul for a gross heel raise) is listed, with its reason and the handbook text, in the developer report round 2 section. It is not added to the numbered "Owner decisions needed" list (1 to 7); see N2.

## Findings (none blocks)

**MINOR n1. `tests/jumps/vertical_jump_heels.test.js` (new tip-toe test), value claim.** "Same value as flat" holds because the generator keeps `tipY` fixed while the ankle rises. A real tip-toe raises the fingertip by about the heel lift, so the real jump height is understated by about that much (conservative, and amber says why). Say so in the K-4.3 evidence ("value is low by about the heel lift"), and add the heel-raised value to the field validation list. No code change.

**MINOR n2. Owner decision numbering.** Add the new decision to the numbered list in `01-developer.md` (item 8) so the orchestrator's owner summary does not miss it.

**MINOR n3. Field risk, not testable here.** With the ankles up during the hold, `preFloor` (the floor reference before take-off) may be taken from the lifted ankle on a real athlete. The synthetic test has the ankle back on the floor before the dip, so it does not show this. Check on the first real tip-toe attempts that `VJ_HEELS_RAISED` still gives a plausible height, and put it in the field validation list.

**MINOR n4.** The `BJ_TOE_OVER_LINE` log line has no test; one source-pattern or a stub-`logEvent` test would pin it. Not required for approval.

Round 1 merge actions (m4 cache version, m5 `REJECTION_CLASS`, matrix line re-pointing) still stand for the merge; the developer's round 2 report accepts them.

No BLOCKER or MAJOR finding remains.

APPROVED
