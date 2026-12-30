# Job `audit` (step 3, docs only): developer report

Branch `job/audit` in `../bfa-audit`, from `dev-hemanth` at `8979507`. 16 commits, no code changed, nothing merged or pushed, no tag.

## Task, requirement IDs and acceptance

- **Task.** Write `docs/HANDBOOK_AUDIT.md` (one row per sentence of KHOJ Tests 1 to 10 and the parental-height section, per ruling C01 to C59 and per FSR section 13 item; columns: source text, code location, what the code actually does, status MATCH / PARTLY / MISSING / INTERPRETATION, the handbook-derived test), replace `docs/HANDBOOK_COMPLIANCE.md` with it (the old name now points to the new file in one line), and write `docs/SUBMISSION_PLAN.md` (every FSR section 13 item, mandatory ruling and Concept Note rule with owner, date, status, evidence; second-hand rows marked).
- **Requirement IDs covered.** Matrix: the whole KHOJ handbook family (K-*), rulings R-C01 to R-C59, FSR-12.1 to FSR-12.22, FSR-13.1 and the other FSR rows, the CN-* rows (read for the plan only, not re-checked). I did **not** edit `docs/matrix/requirements.json`: this job changes no code, other jobs are editing the matrix in parallel, and the brief says not to re-map unrelated rows. The matrix has statuses the audit contradicts; the list is below under "For the orchestrator".
- **Acceptance.** The files exist; every handbook sentence has a row; "what the code does" was read from the code; no row is MATCH without a handbook-derived test; every constant that is not the handbook's is listed as "invented, tune from validation"; the four dates are in the plan; `npm run verify` green.

## What was delivered

