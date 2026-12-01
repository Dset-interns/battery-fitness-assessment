# Where each requirement came from

The requirements matrix (`docs/REQUIREMENTS_MATRIX.md`) has one row per requirement clause. This file records, for the two sources that are
**not on the build machine**, exactly what the matrix rests on. Every row taken from here is marked **second-hand** in the matrix until
the document itself is read and the row is checked against its text.

Order of authority where sources conflict, unless the organisers answer otherwise (instruction of 1 Dec 2026):
1. Hackathon Conflict Rulings, C01 to C59 (`~/Downloads/Hackathon_Conflict_Rulings.xlsx`): **read directly**
2. Revised SAI handbook "Talent Hunt - KHOJ, October 2026" (`~/Downloads/Description of Tests- Talent Hunt-KHOJ.pdf`): **read directly**
3. Final Submission Requirements (FSR, July 2026) and Concept Note & Participant Guide v3.0 (July 2026): **NOT AVAILABLE**. Not in
   `~/Downloads`, not anywhere under the home folder (searched 1 Dec). Used second-hand, from the sources below.

Conflicts between the sources stay behind the protocol-profile switch (`ios/iphone-pwa/src/protocol/active.js`, default `KHOJ_2026`).

## Second-hand source A: the team's notes of 9 Aug 2026

`~/projects/battery-fitness-notes/HANDOFF.md` (outside this repository). It records the Concept Note and the FSR as read by the team in
August. Relevant content: the hard constraints of Concept Note section 7 (C1 to C10 below), the Concept Note section map, and the FSR section map.

**Concept Note section 7, "non-negotiable, violation disqualifies":**

| Note ID | Constraint |
|---|---|
| CN-7-C1 | No athlete video to any commercial cloud (Google Cloud, AWS, Azure, Colab, Kaggle, Drive, Dropbox are named) |
| CN-7-C2 | No cloud AI on athlete video. Cloud allowed only for non-video tasks |
| CN-7-C3 | Written parental consent before recording anyone under 18 (DPDP Act 2023); informed consent for adults |
| CN-7-C4 | Fully offline: all 10 tests, recording, measurement, report card |
| CN-7-C5 | Target device Android 10, 3 GB RAM, 30 fps rear camera. 120 fps and NPU are bonuses, never requirements |
| CN-7-C6 | UI in Hindi and English at minimum |
| CN-7-C7 | On-device AI inference |
| CN-7-C8 | The APK must not require Google Play Services. Debug builds are rejected (FSR 2.1) |
| CN-7-C9 | Disclose all pre-trained models and international or synthetic datasets |
| CN-7-C10 | Accuracy claims must be validated on India-recorded footage |

**Concept Note section map** (section: content): 2 the 10 tests and accuracy targets; 3 organisers' difficulty ratings; 5.1 to 5.10 per-test
expectations; 6.1 core app (two modes, both sequencings, offline, report card); 6.2 on-device AI (detection, measurement, confidence,
calibration reference); 6.3 video rules (one per test, metadata, 720p/30 fps, encrypted storage, signed declaration); **6.3.1 per-test
duration and size limits and enforcement**; 6.4 platform integration and APIs; 6.5 modus operandi, registration, sequencing choice,
resumable sessions; **7.1 data protection (C1 to C3)**; 7.2 dataset rules and disclosure; 7.3 technical constraints (device floor,
offline, Hindi and English, iOS); 8.2 phone diversity, confidence must signal reduced accuracy; 8.3 untrained operators, harsh light,
clothing occlusion; 8.4 rural connectivity; **8.5 what is NOT expected** (for example ML-based anti-cheat, because the data does not
exist); 9.1 seven mandatory deliverables; 9.2 eight bonus deliverables; 10 production targets (explicitly not pass or fail); 11 how to
validate accuracy claims (two device tiers: a budget 30 fps phone and a mid-range higher-fps phone); 12 production vision, percentiles
illustrative.

**FSR section map:** 22 mandatory artifacts (section 12 folder structure, section 13 checklist); 2.1 signed release APK, no Play Services;
2.4 two test accounts if login is required; 2.5 iOS ("not mandatory" in 2.5, "Yes" in the section 13 checklist, mandatory in Concept Note 7.3
and ruling C01: treated as mandatory); 3.1 repository with git history; 3.4 and 5 model cards; 3.6 no debug logging or dead code;
4.1 and 4.2 HLD and LLD contents (error cases listed in 4.2.8, synced results never overwritten 4.2.5); 6 validation ("honesty matters most",
6.2 per-device results, 6.7 which benchmarks cannot be met); 7 demo video (7.1 to 7.4; 7.2 shows reconnection and sync); 8.3 final session
(20 min: 8 min presentation, 7 min live demo on a real device, 5 min questions); 9 compliance declaration; 9.2 anonymised consent forms.

## Second-hand source B: requirements stated in the project instructions (30 Nov and 1 Dec 2026)

