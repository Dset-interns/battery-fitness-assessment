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

---

# Re-gate (3 Dec 2026, after rounds 3 to 6)

**Branch:** `job/structured-results`, HEAD 95bf158 (senior round 6: APPROVED; the code is that of 82adc8f). Scope read: `git diff 744fc7c..HEAD` for `index.html`, `stateSave.js`, `migrate.js`, `sw.js`, `Known_Issues.md`, `E2E-001.md`, the C3 test diff and `e2e/tests/save-failed.spec.mjs`; `01-developer.md` and `02-senior.md` rounds 3 to 6; the matrix rows U-DP.3, CN-7.1.2, S-ERR.3 and S-TEST.4, and the consent rows CN-7.1.1, U-DP.1 and U-DP.2 (for the gap in G1). I also read the page code that the save rule touches: `render()`, `toast()`, the `consentsave` and `saveath` actions, and the camera button.
**Checked myself:**
- `npm run verify` on the branch: exit 0. Vitest 907 passed in 58 files, release hygiene passed, `matrix check passed`, backend 106 passed. The worktree was unchanged afterwards, apart from this file and the brief.
- **The full Playwright set on the final code: 30 of 30 passed, one run, 7.1 min.** I ran it with `git archive HEAD` in a scratch copy, on port 47455. That covers 10 spec files, including the two `save-failed` tests and pose-situps "7 clean reps (hi)". A second full run (the lead's, in the worktree) was going on the same machine at the same time, so this run was under load.
- The branch still merges into `dev-hemanth` (0f175ee) with no conflict (`git merge-tree`).
- The app has no test hook: `__failSave` exists only in the spec's init script. The APK turns on WebView debugging only when `BuildConfig.DEBUG` is set.

No video or photo was opened.

## Verdict

**APPROVED TO MERGE**

C1 to C4 are met. The answers to C2 went further than I asked, and are right: the rollback, the cell screen, the journal kept, the recovery rule, and a manual entry that is never reported as saved when it was not. They are proved at two levels: the state tests with mutants, and a real fake-camera recording in Playwright. One new gap (G1) comes from my own C2. It does not block the merge, but **it blocks the pilot build**: see release condition R1.

## The conditions

**C1 (met): removing an athlete deletes the copy, and fails closed.**
- `removeAthlete` drops `sai_ios_state_v5_schema1` first. `dropLegacyBackup` checks that the key is really gone.
- If the drop fails, nothing is removed and the user is told in both languages. If the recordings cannot be deleted, the athlete stays. If the final save fails, the app never says "removed"; it says the athlete "may still be stored". That is true, and says no more than is known.
- The log entries hold no personal data (a test checks for the names).
- `removeAthlete` is the only withdrawal path in the page (grep: no other `removeItem` or `clear` of the state). KI-009 says that any future erase or reset action must remove the copy too, and states the `stateStore` tombstone rule.
- T5 is done too: the copy is made only when there is a schema-1 result to migrate.
- U-DP.3 and CN-7.1.2 stay **Partly**, honestly: the phone is not wired to the server delete.

**C2 (met): saving never blanks the app.**
- `saveState` cannot throw. On a failure it drops the copy, tries once more, and returns `ok`.
- `persist()` returns `ok` and sets the flag behind the bilingual banner. The banner is not drawn on the capture screen and has `pointer-events:none`.
- A result that is not saved is rolled back, not shown as "Saved" and not counted. The journal stays, and the video is recovered once at the next start. The senior checked "not counted twice" in both orders.
- `storeManualEntry` rolls back too. The weight photo is written only after the entry is saved, so a failed save can no longer overwrite the earlier photo.
- `recoverUnfinishedRecordings` closes the journals only after its own save worked.
- The new log codes carry no personal data.
- `sw.js` lists `stateSave.js`, and the shell cache was raised once on this branch (v15 to v16). The APK bundles `ios/iphone-pwa` directly.

**C3 (met): the boundary tests.**
- 3.501 cm: the test now asserts `AMBER` and exactly `["HEIGHT_SPREAD"]`.
- Sit-and-reach: an excursion of exactly 5.0 cm is accepted; 4.99 cm is rejected with `SITREACH_SITTING_STILL` and `minCm` 5.
- The senior reproduced both mutant kills.

**C4 (met): the Playwright evidence.**
I decided not to accept a full run from round 3 (ae578c9) as evidence for the final commit. Rounds 5 and 6 changed `render()` (the banner is added to every screen), the start-up recovery (which camera-kill drives) and `saveManual`, and camera-kill and coach-order had not been re-run since then. So I ran the full set myself: **30 of 30 passed** (above). That is one run, not proof that the set is free of flakes:
- The pose-situps "7 clean reps (hi)" flake is pre-existing. It failed 1 of 3 on `dev-hemanth` without this branch.
- The developer measured a flake rate of about 1 to 2 specs in 28 under a full run (round 3).
- Treat a single red pose-situps or main-path test as "rerun, then investigate if it repeats", and track the flake as task T19.

No spec was changed, skipped or loosened in rounds 3 to 6. The only change under `e2e/` is the new `save-failed.spec.mjs`.

## Release condition (does not block the merge; blocks the pilot APK)

**R1 / T13 (consent fails closed when the state cannot be saved): before the 5 Dec pilot APK is built from `dev-hemanth`.**

What happens today:
- Before this branch, a full storage made `render()` throw, so the app went blank. That was bad, but in effect it failed closed: nothing could be recorded.
- Now the app keeps working, as C2 required. But two actions still ignore `persist()`. `consentsave` (`index.html:5719-5732`) sets `a.consent` and shows "Consent recorded". `saveath` (`:5695`) adds the athlete. Both rely on `render()`'s `persist()`, whose result nobody reads.
- The camera button (`btnOpenCamera`, `:3683`) only checks the consent that is in memory.

So with the storage at its quota, an assessor can do all of this:
1. register a child;
2. be told "Consent recorded";
3. record videos, which go to IndexedDB, a separate and larger store.

What follows:
- Every result is correctly rolled back.
- But if the app is then killed, the phone keeps videos of a person whose athlete record and consent were never saved. Recovery lists them under an athlete id that does not exist on disk.
- No screen can then remove them, because `removeAthlete` needs the athlete record. That breaks "consent fails closed" (CLAUDE.md), CN-7.1.1 and U-DP.1/2 (consent before recording), and CN-7.1.2 (withdrawal deletes everything).

How likely it is:
- It needs the WebView's localStorage quota to be exhausted. That is unlikely with one volunteer, and plausible on a phone that holds hundreds of athletes.
- The persistent banner does show in this case, because the state stays larger than the space left.

**Fix, regression tests first:**
- `consentsave` and `saveath` check `persist()`. On a failure they put the athlete or the consent back, delete the signature blob just written, show a bilingual "not saved" message, log `CONSENT_NOT_SAVED` or `ATHLETE_NOT_SAVED` with no personal data, and do not move on.
- The camera opens only when `persist()` returns true (bilingual refusal, log entry).
- Update CN-7.1.1, U-DP.1, U-DP.2 and KI-009.

If T13 cannot be merged in time for the pilot build:
- the pilot runs on this build with adult volunteers only;
- the brief's stop rule applies (banner seen, so stop and record nothing);
- T13 must merge before the 9 Dec freeze.

## Gaps found (beyond R1)

- **G2: the remedy in the messages may be wrong.** The banner and both "not saved" messages say "free some space". On Android, `localStorage` has a fixed quota for each origin, enforced by the WebView, that does not grow when the phone's disk is freed. The likely cause of a `QuotaExceededError` there is the app's own state size, not a full disk. An assessor who deletes photos will see nothing change. The Narzo quota has not been measured; Part C1 of the brief measures it. Then reword the remedy, for example "Sync, then remove athletes already sent; or call the team lead" (T14).
- **G3: on a real quota the banner rarely stays.** `render()` calls `persist()` first. After a rollback, the state is back to what was last saved, so the next redraw (for example the one inside `toast()`) saves it again, and the banner clears at once. In the most likely real failure, the only signal is the 2.2 s toast, together with the cell screen in place of the "Saved" sheet. Nothing is wrongly counted, so this is not an integrity defect. But an assessor who looked away misses it, and each further attempt fails the same way. The page tests and the spec use a storage that refuses every write, so they show the banner case, not the quota case. T15: a "last attempt not saved" notice that stays until it is dismissed or a save works, and a page test with a quota-limited fake storage.
- **G4 (senior m-R6-1): the spec cannot see the rollback.** It is proved only by Vitest. Fold it into T15.
- **G5: `removeAthlete` leaves entries in `state.recoveredRecordings` for the removed athlete.** They hold an id, a key, a size and a time, and no personal data, but the list is wrong after a withdrawal. This was true before this branch (T17).
- **G6 (field brief): the first brief had a hazard of data loss.** Its Console steps need the debug build. A debug-over-release install fails on the signature, and a tester who "fixes" that by uninstalling deletes the stored data. The brief now says to stop and not to uninstall. Release hygiene is right: WebView debugging is off in release.
- **Open from the first gate:** T1 to T4 and T6 to T12 are still open. T5 is done. T1 (matrix anchors) and T4 (unguarded start-up `JSON.parse`) matter most before the 9 Dec freeze. With T13, the start-up and save paths will be the last place where storage can stop the app with no message.

## New tasks for the plan

| # | Task | Model | When |
|---|---|---|---|
| T13 | Consent and registration fail closed when the state cannot be saved, and the camera opens only after `persist()` returns true (R1). Regression tests first; update CN-7.1.1, U-DP.1, U-DP.2 and KI-009 | Sonnet | before the 5 Dec pilot APK; at the latest 9 Dec |
| T14 | Measure the WebView localStorage quota and the state size per athlete on the Narzo (brief C1, numbers only). Reword the storage-full remedy to match (sync and remove athletes already sent; call the team lead), in both languages | human, then Sonnet | measure 5 Dec; fix before 9 Dec |
| T15 | A "not saved" notice that stays until it is dismissed or a save works (G3). A page test with a quota-limited fake storage. Make `save-failed.spec` force a good save before reading the state, so it proves the rollback (m-R6-1); the senior's n-R6-1 to n-R6-3 too | Sonnet | before 9 Dec |
| T16 | Add the Part C results to the evidence: the Narzo banner position, Back under the banner, the quota numbers, and one screenshot of a screen with no athlete | human | 5 Dec |
| T17 | `removeAthlete` also drops the athlete's `recoveredRecordings` entries (G5), with a test | Sonnet | before 9 Dec |
| T18 | A daily-report rule: one full Playwright run on the final commit before every merge into `dev-hemanth` that changes `index.html`, run with nothing else on the machine, and record the result | owner | now |
| T19 | Fix the pose-situps "(hi)" flake (cue-words assertion and the fake-camera permission screen) on `dev-hemanth`, from its failure traces | Sonnet | before 9 Dec |

## Field failure modes (changes since the first gate)

| Situation | What happens now | User told? |
|---|---|---|
| Storage refuses every write | The app keeps drawing. A banner at the top is shown on every screen except the camera screen. Nothing more is saved. | Yes, both languages |
| Storage at quota (the likely real case) | A result or manual value that does not fit is rolled back. The app shows the cell screen, or stays on the entry form; the journal is kept. The banner usually clears at the next redraw (G3). | Yes, a 2.2 s message in both languages |
| App killed after a result was not saved | At the next start the video is recovered and listed as not counted. It is not counted twice. If that save fails too, the journals stay for the next start. | Yes, both languages |
| A consent or registration save fails | The app shows "Consent recorded" and allows recording. The consent is only in memory (R1/T13). | Banner only; **not acceptable for the pilot build** |
| Withdrawal | The copy is deleted first and the removal fails closed. A final save that fails is reported as "may still be stored". | Yes, both languages |
| 3 GB phone, 27–30 fps, hand-held, bright sun, loose clothing, several people in frame | No change from the first gate | as before |

## Risk to the 20 Dec submission

**Low to moderate, unchanged.**

What this branch now gives:
- CN-8.2.2 has evidence in both languages.
- The migration has a safety net that is removed on withdrawal.
- A full storage no longer blanks the app or claims a result it did not save.

The new risk is narrow: R1, the consent path at quota. It is cheap to close, and it must be closed before a pilot build. The remaining risks are the same as at the first gate: Hindi quality (T8), the matrix as evidence (T1), and field visibility of failures (T3, now also T14 and T15).

The field brief has been updated to match: Part C covers the new save behaviour, and A2 and step 9 are corrected.
