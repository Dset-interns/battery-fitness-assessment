# 03-cto: structured results (KI-006, KI-007, KI-008)

**Branch:** `job/structured-results`, HEAD cb2315c (senior round 2: APPROVED), merge base 9b98904. Scope read: `git diff dev-hemanth...HEAD` (52 files), `01-developer.md`, `02-senior.md`, the matrix rows of the task, and the code they cite (state load and `persist()` in `index.html`, `migrate.js`, `removeAthlete`, the declaration input, `pilotCsv.js`, `log.js`).
**Checked myself:** `npm run verify` exit 0 on the branch (Vitest 864 passed in 57 files, tsc, eslint, release hygiene, `matrix check passed`, backend 106 passed). The branch merges into the current `dev-hemanth` (0f175ee) with no conflict (`git merge-tree`). No test hook, `console.*` or `debugger` was added to the app (grep of the added lines).
**Limits of this review:** the Final Submission Requirements and the Concept Note are not on this machine, so every CN- and FSR- row is judged on its second-hand matrix text only. The rulings were read through the matrix rows (R-C10, R-C14, R-C27), not from the spreadsheet. I did not repeat the senior's line-by-line diff of every band; I checked the parts named below. No video or photo was opened.

## Verdict

**NOT APPROVED**

The measurement work is sound and I would merge it as it stands, but the copy of the old state that round 2 added (KI-009) breaks a data-protection promise the app makes on screen, and it adds a way for the app to show a blank screen at start-up on a full phone. Both are small to fix. Merge after conditions C1 to C4 below; the re-gate reads only the round-3 diff and the updated review files.

## What is right (checked)

- **No band and no measured value changed.** The senior compared every band condition and value expression and mutated six limits; I checked the parts that touch stored data. `migrateResult` keeps every field except `method` and `audit` through a rest spread (`migrate.js:385-388`), so `value`, `unit`, `valid`, `confidence`, `legs`, `fouls`, `meta`, `video`, `declaration`, `photo` and `attemptsHistory` are carried as they were. A reason is only made from a number or sentence the old record holds; the rest goes under `legacy` with `LEGACY_TEXT`.
- **Signed declarations stay valid after migration.** The signed input holds `result: {value, unit, confidence}` only (`index.html:5170-5173`), and migration changes none of the three.
- **A migration that stops part-way cannot leave a half-written record.** `migrateState` works in memory. Storage is written by one `setItem` of the whole state at the first `render()` (`render()` calls `persist()`, `index.html:5586`). If the app is killed before that, the old text is still in `sai_ios_state_v5` and the next start runs the same migration again and gets the same result. If it is killed after the copy but before `persist()`, the copy is not written a second time. A record that throws is kept and marked (`legacy.error`), not dropped.
- **The requirement IDs are met as far as the rows claim.** CN-8.2.2, S-ERR.2, S-ERR.3, S-I18N.1 to S-I18N.3, K-9.10, K-9.17, S-PILOT.1 and CN-6.1.RC-3 read honestly: every amber or red result has a coded reason, tested on all nine scorers and the three caps. No row moved to Done except where it already was. S-I18N.3 is now Partly, and the row says what it covers (the catalogue only).
- **No hidden protocol change.** The limits sit in `src/protocol/limits.js` and `videoQuality.js`; the new `src/measure/bands.js` holds the team's own design values, each with a TUNABLES row. The KHOJ sit-up angles come from `situpCounter.js`.
- **No footage goes anywhere.** No network call was added. The CSV holds no name, school, ID number or video reference.

## Conditions for merge

