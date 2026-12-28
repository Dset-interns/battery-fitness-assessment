# Fix round 1 on origin/sinan (a90ef19), branch job/sinan-fixes

Reply to `docs/reviews/sinan/01-senior.md` (kept in the main tree) and the owner's decisions of 11 Dec. One commit per finding, in the order asked. `npm run matrix` and `npm run verify` were green before every commit (last run: 1879 vitest tests, 203+ backend tests). Playwright: only `e2e/tests/sync-auto.spec.mjs` (4 passed, ports 47441 to 47443), after the page changes of MAJOR-1, MAJOR-4 and the TLS rule. The full set was not run. No footage was opened. Commits carry no attribution line (CLAUDE.md).

## MAJOR-1 withdrawal lost during a run (commit first)
- Tests first: `tests/sync/runner.test.js` (a scripted upload that queues a withdrawal and removes another athlete's items through getQueue/setQueue: the withdrawal survives, the removed athlete is not uploaded; a withdrawal added during the results request survives), `tests/sync/runner_backend.test.js` (real backend: a withdrawal queued during the first upload is still queued after the run, the server still holds the athlete, the next run erases it, 404 afterwards; confirmed to FAIL on the old runner), `tests/sync/removal.test.js`, and a page test in `tests/storage/state_save.test.js` that runs the page's real `removeAthlete` (refused while `VW.syncing`).
- `src/sync/runner.js`: no private copy of the queue. `cur()` reads `d.getQueue()`; every change is an updater applied to the current queue by item id.
- New `src/sync/removal.js` (pure): `removalBlocked`, `queueAfterRemoval`, `batchSentEffects` (a batch answer is written down only for athletes still on the phone; a removed athlete the server received in the meantime comes back as an orphan and the page queues its erase).
- `index.html`: `removeAthlete` refuses with a bilingual toast during a run (code REMOVE_WHILE_SYNCING), uses `queueAfterRemoval`; `onBatchSent` uses `batchSentEffects`. `markUploaded` already ignored an athlete with no results (results are deleted on removal). `sw.js` module list and cache version (v31).
- Matrix: U-ANS.28, CN-7.1.2.

## MAJOR-2 core_reasons.test.js
Both deleted describe blocks restored verbatim from 9f65b85 next to the continuity block. `git diff 9f65b85 -- tests/core/core_reasons.test.js` shows 42 insertions, 0 deletions.

## MAJOR-4 30 s after reconnection
- New pure `src/sync/schedule.js`: `reconnectRuns()` (+1 s and +16 s), `delayAfterRun()` (partial run: min(next waiting item, 30 s tick), at least 1 s), constants named. `tests/sync/schedule.test.js` drives the real `reconnected`/`isDue` and the scheduling with a fake clock over 5 random delays and 60 tick phases: longest wait 16 s. The same model with the old rule (one run at +1 s) gives more than 30 s, so the test can fail. One test uses the real `runSync` to get a partial outcome.
- Page: `onlineAgain` starts both runs (two timer slots), `syncRun` schedules the follow-up. Page comment, LLD, HLD, TUNABLES row, and the evidence of U-SYNC.12, CN-6.3.10, CN-6.4.1 (test name that did not prove timing removed), CN-6.4.2, U-PLT.26, U-SYNC.3, U-VID.27 corrected to what is tested. The real-server test and the 40 s e2e poll are stated as smoke checks, not proof.

## MAJOR-3 smoothing (changed by the owner, 11 Dec: HEIGHT ONLY, no revert)
- `SMOOTHING` lists only `height`; Sit and Reach comes back as the same array object (test). Switch `LANDMARK_SMOOTHING_ENABLED` (a constant, i.e. a one-line code edit, not a runtime setting; `newSmoother(key, {enabled})` takes it as a parameter) and a test that it turns height off.
- NIT 1 done: a landmark that is not a finite number passes through and the filter restarts (test).
- `tests/height/height_smoothing.test.js`, through the page's own `computeAttemptResult`: a real 5 cm step shows through (within 0.5 cm ten frames after, within 0.3 cm at the end); a steady stand with noise of +-0.2 / 0.4 / 0.6 cm keeps value (170) and band (GREEN with and without smoothing); raw spread 0.39 / 0.78 / 1.18 cm becomes 0.15 / 0.30 / 0.46 cm; stated tolerance 0.3 cm on the value. Limit: the per-frame reading is modelled as a linear function of the head landmark (the page's pixel times cm-per-pixel relation), not the whole `evalHeight`; smoothing lowers the spread, so a stand that was AMBER only for spread (above 2.0 cm) can become GREEN: reported, not tuned.
- TUNABLES row rewritten (downstream thresholds were set on raw landmarks). KI-024: Sit and Reach held back because it can hide a bounce (4.5 cm reads about 2.9 cm), revisit with footage. The Sit and Reach knee check was not touched.

