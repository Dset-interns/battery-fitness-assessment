# SPRINT-001: the 30 m run screen with the pose read near the finish (ruling C48)

**Date:** 2026-12-01. **Method:** `npm run evidence:sprint` (and `-- --hi`): headless Chrome with the fake camera (a test pattern, never a person). The 30 m screen is opened with the two lines set, the pose model loads in the background, a recording runs for 13 s and is stopped. The script prints facts only.

| Check | English | Hindi |
|---|---|---|
| Motion-timing screen shown (the pose model loading in the background does not block it) | pass | pass |
| Capture screen left after Stop | pass | pass |
| Result screen shows the attempt and its reason ("start not detected": nothing moves at the start line in the test pattern) | pass | pass |
| Page errors | none | none |

What this does NOT show: the torso crossing itself. The fake camera has no person, so the pose finds nobody and the finish cannot be read from the torso. That part is covered by synthetic tests (`tests/fitness/runs/sprintFinish.test.js`, `tests/wiring/sprint.test.js`: a known torso crossing, a motion centre that leads it by 0.125 s, slow pose, jitter, both run directions, fallback with the reason) and, on real clips, by the team running `tools/validation/sprint_check.mjs` (prints numbers only). Until real clips have been run, the matrix keeps the 30 m torso finish at Partly.