**C1 (data protection, blocking): removing an athlete must also remove the old-state copy.**
`removeAthlete` (`index.html:5603`) deletes the athlete, the results and the recordings, and the confirm sheet tells the user: "This deletes the athlete's results, signed consent, videos and photos from this phone." After this change, any athlete who was on the phone at the first start of the new build is also in `sai_ios_state_v5_schema1`. Their name, age, gender, school, parents' heights, consent signer name and relationship, and all results stay there, and nothing ever deletes the copy. The text on screen is then untrue, and withdrawal is not fail-closed (CLAUDE.md "consent fail closed"; CN-7.1.2 and U-DP.3, "withdrawal deletes everything"). The copy also holds `state.calib.height.thumbDataUrl`, a 90x160 JPEG of the height-calibration preview (`index.html:3793-3807`).
Fix: write a regression test first. Then `removeAthlete` deletes the whole `LEGACY_BACKUP_KEY`; that is enough, because the copy is only a temporary safety net. If deleting it throws, fail closed in the same way as the recordings: nothing is removed, a bilingual toast is shown and a log entry is written. Log `MIGRATE_BACKUP_DROPPED` with no personal data. Update KI-009 ("removing any athlete deletes the whole copy") and the evidence of U-DP.3 and CN-7.1.2 in the same commit.

**C2 (pilot start-up, blocking): `persist()` must not take the app down when storage is full.**
`persist()` (`index.html:624-626`) is a bare `setItem`, and `render()` calls it before it draws. The copy can use up to 600 000 more characters in the same storage. On a phone whose state is already close to the WebView's quota (we have not measured that quota on the Narzo), the first `render()` after the update can throw. The user then sees a blank app on every start, with no message in either language. The data is still there but can only be reached over adb. The risk existed before as a gap, but this change makes it more likely.
Fix: write a regression test first. Then wrap `persist()`. On an error, if the copy exists, delete it, log `MIGRATE_BACKUP_DROPPED`, and retry once. If that also fails, show a bilingual toast ("Could not save on this phone: storage is full") and log `STATE_SAVE_FAILED`; `render()` still draws. Update S-ERR.3.

**C3 (test-only): close the two mutation holes the senior found.** These protect the claim that no band changed.
- m-R2-2: assert `confidence === "AMBER"` and exactly `["HEIGHT_SPREAD"]` on the 3.501 cm height case. At present a band computed on the rounded spread survives the suite.
- m-R2-3: pin `SITREACH_MIN_EXCURSION_CM` on its edge (5.0 cm is accepted; just under is rejected with `SITREACH_SITTING_STILL`), or correct the sentence in `bands.js` and TUNABLES that claims every constant is pinned.

**C4 (release evidence):** after round 3, run the full Playwright set and record the results in `01-developer.md`. After round 2 only `main-path` and `pose-situps` were run, yet this diff also changed `camera-sprint`, `pose-jump`, the helpers and `fakePose.mjs`. A known flake is acceptable if it passes on rerun, but say so.

The senior reviews round 3 as usual. My re-gate checks C1 to C4 only.

## Field failure modes (this change only)

| Situation | What happens | User told? |
|---|---|---|
| No network | Migration, reasons and CSV are all local. Sync sends the English text plus codes as before. | n/a |
| Low storage | The copy is skipped above 600 000 characters, or refused and logged. **`persist()` can throw and blank the app: C2.** | Not today; after C2, yes, in both languages |
| App killed during the first start | Safe; the migration is run again from the untouched old text (see above). | n/a |
| A record that cannot be read | Kept as it was, shows "Saved by an earlier version of the app; its original wording is kept" (both languages); the old words stay in the language they were written in (KI-007, left open). | Yes |
| 3 GB phone, first start | The migration is synchronous before the first screen. Its time on up to 600 000 characters has not been measured on the Narzo; the field brief asks for a stopwatch reading. | No (one-off delay) |
| 27–30 fps, hand-held, bright sun, loose clothing, several people in frame | No change to detection or bands. The reasons now name the cause (`FRAME_RATE_LOW`, `HAND_HELD`, `PHONE_NOT_STEADY`, `TRACKING_GAPS`, the side-on and gate codes) in both languages. | Yes, both languages (Hindi not yet reviewed by a native speaker, KI-005) |
| Old build installed again over the new one | The old code cannot read schema-2 records; the copy is not read by any code. | No. **Do not downgrade a phone that holds data** (in the field brief) |
| Log entries `MIGRATE_*` | The log is an in-memory ring of 200 entries (`log.js`), with no viewer and lost when the app closes. Nobody in the field will see these entries. The developer's note that "the first run on the Narzo will tell" holds only over adb. | No (task T3) |

## Gaps found (not blocking once C1 to C4 are met)

