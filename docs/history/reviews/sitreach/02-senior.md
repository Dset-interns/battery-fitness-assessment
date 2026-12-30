# Senior review of job `sitreach`, round 1 of at most 2

Branch `job/sitreach` (commits 43ca557, 4aafa0a on dev-hemanth 5927c7c), worktree `../bfa-sitreach`. Reviewed: `git diff 5927c7c..HEAD`, the cited handbook text (`.cache/handbook/khoj_tests.txt`, Test 3), ruling C31, STEP2 brief J-D and Common rules and the 8 Dec owner decisions, and `docs/reviews/sitreach/01-developer.md`. No video or photo was opened.

`npm run verify`: exit 0 (62 files, 983 tests; lines 97.41%, branches 90.66%; `matrix check passed`; backend 106 passed). I did not run Playwright (no e2e spec mentions Sit and Reach; the orchestrator runs the full set).

## Verdict: CHANGES REQUIRED

No BLOCKER. Two MAJOR findings (a silent pass that is still open, and two untested verification thresholds). Both are small.

---

## Findings

### MAJOR

**M1. `ios/iphone-pwa/src/measure/sitReach.js:286` (wrists check) and `:336` (SITREACH_HANDS_UNVERIFIED): the two-wrists check can still pass silently, and it is looser than before.**
`SITREACH_UNEVEN_REACH` (KHOJ step 4, "one hand over the other, or both hands side by side") runs only if `wrists.enough` (at least 3 readings and at least 50% of the hold). But the amber `SITREACH_HANDS_UNVERIFIED` is keyed to `tips.enough` (the index fingertips) only. When the wrists are read in fewer than 50% of the hold frames but the fingertips are read in all of them, nothing rejects and nothing caps. I ran it on a scratch copy: wrists 9 cm apart in 30% of the frames, fingertips fine: `["GREEN", []]`. The old code rejected the same input (it needed only 3 positive readings). So the job's first item, "fix handsChecked: unverified two hands means AMBER with a reason", is only half done: the wrist half still passes silently. The developer's report also does not list it in the "still silent" list.
Fix: add the amber when the wrists are not verified: `if (!wrists.enough || !tips.enough) reasons.push(reason("SITREACH_HANDS_UNVERIFIED", ...))` and give the reason both shares (`seen` = the smaller of `wrists.share` and `tips.share`; the text already says "two hands and their fingertips"). Add a page-level test from step 4: wrists read in 30% of the hold, 9 cm apart, tips fine: result is AMBER with `SITREACH_HANDS_UNVERIFIED` (not GREEN); wrists `null` throughout: AMBER. Alternatively, if the owner agrees the wrist check is redundant with the fingertip check, delete it and say so; but not leave it half-guarded.

**M2. `tests/sitreach/sitreach_khoj_page.test.js` and `tests/measure/sitReach.test.js`: the two thresholds that decide "verified" are not tested (mutants survive).**
`SITREACH_MIN_CHECK_SHARE` (50% of the hold) and `SITREACH_MIN_CHECK_FRAMES` (3 readings) are the heart of the amber rule: every `*_UNVERIFIED` rests on `readings().enough`. I changed `share >= SITREACH_MIN_CHECK_SHARE` to `share >= 0` (mutant M4) and `SITREACH_MIN_CHECK_FRAMES` to 0 (mutant M6) in a scratch copy: all 122 Sit and Reach tests still passed for each. Every test uses all-frames or no-frames readings (`null` throughout), so a partial reading is never exercised. That is exactly the case the page produces most (a far fingertip seen in some frames).
Fix: add tests, named from the rule ("a check that cannot be done is amber"): (a) a check read in 30% of the held frames (for example palm tilt, foot angle, fingertips, far knee) is amber with its `*_UNVERIFIED` code, and a bad reading in that 30% does not reject; (b) the same check read in 70% is verified (green if the reading is good, rejected if it is bad); (c) read in exactly 2 frames of a short hold: unverified. Rerun M4 and M6 and show they now fail.

### MINOR

