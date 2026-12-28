# Senior review: freeze 13 Dec integration (integration/freeze13)

Scope: d4fb8f7 (Sit and Reach knees), 6e431a0 (Height no reading), Job A (broad jump B2 to B5), Job B (vertical jump V1, V2, V3, V5).
Method: diff and the tests of the changed functions, one hand calculation per statistic, 2 mutants. Verify, Playwright and simulations not re-run (orchestrator: verify green). No footage opened.

Mutants (both restored with `git checkout`, tree clean):
1. B4 percentile replaced by the maximum (`Math.max(...back)`): 3 tests fail (one-frame spike, three-frame spike, walk back that starts late). Killed.
2. V5 share replaced by "every frame" (`good === n`): 5 tests fail (2 dropouts, 5 scattered bad, bridged 3 frames, in the pure and the page test). Killed.

## Answers to the specific questions

(a) Statistics (nearest-rank `pct`, `Math.round(p*(n-1))`):
- B4: p90 of "how far back" over the window; at the real window of 19 frames the top 3 frames decide; at 10 to 16 frames the top 2 decide. One frame cannot reject; two adjacent frames can only at the minimum window sizes (fine, smoothed ankle series).
- B2: p40 of "how far behind the take-off place"; at least 60 percent of the frames reached the value (checked n = 5 to 12). Mirrored direction correct for walk-up and step-back (checked dir = -1 by hand and the tests).
- V2, V1: p75, median: correct. `toPrecision(12)` guard on the boundaries is sound. Division guard `before > 0`.
- V5 `findStandingReach`: windows, bridging, `last` for takeIdx 0 (returns none, no NaN access), share and p10 to p90 range all correct. A hole at the very start or end of a window is not checked for length (only counted in the share); acceptable.
- Sit and Reach: share limits correct, no divide by zero (MIN_REACH_FRAMES guard). See finding S1.

(b) No new rule that fouls can be triggered by one noisy frame. Fouls kept: BJ_STEPPED_BACK, BJ_WALKUP, BJ_TOE_OVER_LINE, VJ_MOVED_TOWARD_CAMERA, VJ_NO_STANDING_REACH, SITREACH_KNEES: all already `athlete_foul` in `rejections.js`; no new foul code. Technical: HEIGHT_NO_READING, VJ_PHONE_MOVED (classified). VJ_NO_TAKEOFF kept in the table and migrate for old results. All new reasons are in the catalogue with English and Hindi; the catalogue-wide test in `tests/core/core_reasons.test.js` renders every code; per-code render checks exist for the BJ and VJ ones.

(c) Tests fail on the old behaviour: yes for B4 and V5 (mutants); the page tests run the real scorer on synthetic frames.

(d) Constants are named, own design, in TUNABLES with "tune from calibration". KI-029 and KI-030 are honest (see N1). Matrix rows stay Partly.

(e) Decisions:
- BJ_TOE_OVER_UNSURE instead of reusing BJ_TOE_NEAR_LINE: AGREE. NEAR_LINE says "within the 3 cm the pose reading can be wrong by", which is false for a toe over 3 cm. Keep the new code.
- VJ_REACH_UNSURE_SPAN_MS = 2 s: ACCEPT. It keeps a 0.65 s raise a foul (tested). Own design, listed.
- A slow sweep through 10 cm with the arm up is AMBER: ACCEPT as a "when unsure" outcome, but the value is read from the steadiest window of a moving arm and could be several cm wrong; see M2 (cap recommended, not blocking).
- A hole over 200 ms breaks the hold: ACCEPT. Otherwise a flicker of every second frame would pass; the share and the bridge are both tested. At 30 fps one hole of 6 frames breaks a window, other windows still count.
- VJ_CAMERA_SHIFT_SUSPECTED not added: ACCEPT for the freeze, but see M1. A bump during the flight that settles back is now green (the test says so on purpose).

(f) Changed existing tests: `broadJump.test.js` toEqual to toMatchObject: the values are still asserted, only the two new fields are free (no coverage lost). `vertical_jump.test.js` and `result_reasons_page.test.js`: each changed line encodes exactly the fixed behaviour (no dip now amber, step that stays as phone moved, 27 percent walk, walk-up fixture of 200 cm moved into the window). The "rejection left alone" cases now use `flightSec: 0` so they still hit a rejection: coverage kept. The old "tilt bump during the flight" case is replaced by a step that stays; the lost case is covered by M1 only as an accepted gap.

(g) Correct attempts made worse: none turned from valid to invalid. Green to amber is possible in: B4 (new amber from 8 cm back, see M3), B2 (new amber from 12.5 cm), B3b (landing spread over 28 cm was a foul, now amber, better), V2 (the p75 statistic can show 10 to 20 percent where the median showed under 10; amber only), V3 (no dip was a technical rejection, now amber, better). Not a blocker.

## Findings

