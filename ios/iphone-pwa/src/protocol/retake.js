// The assessor's retake (ruling C23), as a protocol rule. Pure data: the one place that says which reasons an assessor may give.
//
// Ruling C23 (Attempts per test): "It will be upto the assessor if they want to retake an attempt. And there will be separate video for each
// attempt." KHOJ Test 9 (Sit-ups) words the same idea: "Only one trial shall be allowed unless the tester believes the athlete has not had a
// fair opportunity to perform." Test 6 (Medicine Ball) grants a further throw "in cases of valid reasons such as faults or interruptions".
//
// So an attempt is set aside (and its slot freed) only when the assessor marks it "retake: not a fair opportunity" and names a reason from
// this list. A rule foul still uses up its attempt until the assessor does that; a TECHNICAL rejection never used one (src/protocol/rejections.js,
// owner decision of 8 Dec 2026). There is no cap on retakes (owner decision 8 Dec). Height and Weight need no retake: the latest value stands.
// The reasons are codes of core/reasons.js (English and Hindi there); nothing here is display text.

/** What the retake rule rests on, for the profile's sources and the audit. */
export const RETAKE_RULING = 'Ruling C23 ("It will be upto the assessor if they want to retake an attempt") and KHOJ Test 9 ("unless the tester believes the athlete has not had a fair opportunity to perform")';

/**
 * The reasons an assessor can give for setting an attempt aside. The handbook gives no list: "not a fair opportunity" and "valid reasons such as
 * faults or interruptions" (Test 6) are the only wording, so these six are the app's own grouping of those words, to be confirmed by the owner
 * (docs/reviews/attempts/01-developer.md, "Owner decisions needed"). RETAKE_OTHER is the assessor's own judgement.
 */
export const RETAKE_REASON_CODES = Object.freeze([
  "RETAKE_INTERRUPTED",   // someone or something got in the way (Test 6: "interruptions")
  "RETAKE_EQUIPMENT",     // tape, marking, wall scale, ball, stopwatch or mat was wrong (Test 6: "faults")
  "RETAKE_CAPTURE",       // the phone or the recording failed: athlete not in view, phone moved
  "RETAKE_SIGNAL",        // the athlete did not hear or understand the start signal or the instruction
  "RETAKE_ENTRY",         // a reading was misread or mistyped (Height and Weight, which are typed or read off an instrument)
  "RETAKE_OTHER",         // the assessor's own judgement that the athlete did not have a fair opportunity (C23)
]);

/** @param {unknown} code @returns {boolean} true for a reason on the list */
export const isRetakeReason = code => typeof code === "string" && RETAKE_REASON_CODES.includes(code);
