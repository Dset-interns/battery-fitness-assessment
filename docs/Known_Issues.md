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

## KI-010: A signature image can stay on the phone when its consent could not be saved and the cleanup also failed
- **Status:** accepted for the pilot (job consent-save, 7 Dec 2026, senior review MINOR 5).
- **What is true:** when a consent cannot be saved (storage full) the app removes the signature image it had just stored (`discardUnsavedSignature`). If that delete also fails, the image stays in the media store with no consent record that refers to it, and `CONSENT_SIGNATURE_CLEANUP_FAILED` is logged (no personal data). The image is the signer's signature, which is personal data.
- **What the assessor sees:** nothing beyond the "consent could not be saved" message.
- **What removes it:** removing the athlete (`removeAthlete`, which calls `VDB.removeFor(athleteId)`) deletes every stored item of that athlete, the orphan included. Nothing else removes it today. A re-signature that succeeds also leaves the earlier consent's image behind (older, unchanged behaviour).
- **Not covered:** the log has no viewer (task T3), so the owner learns of it only from an exported log.

## KI-011: Results stored before the attempt limit may be recounted at load
- **Status:** fixed in job `attempts` (7 Dec 2026, round 2 on 8 Dec after the owner's decisions); the points still open are in docs/reviews/attempts/01-developer.md, "Owner decisions needed".
- **Found:** 7 Dec 2026, owner review against the KHOJ handbook: the score was the best over ALL valid attempts, and the page offered unlimited "extra attempts". KHOJ says best of the permitted attempts (3 for Sit and Reach, the two jumps and the ball; 2 for 30 m; 1 for the shuttle, sit-ups and 800 m), and ruling C23 lets the assessor retake an attempt.
- **What the recount does now (precisely).** At start-up, a stored cell of a test WITH a limit (not Height or Weight) is looked at only if its history holds more than N attempts that use an attempt: valid attempts and athlete fouls that were not set aside. Technical rejections (phone moved, athlete not in frame, lines not set, recording too short, ...) use no attempt, so they never trigger it. If the score taken from the first N such attempts differs from the stored score, the result is replaced by the one made from the first N, capped at amber with the reason `ATTEMPTS_LEGACY_RECOUNT` (it holds the old and the new value), and a banner tells the assessor until dismissed. If the extra attempts did not change the score, the result is left as it was. Cells with N or fewer such attempts are never touched.
- **Why it remains:** for those tests the handbook says only the permitted attempts count, and the old app let any attempt count. Which attempts used an attempt is decided from the reason code stored in the old record; an old record whose reason could not be read (`LEGACY_TEXT`) or that has none is treated as using one (fail closed).
- **Height and Weight are NOT recounted (owner decision, 8 Dec):** they have no limit and the LATEST valid value stands, as before. An old cell with several typed or measured values keeps the latest as its result, and every earlier value stays in `attemptsHistory`. Old Height or Weight values have no time stamp (`atMs`); they show "–" for the time.
- **What is not lost:** every attempt, its numbers and its video stay in `attemptsHistory`; the log has one `ATTEMPTS_RECOUNTED` entry per recounted cell (also for cells that did not change).
- **Rejections:** the class of a rejection (technical, uses no attempt; athlete foul, uses one) is by reason code (`src/protocol/rejections.js`). Earlier versions described non-foul rejections as "free retakes" but never enforced it; they now really are free, for the technical codes only. A rejecting code that nobody has classified uses an attempt (fail closed) and a test fails until it is classified.

## KI-012: Clasped fingers and held feet cannot be seen in the sit-up test
- **Status:** open, by design (owner decision of 8 Dec 2026, STEP2 J-E2).
- **What is true:** the sit-up phone is side-on. From there the pose model cannot see whether the fingers are clasped behind the neck, whether the partner is holding the feet, or whether the feet stay in touch with the floor. Rule 2a ("keep the fingers clasped behind the neck") is checked by the wrist staying near the ear (the 80th percentile of the wrist-to-ear distance in a rep, over the torso length), which is a proxy: hands near the head with the fingers not clasped pass, and a hand that wanders off the head is a foul. Only the camera-side elbow is seen, so "both elbows" is checked on one.
- **Decision:** the 2a wrist-near-head check stands as the 2a check. These things are not made amber on every set (that would hide the real reasons); the assessor, who is next to the athlete, is the check for them. When the wrist or the ear is not seen in at least 30% of a rep's frames, 2a is amber with `SITUP_2A_UNVERIFIED`.
- **Where it is stated:** this entry, `docs/MODEL_CARDS.md` section 4, `docs/reviews/situps/01-developer.md`.

## KI-013: Sit and Reach: palm up cannot be told from palm down in a side view
- **Status:** open, 8 Dec 2026 (job sitreach, senior review m1).
- **What is true:** the palm check is the height of the thumb over the little finger across the leg. A flat hand seen from the side reads about 0 whether it is palm down or palm up, so "palms facing downwards" (KHOJ Test 3 step 4) can only be verified for a hand on its edge, not for a hand palm up.
- **Decision:** the palm check is amber only (`PALM_TILT_REJECT_AT` is off): an edge-on or unclear palm is amber `SITREACH_PALMS_UNVERIFIED`, never rejected, until validation numbers exist. The assessor still watches the palms.
- **To do:** with validation clips, see whether a limit can be set that rejects thumbs-up hands without false rejects; then turn the reject on (named constant, `docs/TUNABLES.md`).

## KI-014: Sit and Reach: feet in a fixed position and the tape are not checked
- **Status:** open, 8 Dec 2026 (job sitreach, senior review m5).
- **What is true:** KHOJ Test 3 step 3 (feet in a fixed position against the box) and the tape (straight, midway between the feet, 0 cm at 23 cm behind the heel line; flat floor) cannot be read from a side-view video. There is no amber and no reason for them; the instruction text says them and the assessor tick box (V position, heel gap about 30 cm, shoes off, feet against the box) covers them by attestation, stored in the audit as `AUDIT_SITREACH_SETUP_CONFIRMED`.
- **To do:** nothing to verify from; field validation checks the setup by eye.

## KI-015: Broad jump: a perspective error could give a false toe-over-the-line foul
- **Status:** decided 9 Dec 2026 (owner), built on dev-hemanth; the residual risk below stays open for field validation.
- **What is true:** the take-off line the assessor taps is a vertical line in the picture. A camera that is not square to the line, or a line off the centre of the frame, makes the far foot's toe read a few cm (the CTO estimates 3 to 6 cm) forward of the near foot's.
- **Decision and fix:** `BJ_TOE_OVER_LINE` is judged on the camera-side toe only (`nearToeAtTakeOff`). The far foot never causes a foul: if its toe reads over the line the result is amber `BJ_FAR_TOE_OVER_LINE`. If the camera-side toe was not read in half the frames the result is amber `BJ_TOE_NOT_SEEN`. The set-up text tells the assessor: camera square to the take-off line, line near the middle of the picture.
- **Camera-side foot (T-G1, 9 Dec):** chosen once per attempt from the frames before take-off: the foot with the smaller median depth (pose z), when the two differ by at least `BJ_NEAR_FOOT_MIN_Z_GAP` (0.03, invented); otherwise the better-seen foot over the window; otherwise the left. It is never chosen frame by frame, so it cannot switch between feet mid-window.
- **Still open:** pose z is noisy; if depth and the real nearer foot disagree the wrong toe is judged (field validation: toe over the line from both camera sides). The 3 cm limit is still invented (TUNABLES). Field validation counts false and missed fouls (`toe_over_line_cm` in the pilot CSV, log `BJ_TOE_OVER_LINE`).

## KI-016: Vertical jump: a raised-heel standing reach is rejected as a technical rejection
- **Status:** decided 9 Dec 2026 (owner), built on dev-hemanth. Replaces the 8 Dec "amber" behaviour.
- **What is true:** an athlete who reaches on the toes touches the scale higher, so the stored jump (jump reach minus standing reach) would read low. A heel raise over `VJ_HEEL_RAISE_MAX_CM` (4 cm) at the standing reach is now a rejection `VJ_HEELS_RAISED`, classified technical in `REJECTION_CLASS` (no attempt used), with the cue "Keep heels down for the standing reach" in English and Hindi. Heels not seen (`VJ_HEELS_NOT_SEEN`) stays amber. The standing reach is still found by a second try without the ankle-on-the-floor filter so that a tip-toe reads as raised heels and not as "no standing reach".
- **Old results:** an attempt stored on 8 Dec with `VJ_HEELS_RAISED` as an amber reason keeps that reason; it is now catalogued as a rejection code, so such an old row shows as a score with a rejection-type reason (field-test data from before 9 Dec only; re-record those).
- **Not known:** the floor level used to judge the take-off (`preFloor`) may be wrong when the ankles are up on a real athlete; the 4 cm is invented (TUNABLES). Field validation checks the tip-toe cases and a flat-footed reach that must not be rejected (FIELD_TEST_BRIEF freeze2).

## KI-017: `POST /v1/media` does not check the device binding or a signed declaration
- **Status:** fixed 9 Dec: the route was removed; `tests/test_api.py` checks that `POST /v1/media` is gone and every test that stored a file now uses `/v1/uploads`. (Found 2 Dec by the docs-deploy review; severity was major for the server, a security defect.)
- **What is seen:** a per-device token can store a video or photo for an athlete of another device, and a video is accepted without any check of its signed declaration (only a hash the phone supplies is compared). The page uses this route today. The resumable upload (`/v1/uploads`) does both checks.
- **Cause:** `upload_media` in `backend/app/main.py` never calls `check_bound`, and was written before the declarations existed.
- **What we do:** the LLD (sections E, H and J) states it. The fix is to move the page to the resumable upload (`src/sync/uploader.js`) and then remove the route, or at least add `check_bound` and the declaration check with a regression test first. Related rows: U-ANS.29 (per-device keys), FSR-4.2.5.

## KI-018: A withdrawal leaves the partial file of an unfinished upload
- **Status:** fixed (found 2 Dec, closed 11 Dec). `erase_athlete` now removes the `.part` file and the `uploads` row of an upload that never completed, together with the athlete's media. Evidence: `backend/tests/test_withdraw_device.py::test_a_half_received_upload_goes_with_the_athlete_and_its_file_is_removed` (senior review `docs/reviews/sinan/01-senior.md`, MINOR-6).
- **What was seen:** some bytes of a withdrawn athlete's video could stay on disk. Not covered: server logs and any external database backup (the withdrawal removes rows and files, not backups).

## KI-019: The container images have never been pulled or built, and their tags are not confirmed
- **Status:** open (2 Dec). `backend/Dockerfile` and `backend/docker-compose.yml` name `python:3.11.9-slim-bookworm` and `postgres:16.4-alpine3.20`. There is no Docker on the development machine, so neither tag was pulled to confirm it exists, and both are old patch releases. No digest is recorded (none was guessed).
- **What we do:** on the first machine with Docker run `docker compose config` and a build, move to the current patch release of each, and write the digests into the files. Until then every statement about the deployment says "not built".

## KI-020: The PDF report card is a picture: its text cannot be selected, searched or read aloud
- **Status:** accepted (design decision of 9 Dec 2026: a pure-JS PDF with no library and no native change, one JPEG per A4 page).
- **Found:** 9 Dec 2026, by design.
- **What is seen:** the file looks like the report card, in English and in Hindi, but the text in it is pixels. It cannot be copied, searched or read by a screen reader, and zooming in shows the 150 dpi pixels (A4 is 1240 x 1754 pixels, JPEG quality 0.85). A page is about 250 to 300 KB on the laptop (`e2e/tests/report-pdf.spec.mjs` prints the size); a report for the whole roster is that many times larger. The Info dictionary holds the title only.
- **Cause:** drawing Devanagari into a PDF as text needs an embedded font and shaping, which the no-library design avoids; the engine's own fonts draw the page, and the page is saved as an image.
- **What we do:** nothing for now. The results are also in the pilot CSV (`src/export/pilotCsv.js`), which is text. If the organisers need selectable text, the options are a bundled Devanagari font with a PDF text layer, or a native PDF writer in the apps.

## KI-021: The time to make the PDF has not been measured on a phone
- **Status:** open (9 Dec 2026).
- **What is known:** on the development laptop (Chrome, synthetic data, 3 runs per language, `e2e/tests/report-pdf.spec.mjs`) one athlete's PDF is made in well under 10 s, and that test fails above 10 000 ms. The target is 10 s (Concept Note 6.1, second-hand). **Nothing is claimed about a phone**: the laptop is far faster than the Narzo.
- **What we do:** each save writes a log entry `PDF_REPORT_SAVED` with `pages`, `bytes`, `ms` and `scales` (no personal data). The field team makes one report PDF per phone in English and in Hindi, reads the entry (or times it with a stopwatch from the tap to the "PDF saved" message) and writes the figure into the field record. The iPhone path (a browser download) has not been run at all; an iPhone WebView may refuse to draw an SVG with a `foreignObject` to a canvas, in which case the print screen opens (`PDF_REPORT_FAILED`).

## KI-022: The BMI scale under 18 is the universal one; an age- and sex-specific reference is not applied
- **Status:** open, waiting for the organisers (`docs/ORGANISER_QUESTIONS.md`, question c).
- **What is seen:** every report card and PDF shows the universal scale (under 18.5, 18.5 to 25, 25 to 30, over 30) with the score, marked indicative, for every age (ruling C44, owner order of 9 Dec 2026). For an athlete under 18 the card adds a note that an age- and sex-specific reference is not applied. Before 9 Dec the band was withheld for under 18, and only the number was shown.
- **Cause:** the clinical interpretation of a child's BMI uses an age- and sex-specific reference; which one the organisers want, if any, has not been answered. The Concept Note asks for a scale appropriate to age and gender; ruling C44 (which ranks higher) says the universal scale.
- **What we do:** show the universal scale as indicative with the note. When the organisers answer, change `src/core/bmiScale.js` (the function is pure and tested for ages 5, 17, 18 and 25).

## KI-023: The report page is taller than A4 with some fonts; the PDF shrinks it to fit, the print screen does not
- **Status:** open (found 9 Dec 2026).
- **Found:** while making the PDF: on the development laptop's Chrome (no Roboto Flex installed, so the page's fallback font is used) the report page is 1284 to 1394 px tall in a 1123 px box, so the old print screen cut off the rule-audit and re-test boxes, the signature lines and the footer. The same happens with the code of 7 Dec (commit `937fe13`). Whether a phone's own fonts avoid it is not known.
- **What is seen:** in the PDF the page is shrunk by `pageFitScale` (`src/export/pageSvg.js`) so that all of it is on the page: 0.80 to 0.81 for an English page and 0.86 to 0.87 for a Hindi page on the laptop, with text about 5 pt at the smallest. If a page would need less than 0.75 the PDF is refused and the print screen opens, which cuts the page as before.
- **What we do:** the `scales` in the `PDF_REPORT_SAVED` entry tell what each phone needs. If the phones need less than about 0.8, the layout of the report (`.page` rules in `index.html`) should be tightened instead of shrinking the page.