**Concept Note section 2, 5.x and 6.3.1 values, as supplied (also encoded and tested in `ios/iphone-pwa/src/protocol/`):**
- Sit-ups: 30 s under 12, 45 s for 12+ (sections 2 and 5.9). Endurance: 800 m under 12, 1.6 km for 12+ (2, 5.10).
- Medicine ball: 1 kg for girls and for boys under 12, 2 kg for boys above 12, best of 2 attempts (2, 5.6). 30 m: best of 2 (2, 5.7).
- Sit and Reach, Vertical Jump, Broad Jump: "best of multiple attempts", no number given.
- 6.3.1 duration limits in seconds: Height 10-30, Sit and Reach 10-30, Vertical Jump 15-30, Broad Jump 15-30, Ball 15-30, 30 m 10-45,
  Shuttle 15-60, Sit-ups 30-60, Endurance 120-900. Weight photo 100 KB-1 MB.
- 6.3.1 size limits per video in MB (50 percent tolerance): Height 2-15, Sit and Reach 2-15, Vertical Jump 3-15, Broad Jump 3-15,
  Ball 3-15, 30 m 2-25, Shuttle 3-30, Sit-ups 5-30, Endurance 20-200.
- Section 2 accuracy targets: Height +-1 cm, Sit and Reach +-2 cm, Vertical Jump +-2 cm, Broad Jump +-2 cm, Ball +-5 cm, 30 m +-1 s,
  Shuttle +-5 s, Sit-ups at least 95 percent, Endurance +-10 s. Production goals; the hackathon is judged on approach and honest evidence.
- 6.3.1 enforcement: reject below the minimum at capture, warn then auto-stop at the maximum, enforce duration strictly, 50 percent size
  tolerance. **Overridden by rulings C27 and C37**: below the minimum is analysed with a warning and capped at amber; size never rejects;
  oversized clips are compressed; the endurance hard stop is 17 minutes (C38), not the 15 minutes of 6.3.1.
- Section 6.3: one video per test per athlete, retakes allowed; only 10 battery-test videos uploaded per athlete (C42 says 9 videos and 1 photo).
- Section 8.2: confidence includes the frame rate and the device tier. Section 11: accuracy reported per device tier.

**Checklist (instruction of 30 Nov). Platform:** signed RELEASE APK (debug not accepted), Android 10+, 3 GB RAM, rear camera 30 fps, no Play
Services, file name `DSeT_BatteryTest_vX.Y.apk`, About screen with version, build date and team name ("DSeT Consulting (AthleteIQ)"); iOS build
mandatory (TestFlight or IPA with instructions); Hindi and English UI; launch under 3 s and test screen under 1 s; individual mode and coach
mode with both sequences (athlete-wise and test-wise), identical correctly indexed results in either order, partly completed batteries
resumable, the current attempt recorded before the app advances; each test has protocol instructions, capture guidance and an AI result
without the coach typing a number; fully offline for all 10 tests with automatic sync when connected; the evaluator runs 3 tests in
aeroplane mode: no crash, no data loss.
**AI measurement:** on-device only, showing what is detected, how it becomes cm, s or count, and a confidence indicator; AI on 3 to 4 tests
minimum (all applicable is a bonus); Height with confidence, re-measure and BMI from age and gender (universal scale, C44); Weight typed with
optional OCR of the scale display and one photo; Vertical Jump take-off and landing, best of attempts; Shuttle turns, total and per-leg splits;
Endurance with no device on the athlete (C19), auto start and finish, 17-minute hard stop (C38); sprint timing from first movement to torso at
the line (C48); no manual fallback for sit-ups or shuttle (C39); calibration marker of known size (bonus); adapt to device tier and lower
confidence on 30 fps phones.
**Video integrity:** one video per test per athlete with retakes (C23), 9 videos and 1 photo per athlete (C42); automatic metadata (test name,
athlete ID, timestamp, GPS); 720p, 30 fps, MP4 (H.264), reject below; per-test duration and size limits; block clips that are too short with a
message, warn near the maximum, auto-stop at it (C27), compress oversized clips; detect edited or non-continuous video (screen-recording
detection is a bonus); a digitally signed athlete and coach authenticity declaration on each video (C43); encrypted local storage
(SQLCipher or equivalent), at least 500 athlete sessions, no data loss on crash (WAL or journaling), option to delete local videos after
sync, background upload.
**Data protection:** consent gate (informed for adults, written parent or guardian for under 18, DPDP Act 2023), withdrawal deletes
everything; no video to any commercial cloud, and the app must show that no video leaves the device during the demo.
**Sync and backend (C04, C41):** resumable chunked upload with byte-range support, a retry queue that drains on reconnection, conflict
resolution when the same athlete is assessed on two devices; de-identification gateway, identified and de-identified zones, scoped keys, RBAC;
stateless API, plan for 10,000+ concurrent sessions, API response under 500 ms, offline queue syncs within 30 s of reconnection, load test
on PostgreSQL; OpenAPI spec, database schema and migrations, Dockerfile with deployment steps; integration design for APAAR, Aadhaar e-KYC,
NSRS and the Khelo India Portal (design level).
**Report card:** on device, within 10 s, offline PDF, Hindi and English, raw scores for all 10 tests, percentiles only if labelled
"illustrative", correct KHOJ names and units (4x10 m shuttle, 800 m, weight to the nearest kg), no "never stored" wording that contradicts the
audit-retention text.
**Submission package (`DSeT_Submission.zip`):** README; app (release APK, install README with permissions, two test accounts); source (full
repo with git history, BUILD.md that reproduces the APK per C57, DEPENDENCIES.md listing every library and model with version and licence);
models (each with a model card); docs (HLD 8-15 pages; LLD 10-20 pages with ER diagram, API, per-test model integration, video pipeline, sync
queue, report generation, state machines for the battery, each test, sit-up counting and shuttle turns, and error handling for crash,
storage full, permission denied, athlete leaving frame, dark or bright video, multiple people and rotation; Model_Cards; Validation_Report;
User_Guide in Hindi and English with a diagram per test; Known_Issues.md with KI-001 style entries; API_Spec.yaml; DB_Schema.sql); demo (one
continuous 8-12 min narrated screen recording on a real Android phone, 1080p, MP4 under 500 MB: launch, registration, at least 4 tests end to
end, the report card and PDF export, aeroplane mode with at least 2 tests offline plus the report card, then reconnection and sync);
presentation (12-20 slides, final session 20 min: 8 presentation, 7 live demo, 5 questions; order: team, problem, solution, AI approach per
test, architecture, live demo plan, accuracy results, limitations, production readiness, Q&A); compliance (data protection declaration signed
by all team members, anonymised consent forms, data inventory); backend.
**Validation report:** ground truth per test (tape or stadiometer for height, tape for jumps, calibrated stopwatch for timing, expert count
for sit-ups), Indian subjects, at least 50 (C16, C53); device matrix with chipset, RAM, fps and Android version, results per device;
conditions (outdoor sun, outdoor overcast, indoor lit, indoor dim); per test mean error, SD, min, max and n; at least 3 failure cases with
causes; dataset disclosure; an honest assessment of which targets are met and which are not.

