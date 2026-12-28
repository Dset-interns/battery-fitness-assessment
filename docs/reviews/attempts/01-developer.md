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
- Tests that pinned the old page text were updated, keeping what each protected: `tests/storage/state_save.test.js` (saveManual still goes through `storeManualEntry`), `tests/pages/profile_page.test.js` (the page takes the score from one tested rule, now `cellResult`), `tests/helpers/legacy.js` (the sandbox imports the new modules).
- Docs: `USER_GUIDE.md` (step 6 and "When an attempt is rejected"), `HANDBOOK_COMPLIANCE.md` (C23 row and the "retake, not a foul" wording), `PILOT.md`, `TUNABLES.md` (new section "Attempts and retakes"), `Known_Issues.md` (KI-010).

## Tests written first, and how they failed

Written from the handbook sentences and C22/C23 before any code. Before the change, the seven test files that cover the job gave: **22 failed tests, 57 passed, and 3 files that could not load** (`tests/protocol/attempts.test.js`, `tests/measure/attempts.test.js`, `tests/sync/attemptRows.test.js`: the modules did not exist, so every test in them failed: 8 handbook-clause tests, retake tests, property tests, recount tests). The 22 failures were in `tests/pages/attempts_page.test.js` (13: the page kept its count, extra attempt, no gate), `tests/project/pilot_csv.test.js` (4), `tests/core/core_reasons.test.js` (3), `tests/sync/uploadPlan.test.js` (2).

- `tests/protocol/attempts.test.js`: one test per handbook clause (`KHOJ Test 7: "Two trials are allowed"` and so on), the retake reason list, the ruling text.
- `tests/measure/attempts.test.js`: `KHOJ Test 4: "permitted three attempts ... best jump": only the first three count` (a fourth, better attempt does not count); Test 7 and Test 8/C22; "a fouled attempt still uses up an attempt" (and a non-foul rejection too); the C23 retake tests (slot freed, replaced, audit on both attempts, every recording kept, earliest-unreplaced rule, reason required, no double retake, history not mutated); `cellResult`; recount of old results (untouched when within N, recounted with was/now, stable second time, skips unknown); four property tests (counted never more than N and a prefix of the non-set-aside attempts; the score equals the best of the first N; `appendAttempt` succeeds exactly when a slot is free; a nonsense `permitted` throws).
- `tests/sync/attemptRows.test.js`, `tests/project/pilot_csv.test.js` (new describe), `tests/sync/uploadPlan.test.js` (new describe), `tests/core/core_reasons.test.js` (new describe: every code in both languages, renders, none is a foul).
- `tests/pages/attempts_page.test.js`: the page keeps no count of its own, the gates, the retake wiring, both languages, the recount at load.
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

---

# Round 2 (owner decisions of 8 Dec 2026, brief section "J-A2 attempts")

Round 2 overrides round 1 where they differ. Where an earlier paragraph above says otherwise (Height and Weight at 1 attempt, "owner decisions 1 to 6", the recount of old Height and Weight, "a rejection that is not a foul uses an attempt", "no cap pending"), this section is current.

## What the owner decided, and what changed

