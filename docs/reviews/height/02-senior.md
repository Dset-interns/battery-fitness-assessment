# Job `height` (Step 2, J-B): senior review, round 1 of 2, 7 Dec 2026

Reviewed: `git diff 8979507..HEAD` on `job/height` (6ededb8, 90725bd), against STEP2_BRIEF "J-B height" and "Common rules", KHOJ Test 1 text, and `01-developer.md`. No video or photo of a person was opened or read; nothing in the diff does that.

## Verdict: CHANGES REQUIRED (one MAJOR, four MINOR, two NIT; no BLOCKER)

## What I ran

- `npm run verify` on the branch: green (944 vitest tests, lint, types, hygiene, matrix check, 106 backend tests).
- Four mutants in a scratch copy (`.../scratchpad/m`), each run against the two new test files plus `tests/pages/result_reasons_page.test.js`:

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

`index.html:1704-1705` (`vertexSearchWindow` then `maskTopInBand`); `tests/height/height_vertex_page.test.js` "the vertex is chosen by the pure selectVertex...".

The test pins that `selectVertex(...)` and `vertexSearchWindow(...)` appear in the page, but not that the window is the one passed to `maskTopInBand`. Swapping the arguments (M5) leaves every test green and would silently make every attempt "estimated". The developer states the page-side frame analysis cannot run without a pose model, which is true for `maskTopInBand` itself, but `maskTopInBand` is a plain function (mask array in, row out) and it could be extracted to `heightVertex.js` as a pure function and tested with a synthetic Float32 mask. Fix expected: either move `maskTopInBand` into `src/measure/heightVertex.js` (pure, exported) and test it on a synthetic mask (top found, nothing in window gives null, narrow band, threshold `minHits`), or tighten the source check to the full call `maskTopInBand(mask, W, H, cx, halfBand, win.yStart, win.yEnd)`. The first is better and fits the "measurement functions are pure" rule.

### F-4 MINOR: the audit `vertex:` value is not tested against the attempt verdict (mutant M6 survives)

`index.html:2445` (`vertex: vtx.source`); `tests/height/height_vertex_page.test.js` uses uniform frames, so the last frame's source and the attempt's source are always equal.

The developer's report says the audit now carries the attempt's verdict and not the last frame's. No test shows that. Fix expected: one page test with 30 frames of which the first 10 are `joint_ratio_regression` and the last 20 `segmentation_mask` (67 %, under 0.8): expect `audit[0].params.vertex === "joint_ratio_regression"` and `HEIGHT_VERTEX_ESTIMATED`. Add the mirror case at exactly 80 %.

### F-5 MINOR: the verdict is taken over all postured frames, not over the frames that produced the number

`index.html:2409-2410` (`vertexVerdict(ok)`, `headVerdict(ok)`) against `:2385-2403` (`bestWindow` / core).

The height is the median of the steadiest 55 % window, but the mask share, the mask-estimate gap, the roll and the eyes are judged on every `ok` frame, including the walk-in and step-out frames the window selector throws away. A clip where the plateau frames are estimated but the walk-in frames are mask-measured can reach 80 % and go GREEN, and the reverse can force AMBER needlessly. Fix expected: keep the frame objects of the chosen window (select by index over the filtered `ok` frames whose `cm` is finite) and pass those frames to `vertexVerdict` and `headVerdict`; add one test with mask frames only outside the plateau. If the developer prefers to leave it, say so as a known limit in 01-developer.md.

### F-6 MINOR: `headVerdict` fails open for a frame without `eyesSeen`

`src/measure/heightVertex.js` `headVerdict`: `frames.filter(f => f && f.eyesSeen !== false)`.

