# Job `sitreach` (step 2, item 4): KHOJ Test 3, Sit and Reach. Developer report 01

Branch `job/sitreach` in `../bfa-sitreach`, from `dev-hemanth` (5927c7c). Nothing merged, nothing pushed. No video or photo was opened; every test uses synthetic numbers or a drawn stick figure.

## Task, requirements, acceptance tests

Task (STEP2 brief, J-D, plus the owner decisions of 8 Dec): make every KHOJ Test 3 rule check follow "can't verify, so AMBER with a reason; a clear violation is rejected with a reason", never a silent pass.

Requirement rows touched (`docs/matrix/requirements.json`, regenerated with `npm run matrix`): K-3.3, K-3.4, K-3.7, K-3.8, K-3.9, K-3.11, K-3.12, K-3.13 (code pointer only), K-3.14, K-3.18, K-3.19, K-3.20, R-C31. All stay **Partly**: the rules are now checked, but only on synthetic frames, with invented limits, nothing validated on athletes.

Acceptance tests (written from the handbook text, clause in the test name): `tests/sitreach/sitreach_khoj_page.test.js` (33, through the page's `computeAttemptResult`), `tests/measure/sitReach.test.js` (22, incl. property tests), `tests/protocol/sitReach.test.js` (11), `tests/sitreach/sitreach_eval_page.test.js` (8, the page's `evalSitReach` on a stick figure).

## What was wrong (from `docs/HANDBOOK_AUDIT.md`, confirmed in the code) and what changed

| Silent pass or gap | Now |
|---|---|
| `handsChecked` computed, never used; two hands not seen counted as offset 0 | `handAsymmetryCm` is `null` when not both wrists are seen. Green needs the two index fingertips seen in at least 50% of the hold; otherwise AMBER `SITREACH_HANDS_UNVERIFIED`. |
| Fingertips aligned, palms down: not checked | Fingertip offset along the leg: over 5 cm on a tapped scale is rejected `SITREACH_FINGERTIPS_NOT_ALIGNED`. Palm: thumb-over-little-finger height as a share of hand length; 0.30 or more rejected `SITREACH_PALMS_NOT_DOWN`; unseen or between 0.15 and 0.30 AMBER `SITREACH_PALMS_UNVERIFIED`. |
| Toes up: not checked | Foot angle (heel to toe) above the floor line: under 35 degrees rejected `SITREACH_TOES_NOT_UP`; 55 or more verified; unseen or in between AMBER `SITREACH_TOES_UNVERIFIED`. |
| V position and 30 cm heel gap: not checked | A side view cannot see them (see Owner decision 1). AMBER `SITREACH_V_HEEL_GAP_UNVERIFIED` unless the assessor confirmed the set-up. Heels more than 45 cm apart in the picture, on a tapped scale, are rejected `SITREACH_HEELS_TOO_WIDE` (a side view only under-reads the gap, so a large gap in the picture is a real violation). |
| Far knee hidden counted as 180 degrees (straight) | `otherKneeSeen` flag; unseen in more than half the hold: AMBER `SITREACH_KNEE_UNVERIFIED`. |
| Bouncing / sudden forward movement: only the 3.5 cm hold spread | Two or more swings of 3 cm or more, top to top within 1 s, from the first reaching frame to the end of the hold: rejected `SITREACH_BOUNCING`. Forward speed over 75 cm/s over 250 ms: rejected `SITREACH_JERKY`. Under 8 fps: AMBER `SITREACH_MOTION_UNVERIFIED`. |
| No cap at 53 cm | Reading above the 53 cm end is recorded as 53, AMBER `SITREACH_ABOVE_TAPE_END` (carries the real reading). |
| Clamp at 0 (`Math.max(0, ...)`) | Not clamped: the reading is kept as read, AMBER `SITREACH_BELOW_TAPE_START`. |
| 23 cm hard-coded three times, editable field | 23 is `heelLineCm` in `src/protocol/sitReach.js` (profile `KHOJ_2026`). The field stays (Owner decision 4), is relabelled "Tape mark on the heel line" in both languages, and any other value is AMBER `SITREACH_ZERO_MARK_CHANGED`. |
| Heel or toe not seen: the zero reference silently became the ankle | AMBER `SITREACH_HEEL_LINE_UNVERIFIED` when not seen in at least half the hold. |

