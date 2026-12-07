# Job `height` (Step 2, J-B): senior review, round 1 of 2, 7 Dec 2026

Reviewed: `git diff 8979507..HEAD` on `job/height` (6ededb8, 90725bd), against STEP2_BRIEF "J-B height" and "Common rules", KHOJ Test 1 text, and `01-developer.md`. No video or photo of a person was opened or read; nothing in the diff does that.

## Verdict: CHANGES REQUIRED (one MAJOR, four MINOR, two NIT; no BLOCKER)

## What I ran

- `npm run verify` on the branch: green (944 vitest tests, lint, types, hygiene, matrix check, 106 backend tests).
- Four mutants in a scratch copy (`.../scratchpad/m`), each run against the two new test files plus `tests/result_reasons_page.test.js`:

| Mutant | Result |
|---|---|
| M1: drop `!vtx.estimated` from the GREEN condition in `computeAttemptResultCore` | killed (5 tests fail, all four references plus the fail-closed frame) |
| M2: `vertexVerdict` counts a mask frame even when `vertexEstimateY` or `cmPerPx` is missing | killed (1 test: fail closed) |
| M3: drop `head.eyesSeen` from the GREEN condition | killed (1 test) |
| M4: `selectVertex` ignores a mask top more than 10 % of the crown offset from the estimate (the clamp back) | killed (1 test) |

- Two further mutants that survive (see F-3, F-4 below): M5 (`maskTopInBand` called with `win.yEnd, win.yEnd`, an empty search window, so a mask is never found) and M6 (audit `vertex:` taken from the last frame again instead of the attempt verdict). In the scratch copy, the only failures on the full suite for M5 and M6 are the same five copy artefacts as the unmutated copy (no vendor folder, no `.git`).
- I also re-ran the developer's spread simulation from the description (own script, same scorer logic copied from `computeAttemptResultCore`, 2000 trials per row): median spread and share-green values match the table in `01-developer.md` to within sampling error (for example sigma 1.0: 1.34 / 1.45, 16 % / 1 % at limit 1.0; sigma 2.0: 2.70 / 2.90, 87 % / 93 % at 3.5).

## Paths to GREEN traced (height)

There is one producer of a height result: `computeAttemptResultCore`, `test.key === "height"` (index.html:2383 on). GREEN needs `isRung12 && !vtx.estimated && !vtx.disagrees && spread <= 3.5 && head.rollKnown && roll <= 10 && head.eyesSeen && postureVerified`.

- Estimated head top: `vertexVerdict` returns `estimated` when fewer than 80 % of frames say `segmentation_mask` and carry `vertexY`, `vertexEstimateY` and `cmPerPx`; an empty list, a missing source or a missing number all count as estimated. Verified by M1 and M2. Every frame result (wall mark 1878, wall stadiometer 1962, floor zone 2005) carries `vertexSource` and `vertexEstimateY`. No other code writes `joint_ratio_regression` or `segmentation_mask`.
- Manual entry (`saveManual`, 3737): `canManual` lets height through, `te.m` is not `"manual"` for height, so the stored entry is AMBER with `MANUAL_OVERRIDE`. Not a path to GREEN.
- `confidence.js`, `videoQuality.js`, `limits.js`: only downgrade GREEN; none can raise a band.
- Report card (3134): band `G` only if `r.confidence === "GREEN"` of the stored result; no recomputation, so it follows whatever was stored.
- Old stored results and migration: `migrate.js:337/413` map the old band as it was stored; a stored GREEN that was made from an estimated vertex stays GREEN in the history and the export (the audit line shows `vertex: joint_ratio_regression`). See F-2.
- Scale: `isRung12` still includes `calibMethod "person"`. See F-1.

## Findings

### F-1 MAJOR: a "person" scale can still make a height GREEN; the result is circular

`ios/iphone-pwa/index.html:2417` (`isRung12`), `:1997` (`effCmPerPx`), `:4478-4490` (`saveCalib("person", cm, bodyPx)`).

