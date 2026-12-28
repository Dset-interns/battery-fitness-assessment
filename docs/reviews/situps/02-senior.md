# Senior review 02: job `situps` (round 1 of at most 2)

Reviewer: senior developer. Branch `job/situps`, worktree `/Users/harshitharp/bfa-situps`, commits `9f5780b`, `3fd870e`, `f488a75`, `04fb192` on `dev-hemanth` `8979507` (`git diff 8979507..HEAD`, 38 files). Sources used: `.cache/handbook/khoj_tests.txt` (Test 9), `.cache/handbook/rulings.tsv`, `STEP2_BRIEF.md` (J-E and the 8 Dec section J-E2, which overrides), `01-developer.md`, and (read only) `job/attempts` in `/Users/harshitharp/bfa-attempts`. No video or photo was opened; everything below is synthetic or numbers.

## Verdict: CHANGES REQUIRED (2 MAJOR, 8 MINOR, 5 NIT; no BLOCKER)

## What I ran

| Check | Result |
|---|---|
| `npm run verify` | green: 63 test files, 1011 tests; lint, tsc, hygiene, matrix:check (622 rows), backend 106 |
| `E2E_PORT=47441 npx playwright test -c e2e/playwright.config.mjs e2e/tests/pose-situps.spec.mjs` | 3 of 3 passed (no pkill) |
| Hygiene against a scratch clone, shipped code altered | marker `SITUP_TRACE_V1` in `src/measure/situps.js`: FAIL (correct). `debug/` literal in `src/core/format.js`: FAIL. A static `import` of the trace from `src`: FAIL. A second `import("./debug/other.js")` in `index.html`: FAIL. `debug/situpTrace.js` listed in `sw.js`: FAIL. `"debug/**"` added to the `copyWebApp` include list: FAIL. **`include("**")` in `copyWebApp`: passes (finding 5).** |
| Gradle, offline, in a clean `git archive` copy under the session scratchpad, with a throwaway keystore: `:webapp:assembleDebug :webapp:assembleRelease` | built. Debug APK has `assets/www/debug/situpTrace.js`. Release APK has no `debug/` entry and no `SITUP_TRACE_V1` in any asset; `node tools/release/hygiene.mjs --apk <release APK>` passes, and the same command on the debug APK fails with the two expected messages. So `copyWebApp` (explicit include list, no `debug`) and `copyDebugWebApp` (debug source set only) work as claimed. `:webapp:lintDebug` fails on a manifest rule (`CoarseFineLocation`) that this diff did not touch; no task-dependency error from the new task. |
| Mutants, in a scratch clone (rules, trace, page tests re-run each time) | see "Mutants" |
| `situp_replay.mjs` on a synthetic trace made with the app's own `traceRow` and `traceCsv` (with the BOM the app writes) | works: 22 reps, GREEN; `--set FLAT_TORSO_MAX_DEG=24` works; `--set PUSHOFF_DROP_RATIO=0.4` exits 1 "unknown sit-up threshold" (correct in the tool, wrong in `docs/VALIDATION.md`, finding 6) |
| The plan's replay loop and `node -e` table, run as written | works, but see finding 7 |

## The check list from the brief

