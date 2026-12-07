# consent-save: senior review, round 1 of 2 (7 Dec 2026)

Reviewed: `git diff 8c2db6b..4296237` on `job/consent-save` (worktree `/Users/harshitharp/bfa-consent-save`). Code by the main session, not a developer agent. Footage rule: nothing in the diff or in my checks opens, reads or uploads a video or photo; all data is synthetic.

## Verdict: CHANGES REQUIRED

One MAJOR (the claim "recording stays blocked" is not true, and the hole is reachable on exactly the path this job adds), plus minors. The rollback code itself is correct and well tested; the gap is in what the rollback is claimed to guarantee.

## What I ran
- `npm run verify` on the branch: exit 0 (918 tests in 59 files pass, lint, types, hygiene, `matrix:check` 622 rows, backend 106 passed). Nothing is red.
- Scratch copy under the session scratchpad (`.../scratchpad/scratch`, node_modules symlinked), never in the repo or /tmp:
  - `npx playwright test consent-save-failed`: 2 of 2 pass on the unmodified code.
  - Mutant M1 (`recordConsent` failure path always `delete a.consent`, losing the earlier consent on re-sign): killed by "a re-signature that cannot be saved keeps the earlier consent" (1 failed, 10 passed).
  - Mutant M2 (`registerAthlete` failure path does not restore `selectedAthleteId`): killed by the first registerAthlete test (1 failed, 10 passed).
  - Mutant M3 (remove the `VDB.del(sigKey)` cleanup): killed, but only by the source-text test in the unit suite (see MINOR 3).
  - Mutant M4 (remove `C.drawn = false` in `consentsave`): killed by the e2e test (`#btnConsent` not disabled).
  - Probe (throw-away spec in the scratch copy, since deleted): see MAJOR 1.
