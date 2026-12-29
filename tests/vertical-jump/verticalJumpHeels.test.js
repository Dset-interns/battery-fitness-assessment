// The Standing Vertical Jump checks at the standing reach, from the KHOJ handbook (Test 4): "keeping the dominant arm
// raised and stretched
// completely above the head" and "touch the marked scale ... without raising heels". Pure functions on synthetic
// numbers.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  VJ_HEEL_RAISE_MAX_CM,
  VJ_MIN_STANDING_SEEN_SHARE,
  heelsDownAtStandingReach,
  armVerifiedAtStandingReach,
} from "@src/tests/vertical-jump/measure.js";

const CM = 0.25;
const flat = (/** @type {number} */ n, /** @type {number|null} */ cm) =>
  Array.from({ length: n }, () => ({ heelRaisePx: cm === null ? null : cm / CM }));

describe('KHOJ Test 4: "touch the marked scale ... without raising heels"', () => {
  it("heels flat (1 cm above the toes, which is how a flat foot reads) are down", () => {
    const r = heelsDownAtStandingReach(flat(20, 1), CM);
    expect([r.status, r.raiseCm]).toEqual(["down", 1]);
  });
  it("heels clearly up (10 cm above the toes) are raised, with the height", () => {
    const r = heelsDownAtStandingReach(flat(20, 10), CM);
    expect([r.status, r.raiseCm]).toEqual(["raised", 10]);
  });
  it("exactly at the limit is still down; just over it is raised", () => {
    expect(heelsDownAtStandingReach(flat(9, VJ_HEEL_RAISE_MAX_CM), CM).status).toBe("down");
    expect(heelsDownAtStandingReach(flat(9, VJ_HEEL_RAISE_MAX_CM + 0.1), CM).status).toBe("raised");
  });
  it("one flickering frame in twenty does not change the answer (the median is used)", () => {
    const fr = flat(20, 1);
    fr[7] = { heelRaisePx: 30 / CM };
    expect(heelsDownAtStandingReach(fr, CM).status).toBe("down");
  });
  it("can't verify, so unverified: the heel readings missing in more than half the frames", () => {
    const fr = [...flat(4, 1), ...flat(6, null)];
    const r = heelsDownAtStandingReach(fr, CM);
    expect([r.status, r.raiseCm]).toEqual(["unverified", null]);
    expect(r.seenShare).toBeCloseTo(0.4, 6);
  });
  it("exactly the minimum share of frames with a reading is enough", () => {
    expect(VJ_MIN_STANDING_SEEN_SHARE).toBe(0.5);
    expect(heelsDownAtStandingReach([...flat(5, 1), ...flat(5, null)], CM).status).toBe("down");
  });
  it("no frames, or no usable scale, is unverified, never down", () => {
    expect(heelsDownAtStandingReach([], CM).status).toBe("unverified");
    expect(heelsDownAtStandingReach(flat(10, 1), NaN).status).toBe("unverified");
    expect(heelsDownAtStandingReach([{}, {}], CM).status).toBe("unverified");
  });
  it("is raised exactly when the median reading is over the limit, given enough readings (property)", () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: -3, max: 20, noNaN: true }), { minLength: 3, maxLength: 40 }), cms => {
        const r = heelsDownAtStandingReach(
          cms.map(cm => ({ heelRaisePx: cm / CM })),
          CM,
        );
        const s = [...cms].sort((a, b) => a - b),
          n = s.length,
          med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
        return r.status === (med > VJ_HEEL_RAISE_MAX_CM ? "raised" : "down");
      }),
      { numRuns: 200 },
    );
  });
});

describe('KHOJ Test 4: "dominant arm raised and stretched completely above the head": a hidden elbow cannot confirm a stretched arm', () => {
  it("the elbow seen in most standing-reach frames is verified", () => {
    expect(armVerifiedAtStandingReach(Array.from({ length: 10 }, () => ({ elbowSeen: true })))).toEqual({
      verified: true,
      seenShare: 1,
    });
  });
  it("the elbow hidden in most frames is not verified (the arm counted as straight before, silently)", () => {
    const r = armVerifiedAtStandingReach([
      ...Array.from({ length: 3 }, () => ({ elbowSeen: true })),
      ...Array.from({ length: 7 }, () => ({ elbowSeen: false })),
    ]);
    expect([r.verified, r.seenShare]).toEqual([false, 0.3]);
  });
  it("frames with no elbow flag, or no frames, are not verified", () => {
    expect(armVerifiedAtStandingReach([{}, {}]).verified).toBe(false);
    expect(armVerifiedAtStandingReach([]).verified).toBe(false);
  });
});