The scorer moved out of `index.html` into a pure module so it can be tested: `scoreSitReach` and the geometry functions in `src/measure/sitReach.js`. The page now only builds each frame's readings (`evalSitReach`) and calls `scoreSitReach`. Existing behaviour (hold finder, reach gate, knee limits, excursion, NO_REACH, SITTING_STILL, HOLD_NOT_HELD, KNEES, UNEVEN_REACH, the hold-based score) was moved unchanged; the old numbers are now named constants.

## Files and functions touched

- New `ios/iphone-pwa/src/protocol/sitReach.js`: `sitReachRules(profile)`: 0 to 53 cm, 23 cm heel line, 2000 ms hold, 30 cm heel gap, each with its handbook sentence. The Concept Note profile lists them as inherited, unverified.
- New `ios/iphone-pwa/src/measure/sitReach.js`: `footElevationDeg`, `heelGapCm`, `fingertipOffsetCm`, `palmTiltRatio`, `sitReachBestHold` (moved), `countBounces`, `peakForwardSpeed`, `scoreSitReach`, and every constant (each with source; all invented ones in `docs/TUNABLES.md`, new section "Sit and Reach").
- `ios/iphone-pwa/src/core/reasons.js`: one commented block, 6 new reject codes (all `foul: true`), 10 new reason codes, 2 audit codes. New Hindi is marked `// NEW-HI` (KI-005: not read by a native speaker).
- `ios/iphone-pwa/index.html`: imports (2 lines); `boxZeroCm` defaults (2 lines); `evalSitReach` (far-knee flag, per-frame readings, wrist `null`); the `sit_and_reach` block of `computeAttemptResultCore` (now 10 lines calling `scoreSitReach`); `sitReachBestHold` removed; the capture-screen label of `inpBoxZero`; the live auto-stop call (`sitReachRules().holdMs`, `SITREACH_LIVE_HOLD_SPREAD_CM`). No other region.
- `ios/iphone-pwa/sw.js`: the two new modules in `MODULES`; `CACHE` bumped v16 to v17 (the shell changed).
- Tests: the four new files above, `tests/helpers/sitreach_frames.js` (synthetic frames), `tests/helpers/legacy.js` (one line: the two new modules in `moduleGlobals`).
- Docs: `docs/TUNABLES.md`, `docs/matrix/requirements.json`, `docs/REQUIREMENTS_MATRIX.md` (generated).

## Tests written first, and how they failed

Run before any change to the code:

| File | Before | After |
|---|---|---|
| `tests/sitreach/sitreach_khoj_page.test.js` | 22 failed, 11 passed (the 11 are the rules the old code already enforced: baseline green, knees, wrist offset, ...) | 33 passed |
| `tests/protocol/sitReach.test.js` | 2 failed (the page hard-codes 23 beside `boxZeroCm`; the page keeps its own `sitReachBestHold`), 9 passed | 11 passed |
| `tests/measure/sitReach.test.js` | file failed to load (module did not exist) | 22 passed |
| `tests/sitreach/sitreach_eval_page.test.js` | 8 failed with the old `index.html` (fields undefined) | 8 passed |

Existing tests I had to change, and why (none weakened; each now demands more):
- `tests/pages/result_reasons_page.test.js`: its Sit and Reach fixtures assert GREEN from frames that carry no reading of the new checks. Green now needs those readings, so the fixtures spread `CHECKS_READ` and pass `sitReachSetupConfirmed`; the count of "result paths that set a confidence in the page" went from 7 to 6 because Sit and Reach moved to `src/`; the "scorers in src add no text" list gained `measure/sitReach.js`.
- `tests/core/core_reasons.test.js`: the exact list of foul codes now has the six new ones.
- `tests/characterisation/sitreach_hold.test.js`: imports `sitReachBestHold` from the module instead of the page; expected values unchanged.

