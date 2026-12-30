# Field day runbook: validation of the battery app, Mon 14 to Wed 16 Dec 2026 (calibration day Sat 12 Dec)

One guide for the field team. It merges the three field test briefs (`docs/history/reviews/freeze1`, `freeze2`, `freeze3`) and `docs/field/PILOT.md`; where they differ, **this page is the newer one** (the freeze 3 decisions of 9 Dec replace the freeze 2 rules for the broad jump and the standing reach). Key parts are repeated in Hindi at the end (needs a native-speaker check before printing). Printable sheets: `docs/field/` (section 12).

**The one rule above all:** no recording without a signed consent. **Never film or photograph a person with anything except the app on a field phone. Videos stay on the phones and the laptop and never go online.**

## Schedule (owner decision of 11 Dec; replaces the earlier dates in this page)

| When | What |
|---|---|
| **Sat 12 Dec** | **Team calibration day**: team adults, phones on stands, all tests, deliberate faults, CSVs exported. Build `measurement-freeze-2026-12-10` (already on the phones). Sheet: `docs/field/CALIBRATION_DAY.md`. Replaces the Thursday dry run |
| Sun 13 Dec evening | New freeze build, tag `measurement-freeze-2026-12-13`: verify green, full Playwright once, SHA-256 in `docs/field/FIELD_BUILDS.md`, installed on every phone, hash proven on each (section 1), go/no-go (section 9) |
| **Mon 14 to Wed 16 Dec** | **Field validation** on the 13 Dec build |
| Wed 16 Dec evening | Code freeze (non-measurement changes only after Sun 13) |
| Thu 17 Dec | Validation report |

The field build is `field-2026-12-13` (= the freeze `measurement-freeze-2026-12-13` plus text-only guides; SHA-256 `a7a69eda5ec14c3bca1a873e448cab5745c045eb1dccddcca8d7818e283bedbb`; what it contains and does not contain: `docs/field/FIELD_BUILDS.md`; counts to take: `docs/history/reviews/freeze13/FIELD_TEST_BRIEF.md`).

Wherever the sections below say "Sat 12 to Tue 15 Dec", "the Thursday dry run", "Friday 11 Dec evening" or "the field build `measurement-freeze-2026-12-10`", read: calibration day Sat 12 Dec, Sun 13 Dec evening, and the build `measurement-freeze-2026-12-13`. The camera distances stay "to confirm" until Saturday's calibration day. The 15 Dec re-check of section 10b is **postponed**: the medicine-ball release-point work waits until after this sprint (owner, 11 Dec).

## 0. Decisions of 9 Dec (owner) built into this runbook

1. **Participant IDs.** The app shows its participant code (`P` + six digits, for example `P482913`) on every athlete row (set-up and session screens) and in the header of the consent screen. This is in the build `measurement-freeze-2026-12-10`; the first build (`measurement-freeze-2026-12-09`) does not show it. The daily participant log records **P001 = code on phone A = code on phone B**, and the laptop script `tools/validation/field_ids.mjs` uses that map and **cross-checks** the files against the log (unknown codes, a code on two IDs, a different age or sex). The order of registration is never used.
2. **Under-18s may be recorded on the debug APK** under the conditions in section 4, point 2.
3. **Camera distances** below are **starting values to confirm in the Thursday dry run** (estimates for a field of view of about 70 degrees, not measured). Write the distances you end up using on the session-conditions sheet.

## 1. Builds, dates, rules

