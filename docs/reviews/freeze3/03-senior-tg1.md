# Senior review: T-G1 (camera-side foot chosen once by depth), commit 98c250e

Scope: `nearToeAtTakeOff`, `BJ_NEAR_FOOT_MIN_Z_GAP` (ios/iphone-pwa/src/measure/broadJump.js), the frame record and `alignPose` in ios/iphone-pwa/index.html, tests, KI-015, TUNABLES, matrix. verify not re-run (green per orchestrator). No video or photo opened.

## Checks
- Pose z convention: the page reads `res.landmarks` (normalised pose landmarks). z is relative to the hip midpoint, on roughly the image-width scale, smaller = nearer the camera. `zR < zL ? "R" : "L"` is therefore right. Landmarks 31/32 are the left/right foot index (toes); `lm[31]?.z`, `lm[32]?.z` are read correctly, non-finite becomes null.
- Camera-shift list (index.html:935): `toeNearX` was removed from the list and is no longer produced. `toeLX`/`toeRX` (the values now used) are in the list; `toeX` too. Covered.
- Choice cannot change inside the window: one call, `nearToeAtTakeOff(preFrames)`; side is computed from medians/means over the whole array, then one toe median. No per-frame choice.
- Fallbacks: no frames -> `{x:null, seen:false, side:null}`; old frames (no fields) -> side L, `toeLSeen` not `true`, so x null, amber `BJ_TOE_NOT_SEEN`; never a foul. Missing z -> visibility mean -> left. Missing visibility -> mean 0 (guarded divide) -> left. No NaN path.
- Mirrored jump (to the left): the choice does not use `dir`; the foul check in `assessTakeOffLine` is unchanged. Unaffected.
- Gap 0.03: invented, named, in TUNABLES with "tune from validation", in KI-015. OK.
- Mutants (restored with git checkout, tree clean): (1) flip z comparison -> 7 tests fail. (2) ignore depth (visibility only) -> 2 fail (depth test, property test). Both killed. Note mutant 2 is NOT killed by the test named "feet close together ... alternating" (see M1).

## Findings

### M1 (MINOR) tests/measure/broadJump.test.js, test "feet close together with the visibility alternating"
The test is named for feet close together, but its default depths are -0.1 / 0.1 (gap 0.2, far above the 0.03 limit), so it goes through the depth path. With alternating visibility the two means are equal, so even a visibility-only chooser gives "L": the test passes with depth removed (mutant 2 survived it) and does not exercise the tie path. Fix: add a case with footZL/footZR within the gap (e.g. 0.0 / 0.01), alternating visibility with unequal run lengths (e.g. L better in 7 of 12 frames), and assert the side equals the one from the window mean and that the toe x is that single foot's toe (not a mix of 100 and 130).

### M2 (MINOR) ios/iphone-pwa/index.html:2321 / src/measure/broadJump.js:48
Depth is taken from every frame regardless of how well the foot was seen. MediaPipe gives a z for an occluded foot too (the far foot behind the near one), which is a guess and can read nearer. Then the far foot would be chosen as camera-side; it is only judged if its toe was read (>= 0.35 in half the frames), so a false foul is unlikely but possible. Suggested fix (can wait for field validation, KI-015 already lists it): take the z median only over frames where that foot's toe was seen (`toeLSeen`/`toeRSeen`), and note it in KI-015.

### N1 (NIT) tests/measure/broadJump.test.js
No test at exactly `BJ_NEAR_FOOT_MIN_Z_GAP` (the `>=` boundary) or just under it. Add two cases (gap = limit -> depth decides; limit - 0.001 -> visibility decides).

### N2 (NIT) tests/measure/broadJump.test.js, "frames from an older build"
Asserts only `x` is null. Assert `seen` false and `side` "L" too, so the fallback is pinned.

## Verdict
No BLOCKER or MAJOR. Logic, units, shift list and fallbacks are correct; the constant is documented as invented. M1, M2 and the nits are recommended before field validation but do not block.

APPROVED
