# Field builds (debug APKs for the field validation, 12 to 15 Dec 2026)

The field build is a **debug** APK (it contains the debug-only sit-up trace module, off by default). It is built from a tagged commit in a clean
checkout (`git worktree add ../bfa-field-apk <tag>`, then `cd app && ./gradlew :webapp:assembleDebug`). APKs are never committed; they are kept
on the team's laptop outside the repository.

| Tag | Commit | File | SHA-256 | Built |
|---|---|---|---|---|
| `measurement-freeze-2026-12-09` | ab31c44 | `DSeT_BatteryTest_v0.2.0-debug.apk` (37,271,417 bytes) | `f4b6b03fc2623f9bcac8d91bb46ec7670f108edec895162b497e215012310274` | Wed 9 Dec 2026 |
| `measurement-freeze-2026-12-10` | 056c26f | `DSeT_BatteryTest_v0.2.0-debug.apk` (37,271,729 bytes) | `c0418843a9be159f655fc830fe27f727e716fb7d3b4deebc0e10351b6ba31023` | Wed 9 Dec 2026 (**the field build**: the 9 Dec freeze plus the participant code on screen and the `finish_source` column) |
| `calibration-2026-12-11` | 944347a | `DSeT_BatteryTest_v0.2.0-debug.apk` (37,272,785 bytes) | `c9730aa7357c0cba9d8d3ebb0c547c05e78f97b6b9acd1f6be97133c0cf02808` | Fri 11 Dec 2026: **the calibration-day build** (Sat 12 Dec): `measurement-freeze-2026-12-10` plus the `reason_params` results column (export only, no measurement change); verify green on the branch (1537 tests); the new column reads `reason_params` |
| `measurement-freeze-2026-12-13` | 06c320e | `DSeT_BatteryTest_v0.2.0-debug.apk` (37,330,827 bytes) | `d15812f63728a82002accb34bde5a5ff17027f7595ee357aec10c53bf339e5ae` | Sat 12 Dec 2026: **the field validation build (Mon 14 to Wed 16 Dec)**. verify green (2053 tests), full Playwright set 72 passed in one run, senior and CTO approved (`docs/history/reviews/freeze13/`) |
| `field-2026-12-13` | 622723b | `DSeT_BatteryTest_v0.2.0-debug.apk` (37,339,638 bytes) | `a7a69eda5ec14c3bca1a873e448cab5745c045eb1dccddcca8d7818e283bedbb` | Sat 12 Dec 2026: `measurement-freeze-2026-12-13` plus **text-only guides** (every test guide at most five numbered steps, EN and HI, phone on a stand; protocol text behind More detail) and the Sunday check sheet. Scoring is identical to the freeze tag: `tests/project/scoring_frozen.test.js` fails if anything in `src/measure`, `src/protocol` or the scoring functions of `index.html` differs from the tag. verify green (2087 tests). **Use this build for the Sunday freeze check and the field days** (a retag `measurement-freeze-2026-12-13b` after the check would be rebuilt with these guides in one build) |

Check on each phone's laptop copy before installing: `shasum -a 256 <file>`.

## Rules for the field build
- Thursday 10 Dec is the blocker lane only: crashes, data loss or a clearly wrong measurement, each with the owner's OK, as a small change with a test. Then rebuild, re-tag `measurement-freeze-2026-12-10` and add the new row above. Nothing else changes in the field build.
- Installing a different build over an installed one can fail (a debug build is signed with the machine's own debug key) and uninstalling deletes the phone's data: **export both CSV files from the phone before any reinstall or build switch** (pilot rule).
- `hygiene.mjs --apk` on a debug APK reports the sit-up trace module and its marker on purpose; the hygiene check is for the release APK only.

## The build used on the field (10 Dec): `measurement-freeze-2026-12-10`
- Built from the tag in a clean checkout. `npm run verify` green there (1532 tests, hygiene, matrix check, backend pytest 160). Full Playwright set run once on the tag: 50 passed, 5 failed; the 5 were test faults, not app faults, and are fixed in the tests after the tag (the app code is identical): the broad-jump take-off tap needed the picture scrolled into view (the set-up card is taller since the camera sentence was added), the two sit-up trace tests need the debug setting switched on (the trace is off by default since 9 Dec), and one 30 m retake test passed on its own re-run (a timing flake on a loaded machine). After the fixes: attempts-camera, camera-takeoff-line (2) and pose-situps (4, one new case: no trace file by default) pass.
- **How to prove a phone has this build:** the About screen shows only the version and build date (`0.2.0`, `2026-11-30`), which are the same for the 9 Dec and the 10 Dec builds, so About cannot tell them apart. The proof is the file hash. Before the first subject, for every phone (USB debugging on, one phone connected at a time):
  ```
  adb shell pm path com.batteryfitness.app            # prints package:/data/app/.../base.apk
  adb pull <that path> /tmp/installed.apk
  shasum -a 256 /tmp/installed.apk                    # must equal the SHA-256 in the table above
  ```
  Also check the athlete row shows the participant code (`P` + six digits): the 9 Dec build does not. The build date on About can be bumped in a blocker rebuild (`b`) so that About tells builds apart.

## Calibration day build (Sat 12 Dec): `calibration-2026-12-11`
Install this build on every phone for the team calibration day (not `measurement-freeze-2026-12-10`). Prove each phone has it with the `adb pull` hash check above against the SHA-256 of the `calibration-2026-12-11` row. The results CSV has one more last column, `reason_params`: the params of every reason on the attempt as compact JSON keyed by code, and `CAMERA_MOVEMENT` (`camPct`, `shiftMaxPx`) for every attempt, accepted ones too. Export both CSVs from every phone before installing over a different build. The field days use the later `measurement-freeze-2026-12-13`.

## The field validation build (14 to 16 Dec): `measurement-freeze-2026-12-13`
- **In it:** the sustained-evidence reject rules (Sit and Reach knees, Height with no reading, broad jump step back, toe share, walk-up, landing spread, vertical jump no dip, standing reach share, body size, tilt median), the sync work merged with **automatic sync OFF and delete-after-sync OFF by default** (data leaves a phone by CSV export; clips stay on the phones and the laptop), the participant code on screen, `finish_source`, `reason_params` and the continuity columns in the results CSV, the PDF report card. **Height landmark smoothing is OFF** (`LANDMARK_SMOOTHING_ENABLED = false`).
- **Not in it:** Job C (Sit and Reach hold, jerk, bounce: still the old single-frame rules), the medicine-ball release point, the two-athlete shuttle, T1 sync fixes (a "no connection" answer still counts toward the 12-try limit; keep sync off).
- Prove each phone has it with the `adb pull` hash check above. Export both CSVs from a phone before installing over another build. Count per `docs/history/reviews/freeze13/FIELD_TEST_BRIEF.md`.
