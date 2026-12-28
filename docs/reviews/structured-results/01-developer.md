# 01-developer: structured results (KI-006, KI-007, KI-008)

**Branch:** `job/structured-results` (commit 683e8b9, base 9b98904). **Written by:** the orchestrator from the report of the general-purpose agent that did the work (it ran before the review chain existed, so there is no developer-agent file for this task). **Verify on the branch:** `npm run verify` exit 0: Vitest 831 passed in 56 files, tsc and eslint clean, hygiene and matrix check passed, backend pytest 106 passed. Playwright (camera-sprint, camera-location, camera-kill, camera-quality, pose-jump, pose-situps, main-path, coach-order, network-guard) passed in the agent's runs; camera-sprint (en) rejected once on its first cold start and passed on rerun (CPU contention flake, seen before).

## Task and requirement IDs
- Every amber or red result carries at least one structured reason code (owner decision 3 Dec; CLAUDE.md engineering standards). KI-006: the vertical jump without a tape reference had none.
- Results are stored as structured data, never as display text; translation only at render time (KI-007). Migrate stored records. Pilot CSV exports codes plus an English label.
- KI-008: the live sit-up count as text with `aria-live`.
- Matrix rows: CN-8.2.2 (confidence signals reduced accuracy), S-ERR.2 (messages in both languages), S-ERR.3, S-I18N.1 to S-I18N.3. **The matrix rows were NOT updated in this commit** (a miss against CLAUDE.md; to be fixed before merge).

## What changed
- **Stored shape (resultSchema 2):** `{valid, value, unit, confidence, reasons:[{code, params?}], method:{code, params?}|null, audit:[{code, params?, valid, rule?}], rejectKind, legs, kneeDeg, fouls, meta, video, declaration, photo, attemptsHistory, legacy?}`. `method` text and `audit[].label/detail` are no longer stored. Reasons are empty when green and at least one when amber or red; each reason is the exact negation of its band condition, so no band or measurement value changed.
- **Catalogue** `ios/iphone-pwa/src/core/reasons.js` (new, 281 lines): 145 codes with English and Hindi (29 posture-gate codes, about 55 rejections, 28 reasons, 20 methods, 15 audit lines, 11 sub-phrases); `renderReason/Audit/Method/Reasons`, `englishLabel`, `withReasons`, `rejectKindOf`, `foulCode`, `finishWhyCode`; templates `{n}`, `{n:2}`, `{x:pct}`, `{x:mmss}`, `{x:code}`, `{list:2: + }`.
- **Migration** `ios/iphone-pwa/src/core/migrate.js` (new, 405 lines): `migrateResult`, `migrateState` at state load and for every `attemptsHistory` entry. Known caps, methods, notes, rejections (English and Hindi) and audit lines are parsed; anything unreadable is kept under `legacy` with the reason `LEGACY_TEXT`; never an invented reason.
- **Page** `index.html`: `rejected()`, `computeAttemptResult(Core)` for all nine tests, `shortWhy`, `adaptResult`, the sit-up foul list, `saveManual`, `buildSyncBatch`, recRow/saved/sheet screens, state load; 24 `fail()` sites now carry a `gate` code (2 more in `situps.js`). Amber reasons show on the saved screen (`#savedWhy`), the tap sheet and the report-card row.
- **Pure modules:** `limits.js`, `confidence.js`, `videoQuality.js` return reasons; `situpCounter.js` returns structured results and sets `rejectKind`; `sprintFinish.js` adds `finishAudit`.
- **Pilot CSV** (`pilotCsv.js`): `reject_reason` replaced by `reason_codes` (semicolon-joined) and `reason_labels` (short English); `tools/validation/agreement.mjs` reads either; `docs/PILOT.md` updated.
- **Sync** (`src/export/syncText.js`, new): sends the English `method` and `audit` text as before and adds `reasons` (at most 20) and the audit lines' `code`, `params`, `rule` (accepted by the backend schema).
- **KI-008:** `#liveRepCount` (`role="status"`, `aria-live="polite"`, "REPS n · FOULS n"), written only when it changes; the canvas drawing stays.
- Also: `sw.js` caches the new modules (cache v16), e2e helpers and specs, `tools/evidence` and `tools/adb/webview_smoke.mjs` seeds, `docs/Known_Issues.md` (KI-006, 007, 008 marked fixed).

## Tests
`tests/core/core_reasons.test.js` (every code has English and Hindi, well-formed placeholders, renderers), `tests/core/core_migrate.test.js` (representative old records), `tests/pages/result_reasons_page.test.js` (the KI-006/007 gate: every path through the page scorer has a code, params fill every placeholder, no display text stored, source check against new un-coded `confidence`/`rejected(` sites), `tests/pages/result_language_page.test.js` (en, hi, en re-render of a saved result). Existing text-based tests moved to code assertions. Playwright: language switch changes the report card, PDF area and rep list (pose-situps); reason codes asserted (pose-jump, camera-sprint).

