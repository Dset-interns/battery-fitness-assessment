# Job `attempts`: best of the permitted attempts (developer report 1)

Branch `job/attempts` (from `dev-hemanth`), worktree `/Users/harshitharp/bfa-attempts`. Step-2 brief J-A. Nothing merged, nothing pushed.

## The task, the requirements, the acceptance tests

**Task.** The score was the best over ALL valid attempts and the page offered unlimited "extra attempts". KHOJ says best of the PERMITTED attempts, and ruling C23 says the assessor decides whether to retake an attempt, with a separate video for each. So: only the first N attempts count; a fouled attempt still uses its attempt; an attempt is replaced only when the assessor marks it "retake: not a fair opportunity" with a reason; the audit shows which attempt was replaced; the UI and the stored data follow; old stored results are not migrated silently.

**Requirement IDs** (edited in `docs/matrix/requirements.json`, `npm run matrix` re-rendered): R-C22, R-C23, K-3.16, K-3.17, K-4.9, K-4.10, K-5.5, K-5.6, K-5.8, K-6.7, K-6.8, K-6.9, K-7.6, K-7.9, K-8.8, K-9.12, K-10.6, U-AI.14, U-VID.2, CN-6.3.1. K-6.8 stays Partly on purpose (owner decision 1 below). `matrix:check` passes.

**Acceptance tests** (each name quotes the handbook sentence or the ruling): see "Tests written first".

## Attempts per test (read from `khoj_tests.txt`, not assumed)

| Test | Count under KHOJ_2026 | Handbook sentence | Note |
|---|---|---|---|
| 1 Height | 1 | none ("The measurement will be recorded in centimeters") | the app's choice, listed in `unverified` |
| 2 Weight | 1 | none | the app's choice, listed in `unverified` |
| 3 Sit and Reach | 3 | "The athlete is allowed three attempts without leaving the starting position" | |
| 4 Vertical Jump | 3 | "The athlete is permitted three attempts, and the best jump will be considered" | |
| 5 Broad Jump | 3 | "Three attempts are allowed ... All the three are measured and recorded" | |
| 6 Medicine Ball | 3 | "Each athlete will be given three attempts ... A third attempt will be granted in cases of valid reasons such as faults or interruptions" | ambiguous, owner decision 1 |
| 7 30 m Run | 2 | "Two trials are allowed ... the best time out of two attempts" | |
| 8 4x10 m Shuttle | 1 | "One attempt will be given"; ruling C22 "Allow one attempt only" | |
| 9 Sit-ups | 1 | "Only one trial shall be allowed unless the tester believes the athlete has not had a fair opportunity to perform" | the retake clause in the handbook itself |
| 10 800 m | 1 | "Only one attempt is allowed for each athlete" | |

The counts already lived in `src/protocol/profiles.js` (`KHOJ_ATTEMPTS`, `permittedAttempts`) and matched the handbook; I added the clause for each count as a comment. What was wrong was the page: it kept its own copy (`attempts: N` in `BATTERY_TESTS`, now removed), read it in one place (the Re-take button), never enforced it (an "extra attempt" button with no cap), and `best.js` took the best over everything. Concept Note profile unchanged (its attempts are second-hand; ball 2, 30 m 2, the three "best of multiple" tests inexact).

## What changed and why

New pure modules (all in `ios/iphone-pwa/src/`, listed in `sw.js` so the Home Screen app works offline):

