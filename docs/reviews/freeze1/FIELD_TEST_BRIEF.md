# Field test brief: freeze 1 (consent save, height, attempts, sit-ups)

For the team member who runs the phone test from 10 Dec. Plain steps; tick each box. If something does not behave as written here, write down what you saw (the screen text in both languages if you can) and carry on with the next item. Do not change any setting in the app to "make it pass".

## 0. Before you start (all tests)

- [ ] **Build.** Use the **debug APK** on the test phone for this whole test (it is the only build that writes the sit-up trace files). Adults only; the debug build is never used with children. Before installing or switching builds, export **Results (CSV)** and **Reference sheet (CSV)** from Roster summary (docs/PILOT.md).
- [ ] **Airplane mode on** for the whole session. Everything here must work with no network.
- [ ] **Phone:** write down the model, free storage, and battery at the start (reference sheet `device_model`, `notes`).
- [ ] **Instruments:** stadiometer, or a steel tape fixed vertically to a wall with a set square or flat ruler for the head; a 1 m tape for the heel distance; a stopwatch; a mat; a partner to hold the feet; the participant-code list; the reference sheet.

## 1. Consent check (do this for every volunteer, before any recording)

- [ ] The volunteer is an adult aged **18 to 25**. The app accepts ages 5 to 25 only. If someone older must take part, follow docs/PILOT.md: register them as 25, write the real age on the reference sheet with the note "app age capped at 25". **No children.**
- [ ] Register them under a **participant code**, not their name.
- [ ] The volunteer reads the consent screen (both languages are available), ticks the statements, and signs on the phone. The app must say **"Consent recorded"**. If it does not, stop: do not record that person.
- [ ] Location: answer the location question as the volunteer chooses. A "no" must not stop the test.
- [ ] Say it out loud and get a yes: the videos stay on this phone; nothing is sent to any cloud or AI service; they can withdraw at any time (Remove athlete deletes their records and videos).
- [ ] **Never** take photos or videos of a volunteer on any personal phone. Never copy the app's videos off the phone. Never send a video or photo to anyone or any service.

## 2. Height (job "height"): at least 10 volunteers, 2 camera readings each

**Set-up**
- Bare feet, heels, buttocks and upper back against the wall, feet together, arms by the sides, looking straight ahead (docs/USER_GUIDE.md, Test 1).
- Phone on a tripod **about 2.5 m** from the wall, at the volunteer's **waist height**, square to the wall (not tilted). Write the distance you used.
- A wall reference **must** be used: the saved wall mark, a sticky note at 150 cm, the A4 marker, or the tape. A height set only by typing the volunteer's own height ("person") can **never** be GREEN, by design.
- Even light. No strong light behind the volunteer (no window or sun directly behind). Write "sun", "shade" or "indoor" in `lighting`.
- Only the volunteer in the picture.