Result: `npm run verify` exit 0: 62 files, 983 tests; coverage lines 97.41%, branches 90.61%; `matrix check passed`; backend 106 passed. Playwright: only `main-path.spec.mjs` run (the page imports changed, and it covers the offline service-worker module list), `E2E_PORT=47491`: 6 passed. No other e2e spec touches Sit and Reach. The full e2e set is for the orchestrator.

## The AMBER rule: every place it applies in this job

1. Two hands / fingertips not seen (`SITREACH_HANDS_UNVERIFIED`). Was a silent pass.
2. Palm orientation not seen or not clear (`SITREACH_PALMS_UNVERIFIED`).
3. Toes up not seen or not clear (`SITREACH_TOES_UNVERIFIED`).
4. Far knee not seen (`SITREACH_KNEE_UNVERIFIED`). Was a silent 180 degrees.
5. V position and heel gap (`SITREACH_V_HEEL_GAP_UNVERIFIED`): always, from a side view, unless the assessor confirmed.
6. Heel or toe not seen, so the heel line (the zero reference) is the ankle (`SITREACH_HEEL_LINE_UNVERIFIED`). Was a silent substitution.
7. Bounce and jerk cannot be seen: under 8 fps or under 5 reaching frames (`SITREACH_MOTION_UNVERIFIED`).
8. No tapped reference: the scale is assumed from the athlete's height (existing `SITREACH_NO_REFERENCE`); in addition the two new distance rejections (fingertips, heel gap) are NOT applied on an assumed scale, because that would reject on a guess.
9. Tape mark changed by the assessor (`SITREACH_ZERO_MARK_CHANGED`); reading past 53 (`SITREACH_ABOVE_TAPE_END`) or below 0 (`SITREACH_BELOW_TAPE_START`).

Every "verified" needs at least 3 readings and at least 50% of the hold's frames (`SITREACH_MIN_CHECK_FRAMES`, `SITREACH_MIN_CHECK_SHARE`).

