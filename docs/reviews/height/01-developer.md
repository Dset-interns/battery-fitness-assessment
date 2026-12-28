# Job `height` (Step 2, item 2, J-B): developer report, 7 Dec 2026

Branch `job/height` in `../bfa-height`, from `dev-hemanth`. Not merged, not pushed.

## Task, requirement rows, acceptance tests

Task (STEP2_BRIEF, J-B): a head top estimated from body proportions is never GREEN (green needs vertexSource `segmentation_mask` plus a wall or tape reference); reason code `HEIGHT_VERTEX_ESTIMATED`; remove the +-10 % clamp that silently dropped the mask, and make a mask-versus-estimate disagreement AMBER with a reason; report the green frame spread against the +-1 cm target with a proposal (3.5 cm NOT changed).

Handbook text it comes from (KHOJ "Description of Tests", Test 1): "Objective: To measure the perpendicular distance from the feet to the vertex.", "Requirements: Stadiometer (or steel ruler or tape measure placed against a wall)", "The ruler of the stadiometer will be lowered until it touches the vertex of the head". Ruling C49 (any instrument may be used; stadiometer preferable). Target: Concept Note 2, height +-1 cm (`src/protocol/targets.js`).

Matrix rows touched: **K-1.1** (distance feet to vertex) and **K-1.8** (ruler touches the vertex): evidence, code and tests updated, both stay "Partly" (nothing validated on real athletes). `docs/REQUIREMENTS_MATRIX.md` regenerated with `npm run matrix`. Other K-1.x rows not touched; their stale line citations were not re-mapped (brief rule 4).