## KI-024: Sit and Reach is read on raw landmarks: the smoother is Height only, because it could hide a bounce
- **Status:** Sit and Reach held back (owner, 11 Dec 2026). The One Euro landmark smoother (commit 2ddd0c4 of the sinan branch) is Height only, and the **switch `LANDMARK_SMOOTHING_ENABLED` is OFF in the 13 Dec freeze and during the field days** (owner decision 11 Dec; senior round 2 R2-1 found it lowers the Height spread by about 60 percent, so a stand that was amber for spread over 2.0 cm could turn green). After 16 Dec the owner chooses from field data: A (the smoother only draws the skeleton, Height values identical to the frozen build) or B (smoothed value, raw spread carried per frame; needs a timing check on the Narzo). Senior review `docs/reviews/sinan/01-senior.md`, MAJOR-3.
- **Why:** Sit and Reach is judged by a foul (`SITREACH_BOUNCING`: two cycles of at least `BOUNCE_MIN_AMPLITUDE_CM`, 3.0 cm). Through the module, a 2.5 Hz bounce of 0.02 of the frame came out at 0.013 (65 percent), a 3 Hz bounce of 0.01 at 0.0054 (54 percent), an 8 Hz jitter of 0.006 at 0.0011 (19 percent): a 4.5 cm bounce reads about 2.9 cm and is no longer counted, so a foul becomes a valid reach. Nothing was tuned on smoothed data.
- **What we do:** `SMOOTHING` lists only `height`; a test (`tests/core/landmarkSmoother.test.js`) asserts that Sit and Reach landmarks come back as the same array object; `LANDMARK_SMOOTHING_ENABLED` turns the smoothing off for every test. Height is covered by `tests/height_smoothing.test.js` (a real 5 cm step shows through; a steady stand keeps its value and band). The noisy knee of Sit and Reach is not a smoothing problem and is the next job (rule 2a, sustained evidence).
- **To bring it back for Sit and Reach:** footage with real bounces, a test that a synthetic bounce above 3 cm (2.5 to 3 Hz, two cycles) still gives `SITREACH_BOUNCING` after `smoothLandmarks`, and the TUNABLES note ("downstream thresholds were set on raw landmarks") reviewed.