| | |
|---|---|
| Field build | debug APK `DSeT_BatteryTest_v0.2.0-debug.apk` from tag **`measurement-freeze-2026-12-10`** (SHA-256 `c0418843a9be159f655fc830fe27f727e716fb7d3b4deebc0e10351b6ba31023`, also in `docs/field/FIELD_BUILDS.md`). Do **not** use the `measurement-freeze-2026-12-09` APK: it does not show the participant code. If the Thursday dry run finds a blocker, the fix is rebuilt as `measurement-freeze-2026-12-10b` (blocker fixes only) and the newer row of that file replaces this one on every phone |
| Calibration day | Sat 12 Dec, team adults, all tests (replaces the Thursday dry run) |
| Field days | Mon 14 to Wed 16 Dec |
| Check on each phone, **before the first subject** | **About** shows the version and build date: write them on the session-conditions sheet. They are the same for both field builds, so also prove the build by its hash: `adb shell pm path com.batteryfitness.app`, `adb pull` that path, `shasum -a 256` the file: it must equal the SHA-256 above (steps in `docs/field/FIELD_BUILDS.md`), and the athlete row must show the participant code. Write "SHA checked" on the session-conditions sheet. Aeroplane mode **on** all session: everything must work with no network |
| Never | change a setting "to make it pass"; install another build without exporting both CSV files first (uninstalling deletes the phone's data) |
| Sit-up trace | **off** (default). Switch on only on the About screen for the sit-up trace recordings the team has planned (`docs/field/SITUP_TRACE_PLAN.md`); the trace files hold body numbers: keep them off shared drives and out of git |

## 2. Kit list (per station; multiply by the number of stations running at once)

Quantities are a starting point; adjust to the number of phones and stations on the day, and tick on the go/no-go list.

| Item | Quantity | For |
|---|---|---|
| Field phone with the debug APK, charged, with a case and enough free storage (write the free space on the session-conditions sheet; the app warns when a recording will not fit) | 1 per station + 1 spare per 3 | everything |
| Phone stand or tripod, with a phone clamp | 1 per station + 1 spare | all |
| Power bank and cable | 1 per station | long days, 800 m |
| Steel tape 30 m (or longer) | 2 | 30 m run, broad jump lane, ball lane |
| Tape 10 m (or a 5 m steel tape) | 2 | shuttle, heights, markings |
| Stadiometer, or a steel tape fixed vertically on a wall + set square or flat ruler | 1 | height reference |
| Wall scale (marked in cm) for the vertical jump, fixed to a wall | 1 | vertical jump |
| Chalk (or water) for fingertips | 1 box | vertical jump, Sit and Reach |
| Sit and Reach floor tape 0 to 53 cm, the **23 cm mark exactly on the heel line**, taped down | 1 + 1 spare | Sit and Reach |
| Box or wall for the feet at the Sit and Reach heel line | 1 | Sit and Reach |
| 30 cm ruler | 2 | heel gap 30 cm, line offsets |
| Masking tape (floor lines) and a marker pen | 4 rolls | take-off line, start/finish lines, lane |
| Cones | 8 | 30 m and shuttle lines, lanes |
| Stopwatches | at least 2 (3 for the 800 m) | runs, sit-ups 45 s, reference timing |
| Medicine balls: **2 kg (males) and 1 kg (females)** | 1 of each per station | ball throw |
| Weighing scale (the display must be readable) | 1 | weight |
| Mats | 2 | sit-ups |
| Printed A4 calibration markers | 4 + 4 spare | scale reference (Height, jumps) |
| Sticky notes (for the 150 cm wall mark) | 1 pad | Height |
| Printed forms: adult consent, guardian consent, the three sheets of section 12 | 1.2 x the number of participants | whole day |
| Clipboards and pens | 1 per recorder | recording |
| Laptop with the repository and Node (v20 is installed on the team laptop), a USB cable per phone type, a USB stick or disk for the backup | 1 | end of day |
| Drinking water, first-aid kit | 1 each | safety |

## 3. Roles (per station)

| Role | Does |
|---|---|
| **Assessor** (holds the phone's screen) | registers the participant, runs the consent on the phone, sets lines and the scale reference, ticks the declarations, presses Start, watches the screen messages. Reads out nothing from the app until the reference is written |
| **Reference measurer** | takes the reference reading **without looking at the app's number**; reads the tape, scale or stopwatch; says it to the recorder |
| **Recorder** | writes the reference, P-ID, attempt number, conditions and every message that appears on the screen (time and the words). The recorder holds the sheets |

At minimum two people per station: the assessor also records. One lead for the whole day checks the go/no-go list and the end-of-day steps.

## 4. Consent and IDs

1. **Before anything else, for every participant:** an **adult form** signed by the participant (18 and over), or a **guardian form** signed by a parent or guardian (under 18). **No signed form: no recording**, no exceptions. The signed forms are the only place a name is written next to a P-ID. Keep them in a closed folder away from the sheets.
2. **Under-18s (allowed on the debug APK for field validation) only on all of these conditions:** a **signed guardian form collected before any recording**; a **guardian or a teacher present** during the session; **school permission** if the session is at a school; **footage stays on the phones and the team laptop**, never online. If any one is missing, that child is not recorded.
3. Give each participant an **ID P001, P002, ...** (a station or a phone may take a block, for example phone A P001 to P040). The ID is written on every sheet and on nothing else.
4. **On the phone:** register the participant with the **ID in the name field** (P001), age and gender, no school, no ID number. The athlete row now shows the **participant code** (`P` + six digits) in small text; **copy it into the log** (step 6). Then the participant (or the parent or guardian) reads the consent screen and signs on the phone. The app must say **"Consent recorded"**; if it does not, stop and do not record that person. The location tick is the participant's own choice and a "no" never stops the test.
5. **Say it aloud and get a yes:** the videos stay on this phone, nothing is sent to any cloud or AI service, and the participant may withdraw at any time (the bin button on the athlete deletes the records and videos on the phone).
6. Write in the daily participant log: P-ID, the **code shown on this phone** (`code_phone_a`; the other phone's code in `code_phone_b` if the participant is tested on two phones), age, sex, form type, "Consent recorded" yes or no, and later **status**: tested, registered and not tested, or registered in error. **Never remove an athlete on the phone during the day** (removing deletes the records and videos): a wrong registration stays on the phone and is marked "registered in error" in the log.
7. Ages 5 to 25 only are accepted by the app. Anyone older: register as 25, write the real age on the reference sheet with "app age capped at 25", and leave the rows out of age analysis.

## 5. Per test

Common to every test: phone steady on the stand and not touched during recording; only the participant (and, where the test needs one, the partner) in the picture; no strong light behind the participant (write "sun", "shade", "indoor" or "backlit"); take the reference reading at the same moment and write it before looking at the app; **never look at the app's number first**; write every amber or red message (time and words). A rule foul uses an attempt; a technical problem does not (the app decides, you do not).

**After two technical rejections in a row on the same participant and test, stop and check the camera set-up** (distance, height, square to the line or wall, phone steady, light, nobody else in the picture, scale reference set) before the third try. Write what you changed.

### 5.1 Height (at least 10 participants, 2 camera readings each; no attempt limit)
- **Camera:** phone on a stand about **2.5 m** from the wall, at the participant's **waist height**, square to the wall. Write the distance used.
- **Markings:** the wall reference **must** be used: the saved wall mark, a sticky note at 150 cm, the A4 marker or the tape. A height set only from the participant's own typed height can never be green.
- **Participant:** bare feet, heels, buttocks and upper back against the wall, feet together, arms by the sides, looking straight ahead, stretching up without raising the heels.
- **Reference:** stadiometer, or the wall tape with a set square pressed flat on the top of the head (hair flattened), to **0.1 cm**. Two readers if you can, write both.
- **Attempts:** unlimited; the latest valid reading counts. **Do not type a height after the camera height** (it replaces the camera reading and the sit-up heel check loses its scale).
- **Expected amber (not failures):** bun, plait or cap (`HEIGHT_VERTEX_DISAGREE`), head tilted (`HEIGHT_HEAD_ROLL`), hair over the ears, eyes not seen, no outline, unsteady. Count the "Hold still" pauses per reading in the notes.

### 5.2 Weight
- Bare feet in the middle of the scale, still. **Type the weight** from the scale's display rounded to the nearest kg; a photo of the display only (never a person) is optional. Reference = the display.

### 5.3 Sit and Reach (3 attempts)
- **Camera:** phone on a stand **side-on** to the legs, about **2 to 2.5 m** away, low at about the seated hip height so both hands, feet, knees and the floor tape are in the picture. Write the distance and height used.
- **Markings:** floor tape 0 to 53 cm between the legs, **23 cm exactly on the heel line**, taped down, flat floor. Heels about 30 cm apart (check with the 30 cm ruler), shoes off, feet against the box. Tap the scale reference (calibration) on the screen.
- **The tick box** on the capture screen ("V position, heels about 30 cm apart, shoes off, feet against the box"): tick it only after you have checked those four things by eye and with the ruler. It starts unticked for every attempt.
- **Reference:** the tape reader stands beyond the feet, out of the picture, and reads the tape at the fingertips to **0.5 cm** while the participant holds for 2 s (stopwatch), without looking at the phone.
- **Each participant, per the freeze 2 plan:** 1) a clean reach, box ticked; 2) a clean reach, box unticked; 3) one deliberate fault with the box ticked (rotate: thumbs up, toes pointed, bouncing, a fast lunge, one hand ahead).
- **Expect:** box unticked is always amber (`SITREACH_V_HEEL_GAP_UNVERIFIED`); thumbs up is amber `SITREACH_PALMS_UNVERIFIED`, **never a rejection**; bouncing is `SITREACH_BOUNCING`, a lunge `SITREACH_JERKY` (both use the attempt); a reading above 53 cm is stored as 53 and amber.

