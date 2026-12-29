// Plain live cues on the sit-up screen (UX minimum, owner decision 8 Dec 2026): words instead of angles; the numbers
// in a panel.
import { describe, it, expect } from "vitest";
import { situpLiveCue, situpNumbersText, SITUP_CUES } from "@src/tests/sit-ups/liveCues.js";

describe("sit-up live cue: one short plain word for the frame", () => {
  it("knees too straight comes first, even in the middle of a rep", () => {
    expect(situpLiveCue({ postureOk: true, kneeOver: true, isSupineFlat: true })).toBe("KEEP_KNEES_BENT");
    expect(situpLiveCue({ postureOk: true, kneeOver: true, isCurledUp: true })).toBe("KEEP_KNEES_BENT");
  });
  it("flat on the back: curl up; curled up: go down; in between (rising or lowering): no cue, never a wrong word mid-rep", () => {
    expect(situpLiveCue({ postureOk: true, isSupineFlat: true })).toBe("CURL_UP");
    expect(situpLiveCue({ postureOk: true, isCurledUp: true })).toBe("GO_DOWN");
    expect(situpLiveCue({ postureOk: true })).toBeNull();
  });
  it("no person in the picture: no cue", () => {
    expect(situpLiveCue({ postureOk: false, kneeOver: true })).toBeNull();
    expect(situpLiveCue(/** @type {any} */ (null))).toBeNull();
  });
  it("every cue has English and Hindi text and shows no angle", () => {
    for (const c of Object.values(SITUP_CUES)) {
      expect(c.en.length).toBeGreaterThan(2);
      expect(c.hi.length).toBeGreaterThan(2);
      expect(c.en + c.hi).not.toMatch(/[0-9°]/);
    }
  });
});

describe("the numbers panel keeps the angles", () => {
  it("knee and torso with the limit; a hyphen for a number not read", () => {
    expect(situpNumbersText({ kneeDeg: 95.4, torsoDeg: 40.2 }, 90)).toBe("Knee 95° (bend to 90° or less) · Torso 40°");
    expect(situpNumbersText({}, 90)).toBe("Knee - (bend to 90° or less) · Torso -");
    expect(situpNumbersText({ kneeDeg: 95.4, torsoDeg: 40.2 }, 90, "hi")).toMatch(/घुटना 95°.*धड़ 40°/);
  });
});