| File | What |
|---|---|
| `docs/HANDBOOK_AUDIT.md` | Part 1: 99 rows (Tests 1 to 10, parental height, the general table). Part 2: 59 rulings. Part 3: 25 FSR section 13 items (second-hand). Part 4: 76 groups of invented numbers (73 in round 1, three rows added in round 2). Part 5: 21 places where a check passes silently. Part 6: where the audit disagrees with the earlier compliance page, the matrix and code comments. Part 7: owner decisions D1 to D12. |
| `docs/HANDBOOK_COMPLIANCE.md` | Replaced by a one-line pointer to the audit and the plan (the old name is linked from `README.md`, `docs/README.md`, `docs/TECHNICAL.md`, `docs/MODEL_CARDS.md`). |
| `docs/SUBMISSION_PLAN.md` | Calendar with the four dates; Part A the 22 artifacts plus the iOS build, the package and the checklist; Part B the other FSR rows; Part C rulings C01 to C59 (mandatory ones in bold); Part D the 116 Concept Note rows from the matrix (the matrix's own status, not re-checked). |
| `docs/README.md` | Two index rows (audit, plan). |

Commits are by group, so a stop loses nothing: Tests 1 to 3, 4 to 6, 7 to 10 and parental, rulings, FSR and constants, silent passes and decisions, the plan.

## Results

| Part | Rows | MATCH | PARTLY | MISSING | INTERPRETATION | N/A |
|---|---|---|---|---|---|---|
| 1 Handbook | 99 | 8 | 49 (16 with no handbook-derived test) | 12 | 7 | 23 |
| 2 Rulings | 59 | 9 | 28 (6 with no handbook-derived test) | 4 | 3 | 15 |
| 3 FSR 13 | 25 | 2 | 13 | 10 | 0 | 0 |

MATCH rows: V4.10, M6.6, S7.7, H8.6, U9.9, U9.10, U9.11, U9.16; C21, C26, C28, C29, C30, C37, C38, C41, C48.

## What the reading found that the other jobs and the owner should know

These were found in the code, not in the documents. The ones marked "no job" have no owner in the step-2 brief.

1. **The 9 videos + 1 photo plan (ruling C42) is not used by the page.** `src/sync/uploadPlan.js` and its tests exist; `index.html` does not import any `src/sync/*` module, and `uploadMedia` (`index.html:3202`) queues every attempt's video. No job.
2. **The server rejects the whole sync request** if one parental height is outside 50 to 250 cm (pydantic; the same mechanism as the 422 for age 3 in `backend/tests/test_api.py:72`), while the app accepts any three-digit number and stores "self" when the source is not chosen. Read, not run. No job (owner decision D10).
3. **Sit and Reach `handsChecked` is computed and unused**, a hidden wrist passes as symmetric, and the other knee defaults to 180 degrees (jobs: sitreach covers the hands; the knee has none).
4. **`angleDeg` returns 180 degrees for coincident points** (`src/core/geometry.js:39`): a degenerate knee or elbow reads "straight". No job.
5. **Height**: head roll is set to 1.5 degrees when the ears are not visible (`index.html:1714-1716`); the audit line `AUDIT_HEIGHT_OFF_WALL` always prints 0 cm because `offWallCm` is never set (`index.html:2426`); the mask is silently dropped outside the band (job height has the last two; the 1.5 degrees is not named in the brief).
6. **Sit and Reach 23 cm is an editable field** (`index.html:4061`, `state.boxZeroCm`) with a second hard-coded 23.0 at `index.html:2096` and `2505`: a protocol number outside `src/protocol`, changeable by the assessor (decision D3). No cap at 53 cm and a reach below 0 is clamped to 0 (job sitreach).
7. **Vertical jump requires a 4 cm knee dip**; the handbook text does not (decision D4). The 30 cm run-up limit is commented as a handbook rule; it is not.
8. **Broad jump** measures from the athlete's own toe (no line exists), silently substitutes the ankle for an invisible heel or toe, and skips the step-back check when the clip ends soon after landing (job jumpsball covers the line only).
9. **The ball test runs no pose model** (`index.html:5014-5043`), so neither the stance nor the technique can be checked; the ball weight is not stored with the result and recording is not blocked when the weight is unknown (gender "O").
10. **Sit-ups**: with a hidden elbow the shoulder's height stands in (`situps.js:86`), a hidden wrist skips rule 2a, a missing knee reads 90 degrees (`situpCounter.js:145`); the floor reference for 2c is the athlete's own recent flat elbow height, so raised elbows from the start make 2c unfailable (job situps covers most).
11. **`docs/TUNABLES.md` says the sit-up angles "come from the handbook's wording"**; the handbook's Test 9 numbers are 45 s, 30 cm and 90 degrees; 28, 104, 46, 24, 0.68, 0.85, 0.25 and 0.55 are the team's and are not in the table. TUNABLES uses "tune from pilot"; the brief uses "tune from validation": one rename after the merges.
12. **`BATTERY_TESTS` holds a second copy of the attempt counts** (`index.html:519-583`), used by the "Re-take" button (`index.html:3747`), outside `src/protocol`. Job attempts.

## The "cannot verify, so AMBER" rule: where it applies in this job

This job writes no checks. Part 5 of `docs/HANDBOOK_AUDIT.md` lists the 21 places where a rule check passes silently today, with the job that is meant to close each; the places where the code already caps at AMBER with a reason are named at its end.

## Tests

No test was added or changed (docs only), so the "write the failing test first" rule has nothing to apply to. `npm run verify`: green on the branch (lint, types, coverage gate, hygiene, matrix check, backend types, contract, 106 backend tests). I did not run Playwright (nothing it touches changed).

How the citations were checked: a script confirmed that all 377 `file:line` citations in the audit point inside their file; I read the cited line for a random 34 of them and each shows the code the row describes. I did not check every line by eye.

## Owner decisions needed

D1 to D12 are in Part 7 of `docs/HANDBOOK_AUDIT.md`, each with the quoted text, the options and a recommendation. In short: which document governs (D1); extra attempts and retakes (D2); the 23 cm (D3); the vertical-jump dip (D4); ball attempts, three or two plus one (D5); the sit-up push-off reading (D6); the knee limit as a flag (D7); course and lap distances that the app cannot verify (D8); the 800 m start rule (D9); parental-height source and range (D10); the durations document of ruling C51 (D11); a second runner in the 30 m (D12). The plan adds: the iOS build, and whether "two test accounts" applies when there is no login.

## For the orchestrator

- **Matrix rows the audit contradicts** (I changed none): `FSR-12.6` says Known_Issues is missing, the file exists; `K-4.9`, `K-4.10`, `K-5.5` and `K-5.8` (three attempts, the best counts) are Done in the matrix, but the page does not enforce the number of attempts (audit rows V4.9, B5.6, B5.8); `K-4.4` (the standing reach recorded) is Done, the audit has it PARTLY (V4.4: index fingertip, heels read from the ankles). The matrix already has `R-C42` and `R-C23` as Partly. Re-run this audit after the merges.
- **Re-run before Fri 11 Dec.** Line numbers and statuses are those of `8979507`.
- Part A of the plan has three dates the owner must confirm: keystore Mon 14 Dec, demo recording Fri 18 Dec, package upload Sun 20 Dec. All owners are proposals.

## Known limits and things I was unsure about

- **Test classification (H and C) is my judgement** and decides which rows can be MATCH. I counted as H only tests whose title or header cites the clause or ruling and whose expected values come from the text or from physics; I treated every test in `tests/characterisation/` and the "page" tests as C. If the owner counts more of them, some PARTLY [T-GAP] rows become MATCH. The accepted list is at the end of Part 1.
- **Code I read only by grep or in part**: the wall-photo and A4-marker detection (`index.html:1033-1628`), the capture-screen set-up and overlays (`index.html:3918-4800`), the report and PDF code, the backend beyond the schema, the sync endpoints and the Android and Swift sources. Rows that touch them (C01, C10, C13, C35, C42, C43) rest on file names, imports, the manifest and the tests, and say so.
- **Not run**: the 422 for an out-of-range parent height (read from the schema and the age test), the "Sync now" path, the release build, any phone. I ran no tool on any video or photo and opened none.
- **Part D of the plan** copies the matrix's status and evidence for the Concept Note rows (second-hand and possibly stale); owners and dates there are by theme.
- **The FSR section 13 list** is the matrix's (22 artifacts, the iOS build, the package, the checklist). If the FSR numbers them differently the table needs renumbering.

## Round 2 (after `02-senior.md`, round 1: CHANGES REQUIRED)

Docs only; `npm run verify` re-run at the end: exit 0 (907 Vitest, matrix check, hygiene, 106 backend tests).

| Finding | What I did |
|---|---|
| **M1** invented dates stated as the owner's | `SUBMISSION_PLAN.md`: the header now says four dates are the owner's (11 Dec, 12 to 15 Dec, 16 Dec, 20 Dec) and that every other date and each gate's content is a proposal; the column is "Due (proposed)" in Parts A to D; calendar rows are marked "(owner)" for the four gates and "(done)" / "proposed window" for the rest, and the gate-contents column says it is a proposal. |
| **M2** two schedules | `DOCUMENT_SCHEDULE.md` governs the document dates (named in both files). Part A now takes each document's draft and final date from it, cited per row; a table "Where this plan moves or adds a date" lists the only deviations (release keystore 14 Dec, PostgreSQL load test 14 Dec, iOS decision 11 Dec, organisers' email 11 Dec, source/legacy removal 18 Dec) with the reason. Parts B and C were changed to the schedule's dates (the demo is recorded 17 Dec, validation report final 17 Dec, HLD 15, LLD 16, and so on). I updated `DOCUMENT_SCHEDULE.md`'s fixed-dates line to measurement freeze Fri 11 Dec, field validation 12 to 15 Dec, and its "measurement freeze 9 Dec" mention to 11 Dec; no other date there was changed or invented. I dropped my earlier idea of moving the consent forms: the schedule's source for them is the pilot's forms (5 Dec), so 12 Dec stands. |
| 3 (C29) | Test cell now cites `e2e/helpers/fixtures.mjs:49` (applied in the specs that run an analysis) and says what `network-guard.spec.mjs` covers. |
| 4 (S7.7, C48) | Cell now says the finish is proven to a frame (`sprintFinish.test.js:133`) and the start only through the total time within 0.1 s (`:139`); `:150` does not assert the start. Status kept MATCH as the reviewer allowed; the [T-GAP] for the start is stated in the cell. |
| 5 (V4.9, B5.6) | Cite `profiles.test.js:14`. |
| 6 constants | Added three rows to Part 4 (head cut-off and shoulders-square; the vertical jump's 0.78 scale and its windows; the broad jump's windows and 0.60/0.40 blend), recounted: 76 groups, 17 in TUNABLES, 3 in part, 56 not; the heading now says it is as complete as a read allowed and not proven exhaustive. |
| 7 | `README.md`, `docs/TECHNICAL.md`, `docs/MODEL_CARDS.md` repointed to `HANDBOOK_AUDIT.md`. (`tools/cleanup/CHANGESET.md` still names the old file in a historical table; left.) |
| 8 | Removed the unsupported "still describes structured results as planned"; HLD and LLD word counts now say "at `8979507`". |
| 9 | Five Concept Note rows the audit contradicts are marked "AUDIT DISAGREES" in Part D: CN-5.SHUTTLE, CN-5.VJUMP, CN-7-C8, CN-6.1.1, CN-6.1.2. Add these to the matrix rows for the orchestrator to correct. |
| 10 (K2.2) | Says the 100 KB to 1 MB range is defined in `limits.js:38` and not used by the page. |
| 11 (D10) | No new number: validation range "to be chosen by the owner (the handbook gives none)". |
| 12 (C41) | Cell says the basis is the generated file and its freshness gate, not a test from the ruling. |
| 14 | Summary point 2 lists the twelve MISSING rows by ID and notes U9.3 is PARTLY. |
| 13 | Not touched (orchestrator's). |
