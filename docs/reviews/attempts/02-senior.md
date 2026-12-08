# Senior review of job `attempts` (round 1 of at most 2)

Reviewer: senior developer. Branch `job/attempts`, commits e2f38f4, 6e34cd6, f8d3049 on dev-hemanth 8979507 (`git diff 8979507..HEAD`).
Sources read: STEP2_BRIEF.md ("J-A" and "Owner decisions of 8 Dec / J-A2", the later one wins), `khoj_tests.txt`, rulings C22 and C23, `01-developer.md` (round 1 and "Round 2").
No video or photo was opened; all data in the tests and in my scratch scripts is synthetic.

## Verdict: CHANGES REQUIRED

Two MAJOR findings (the audit link after a retake whose first re-recording is technical, and the sync dropping the counted attempt once a cell holds more than 12 attempts). Everything else is MINOR or NIT, plus a merge note for job/situps that the merge step must act on.

## What I ran

- `npm run verify` in `/Users/harshitharp/bfa-attempts`: exit 0. Vitest 63 files, 1027 tests passed. Lint, types, hygiene, matrix:check and backend (106 passed, 97% coverage) green.
- `E2E_PORT=47451 npx playwright test -c e2e/playwright.config.mjs e2e/tests/attempts.spec.mjs e2e/tests/attempts-camera.spec.mjs`: 9 of 9 passed. I did not kill any server.
- Mutants, in a scratch copy under the session scratchpad (`.../scratchpad/mut`), run against the attempts-related test files (attempts, rejections, pilot_csv, sync, attempts_page, core_reasons). 8 mutants, 7 killed, 1 survived:

| # | Mutation | Result |
|---|---|---|
| M1 | `slot <= N` to `slot <= N + 1` (a fourth attempt counts) | killed (pilot_csv, 4 attempts tests) |
| M2 | `attemptUsesSlot` returns true always (technical uses an attempt) | killed (5 tests) |
| M3 | remove "weight" from `LATEST_WINS` in `best.js` | **SURVIVED** (see M-5) |
| M4 | a retake mark is ignored | killed (pilot_csv, attempts, 5 tests) |
| M6 | unknown rejection code treated as technical (fail open) | killed (5 tests) |
| M7 | the `replacedBy` link is not made | killed (attempts, sync) |
| M8 | sync sends a set-aside or beyond-N attempt as `valid` | killed (attemptRows) |
| M9 | earlier Height/Weight readings not marked superseded | killed (attempts, pilot_csv, sync) |

## Attempts table against the handbook (my own read of `khoj_tests.txt`)

Sit and Reach 3 ("allowed three attempts", line 115); Vertical Jump 3 ("permitted three attempts", 148); Broad Jump 3 ("Three attempts are allowed", 166); Medicine Ball 3 ("given three attempts. A third attempt will be granted in cases of valid reasons", 195); 30 m 2 ("Two trials are allowed ... best time out of two attempts", 212-214); Shuttle 1 ("One attempt will be given", 239, and C22); Sit-ups 1 ("Only one trial shall be allowed unless the tester believes the athlete has not had a fair opportunity", 263); 800 m 1 ("Only one attempt", 289). Height and Weight: no number in the handbook. The developer's table and `KHOJ_ATTEMPTS` match all of this. The ball sentence is ambiguous (see the owner item the developer already raised) and is correctly left at 3 with the organiser question open. C23 text matches the implementation (assessor may retake; separate video each; no cap).

## Trace of every reader of results and attempts in `index.html`

The stored top-level result of a cell is only ever written by `cellResult(...)` (capture `finishRecording` via `countAttempt`, `saveManual`, `applyRetake`, `recountResults` at load); I grepped every `state.results[...] =` and there is no other writer. Every screen reads that top-level value or goes through `attemptsView`:

| Reader | Follows the counted-attempts rule? |
|---|---|
| Score / best (`adaptResult` out.best = `r.value`) | Yes (top-level from `cellResult`). |
| Attempt list, spread, plot, "valid" count on the result sheet | Yes (`ok` only for counted; set aside, superseded, technical, beyond-N flagged). |
| Saved sheet (`SCR.saved`) | Yes (`savedView = attemptsView`). |
| Report card and PDF (`recordBody`, `retakesBox`) | Yes; box lists set-aside and superseded with reason or time. |
| Roster, home counters, `sess()`, `athSummary`, `pendingList`, `retestList` | Yes (they read `a.r` from `adaptResult`). |
| CSV (`resultRows`) and reference template | Yes; `attempt_status`, `retake_reason`, `replaces_attempt`, `attempt_at`; `permitted` passed by `csvInput`. |
| `buildSyncBatch` | Yes via `syncAttempts` (but see MAJOR 2). |
| Camera gate, cell screen, manual entry gate | Yes, fail closed with `canRecord` (double-checked again in `finishRecording`). |
| `planUpload` (upload plan) | Pure module now takes `bestOfPermitted`, but the page never calls it (pre-existing); `uploadMedia` sends every attempt's video. Not a regression; see MINOR 4. |

No path still takes the best over all attempts. The only remaining direct `bestAttempt` over a whole history is in tests.

## Backend (`backend/app/main.py` sync, `deid.py`, `declaration.py`)

- The server upserts each attempt by `attempt_id` (the video key, or `athlete:test:no`), so an attempt synced earlier as valid and later sent as `valid=false` (retaken, beyond N, superseded) is flipped correctly, then `best_attempt` runs over every stored valid attempt. `attemptRows` sends such attempts with `valid=false`, `value=null`, `confidence=RED` and a reason: confirmed consistent.
- Declaration check (`check_attempt_declaration`) binds only athlete id, test key, attempt number and video bytes/hash; it never compares the signed result or the `valid` flag. `attempt_no` sent equals the signed `recMeta.attemptNo` (history length + 1). Nothing in verification or the 9+1 plan breaks for retaken, technical or superseded attempts.
- Height and Weight: backend `LATEST_VALID = {"height"}` takes the highest `attempt_no` among valid; Weight takes the maximum value among valid. Because the app sends every earlier Weight reading as not valid, the server sees one valid Weight and it is the latest: consistent today. But the consistency depends on the phone alone (see MINOR 5 and MAJOR 2, where an unsent stale row stays valid on the server).

## Legacy recount at load

`recountResults` runs on each start, only for cells of tests with a limit whose history holds more than N attempts that use an attempt. It does not write to storage itself (state is replaced in memory and saved by the next `persist()`); it never shortens `attemptsHistory`; a recounted cell has `was === now` on the next start, so it is not recounted twice and no data is lost (tested: same object when untouched, stable, unknown test skipped). Height and Weight pass `Infinity`, nothing is beyond the limit, cells untouched: matches the owner decision. I checked the old code: an old typed Weight/Height cell has top-level = latest typed value (`3721-3732` at 8979507), so "the latest stands" is true for old data too. The ATTEMPTS_LEGACY_RECOUNT behaviour is gone for Height/Weight. Only noise: one `ATTEMPTS_RECOUNTED` warn per unchanged cell on every start (NIT 2).

## Classification table (`protocol/rejections.js`)

- Completeness: the test takes every catalogue code with kind `reject` (75) and requires it in the table (75 in the table, none extra, none with a kind other than reject: I checked with a script). Every code the page passes to `rejected(...)` or builds into a rejection is in the table. The foul-flag agreement test makes the 10 fouls the catalogue's `foul` codes.
- Fail closed for unclassified codes (uses an attempt): agree; M6 shows the tests pin it. The cost is stated honestly in the report.
- Posture gates as technical: agree. They stop the measurement before anything of an attempt exists.
- The "app cannot tell non-performance from tracking failure" group (18 codes) is where I disagree with the developer's own principle: they fail closed for a code nobody classified but fail open for ambiguous known codes. See MINOR 1 for the specific codes and my recommendation. This is an owner decision; it does not block.
- Of the owner's six technical examples: phone moved, athlete not in frame, lines not set are covered. "Too dark or bright" and "model failure" have no reject code in the catalogue (the developer says so, and the completeness test will force classification when one appears). "Recording interrupted" is not an attempt. Accepted.

## Merge risk with `job/situps` (read only, `/Users/harshitharp/bfa-situps`)

The situps branch adds exactly one new `reject` code, `SITUP_ALL_INCOMPLETE` (no `foul` flag, described in its report as "a free retake, not a foul"). `INCOMPLETE_REP`, `REP_INCOMPLETE`, `SITUP_INCOMPLETE_UNVERIFIED`, `FOUL_2B_FORWARD` and the others are kind `part`/`reason`/`audit`, so they do not matter to the table. At merge:

1. `tests/protocol/rejections.test.js` "classifies EVERY rejecting code of the catalogue" fails with `unclassified rejecting codes: SITUP_ALL_INCOMPLETE`, as designed. Until it is classified the code falls to fail-closed, i.e. it USES the sit-up trial.
2. The agreement test ("every rule foul the catalogue marks as a foul is an athlete foul, and nothing else is") is two-way. With no `foul` flag on `SITUP_ALL_INCOMPLETE`, the only classification that passes is `technical` (free retake). That matches the situps report ("a free retake") but is a policy choice nobody has made for Sit-ups, a one-trial test: an athlete whose set has no complete rep could be recorded again with no limit and no assessor reason, which is exactly the bypass of "Only one trial" that Test 9 prohibits. `SITUP_ALL_FOULED` (rule break) uses the trial. Elbows not reaching the knees is the athlete's performance, not a camera failure.
3. The merge step must: (a) add `SITUP_ALL_INCOMPLETE` to `REJECTION_CLASS`; (b) put the question to the owner and, until answered, classify it `athlete_foul` (fail closed; consistent with `SITUP_ALL_FOULED`); (c) if so, either set `foul: true` on the catalogue entry or relax the agreement test to one direction ("a catalogue foul is an athlete foul"), and fix `rejectKind` stamping in `situpCounter.js` and the situps report wording ("free retake") to match; (d) re-run `npm run verify`.
4. Other likely textual conflicts: `ios/iphone-pwa/sw.js` (both branches change the cached file list or version), `docs/matrix/requirements.json` and the rendered matrix (K-9.x rows touched by both), `docs/Known_Issues.md`, and `index.html` near the sit-up scoring (situps touched 50 lines, none in the attempts regions I read). `reasons.js` should merge cleanly (different regions; the situps branch leaves the `foul` header comment alone).

Developer action now (cheap): add a line in `01-developer.md` "Owner decisions needed" naming `SITUP_ALL_INCOMPLETE` and the sit-up one-trial consequence, so the owner sees it before the merge.

## Findings

### MAJOR

**MAJOR 1. `ios/iphone-pwa/src/measure/attempts.js` `appendAttempt` (about line 107-111) and `attemptsView` (about line 62): the retake's replacement link goes to a technical re-recording, so the counted attempt carries no audit line naming the replaced attempt.**
Reproduced (scratch script): Shuttle N=1. Attempt 1 valid, set aside with a reason. Attempt 2 is a technical rejection (`PHONE_NOT_STEADY`): it is stamped `replaces: 1` and takes over `replacedBy` of attempt 1. Attempt 3 is the valid one that actually counts: it has no `replaces` and no `AUDIT_REPLACES`. Entries are `[1 retaken, replacedBy 2], [2 technical, replaces 1], [3 counted, replaces null]`. Consequences: the audit (cell screen, result sheet, report card "Retakes" box, CSV `replaces_attempt`) says attempt 1 was replaced by attempt 2, a recording that counts for nothing; the attempt that does count and whose video the evaluator will open names nothing; `awaiting` becomes null so the "Attempt 1 was set aside. Record a new attempt to replace it." note disappears while no counted replacement exists. The brief requires "the audit shows which one was replaced".
Fix: only an attempt that uses an attempt (`attemptUsesSlot(attempt)`, i.e. not a technical rejection) takes `replaces` / `AUDIT_REPLACES` and becomes `replacedBy` of the set-aside attempt; technical attempts leave `awaiting` unchanged. Apply the same rule in the `replaces` pass in `attemptsView` (target link only from an entry whose status is `counted`). Add tests: retake, then technical, then valid: the valid attempt carries `replaces` and the audit line, attempt 1 `replacedBy` = 3, `awaiting` is 1 until attempt 3 and null after; and the report-card/CSV text names attempt 3.