- `protocol/retake.js`: `RETAKE_REASON_CODES` (six reasons: interrupted, equipment, recording problem, start signal, reading misread or mistyped, other), `isRetakeReason`, `RETAKE_RULING` (the C23 and Test 9 sentences). The reasons are the app's own grouping of "not a fair opportunity" and "faults or interruptions": entry in `docs/TUNABLES.md`, status "invented, tune from validation".
- `measure/attempts.js`:
  - `attemptsView(history, permitted)`: numbers every attempt, marks it `counted` (the first N that were not set aside), `retaken` (set aside) or `not_counted` (beyond N), and gives `slotsUsed`, `slotsLeft`, `canRecord`, `awaiting` (the set-aside attempt with no replacement yet). A wrong `permitted` throws; it is never guessed.
  - `bestOfPermitted(testKey, history, permitted)`: the best of the counted attempts by the existing rule in `best.js`.
  - `appendAttempt(history, attempt, permitted)`: adds an attempt only if a slot is free (`{ok:false, code:"ATTEMPTS_FULL"}` otherwise); the new attempt carries `replaces: <n>` and an `AUDIT_REPLACES` line.
  - `markRetake(history, no, code, {atMs, by})`: sets one attempt aside (`retake: {code, atMs, by}` plus an `AUDIT_RETAKE` line, with the value it had); refuses an unlisted reason, a missing attempt, an attempt already set aside. Nothing is deleted, so the video of every attempt stays (C23).
  - `cellResult(testKey, history, permitted)`: what the cell stores at the top level: the best counted attempt; the latest counted one when none is valid (so the rejection shows); a red rejection with reason `RETAKE_PENDING` when every attempt was set aside (never the value of a set-aside attempt).
  - `recountResults(results, permittedOf)`: the load-time recount of old results (below).
- `sync/attemptRows.js`: `syncAttempts(...)` builds the attempts of the sync batch. The server's best-of rule (`backend/app/deid.py best_attempt`) takes the best of the VALID attempts it receives, so a set-aside attempt or one beyond N is sent as not valid with no value, confidence RED and the reason `ATTEMPT_RETAKEN` or `ATTEMPT_NOT_COUNTED`; its audit lines (including the original value in `AUDIT_RETAKE`) and its video stay. No API change (the `audit` and `reasons` fields exist). Moved out of `index.html` so it is tested.

Changed:

