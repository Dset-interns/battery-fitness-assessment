# Job `situps` (STEP2 brief J-E): developer report 01

Branch `job/situps` (from `dev-hemanth`), worktree `/Users/harshitharp/bfa-situps`. Two commits: `9f5780b` (the rules, reasons, matrix, tests) and `3fd870e` (the debug trace, the replay tool, the hygiene checks, this report); a third small commit updates this report. Nothing merged, nothing pushed, no tags.

## Task, requirement IDs, acceptance tests

Task: apply the teammate's sit-up review, verified against the KHOJ handbook text (`.cache/handbook/khoj_tests.txt`, "Test 9 - Sit-Ups"), and the common rules of `STEP2_BRIEF.md` (tests from the handbook text first, the "can't verify, so AMBER with a reason" rule, named constants with sources, matrix in the same commit, interpretations as owner decisions).

Requirement rows touched in `docs/matrix/requirements.json` (then `npm run matrix`): K-9.2, K-9.3, K-9.4, K-9.5, K-9.7, K-9.8, K-9.13, K-9.14, K-9.15, K-9.16 and R-C32 (offline validation: the trace and the replay tool). K-9.3 (heel distance) went from "instruction text only" to a check; it stays Partly (see decision 3).

Acceptance tests (all in `npm run verify`, which is green):
- `tests/measure/situpRules.test.js` (37 tests, new): each test name quotes the handbook clause or the brief.
- `tests/situps/situp_trace.test.js` (19 tests, new): the trace file, its parser, the replay tool (library and command line), the page wiring.
- `tests/project/hygiene.test.js` (5 tests added): the debug code is not in release builds.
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

`ios/iphone-pwa/src/core/migrate.js`: old (schema 1) sit-up rejections keep the limits that were in force (28, 104, 46) as `LEGACY_*` constants. Before, they followed the live constants, so moving 28 to 20 would have rewritten what an old record said. A test pins it (`tests/core/core_migrate.test.js`, first failed after the threshold change, then fixed). **Old stored results are not re-scored; they keep their count and confidence.**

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
- `tests/project/hygiene.test.js`: **5 failed** (the new block).
- `tests/situps/situp_trace.test.js`: **the file could not load** (module `ios/iphone-pwa/debug/situpTrace.js` did not exist): all of its tests fail.
- Total at that point: 33 failed tests plus 1 file that failed to load.

After the change the same files pass (37 + 19 + the hygiene block); one more rendering test was added in the final pass (37 in the rules file).

Existing tests I had to change, and why (none weakened: each now pins the new rule, or the same rule under new numbers):
- `tests/measure/situpCounter.test.js`: `run` now gives the heel check a scale (`{cmPerPx: 0.2}`), otherwise every set is amber for "no scale". The test "2b: pushing off the floor with the elbow during the rise" now plants the elbow on the floor line (the old test drove the elbow down, the old reading). The test "2b: a partial curl is a foul" became "2b: a partial curl never counts": with the starting values (flat 20, top 46) the gates already require a curl of 26 degrees, above `MIN_CURL_RANGE_DEG` 24, so `2b-partial` can no longer fire from the machine, and a curl that stops short is not a rep at all (not counted, no foul shown, as before for curls under 46 degrees). `MIN_CURL_RANGE_DEG` and the `FOUL_2B_PARTIAL` catalogue entry stay (old stored results use the code).
- `tests/characterisation/situps.test.js` and `tests/pages/result_reasons_page.test.js`: the athlete now has a measured height (the scale); two new tests cover "no measured height gives an amber result with `SITUP_HEEL_GAP_UNVERIFIED`" and "too few usable frames".
- `tests/core/core_migrate.test.js`: literal legacy values 28/104/46 instead of the live constants.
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

## Owner decisions needed (round 1; status after the owner's decisions of 8 Dec in the "Round 2" section at the end)