- **Tests from the handbook, not the code.** Yes: `situpRules.test.js` names quote the clause ("Keep the fingers clasped behind the neck", rule 2b text, rule 2c text, "heels not more than 30cms (12 inches) from the buttocks"). Boundaries are tested on both sides for 2a (0.45 / 0.46), the 2c and 2b tolerance (0.24 / 0.26), the 30 cm edge, the 30% share (20% / 40%). Gaps: finding 3.
- **2a.** `judgeRep` takes the 80th percentile (`pct(we, 0.8)`, nearest rank) of wrist-to-ear over torso length against 0.45; the nose minimum is gone from `situps.js` (a test shows a wrist on the nose but far from the ear is a foul). Correct.
- **Hidden elbow is null, no shoulder substitution.** `evalSitUps` gives `elbowY: null`, `elbowFwd: null`, `elbowKnee: null`; the counter turns a missing elbow or floor into `elbowH = null`, never 0. I grepped `elbowY`, `elbowH`, `shY` across `index.html` and `src`: the only other `shY` uses are the old broad-jump and height code and an overlay label. No fallback to the shoulder anywhere in the sit-up path. Correct.
- **Under 30% wrist frames is AMBER with a reason.** `covered()` uses `>= MIN_LANDMARK_SHARE`; 20% gives `SITUP_2A_UNVERIFIED` with the rep still counted, 40% is green. Mutant M5 (share lowered by 0.2) is killed.
- **2c floor from the heel, then the ankle.** `floorY = heelPt ? heelPt.y : an.y`; `elbowH = (floorY - elbowY) / medTorsoPx`; lowest reading in the last 400 ms against 0.25. Hand check: floor 600, torso 300 px, elbow at 525 gives 0.25 (counts), 522 gives 0.26 (foul): matches the tests. Correct.
- **2b push-off per the owner.** The rule is as the owner worded it: the rep's own flat angle is the median of its smoothed flat frames (reset at each rep end), a frame counts when `torso - baseline >= PUSHOFF_TORSO_RISE_DEG` (15) and `elbowH <= 0.25`, three in a row before the top, an unseen elbow neither adds nor ends the run, lying flat clears it. `PUSHOFF_DROP_RATIO` (0.35) is only defined and exported (grep: nothing but its definition, its comment, tests and `docs/TUNABLES.md`), is not in `SITUP_THRESHOLDS`, and the TUNABLES row says "meaning to be confirmed". Correct. The 15 degrees is justified in the constant's comment by a sine calculation I re-did (sin 23 minus sin 8 is 0.25); it is the developer's own value, "tune from validation". Weak spots in the tests: finding 3.
- **"Elbows not forward" under 2b.** `2b-forward` stays a 2b foul (`ruleOf` gives "2b"); its own test passes. The 0.10 is the developer's own value (TUNABLES says so).
- **INCOMPLETE_REP is not a rule foul.** `fouls` is empty, `valid` false, `incomplete` true, audit `REP_INCOMPLETE`, the live bar counts `fouls.length` only, the live flash and trace say "incomplete" (`rep_incomplete`), the report lists it. Correct, with the retake issue in finding 1.
- **Heel gap to the buttocks from the mask.** Method discussed below. AMBER-only (it is a `reason`, never a `fouls` entry), never changes `valid`; no outline, hip outside the outline, fewer than 3 rows, or fewer than 3 readings gives `SITUP_HEEL_GAP_UNVERIFIED` why `SITUP_WHY_NO_BUTTOCK`. The hip is never used. Text defect: finding 2.
- **`measuredHeight.js`.** Producers of a Height result: only `index.html:2415-2417` makes `METHOD_HEIGHT_A4/WALL/TAPE/DISTANCE` (camera), `index.html:3726` makes `METHOD_MANUAL_ENTRY/OVERRIDE` (typed), `migrate.js:65` maps old records to `METHOD_HEIGHT_*`. The session test compares `video.decl.at` (set to `Date.now()` when the recording starts, `index.html:5297`, and stored on the result at `:5269`) with `state.session.startedAt` (set at `startsession`, `:5742`). A typed value, another session's value, a result with no recording time (including every migrated record) and the age table all give null, so `SITUP_WHY_NO_SCALE`. `valid === false`, a non-number value, and values outside 90 to 220 cm are refused. M3 (session test removed) is killed. Small points: finding 9.
- **Rep counting.** The boundaries, the 45 s window (`>` with `TIME_EPS_MS`), the early `time_up`, and "a foul adds no extra rep" are unchanged and still pinned by the existing and property tests; a fouled or incomplete rep is one entry in `reps`, `valid` false.
- **Migration.** `migrate.js` keeps 28 / 104 / 46 as `LEGACY_*` for old schema-1 sit-up rejections; `core_migrate.test.js` pins the literals. Old stored results are not re-scored. Correct.
- **AMBER-with-reason list.** The 9-row list in `01-developer.md` matches the code (`heelCheck`, the four `SITUP_*_UNVERIFIED`, `SITUP_FRAMES_MISSING`, `SITUP_INCOMPLETE_UNVERIFIED`). I looked for gaps: (a) a heel that is seen but whose `legPx` is missing gives no scale, reported as `SITUP_WHY_NO_SCALE` although a height exists (cannot happen in practice, `legPx` is set on every usable frame); (b) the posture gate failing for a long time before the first rise: the flat-frame list is then short, but it still needs 30% heel sight, fine; (c) a rep with no elbow frames at all in its moving part is covered; (d) the far elbow, held feet and clasped fingers are not capped, by the owner's decision (KI-010). I found no other silent pass.
- **Debug trace, numbers only.** Columns: `t_ms, post_ok, torso_deg, hip_deg, knee_deg, elbow_knee, wrist_ear, elbow_y, floor_y, torso_px, elbow_fwd, heel_buttock_px, leg_px, wrist_seen, elbow_seen, heel_seen, buttock_seen, phase, event`. Every cell is a number, empty, 0/1, or a fixed word; pixel y values and pixel lengths do not identify a person; no name, id or coordinates of landmarks. The header line carries `ref_height_cm`, the athlete's height (finding 8). File name has a time stamp only.
- **Release hygiene.** Proven above for the repository, a scratch clone and a real release APK; one hole in finding 5.
- **`situp_replay.mjs`.** Reads only a `.csv` (extension check before reading; a renamed video would fail the marker check), refuses unknown or non-numeric thresholds, exit 1 with a message; it runs the same counter. Correct.
- **Known_Issues and MODEL_CARDS.** KI-010 and the MODEL_CARDS paragraph state clasped fingers, held feet, feet in contact, far elbow are not visible side-on. Present and accurate.
- **`e2e/helpers/fakePose.mjs`.** The elbow rests at `floorY - 12` when flat and lifts from the floor as the curl starts (`ke = min(1, 2k)`); this is what makes a clean synthetic set pass 2b and 2c under the new rules. Test-side only, never served by the app. Fine. The fake has no mask, so the e2e proves the "no outline" amber path, not the mask path; the mask path is covered only by unit tests (`bodyOutline.test.js`, `evalSitUps` with a rectangle mask).
- **Reasons en/hi render with params.** Rendered every new reason in both languages with real params: all resolve, no placeholder left. Defects: findings 2 and 10.
- **Matrix.** `matrix:check` passes (622 rows); the rows touched (K-9.2, 9.3, 9.4, 9.5, 9.7, 9.8, 9.13 to 9.16, R-C32) say what the code does now.

