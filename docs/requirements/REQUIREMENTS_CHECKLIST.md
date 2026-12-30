# Requirements checklist: NeGD–SAI Battery Fitness Assessment

What the programme asks for, test by test and ruling by ruling, so each item can be ticked off against the build.
This lists **requirements only**. It does not say whether anything is built; tick a box once the build has been
checked against the wording shown.

**Sources** (nothing here comes from memory or from the build)

| Tag | Document | Status |
|---|---|---|
| **H** | Technical Handbook, Talent Hunt – KHOJ, October 2026 (`Description of Tests- Talent Hunt-KHOJ.pdf`, 13 pages). **The revised handbook: it governs.** | read in full |
| **H-old** | Technical Handbook, battery tests (`Technical Handbook - Battery Tests ).pdf`, 8 pages). Superseded; used only to see what changed. | read in full |
| **C** | Hackathon conflict rulings C01 to C59 (`Hackathon_Conflict_Rulings.xlsx`) | read in full |
| **U** | Your own instructions about the app flow and report, given earlier in this project | from the conversation |
| **E** | The MeitY emails | **only my earlier summary; paste the text again** |
| **X** | Documents the rulings refer to but that are not on this Mac (Concept Note, 22-item checklist, handover document, the attached durations document) | **not available** |

How to read an item: `- [ ] ID  requirement` is the wording from the source. `Check:` is how to verify it, which is my
suggestion and not part of the requirement. Items marked **DECISION** are unclear or conflicting in the sources: they are
listed again at the end ("Decisions") and must be settled by you or by SAI, not assumed.

**Status, as of 13 Nov (checked against the code and the synthetic tests, not against real athletes):** a ticked box means built
as worded. An unticked handbook item has a `Status:` line saying what differs: PARTLY, NOT AS WORDED, NOT BUILT, NOT CHECKED
or OPEN. Nothing here has been validated on real people, so a tick is not an accuracy claim.

---

## 1. All tests (H, page 2)

- [x] **H-0.1** A set of 10 physical fitness tests is performed on all athletes across all disciplines.
  Check: all ten can be run for every athlete, in a session, in every mode.
- [x] **H-0.2** Tests and units, in this order (C45: "Order as per the latest shared document"):

  | # | Test | Unit |
  |---|---|---|
  | 1 | Height | In cms |
  | 2 | Weight | In kgs |
  | 3 | Sit and Reach Test | In cms |
  | 4 | Standing Vertical Jump | In cms |
  | 5 | Standing Broad Jump | In cms |
  | 6 | Backward Overhead Medicine Ball Throw (Male: 2 kg / Female: 1 kg) | In meters and cms |
  | 7 | 30 m Run | In seconds |
  | 8 | 4x10 m Shuttle Run | In seconds |
  | 9 | Sit-ups for 45 seconds | Number of counts |
  | 10 | 800 m Endurance Run | In minutes and seconds |

  Check: names, order and units on the session list, the capture screen, the report and the PDF.

## 2. Test 1: Height (H, page 3; C49)

- [x] **H1.1** Objective: measure the perpendicular distance from the feet to the vertex.
- [x] **H1.2** Equipment: stadiometer, or steel ruler or tape measure placed against a wall. (C49: "Stadiometer is preferable, but can be done using any measuring instrument".)
- [x] **H1.3** Athlete is bare-footed, stands straight, touching the wall with heels, buttocks and upper back; feet together; arms by the sides, palms facing the thighs; shoulders comfortable.
  Check: the on-screen instruction says this, and the analyser rejects a clearly wrong posture.
- [x] **H1.4** Athlete is told to stretch up without raising the heels and hold a full breath.
- [x] **H1.5** Score recorded in centimetres.
- [x] **H1.6** (C03, C39) Height may be entered manually; it is one of only two tests where manual entry is allowed.

## 3. Test 2: Weight (H, page 3; C03, C39, C42)

- [x] **H2.1** Equipment: a standardised electronic weighing machine.
- [x] **H2.2** Athlete in minimal clothing stands barefoot at the centre of the platform, still, arms by the sides.
- [x] **H2.3** Score is read from the display panel and **rounded to the nearest kilogram** (H-old said 1/10 kg).
  Check: 31.6 is stored and shown as 32 kg.