1. **Medicine ball stays at 3 attempts; the organiser question stays open.** No code change. The question is now written in `docs/ORGANISER_QUESTIONS.md` as (f) ("How many medicine-ball attempts?"); a test pins that it is there.
2. **Height and Weight: the LATEST value stands, no retake reason needed, every earlier value stays in the audit with its time.**
   - `protocol/profiles.js`: `height` and `weight` are `Infinity` in `KHOJ_ATTEMPTS` (both profiles; the Concept Note profile inherits it); `permittedAttempts` returns `{count: Infinity, exact: true, latest: true}`. KHOJ `unverified` now says "owner decision 8 Dec: no limit, the latest value stands".
   - `measure/attempts.js`: with an unlimited count every attempt can be recorded; the latest valid reading is `counted`, every earlier valid one is `superseded` (`replacedBy` = the later one). `measure/best.js` has `LATEST_WINS = ["height", "weight"]` (Weight used to take the highest, which was wrong).
   - Time: the page stamps `atMs` on every attempt it records (camera and typed). Earlier readings keep value and time; the cell screen, the result sheet and the report box show them ("Reading 1 (171.2 cm, 08/12/2026, 10:15) was replaced by the later reading 3"). The sync sends a superseded reading as not valid (reason `ATTEMPT_SUPERSEDED`) with an audit line `AUDIT_SUPERSEDED` that holds the value and the ISO time, because the server's best-of picks the highest Weight otherwise. The CSV has `attempt_status = superseded` and a new column `attempt_at`.
   - UI: no retake button for Height and Weight, "Readings so far · n" with the note "the latest valid reading counts", Start capture and typed entry always on, label "new reading". `RETAKE_ENTRY` stays on the list but is now not needed by any test (see the six reasons below).
   - **Old stored Height and Weight: the latest stands.** `recountResults` is told `Infinity`, finds nothing beyond the limit, and leaves the cell untouched (tested). The recount-to-first of round 1 is gone for them. Old Height or Weight readings have no `atMs`, so their time shows "–".
   - **What legacy recount remains, precisely, and why.** Only for tests WITH a limit (Sit and Reach, the two jumps, ball, 30 m, shuttle, sit-ups, 800 m): a stored cell whose history holds more than N attempts that USE an attempt (valid attempts, and athlete fouls, not set aside). If the score from the first N differs from the stored one, the result is rebuilt from the first N, capped AMBER with `ATTEMPTS_LEGACY_RECOUNT {recorded, permitted, was, now}`, and the banner is shown. Why: the handbook says only the permitted attempts count and the old app let any attempt count. Technical rejections in an old history no longer count toward N, so they never trigger it (tested). An old record whose rejection reason cannot be read (`LEGACY_TEXT`) or has none counts as using an attempt (fail closed). KI-010 rewritten accordingly.
3. **Technical rejections do not use an attempt; athlete fouls do; by reason code, in `src/protocol`.** New `protocol/rejections.js`: `REJECTION_CLASS` (code -> `technical` | `athlete_foul`), `rejectionClass(code)`, `attemptUsesSlot(attempt)`. `measure/attempts.js` gives such an attempt the status `technical`: it keeps its video and its record, takes no attempt, and the next recording is the same attempt again. This replaces the `rejectKind: "nothing"` handling (that field stays stamped but nothing reads it for counting; its comments are corrected). Fail closed: a code in neither list, a rejection with no code, and an old unreadable record all USE an attempt. `tests/protocol/rejections.test.js` fails when any `reject` code of the catalogue is not in the table, when the table names a code the catalogue lacks, and when an athlete-foul entry and the catalogue's `foul` flag disagree.
4. **No retake cap (C23), and every retake shows on the report with its reason.** Checked place by place:
   - cell screen: attempt rows with the note (`AUDIT_RETAKE` line and "Replaced by attempt n"), as in round 1;
   - **result sheet**: each attempt row lists the note (set aside, replaced, technical) and the strike-through value; set-aside attempts are no longer counted as "rejected" in the mini plot;
   - **report card and PDF** (both come from `recordBody`): new box "Retakes and replaced readings" (`retakesBox`), one line per set-aside attempt (test, attempt number, the audit text with the reason, the replacing attempt) and per replaced Height or Weight reading with its time; hidden when there is none. In Hindi: "पुनः लिए गए और बदले गए रीडिंग";
   - **CSV**: `attempt_status` (counted, retaken, technical, superseded, not_counted), `retake_reason`, `replaces_attempt`, `attempt_at`;
   - sync: the retaken attempt carries `ATTEMPT_RETAKEN` and the `AUDIT_RETAKE` line (round 1).
