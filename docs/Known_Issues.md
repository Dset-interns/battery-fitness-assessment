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
- **Status:** open (found 2 Dec by the pose end-to-end test).
- **What is seen:** with no scale reference the jump uses the athlete's height and is rated amber; the broad jump explains this in its method text, the vertical jump does not.
- **What we do:** the reason is to be added to the result text.

## KI-007: The stored method text is in the language of the screen it was made on
- **Status:** open (found 2 Dec). The English text of a result is therefore not stable data: a Hindi session stores Hindi words in `method` and `audit`. Reports and exports that need stable text should read the codes and numbers, not the text; the pilot CSV already exports numbers and the reject reason as written.

## KI-008: The sit-up live count is drawn only on the canvas
- **Status:** accepted. A text element with the count (an aria-live region) would help screen readers and tests; the end-to-end test reads it by matching glyphs.

## KI-009: `POST /v1/media` does not check the device binding or a signed declaration
- **Status:** open (found 2 Dec by the docs-deploy review). Severity: major for the server, a security defect. Owner: Hemanth (follow-up task, not part of the docs-deploy job).
- **What is seen:** a per-device token can store a video or photo for an athlete of another device, and a video is accepted without any check of its signed declaration (only a hash the phone supplies is compared). The page uses this route today. The resumable upload (`/v1/uploads`) does both checks.
- **Cause:** `upload_media` in `backend/app/main.py` never calls `check_bound`, and was written before the declarations existed.
- **What we do:** the LLD (sections E, H and J) states it. The fix is to move the page to the resumable upload (`src/sync/uploader.js`) and then remove the route, or at least add `check_bound` and the declaration check with a regression test first. Related rows: U-ANS.29 (per-device keys), FSR-4.2.5.

## KI-010: A withdrawal leaves the partial file of an unfinished upload
- **Status:** open (found 2 Dec). `DELETE /v1/athletes/{uid}` removes the athlete's `Media` files and, by cascade, the `uploads` rows, but not the `.part` file of an upload that never completed, so some bytes of a withdrawn athlete's video can stay on disk.
- **What we do:** stated in the LLD threat model. Fix: delete `Upload.part_path` files in `withdraw`, with a test.

## KI-011: The container images have never been pulled or built, and their tags are not confirmed
- **Status:** open (2 Dec). `backend/Dockerfile` and `backend/docker-compose.yml` name `python:3.11.9-slim-bookworm` and `postgres:16.4-alpine3.20`. There is no Docker on the development machine, so neither tag was pulled to confirm it exists, and both are old patch releases. No digest is recorded (none was guessed).
- **What we do:** on the first machine with Docker run `docker compose config` and a build, move to the current patch release of each, and write the digests into the files. Until then every statement about the deployment says "not built".