- [x] **H2.4** (C39) Manual entry allowed (with height, the only two).
- [ ] **H2.5** (C42) "9 videos 1 photo acceptable": one photo per athlete is expected. The sources do not say what the photo is. **DECISION 4**
  Status: OPEN (decision 4). The photo of the scale display is optional (changed 18 Nov): a weight saves with or without it.

## 4. Test 3: Sit and Reach (H, pages 4 to 5; C31)

- [x] **H3.1** Objective: measure flexibility of the hamstring muscles and lower back.
- [x] **H3.2** Equipment: measuring tape in cm, adhesive tape to fix it to the floor (or a durable floor-safe marking).
- [x] **H3.3** Flat, non-slip floor or mat. Tape placed in a straight line midway between the legs.
- [ ] **H3.4** Scale runs **0 cm to 53 cm**; the **23 cm mark is exactly on the heel line**; 0 cm is 23 cm behind the heels (toward the body); numbers increase toward the feet. (C31: zero point "As per the Shared Technical Handbook".)
  Status: PARTLY. The score is 23 cm + the reach measured from the heel, which equals the tape reading when the tape is set right. The tape itself is not read; the scale is green only when the coach taps the tape, otherwise it is estimated from the athlete's height (amber).
- [ ] **H3.5** Athlete sits with both legs fully extended in a **V position**, **heels about 30 cm (12 inches) apart**.
  Status: NOT CHECKED. The instruction says V position and heels 30 cm apart, but a side view cannot check either.
- [ ] **H3.6** Both knees fully extended and pressed flat; feet fixed with **toes pointing upward**.
  Status: PARTLY. Knees flat and straight (165 degrees) are checked; toes pointing up is not.
- [x] **H3.7** The **tester or an assistant may help** keep the knees straight (so a second person can be in the picture).
- [ ] **H3.8** One hand over the other, or both hands side by side, **palms down, fingertips aligned**.
  Status: PARTLY. Hands within 5 cm of each other are checked; palms down and fingertips aligned are not.
- [x] **H3.9** Bends slowly from the hips and reaches along the scale as far as possible; **no bouncing, jerky or sudden forward movements**.
- [x] **H3.10** **Holds the maximum reaching position for 2 seconds.** (H-old: "one-two seconds".)
- [x] **H3.11** **Three attempts, without leaving the starting position.**
- [ ] **H3.12** Score = the farthest point reached by the fingertips on the scale, in cm. 23 cm = fingertips at the heel line; above 23 = beyond; below 23 = short.
  Status: PARTLY. Fingertip reach is computed from video, not read off a tape (see H3.4).
- [x] **H3.13** Final score = the **highest of the three attempts**. "No addition or subtraction of 23 cm is required, provided the scale has been set up correctly."
  Check: with the tape set up as in H3.4, the stored value is the tape reading.

## 5. Test 4: Standing Vertical Jump (H, pages 5 to 6; C21)

- [x] **H4.1** Equipment: a vertical wall prominently marked in cm up to 3.50 m (measuring tape, bench, chair, chalk powder, duster).
- [x] **H4.2** Athlete stands side-on to the wall, dominant arm raised and fully stretched above the head.
- [ ] **H4.3** Touches the scale with the **tip of the middle finger, without raising the heels**; that point is the **standing reach**.
  Status: PARTLY. Heels down is checked. The pose model has an index fingertip, not a middle fingertip; the same point is used for both readings, so the offset cancels in the difference.
- [x] **H4.4** Athlete (fingers chalked) stands side-on and jumps for maximum height with forceful knee extension and arm swing, touching the highest possible reach.
- [x] **H4.5** Jumps **from the spot, without shuffling the feet or approach steps**.
- [x] **H4.6** The figure shows the three phases: ready position, **counter movement** (knees bent, hips down), vertical jump.
- [x] **H4.7** Reading taken with the eyes level with the chalk mark.
- [x] **H4.8** **Three attempts**; the best jump is the score.
- [x] **H4.9** (C21) Score = **jump reach minus standing reach**, in cm.

## 6. Test 5: Standing Broad Jump (H, page 7)

