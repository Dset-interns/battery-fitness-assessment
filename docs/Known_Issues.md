# Known issues

One entry per limit we know about. An entry stays here after it is fixed, with the fix, so the honest account of the app is in one place. Format: ID, status, found, what the assessor or the data sees, cause, what we do about it. Numbers come from our own tests unless the entry says otherwise.

## KI-001: Shuttle leg times are off by up to 0.13 s when the four legs are very unequal
- **Status:** accepted (owner, 2 Dec 2026). Target accuracy for the 4 x 10 m shuttle total is ±5 s, so this does not change a result's band.
- **Found:** 1 Dec 2026 by a property test (`tests/measure/motionTiming.test.js`, shuttle legs).
- **What is seen:** the total time is right; an individual leg can be 0.13 s off when two neighbouring legs differ a lot (the test found 1.8 s next to 4.5 s, not a time an athlete runs 10 m in). For realistic legs (2.0 to 3.6 s) the error is within 0.12 s.
- **Cause:** a turn is timed as the middle of the time the athlete spends within 3 % of the line end (`VERTEX_BAND`), which is biased when the approach and the departure speeds differ strongly.
- **What we do:** the property test is limited to realistic legs and says why; `VERTEX_BAND` is on the list of numbers to tune from the pilot (docs/TUNABLES.md).

## KI-002: The 30 m and shuttle finish by the torso has not been compared with a stopwatch or gates on real clips
- **Status:** open; the check is a task for the team (`tools/validation/sprint_check.mjs`).
- **What is seen:** the finish is read from the torso midpoint with the pose model near the line (ruling C48). It is tested on synthetic runners and pose sequences and end to end on a synthetic clip, never on a person.
- **Cause:** real footage may not be opened by us; only the local script the team runs prints numbers.
- **What we do:** when the pose model cannot find the athlete near the line, the motion centre stands in, the result is capped at amber, and the result says why. Until real clips have been run, rows C48, K-7.8 and U-AI.21 stay Partly.

## KI-003: The video-quality thresholds are not yet checked against real phones
- **Status:** open; confirm from the device probe.
- **What is seen:** a camera delivering less than 1280×720, or measured under 27 fps, cannot record; 27 up to 29 fps records and a green result is capped at amber.
- **Cause:** the 27 and 29 fps figures are the owner's decision; the frame rate is measured from the decoder's frames over 2.5 s and jitters.
- **What we do:** `BLOCK_BELOW_FPS` and `FULL_FPS_FROM` are listed in TUNABLES.md as "confirm from probe".

## KI-004: A moved camera is detected as a shift only
- **Status:** accepted for the pilot.
- **What is seen:** a scale reference is voided when the picture has shifted by more than 2 % of its width or height since the reference was set. A turn or a change of zoom of the phone is not detected; a reference set from an uploaded photo has no picture to compare with, so only its age and session apply.
- **What we do:** references also expire after 2 hours and on a new session.

## KI-005: Hindi wording has not been checked by a native speaker
- **Status:** open (team task).
- **What is seen:** the Hindi messages written for the new screens (video quality, scale reference expiry, the shuttle legs, the pilot checklist) are mine, not reviewed.