## KI-025: A server that refuses the device key parks every item as failed, and automatic sync does not resume after the key is fixed
- **Status:** open (senior review MINOR-1, 11 Dec). After a 401 or 403 the queue items are `failed`; the background run skips them and only "Sync now" retries. A withdrawal that gets a 401 is parked the same way, so an erase can wait until the assessor presses Sync now.
- **Fix when there is time:** do not count an auth refusal as a failed try (keep the item pending and stop the run), or reset auth-parked items when the server address or key field changes; show a standing banner while a withdrawal is parked.

## KI-026: The page wiring of "delete after confirmation" and of the recording-break reasons is proven by source-text tests
- **Status:** open (senior review MINOR-5). The pure rules (`canDeleteLocal`, `applyTakeBreak`) have behavioural tests; the page code that calls them (`onUploaded`, the take-break wiring) is checked by regex on `index.html` and by the e2e "delete after the server confirms". A re-ordering that keeps the same text would pass the regex.
- **Fix when there is time:** move the `onUploaded` body into a pure function taking `{persist, deleteBlob, markUploaded}` and unit-test it with a mismatch, a failing persist and a failing delete.

## KI-027: Three behaviours of the sinan branch are not validated: the camera-source cap, a second video per test, the bitrate claim
- **Status:** open (senior review MINOR-8). (1) `src/integrity/cameraSource.js` caps a camera whose label looks like a virtual camera at AMBER; the name list is our own and has never run on a phone, so a false positive changes a band: validate on the Narzo and one iPhone before it counts. (2) The upload plan can send a second video for a test if a later attempt becomes the best after the first was uploaded (and the first may already be deleted from the phone); C42 says one video per test and the server does not enforce it. (3) The bitrate test says a test stays under its size limit at maximum length; it checks the requested (nominal) bits per second only, because `MediaRecorder`'s `videoBitsPerSecond` is a target, not a guarantee.


