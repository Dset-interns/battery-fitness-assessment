# 01-developer: structured results (KI-006, KI-007, KI-008)

**Branch:** `job/structured-results` (commit 683e8b9, base 9b98904). **Written by:** the orchestrator from the report of the general-purpose agent that did the work (it ran before the review chain existed, so there is no developer-agent file for this task). **Verify on the branch:** `npm run verify` exit 0: Vitest 831 passed in 56 files, tsc and eslint clean, hygiene and matrix check passed, backend pytest 106 passed. Playwright (camera-sprint, camera-location, camera-kill, camera-quality, pose-jump, pose-situps, main-path, coach-order, network-guard) passed in the agent's runs; camera-sprint (en) rejected once on its first cold start and passed on rerun (CPU contention flake, seen before).

## Task and requirement IDs
- Every amber or red result carries at least one structured reason code (owner decision 3 Dec; CLAUDE.md engineering standards). KI-006: the vertical jump without a tape reference had none.
- Results are stored as structured data, never as display text; translation only at render time (KI-007). Migrate stored records. Pilot CSV exports codes plus an English label.
- KI-008: the live sit-up count as text with `aria-live`.
- Matrix rows: CN-8.2.2 (confidence signals reduced accuracy), S-ERR.2 (messages in both languages), S-ERR.3, S-I18N.1 to S-I18N.3. **The matrix rows were NOT updated in this commit** (a miss against CLAUDE.md; to be fixed before merge).

## What changed
- **Stored shape (resultSchema 2):** `{valid, value, unit, confidence, reasons:[{code, params?}], method:{code, params?}|null, audit:[{code, params?, valid, rule?}], rejectKind, legs, kneeDeg, fouls, meta, video, declaration, photo, attemptsHistory, legacy?}`. `method` text and `audit[].label/detail` are no longer stored. Reasons are empty when green and at least one when amber or red; each reason is the exact negation of its band condition, so no band or measurement value changed.
- **Catalogue** `ios/iphone-pwa/src/core/reasons.js` (new, 281 lines): 145 codes with English and Hindi (29 posture-gate codes, about 55 rejections, 28 reasons, 20 methods, 15 audit lines, 11 sub-phrases); `renderReason/Audit/Method/Reasons`, `englishLabel`, `withReasons`, `rejectKindOf`, `foulCode`, `finishWhyCode`; templates `{n}`, `{n:2}`, `{x:pct}`, `{x:mmss}`, `{x:code}`, `{list:2: + }`.
- **Migration** `ios/iphone-pwa/src/core/migrate.js` (new, 405 lines): `migrateResult`, `migrateState` at state load and for every `attemptsHistory` entry. Known caps, methods, notes, rejections (English and Hindi) and audit lines are parsed; anything unreadable is kept under `legacy` with the reason `LEGACY_TEXT`; never an invented reason.
- **Page** `index.html`: `rejected()`, `computeAttemptResult(Core)` for all nine tests, `shortWhy`, `adaptResult`, the sit-up foul list, `saveManual`, `buildSyncBatch`, recRow/saved/sheet screens, state load; 24 `fail()` sites now carry a `gate` code (2 more in `situps.js`). Amber reasons show on the saved screen (`#savedWhy`), the tap sheet and the report-card row.
- **Pure modules:** `limits.js`, `confidence.js`, `videoQuality.js` return reasons; `situpCounter.js` returns structured results and sets `rejectKind`; `sprintFinish.js` adds `finishAudit`.
- **Pilot CSV** (`pilotCsv.js`): `reject_reason` replaced by `reason_codes` (semicolon-joined) and `reason_labels` (short English); `tools/validation/agreement.mjs` reads either; `docs/PILOT.md` updated.
- **Sync** (`src/export/syncText.js`, new): sends the English `method` and `audit` text as before and adds `reasons` (at most 20) and the audit lines' `code`, `params`, `rule` (accepted by the backend schema).
- **KI-008:** `#liveRepCount` (`role="status"`, `aria-live="polite"`, "REPS n · FOULS n"), written only when it changes; the canvas drawing stays.
- Also: `sw.js` caches the new modules (cache v16), e2e helpers and specs, `tools/evidence` and `tools/adb/webview_smoke.mjs` seeds, `docs/Known_Issues.md` (KI-006, 007, 008 marked fixed).

## Tests
`tests/core_reasons.test.js` (every code has English and Hindi, well-formed placeholders, renderers), `tests/core_migrate.test.js` (representative old records), `tests/result_reasons_page.test.js` (the KI-006/007 gate: every path through the page scorer has a code, params fill every placeholder, no display text stored, source check against new un-coded `confidence`/`rejected(` sites), `tests/result_language_page.test.js` (en, hi, en re-render of a saved result). Existing text-based tests moved to code assertions. Playwright: language switch changes the report card, PDF area and rep list (pose-situps); reason codes asserted (pose-jump, camera-sprint).

## Known limits and things I was unsure about
- Several old texts were merged: the "phone moved" rejection of sprint, shuttle and 800 m is one code `PHONE_NOT_STEADY`; `NO_START` one text. `HAND_HELD` was reworded ("result may be less accurate"), because the old text was wrong for the ball. The "REJECTED — / FOUL —" headlines are no longer stored or shown (foul status is `rejectKind`).
- 75 new Hindi strings (`grep NEW-HI ios/iphone-pwa/src/core/reasons.js`) are written by the model and **not reviewed by a native speaker** (KI-005, before the 9 Dec freeze).
- The short-clip toast in `index.html` is still inline text, not from the catalogue.
- Broad jump can be green with a `calib` object that has no `cmPerPx`, falling back to the athlete's height with no reason (same as the old band logic; left unchanged, flagged).
- `src/core` and `src/export` have no coverage gate.
- The migration of real, old, on-device records has not been tried on a phone (only on representative records in tests).
- Matrix rows not updated (see above).