**m1. `ios/iphone-pwa/src/core/reasons.js` (SITREACH_PALMS_NOT_DOWN text) and `src/measure/sitReach.js:112-121` (`palmTiltRatio` comment): the palm check cannot tell palm down from palm up, and the text says it can.**
The proxy is the height of the thumb over the little finger across the leg, as a share of hand length. Seen from the side, a flat hand palm down and a flat hand palm up both read about 0. I confirmed `palm: 0.0` gives GREEN. The reject text says "the hand is on its edge or palm up"; palm up is never rejected, and a reading of 0 counts as "verified" palm down. Edge-on (the common violation: thumbs up) is caught. This is an over-claim in a displayed message and in the "verified" path.
Fix: remove "or palm up" from both the English and Hindi reject text and from the doc comments; in `docs/MODEL_CARDS.md` or `docs/Known_Issues.md` (not yet written for this job) record that palm up versus palm down is not separable from a side view. I agree with the developer's decision 3 recommendation (palms AMBER-only, `PALM_TILT_REJECT_AT = Infinity`, until validation numbers exist): a false reject costs the athlete an attempt on a noisy hand proxy. The owner decides; the matrix row K-3.11 already says only "a hand on its edge is rejected", which is accurate.

**m2. Behaviour differences between the old page block and `scoreSitReach` are not all listed in 01-developer.md ("moved unchanged").** I diffed the old `index.html` block against the new scorer. Every threshold and the order of NO_REACH, SITTING_STILL, HOLD_NOT_HELD, KNEES are identical, and `sitReachBestHold` is byte-for-byte the same logic (default tolerance 3.5, gap 400, hold 2000; the live loop's 4.5 is `3.5 + 1.0`). Differences:
1. Intended, listed: `handAsymmetryCm` is `null` (was 0) when a wrist is not seen; no clamp at 0; cap at 53; the new rejections and ambers; `SITREACH_NO_REFERENCE` is now first in the reasons list.
2. Not listed: the old two-hand check dropped readings equal to 0 (`.filter(v => v > 0)`), so an exactly aligned frame was not counted and the median was taken of the positive ones only. Now 0 is a reading (the new test "a measured wrist offset of exactly 0 is a reading" covers it). This is a correction and I accept it, but it changes the median and should be named.
3. Not listed: the old check needed 3 positive readings; the new one needs 3 readings and 50% of the hold (see M1: the stricter condition needs an amber).
4. Not listed: a missing or `null` `state.boxZeroCm` used to be `null + x` (zero) in the score; now it falls back to 23 (`num(ctx.zeroMarkCm) ? ... : rules.heelLineCm`). Benign, intended in effect, silent. An empty field still gives 0 (`parseFloat(...) || 0` at `index.html:4522`) which is now amber `SITREACH_ZERO_MARK_CHANGED`: correct.
5. Not listed: `method` takes `scaleMode` from the first held frame (`held[0]`); the old code took it from the first reaching frame. `scaleMode` is constant per attempt, so no change in practice.
6. The 1-decimal rounding of the value is unchanged.
Fix: add these to 01-developer.md "what changed" (items 2 to 5), one line each.

**m3. Merge hazards for the orchestrator (not a defect of this branch).**
`git merge-tree` of `job/sitreach` with `job/attempts`: `index.html` merges with no conflict (hunks are 2 to 3 lines apart at most; attempts' region around `computeAttemptResult(...)` and the retake UI is untouched). Conflicts: `ios/iphone-pwa/sw.js` (the `CACHE` bump and `MODULES` line), `tests/core/core_reasons.test.js` (foul list), `tests/helpers/legacy.js` (import line), `docs/TUNABLES.md`, `docs/REQUIREMENTS_MATRIX.md` (regenerate with `npm run matrix`), `docs/HANDBOOK_COMPLIANCE.md` (attempts' base). Also: `job/attempts` has `src/protocol/rejections.js` (code -> technical | athlete_foul) with a test that every catalogue reject code is classified; it does not yet have the six new codes. On merge, add `SITREACH_FINGERTIPS_NOT_ALIGNED`, `SITREACH_PALMS_NOT_DOWN`, `SITREACH_TOES_NOT_UP`, `SITREACH_HEELS_TOO_WIDE`, `SITREACH_BOUNCING`, `SITREACH_JERKY` as `athlete_foul` there (they are `foul: true` here, consistent). Run `npm run verify` after the merge.

**m4. `SITREACH_V_HEEL_GAP_UNVERIFIED` always firing (decision 1): acceptable now, not as the freeze state.**
See "Questions asked" below. The behaviour matches the owner's rule (AMBER when unverifiable), the reason text is honest and says "unless the assessor confirms", and the code path for the confirmation exists and is tested. But with the tick box not built, every Sit and Reach result is AMBER with this reason first, so amber carries no information for this test and the assessor cannot see a real concern among the standing one. Recommend building option (b) (a per-attempt tick box with two strings and an e2e) as a small follow-up before the 11 Dec freeze; if the owner decides (a), document it in the Known Issues.

**m5. Feet "in a fixed position" (step 3) and the tape (straight, midway, 0 at 23 cm behind the heel) are not checked and carry no amber.** The developer lists both. The matrix rows K-3.9 and K-3.4 say so honestly. Not blocking (nothing to verify from; no brief item), but each should have a line in `docs/Known_Issues.md` (the developer deferred it to avoid a number clash; add it at merge).

### NIT

- `src/measure/sitReach.js:302` (HEELS_TOO_WIDE, `gapCm: ceilTo(median, 0)`) and the toes reject (`deg: ceilTo(...)`): the text says "at least {gapCm} cm" and "only {deg} degrees"; a ceiling overstates (a median of 45.2 cm shows "at least 46 cm", I ran it). Use one decimal (`floorTo(x, 1)`) for "at least", and a floor for "only".
- `src/measure/sitReach.js:88`: `MOTION_MIN_FPS = 8` copies `MIN_FPS_FOR_GREEN.sit_and_reach` from `confidence.js`; import it so they cannot drift. The confidence layer also tolerates 1 fps below (`FPS_TOLERANCE`), so at 7.5 fps the two layers disagree.
- `docs/TUNABLES.md` "Sit and Reach": `MOTION_MIN_FPS` status says "tune from pilot"; the brief's status is `tune from validation`. Make it the same.
- `src/measure/sitReach.js:342` `Number(value.toFixed(1))`: a reading of -0.04 gives `-0`. Add `+ 0` or `Object.is` normalisation (only reachable through the editable zero field).
- Reject gating is inconsistent: fingertips and heel gap are not rejected on an assumed scale (good), but the old wrists rule (`UNEVEN_REACH`, 5 cm) still is. Either gate it the same way or note why not.
- `docs/HANDBOOK_AUDIT.md` still shows the old state (expected: it says to be re-run on the merged tree). No action now.

---

## The checks you asked for

**Tests from the handbook text.** Yes. `tests/sitreach/sitreach_khoj_page.test.js`, `tests/protocol/sitReach.test.js`, `tests/measure/sitReach.test.js` quote the clause in the `describe` and test names ("KHOJ Test 3 step 4: ...", "The scale should extend from 0 cm to 53 cm ..."). The developer's before/after counts are recorded (22 failed of 33 before, 2 of 11, load failure, 8 of 8). The old tests that had to change were not weakened: fixtures now spread `CHECKS_READ` and pass `sitReachSetupConfirmed`; the "7 to 6" count in `result_reasons_page.test.js` is correct (Sit and Reach left the page); `measure/sitReach.js` was added to the "no text in scorers" list. The characterisation test keeps the same expected values. Weaknesses: M2 above. Also the bounce test in `measure/sitReach.test.js` asserts only `>= 2` cycles (not exact), and no test puts the speed limit exactly at 75 cm/s; both are acceptable for tune-from-validation numbers.

**Mutants run in a scratch copy (session scratchpad `mut/`, restored after each).**
| # | Mutation | Result |
|---|---|---|
| M1 | remove the 53 cm cap (`value = raw`) | killed (2 tests fail) |
| M2 | palm reject off (`PALM_TILT_REJECT_AT` unreachable) | killed (1) |
| M3 | `BOUNCE_MIN_CYCLES` 2 to 9 | killed (1) |
| M4 | `share >= 0` (50% share rule off) | **survived** (see M2) |
| M5 | clamp the reading at 0 again | killed (1) |
| M6 | `SITREACH_MIN_CHECK_FRAMES` 3 to 0 | **survived** (see M2) |
| M7 | fps gate off | killed (1) |
| M8 | fingertips and heel-gap rejects ignore `hasReference` | killed (1) |
| M9 | jerk limit off | killed (1) |
| M10 | bounce window starts at the hold instead of the first reaching frame | killed (1) |
| M11 | toes "verified" limit flipped | killed (1) |

**Pure scorer and no behaviour change on the correct paths.** `src/measure/sitReach.js` has no DOM, clock, global or network access; it imports `numeric`, `reasons`, `protocol/sitReach`, `bands` only; it makes no display text (the test list asserts it). The old block was diffed line by line against `scoreSitReach`: see m2 for every difference; none changes a path that was correct (a clean attempt with all frames read gives the same number, `toFixed(1)`, same audit params).

**Handbook numbers (my own read of the text).** 0 to 53 cm: "The scale should extend from 0 cm to 53 cm" (match). 23 cm on the heel line: "with the 23 cm mark aligned exactly with the heel line. The 0 cm mark should be positioned 23 cm behind the heels" and scoring "23 cm: The fingertips reach the heel line" (match). 2 s hold: procedure 6 "holds the maximum reaching position for 2 seconds" (match). 30 cm heel gap: procedure 1 "heels approximately 30 cm (12 inches) apart" (match). Ruling C31 "As per the Shared Technical Handbook" is cited. The three attempts (procedure 7) are the attempts job. The `CONCEPT_NOTE_V3` profile lists its numbers as inherited and unverified, honestly. No Sit and Reach rule number is hard-coded outside `src/protocol` (a test greps the page for 23 next to `boxZeroCm`; the 4.5 live spread is `3.5 + 1.0` in the measure module, not a protocol number).

**handsChecked.** The unused flag is gone; `handAsymmetryCm` is `null` when not both wrists are seen; unverified fingertips are amber with a reason (tested). The wrist half is not closed: M1.

**Silent passes in `docs/HANDBOOK_AUDIT.md` (Sit and Reach).** Closed: Part 5 #1 (two hands, `handsChecked`), #2 (the far knee as 180 degrees), K3.7 (V and heel gap: amber, plus reject when clearly wide), K3.9 toes (amber or reject), K3.10 (fingertips, palms), K3.11 and K3.12 (jerk, bounce), K3.5 and K3.15 (53 cm cap, no clamp, 23 from the protocol), the heel/toe-to-ankle substitution (amber `SITREACH_HEEL_LINE_UNVERIFIED`; the substitution code remains but is flagged). Remain open (the developer lists most; I add the last two): feet fixed (K3.9, m5); tape straight and midway, flat floor, shoes off (K3.3, K3.4, K3.6, K3.8, K3.7 shoes; physical or other job); the wrist-for-fingertip and mask-or-landmark fingertip choice (`wr`, `handLm`, `tipSource`): effectively amber through `SITREACH_HANDS_UNVERIFIED` when the near index fingertip is under 0.5 visibility, but a mask tip that replaces a landmark is not flagged; `pickAthlete` and `sideChain` ambiguity; the wrist half of the two-hands rule (M1).

**53 cm cap, below 0, 23 cm field.** Cap: the value is `min(53, raw)` and the amber carries the real reading (`cm`); tested at 52.5 (green) and 63 (53, amber). Below 0: `raw` is kept (not clamped) and flagged `SITREACH_BELOW_TAPE_START` (tested via the zero field). The 53.0-exactly boundary: `raw > 53` is amber, `raw == 53` is green; fine. The field is kept, relabelled in both languages, any value other than 23 is amber `SITREACH_ZERO_MARK_CHANGED` (tested); an unset value falls back to the protocol 23. The developer's recommendation to remove the field (D3) is sound: below 0 is then unreachable and the label, the `oninput` and the stored value are all dead weight. Owner decision; not required here.

**New reject codes.** Six, all `foul: true` and `kind: "reject"`; the exact foul list is asserted in `tests/core/core_reasons.test.js`. English and Hindi present (`// NEW-HI` marked). Placeholders: the page test `codes()` checks that every placeholder in en and hi is supplied and the rendered text has no `{`, `undefined` or `NaN`, for the codes that those tests produce; I rendered the audit code `AUDIT_SITREACH_CHECKS` with all-null readings: it renders dashes in both languages. The nine ambers and the three audit codes render as well.

**"No Sit and Reach can be green from video alone": acceptable or too strong?** Acceptable as an interim, too blunt as the final state. KHOJ step 1 is the V position and a 30 cm heel gap; a side camera sees neither, so the honest result is AMBER under the owner's own rule, and the developer's `setupConfirmed` path is the right shape (stored in the audit as `AUDIT_SITREACH_SETUP_CONFIRMED`, fails closed). The cost is that amber stops meaning anything for this test. Do not weaken the check (do not drop the reason or lower a threshold to turn it green); build the assessor tick box (b) as a follow-up, per-attempt and stored with the attempt, before the freeze. Besides this, the far-side checks (far knee, second fingertip) will often be amber because the far limbs are hidden in a side view; the developer's decision 2 (report the green rate in field validation) is right.

**AMBER-with-reason list complete?** The developer's nine are all present and tested. Missing: the wrists (M1). Not amber and not checked (no verification possible, listed in m5): feet fixed, the tape.

**Matrix rows over-claiming?** No row says Done except K-3.13, which was Done before and is the hold finder (still true, tests exist). All rows touched stay Partly with invented limits stated. Two wording points: K-3.11 says "Both not seen is amber", which is true only for the fingertips (M1), fix with M1; K-3.19 says "Reach is measured from the heel", while the code measures from the toes and adds the toe-to-heel offset (the score is the same; K-3.4 states it right). The matrix is regenerated and `matrix check passed`.

**Hygiene and typing.** No `console.*`, TODO, empty catch, network call or secret in the new files. JSDoc typedefs are present and the type check inside `verify` is green. `sw.js` `MODULES` has both new modules and `CACHE` is bumped; `tests/project/build_files.test.js` passes. Constants all have a source line; invented ones are in `docs/TUNABLES.md` "Sit and Reach" with the status. Not covered: the hindi strings are not native-read (KI-005, marked).

**index.html edits minimal and not colliding.** 13 small hunks, all in the Sit and Reach evaluator, the `sit_and_reach` block of `computeAttemptResultCore`, the two imports, the `boxZeroCm` defaults, the capture-screen label, and the live auto-stop call. Merge test with `job/attempts` is clean for `index.html` (see m3).

**Footage rule.** Confirmed: tests use arrays of numbers and a drawn stick figure of landmark coordinates (`tests/sitreach/sitreach_eval_page.test.js`); no test or tool opens, reads or uploads a video or photo.

## Questions asked of this review (answers)

1. Is the always-amber V-position/heel gap too strong? Acceptable now; build the tick box before 11 Dec (m4). Do not relax it.
2. Palms: keep reject or amber-only? Amber-only until validation (m1), the owner decides.
3. Is the 23 cm field to be removed? Recommended (D3), owner decision, not a blocker.

## What the developer must do for round 2

1. M1: amber for unverified wrists (or remove the wrist check with the owner's agreement) plus tests.
2. M2: tests for the 50% share and the 3-reading minimum; show mutants M4 and M6 now die.
3. m1: remove "or palm up" from the reject text and comments; one Known Issues line (or hand it to the orchestrator).
4. m2: add the unlisted behaviour differences to 01-developer.md.
5. The NITs if cheap (ceil in "at least", import `MIN_FPS_FOR_GREEN`, status wording, `-0`).
6. Re-run `npm run verify`.

CHANGES REQUIRED

---

# Round 2 (final)

Reviewed `git diff 6b9e249..HEAD` (fix commit 3b6e345): scorer, reasons text, the `#chkSrSetup` hunks in `index.html` (comment, label, `finishRecording`), the e2e spec, the tests, Known Issues, TUNABLES, matrix. I did not re-run verify, simulations or Playwright (orchestrator: verify exit 0, 62 files, 1001 tests; mutants `share >= 0`, `MIN_CHECK_FRAMES = 0` and dropping the wrist half of M1 all die). No video or photo was opened.

**M1 closed.** `sitReach.js:342-343`: `SITREACH_HANDS_UNVERIFIED` fires when `!wrists.enough || !tips.enough`, with `seen = min(wrists.share, tips.share)`. Both halves are covered by tests (wrists in 30% of the hold at 9 cm: amber, not green; wrists never read: amber), and the orchestrator's mutant dropping the wrist half fails 4 tests.

**M2 closed.** `readings()` is exported and tested directly (2 of 2 not enough, 3 of 3 enough, 4 of 10 not, 5 of 10 enough). Six checks are tested at 30% (amber with the code, a bad reading does not reject) and at 70% (verified; rejected if bad). I accept the developer's note that the 3-frame minimum cannot be reached through a 2 s hold (frames at most 400 ms apart, so at least 6 frames, and the 50% share already fails below 3); testing it on `readings()` is the honest place. Mutants die.

**m1 closed.** "or palm up" is gone from the English and Hindi reject text and the comments; KI-013 records palm up versus palm down. `PALM_TILT_REJECT_AT = Infinity`: its only uses are the comparison `palms.median >= PALM_TILT_REJECT_AT` (never true) and the `limit` param of the `SITREACH_PALMS_NOT_DOWN` reject, which is therefore never built. It is not in any amber params or audit entry (those use `PALM_TILT_OK_MAX`). So no `Infinity` reaches JSON, storage or the audit. A NaN median cannot reach it either (`readings()` keeps finite numbers only). The unreachable reject code stays classified as a foul: fine.

**m2 closed** (items 2 to 5 listed in 01-developer.md Round 2). **Nits closed:** floor in "at least" and "only"; `MOTION_MIN_FPS` imported from `MIN_FPS_FOR_GREEN.sit_and_reach`; TUNABLES status; `+ 0` for `-0` (`-0 + 0` is `0`, correct); K-3.11 and K-3.19 wording; KI-014 written. The wrists reject without a tape reference is kept and noted by the developer: accepted.

**Tick box `#chkSrSetup`.**
- It is rendered only for `sit_and_reach`, with no `checked` attribute, so it starts unticked each time the screen is drawn. `finishRecording` is the single caller of `computeAttemptResult` and is guarded by `finishedOnce`, so the timer, the Stop button and the auto-stop all go through the same read.
- It is read at `index.html:5140`, before `stopCamera()` and before any navigation, as `test.key === "sit_and_reach" && !!getElementById(...)?.checked`. A missing element or a non-Sit-and-Reach test gives `false`: fails closed.
- Unticked: `setupConfirmed` is false, so `SITREACH_V_HEEL_GAP_UNVERIFIED` stays (amber). Ticked: that reason is dropped and `AUDIT_SITREACH_SETUP_CONFIRMED` is added (tested at the scorer and page level in round 1 and again with `setupConfirmed: true` in the new scorer fixtures).
- Both languages present (Hindi marked not native-read, KI-005). The text says the camera cannot see this; it covers the V position, the heel gap, shoes off and feet against the box by attestation only, and KI-014 says so. It does not relax any check: a clearly wide heel gap is still rejected, and the other eight ambers are untouched by it.
- No new silent pass found: the tick box only removes one amber that was unverifiable by design, and only on the assessor's explicit action.

**Remaining findings (none blocks).**
- NIT, `e2e/tests/sitreach-setup.spec.mjs`: it proves the box is shown, unticked and bilingual, but not the full path "tick, record, result has `AUDIT_SITREACH_SETUP_CONFIRMED`". The scorer and page tests cover the other end, and the read at `finishRecording` is one line; acceptable, add an end-to-end tick test when the fake-camera flow for Sit and Reach exists.
- Carried to merge (m3, not a defect of this branch): add the six `SITREACH_*` reject codes to `REJECTION_CLASS` as `athlete_foul`, resolve the listed conflicts, regenerate the matrix, rerun `npm run verify` after the merge.

No BLOCKER, no MAJOR.

APPROVED