## Known limits and things I was unsure about
- Several old texts were merged: the "phone moved" rejection of sprint, shuttle and 800 m is one code `PHONE_NOT_STEADY`; `NO_START` one text. `HAND_HELD` was reworded ("result may be less accurate"), because the old text was wrong for the ball. The "REJECTED — / FOUL —" headlines are no longer stored or shown (foul status is `rejectKind`).
- 75 new Hindi strings (`grep NEW-HI ios/iphone-pwa/src/core/reasons.js`) are written by the model and **not reviewed by a native speaker** (KI-005, before the 9 Dec freeze).
- The short-clip toast in `index.html` is still inline text, not from the catalogue.
- Broad jump can be green with a `calib` object that has no `cmPerPx`, falling back to the athlete's height with no reason (same as the old band logic; left unchanged, flagged).
- `src/core` and `src/export` have no coverage gate.
- The migration of real, old, on-device records has not been tried on a phone (only on representative records in tests).
- Matrix rows not updated (see above).

---

# Round 2 (after 02-senior.md: CHANGES REQUIRED, 2 MAJOR)

Worktree `/Users/harshitharp/bfa-structured-results`, branch `job/structured-results`. Requirement IDs covered: CN-8.2.2, S-ERR.2, S-ERR.3, S-I18N.1 to S-I18N.3 (the job's rows), plus every row the review listed for M1 (below). No band, threshold or measured value was changed; every limit keeps its value and now has one name.

**Verify on the branch after round 2:** `npm run verify` exit 0: Vitest 864 passed in 57 files (831 in 56 before), tsc, eslint, hygiene, `matrix check passed` (622 rows: Done 122, Partly 357, Missing 99, Deferred 4, N/A 40), backend pytest 106 passed, coverage 97 %. Playwright `main-path` (6 runs, both languages, both coach orders, offline) and `pose-situps` (3 runs, including the live count and the language switch) run by me after the change: 9 passed. The other specs were not re-run.

## M1 (MAJOR) matrix rows updated, stale line citations re-pointed
- `docs/matrix/requirements.json` edited, `npm run matrix` run (`docs/REQUIREMENTS_MATRIX.md` re-rendered). Rows changed: CN-8.2.2, S-ERR.2, S-ERR.3, S-I18N.1, S-I18N.2, S-I18N.3 (Missing to Partly), K-0.9, K-10.7, CN-6.2.1, K-3.13, K-3.8, K-5.4, K-4.7, K-4.2, K-8.4, K-9.4, U-ANS.17, K-9.16, U-ANS.24, K-9.10, K-9.17, CN-6.1.RC-3, CN-6.3.4, CN-8.2.1, R-C27, CN-6.3.1-ENFORCE-MIN, R-C10, S-PILOT.1, S-PILOT.2, S-TEST.4, U-RPT.11, CN-6.1.RC-7, and S-CONST.1 (not on the review list, but this round names the band limits).
- Every `index.html:line`, `situpCounter.js:line` and `situps.js:line` citation of those rows was re-pointed to the code the row is about, by reading the file (anchor and current line checked for each; none was trusted from the old number). Many of the old lines were already wrong at the base commit, not only after this job: the check never caught them.
- Statuses: unchanged except S-I18N.3 (Missing to Partly: a test now fails the build when a catalogue code has no Devanagari Hindi; it covers the catalogue only). S-ERR.3: this round adds the migration-failure log (m1), so the row says exactly that and that the other failure paths were not re-checked. No row was moved to Done.
- Wording that the review said was untrue was replaced (the "10 audit detail strings", the local `mmss` helper, "tested for sit-ups, not for the other tests", "no test" for the report card language), and new test titles were added to the rows that name tests.
- Note on the problem: `tools/matrix/matrix.mjs` (header comment) and `docs/matrix/TIERS.md` (new section "Code citations in a row") now say that `matrix check` proves only that a cited line exists, not that it holds the code, and that citations must be re-checked and re-pointed in the same commit after code is moved. I did not add an automatic check (the task asked for the note); an automatic one would need an anchor per citation, see "not done".

## M2 (MAJOR) migrate.js keeps scale, off-wall and posture of old height records
- `parseAuditLine` (Standing Height branch) now returns an array: `AUDIT_HEIGHT`, then `AUDIT_HEIGHT_SCALE {scale}` when the old line had a scale source, `AUDIT_HEIGHT_OFF_WALL {cm}` when it had an off-wall correction (regex now also takes a negative number), and `AUDIT_HEIGHT_POSTURE_UNVERIFIED {valid:false}` when it had the posture phrase (a new capture group; `build` moved from group 9 to 10). `valid` comes from the old line. `readAudit` spreads an array. A rejected height keeps the same lines.
- Tests (`tests/core/core_migrate.test.js`): all three present (exact lines, and the words contain the scale, "12 cm off the wall" and "Posture not verified"); each part on its own; a rejected height. Property test: for every kind of recognised old audit line (height with or without scale, off-wall and posture; sit-and-reach; the three timings; the finish; landing; a jump; the broad jump; a sit-up rep; manual) the numbers the generator wrote are all found in the migrated audit, and the line is recognised (no `legacy`). Checked that the tests fail on the old code path (off-wall number is not found).

## m1 guard per record; m2 copy of the old state
- `migrateState(st, onError)` goes through `migrateOne` for each result and each `attemptsHistory` entry: `try { migrateResult }` and on error calls `onError({key, message})` and keeps the record through `keepAsLegacy`: all its fields, `method` (LEGACY_TEXT when it was valid, else null), `audit: []`, `reasons` (`[]` if GREEN, else LEGACY_TEXT) and `legacy: {error: true, method?, audit?}` with the old words. A null in the old audit list is not kept (it holds nothing, and `syncAttemptText` would throw on it). The page passes `e => logEvent("error", "MIGRATE_RESULT_FAILED", e)` (key like `1:height` or `1:height#2`, and the message: no personal data). Tests: `audit:[null]` (migrateResult itself throws; state keeps, marks, reports, still syncs and renders), green and red variants, `attemptsHistory:[null]` and a throwing entry, `results:{k:5}`, no `results`, no callback, and the page wiring.
- m2: `legacyBackupDecision(raw, parsed)` ("keep", "too-large" or "not-needed"; pure) and the constants `LEGACY_BACKUP_KEY = "sai_ios_state_v5_schema1"` and `LEGACY_BACKUP_MAX_CHARS = 600 000` (own design value, `docs/TUNABLES.md`, section "Migration of stored results"). At start-up the page writes the raw old text to the second key once (not over an existing copy), before `persist()` can run; a skipped copy logs `MIGRATE_BACKUP_SKIPPED`, a refused one `MIGRATE_BACKUP_FAILED` and the app goes on. Decision documented in `docs/Known_Issues.md` KI-009 (what is kept, why limited, nothing reads it, remove it in the release after the first real-phone run). Tests: the three decisions, the exact size limit, and the order in the page source.
- Not done as part of this: the copy is never removed (by design, "later release").

## m3 named constants, one for the band, the reason and the migration
- New `ios/iphone-pwa/src/measure/bands.js` (pure, cached in `sw.js`): `HEIGHT_GREEN_SPREAD_CM` 3.5, `HEIGHT_VALID_SPREAD_CM` 5, `HEIGHT_GREEN_ROLL_DEG` 10, `GREEN_FRAME_MS` 40, `GREEN_MAX_GAPS` 6, `GREEN_MIN_START_RATIO` 1.5, `BALL_GREEN_FRAME_MS` 45, `SITREACH_MIN_EXCURSION_CM` 5, `VJ_CROSS_MAX_CM` 25, `VJ_CROSS_MIN_CM` -12, `BJ_TRAVEL_MIN_RATIO` 0.65, `BJ_TRAVEL_MAX_RATIO` 1.05. Each has a comment naming its source: our own design, first guesses moved unchanged, with a row in `docs/TUNABLES.md` ("Result bands", all "tune from pilot"; I wrote only what is true: no rationale was invented). The vertical-jump cross-check and the broad-jump travel check are now two pure predicates there (`crossCheckAgrees`, `travelAgrees`), called by the band and by the reason, so they cannot differ.
- `index.html` (`computeAttemptResultCore`, `ballAnalyze`) and `migrate.js` use the constants (the sit-up angles in `migrate.js` now come from `situpCounter.js`: `KNEE_AMBER_DEG`, `FLAT_TORSO_MAX_DEG`, `FLAT_HIP_MIN_DEG`, `TOP_TORSO_MIN_DEG`). A test fails if a bare copy of any of them returns in the page or in `migrate.js` (regexes on the source), and another proves `migrate.js` writes the same numbers as the constants. The TUNABLES "to do" list was updated.

## m4 boundary tests (`tests/pages/result_reasons_page.test.js`, new block)
On the limit: green with no reason; just past: amber with exactly the one reason. Covered: height spread 3.5 and 5 (valid or not), head roll 10, 30 m frame time 40, gaps 6, start ratio 1.5, camera shake `HANDHELD_PCT`, 800 m frame time, ratio and shake, shuttle shake (always amber), ball frame time 45 (frames 45 ms apart, exactly) and shake, side-on share exactly `MIN_SIDE_ON_SHARE` (147 of 210 frames) and one frame fewer, the vertical-jump cross-check and the broad-jump travel rule (exact on each limit through the pure predicates, and inside/outside through the page). The analysis numbers of the timed tests are set through a thin wrapper around the real analysers so that they can sit exactly on the limit. Mutation check: I changed `<=` to `<` (and `>` to `>=`) in the band of each of six of these limits; the tests failed each time. Limit of the test: the cross-check and travel limits are exact through the pure predicate but only "well inside / well outside" through the page, because synthetic frames cannot hit a float exactly.

## m5 rounding
- Templates in `reasons.js` (English and Hindi): `SHORT_CLIP` seconds `{seconds:2}` (minutes `{minSec:0}`, a whole number), `FRAME_TIME_HIGH` `{frameMs:2}`, `START_SIGNAL_WEAK` `{ratio:2}`, `HEIGHT_SPREAD` `{spread:2}`, and the same pattern in `HEIGHT_HEAD_ROLL` (`{roll:2}`) and `HEIGHT_UNSTEADY` (`{spread:2}`), which had the same defect. Visible change: a short clip now reads "8.00 s recorded, under the 15 s minimum" (5 test expectations updated for the text, not weakened).
- The stored number is also rounded away from the limit (`ceilTo` for a value over a maximum, `floorTo` for a value under a minimum, new in `core/numeric.js`; used for the reason params only, never for the band), so 3.504 is stored as 3.51 and reads "3.51 cm, over the 3.5 cm". Property tests in `tests/core/core_round_past.test.js`. Float differences beyond the 12th significant digit are not counted as past the limit (documented in `numeric.js`).
- Same pattern left alone: `KNEE_OVER` (`{kneeDeg:0}` against `{limit}`) and `SITREACH_KNEES` (`{kneeDeg:0}`, "must stay >=165"): a knee of 90.4 would read "90 degrees (over 90)". Listed under "not done".

## N2 Hindi
- The 16 codes whose Hindi is a new join of an old headline and detail are now marked `// NEW-HI`: `TOO_CLOSE`, `TOO_FAR`, `PHONE_NOT_STEADY`, `NO_START`, `TIME_NOT_REALISTIC`, `TIME_NOT_REALISTIC_RUN`, `BALL_DISTANCE_NOT_REALISTIC`, `VJ_PHONE_MOVED`, `SITUP_NO_FRAMES`, `GATE_SITUP_SIDE_PROFILE`, `GATE_SITUP_STANDING`, `FOUL_2A`, `FOUL_2B_PUSHOFF`, `FOUL_2B_PARTIAL`, `FOUL_2B_KNEES`, `FOUL_2C`. `grep -c "def(.*NEW-HI" ios/iphone-pwa/src/core/reasons.js` now gives 90 of 145 codes. (The earlier "75" counted a comment line and the 74 definitions then marked; 74 + 16 = 90.)
- For the native reviewer (wording NOT changed by me), counted on the Hindi templates of `reasons.js` and on the page:
  - "नतीजा / नतीजे" (result) is used in 17 catalogue codes (`SHORT_CLIP`, `FRAME_RATE_LOW`, `POSE_ON_CPU`, `VIDEO_BELOW_REQUIRED`, `NO_TAPE_REFERENCE`, `NO_TAPE_REFERENCE_AGE`, `HAND_HELD`, `FRAME_TIME_HIGH`, `TRACKING_GAPS`, `START_SIGNAL_WEAK`, `LAPS_UNEVEN`, `SHUTTLE_LINES_UNVERIFIED`, `HEIGHT_NO_REFERENCE`, `HEIGHT_SPREAD`, `HEIGHT_HEAD_ROLL`, `SITREACH_NO_REFERENCE`, `MANUAL_OVERRIDE`) and in 5 lines of the page; "परिणाम" is used in 0 catalogue codes and in 16 lines of the page (the `TX` screen text). One word should be chosen.
  - "cm" (Latin) appears 50 times in 24 catalogue codes; "सेमी" appears 7 times in 6 codes (`GATE_STAND_AT_MARK`, `GATE_HEIGHT_OUT_OF_RANGE`, `GATE_FEET_BLOCKED`, `GATE_NO_PERSON_NOTE`, `GATE_NO_PERSON`, `SITREACH_SITTING_STILL`, all old strings); the page has "सेमी" in 13 lines and "cm" after a number in 142. One unit spelling should be chosen.

## Not done this round (each becomes a task)
- **m6** `calib` without `cmPerPx` gives green with no reason: making the band and reason use one predicate is a band change the owner must accept.
- **m7** `SITREACH_KNEES` merges "knee bent" and "knee lifted": needs two codes and Hindi text; a content change, after the Hindi review.
- **m8** a sit-up rep with two fouls shows only the first rule number in the rep list: a display change in the rep list and report card; not asked for this round.
- **m9** golden old records generated by the scorers at 9b98904: needs a script run against the old commit and fixtures; not asked for this round.
- **m10** `docs/LLD.md`, `docs/API_Spec.yaml`, `backend/app/schemas.py` `AuditItem` and a backend test for the audit fields `code`, `params`, `rule`: backend and contract work; not asked for this round.
- **N1** dead code (`void amber`, `void _m; void _a`, redundant clause at `migrate.js:35`, unreachable pattern at `:205`, unused `_label`/`_hint` in `fakePose.mjs`, `handsChecked` in the page): cleanup, deliberately untouched here so this round's diff stays on the findings.
- **N3** unrounded floats in `params` (`ankleCm`, `flightMs`, `kneeDeg` per rep and others): storage size, separate from the reason rounding done under m5.
- **N4** `adaptResult` builds "All n attempts rejected: why" by concatenation: move into the catalogue when the Hindi review happens.
- Also (found this round): `KNEE_OVER` and `SITREACH_KNEES` show a knee angle at 0 decimals next to its limit (see m5); an automatic matrix check that a cited line still holds its anchor text (round 2 added only the note).

## Unsure about
- The size limit of the state copy (600 000 characters) is a guess: the real size of a state on a phone has not been seen. It is logged when exceeded, so the first run on the Narzo will tell.
- Rounding the stored reason numbers away from the limit changes the stored number by at most 0.01 against what the band saw; the band and the measurement are untouched.

---

# Round 3 (after 03-cto.md: NOT APPROVED, conditions C1 to C4, and T5)

Requirement IDs: U-DP.3, CN-7.1.2 (withdrawal deletes everything), S-ERR.3 (failures are logged), CN-8.2.2 (the band/reason tests). No band or measurement value changed (the bands in `computeAttemptResultCore` and `bands.js` are untouched). Regression tests were written first for each bug and seen to fail before the code was written.

**Verify:** `npm run verify` exit 0: Vitest 887 passed in 58 files (864 in 57 before), tsc, eslint, hygiene, `matrix check passed` (622 rows), backend pytest 106 passed, coverage 97 %.

## C1 removing an athlete deletes the copy of the old state
- New `ios/iphone-pwa/src/storage/stateSave.js` (pure apart from the storage it is given; cached in `sw.js`): `dropLegacyBackup(storage, key, log, why)` deletes the whole copy and checks it is gone; a delete that throws, or that leaves the copy, is a failure (log `MIGRATE_BACKUP_DROP_FAILED`, message only). A drop that worked logs `MIGRATE_BACKUP_DROPPED` with `{why}` and no personal data.
- `removeAthlete` (index.html) drops the copy FIRST, before the recordings or the athlete are touched. If that fails it returns with a bilingual toast ("Could not delete the saved copy of the old data, so nothing was removed" / Hindi) and removes nothing, so the confirm text "This deletes the athlete's results, signed consent, videos and photos from this phone" stays true. Any athlete's removal deletes the whole copy (it is a temporary safety net), as the CTO asked.
- Tests (`tests/storage/state_save.test.js`, driving the page's own `removeAthlete` through the legacy loader with a fake storage and fake `VDB`): copy gone, then recordings, athlete and results removed; copy cannot be deleted: nothing removed (athlete, results, recordings, copy all stay), one toast, only `MIGRATE_BACKUP_DROP_FAILED` logged; the toast has Devanagari; no copy (fresh install): removal as before and nothing logged; the log holds no athlete name. Mutant check: `if (false) return toast(` in place of the drop check makes the tests fail.
- KI-009 (`docs/Known_Issues.md`), U-DP.3 and CN-7.1.2 (matrix evidence, code now points at `removeAthlete` and `stateSave.js`, the two new test titles added) updated in the same commit. KI-009 now also says: "Any future erase or reset action must remove the copy too", and its date is 2 Dec.

## C2 persist() cannot blank the app
- `saveState(storage, {stateKey, backupKey, json, log})`: tries the save; on an error drops the copy (if there is one), logs `MIGRATE_BACKUP_DROPPED` with `why: "storage_full"`, tries once more; never throws and returns `{ok, droppedBackup, error?}`.
- `persist()` in the page uses it. A failure that remains: `STATE_SAVE_FAILED` (message and size, no personal data) logged once per run of failures, and a bilingual toast ("Could not save on this phone: storage is full. Free some space; nothing more is saved until then.") set on `VW.toast` directly (not through `toast()`, which calls `render()` and so `persist()` again: that would loop), at most every `SAVE_TELL_AGAIN_MS` = 30 s (`createSaveWatch`, own design value, `docs/TUNABLES.md` "Saving the state"). `render()` goes on and draws the screen.
- Tests: fake storage with a quota and a `QuotaExceededError`: the module (full storage drops the copy and the retry works; still full after the drop; full with no copy; the copy cannot be deleted), and the page's own `persist()`: with a storage that always throws, three calls do not throw, one `STATE_SAVE_FAILED`, the toast is set (English and Hindi); with a copy and a small quota the copy is dropped and the state saved with no message; a failure after a recovered one is told again. Mutant check: replacing `saveState(...)` in `persist()` by a bare `setItem` makes the tests fail.
- S-ERR.3 evidence updated.

## C3 test holes closed (tests only)
- `tests/pages/result_reasons_page.test.js`: the 3.501 cm height case now asserts `confidence === "AMBER"` and exactly `["HEIGHT_SPREAD"]`. New test for `SITREACH_MIN_EXCURSION_CM` through the page: a reach of exactly 5.0 cm is a result (stored excursion 5.0, no reason); 4.99 cm is rejected as `SITREACH_SITTING_STILL`, `rejectKind` "nothing", with `minCm` 5.
- Mutants, each made in the page and each failing the suite: band on the rounded spread (`Number(spread.toFixed(2)) <= 3.5`); `excursion <= 5` (instead of `<`); `excursion < 5 - 0.5`; excursion rounded to one decimal before the comparison. The earlier six boundary mutants still fail. So the sentence in `bands.js` and TUNABLES that each limit is pinned on its edge is now true (the cross-check and travel limits are pinned exactly through their pure predicates and inside/outside through the page, as stated in round 2).

## T5 the copy is written only when there is something to recover
`legacyBackupDecision` returns "not-needed" unless at least one result of the old state is an object that is not already schema 2; only then "keep" or "too-large". Tests first (`state_save.test.js`): no results, empty results, no `results` key, results already structured, results that are not objects: "not-needed"; one schema-1 result: "keep"; a too-large state with nothing to migrate is "not-needed", not "too-large".

## C4 the full Playwright set (`npm run e2e`, 28 tests in 9 spec files, run twice on this commit's code, plus reruns)
| Spec | Run A (full) | Run B (full) |
|---|---|---|
| camera-kill (2: en, hi) | pass | pass |
| coach-order (2) | pass | pass |
| main-path (6: online en/hi x two orders, offline en, offline hi) | 5 pass, **offline hi FAILED** (the result of the 800 m attempt was not yet in the stored state when the test read it: `endurance_run` key missing) | pass |
| network-guard (2) | pass | pass |
| camera-location (3) | pass | pass |
| camera-quality (2) | pass | pass |
| camera-sprint (2: en, hi) | pass | pass |
| pose-jump (6) | pass | pass |
| pose-situps (3) | pass | **2 FAILED**: "7 clean reps (hi)": the capture screen showed "camera access is off" (the fake camera permission was not granted at that start), `#btnRecToggle` never appeared; "hands off the neck (en)": the 45 s set had not stopped after 90 s (the snapshot shows 36 s elapsed at 1066 frames, REPS 8, FOULS 2) |
Baseline (from the coordinator's runs, added in round 4): on `dev-hemanth` without this branch, pose-situps '7 clean reps (hi)' failed 1 of 3 runs alone (at the cue-words assertion), and it passes 3 of 3 alone on this branch, so it is a pre-existing flake, not caused by this branch.
Totals: run A 27 of 28 passed, run B 26 of 28 passed. Reruns of the failed specs on the same code: `main-path` 6 of 6 passed three times in a row; `pose-situps` 3 of 3 passed. No spec was changed, skipped or loosened. I cannot say from this that the failures are only environmental: the three failures are different in each run, none touches the code of this round (the failures are a result not yet stored, a fake-camera permission screen, and a set that ran slower than the wall clock), the same specs passed in round 2 and pass on rerun, but the flake rate under a full run is about one to two specs in 28, and that should be known before a release gate that treats a red spec as a blocker. The machine was meant to be idle; I did not check for other load.

## Also this round
- Matrix: citations of `index.html` shifted by this round's edit were re-mapped by the text of the line they pointed to (430 citations moved); U-DP.3, CN-7.1.2, S-ERR.3 updated as above. The roughly 410 citations in rows this job did not edit are as stale as before (task T1).
- Not done (unchanged from round 2 plus the CTO's list T1 to T12): the unguarded `JSON.parse` of the saved state at start-up (T4), removal of the copy after the pilot (T6), the calibration thumbnail (T7), the structured log has no viewer and is lost when the app closes (T3).
- Unsure about: whether `VW.toast` is shown on every screen. It is drawn by `render()` on every route except the capture screen (`renderCapture` returns before it), so a failed save during a recording is told on the next redraw outside the capture screen, not during it.

---

# Round 4 (after 02-senior.md round 3: CHANGES REQUIRED, 3 MAJOR, 4 MINOR, 1 NIT)

No band or measurement value changed. For each bug the regression test was written first and seen failing (13 of the 28 tests in `tests/storage/state_save.test.js` failed before the code was written), then the code. Requirement IDs: U-DP.3, CN-7.1.2, S-ERR.3.

**Verify:** `npm run verify` exit 0: Vitest 894 passed in 58 files (887 before), tsc, eslint, hygiene, `matrix check passed` (622 rows), backend 106 passed.

## Findings
- **M-R3-1 done.** `persist()` now returns `ok`. New top-level `saveCountedResult(recKey, key, stored)` in the page does `commitResult(VDB, recKey, ...)` and throws an error with `code: "STATE_NOT_SAVED"` when `persist()` returns false, so the recording journal is kept and the video is recovered at the next start. The capture handler logs `RESULT_NOT_SAVED` for that code (any other error stays `JOURNAL_CLOSE_FAILED`, comment corrected) and tells the assessor in both languages ("This result could not be saved on this phone (storage is full). The video is kept; free some space."). Tests, through the page's own function with a fake journal store: failing storage makes the commit reject with `STATE_NOT_SAVED` and the journal stays; working storage stores the result and closes the journal; source checks that the handler logs and toasts.
- **M-R3-2 done.** The toast hack is gone. `persist()` sets `VW.saveFailed = !r.ok` on every call, so the flag is true while saves fail and false at the first good save, with no manual reset. New `saveBanner()` (bilingual, `role="status"`, fixed at the top) is appended in `render()` after the capture-screen return, so it is not drawn during a recording and is drawn on the next screen. `createSaveWatch` is now only for the log (once per run of failures). Tests: flag up, then down at the first good save without help; the failure during the `capture` route sets the flag, and the banner is there on the next route and gone after a good save; the `render()` source returns to `renderCapture` before `saveBanner()`; the banner text in English and Hindi (Hindi test asserts Devanagari only, so it can fail).
- **M-R3-3 done.** `removeAthlete` checks the final `persist()`; on failure it logs `ATHLETE_REMOVAL_NOT_SAVED` (no personal data) and shows "Could not save the removal: the athlete is still stored on this phone" (Hindi too) instead of "removed". Test: copy deletable, every save fails: that exact toast, never "removed", the log has the code and no names. Limit: the athlete is already gone from memory and the recordings are deleted when this happens, so a reload brings the athlete back without videos; the message says so truthfully, and the banner shows too.
- **m-R3-1 done.** The two refusal messages now say "the athlete was not removed" (English and Hindi) instead of "nothing was removed". New test: the copy is dropped but `VDB.removeFor` throws: athlete and results stay, the copy is gone, one exact toast, `MIGRATE_BACKUP_DROPPED` logged.
- **m-R3-2 done.** The assertion-free Hindi test is replaced by tests that assert the toast has Devanagari and no Latin letters; the pinned-clock test and the manual `VW.toast = null` are gone with the toast; page-level tests added for the capture route and for `persist()` returning a value. The 30 s window no longer exists (see below), so there is no moving-clock test.
- **m-R3-3 done.** `persist()` builds the JSON once; `chars` in `STATE_SAVE_FAILED` is `json.length` (a test checks it equals the state's size).
- **m-R3-4 done.** KI-009 now says that when `src/storage/stateStore.js` is wired into the page, `removeAthlete` must write the tombstone and drop the copy before deleting the athlete's record, and the fail-closed tests must be repeated. KI-009's save-failure paragraph was rewritten for the banner, `RESULT_NOT_SAVED` and `ATHLETE_REMOVAL_NOT_SAVED`.
- **N-R3-1 done.** `saveState` uses `drop.ok && drop.existed` and no longer re-reads the key.

## Removed: `SAVE_TELL_AGAIN_MS`
The constant, the "tell" half of `createSaveWatch` and its `docs/TUNABLES.md` entry ("Saving the state") were removed, because the banner replaced the 30 s throttle: what the user sees now follows the last save, so nothing needs a time window. The round-3 text above that mentions the toast and the 30 s window is superseded by this section.

## Mutants (each made in the page, each fails `tests/storage/state_save.test.js`)
`persist()` result not checked in `saveCountedResult` (`if (false) throw`); `removeAthlete` not checking its final `persist()`; `VW.saveFailed = VW.saveFailed || !r.ok` (flag never clears); the `if (notSaved) toast(...)` call removed (this one survived the first version of the source check; the check was tightened and the mutant now fails).

## Matrix
S-ERR.3 (evidence, code, tests), U-DP.3 and CN-7.1.2 (tests, code lines) updated; the `index.html` citations shifted by this round were re-mapped by the text of the line they pointed to (367 moved); `npm run matrix` run, check passed.

## Playwright re-run on this code (spec by spec, per the senior's request)
- `main-path` (6 tests: online en/hi x two orders, offline en, offline hi): run 1 6 of 6 passed, run 2 6 of 6, run 3 6 of 6 (about 41 s each).
- `pose-situps` (3 tests): run 1 3 of 3 passed, run 2 3 of 3, run 3 3 of 3 (about 2.6 min each).
- No spec was changed, skipped or loosened. The full set was not re-run by me this round (the coordinator ran it once: 27 of 28, only the pose-situps '7 clean reps (hi)' flake described in the baseline sentence above).

---

# Round 5 (after 02-senior.md round 4: CHANGES REQUIRED, 1 MAJOR, 3 MINOR, 2 NIT)

No band or measurement value changed. Regression tests first: 11 of the 37 tests in `tests/storage/state_save.test.js` failed before the code (the m-R4-2 test passed at once, because the code was already right and only the mutant needed pinning; see below). Requirement IDs: U-DP.3, CN-7.1.2, S-ERR.3, S-ERR.2.

**Verify:** `npm run verify` exit 0: Vitest 903 passed in 58 files (894 before), tsc, eslint, hygiene, `matrix check passed` (622 rows), backend 106 passed.

## Findings
- **M-R4-1 done.** `saveCountedResult` snapshots `state.results[key]` (did it exist, and what was it) and, when `persist()` fails, puts it back (a new key is deleted, an earlier attempt is restored as the same object) before throwing `STATE_NOT_SAVED`. The handler logic was moved out of the capture closure into top-level functions so it can be driven: `countAttempt(recKey, key, stored)` returns true when not saved (logs `RESULT_NOT_SAVED`; any other error stays `JOURNAL_CLOSE_FAILED`), and `showCounted(notSaved, shortClip, testKey)` goes to `nav("cell")` with the bilingual message when not saved (as `saveFailed()` does) and to `nav("saved")` otherwise (with the short-clip toast when it applies; its text is unchanged). The handler is now `const notSaved = await countAttempt(...); showCounted(...)`.
- **m-R4-1 done.** The banner has `pointer-events:none`, so it cannot take a tap from the Back button under it (tested on the markup). I have not seen it on a phone; the senior asked for a Narzo screenshot of the banner (of a screen with no athlete) in the evidence. That is a human task and is not done.
- **m-R4-2 done.** New test: a copy that cannot be deleted, a first `setItem` that fails and a second that would work: `saveState` returns `{ok:false, droppedBackup:false}`, tries once, and writes nothing. Mutant `const dropped = drop.existed;` now fails it.
- **m-R4-3 done.** The start-up recovery IIFE became the top-level `recoverUnfinishedRecordings()` (called right after `render()`); it closes the journals only when `persist()` returned true, otherwise it logs `RECOVERY_NOT_SAVED`, leaves the journals for the next start and shows no "recovered" message. Tests with a fake recording store holding one unfinished video: save fails: journal stays, `RECOVERY_NOT_SAVED` logged, no `RECORDINGS_RECOVERED`, no toast; save works: journal closed, entry in `recoveredRecordings` on disk, one toast.
- **N-R4-1 done.** The message now says the athlete "may still be stored on this phone" (Hindi: "हो सकता है").
- **N-R4-2 done.** S-ERR.2's short-clip citation now points at the `if (shortClip) toast(...)` line (index.html:672, in `showCounted`); the other `index.html` citations moved by this round's edit were re-mapped by line text (367 moved); `npm run matrix` run, check passed. S-ERR.3 evidence and tests were updated for the rollback and the recovery rule. KI-009 now states the true behaviour (state put back, cell screen, journals kept, recovery rule) and says it was proved with state-level tests.

## What the state-level tests prove, and what they do not
Proved, on the page's own functions loaded from `index.html` with a fake storage that throws QuotaExceeded and a fake recording store (synthetic only):
- after a failed save, `state.results` equals what it was (new key absent; earlier attempt the same object); a later good `persist()` writes no such result to the storage; the CSV rows (`resultRows` on `state.results`) do not include it;
- `countAttempt` reports not saved, logs once and keeps the journal; with a working storage it reports saved and closes the journal;
- `showCounted(true, ...)` calls `nav("cell")` and never `nav("saved")`; `showCounted(false, ...)` calls `nav("saved")`;
- recovery keeps the journals when its save fails.
Not proved: the capture handler is not driven end to end (it needs a camera, a recorder and the declaration signing; the Playwright specs do not make storage fail); `finishRecording` calls `countAttempt` and `showCounted` by reading the source, not by a test. The report card and the sync batch are not driven separately: they read `state.results`, which the tests show is clean, and the CSV is the one reader checked. I did not look at the banner layout on a phone.

## Mutants (each fails `tests/storage/state_save.test.js`)
Rollback line removed; `nav("saved")` instead of `nav("cell")` in the not-saved branch; recovery's `persist()` check removed; `pointer-events:none` removed; `dropped = drop.existed` in `saveState`.

## Playwright re-run on this code (no spec changed, skipped or loosened)
- `main-path` (6 tests): run 1 6 of 6 passed, run 2 6 of 6, run 3 6 of 6.
- `pose-situps` (3 tests): run 1 3 of 3 passed, run 2 3 of 3, run 3 3 of 3.
- The full set was not re-run.

---

# Round 6 (after 02-senior.md round 5: CHANGES REQUIRED, 1 MAJOR, 1 MINOR, 3 NIT)

No band or measurement value changed. Requirement IDs: S-ERR.3, S-TEST.4, U-DP.3, CN-7.1.2 (evidence), S-ERR.2.

**Verify:** `npm run verify` exit 0: Vitest 907 passed in 58 files (903 before), tsc, eslint (which covers `e2e/`), hygiene, `matrix check passed` (622 rows), backend 106 passed.

## Findings
- **M-R5-1 done: `e2e/tests/save-failed.spec.mjs` (new).** Built on the camera-sprint harness (fake 30 m clip, test keystore, synthetic only, no person). An init script makes `Storage.prototype.setItem` throw `QuotaExceededError` for keys starting `sai_ios_state_v5` while `window.__failSave` is true; the test sets it just before the click that starts the recording. Test 2 (failing storage): after the capture ends, the cell screen (no `.saved-wrap`, no "Saved" dialog), the toast "could not be saved on this phone", the stored state has no result, the journal (`j:`) and the video (`v:`, over 10 kB) are still in IndexedDB; then the flag is cleared and the page reloaded: the "unfinished recording" toast, journal closed, `recoveredRecordings` lists the video, `results` empty, the video still stored; no page errors. Test 1 (working storage, added by me): the same run shows the saved sheet, no failure message, one result, no journal. The first version of the spec had only the failing-storage test and passed 1 of 1; see the mutants.
- **Mutants against the spec (by hand on `index.html`, each restored; `git diff` empty afterwards).** M1 `showCounted(false, shortClip, test.key)`: the failing-storage test FAILS (no "could not be saved" toast). M3 `const notSaved = countAttempt(` (no `await`): **the failing-storage test alone does NOT catch it** (a Promise is truthy, which also means "not saved", so that run behaves the same); the working-storage test FAILS (the saved sheet is not shown). That is why test 1 exists. Both mutants fail the spec as a whole, and both fail the Vitest source check too.
- **Vitest second layer:** `tests/storage/state_save.test.js` takes the text of `finishRecording` and asserts it contains `const notSaved = await countAttempt(recKey, key,` and `showCounted(notSaved, shortClip, test.key);` and no `nav("saved"`. A source check, so it only guards the text; the spec is the behaviour proof.
- **m-R5-1 done (manual entry).** New top-level `storeManualEntry(key, entry)`: snapshot, assign, `persist()`; on failure it restores (new key removed, earlier entry back as the same object), shows a bilingual "This value could not be saved on this phone (storage is full). Nothing was recorded; free some space and enter it again." and returns false; `saveManual` returns without "Saved" or the screen change. The weight photo is now written to the store only after the entry is saved (before, a failed save could replace the earlier photo under the same key). Tests first (3 failed before the code): rollback of a new key and of an earlier entry, a later good save writes nothing of it, success keeps it, the Hindi message, and a source check that `saveManual` uses `storeManualEntry` and has no `state.results[key] =`. Mutants (manual rollback removed; `storeManualEntry` result unchecked) both fail. Limit: `saveManual` itself is not driven (it needs the screens and the entry form); only `storeManualEntry` is, plus the source check.
- **KI-009** now says a manual entry follows the same rule and that the capture handler is proved by the Playwright spec.
- **N-R5-1 done** (comment: the recovered list is extended in memory, idempotent by key, a later save writes a true statement). **N-R5-2 done** (the comment names `saveCountedResult`, `storeManualEntry`, `removeAthlete`). **N-R5-3 done** (the CSV test uses the value `22.5`, which cannot occur in a date or build text).
- **Docs and matrix:** `docs/test-evidence/E2E-001.md` has a new section for the spec (what it proves, the mutant results including the M3 limit, what it does not cover); S-TEST.4 and S-ERR.3 evidence, tests and code updated; the `index.html` citations shifted by this round re-mapped by line text (178 moved); `npm run matrix` run, check passed.

## Not covered (said plainly)
The banner layout on a phone and a Narzo screenshot of it (a human task, still open); the Hindi text of the capture screens (covered by the state tests, not by Playwright); `saveManual` as a whole.

## Playwright re-run on this code (no spec changed, skipped or loosened)
- `save-failed` (2 tests): run 1 2 of 2 passed, run 2 2 of 2, run 3 2 of 2 (about 23 s each).
- `main-path` (6 tests): run 1 6 of 6 passed, run 2 6 of 6, run 3 6 of 6.
- `pose-situps` (3 tests): run 1 3 of 3 passed, run 2 3 of 3, run 3 3 of 3.
- The full set was not re-run.
