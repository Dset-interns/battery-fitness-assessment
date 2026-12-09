# Field day runbook: validation of the battery app, Sat 12 to Tue 15 Dec 2026

One guide for the field team. It merges the three field test briefs (`docs/reviews/freeze1`, `freeze2`, `freeze3`) and `docs/PILOT.md`; where they differ, **this page is the newer one** (the freeze 3 decisions of 9 Dec replace the freeze 2 rules for the broad jump and the standing reach). Key parts are repeated in Hindi at the end (needs a native-speaker check before printing). Printable sheets: `docs/field/` (section 11).

**The one rule above all:** no recording without a signed consent. **Never film or photograph a person with anything except the app on a field phone. Videos stay on the phones and the laptop and never go online.**

## 0. Open points for the owner (answer by Thu 10 Dec)

1. **Children.** The earlier briefs said "adults 18 to 25 only, the debug build is never used with children", because the debug build can write sit-up trace files. The trace is now off unless someone switches it on. This runbook follows the 9 Dec brief (adult form and guardian form for under-18s). Confirm that under-18s may be recorded on the debug APK, or strike section 4.3.
2. **Participant IDs.** The app's own code in the CSV files is `P` + six digits of the registration time (for example `P482913`) and is not shown on the phone. The printed IDs P001... are matched to it on the laptop with `tools/validation/field_ids.mjs` (section 9). This needs the **registration order on each phone to be written in the daily participant log**. Alternative (an app change, so only with the owner's OK on Thursday): show the code on the phone.
3. **Camera distances not yet fixed in any brief** (30 m run, shuttle, ball, 800 m, sit-ups) are marked **TBC** below: fix them at the Thursday dry run and write them on the session-conditions sheet.

## 1. Builds, dates, rules

