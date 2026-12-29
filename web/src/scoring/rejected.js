// @ts-nocheck
// A rejected attempt: no number, one reason.
import { reason as rsn, rejectKindOf } from "./reasons.js";

// The reason is a code of src/scoring/reasons.js and its numbers. `rejectKind` ("foul" for a
// rule break, "nothing" for a technical failure) is informational only: whether the attempt uses up one of the
// permitted attempts is decided from the reason code (src/protocol/rejections.js), never from this field. Nothing
// here is display text: the words are made when the result is shown.
export function rejected(test, code, params) {
  const why = rsn(code, params);
  return {
    valid: false,
    value: null,
    unit: test.unit,
    confidence: "RED",
    rejectKind: rejectKindOf(code),
    reasons: [why],
    method: null,
    audit: [{ ...why, valid: false }],
  };
}