1. The matrix citations: about 410 `index.html:line` citations in rows this job did not edit no longer hold their code (senior m-R2-1). The matrix is evaluator evidence. This must be fixed before the 9 Dec freeze.
2. The copy is written for any schema-1 state, even one with no results, so it duplicates personal data with nothing to recover.
3. The copy has no removal date. KI-009 says "the release after the first real-phone run", but no task in the plan carries that.
4. `JSON.parse(rawSaved)` at `index.html:593` is unguarded. This was true before this job, but a corrupt state string still stops the app at start-up with no message.
5. The old records used in the migration tests were written by hand, not produced by the scorers at 9b98904 (senior m9). The copy is what makes this acceptable for now.
6. The Hindi: 90 of 145 catalogue codes are `NEW-HI`, and the Hindi uses two words for "result" (नतीजा and परिणाम) and two spellings of the unit (cm and सेमी). A native speaker must review it before the 9 Dec freeze (KI-005).
7. S-PILOT.1 is marked Done, but saving the CSV through the Android bridge has not been tried on a phone (the row says so). The field brief covers it.
8. Docs and API: `docs/LLD.md` still describes text in `method` and `audit`, and the `AuditItem` fields `code`, `params` and `rule` are accepted only through `extra="allow"` (senior m10).

## New tasks for the plan

| # | Task | Model | When |
|---|---|---|---|
| T1 | Matrix: give each code citation an anchor (`path#symbol` or anchor text) and make `matrix check` fail when the anchor is missing; re-point every row once | Sonnet | before 9 Dec |
| T2 | Golden schema-1 fixtures generated by the scorers at 9b98904 on synthetic data; migrate them in `core_migrate.test.js` (m9) | Sonnet | before 9 Dec |
| T3 | Persist the structured log (bounded, no personal data) and add an "export diagnostics" action, numbers and codes only, so `MIGRATE_*` and `STATE_SAVE_FAILED` can be seen after a field day (S-ERR.3) | Sonnet | before 9 Dec |
| T4 | Guard the start-up `JSON.parse` of the state: keep the raw text under a quarantine key, start clean, show a bilingual message, log it; regression test first | Sonnet | before pilot if possible, else before 9 Dec |
| T5 | Write the copy only when the old state holds at least one schema-1 result | Sonnet | with T4 |
| T6 | Remove `sai_ios_state_v5_schema1` at start-up in the first release after the pilot data is confirmed as migrated correctly; update KI-009 | Sonnet | after the 5 Dec pilot, before 20 Dec |
| T7 | Data-protection review of `state.calib.height.thumbDataUrl`: can the calibration preview show a person, and should it be kept at all? | Sonnet | before 9 Dec |
| T8 | Native-speaker Hindi review of the catalogue (90 `NEW-HI`); one word for "result", one spelling of the unit; then m7 (two sit-and-reach knee codes) and N4 | human + Sonnet | before 9 Dec |
| T9 | Knee angles shown beside their limit with matching rounding (m-R2-4) | Sonnet | before 9 Dec |
| T10 | m6 (a calibration with no `cmPerPx` is rated green): owner decision first, then one predicate for the band and the reason, or a test that the page never passes it | owner, then Sonnet | before 9 Dec |
| T11 | m10: LLD, `API_Spec.yaml`, `AuditItem` fields, one backend test | Sonnet | before 9 Dec |
| T12 | N1 dead code, N3 rounding of stored params; m8 the rule number of the second foul in the rep list | Haiku (N1), Sonnet (N3, m8) | before 9 Dec |

## Risk to the 20 Dec submission

**Low to moderate, and lower than before this job.** The change closes KI-006, KI-007 and KI-008 and gives CN-8.2.2 ("signals reduced accuracy instead of silently giving wrong results") real, tested evidence in both languages. That is central to how the confidence indicator will be judged.

The risks that remain are:
- Hindi quality (T8).
- The reliability of the matrix as evidence (T1).
- Field visibility of failures (T3).

None of these is a measurement risk.

For the 5 Dec pilot, the risk is in the update of a phone that already holds data. C1 and C2 plus the field brief cover it. The volunteers enrolled on the day will be created on the new build, so their records are never migrated.
