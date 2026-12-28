# consent-save: developer hand-over (3 Dec 2026)

**Written by the main session, not by the `developer` agent** (the weekly usage limit stopped all agents until Sat 5 Dec 9:30 PM IST; the owner asked for this branch to be prepared meanwhile, 3 Dec). **Not reviewed.** It goes to the senior-developer and then the CTO (consent is in the CTO's scope) after the reset, and merges by Tue 8 Dec, before field validation starts on 10 Dec. Branch `job/consent-save`, worktree `../bfa-consent-save`, based on `dev-hemanth` 8c2db6b.

## The problem (CTO re-gate R1 / T13)
`saveath` (register an athlete) and `consentsave` (record a consent) put the athlete or the consent into the state and never checked that the save worked. At the storage limit an assessor could register a child, be told "Consent recorded", and record videos; if the app was then killed the phone held videos with no saved athlete or consent record, and no screen could remove them (CN-7.1.1, U-DP.1/2, CN-7.1.2, "consent fails closed").

## What changed (`ios/iphone-pwa/index.html` only, plus tests and docs)
- New top-level `registerAthlete(R)`: builds the athlete, pushes it, selects it, calls `persist()`. If the save fails it removes the athlete, restores `selectedAthleteId` and the pick list, logs `ATHLETE_NOT_SAVED` (no name, age or school), shows a bilingual message and returns `null`. `ACT.saveath` returns without resetting the form or leaving the screen when it gets `null`.
- New top-level `recordConsent(a, consent, clearParentHeights)`: same pattern (snapshot and restore, the same `persist()`-returns-ok rule as `saveCountedResult`). It also restores the parents' heights that "no parent height" would have cleared, and an earlier consent on a re-signature (the same object). Logs `CONSENT_NOT_SAVED` (no personal data). `ACT.consentsave` shows "Consent recorded" and goes back **only** when it returns true; otherwise it sets `C.drawn = false` (the pad is blank after the redraw), removes the stored signature image with `VDB.del(sigKey)` (log `CONSENT_SIGNATURE_CLEANUP_FAILED` if that fails) and stays on the consent screen.
- Recording stays blocked because the setup count and startsession (`eligibleAthletes`), the pick handler (`pickNeedsConsent`), the sync list (`athletesToSync`) and the result screens (`consentBlocks`) all read `a.consent`, which is now only set when it was saved. (Round 1 of this file said pick, startsession and the sync list; the senior found startsession did not read it. Fixed in round 2, see below.)
- Matrix: CN-7.1.1, U-DP.1, U-DP.2 (evidence, code and tests added; **status unchanged, Partly**) and S-ERR.3; 180 shifted `index.html:N` citations re-mapped by line position (none pointed into changed lines). `npm run matrix` run.

## Tests (written first, seen failing)
- `tests/pages/consent_save.test.js`, 11 tests: all 11 failed before the code (`registerAthlete`/`recordConsent` did not exist). They drive the page's own functions with a storage that throws QuotaExceeded and check the state, the toast, the log (no personal data), that a later good save does not write the item, Hindi, and two source checks on the two handlers. Five mutants each fail the suite: no consent rollback (3 tests fail), athlete not removed, parents' heights not restored, `persist()` result ignored (4 fail), `consentsave` ignoring the result.
- `e2e/tests/consent-save-failed.spec.mjs`, 2 tests, real UI, no camera: a failed registration keeps the form and stores nothing new; a failed consent shows no "Consent recorded", stores no consent, removes the stored signature, and signing again with the storage working records it. 3 runs, 2 of 2 passed each. Three mutants each fail it (consent shown as recorded, signature not removed, athlete kept).

## Not done / for the reviewers
- The four new inline strings (two English, two Hindi) are **not reviewed by a native speaker** (add to the Hindi list).
- `removeAthlete` is untouched here; `saveManual` was fixed earlier.
- Not run on a phone. The full Playwright set has **not** been run on this branch (per the owner's budget rule: once, on the final commit before merge, after the reviews).
- The registration form accepts ages 5 to 25 only (`regOK`, `index.html` line 3575 area, unchanged). The pilot's "adult volunteers" must therefore be 25 or under; for older volunteers the form will not enable Save. **Owner to confirm that is intended.**
- Other paths that write consent or athlete data without checking `persist()` were not searched beyond these two handlers; a reviewer may look (grep `persist()` call sites whose result is ignored).

---

# Round 2 (7 Dec 2026): answer to docs/reviews/consent-save/02-senior.md (CHANGES REQUIRED)

Developer agent, worktree `/Users/harshitharp/bfa-consent-save`, branch `job/consent-save`. No measurement, protocol or threshold code changed. No video or photo opened; all data synthetic.

## Matrix ids
CN-7.1.1, U-DP.1, U-DP.2 (status stays **Partly**), S-ERR.3 (text and tests). `npm run matrix` re-run.

## MAJOR 1: an athlete with no saved consent could be started in a session (fixed)
Tests first, seen failing: 10 of 20 unit tests in `tests/pages/consent_save.test.js` failed (the functions did not exist, and `registerAthlete` still picked the athlete); in the real UI, with the old code, the Start button read "· 2" and the stored `session.athleteIds` held the unconsented athlete (e2e tests 3 and 4 of the spec failed on exactly that).

`ios/iphone-pwa/index.html`:
- `eligibleAthletes(athletes, picked)` (new, pure): picked AND `a.consent`. `startsession` now builds the ids from it, and `SCR.setup` computes the count `n` from it, so the button, the list and the stored ids agree.
- `registerAthlete`: no longer sets `VW.picked[id]` (and so no longer has to undo it on failure). The athlete has no consent yet; the consent-return path (`consentsave` success sets `VW.picked = null`) rebuilds the list through `pickedMap()`, which picks an athlete with a consent. Checked as before: with no earlier session the new athlete is picked and counted after the consent is saved (unit test and e2e test 5). Unchanged older behaviour, not touched: when an earlier session exists (`state.session.athleteIds`), `pickedMap()` keeps only the athletes of that session, so a newly consented athlete is shown unticked and has to be ticked by hand; this was already the case before, because `consentsave` always nulled the list.
- `pickNeedsConsent(athletes, id)` (new): the pick handler uses it (same behaviour, now testable). `athletesToSync(athletes)` (new): the sync list `syncnow` uses (same filter, now testable).
- Defence in depth, done (the senior marked it optional): `consentBlocks(route, athletes, athleteId)` (new, pure) is true for the `cell`, `manual` and `capture` routes when the athlete `curA()` would give has no consent. `render()` checks it first: it sets the route to `setup`, logs `CONSENT_MISSING_BLOCKED` (route only, no personal data) and shows a bilingual message (`consentBlockedMessage`). This also covers a saved route restored at start-up and every `nav()`/back path, so no capture or entry screen opens for an athlete without a saved consent. Message: "This athlete has no saved consent, so no result can be recorded yet. Sign the consent first." with a Hindi text (not native-reviewed, add to the Hindi list).
- `consentBlocks` keeps its route list inside the function so the unit loader (which takes top-level functions only) sees it.

Tests (behaviour, not source text):
- `tests/pages/consent_save.test.js`, now 20 tests. New: register a second athlete from the setup screen with the page's own `registerAthlete` and `pickedMap`, then the count/startsession ids exclude it; same after the pick list is rebuilt; same when the list wrongly says true; after the consent is saved it is picked again; after a failed consent `pickNeedsConsent`, `eligibleAthletes` and `athletesToSync` all exclude it (this replaces the old "recording is blocked" test that only restated the rollback: MINOR 3); `consentBlocks` for every result route and for the non-result routes; the message in both languages. The handlers are checked by source text only as a second layer.
- `e2e/tests/consent-save-failed.spec.mjs`, now 6 tests, real UI, no camera: register a second athlete from the setup screen and back out (button "· 1", athlete shown "Consent needed", stored `session.athleteIds` is only the consented athlete, the new athlete has no consent); the same with a consent that cannot be saved; the same athlete consented normally is counted and in the session; a saved route "cell" for the unconsented athlete opens the setup screen with the message (the message is recorded by a MutationObserver because it lasts about two seconds). The demo athletes of a fresh app have no consent, so the spec compares against the registered athletes by name.
- Mutants run on the unit suite: `eligibleAthletes` without the consent condition fails 1 test; swallowing the cleanup error fails 1 test. Not re-run: the senior's four mutants M1 to M4 (the senior will).

## MAJOR 2: matrix and hand-over evidence
Rows CN-7.1.1, U-DP.1, U-DP.2 now say what is tested: the sentence "cannot be picked or recorded" is backed by the tests above (unit and e2e, named in the row's `tests`), the status stays Partly, "Not run on a phone" kept, and the limit on the signature image is in the evidence. The round-1 sentence in this file ("Recording stays blocked because pick, startsession and the sync list all read a.consent") is replaced by what is now true: recording is blocked because the setup count and `startsession` (`eligibleAthletes`), the pick handler (`pickNeedsConsent`), the sync list (`athletesToSync`) and, as a second gate, the result screens (`consentBlocks`) all read `a.consent`.

## MINOR 3 (done), MINOR 4 (done), MINOR 5 (done), NIT 6 (done)
- MINOR 3: see the unit tests above (pick, startsession ids, sync list after a failed consent).
- MINOR 4: the cleanup is now `await discardUnsavedSignature(sigKey)` before `return` in `consentsave`. Unit tests with a fake media store: a working delete is called with the key and logs nothing; a rejecting delete logs `CONSENT_SIGNATURE_CLEANUP_FAILED` exactly once at level error with no personal data, does not throw, and leaves the state, navigation and toasts untouched (the screen and state stay as in the normal failure; e2e covers the screen).
- MINOR 5: listed under known limits below and as `docs/Known_Issues.md` KI-010.
- NIT 6: the three rows now cite the real lines: `eligibleAthletes`, `pickNeedsConsent`, `athletesToSync`, `consentBlocks`, `registerAthlete`, `recordConsent`, `SCR.consent`, `render()`, the pick handler, `startsession`, `consentsave`. Because the new helpers shifted lines again, all 187 `index.html:N` citations after line 3595 were re-mapped by position from the round-1 commit's line numbers (three insertions: +17 after 3595, +5 after 3741, +5 after 5671); the `code` lines of the three rows were then set by hand.

## Known limits (additions)
- **Orphan signature (KI-010):** if a consent cannot be saved and the removal of its just-stored signature image also fails, the image (personal data) stays on the phone with no consent record. It is logged (`CONSENT_SIGNATURE_CLEANUP_FAILED`) and removed when the athlete is removed (`removeAthlete` calls `VDB.removeFor(athleteId)`). The owner should know that removing the athlete deletes it.
- A newly consented athlete is not auto-ticked when an earlier session exists (unchanged, see MAJOR 1).
- The log has no viewer yet, so `CONSENT_MISSING_BLOCKED` and the cleanup failure are seen only in an exported log.

## Test results
- `npm run verify`: exit 0; 59 files, 927 Vitest tests passed; lint, types, hygiene, `matrix:check` (622 rows) and backend (106 passed) green.
- `e2e/tests/consent-save-failed.spec.mjs` only (not the full Playwright set, per the owner's rule): 6 of 6 passed with `E2E_PORT=47411`.
- One `npm run verify` run (while other jobs' Playwright runs loaded the machine) stopped in `matrix:check` with "1 Vitest test(s) failed"; the same suite run alone passed 927 of 927 and the next full `npm run verify` was green (exit 0). I did not find which test failed that once (matrix:check does not print it), so a load-sensitive test elsewhere is possible; not investigated.
- Environment note: other jobs' Playwright runs share the default port 47321 and one of them killed a test server during one of my runs (connection refused on reload, and "port already used" errors). Those runs were discarded; the result above is from a run on its own port with no other Playwright process running.

## Unsure about
- Putting the result-screen gate in `render()` (rather than `nav()`) is the only place that also covers a saved route restored at start-up; the cost is one extra check per render. A reviewer may prefer it elsewhere.
- The Hindi of the new message is mine, not native-reviewed.