The brief says green needs "a wall/tape reference", and KHOJ Test 1 names only "Stadiometer (or steel ruler or tape measure placed against a wall)". `person` sets the scale by typing the athlete's own height at a locked pose (`cmPerPx = typed height / bodyPx`), so the measured number reads back the typed number by construction. With a mask-measured vertex such an attempt is GREEN and reported as "measured" (`METHOD_HEIGHT_TAPE`, no reason). That is a green label on a value that did not come from an instrument, which the brief's wording rules out. The developer saw this (owner decision 2) and recommended option (b) but left the behaviour in place as "beyond the brief"; reading the brief literally it is inside it.

Fix expected: remove `"person"` from the green-eligible references (keep it as a scale so the number still shows), and add a reason code, bilingual, `// NEW-HI`, for example `HEIGHT_SCALE_FROM_ATHLETE` ("the scale was set from the athlete's own typed height, so the reading is not an independent measurement"), pushed in `whyAmber` when `sample.calibMethod === "person"`. Add a page test: the same fixture as the green one with `calibMethod: "person"` is AMBER with that reason and not green. Update the K-1.1 matrix evidence line to say this. Alternative: if the owner decides in writing to keep `person` green, record the decision in `01-developer.md` and add a test that pins it, and I will accept that. Silence is what I cannot accept.

### F-2 MINOR: old stored results that were GREEN from an estimated head top stay GREEN; no test or note pins the choice

`src/core/migrate.js:337`, `:413`; report card `index.html:3134`.

The developer disclosed this and chose not to rewrite stored data. I agree that rewriting a stored (and possibly sealed) result silently is wrong. But the brief asks for the old results to be traced, and today there is no test and no line in the matrix saying what happens. Fix expected: add one test that loads a stored height result with `confidence: "GREEN"` and an `AUDIT_HEIGHT` line with `vertex: "joint_ratio_regression"` and pins the intended behaviour (either kept as stored, with a sentence in the matrix K-1.1 evidence, or shown as AMBER at render time with `HEIGHT_VERTEX_ESTIMATED` without changing the stored copy). The owner should say which; I lean to the render-time downgrade because the report card is what an assessor reads.

### F-3 MINOR: the mask search wiring in the page is not exercised by any test (mutant M5 survives)

`index.html:1704-1705` (`vertexSearchWindow` then `maskTopInBand`); `tests/height_vertex_page.test.js` "the vertex is chosen by the pure selectVertex...".

The test pins that `selectVertex(...)` and `vertexSearchWindow(...)` appear in the page, but not that the window is the one passed to `maskTopInBand`. Swapping the arguments (M5) leaves every test green and would silently make every attempt "estimated". The developer states the page-side frame analysis cannot run without a pose model, which is true for `maskTopInBand` itself, but `maskTopInBand` is a plain function (mask array in, row out) and it could be extracted to `heightVertex.js` as a pure function and tested with a synthetic Float32 mask. Fix expected: either move `maskTopInBand` into `src/measure/heightVertex.js` (pure, exported) and test it on a synthetic mask (top found, nothing in window gives null, narrow band, threshold `minHits`), or tighten the source check to the full call `maskTopInBand(mask, W, H, cx, halfBand, win.yStart, win.yEnd)`. The first is better and fits the "measurement functions are pure" rule.

### F-4 MINOR: the audit `vertex:` value is not tested against the attempt verdict (mutant M6 survives)

`index.html:2445` (`vertex: vtx.source`); `tests/height_vertex_page.test.js` uses uniform frames, so the last frame's source and the attempt's source are always equal.

The developer's report says the audit now carries the attempt's verdict and not the last frame's. No test shows that. Fix expected: one page test with 30 frames of which the first 10 are `joint_ratio_regression` and the last 20 `segmentation_mask` (67 %, under 0.8): expect `audit[0].params.vertex === "joint_ratio_regression"` and `HEIGHT_VERTEX_ESTIMATED`. Add the mirror case at exactly 80 %.

