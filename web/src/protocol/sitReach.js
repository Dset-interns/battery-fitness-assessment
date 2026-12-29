// The Sit and Reach rules that come from the governing document, in one place (job sitreach). Nothing outside
// src/protocol may hard-code the 23 cm heel line, the 53 cm end of the scale, the 2 s hold or the 30 cm heel gap:
// the page and the scorer ask sitReachRules().
//
// KHOJ_2026 KHOJ "Description of Tests", Test 3 (Sit & Reach), Nov 2026 revision.
// CONCEPT_NOTE_V3 the Concept Note v3.0 has not been read for these four numbers on this machine (second-hand).
// They are inherited from
// KHOJ and listed in `unverified`, the same way profiles.js lists the attempt counts it inherits.
//
// Pure: constants and one function.
import { ACTIVE_PROFILE } from "./active.js";

/**
 * @typedef {Object} SitReachRules
 * @property {string} profile
 * @property {number} scaleStartCm the 0 cm end of the tape
 * @property {number} scaleEndCm the 53 cm end of the tape: nothing can be read beyond it
 * @property {number} heelLineCm the tape mark that lies on the heel line (a reading of this means "fingertips
 *   reach the heel line")
 * @property {number} holdMs how long the farthest reach is held
 * @property {number} heelGapCm "heels approximately 30 cm apart"
 * @property {Readonly<Record<string, string>>} sources the clause each number comes from
 * @property {readonly string[]} unverified numbers not checked against the document text
 */

const KHOJ_SOURCES = Object.freeze({
  scale:
    'KHOJ Test 3 set-up: "The scale should extend from 0 cm to 53 cm, with the 23 cm mark aligned exactly with the heel line. The 0 cm mark should be positioned 23 cm behind the heels"',
  heelLine:
    'KHOJ Test 3 scoring: "23 cm: The fingertips reach the heel line." and "No addition or subtraction of 23 cm is required, provided the measuring scale has been set up correctly." (ruling C31: "As per the Shared Technical Handbook")',
  hold: 'KHOJ Test 3 procedure 6: "The athlete holds the maximum reaching position for 2 seconds"',
  heelGap: 'KHOJ Test 3 procedure 1: "heels approximately 30 cm (12 inches) apart"',
});

/** @type {Record<string, Omit<SitReachRules, "profile">>} */
const RULES = {
  KHOJ_2026: {
    scaleStartCm: 0,
    scaleEndCm: 53,
    heelLineCm: 23,
    holdMs: 2000,
    heelGapCm: 30,
    sources: KHOJ_SOURCES,
    unverified: [],
  },
  CONCEPT_NOTE_V3: {
    scaleStartCm: 0,
    scaleEndCm: 53,
    heelLineCm: 23,
    holdMs: 2000,
    heelGapCm: 30,
    sources: KHOJ_SOURCES,
    unverified: [
      "all Sit and Reach numbers (the Concept Note text for Test 3 is not on this machine; inherited from KHOJ)",
    ],
  },
};

/**
 * The Sit and Reach rules of one profile.
 * @param {string} [profile] one of the profile names; the active one when left out
 * @returns {Readonly<SitReachRules>}
 */
export function sitReachRules(profile = ACTIVE_PROFILE) {
  const r = RULES[profile];
  if (!r) throw new Error(`Unknown protocol profile "${profile}" for the Sit and Reach rules`);
  return Object.freeze({
    profile,
    ...r,
    sources: Object.freeze({ ...r.sources }),
    unverified: Object.freeze([...r.unverified]),
  });
}
