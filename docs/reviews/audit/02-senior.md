# Job `audit`: senior review, round 1 of at most 2

Reviewer: senior developer. Branch `job/audit` (worktree `../bfa-audit`), `git diff 8979507..HEAD`: `docs/HANDBOOK_AUDIT.md`, `docs/HANDBOOK_COMPLIANCE.md` (pointer), `docs/SUBMISSION_PLAN.md`, `docs/README.md`, `docs/reviews/audit/01-developer.md`. Docs only; no code, test or footage touched. Code was read at `8979507` (the worktree's base; the diff changes no code).

## Verdict: CHANGES REQUIRED

0 BLOCKER, 2 MAJOR, 9 MINOR, 3 NIT. The audit itself (`HANDBOOK_AUDIT.md`) is accurate and complete to a high standard: every row I checked against the code was true, and I found no wrong status. Both MAJOR findings are in `SUBMISSION_PLAN.md` (dates and gates stated as the owner's when they are not, and a second schedule in the repository that the plan ignores). Fix those two, take the MINORs that are cheap, and I will re-check in round 2.

## What I checked, and the result

**1. Completeness.** I counted by hand against `.cache/handbook/khoj_tests.txt`, and by script against the file.
- Part 1 has 99 rows: general 3, Test 1 8, Test 2 4, Test 3 16, Test 4 10, Test 5 8, Test 6 8, Test 7 8, Test 8 8, Test 9 16, Test 10 6, parental height 4. Every sentence of Tests 1 to 10 and the parental-height section sits in a row (some rows hold two or three sentences of one procedure step, quoted with "..." where cut; nothing is skipped). The status counts in the summary table match the file exactly (MATCH 8, PARTLY 49, MISSING 12, INTERPRETATION 7, N/A 23; [T-GAP] 16). Part 2 has C01 to C59, all 59, with the ruling quotes matching `rulings.tsv`; counts match (9 / 28 / 4 / 3 / 15; [T-GAP] 6). Part 3 has 25 rows. The SUBMISSION_PLAN Part C covers every ruling C01 to C59 (grouped) and Part D all 116 `CN-*` matrix rows with the matrix's status unchanged (script-compared: 0 mismatches).

**2. Accuracy, 40+ rows read against the code at the cited lines** (at least 4 per test, MATCH, PARTLY and MISSING mixed). Each "what the code actually does" cell was true:
- Test 1: K1.2, K1.3, K1.6, K1.7, K1.8 (shoulders-square 0.25, knee 155, hip 152, 1.2 x torso, mask band 1.08/0.88 and clamp, head roll 1.5 when ears hidden, hold-still 1.2% and 1.5%, 3.5/5 cm/10 degrees, 80% posture share; a mask-less head-top can be GREEN, true).
- Test 2: K2.2, K2.3, K2.4 (whole kg with `Math.round` on save; BMI 15 to 200 kg).
- Test 3: K3.5, K3.9, K3.10, K3.12, K3.13 (23.0 default and editable `boxZeroCm`; no 53 cap and floor at 0; 165/162/0.058/15%; other knee 180 when hidden; wrist offset 0 when hidden; `handsChecked` computed and unused; hold 2000 ms, 3.5 cm, 400 ms, live loop 4.5 cm; extra attempt button).
- Test 4: V4.3, V4.4, V4.6, V4.7, V4.9, V4.10 (elbow hidden counts as straight; 3.2 cm lift; 4 cm dip gives `VJ_NO_TAKEOFF`; 30 cm run-up).
- Test 5: B5.3, B5.4, B5.5, B5.7 (25/20 cm, 25 cm walk-up, 38/26/28 cm, 55 cm/s, step-back skipped when `postEnd >= n - 2`, i.e. fewer than about 14 frames after landing; toe to heel with ankle substituted).
- Test 6: M6.3, M6.6, M6.7, M6.8 (no pose model on the ball test: the loop reaches `schedule(); return;` before the pose call; 1.2 to 25 m; 1.6 x marker; under 4 points).
- Test 7: S7.2, S7.5, S7.7, S7.8 (0.2 frame width between taps and to the start line; 5 x MAD, 0.0004, 3 frames, walk-back over gaps of up to 2 frames; 2.5 to 20 s).
- Test 8: H8.4, H8.5, H8.6, H8.7 (88%, 70%, 15%, 30%, 3% band; always AMBER `SHUTTLE_LINES_UNVERIFIED`; 7 to 30 s).
- Test 9: U9.3, U9.4, U9.5, U9.7, U9.9, U9.10, U9.11, U9.14, U9.16 (28/104/46/90/32/24/0.68/0.85/0.25/0.55; knee 85th percentile; missing knee taken as 90 at `situpCounter.js:145`; shoulder height stands in for a hidden elbow; "ready" 1500 ms and "go" 3500 ms; `goPending` starts the counter at the first frame after "go"; window end `f.t > goMs + 45000 + eps`).
- Test 10: E10.2, E10.3, E10.5, E10.6 (8 s departure, 1.8 x, 20 s, 80 to 1020 s).
- Parental height: P1 (server 50 to 250 cm in `schemas.py:43,45`; 422 mechanism as the age-3 test; erased on consent without the item; three digits in the app) and P3 (`R.motherSrc || "self"`).
- Rulings: C13 (manifest: camera, internet, fine location), C39 (`canManual`), C42 (no `src/sync` import in `index.html`, `uploadMedia` queues every attempt), C26, C37, C38.
- Citations: 12 further `file:line` anchors checked (`evalHeight` 1629, `evalSitReach` 2015, `pickAthlete` 2316, `sitReachBestHold` 2333, `saveManual` 3713/3719, `buildSyncBatch` 3180, `uploadMedia` 3202, `bmiOf` 5361, the Re-take button on 3747, `TESTS` 3053): all point at the code described.

**MATCH rows (17).** I opened each named test. The ones that really assert the clause: V4.10 (`vertical_jump.test.js:16-23`, flight 0.5 s gives 30.7 cm within 2 cm, plus the 5 cm arm test), H8.6 (`sprintFinish.test.js:181-196`), M6.6 (`profile_page.test.js:14-25`), U9.9, U9.10, U9.11, U9.16 (`situpCounter.test.js`), C21, C26/C28 (`coach-order.spec.mjs` asserts both orders and the reload), C30, C37, C38. Three MATCH rows have a weaker proof than the table says: S7.7 and C48 (finding 4), C29 (finding 3), and C41 (finding 12). They stay MATCH if the citation or test is fixed, so none is a MAJOR.

**3. "Passes silently" (21 items), 6 checked and all true:** #1 (hidden wrist, `handsChecked` unused), #2 (other knee 180), #3 (`angleDeg` returns 180 for a zero vector, `geometry.js:39`), #4 (head roll 1.5), #9 (under 3 tilt readings: "cannot tell, do not block"), #12 (broad jump step-back skipped on a short tail), plus #19 and #21.

**4. The 73 invented-constant groups.** I counted the table (73 rows; 17 "yes", 3 partly, 53 not in `docs/TUNABLES.md`: consistent with the summary), and checked 10 groups against code and `TUNABLES.md`: Height bands, hold, mask band, the sit-up angles (and the true point that TUNABLES' closing paragraph wrongly says they come from the handbook), pose window, shuttle turn rule, broad-jump numbers, ball numbers, VJ side-on and cross-check, sit-and-reach hold. None is wrongly called handbook-derived. The "from the handbook" list (2 s hold, 23 and 53 cm, 90 degrees, 45 s, 800 m, 2 kg and 1 kg, attempt counts, 17 minutes) is right. The table is not exhaustive (finding 6).

**5. `SUBMISSION_PLAN.md`.** Second-hand rows are marked "(2H)" in Parts A, B and D, the statuses in D are said to be the matrix's, and the mandatory ruling list matches `docs/matrix/TIERS.md`. Dates and owners are the problem (findings 1 and 2).

**6. D1 to D12.** Each quotes the text, lists options and gives a recommendation; the quotes match the handbook and `rulings.tsv`. One option carries an unsourced number (finding 11).

**`npm run verify`.** Run twice in `../bfa-audit`. The first run failed on one test (finding 13, a timing budget, not related to this diff). The second run, and an isolated run of that test file, were green: lint, types, 927 Vitest with the coverage gate, hygiene, matrix check, backend types, contract, 106 backend tests (exit 0).

**Footage rule.** Nothing opens, reads or uploads a video or photo. Docs only. Pass.

---

## Findings

### MAJOR

**M1. `docs/SUBMISSION_PLAN.md:9` and the "Due" columns, lines 14 to 21 and every Due cell of Parts A to D: invented dates are stated as the owner's.**
Line 9 says "These are the owner's of 7 Dec". Only four dates are the owner's (brief: measurement freeze Fri 11 Dec, field validation 12 to 15 Dec, code freeze Wed 16 Dec, submission Sun 20 Dec). Everything else is the developer's proposal: the calendar gate "Thu 17 to Sat 19 Dec Packaging", and the "What must be true" lists of the 11 Dec and 16 Dec gates (which add requirements such as "state encryption" and "the organisers' email sent"), and the individual Due dates in all four parts (Mon 14 Dec keystore, Mon 14 Dec PostgreSQL load test, Thu 17 Dec for twelve items, Fri 18 Dec demo recording, Sat 19 Dec checklist, and so on). The developer report admits "three dates the owner must confirm", but the file itself says the opposite, and the "Due" header carries no "proposed" mark (only the "Owner" header does). "Nothing invented as fact" is an acceptance condition.
Fix: (a) rewrite line 9: "Four dates are the owner's: 11, 12 to 15, 16 and 20 Dec. Every other date and every gate's content in this plan is a proposal to be confirmed." (b) Rename the column "Due (proposed)" in Parts A, B, C, D. (c) In the calendar, mark Mon 7 Dec (done), and the Thu 17 to Sat 19 Dec row, as "proposed", and mark the gate contents that go beyond the owner's four names as proposed. (d) Keep "Owner (proposed)" as is.

**M2. `docs/SUBMISSION_PLAN.md` against `docs/DOCUMENT_SCHEDULE.md`: two schedules in the repository, in conflict, and the plan does not mention the older one.**
`DOCUMENT_SCHEDULE.md` already dates every FSR artifact and gives owners, and says it dated them "so that they do not all land on 17 to 19 Dec". The plan puts almost all of them there and disagrees on nearly every row: Release APK build 16 Dec (schedule) against Thu 17 Dec (plan); demo video recorded 17 Dec against Fri 18 Dec; validation report final 17 Dec against Sat 19 Dec; DEPENDENCIES.md final 10 Dec against Thu 17 Dec; HLD final 15 Dec against Fri 18 Dec; LLD final 16 Dec against Thu 17 Dec; Known_Issues final 16 Dec against Fri 18 Dec; API_Spec final 14 Dec against Wed 16 Dec; signed declaration final 15 Dec against Thu 17 Dec; user guide final 12 and 14 Dec against Thu 17 Dec; demo video owner "T" (team) against "Owner". The measurement freeze in the schedule is still Wed 9 Dec. A reader (or the owner, or an evaluator reading the repo) cannot tell which is in force.
Fix: say in the plan's header which file governs. Either (a) take the document dates from `DOCUMENT_SCHEDULE.md` into Part A (cite it per row) and list in a short table the rows where the plan deliberately moves a date and why, or (b) state that the plan supersedes `DOCUMENT_SCHEDULE.md`, update the schedule's fixed dates line (9 Dec to 11 Dec) in the same commit, and keep the documents off the 17 to 19 Dec pile-up. Either way there must be one set of document dates.

### MINOR

**3. `docs/HANDBOOK_AUDIT.md:263` (C29, MATCH): the cited test does not assert the clause.**
`e2e/tests/network-guard.spec.mjs:14` only opens the home screen and checks no request left localhost. The row says "no request leaves the device while the app runs a test path". What proves it is the fixture check in `e2e/helpers/fixtures.mjs:49` (soft check, every e2e test) together with the specs that run a measurement (`main-path.spec.mjs`, `pose-*.spec.mjs`).
Fix: cite `fixtures.mjs:49` plus the named specs, and reword the "Test" cell to say what it covers. Keep MATCH only if a spec that runs an analysis is named.

**4. `docs/HANDBOOK_AUDIT.md:153` (S7.7) and `:282` (C48), MATCH: the "start at first movement" half is not asserted.**
The cited `tests/measure/sprintFinish.test.js:150` ("keeps the start at the first movement") only checks `a.startT === b.startT` (pose run against no-pose run). It never compares the start with the true first-movement time (`T0 = 2 s`). The only absolute check on the start is indirect: `Math.abs(r.time - T) < 0.1` at line 139, which allows the start to be off by about 0.1 s.
Fix: cite `:139` for the start and say so, or (better) name or add a test asserting `|startT - T0*1000| < 2 frames`. Until then S7.7 and C48 are MATCH for the finish and PARTLY [T-GAP] for the start; state that in the Status or Test cell.

**5. `docs/HANDBOOK_AUDIT.md:114` (V4.9) and `:126` (B5.6): wrong line for the attempts test.**
Both cite `tests/protocol/profiles.test.js:101` for "3 attempts" of the vertical and broad jumps. The test at `:101` asserts ball 3, 30 m 2, shuttle 1, sit-ups 1 and sit and reach 3 only. Vertical jump 3 and broad jump 3 are asserted at `:14`. The H8.8, S7.6 and U9.12 cells are right (shuttle, 30 m, sit-ups are in `:101`).
Fix: cite `:14` for V4.9 and B5.6.

**6. `docs/HANDBOOK_AUDIT.md:335` (Part 4): the list is headed "Every constant a measurement or a rule depends on" but it is not complete.**
Numbers in the code that are neither the handbook's nor in Part 4: broad-jump centre-of-travel blend `0.60 * ankle + 0.40 * hip` (`index.html:2979`); the 12-frame pre- and post-windows for the broad jump (`2919-2922`); the vertical jump's 1.2 s countermovement window and 25-frame size windows (`2787-2790`); the 0.78 shoulder-to-foot share of height (`2650`; it appears in V4.2 but not in Part 4); the head-cut-off limit 0.008 of the frame height (`1708`); the shoulders-square limit 0.25 of the torso (`1667`). Acceptance requires every non-handbook constant to be listed.
Fix: add these rows (with the TUNABLES column "no"), re-count the groups and the 17/3/53 split in the summary and in the developer report, or change the heading to "The principal numbers" and say the table is not exhaustive. I prefer adding them; the list is what the validation tuning will be driven from.

**7. `README.md:101`, `docs/TECHNICAL.md:64`, `docs/MODEL_CARDS.md:50` still point to `HANDBOOK_COMPLIANCE.md` for content it no longer holds.**
TECHNICAL.md: "These are the open items in HANDBOOK_COMPLIANCE.md". MODEL_CARDS.md: "Where the code is looser than the handbook it says so in HANDBOOK_COMPLIANCE.md". README.md sends the reader to it as the current state. The file is now a one-line pointer.
Fix: repoint the three links to `HANDBOOK_AUDIT.md` (a docs-only change, may go in this job's last commit, or be listed for the orchestrator since they are outside the allowed reading scope).

**8. `docs/SUBMISSION_PLAN.md:31` (Part A item 1): unsupported evidence.**
"still describes structured results as planned (daily report 3 Dec)". `docs/HLD.md` and `docs/LLD.md` at this commit contain no "planned" (grep) and the HLD even mentions "structured reasons" (line 102). The statement is in the daily report of 4 Dec (`docs/daily/2026-12-04.md:128`) and is about the `job/docs-deploy` branch, which is not on this tree (156 backend tests there, 106 here).
Fix: remove the sentence, or cite the 4 Dec report and say it is about the unmerged `job/docs-deploy` copy. Related: the HLD and LLD word counts in rows 1 and 2 will change when `docs-deploy` merges; add "at `8979507`".

**9. `docs/SUBMISSION_PLAN.md` Part D: matrix statuses the audit itself contradicts are copied without a mark.**
Part D says the statuses may be stale, but four rows are contradicted by this same audit and the reader has to find that out: `CN-5.SHUTTLE` "Done: turns are detected" (audit H8.4: the touch is not detected and every shuttle is AMBER); `CN-5.VJUMP` "Done ... best of the attempts is kept" (audit K3.13 and V4.9: attempts are not enforced); `CN-7-C8` "asks only for CAMERA and INTERNET" (manifest now also has fine location, audit C13); `CN-6.1.1` and `CN-6.1.2` "no test yet" (`coach-order.spec.mjs` exists, audit C26). The developer report lists matrix rows the audit contradicts but only for K-* and FSR rows.
Fix: add a short "audit disagrees" note on those four rows (or one footnote listing them), and add the CN rows to the report's "For the orchestrator" list.

**10. `docs/HANDBOOK_AUDIT.md:77` (K2.2): implies a limit that the page does not apply.**
"A photo of the display can be added (optional, 100 KB to 1 MB, `src/protocol/limits.js`)". `WEIGHT_PHOTO_BYTES` is defined in `limits.js:38` and used nowhere (grep of `index.html` and `src/`); the plan's own `CN-6.3.1-PHOTO` row says the page never checks it.
Fix: "the range 100 KB to 1 MB is defined in `limits.js` but the page does not use it".

**11. `docs/HANDBOOK_AUDIT.md:502` (D10): a new number with no source.**
Option (a) proposes "validate 100 to 250 cm in the app" while the server's 50 to 250 cm is (Part 4) the team's own, and the handbook gives no range. 100 cm is a new invented number inside a recommendation.
Fix: write "validate to the same range as the server, to be chosen by the owner (the handbook gives none)", or list 100 as a proposal.

### NIT

**12. `docs/HANDBOOK_AUDIT.md:275` (C41, MATCH):** the named proof is `npm run backend:contract`, a staleness check of a generated file. It shows the file exists and is current, which is what the ruling asks for, but it is not a "test written from the ruling". Name a test (for example one that parses `openapi.json` as OpenAPI 3.x) or note that the basis is the generated file and its freshness gate.

**13. Flaky test seen in `npm run verify` (not in this diff).** `tests/storage/stateStore.test.js:70` ("the logic loads and writes within a budget") failed once with `load = 326 ms` against a 300 ms budget while other worktrees were running; it passed alone and on the rerun. A wall-clock budget that fails under parallel load is a flake that can turn `verify` red at the wrong moment. Orchestrator to decide (raise the budget, or measure operations rather than milliseconds); not a finding against this job.

**14. `docs/HANDBOOK_AUDIT.md:42` (summary, point 2):** "heels within 30 cm and a partner holding the feet in the sit-ups" is listed among the 12 MISSING sentences, but U9.3 (heels) is PARTLY; the twelve are K1.4, K1.5, K1.6, K3.3, K3.7, B5.3, M6.3, M6.4, H8.3, E10.3, U9.6, S7.5. List them by ID so the 12 can be recounted. (The summary is also silent on K3.3, which is MISSING.)

---

## What is good (so the next round keeps it)

- Reading the code, not the matrix: where comment and code disagree (the 30 cm run-up "handbook rule", the toe line, `AUDIT_HEIGHT_OFF_WALL` always 0, `handsChecked` unused, TUNABLES' claim about the sit-up angles) the audit says what the code does.
- The H and C classification is stated, the list of accepted H tests is published, and no row without an H test is MATCH (I found no violation, only the weaker-than-stated proofs in findings 3 and 4).
- INTERPRETATION rows and the decisions D1 to D12 carry the quoted text, so the owner can decide without opening the handbook.
- No accuracy figure is claimed anywhere; nothing here invents a tolerance.

## Round 2

Required for APPROVED: M1 and M2. Expected as well: 3, 4, 5, 6, 8 and 9 (cheap). 7, 10, 11 and the NITs may be taken or answered. Round 2 will re-run `npm run verify` and re-check the changed rows only.

CHANGES REQUIRED

---

# Round 2 (final)

Reviewer: senior developer. Scope: `git diff 7e5c261..f9f4efe` (docs only, 7 files) in `../bfa-audit`, against the round-1 findings above and the round-2 section of `01-developer.md`. No code, test or footage touched or opened.

## Verdict: APPROVED

0 BLOCKER, 0 MAJOR, 2 MINOR, 2 NIT. Both round-1 MAJOR findings are resolved. Nothing goes to the owner as a blocker.

## `npm run verify`

Run in `../bfa-audit` at `f9f4efe`: exit 0. Lint, types, 60 Vitest files / 971 tests (coverage gate), hygiene, matrix check, backend types, contract, 106 backend tests (97.2% coverage). Green first time this round (the round-1 flake in `stateStore.test.js` did not recur; it is still the orchestrator's to decide).

## M1: only four owner dates, the rest proposed. RESOLVED

- `SUBMISSION_PLAN.md:9` now says four dates are the owner's (Fri 11 Dec, 12 to 15 Dec, Wed 16 Dec, Sun 20 Dec) and that every other date and each gate's content beyond its name is a proposal.
- The calendar marks the four gates "(owner)", Mon 7 Dec "(done)", the 17 to 19 Dec row "a proposed window", and its header says the content is a proposal.
- All four Due headers (lines 42, 74, 97, 149) read "Due (proposed)"; the Owner headers read "Owner (proposed)". I found no remaining "owner's" claim on a date that is not one of the four. Owner dates inside the rows are labelled "(owner)" only for the field-validation window and the 20 Dec upload.

## M2: one set of document dates. RESOLVED

- `DOCUMENT_SCHEDULE.md` is named as governing in both files (plan line 9 and Part A intro; schedule line 3).
- `git diff` of `DOCUMENT_SCHEDULE.md` confirms two changed lines only: the fixed-dates line (now 11 Dec freeze, 12 to 15 Dec field validation, 16 Dec, 20 Dec, plus the sentence saying the file governs) and the validation-report row's "measurement freeze 9 Dec" to "11 Dec". No other date there changed.
- 19 rows of Part A compared with the schedule: HLD (draft 9, final 15), LLD (12, 16), model cards (8, 12), validation (12, 17), user guide English final 12 and Hindi final 14, Known_Issues (9, 16), API_Spec final 14, DB_Schema final 14, demo video (rehearsal 16, recorded 17), presentation (13, 18), declaration (12, 15), consent forms final 12, data inventory final 12, BUILD.md/install README final 16, DEPENDENCIES final 10, APK (build 16, rebuilt 17), test accounts final 16, README and zip (draft 18, final 19; assembled 18, checked 19). All match row by row. Parts B and C repeat the same dates (HLD 15, LLD 16, demo 17, validation final 17, declaration 15, forms and inventory 12, checklist 19): consistent. No "Thu 17 / Fri 18 / Sat 19" leftovers.
- The "Where this plan moves or adds a date" table (release keystore 14 Dec, PostgreSQL load test 14 Dec, iOS decision 11 Dec, organisers' email 11 Dec, source and legacy removal 18 Dec, measurement freeze) is accurate for each row it has. Completeness is finding R2-1.

## Minors 3 to 12 and 14 and the five "AUDIT DISAGREES" rows

- **3 (C29):** fixed. `fixtures.mjs:49` is the soft check ("the app must not try to reach any host but localhost"); it is an auto fixture; the three named specs (`camera-sprint.spec.mjs:28`, `pose-situps.spec.mjs:66`, `pose-jump.spec.mjs:89`) are tests that run an analysis and take `watch`. `network-guard.spec.mjs:5,14` are described correctly (the guard blocks and records; the home screen makes no request). MATCH stands.
- **4 (S7.7, C48):** fixed. `sprintFinish.test.js:133` asserts the finish within one frame; `:139` is `Math.abs(r.time - T) < 0.1`; the cell says the start is proven only to about 0.1 s through the total time, that `:150` does not assert the start, and marks it [T-GAP]. The cited-tests table and C48 now cite `:133,139`. MATCH kept as I allowed in round 1.
- **5 (V4.9, B5.6):** fixed. `profiles.test.js:14` asserts `vertical_jump: 3, broad_jump: 3`; the cells say so.
- **6 (constants):** fixed. Three rows added; I checked the cited lines: `index.html:1708` (`H * 0.008`), `:1667` (`0.25 * torsoPx`), `:2650` (`refHeightCm * 0.78`), `:2655-2658` (20-frame windows, 75th percentile), `:2720` (8 frames), `:2731/2739/2788-2790` (25 frames; 1200 ms dip window), `:2919-2922` (12 frames), `:2979` (`0.60 * ankle + 0.40 * hip`). All true. I recounted Part 4 by script: 16 "yes" plus 1 "yes (age, move)" = 17, 3 "partly", 56 others = 76. The summary's 76 / 17 / 3 / 56 is correct, and the heading now says it is not proven exhaustive.
- **7:** `README.md:101`, `TECHNICAL.md:64`, `MODEL_CARDS.md:50` repointed to `HANDBOOK_AUDIT.md`. The remaining mentions are `docs/README.md` (an intended pointer line) and `tools/cleanup/CHANGESET.md` (historical, disclosed).
- **8:** the "planned" sentence is gone; HLD and LLD word counts say "at `8979507`".
- **9:** CN-5.SHUTTLE, CN-5.VJUMP, CN-7-C8, CN-6.1.1, CN-6.1.2 each carry an "AUDIT DISAGREES" note (plan lines 174, 175, 177, 178, 248). I checked each against the audit: H8.4 (every shuttle AMBER), K3.13 and V4.9 (attempts not enforced), C13 (manifest has fine location; no test that Play Services is absent), C26 (coach-order spec, both sequencings) and C52 (no individual-mode end-to-end test; `main-path.spec.mjs:46` runs `COACH`). All five are true. The note also tells the orchestrator to correct the matrix rows.
- **10 (K2.2):** fixed; `WEIGHT_PHOTO_BYTES` is defined at `ios/iphone-pwa/src/protocol/limits.js:38` and used only by `tests/protocol/limits.test.js:68` (no page or `src` use).
- **11 (D10):** fixed; no invented range.
- **12 (C41):** fixed; the cell says it is the generated file and its freshness gate, not a test from the ruling.
- **14:** the twelve MISSING rows are listed by ID and I confirmed them against the Part 1 status column by script (K1.4, K1.5, K1.6, K3.3, K3.7, B5.3, M6.3, M6.4, S7.5, H8.3, U9.6, E10.3); U9.3 is PARTLY as stated.
- **13:** not in scope; unchanged.

## Findings (round 2)

### MINOR

**R2-1. `docs/SUBMISSION_PLAN.md:44` (heading "Where this plan moves or adds a date") and line 61 after the table: the table does not list every date the plan adds.**
The sentence after it ("No document date of DOCUMENT_SCHEDULE.md is otherwise changed") is true. But the plan also adds proposed dates that are not in the table and not in DOCUMENT_SCHEDULE.md: FSR-2.ABOUT 16 Dec, FSR-3.6 16 Dec, FSR-4.2.5 14 Dec, FSR-8.1 14 Dec, C10 and "page sync wired" 14 Dec, the Hindi reviewer tasks 14 Dec, the test-accounts question 11 Dec, and the second-machine BUILD.md check 16 Dec. Each is marked "(proposed)" or sits under "Due (proposed)", and the header says the plan governs non-document tasks, so no date is misrepresented; the only problem is the table's claim to list "every" deviation. Also, `DOCUMENT_SCHEDULE.md` has a "Demo script" row (draft 12 Dec, final 15 Dec) that the plan never lists.
Fix: add one line under the table: "Dates of non-document tasks (checks, sync wiring, phone runs, questions to the organisers) are this plan's own proposals and are not listed here", and add the demo script (final 15 Dec per DOCUMENT_SCHEDULE.md) to Part A or Part B. No re-review needed.

**R2-2. `docs/DOCUMENT_SCHEDULE.md:17` and `:21` (not in the changed lines): stale text next to the new owner dates.**
The validation-report row still says "device runs 6 to 9 Dec" next to "measurement freeze 11 Dec", and the owner's field validation is 12 to 15 Dec. Presentation and others stay as the schedule's own proposals. The developer limited the change to the fixed-dates line and the freeze mention, as the brief required, and that is what the diff shows, so this is not a regression.
Fix: when the owner next edits that file, change "device runs 6 to 9 Dec" to "field validation 12 to 15 Dec". Orchestrator's list, not this job's.

### NIT

**R2-3. `docs/reviews/audit/01-developer.md` round-2 section:** says "907 Vitest"; `verify` at `f9f4efe` reports 971 (round 1 saw 927). Correct the number or drop it.

**R2-4. `docs/HANDBOOK_AUDIT.md` Part 4 summary:** the "56 not in its tables" includes one row marked "n/a". Say "56 not in its tables or not applicable" or recount; this does not change the total of 76.

## Round-2 conclusion

M1 and M2 are fixed, every minor claimed is as claimed (I opened the lines for 3, 4, 5, 6 and 10 and the five disagreement rows), and `verify` is green. The two MINOR findings and two NITs are optional for this job and may go to the orchestrator.

APPROVED