**Reference (take it straight after each app reading, without looking at the app's number)**
- Stadiometer, or the wall tape with a set square pressed flat on the top of the head (hair flattened). Read to **0.1 cm**. If two people are available, both read it and you write both.

**Expected app behaviour**
- GREEN only if all of these hold: a wall or tape reference, the top of the head measured from the body outline (not estimated), the readings steady (spread 2.0 cm or less), the head level, the ears and eyes visible, and the posture checked.
- Otherwise AMBER, always with a reason you can read in English and Hindi. These are expected and are **not** failures:
  - hair bun, plait or cap: "head top ... disagree" (`HEIGHT_VERTEX_DISAGREE`)
  - head tilted: `HEIGHT_HEAD_ROLL`
  - hair over the ears: `HEIGHT_HEAD_ROLL_UNVERIFIED`
  - eyes not seen: `HEIGHT_EYES_NOT_SEEN`
  - no outline: `HEIGHT_VERTEX_ESTIMATED`
  - unsteady: `HEIGHT_SPREAD`
- Height has **no attempt limit**: a second reading is allowed and the **latest** valid one counts. The earlier one is listed as "replaced" with its time. There is no retake button for Height.
- Write down if the recording keeps pausing with **"Hold still"** while the volunteer is standing still (count the pauses per reading). This is a known open check.
- Do **not** type a height after the camera height. A typed height becomes the latest reading, and then the sit-up heel check has no scale.

**Record:** in the reference sheet row for each height attempt, fill `reference_value` (cm, 0.1), `reference_instrument`, `observer`, `device_model`, `lighting`, and in `notes` the hair (bun, plait, cap, loose) and the number of "Hold still" pauses. In the results CSV the app fills `app_value`, `confidence`, `reason_codes` and `attempt_status` (`counted` or `superseded`).

**Pass / fail (height)**
- **Fail:** any GREEN height more than **1.0 cm** from the reference (the Concept Note target is ±1 cm). Report every such case with its reason codes and notes.
- **Fail:** an AMBER or RED with no reason shown, or a reason shown in one language only.
- **Report, no pass mark yet (the owner sets it from these numbers):** the **green rate**, meaning the number of GREEN height attempts out of all height attempts, with the count of each AMBER reason, the number of volunteers and the number of attempts. Run `node tools/validation/agreement.mjs <results.csv> <reference.csv>` and keep the output.

## 3. Sit-ups and trace recordings (job "situps"): 10 to 20 sets in total (docs/validation/SITUP_TRACE_PLAN.md)

**Set-up**
- Measure **Height on the camera first, in the same session** (section 2). Without it the heel check is AMBER, "no scale".
- Phone on a tripod, **side-on** to the volunteer, the whole body visible from head to feet with the mat and the partner's hands. Low enough to see the elbows against the floor. Write the distance and the phone height you used.
- On the back, knees bent under 90°, heels within 30 cm of the buttocks (measure it with the tape and write the cm in `notes`), fingers clasped behind the neck, partner holding the feet (docs/USER_GUIDE.md, Test 9).
- Fitted clothing if possible. Write "loose" in `notes` if the clothing is loose: the buttocks are found from the body outline, and loose clothing can make the heel distance read long.
- Mix the sets on purpose and write the kind of each one: clean; hands off the neck; elbows pushed into the floor to lever up; elbows not reaching the knees; not lying flat between reps.

**Reference**
- One person counts valid sit-ups aloud from the side during the 45 s. Use a stopwatch to check the 45 s. If you have a second counter, write their count in `reference_value_b`.
- Use the handbook rules: fingers clasped, no push-off with the elbow, elbows to the knees, elbows back flat.

**Expected app behaviour**
- The count goes up for each complete sit-up. A rep that breaks 2a, 2b or 2c is shown as a foul and is not counted. A rep where the elbows do not reach the knees shows "incomplete sit-up", not "Rule 2b".
- AMBER (with a reason, in both languages) when a rule could not be checked: `SITUP_2A_UNVERIFIED`, `SITUP_2B_UNVERIFIED`, `SITUP_2C_UNVERIFIED`, `SITUP_INCOMPLETE_UNVERIFIED`, `SITUP_FRAMES_MISSING`. Also AMBER for the heel distance: over 30 cm gives `SITUP_HEEL_GAP` (the cm is shown); hidden heel, no scale or no outline gives `SITUP_HEEL_GAP_UNVERIFIED`. Expect the heel-gap amber often; that is a known tension between the 90° and 30 cm rules, not a fault.
- **One attempt only.** After a counted set, Start capture is greyed out and says no attempt is left. If every rep broke a rule or was incomplete, the set is rejected and **still uses the attempt**.
- If the app rejects the set for a technical reason (for example the phone moved, or the athlete was not in the frame), Start capture stays on and says the attempt was not used.
- If the volunteer did not get a fair chance (interrupted, did not hear the start), press **Retake: not a fair opportunity**, pick the reason, then record again. The report card must show the retake and its reason.
- **Trace file:** after each set the debug build shows "Saved to Downloads: situp_trace_attempt…csv". Pull the files with adb into `validation_work/traces/` (follow SITUP_TRACE_PLAN.md exactly). Fill in `validation_work/truth.csv` (`file,true_count,kind`). The trace files are body measurements: keep them off shared drives and out of git, and delete them once the thresholds are set.

**Record:** the reference sheet (`reference_value`, `reference_value_b`, `reference_instrument` = "hand count", `observer`, `device_model`, `lighting`, `notes`: heel cm, clothing, set kind, number of people in frame). In the results CSV the app fills `app_value`, `confidence`, `reason_codes`, `attempt_status`, `retake_reason`, `replaces_attempt`.

**Pass / fail (sit-ups)**
- **Fail:** the app's count differs from the hand count on a **clean** set. Report each difference. docs/PILOT.md gives the target as 95 % of sets with an exact count; report the share and n.
- **Fail:** a clean rep shown as a foul, or a deliberate foul (hands off, push-off, not flat) counted as valid. Report each one with the trace file name.
- **Fail:** a second counted sit-up set could be recorded for the same volunteer without a retake reason.
- **Fail:** an AMBER or RED with no reason, or a reason in one language only. A missing trace file after a set on the debug build is also a fail.

## 4. Consent save on a full phone (job "consent-save"): 1 spare phone, team members only, no volunteer data on it

- [ ] Export both CSVs first. Register a test athlete "TEST A" (a team member) and sign the consent normally: "Consent recorded".
- [ ] **Back-out check:** register "TEST B" from the session set-up screen, then press back **without** signing. Expected: TEST B shows "Consent needed". The Start button count does not include TEST B. Tapping TEST B's result cell does not open a capture screen; instead you see the message "This athlete has no saved consent ..." in the current language.
- [ ] **Storage full:** fill the phone's storage with a dummy file over adb (for example repeat `adb shell dd if=/dev/zero of=/sdcard/Download/fill.bin bs=1048576 count=500` with new file names) until Settings shows almost no free space. Then register "TEST C" and sign the consent.
  - Expected: **no** "Consent recorded". A banner "Could not save on this phone: storage is full" appears, and in Hindi "इस फ़ोन पर सहेजा नहीं जा सका: स्टोरेज भरा है।" when the app language is Hindi. You stay on the consent screen with an empty signature pad. TEST C cannot be started or recorded.
  - Close the app completely (swipe it away) and reopen. TEST C must have **no** consent, and no recording exists for TEST C.
  - Delete the dummy files (`adb shell rm /sdcard/Download/fill*.bin`). Sign again for TEST C: "Consent recorded", and the banner goes away after the next save.
- [ ] If the banner does not appear even with the disk almost full, write "could not provoke on this phone" and the free space shown. The app's own storage may have a separate limit; the automated tests cover this path. Do not spend more than 30 minutes on it.
- **Pass:** every "Expected" line above holds, in English and in Hindi. **Fail:** "Consent recorded" shown while storage is full, a recording possible for an athlete with no saved consent, or a consent missing after a good save.

## 5. After the session

- [ ] Export both CSVs, copy them and the trace files to the team laptop folder (not a shared drive), and run `agreement.mjs`.
- [ ] Write the numbers only: n volunteers, n attempts, green rate, errors against the reference, count agreement. **No video, no photo, no names.**
- [ ] Hand the sheet and the notes to the owner. The thresholds are set from them by 11 Dec (SITUP_TRACE_PLAN.md step 3).