**MAJOR 2. `ios/iphone-pwa/src/sync/attemptRows.js:~41` `return rows.slice(-SYNC_MAX_ATTEMPTS)`: with no cap on retakes or technical retries, a cell can hold more than 12 attempts and the sync silently drops the oldest, which may be the counted one.**
Reproduced: Height with one valid reading followed by 13 technical rejections (or a jump with a valid attempt then 13 technical retries): `syncAttempts` returns 12 rows and none is valid, so the server records no result for a cell that the phone shows as valid. Worse, an attempt synced earlier as valid and later set aside, but now outside the last 12, is never re-sent as not valid, so the server keeps it valid and may take it as best. The owner's decision (technical rejections unlimited, no retake cap, Height/Weight unlimited readings) makes this state reachable by design; before round 2 it needed unlimited manual "extra attempts" too, but now it needs only a flaky phone.
Fix: when there are more than `SYNC_MAX_ATTEMPTS` entries, choose the 12 so that every entry that is not a technical rejection is kept first (counted, set aside, superseded, beyond N: the ones whose validity matters to the server), then the newest technical ones; if the non-technical entries alone exceed 12, keep the counted ones and the latest others and log a structured `SYNC_ATTEMPTS_TRUNCATED` entry with counts (no silent drop). Technical rejections are never valid so dropping the oldest of them is safe. Add tests for: 14 entries with the counted one first (must still be sent valid); a set-aside valid attempt early in a long history (must still be sent not valid); order and numbering unchanged.

### MINOR

**MINOR 1. `src/protocol/rejections.js` classification of "the app cannot tell" codes (owner decision item; I judge, not a blocker).** The developer's stated principle is "an athlete cannot be given unlimited tries by a code we forgot" (fail closed), but eighteen known codes where the athlete's own performance is the likely cause are open (technical). My recommendation for the owner, most to least clear: `VJ_MOVED_TOWARD_CAMERA` (text: "you walked toward or away from the camera rather than jumping on the spot": the same rule as `VJ_RUNUP`, a foul); `SITREACH_SITTING_STILL` and `SITREACH_NO_REACH` (the athlete did not reach), `VJ_NO_JUMP`, `VJ_NO_TAKEOFF`, `VJ_REACH_NOT_ABOVE`, `BJ_NO_HORIZONTAL` (a jump under 25 cm is a poor performance, not a tracking failure), `SITUP_NO_CYCLE`, `SHUTTLE_TURNS` (athlete did not reach the far line), `NO_FINISH` (a 800 m DNF). For the one-attempt tests (Shuttle, Sit-ups, 800 m) the technical reading means "one attempt" can be re-run without limit or reason whenever the app misses a start, a finish or a cycle. Keep technical only where a camera or tracking cause is the likely one (`NO_START`, `BALL_NOT_SEEN`, `BALL_NO_LANDING`, `VJ_TIP_NOT_VISIBLE`, `TIME_NOT_REALISTIC*`, `RUN_LAPS_SEEN`, `BALL_DISTANCE_NOT_REALISTIC`). Whatever the owner decides is a one-word change per code, and every such retry has its video and a CSV row, so it is auditable. Posture gates stay technical. Also record the field-validation measure: count of technical-class rejections per test in the pilot CSV.

**MINOR 2. `ios/iphone-pwa/index.html:~3150` `adaptResult`, `used = attempts.filter(x => !x.set && !x.beyond && !x.superseded).length`** counts technical attempts, so a cell with one foul and two technical retries says "All 3 attempts rejected". Fix: also exclude `x.tech` (and add a test or e2e check in Hindi and English).

**MINOR 3. `ios/iphone-pwa/index.html:~2368` and `~2376`, `~2452`, `src/core/reasons.js:19`, `src/core/types.js:105`: stale or dead wording.** The comment above `rejected()` still says a capture failure or "nothing happened" rejection "uses up an attempt until the assessor sets it aside"; round 2 made the opposite true for technical codes. `rejectKind` is still stamped ("nothing" default, line ~2376 and ~2452) though nothing reads it for counting. Fix: correct the comment; either remove `rejectKind` stamping or state in one place that it is informational only. (Do not touch `situpCounter` lines; the situps branch edits them.)

**MINOR 4. `src/sync/uploadPlan.js:~38` and `src/export/pilotCsv.js` (`permitted` optional, defaults to `Number.MAX_SAFE_INTEGER`).** A caller that forgets `permitted` silently counts every attempt (fail open), against "integrity fails closed". The page passes it everywhere today (`csvInput`, `buildSyncBatch`), and `planUpload` is not called by the page at all, but the next person to wire the 9+1 plan will not see a failure. Fix: make `permitted` required (throw or return a structured error when absent), update the two tests that rely on the default ("without a permitted count every attempt that was not set aside counts").