**Answers recorded on 30 Nov:** KHOJ_2026 is the default profile (CONCEPT_NOTE_V3 behind the switch); per-attempt video kept on the device,
upload set of 9 videos plus 1 photo; GPS as a sidecar record bound to the video by hash and covered by the declaration signature, "no fix"
with the reason if unavailable, location named in the consent text with purpose and retention; the declaration is signed over SHA-256 of the
video plus metadata with an ECDSA P-256 key in the Android Keystore and verified by the server; APK named `DSeT_BatteryTest_vX.Y.apk`; the
legacy app, old Swift package and lab are removed from the submission branch after tagging `archive/pre-final-cleanup`; nothing may load from a
CDN at runtime (OCR bundled locally or removed; MediaPipe files bundled in `/models`, fail closed) with a model card per model; sit-up knee
angle over 90 degrees is flagged amber with the measured angle, never cancels a rep, checked at the start and during the set on the smoothed
angle; sit-ups have a visible Start button with an audible "ready, go" countdown, count only reps after "go", stop automatically at the window
with an audible cue, and a rep in progress at "stop" does not count; shuttle per-leg splits for all four legs (Concept Note 5.8); sprint finish
at the torso (C48, KHOJ); field validation covers every AI test on both device tiers, results per device (Concept Note 11, FSR 6.2); a pilot
of 5 consented volunteers on 5 Dec before the 9 Dec measurement freeze; two test accounts (FSR 2.4); a release check that strips debug logging
and dead code (FSR 3.6); sync working by the 16 Dec freeze so the demo can show reconnection (FSR 7.2); server hardening (per-device keys, TLS,
ID numbers encrypted at rest, withdrawal wired to an in-app button, a PostgreSQL load test with p95, a tested Dockerfile).

## Second-hand source C: the standing instruction of 1 Dec 2026

Build order A (submission gates), B (measurement to the rulebook before the 9 Dec freeze), C (integrity and data), D (backend), E (iPhone, last);
engineering standards (pure measurement functions, JSDoc types checked with `tsc --checkJs` strict, typed Kotlin and Python with mypy, no
swallowed errors, input validation at every boundary, every threshold a named constant citing its source, no hard-coded user strings, a release
check script, least-privilege permissions, a threat model in the LLD, performance budgets, module headers); testing (unit tests with known
answers, property-based tests with fast-check, synthetic frame tests, Playwright end-to-end with a fake camera including offline and a forced
reload, an adb smoke script, backend pytest at 90 percent line coverage, coverage gate of 90 percent lines and 85 percent branches on
src/measure, src/protocol, src/integrity and src/sync, one command `npm run verify`, a regression test first for every bug); the footage rule;
working rules.