### F-5 MINOR: the verdict is taken over all postured frames, not over the frames that produced the number

`index.html:2409-2410` (`vertexVerdict(ok)`, `headVerdict(ok)`) against `:2385-2403` (`bestWindow` / core).

The height is the median of the steadiest 55 % window, but the mask share, the mask-estimate gap, the roll and the eyes are judged on every `ok` frame, including the walk-in and step-out frames the window selector throws away. A clip where the plateau frames are estimated but the walk-in frames are mask-measured can reach 80 % and go GREEN, and the reverse can force AMBER needlessly. Fix expected: keep the frame objects of the chosen window (select by index over the filtered `ok` frames whose `cm` is finite) and pass those frames to `vertexVerdict` and `headVerdict`; add one test with mask frames only outside the plateau. If the developer prefers to leave it, say so as a known limit in 01-developer.md.

### F-6 MINOR: `headVerdict` fails open for a frame without `eyesSeen`

`src/measure/heightVertex.js` `headVerdict`: `frames.filter(f => f && f.eyesSeen !== false)`.

`vertexVerdict` and `rollKnown` treat a missing field as "not verified"; `eyesSeen` treats it as "seen". A frame builder that forgets the field passes the eyes check silently (the comment says "like the posture flag", but the posture flag is an old pattern the brief is trying to remove). The page always sets it, so this is latent. Fix expected: `f.eyesSeen === true`; update any fixture that lacks it (the two builders in `tests/result_reasons_page.test.js` already carry it); add a unit test that a frame without the flag is not counted as seen.

### F-7 MINOR: the motion gate is now fed by an unclamped vertex

`index.html:1722-1731` (`dVy` against `H * 0.012`), fed by `vertexY` from `selectVertex`.

Before, the mask top was clamped to about 1 % of the crown offset of the estimate, so `vertexY` could not jump between the mask and the estimate. Now a frame where the mask top is found next to one where it is not (or two frames where the mask edge differs by hair) can move `vertexY` by the full gap, and a jump over 1.2 % of H pauses recording with "Hold still". This is a wiring consequence of removing the clamp, not a bug I can prove from synthetic data. Fix expected: note it in 01-developer.md under "Known limits" and put it on the list for the team's local clip script (count of `GATE_HOLD_STILL` frames per clip before and after); if the pilot shows pauses, gate on the landmark-based estimate (`vertexEstimateY`) instead of `vertexY`.

### F-8 NIT: spread proposal: say that the table is not reproducible from the repo

`docs/reviews/height/01-developer.md`, "Spread proposal".

The proposal is honest: it says the statistic is repeatability and not accuracy, it assumes independent frame noise and says consecutive frames are correlated, it gives no accuracy figure for the app, it does not change 3.5, and it says the decisive step is the pilot CSV against the tape. I re-derived the table independently and it matches. Two small points. (a) The script "was kept out of the repo", so a reader cannot check it; I would keep it under `tools/` or in the review folder (about 20 lines). (b) "2.0 ... the strictest value that a steady stand with a still phone should still reach" is a claim about real phones that no data supports; the same sentence is better as "the strictest value at which sigma 1 cm still passes about 96 to 100 % of the time, if the noise were independent". The window selection (steadiest 55 % window) also pushes the spread down; the simulation reproduces the page code, so it is included, but the text only mentions the 20 % trim.

### F-9 NIT: matrix rows

`docs/matrix/requirements.json` K-1.1, K-1.8. Status stays "Partly" and the evidence says "Tested on synthetic frames only ... not validated on real athletes", so there is no over-claim of accuracy. Two small points: the old line citations (`index.html:1587`, `:2335`, `:1650`, `:1667`) are stale (the code is now around 1650-1720 and 2383-2450), cheap to fix since the evidence was rewritten; and after F-1 the K-1.1 evidence must state which references can be green. K-1.8's test list names one test only; fine.