- [x] **H5.1** Equipment: sand pit, measuring tape, marker.
- [x] **H5.2** Athlete stands behind a line, feet slightly apart; **two-foot take-off and two-foot landing**, with arm swing and knee bend.
- [x] **H5.3** Jumps as far as possible, landing on both feet **without falling backward**.
- [x] **H5.4** **Three attempts**, one after the other; **all three are measured and recorded**.
- [x] **H5.5** Measured from the **take-off line to the nearest point of contact on landing (back of the heels)**.
- [x] **H5.6** Score = the greatest distance of the three, in cm.

## 7. Test 6: Backward Overhead Medicine Ball Throw (H, page 8)

- [x] **H6.1** Equipment: steel measuring tape, nails, marking powder, medicine ball 1 kg / 2 kg, open throwing arena.
- [ ] **H6.2** Athlete stands with the **back to the throw direction, heels at the starting line**; ball in both hands, arms extended; ball up to chest height, swung down between the legs, then back over and **released above the head while leaning backward** (extension of legs, hips and body, backward arch).
  Status: PARTLY. The instruction is complete; only the ball is tracked, not the throwing motion.
- [x] **H6.3** The athlete **may fall backward over the line after release**.
- [x] **H6.4** Ball weight: **male 2 kg, female 1 kg** (H-old: 1 kg for girls and under-12 boys, 2 kg for boys above 12).
  Check: the ball weight shown follows gender only, never age.
- [x] **H6.5** Attempts: "Each athlete will be given **three** attempts… A **third** attempt will be granted in cases of valid reasons such as faults or interruptions." The two sentences conflict. **DECISION 1**
- [ ] **H6.6** Score = the best distance of the ball **from the point of release to the nearest breaking point on the ground**, in **meters and centimetres**. **DECISION 8** (point of release versus the starting line)
  Status: NOT AS WORDED (decision 8). Distance is measured from the throw line the coach taps, not from the point of release.

## 8. Test 7: 30 m Run (H, page 9; C20, C48)

- [x] **H7.1** A 30 m marked track on a flat, clear surface of at least 60 m; stopwatch and cone markers.
- [x] **H7.2** Athlete behind the starting line; starter says "ready" and "go"; **only one participant runs at a time**.
- [x] **H7.3** **Two trials**.
- [x] **H7.4** (C48) Timing **starts when body movement starts** and **ends when the torso reaches the vertical line of the finish line**.
- [x] **H7.5** Best of the two, in **seconds to two decimal places** (H-old: nearest 0.1 s).
- [x] **H7.6** (C20) Information only: manual versus electronic timing differs by ±0.24 s up to 200 m, ±0.14 s over 300 m, negligible beyond 400 m.

## 9. Test 8: 4x10 m Shuttle Run (H, page 10; C22)

- [x] **H8.1** Stopwatch, lime powder, a 10 m course; non-slippery surface; 10 m marked by two parallel lines of 5 m each.
- [ ] **H8.2** "**Two athletes stand together** behind the starting line." On "GO" they run to the nearest line, touch it with **one hand**, turn and return; touch the starting line with a hand, turn; repeat for a total of 3 times; on the 4th time run **over the starting line**, covering 40 m. **DECISION 9** (two athletes together)
  Status: NOT AS WORDED (decision 9). One athlete runs at a time. Touching the line cannot be seen, so the result is always amber.
- [x] **H8.3** Each athlete's time recorded in **seconds to two decimals**.
- [x] **H8.4** (C22) **One attempt only.** (H-old: two chances.)

## 10. Test 9: Sit-ups (H, page 11; C32, C39)

- [x] **H9.1** Clean floor, mat or dry turf; stopwatch.
- [ ] **H9.2** Lies on the back, knees bent, feet on the floor, **heels not more than 30 cm (12 inches) from the buttocks**; **knee angle less than 90°**.
  Status: PARTLY. The knee limit is 100 degrees (90 plus 10 for pose noise), not under 90. Heels within 30 cm of the buttocks is not checked.
- [x] **H9.3** Hands on the back of the neck, **fingers clasped**; elbows squarely on the surface.
- [ ] **H9.4** **Feet are held by a partner** (a second person is in the picture by design).
  Status: PARTLY. A partner is accepted, and the athlete is chosen as the person whose legs lie along the floor (tested on synthetic landmarks only, not on real footage).
