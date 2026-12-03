# measurement-guide: developer hand-over

## Task and requirement IDs
Write `docs/MEASUREMENT_REVIEW_GUIDE.md` for a computer-vision reviewer who has not seen the code: for each of the 10 tests, the files and functions, the maths with a worked example, every threshold with its source, the confidence-band rules and reason codes, the tests that prove it, and the known limits; then a hand-verification checklist. Docs only. No requirement-matrix row directly covers this deliverable (rows S-CONST.1 and U-PKG.* are about named constants and the submission package), so `docs/matrix/requirements.json` and `docs/REQUIREMENTS_MATRIX.md` are unchanged.

## What was written
- `docs/MEASUREMENT_REVIEW_GUIDE.md` (new): pipeline and cross-cutting rules (bands, caps, scale ladder, calibration expiry), ten per-test sections (a) to (f), checklist (counting, angles, timings, scale conversion), and a table of code and docs disagreements.
- `docs/reviews/measurement-guide/01-developer.md` (this file).
No code changed.

## How each kind of statement was checked
- **Pure modules run in Node, real functions:** `sprintAnalyze`, `shuttleAnalyze`, `enduranceAnalyze`, `camMove`, `refineFinish` path (through `sprintAnalyze`), `evalSitUps`, `scoreSitUpFrames`, `calibrationState`, `usableCalibration`, `cameraMoved`, `effectiveFps`, `applyPhoneLimits`. Synthetic generators from `tests/helpers/gen.js` only.
- **Inline page scorer run in Node, real function** (compiled by `tests/helpers/legacy.js`, as the existing page tests do): Height (plateau selector), Sit and Reach, Vertical Jump, Broad Jump, Ball, and the page-level results of the 30 m, shuttle, 800 m and sit-ups. Inputs are synthetic frames built like the ones in `tests/result_reasons_page.test.js`.
- **Hand arithmetic, compared with the run:** the Sit and Reach tape reading (23 + -4 + 24 = 43), vertical jump apex (mean of the two highest fingertip frames, 121.5 px x 0.25 = 30.38 cm), broad jump toe-to-heel (565 x 0.25 = 141.25), the ball landing (3.42 m, from the tolerance clamp at frame 35), 30 m torso versus motion crossing (7.000 s versus 6.875 s), shuttle and 800 m totals, sit-up angles (torso 0, hip 119.4, knee 49.9).
- **Hand arithmetic only, not run through the page:** the Height wall-mark example (150 + 40 x 0.28 = 161.2 cm) and the 650 px x 0.26613 = 172.99 cm optics example. The guide says so.
- The scratch scripts were kept in the session scratchpad, not in the repo.
- Thresholds and sources were read from the code, `docs/TUNABLES.md`, `docs/Known_Issues.md`, `src/protocol/*`, and the generated matrix rows for K-* and C* clauses. Test titles were read from the test files, not run individually (`npm run verify` runs them all).

## Places where code and docs disagree (also in section 4 of the guide)
1. Sit-up knee limit: HANDBOOK_COMPLIANCE.md row 9, LLD.md line 32, REQUIREMENTS_CHECKLIST.md line 146 and VALIDATION.md line 52 say 100 degrees and a window from the first valid frame; the code is 90 degrees (amber only) and starts at "go". A stale comment in `index.html` above `evalBroadJump` also says 100.
2. Vertical jump camera bump: MODEL_CARDS.md line 49 and VALIDATION.md line 51 say 1.5 degrees; the code is 4 degrees.
3. `SITREACH_SITTING_STILL` text says hold 1 to 2 s; the rule is 2 s.
4. Sit and Reach: a comment says do not claim GREEN when both wrists were not visible; `handsChecked` is computed and not used.
5. Timed-run plausibility limits (2.5 to 20 s, 7 to 30 s, 80 to 1020 s) are not in TUNABLES.md.
6. Page text figures (`TX.limHair` "1 to 4 cm", `TX.limFps` "a few cm low") have no measurement behind them in the repo.
I did not edit those other documents (out of scope for a docs-only guide); the orchestrator may want a follow-up.

## Unsure
- The meaning of `gx` (the per-frame shift) units in `camMove`: I describe it as a fraction of frame width, from the comment and the test (gx = +/-0.01 gives 1.0 per cent). I did not read the capture loop that fills it.
- The 34.61 / 25.4 sensor constants, the 0.78, 0.475 and 0.242 body ratios, the Winter 2009 and Sensors 2024 citations in code comments, and the age-to-height table were reported as own design or unchecked; I did not verify them against any source.
- `ballBlobs` and `evalHeight` were read but have no unit test on real pixels or landmarks, so the guide states what the code does, not that it works.
- `MODEL_CARDS.md` says ball landings are within 1 to 6 cm on synthetic scenes; I quote it as the team's own claim and reproduced one case (1.6 cm short), not the range.
- Test titles for e2e specs were taken from the grep of test names; I did not run them.

## Known limits of this deliverable
No accuracy numbers are given for any test: none exist on real footage. Production targets in `src/protocol/targets.js` are mentioned only as goals.

## Verify
`npm run verify` is run from the worktree after writing (result recorded in the final message).