## MINOR-7, MINOR-4, MINOR-3, MINOR-2
- MINOR-7: a rejected local_id gets no fingerprint (test first). Known limit: a rejected athlete is now re-sent on every run (30 s tick) until the data changes or the server accepts it.
- MINOR-4: `create_app` raises `DataKeyError` without `BFA_DATA_KEY` unless `BFA_ALLOW_PLAINTEXT_IDS=1` (`Settings.allow_plaintext_ids`); tests set it in `conftest.py`, `serve_test.py` and `export_contract.py` pass it; README and `.env.example` say so. Tests: refusal, allowance with the warning, the variable read as "1" only.
- MINOR-3: the pattern was NOT used (one stray space in an Aadhaar number would make the server refuse the whole batch, and existing tests send spaces). The column is widened instead: 300 (worst case 257: 40 four-byte characters), in migration 0002 edited in place because it was never deployed, `models.py`, `schema.sql`, `docs/DB_Schema.sql`. Test with 40 ASCII, 40 Devanagari and 40 four-byte characters against the model's column width.
- MINOR-2: new `backend/app/healthcheck.py` (https with an unverified loopback context when `BFA_TLS_CERT` is set, port from `BFA_PORT`); Dockerfile HEALTHCHECK calls it; tests in `test_deploy_files.py` against a real local HTTPS server with a self-signed certificate (healthy), a plain probe against it (unhealthy) and nothing listening.

## MINOR-6 stale docs and KI entries
`backend/README.md` route table, `docs/LLD.md` (lines 420 area, 709, 733, 738, 215), matrix FSR-4.2.API and U-ANS.29, KI-018 closed with its evidence. New KI-024 (smoother), KI-025 (MINOR-1 refused key parks items), KI-026 (MINOR-5 page wiring by source-text tests), KI-027 (MINOR-8: camera-source cap, second video per test, bitrate is nominal).

## Owner additions of 11 Dec
- (g) Local deletion after sync is an assessor option and is OFF by default: `state.sync.deleteAfter` is undefined/false for a new phone and for an old state (`if (state.sync.deleteAfter === undefined) state.sync.deleteAfter = false`), and the page frees a video only if `mayDeleteLocal && video && state.sync.deleteAfter`. Nothing to fix; existing tests and the e2e cover it.
- (h) What existed: any `http://` address was accepted (a bare host got https). Now `src/sync/serverUrl.js` (pure, 8 behaviour tests) refuses http unless the host is localhost, 127.x, ::1, 10.x, 172.16 to 172.31, 192.168.x, .local, .lan or a name with no dot; a user name in the address does not make a public host look local. The page treats a refused address as no address (nothing is sent) and shows the bilingual message in the status line, Test connection and Sync now. Matrix U-ANS.30. Not done: certificate validity is left to the WebView.

## Not done / unsure
- MINOR-1, MINOR-5, MINOR-8 and NITs 2 to 6 are not fixed (KI-025 to KI-027 record them).
- The Hindi of the new messages (removal refused, address refused) has no native review.
- The scheduling and the removal guard are proven by pure tests and the touched e2e spec; the page wiring is also checked by source-text tests (KI-026 applies).
- Token use of this round: roughly 250k to 300k in one session (over the 120k stop; stopped here, nothing left unfinished from the brief except the items above).