5. **The six retake reasons, for the owner's review** (`src/protocol/retake.js`, English and Hindi in `core/reasons.js`, Hindi `// NEW-HI`, not read by a native speaker):

   | Code | English | Hindi |
   |---|---|---|
   | `RETAKE_INTERRUPTED` | Interrupted: someone or something got in the way | बाधा: किसी व्यक्ति या वस्तु के कारण रुकावट आई |
   | `RETAKE_EQUIPMENT` | Equipment or marking fault (tape, line, scale, ball, stopwatch or mat) | उपकरण या निशान में गड़बड़ी (टेप, रेखा, स्केल, गेंद, स्टॉपवॉच या मैट) |
   | `RETAKE_CAPTURE` | Recording problem: the athlete was not in view or the phone moved | रिकॉर्डिंग की समस्या: एथलीट फ्रेम में नहीं था या फ़ोन हिल गया |
   | `RETAKE_SIGNAL` | The athlete did not hear or understand the start signal or the instruction | एथलीट ने शुरू का संकेत या निर्देश सुना या समझा नहीं |
   | `RETAKE_ENTRY` | A reading was misread or mistyped | रीडिंग ग़लत पढ़ी या ग़लत दर्ज हुई |
   | `RETAKE_OTHER` | Another reason, in the assessor's judgement | अन्य कारण, मूल्यांकनकर्ता के निर्णय से |

   Two notes for the owner: `RETAKE_CAPTURE` now overlaps with the technical rejections (a technical problem needs no retake; the reason stays for the case the app did not notice the problem); `RETAKE_ENTRY` is no longer needed by Height and Weight (latest stands) and no other test is typed, so it could be dropped.

## The classification table (reason code -> class), as in `src/protocol/rejections.js`

**Athlete fouls: use an attempt (10)**, exactly the catalogue's `foul` codes: `SITREACH_HOLD_NOT_HELD` (no 2 s hold), `SITREACH_KNEES` (knees bent), `SITREACH_UNEVEN_REACH`, `VJ_RUNUP`, `VJ_NO_STANDING_REACH`, `BJ_WALKUP`, `BJ_TWO_FOOT`, `BJ_STEPPED_BACK`, `SITUP_NEVER_FLAT`, `SITUP_ALL_FOULED`.