## KI-028: The continuity check's duration probe can leave an aborted blob load in the console
- **Status:** open, 12 Dec 2026 (found by the full Playwright run on the merged sinan branch: 8 e2e tests failed only on this line).
- **What is true:** `blobDurationMs` (page) reads the stored recording's own duration through a video element, for at most 1.5 s. A file that gives no metadata in time (the fake camera's recording in the e2e tests; a slow phone is possible) leaves a pending load that is aborted when the address is revoked; the browser logs `ERR_ABORTED` / `ERR_FILE_NOT_FOUND` for that blob address. It changes no result: the probe returns null and that part of the check does not run.
- **What we do:** the e2e fixture tolerates exactly that blob address pattern of this origin (`e2e/helpers/fixtures.mjs`). Detaching the element before the revoke did not remove the log line.
- **To do:** read the duration from the file's bytes (a WebM header parser) instead of a video element, or accept the log line in the field; count it from the phones' logs.

## KI-029: The broad jump's sustained-evidence limits (reject audit B2 to B5, rule 2a) are starting values, not validated
- **Status:** open, 11 Dec 2026 (job A).
- **What is true:** after rule 2a (no rule may reject an attempt on a single noisy frame) the broad jump's step-back window and limits (`BJ_STEPBACK_*`), and the other sustained-share constants added in the same job, are own design. None has been measured on real jumps; the tests use synthetic frames.
- **What we do:** each is a named constant listed in `docs/TUNABLES.md` as `tune from calibration, Sat 12 Dec table`. Unsure cases are amber with a reason, not a foul.
- **To do:** tune from the Sat 12 Dec calibration table (false fouls and false ambers on correct jumps; detection on deliberate fouls).
## KI-030: The sustained-evidence thresholds of the vertical jump (reject-rule fixes, job B) are unvalidated starting values
- **Status:** open, 11 Dec 2026 (owner rule 2a: no rule rejects an attempt on a single noisy frame; docs/audit/REJECT_RULES.md V1, V2, V3, V5).
- **What is true:** the statistics changed (a share, a percentile, a bridged dropout, a median shift), but every number is our own starting value and has not run on real footage: `VJ_DIP_SEEN_MIN_CM`, and, as the rules are done, `VJ_REACH_SHARE`, `VJ_REACH_BRIDGE_MS`, `VJ_REACH_UNSURE_SHARE`, `VJ_REACH_UNSURE_SPAN_MS`, `VJ_REACH_RANGE_LOW_PCT`/`HIGH_PCT`, `VJ_SIZE_UPRIGHT_PCT`, `VJ_SIZE_REJECT_PCT`, `VJ_SIZE_AMBER_PCT`, `VJ_PHONE_TILT_MEDIAN_SHIFT_DEG`, `VJ_PHONE_MIN_SAMPLES` (see docs/TUNABLES.md). A value too loose lets a foul through as amber; too tight sends an honest jump to amber.
- **To do:** tune each from the Sat 12 Dec calibration table (numbers printed by the local scripts only), then move the row to "validated".