- I did not run the full Playwright set (owner's budget rule: once, on the final commit).

## Findings

### MAJOR 1. An athlete without a saved consent can still be started in a session; the "blocked" claim is false (consent fails closed)
Where: `ios/iphone-pwa/index.html:3716-3724` (`registerAthlete` sets `VW.picked[id] = true` before any consent exists), `:3597-3601` (`pickedMap`, the count `n` and the Start button read only `P[a.id]`), `:5737` (`startsession` filters on `pickedMap()` only, no `a.consent` check). Nothing downstream re-checks consent: the only other readers of `.consent` (grep done: 3156, 3183, 3597, 3609, 3611, 5254, 5309, 5462, 5599-5610, 5646, 5735, 5777-5779, 5795) are the pick handler, the sync list (`:5795`), PDF, location and display. `openTest`/`SCR.cell`/capture do not check it.

The hand-over, the test comment, the matrix text ("the athlete keeps no consent so it cannot be picked or recorded") and the new toast ("so this athlete cannot be assessed yet") all rely on the in-memory consent gating pick, startsession and capture. Only `pick` and the initial default in `pickedMap` read `a.consent`; `startsession` does not.

Reproduced end to end in the scratch copy with the real UI, storage working: register and sign athlete one; from the setup screen register athlete two, then press back on the consent screen without signing. Setup shows "Second Adult ... Consent needed" and the button reads "Start assessment · 2 athletes" and is enabled. Pressing it stored `state.session.athleteIds` with both ids, the unconsented one included. The failed-consent path of this job lands in the same place: `recordConsent` rolls the consent back but `VW.picked[id]` stays true from `registerAthlete` (and `consentsave` only sets `VW.picked = null` on success), and the screen stays on consent, from where back goes to setup (`PARENT.consent = "setup"`). The e2e tests do not catch it because they register from home, where `VW.picked` is still null.

The hole pre-dates this branch (the `VW.picked[id] = true` line is moved code), but this job's purpose is "consent fails closed" and its matrix rows (CN-7.1.1 blocker) and user message assert the gate, so it must be closed here.

Fix expected:
1. `startsession`: `const ids = state.athletes.filter(a => a.consent && pickedMap()[a.id]).map(a => a.id)`.
2. Setup count: `n = state.athletes.filter(a => a.consent && P[a.id]).length` (`:3601`), so the button and the list agree.
3. `registerAthlete`: do not set `VW.picked[id]` (the athlete has no consent; the successful consent path already sets `VW.picked = null` so it is recomputed). Adjust the "works" unit test, which currently asserts `VW.picked[a.id]` is true, and the "full storage" test accordingly (picked unchanged).
4. New regression tests, written first: (a) a unit test that an athlete with no consent is not in the ids `startsession` would use (drive the page's `ACT.startsession` or extract the filter into a small named function and test that); (b) an e2e step in the existing spec: register a second athlete from setup, fail or skip the consent, go back, and expect the Start button to count only consented athletes and the stored `session.athleteIds` to exclude the new one.
5. Optional defence in depth (not required for approval, say so if not done): refuse in `openTest` / `SCR.cell` when `!a.consent`.

### MAJOR 2 (same cause, evidence). Matrix and hand-over over-claim
Where: `docs/matrix/requirements.json` and `docs/REQUIREMENTS_MATRIX.md` rows CN-7.1.1, U-DP.1, U-DP.2 ("the athlete keeps no consent so it cannot be picked or recorded"); `docs/reviews/consent-save/01-developer.md` ("Recording stays blocked because pick, startsession and the sync list all read a.consent").
Fix expected: after MAJOR 1 is fixed and tested, keep the sentence and cite the new tests; until then it must not stand. Status staying "Partly" is right. Re-run `npm run matrix`.
(Counted as one blocker-class issue; I list it separately only so the evidence edit is not forgotten.)

### MINOR 3. The "recording is blocked" unit test cannot fail for the reason it names
Where: `tests/consent_save.test.js`, test "recording is blocked after the failure". It asserts `state.athletes.filter(x => x.consent)` is empty, which restates the rollback test; it never exercises pick, startsession or the sync list. Same for the source-text tests (they prove the order of text in the handler, not behaviour; M3 was caught only by one).
Fix expected: replace with the behavioural test from MAJOR 1 item 4; keep the source checks as second layer only.

### MINOR 4. Signature cleanup failure is untested and silent to the assessor
Where: `index.html:5759`. `VDB.del(sigKey).catch(...)` logs `CONSENT_SIGNATURE_CLEANUP_FAILED`, which is correct (no empty catch, no personal data, orphan is removable later through `removeAthlete` / `VDB.removeFor(athleteId)`), but no test makes `VDB.del` reject, and the fire-and-forget call is not awaited so a test cannot see it complete.
Fix expected: one test (unit with a fake VDB, or e2e with a patched `IDBObjectStore.delete`) that a rejecting delete logs the code once and leaves the screen and state as in the normal failure. Awaiting the delete before `return` is acceptable and makes this deterministic.

### MINOR 5. The cleanup log entry is the only record that a signature image of a person is left on the phone with no consent
Where: same line. The image is the signer's signature (personal data) kept without a saved consent record. Acceptable as logged, but the hand-over should list it under "known limits" and the owner should know that removing the athlete deletes it.
Fix expected: one line in 01-developer.md (or a reply file); no code.

### NIT 6. Pre-existing stale matrix citations were remapped, not corrected
Where: matrix rows CN-7.1.1 (`index.html:5551`, `:3839`) and U-DP.1/2 (`:5503`, `:5539`, `:5638`) point at lines that are not consent code (roster summary, a style div, a chart circle); they were already stale at 8c2db6b (old 5522/3810/5474) and the positional remap preserved that. I checked 101 distinct re-mapped citations by position and the remap is consistent; none points into the changed lines. The two new citations (`:3716`, `:3731`) are correct.
Fix expected: when MAJOR 1 is fixed, point the consent-gate citations at the real lines (`SCR.consent`, `pick`, `startsession`, `registerAthlete`, `recordConsent`).

## Checks that passed (with evidence)
- Rollback completeness. `registerAthlete`: athlete removed by `indexOf`, `selectedAthleteId` restored, `VW.picked[id]` deleted (id is new, so no earlier value to restore); `VW.picked` null case guarded. `recordConsent`: `had`/`before` snapshot restores consent (same object on re-sign, tested), deletes the key when there was none (tested with `"consent" in a`), restores all four parent fields (tested); the clear only happens when `clearParentHeights` is true. No await between mutation and `persist()`, so no render can see the half state. `toast()` calls `render()`, which calls `persist()`, but both handlers roll back before toasting, so a render-time save writes the rolled-back state (a later good save does not write the athlete or consent; tested).
- `persist()` returns `r.ok` and also sets `VW.saveFailed` so the storage-full banner shows; one `STATE_SAVE_FAILED` per run of failures; the new logs add `ATHLETE_NOT_SAVED` / `CONSENT_NOT_SAVED` with a constant message and no name, age, school or signer (asserted by regex in two tests).
- Signature image: new `sigKey` is deleted on failure; the earlier consent's `sigKey` is not touched (correct, it is still the consent in force). Success path unchanged. On re-sign success the old image stays orphaned (pre-existing, out of scope).
- `consentsave` failure: stays on the consent screen, `C.drawn = false`, typed fields kept, toast re-renders the pad blank (e2e proves it; mutant M4).
- `persist()` call sites whose result is ignored (29 sites in total, listed so the CTO can see them): 3223 (media upload journal mark), 3911, 4267, 4397, 4426, 4605 (calibration), 3976, 4451 (track lines), 4537, 4553, 4563, 4572, 4613 (A4, camera distance, box zero), 4178, 5846 (assessor name, settings), 5845, 5849 (sync settings), 5812 (`sync.last`), 5672 (`render()`, every render). None of them writes an athlete, a consent or a result. Sites that check the result: 647 (`saveCountedResult`), 3708, 3721, 3735 (new), 5700 (`removeAthlete`), 5877 (recovery). The only other writers of athlete data are `removeAthlete` (checked) and the roster/stateful import at `:3156`, which only reads. So no other path writes athlete or consent data unchecked.
- Messages: both new toasts have English and Hindi through `t(...)`; tests assert Hindi script. The four strings are not native-reviewed (already on the Hindi list in the hand-over).
- No measurement, protocol or threshold code changed: the index.html diff is 37 added, 5 removed lines, all in the two new functions and the two handlers. No network calls, no debug logging, no empty catch, no secrets, no real footage.
- Matrix edits: statuses unchanged (Partly); evidence adds "Not run on a phone" and names the mutants honestly except for the over-claim in MAJOR 2. S-ERR.3 text adds only the logging claim, which is true.

## Not a finding, for the owner
The registration form accepts ages 5 to 25 only (`regOK`, unchanged), so pilot adult volunteers older than 25 cannot be registered. The hand-over asks the owner to confirm; I agree it needs a decision before 10 Dec, but it is outside this diff.

## Next step
Round 2: apply MAJOR 1 (items 1-4) and the MAJOR 2 evidence edit, address MINOR 3 and 4, rerun `npm run verify` and the new e2e step, and hand back. I will re-run my four mutants and the probe.

CHANGES REQUIRED