**Technical: use no attempt (65)**
- Framing and the athlete's place in the picture (athlete not in frame, others in frame, camera side): `TOO_CLOSE`, `TOO_FAR`, `POSTURE_NOT_DETECTED`, `GATE_STEP_INTO_VIEW_MARK`, `GATE_STEP_INTO_VIEW_BODY`, `GATE_HEAD_CUT_OFF`, `GATE_FEET_BLOCKED`, `GATE_FEET_CUT_OFF`, `GATE_HANDS_NOT_VISIBLE`, `GATE_FULL_BODY`, `GATE_FULL_BODY_SIDE`, `GATE_NO_PERSON`, `GATE_NO_PERSON_NOTE`, `GATE_MULTIPLE_PEOPLE`, `GATE_SITREACH_SIDE_PROFILE`, `GATE_SITUP_SIDE_PROFILE`, `GATE_TURN_SIDEWAYS`, `GATE_FACE_CAMERA`.
- Phone moved, scene or lighting changed, wall reference: `PHONE_NOT_STEADY`, `VJ_PHONE_MOVED`, `SCENE_CHANGED`, `GATE_A4_MARKER`, `GATE_WALL_MARK_MOVED_PHOTO`, `GATE_WALL_MARK_MOVED`, `GATE_PHONE_MOVED_MARK`, `GATE_MARK_NOT_CONFIRMED`, `GATE_HEIGHT_OUT_OF_RANGE`.
- Posture and stance gates (nothing of an attempt was measured), my reading: `GATE_NOT_UPRIGHT`, `GATE_HOLD_STILL`, `GATE_STAND_AT_MARK`, `GATE_LEANING`, `GATE_NOT_SEATED`, `GATE_LYING_FLAT`, `GATE_BJ_NOT_UPRIGHT`, `GATE_SITUP_STANDING`, `HEIGHT_UNSTEADY`.
- Lines, recording, age: `LINES_NOT_SET_SPRINT`, `LINES_NOT_SET_SHUTTLE`, `LINES_NOT_SET_BALL`, `LINES_NOT_SET_RUN`, `RECORDING_TOO_SHORT_SPRINT`, `RECORDING_TOO_SHORT_SHUTTLE`, `RECORDING_TOO_SHORT_BALL`, `RECORDING_TOO_SHORT_RUN`, `SITUP_NO_FRAMES`, `SITUP_AGE_NEEDED`.
- The app could not read the attempt or nothing measurable happened (it cannot tell the athlete's non-performance from a tracking failure), my reading: `NO_START`, `NO_FINISH`, `SHUTTLE_TURNS`, `RUN_LAPS_SEEN`, `TIME_NOT_REALISTIC`, `TIME_NOT_REALISTIC_RUN`, `BALL_NOT_SEEN`, `BALL_NO_LANDING`, `BALL_DISTANCE_NOT_REALISTIC`, `VJ_MOVED_TOWARD_CAMERA`, `VJ_NO_TAKEOFF`, `VJ_TIP_NOT_VISIBLE`, `VJ_REACH_NOT_ABOVE`, `VJ_NO_JUMP`, `BJ_NO_HORIZONTAL`, `SITREACH_NO_REACH`, `SITREACH_SITTING_STILL`, `SITUP_NO_CYCLE`.
- `RETAKE_PENDING` (the cell's own mark that every attempt was set aside; not an attempt).

Of the owner's six technical examples: phone moved, athlete not in frame and lines not set have codes (above); "too dark or bright" has only `SCENE_CHANGED` (the app has no brightness check, so no code exists); "recording interrupted" is not an attempt at all (the unfinished recording is recovered at the next start and never counted); "model failure" has no reject code either (the camera and model failure screens end before an attempt is made, and a pose model that finds no one gives `POSTURE_NOT_DETECTED`, `SITUP_NO_FRAMES`, `GATE_NO_PERSON`). When such codes appear they must be added to the table (the test forces it).

## Tests written first, and how they failed

From the owner's text and the handbook, before any code: `tests/protocol/rejections.test.js` (the named technical and foul examples, completeness over every `reject` code, agreement with the `foul` flag, fail-closed, `attemptUsesSlot`), new describes in `tests/measure/attempts.test.js` (technical rejection does not use the trial; foul does; between good attempts; unknown code; property "slots used = valid or foul, not set aside"; Height and Weight: unlimited, latest valid stands, earlier ones superseded and kept, Weight latest not highest, rejected later reading does not remove an earlier valid one, old Height with several values untouched; what is left of the recount), `tests/protocol/attempts.test.js` (Height and Weight `Infinity` and `latest`, ball stays 3 and the organiser question exists), `tests/protocol/profiles.test.js` (the KHOJ attempts line), `tests/core/core_reasons.test.js`, `tests/sync/attemptRows.test.js`, `tests/project/pilot_csv.test.js`, `tests/pages/attempts_page.test.js` (retakes box, notes on the result sheet, technical text in both languages, latest-reading UI, `atMs`). Before the change: **29 failed tests and 1 file that could not load** (`rejections.test.js`: module missing) in the 8 files above (`vitest`, run before editing any source). After: all pass.

e2e (`e2e/tests/attempts.spec.mjs`, now 8 tests): the round-1 seeds used a rejection that is now technical, so they now use the athlete foul `SITUP_NEVER_FLAT` on Sit-ups; new tests: a technical rejection leaves Start capture on and says so; Height with three readings (latest stands, earlier ones listed with their time, no retake button); a retake shows on the report card with its reason and the replacing attempt.

## "Can't verify, so AMBER with a reason": updated list

1. Old result recounted from the first N (tests with a limit only): AMBER, `ATTEMPTS_LEGACY_RECOUNT`. **No longer for Height and Weight.**
2. All attempts set aside: RED, `RETAKE_PENDING`.
3. Unknown athlete or test at load: skipped and logged (`ATTEMPTS_UNKNOWN_TEST`).
4. Set-aside, beyond-N and superseded attempts are sent as not valid with a reason (`ATTEMPT_RETAKEN`, `ATTEMPT_NOT_COUNTED`, `ATTEMPT_SUPERSEDED`).
5. **A rejection whose reason code is unclassified, missing or unreadable uses an attempt** (fail closed), never a free one.
6. The assessor's retake reason: recorded, not capped (judgement).
7. No attempt left: fails closed (cell screen, camera, typed entry).
8. An old Height or Weight reading without a time: shown with "–", never a guessed time.

## Owner decisions needed (round 2)

1. **Unclassified rejecting codes: fail closed or open?** I chose closed: a code nobody has classified USES an attempt (an athlete cannot be given unlimited tries by a code we forgot), and a test fails until the code is classified. The alternative (open: it uses none) risks free retries; the cost of closed is that a new technical code used before it is added costs the athlete a try. Please confirm. The same rule covers a rejection with no code and an old record whose reason could not be read.
2. **My grouping of the 75 codes**, especially (a) the posture and stance gates (`GATE_NOT_UPRIGHT`, `GATE_LEANING`, `GATE_NOT_SEATED`, ...), which I treat as technical because nothing of an attempt was measured, and (b) the codes where the app cannot tell the athlete's non-performance from a tracking failure (`VJ_NO_JUMP`, `BJ_NO_HORIZONTAL`, `SITREACH_NO_REACH`, `SITUP_NO_CYCLE`, `VJ_REACH_NOT_ABOVE`, `NO_START`, ...), which I treat as technical so that a tracking failure never takes a try. If the owner wants any of them to be an athlete foul, it is one word in the table.
3. **Technical rejections are unlimited.** There is no cap on technical retries either. If the phone keeps failing the assessor can record again indefinitely; every one has its video and is in the CSV (`technical`).
4. **`RETAKE_ENTRY` and `RETAKE_CAPTURE`** (see the note under the six reasons): drop or keep.
5. Old Height and Weight have no time stamp: their earlier values show "–" for time. Acceptable?
6. The six reasons and all new Hindi (the two new codes `AUDIT_SUPERSEDED`, `ATTEMPT_SUPERSEDED`, the report box title, "Replaced", "new reading", "Readings so far", the no-limit note, "Technical problem: not counted as an attempt") are for a native speaker.

Still open from round 1 and unchanged: the medicine ball (3 attempts, organiser question (f) open).

## Other changes in round 2

`docs/Known_Issues.md` KI-010 rewritten; `docs/USER_GUIDE.md` step 6; `docs/HANDBOOK_COMPLIANCE.md` C23 row; `docs/TUNABLES.md` (attempts section: Height/Weight, `REJECTION_CLASS`, no cap now "fixed"; two lines that said "free retake"); `docs/PILOT.md` (`attempt_status` values, `attempt_at`); matrix rows R-C22, R-C23, K-6.8, K-9.12, U-AI.8, CN-5.HEIGHT (U-AI.8 now Done). `sw.js` lists `protocol/rejections.js`.

## Round 2 test results

- `npm run verify`: green (see the last run below). e2e on this branch with `E2E_PORT=47481` and a server started under another command line (a local, uncommitted config; no `pkill`): `attempts.spec.mjs` 8/8, `attempts-camera.spec.mjs` 1/1, `main-path.spec.mjs`, `coach-order.spec.mjs`, `save-failed.spec.mjs` 2/2, `camera-sprint.spec.mjs` 2/2, `pose-jump.spec.mjs` 5/5, `pose-situps.spec.mjs` 3/3. In the first pass `camera-sprint` (hi) and `pose-situps` (hi) failed (a 30 m finish "not crossed" and a missing "stop" cue) while another job's runs loaded the machine; both pass alone on the same code (same kind of load flake as in round 1).
- Commit: one commit "Attempts round 2", no attribution lines. Nothing pushed or merged.

---

# Round 3 (senior review round 1, `02-senior.md`: CHANGES REQUIRED)

Tests were written first and seen failing: before the code changes **19 vitest tests failed and 1 pytest test failed** (retake then technical re-recording; sync with more than 12 attempts; `VJ_MOVED_TOWARD_CAMERA` class; "All n attempts rejected"; required `permitted`; the photo helper; `RETAKE_TECHNICAL`; the log of recounts; the backend Weight rule). After: 63 files, 1045 tests, backend 110.

## MAJOR 1: a retake followed by a technical re-recording

Fixed in `measure/attempts.js`: only an attempt that uses an attempt (`attemptUsesSlot`) takes `replaces` and the `AUDIT_REPLACES` line in `appendAttempt`, and `attemptsView` makes only a non-technical entry the `replacedBy` of a set-aside attempt (a `replaces` link written by an earlier build on a technical entry is ignored). `awaiting` stays on the set-aside attempt until a counted replacement exists. Tests: retake, technical, valid gives `[retaken replacedBy 3], [technical], [counted replaces 1]` with the audit line on attempt 3 and `awaiting` 1 then null; the old-build case; two set-aside attempts with technical recordings between.

## MAJOR 2: the sync cut of more than 12 attempts

`sync/attemptRows.js` `syncAttempts(..., log)`: with more than `SYNC_MAX_ATTEMPTS` (12) entries the cut keeps the counted attempt(s) first, then every other non-technical entry (set aside, superseded, beyond N: the server may hold one as valid from an earlier sync, so its not-valid row must go again), newest first, then the newest technical rejections; rows keep their true numbers and order. A cut is logged once as `SYNC_ATTEMPTS_TRUNCATED {total, sent, dropped, droppedNumbers}` (the page logs it as a warning); `log` is a required argument. Tests: 14 entries with the counted one first (sent valid, dropped numbers 2 and 3); an early set-aside attempt in a long history still sent as not valid; 16 Height readings (counted kept, newest superseded kept, cut logged); 12 entries logs nothing; the earlier 14-jump test now says the three counted attempts are all there. The earlier slice(-12) behaviour is gone.

## MINORS

1. **`VJ_MOVED_TOWARD_CAMERA` is an athlete foul** (reviewer's recommendation): `foul: true` in the catalogue and `athlete_foul` in `REJECTION_CLASS` (so 11 fouls, 64 technical). The catalogue test that lists the foul codes, `HANDBOOK_COMPLIANCE.md`, `TUNABLES.md` and the page comment are updated.
2. **"All n attempts rejected"** no longer counts technical attempts (`!x.tech` in `adaptResult`). The older test of this text used `VJ_NO_JUMP`, which is technical; it now uses the foul `VJ_RUNUP` (same intent: two rejected attempts, both languages), plus a new test with fouls and technical attempts mixed.
3. **Stale comment and `rejectKind`.** The comment above `rejected()` and the two others are corrected: `rejectKind` is "informational only". I did **not** remove the field: about 25 existing tests of the scorers, the migration and the page pin it (`result_reasons_page`, `core_migrate`, `vertical_jump`, `situpCounter`), and `situpCounter.js` and `migrate.js` are in the situps branch's area. Nothing reads it for counting (`attempts.js` writes `"nothing"` on its own synthetic `RETAKE_PENDING` result for shape only). Removing it is a clean-up for after the merge.
4. **`permitted` is required** in `resultRows`, `referenceRows` (`ExportInput.permitted`) and `planUpload`: each throws `…needs permitted…` without it (fail closed). The tests that relied on the default now pass it and a new test per function pins the throw.
5. **`best.js` and the backend.** New `best.test.js` case: Weight takes the latest valid reading, not the highest; I checked it kills the mutant (`LATEST_WINS` reduced to `["height"]` fails exactly that test). Backend: `deid.LATEST_VALID` now has `"weight"` too, with `backend/tests/test_deid_best.py` (4 tests, cheap). It was already correct as long as the phone sends earlier Weight readings as not valid, which it does; the change makes the server right even for a stale row. No API or schema change.
6. **Weight photo.** New pure `photoForReading(prevPhoto, prevValue, newValue)` in `measure/attempts.js`: a new reading keeps the earlier photo only when the number is the same. `saveManual` uses it (the earlier reading keeps its own photo under its per-attempt key). Tests: the helper, and the page wiring.

## NITs

1. `markRetake` refuses a technical rejection (`RETAKE_TECHNICAL`): it used no attempt, there is nothing to give back. A beyond-N attempt (old results only) is not refused (markRetake has no permitted count); the UI offers the button on counted attempts only.
2. `ATTEMPTS_RECOUNTED` is logged only for cells that changed, so a recounted cell is not logged again at the next start.
3. `RETAKE_PENDING` in the table: the comment says it is not an attempt's code and is listed so every rejecting code of the catalogue is in the table.
4. `docs/PILOT.md` says the agreement tool pairs every row whatever its `attempt_status` and the report should say which it used; also to count the `technical` rows per test (MINOR 1's field measure).
5. `RETAKE_CAPTURE` / `RETAKE_ENTRY`: left for the owner (below).

## Owner decisions needed (additions and restated)

1. **The "app cannot tell" codes, as built (technical, i.e. a free re-recording without limit or reason).** Listed explicitly, with the consequence on one-attempt tests (Shuttle, Sit-ups, 800 m: "Only one trial/attempt"): `BJ_NO_HORIZONTAL` (a jump under 25 cm), `SITREACH_NO_REACH`, `SITREACH_SITTING_STILL` (the athlete did not reach), `VJ_NO_JUMP`, `VJ_NO_TAKEOFF`, `VJ_REACH_NOT_ABOVE`, `SITUP_NO_CYCLE` (no sit-up curl), `SHUTTLE_TURNS` (fewer than 4 lengths seen), `NO_FINISH` (finish line not crossed; for the 800 m a did-not-finish). Consequence: for the three-attempt tests an athlete who simply jumps, reaches or throws badly does not lose an attempt when the app reads that as "nothing happened"; for the one-attempt tests (**Shuttle `SHUTTLE_TURNS`, Sit-ups `SITUP_NO_CYCLE`, 800 m / 30 m `NO_FINISH`**) the single attempt can be re-run without limit or reason whenever the app misses the start, the finish or the cycle, which Test 9 ("Only one trial") and Tests 8 and 10 do not give. The reviewer recommends making these athlete fouls except where a camera or tracking cause is likely (`NO_START`, `BALL_NOT_SEEN`, `BALL_NO_LANDING`, `VJ_TIP_NOT_VISIBLE`, `TIME_NOT_REALISTIC*`, `RUN_LAPS_SEEN`, `BALL_DISTANCE_NOT_REALISTIC`, which stay technical). It is one word per code in `REJECTION_CLASS`; each such re-recording has its video and a CSV row (`technical`), and the pilot should count them per test. Owner to decide.
2. **`SITUP_ALL_INCOMPLETE` (new reject code in `job/situps`, no foul flag).** The situps branch is NOT merged here, so I have not classified it. Pending the owner, the safe answer is `athlete_foul` (fail closed, like `SITUP_ALL_FOULED`): elbows not reaching the knees is the athlete's performance, and "technical" would let a one-trial test be re-run without limit, against Test 9. **Exact merge steps** (from the senior review):
   1. Merge `job/situps`. `tests/protocol/rejections.test.js` "classifies EVERY rejecting code of the catalogue" will fail with `unclassified rejecting codes: SITUP_ALL_INCOMPLETE`, as designed; until it is classified the code already falls to fail-closed (it uses the trial).
   2. Add `SITUP_ALL_INCOMPLETE: "athlete_foul"` to `REJECTION_CLASS` in `src/protocol/rejections.js`.
   3. Make the agreement test pass: either set `foul: true` on the catalogue entry `SITUP_ALL_INCOMPLETE` in `core/reasons.js` (then also the list in the test "lists the rule fouls the handbook names" in `tests/core/core_reasons.test.js`), or relax the "every rule foul … and nothing else" test in `rejections.test.js` to one direction (a catalogue foul is an athlete foul).
   4. In `situpCounter.js` the rejection stamps `rejectKind: rejectKindOf(code)`: with `foul: true` it says "foul" (informational); correct the situps report wording ("a free retake") to match.
   5. Resolve the textual conflicts likely in `ios/iphone-pwa/sw.js`, `docs/matrix/requirements.json` and the rendered matrix (K-9.x rows), `docs/Known_Issues.md`; then `npm run verify`.
3. Still open from round 2: fail closed for unclassified codes (done), the grouping of the posture gates, no cap on technical retries, `RETAKE_ENTRY` / `RETAKE_CAPTURE`, the time of old Height/Weight readings, all new Hindi, the medicine ball (organiser question (f)).

## Round 3 results

- `npm run verify`: exit 0 (63 files, 1045 tests, lint, tsc, hygiene, matrix check, backend 110 passed). e2e on `E2E_PORT=47481` (no `pkill`): `attempts.spec.mjs` (8), `main-path.spec.mjs` (all variants), `save-failed.spec.mjs` (2) and `attempts-camera.spec.mjs` (1): 17 of 17 passed.