## KI-031: Known limits of the sustained-evidence rules (senior review of the 13 Dec freeze, 12 Dec 2026)
- **Status:** open. All limits below are own starting values, tuned from the calibration table (docs/TUNABLES.md); none has run on real footage.
- **Sit and Reach knees:** `SITREACH_KNEE_REACH_FOUL_SHARE` (0.15 of the reaching frames) and the hold share are invented. A knee at 162 to 164.9 degrees for the whole attempt is rejected by the hold share, which is the handbook's "fully extended" read strictly; a pose bias of a few degrees on a straight leg could reject correct attempts: watch the calibration table.
- **Broad jump step back (B4):** judged in the 1.5 s from the landing frame, on the 90th percentile of how far back the ankle is from where it LANDED (the first 150 ms from landing, `BJ_LANDING_PLACE_MS`), so a forward balance step is not a step back (CTO T2, 12 Dec; it used to be the median of the 12 frames after landing and read a slide forward as amber). Amber, never a foul, from 8 to 15 cm.
- **Broad jump walk-up (B2):** the take-off place is the ankle in the last 250 ms before take-off (`BJ_TAKEOFF_PLACE_MS`, CTO T1, 12 Dec), so a 1 m/s walk-up is the foul at 10, 12, 15 and 30 fps (it used to be a median of 12 frames, which at 10 fps spans over a second of walking and read as standing). The move limits (25 cm foul, 12.5 amber, share 0.6) are still own starting values.
- **Broad jump toe over line (B5):** when the near toe is read in only 50 to 75 percent of the frames it cannot be a foul (amber `BJ_TOE_OVER_UNSURE`).
- **Vertical jump phone moved (V1):** a bump during the flight that settles back is not seen by the median tilt; the audit's amber `VJ_CAMERA_SHIFT_SUSPECTED` is not built.
- **Vertical jump unsure standing reach (V5):** scored from the best window with no cap on tip movement, so its value can be several cm off; it is amber (`VJ_STANDING_REACH_UNSURE`).
- **Broad jump take-off index (senior review of T1/T2):** `takeIdx` (the take-off frame) can absorb a very fast walk-up into the jump itself, which weakens the walk-up check at any frame rate; the new check fires on a sustained walk of about 53 cm/s or more, a slower walk is amber or green. An early fall (landing detected early) can under-read the step back. A place needs at least 3 frames within 400 ms of the take-off or landing frame; with fewer there is no place and no walk-up or step-back evidence (no foul, no reason).
- **Two-foot spread:** `BJ_TWO_FOOT` `sepCm` still includes the landing spread in its number.