### 5.4 Standing vertical jump (3 attempts)
- **Camera:** phone on a stand facing the wall, about **3 m** away, at waist height; the participant stands **side-on** to the wall scale. The whole body and the scale up to the highest reach must be in the picture. Write the distance. Scale reference set.
- **Markings:** the wall scale fixed and marked in cm; chalk the middle finger.
- **How:** raise the arm nearest the wall fully **with the heels flat on the floor** and hold still for **1 s** (the standing reach), lower the arm, jump straight up from the same spot (no steps or shuffling), reach as high as you can.
- **Reference:** read the standing-reach mark and the jump mark to **0.5 cm**; `reference_value` = jump mark minus standing-reach mark (cm); write both marks in the notes. A person kneeling to the side, out of the picture, writes "heels flat" or "heels up" for each standing reach.
- **Plan per participant (at least 5 participants, some in loose trousers):** two flat-footed attempts and one deliberate **tip-toe** standing reach.
- **Expect (changed 9 Dec):** a flat-footed reach is **never** rejected as `VJ_HEELS_RAISED` (amber `VJ_HEELS_NOT_SEEN` or `VJ_ARM_NOT_VERIFIED` is possible: write it). A **tip-toe** reach is **rejected `VJ_HEELS_RAISED`** with the cue **"Keep heels down for the standing reach"**, in English and Hindi, and it uses **no attempt**: tell the participant, then record again. **If a participant standing flat is rejected twice in a row, stop, write down attempt numbers, clothing and footwear and finish with the next good attempt** (evidence for the owner's decision after the field test).

### 5.5 Standing broad jump (3 attempts)
- **Camera:** phone on a stand **side-on** to the jump, **3 to 4 m** from the lane, at about knee to waist height, **square to the take-off line** (looking straight across it, not at an angle), with the line **near the middle of the picture**. The take-off line and the whole landing zone in the picture. Write the distance and whether the line is left or right of the centre.
- **Markings:** masking-tape take-off line; a long tape along the lane; a small cross on the line where the middle of the feet will be. In the app tap **Set take-off line** exactly at the cross. Do not touch the stand afterwards.
- **Participant:** feet slightly apart (about 20 cm), two-foot take-off and landing, no falling backward.
- **Reference:** before the jump a second person reads the most forward toe against the line edge to 0.5 cm (minus is behind, plus is over) and steps out of the picture **before recording starts**; after landing, tape from the line to the back of the heel nearest the line, 0.5 cm: that distance is the `reference_value` (cm); write the toe reading in the notes.
- **Plan (freeze 2 and 3), spread over participants because the app allows only 3 counted attempts each:** every participant does attempt 1 toes about 5 cm behind the line; attempt 2 on the line; attempt 3 toes about 5 cm over with the **near foot** (a deliberate foul that uses the attempt). For the other conditions use **different participants** in the same three slots: at least 5 participants whose attempt 3 is with **only the far foot** over the line, and at least 3 participants filmed with the phone turned about **20 degrees off square** (write "off square" in the notes). Do not use "Retake: not a fair opportunity" to get extra jumps.
- **Check the drawn line against the tape (once per set-up):** lay the ruler across the tape at the near foot's place and at the far foot's place; read where the drawn line crosses the ruler on the screen; write both offsets in cm in the notes.
- **Expect (changed 9 Dec):** the foul `BJ_TOE_OVER_LINE` is judged on the **foot nearer the camera** only. A far-foot-only toe-over is **amber `BJ_FAR_TOE_OVER_LINE`, never a foul**. A correct jump that comes out as a foul is a **false foul**: write it. A deliberate near-foot toe-over must be a foul or amber, never green. No line tapped is amber `TAKEOFF_LINE_NOT_SET`; the phone nudged after the tap is amber `TAKEOFF_LINE_UNVERIFIED`.

### 5.6 Backward overhead medicine ball throw (3 attempts; current build is the baseline, being reworked after the freeze)
- **Ball:** 2 kg for males, 1 kg for females.
- **Camera:** phone to the side of the lane on a stand, landscape, seeing the line, the whole flight and the landing. Starting distance **12 to 15 m back from the lane, side-on** (to confirm in the dry run).
- **Markings:** tape along the lane with a marker at a known distance. In the app: **Set throw line**, then the line on the ground in the video; **Set marker**, then the marker, and choose its distance. The participant stands with the heels at the line and the back to the throw. The ball must stand out from the ground and the sky; nobody else moves in the lane.
- **Reference:** steel tape from the line to the first contact, to **1 cm** (`docs/VALIDATION.md`); `reference_value` in cm.

### 5.7 30 m run (2 trials)
- **Camera:** phone on a stand, landscape, **both lines in view**, 30 m apart. Starting distance **25 to 28 m back from the track, level with the middle of it** (to confirm in the dry run).
- **Markings:** start and finish lines 30 m apart (steel tape), cones. In the app **Set start line** and **Set finish line**. One participant at a time, standing still behind the start line; press Start, then "ready, go".
- **Finish source:** the results file has a column `finish_source` (`pose` or `motion`): count how many attempts of each at the end of the day. `motion` is the fallback and is amber.
- **Reference:** electronic gates if available; otherwise two stopwatches by two timers (use the average and write both). A stopwatch carries about ±0.24 s error (ruling C20): report it as a comparison only.

### 5.8 4 x 10 m shuttle run (1 attempt; current build is the baseline, being reworked after the freeze)
- **Camera:** landscape, both lines in view; lines 10 m apart. Starting distance **8 to 10 m back, level with the middle** (to confirm in the dry run). In the app **Set start line** and **Set far line**.
- **How:** run to the far line, touch it, return and touch the start line, repeat; on the fourth length cross the start line (40 m in all). The result is always amber because a hand touching the line cannot be seen.
- **Finish source:** `finish_source` column as for the 30 m run; count both.
- **Reference:** gates if available; otherwise two stopwatches.

### 5.9 Sit-ups, 45 seconds (1 attempt)
- **Measure Height by camera first in the same session** (otherwise the heel check is amber, "no scale").
- **Camera:** phone on a stand **side-on**, the whole body visible from head to feet with the mat and the partner's hands; low enough to see the elbows against the floor. Starting values **2 to 2.5 m away, phone 30 to 50 cm above the floor** (to confirm in the dry run); write what you used.
- **How:** on the back, knees bent under 90 degrees, heels within 30 cm of the buttocks (measure with the ruler and write the cm), fingers clasped behind the neck, partner holding the feet. Curl up until the elbows touch the knees; return with the elbows flat. Voice cues: "ready", "go", "stop"; volume up.
- **Reference:** two counters count valid sit-ups aloud independently from the side; one stopwatch checks the 45 s. Write both counts.
- **Plan:** mix the sets on purpose and write the kind: clean; hands off the neck; elbows pushed into the floor; elbows not reaching the knees; not lying flat between reps.
- **Start rule until the Ready tap ships:** this build has a fixed countdown after Start (there is no Ready tap yet). **Press Start only when the athlete is already in position (lying, knees bent, fingers clasped) and the partner is holding the feet.** Do not press Start while the athlete is still getting into position: the countdown runs on and the 45 s start without them.
- **Rules:** a technical rejection (phone moved, athlete not in frame) does not use the attempt. If the participant did not get a fair chance (interrupted, did not hear the start), press **Retake: not a fair opportunity**, pick the reason, record again.

### 5.10 800 m endurance run (1 attempt; report-only)
- **Camera:** phone beside the start/finish line on a stand, landscape, the line in view; battery fully charged (a long recording). Tap **Set start / finish line** and choose 400 m laps (2) or 200 m laps (4). Starting distance **5 to 10 m from the line** (to confirm in the dry run). The recording stops by itself after the finish, or 17 minutes after it starts.
- **Reference:** a stopwatch started at the signal and a lap counter.

## 6. Problems and what to do

| What you see | Do this |
|---|---|
| "Phone moved" / "Hold still" / unsteady | Do not touch the stand or the phone; check the clamp and the ground under the stand; record again (no attempt is used) |
| No person, or more than one person in the picture | Clear the picture (the reference measurer and the partner step out), record again |
| Lines or scale reference not set | Set them, then record; no attempt is used |
| Recording too short | Keep recording until the participant is past the finish or has landed |
| Two technical rejections in a row | **Stop and check the camera set-up** (section 5); write what you changed |
| Too dark, too bright or backlit; picture blurred | Move the participant or the stand; write the lighting; try again |
| A rule foul (`SITREACH_BOUNCING`, `BJ_TOE_OVER_LINE`, ...) | It uses an attempt. Check the reference toe or the video-less facts (what you saw) and write whether the foul was right or false |
| `VJ_HEELS_RAISED` | Tell the participant: keep heels down for the standing reach; record again; a flat-footed participant rejected twice: see 5.4 |
| Amber with a reason | It is a result, not a failure. Write the reason words. Do not retake just because it is amber |
| The athlete did not get a fair chance (someone walked in, the tape was wrong, the start was not heard) | **Retake: not a fair opportunity**, choose the reason, record again |
| "Consent recorded" does not appear, or storage is full | Stop. Do not record that person. Free space (copy and clear) or use the spare phone |
| App crash or lost data | Do not reinstall. Write the time and what you did; export both CSV files if the app opens; tell the lead. Only blocker fixes are made to the field build |

Write every message on the screen (time and words) on the reference sheet notes. **Do not photograph the screen**: during a recording it shows a person. **Never photograph or film a person.**

## 7. During the day (per phone)
1. Open **About**, write version and build date on the session-conditions sheet. Aeroplane mode on. Battery, free storage, model.
2. Fill the session-conditions sheet at the start, at noon and at the end (light, surface, weather, who is in the picture).
3. Register each participant just before their first test; keep the daily participant log in order.
4. Take every reference at the moment of the attempt, written before the app's number is seen.

## 8. End of each day (every phone)
1. Open **Roster summary** and press **Results (CSV)** and **Reference sheet (CSV)**. Find both files in the phone's Downloads. **Do this before any reinstall or build switch, and every day.**
2. Copy both files, and any trace files, to the laptop folder `field_2026-12-DD/<phone name>/` by cable. Footage stays on the phones and the laptop; **nothing is uploaded, emailed or put on a shared drive**.
3. On the laptop, fill the app's reference sheet from the paper sheets (`reference_value`, `reference_value_b` = the second sit-up counter or second reader, `reference_instrument`, `observer`, `device_model`, `lighting`, `notes`).
4. Give the printed IDs to the app's codes, one phone at a time. Type the day's `participant_map.csv` from the daily participant log (`participant_id,codes,age,sex`; the codes of both phones separated by `;`), then run:
   `node tools/validation/field_ids.mjs --map participant_map.csv --results <results.csv> --reference <reference.csv>`
   **The `age` in the map is the age typed in the app** (for someone over 25 that is 25; the real age goes in the notes). **On the first day, export and run the script on phone A's files once around midday** to catch typing mistakes in the map early. It writes `<name>_ids.csv` and **stops, writing nothing**, if a code in the files is not in the log, a code is on two IDs, or an age or sex differs from the log. Fix the log (never guess from the order). A code in the log with no rows is only a warning.
5. `node tools/validation/agreement.mjs <results_ids.csv> <reference_ids.csv>` and keep the output.
6. Count and write down (numbers only): participants, attempts, technical rejections per test, false and missed fouls, false heel rejections, green rate per test. **No accuracy figure is claimed from the field test**, only counts with the method and the sample size.
7. **Back up** the day's folder to a second disk; keep the printed sheets and the signed forms in separate closed folders.
8. Charge all phones and power banks. Clear nothing from the phones until the lead has seen the files on the laptop.

## 9. Go / no-go checklist (Sunday 13 Dec evening, lead signs)

- [ ] The tagged build is installed on **every** field phone; About shows the same version and build date; the hash of the **installed** APK pulled from each phone (`adb pull`, section 1) equals the SHA-256 in `docs/field/FIELD_BUILDS.md`; the athlete row shows the participant code.
- [ ] Every phone: aeroplane mode on, the app starts and records one test with no network; Results and Reference CSV each exported once and found in Downloads; free space written down and no storage warning; fully charged; a power bank each.
- [ ] Sit-ups: Start gives "ready", "go", "stop" on every phone, volume up; trace switch **off** in About, and after a test sit-up attempt **no** `situp_trace_*.csv` appears in Downloads.
- [ ] Every phone shows the **participant code** on the athlete row and the consent screen (Thursday build), and the code on the phone is the one in its CSV.
- [ ] Dry run (Thu) done on every phone with no open blocker; blockers fixed, built, tagged and installed, or the owner has decided to go without.
- [ ] Consent: adult and guardian forms printed (1.2 x participants), one pen per recorder; a test registration shows "Consent recorded" on every phone.
- [ ] Kit list of section 2 ticked, including the 23 cm mark on the Sit and Reach tape and the wall scale fixed.
- [ ] Printed: reference sheets, session-conditions sheets (one per phone per day), daily participant logs, the A4 markers, this runbook (and its Hindi page).
- [ ] Lines and lanes marked or the marking kit and time to do it before the first participant; the 30 m, 10 m, take-off line and ball lane measured with the steel tape.
- [ ] Laptop: repository at the tag, Node installed, `agreement.mjs` and `field_ids.mjs` run on a sample (with a sample `participant_map.csv`), cables for every phone type, backup disk.
- [ ] The camera distances of section 5 confirmed or replaced in the dry run and written on the session-conditions sheets; every under-18 condition of section 4, point 2 arranged with the school.
- [ ] Roles named for every station; one lead for the day; the phone number of the owner and of the person who fixes blockers.
- **GO** if every box is ticked or the owner has accepted the gap in writing. **NO-GO** on: a phone that cannot record or export, no signed-consent path on the phone, a build that differs between phones, or an unresolved blocker.

## 10. What counts as a fail, and what to report (from the three briefs, with the 9 Dec rules)

**Fail** (write volunteer ID, attempt and reason codes for every case):
- Height: a GREEN height more than 1.0 cm from the reference; any amber or red with no reason, or a reason in one language only.
- Sit-ups: the app's count differs from the hand count on a clean set; a clean rep shown as a foul or a deliberate foul counted; a second counted set possible without a retake reason; a missing reason or one language only. No `situp_trace_*.csv` may appear with the switch off.
- Sit and Reach: GREEN with the box unticked; a thumbs-up hand rejected; a clean slow reach rejected as `SITREACH_BOUNCING` or `SITREACH_JERKY`.
- Vertical jump: a flat-footed reach rejected as `VJ_HEELS_RAISED`; a tip-toe reach that is GREEN or not rejected; a tip-toe rejected as "no standing reach".
- Broad jump: `BJ_TOE_OVER_LINE` when the reference toe was at 0 cm or behind the line (a false foul); a near-foot toe 5 cm over that is GREEN; a far-foot-only toe-over that is a foul (it must be amber).
- Consent: "Consent recorded" shown while storage is full, a recording possible without a saved consent, or a consent missing after a good save.

**Report, numbers only** (no pass mark yet; the owner sets limits from these): participants and attempts per test; technical rejections per test; false and missed fouls; false heel rejections; the share of tip-toe and of flat attempts that show `VJ_HEELS_RAISED`; green rate per test with the count of each amber reason; `pose` against `motion` finish counts; the app value against the reference as a difference. **Do not work out or claim any accuracy figure from the field test.** State the method and the sample size.

## 10b. Re-check: medicine ball (from the release point) and two-athlete shuttle (separate build; POSTPONED, date to be set)

**Postponed by the owner on 11 Dec: it waits until after the field-usability sprint.** Draft until the build exists. The ball and the shuttle are changed after the measurement freeze (owner order of 9 Dec) and are **not in the field build** `measurement-freeze-2026-12-10`. They go into a separate build `measurement-2026-12-15` (to be tagged, hashed and recorded in `docs/field/FIELD_BUILDS.md` before the session; prove each phone has it as in section 1). The session is short: **only these two tests**, on phones with the new build. **Report these numbers separately from the frozen build's numbers** (separate files, separate agreement run, separate table): the two builds measure the ball and the shuttle differently.

Everything in sections 4, 6, 7 and 8 applies (consent first, IDs, end of day). Consent forms already signed on 12 to 14 Dec stay valid for the same participants; a new participant signs first.

### 10b.1 Medicine ball, from the release point (3 attempts)
- **What changed:** the handbook scores "from the point of release to the nearest breaking point on the ground". The old build scored from the throw line. The new build finds the release point from the ball's flight and scores from it. **The release height is an assumption** (it cannot be seen): every ball result is amber with a reason for that. The numbers below are what you record to find out how far off it is.
- **Camera, markings, ball weight:** as section 5.6 (2 kg males, 1 kg females; side-on, 12 to 15 m back as the starting value, confirmed in the dry run; throw line and the marker set in the app).
- **Reference 1 (the landing, measurable):** steel tape from the throw line to the first contact of the ball, to **1 cm**, `reference_value` in cm, and write "from line" in the notes. This is how the old build was checked too, so the two builds can be compared on the landing point.
- **Reference 2 (the release point, cannot be measured by eye):** do **not** try to read it from video. A second person stands beside the lane, out of the picture, and with a stick or a plumb line marks on the ground where the ball leaves the hands (the point straight below it), on each attempt; the tape then measures from that mark to the first contact, to **1 cm**, written in `reference_value_b` with "from release" in the notes. If the spotter cannot mark it on an attempt, write "release not marked": that attempt only has reference 1.
- **Plan:** at least 10 participants, 3 attempts each. Mix of strong and weak throws, and at least 3 throws that land away from the tape line.
- **Record per attempt:** the app's value, `confidence`, `reason_codes` (including the release-height reason), the throw-line offset if the app shows one (write it in the notes), screen messages (time and words).

### 10b.2 Two-athlete shuttle, with line touches (1 attempt each)
- **What changed:** the handbook has **two athletes at the start together**. The new build separates the two athletes in one recording and checks the line touches. Each athlete gets their own time.
- **Camera:** as section 5.8 (landscape, both lines in view; starting value 8 to 10 m back, level with the middle). Both athletes in the picture the whole time; nobody else on the course.
- **Markings:** start line and far line 10 m apart; the two parallel lines of the handbook (5 m each) if the course allows (write which).
- **Plan:** at least 8 pairs (16 participants if possible; pairs of similar and of different speed; at least 2 pairs where one athlete **misses the far line** (does not touch it) on purpose and at least 2 pairs where they **cross paths** or start side by side very close).
- **Reference (per athlete):** two stopwatches, two timers **per athlete**, start on "GO", stop when the torso crosses the start line on the fourth run (write both, use the average, and write which athlete started in which position: near or far lane). A **spotter per athlete** writes, for each of the four lines, "touched" or "missed" (the old build could not see touches). Gates if available.
- **Record per athlete:** the app's time for that athlete, whether the app matched the athlete to the right lane (yes or no; the app's lane label against your note), the touches the app saw, `confidence`, `reason_codes`.

