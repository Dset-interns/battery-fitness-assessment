// Protocol profiles: every rule that differs between the two governing documents lives here and nowhere else.
//
// KHOJ_2026 the revised SAI handbook "Talent Hunt - KHOJ, October 2026" (SAI guidance of 4 Nov: it must be
// followed).
// CONCEPT_NOTE_V3 the Concept Note & Participant Guide v3.0, July 2026 (ruling C24 says it prevails, so the
// organisers may
// still choose it). The question to the organisers is in docs/requirements/ORGANISER_QUESTIONS.md.
//
// Switching is a one-line change in active.js. Nothing else in the code may hard-code a sit-up window, an
// endurance distance, a ball weight or an attempt count: it asks rulesFor(profile, athlete).
//
// Age is the age in whole years TAKEN AT REGISTRATION and stored on the athlete (ruling C30). An athlete aged 12
// follows the "12 and over" rules (C30).
//
// Each value carries the clause it comes from (`sources`), and anything not yet checked against the document text
// is listed in `unverified`, so a reviewer can see at a glance what rests on what.

/** @typedef {"M"|"F"|"O"|string} Gender */
/**
 * @typedef {{ age?: number|string|null, gender?: Gender }} AthleteLike age as stored: a number, or a
 *   string/empty when the form gave one
 */
/**
 * @typedef {Object} ProfileDef
 * @property {string} label
 * @property {string[]} unverified
 * @property {{sitUpWindowSec: string, enduranceMeters: string, ballKg: string, attempts: string}} sources
 * @property {(a: AthleteLike) => Readonly<Record<string, number|null>>} attempts
 * @property {(a: AthleteLike) => number|null} sitUpWindowSec
 * @property {(a: AthleteLike) => number|null} enduranceMeters
 * @property {(a: AthleteLike) => number|null} ballKg
 */

const AGE_12_PLUS = 12;

const KHOJ = "KHOJ Oct 2026";

const CN = "Concept Note v3.0 (Jul 2026)";

// Attempts per test under KHOJ, each from the handbook sentence (the table is in
// docs/history/reviews/attempts/01-developer.md):
// Test 3 Sit and Reach 3 "The athlete is allowed three attempts"
// Test 4 Vertical Jump 3 "The athlete is permitted three attempts"
// Test 5 Broad Jump 3 "Three attempts are allowed"
// Test 6 Medicine Ball 3 "Each athlete will be given three attempts" (and "A third attempt will be granted in
// cases of valid reasons
// such as faults or interruptions": read here as three, see the owner decision in the review file)
// Test 7 30 m Run 2 "Two trials are allowed"
// Test 8 Shuttle 1 "One attempt will be given" (and ruling C22)
// Test 9 Sit-ups 1 "Only one trial shall be allowed unless the tester believes the athlete has not had a fair
// opportunity"
// Test 10 800 m 1 "Only one attempt is allowed for each athlete" KHOJ states no number for Height and Weight.
// Owner decision of 8 Dec 2026 (Concept Note 5.1 re-measurement, 5.2 fewer entry errors): no limit, the LATEST
// valid value stands and every earlier value stays in the audit with its time (Infinity here; permittedAttempts
// says `latest`). Listed as unverified. An attempt beyond these is allowed only after the assessor sets an earlier
// one aside as a retake (ruling C23): src/protocol/retake.js.
const KHOJ_ATTEMPTS = Object.freeze({
  height: Infinity,
  weight: Infinity,
  sit_and_reach: 3,
  vertical_jump: 3,
  broad_jump: 3,
  medicine_ball_throw: 3,
  sprint_30m: 2,
  shuttle_run: 1,
  sit_ups: 1,
  endurance_run: 1,
});

export const PROFILE_NAMES = Object.freeze(["KHOJ_2026", "CONCEPT_NOTE_V3"]);

/**
 * true from age 12 (C30), false below, null when the age is missing or not a number.
 * @param {AthleteLike|null|undefined} a
 * @returns {boolean|null}
 */
function isTwelvePlus(a) {
  const raw = a ? a.age : undefined;
  // Number(null) is 0: a missing age must not look like a child
  if (raw === null || raw === undefined || raw === "") return null;
  const age = Number(raw);
  return Number.isFinite(age) && age >= 0 ? age >= AGE_12_PLUS : null;
}

/**
 * Each profile is a set of small functions of the athlete, so the age rule is written once and tested once.
 * A `null` attempt count means "best of multiple attempts, no number given".
 */