- [x] **H9.5** Curl up, bringing head and elbows forward, **touching elbows to knees** = one sit-up; return with **elbows on the surface** before the next.
- [ ] **H9.6** "Ready-go" starts on "go", stops on "stop".
  Status: NOT AS WORDED. The 45 s count window starts at the first valid sit-up frame, not at the spoken 'go'.
- [x] **H9.7** Duration: **45 seconds for everyone** (H-old: 30 s under 12, 45 s over 12; the "no resting" rule was also dropped).
- [x] **H9.8** **One trial** unless the tester believes the athlete did not have a fair opportunity.
- [x] **H9.9** Not counted if the athlete does not: **(a)** keep the fingers clasped behind the neck; **(b)** bring both elbows forward without pushing off the floor with the elbow; **(c)** return with elbows flat on the surface before the next sit-up. A foul nullifies that sit-up.
- [x] **H9.10** Score = the number of correctly executed sit-ups in 45 seconds.
- [x] **H9.11** (C32) "Sit up counting accuracy will be defined by proper posture and angle detection."
- [x] **H9.12** (C39) **No manual-entry fallback for sit-ups.**

## 11. Test 10: 800 m Endurance Run (H, page 12; C19, C38)

- [x] **H10.1** Stopwatch, even surface, 200/400 m athletics track, tape/cones; or an even course of exactly 800 m (e.g. measured with a wheel).
- [ ] **H10.2** Athletes line up in a standing start at the 200/400 m starting line; start on "ready" and the clap or sound of the starting signal.
  Status: PARTLY. Timing starts at the athlete's first movement, not at the starting signal. One athlete at a time; the figure shows a group.
- [x] **H10.3** Distance is **800 m for everyone** (H-old: 800 m under 12, 1.6 km over 12).
- [x] **H10.4** **One attempt only.**
- [x] **H10.5** Recorded in **minutes and seconds**. The figure shows several athletes running together.
- [x] **H10.6** (C19) The run is "timed and distance-tracked **without any device on the athlete**".
- [x] **H10.7** (C38) **Record the start and the finish line; hard stop at 17 minutes; the video is cut off after that.**

## 12. Parental height (H, page 13)

- [x] **H-P.1** In addition to the ten tests, record the biological **mother's and father's height in cm**, where available.
- [x] **H-P.2** Collected **in accordance with the programme's approved consent and data-protection procedures**.
- [x] **H-P.3** Record the two **separately** and indicate whether each was **measured or self-reported**.
- [x] **H-P.4** May be an input to an approved method for expected adult / peak height. "Indicative only"; **not** a direct measurement of current height and **not** a stand-alone criterion for talent selection. Any calculation follows technical guidance approved by the programme (not given to us).

---

## 13. Rulings (C): scope and submission

- [ ] **C01** iOS build is mandatory.
- [ ] **C02** All artefacts in the **handover document** are essential (backend, API spec, DB schema). **X: handover document not available.**
- [ ] **C03** AI must measure all the tests (height and weight can be optional); where posture detection and counts are measured, it should be done properly.
- [ ] **C04** Production architecture is mandatory: sync, de-identification gateway, 10,000+ users.
- [ ] **C05 / C33** Round 1 evaluation by the Expert Committee on **Friday 13 November 2026, 2:00 to 5:00 PM IST**, held **virtually**; each team presents and demonstrates; slots and the meeting link are shared separately.
- [ ] **C06** Demo video may be uploaded; **get the consent form of every person in the demo; the consent forms are uploaded to the drive too.**
- [ ] **C07 / C47** A **22-item checklist** must be submitted; everything is mandatory. **X: the checklist is not available.**
- [ ] **C09** Submit on the drive and share the link with them.
- [ ] **C15** All documents are required; the technical document is **not replaced by HLD/LLD**.
- [ ] **C17** Archive: the candidate may upload a TAR.GZ or upload directly to the drive.
- [ ] **C24** "The technical handbook is only given for reference as to how each test will be performed. **Concept note prevails.**" **DECISION 2**
- [ ] **C40** A completeness check will be run; **all folders must be created as mentioned**, easy to read.
- [ ] **C41** **OpenAPI/Swagger is mandatory.**
- [ ] **C55** Resubmission: the latest version in the same drive link counts.
- [ ] **C56** "Models": the ruling has no text. **DECISION 10**
- [ ] **C57** An evaluator must be able to **reproduce a signed APK**.
- [ ] **C58** `.md` file names/formats are acceptable.
- [ ] **C59** Demo **narration**: yes.
- Information only, nothing to build: **C08** (scoring is internal), **C12** ("Ask not clear"), **C25** (IP and licences clarified earlier), **C34** (only shortlisted organisations take part), **C46** (queries to executive6.msh@govcontractor.nic.in), **C54** (prizes later).