## Heel-to-buttocks method (is it sound?)

Sound enough for an amber-only indicator, with the limits the developer already lists. Walked through: curled up (`torsoDeg >= 46`), the outline is read at the hip row plus and minus 0.15 torso length, walking from the hip column away from the feet while the pixels are body (so a partner or any detached blob is not taken), median of the rows' ends, at least 3 rows; the distance to the heel x is collected in the frames of the first 3 reps (`GAP_REPS`), needs 3 readings, median, times the scale. Worked example: height 170 cm, `legPx` 400: cm per px = 0.475 x 170 / 400 = 0.2019; a gap of 150 px reads 30.3 cm and is flagged; at a tape scale of 0.2, 150 px is exactly 30.0 and is not (the test pins it, and the `toFixed(1)` before the compare is right). Checks I made: the "away from the feet" sign (`toFeet > 0 ? -1 : 1`) is right in both orientations (tested mirrored); a mask smaller than the frame is scaled (`sx = mask.w / W`); the page gives the sit-up gate the athlete's own mask after the partner reorder (`masks.unshift(masks.splice(ai, 1)[0])`, guarded by `masks.length > ai`). Limits (finding 11, not blocking): the rear-most outline edge is the far side of the glutes, so it reads longer than a heel-to-nearest-buttock measure, which biases toward amber (safe direction, and the plan's tape comparison will show the size); the reading is in the frame plane; three readings are enough (low).

## Tests: mutants (scratch clone, rules + counter + trace + page tests)

| Mutant | Result |
|---|---|
| M1 `PUSHOFF_TORSO_RISE_DEG` 15 to 24 | killed (3 tests) |
| M2 push-off rise compare `>=` to `> + 6` | killed (2) |
| M3 remove "recorded before the session started" in `measuredHeightCm` | killed (2) |
| M5 `MIN_LANDMARK_SHARE` slack of 0.2 | killed (2) |
| M7 heel limit `>` to `>=` | killed (1) |
| M10 aborted rise no longer clears the run | killed (1) |
| M12 `valid` ignores `incomplete` | killed (3) |
| M14 `MIN_BUTTOCK_SAMPLES` to 1 | killed (1) |
| **M4 `PUSHOFF_MIN_FRAMES` 3 to 1** | **survives** (finding 3) |
| **M8 flat baseline no longer reset at the rep end** | **survives** (finding 3) |
| M11 window `>` to `>=` | survives, equivalent (the difference is the 1e-6 ms epsilon) |
| M13 `GAP_REPS` 3 to 1 | survives (finding 3) |

## Findings

### MAJOR

**1. `SITUP_ALL_INCOMPLETE` as a "free retake" conflicts with the owner's attempts rule and with `job/attempts`.**
Files: `ios/iphone-pwa/src/core/reasons.js` (the `def("SITUP_ALL_INCOMPLETE", "reject", ...)` line, no `{ foul: true }`), `ios/iphone-pwa/src/measure/situpCounter.js:398-399`, `tests/measure/situpRules.test.js:190` (`rejectKind` expected `"nothing"`), `docs/reviews/situps/01-developer.md` round 2 item 2 ("a free retake, not a foul").
Problem: the owner's rule of 8 Dec is that only technical rejections (phone moved, athlete not in frame, too dark, lines not set, recording interrupted, model failure) are free; an athlete's failure uses an attempt, and Test 9 allows one trial. A set where every rep stopped short of the knees is the athlete's performance, not a technical failure. Before this job the same set was `SITUP_ALL_FOULED` (a `foul` code, uses the attempt); now it is free, so an athlete can repeat a set of half-reps without limit. `job/attempts` (`src/protocol/rejections.js`) classifies by reason code, lists `SITUP_ALL_FOULED` and `SITUP_NEVER_FLAT` as `athlete_foul`, does not know `SITUP_ALL_INCOMPLETE`, and treats an unknown rejecting code as using an attempt (and its table test fails until the code is added). So after the merge the page will use an attempt for it while this branch's tests, docs and `rejectKind` say it is free: the two jobs disagree.
Fix expected: make `SITUP_ALL_INCOMPLETE` use an attempt. Mark the catalogue entry `{ foul: true }` (so `rejectKind` is `"foul"`; the text keeps saying "not a rule foul", `REP_INCOMPLETE` stays out of `fouls`), change the test at `situpRules.test.js:190` to expect `"foul"`, and correct item 2 of `01-developer.md` and the matrix text. In the same message to the merger: after merging with `job/attempts`, add `SITUP_ALL_INCOMPLETE: "athlete_foul"` to `src/protocol/rejections.js` (with the comment "Test 9: the athlete did not complete the sit-up"). If the owner really wants a free retake, that is a new owner decision to be written down in `01-developer.md` "Owner decisions needed", not an assumption.

**2. `SITUP_HEEL_GAP` says "from the hip" and shows the gap rounded to whole centimetres.**
File: `ios/iphone-pwa/src/core/reasons.js`, `def("SITUP_HEEL_GAP", ...)`. English: "Heels {gapCm:0} cm from the hip at the start (over {limit} cm)"; Hindi: "एड़ियाँ कूल्हे से {gapCm:0} cm दूर".
Problem: round 2 measures to the buttocks (owner decision: "heel to the BUTTOCKS, not the hip joint"); the stored reason, the report and the CSV now state the wrong body part, in both languages. And `{gapCm:0}` makes a gap of 30.4 cm print as "Heels 30 cm from the hip (over 30 cm)" (I rendered it). The test only checks `toContain("34")`.
Fix expected: "Heels {gapCm:1} cm from the buttocks at the start (over {limit} cm), flagged; the sit-ups still counted" and the Hindi with "नितंब से" (as `SITUP_HEEL_GAP_UNVERIFIED` already uses), `// NEW-HI` kept. Add a test that renders 30.4 in en and hi and expects "30.4" and the buttocks word and not "hip" / "कूल्हे".

### MINOR

**3. Test gaps in the 2b push-off and the gap window (mutants M4, M8, M13 survive).**
`tests/measure/situpRules.test.js` (2b block) and the heel block.
(a) Nothing proves `PUSHOFF_MIN_FRAMES`: a planted elbow for 1 or 2 frames while risen must not be a foul, 3 must. (b) Nothing proves the baseline is the rep's own: add a set where rep 1 lies flat at 4 degrees and rep 2 at 18 degrees with the same planted elbow at 18 + 14 and at 18 + 16 degrees, and expect the foul only at the second. (c) The test "only the first rep's frames give the distance" edits from 10 s, which is after the third rep; the rule is the first 3 reps. Add readings of 400 px in rep 4 and expect green, readings of 400 px in rep 3 and expect the median to be affected as designed. (d) `pushRun` is not reset when the rise falls back under 15 degrees, so two planted frames, a dip, and one more planted frame make a foul although they were not in a row. Either reset it in the `else` of `rise >= ...` or state it in the TUNABLES row, and test it.

**4. The "PUSHOFF_DROP_RATIO is unused" test cannot prove it.**
`situpRules.test.js:39-42` only shows the name is not in `SITUP_THRESHOLDS`. A later `if (x > PUSHOFF_DROP_RATIO)` in `situpCounter.js` would pass it. Fix expected: read `situpCounter.js` and assert the name occurs exactly once outside comments (the definition), or assert that every threshold in `SITUP_THRESHOLDS` is read (a replay at a changed value changes some result).

**5. Hygiene release-copy check misses a wildcard include.**
`tools/release/hygiene.mjs`, `releaseCopyProblems`. With `include("**")` in `copyWebApp` (scratch test D) the repository checks pass and the debug folder would ship; only the APK check (`--require-apk`, and the APK found automatically) would catch it. Fix expected: also flag an include or `from` pattern that matches `debug/situpTrace.js` (`**`, `*`, `**/*`, a bare directory name), with a test for `include("**")` and `include("**/*.js")`; keep the existing cases. (Release procedure should keep `--require-apk`; it is mentioned only in `docs/daily/2026-12-01.md`, so add it to `BUILD.md` "release" steps.)

**6. `docs/VALIDATION.md` example no longer runs.**
`docs/VALIDATION.md` (new section) shows `--set PUSHOFF_DROP_RATIO=0.4`, which the tool now refuses (exit 1: unknown threshold). Fix expected: use `--set PUSHOFF_TORSO_RISE_DEG=20`. Also `tests/situps/situp_trace.test.js:134` uses `PUSHOFF_DROP_RATIO` in a `parseSets` example; harmless, but change it to a real name so the file does not suggest it is tunable.

**7. `docs/validation/SITUP_TRACE_PLAN.md` is nearly followable; three exact-command problems.**
(a) Step 2 tells the owner to keep `traces/truth.csv` in `traces/`, and the replay loop globs `traces/*.csv`: I ran it as written and it prints "not a sit-up trace" for `truth.csv` three times and leaves `out_flat20_truth.json` and friends behind. Fix: put `truth.csv` in the directory above (`truth.csv`, and the table command reads `truth.csv`), or glob `traces/situp_trace_*.csv`. (b) "The other start values ... the same loop with another `--set`": give the loop once with variables (`NAME`, `VALUES`) so the owner does not edit it. (c) Add `traces/`, `out_*.json`, `situp_trace_*.csv` to `.gitignore` (and to `missingIgnores` in hygiene): derived body measurements of consenting adults must not be committed by accident. The `adb install` path I checked: the debug APK is `app/webapp/build/outputs/apk/debug/DSeT_BatteryTest_v0.2.0-debug.apk`, which the glob in the plan matches; the toast "Saved to Downloads: <name>" is from `WebAppActivity.saveFile`, as the plan says.

**8. The trace header carries the athlete's height, and the plan says "numbers only: angles, ratios, pixel readings and flags".**
`ios/iphone-pwa/debug/situpTrace.js:62` (`ref_height_cm=`), `index.html` `writeSitTrace`. A height is a physical attribute of a person (a consented adult in the plan) and is not in the brief's list of columns. It is needed for the replay of the heel check. Fix expected: either say so in the plan section 1 and in `docs/VALIDATION.md` ("the file holds the athlete's measured height; keep the files off shared drives and out of the repository"), or replace it by a rounded scale the replay needs (`cm_per_px` computed once from `legPx` and the height, not the height itself). Do not leave the claim "no personal data" as it stands.

**9. `measuredHeightCm` edge cases.**
`ios/iphone-pwa/src/measure/measuredHeight.js:15`: `result.valid === false` lets a result with no `valid` field through; use `result.valid !== true`. And `METHOD_HEIGHT_DISTANCE` ("assumes camera distance, unvalidated", `HEIGHT_NO_REFERENCE` amber) is accepted as "camera-measured": it is camera-measured, but it is the weakest of the four; list it under "Owner decisions needed" (accept as the scale, or accept only A4/WALL/TAPE). The page reads `state.results[cellKey(athlete.id, "height")]`; the merger must check this still returns the latest Height result once `job/attempts` (latest value stands) is in, with its `video.decl.at`.

**10. Report text shows a raw English token.**
`REP_VALID_UNVERIFIED` prints `rules` as given: "rule 2a, knees could not be checked" in English and "नियम 2a, knees जाँचा नहीं..." in Hindi (rendered above). The INCOMPLETE check is stored as `"knees"`. Fix expected: store it as `"incomplete"` and render the word through a catalogue part in both languages (or map to the same words as `SITUP_INCOMPLETE_UNVERIFIED`), with a Hindi test.

### NIT

**11. Method notes for the heel gap** (no change required now; put them in `SITUP_TRACE_RESULTS.md` when the tape comparison is done): the rear-most outline edge reads longer than the heel-to-seat distance; `LEG_SEGMENT_SHARE` 0.475 (cited from the broad jump): the Winter table I know gives thigh 0.245 plus leg 0.246 of height, 0.491, a 3% difference that makes the distance read about 3% short; please check the cited source line. `MIN_BUTTOCK_SAMPLES` 3 frames is low (the 30% rule is used everywhere else).

**12. Flat baseline is a median of the last 30 frames classed flat** (`torso <= 20`), which include the lowering frames after a rep ends and the first rising frames; for quick reps with little rest the baseline is high, which makes the push-off test less sensitive (fail direction: a missed foul, not a wrong foul). `up` and `down` both hold the top frame `g` (`situpCounter.js:270`), so one frame is counted twice in the shares. Note it in TUNABLES; no code change needed unless validation shows it.

**13. Stale comments and docs.** `situpCounter.js:81` "Measured to the hip landmark" (now the buttocks outline); `situps.js:27` mentions `heelHipPx` (now `heelButtockPx`); `docs/TUNABLES.md` `PUSHOFF_MIN_FRAMES` row says "Same as `PUSHOFF_DROP_RATIO`" (should be `PUSHOFF_TORSO_RISE_DEG`); `GAP_REPS` (own design, "tune from validation" in its comment) and `MIN_HEIGHT_CM/MAX_HEIGHT_CM` have no TUNABLES row and `GAP_REPS` is not in `SITUP_THRESHOLDS`, so a replay cannot vary it.

**14. Where the debug trace is "on".** Decision 8 (present = debug) means any PWA served from the repository folder, not only the Android debug APK, writes a CSV download on every sit-up attempt. Fine for the iPhone PWA test server; the owner should know the iPhone PWA is not a trace-free build. `probe.html` and `a4_marker.html` are copied into the APK but are not in hygiene's `web` list (older gap, not from this diff).

**15. Merge notes for the orchestrator.** `sw.js` `CACHE` bumped to v17 and the `MODULES` line (other jobs touch both); `KI-010` number in `docs/Known_Issues.md` may collide with another job's entry; the `reasons.js` and `index.html` regions are in this job's own blocks as the brief asked.

## Confirmed fine (no action)

Fail-closed threshold resolution (`resolveThresholds` throws on an unknown name or a non-number); no empty catch (`writeSitTrace` logs `SITUP_TRACE_NOT_SAVED`, the import failure logs `SITUP_TRACE_OFF`); no `console` calls, no TODO, no network call in the diff; results are `{code, params}` and text is made at render time; the new Hindi is marked `// NEW-HI`; nothing opens, reads or uploads a video or photo (the replay tool reads `.csv` only; the tests use generated frames).

## Round 2 acceptance (what I will re-check)

1. Finding 1 (attempt-using, test, docs) and finding 2 (text, number format, test).
2. Findings 3 to 10 fixed or each answered with a reason in `01-developer.md`; new tests shown failing first and the mutants M4, M8, M13 killed.
3. `npm run verify` green, `pose-situps.spec.mjs` on a private port.

CHANGES REQUIRED

---

# Senior review 02, round 2 (final): job `situps`

Reviewer: senior developer. Diff `git diff d4a8ba9..8f6251b` (commit `8f6251b`, 22 files), against my round 1 above and the "Round 3" section of `01-developer.md`. No video or photo was opened; the traces below are synthetic, made with the app's own writer.

## Verdict: APPROVED (no BLOCKER, no MAJOR; 1 MINOR and 2 NIT remain, none blocking)

## What I ran

| Check | Result |
|---|---|
| `npm run verify` | green, exit 0: 63 test files, 1027 tests; lint, tsc, hygiene, matrix:check (622 rows), backend 106 |
| `E2E_PORT=47441 npx playwright test -c e2e/playwright.config.mjs e2e/tests/pose-situps.spec.mjs` | 3 of 3 passed (no pkill) |
| Mutants, scratch copy of `8f6251b` under the session scratchpad (`git archive`, `node_modules` linked), rules + trace + measure + characterisation tests | M4 `PUSHOFF_MIN_FRAMES` 3 to 1: killed (2 tests). M13 `GAP_REPS` 3 to 1: killed (1). M8 baseline not reset at the rep end: killed (1). Run not reset on a dip: killed (1). A use of `PUSHOFF_DROP_RATIO` added to the push-off test: killed by the new "unused" test (1). All five were fixed by round-3 tests that were not there in round 1 |
| Hygiene, `releaseCopyProblems` against the real `build.gradle.kts` with the `copyWebApp` include list altered | refused (as required): `"**"`; the real list plus `"**"`; `"**/*.js"`; `"*/**"`; `"**/situp*.js"`; `"d*"`; `"**/*Trace*"`; `"debug/"`; `"**/debug/**"`; `"*/situpTrace.js"`; a `from(...)` of the debug folder. The real file: no problem. Only `"de?ug/**"` (a `?` wildcard) gets through: NIT 2 |
| The plan's commands, in `zsh`, on a scratch copy (root = the copy), three synthetic traces made with `scaleFromLegPx`, `traceRow`, `traceCsv` and the BOM, plus a `truth.csv` in `validation_work/` | The `replay_sweep` function and the six calls: I checked each line is in the plan text verbatim (`grep -xF`), ran them: 66 output files (3 traces x 22 values), no `FAILED`, none for `truth.csv`. The `node -e` table command, taken from the plan by `grep` and run unchanged: `clean,22,22,0,GREEN`, `hands_off,0,0,0,RED,SITUP_ALL_FOULED`, `incomplete,0,0,0,RED,SITUP_ALL_INCOMPLETE`. Plain replay and `--set FLAT_TORSO_MAX_DEG=24` work. The header line is `# window_sec=45 go_ms=0 cm_per_px=0.2019` and the file has no word "height" (grep count 0). Replaying `truth.csv` exits 1 "not a sit-up trace". The baseline values at the head of each call match the constants in `situpCounter.js` (20, 0.45, 15, 0.25, 75, 0.68). The `adb` lines were not run (no phone) |
| Hygiene gitignore | `missingIgnores` now requires `validation_work/` and `situp_trace_*.csv`; both are in `.gitignore` |

## Round 1 findings, one by one

- **MAJOR 1, fixed.** `reasons.js:204` `SITUP_ALL_INCOMPLETE` has `{ foul: true }`, so `rejectKind` is `"foul"` and it uses an attempt; `situpRules.test.js:200-201` expects `"foul"` and the flag; `core_reasons.test.js:32` pins it in the foul list; K-9.7 in the matrix says it uses the attempt (`matrix:check` green). I grepped the repository (`git grep`) for "free retake", "free attempt" and similar: the only hits are other tests' own rejections (height unsteady, sit-and-reach still, jump run-up, no-go sit-ups, page comments), none about incomplete sit-ups; `REP_INCOMPLETE` is still outside `fouls`. The merge instruction is in `01-developer.md` Round 3, MAJOR 1: add `SITUP_ALL_INCOMPLETE: "athlete_foul"` to `REJECTION_CLASS` in `job/attempts` `src/protocol/rejections.js`, next to `SITUP_ALL_FOULED`, with the reason that its table test fails until it is listed; `SITUP_NO_CYCLE` stays `technical`. This is exact and enough. The orchestrator must carry it out at merge; a branch that merges without it fails the attempts table test, so it cannot be missed silently.
- **MAJOR 2, fixed.** English "Heels {gapCm:1} cm from the buttocks ..."; Hindi "एड़ियाँ नितंब से {gapCm:1} cm दूर". The new test renders 30.4 in both: "30.4", "buttocks" and "नितंब", and neither "hip" nor "कूल्हे".
- **3, fixed.** Mutants M4, M8, M13 and the dip-run mutant are killed (see the table). The `pushRun` reset is written as `else if (rise < PUSHOFF_TORSO_RISE_DEG) pushRun = 0`: a hidden elbow while risen leaves the run alone (consistent with "an unseen elbow neither adds nor ends the run"), a dip ends it. Correct. `GAP_REPS` is exported, in `SITUP_THRESHOLDS`, and has a TUNABLES row (the TUNABLES test now lists it).
- **4, fixed.** The test reads the code without comments: the name occurs once in `situpCounter.js`, none in the six other files and the page. My mutant proves it can fail.
- **5, fixed.** `globMatches` plus a per-pattern check; the tests cover the cases I gave and the real lists; `BUILD.md` release steps carry `hygiene.mjs --require-apk`.
- **6, fixed.** `docs/VALIDATION.md` and the `parseSets` test use `PUSHOFF_TORSO_RISE_DEG`.
- **7, fixed.** `truth.csv` is outside `traces/`, the loop reads `situp_trace_*.csv`, one function with `"$@"` (I confirm the zsh point: `for v in $VALUES` would not split), one call per threshold; `validation_work/` and `situp_trace_*.csv` are ignored and required by hygiene.
- **8, fixed.** The height is no longer in the file; the header carries `cm_per_px` from `scaleFromLegPx` (median of `leg_px`, 4 significant digits). The plan and `VALIDATION.md` now say plainly that the file is body measurements, not anonymous, and keep it private. Honest and accurate: `leg_px` x scale / 0.475 recovers a height estimate, and the docs say so.
- **9, fixed.** `valid !== true` returns null; the test covers a missing `valid` and `"yes"`. I checked the page's Height result: `valid` is always an explicit boolean (`index.html` around 2431), so no good result is refused. `METHOD_HEIGHT_DISTANCE` is listed as an open owner decision in `01-developer.md`; the note for the merger about `job/attempts` and the latest Height result is there.
- **10, fixed.** The audit stores `SITUP_CHECK_2A/2B/2C/INCOMPLETE` codes and the label is `"incomplete"`; the report line reads "could not be checked: rule 2a (hands behind the neck); whether the elbows reached the knees", and the Hindi test checks no Latin word is left.
- **Nits 11 to 15.** Answered or fixed as the developer lists; TUNABLES carries the `LEG_SEGMENT_SHARE` source warning (0.491 against 0.475), the baseline note, `GAP_REPS`, `MIN/MAX_HEIGHT_CM`; the stale comments (`hip landmark`, `heelHipPx`, the `PUSHOFF_MIN_FRAMES` row) are corrected. The merge notes (`sw.js` v17 and modules, `KI-010` number, `.gitignore` tail, `reasons.js` block) are in `01-developer.md`.

## New findings

**MINOR A. The replay's heel scale can differ from the live scale** (`ios/iphone-pwa/debug/situpTrace.js:75-82` `scaleFromLegPx`, `index.html` `writeSitTrace`). The trace header scale is `0.475 * height / median(leg_px over every row)`; the live check (`heelCheck`, `situpCounter.js:359-365`) uses the median of `legPx` over the frames in which the heel was seen before the first rise. While the athlete curls, the hip moves and `leg_px` changes, so the two scales can differ by a few percent, and a replay can then flag (or not flag) a heel gap that the live run did not (or did). The replay is for tuning only and the heel limit is not tuned (the plan says so), so this does not block. Fix expected (next job or the validation step): compute the header scale from the rows whose `heel_seen` is 1 and `phase` is before the first rep (the same frames), or have the page write the scale the counter actually used; until then say in `SITUP_TRACE_PLAN.md` section 4 that the heel check in a replay is indicative.

**NIT 1.** `globMatches` does not understand `?`; `include("de?ug/**")` passes `releaseCopyProblems`. Nobody writes this by accident, and the APK check (`--require-apk`, now in `BUILD.md`) catches the debug folder in any case. Add `?` to the glob (`[^/]`) when convenient.

**NIT 2.** `01-developer.md` Round 3 does not say that no Android build was run this round (the changes touch `hygiene.mjs`, docs and JS only, no Gradle file, so none is needed); add one line so the evidence file is complete.

## Still open for the owner (not review findings)

`PUSHOFF_DROP_RATIO` meaning; accepting `METHOD_HEIGHT_DISTANCE` as the scale; the `LEG_SEGMENT_SHARE` source (0.475 or 0.491); the buttocks-from-outline method (untested against a tape); round-1 decisions 6 to 8. Merge instructions for the orchestrator: the `SITUP_ALL_INCOMPLETE` line for `job/attempts` (above), the Height-result check after the attempts merge, `sw.js` and `KI-010` collisions.

## Decision

All round 1 findings are fixed and demonstrated: both MAJOR findings, the three survivor mutants, the hygiene wildcard hole, the plan commands (run in zsh), the trace header, the height check, the report token and the audit line. `npm run verify` is green and `pose-situps.spec.mjs` passes. No BLOCKER and no MAJOR remains.

APPROVED
