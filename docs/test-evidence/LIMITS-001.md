# LIMITS-001: recording limits on the capture screen (rulings C27 and C38, Concept Note 6.3.1)

**Date:** 2026-12-01. **Method:** `npm run evidence:limits` (and `-- --hi`): headless Chrome with the fake camera (a test pattern, never a person), the Height test, whose maximum is 30 s. The script presses Start and samples the timer pill every 250 ms; it prints times only.

| Check | Result |
|---|---|
| No countdown before 24.5 s | pass |
| First countdown at 25.2 s: "⚠ stops in 5 s" (3 s of warning would be 10 percent of 30 s, so the 5 s floor applies) | pass |
| The countdown counts down to "⚠ stops in 1 s" | pass |
| The recording stops by itself and the capture screen is left at 30.2 s | pass |
| Page errors | none |

What is not shown here, and is covered by unit tests instead (`tests/protocol/limits.test.js`, `tests/sit-ups/situps_page_wiring.test.js`):
- the short-clip rule (a valid result from a clip under the minimum keeps its value and is capped at amber, with the reason in the result) is tested on the pure function `applyShortClip`;
- the endurance run's 17 minute stop (1020 s) and its 102 s warning are tested on the shared table (a browser run would take 17 minutes); the mechanism that applies them is the one shown here;
- the page keeps no limits of its own: a test checks that the literal minima and maxima are gone from `index.html` and that `captureLimits` fills them in.

Behaviour changes to be aware of (they follow `limits.js`, the Concept Note 6.3.1 values as supplied, second-hand):
- Height, Sit and Reach, 30 m, jumps, ball, shuttle and sit-ups now have longer minimum recording times than before (for example 30 m: 10 s, not 5 s; sit-ups: 30 s, not 10 s). The timed tests wait for the minimum before they stop on a finish, so a normal run is not short by design. Height now needs a 10 s hold, not 5 s.