| | |
|---|---|
| Field build | debug APK `DSeT_BatteryTest_v0.2.0-debug.apk` from tag `measurement-freeze-2026-12-09`; SHA-256 in `docs/FIELD_BUILDS.md`. Thu 10 Dec may produce `measurement-freeze-2026-12-10` (blocker fixes only); then use the newer row of that file on every phone |
| Dry run | Thu 10 Dec, all field phones, every test once |
| Field days | Sat 12 to Tue 15 Dec |
| Check on each phone | **About** shows the version and build date: write them on the session-conditions sheet. Aeroplane mode **on** all session: everything must work with no network |
| Never | change a setting "to make it pass"; install another build without exporting both CSV files first (uninstalling deletes the phone's data) |
| Sit-up trace | **off** (default). Switch on only on the About screen for the sit-up trace recordings the team has planned (`docs/validation/SITUP_TRACE_PLAN.md`); the trace files hold body numbers: keep them off shared drives and out of git |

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
| Printed forms: adult consent, guardian consent, the three sheets of section 11 | 1.2 x the number of participants | whole day |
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
2. Give each participant an **ID P001, P002, ...** (a station or a phone may take a block, for example phone A P001 to P040). The ID is written on every sheet and on nothing else.
3. **On the phone:** register the participant with the **ID in the name field** (P001), age and gender, no school, no ID number. Then the participant (or the parent or guardian) reads the consent screen and signs on the phone. The app must say **"Consent recorded"**; if it does not, stop and do not record that person. The location tick is the participant's own choice and a "no" never stops the test.
4. **Say it aloud and get a yes:** the videos stay on this phone, nothing is sent to any cloud or AI service, and the participant may withdraw at any time (the bin button on the athlete deletes the records and videos on the phone).
5. Write in the daily participant log, in the order you register on that phone: P-ID, age, sex, form type, "Consent recorded" yes or no. **Register an athlete only when they are about to be tested**, so that the registration order on the phone is the order of the log.
6. Ages 5 to 25 only are accepted by the app. Anyone older: register as 25, write the real age on the reference sheet with "app age capped at 25", and leave the rows out of age analysis.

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
- **Reference:** read the standing-reach mark and the jump mark to **0.5 cm**; reference jump = jump mark minus standing-reach mark. A person kneeling to the side, out of the picture, writes "heels flat" or "heels up" for each standing reach.
- **Plan per participant (at least 5 participants, some in loose trousers):** two flat-footed attempts and one deliberate **tip-toe** standing reach.
- **Expect (changed 9 Dec):** a flat-footed reach is **never** rejected as `VJ_HEELS_RAISED` (amber `VJ_HEELS_NOT_SEEN` or `VJ_ARM_NOT_VERIFIED` is possible: write it). A **tip-toe** reach is **rejected `VJ_HEELS_RAISED`** with the cue **"Keep heels down for the standing reach"**, in English and Hindi, and it uses **no attempt**: tell the participant, then record again. **If a participant standing flat is rejected twice in a row, stop, write down attempt numbers, clothing and footwear and finish with the next good attempt** (evidence for the owner's decision after the field test).

### 5.5 Standing broad jump (3 attempts)
- **Camera:** phone on a stand **side-on** to the jump, **3 to 4 m** from the lane, at about knee to waist height, **square to the take-off line** (looking straight across it, not at an angle), with the line **near the middle of the picture**. The take-off line and the whole landing zone in the picture. Write the distance and whether the line is left or right of the centre.
- **Markings:** masking-tape take-off line; a long tape along the lane; a small cross on the line where the middle of the feet will be. In the app tap **Set take-off line** exactly at the cross. Do not touch the stand afterwards.
- **Participant:** feet slightly apart (about 20 cm), two-foot take-off and landing, no falling backward.
- **Reference:** before the jump a second person reads the most forward toe against the line edge to 0.5 cm (minus is behind, plus is over) and steps out of the picture **before recording starts**; after landing, tape from the line to the back of the heel nearest the line, 0.5 cm.
- **Plan (freeze 2 and 3):** attempt 1 toes about 5 cm behind the line; attempt 2 on the line; attempt 3 toes about 5 cm over with the **near foot** (a deliberate foul that uses the attempt). On at least 5 participants also one jump with **only the far foot** over the line. Repeat once with the phone turned about **20 degrees off square**.
- **Expect (changed 9 Dec):** the foul `BJ_TOE_OVER_LINE` is judged on the **foot nearer the camera** only. A far-foot-only toe-over is **amber `BJ_FAR_TOE_OVER_LINE`, never a foul**. A correct jump that comes out as a foul is a **false foul**: write it. A deliberate near-foot toe-over must be a foul or amber, never green. No line tapped is amber `TAKEOFF_LINE_NOT_SET`; the phone nudged after the tap is amber `TAKEOFF_LINE_UNVERIFIED`.

### 5.6 Backward overhead medicine ball throw (3 attempts; current build is the baseline, being reworked after the freeze)
- **Ball:** 2 kg for males, 1 kg for females.
- **Camera:** phone to the side of the lane on a stand, landscape, seeing the line, the whole flight and the landing. Distance **TBC (fix at the dry run)**.
- **Markings:** tape along the lane with a marker at a known distance. In the app: **Set throw line**, then the line on the ground in the video; **Set marker**, then the marker, and choose its distance. The participant stands with the heels at the line and the back to the throw. The ball must stand out from the ground and the sky; nobody else moves in the lane.
- **Reference:** steel tape from the line to the first contact, to **1 cm**.

### 5.7 30 m run (2 trials)
- **Camera:** phone to the side on a stand, landscape, **both lines in view**, 30 m apart. Distance **TBC (fix at the dry run)**.
- **Markings:** start and finish lines 30 m apart (steel tape), cones. In the app **Set start line** and **Set finish line**. One participant at a time, standing still behind the start line; press Start, then "ready, go".
- **Reference:** electronic gates if available; otherwise two stopwatches by two timers (use the average and write both). A stopwatch carries about ±0.24 s error (ruling C20): report it as a comparison only.

### 5.8 4 x 10 m shuttle run (1 attempt; current build is the baseline, being reworked after the freeze)
- **Camera:** as the 30 m run, both lines in view; lines 10 m apart. Distance **TBC**. In the app **Set start line** and **Set far line**.
- **How:** run to the far line, touch it, return and touch the start line, repeat; on the fourth length cross the start line (40 m in all). The result is always amber because a hand touching the line cannot be seen.
- **Reference:** gates if available; otherwise two stopwatches.

### 5.9 Sit-ups, 45 seconds (1 attempt)
- **Measure Height by camera first in the same session** (otherwise the heel check is amber, "no scale").
- **Camera:** phone on a stand **side-on**, the whole body visible from head to feet with the mat and the partner's hands; low enough to see the elbows against the floor. Distance and height **TBC; write what you used**.
- **How:** on the back, knees bent under 90 degrees, heels within 30 cm of the buttocks (measure with the ruler and write the cm), fingers clasped behind the neck, partner holding the feet. Curl up until the elbows touch the knees; return with the elbows flat. Voice cues: "ready", "go", "stop"; volume up.
- **Reference:** two counters count valid sit-ups aloud independently from the side; one stopwatch checks the 45 s. Write both counts.
- **Plan:** mix the sets on purpose and write the kind: clean; hands off the neck; elbows pushed into the floor; elbows not reaching the knees; not lying flat between reps.
- **Rules:** a technical rejection (phone moved, athlete not in frame) does not use the attempt. If the participant did not get a fair chance (interrupted, did not hear the start), press **Retake: not a fair opportunity**, pick the reason, record again.

### 5.10 800 m endurance run (1 attempt; report-only)
- **Camera:** phone beside the start/finish line on a stand, landscape, the line in view; battery fully charged (a long recording). Tap **Set start / finish line** and choose 400 m laps (2) or 200 m laps (4). Distance **TBC**. The recording stops by itself after the finish, or 17 minutes after it starts.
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

Write every message on the screen (time and words) on the reference sheet notes; a photo of the **screen** is fine; **never photograph or film a person**.

## 7. During the day (per phone)
1. Open **About**, write version and build date on the session-conditions sheet. Aeroplane mode on. Battery, free storage, model.
2. Fill the session-conditions sheet at the start, at noon and at the end (light, surface, weather, who is in the picture).
3. Register each participant just before their first test; keep the daily participant log in order.
4. Take every reference at the moment of the attempt, written before the app's number is seen.

## 8. End of each day (every phone)
1. Open **Roster summary** and press **Results (CSV)** and **Reference sheet (CSV)**. Find both files in the phone's Downloads. **Do this before any reinstall or build switch, and every day.**
2. Copy both files, and any trace files, to the laptop folder `field_2026-12-DD/<phone name>/` by cable. Footage stays on the phones and the laptop; **nothing is uploaded, emailed or put on a shared drive**.
3. On the laptop, fill the reference sheet from the paper sheets (`reference_value`, `reference_value_b`, `reference_instrument`, `observer`, `device_model`, `lighting`, `notes`).
4. Give the printed IDs to the app's codes, one phone at a time:
   `node tools/validation/field_ids.mjs --results <results.csv> --reference <reference.csv> --ids P001,P002,...`
   (the IDs in the order registered on that phone, from the daily participant log). It stops if the counts differ; fix the log, never guess.
5. `node tools/validation/agreement.mjs <results_ids.csv> <reference_ids.csv>` and keep the output.
6. Count and write down (numbers only): participants, attempts, technical rejections per test, false and missed fouls, false heel rejections, green rate per test. **No accuracy figure is claimed from the field test**, only counts with the method and the sample size.
7. **Back up** the day's folder to a second disk; keep the printed sheets and the signed forms in separate closed folders.
8. Charge all phones and power banks. Clear nothing from the phones until the lead has seen the files on the laptop.

## 9. Go / no-go checklist (Friday 11 Dec evening, lead signs)

- [ ] The tagged build is installed on **every** field phone; About shows the same version and build date; the APK SHA-256 on the laptop matches `docs/FIELD_BUILDS.md`.
- [ ] Every phone: aeroplane mode on, the app starts and records one test with no network; Results and Reference CSV each exported once and found in Downloads; free space written down and no storage warning; fully charged; a power bank each.
- [ ] Sit-ups: Start gives "ready", "go", "stop" on every phone, volume up; trace switch **off** in About.
- [ ] Dry run (Thu) done on every phone with no open blocker; blockers fixed, built, tagged and installed, or the owner has decided to go without.
- [ ] Consent: adult and guardian forms printed (1.2 x participants), one pen per recorder; a test registration shows "Consent recorded" on every phone.
- [ ] Kit list of section 2 ticked, including the 23 cm mark on the Sit and Reach tape and the wall scale fixed.
- [ ] Printed: reference sheets, session-conditions sheets (one per phone per day), daily participant logs, the A4 markers, this runbook (and its Hindi page).
- [ ] Lines and lanes marked or the marking kit and time to do it before the first participant; the 30 m, 10 m, take-off line and ball lane measured with the steel tape.
- [ ] Laptop: repository at the tag, Node installed, `agreement.mjs` and `field_ids.mjs` run on a sample, cables for every phone type, backup disk.
- [ ] Open points of section 0 answered by the owner (children, IDs, TBC distances recorded from the dry run).
- [ ] Roles named for every station; one lead for the day; the phone number of the owner and of the person who fixes blockers.
- **GO** if every box is ticked or the owner has accepted the gap in writing. **NO-GO** on: a phone that cannot record or export, no signed-consent path on the phone, a build that differs between phones, or an unresolved blocker.

## 10. Hindi: मुख्य बातें (मूल अंग्रेज़ी ऊपर है; छपाई से पहले हिंदी की जाँच ज़रूरी है)

**सबसे ज़रूरी:** हस्ताक्षर किए हुए सहमति-पत्र के बिना कोई रिकॉर्डिंग नहीं। फ़ील्ड फ़ोन में ऐप के अलावा किसी भी चीज़ से किसी व्यक्ति का वीडियो या फ़ोटो कभी न लें। वीडियो फ़ोन और लैपटॉप पर ही रहते हैं, कभी ऑनलाइन नहीं जाते।

**सहमति और आईडी**
- वयस्क (18 और ऊपर) स्वयं फ़ॉर्म पर हस्ताक्षर करे; 18 से कम के लिए माता-पिता या अभिभावक। नाम केवल सहमति-पत्र पर लिखा जाएगा।
- हर प्रतिभागी को आईडी (P001, P002 ...) दें; हर शीट पर केवल आईडी लिखें।
- फ़ोन पर नाम की जगह आईडी दर्ज करें, फिर प्रतिभागी (या अभिभावक) स्क्रीन पर सहमति पढ़कर हस्ताक्षर करे। ऐप में **"Consent recorded"** दिखना चाहिए; न दिखे तो उस व्यक्ति को रिकॉर्ड न करें।
- ज़ोर से बताकर "हाँ" लें: वीडियो इसी फ़ोन पर रहते हैं, किसी क्लाउड या AI सेवा को नहीं भेजे जाते, और वे कभी भी अपनी सहमति वापस ले सकते हैं।

**हर प्रयास पर**
- फ़ोन स्टैंड पर स्थिर रखें और रिकॉर्डिंग के दौरान न छुएँ; फ़्रेम में केवल प्रतिभागी (और जहाँ ज़रूरी हो वहाँ साथी) हो।
- **उसी समय संदर्भ माप** लें और ऐप का आँकड़ा देखे बिना तुरंत लिखें।
- स्क्रीन पर आया हर संदेश (समय और शब्द) लिखें। स्क्रीन की फ़ोटो ठीक है, **किसी व्यक्ति की नहीं**।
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

**शुक्रवार शाम गो / नो-गो:** हर फ़ोन पर वही बिल्ड और वही संस्करण; हवाई जहाज़ मोड में ऐप चलता है; दोनों CSV निर्यात हुईं; सिट-अप की आवाज़ ("तैयार", "शुरू", "रुकिए") आती है; सहमति-पत्र छपे हैं; सामान की सूची पूरी (सिट एंड रीच टेप पर 23 सेमी का निशान हीलाइन पर); शीटें छपी हैं; लैपटॉप तैयार; हर स्टेशन के लिए भूमिकाएँ तय। कोई भी बॉक्स खाली हो तो मालिक की लिखित स्वीकृति के बिना **नो-गो**।

## 11. Printable sheets

In `docs/field/` (print on A4, landscape): `printable_sheets.pdf` (and `printable_sheets.html`, which prints to PDF from any browser) holds three sheets, and the same columns are in CSV so they can be filled on a laptop:
- **Reference sheet** (one line per attempt): `reference_sheet.csv`
- **Session-conditions sheet** (one per phone per day): `session_conditions_sheet.csv`
- **Daily participant log** (one per phone per day, in registration order): `participant_log.csv`

The app also writes its own **Reference sheet (CSV)**; the paper reference sheet is what the recorder fills in the field and what is typed into the app's file at the end of the day.