- `core/reasons.js`: 12 new codes (6 retake reasons as `part`, `AUDIT_RETAKE`, `AUDIT_REPLACES`, `ATTEMPT_RETAKEN`, `ATTEMPT_NOT_COUNTED`, `RETAKE_PENDING`, `ATTEMPTS_LEGACY_RECOUNT`), English and Hindi, Hindi marked `// NEW-HI`. Updated the comment that called non-foul rejections "free retakes" (never enforced anywhere; see owner decision 3).
- `sync/uploadPlan.js` (`planUpload`): takes the best among the counted attempts (`extra.permitted`). (The page does not call `planUpload` today: it uploads every attempt's video, which fits C23.)
- `export/pilotCsv.js`: three new columns `attempt_status` (counted, retaken, not_counted), `retake_reason`, `replaces_attempt`; `ExportInput.permitted`. Documented in `docs/PILOT.md` (compare the app with the reference on `counted` rows).
- `index.html` (regions only: imports, load, banner, a new helper block before `SCR.cell`, `SCR.cell`, `SCR.manual`, `SCR.saved`, `saveManual`, `adaptResult`, the result sheet's attempt rows, `buildSyncBatch`, `renderCapture`, `ACT`):
  - Cell screen: counter "Attempts so far 1/3", a **Retake: not a fair opportunity** button on every attempt that counts (reasons picker, confirm, cancel), the audit line naming the replaced attempt (`replacedLine`), a note when no attempt is left and when a set-aside attempt waits for its replacement. **Start capture** (and the typed-entry buttons) are disabled when no attempt is left; the label reads "attempt 2 / 3" or "no attempt left".
  - Camera (`btnRec.onclick`): refuses to record when no attempt is left (fail closed, structured log `ATTEMPTS_FULL`, bilingual message), before anything is recorded. `finishRecording` adds the attempt only through `appendAttempt` and stores `cellResult`.
  - Typed result (`saveManual`): same rule. The weight photo key is now one per attempt (`p:<id>:weight:<n>`) so the photo of a retake cannot overwrite the photo of the attempt it replaces.
  - Saved sheet: "Record next attempt 2 / 3" only when one is left, and **Retake: not a fair opportunity** for the attempt just made (opens the cell screen with the picker on it).
  - `applyRetake`: sets the attempt aside, rewrites the cell from `cellResult`, saves; if the save fails the state is put back and the assessor told (bilingual, logged `RETAKE_NOT_SAVED`).
  - `adaptResult`: the report and result sheet score from the counted attempts only; set-aside and not-counted attempts are listed, marked, with their audit line. A cell whose attempts were all set aside reads "Retake pending", status not recorded.
  - Sync batch uses `syncAttempts`; the CSV gets `permitted`.
- Tests that pinned the old page text were updated, keeping what each protected: `tests/state_save.test.js` (saveManual still goes through `storeManualEntry`), `tests/profile_page.test.js` (the page takes the score from one tested rule, now `cellResult`), `tests/helpers/legacy.js` (the sandbox imports the new modules).
- Docs: `USER_GUIDE.md` (step 6 and "When an attempt is rejected"), `HANDBOOK_COMPLIANCE.md` (C23 row and the "retake, not a foul" wording), `PILOT.md`, `TUNABLES.md` (new section "Attempts and retakes"), `Known_Issues.md` (KI-010).

## Tests written first, and how they failed

Written from the handbook sentences and C22/C23 before any code. Before the change, the seven test files that cover the job gave: **22 failed tests, 57 passed, and 3 files that could not load** (`tests/protocol/attempts.test.js`, `tests/measure/attempts.test.js`, `tests/sync/attemptRows.test.js`: the modules did not exist, so every test in them failed: 8 handbook-clause tests, retake tests, property tests, recount tests). The 22 failures were in `tests/attempts_page.test.js` (13: the page kept its count, extra attempt, no gate), `tests/pilot_csv.test.js` (4), `tests/core_reasons.test.js` (3), `tests/sync/uploadPlan.test.js` (2).

- `tests/protocol/attempts.test.js`: one test per handbook clause (`KHOJ Test 7: "Two trials are allowed"` and so on), the retake reason list, the ruling text.
- `tests/measure/attempts.test.js`: `KHOJ Test 4: "permitted three attempts ... best jump": only the first three count` (a fourth, better attempt does not count); Test 7 and Test 8/C22; "a fouled attempt still uses up an attempt" (and a non-foul rejection too); the C23 retake tests (slot freed, replaced, audit on both attempts, every recording kept, earliest-unreplaced rule, reason required, no double retake, history not mutated); `cellResult`; recount of old results (untouched when within N, recounted with was/now, stable second time, skips unknown); four property tests (counted never more than N and a prefix of the non-set-aside attempts; the score equals the best of the first N; `appendAttempt` succeeds exactly when a slot is free; a nonsense `permitted` throws).
- `tests/sync/attemptRows.test.js`, `tests/pilot_csv.test.js` (new describe), `tests/sync/uploadPlan.test.js` (new describe), `tests/core_reasons.test.js` (new describe: every code in both languages, renders, none is a foul).
- `tests/attempts_page.test.js`: the page keeps no count of its own, the gates, the retake wiring, both languages, the recount at load.
- e2e (real page, Chrome): `e2e/tests/attempts.spec.mjs` (5: a used attempt disables Start capture and says why; retake with reason frees the slot, nothing deleted, audit line shown; a set-aside 4.1 s run never becomes the score; Hindi; recount banner with was/now) and `e2e/tests/attempts-camera.spec.mjs` (retake, then a real recording through the fake camera: history of 3, the new attempt names the one it replaces, its own video key, `AUDIT_REPLACES`).

Results: see "Test results" at the end.

## Old stored results (the question in the brief)

Nothing is rewritten without a trace. At load, after the schema migration, `recountResults` looks at every stored cell:

1. A cell with no more than N counted attempts (almost all of them) is the same object, untouched. Results with no `attemptsHistory` are untouched.
2. A cell with MORE than N attempts is listed (`ATTEMPTS_RECOUNTED` in the log, one entry per cell with recorded, permitted, was, now, changed). If the score taken from the first N differs from the stored score, the stored result is replaced by the one made from the first N, capped at amber with the reason `ATTEMPTS_LEGACY_RECOUNT {recorded, permitted, was, now}` (so the old value is in the record), and a banner ("N result(s) were recounted from the permitted attempts ...") stays until the assessor taps OK. If the extra attempts did not change the score, the result is left as it was.
3. `attemptsHistory` is never shortened: every attempt, number and video stays; the attempts beyond N show as "Not counted" and go to the server as not valid.
4. It runs on every start and is stable (a recounted cell is not recounted again).
5. Old attempts have no `retake` field and are read as ordinary attempts; no schema bump was needed (the new fields are additive; `RESULT_SCHEMA` stays 2).

Side effect (also KI-010): earlier versions let a typed Weight or Height be replaced by saving again, so such a cell holds several values and N is 1; it is recounted to the FIRST value (the reason shows the later one as `was`). Owner decision 2.

## The "can't verify, so AMBER with a reason" rule: every place it applies in this job

This job touches no landmark or measurement, so the rule applies to decisions the app cannot verify:

1. **Old result with attempts beyond N** whose score changes on recount: capped AMBER, reason `ATTEMPTS_LEGACY_RECOUNT` (the app cannot know which attempt the assessor meant to count).
2. **Every attempt of a cell set aside**: the cell is RED with reason `RETAKE_PENDING`, never the value of a set-aside attempt, until a new attempt is recorded.
3. **A cell or athlete whose permitted count cannot be told** at load (unknown athlete or test): `recountResults` skips it, the result is left as it was and the log has `ATTEMPTS_UNKNOWN_TEST` (not silently altered, not silently trusted).
4. **Attempts beyond N** and **set-aside attempts** are sent to the server as not valid with a reason, never as valid.
5. **The assessor's retake reason** is a judgement the app cannot check (C23 leaves it to the assessor): not capped, but recorded with the reason code, the time and the assessor's name (empty if none was entered) in the attempt and in the audit/CSV/sync.
6. **Fail closed:** no attempt left means no recording and no typed value (checked on the cell screen, at the camera and in `saveManual`).

## Owner decisions needed

1. **Medicine Ball (Test 6).** Quote: "Each athlete will be given three attempts to perform the throws. A third attempt will be granted in cases of valid reasons such as faults or interruptions." Options: (a) three attempts (what the brief and the profile say, and what the app does now; a retake can add one more); (b) two attempts plus a third only when the assessor gives a valid reason (the second sentence read literally; the Concept Note says best of 2). Recommendation: (a) for the pilot, ask the organisers which was meant; the switch is the one number `KHOJ_ATTEMPTS.medicine_ball_throw` in `profiles.js`, plus nothing else.
2. **Old Weight and Height with several typed values.** Option (a) keep the recount to the first value as implemented (loud, amber, was/now); (b) exempt Height and Weight, which have no handbook attempt count, and let the LATEST typed value stand for them (the old behaviour: best.js already treats Height as "latest"); (c) never change an old result, only flag it. Recommendation: (b) if the pilot already holds corrected weights; today there is no official data and (a) follows the handbook sentence, so I left (a).
3. **Rejections that are not rule fouls** (`rejectKind: "nothing"`, e.g. no person in view). They were described as "free retakes" but the page never enforced it. The brief says a retake needs the assessor's mark with a reason, so they use an attempt now; a sit-up run lost to a camera problem needs one tap on the retake button with the reason "Recording problem". Alternative: make them free automatically. Recommendation: keep it manual (the audit then shows every retake and why).
4. **Cap on retakes.** None: C23 gives the assessor the decision, every retake is in the audit and CSV. A cap (e.g. one retake per attempt) is possible. Recommendation: no cap for the pilot, count `retaken` rows per assessor in the CSV.
5. **The six retake reasons** (`RETAKE_REASON_CODES`) are the app's grouping; the handbook lists none. Please confirm or change.
6. **Height and Weight at 1 attempt.** The handbook gives no number. A second reading is possible only through a retake with a reason (`RETAKE_ENTRY` exists for a misread or mistyped value). If the organisers want free re-measurement with the latest value counting, that is a new rule in the profile (a null count means "best of multiple, 3" in `permittedAttempts`, which is not it).

## New Hindi to be read by a native speaker (all `// NEW-HI` in `reasons.js`, plus these in `index.html`)

The six retake reasons, `AUDIT_RETAKE`, `AUDIT_REPLACES`, `ATTEMPT_RETAKEN`, `ATTEMPT_NOT_COUNTED`, `RETAKE_PENDING`, `ATTEMPTS_LEGACY_RECOUNT` (reasons.js); in the page: "दोबारा लें: निष्पक्ष अवसर नहीं मिला", "निष्पक्ष अवसर क्यों नहीं मिला?", "अलग रखा", "गिना नहीं गया", "इस प्रयास को अलग रखें", the "all permitted attempts are used" note, the "retake pending" line, the recount banner, "अगला प्रयास रिकॉर्ड करें", "कोई प्रयास शेष नहीं".

## Known limits and things I was unsure about

- **Line citations** in `docs/matrix/requirements.json` for `index.html` moved (about 200 lines were added before many functions). I re-pointed only the rows I edited; other rows that cite `index.html:NNNN` may now point at the wrong line (the check only proves the line exists).
- The upload of media (`uploadMedia`) still sends every attempt's video, including set-aside ones (C23: a video per attempt; C42's "9 videos" is already a noted gap in R-C42). `planUpload` (best attempt only) is tested but the page does not call it. The weight photo of a set-aside weight attempt stays in the history; only the top-level photo is uploaded.
- The retake picker is a list of fixed reasons: no free-text note.
- The permitted count is read per athlete (`rules(athlete)`), so a profile switch to a rule that depends on age works; the CSV reads it per athlete too.
- A retake can be applied to any attempt that counts, including a valid good one. That is the assessor's call under C23; it is visible in the audit.
- The signed declaration of an attempt covers the value at the time of recording; setting the attempt aside afterwards is recorded beside it (not inside the signature), with the time and assessor name.
- The e2e specs I ran: attempts (5), attempts-camera (1), plus main-path, coach-order, save-failed, camera-sprint, pose-situps, pose-jump (results below). The full e2e set is for the orchestrator.

## Test results

- `npm run verify`: green. 62 test files, 979 tests passed (vitest, with the coverage gate for `src/measure`, `src/protocol`, `src/sync`), lint, `tsc`, release hygiene, `matrix:check` (622 rows; Done 125), backend 106 passed.
- e2e, run on this branch: `attempts.spec.mjs` 5/5, `attempts-camera.spec.mjs` 1/1, `main-path.spec.mjs` (all variants), `coach-order.spec.mjs` 2/2, `save-failed.spec.mjs` 2/2, `camera-sprint.spec.mjs` 2/2, `pose-jump.spec.mjs` 5/5, `pose-situps.spec.mjs` 3/3. The full set is for the orchestrator.
- **Flaky runs I saw, not caused by this job:** several of my e2e runs failed with `net::ERR_CONNECTION_REFUSED` because the shared test server (`node e2e/server.mjs`, port 47321) was stopped by another job's `pkill -f "node e2e/server.mjs"` (the brief tells every job to kill a stray one, so parallel jobs kill each other's). I re-ran with a private port and a server started under another command line (a local, uncommitted config). A second kind: while the machine was busy (load average 10 to 12, other jobs' Playwright runs) the fake-camera 30 m recordings ran to the 45 s limit (`poseMs` 531 instead of 13) and the analysis said "Finish line not crossed"; `camera-sprint` (en) and `save-failed` ("working storage") failed that way and passed on the same code once the load dropped (poseMs 13, clip 10 s). The unchanged code passed in a quiet moment and mine in the next; I took this as load, but the orchestrator should look at those two when it runs the full set. My own `pkill` once also stopped someone else's server: sorry.
- Commits on `job/attempts`: (1) the pure rules, reasons, sync/CSV/upload plan and their tests; (2) the page wiring, page tests, e2e, matrix, docs and this file. No attribution lines (CLAUDE.md), nothing pushed or merged.
