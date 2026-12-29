// Production accuracy targets, Concept Note v3.0 (Jul 2026), section 2. These are production goals: the hackathon is
// judged on
// approach and honest evidence. The validation analysis (tools/validation) compares measured results against them and
// reports
// pass or fail per test and per device. No result is ever reported as meeting a target without a measurement behind it.
//
// kind "abs": the app's value must be within `tolerance` of the reference, in `unit`.
// kind "count": sit-up counts must agree with the expert count at least `minAgreement` of the time.
export const ACCURACY_TARGETS = Object.freeze({
  height: Object.freeze({ kind: "abs", tolerance: 1, unit: "cm" }),
  sit_and_reach: Object.freeze({ kind: "abs", tolerance: 2, unit: "cm" }),
  vertical_jump: Object.freeze({ kind: "abs", tolerance: 2, unit: "cm" }),
  broad_jump: Object.freeze({ kind: "abs", tolerance: 2, unit: "cm" }),
  medicine_ball_throw: Object.freeze({ kind: "abs", tolerance: 5, unit: "cm" }),
  sprint_30m: Object.freeze({ kind: "abs", tolerance: 1, unit: "s" }),
  shuttle_run: Object.freeze({ kind: "abs", tolerance: 5, unit: "s" }),
  sit_ups: Object.freeze({ kind: "count", minAgreement: 0.95 }),
  endurance_run: Object.freeze({ kind: "abs", tolerance: 10, unit: "s" }),
});