`vertexVerdict` and `rollKnown` treat a missing field as "not verified"; `eyesSeen` treats it as "seen". A frame builder that forgets the field passes the eyes check silently (the comment says "like the posture flag", but the posture flag is an old pattern the brief is trying to remove). The page always sets it, so this is latent. Fix expected: `f.eyesSeen === true`; update any fixture that lacks it (the two builders in `tests/pages/result_reasons_page.test.js` already carry it); add a unit test that a frame without the flag is not counted as seen.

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
- `sw.js`: `heightVertex.js` added to MODULES, CACHE raised to v17; `tests/project/build_files.test.js` requires the entry. The merge note about shared edits is right.
- Standards: no empty catch, no debug output, no network, no secrets; the changed test helper and fixtures change no assertion, and the fixture value `"mask"` that the page never wrote is corrected to `segmentation_mask`.

## Required before round 2

F-1 (fix or a written owner decision with a pinning test). F-2 to F-7 as stated, or a one-line reason in `01-developer.md` for each one declined. F-8 and F-9 are optional.

CHANGES REQUIRED


---

# Round 2 (final), 7 Dec 2026

Reviewed: `git diff 31bdd1b..73612ae` on `job/height` (one commit, 73612ae), against the round-1 findings F-1 to F-9 and the round-2 section of `01-developer.md`. No video or photo of a person was opened or read; nothing in the diff does that (the new script is synthetic Gaussian numbers only).

## Verdict: APPROVED (no BLOCKER, no MAJOR; two MINOR and three NIT, none blocking)

## What I ran

- `npm run verify` on the branch: green (60 files, 972 vitest tests, lint, types, hygiene, matrix check, 106 backend tests).
- `node tools/validation/height_spread_sim.mjs`: output is identical to the table in `01-developer.md` (for example sigma 1 cm: 1.34 / 1.45, 96 / 100 % at 2.0; sigma 2 cm: 2.71 / 2.88, 86 / 94 % at 3.5). The script copies the page's window and trim logic line for line (15th to 85th for the window, 20th to 80th for the core, 55 %, minimum 6). It reads no file but itself.
- Mutants, in a scratch copy under the session scratchpad (`.../scratchpad/r2`), run against `height_vertex_page`, `heightVertex` and `result_reasons_page` (118 tests; the copy is green unmutated):

| Mutant | Result |
|---|---|
| M5 (round-1 survivor): `maskTopInBand(..., win.yEnd, win.yEnd)` | killed, by the source check of the full call (the only test that can see this line; the pose model cannot run in unit tests) |
| M6 (round-1 survivor): audit `vertex:` from the last frame | killed (2 tests) |
| M7 new: `vertexVerdict(ok)` instead of the window frames | killed (4 tests) |
| M8 new: `headVerdict(ok)` instead of the window frames | **survives** (see R2-2) |
| M9 new: `person` back in `isRung12` | killed (3 tests) |
| M10 new: `eyesSeen !== false` again | killed (1 test) |
| M11 new: `storedHeightView` returns its input | killed (3 tests) |
| M12 new: window frames sliced one index off the readings | killed (2 tests) |
| M13 new: stored vertex "anything but the estimate name" counts as measured | killed (1 test) |

## Round-1 findings: verified as claimed

**F-1 (person scale never green): fixed.** `isRung12` is now exactly `tape | wall | sticky150 | a4marker` (index.html:2405); `person` sets `isAthleteScale`, which pushes `HEIGHT_SCALE_FROM_ATHLETE` and keeps the number, and the method line stays `METHOD_HEIGHT_TAPE`. I traced every producer of `calibMethod` on the height path: `"distance"` (getCalib fallback, line 873), `"tape"` (4302), `"person"` (4482), `"wall"` (4396, 1952), `"sticky150"` (3872, 4358, 1868), `"a4marker"` (1868). GREEN is reachable only through the four; no other code reads `isRung12` for height, and `confidence.js`, `videoQuality.js` and `limits.js` only downgrade. The page scale (`cmPerPxOptics`, line 1978, method `"distance"`) is not in the list, so it gets `HEIGHT_NO_REFERENCE` and AMBER; the test "the references that can be green ... nothing else" runs `person`, `distance` and `undefined` through the real scorer and expects AMBER. The Hindi string is marked `// NEW-HI`; the render test covers both languages. One caveat, not a defect: `tape` is set by tapping two points on a typed length (4302), a genuine independent reference, so I left it alone.

