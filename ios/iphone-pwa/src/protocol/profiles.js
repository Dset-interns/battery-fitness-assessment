// Protocol profiles: every rule that differs between the two governing documents lives here and nowhere else.
//
//   KHOJ_2026        the revised SAI handbook "Talent Hunt - KHOJ, October 2026" (SAI guidance of 4 Nov: it must be followed).
//   CONCEPT_NOTE_V3  the Concept Note & Participant Guide v3.0, July 2026 (ruling C24 says it prevails, so the organisers may
//                    still choose it). Draft question to the organisers: see docs/ORGANISER_QUESTIONS.md.
//
// Switching is a one-line change in active.js. Nothing else in the code may hard-code a sit-up window, an endurance distance, a
// ball weight or an attempt count: it asks rulesFor(profile, athlete).
//
// Age is the age in whole years TAKEN AT REGISTRATION and stored on the athlete (ruling C30). An athlete aged 12 follows the
// "12 and over" rules (C30).

/** @typedef {"M"|"F"|"O"|string} Gender */
/** @typedef {{ age?: number, gender?: Gender }} AthleteLike */

const AGE_12_PLUS = 12;

// Attempts per test. KHOJ: Height 1, Weight 1, Sit and Reach 3, Vertical Jump 3, Broad Jump 3, Ball 3, 30 m 2, Shuttle 1,
// Sit-ups 1, 800 m 1.
const KHOJ_ATTEMPTS = Object.freeze({
  height: 1, weight: 1, sit_and_reach: 3, vertical_jump: 3, broad_jump: 3, medicine_ball_throw: 3,
  sprint_30m: 2, shuttle_run: 1, sit_ups: 1, endurance_run: 1,
});

export const PROFILE_NAMES = Object.freeze(["KHOJ_2026", "CONCEPT_NOTE_V3"]);

/**
 * Each profile is a set of small functions of the athlete, so the age rule is written once and tested once.
 * `unverified` lists values taken from a summary of the document that have not yet been checked against its text.
 */
const PROFILES = {
  KHOJ_2026: {
    label: "KHOJ (SAI revised handbook, Oct 2026)",
    unverified: [],
    attempts: () => KHOJ_ATTEMPTS,
    // 45 s for every athlete.
    sitUpWindowSec: () => 45,
    // 800 m for every athlete.
    enduranceMeters: () => 800,
    // 2 kg male, 1 kg female. The handbook says nothing about other genders, so no weight is assumed for them.
    ballKg: a => (a.gender === "M" ? 2 : a.gender === "F" ? 1 : null),
  },
  CONCEPT_NOTE_V3: {
    label: "Concept Note v3.0 (July 2026)",
    // The differences below come from the organiser's summary of the Concept Note. Every other attempt count is inherited from
    // KHOJ until the Concept Note text is on hand and mapped clause by clause.
    unverified: ["attempts (other than ball and 30 m)", "sitUpWindowSec", "enduranceMeters", "ballKg"],
    attempts: () => ({ ...KHOJ_ATTEMPTS, medicine_ball_throw: 2, sprint_30m: 2 }),
    // 30 s under 12, 45 s from 12.
    sitUpWindowSec: a => (isTwelvePlus(a) === null ? null : isTwelvePlus(a) ? 45 : 30),
    // 800 m under 12, 1.6 km from 12.
    enduranceMeters: a => (isTwelvePlus(a) === null ? null : isTwelvePlus(a) ? 1600 : 800),
    // 1 kg for girls and for boys under 12, 2 kg for boys from 12.
    ballKg: a => {
      if (a.gender === "F") return 1;
      if (a.gender !== "M") return null;
      const old = isTwelvePlus(a);
      return old === null ? null : old ? 2 : 1;
    },
  },
};

/** true from age 12 (C30), false below, null when the age is missing or not a number. */
function isTwelvePlus(a) {
  const raw = a ? a.age : undefined;
  if (raw === null || raw === undefined || raw === "") return null;      // Number(null) is 0: a missing age must not look like a child
  const age = Number(raw);
  return Number.isFinite(age) && age >= 0 ? age >= AGE_12_PLUS : null;
}

/**
 * The rules that apply to one athlete under one profile.
 * A value of null means "not decidable": the age or the gender is missing, or the document does not say. The caller must show
 * that to the assessor; it must never pick a number silently.
 * @param {string} profile one of PROFILE_NAMES
 * @param {AthleteLike} athlete
 */
export function rulesFor(profile, athlete) {
  const p = PROFILES[profile];
  if (!p) throw new Error(`Unknown protocol profile "${profile}". Use one of: ${PROFILE_NAMES.join(", ")}`);
  const a = athlete || {};
  const attempts = Object.freeze({ ...p.attempts(a) });
  return Object.freeze({
    profile, label: p.label, unverified: p.unverified,
    sitUpWindowSec: p.sitUpWindowSec(a),
    enduranceMeters: p.enduranceMeters(a),
    ballKg: p.ballKg(a),
    attempts,
  });
}

/** The two rule sets side by side for one athlete: what changes if the organisers choose the other document. */
export function compareProfiles(athlete) {
  return Object.fromEntries(PROFILE_NAMES.map(n => [n, rulesFor(n, athlete)]));
}