## 14. Rulings (C): app behaviour

- [ ] **C10** Data can be synced along with the consent form.
- [ ] **C11** Offline demonstration: **major tests including posture detection and timings are mandatory** offline; height and weight can be excluded.
- [ ] **C13** No Google Play Services; only the build is shared.
- [ ] **C18** No live login is required.
- [ ] **C23** It is up to the assessor whether to **retake an attempt**; **a separate video for each attempt**.
- [ ] **C26** Coach/assessor **batch mode with both sequencing options** is mandatory.
- [ ] **C28 / C52** Both modes, and in athlete-wise mode **all tests are mandatory**.
- [ ] **C27** Over-length videos are **auto-stopped**; oversized videos are **compressed to permissible limits**; below-minimum-duration videos **are evaluated**. **DECISION 5**
- [ ] **C29** Video processing is done **on the phone**; afterwards the information can be pushed to the production server.
- [ ] **C36** Videos are required **for audit** up to a period defined by the SLA. **DECISION 4**
- [ ] **C37** Size limits are **not a rejection criterion**; they exist for minimum server load.
- [ ] **C42** **9 videos and 1 photo** per athlete are acceptable. **There is no override option.** **DECISION 4**
- [ ] **C43** The **athlete-and-coach authenticity declaration** is an in-app feature **attached to each video**: yes.
- [ ] **C44** BMI uses the universal scale; the final report shows the **BMI scale along with the score**.
- [ ] **C14** Retention ("30-day duty"): as per the SLA defined by SAI. **X: SLA not available.**
- [ ] **C35** Data-protection deliverable: **all signatures are mandatory** (eSign / digital allowed).

## 15. Rulings (C): test protocol and validation

- [ ] **C16** Reported figures must be based on **Indian footage**.
- [ ] **C30** An athlete aged 12 follows the "**12+ rules**"; age is calculated **at registration**. **DECISION 3** (the revised handbook has no age rules)
- [ ] **C32** Each test's accuracy is checked **against offline data**.
- [ ] **C50** Units and precision as in the handbook: yes.
- [ ] **C51** Minimum durations: "Attached document to be referred." **X: not available.**
- [ ] **C53** Validation with **at least 50 test subjects**.
- Rulings repeated in the test sections above: C19, C20, C21, C22, C31, C38, C39, C45, C48, C49.

---

## 16. App flow and report (U: your instructions earlier in this project)

- [ ] **U-1** Opening with the **SAI logo splash**, then an opening page with **Start assessment, Login, and Register (if new)**.
- [ ] **U-2** **Two modes** (coach and individual); choosing one leads to the start of the assessment.
- [ ] **U-3** All ten tests, with **View report** below them; the report has a **download** option.
- [ ] **U-4** A **report of all the tests covered**, in the A4 layout "4b" you chose, professional and insightful.
- [ ] **U-5** Works on a phone, **Android and iOS**; smooth and clean to use.
- [x] **U-6** **No tripod needed: a person (the coach) can hold the phone and record**, because the app is for places with no equipment.
  Status: BUILT for the timed tests, the ball throw, and the vertical and broad jumps; the camera's own movement is measured against a reference frame and removed. Synthetic tests with the camera drifting by up to 24 px (3.8% of the frame): 30 m error 0.13 s on a stand, 0.15 to 0.56 s hand-held; ball 9 cm short either way; jump heights within 1 px. A hand-held timing or ball result is rated amber and says so. Not yet tried hand-held on real athletes; a plain wall with no texture gives no estimate. Sit-ups and Sit & Reach measure within a single frame, so a moving phone does not change them. Height with a tapped wall mark still rejects a phone moved by more than 6 degrees (12 degrees turned); it has not been tried hand-held.