1. **CLOSED 8 Dec (replaced, see round 2).** **2b push-off reading** and the meaning of "drop": see the section above. Options A (built), B (elbow driven down). Recommend A.
2. **CLOSED 8 Dec (keep under 2b; the elbow-to-knee check became INCOMPLETE_REP).** **"Elbows not forward"**: keep `2b-forward` (0.10 ahead of the shoulder) next to `2b-knees`, or merge. Recommend keep both until traces show which fires on real clean reps.
3. **CLOSED 8 Dec for the basis (heel to the buttocks, from the body outline); the tension between the two handbook limits stays an open observation.** **Heel distance basis and the two handbook limits.** Handbook: "heels not more than 30cms (12 inches) from the buttocks" and "The angle at the knees should be less than 90 degrees". There is no buttocks landmark; I measure to the **hip landmark**, which is nearer the heel than the back of the buttocks, so the reading can only be low (it flags only clear violations). Also, on the app's own scale (leg = 47.5% of height, thigh and shin equal) a knee angle of 75 degrees puts the heel about 49 cm from the hip for a 170 cm athlete, and a heel 30 cm from the hip needs a knee angle of about 44 degrees (law of cosines on the app's own scale; not a measurement of anyone). So an athlete who satisfies "under 90 degrees" at ordinary proportions will often be over 30 cm: expect `SITUP_HEEL_GAP` amber on many real sets (the e2e figure at 75 degrees is flagged at 46.4 cm). Options: keep as amber only (built); widen the limit after validation; drop the check. Recommend keep amber only, read the pilot rate, then decide. It never cancels a rep.
4. **CLOSED 8 Dec (the athlete's camera-measured height of this session; typed does not count; none is amber).** **Scale for the heel check**: only a tape reference or the athlete's **measured** height counts; the age table does not, so a sit-up set recorded before Height is measured is always amber (`SITUP_WHY_NO_SCALE`). Alternative: accept the age-table height and say so in the reason. Recommend: keep, and tell assessors to measure Height first (the pilot notes could say so).
5. **CLOSED 8 Dec (2a stands; recorded in Known_Issues KI-010 and MODEL_CARDS).** **Fingers clasped, both elbows, feet held**: not checkable from side-on pose. Alternative: cap every sit-up result at AMBER with a fixed reason (as `SHUTTLE_LINES_UNVERIFIED` does for the shuttle lines). Recommend not: it would make every sit-up result amber and hide the real amber reasons.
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

---

# Round 2 (owner decisions of 8 Dec, STEP2 brief "J-E2")

Branch `job/situps` on top of `f488a75`. These decisions override round 1 where they differ. The sections above describe round 1; read this section for what is true now.

## What changed in round 2

1. **2b push-off** (`situpCounter.js`, `stepSitUpCount`): the elbow stays within `ELBOW_FLAT_TOLERANCE_RATIO` (0.25 of the torso length) of the heel line after the torso has risen **`PUSHOFF_TORSO_RISE_DEG` = 15 degrees** above that rep's own flat angle (the median of its flat frames), for `PUSHOFF_MIN_FRAMES` (3) frames in a row. The `sin` rise ratio of round 1 is gone. Why 15: from a flat angle of 8 degrees it is a torso of 23 degrees, where the shoulder is about 0.25 of the torso length (sin 23 minus sin 8) off the floor, the same height as the elbow tolerance, so an elbow still at floor level then is carrying the weight; it is also above the 3 to 4 degrees of pose noise on the torso angle. Our own value, "tune from validation". **`PUSHOFF_DROP_RATIO` (0.35) is not used by anything.** It stays defined and exported, is listed in `docs/TUNABLES.md` as "meaning to be confirmed", and is not in `SITUP_THRESHOLDS` (so a replay cannot set it by mistake). Open question for the teammate: "drop" of what, as a share of what.
2. **"Elbows not forward"** stays under 2b (`2b-forward`). The old `2b-knees` check is now **INCOMPLETE_REP**: elbows never within `ELBOW_KNEE_MAX_RATIO` (0.68 thigh lengths) of the knees means the rep is not a sit-up. It is not counted and it is **not a rule foul**: `RepRecord.incomplete`, `fouls` empty, `valid` false; audit line `REP_INCOMPLETE`; the live flash says "incomplete sit-up" (`notCountedText`), not "Rule 2b"; the live FOULS bar counts rule fouls only; the report's rep list shows it; the trace names the event `rep_incomplete`; the result carries `incomplete` (count) beside `fouls`. If every rep is incomplete the reject reason is `SITUP_ALL_INCOMPLETE`, which uses the attempt (the athlete's own failure; changed from "free retake" in round 3, senior MAJOR 1; `SITUP_ALL_FOULED` is kept for sets with a rule foul). No elbow-to-knee reading in enough frames: the rep counts and the set is amber with `SITUP_INCOMPLETE_UNVERIFIED`. English and Hindi texts: `INCOMPLETE_REP`, `REP_INCOMPLETE`, `SITUP_ALL_INCOMPLETE`, `SITUP_INCOMPLETE_UNVERIFIED` (all NEW-HI). `FOUL_2B_KNEES` stays in the catalogue for old stored results. The pilot CSV carries the reason codes (so `SITUP_ALL_INCOMPLETE` and `SITUP_INCOMPLETE_UNVERIFIED` appear in it); the per-rep audit line is in the sync payload and the report. Matrix rows K-9.7, K-9.15, K-9.16 updated.
3. **Heel to the buttocks, not the hip** (`bodyOutline.js` new, `situps.js`, `situpCounter.js` `heelCheck`): the buttocks are the end of the body outline (the segmentation mask) **away from the feet at the rows around the hip** (`BUTTOCK_BAND_RATIO` 0.15 of the torso length), starting at the hip and walking outward while the pixels are body (so another person or a detached blob is not taken), middle of the rows' ends, needing `MIN_OUTLINE_ROWS` (3) rows. **Read only while the athlete is curled up** (torso at least `TOP_TORSO_MIN_DEG`): lying flat the outline at the hip row runs on along the back to the head, so it is not read then. The distance (heel to that point along the floor) is collected in the frames of the first 3 reps (`GAP_REPS`; the heel and the buttocks do not move in a set), needs `MIN_BUTTOCK_SAMPLES` (3) readings, and is scaled by the measured height. Over 30 cm: amber `SITUP_HEEL_GAP`. Never cancels a rep. No sourced hip-to-buttock offset exists, so **none is used**; with no outline the reason is `SITUP_HEEL_GAP_UNVERIFIED` why `SITUP_WHY_NO_BUTTOCK`. The page now gives the sit-up gate the **athlete's** mask (the mask list is reordered with the people when the partner was first). Frame fields: `heelSeen`, `buttockSeen`, `heelButtockPx` (replacing `heelHipPx`); trace columns `heel_buttock_px`, `buttock_seen`.
4. **Scale = the athlete's camera-measured height of this session** (`measuredHeight.js` new, `measuredHeightCm`): method code `METHOD_HEIGHT_*` (camera), recording time (`video.decl.at`) not before the session start (`state.session.startedAt`), 90 to 220 cm. A typed height (`METHOD_MANUAL_*`), another session's height, a result with no recording time and the age table are all "no scale": amber `SITUP_HEEL_GAP_UNVERIFIED` why `SITUP_WHY_NO_SCALE` (text updated in both languages). The page no longer uses `refHeightInfo` for sit-ups. `sw.js` lists the two new modules (cache name raised to v17).
5. **2a stands.** `docs/Known_Issues.md` KI-010 and `docs/MODEL_CARDS.md` section 4 record that clasped fingers, a partner holding the feet, feet in contact with the floor and the far-side elbow are not visible side-on.
6. **`docs/validation/SITUP_TRACE_PLAN.md`** written: recording on the debug build (10 to 20 sets, adults, consent, a stated mix of sets, Height first), where the CSV lands (Downloads), `adb pull`, the exact replay commands at `FLAT_TORSO_MAX_DEG` 20/24/28 and the other start values, the table command, what to report (numbers only, sample size, method), and how the values are set by 11 Dec. Never any video or photo.