**MINOR 5. Surviving mutant M3 and the Weight rule in `best.js`/backend.** `LATEST_WINS = ["height","weight"]` in `src/measure/best.js` can be reduced to `["height"]` without any test failing, because the cell path takes only the last valid reading through `attemptsView`. `tests/measure/best.test.js:16` pins only Height. Fix: add `weight` (latest, not highest) next to it. Separately, `backend/app/deid.py:28` `LATEST_VALID = {"height"}` takes the highest Weight among valid attempts; it is correct only because the phone sends superseded readings as not valid. Recommend (backend, with a test in the backend suite, can be a follow-up) adding `"weight"` to `LATEST_VALID` so the server is right even for a stale row.

**MINOR 6. `ios/iphone-pwa/index.html` `saveManual`, `else if (prevPhoto) entry.photo = prevPhoto;` (unchanged line, new consequence).** With "latest stands" a new Weight reading typed without a photo inherits the photo of the previous reading, which shows a different number; the photo is meant as evidence of the displayed weight. Fix: carry the previous photo forward only when the value is unchanged, otherwise store no photo for the new reading (the earlier reading keeps its own photo, by per-attempt key); add a test.

### NIT

1. `src/measure/attempts.js` `markRetake` accepts any attempt, including a technical, beyond-N or superseded one (the UI offers the button only on counted attempts). Add a status guard or document it.
2. `index.html:~635` logs `ATTEMPTS_RECOUNTED` for every unchanged cell on every start. Log only `changed` cells, or once per cell (the log is a structured evidence trail and will fill).
3. `src/protocol/rejections.js` lists `RETAKE_PENDING` as "technical". It is not an attempt's code (it is the cell's own mark), and the entry only exists so the completeness test passes; say so in the comment, or exclude it in the test with a comment instead.
4. `tools/validation/agreement.mjs` pairs every CSV row regardless of `attempt_status`, so set-aside and superseded readings enter the agreement statistics. That is defensible (each is a measurement) but should be stated in `docs/PILOT.md` so the validation report says which it used.
5. `RETAKE_CAPTURE` overlaps the technical class and `RETAKE_ENTRY` is no longer used by any test; the developer already asks the owner. My recommendation: keep `RETAKE_CAPTURE` (for the case the app did not notice), drop `RETAKE_ENTRY` only if the owner confirms no typed test remains (Weight is typed, but needs no retake).

## Checklist items from the brief, answered

- Tests derived from the handbook and C22/C23: yes (names quote the clauses; round 1 and 2 recorded failing counts: 29 failed + 1 file not loading before the change). The property tests (counted never more than N, score never from beyond N or a set-aside attempt, slots = valid or foul not set aside) can fail; I killed M1, M2, M4, M6, M7, M8, M9 with them. Missing: retake followed by a technical re-recording (MAJOR 1), long histories in sync (MAJOR 2), Weight at `best.js` level (MINOR 5).
- `measure/attempts.js` pure: yes (no DOM, clock or global state; `atMs` comes from the caller; inputs are not mutated, tested).
- First N count, fouls use a slot, technical do not (by reason code, not by the assessor), a retake replaces only with a listed reason, nothing deleted: yes, with the MAJOR 1 exception for the audit link.
- Height/Weight latest valid counts, earlier readings superseded with time: yes (audit line `AUDIT_SUPERSEDED` holds value and ISO time; CSV `attempt_at`).
- Fail closed when no attempt is left: yes on the cell screen, the camera start, the manual entry and again at `finishRecording` (video kept, assessor told in both languages).
- New reason codes render in English and Hindi (`core_reasons.test.js`), Hindi marked `// NEW-HI`, six retake reasons listed in the report for the owner. No retake cap (tested). Retakes visible on the report card, PDF (same `recordBody`), result sheet and CSV: yes.
- Matrix rows: `matrix:check` green; R-C22, R-C23, K-6.8 and the others updated in the same commits. TUNABLES and Known_Issues KI-010 describe what the code does (checked against the code).
- Standards: no empty catch (the recount callback logs `ATTEMPTS_UNKNOWN_TEST`), no debug logs, no network calls added, no secrets. Footage rule: nothing opens or uploads real footage; the e2e uses the existing synthetic harness.

## What I need for round 2

MAJOR 1 and MAJOR 2 fixed with the tests named above; MINOR 2, 3, 4, 5, 6 fixed or each answered in one line; the `SITUP_ALL_INCOMPLETE` line added to the owner decisions; `npm run verify` green.

CHANGES REQUIRED

---

# Round 2 (final) senior review of job `attempts`