**F-2 (stored green shown amber): fixed at render time, not on every path.** `storedHeightView` is pure, fails closed (no audit line, unknown name, or the estimate name all give AMBER plus `HEIGHT_VERTEX_ESTIMATED`; only an exact `segmentation_mask` stays), only touches a valid GREEN, returns the same object otherwise and builds a copy otherwise (`{...r}` plus `withReasons`, which concatenates and does not mutate; the unit test checks the record JSON is unchanged). It is called once, in `adaptResult` (3118), and every screen and the printed report card read the band from `adaptResult` through `ATH[].r[...]` (`bandOf`, the report table at 5556, the session progress, the retest list). Those show AMBER for an old green with an estimated vertex, and the reason is in the list. Paths that still show GREEN for such a record (they read the stored attempts, not `adaptResult`):

1. The pilot CSV (`pilotCsv.js:107`, `confidence: at.confidence`) shows GREEN.
2. The sync batch (`buildSyncBatch`, line 3204, `h.confidence`) sends GREEN to the server.
3. An old green made with a typed-height ("person") scale cannot be told from a tape one, so it is not downgraded at all.

The developer disclosed 1 and 3 (K-1.1 evidence says the CSV and sync are unchanged; 3 is stated). Neither is a path that an assessor sees on the phone. See R2-1.

**F-3 (maskTopInBand pure, call pinned): fixed.** `maskTopInBand` is in `heightVertex.js`, body identical to the page copy it replaced (I diffed it), JSDoc typed, no DOM or clock. The page has no copy (test greps `function maskTopInBand`), imports it, and the full call `maskTopInBand(mask, W, H, cx, halfBand, win.yStart, win.yEnd)` is pinned by a regex (M5 killed). Hand check of the synthetic mask: picture 100 x 200, mask 50 x 100 so scale 0.5; band cx 50 +- 10 gives columns floor(20) = 20 to ceil(30) = 30 clamped to mask columns 20..30 (the blob is 20..29, 10 of 11 columns); `minHits = max(2, round(11 x 0.04)) = 2`; first row at or above the blob is mask row 30, which is picture row 30 / 0.5 = 60. The test expects 60. Correct. The "lone speck" and "exactly two hits" tests sit on the `minHits` boundary and the "at the threshold" test pins `> thr` (strict).

**F-4 (audit and band follow the attempt verdict): fixed.** Three tests with the plateau first and a noisy tail, so the steadiest window is known: 13 of 17 (76 %) estimated with measured tail, exactly 16 of 20 (80 %) green with estimated tail, 15 of 20 estimated. Hand check: `16 >= 0.8 x 20 = 16` true; `13 >= 0.8 x 17 = 13.6` false; `15 >= 16` false. M6 killed. The tail noise of +-3 cm at alternate frames cannot beat the flat 170 plateau as a window (spread 0 against 6), so the window is the one the test says.

**F-5 (verdict on the window frames): wired correctly; one test is too weak.** `withCm = ok.filter(finite cm)`; `vals = withCm.map(cm)`; the window loop slices `vals` and `withCm` with the same `i` and `winLen`; the first strictly smaller spread wins for both, so the frames passed to `vertexVerdict` and `headVerdict` are exactly the frames of the readings the median is taken from (M12 killed, so a one-off slice would be seen). When `vals.length <= winLen`, `windowFrames = withCm` (all of them), consistent with `bestWindow = vals`. The median and spread are then taken from the 20 % to 80 % core of the window, but the verdict is on the whole window (the trimmed frames are the value outliers; they are kept in the verdict). That is the closest honest definition; see R2-4. `roll` for the band is now the window's. `postureVerified` and `medCmPerPx`, `medDistM` still use all `ok` frames; that is fine for the posture flag (an attempt-level fact) and for the audit numbers.