## KI-033: The CONCEPT_NOTE_V3 profile is not a complete switch (checked 12 Dec 2026; the default stays KHOJ_2026)
- **Status:** open. KI-032 is reserved for the medicine ball release point (branch `job/ball2`, not merged yet).
- **What the profile has right** (`src/protocol/profiles.js`, tests in `tests/protocol/profiles.test.js`): ball best of 2 and 30 m best of 2; ball weight by age and sex (girls 1 kg at any age, boys 1 kg under 12 and 2 kg from 12; age 12 follows the 12+ rules, age taken at registration: C30); sit-up window 30 s under 12 and 45 s from 12; endurance distance 800 m under 12 and 1.6 km from 12.
- **Gaps:** (1) **Switching is a one-line code edit, not a setting**: `ACTIVE_PROFILE` in `src/protocol/active.js` (a rebuild); there is no runtime switch. (2) **The 1.6 km endurance distance is not used by the page**: `enduranceMeters` is read nowhere except the profile; the endurance screen, the laps (400 m or 200 m laps, 2 or 4 laps = 800 m), the test name "800 m Endurance Run" and its guide are fixed at 800 m. A 12+ athlete under the Concept Note profile would still be timed over 800 m. (3) **The static texts do not follow the profile**: the guide steps (`src/core/testGuides.js`) and test cards say 45 s for sit-ups, 2 kg for males and 1 kg for females, and 800 m. (4) The on-screen ball weight tag does follow the profile (`ballWeightHtml`), and the sit-up window does (`rules(athlete).sitUpWindowSec`, with a KHOJ-style 45 s fallback when the age is missing). (5) The 15-minute maximum of the Concept Note is not applied: ruling C38 (17 minutes) wins in every profile (`limits.js`).
- **To do:** only if the organisers answer that the Concept Note prevails (C24): make the endurance screen read `enduranceMeters`, make the texts profile-driven, and add a switch (a build constant or a setting). Not before; the default is unchanged.

