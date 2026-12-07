# Job `height` (Step 2, item 2, J-B): developer report, 7 Dec 2026

Branch `job/height` in `../bfa-height`, from `dev-hemanth`. Not merged, not pushed.

## Task, requirement rows, acceptance tests

Task (STEP2_BRIEF, J-B): a head top estimated from body proportions is never GREEN (green needs vertexSource `segmentation_mask` plus a wall or tape reference); reason code `HEIGHT_VERTEX_ESTIMATED`; remove the +-10 % clamp that silently dropped the mask, and make a mask-versus-estimate disagreement AMBER with a reason; report the green frame spread against the +-1 cm target with a proposal (3.5 cm NOT changed).

Handbook text it comes from (KHOJ "Description of Tests", Test 1): "Objective: To measure the perpendicular distance from the feet to the vertex.", "Requirements: Stadiometer (or steel ruler or tape measure placed against a wall)", "The ruler of the stadiometer will be lowered until it touches the vertex of the head". Ruling C49 (any instrument may be used; stadiometer preferable). Target: Concept Note 2, height +-1 cm (`src/protocol/targets.js`).

Matrix rows touched: **K-1.1** (distance feet to vertex) and **K-1.8** (ruler touches the vertex): evidence, code and tests updated, both stay "Partly" (nothing validated on real athletes). `docs/REQUIREMENTS_MATRIX.md` regenerated with `npm run matrix`. Other K-1.x rows not touched; their stale line citations were not re-mapped (brief rule 4).

Acceptance tests (all new, written from the clauses above): `tests/measure/heightVertex.test.js` (14, pure + 2 fast-check properties) and `tests/height_vertex_page.test.js` (22, through the page's real scorer on synthetic frames, plus page-source checks).

## Tests first, and how they failed

| File | Before the change | After |
|---|---|---|
| `tests/measure/heightVertex.test.js` | 14 of 14 failed (module `src/measure/heightVertex.js` did not exist: import error) | 14 pass |
| `tests/height_vertex_page.test.js` | Run against the unchanged page with only the constant stubbed: **17 failed, 5 passed** of 22 (the 5 that already passed are the existing green and existing amber rules: green with mask+tape, no-reference alone, legs not in view, mask exactly on the limit, unsteady rejection). The failures: estimated vertex still green (4 references), both-missing, disagreement not flagged, ears/eyes not flagged, no-vertex-information frame green, 4 catalogue codes missing, clamp still in the page, `selectVertex`/frame fields missing, roll still 1.5 | 22 pass |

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

`ios/iphone-pwa/sw.js`: `heightVertex.js` added to MODULES (tests/build_files.test.js requires it) and CACHE raised `bfa-shell-v16` to `v17`. **Merge note:** other step-2 jobs will also edit this MODULES line and the CACHE number; the orchestrator should keep every module and use one final CACHE value.

Test helpers and existing tests: `tests/helpers/legacy.js` loads the new module into the page sandbox. `tests/result_reasons_page.test.js`: the two height frame builders now carry `vertexY`, `vertexEstimateY`, `eyesSeen`, and one of them wrote `vertexSource: "mask"`, a value the page never produces (it writes `segmentation_mask`); corrected. The list of height codes pinned in the page source now includes the four new ones. No assertion was weakened or removed.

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

Synthetic check (not a measurement of the app; a property of the statistic, run on independent Gaussian frame noise, 2000 trials per row, the script was kept out of the repo): the spread is about **1.45 x sigma** of the per-frame noise (N=100 frames; 1.34 x at N=30).

| per-frame sigma | median spread (N=30 / N=100) | share of attempts green at 3.5 | at 2.0 | at 1.0 |
|---|---|---|---|---|
| 0.5 cm | 0.67 / 0.73 | 100 / 100 % | 100 / 100 % | 95 / 100 % |
| 1.0 cm | 1.34 / 1.45 | 100 / 100 % | 96 / 100 % | 16 / 1 % |
| 1.5 cm | 2.02 / 2.19 | 99 / 100 % | 49 / 27 % | 1 / 0 % |
| 2.0 cm | 2.71 / 2.88 | 86 / 94 % | 14 / 1 % | 0 / 0 % |
| 3.0 cm | 3.98 / 4.35 | 31 / 7 % | 1 / 0 % | 0 / 0 % |

Reading it: 3.5 cm lets through frame noise of sigma up to about 2 cm, i.e. single frames wandering by about +-4 cm, four times the target band. For single frames to stay inside +-1 cm 95 % of the time, sigma must be about 0.5 cm, a spread of about 0.7 to 0.9 cm; that is the strict equivalent of the target. The reported height is a median of many frames, so its random error is smaller than sigma, but consecutive frames are correlated, so the median does not shrink like 1 over root N and I cannot give a number for it without pilot data.

**Proposal: `HEIGHT_GREEN_SPREAD_CM` 3.5 to 2.0 cm**, keep `HEIGHT_VALID_SPREAD_CM` at 5 cm for now. Reasons: 2.0 is the value at which the statistic corresponds to sigma of about 1.4 cm, a bit over half of what 3.5 allows and the strictest value that a steady stand with a still phone should still reach (the sigma 1 cm row stays green about 96 to 100 % of the time); going straight to the strict 1.0 would make green nearly unreachable (sigma 0.75 gives 29 to 47 %) before there is any pilot evidence of what the phones achieve. The decisive step is empirical: from the pilot CSV (spread, audit `vertex`, scale source against the tape reading), take the spread of the attempts whose error was within 1 cm of the tape and set the limit at a high percentile of those. I recommend 2.0 now and revisiting after the pilot. Whichever value is chosen: green is a statement about repeatability only, and no "+-1 cm" claim may rest on it; that needs measured error against a tape on a stated number of athletes. Changing the value means `src/measure/bands.js`, `docs/TUNABLES.md`, and the edge tests in `tests/result_reasons_page.test.js` (message and limit tests derive from the constant; one test text says "3.5 cm"), and `tests/core_round_past.test.js` pins the 3.5 rendering.

## Owner decisions needed

1. **Spread for green:** 3.5 (today) or 2.0 (proposed) or other. See above.
2. **A "person" scale counts as a green reference today.** `isRung12` includes `calibMethod "person"` (the scale is set by typing the athlete's own known height). That makes the height circular: the app reads back roughly the number typed in, and with a mask it can be GREEN. KHOJ names only "stadiometer (or steel ruler or tape measure placed against a wall)". The brief says green needs "a wall/tape reference", so I left `person` unchanged because removing it changes behaviour beyond the brief. Options: (a) keep; (b) treat `person` as no reference (AMBER, a new reason such as "scale taken from the athlete's own height"). **Recommend (b).**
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
- Fixture changes in `tests/result_reasons_page.test.js` are described above.