**F-6 (headVerdict fails closed): fixed.** `eyesSeen === true`; M10 killed. `rollKnown` already needed a finite number. Frames of `null` or `undefined` are not counted.

**F-7:** recorded as a known limit with a concrete follow-up for the local clip script (count `GATE_HOLD_STILL` per clip, old build against new; gate on `vertexEstimateY` if pauses appear). Accepted.

**F-8:** the script is in the repo, synthetic only, fixed seed, and the table reproduces. The wording is now conditional ("if the noise were independent", "no data says what real phones achieve") and mentions the window selection. No accuracy number is claimed. Accepted.

**F-9:** line citations re-pointed (1611 `evalHeight`, 2364 the scorer, 3113 `adaptResult`, 1690 head cut-off are correct; 1665 is the joint-ratio block that now leads into the vertex choice, acceptable); K-1.1 names the references that can be green and the stored-result behaviour. Status stays "Partly". No over-claim.

Also checked: `reasons.js` has the fifth string with `{...}` free text; `heightVertex.js` now imports `core/reasons.js` (pure, already in `sw.js` MODULES, as is `heightVertex.js`); no empty catch, no debug output, no network, no secrets, no change to `HEIGHT_GREEN_SPREAD_CM`.

## Findings

### R2-1 MINOR: the pilot CSV and the sync batch still say GREEN for an old estimated-vertex height

`ios/iphone-pwa/src/export/pilotCsv.js:107`; `ios/iphone-pwa/index.html:3204` (`buildSyncBatch`).

The phone shows AMBER and the CSV and the server record say GREEN for the same attempt. This only concerns results stored before this change (new attempts are stored correctly), so it is bounded to pilot and test devices, and it is disclosed in the matrix. But the pilot CSV is the file the team compares against the tape, and a mixed set of old greens would be read as measured. Fix expected (either): (a) apply the same pure view per attempt where the CSV and the sync batch read `confidence` (`storedHeightView(h)` for `test_key === "height"`; each history entry carries its own audit), with one test each; or (b) leave the code and add one line to `docs/PILOT.md` and to the K-1.1 evidence: "export the CSV only from results made on this build; older height greens in the CSV and the server are not re-rated". The owner chooses; I lean to (a) because it is two calls. Not blocking.

### R2-2 MINOR: the "head checks on the window frames" test cannot fail (mutant M8 survives)

`tests/height/height_vertex_page.test.js`, test "ears and eyes seen only outside the plateau do not count".

With the fixture (`headRoll: i < 55 ? null : 2`, `eyesSeen: i >= 55`) the share of seen frames over all 100 is 45 %, below `HEAD_LANDMARK_MIN_SHARE` (0.8), so the verdict is "unverified" whether the frames passed are the window or all frames. Swapping `headVerdict(windowFrames)` for `headVerdict(ok)` leaves every test green. The wiring is correct today (I confirmed that a stronger fixture passes on the real code and fails on the mutant), so this is a test-strength problem. Fix expected: use `headRoll: i >= 12 ? 2 : null` and `eyesSeen: i >= 12` (88 of 100 seen over all frames, 43 of 55 = 78 % in the plateau, so only a window-based verdict says unverified), expecting `["HEIGHT_HEAD_ROLL_UNVERIFIED"]` and `["HEIGHT_EYES_NOT_SEEN"]`; add the mirror (seen in the plateau, not outside: GREEN). Not blocking since the code is right.

### R2-3 NIT: the page wiring of `maskTopInBand` is proved by a source regex only

Unavoidable without a pose model, and the regex pins the whole argument list, so M5 is killed. Keep the item on the list for the team's local clip script (count of frames where the mask was found against not found, per clip). No change needed.

### R2-4 NIT: say that the verdict is over the whole steadiest window, not the 20 % to 80 % core

`index.html:2392-2394` comment and the K-1.1 evidence say "the frames that gave the number"; strictly the number is the median of the trimmed core of those frames. One clause in the comment ("the steadiest window; the median of its middle 60 % is the number") removes the ambiguity.

