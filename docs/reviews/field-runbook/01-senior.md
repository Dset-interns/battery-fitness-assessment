# Senior review: field day runbook, sheets, field_ids.mjs (commit ee23046)

Scope: docs/FIELD_DAY_RUNBOOK.md, docs/field/*, tools/validation/field_ids.mjs, tests/project/field_ids.test.js. Sources checked: freeze1/2/3 briefs, PILOT.md, USER_GUIDE.md (attempt counts, weight, ball, 800 m), FIELD_BUILDS.md, reasons.js (VJ_HEELS_RAISED text), pilotCsv.js, index.html registerAthlete/removeAthlete. verify not re-run (green, 1523). No video or photo opened. The PDF was read as text only.

## BLOCKER

**B1. The registration-order mapping is wrong: "ascending code = registration order" is false after 16.7 minutes.**
FIELD_DAY_RUNBOOK.md:10, :70, :171-173; field_ids.mjs:6-7, :22, :25; field_ids.test.js:5, :15.
The code is `"P" + last six digits of Date.now()` (pilotCsv.js:110; id = `Date.now()` at index.html:3835). Six digits of milliseconds wrap every 1,000,000 ms = 1,000 s = 16.7 min. Worked example (computed): athletes registered at 09:00, 09:05, 09:10, 09:15, 09:20, 09:25 get P000000, P300000, P600000, P900000, P200000, P500000. Sorted ascending, the 5th and 6th athletes become the 2nd and 3rd, so they get the wrong IDs. A field day is hours long, so wraps are certain. Count and format checks still pass, so the script silently attaches P003 results to P005's reference. This corrupts every field comparison. The code comment and the test title ("a six-digit code that wrapped ... would sort wrongly") name the risk, but the test only feeds "P12" and does not exercise a wrap. The script does not detect or handle it.
Fix expected (choose one; the first is the sound one):
1. Show the participant code on the phone, as the owner open point 2 already offers. The recorder writes it in the log, and `--ids` becomes a code-to-ID table (`P482913=P001`). The mapping is then explicit and nothing relies on order.
2. If no app change is allowed: do not sort by code. Order codes by the earliest `attempt_at` in the results file (UTC, present for new results). Cross-check `age_years` and `gender` per code against the age and sex columns of the participant log, and refuse on any mismatch. State in the runbook that this assumes athletes are first tested in registration order. Add tests with a wrap (for example P900000 then P200000) and with a mismatch.
Until fixed, strike the field_ids.mjs steps (runbook 8.4) and section 0.2 as written, and do not tick the go/no-go "run on a sample" box (:189).

## MAJOR

**M1. A photo of the screen "is fine" breaks the hard rule in spirit.** Runbook:159 and Hindi :207 ("a photo of the screen is fine"). The capture screen shows the live camera preview, which is a person. Photographing it with any phone is photographing a person other than through the app. No brief allows it. Freeze 1 section 1 says never take photos of a volunteer on any personal phone. Fix: delete the sentence. Write the words (the recorder already does). If a screenshot is wanted, allow only the app's own screenshot of a result card or the roster, never the camera preview, and say so in English and Hindi. A photo of the weight display (USER_GUIDE) stays.

**M2. The broad-jump plan needs more jumps than the attempt cap allows, and the runbook does not say how to get them.** Runbook:111 (also 5.4 and 6). Plan: three attempts (behind, on, near-foot over), plus one far-foot-only jump on at least 5 athletes, plus a repeat with the phone 20 degrees off square. That is 4 to 6 jumps, but the broad jump has 3 attempts (USER_GUIDE:28, "Start capture is off when none is left"; runbook 5.5 header agrees). A team that follows the page will be locked out at jump 4. Retake is only for "not a fair opportunity" and must not be used to get around the cap. Fix: say what to do. For example, give the extra jumps to a second registered test participant, or run the far-foot and off-square jumps as the attempts of separate P-IDs, or reduce the per-athlete plan so it fits in 3 (for example attempts 1 to 2 as the on-and-behind set and 3 as near-foot; far-foot and off-square as a second session on a second ID). Whichever is chosen must come from the owner and be marked TBC if it is not in freeze 3.

**M3. Athlete without results, or removed, breaks the mapping, and the log has no column to catch it.** Runbook:70, :173; participant_log.csv header. The CSVs list only athletes with at least one attempt (pilotCsv.js `attempts()` skips cells with no result). An athlete who consented and then left, or one removed with the bin (index.html:5954 deletes results), has no code in the files. `--ids` must then omit them. The script then stops on the count (safe), but the team is told "fix the log" with no way to know which row. Fix: add a "removed / no test taken" column (or instruction) to the log and to runbook 8.4 saying that such P-IDs are left out of `--ids`. State that two registrations of the same person must not happen (one phone, one ID per person) and that a re-registered person gets a new P-ID, so they leave out the empty one.

## MINOR

**m1. Paper reference sheet vs REFERENCE_COLUMNS (item 6).** reference_sheet.csv header; runbook:170. Columns suffice only by mapping: participant_id to participant_code, test to test_key, second_value_sit_ups to reference_value_b, notes to notes, lighting, observer, instrument and unit as they are. device_model is on the session sheet (phone_model), not per row: OK, but say that the typist copies it from the session sheet. The column "second value sit ups" is also needed for height (two readers, runbook 5.1) and 30 m (two stopwatches, 5.7); rename it `second_value` on the paper and CSV sheets, or the recorder will not use it. For the vertical jump (two marks) and the broad jump (toe reading before, tape after), the runbook never says which number goes in `reference_value`: write "VJ: reference_value = jump mark minus reach mark, marks in notes; BJ: reference_value = landing tape, toe reading in notes as behind/on/over plus cm". The recorder also cannot know the app's `attempt_no` when a technical rejection or retake has taken a number (attemptsView numbers every entry); tell the typist to match rows by test and order, and to read attempt_no from the app's own reference CSV, not from memory.

**m2. relabel breaks on a quoted multi-line cell.** field_ids.mjs:33-40. Input with a `notes` cell containing a line break (easy when the laptop file is typed in a spreadsheet) makes the continuation line be read as a row: "no ID for the code b"" (reproduced). It fails closed, which is acceptable, but the message does not help the team. Fix: reuse the quote-aware parser to find row starts, or add a clear message ("a cell has a line break: remove it") and a test. The comment at :38 should also say that the parse is not quote-aware. It also changes CRLF to LF in the output (the doc comment says every other cell is kept as written; say "except line ends").

**m3. Participant-code uniqueness is assumed, not checked.** Two athletes whose ids share the last six digits (16.7 min apart exactly to the ms) are one code; astronomically rare for one phone, so NIT-level on its own, but with B1 fixed by option 2 it should be asserted.

**m4. Test claims.** field_ids.test.js:15 title says wrap, assertion tests "P12". Replace with a real wrap test (after B1 fix). Add: the CLI path (it has none: `main` guard, exit codes, `_ids.csv` names, that originals are not changed), a results/reference file with a different set of codes (a code in one file only is merged by `new Set` without warning), a blank participant_code row in the reference file (relabel throws with an empty code).

**m5. Dropped or inconsistent items from the briefs.**
- Freeze 3 item 2: two people check each toe and write "behind", "on" or "over". Runbook 5.5 has only one second person reading the toe in cm. Add the word and the two-person check for the 5 athletes.
- Freeze 2 broad jump: write the two drawn-line offsets in notes (line vs ruler at near and far foot), and "Check the drawn line against the tape". Missing from 5.5. Freeze 2 VJ: for the tip-toe attempt also take a flat standing reach beforehand. Missing from 5.4. Freeze 2 "Extra checks" (Reset, no line to amber; nudge to UNVERIFIED) are only in the Expect line. Say who does them and on whom.
- Freeze 3 item 4 and 6: write `toe_over_line_cm`, `far_toe_over_line_cm` and `vj_heel_raise_cm`. They are in the CSV now, so the runbook should say that the typist does not need to; fine, but add one line that says so.
- Freeze 3 items 8 and 9 (release APK has no trace switch; debug OFF writes no file, ON writes one CSV with no name or id) are not in the runbook or in the go/no-go list (:183 checks only "trace switch off"). Add a line: after one sit-up with the switch off, no situp_trace file appears.
- Freeze 1 pass/fail (Height: GREEN more than 1.0 cm from reference is a fail; sit-ups 95 % exact count target in PILOT.md; any amber/red with no reason or in one language only is a fail) are not in the runbook. The field team needs the fail conditions to report them. Add a short "report as a failure" list per test, copied from the briefs.
- Freeze 1 section 4 (consent save on a full phone, spare phone, team members only) is dropped without a note. If it was done on 10 Dec say so; otherwise add it to the dry run.

**m6. Numbers and instructions with no source and no TBC/starting-point mark.**
- Runbook:3 "this page is the newer one": fine. :17 "Thu 10 Dec may produce ... -12-10": matches FIELD_BUILDS.md:14. OK.
- 5.6 ball reference "to 1 cm" (:118): not in any source read. Mark TBC or cite.
- 5.4 "Plan per participant (at least 5 participants...)": freeze 2 says at least 10 adults and 3 in loose pants; freeze 3 says at least 5. The runbook should state "at least 5 (freeze 3); freeze 2's 10 volunteers with 3 in loose trousers still apply" or say which one wins.
- 5.5 "feet about 20 cm apart" is from freeze 2: ok. "a small cross", "20 degrees": ok, in sources.
- 5.9 "Voice cues: ready, go, stop; volume up": from freeze 1/go-no-go; fine.
- 5.10 "17 minutes": matches USER_GUIDE:79 and C38. "Stopwatches at least 3 for the 800 m": not in a source, but in the kit table as a starting point: OK.
- 6 table "Recording too short: keep recording until..." and "too dark/backlit: move the participant" are reasonable but not sourced: mark as advice or tie to reason codes.
- 4.6 "register as 25": matches PILOT.md:7. But 4.1 says adult form "18 and over" and 4.6 says "ages 5 to 25": a 26-year-old registered as 25 signs the adult form; OK.
- 5.2 and 5.3: match USER_GUIDE (weight nearest kg; tape 0.5 cm). OK.
- Attempt counts (USER_GUIDE:27-28): Height/Weight unlimited, Sit and Reach 3, VJ 3, BJ 3, ball 3, 30 m 2, shuttle 1, sit-ups 1, 800 m 1. All agree with runbook headings. No finding.

**m7. Hindi page (:194-221).** Contains the two-rejections rule and the 9 Dec rules; correct against the reasons.js Hindi for VJ_HEELS_RAISED. Missing from Hindi: the roles, the "no photo of the screen" correction after M1, the attempt counts, and the NO-GO conditions (Hindi says any empty box is NO-GO without the owner's written OK, English allows GO on every box ticked or the gap accepted: consistent). The runbook says "(needs a native-speaker check before printing)": keep the note on the printed page, since the sheet is printed. Intro line 3 says Hindi is "at the end" but section 11 follows it: NIT.

**m8. Printable sheets.** Table font is 6.5 pt with 8 mm rows and 15 columns on the reference sheet: too small to handwrite. Raise to about 8 pt, drop `unit` (fixed per test) or `date` (put it in the header) to widen the notes column (reference notes need the screen messages, time and words, which is the widest content). No row counts or page numbers; add "sheet n of N" and the phone name at the top of each page so loose sheets are not mixed up. The HTML has no generator in the repo (single-line file): either commit the generator or say the HTML is the source and the PDF is made from it. The participant log should have a "removed / not tested" column (M3).

## NIT

- field_ids.mjs:46: the main-guard `import.meta.url === \`file://${process.argv[1]}\`` fails silently with a path containing spaces or characters that need URL-escaping (script prints nothing, exit 0). Use `pathToFileURL(process.argv[1]).href`.
- field_ids.mjs:40: `code in map` walks the prototype (`"constructor"` is "in" a plain object). Unreachable now (mapCodes checks the format of every code in both files) but use `Object.hasOwn(map, code)` or a Map.
- field_ids.mjs:21: `bad !== ""` is dead, since empty codes are filtered out at :51.
- field_ids.mjs:51: the code list comes from `filter(Boolean)`, so a blank participant_code in either file is skipped by mapCodes and then throws in relabel: align the two.
- Runbook:3 and :194 order: the Hindi is section 10, printables are section 11; line 3 says "at the end".
- tests: "1.2 x the number of participants" in section 2 and in go/no-go: fine, but say who counts.

## Hard rules (item 3)

- Footage: the runbook keeps videos on phones and the laptop, never online (:5, :169); the tool reads CSV text only. Nothing opens a video. OK, subject to M1.
- Names: names only on consent forms (:66); the ID is typed in the app's name field. Note: the app's athlete name field now holds P001 in the app's own storage, and the app's consent record stores that field as signer/athlete; the signer name is typed too (index.html:6041 `signer`), so a signer name will be on the phone. State that the signer name on the phone is the participant's own and stays on the phone, or tell them to sign with the P-ID only. Add this line so nobody believes "no names on the phone".
- Invented accuracy numbers: none. "+-0.24 s (C20)" is quoted from the ruling and flagged as a comparison only. "No accuracy figure is claimed" appears twice. OK.
- Brief wording differences with the 9 Dec decisions: tip-toe = rejection VJ_HEELS_RAISED, no attempt used, cue in EN and HI: correct (:104, reasons.js:236). Broad jump: camera-side toe only, far toe amber BJ_FAR_TOE_OVER_LINE: correct (:112). Two-rejections rule: present in 5 and 6 and in Hindi. OK.

## Verdict

B1 makes the day-end ID step produce wrong data without any warning, and M1 and M2 are instructions the team cannot follow safely as written.

**CHANGES REQUESTED**

---

# Round 2 (commits 93d7706, 8bdbe3b, e036e2e)

verify not re-run (coordinator: green, 1531). No footage opened. The new tests were read, not run.

## Previous findings

- **B1 (mapping): CLOSED.** The app now shows `participantCode(a.id)` on the set-up rows (index.html `lbl`), the session athlete rows and both consent headers. It is the same function the CSV export uses (imported from pilotCsv.js), so the displayed code equals the CSV code. `field_ids.mjs` no longer orders anything: `parseMap` reads `participant_id,codes,age,sex`, `crossCheck` errors on a code not in the map, a code given to two IDs or twice, a repeated ID, and an age or sex that differs from the log; a mapped code with no rows is a warning only. The prototype lookup is now safe (`Object.create(null)`, `Object.hasOwn`). Nothing is written on any error (CLI test checks exit 1 and no output file). Collision of two codes (same last six digits) is caught as a map error, not silent.
- **M1 (screen photo): CLOSED.** Runbook :163 now says "Do not photograph the screen: during a recording it shows a person", with the Hindi page updated per the coordinator. Weight-display photo stays (USER_GUIDE).
- **M2 (broad-jump attempts): CLOSED.** The plan is spread over participants (:112); no retake workaround.
- **M3 (no-result or removed athletes): CLOSED.** Log has a status column and `code_phone_a/b`; "never remove an athlete during the day" (:71); a mapped code with no rows is a warning.
- **m1: CLOSED.** `second_value` in the sheet; reference_value definitions for VJ and BJ added; the CSV header of reference_sheet.csv matches. **m2: CLOSED.** `relabel` goes through `parseCsv`/`toCsv`, so quoted cells with commas and line breaks survive (test covers both). **m4 CLI test: CLOSED.** **m5 (dropped items), m6 (unsourced numbers), m8 (sheet font): accepted as fixed** (section 10 pass/fail, trace checks at :187 and :203, drawn-line check, 8 pt sheets). The new camera distances (:118, :123, :129, :136, :143) are labelled "starting values to confirm in the dry run (estimates for about 70 degrees field of view, not measured)": acceptable under that label; none is claimed as a result.

## New code

**finish_source (pilotCsv.js:56-60, column appended last, tests/project/pilot_csv.test.js).** Correct and pure: reads `at.method.code`; the codes `METHOD_SPRINT_TORSO/MOTION` and `METHOD_SHUTTLE_TORSO/MOTION` exist and are produced at index.html:2531 and :2558 and in migrate.js. A missing or other method gives "". Appended at the end, so earlier column positions stay; the test updates the two column-position assertions correctly (`slice(-11,-1)`, `length - 12`). `parseCsv` and `agreement.mjs` read by header name, so they are unaffected. PILOT.md now says "last eleven columns". No finding.

**UI (index.html, 3 edits plus the 2 consent headers).** Escapes unchanged (`esc(a.name)`), no new personal data on screen (the code is derived from the id; the externalId is not shown). Test `participant_code_ui.test.js` reads the page as text and checks the import and the patterns; it asserts only the first consent `barH` pattern, so the second one (resign path) is not proved. NIT.

## Open items (none blocks)

- **MINOR r2-1.** Age cross-check vs the cap rule: runbook :72 (age above 25 is registered as 25, the real age goes on the reference sheet). If the log carries the real age (e.g. 27), `crossCheck` raises "age 25 in the files but 27 in the log" and blocks the run. Fix: one sentence in 4.7 and 8.4: the log's age column is the age typed in the app (25), the real age goes in the notes column.
- **NIT r2-2.** A blank `participant_code` row in the reference file is skipped by `crossCheck` but makes `relabel` throw "no ID for the code " (field_ids.mjs:~74). Say "remove blank rows from the reference file", or skip blank rows in `relabel` and pass them through.
- **NIT r2-3.** `participant_map.csv` is typed by hand from the log (two files to keep in step). Acceptable for a field day; the lead should run the script on the first phone's files on Saturday morning to catch typos early (add to :189 if wanted).
- **NIT r2-4.** PILOT.md describes the "last eleven columns" as "the numbers behind the jump and Sit and Reach checks", and finish_source is neither: reword.

## Verdict

**APPROVED**
