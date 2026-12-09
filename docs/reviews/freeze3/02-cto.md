# CTO gate, freeze3 (commits 493d996, e491c1f, 178bc21; f94edf1..HEAD, 22 files, +460/-70)

Inputs: 01-senior.md (APPROVED, round 2), the diff stat, and the changed functions (`nearToeAtTakeOff`, `assessTakeOffLine`, the
`eligible` / `VJ_HEELS_RAISED` block in index.html, `sitTraceGate.js`, `rejections.js`, `sideChain`). Verify green per orchestrator
(1508 tests, hygiene, matrix, pytest 160); not re-run. No footage opened.

## Against the owner decisions of 9 Dec
1. **Broad-jump foul, camera-side toe only.** Met. A foul needs the camera-side toe (`toeNearX`, median of the pre-take-off frames,
   read in at least half of them) more than `BJ_TOE_OVER_LINE_REJECT_CM` over the line. Far toe over: amber `BJ_FAR_TOE_OVER_LINE`.
   Camera-side toe not read: amber `BJ_TOE_NOT_SEEN`, never a foul. `toeNearX` gets the phone-shift correction like the other X keys.
   Risk direction is right. A false foul is now less likely, and a missed foul (a far toe that really was over) is amber, not green,
   so a human still sees it. The pilot CSV holds both cm values (`toe_over_line_cm`, `far_toe_over_line_cm`).
2. **Heels raised at the standing reach = technical `VJ_HEELS_RAISED`.** Met. Classed `technical` in `src/protocol/rejections.js`,
   so no slot is used and the retake path refuses it. The rule sits behind the profile flag `verticalHeelsDownChecked`, which is tested
   with the flag off. Heels not seen stays amber. The cue is in EN and HI. Unlimited retries do not help the athlete: a heel-raised
   reach never scores, and a raised reach would only make the jump read low. The real risk runs the other way: a false "raised"
   reading (loose trousers, shoes, a jittery heel landmark) has no exit, so the athlete is rejected again and again (gap 2).
3. **Sit-up trace off unless the debug setting is on, debug builds only.** Met. The gate is pure and fails closed (storage error =
   off). The release build has no module, and hygiene bans the debug folder and the trace file names. The switch stays hidden unless
   the debug module loads. The setting lives only in localStorage on the phone and is never exported or synced. The trace holds
   numbers only, no video, and no name or id in the file name.

## Protocol, data protection, release
- No hidden rule change. Choosing the camera-side toe is a measurement method, not a profile rule, and its source is in TUNABLES and KI-015.
- No network calls, no footage handling, no test hooks added. `sw.js` cache version bumped. KI-015 and KI-016 rewritten honestly
  (including the 8 Dec rows that must be re-recorded). TUNABLES and matrix rows K-4.3, K-5.2 and K-5.7 updated. The PILOT.md column
  list is fixed in 178bc21 (senior m3).
- Both thresholds (3 cm, 4 cm) are still invented and labelled that way. No accuracy claim is made.

## Gaps
1. The "camera-side" foot is chosen per frame by landmark visibility (`sideChain`), not by depth. With the feet close together it
   can switch between feet; the median reduces this but does not remove it (KI-015 says so). A wrong pick fails safe (amber) for a
   missed foul, but a far toe picked as the near toe can still give a false foul.
2. No exit from a repeated false `VJ_HEELS_RAISED`. This applies to all technical gates (no cap or assessor override) and was there
   before this change, but this change makes it more likely to happen.
3. Matrix rows cite fixed index.html line numbers (e.g. `index.html:2831`), which drift as the file changes.

## New tasks for the plan
- T-F9: log (as numbers only) the share of pre-take-off frames whose camera-side foot switched, and add a column to the pilot CSV.
  Decide after the field test whether to use landmark z or a majority side.
- T-F10 (owner decision after 12-15 Dec): if N back-to-back `VJ_HEELS_RAISED` results for one athlete happen on flat-footed reaches,
  set an escape (an assessor-confirmed amber, or a retuned 4 cm). Do not change it before there is field data.
- T-F11 (chore): re-check the matrix line citations by script before the 20 Dec submission.

None of these blocks the measurement freeze on Fri 11 Dec.

**APPROVED TO MERGE**
