# Freeze check, Sun 13 Dec 2026 (half a page)

**Who and what:** team adults only (signed consent on the phone first, ID in the name field: F01, F02, ...), at least 4 testers, phones **on stands, never hand-held**, aeroplane mode, build `field-2026-12-13` (the freeze plus text-only guides; SHA-256 in `docs/field/FIELD_BUILDS.md`; prove each phone with the `adb pull` hash check). Same camera set-ups as Saturday's calibration day (`docs/field/CALIBRATION_DAY.md`). Never film anyone with anything but the app.

**Per tester, per test below: 3 clean attempts + 2 deliberate faults.** Write in the reference-sheet `notes`: `fault=none` for a clean attempt (do it properly: the leg straight, standing on the spot, toes behind the line), `fault=<kind>` for a deliberate fault. Take the reference reading as usual (before looking at the app).

| Test | Deliberate faults (2 per tester, rotate) | `fault=` tag |
|---|---|---|
| Sit and Reach | bent knee held through the reach; a knee dip (bend the knee for about half a second, then straighten) | `kneeheld`, `kneedip` |
| Vertical jump | no standing reach (jump without raising the arm first); moved toward the camera (step toward the lens before the jump) | `noreach`, `toward` |
| Broad jump | step back after landing; walk-up (a step or two before the take-off); toe over the line (near foot about 5 cm over) | `stepback`, `walkup`, `toeover` |
| Height | none needed (3 clean readings, one with the 150 cm wall mark skipped to see the amber) | `fault=nomark` |

(Other tests are not part of this check.) **The app allows 3 attempts per athlete per test (and a foul uses one), so register each tester twice:** `F01` for the 3 clean attempts and `F01x` (same age and sex) for the 2 deliberate faults. Do not use "Retake" to get extra attempts.

**Export (every phone, end of the check):** Roster summary, **Results (CSV)** and **Reference sheet (CSV)**, copy to `field_2026-12-13/<phone>/` on the laptop, fill the reference sheets, then `node tools/validation/field_ids.mjs ...` and `node tools/validation/rejections_table.mjs <results_ids.csv> ... --reference <reference_ids.csv> ...`. Read the table: per test, `clean rejected (false rejections)` and, per reason code, the rows `on clean attempts` and `on deliberate faults`, with their min, median, max.

**Decision rule (owner, 12 Dec):**
- **A false foul on a clean attempt** (a clean attempt rejected by a rule that uses an attempt): a **constants-only fix** (TUNABLES before and after, re-scored, senior review), then **retag `measurement-freeze-2026-12-13b` on Sunday night** with a new SHA-256 in `docs/field/FIELD_BUILDS.md`; the field days use 13b.
- **A deliberate fault that reads GREEN (missed):** **tell the owner before changing anything.**
- A clean attempt that comes out amber is not a failure: list the reason codes and counts for tuning.
- Nothing else changes in the build.
