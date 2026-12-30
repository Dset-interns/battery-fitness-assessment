# Pilot run: one-page checklist, then the details

For the 5-volunteer pilot on **Sat 5 Dec 2026**, build tag `pilot-2026-12-05` (made on 4 Dec). The Hindi version is below the English one; both say the same. (The Hindi needs a native-speaker check before it is printed.)

## Pilot-only notes (English)

- **Age limit.** The app accepts ages 5 to 25 only. The pilot volunteers are 18 to 25. If someone older has to take part, register them as **25**, write the real age on the reference sheet with the note "app age capped at 25", and leave those rows out of any age-based analysis.
- **Export both CSV files (Results and Reference sheet) before any reinstall or build switch on a phone.**

## केवल पायलट के लिए नोट (हिंदी)

- **आयु सीमा।** ऐप केवल 5 से 25 वर्ष की आयु स्वीकार करता है। पायलट के स्वयंसेवक 18 से 25 वर्ष के होंगे। यदि 25 से अधिक आयु के किसी व्यक्ति को भाग लेना हो, तो उसे **25** वर्ष दर्ज करें, संदर्भ शीट पर उसकी असली आयु के साथ टिप्पणी "ऐप में आयु 25 पर सीमित" लिखें, और उन पंक्तियों को आयु पर आधारित किसी भी विश्लेषण से बाहर रखें।
- **किसी फ़ोन पर दोबारा इंस्टॉल करने या बिल्ड बदलने से पहले दोनों CSV फ़ाइलें (परिणाम और संदर्भ शीट) एक्सपोर्ट करें।**

## Checklist (English)

**Friday 4 Dec, before 6 PM**
- [ ] The phones run the build tagged `pilot-2026-12-05`. Open **About**: it shows the version and build date. Write them on the sheet. Nothing is changed in the app on 4 or 5 Dec.
- [ ] Switch the phone to aeroplane mode and open the app: it must start and run a test with no network.
- [ ] Press **Results (CSV)** and **Reference sheet (CSV)** once and find both files in Downloads.
- [ ] Sit-ups: press Start and listen. You must hear "ready", then "go", and "stop" at the end. Volume up.
- [ ] Each volunteer (a parent or guardian if under 18) has signed the consent. The location tick is their own choice.
- [ ] Reference instruments ready: stadiometer or wall tape; 30 m tape; 10 m tape; stopwatch or timing gates; tape along the broad-jump lane; a second person to count sit-ups from the video; ball marker tape.
- [ ] Lines marked on the ground: 30 m run (start and finish), 10 m shuttle (start and far line).

**On the day, for every attempt**
1. Set the phone on its stand, steady, in landscape for the runs. Tap the lines on the screen for the runs.
2. Tick both declarations, press Start. The athlete begins on "go" (sit-ups) or when the coach says.
3. Take the **reference measurement at the same time**. Write it down at once. **Do not look at the app's number first.**
4. Note the phone model, the light (bright, dim, backlit) and anything odd.
5. If the app shows an error or a warning (amber or red), write the time and the words on the screen. A photo of the screen is fine; **never photograph or film a person for this.**

**After the last volunteer**
- [ ] Open **Roster summary**: press **Results (CSV)** and **Reference sheet (CSV)**. Copy both files to the laptop.
- [ ] Fill in the reference sheet (`reference_value`, `reference_instrument`, `observer`, `device_model`, `lighting`).
- [ ] Run `node tools/validation/agreement.mjs <results.csv> <reference.csv>` and keep the output.
- [ ] Clips stay on the phone or the laptop. They are never shared. To check the 30 m or shuttle finish on a clip, run `tools/validation/sprint_check.mjs` (it prints numbers only; see below).

## सूची (हिंदी)

**शुक्रवार 4 दिसंबर, शाम 6 बजे से पहले**
- [ ] फ़ोन में `pilot-2026-12-05` टैग वाला बिल्ड है। **About** खोलें: वह संस्करण और बिल्ड की तारीख दिखाता है। उन्हें शीट पर लिखें। 4 और 5 दिसंबर को ऐप में कुछ नहीं बदला जाएगा।
- [ ] फ़ोन को हवाई जहाज़ मोड में करके ऐप खोलें: वह बिना नेटवर्क के चालू होना और टेस्ट चलाना चाहिए।
- [ ] **परिणाम (CSV)** और **संदर्भ शीट (CSV)** एक बार दबाएँ और दोनों फ़ाइलें Downloads में देखें।
- [ ] सिट-अप: Start दबाकर सुनें। "तैयार", फिर "शुरू", और अंत में "रुकिए" सुनाई देना चाहिए। आवाज़ तेज़ रखें।
- [ ] हर स्वयंसेवक (18 से कम हो तो माता-पिता या अभिभावक) ने सहमति पर हस्ताक्षर कर दिए हैं। लोकेशन का निशान उनकी अपनी पसंद है।
- [ ] संदर्भ उपकरण तैयार: स्टैडियोमीटर या दीवार पर टेप; 30 मीटर टेप; 10 मीटर टेप; स्टॉपवॉच या टाइमिंग गेट; ब्रॉड जंप लेन में टेप; वीडियो से सिट-अप गिनने के लिए दूसरा व्यक्ति; गेंद का मार्कर टेप।
- [ ] ज़मीन पर रेखाएँ बनी हैं: 30 मीटर दौड़ (शुरू और फ़िनिश), 10 मीटर शटल (शुरू और दूर की रेखा)।

