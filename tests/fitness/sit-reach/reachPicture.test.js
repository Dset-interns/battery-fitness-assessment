// Sit and reach from three drawn pictures: every place of the scale, where the phone stands, and the score
// (src/tests/sit-reach/handAndHeels.js, pictureResult.js).
import { describe, it, expect } from "vitest";
import { floorFrom, onFloor } from "@src/vision/ray.js";
import { scoreReachPicture, PICTURE_GAP_WIDE_CM, PICTURE_GAP_FOUL_CM } from "@src/tests/sit-reach/pictureResult.js";
import { sitReachRules } from "@src/protocol/sitReach.js";
import { CAM, F, H, NEAR, W, off, read } from "../../helpers/reachScene.js";

describe("the reach from three pictures", () => {
  it("the phone's height comes from the standing person", () => {
    expect(read({ past: 0 }).floor.camH).toBeCloseTo(CAM, 1);
  });
  it.each([-26, -15, -8, -3, 0, 3, 8, 15, 27])(
    "every place of the scale from -3 to 50 cm is read within 1.5 cm, the heels 30 cm apart: nothing is hidden (%i)",
    past => {
      expect(off({ past })).toBeLessThan(NEAR);
      expect(Math.abs((read({ past }).r?.gapCm ?? NaN) - 30)).toBeLessThan(1.5);
    },
  );
  it("sitting 30 cm nearer to the phone than one stood, or farther, changes nothing", () => {
    for (const z of [185, 245]) expect(off({ past: -10, z }), `${z}`).toBeLessThan(NEAR);
  });
  it("a phone that leans up or down", () => {
    for (const pitch of [-6, 0, 6]) expect(off({ past: 5, pitch }), `${pitch}`).toBeLessThan(NEAR);
  });
  it("a phone that moved a few pixels is put back", () => {
    const q = read({ past: -10, dx: 5 });
    expect(q.s.x).toBe(5);
    expect(Math.abs((q.r?.cm ?? NaN) + 10)).toBeLessThan(1);
  });
  it("the floor: over the horizon there is none; without a height or a tilt there is no size", () => {
    const f = read({ past: 0 }).floor;
    expect(onFloor({ x: 540, y: 200 }, f)).toBeNull();
    const o = {
      heightCm: 153,
      head: { x: 540, y: 700 },
      toes: { x: 540, y: 1500 },
      pitchUpDeg: 0,
      rollDeg: 0,
      fPx: F,
      w: W,
      h: H,
    };
    expect(floorFrom({ ...o, heightCm: 0 })).toBeNull();
    expect(floorFrom({ ...o, pitchUpDeg: NaN })).toBeNull();
    expect(floorFrom({ ...o, toes: { x: 540, y: 600 } })).toBeNull();
  });
});

describe("its score", () => {
  const ctx = { rules: sitReachRules(), heightMeasured: true, tiltKnown: true, setupConfirmed: true, holdMs: 2000 },
    pic = {
      ok: /** @type {const} */ (true),
      cm: -14.2,
      spreadCm: 0.4,
      gapCm: 34,
      unevenCm: 0.5,
      feetMovedCm: 0.5,
      seen: 5,
      of: 5,
    };
  const codes = (/** @type {any} */ r) => (r.reject ? r.reject.code : r.reasons.map((/** @type {any} */ x) => x.code));
  it("the heel line is 23", () => {
    expect(scoreReachPicture(pic, ctx)).toMatchObject({ value: 8.8, confidence: "GREEN", reasons: [] });
  });
  it("what was not checked or not certain makes it amber, with the reason", () => {
    expect(codes(scoreReachPicture(pic, { ...ctx, heightMeasured: false }))).toEqual(["SITREACH_NO_REFERENCE"]);
    expect(codes(scoreReachPicture(pic, { ...ctx, tiltKnown: false }))).toEqual(["PHONE_TILT_UNKNOWN"]);
    expect(codes(scoreReachPicture(pic, { ...ctx, setupConfirmed: false }))).toEqual(["SITREACH_NOT_WATCHED"]);
    expect(codes(scoreReachPicture({ ...pic, feetMovedCm: 6 }, ctx))).toEqual(["SITREACH_FEET_MOVED"]);
    expect(codes(scoreReachPicture({ ...pic, unevenCm: 5 }, ctx))).toEqual(["SITREACH_HANDS_UNEVEN"]);
    expect(codes(scoreReachPicture({ ...pic, spreadCm: 3 }, ctx))).toEqual(["SITREACH_PICTURES_DIFFER"]);
    expect(codes(scoreReachPicture({ ...pic, gapCm: PICTURE_GAP_WIDE_CM + 1 }, ctx))).toEqual(["SITREACH_HEELS_WIDE"]);
  });
  it("past the ends of the scale: capped at 53, kept under 0, both amber", () => {
    expect(scoreReachPicture({ ...pic, cm: 34 }, ctx)).toMatchObject({ value: 53, confidence: "AMBER" });
    expect(codes(scoreReachPicture({ ...pic, cm: -26 }, ctx))).toEqual(["SITREACH_BELOW_TAPE_START"]);
  });
  it("very wide feet and a picture that was not read are refused", () => {
    expect(codes(scoreReachPicture({ ...pic, gapCm: PICTURE_GAP_FOUL_CM + 1 }, ctx))).toBe("SITREACH_HEELS_TOO_WIDE");
    for (const [why, code] of /** @type {const} */ ([
      ["size", "SITREACH_STAND_NOT_READ"],
      ["sit", "SITREACH_SIT_NOT_READ"],
      ["heels", "SITREACH_HEELS_NOT_READ"],
      ["hand", "SITREACH_HAND_NOT_READ"],
      ["turned", "SITREACH_TURNED"],
      ["moved", "SITREACH_PHONE_MOVED"],
    ]))
      expect(codes(scoreReachPicture({ ok: false, why }, ctx))).toBe(code);
  });
});
