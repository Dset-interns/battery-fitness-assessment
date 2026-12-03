# Field test brief: structured results (reason codes, Hindi and English result text, pilot CSV, live sit-up count, saving on a full storage)

**Use this brief only once the change is merged** and the CTO re-gate (`03-cto.md`, "Re-gate" section) says APPROVED TO MERGE. Write the build ID from the About screen at the top of your notes.

**Revised 3 Dec (CTO re-gate).** New since the first version: the build-type warning in A2, a corrected expectation in step 9, and **Part C** (what the app does when it cannot save: messages, the banner, the recording recovered at the next start). Part C needs no volunteer.

**Who and how many:**
- **Part A** needs the Narzo 70 Pro and nobody else.
- **Part B** needs **one consented adult volunteer** (18 or over) and **two team members as observers**.
- **Part C** needs the Narzo and **one team member** (adult) registered in the app as a test athlete, with the in-app consent completed **before** Part C starts. No volunteer.
- This is a behaviour check, not an accuracy study. One person cannot show whether the app is accurate, so do not draw accuracy conclusions from it.

**Order:** A, then C, then B. Part C must come after A5 (so the old-data copy is already gone) and must be fully undone (step C9) before Part B starts.

**Never:**
- Never photograph or screenshot the volunteer or the team member.
- Never copy a recording off the phone.
- Never send a recording or photo to anyone or to any online or AI service.
- Do not press Sync during this test.

**Which build:** the Console steps (3, 9, 13 and Part C) need the **debug** build. The release build hides the app from `chrome://inspect` on purpose. See the warning in A2 before installing anything.

**Export both CSV files (Results and Reference sheet) before any reinstall or build switch on a phone.** Field validation (10 to 14 Dec) uses the **debug** build of the tagged 9 Dec freeze commit; a release build only after the release keystore exists.

---

## Part A: the update on a phone that already holds data (Narzo, no volunteer)

This checks that results saved by the old build survive the update with the same numbers and colours, and that they now carry reasons.

### A1. Before the update (old build still installed)
1. Open the app and go to the roster. Pick 3 to 5 stored results, mixing green, amber and rejected if the phone has them. For each, write down by hand:
   - the athlete number (not the name);
   - the test;
   - the value and unit;
   - the colour;
   - whether a reason line is shown.
2. Press the button that saves the pilot results CSV and keep the file as `before.csv`. It has no names in it.
3. Connect the phone to the Mac with adb. In Chrome on the Mac, open `chrome://inspect`, find the app's WebView and open its Console. Stay on the home screen, not the camera screen. Paste the line below. It prints numbers only. Write down the four numbers.
   ```
   (() => { const raw = localStorage.getItem("sai_ios_state_v5"); const s = JSON.parse(raw || "null"); return { chars: raw ? raw.length : 0, schema: s && s.resultSchema, athletes: s ? (s.athletes || []).length : 0, results: s ? Object.keys(s.results || {}).length : 0 }; })()
   ```
   If the app does not appear in `chrome://inspect`, the installed build is a release build: stop and read A2 before going on.

### A2. The update
4. Install the new build **over** the old one (an update, `adb install -r`). **Do not uninstall first.** Uninstalling deletes all stored data.
   - **Warning:** the new build must be signed with the same key as the build on the phone (debug over debug). If adb answers `INSTALL_FAILED_UPDATE_INCOMPATIBLE` or anything about signatures, **STOP. Do not uninstall to "fix" it.** Report it; the team will give you a build signed with the right key.
5. Start a stopwatch as you tap the app icon, and stop it when the home screen is fully drawn. Write down the seconds. There is no target yet; we have never measured this.

### A3. After the update
6. The app must open normally. A blank or white screen is a **FAIL**: stop, do not tap anything else, and report it.
7. Open the same 3 to 5 results. For each one:
   - The value, unit and colour must be exactly as you wrote them down.
   - Every amber result and every rejected attempt must now show a reason line.
   - A green result shows no reason.
   - A result the app could not read shows "Saved by an earlier version of the app; its original wording is kept with the record" and its old words. That is allowed; write down how many such results you see.
8. Save the pilot results CSV again as `after.csv`, then compare the two files in a spreadsheet:
   - Matching rows on `participant_code`, `test_key` and `attempt_no`, the columns `app_value`, `unit`, `valid` and `confidence` must be **identical**.
   - `after.csv` has two new columns, `reason_codes` and `reason_labels`, in place of `reject_reason`.
   - Every row with `confidence` AMBER, and every row with `valid` = no, must have a non-empty `reason_codes`.
   - Every GREEN row must have it empty.