Reviewer: senior developer. Branch `job/attempts`, `git diff 6702614..9d10545` (one commit, "Attempts round 3"). Read: the diff, my round-1 findings, the "Round 3" section of `01-developer.md`, and the functions the diff touches (`attemptsView`, `appendAttempt`, `markRetake`, `syncAttempts`). No video or photo was opened; every input below is synthetic.

## Verdict: APPROVED

No BLOCKER or MAJOR finding remains. Both round-1 MAJORs are fixed and I reproduced them as fixed. Remaining items are one MINOR (an e2e test that can fail under machine load, by design of the new rule) and NITs.

## What I ran

- `npm run verify` in `/Users/harshitharp/bfa-attempts`: exit 0. Vitest 63 files, 1045 tests passed (matches the report). Lint, types, hygiene, matrix:check and backend (110 passed, 97% coverage) green.
- `E2E_PORT=47451 npx playwright test -c e2e/playwright.config.mjs e2e/tests/attempts.spec.mjs e2e/tests/attempts-camera.spec.mjs` (no `pkill`):
  - first run: 8 passed, **1 failed** (`attempts-camera.spec.mjs:19`, `expect(h[2].replaces).toBe(2)` received `undefined`; the machine was loaded, load average about 4-5);
  - the camera spec alone, twice: passed (11.3 s, 11.6 s);
  - the full set again: 9 of 9 passed.
  See MINOR 1 for why this is a test weakness and not a product bug.
- Hand reproduction in scratch scripts (session scratchpad: `repro.mjs`, `repro2.mjs`, `repro3.mjs`), calling the real modules:

| Case | Result |
|---|---|
| MAJOR 1: Shuttle N=1, attempt 1 valid, set aside; attempt 2 technical (`PHONE_NOT_STEADY`); attempt 3 valid | entries `[1 retaken, replacedBy 3] [2 technical, replaces null] [3 counted, replaces 1]`; `awaiting` is 1 after the technical recording and null after attempt 3; attempt 3 carries `AUDIT_REPLACES`, the technical one does not. Fixed. |
| MAJOR 2: jump N=3, counted attempt 1 then 13 technical retries (14 entries) | 12 rows sent, attempt 1 is sent `valid: true`; dropped numbers 2 and 3 (technical); one `SYNC_ATTEMPTS_TRUNCATED {total 14, sent 12, dropped 2, droppedNumbers [2,3]}`. Fixed. |
| MAJOR 2 variant: 17 set-aside or technical entries and the counted attempt last (18 entries) | counted attempt 18 sent valid, the newest eleven non-technical ones sent `valid: false`, the three technical ones and the oldest three set-aside ones dropped, cut logged with numbers. As specified. |
| 10 entries (nine set aside, one counted) | all 10 sent, nothing logged (no cut under the limit). |

Hand check of the cut: `rank` is 0 for counted, 2 for technical, 1 otherwise; the sort is by rank then newest first (`y - x`); the first 12 are kept and rows are returned in their original order with their true numbers. Worked on the 14-entry case: counted (rank 0) plus 11 technical (rank 2, newest first: 14 down to 4) are kept, so 3 and 2 are dropped, as the output shows.

## Round-1 findings, one by one