### R2-5 NIT: the simulation script's main guard fails silently on a path with a space

`tools/validation/height_spread_sim.mjs`: `import.meta.url === \`file://${process.argv[1]}\`` is false when the path contains a space or other characters that the URL encodes, so the script prints nothing. Use `import.meta.url === pathToFileURL(process.argv[1]).href` (import `pathToFileURL` from `node:url`). Works today for the repo path.

## Items for the owner (not code defects)

- Still open as the developer states: spread 3.5 or 2.0; the mask-versus-estimate choice (mask kept, AMBER); head roll and eyes costing a green; the Hindi wording of the five new `// NEW-HI` strings.
- R2-1 choice (a) or (b).

## Required before merge

Nothing blocking. R2-1 and R2-2 should be done or answered in one line in `01-developer.md`; the NITs are optional.

APPROVED

## Addendum 8 Dec: commits 16216c3 and 0e5f468

Scope: `git show 16216c3 0e5f468`; the changed functions, their tests, the TUNABLES Height rows. Verify was run by the orchestrator (green, 1477 tests on head); not re-run here. No footage opened.

Checks
1. 2.0 cm is the only behaviour change for new results. In `bands.js` only `HEIGHT_GREEN_SPREAD_CM` 3.5 -> 2.0 moved; `HEIGHT_VALID_SPREAD_CM` (5.0), `HEIGHT_GREEN_ROLL_DEG` and the others are untouched (diff of src/measure and src/core shows no other number changed). The scorer (`index.html:2449`, `:2462`) reads `HEIGHT_GREEN_SPREAD_CM` for both band and reason, so band and reason cannot disagree. Rejection stays `spread <= HEIGHT_VALID_SPREAD_CM`.
2. Legacy 3.5 (`HEIGHT_GREEN_SPREAD_CM_LEGACY`) is referenced only by `src/core/migrate.js:17,119` (and its test). grep over src, index.html and tools finds no other use; it cannot reach a new result. It only decides whether a *text* record from an old build gets a `HEIGHT_SPREAD` reason; it does not set a band.
3. No silent re-rating. `migrate.js` does not change `confidence`; an old GREEN with spread 2.8 stays GREEN and an old AMBER at 2.1 cm gets no spread reason it never had (asserted at `core_migrate.test.js:273-280`, `codes(r)` is the posture reason only). Mutant (scratch copy, migrate compared with 2.0 instead of the legacy constant): killed by that test (1 failed, 40 passed). The only re-banding of old records is `storedHeightView` (16216c3), which concerns an estimated head top, not the spread, and is the previously approved rule.
4. Tests: `result_reasons_page.test.js:72-75` asserts 2.0, 5.0, and spread 2.4 -> `HEIGHT_SPREAD`; the edge test asserts exactly 2.0 green, 2.0+0.005 amber, 2.001 amber with text "2.01 cm, over the 2.0 cm", exactly 5.0 valid amber and just over 5.0 rejected (existing assertions, now driven by the constants). `core_round_past` uses the constants. `core_migrate` asserts legacy = 3.5 and that old 4.1 / 7.5 records carry the legacy / 5.0 limit.
5. 16216c3: pilot CSV and sync batch export an old GREEN height with a non-mask head top as AMBER (`storedHeightView`, stored copy untouched); the new `pilot_csv` tests cover estimated, unknown, missing and mask vertex, history, and a non-height test untouched. Comment fix and the script main guard are harmless; no threshold in it.

Findings
- MINOR: `docs/TUNABLES.md:110` carries "tune from validation" (and the Validation requirement paragraph at :135), but no test checks that wording for the Height row (only Test 9 rows have such a test, `tests/measure/situpRules.test.js:53`). Fix, optional: add a one-line test that the `HEIGHT_GREEN_SPREAD_CM` row matches `/tune from validation/`. Not blocking; the doc is correct.
- NIT: `migrate.js:119` has a trailing comment after the line that makes it longer than its neighbours; wrap it. No action required.
- No BLOCKER or MAJOR.

APPROVED