**Still silent in the code I did not touch (not in this job's list, or not mine to decide):**
- The wrist falls back to the index-finger landmark when the wrist is not seen (`wr`, `handLm` in `evalSitReach`); the fingertip comes from the mask or, without one, the landmark (`tipSource`), and a landmark fingertip is not capped to AMBER.
- The side chosen by `sideChain` and the person chosen by `pickAthlete` are not flagged when ambiguous.
- Feet "in a fixed position" (no foot movement during the hold) is not checked.
- The tape (straight, midway between the legs, 0 at 23 cm behind the heels) is not seen at all; the reading is computed from the reach.
- Shoes off: not this job (the colleague's text and the barefoot instruction).

## Owner decisions needed

1. **No Sit and Reach result can be GREEN from the video alone.** KHOJ step 1 (the V position, "heels approximately 30 cm (12 inches) apart") is across the picture for a side camera; the model's other heel is mostly hidden. The scorer therefore adds `SITREACH_V_HEEL_GAP_UNVERIFIED` always. I built the way out but not the button: `scoreSitReach` takes `setupConfirmed` (page option `opts.sitReachSetupConfirmed`), stored in the audit as `AUDIT_SITREACH_SETUP_CONFIRMED`; the page never sets it. Options: (a) accept AMBER always for Sit and Reach; (b) a tick box on the capture screen, "I checked: V position, heels about 30 cm apart", ticked per attempt and stored with it (small, needs two strings and an e2e); (c) a second camera view from the feet (not realistic); (d) stop capping on this one check (breaks the rule you set). **Recommend (b).** Quote: "The athlete removes their shoes and sits on the floor/mat with both legs fully extended in a V position, keeping the heels approximately 30 cm (12 inches) apart."
2. **Other far-side checks will also cap many results.** The far knee, the second index fingertip, the second heel are behind the near leg and arm in a side view; the model often gives them low visibility. Expect `SITREACH_KNEE_UNVERIFIED` and `SITREACH_HANDS_UNVERIFIED` often. Options: (a) accept, and report the green rate in field validation; (b) lower `SITREACH_LM_MIN_VIS` (0.5) or `SITREACH_MIN_CHECK_SHARE` (0.5) after validation. **Recommend (a) now, decide (b) from the validation numbers.** The far knee check is the one I added on my own reading of "every rule check" (it was not on your J-D list); say if you want it out.
3. **Palms down and toes up are proxies from noisy landmarks** (thumb and little finger; heel and toe). A false reject costs an athlete an attempt. Options: (a) keep the reject limits; (b) make palms AMBER-only until validation (set `PALM_TILT_REJECT_AT` to `Infinity`, one line); same for toes (`TOES_NOT_UP_BELOW_DEG` to `-90`). **Recommend (b) for palms, (a) for toes**, then revisit with the validation numbers.
4. **The 23 cm field (audit D3).** Kept, relabelled, AMBER if changed. Audit D3 recommended removing it and fixing 23 in the protocol. With the zero mark at 23 a reading below 0 cannot occur (the reach gate stops at -18 cm, so the lowest reading is about 5), so `SITREACH_BELOW_TAPE_START` is reachable only through the field. **Recommend removing the field** (delete the `inpBoxZero` block and its `oninput`, and ignore the stored `boxZeroCm`); I did not, because D3 was marked an owner decision.
5. **Above 53 cm: capped at 53 and AMBER** (as the brief says). Alternative: keep the real reading flagged AMBER. The handbook gives no rule beyond the tape. Below 0: kept as read, AMBER, not rejected. Say if you prefer a rejection.
6. **Classification of the new rejections for the attempts job (technical versus athlete foul).** All six are `foul: true` in `reasons.js` (the athlete broke a rule): `SITREACH_FINGERTIPS_NOT_ALIGNED`, `SITREACH_PALMS_NOT_DOWN`, `SITREACH_TOES_NOT_UP`, `SITREACH_HEELS_TOO_WIDE`, `SITREACH_BOUNCING`, `SITREACH_JERKY`. The `*_UNVERIFIED` reasons are ambers, not rejections, so they never use an attempt. Existing `SITREACH_NO_REACH` and `SITREACH_SITTING_STILL` stay non-foul. This is a note for the attempts job, which owns the table.
7. **All 14 new numbers are invented** (`docs/TUNABLES.md`, "Sit and Reach", status tune from validation). The ones most likely to need change: `TOES_UP_MIN_DEG` 55 / `TOES_NOT_UP_BELOW_DEG` 35, `PALM_TILT_OK_MAX` 0.15 / `PALM_TILT_REJECT_AT` 0.30, `SUDDEN_MAX_SPEED_CM_S` 75, `BOUNCE_*` (3 cm, 1000 ms, 2 swings), `HEEL_GAP_TOLERANCE_RATIO` 0.5. The validation report should give, per number, how many good attempts it rejected, with the sample size.

## Known limits and things I was unsure about

- Everything is tested on synthetic frames only. No accuracy is claimed. The proxies (palm, toes) were never run on a real athlete.
- Bounce and jerk are read from the reach series after the 5-frame median filter, from the first reaching frame to the end of the hold; a bounce before the athlete first gets the hands past 68% of the leg is not seen.
- If a bouncing attempt has no 2 s hold at all, the old reason `SITREACH_HOLD_NOT_HELD` still wins (it is checked first, so the old test and message stay as they were); `SITREACH_BOUNCING` appears when a hold exists after the bounces.
- The reject order is: NO_REACH, SITTING_STILL, HOLD_NOT_HELD, KNEES, UNEVEN_REACH (wrists), FINGERTIPS, PALMS, TOES, HEELS, BOUNCING, JERKY.
- `sw.js` `CACHE` bump (v17), `tests/helpers/legacy.js` and the foul list in `tests/core/core_reasons.test.js` are lines other jobs also edit; expect a trivial merge conflict. `index.html` regions I touched are small and listed above; the attempts job's region (5199, `computeAttemptResult(...)` call) is untouched.
- The matrix line citations of rows K-3.1, K-3.2, K-3.10, K-3.15, K-3.16, K-3.17 into `index.html` were not re-pointed (brief rule 4: only if cheap); the rows I changed cite files, not lines.
- Not done: the assessor's tick box (decision 1); removing the 23 cm field (decision 4); a Known_Issues entry (to avoid a number clash with other jobs: the content is decision 1 above); the Concept Note profile values (second-hand, inherited); "Shoes off" and barefoot text (4e).

## Round 2 (8 Dec, main session): answers to senior review round 1

- **M1 (wrists):** `SITREACH_HANDS_UNVERIFIED` now fires when the wrists OR the fingertips are not read in enough of the hold; `seen` is the smaller of the two shares. Tests: wrists read in 30% of the hold 9 cm apart with the fingertips fine is AMBER (page test and scorer test); wrists never read is AMBER.
- **M2 (thresholds):** `readings()` is exported and tested directly (2 of 2 frames is not enough; 3 of 3 is; 4 of 10 is not; 5 of 10 is). Scorer tests read each of six checks in 30% and 70% of the held frames: 30% is amber with its code and a bad reading does not reject; 70% is verified (green if good, rejected if bad). Mutants re-run: `share >= 0` now fails 9 tests, `SITREACH_MIN_CHECK_FRAMES = 0` fails 1, dropping the wrist half of the amber fails 4.
  Note: at the scorer level the 3-readings rule cannot be reached through a hold (a hold of 2 s needs frames at most 400 ms apart, so at least 6 frames, and the 50% share already fails below 3), so that rule is tested on `readings()` itself.
- **m1 (palms):** `PALM_TILT_REJECT_AT = Infinity`: an edge-on or unclear palm is amber `SITREACH_PALMS_UNVERIFIED`, never rejected (owner decision 8 Dec). "or palm up" removed from the English and Hindi reject text and from the comments; KI-013 written. The reject code `SITREACH_PALMS_NOT_DOWN` stays in the catalogue (still classified a foul) but is not raised until validation numbers exist.
- **m2 (behaviour differences, items 2 to 5 of the senior list):** (2) the old two-hand check dropped readings equal to 0 and took the median of the positive ones, now 0 is a reading, which can change the median; (3) the old check needed 3 positive readings, the new one needs 3 readings and 50% of the hold (the stricter condition is now amber, M1); (4) a missing `state.boxZeroCm` fell back to 0, now to the protocol 23 cm (an empty field still gives 0 and is amber `SITREACH_ZERO_MARK_CHANGED`); (5) `method.scaleMode` comes from the first held frame, not the first reaching frame (constant per attempt).
- **Assessor tick box (decision 1, built by default; the owner may remove it):** `#chkSrSetup` on the Sit and Reach capture screen: "I checked: V position, heels about 30 cm apart, shoes off, feet against the box. The camera cannot see this." English and Hindi (the Hindi is not native-read, KI-005). It starts unticked on every screen and is read at the end of each attempt, so it is per attempt; ticked gives `setupConfirmed` and the audit code `AUDIT_SITREACH_SETUP_CONFIRMED`, unticked leaves `SITREACH_V_HEEL_GAP_UNVERIFIED` (amber). Playwright spec `e2e/tests/sitreach-setup.spec.mjs` (en and hi, private port) checks it is shown and unticked. It covers the V position, the heel gap, shoes off and feet against the box (KI-014) by attestation only.
- **Nits done:** "at least {gapCm} cm" uses a floor to one decimal, the toes "only {deg}" uses a floor; `MOTION_MIN_FPS` is imported from `MIN_FPS_FOR_GREEN` (the 1 fps tolerance of the confidence layer is separate); TUNABLES status "tune from validation"; `-0` normalised. K-3.11 and K-3.19 wording corrected. KI-014 (feet fixed, tape) written.
- **Not done:** removing the 23 cm field (owner decision D3); the `REJECTION_CLASS` entries for the six `SITREACH_*` reject codes (at merge, with `job/attempts`); the unremoved ordering nit on the wrists reject gating (the 5 cm wrist reject still applies without a tape reference: kept, noted here).
