# CTO gate: job/sinan-fixes (origin/sinan a90ef19 + 16 fix commits), 11 Dec 2026

Read: 01-senior.md (rounds 1 and 2), 02-developer.md, 03-orchestrator-fixes.md, `git diff --stat origin/sinan..HEAD` (43 files, +983/-95), `sync/serverUrl.js`, `refusals.js`, `schedule.js`, `removal.js`, the `runner.js` diff, `removeAthlete`, `backend/app/main.py` (key check, `erase_athlete`, both withdraw routes), the `landmarkSmoother.js` switch, matrix rows U-SYNC.1-3/12, CN-6.4.1-2, U-ANS.28/30, CN-7.1.2, U-PKG.16. Verify green as the orchestrator reported it (1896 vitest, hygiene, matrix, backend pytest 206); not re-run. No footage opened.

## Against the requirements
- **FSR 4.2.5 / CN-6.4.1-2, U-SYNC.12 (resumable upload, queue drains, 30 s after reconnection):** built and tested by pure tests with a fake clock (worst case 16 s in the model) and against the real backend. "Partly" is the honest status until a stopwatch on a phone confirms it (field brief). OK.
- **Consent withdrawal reaches the server:** the runner has no private queue copy (mutant killed by 3 tests); removal is refused while a run is in progress (bilingual); an athlete removed mid-run comes back as an orphan whose erase is queued; the server erases the record, consent, attempts, media, `.part` files and the de-identified subject, only for the sending device. OK.
- **Local deletion only on confirmation:** same hash and size from the server, option default OFF for new and old states. OK.
- **Identity numbers at rest:** AES-256-GCM, key from the environment only, the service refuses to start without it unless plaintext is chosen explicitly; no key in the diff (senior scan); column 300 via a new migration 0003. OK.
- **TLS:** the http refusal now uses the URL parser; bypasses from R2-2 are tests. OK.
- **Protocol rules:** no new protocol rule outside `src/protocol`. The smoother and the camera-source/continuity caps are measurement-side constants with TUNABLES/KI entries, not hidden rule changes.

## Gaps found (not blocking the merge, all field-relevant)
1. **Failed items park silently on a dead network.** A no-connection answer (`status === null`) counts toward `MAX_ATTEMPTS` 12 (`backoff.js:36,72`). A phone on Wi-Fi or mobile data with no real internet (`navigator.onLine` true) can park every item, a withdrawal included, as `failed`; only "Sync now" revives it (same as KI-025 for a refused key). Field days with weak signal make this likely.
2. **Withdrawal can miss the server** if the batch answer was lost and the athlete is then removed (no server uid on the phone). Not in a KI.
3. **Stale matrix rows** understate the work: U-SYNC.1 and U-SYNC.2 say "not yet wired into the page"; U-PKG.16 says "Missing: no queue exists".
4. **Measurement-side changes besides smoothing** (continuity cap, camera-source cap KI-027, photo re-encoding, bitrate) were never run on the Narzo; a false camera-source match would cap every result in the field at AMBER.
5. Hindi of the new messages (removal refused, address refused, refusal summary) has no native review.

## R2-1 (owner decision, not decided here)
The rest of the branch does not depend on the choice: with `LANDMARK_SMOOTHING_ENABLED = false`, `newSmoother` returns no parameters and `smoothLandmarks` hands back the raw array, so Height is identical to the calibration build. **Recommendation:** ship the field build with the switch off; choose A or B after 16 Dec with field footage (A if no measured gain).

## New tasks for the plan
- T1: a no-connection outcome does not count toward `MAX_ATTEMPTS`, and `online` revives items parked for network; standing bilingual banner while any withdrawal is `failed` (closes gap 1, part of KI-025). Regression test first.
- T2: KI entry plus server route "withdraw by device id + local id" for gap 2.
- T3: correct U-SYNC.1, U-SYNC.2, U-PKG.16 by the row script.
- T4: native Hindi review of the new strings.
- T5 (after R2-1 decision): update KI-024 and the TUNABLES row.

## Conditions
1. Merge into dev-hemanth with `LANDMARK_SMOOTHING_ENABLED = false` (or the owner's written choice of A/B/off in the daily report), tests adjusted, verify green.
2. Resolve the `pilotCsv.js` / `tests/project/pilot_csv.test.js` conflict as in senior round 2 (`reason_params` keeps its position, the four continuity columns after it), reword `docs/PILOT.md`, check `meta.take` and the camera fields land in the same `meta`, run `npm run matrix`, bump `sw.js` CACHE above dev-hemanth's.
3. Full Playwright set once on the merged tree.
4. This enters the 14 to 16 Dec field build only if, before the 13 Dec freeze, the FIELD_TEST_BRIEF phone checks 1, 5 and 6 pass on the Narzo and one iPhone and the SHA is recorded in `docs/FIELD_BUILDS.md`; otherwise the field days run the recorded calibration build and this merges after 16 Dec.

**APPROVED TO MERGE** (with conditions 1 to 4)