**दिन में, हर प्रयास के लिए**
1. फ़ोन को स्टैंड पर स्थिर रखें; दौड़ के लिए लैंडस्केप में। दौड़ के लिए स्क्रीन पर रेखाओं पर टैप करें।
2. दोनों घोषणाओं पर निशान लगाएँ, Start दबाएँ। एथलीट "शुरू" पर (सिट-अप) या कोच के कहने पर शुरू करे।
3. **उसी समय संदर्भ माप** लें और तुरंत लिख लें। **पहले ऐप का आँकड़ा न देखें।**
4. फ़ोन का मॉडल, रोशनी (तेज़, कम, पीछे से) और कोई भी असामान्य बात लिखें।
5. ऐप में कोई त्रुटि या चेतावनी (एम्बर या लाल) दिखे तो समय और स्क्रीन पर लिखे शब्द लिख लें। स्क्रीन की फ़ोटो ठीक है; **इसके लिए किसी व्यक्ति की फ़ोटो या वीडियो कभी न लें।**

**आख़िरी स्वयंसेवक के बाद**
- [ ] **Roster summary** खोलें: **परिणाम (CSV)** और **संदर्भ शीट (CSV)** दबाएँ। दोनों फ़ाइलें लैपटॉप पर कॉपी करें।
- [ ] संदर्भ शीट भरें (`reference_value`, `reference_instrument`, `observer`, `device_model`, `lighting`)।
- [ ] `node tools/validation/agreement.mjs <results.csv> <reference.csv>` चलाएँ और आउटपुट रखें।
- [ ] क्लिप फ़ोन या लैपटॉप पर ही रहती हैं। उन्हें साझा नहीं किया जाता। 30 मीटर या शटल का फ़िनिश क्लिप पर जाँचने के लिए `tools/validation/sprint_check.mjs` चलाएँ (वह केवल संख्याएँ छापता है; नीचे देखें)।

---

# Details


For the 5-volunteer pilot (5 Dec) and the larger validation in [VALIDATION.md](../VALIDATION.md). The app writes two CSV files; you fill one in
with the reference measurements; a script on a laptop compares them. Nothing here uses or shows a video.

## Before the day
- Each volunteer (or a parent or guardian, for a minor) signs the consent on the phone. The optional location tick is the volunteer's choice.
- Decide the reference for each test from the table in VALIDATION.md (stadiometer, tape, electronic gates or a 120 fps second camera,
  two assessors counting sit-ups from the video). Write the instrument in the sheet.

## On the day
1. Run the battery as usual on the phone. Do not look at the app's number before the reference is taken.
2. At the end open **Roster summary** and press **Results (CSV)** and **Reference sheet (CSV)**. Both land in the phone's Downloads folder.
3. Open the reference sheet on a laptop. It has one row for each attempt the app recorded (same participant code, test and attempt number) and
   deliberately **does not show the app's value**. Fill in `reference_value` (and `reference_value_b` for the second sit-up assessor),
   `reference_instrument`, `observer`, `device_model`, `lighting` and any `notes`. Units are in the `unit` column: height, jumps and reach
   in cm; ball in cm; runs in seconds; sit-ups as a count.

## After the day
```
node tools/validation/agreement.mjs bfa_pilot_results_YYYY-MM-DD.csv bfa_reference_template_YYYY-MM-DD.csv
```
It prints, per test: how many attempts were compared, the bias (app minus reference), the spread, the limits of agreement (bias ± 1.96 sd),
the largest error, the share within the target tolerance (Concept Note section 2 targets, as supplied; see `tools/validation/targets.js`), and the
same share for green, amber and red results. Sit-ups: the share of attempts whose count equals the reference (target 95 percent), with any pair
where the two assessors disagreed left out and counted. It also lists every problem it found joining the files (a row with no partner, a
duplicate, a unit that differs). The command exits with a non-zero code when it found one.

