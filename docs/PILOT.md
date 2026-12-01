# Pilot run: how to collect and compare

For the 5-volunteer pilot (5 Dec) and the larger validation in [VALIDATION.md](VALIDATION.md). The app writes two CSV files; you fill one in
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
the largest error, the share within the target tolerance (Concept Note section 2 targets, as supplied; see `src/protocol/targets.js`), and the
same share for green, amber and red results. Sit-ups: the share of attempts whose count equals the reference (target 95 percent), with any pair
where the two assessors disagreed left out and counted. It also lists every problem it found joining the files (a row with no partner, a
duplicate, a unit that differs). The command exits with a non-zero code when it found one.

## What the files contain
Participant code (P plus six digits of the phone's athlete number), age, gender, test, attempt, the app's value and unit, valid yes or no,
confidence, the reject reason, frame rate, frame counts, the build, the protocol profile and the session date. **No name, school, ID number
or video reference.** Keep the pairing between a code and a person (if you need one) outside these files, under the consent terms.