- **MAJOR 1: fixed.** `appendAttempt` stamps `replaces` and the audit line only when `attemptUsesSlot(attempt)`; `attemptsView` makes only a non-technical entry the `replacedBy` of a set-aside attempt (so a `replaces` written on a technical entry by an earlier build is ignored). Tests exist for the three orders (retake, technical, valid; the old-build case; two set-aside attempts with technical recordings between).
- **MAJOR 2: fixed.** See the table. `log` is a required argument; the page passes a logger that writes a structured `warn` with the code; a regex wiring test pins that (N14 below).
- **MINOR 1 (`VJ_MOVED_TOWARD_CAMERA`):** now `foul: true` in the catalogue and `athlete_foul` in the table (11 fouls, 64 technical = 75 codes). The catalogue foul list, the agreement test, `TUNABLES.md`, `HANDBOOK_COMPLIANCE.md` and the page comment all agree. Killed mutant N8.
- **MINOR 1 (the "app cannot tell" group) as owner decisions:** the nine codes (`BJ_NO_HORIZONTAL`, `SITREACH_NO_REACH`, `SITREACH_SITTING_STILL`, `VJ_NO_JUMP`, `VJ_NO_TAKEOFF`, `VJ_REACH_NOT_ABOVE`, `SITUP_NO_CYCLE`, `SHUTTLE_TURNS`, `NO_FINISH`) are listed in "Owner decisions needed" item 1 with the consequence on the one-attempt tests (Shuttle, Sit-ups, 800 m / 30 m `NO_FINISH`: an unlimited re-run with no reason) and with the eight codes that stay technical because a camera or tracking cause is likely. 9 + 8 + the moved `VJ_MOVED_TOWARD_CAMERA` = my 18; nothing lost.
- **MINOR 2 ("All n attempts rejected"):** `!x.tech` added in `adaptResult`; the old test now uses the foul `VJ_RUNUP`; a mixed foul-and-technical test added. Killed mutant N11.
- **MINOR 3 (dead `rejectKind`, stale comment):** the stale comments are corrected. `rejectKind` is **not** removed; the developer states it is informational only, that about 25 tests pin it, and that `situpCounter.js` and `migrate.js` are in the situps branch's area. I accept this: removal now would create a merge conflict with `job/situps` for no behaviour change. It is a follow-up after the merge (NIT 1 below). Nothing reads it for counting (I grepped `attempts.js` and the classifier: it is read only by display/migration tests).
- **MINOR 4 (`permitted` required):** `resultRows`, `referenceRows` and `planUpload` throw without it. The page's `csvInput` and `buildSyncBatch` pass it; no other caller exists in `ios`, `tools`, `backend` or `e2e` (grepped). Killed mutant N10 (`planUpload`); N7 is an equivalent mutant (NIT 2).
- **MINOR 5 (Weight):** `best.test.js` now pins "weight: the latest valid reading, not the highest"; my round-1 surviving mutant M3 is **killed** (1 failed: that test). The backend takes `weight` in `LATEST_VALID` with `backend/tests/test_deid_best.py` (4 tests: Weight latest not highest, Height latest, a later invalid reading does not remove the earlier valid one). Consistent with the owner decision; no schema or API change.
- **MINOR 6 (Weight photo):** pure `photoForReading(prevPhoto, prevValue, newValue)` keeps the photo only for the same number; `saveManual` uses it. Helper tests and a wiring test; killed N6 and N12.
- **NITs:** `markRetake` now refuses a technical rejection (`RETAKE_TECHNICAL`, killed N9; a beyond-N attempt is still accepted, documented, only old results); the recount is logged only for changed cells (killed N13); the `RETAKE_PENDING` table comment is corrected; `docs/PILOT.md` says the agreement tool pairs every row and the report must say which it used. `RETAKE_CAPTURE` / `RETAKE_ENTRY` left to the owner, as I recommended.

## Mutants (scratch copy `.../scratchpad/m3`, tests: measure, protocol, sync, attempts_page, core_reasons, pilot_csv, result_language_page, state_save, legs)

| # | Mutation | Result |
|---|---|---|
| M3 (round-1 survivor) | remove "weight" from `LATEST_WINS` | **killed** (best.test.js Weight case) |
| N1 | `appendAttempt` lets a technical attempt take `replaces` (MAJOR 1 reverted) | killed (2 tests) |
| N2 | `attemptsView` lets a technical entry become `replacedBy` | killed (old-build test) |
| N3 | sync ranks technical before counted (drops the counted one) | killed (2 tests) |
| N4 | sync cut not logged | killed (2 tests) |
| N5 | sync keeps the oldest instead of the newest | killed (2 tests) |
| N6 | photo carried whatever the number | killed (2 tests) |
| N7 | remove the `permitted` guard in `pilotCsv` | **survives, equivalent**: with any result present `x.permitted(...)` is then a TypeError, which still fails closed |
| N8 | `VJ_MOVED_TOWARD_CAMERA` technical again | killed (2 tests) |
| N9 | `markRetake` accepts technical | killed |
| N10 | `planUpload` guard removed | killed |
| N11 | `!x.tech` removed from "All n rejected" | killed |
| N12 | `saveManual` keeps the previous photo regardless | killed (wiring test) |
| N13 | recount logged for unchanged cells | killed (wiring test) |
| N14 | page passes a no-op logger to `syncAttempts` | killed (wiring test) |

14 mutants, 13 killed, 1 equivalent.

## The merge instruction for `SITUP_ALL_INCOMPLETE`

