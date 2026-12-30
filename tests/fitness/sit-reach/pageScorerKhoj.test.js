// KHOJ Test 3 (Sit & Reach), rule by rule, through the page's scorer (computeAttemptResult). Each test is written
// from the handbook sentence in its
// name, not from what the code did. The rule of this job: a rule check that cannot be done caps the result at AMBER
// with a reason; a clear
// violation is rejected with a reason; nothing passes silently. Synthetic frames only
// (tests/helpers/sitReachFrames.js).
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { good, bouncingReach, lungeReach, slowReach } from "../../helpers/sitReachFrames.js";
import { CATALOGUE, placeholders, renderReason } from "@src/scoring/reasons.js";

const NOW = 1_800_000_000_000;
const ATH = { id: 1, age: 16, gender: "M" };
const TEST = { key: "sit_and_reach", number: 3, attempts: 3, unit: "cm", mode: "AI" };
const TAPE = { cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 1000 };
/**
 * The assessor has checked the V position and the heel gap: the one thing a side view cannot see (see
 * docs/history/reviews/sitreach/01-developer.md).
 */
const CONFIRMED = { sitReachSetupConfirmed: true };

/** @type {ReturnType<typeof loadLegacy>} */
let L;
/** @type {Record<string, any>} */
let state;
beforeAll(async () => {
  state = { lang: "en", athletes: [], results: {}, calib: {} };
  L = loadLegacy({ ...(await moduleGlobals()), t: tEn, BUILD_ID: "test-build", Date: { now: () => NOW }, state });
});
/** @param {unknown[]} frames @param {any} [calib] @param {Record<string, unknown>} [opts] */
const score = (frames, calib = TAPE, opts = CONFIRMED) => L.computeAttemptResult(TEST, ATH, frames, 30, calib, opts);
/** @param {any} r @returns {string[]} the reason codes, each complete in both languages */
function codes(r) {
  for (const x of r.reasons) {
    const e = CATALOGUE[x.code];
    expect(e, `${x.code} is in the catalogue`).toBeDefined();
    for (const name of new Set([...placeholders(e.en), ...placeholders(e.hi)]))
      expect(x.params && x.params[name] !== undefined, `${x.code} supplies ${name}`).toBe(true);
    expect(renderReason(x, "en")).not.toMatch(/\{|undefined|NaN/);
    expect(renderReason(x, "hi")).not.toMatch(/\{|undefined|NaN/);
  }
  return r.reasons.map((/** @type {any} */ x) => x.code);
}
/** @param {any} r @param {string} code */
function expectRejected(r, code) {
  expect(r.valid, JSON.stringify(r.reasons)).toBe(false);
  expect(r.confidence).toBe("RED");
  expect(r.value).toBeNull();
  expect(codes(r)).toEqual([code]);
  expect(r.rejectKind).toBe("foul");
}

describe("KHOJ Test 3 baseline: every rule read and fine is green", () => {
  it("a slow reach, a 2 s hold, straight knees, all checks read, a tapped reference: green, no reasons", () => {
    const r = score(good());
    expect(codes(r)).toEqual([]);
    expect([r.valid, r.confidence]).toEqual([true, "GREEN"]);
  });
});

describe('KHOJ Test 3 step 4: "one hand over the other, or both hands side by side, with the palms facing downwards and the fingertips aligned"', () => {
  it("the two hands cannot be seen: not green, amber with SITREACH_HANDS_UNVERIFIED (it used to pass silently)", () => {
    const r = score(good({ asym: null, tipOffset: null }));
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
    expect(codes(r)).toEqual(["SITREACH_HANDS_UNVERIFIED"]);
  });
  it("the fingertips of the two hands 9 cm apart along the scale: rejected SITREACH_FINGERTIPS_NOT_ALIGNED", () => {
    expectRejected(score(good({ tipOffset: 9 })), "SITREACH_FINGERTIPS_NOT_ALIGNED");
  });
  it("the fingertips 2 cm apart are aligned: green", () => {
    expect(codes(score(good({ tipOffset: 2 })))).toEqual([]);
  });
  it("the wrists 9 cm apart (a one-arm reach): rejected SITREACH_UNEVEN_REACH", () => {
    expectRejected(score(good({ asym: 9 })), "SITREACH_UNEVEN_REACH");
  });
  it("a measured wrist offset of exactly 0 is a reading, not a missing one", () => {
    expect(codes(score(good({ asym: 0, tipOffset: 0 })))).toEqual([]);
  });
  it("the palms facing sideways (the hand on its edge): amber SITREACH_PALMS_UNVERIFIED, not rejected (owner decision 8 Dec: palms amber-only until validation numbers exist)", () => {
    const r = score(good({ palm: 0.5 }));
    expect(codes(r)).toEqual(["SITREACH_PALMS_UNVERIFIED"]);
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
  });
  it("one hand over the other: the two wrists read in only 30% of the hold, 9 cm apart, fingertips fine: amber SITREACH_HANDS_UNVERIFIED, not green", () => {
    const f = good({ asym: null });
    const late = f.filter(x => x.t >= 3000),
      keep = Math.round(late.length * 0.3);
    late.forEach((x, i) => {
      if (i < keep) x.handAsymmetryCm = 9;
    });
    const r = score(f);
    expect(codes(r)).toEqual(["SITREACH_HANDS_UNVERIFIED"]);
    expect(r.confidence).toBe("AMBER");
  });
  it("the palm cannot be read: amber SITREACH_PALMS_UNVERIFIED", () => {
    const r = score(good({ palm: null }));
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
    expect(codes(r)).toEqual(["SITREACH_PALMS_UNVERIFIED"]);
  });
  it("a palm tilt between 'down' and 'on its edge' is not clear either way: amber, not rejected", () => {
    expect(codes(score(good({ palm: 0.22 })))).toEqual(["SITREACH_PALMS_UNVERIFIED"]);
  });
});

describe('KHOJ Test 3 step 3: "The feet should remain in a fixed position, with the toes pointing upwards"', () => {
  it("toes pointing along the floor (the foot flat): rejected SITREACH_TOES_NOT_UP", () => {
    expectRejected(score(good({ foot: 10 })), "SITREACH_TOES_NOT_UP");
  });
  it("toes pointing down: rejected SITREACH_TOES_NOT_UP", () => {
    expectRejected(score(good({ foot: -30 })), "SITREACH_TOES_NOT_UP");
  });
  it("heel or toe not seen: amber SITREACH_TOES_UNVERIFIED", () => {
    const r = score(good({ foot: null }));
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
    expect(codes(r)).toEqual(["SITREACH_TOES_UNVERIFIED"]);
  });
  it("a foot tilted back part of the way (between up and flat): amber, not rejected", () => {
    expect(codes(score(good({ foot: 45 })))).toEqual(["SITREACH_TOES_UNVERIFIED"]);
  });
});

describe('KHOJ Test 3 step 3: "Both knees must remain fully extended and pressed flat against the floor"', () => {
  it("the other knee cannot be seen: amber SITREACH_KNEE_UNVERIFIED (a hidden knee used to count as straight, 180 degrees)", () => {
    const r = score(good({ otherKnee: false }));
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
    expect(codes(r)).toEqual(["SITREACH_KNEE_UNVERIFIED"]);
  });
  it("a knee at 150 degrees: rejected SITREACH_KNEES", () => {
    expectRejected(score(good({ knee: 150 })), "SITREACH_KNEES");
  });
});

describe('KHOJ Test 3 step 1: "both legs fully extended in a V position, keeping the heels approximately 30 cm (12 inches) apart"', () => {
  it("from the side the gap between the heels cannot be seen: amber SITREACH_V_HEEL_GAP_UNVERIFIED unless the assessor confirmed the set-up", () => {
    const r = score(good({ heelGap: null }), TAPE, {});
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
    expect(codes(r)).toEqual(["SITREACH_V_HEEL_GAP_UNVERIFIED"]);
  });
  it("even a small gap seen between the heels does not prove 30 cm: still unverified", () => {
    expect(codes(score(good({ heelGap: 12 }), TAPE, {}))).toEqual(["SITREACH_V_HEEL_GAP_UNVERIFIED"]);
  });
  it("heels seen 60 cm apart on the tapped scale (a flat view can only under-read the gap): rejected SITREACH_HEELS_TOO_WIDE", () => {
    expectRejected(score(good({ heelGap: 60 }), TAPE, {}), "SITREACH_HEELS_TOO_WIDE");
  });
  it("heels 60 cm apart on an assumed scale (no reference) are not a clear violation: not rejected", () => {
    const r = score(good({ heelGap: 60 }), null, CONFIRMED);
    expect(r.valid).toBe(true);
  });
});

describe('KHOJ Test 3 step 5 and 6: "slowly bends forward ... without ... making jerky movements" and "Bouncing or sudden forward movements are not permitted"', () => {
  it("a reach that bounces three times (7 cm, 0.8 s each) before it settles: rejected SITREACH_BOUNCING", () => {
    expectRejected(score(good({ reach: bouncingReach({ cycles: 3 }), seconds: 9 })), "SITREACH_BOUNCING");
  });
  it("one small hesitation (a 4 cm step back once) is not a bounce", () => {
    expect(codes(score(good({ reach: bouncingReach({ cycles: 1, depth: 4 }), seconds: 9 })))).toEqual([]);
  });
  it("a lunge of 27 cm in 0.2 s: rejected SITREACH_JERKY", () => {
    expectRejected(score(good({ reach: lungeReach(10, 0.2), seconds: 8 })), "SITREACH_JERKY");
  });
  it("a slow reach of 27 cm in 3 s is allowed", () => {
    expect(codes(score(good({ reach: slowReach(10, 3) })))).toEqual([]);
  });
  it("a recording too slow to see a bounce (5 frames a second): amber SITREACH_MOTION_UNVERIFIED", () => {
    const r = score(good({ fps: 5, seconds: 8 }));
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
    expect(codes(r)).toEqual(["SITREACH_MOTION_UNVERIFIED"]);
  });
});

describe('KHOJ Test 3 set-up: "The scale should extend from 0 cm to 53 cm, with the 23 cm mark aligned exactly with the heel line"', () => {
  it("23 cm is the heel line: fingertips 10 cm past the heel line read 33 cm", () => {
    const r = score(good({ reach: slowReach(10) }));
    expect(r.value).toBeCloseTo(33, 0);
  });
  it("the heel line is taken from the heel: a toe 8 cm beyond the heel adds 8 cm to the reading", () => {
    const r = score(good({ reach: slowReach(10), heelOffset: 8 }));
    expect(r.value).toBeCloseTo(41, 0);
  });
  it("a reading past the 53 cm end of the scale is recorded as 53 and is amber SITREACH_ABOVE_TAPE_END", () => {
    const r = score(good({ reach: slowReach(40) }));
    expect(r.valid).toBe(true);
    expect(r.value).toBe(53);
    expect(r.confidence).toBe("AMBER");
    expect(codes(r)).toEqual(["SITREACH_ABOVE_TAPE_END"]);
  });
  it("a reading just inside the 53 cm end (52.5) is on the tape: green, no reason", () => {
    const r = score(good({ reach: slowReach(29.5), heelOffset: 0 }));
    expect(r.value).toBeGreaterThan(52);
    expect(r.value).toBeLessThanOrEqual(53);
    expect(codes(r)).toEqual([]);
  });
  it("a reading below 0 is flagged SITREACH_BELOW_TAPE_START and kept as it was read, not clamped to 0", () => {
    state.boxZeroCm = -20; // a scale laid 43 cm too low: the fingertips then read below the 0 cm start of the tape
    try {
      const r = score(good({ reach: slowReach(10) }));
      expect(r.valid).toBe(true);
      expect(r.value).toBeLessThan(0);
      expect(codes(r)).toContain("SITREACH_BELOW_TAPE_START");
    } finally {
      delete state.boxZeroCm;
    }
  });
  it("the 23 cm mark moved by the assessor (here 30): the reading is amber SITREACH_ZERO_MARK_CHANGED, never silently accepted", () => {
    state.boxZeroCm = 30;
    try {
      const r = score(good());
      expect(r.confidence).toBe("AMBER");
      expect(codes(r)).toEqual(["SITREACH_ZERO_MARK_CHANGED"]);
    } finally {
      delete state.boxZeroCm;
    }
  });
  it("the heel not seen (the zero reference would be the ankle): amber SITREACH_HEEL_LINE_UNVERIFIED", () => {
    const r = score(good({ heelLine: false }));
    expect(r.confidence).toBe("AMBER");
    expect(codes(r)).toEqual(["SITREACH_HEEL_LINE_UNVERIFIED"]);
  });
});

describe("every reason names its numbers and is in both languages", () => {
  it("lists several reasons at once, each complete", () => {
    const r = score(
      good({ asym: null, tipOffset: null, palm: null, foot: null, otherKnee: false, heelLine: false, heelGap: null }),
      null,
      {},
    );
    expect(r.confidence).toBe("AMBER");
    expect(codes(r)).toEqual(
      expect.arrayContaining([
        "SITREACH_NO_REFERENCE",
        "SITREACH_HANDS_UNVERIFIED",
        "SITREACH_PALMS_UNVERIFIED",
        "SITREACH_TOES_UNVERIFIED",
        "SITREACH_KNEE_UNVERIFIED",
        "SITREACH_HEEL_LINE_UNVERIFIED",
        "SITREACH_V_HEEL_GAP_UNVERIFIED",
      ]),
    );
  });
  it("the checks that were read are in the audit, as codes and numbers (no display text)", () => {
    const r = score(good());
    const a = r.audit.find((/** @type {any} */ x) => x.code === "AUDIT_SITREACH_CHECKS");
    expect(a).toBeDefined();
    expect(Object.keys(a.params).sort()).toEqual([
      "bounceCycles",
      "fingertipCm",
      "footDeg",
      "heelGapCm",
      "palmTilt",
      "peakSpeed",
    ]);
  });
});