## Items checked and found correct

- Reason codes: `HEIGHT_VERTEX_ESTIMATED`, `HEIGHT_VERTEX_DISAGREE {diffCm:1, maxCm:1}`, `HEIGHT_HEAD_ROLL_UNVERIFIED`, `HEIGHT_EYES_NOT_SEEN` are in `reasons.js` en and hi, Hindi marked `// NEW-HI`; the test renders each with its placeholders in both languages and rejects `{`, `undefined`, `NaN`. Params pushed by the page match the placeholders (`diffCm` via `ceilTo(.,1)`, `maxCm`).
- The +-10 % clamp: `minSkullY`/`maxSkullY` and the 1.08/0.88 factors are gone, the source test pins that. The only other place that can drop a mask is `maskTopInBand` returning null (no mask hit in the window), which gives the estimate and AMBER `HEIGHT_VERTEX_ESTIMATED`; it is not silent. A mask top clipped to the window start is not a silent pass either: it sits about one crown offset above the estimate, so `HEIGHT_VERTEX_DISAGREE` fires (about 11 cm for a typical adult, far over 3 cm).
- `heightVertex.js` is pure (numbers in and out; no DOM, clock or global state); it imports nothing. The page uses it in the three frame results through the single `selectVertex` call before the branches, and `vertexEstimateY` and `eyesSeen` are added to all three (page test counts at least 3 of each).
- Hand check, window and estimate: `eyeY 500, crown 60`: window 380 to 500, estimate 440; mask top 400 is 40 px from the estimate, at 0.25 cm/px that is 10 cm, over 3 cm, AMBER. Mask top 436 is 1 cm, GREEN-eligible. Edge: a median gap of exactly 3.0 cm is GREEN (test "exactly VERTEX_DISAGREE_MAX_CM"). 8 of 10 frames at 0.8 is measured; `8/10 === 0.8` holds in floating point; `n*4/5 >= 0.8*n` holds for every multiple of 5 up to 600, so the head share has no rounding trap either.
- Constants: all four named, each with a source comment and a TUNABLES.md row "invented, tune from validation", status `tune from validation`. `HEIGHT_GREEN_SPREAD_CM` untouched at 3.5.
- Test provenance: describes quote the clauses ("touches the vertex of the head", "the vertex of the head", "tape measure placed against a wall"). The handbook gives no numbers, so the thresholds in the tests come from the named constants, not from the code's behaviour; the rule "estimate never green" comes from the brief, not the handbook, and the file header says so. The existing green test and the no-reference test were already passing before the change, as the developer reports.
- AMBER-with-reason coverage (the developer's table is right for this job). Gaps outside it, listed so nothing is silent: heel, buttock and upper-back contact, feet together, arms at sides, heels not raised, bare feet (K-1.3 to K-1.6) are not checked at all and cannot cause AMBER; a GREEN height therefore says nothing about them. The floor-zone mode estimates the leg length from the torso when the legs are out of view, but the mode itself requires hips and ankles at 0.40, so the fallback only applies to the wall-mark mode, where `HEIGHT_POSTURE_UNVERIFIED` fires. `calibMethod` is read from the last frame only (`sample`), as before.
- `sw.js`: `heightVertex.js` added to MODULES, CACHE raised to v17; `tests/build_files.test.js` requires the entry. The merge note about shared edits is right.
- Standards: no empty catch, no debug output, no network, no secrets; the changed test helper and fixtures change no assertion, and the fixture value `"mask"` that the page never wrote is corrected to `segmentation_mask`.

## Required before round 2

F-1 (fix or a written owner decision with a pinning test). F-2 to F-7 as stated, or a one-line reason in `01-developer.md` for each one declined. F-8 and F-9 are optional.

CHANGES REQUIRED
