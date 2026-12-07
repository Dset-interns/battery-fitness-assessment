# Job `situps` (STEP2 brief J-E): developer report 01

Branch `job/situps` (from `dev-hemanth`), worktree `/Users/harshitharp/bfa-situps`. Two commits: `9f5780b` (the rules, reasons, matrix, tests) and `3fd870e` (the debug trace, the replay tool, the hygiene checks, this report); a third small commit updates this report. Nothing merged, nothing pushed, no tags.

## Task, requirement IDs, acceptance tests

Task: apply the teammate's sit-up review, verified against the KHOJ handbook text (`.cache/handbook/khoj_tests.txt`, "Test 9 - Sit-Ups"), and the common rules of `STEP2_BRIEF.md` (tests from the handbook text first, the "can't verify, so AMBER with a reason" rule, named constants with sources, matrix in the same commit, interpretations as owner decisions).

Requirement rows touched in `docs/matrix/requirements.json` (then `npm run matrix`): K-9.2, K-9.3, K-9.4, K-9.5, K-9.7, K-9.8, K-9.13, K-9.14, K-9.15, K-9.16 and R-C32 (offline validation: the trace and the replay tool). K-9.3 (heel distance) went from "instruction text only" to a check; it stays Partly (see decision 3).

Acceptance tests (all in `npm run verify`, which is green):
- `tests/measure/situpRules.test.js` (37 tests, new): each test name quotes the handbook clause or the brief.
- `tests/situp_trace.test.js` (19 tests, new): the trace file, its parser, the replay tool (library and command line), the page wiring.
- `tests/hygiene.test.js` (5 tests added): the debug code is not in release builds.
- Updated existing tests (listed below), `e2e/tests/pose-situps.spec.mjs` (run, 3 of 3 passed, twice).

## What changed and why

### 1. The rules (pure code)