## Tests first (seen failing before the round-2 code)

Written and run before any round-2 code:
- 54 tests failed, plus 2 new test files that could not load (`tests/measure/bodyOutline.test.js`, `tests/measure/measuredHeight.test.js`: the modules did not exist). The failures were in `tests/measure/situpRules.test.js` (30), `tests/situps/situp_round2_docs.test.js` (10, the documents did not exist), `tests/situps/situp_trace.test.js` (5), `tests/characterisation/situps.test.js` (3), `tests/pages/result_reasons_page.test.js` (1) and the rest of the rules tests that the generator's new field names broke.
- After the round-2 code: 63 test files, 1011 tests pass.

New or rewritten tests, by decision: push-off in degrees from the rep's own flat angle (15 not a rise at 14, a flat angle of 18 and of 4 degrees, the constant listed, `PUSHOFF_DROP_RATIO` defined, unused, "meaning to be confirmed" in TUNABLES); INCOMPLETE_REP (not counted, no foul, not named 2b in the live text in either language, audit, the reject reason, unverified); the buttocks from the mask (`bodyOutline.test.js`: either direction, another mask resolution, bytes, a gap, ragged rows, every null case; `evalSitUps` curled up, mirrored, no mask, flat, hip outside the outline, hidden heel); the scale (`measuredHeight.test.js`, and through the page: typed, other session, none); the documents and the page wiring (`situp_round2_docs.test.js`). Existing tests changed because the rules changed: the old "elbows that never reach the knees are a foul" test is replaced by the INCOMPLETE_REP tests; the 18-degree push-off test now uses the 15-degree rise; the page-level tests seed a camera-measured height in this session (`tests/helpers/situpSession.js`) instead of a bare value.