### 10b.3 What counts as a fail, and what to report (15 Dec)
- **Fail:** a ball distance that is below the landing-from-line reference by more than the release offset could explain (report every case with its notes); the two athletes swapped (one athlete's time given to the other); a missed far line that the app counts as touched with no amber; a time with no reason when it is amber.
- **Report, numbers only, separately from the frozen build:** n participants and attempts per test; for the ball, the app value against reference 1 and reference 2 as differences in cm; for the shuttle, the app time against the stopwatch average per athlete, the number of swapped or lost athletes, and the number of missed touches seen against noted. State the method and the sample size; **do not work out or claim an accuracy figure.**

## 11. Hindi: मुख्य बातें (मूल अंग्रेज़ी ऊपर है; छपाई से पहले हिंदी की जाँच ज़रूरी है)

**सबसे ज़रूरी:** हस्ताक्षर किए हुए सहमति-पत्र के बिना कोई रिकॉर्डिंग नहीं। फ़ील्ड फ़ोन में ऐप के अलावा किसी भी चीज़ से किसी व्यक्ति का वीडियो या फ़ोटो कभी न लें। वीडियो फ़ोन और लैपटॉप पर ही रहते हैं, कभी ऑनलाइन नहीं जाते।

**सहमति और आईडी**
- वयस्क (18 और ऊपर) स्वयं फ़ॉर्म पर हस्ताक्षर करे; 18 से कम के लिए माता-पिता या अभिभावक। नाम केवल सहमति-पत्र पर लिखा जाएगा।
- **18 से कम आयु वालों की रिकॉर्डिंग केवल इन सभी शर्तों पर:** किसी भी रिकॉर्डिंग से पहले अभिभावक का हस्ताक्षरित फ़ॉर्म; पूरे सत्र में अभिभावक या शिक्षक मौजूद; स्कूल में हो तो स्कूल की अनुमति; वीडियो केवल फ़ोन और टीम के लैपटॉप पर रहें, कभी ऑनलाइन नहीं। कोई एक भी शर्त पूरी न हो तो उस बच्चे को रिकॉर्ड न करें।
- हर प्रतिभागी को आईडी (P001, P002 ...) दें; हर शीट पर केवल आईडी लिखें।
- फ़ोन पर नाम की जगह आईडी (P001) दर्ज करें; एथलीट की पंक्ति पर ऐप का **प्रतिभागी कोड** (P और छह अंक) दिखेगा, उसे लॉग में लिखें (P001 = फ़ोन A का कोड = फ़ोन B का कोड)। फिर प्रतिभागी (या अभिभावक) स्क्रीन पर सहमति पढ़कर हस्ताक्षर करे। ऐप में **"Consent recorded"** दिखना चाहिए; न दिखे तो उस व्यक्ति को रिकॉर्ड न करें।
- ज़ोर से बताकर "हाँ" लें: वीडियो इसी फ़ोन पर रहते हैं, किसी क्लाउड या AI सेवा को नहीं भेजे जाते, और वे कभी भी अपनी सहमति वापस ले सकते हैं।

**सिट-अप शुरू करने का नियम (जब तक Ready बटन नहीं आता):** Start तभी दबाएँ जब एथलीट पूरी स्थिति में हो (लेटा, घुटने मुड़े, उँगलियाँ गुँथी) और साथी पैर पकड़े हो। एथलीट के तैयार होने से पहले Start न दबाएँ।

**हर प्रयास पर**
- फ़ोन स्टैंड पर स्थिर रखें और रिकॉर्डिंग के दौरान न छुएँ; फ़्रेम में केवल प्रतिभागी (और जहाँ ज़रूरी हो वहाँ साथी) हो।
- **उसी समय संदर्भ माप** लें और ऐप का आँकड़ा देखे बिना तुरंत लिखें।
- स्क्रीन पर आया हर संदेश (समय और शब्द) लिखें। **स्क्रीन की फ़ोटो न लें** (रिकॉर्डिंग के समय उस पर व्यक्ति दिखता है); किसी व्यक्ति की फ़ोटो या वीडियो कभी न लें।
- **लगातार दो तकनीकी अस्वीकृतियों के बाद कैमरा सेट-अप जाँचें** (दूरी, ऊँचाई, रेखा या दीवार के सीध में, फ़ोन स्थिर, रोशनी, फ़्रेम में कोई और नहीं, स्केल सेट)।

**नए नियम (9 दिसंबर)**
- **वर्टिकल जंप:** स्टैंडिंग रीच पर एड़ियाँ उठी हों तो प्रयास अस्वीकृत (`VJ_HEELS_RAISED`), प्रयास गिना नहीं जाता: "स्टैंडिंग रीच के दौरान एड़ियाँ ज़मीन पर रखें", फिर दोबारा रिकॉर्ड करें। समतल पैर वाला व्यक्ति लगातार दो बार अस्वीकृत हो तो रुकें और विवरण लिखें।
- **ब्रॉड जंप:** फाउल केवल कैमरे के पास वाले पैर के पंजे पर तय होता है। दूर वाले पैर का पंजा रेखा के आगे हो तो नतीजा पीला (amber) होगा, फाउल नहीं। कैमरा टेक-ऑफ़ रेखा के सीधा रखें और रेखा तस्वीर के बीच के पास रखें।

**हर दिन के अंत में**
1. **Roster summary** खोलें; **Results (CSV)** और **Reference sheet (CSV)** दबाएँ। फ़ोन दोबारा इंस्टॉल करने या बिल्ड बदलने से पहले यह हमेशा करें।
2. दोनों फ़ाइलें केबल से लैपटॉप पर कॉपी करें; कुछ भी ऑनलाइन, ईमेल या साझा ड्राइव पर न डालें।
3. संदर्भ शीट भरें, `field_ids.mjs` से आईडी जोड़ें, `agreement.mjs` चलाएँ, आउटपुट रखें।
4. केवल गिनतियाँ लिखें (प्रतिभागी, प्रयास, तकनीकी अस्वीकृतियाँ, ग़लत/छूटे फाउल, हरा प्रतिशत); फ़ील्ड टेस्ट से कोई सटीकता का आँकड़ा न बताएँ।
5. बैकअप लें; फ़ोन और पावर बैंक चार्ज करें।

**रविवार (13 दिसंबर) शाम गो / नो-गो:** हर फ़ोन पर वही बिल्ड और वही संस्करण; हवाई जहाज़ मोड में ऐप चलता है; दोनों CSV निर्यात हुईं; सिट-अप की आवाज़ ("तैयार", "शुरू", "रुकिए") आती है; सहमति-पत्र छपे हैं; सामान की सूची पूरी (सिट एंड रीच टेप पर 23 सेमी का निशान हीलाइन पर); शीटें छपी हैं; लैपटॉप तैयार; हर स्टेशन के लिए भूमिकाएँ तय। कोई भी बॉक्स खाली हो तो मालिक की लिखित स्वीकृति के बिना **नो-गो**।

## 12. Printable sheets

In `docs/field/` (print on A4, landscape): `printable_sheets.pdf` (and `printable_sheets.html`, which prints to PDF from any browser) holds three sheets, and the same columns are in CSV so they can be filled on a laptop:
- **Reference sheet** (one line per attempt): `reference_sheet.csv`
- **Session-conditions sheet** (one per phone per day): `session_conditions_sheet.csv`
- **Daily participant log** (one per phone per day): `participant_log.csv`; and `participant_map.csv`, the header of the map that `field_ids.mjs` reads

The app also writes its own **Reference sheet (CSV)**; the paper reference sheet is what the recorder fills in the field and what is typed into the app's file at the end of the day.