Acceptance tests (all new, written from the clauses above): `tests/measure/heightVertex.test.js` (14, pure + 2 fast-check properties) and `tests/height/height_vertex_page.test.js` (22, through the page's real scorer on synthetic frames, plus page-source checks).

## Tests first, and how they failed

| File | Before the change | After |
|---|---|---|
| `tests/measure/heightVertex.test.js` | 14 of 14 failed (module `src/measure/heightVertex.js` did not exist: import error) | 14 pass |
| `tests/height/height_vertex_page.test.js` | Run against the unchanged page with only the constant stubbed: **17 failed, 5 passed** of 22 (the 5 that already passed are the existing green and existing amber rules: green with mask+tape, no-reference alone, legs not in view, mask exactly on the limit, unsteady rejection). The failures: estimated vertex still green (4 references), both-missing, disagreement not flagged, ears/eyes not flagged, no-vertex-information frame green, 4 catalogue codes missing, clamp still in the page, `selectVertex`/frame fields missing, roll still 1.5 | 22 pass |

Synthetic data only. No video or photo of a person was opened.

## What changed and why

New pure module `ios/iphone-pwa/src/measure/heightVertex.js` (no DOM, clock or global state):
- `vertexSearchWindow(eyeY, crownOffsetPx)`: rows to look for the mask top: `VERTEX_SEARCH_CROWN_MULT` (2.0) times the estimated eye-to-crown distance above the eyes. Replaces the old band of 1.08 and 0.88 times (the +-10 % clamp).
- `selectVertex({eyeY, crownOffsetPx, maskTopY})`: the mask top when found (used as it is, never compared and dropped), else the estimate. Always returns `estimateY` as well so the two can be compared.
- `vertexVerdict(frames)`: share of frames measured from the mask, median gap in cm between mask and estimate (`|vertexY - vertexEstimateY| * cmPerPx`), `estimated`, `disagrees`. A frame counts as measured only if it says `segmentation_mask` and carries all three numbers (fail closed).
- `headVerdict(frames)`: median head roll over frames that have one, `rollKnown`, `eyesSeen`.
- Constants (each with its source comment, and `docs/TUNABLES.md` section "Height: vertex and head checks", status `tune from validation`): `VERTEX_SEARCH_CROWN_MULT` 2.0, `VERTEX_DISAGREE_MAX_CM` 3 cm, `VERTEX_MASK_MIN_SHARE` 0.8, `HEAD_LANDMARK_MIN_SHARE` 0.8. All four are invented (the handbook gives none).

`ios/iphone-pwa/index.html` (only these regions): the import line; the height frame analysis (vertex block replaced by `maskTopInBand` over `vertexSearchWindow` then `selectVertex`; `eyesSeen`; `headRoll` is `null`, not 1.5, when the ears are not seen; `vertexEstimateY` and `eyesSeen` added to the three frame results: wall mark, wall stadiometer, floor zone); the height scoring in `computeAttemptResultCore` (band, reasons, audit `vertex` now the attempt's verdict, not the last frame's).

Band now: GREEN only if reference (tape, person, wall, sticky150, a4marker as before) AND head top measured AND mask agrees with the estimate AND spread <= `HEIGHT_GREEN_SPREAD_CM` AND roll seen and <= `HEIGHT_GREEN_ROLL_DEG` AND eyes seen AND posture verified. Each condition has its own reason, in this order: `HEIGHT_NO_REFERENCE`, `HEIGHT_VERTEX_ESTIMATED` (or `HEIGHT_VERTEX_DISAGREE`), `HEIGHT_SPREAD`, `HEIGHT_HEAD_ROLL_UNVERIFIED` (or `HEIGHT_HEAD_ROLL`), `HEIGHT_EYES_NOT_SEEN`, `HEIGHT_POSTURE_UNVERIFIED`. The mask number is kept when it disagrees (the value is not replaced by the estimate); the result is AMBER and says so. Rejection (`HEIGHT_UNSTEADY`, spread over 5 cm) is unchanged.

`ios/iphone-pwa/src/core/reasons.js`: four new reason codes, English and Hindi (Hindi marked `// NEW-HI`): `HEIGHT_VERTEX_ESTIMATED`, `HEIGHT_VERTEX_DISAGREE {diffCm, maxCm}`, `HEIGHT_HEAD_ROLL_UNVERIFIED`, `HEIGHT_EYES_NOT_SEEN`. These four Hindi strings need the owner's Hindi review (add to the review list).

`ios/iphone-pwa/sw.js`: `heightVertex.js` added to MODULES (tests/project/build_files.test.js requires it) and CACHE raised `bfa-shell-v16` to `v17`. **Merge note:** other step-2 jobs will also edit this MODULES line and the CACHE number; the orchestrator should keep every module and use one final CACHE value.

Test helpers and existing tests: `tests/helpers/legacy.js` loads the new module into the page sandbox. `tests/pages/result_reasons_page.test.js`: the two height frame builders now carry `vertexY`, `vertexEstimateY`, `eyesSeen`, and one of them wrote `vertexSource: "mask"`, a value the page never produces (it writes `segmentation_mask`); corrected. The list of height codes pinned in the page source now includes the four new ones. No assertion was weakened or removed.

## Where the "cannot verify, so AMBER with a reason" rule applies in this job

| Check that can fail to be done | Result |
|---|---|
| Person mask not available, or no mask top in the search window, or too few mask frames | head top estimated: AMBER `HEIGHT_VERTEX_ESTIMATED` (never green) |
| A frame without the numbers to show mask AND estimate | counted as estimated, same reason (fail closed) |
| Mask and estimate disagree by more than `VERTEX_DISAGREE_MAX_CM` | AMBER `HEIGHT_VERTEX_DISAGREE`; the mask is NOT dropped |
| Ears not seen, so the head roll cannot be checked | was silently 1.5 degrees (a pass); now AMBER `HEIGHT_HEAD_ROLL_UNVERIFIED` |
| Eyes not seen, the nose used instead (a substituted landmark) | was silent; now AMBER `HEIGHT_EYES_NOT_SEEN` |
| No scale reference (assumed 2.5 m distance) | AMBER `HEIGHT_NO_REFERENCE` (existing) |
| Hips or ankles not seen, posture not checkable | AMBER `HEIGHT_POSTURE_UNVERIFIED` (existing) |

Not covered (outside this job, listed so nothing is silent): heel/buttock/back wall contact, feet together, heel raise, bare feet are not checked at all (matrix K-1.3 to K-1.6, "Partly", instruction text only). Also the `hasHips`/`hasAnkles` fallbacks still invent a leg length from the torso when legs are out of view; that case is already AMBER through `HEIGHT_POSTURE_UNVERIFIED`; I did not trace every use of the invented leg length in the floor-zone mode.

## Spread proposal against the +-1 cm target (owner decides; 3.5 cm NOT changed)

Today: `HEIGHT_GREEN_SPREAD_CM` = 3.5 cm (own design, no handbook, ruling or Concept Note number); reject above `HEIGHT_VALID_SPREAD_CM` = 5 cm. Target: height within +-1 cm of the reference (`ACCURACY_TARGETS.height`, Concept Note 2).

What "spread" is: peak-to-peak of the central 60 % (20th to 80th percentile) of the readings in the steadiest 55 % window. It is a measure of repeatability from frame to frame, **not accuracy**: it is blind to anything that shifts every frame the same way (scale error from the wall mark or tape, a vertex that is hair or a bun, parallax, posture). It also trims 20 % off each end, so it understates the noise.

Synthetic check (not a measurement of the app; a property of the statistic, run on independent Gaussian frame noise, 2000 trials per row, script: `tools/validation/height_spread_sim.mjs`, fixed seed, synthetic only; it reproduces the page's statistic, including the steadiest-window selection and not only the 20 % trim): the spread is about **1.45 x sigma** of the per-frame noise (N=100 frames; 1.34 x at N=30).

| per-frame sigma | median spread (N=30 / N=100) | share of attempts green at 3.5 | at 2.0 | at 1.0 |
|---|---|---|---|---|
| 0.5 cm | 0.67 / 0.73 | 100 / 100 % | 100 / 100 % | 95 / 100 % |
| 1.0 cm | 1.34 / 1.45 | 100 / 100 % | 96 / 100 % | 16 / 1 % |
| 1.5 cm | 2.02 / 2.19 | 99 / 100 % | 49 / 27 % | 1 / 0 % |
| 2.0 cm | 2.71 / 2.88 | 86 / 94 % | 14 / 1 % | 0 / 0 % |
| 3.0 cm | 3.98 / 4.35 | 31 / 7 % | 1 / 0 % | 0 / 0 % |

Reading it: 3.5 cm lets through frame noise of sigma up to about 2 cm, i.e. single frames wandering by about +-4 cm, four times the target band. For single frames to stay inside +-1 cm 95 % of the time, sigma must be about 0.5 cm, a spread of about 0.7 to 0.9 cm; that is the strict equivalent of the target. The reported height is a median of many frames, so its random error is smaller than sigma, but consecutive frames are correlated, so the median does not shrink like 1 over root N and I cannot give a number for it without pilot data.

**Proposal: `HEIGHT_GREEN_SPREAD_CM` 3.5 to 2.0 cm**, keep `HEIGHT_VALID_SPREAD_CM` at 5 cm for now. Reasons: 2.0 is the value at which the statistic corresponds to sigma of about 1.4 cm, a bit over half of what 3.5 allows, and the strictest value at which sigma 1 cm still passes about 96 to 100 % of the time if the noise were independent (no data says what real phones achieve); going straight to the strict 1.0 would make green nearly unreachable (sigma 0.75 gives 29 to 47 %) before there is any pilot evidence of what the phones achieve. The decisive step is empirical: from the pilot CSV (spread, audit `vertex`, scale source against the tape reading), take the spread of the attempts whose error was within 1 cm of the tape and set the limit at a high percentile of those. I recommend 2.0 now and revisiting after the pilot. Whichever value is chosen: green is a statement about repeatability only, and no "+-1 cm" claim may rest on it; that needs measured error against a tape on a stated number of athletes. Changing the value means `src/measure/bands.js`, `docs/TUNABLES.md`, and the edge tests in `tests/pages/result_reasons_page.test.js` (message and limit tests derive from the constant; one test text says "3.5 cm"), and `tests/core/core_round_past.test.js` pins the 3.5 rendering.

## Owner decisions needed

1. **Spread for green:** 3.5 (today) or 2.0 (proposed) or other. See above.
2. **(Closed in round 2: option (b) was done, see F-1.) A "person" scale counted as a green reference.** `isRung12` includes `calibMethod "person"` (the scale is set by typing the athlete's own known height). That makes the height circular: the app reads back roughly the number typed in, and with a mask it can be GREEN. KHOJ names only "stadiometer (or steel ruler or tape measure placed against a wall)". The brief says green needs "a wall/tape reference", so I left `person` unchanged because removing it changes behaviour beyond the brief. Options: (a) keep; (b) treat `person` as no reference (AMBER, a new reason such as "scale taken from the athlete's own height"). **Recommend (b).**
3. **When the mask and the estimate disagree, the mask number is kept (AMBER).** Alternative: use the estimate, or reject. I kept the mask because the handbook measures the vertex, and hair or a hat then shows up in the reason, not in a swapped number. `VERTEX_DISAGREE_MAX_CM` = 3 cm is invented (no handbook number); the old clamp was implicitly about +-12 % of the eye-to-crown offset. If bare heads turn amber often in the pilot, the estimate is the weak side.
4. **Head roll and eyes now cost a green when they are not seen.** Ears at the 0.35 visibility threshold may often be hidden in a frontal view; if so greens will become rare until the thresholds or the shares are tuned. The roll limit itself (10 degrees) has no handbook source. Say if you prefer the old behaviour (silent pass) for the roll: I recommend not.
5. Hindi wording of the four new strings (owner review list).

## Parental height section (checked, no change)

KHOJ "Parental height for estimated peak height": heights of mother and father in cm, where available and with consent, recorded separately, measured or self-reported, indicative only. The registration screen already has the two cm fields with a measured / self-reported choice, a consent tick that clears them when unticked, and a report line with the source; there is no peak-height calculation, which the handbook leaves to "technical guidance approved by the programme". Two observations, not changed: a value entered with no source chosen is stored as `self`; the fields are whole centimetres (`parseInt`). Not part of J-B.

## Test results

`npm run verify`: green (60 vitest files, 944 tests; lint, types, hygiene, matrix check, backend types, contract, 106 backend tests). Playwright, the specs my diff can reach: `camera-quality`, `main-path` (online and offline, en and hi, both orders), `network-guard`: 10 passed. The full e2e set is for the orchestrator.

## Known limits, unsure about

- Synthetic data only. Nothing here shows the mask top is closer to a stadiometer vertex than the estimate; that needs the pilot with a tape.
- The mask search window (2.0 x) and the 3 cm disagreement are guesses; the page-side frame analysis (`maskTopInBand` plus the landmark code) cannot be run in the unit tests (no pose model), so the frame-level wiring is pinned by source checks and the scorer tests; a real-clip check by the team's local scripts is still needed.
- Old stored results are not re-scored or migrated: they keep the band and reasons they were saved with (a stored GREEN made from an estimated vertex stays GREEN in the history; its audit line `vertex:` shows the source). Say if you want a migration that downgrades them; I did not do it silently.
- Fixture changes in `tests/pages/result_reasons_page.test.js` are described above.

## Round 2 (answer to `02-senior.md`, findings F-1 to F-9)

Tests were written first and seen failing: 26 failing of the 64 in the two height test files before the code (the new pure tests, the page tests for person, the window and the stored-result view; two boundary tests of F-4 and the "outside the plateau" head test already passed on the old code and pin the edge). After: 64 pass. `npm run verify` green (60 files, 972 tests). Playwright `camera-quality`, `main-path`, `network-guard`: 10 passed.

| Finding | What I did |
|---|---|
| F-1 MAJOR | `person` removed from `isRung12` (the references that can be green are now exactly tape, wall, sticky150, a4marker). New reason `HEIGHT_SCALE_FROM_ATHLETE` (en and hi, `// NEW-HI`; the fifth Hindi string for the owner's review), pushed instead of `HEIGHT_NO_REFERENCE` when `calibMethod === "person"`. The scale itself still comes from the typed height (`effCmPerPx`) so the number still shows; the method line stays `METHOD_HEIGHT_TAPE` ("tape/person reference, unvalidated"), which is true about the scale. Tests: person with a measured head top is AMBER with that reason and keeps its value; person plus estimated gives both reasons; the list of calibMethods that reach GREEN is exactly the four. K-1.1 evidence names which references can be green. Owner decision 2 of round 1 is closed by this: no longer open. |
| F-2 | `storedHeightView(r)` in `heightVertex.js`, called in `adaptResult` for the height row: a stored valid GREEN whose `AUDIT_HEIGHT.vertex` is not `segmentation_mask` (estimate, unknown name, or no audit line) is shown as AMBER with `HEIGHT_VERTEX_ESTIMATED`. Nothing stored is rewritten (unit test: the record is byte-identical after the call; page test through the real `adaptResult`). (Round 3 below: the CSV and the sync batch now apply the same view.) The CSV and the sync export read the stored record and were NOT changed by round 2; an old green made with a typed-height ("person") scale cannot be told from a tape one and is not downgraded. Both are in the K-1.1 evidence. |
| F-3 | `maskTopInBand` moved into `heightVertex.js` (pure, exported, unchanged logic, JSDoc types); the page imports it and has no copy. Tests on a synthetic mask: top found, nothing above the window gives null, a window that starts below the top returns its first row, band off the head, a lone speck (`minHits`), threshold, no mask, and the window from `vertexSearchWindow`. A source check pins the call `maskTopInBand(mask, W, H, cx, halfBand, win.yStart, win.yEnd)`. |
| F-4 | Page tests with the plateau first and a noisy tail (so the steadiest window is known): 13 of 17 plateau frames measured (76 %) and the last frames measured gives estimated and audit `joint_ratio_regression`; 16 of 20 (exactly 80 %) with estimated last frames gives GREEN and audit `segmentation_mask`; 15 of 20 gives estimated. Both senior mutants (audit from the last frame, empty window) are now caught. |
| F-5 | Done, not a known limit. The scorer keeps the frame objects of the steadiest window (`windowFrames`, same index as the readings) and passes them to `vertexVerdict` and `headVerdict`; the head roll used for the band is now the window's. Tests: plateau mostly estimated with measured frames outside it (88 % of all frames measured) is AMBER; plateau measured with estimated frames outside is GREEN; ears and eyes seen only outside the plateau do not count. |
| F-6 | `headVerdict` counts a frame as seen only if `eyesSeen === true`; unit test for a frame without the flag; the pure fixtures that lacked the flag were given it. |
| F-7 | Known limit (no code change): with the clamp gone, `vertexY` can jump by the full mask-estimate gap between two frames (a frame where the mask top is found next to one where it is not, or hair at the mask edge), and a jump over 1.2 % of H pauses the recording with `GATE_HOLD_STILL`. Not provable from synthetic data. For the team's local clip script: count `GATE_HOLD_STILL` frames per clip with the old and the new build; if the pilot shows pauses, gate `dVy` on `vertexEstimateY` (landmark-based) instead of `vertexY`. |
| F-8 | The simulation is in `tools/validation/height_spread_sim.mjs` (fixed seed, synthetic only, prints the table; reproduces the numbers above). The unsupported sentence is reworded (see the proposal section), and the text now says the steadiest-window selection also lowers the spread. 3.5 cm is unchanged. |
| F-9 | K-1.1 and K-1.8 line citations re-pointed (`evalHeight` 1611, scorer 2364, `adaptResult` 3113, vertex choice 1665, head cut-off 1690); K-1.1 evidence and tests updated. Status stays "Partly". |

Also: `reasons.js` gets `HEIGHT_SCALE_FROM_ATHLETE`; `tests/helpers/legacy.js` already loads `heightVertex.js`, which now imports `core/reasons.js` (still pure, no DOM, clock or global state).

Still open for the owner: the green spread (3.5 or 2.0), the mask-versus-estimate choice (mask kept, AMBER), the head roll and eyes costing a green, and the Hindi wording of the five new strings.

## Follow-ups after senior approval (round 3)

No threshold changed. Tests first, seen failing before the code: the CSV tests (2 failed), the sync-batch test (1 failed, through the page's real `buildSyncBatch` with stubbed storage). 73 pass in the two touched files after.

- **R2-1, option (a):** `storedHeightView` is applied per attempt in `pilotCsv.js` (`attempts()`, for `test_key === "height"`, so each history entry is judged on its own audit) and in `buildSyncBatch` in `index.html` (the attempt `h` is the view of the stored attempt). An old estimated-vertex GREEN height is now exported and sent as AMBER with `HEIGHT_VERTEX_ESTIMATED`, value kept; mask-measured greens and other tests are untouched. Nothing stored is rewritten. K-1.1 evidence and tests updated: an old green made with a typed-height scale cannot be told from a tape one and stays a documented limit.
- **R2-2:** the weak test is replaced by the senior's fixture (`headRoll: i >= 12 ? 2 : null`, `eyesSeen: i >= 12`: 88 % of all frames, 78 % of the plateau) plus the mirror (seen in the plateau, missing outside: GREEN). Mutant check: with `headVerdict(windowFrames)` swapped for `headVerdict(ok)` in a scratch edit of the page, 2 tests fail; restored afterwards.
- **R2-4:** the page comment now says the verdict is over the whole steadiest window and the median of its middle 60 % is the number.
- **R2-5:** the simulation script's main guard uses `pathToFileURL(process.argv[1]).href`.
- R2-3 stays on the list for the team's local clip script (frames with the mask top found against not found, per clip, and `GATE_HOLD_STILL` per clip).

## Owner decisions of 8 Dec applied

Source: the owner's decision on the 8 Dec report, relayed by the coordinator. Tests first: before the code, 3 tests failed (the new 2.0 cm spread edge in `tests/pages/result_reasons_page.test.js`: the "more than 2.0 cm" case with readings 2.4 cm apart, the exact-limit edge test, and the migration test needing the legacy constant); after: all pass.

- **Green spread: `HEIGHT_GREEN_SPREAD_CM` = 2.0 cm (was 3.5).** Rejection `HEIGHT_VALID_SPREAD_CM` stays 5.0. `docs/TUNABLES.md`: row updated with the reason and status `tune from validation`. Boundary tests pin the new edge: green with no reason at exactly 2.0, amber with `HEIGHT_SPREAD` alone at 2.005 and at 2.0005 (the stored number reads 2.01 cm over the 2.0 cm, so the band sees the unrounded value), valid at exactly 5.0 and rejected (`HEIGHT_UNSTEADY`) only beyond it. A new assertion pins the two values as literals, so a change of the constant alone cannot pass silently.
- **Every place that named 3.5, checked** (grep across `src`, `tests`, `docs`, `index.html`, `e2e`, `tools`): `bands.js` (changed), `tests/pages/result_reasons_page.test.js` and `tests/core/core_round_past.test.js` (updated; the round-past property and the words-at-the-edge test now read the constant and the 2.0 wording "2.01 cm over the 2.0 cm"), `docs/TUNABLES.md` (updated), the K-1.1 evidence (updated). Other 3.5 hits are unrelated (sit-and-reach hold tolerance, CSS, jump rise, shuttle and 800 m numbers) and untouched. The simulation script keeps 3.5 in its table of limits on purpose (it compares limits). The page has no 3.5 for height; the reason param reads the constant.
- **One consequence I had to handle: the migration.** `core/migrate.js` read `HEIGHT_GREEN_SPREAD_CM` to explain old text records. With 2.0 an old record made under the 3.5 rule (for example an old amber for posture with a spread of 2.1 cm) would have been given a `HEIGHT_SPREAD` reason that the old build never gave, with the wrong limit. New constant `HEIGHT_GREEN_SPREAD_CM_LEGACY` = 3.5 (history, documented in TUNABLES, read only by `migrate.js`, never by the scorer); the migration tests (spread 2.1 gives no spread reason; maxCm is the legacy limit) pin it.
- **Stored results:** nothing stored is rewritten or re-rated. A result stored as GREEN with a spread between 2.0 and 3.5 cm stays GREEN in history, the report card and the exports; only new attempts use 2.0. Stated in the K-1.1 evidence.
- **Validation requirement** added to `docs/TUNABLES.md` (Height section) and the K-1.1 evidence: the validation report must show whether green height errors are within +-1 cm of the tape and the green rate (the share of height attempts that are green, with the reasons of the rest, the number of athletes and attempts); no accuracy claim from the spread limit. `tools/validation/agreement.mjs` already prints, by confidence band, the number of pairs and the share within tolerance, so both the within-tolerance share of the green attempts and the green rate (n of GREEN over all) can be read from its output; I did not change the tool. The report text itself still has to be written from field data.
- **Head roll and eyes not seen cost a green: kept fail-closed**, as decided. TUNABLES says: if the green rate is too low because of it, tune `HEAD_LANDMARK_MIN_SHARE` from data, do not remove the check.
- **Mask versus estimate disagreement: unchanged** (the mask value is kept, the result is AMBER with `HEIGHT_VERTEX_DISAGREE`).
- No other threshold changed. `npm run verify` green (60 files, 977 tests). Playwright `main-path` and `camera-quality` with `E2E_PORT=47461`: 8 passed. No process killed.
- Reminder from the previous report: `main-path` failed now and then on this branch in earlier runs while other jobs loaded the machine (about 5 in 46 runs, 0 in 18 on the approved commit a4110c7); this run it passed 6 of 6. The cause is not established.