9. In the Console, paste the line below. It prints numbers only.
   ```
   (() => { const s = JSON.parse(localStorage.getItem("sai_ios_state_v5") || "null"); const b = localStorage.getItem("sai_ios_state_v5_schema1"); const rs = Object.values((s && s.results) || {}); return { schema: s && s.resultSchema, athletes: ((s && s.athletes) || []).length, results: rs.length, unreadable: rs.filter(r => r && r.legacy && r.legacy.error).length, oldWordsKept: rs.filter(r => r && r.legacy).length, notGreenWithoutReason: rs.filter(r => r && r.confidence !== "GREEN" && !(r.reasons || []).length).length, backupChars: b === null ? null : b.length }; })()
   ```
   The result should be:
   - `schema` is 2;
   - `athletes` and `results` are the same as in step 3;
   - `notGreenWithoutReason` is 0;
   - `backupChars` equals `chars` from step 3. It may read `null` in two cases only: `chars` was over 600 000, or `results` in step 3 was 0 (nothing to migrate, so no copy is made). Write down which. `null` in any other case is a **FAIL**.
   - Report `unreadable` and `oldWordsKept` even if they are 0.

### A4. Hindi and English on the stored results
10. Switch the app to Hindi. Open the same results. The reason lines and the method line must now be in Hindi (Devanagari script). The value and colour must not change.
11. Switch back to English. The same lines must return in English.
    - An "earlier version" record keeps its old words in the language they were first written in. That is expected.
    - Any other reason line that stays in English while the app is in Hindi is a **FAIL**; note which test.
    - Odd or wrong Hindi wording is not a fail today, but write it down for the Hindi review (KI-005).

### A5. Removing an athlete clears the old copy (condition C1)
12. Remove one athlete who was **on the phone before the update**: a test athlete, never a real person's record that is still needed. Confirm the removal. The message must say the athlete was removed.
13. Run the step 9 line again. `backupChars` must now be `null` and `athletes` must be one less. Anything else is a **FAIL**.

**Do not install the old build again** on this phone after the update. The old build cannot read the new records.

---

## Part C: when the phone cannot save (Narzo, one team member, no volunteer)

This checks the new behaviour when the app's storage is full:
- the app keeps working and never shows a blank screen;
- a result that could not be saved is **not** shown as saved and is **not** counted;
- the assessor is told in the screen's language;
- the recording is kept and is found again at the next start.

We fill the app's own storage with dummy text from the Console, then empty it again. This touches no app data. Do **not** delete photos or files on the phone to make room: that is not what this test is about. The app's storage has a fixed size of its own, and freeing phone space may not change it.

**Before C1:**
- Register the team member as a test athlete. Complete the in-app consent fully.
- Keep the Console open (as in step 3) and stay on the home screen.
- While the storage is full (C1 to C8), **do not register anyone, do not sign any consent, do not remove anyone, and do not press Sync.**

**C1. Fill the storage.** Paste the line below. It fills the app's storage with dummy keys named `bfa_fill_…` until nothing more fits, and prints numbers only. Write down both numbers. `fillerChars` plus `stateChars` is roughly how much the app can store on this phone. We have never measured it; this is the measurement.
```
(() => { let n = 0, size = 1 << 20, filler = 0; const s = "x".repeat(size); while (size >= 1) { try { localStorage.setItem("bfa_fill_" + n, s.slice(0, size)); n++; filler += size; } catch (e) { size = size >> 1; } } return { fillerKeys: n, fillerChars: filler, stateChars: (localStorage.getItem("sai_ios_state_v5") || "").length }; })()
```

**C2. The banner (human check of its position).** Tap between a few screens (home, roster, About).
- A yellow banner may appear at the top: "Could not save on this phone: storage is full. Free some space; nothing more is saved until then." In Hindi: "इस फ़ोन पर सहेजा नहीं जा सका: स्टोरेज भरा है। …".
- It may come and go as you move between screens. That is expected: it shows only while the last save failed.
- When you see it:
  - write down which screen it was on, and what it covers (the title, the Back arrow, anything else);
  - tap the Back arrow underneath it. **Back must still work.** If Back does not respond while the banner is shown, that is a **FAIL**.
- You may take **one** screenshot of the banner (`adb exec-out screencap -p > banner.png`), but only on a screen with no athlete name, number or person on it, such as the About screen or the home screen with no athlete shown. If you cannot get such a screen, write it down in words instead.
- Never a blank or white screen (**FAIL**).