## What the files contain
Participant code (P plus six digits of the phone's athlete number), age, gender, test, attempt, the app's value and unit, valid yes or no,
confidence, the reasons (`reason_codes`: the codes of why a result is amber or why an attempt was rejected, joined with `;`, for example `SHORT_CLIP;FRAME_RATE_LOW`; and `reason_labels`: the same as short English names, joined with `; `), `attempt_status` (`counted`; `retaken`: set aside by the assessor; `technical`: a technical rejection, no attempt used; `superseded`: an earlier Height or Weight reading replaced by a later one; `not_counted`: beyond the permitted number, only in results made before the limit), `attempt_at` (when it was recorded, UTC; empty for old results), `retake_reason` and `replaces_attempt`, frame rate, frame counts, the build, the protocol profile and the session date, and then, as the later columns of the results file (up to `reason_params`), the numbers behind the jump, Sit and Reach and finish checks: `toe_over_line_cm` (the camera-side toe at take-off; negative = behind the take-off line; for a foul it is the distance in the foul), `vj_heel_raise_cm` (heel raise at the standing reach, also for a rejected attempt), `sr_foot_deg`, `sr_heel_gap_cm`, `sr_fingertip_cm`, `sr_palm_tilt`, `sr_bounce_cycles`, `sr_peak_speed`, `sr_setup_confirmed` (yes or no for the assessor's set-up tick box) `far_toe_over_line_cm` (the far foot's toe over the line: amber, never a foul) and `finish_source` (30 m run and shuttle: `pose` when the finish was read from the torso with the pose model, `motion` when it fell back to the motion centre, which is amber) and `reason_params` (calibration: the params of every reason on the attempt as compact JSON keyed by reason code, and under `CAMERA_MOVEMENT` the camera movement of every attempt, accepted ones too: `camPct` for the timed tests, `shiftMaxPx` for the pose tests, with `frameW` and `frameH`, the analysis picture size the shift is measured in; only numbers, booleans and codes are ever written to this column). An empty cell means the number was not read. Compare the app with the reference on the `counted` rows only. `tools/validation/agreement.mjs` pairs every row of the two files whatever its `attempt_status`, so set-aside (`retaken`), `superseded` and `technical` readings enter its statistics as measurements; say in the validation report which you used, or delete the other rows from both files first. Also count the `technical` rows per test: it is the field measure of how often the app misses an attempt. The codes are stable and the same in English and Hindi sessions; the words on the app's screens are made from them in the language of the screen. The columns of the results file are, in order: `participant_code`, `age_years`, `gender`, `test_key`, `attempt_no`, `attempt_status`, `attempt_at`, `retake_reason`, `replaces_attempt`, `app_value`, `unit`, `valid`, `confidence`, `reason_codes`, `reason_labels`, `fps`, `fps_effective`, `camera_w`, `camera_h`, `camera_fps`, `tier`, `pose_ms`, `frames`, `usable_frames`, `clip_seconds`, `go_ms`, `legs_s`, `build`, `protocol_profile`, `session_date`, `toe_over_line_cm`, `vj_heel_raise_cm`, `sr_foot_deg`, `sr_heel_gap_cm`, `sr_fingertip_cm`, `sr_palm_tilt`, `sr_bounce_cycles`, `sr_peak_speed`, `sr_setup_confirmed`, `far_toe_over_line_cm`, `finish_source`, `reason_params`, `take_continuous`, `take_breaks`, `max_frame_gap_ms`, `file_missing_ms`. A file made by an earlier version has `reject_reason` (the text of the rejection) in place of the two reason columns; `agreement.mjs` reads either. **No name, school, ID number
or video reference.** Keep the pairing between a code and a person (if you need one) outside these files, under the consent terms.

### The last columns: was the recording one unbroken take
These four are the last columns of the file, after `reason_params` (added after the columns above, so every earlier column keeps its place).
`take_continuous` is `yes`, `no`, or empty when the take was not checked (an attempt recorded before the check existed). `take_breaks` names what broke it, joined with `;`:
`TAKE_APP_IN_BACKGROUND`, `TAKE_CAMERA_INTERRUPTED`, `TAKE_RECORDER_PAUSED`, `TAKE_CAMERA_LOST`, `TAKE_RECORDER_FAILED` (the phone itself reported these) and `TAKE_FRAMES_STOPPED`,
`TAKE_FILE_SHORTER` (the app's own limits: no frame analysed for over 1 s; the saved video shorter than the recording by more than 1 s or 3 %). `max_frame_gap_ms` is the longest gap between
analysed frames and `file_missing_ms` how much shorter the saved video is than the time recorded (empty when the file reports no length). The two limits are estimates, not measured on a phone:
take these two columns from recordings nobody interrupted to see where the limits should sit (`docs/development/TUNABLES.md`). Then nine columns of the jump and Sit and Reach checks.

## Checking the 30 m and shuttle finish on real clips (numbers only)
The finish of the 30 m run and the shuttle is read from the torso crossing the line (ruling C48), with the pose model used only near the line. To see how
this compares with the motion alone, and with a stopwatch or gates, run on a laptop that has the clip:
```
node tools/validation/sprint_check.mjs --video clip.mp4 --start 0.12 --finish 0.88 --truth 5.43
node tools/validation/sprint_check.mjs --dir clips/ --start 0.12 --finish 0.88 --truth-file truths.csv     # truths.csv: file,seconds
```
`--start` and `--finish` are the two lines as fractions of the frame width (0 is the left edge), as the coach tapped them; `--shuttle` for the shuttle; `--fps` if
the clip is not 30 fps; `--pose-every 3` (the default) reads the pose on every third frame near the line, as a mid-range phone would. For each clip it prints one line of numbers:
the start, the time the app would report, the time the motion centre alone gives, the difference, the number of pose frames and the pose time per frame, and the error of each against
the truth. It decodes the clip in a local Chrome, never shows or saves a frame, and sends nothing anywhere. **Nobody opens the clips to check the numbers.**
