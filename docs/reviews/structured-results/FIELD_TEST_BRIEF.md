# Field test brief: structured results (reason codes, Hindi and English result text, pilot CSV, live sit-up count)

**Use this brief only once the change is merged.** The CTO review (`03-cto.md`) set four conditions, C1 to C4. Install the build only after they are met and the re-gate says APPROVED TO MERGE. Write the build ID from the About screen at the top of your notes.

**Who and how many:**
- **Part A** needs the Narzo 70 Pro and nobody else.
- **Part B** needs **one consented adult volunteer** (18 or over) and **two team members as observers**.
- This is a behaviour check, not an accuracy study. One person cannot show whether the app is accurate, so do not draw accuracy conclusions from it.

**Never:**
- Never photograph or screenshot the volunteer.
- Never copy a recording off the phone.
- Never send a recording or photo to anyone or to any online or AI service.
- Do not press Sync during this test.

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

### A2. The update
4. Install the new build **over** the old one (an update, `adb install -r`). **Do not uninstall first.** Uninstalling deletes all stored data.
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
   - `backupChars` equals `chars` from step 3. It reads `null` only if `chars` was over 600 000; write down which.
   - Report `unreadable` and `oldWordsKept` even if they are 0.

### A4. Hindi and English on the stored results
10. Switch the app to Hindi. Open the same results. The reason lines and the method line must now be in Hindi (Devanagari script). The value and colour must not change.
11. Switch back to English. The same lines must return in English.
    - An "earlier version" record keeps its old words in the language they were first written in. That is expected.
    - Any other reason line that stays in English while the app is in Hindi is a **FAIL**; note which test.
    - Odd or wrong Hindi wording is not a fail today, but write it down for the Hindi review (KI-005).

### A5. Removing an athlete clears the old copy (condition C1)
12. Remove one athlete who was **on the phone before the update**: a test athlete, never a real person's record that is still needed. Confirm the removal.
13. Run the step 9 line again. `backupChars` must now be `null` and `athletes` must be one less. Anything else is a **FAIL**.

**Do not install the old build again** on this phone after the update. The old build cannot read the new records.

---

## Part B: first volunteer (one consented adult)

### B0. Consent check (before anything is recorded)
- The volunteer is 18 or over. Explain the session in their language: what is recorded, that the video stays on this phone, and that they can withdraw at any time.
- Register them in the app and complete the in-app consent screen with them: assessment, video and data. Location is their choice; record what they chose.
- Do not start any recording until the app shows that consent is complete.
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

**Pilot results CSV:** keep `before.csv`, `after.csv` and the CSV from Part B, unedited.

**Test notes**, one page:
- the build ID;
- the step 3 and step 9 numbers;
- the first-start seconds (step 5);
- the result of the CSV comparison (step 8);
- the count of "earlier version" records;
- the A5 result;
- each PASS or FAIL above, with the step number;
- the Hindi wording issues for KI-005.

## Pass or fail, in one line

**PASS:**
- the app opens after the update;
- no stored value, unit, validity or colour changed;
- every amber or rejected result carries a reason in both languages;
- removing a pre-update athlete clears the old copy;
- the live sit-up text matches the drawn count and the final score;
- the CSV saves on the phone with reason codes and no personal details.

Any single failure is a **FAIL**. Write it down and report it before the 5 Dec pilot.