## 17. From the MeitY emails (E): my earlier summary only, to be confirmed

- [ ] **E-1** Follow the **revised handbook** (you also confirmed this).
- [ ] **E-2** "No common rule" across all tests (meaning not stated in my summary).
- [ ] **E-3** "Re-record models" (meaning not stated in my summary).
- [ ] **E-4** Round 1 live showcase on 13 November, 2:00 to 5:00 PM.

## 18. Referred to in the code but the source is not available (X)

From comments in the repository, citing the Concept Note. **The Concept Note is not on this Mac**, so these cannot be confirmed.

- [ ] **X-1** Concept Note §6.3.1: capture duration limits per test, and 720p / 30 fps and file-size checks.
- [ ] **X-2** Concept Note §7.1 / constraint C1: **no athlete video may reach any commercial cloud service**; footage must never be committed to a remote git host (disqualification).
- [ ] **X-3** Concept Note §10: usability and access.

---

## 19. Platform, security, cheating and accuracy (U: your message of 13 Nov; the wording is yours, the checks are my suggestions)

- [ ] **N-1** It must **work offline**.
  Check: aeroplane mode, every one of the ten tests, the report, the PDF and the consent all work. (Also C11.)
- [ ] **N-2** It must work on **any Android or iOS** phone.
  Check: list the phones it was actually run on, at least one Android and one iPhone, with OS versions.
- [ ] **N-3** It must work on a phone with **4 GB of RAM**.
  Check: on the slowest phone available, run the longest test (endurance, 17 minutes) and a pose test; record peak memory, the frames per second the pose tests reach, and whether the app stays alive.
- [ ] **N-4** **Data security and privacy.**
  Check: nothing is stored or sent before consent; what is sent matches the consent; no third-party analytics; athlete data and the sync key are protected on the phone; sync is over HTTPS with a key; withdrawal works; no athlete video reaches a commercial cloud (X-2).
- [ ] **N-5** **Anyone trying to cheat, in any manner, must not be allowed or counted, or the error must be flagged.**
  Check, per test: try each way of cheating and confirm the attempt is rejected or flagged, never counted. Cover at least: wrong posture, early or fake movement, a second person doing the test, a prerecorded or edited video, typing a number in a test that must be measured, editing stored results, and moving the phone during a recording.
- [ ] **N-6** **Sit & Reach measuring has changed** (tape on the floor, 23 cm at the heel line, score is the tape reading: see H3.4 and H3.13), and **every test's measurement must be checked for accuracy**, Vertical Jump included.
  Check: for each test, compare the app with a reference measurement on real people (C32; at least 50 subjects, C53; Indian footage, C16).

---

## Decisions (DECISION items above)

**Your instruction: follow the revised handbook details.** That settles the items below. Items marked *confirm* rest on how
I read the handbook and need your yes before building. Items marked **open** are not answered by the handbook.

| # | Question | Outcome | Needs |
|---|---|---|---|
| 1 | Ball attempts (H6.5) | Three attempts per athlete, as the first sentence says. The second sentence ("a third attempt will be granted for valid reasons") adds nothing beyond three. | *confirm* |
| 2 | Which document wins (C24) | The revised handbook governs over the Concept Note. | settled |
| 3 | Age rules (C30) | None. The revised handbook has no age rules: sit-ups 45 s for all, 800 m for all, ball weight by gender. Age is recorded at registration (C30) but no rule uses it. | settled |
| 4 | Video and photo upload (C29, C36, C42) | The handbook is silent. | **open** |
| 5 | Oversized video (C27) | The handbook is silent. | **open** |
| 6 | Sit & Reach hold (H3.10) | Exactly **2 seconds**: a hold counts only if it lasts at least 2.0 s. | settled |
| 7 | Sit & Reach assistant (H3.7) | An assistant or tester may help keep the knees straight, so a second person in the picture must be accepted. | settled |
| 8 | Ball distance (H6.6) | Measured **from the point of release** to the nearest breaking point on the ground, as the handbook says, not from the throw line. | *confirm* how to define the point of release |
| 9 | Shuttle (H8.2, H8.3) | Two athletes run together, and each athlete's own time is recorded. | *confirm* scope: this is a large change |
| 10 | C56 "Models" | The ruling is blank. | **open** |
