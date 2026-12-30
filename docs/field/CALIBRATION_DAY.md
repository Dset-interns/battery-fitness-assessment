# Calibration day, Sat 12 Dec 2026 (one page)

**Who and what:** team adults only (signed consent on the phone first, ID in the name field: T01, T02, ...), at least 6 people, mixed height and clothing (at least 2 in loose trousers, both sexes if possible). All tests, **phones on stands, never hand-held**, aeroplane mode, **install the build `calibration-2026-12-11`** (SHA-256 `c9730aa7357c0cba9d8d3ebb0c547c05e78f97b6b9acd1f6be97133c0cf02808`; export both CSVs from a phone before installing over another build; prove each phone with the `adb pull` hash check in `docs/field/FIELD_BUILDS.md`). It is the 10 Dec build plus one more results column, `reason_params`. Camera distances: use the starting values of `docs/field/FIELD_DAY_RUNBOOK.md` section 5 and **write the distance, height and angle you end up using** for every test: they are what we confirm today. Aim: many **correct** attempts (to see false rejections) and some **deliberate faults** (to see that rules still fire). Never film anyone with anything but the app.

**Write on the reference sheet, in `notes`, for every attempt:** `fault=none` for an attempt meant to be correct, `fault=<kind>` for a deliberate fault (kinds below), and `bump` if you tapped the stand, `handheld` if the phone was held. The table of rejections per reason code is made from these tags. Take the reference reading as in the runbook (before looking at the app).

| Test | Attempts per person (app limit) | Plan per person | Deliberate faults (rotate over people) |
|---|---|---|---|
| Height | 2 readings (no limit) | 2 correct; one person without the wall mark (expect amber) | `fault=nomark`, `fault=cap` |
| Weight | 1 | type the display value | none |
| Sit and Reach | 3 | 2 correct slow reaches, legs straight, knees flat; 1 fault | `fault=knees` (knees visibly bent), `bounce`, `thumbsup`, `onehand`, `lunge`; also one person with naturally long, straight legs (a knee read once at about 150 degrees must not reject) |
| Vertical jump | 3 | 2 correct from the spot, heels flat 1 s hold; 1 fault | `fault=tiptoe`, `shuffle` (a step before the jump), `nohold` (under 1 s), `toward` (moves toward the wall) |
| Broad jump | 3 | behind the line, on the line, near toe 5 cm over (`fault=toeover`) | `walkup`, `onefoot`, `stepback`; far foot only over (`fault=fartoe`) |
| Medicine ball | 3 | 3 throws (2 kg men, 1 kg women); one landing off the tape | `fault=none` only; this build is the baseline (the release-point change waits) |
| 30 m run | 2 | 2 trials | `bump` once on one person |
| Shuttle | 1 | 1 run per person | `fault=missline` on one person (the app cannot see touches: note it) |
| Sit-ups (45 s) | 1 | half the team a clean set (`fault=none`), half a faulted set | `fault=handsoff`, `pushoff`, `notflat`, `short` (elbows not reaching the knees); **a faulted set uses the only attempt: do not use Retake** |
| 800 m | skip | | |

**Phone movement (for the camera-movement thresholds):** on each phone, once per test type, one attempt with a light `bump` of the stand and one `handheld` attempt. The `reason_params` column of the results file carries the camera movement of every attempt (`CAMERA_MOVEMENT`: `camPct` for the timed tests, `shiftMaxPx` for the pose tests), accepted ones too, so the distribution comes from the CSV; still write on the sheet whether the app warned or rejected, and what you saw.

**Also write down:** every amber or red message (time and words), "Hold still" pauses, anything that was hard to set up, and which guide step was unclear.

**Export, end of the day, every phone:** Roster summary, press **Results (CSV)** and **Reference sheet (CSV)**; copy both files by cable to `field_2026-12-12/<phone>/` on the laptop (nothing online); fill the reference sheets from the paper (`reference_value`, `reference_instrument`, `observer`, `notes` with the tags); then on the laptop:
`node tools/validation/field_ids.mjs --map participant_map.csv --results <results.csv> --reference <reference.csv>` (IDs T01...; map from the participant log) and
`node tools/validation/rejections_table.mjs <results_ids.csv> ... --reference <reference_ids.csv> ...` for the table of reason codes per test (columns: attempts, rejected, on clean attempts, on deliberate faults) and, under it, min, median and max of each numeric parameter (knee angle, camera movement, ...) per reason code, clean against deliberate fault. A rejection on a `fault=none` attempt is a false rejection: those are the thresholds to set. Back up the folder. Do not claim any accuracy figure from this day.
