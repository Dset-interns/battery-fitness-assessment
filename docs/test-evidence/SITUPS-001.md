# SITUPS-001: sit-up start ("ready, go"), counting from "go", and auto-stop

**Date:** 2026-12-01. **Method:** `npm run evidence:situps` and `npm run evidence:situps -- --hi` (headless Chrome 412×860, Chrome's fake camera: a test pattern, never a person; `AudioContext` and `speechSynthesis` are replaced in the page so the calls and their times are recorded; no footage).

## English run (seconds after pressing Start)

| Event | Time | Expected |
|---|---|---|
| "Ready" (two 660 Hz beeps and the word, en-IN) | 1.50 | 1.3 to 2.0 |
| "Go" (one 1046 Hz beep and the word) | 3.50 | 3.3 to 4.2, after "Ready" |
| "Stop" (three 880 Hz beeps and the word) | 48.57 | 45 s after "Go" (44.9 to 46.5) |
| The capture screen is left and the score is made | 49.34 | 0.5 to 3 s after "Stop" |

Start button text: "▶ Start sit-ups (ready… go)". No page errors. All checks passed (exit code 0).

## Hindi run

"तैयार" at 1.50 s, "शुरू" at 3.50 s, "रुकिए" at 48.55 s, screen left at 49.32 s; start button "▶ सिट-अप शुरू करें (तैयार… शुरू)"; words use hi-IN. All checks passed.

## What this shows and does not show

- The cues are issued at the right times and the set ends on the frame clock 45 s after "go" (48.57 − 3.5 = 45.07 s; the "go" time used for counting is the first video frame after the cue).
- The set ends even though the fake camera never shows a person: the window ends on time, not on whether a pose was found.
- **Not shown:** that sound comes out of a real phone speaker, and that the phone has a Hindi voice installed. The beeps work without a voice. Human task: press Start on the Narzo once with the sound on and listen (owner: team).
- Counting itself is checked by `tests/sit-ups/situpCounter.test.js` (synthetic angle traces with known answers) and `tests/sit-ups/situps_page_wiring.test.js`.