## KI-006: The vertical jump without a tape reference is always amber and does not say why
- **Status:** fixed 3 Dec 2026 (found 2 Dec by the pose end-to-end test).
- **What was seen:** with no scale reference the jump uses the athlete's height and is rated amber; the broad jump explained this in its method text, the vertical jump did not.
- **Fix:** the vertical jump now carries the reason `NO_TAPE_REFERENCE` (the scale came from the athlete's Height result) or `NO_TAPE_REFERENCE_AGE` (from the age table), as the broad jump does. The rule behind it, owner decision of 3 Dec: every amber or red result carries at least one structured reason. `tests/result_reasons_page.test.js` drives every path of the scorer (the nine tests, the rejections, and the caps of the short clip, the phone limits, the video quality, the side-on rule, the stale reference and the finish from the motion centre) and fails when a green result has a reason or a result that is not green has none; a second check fails when a new `confidence` or `rejected(` site is added to `computeAttemptResultCore` without a code of the catalogue.

## KI-007: The stored method text was in the language of the screen it was made on
- **Status:** fixed 3 Dec 2026 (found 2 Dec).
- **What was seen:** a Hindi session stored Hindi words in `method` and `audit`, so the English text of a result was not stable data.
- **Fix:** results are stored as data (`resultSchema` 2): `reasons` (`{code, params}`), `method` (`{code, params}`, null for a rejection), `audit` (`{code, params, valid, rule?}`) and `rejectKind`; no sentence is stored. The words are made from the catalogue (`src/core/reasons.js`, English and Hindi for every code) when a screen, the report card, the PDF or an export shows them, so switching the language re-renders a saved result. The pilot CSV exports `reason_codes` and `reason_labels`; the sync sends the English `method` and `audit` lines as before and adds `reasons` and the codes. Records saved by earlier versions are migrated when the state is loaded (`src/core/migrate.js`): what is recognised becomes a code with its numbers; what is not is kept under `legacy` with the reason `LEGACY_TEXT`, and no reason is made up.
- **Left open (small):** a result migrated from an earlier version shows its own old words where its method could not be read (they stay in the language they were written in). The Hindi of the new catalogue entries is not reviewed (KI-005).

## KI-008: The sit-up live count was drawn only on the canvas
- **Status:** Fixed 3 Dec 2026.
- **What was seen:** the count was painted on the canvas only, so a screen reader could not read it and the end-to-end test read it by matching glyphs.
- **Fix:** an element with `role="status"` and `aria-live="polite"` (`#liveRepCount`) beside the canvas shows "REPS n · FOULS n" (in the page's language), written only when it changes. The canvas drawing is kept. The end-to-end test reads the count from this text.

## KI-009: The migration of stored results (KI-007) is one-way; a copy of the old state is kept for one release
- **Status:** mitigated 2 Dec 2026 (senior review m2, CTO review conditions C1, C2 and T5 of round 3). Open until the copy is removed.
- **What is true:** the first start of the app after the update parses the saved state (`sai_ios_state_v5`), migrates every result to `resultSchema` 2 and then overwrites the key on the next save. What the migration recognised is now codes and numbers; the old sentences it did not recognise stay under `legacy`. It has been tried on representative records in tests, never on a real phone.
- **Decision:** before the first save of a migrated state, the page copies the raw old text to a second key, `sai_ios_state_v5_schema1` (`LEGACY_BACKUP_KEY` in `src/core/migrate.js`), when the old text has at least one result of schema 1 to migrate and is at most `LEGACY_BACKUP_MAX_CHARS` (600 000 characters; `docs/TUNABLES.md`). A state with no results is not copied (nothing to recover, and the copy would only duplicate personal data). The copy is written once and not overwritten. A larger state is migrated without a copy and the log has `MIGRATE_BACKUP_SKIPPED`; a storage that refuses the copy gives `MIGRATE_BACKUP_FAILED` and the app goes on. The copy doubles the storage the state uses, which is why it is limited and temporary.
- **The copy holds personal data** (every athlete of the first start, with consent details and results, and the height-calibration preview image). Therefore: **removing any athlete deletes the whole copy** (`removeAthlete`, before the recordings are touched); if the copy cannot be deleted, nothing is removed, the assessor is told in both languages and the log has `MIGRATE_BACKUP_DROP_FAILED`. **Any future erase or reset action must remove the copy too.**
- **A save that fails** (storage full) drops the copy, logs `MIGRATE_BACKUP_DROPPED`, and tries once more. `persist()` returns whether the state was really saved. If it still failed, the log has `STATE_SAVE_FAILED` once per run of failures and the page shows a bilingual "storage is full" banner for as long as the last save failed (it goes at the first good save, and is not drawn on the capture screen but is there when the assessor leaves it); the screen is still drawn (it used to throw into a blank screen). A result that could not be saved is not counted: the state is put back as it was before the attempt (a new key is removed again, an earlier attempt is restored), so it is not shown, exported or written by a later save; the app goes to the cell screen, not the saved screen, with a bilingual message; the recording journal is kept, so the video is recovered at the next start; the log has `RESULT_NOT_SAVED`. Start-up recovery closes the journals only after its own save worked (otherwise `RECOVERY_NOT_SAVED` and the journals stay). A manual entry (`saveManual`) follows the same rule: the state is put back as it was, the assessor is told in both languages that nothing was recorded, and the weight photo is written to the store only after the entry is saved. Proved with state-level tests (`tests/state_save.test.js`) and, for the capture handler, by the Playwright spec `e2e/tests/save-failed.spec.mjs` (a real fake-camera recording with the state key refused by the storage: cell screen and message, no result stored, journal and video kept, recovered after a restart and still not counted; and the same run with a working storage showing the saved sheet). Removing an athlete whose removal could not be saved says so and does not report "removed" (`ATHLETE_REMOVAL_NOT_SAVED`).
- **When `src/storage/stateStore.js` is wired into the page** (it is not today, so there are no withdrawal tombstones on this path): `removeAthlete` must write the tombstone and drop this copy before it deletes the athlete's record, and the fail-closed tests of `tests/state_save.test.js` must be repeated for that path.
- **A record that cannot be read** does not stop the app: it is kept as it was, with its old words under `legacy` (`legacy.error: true`) and the reason `LEGACY_TEXT` when it is not green, and the log has `MIGRATE_RESULT_FAILED` with the key (no personal data).
- **To do:** nothing reads the copy; it is for a person to recover from if a migrated record turns out wrong. Remove the key at start-up in the first release after the pilot data is confirmed as migrated correctly (task T6).

## KI-010: `POST /v1/media` does not check the device binding or a signed declaration
- **Status:** open (found 2 Dec by the docs-deploy review). Severity: major for the server, a security defect. Owner: Hemanth (follow-up task, not part of the docs-deploy job).
- **What is seen:** a per-device token can store a video or photo for an athlete of another device, and a video is accepted without any check of its signed declaration (only a hash the phone supplies is compared). The page uses this route today. The resumable upload (`/v1/uploads`) does both checks.
- **Cause:** `upload_media` in `backend/app/main.py` never calls `check_bound`, and was written before the declarations existed.
- **What we do:** the LLD (sections E, H and J) states it. The fix is to move the page to the resumable upload (`src/sync/uploader.js`) and then remove the route, or at least add `check_bound` and the declaration check with a regression test first. Related rows: U-ANS.29 (per-device keys), FSR-4.2.5.

## KI-011: A withdrawal leaves the partial file of an unfinished upload
- **Status:** open (found 2 Dec). `DELETE /v1/athletes/{uid}` removes the athlete's `Media` files and, by cascade, the `uploads` rows, but not the `.part` file of an upload that never completed, so some bytes of a withdrawn athlete's video can stay on disk.
- **What we do:** stated in the LLD threat model. Fix: delete `Upload.part_path` files in `withdraw`, with a test.

## KI-012: The container images have never been pulled or built, and their tags are not confirmed
- **Status:** open (2 Dec). `backend/Dockerfile` and `backend/docker-compose.yml` name `python:3.11.9-slim-bookworm` and `postgres:16.4-alpine3.20`. There is no Docker on the development machine, so neither tag was pulled to confirm it exists, and both are old patch releases. No digest is recorded (none was guessed).
- **What we do:** on the first machine with Docker run `docker compose config` and a build, move to the current patch release of each, and write the digests into the files. Until then every statement about the deployment says "not built".