/** @type {Record<string, ProfileDef>} */
const PROFILES = {
  KHOJ_2026: {
    label: "KHOJ (SAI revised handbook, Oct 2026)",
    unverified: [
      "attempts: height, weight (KHOJ gives no number; owner decision 8 Dec: no limit, the latest value stands)",
    ],
    sources: {
      sitUpWindowSec: `${KHOJ}, Test 9 (45 s for everyone)`,
      enduranceMeters: `${KHOJ}, Test 10 (800 m for everyone)`,
      ballKg: `${KHOJ}, Test 6 (male 2 kg, female 1 kg)`,
      attempts: `${KHOJ}, Tests 3 to 10 (3, 3, 3, 3, 2, 1, 1, 1); retake: ruling C23`,
    },
    attempts: () => KHOJ_ATTEMPTS,
    sitUpWindowSec: () => 45,
    enduranceMeters: () => 800,
    // The handbook says nothing about other genders, so no weight is assumed for them.
    ballKg: a => (a.gender === "M" ? 2 : a.gender === "F" ? 1 : null),
  },
  CONCEPT_NOTE_V3: {
    label: "Concept Note v3.0 (July 2026)",
    // Sit-ups, endurance, ball weight, ball attempts and 30 m attempts are checked against the clauses below. The
    // Concept Note gives no attempt number for Height, Weight, Shuttle, Sit-ups or Endurance in the clauses
    // supplied, so those are inherited from KHOJ and listed here until the full text is mapped.
    unverified: [
      "attempts: height, weight, shuttle_run, sit_ups, endurance_run (not in the clauses supplied; inherited from KHOJ)",
    ],
    sources: {
      sitUpWindowSec: `${CN}, section 2 and 5.9 (30 s under 12, 45 s for 12+)`,
      enduranceMeters: `${CN}, section 2 and 5.10 (800 m under 12, 1.6 km for 12+)`,
      ballKg: `${CN}, section 2 and 5.6 (1 kg for girls and boys under 12, 2 kg for boys above 12)`,
      attempts: `${CN}, section 2 and 5.6 (ball best of 2), 5.7 (30 m best of 2); Sit and Reach, Vertical Jump, Broad Jump: best of multiple attempts`,
    },
    attempts: () => ({
      ...KHOJ_ATTEMPTS,
      medicine_ball_throw: 2,
      sprint_30m: 2,
      sit_and_reach: null,
      vertical_jump: null,
      broad_jump: null,
    }),
    sitUpWindowSec: a => (isTwelvePlus(a) === null ? null : isTwelvePlus(a) ? 45 : 30),
    enduranceMeters: a => (isTwelvePlus(a) === null ? null : isTwelvePlus(a) ? 1600 : 800),
    ballKg: a => {
      if (a.gender === "F") return 1;
      if (a.gender !== "M") return null;
      const old = isTwelvePlus(a);
      return old === null ? null : old ? 2 : 1;
    },
  },
};

/**
 * The rules that apply to one athlete under one profile. A value of null means "not decidable": the age or the
 * gender is missing, or the document does not say. The caller must show that to the assessor; it must never
 * pick a number silently.
 * @param {string} profile one of PROFILE_NAMES
 * @param {AthleteLike} athlete
 */
export function rulesFor(profile, athlete) {
  const p = PROFILES[profile];
  if (!p) throw new Error(`Unknown protocol profile "${profile}". Use one of: ${PROFILE_NAMES.join(", ")}`);
  const a = athlete || {};
  return Object.freeze({
    profile,
    label: p.label,
    unverified: Object.freeze([...p.unverified]),
    sources: Object.freeze({ ...p.sources }),
    sitUpWindowSec: p.sitUpWindowSec(a),
    enduranceMeters: p.enduranceMeters(a),
    ballKg: p.ballKg(a),
    attempts: Object.freeze({ ...p.attempts(a) }),
  });
}

/** The two rule sets side by side for one athlete: what changes if the organisers choose the other document. */
/**
 * @param {AthleteLike} athlete
 */
export function compareProfiles(athlete) {
  return Object.fromEntries(PROFILE_NAMES.map(n => [n, rulesFor(n, athlete)]));
}

/**
 * How many attempts a test allows for an athlete, from the rules in force. A test the document gives as "best
 * of multiple attempts" with no number (Concept Note, Sit and Reach, Vertical Jump, Broad Jump) allows
 * DEFAULT_MULTIPLE_ATTEMPTS and is marked inexact.
 * @param {{attempts: Readonly<Record<string, number|null>>}} r the result of rulesFor
 * @param {string} testKey
 * @returns {{count: number, exact: boolean, latest?: true}} `latest`: no limit, the latest valid value stands
 *   (Height, Weight); count is then Infinity
 */
export function permittedAttempts(r, testKey) {
  // null where the document gives no number; undefined for an unknown test (both handled below)
  const n = /** @type {number} */ (r.attempts[testKey]);
  // Height and Weight: no limit, the latest value stands
  if (n === Infinity) return { count: Infinity, exact: true, latest: true };
  if (Number.isInteger(n) && n > 0) return { count: n, exact: true };
  if (n === null) return { count: DEFAULT_MULTIPLE_ATTEMPTS, exact: false };
  throw new Error(`Unknown test "${testKey}"`);
}

/**
 * Attempts allowed where the document says "best of multiple attempts" and gives no number: three, as the
 * handbook gives the other jump and reach tests.
 */
export const DEFAULT_MULTIPLE_ATTEMPTS = 3;