## KI-034: The two-athlete shuttle is not built (decided 12 Dec 2026: not required)
- **Status:** accepted. The KHOJ handbook says "Two athletes stand together behind the starting line"; the Concept Note 5.8 (read by the owner) asks for turns, total time and per-leg splits and has no two-athlete requirement. The shuttle analyser follows one motion centre; two athletes in one clip are not separated. The guide and the runbook say one athlete at a time.
- **Related:** the hand touch at each line is never seen by the camera (amber `SHUTTLE_LINES_UNVERIFIED`); the assessor tick "hands touched each line" (planned, item 4 of the 12 Dec plan) covers it by attestation, like the Sit and Reach set-up tick.

## KI-035: A raised heel in the Height test is not detected
- **Status:** open (handbook Test 1: "without raising the heels"). The heel/ankle landmarks are not compared with the floor in the height analyser, and a raised heel adds to the measured height by about its lift. Not a cheap amber (it needs the floor level and a per-frame heel reading, which the Height path does not carry); the instruction is shown, the assessor checks by eye. The Height green band already needs a wall or tape reference and a steady stand.
- **To do:** read the heel raise from the heel and toe landmarks over the steady window (as the vertical jump does for the standing reach: `heelsDownAtStandingReach`) and give an amber reason `HEIGHT_HEELS_RAISED`; after the field days, with the calibration data.

## KI-036: No adult-height estimate is computed from the parents' heights (on purpose)
- **Status:** accepted. The mother's and father's heights are recorded separately, each flagged measured or self-reported, with an "indicative only" label and an optional consent item. The handbook allows only an approved estimation method and gives none, so no estimate is computed or shown. Nothing to build until the organisers supply a method.

## KI-037: The 30 m and shuttle time was read late on a slow device
- **Status:** fixed 25 Dec 2026 in code and on the synthetic clip; not yet run on a phone or on a person.
- **What was seen:** the time was taken from the frames the live pass saw. With gaps of 0.2 to 0.4 s near the finish 5.12 s and 5.74 s were saved for a true 4.45 s on a loaded PC, and 4.99 s with the page held 330 ms on every frame.
- **Fix:** the time is read from the saved clip after the recording (`src/ui/timedClipReader.js`, `src/tests/timed/timedClip.js`). Frames missed while the clip plays are fetched one by one, and the pose near the finish is read with the clip standing still. When the clip cannot be read, shows no run, or its clock drifts more than 0.1 s from the camera's, the live time stands, never green, with the reason `TIMED_LIVE`.
- **Proof:** `e2e/tests/camera-sprint-slow.spec.mjs`, `tests/timed/timedClip.test.js`.
- **Still open:** how long the second reading takes on a phone (`meta.analysis.readMs`), and whether enough live pictures match on real scenes to check the clock (`clockPictures`; under three the clock is not checked and only the clip's length is).