### BLOCKER
None.

### MAJOR
None.

### MINOR

M1. `ios/iphone-pwa/index.html` (phoneMovedAround, ~line 2693) and `src/measure/verticalJump.js:phoneTiltShift`. The old range test caught a tilt excursion during the flight (phone bumped and settled back, the picture shifts like a jump). The new median shift cannot see it and the result is green. The audit proposed an amber VJ_CAMERA_SHIFT_SUSPECTED for exactly this. Fix expected (can follow the freeze, owner may accept): when the tilt range of the airborne window exceeds 4 degrees but the median shift does not, add amber `VJ_CAMERA_SHIFT_SUSPECTED` (reason, English and Hindi, TUNABLES row), never a rejection; and add a test. Until then record it in KI-030 as a known gap.

M2. `src/measure/verticalJump.js:findStandingReach` (unsure branch). The reach of an "unsure" result is the median tip of the window with most passing frames, with no limit on how far the tip moved in that window. A lowering arm (10 cm sweep) scores the jump amber with a reach that can be several cm off. Fix expected: cap the p10 to p90 range of the unsure window (for example 2 x STANDING_REACH_MAX_DRIFT_CM, a named constant in TUNABLES) and above it return `none`, or state in `VJ_STANDING_REACH_UNSURE` that the number may be off. Owner decision; amber is the safe side, so not blocking.

M3. `src/measure/broadJump.js:assessStepBack` (page call `refX: endAnkX`). The window starts at the landing frame and the reference is the median of the 12 frames after landing, so a forward slide while settling (for example 25 cm over the first second) reads as 8 cm "back" at p90 and turns a correct landing amber (old rule: green, 12.5 cm). B3b already skips a 300 ms settle for the same reason. Fix expected: start the window after `BJ_LANDING_SETTLE_MS`, or take the reference at the end of the settle; add a test with a forward slide after landing that stays green.

M4. `src/measure/broadJump.js:assessWalkUp` and the page call (`startAnkX = median(ankXSm.slice(preStart, preEnd))`, 12 frames). The reference is the median of 12 FRAMES, not a time, so the foul speed depends on the frame rate: at 30 fps a walk of 100 cm/s is a foul (p40 about 41 cm, the tests use 30 fps); at about 15 fps the same walk reads p40 about 17 cm and is only amber; at 12 fps about 12 cm. The foul is then reached only by running. This only makes the rule weaker (amber), no false foul. Fix expected: use the ankle in the last 3 frames (or the last 250 ms) before take-off as the take-off place for `assessWalkUp`, keep `startAnkX` for the rest; add a test at 15 fps with the walk-up foul.

M5. `src/measure/sitReach.js:293` (rejection). `kneeDeg` for SITREACH_KNEES is now the 10th percentile of the reaching frames. When the foul comes from the hold share only (more than 15 percent of the hold under 165, but under 15 percent of the whole reach) or from `kneeUp`, that number can be 165 or more, and the message reads "knees bent (175 degrees, must stay at least 165)". Fix expected: report the 10th percentile of the group that triggered the rule (hold frames for the hold rule, reaching frames for the reach rule; the lower of the two if both), and add a test where only the hold triggers.

M6. `tests/measure/sitReachKnees.test.js`: no case where only the hold share triggers (see M5), and no case at the 162 to 165 boundary (a dip between 162 and 165 in the reach only gives no reason at all: either intended, then say so in a test, or add the amber).

### NIT

N1. `docs/Known_Issues.md` KI-030 names `VJ_REACH_RANGE_PCT`; the constants are `VJ_REACH_RANGE_LOW_PCT` and `VJ_REACH_RANGE_HIGH_PCT`. Fix the name. There is no KI entry for the Sit and Reach knee share (TUNABLES has the row); add one line to KI-029/030 or a new KI.

N2. `index.html` BJ_TWO_FOOT call: `sepCm: Math.max(startSpreadCm, endSpreadCm, maxSpreadCm)` still includes the landing spread, which is no longer a cause of this foul. The athlete may be shown a landing spread as the "foot separation" for a take-off or speed rejection. Fix: use `Math.max(startSpreadCm, maxSpreadCm)`.

N3. B5: a toe read in only 50 to 75 percent of the frames can never foul even if every read frame is over (unread frames count as not over, share of all frames). This is the conservative side and matches the stated design; mention it in the TUNABLES row so the calibration table checks it.

N4. `index.html` vertical jump: `dipCm` is `-Infinity` when `sIdx < 3` (empty slice); it is now amber VJ_NO_DIP_SEEN rather than a rejection, so harmless, but the value is meaningless. Pre-existing; note only.

## Verdict
No BLOCKER and no MAJOR findings. The minors (M1 to M6) are recommended before or just after the freeze; M3 and M4 are the ones that can change real results on the calibration day, so fix those first if time allows.

APPROVED