**C3. A typed-in value that cannot be saved (English).**
1. App in English. Open the team member's Weight cell and tap "Enter result". Type a value. Do **not** take a scale photo.
2. Tap "Save result".
3. The app must:
   - show "This value could not be saved on this phone (storage is full). Nothing was recorded; free some space and enter it again.";
   - stay on the entry screen;
   - **not** show "Saved".
4. Go back to the session. The weight must **not** show the value you typed (it shows what it showed before, or nothing).

**C4. The same in Hindi.** Switch to Hindi and repeat C3. The message must be in Hindi: "यह मान इस फ़ोन पर सहेजा नहीं जा सका (स्टोरेज भरा है)। …". Any English in that message is a **FAIL**.

**C5. A camera attempt that cannot be saved.**
1. Open the team member's Vertical jump cell, tap "Start capture" and do one jump, set up as in B2. Language of your choice; write it down.
2. **During the recording,** the storage banner must **not** be drawn over the camera view. If it appears on the camera screen, that is a **FAIL**.
3. When the attempt ends, the app must:
   - go back to the test's cell screen, **not** to the "Saved" sheet with a value;
   - show for about two seconds: "This result could not be saved on this phone (storage is full). The video is kept; free some space." (or the Hindi: "यह नतीजा इस फ़ोन पर सहेजा नहीं जा सका …"). Watch the screen when the attempt ends: the message is short.
4. **FAIL** if the "Saved" sheet appears, or if the jump now shows a new value anywhere: the cell, the roster, or the report card.

**C6. Count check while still full.** In the Console:
```
(() => { const s = JSON.parse(localStorage.getItem("sai_ios_state_v5") || "null"); return { athletes: ((s && s.athletes) || []).length, results: Object.keys((s && s.results) || {}).length, recovered: ((s && s.recoveredRecordings) || []).length }; })()
```
Write down the three numbers. `results` must be the same as before C3.

**C7. Empty the storage again.** Paste:
```
(() => { const ks = Object.keys(localStorage).filter(k => k.startsWith("bfa_fill_")); ks.forEach(k => localStorage.removeItem(k)); return { removed: ks.length, left: Object.keys(localStorage).filter(k => k.startsWith("bfa_fill_")).length }; })()
```
- `left` must be 0.
- Tap any screen. The banner must be gone.

**C8. The recording is found at the next start.**
1. Close the app fully: swipe it away from the recent-apps list.
2. Open it again.
3. Within a few seconds a message must appear: "1 unfinished recording(s) found after the app closed. The video is kept; that attempt was not counted, so record it again." (in Hindi if the app is in Hindi).
4. Run the C6 line again:
   - `results` must be the same as in C6, so the jump was **not** counted;
   - `recovered` must be one more than in C6.
5. Close and open the app once more. The message must **not** come back. `recovered` must not grow again, so the attempt was not counted twice.

**C9. Normal saving works again.** Enter the team member's Weight once more and save it. The app must say "Saved". Then remove the team member from the app; the message must say they were removed.

---

## Part B: first volunteer (one consented adult)

**Before you start:** run the C7 line once more. `removed` must be 0. If it is not, the filler was still there: write that down.

### B0. Consent check (before anything is recorded)
- The volunteer is 18 or over. Explain the session in their language: what is recorded, that the video stays on this phone, and that they can withdraw at any time.
- Register them in the app and complete the in-app consent screen with them: assessment, video and data. Location is their choice; record what they chose.
- Do not start any recording until the app shows that consent is complete.
- **If the yellow "storage is full" banner shows at any point, stop.** Do not record. Report it. (The app does not yet block a recording in that case; that fix is task T13.)
- Put the phone in airplane mode with Wi-Fi off for the whole session. The app must work offline, and this guarantees nothing leaves the phone.
- At the end, ask whether they want their data kept for the pilot analysis. If not, remove them in the app now and note it.

### B1. Sit-ups: the live count as text
**Set-up:**
- Put the phone on a tripod, side-on to the athlete. The camera points across the body, at right angles to it, never from above or from the feet.
- Keep the whole body in frame lying down and sitting up.
- Place the camera at the distance the app's set-up screen asks for. The default is 2.5 m; use the tape to measure from the lens to the athlete's hip.
- Set the lens low, at about the height of the mat to hip line.
- Use even light with no bright window or sun behind the athlete.
- Write down the distance, the lens height from the floor (tape) and the lighting.

**Running the attempt:**
- Turn the volume up. Press Start and check that you hear "ready", "go" and "stop".

