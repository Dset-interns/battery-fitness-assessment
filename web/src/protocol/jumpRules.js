// The jump rules that depend on which document governs (see profiles.js for the profile idea and active.js for the
// one switch).
//
// Standing Broad Jump (KHOJ Test 5): "The measurement is taken from take- off line to the nearest point of contact
// on the landing
// (back of the heels)." So under KHOJ_2026 the distance is measured from a take-off line the assessor taps on the
// screen, to the rear heel.
// Standing Vertical Jump (KHOJ Test 4): the standing reach is touched "without raising heels", so the heels are
// checked at the standing reach.
//
// The numbers these rules use (the pose-error allowance at the line, how much of the clip the feet must be seen
// in, how far a heel may rise) are the named constants of src/tests/broad-jump/measure.js and
// src/tests/vertical-jump/measure.js, each with its source or "invented, tune from validation".
//
// Pure: no DOM, no clock.
import { ACTIVE_PROFILE } from "./active.js";

/**
 * @typedef {Object} JumpRules
 * @property {"take_off_line"|"athlete_toe"} broadJumpMeasuredFrom  where the broad jump distance starts
 * @property {"rear_heel"} broadJumpLandingPoint  where it ends
 * @property {boolean} verticalHeelsDownChecked  whether the standing reach is checked for raised heels
 * @property {{broadJump: string, verticalJump: string}} sources  the clause each rule comes from
 * @property {readonly string[]} unverified  what rests on text we do not have
 */

/** @type {Record<string, JumpRules>} */
const JUMP_RULES = {
  KHOJ_2026: {
    broadJumpMeasuredFrom: "take_off_line",
    broadJumpLandingPoint: "rear_heel",
    verticalHeelsDownChecked: true,
    sources: {
      broadJump:
        'KHOJ Oct 2026, Test 5: "The measurement is taken from take- off line to the nearest point of contact on the landing (back of the heels)"',
      verticalJump:
        'KHOJ Oct 2026, Test 4: "touch the marked scale on the wall with the tip of the middle finger without raising heels"',
    },
    unverified: [],
  },
  CONCEPT_NOTE_V3: {
    // The Concept Note text is not on this machine. This keeps what the app did before the KHOJ change (the
    // athlete's own lead toe is the start), and says so, rather than guessing what the Concept Note requires.
    broadJumpMeasuredFrom: "athlete_toe",
    broadJumpLandingPoint: "rear_heel",
    verticalHeelsDownChecked: true,
    sources: {
      broadJump:
        "Concept Note v3.0 (Jul 2026), Test 5: text not available here; the behaviour from before the KHOJ change is kept",
      verticalJump: "Concept Note v3.0 (Jul 2026), Test 4: text not available here; the KHOJ rule is applied",
    },
    unverified: [
      "broad jump start: take-off line or athlete's toe (Concept Note text not available)",
      "vertical jump heels-down check (Concept Note text not available)",
    ],
  },
};

/**
 * @param {string} profile one of the names in profiles.js
 * @returns {Readonly<JumpRules>}
 */
export function jumpRulesFor(profile) {
  const r = JUMP_RULES[profile];
  if (!r) throw new Error(`Unknown protocol profile "${profile}". Use one of: ${Object.keys(JUMP_RULES).join(", ")}`);
  return Object.freeze({
    ...r,
    sources: Object.freeze({ ...r.sources }),
    unverified: Object.freeze([...r.unverified]),
  });
}

/** The jump rules under the active profile. */
export const jumpRules = () => jumpRulesFor(ACTIVE_PROFILE);
