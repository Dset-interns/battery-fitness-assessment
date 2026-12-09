# Field test addendum, freeze3 (12-15 Dec): use with the freeze2 brief. Signed consent for every athlete first; footage stays on the phone.
1. Broad jump, camera set-up: phone on a stand, square to the take-off line (looking straight across it), with the line near the middle of the picture. Repeat once with the phone turned about 20 degrees off square.
2. On at least 5 athletes, record jumps with the toes clearly behind the line. Two people check each toe by eye and hand count: write "behind", "on" or "over" on the reference sheet.
3. On the same athletes, record one deliberate near-foot toe over the line (about a shoe-width) and one with only the far foot over.
4. Pass (broad jump): no correct jump comes out as a foul (BJ_TOE_OVER_LINE). A deliberate near-foot toe-over is a foul or amber, never green. A far-foot-only toe-over is amber BJ_FAR_TOE_OVER_LINE, never a foul. In the pilot CSV, note toe_over_line_cm, far_toe_over_line_cm and reason_codes for every jump.
5. Vertical jump: on at least 5 athletes (some in loose trousers, some in shoes if allowed), record one standing reach flat-footed (two people watch the heels) and one on tip-toe.
6. Pass (vertical jump): a flat-footed reach is never rejected as VJ_HEELS_RAISED. A tip-toe reach gives VJ_HEELS_RAISED as a technical rejection: no attempt is used and the cue shows in English and Hindi. Write vj_heel_raise_cm for both reaches.
7. If an athlete standing flat is rejected twice in a row, stop, write it down (attempt numbers, clothing, footwear), and finish with the next good attempt. This is evidence for task T-F10.
8. Sit-up trace, release APK: About shows no debug switch, and no situp_trace_*.csv file appears after a sit-up attempt.
9. Sit-up trace, debug APK: with the switch off, no trace file is written. With it on, one CSV of numbers per attempt is written, and the file name has no athlete name or id in it.
10. Report counts only (number tested, false fouls, missed fouls, false heel rejections), with the method. Do not work out or claim any accuracy figure from this.