**What the app must do:**
- A line of text near the camera view reads `REPS n · FOULS n` (in Hindi, `सिट-अप n · फाउल n`).
- The text goes up as reps are counted.
- At every glance it shows the same number as the count drawn on the video.
- After "stop", the final score equals the last REPS number shown.

**Reference:**
- Observer A counts correct reps live with a tally counter, from "go" to "stop".
- Observer A also times the window with a stopwatch, from the "go" cue to the "stop" cue, and writes down the seconds.
- Observer B counts later from the recording, **on the phone only**, without seeing A's number.

**Result:**
- **FAIL** if the text line is missing, freezes, differs from the drawn count, or differs from the final score.
- Do not judge the difference between the hand counts and the app here; just record it.
- Then do the same attempt with the app in Hindi and check the text line is in Hindi.

### B2. Vertical jump without the tape reference (amber with a reason, KI-006)
**Set-up:**
- The volunteer stands side-on to a wall, with the phone on the tripod at the distance the app asks for.
- Do not set the tape reference in the app for this attempt.

**Reference:**
- With chalk on the fingertips, the volunteer marks their standing reach on the wall, then their highest point during the jump.
- Measure both marks from the floor with a tape, in cm. Write down the difference (jump reach minus standing reach).

**What the app must do:** the result is amber and the reason says the scale did not come from a tape reference. It says the scale came from the Height result, or from the age table if Height was not measured.

**Result:**
- **FAIL** if the result is amber with no reason.
- Switch to Hindi: the reason must be in Hindi.

### B3. One deliberately fouled attempt (rejection with a reason)
- Ask the volunteer to take one step before the vertical jump (a run-up).
- **The app must** reject the attempt as a foul and show a reason in the screen's language, in both English and Hindi when you switch.
- **FAIL** if the attempt is rejected with no reason, or is accepted.

### B4. Pilot CSV saved on the phone
- Save the pilot results CSV and the reference template from the roster screen, through the app. This is the Android save path, which has not been tried on a phone yet.
- The files must appear on the phone and open.
- The results file has `reason_codes` and `reason_labels`, no `reject_reason`, and no name, school or ID number.
- Check the reason columns:
  - the B2 row has a reason code;
  - the B3 row has `valid` = no and a reason code;
  - green rows have the reason columns empty.
- The Part C attempt (the jump that could not be saved) must **not** be in the CSV. The team member was removed in C9, so no row of theirs should be there at all.

---

## What to record

**Reference sheet** (the template the app saves), one row per attempt:

| Column | What to write |
|---|---|
| `reference_value` | Observer A's count, or the jump difference in cm |
| `reference_value_b` | Observer B's sit-up count |
| `reference_instrument` | "tally counter", or "wall tape + chalk" |
| `observer` | The observer's initials |
| `device_model` | "Narzo 70 Pro" |
| `lighting` | For example "indoor, tube lights" |
| `notes` | Distance and lens height; the stopwatch seconds of the sit-up window; the language each check was done in; any FAIL and what was seen |

Part C attempts do not go on the reference sheet. They are not measurements.

**Pilot results CSV:** keep `before.csv`, `after.csv` and the CSV from Part B, unedited.

**Test notes**, one page:
- the build ID, and whether it is the debug build;
- the step 3 and step 9 numbers;
- the first-start seconds (step 5);
- the result of the CSV comparison (step 8);
- the count of "earlier version" records;
- the A5 result;
- Part C:
  - the C1 numbers (`fillerKeys`, `fillerChars`, `stateChars`);
  - where the banner appeared, what it covered, and whether Back worked under it (C2);
  - the exact message seen in C3, C4 and C5, and the language of each;
  - the C6 and C8 numbers;
  - the result of C9;
- each PASS or FAIL above, with the step number;
- the Hindi wording issues for KI-005.

## Pass or fail, in one line

**PASS:**
- the app opens after the update;
- no stored value, unit, validity or colour changed;
- every amber or rejected result carries a reason in both languages;
- removing a pre-update athlete clears the old copy;
- with a full storage:
  - the app never goes blank;
  - a typed-in value or a camera attempt that could not be saved is never shown as "Saved" or counted;
  - the assessor is told in the screen's language;
  - Back works under the banner;
  - the banner is not drawn on the camera screen;
  - the recording is found once at the next start and is not counted;
- the live sit-up text matches the drawn count and the final score;
- the CSV saves on the phone with reason codes and no personal details.

Any single failure is a **FAIL**. Write it down and report it before the 5 Dec pilot.