## Verification (round 2)

- `npm run verify`: green. 63 test files, 1011 tests; coverage statements 95.86%, branches 90.88%; lint, `tsc`, hygiene, `matrix:check` (622 rows) and backend (106) pass.
- Playwright `e2e/tests/pose-situps.spec.mjs` on a private port (`E2E_PORT=47471`, no `pkill`): all 3 passed; on the first full run test 3 failed at the camera start (`#vidQuality` stayed empty for 15 s, before the app's own logic), and passed on its own on rerun (the machine was loaded). The fake figure has no segmentation mask, so the spec now expects the set to be amber with `SITUP_HEEL_GAP_UNVERIFIED` why `SITUP_WHY_NO_BUTTOCK`; the seeded height is a camera-measured one (`measuredHeightResult` in `e2e/helpers/seed.mjs`).
- Not run: the full e2e set, `tools/evidence/*`, any Android build (the debug copy is still untested here).

## The "can't verify, so AMBER" list, updated (reps still count in every case)

| # | Check | Cannot be verified when | Result |
|---|---|---|---|
| 1 | Posture gate | shoulder, hip, knee or ankle not seen | frame unusable; under `MIN_USABLE_FRAME_SHARE` usable: `SITUP_FRAMES_MISSING` |
| 2 | Knees under 90 degrees | (gate needs the landmarks) | over 90: `KNEE_OVER` |
| 3 | Heel to buttocks at the start | the heel is not seen (under 30% of the flat frames) | `SITUP_HEEL_GAP_UNVERIFIED` why `SITUP_WHY_HEEL_HIDDEN` |
| 3b | same | no camera-measured height of this session for this athlete (typed, other session, age table, none) | `SITUP_HEEL_GAP_UNVERIFIED` why `SITUP_WHY_NO_SCALE` |
| 3c | same | no body outline (no mask), the hip outside it, fewer than 3 outline rows, or fewer than 3 readings in the first 3 reps while curled up | `SITUP_HEEL_GAP_UNVERIFIED` why `SITUP_WHY_NO_BUTTOCK` |
| 3d | same | seen and scaled, over 30 cm | `SITUP_HEEL_GAP` with the distance |
| 4 | 2a wrist near the head | wrist and ear seen in under 30% of the rep's frames | `SITUP_2A_UNVERIFIED` |
| 5 | 2b push-off | elbow height (elbow or floor line) in under 30% of the rep's moving frames | `SITUP_2B_UNVERIFIED` |
| 6 | 2b elbows forward | elbow-ahead-of-shoulder reading in under 30% of the moving frames | `SITUP_2B_UNVERIFIED` |
| 7 | Incomplete rep (elbows to knees) | elbow-to-knee reading in under 30% of the frames from the top of the curl | `SITUP_INCOMPLETE_UNVERIFIED` |
| 8 | 2c elbows back flat | no elbow or floor reading in the last 400 ms of the rep | `SITUP_2C_UNVERIFIED` |
| 9 | Not capped (cannot be seen at all) | clasped fingers, feet held, feet in contact with the floor, the far elbow | KI-010; no cap, the assessor checks |

## Owner decisions: status

Closed by the decisions of 8 Dec: 1 (2b reading: replaced by the degree rule), 2 (elbows not forward kept; knees became INCOMPLETE_REP), 3 for the basis (buttocks), 4 (scale), 5 (2a stands, recorded). **Still open or new:**
- **`PUSHOFF_DROP_RATIO` meaning**: to be confirmed by the teammate (unused until then).
- **The buttocks from the outline is a method of ours, not measured against anything.** It is read at the hip rows while curled up, so it needs the athlete to reach the top of the curl in the first 3 reps and needs the segmentation mask to be good side-on; where the outline joins the back and the floor it can read short. Until the plan's tape comparison is done the distance is indicative; amber only. The two handbook limits (knee under 90 degrees and heel within 30 cm) still pull against each other at ordinary proportions: expect `SITUP_HEEL_GAP` on many real sets.
- Decisions 6, 7, 8 of round 1 (the 20-degree flat limit, when 2c is read, how "debug build" is known) are unchanged and still open; the trace plan is how 6 and 7 get settled.

## Not done / limits

- No Android build; `copyDebugWebApp` is still untested. No real data: every threshold, the 15 degrees, the outline method and the Hindi are unverified.
- `docs/validation/SITUP_TRACE_RESULTS.md` does not exist yet (it is the output of the validation the plan describes).
- `index.html` citations of other matrix rows were still not re-pointed.

---

# Round 3 (senior review `02-senior.md`, round 1: CHANGES REQUIRED)

Every finding is answered below. Tests were written first and seen failing (the run before the code showed 10 failing tests across the rules, trace, hygiene, documents and measured-height files, `scaleFromLegPx` missing, and the foul-code table of `tests/core/core_reasons.test.js` failing once `SITUP_ALL_INCOMPLETE` was marked a foul). After the code: `npm run verify` green (63 files, 1027 tests; coverage statements 95.87%, branches 90.79%), `pose-situps.spec.mjs` 3 of 3 on `E2E_PORT=47471` (no `pkill`).

## MAJOR

**1. `SITUP_ALL_INCOMPLETE` uses an attempt.** The catalogue entry is `{ foul: true }`, so `rejectKind` is `"foul"` (it comes from the catalogue; I added no separate `rejectKind` code, so there is no dead one to remove). The test at `situpRules.test.js` (the INCOMPLETE_REP block) now expects `"foul"` and `CATALOGUE.SITUP_ALL_INCOMPLETE.foul === true`; the pinned list of foul codes in `tests/core/core_reasons.test.js` includes it. "Free retake" is gone from this file (round 2 item 2), the matrix (K-9.7 says it uses the attempt) and the docs (grep: no other mention). `REP_INCOMPLETE` stays out of `fouls` (the live FOULS bar and the report's rule fouls are unchanged); only the set-level rejection uses the attempt.

**Exact merge instruction for `job/attempts`** (its `ios/iphone-pwa/src/protocol/rejections.js`, table `REJECTION_CLASS`, next to `SITUP_ALL_FOULED`): add
```
  SITUP_ALL_INCOMPLETE: "athlete_foul",     // Test 9: the athlete did not complete a single sit-up (elbows never reached the knees)
```
`job/attempts` treats an unknown rejecting code as using an attempt and its table test fails until the code is listed, so this line is required for that test to pass after the merge. Also on the merge: `SITUP_NO_CYCLE` stays `technical` there (unchanged by this job).

**2. `SITUP_HEEL_GAP` text.** English "Heels {gapCm:1} cm from the buttocks at the start (over {limit} cm), flagged; the sit-ups still counted"; Hindi "एड़ियाँ नितंब से {gapCm:1} cm दूर" (NEW-HI kept). Test renders 30.4 in both languages: it must show "30.4", the buttocks word and not "hip"/"कूल्हे".

## MINOR

**3. Survivors killed, run reset.** New tests with frames built from explicit blocks (the torso is smoothed over 3 frames, noted in the test): `PUSHOFF_MIN_FRAMES` (2 planted frames: no foul; 3: foul), the run must be in a row (planted frames separated by a dip under the 15-degree rise: no foul), the baseline is the rep's own (rep 1 rests at 4 degrees, rep 2 at 18; planted at 18 + 14: no foul, at 18 + 16: foul), and `GAP_REPS` (readings of 400 px during the third rep make the set amber, readings after the third rep do not). The code now sets `pushRun = 0` when the rise falls under `PUSHOFF_TORSO_RISE_DEG` (the senior's (d)). `GAP_REPS` is exported and in `SITUP_THRESHOLDS` (so a replay can vary it) and has its TUNABLES row. I re-ran four mutants on `situpCounter.js` against `situpRules.test.js`: `PUSHOFF_MIN_FRAMES` 3 to 1 (2 tests fail), `GAP_REPS` 3 to 1 (1), baseline not reset at the rep end (1), run not reset on a dip (1): all killed.

**4. "PUSHOFF_DROP_RATIO is unused"** now reads the code: outside comments the name occurs once in `situpCounter.js` (its definition) and in none of `situps.js`, `bodyOutline.js`, `migrate.js`, the trace module, the replay tool or `index.html`.

**5. Hygiene and wildcards.** `releaseCopyProblems` now reads every quoted pattern of the `include(...)` and `from(...)` calls of `copyWebApp` and refuses one that names `debug` or, read as an Ant glob (`globMatches`), would match `debug/situpTrace.js` or the folder `debug`: tested for `"**"`, `"*"`, `"**/*"`, `"**/*.js"`, `"d*/**"`, `"debug"`, `"debug/situpTrace.js"`, `"**/situpTrace.js"` (all refused) and for the real lists (`"src/**"` and so on, `"*.html"`: accepted). `app/BUILD.md` release steps now include `node ../tools/release/hygiene.mjs --require-apk`.

**6.** `docs/VALIDATION.md` example uses `--set PUSHOFF_TORSO_RISE_DEG=20`; `tests/situps/situp_trace.test.js` `parseSets` example uses a real name.

**7. `docs/validation/SITUP_TRACE_PLAN.md`.** Everything lives under `validation_work/` (traces, `out/`, `truth.csv` outside `traces/`); `.gitignore` lists `validation_work/` and `situp_trace_*.csv`, and `hygiene.mjs` `missingIgnores` requires both (tested). The loop reads only `situp_trace_*.csv`. One shell function, `replay_sweep NAME v1 v2 ...`, then one call per threshold (no editing). I first wrote the loop with `VALUES="20 24 28"` and `for v in $VALUES`; running it showed that **zsh (the macOS default) does not split an unquoted variable**, so the plan now uses `"$@"` (a test forbids the old form). **Proof, run by me:** I made three synthetic traces (clean 22 reps, hands off the neck, elbows not reaching the knees) with the app's own `traceRow`/`traceCsv` (with the BOM the app writes), a `truth.csv`, and ran the plan's function and all six calls in both `bash` and `zsh`: 66 output files each (the expected (3+5+4+4+3+3) values x 3 traces), no `FAILED`, and the table command printed `clean,22,22,0,GREEN`, `hands_off,0,0,0,RED,SITUP_ALL_FOULED`, `incomplete,0,0,0,RED,SITUP_ALL_INCOMPLETE`. Nothing of `validation_work/` appeared in `git status`; I deleted the folder afterwards. The `adb` commands could not be run here (no phone).

**8. The trace header no longer carries the height.** It is `# window_sec=45 go_ms=0 cm_per_px=0.2019`; `ref_height_cm` is gone from the writer, the parser, `situp_replay.mjs`, the plan and the tests (a test checks the file has no word "height"). `scaleFromLegPx(rows, refHeightCm)` (in the trace module) computes the scale once, from the measured height and the median leg length in the rows, rounded to 4 digits. Honest limit, now stated in the plan and in `docs/VALIDATION.md`: `leg_px` is in the file, so `cm_per_px * leg_px / 0.475` gives back a height estimate; the file is not anonymous, so it is kept private (not on shared drives, not in git, deleted after the values are set). The earlier claim "no personal data" is removed.

**9. `measuredHeightCm`.** `result.valid !== true` returns null (fails closed; tests: missing `valid`, `"yes"`). **Owner decision needed (new):** `METHOD_HEIGHT_DISTANCE` ("assumes the camera distance, unvalidated", amber `HEIGHT_NO_REFERENCE`) is accepted as camera-measured, as the senior noted; it is the weakest of the four height methods. Options: keep (built); accept only A4, WALL and TAPE. Recommendation: keep for the pilot (it is the only scale most athletes will have without a reference) and read how often the heel gap rests on it. **Note for the merger:** the page reads `state.results[cellKey(athlete.id, "height")]` and needs its `valid === true`, `method.code`, `video.decl.at` and `value`. After the `job/attempts` merge ("the latest value stands" for Height) check that this still returns the latest Height result with its `video.decl.at` and `valid: true` (a result stored by the new attempts code must keep those fields), and re-run `tests/situps/situp_round2_docs.test.js`, `tests/characterisation/situps.test.js` and `pose-situps.spec.mjs`.

**10. No raw token in the report line.** An unchecked rule is stored in the audit as a catalogue code (`SITUP_CHECK_2A`, `SITUP_CHECK_2B`, `SITUP_CHECK_2C`, `SITUP_CHECK_INCOMPLETE`, parts in English and Hindi, NEW-HI) and rendered with `{rules:code: ; }`; the internal label for the elbow-to-knee check is `"incomplete"` (not `"knees"`). English: "could not be checked: rule 2a (hands behind the neck); whether the elbows reached the knees"; the Hindi test checks that no Latin word is left.

## NIT

11. **Method notes** (for `SITUP_TRACE_RESULTS.md`): the rear-most outline edge reads longer than a heel-to-seat distance (biases toward amber); the distance is in the frame plane; `MIN_BUTTOCK_SAMPLES` 3 is low (30% is used elsewhere): all noted in TUNABLES / this file, no change. **`LEG_SEGMENT_SHARE` source check:** the only source in the repository is a comment in `index.html` (line 2889, "Winter 2009"); no table is there and I did not look anything up online. From the standard segment table as I know it (thigh 0.245 plus leg 0.246 of height) the sum is 0.491, 3% above 0.475, so the distance reads about 3% short (a gap over 30 cm is flagged a little late). I did not change it (the broad jump shares the number); TUNABLES now says "source to be re-checked", for the owner.
12. The flat-baseline note (median of the last 30 flat frames includes lowering frames; with little rest it reads high, a missed foul never a wrong one) and the `down`/`up` double count of the top frame are in TUNABLES as a note; no code change.
13. Fixed: the stale "hip landmark" comment (`situpCounter.js`), `heelHipPx` in `situps.js`, the TUNABLES `PUSHOFF_MIN_FRAMES` row ("Same as `PUSHOFF_TORSO_RISE_DEG`"); added rows for `GAP_REPS` and `MIN_HEIGHT_CM`/`MAX_HEIGHT_CM`.
14. Noted: with "debug = the module is present", any PWA served from the repository folder (the iPhone PWA test server, the e2e server) writes a trace download on every sit-up attempt; only the release APK is trace-free (proved by hygiene). `probe.html` and `a4_marker.html` are copied into the APK but are not in hygiene's `web` list (older gap, not from this diff, not changed).
15. Merge notes for the orchestrator: `sw.js` `CACHE` is v17 and its `MODULES` line has the two new modules (other jobs touch both: take the higher number and keep all modules); `KI-010` in `docs/Known_Issues.md` may collide with another job's entry (renumber); the `reasons.js` and `index.html` changes are in this job's own blocks; `.gitignore` gets three lines at its end; `docs/TUNABLES.md` has this job's "Sit-ups" section; the `SITUP_ALL_INCOMPLETE` line for `job/attempts` is in MAJOR 1 above.

## Owner decisions: status after round 3

Open: `PUSHOFF_DROP_RATIO` meaning (teammate); the heel check's buttocks-from-outline method (not compared with a tape); the two handbook limits pulling against each other; round-1 decisions 6 to 8; **new:** accept `METHOD_HEIGHT_DISTANCE` as the scale or not (MINOR 9); the `LEG_SEGMENT_SHARE` source (NIT 11). Closed: see round 2 and MAJOR 1 (an all-incomplete set uses the attempt, by the owner's attempts rule).