`ios/iphone-pwa/src/measure/situpCounter.js` (`newSitUpCount`, `stepSitUpCount`, `judgeRep`, `heelCheck`, `sitUpResult`, `scoreSitUpFrames`, new `resolveThresholds`, `SITUP_THRESHOLDS`):
- **2a**: the wrist-to-nose minimum is gone (it is in `situps.js`, see below); the rep's **80th percentile** (`WRIST_EAR_PERCENTILE`) of wrist-to-ear over the torso length is compared with `WRIST_EAR_MAX_RATIO` 0.45. Fewer than `MIN_LANDMARK_SHARE` (30%) of the rep's frames with the wrist and ear seen: not decided, `unverified: ["2a"]`.
- **Never substitute the shoulder for a hidden elbow**: `situps.js` gives `elbowY: null` (it used to give the shoulder's y); the counter no longer turns a missing elbow height into 0.
- **2c**: the floor is the **heel/ankle line** (`floorY`, the heel when seen, otherwise the ankle, which the gate always needs). The elbow height above it as a share of the torso length, lowest reading in the last `END_ELBOW_WINDOW_MS` (400 ms) of the rep, must be at most `ELBOW_FLAT_TOLERANCE_RATIO` 0.25. The old reference (the elbow's own median height while flat) is gone.
- **2b push-off**: see "2b rule interpretation" below. **"Elbows not forward"** is a separate foul `2b-forward`.
- **Heel check at the start** (K-9.3): the heel-to-hip distance along the floor, from the frames while flat before the first rise, in cm from a scale (a tape `cmPerPx`, or the athlete's measured height times `LEG_SEGMENT_SHARE` over the leg length in pixels). Over 30 cm: amber `SITUP_HEEL_GAP` with the distance. Never cancels a rep.
- **Starting values** (all "tune from validation" in `docs/TUNABLES.md`, new section "Sit-ups"): `FLAT_TORSO_MAX_DEG` 20 (was 28), `TOP_HIP_MAX_DEG` 75 (was 90), `PUSHOFF_DROP_RATIO` 0.35, `ELBOW_FLAT_TOLERANCE_RATIO` 0.25 (was 0.55), `WRIST_EAR_MAX_RATIO` 0.45 (was 0.85, median). Added, also "tune from validation", own design: `PUSHOFF_MIN_FRAMES` 3, `ELBOW_FORWARD_MIN_RATIO` 0.10, `END_ELBOW_WINDOW_MS` 400, `MIN_LANDMARK_SHARE` 0.30 (the 30% is the brief's, for the wrist; I used it for the elbow and the heel too), `MIN_USABLE_FRAME_SHARE` 0.70. `RISE_START_TORSO_DEG` (the fixed 32 degrees) is deleted.
- Thresholds now live in the counter's state (`state.th`), so a recorded trace can be scored again with other values. `resolveThresholds` throws on an unknown name or a non-number (fail closed).
- Frames with no usable pose after "go" are counted (`state.dropped`), for the amber `SITUP_FRAMES_MISSING`.
- Results are still structured data: `reasons` are `{code, params}`, new audit code `REP_VALID_UNVERIFIED` (a counted rep with the rules that could not be checked); text is made at render time.

`ios/iphone-pwa/src/measure/situps.js` (`evalSitUps`, `scoreSitUps`): wrist-to-ear only; `elbowY`, `elbowFwd`, `wristEar`, `heelHipPx` are `null` when the landmark is not seen (new flags `elbowSeen`, `heelSeen`); new `floorY`, `legPx`; the three magic visibility numbers are now named constants; the instruction text uses the constants instead of "28/46/90". `scoreSitUps(frames, windowSec, goMs, {scale})` takes the scale.

`ios/iphone-pwa/src/core/reasons.js`: block "Sit-ups: a rule check that could not be done" (marked NEW-HI, not read by a native speaker): `SITUP_2A_UNVERIFIED`, `SITUP_2B_UNVERIFIED`, `SITUP_2C_UNVERIFIED`, `SITUP_HEEL_GAP`, `SITUP_HEEL_GAP_UNVERIFIED`, `SITUP_FRAMES_MISSING`, parts `SITUP_WHY_HEEL_HIDDEN`, `SITUP_WHY_NO_SCALE`, foul `FOUL_2B_FORWARD`, audit `REP_VALID_UNVERIFIED`. All in English and Hindi.

`ios/iphone-pwa/index.html` (`computeAttemptResultCore`, sit-ups branch; capture loop; `finishRecording`): passes the scale (the athlete's measured Test 1 height; the age table is not a scale, see decision 4) and **all** recorded frames to `scoreSitUps`; the debug trace wiring (below).

`ios/iphone-pwa/src/core/migrate.js`: old (schema 1) sit-up rejections keep the limits that were in force (28, 104, 46) as `LEGACY_*` constants. Before, they followed the live constants, so moving 28 to 20 would have rewritten what an old record said. A test pins it (`tests/core_migrate.test.js`, first failed after the threshold change, then fixed). **Old stored results are not re-scored; they keep their count and confidence.**

### 2. Debug-only angle trace and replay

- `ios/iphone-pwa/debug/situpTrace.js` (new, **not under `src/`**): `traceRow`, `traceCsv`, `parseTraceCsv`, `eventLabel`, `TRACE_COLUMNS`, `TRACE_MAGIC` (`SITUP_TRACE_V1`). One CSV per attempt: time, post_ok, torso/hip/knee angles, the ratios and pixel readings the counter reads, three seen-flags (wrist, elbow, heel), the counter's phase (PRE/WAIT/DOWN/UP) and the rep event (`go`, `rep_ok`, `rep_foul:2a`, `time_up`). Numbers and fixed words only; no name, no id, no coordinates of the person; the file name is `situp_trace_attemptN_<time>.csv`.
- `index.html`: `startSitTrace` loads the module with `import("./debug/situpTrace.js")`; in a release build the file is not there, the import fails and `SITUP_TRACE_OFF` is logged once; `writeSitTrace` saves the CSV when the attempt ends (a save failure is logged `SITUP_TRACE_NOT_SAVED` and never stops the scoring).
- `app/webapp/build.gradle.kts`: `copyWebApp` (all build types) does not list the debug folder; a new `copyDebugWebApp` copies it to `build/generated/webDebug`, which only the `debug` source set reads.
- `tools/release/hygiene.mjs` (part of `npm run verify`): new `SITUP_TRACE_V1` marker in `TEST_HOOK_MARKERS` (any shipped file or APK text asset carrying it fails); `debug/` added to the APK's test-only paths; new `debugReferenceProblems` (shipped web code may mention the folder only through the one guarded import) and `releaseCopyProblems` (the Gradle release copy must not list it; a build file where the task is not found fails closed). The existing APK check runs when an APK is built.
- `tools/validation/situp_replay.mjs` (new): `node tools/validation/situp_replay.mjs trace.csv --set WRIST_EAR_MAX_RATIO=0.6 [--window 30]` prints JSON (count, fouls, confidence, reason codes, per rep fouls and unverified rules). It reads only a `.csv`, refuses video and photo extensions before reading, and exits 1 with a message for a bad file or an unknown threshold. Tests run it on synthetic traces only. How to use it: `docs/VALIDATION.md` (new section).
- `package.json` lint and `tsconfig.json` include the debug folder.

### 3. Other files

`docs/TUNABLES.md` (section "Sit-ups"), `docs/VALIDATION.md`, `docs/matrix/requirements.json` + `docs/REQUIREMENTS_MATRIX.md` (regenerated), `tests/helpers/gen.js` (sit-up frames get `floorY`, `elbowFwd`, `heelHipPx`, `legPx`, and `null` options), `e2e/helpers/fakePose.mjs` (see "Known limits").

## Tests written first, and how they failed before the change

Run against the code as it was (only the generator fields and the new test files added), recorded before I wrote any code:
- `tests/measure/situpRules.test.js`: **28 failed, 8 passed** of 36 (the 8 that passed were the ones that hold under both the old and new code: a clean rep is not a push-off, a flat torso of 18 degrees with a planted elbow below 35 degrees is not a rise, the green set, the unchanged reasons).
- `tests/hygiene.test.js`: **5 failed** (the new block).
- `tests/situp_trace.test.js`: **the file could not load** (module `ios/iphone-pwa/debug/situpTrace.js` did not exist): all of its tests fail.
- Total at that point: 33 failed tests plus 1 file that failed to load.

After the change the same files pass (37 + 19 + the hygiene block); one more rendering test was added in the final pass (37 in the rules file).

Existing tests I had to change, and why (none weakened: each now pins the new rule, or the same rule under new numbers):
- `tests/measure/situpCounter.test.js`: `run` now gives the heel check a scale (`{cmPerPx: 0.2}`), otherwise every set is amber for "no scale". The test "2b: pushing off the floor with the elbow during the rise" now plants the elbow on the floor line (the old test drove the elbow down, the old reading). The test "2b: a partial curl is a foul" became "2b: a partial curl never counts": with the starting values (flat 20, top 46) the gates already require a curl of 26 degrees, above `MIN_CURL_RANGE_DEG` 24, so `2b-partial` can no longer fire from the machine, and a curl that stops short is not a rep at all (not counted, no foul shown, as before for curls under 46 degrees). `MIN_CURL_RANGE_DEG` and the `FOUL_2B_PARTIAL` catalogue entry stay (old stored results use the code).
- `tests/characterisation/situps.test.js` and `tests/result_reasons_page.test.js`: the athlete now has a measured height (the scale); two new tests cover "no measured height gives an amber result with `SITUP_HEEL_GAP_UNVERIFIED`" and "too few usable frames".
- `tests/core_migrate.test.js`: literal legacy values 28/104/46 instead of the live constants.
- Matrix test names for the renamed partial-curl test were updated.

## Verification

- `npm run verify`: green. Frontend 60 test files, 971 tests passed; coverage statements 95.59%, branches 90.43%, functions 91.62%, lines 97.22%; lint, `tsc`, hygiene (all checks `ok`, including the two new ones), `matrix:check` (622 rows; Done 122, Partly 357, Missing 99, Deferred 4, N/A 40), backend 106 passed (97.23%).
- Playwright `e2e/tests/pose-situps.spec.mjs` (the only spec the diff touches): 3 of 3 passed on three complete runs, the last on its own port (`E2E_PORT=47911`) on the final commit. One earlier run (right after I changed the fake figure) showed two of the three tests GREEN where every other run, and a single-test run, gave AMBER with `SITUP_HEEL_GAP` 46.4 cm. I could not reproduce it. Other jobs were running e2e on the same machine and the default port 47321 (and I used the brief's `pkill -f "node e2e/server.mjs"` before runs, which also matches other worktrees' servers: I am sorry if that stopped someone else's run), so I suspect a shared-port collision, but I did not prove it. Use `E2E_PORT` for parallel runs. The spec now also reads the downloaded trace (one file, header, one `rep_ok` row per counted rep, no name, no id).
- One unrelated timing test (`tests/storage/stateStore.test.js`, "500 athletes ... within a budget") failed once during `npm run verify` while the machine was under load from the other jobs (load average about 27); it passed on the next run. I did not touch it.
- Not run: the full e2e set, `evidence:*` scripts (`tools/evidence/situp_flow_check.mjs`, `privacy_check.mjs` and `csv_export_check.mjs` drive sit-ups and may see the trace download in a browser; not run), any Android build.

## 2b rule interpretation (owner decision)

Handbook text, Rule 2b: "Bring both elbows forward in starting to sit up without pushing off the floor with the elbow." Procedure: "...brings his/her head and elbows forward as he/she curls up, finally touching elbows to knees."

The review's wording: a push-off is "the elbow staying planted at floor level while the torso rises above that rep's own flat baseline (not a fixed 32 degrees)", starting values `PUSHOFF_DROP_RATIO` 0.35 and `ELBOW_FLAT_TOLERANCE_RATIO` 0.25.

What I built (reading A):
1. The rep's **own flat baseline** is the median of the smoothed torso angle over the flat frames of that rep (reset at every rep).
2. The **rise** at a frame is `sin(torso angle) - sin(baseline angle)`, the shoulder's lift as a share of the torso length. It needs only angles the counter already has.
3. A frame is a push-off frame when the rise is at least `PUSHOFF_DROP_RATIO` (0.35) **and** the elbow is within `ELBOW_FLAT_TOLERANCE_RATIO` (0.25) of the torso length above the floor line (heel, else ankle).
4. `PUSHOFF_MIN_FRAMES` (3) such frames in a row, before the top of the curl, make the foul `2b-pushoff`. A frame where the elbow is not seen neither adds nor ends the run. Lying flat again clears it (so an aborted rise cannot foul the next rep, the old regression stays fixed).
5. With a flat baseline of 8 degrees, a rise of 0.35 is a torso of about 29 degrees; with a baseline of 4 degrees it is about 25 degrees, with 18 degrees about 41 degrees.

Doubts for the owner:
- The constant's name `PUSHOFF_DROP_RATIO` says "drop"; the review text I was given does not say what drops. I read 0.35 as the torso rise above the baseline (a share of the torso length). If the reviewer meant the old reading (the elbow being driven back **down** toward the floor by 0.35 of the torso during the rise) the rule is different: option B. Recommendation: A, because it is the review's own sentence (elbow planted, torso rises above the rep's own baseline) and it needs no elbow motion model; but please confirm what "drop" meant.
- "Elbows not forward" (separate foul `2b-forward`): at some point in the rise the elbow must be at least `ELBOW_FORWARD_MIN_RATIO` (0.10) of the torso length ahead of the shoulder toward the feet. The 0.10 is mine. The existing `2b-knees` (elbow within 0.68 thigh lengths of the knee, from the procedure sentence "finally touching elbows to knees") is kept. Alternative: drop `2b-forward` and treat `2b-knees` as the forward check. Recommendation: keep both for now and compare them on the replay of real traces.
- "Both elbows": a side-on camera sees one elbow (the better-seen side). The far elbow is not checked and cannot be flagged amber meaningfully; see decision 5.

## Every place the AMBER-with-a-reason rule applies in the sit-up test

Reps still count in every case; the result is capped at AMBER with the code, never silently green, never a substituted landmark.

| # | Rule check | Cannot be verified when | Result |
|---|---|---|---|
| 1 | Posture gate (side on: shoulder, hip, knee, ankle) | a landmark is under `CORE_MIN_VISIBILITY` | the frame is unusable (not used for any rule); a frame list with under `MIN_USABLE_FRAME_SHARE` (70%) usable frames after "go" is amber `SITUP_FRAMES_MISSING`; no usable frame at all is a rejection (`SITUP_NO_FRAMES`, or the gate message), as before |
| 2 | Setup: knees under 90 degrees (K-9.4) | needs hip, knee, ankle: the gate already requires them | over 90 is amber `KNEE_OVER` with the angle (existing) |
| 3 | Setup: heels within 30 cm of the buttocks (K-9.3) | the heel is not seen in at least 30% of the frames while flat before the first rise | amber `SITUP_HEEL_GAP_UNVERIFIED` why `SITUP_WHY_HEEL_HIDDEN` |
| 3b | same | no scale: no tape and no measured height (an age-table height is **not** used) | amber `SITUP_HEEL_GAP_UNVERIFIED` why `SITUP_WHY_NO_SCALE` |
| 3c | same | seen and scaled, over 30 cm (a clear violation) | amber `SITUP_HEEL_GAP` with `gapCm`; never cancels a rep |
| 4 | 2a hands behind the neck | wrist and ear seen in under 30% of the rep's frames | amber `SITUP_2A_UNVERIFIED` (with `reps`); audit line `REP_VALID_UNVERIFIED` |
| 5 | 2b no push-off | elbow height (elbow or floor line missing) in under 30% of the rep's moving frames | amber `SITUP_2B_UNVERIFIED` |
| 6 | 2b elbows forward | elbow-ahead-of-shoulder reading (elbow hidden, or the foot direction unknown) in under 30% of the moving frames | amber `SITUP_2B_UNVERIFIED` |
| 7 | 2b elbows to the knees | no elbow-to-knee reading in 30% of the frames from the top of the curl | amber `SITUP_2B_UNVERIFIED` (it used to pass silently) |
| 8 | 2c elbows back flat | no elbow or no floor line reading in the last 400 ms of the rep | amber `SITUP_2C_UNVERIFIED` |
| 9 | Windows and "go" (K-9.9 to K-9.11) | not a landmark check | frames before "go" and a rep still going up at the stop are not counted, as before (rejection `SITUP_NO_FRAMES` when "go" was never reached) |

Existing caps that still apply on top (not changed): `MIN_FPS_FOR_GREEN` for sit-ups, video quality, short clip.

Not capped, because the pose cannot see them at all (see decision 5): fingers actually clasped (2a is a wrist-to-ear proxy), both elbows (far side), feet held by the partner and in contact with the floor, "elbows squarely on the mat" at the start (only 2c checks the elbow, at the end of each rep).

## Owner decisions needed

1. **2b push-off reading** and the meaning of "drop": see the section above. Options A (built), B (elbow driven down). Recommend A.
2. **"Elbows not forward"**: keep `2b-forward` (0.10 ahead of the shoulder) next to `2b-knees`, or merge. Recommend keep both until traces show which fires on real clean reps.
3. **Heel distance basis and the two handbook limits.** Handbook: "heels not more than 30cms (12 inches) from the buttocks" and "The angle at the knees should be less than 90 degrees". There is no buttocks landmark; I measure to the **hip landmark**, which is nearer the heel than the back of the buttocks, so the reading can only be low (it flags only clear violations). Also, on the app's own scale (leg = 47.5% of height, thigh and shin equal) a knee angle of 75 degrees puts the heel about 49 cm from the hip for a 170 cm athlete, and a heel 30 cm from the hip needs a knee angle of about 44 degrees (law of cosines on the app's own scale; not a measurement of anyone). So an athlete who satisfies "under 90 degrees" at ordinary proportions will often be over 30 cm: expect `SITUP_HEEL_GAP` amber on many real sets (the e2e figure at 75 degrees is flagged at 46.4 cm). Options: keep as amber only (built); widen the limit after validation; drop the check. Recommend keep amber only, read the pilot rate, then decide. It never cancels a rep.
4. **Scale for the heel check**: only a tape reference or the athlete's **measured** height counts; the age table does not, so a sit-up set recorded before Height is measured is always amber (`SITUP_WHY_NO_SCALE`). Alternative: accept the age-table height and say so in the reason. Recommend: keep, and tell assessors to measure Height first (the pilot notes could say so).
5. **Fingers clasped, both elbows, feet held**: not checkable from side-on pose. Alternative: cap every sit-up result at AMBER with a fixed reason (as `SHUTTLE_LINES_UNVERIFIED` does for the shuttle lines). Recommend not: it would make every sit-up result amber and hide the real amber reasons.
6. **Flat limit of 20 degrees** (the brief's value): the shoulder-hip line of a person lying on their back is rarely at 0 degrees (shoulder-blade thickness), so an athlete who never gets under 20 degrees is rejected `SITUP_NEVER_FLAT` (red, a foul under `rejectKind`). Also `2b-partial` is now unreachable (above). Recommend running the replay on the first real traces before the pilot relies on 20.
7. **2c is read when the torso first comes back flat** (lowest elbow height of the last 400 ms). A slow elbow may not be on the floor yet (0.25 of the torso length). Alternative: judge at the start of the next rise, which would make a counted rep fouled afterwards (the live count could go down). Recommend keep.
8. **How "debug build" is known**: by the debug module being present, not by a build flag. In the Android debug APK (Gradle) and in the iPhone PWA served from the repository folder (and the e2e server) it is present; in the release APK it is not. A flag in the Kotlin bridge would be the alternative. Recommend keep: nothing to switch on in a release.

## Hindi, for the native-speaker review (all new, marked NEW-HI)

`SITUP_2A_UNVERIFIED`, `SITUP_2B_UNVERIFIED`, `SITUP_2C_UNVERIFIED`, `SITUP_HEEL_GAP`, `SITUP_HEEL_GAP_UNVERIFIED`, `SITUP_FRAMES_MISSING`, `SITUP_WHY_HEEL_HIDDEN`, `SITUP_WHY_NO_SCALE`, `FOUL_2B_FORWARD`, `REP_VALID_UNVERIFIED`. The sit-up instruction line with the new angles (in `situps.js`) is a template over the old Hindi line.

## Known limits, not done

- **The Android debug copy (`copyDebugWebApp`, the `debug` source set) is untested: no Gradle or Android build was run here.** The hygiene check proves the release copy does not name the folder and will check an APK if one is given; whether the debug APK really carries the folder, and whether `saveFile` writes the trace to the phone, needs one debug build on a device.
- No real data: every number and the starting values are untested on real athletes. All "tune from validation".
- `index.html` line citations of other rows (K-9.9 `:5015`, K-9.10 `:4930`, K-9.12 `:3742` and others) moved by my edits to the page and were not re-pointed (the brief says only if cheap); `matrix:check` only proves the lines exist. Rows I rewrote cite the new lines of the two sit-up modules.
- The age-table height is not used as a scale (decision 4).
- Only the camera-side elbow is checked.
- The live screen does not show the new amber reasons during the set (they are in the result, the audit and the report, as for the knee flag).
- `MIN_CURL_RANGE_DEG` is now a backstop that cannot fire with the starting values.
- The Hindi is not reviewed.