Written in `01-developer.md`, "Owner decisions needed" item 2, as five numbered steps for the merger. I checked it against `/Users/harshitharp/bfa-situps` (read only): the code is a `reject` entry in `core/reasons.js` line 204 without a `foul` flag and `situpCounter.js` stamps `rejectKind: rejectKindOf(why.code)`; the steps are correct and complete in substance (classify as `athlete_foul`; make the two-way agreement test pass by `foul: true` plus the fouls list in `core_reasons.test.js`, or relax it to one direction; `rejectKind` becomes "foul", informational; fix the situps wording; resolve `sw.js`, matrix, Known_Issues; verify). Two details the merger should add to step 3 (NIT 3): `docs/TUNABLES.md` `REJECTION_CLASS` counts change (11 and 64 become 12 and 65) and the catalogue comment in `HANDBOOK_COMPLIANCE.md`, if a foul count is quoted.

## Findings

### BLOCKER / MAJOR

None.

### MINOR

**MINOR 1. `e2e/tests/attempts-camera.spec.mjs:46` `expect(h[2].replaces).toBe(2)`: the test now depends on the synthetic recording producing a result that uses an attempt, and failed once under load.**
In the failing run the saved sheet showed the earlier 6.20 s and "Record next - attempt 2 / 2": the new recording was a technical rejection (most likely the 30 m finish not read on a loaded machine, a flake the developer already recorded in rounds 2 and 3 for `camera-sprint` and `pose-situps`). Before the MAJOR 1 fix a technical re-recording was also stamped `replaces`, so the line passed whatever the recording gave; the fix correctly makes it fail when the recording is technical. The product behaviour is right; the test cannot tell "recording was technical" from "link not made", and a red here under load will cost the merger time.
Fix expected (before the merge or as a follow-up, not blocking): in that test read the new attempt first and, when it is a technical rejection, fail with its reason code in the message (`expect(h[2].reasons?.[0]?.code ?? "counted", "the synthetic recording must give a result that uses an attempt").toBe("counted")`-style), or retry the recording once; and keep the link assertions only for the non-technical case. The deterministic cases are already covered in `tests/measure/attempts.test.js`.

**MINOR 2 (residual, informational). `ios/iphone-pwa/src/sync/attemptRows.js` cut when the non-technical entries alone exceed 12.**
With more than 11 set-aside or superseded attempts in one cell (reproduced with 17 retakes: attempts 1, 2 and 3 are dropped), an earlier-synced-valid attempt that now lies outside the 12 sent stays valid on the server. The fix is logged (never silent, as I asked) and the state needs 12 or more retakes in one cell, which the owner's no-cap decision allows but which is implausible. No change required now; the pilot should count `SYNC_ATTEMPTS_TRUNCATED` entries. If it ever appears, the server should mark attempts absent from a sync as not valid (a backend change, outside this job).

### NIT

1. `rejectKind` stays (informational only, pinned by about 25 tests). Remove it in one clean-up commit after `job/situps` is merged; until then do not read it for any decision.
2. `pilotCsv.js`: the `permitted` guard runs inside a generator, so with an empty `results` it throws nothing; with any result present a missing `permitted` fails closed anyway (the explicit message, or a TypeError if the guard were removed, which is why mutant N7 is equivalent). Optional: check the argument before the generator starts so the failure does not depend on the data.
3. Merge step 3 for `SITUP_ALL_INCOMPLETE`: add the `docs/TUNABLES.md` count update (see above).
4. Several page checks (`attempts_page.test.js`, `state_save`, `legs`) are regex matches on `index.html` source, not behaviour. They do fail when the wiring is removed (N12, N13, N14), which is what they are for, and the project already works this way; the e2e specs cover the behaviour.

## Checklist

- Pure functions: `attemptsView`, `appendAttempt`, `markRetake`, `photoForReading`, `syncAttempts` have no DOM, clock or global state; `log` is injected; inputs are not mutated (tests exist).
- Reason codes, structured results, bilingual: no new code strings without both languages; the only new code (`SYNC_ATTEMPTS_TRUNCATED`) is a log event; `RETAKE_TECHNICAL` is a result code of a pure function (never shown as text).
- No empty catch, no debug logs, no secrets, no network call added.
- Footage rule: nothing opens, reads or uploads real video or photos; all tests and my scripts use synthetic data.
- Matrix: `matrix:check` green; docs (TUNABLES, HANDBOOK_COMPLIANCE, PILOT) match the code.

APPROVED
