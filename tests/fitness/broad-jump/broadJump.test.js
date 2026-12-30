// The Standing Broad Jump take-off line, from the KHOJ handbook (Test 5): "The athlete stands behind a line marked on
// the ground",
// "The measurement is taken from take- off line to the nearest point of contact on the landing (back of the heels)".
// Pure functions on synthetic numbers. No camera, no footage.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  BJ_TOE_OVER_LINE_REJECT_CM,
  BJ_LINE_MAX_OFFSET_CM,
  BJ_MIN_FOOT_SEEN_SHARE,
  resolveTakeOffLine,
  takeOffShift,
  seenShare,
  assessTakeOffLine,
  nearToeAtTakeOff,
  BJ_NEAR_FOOT_MIN_Z_GAP,
} from "@src/tests/broad-jump/takeOffLine.js";
import { CAMERA_MOVE_MAX_FRACTION } from "@src/vision/calibration.js";

const CM = 0.25; // cm per pixel
const codes = (/** @type {{reasons: Array<{code: string}>}} */ a) => a.reasons.map(r => r.code);
/**
 * A line at x = 400 px, an athlete jumping to the right (dir +1), toe `toeBehind` cm behind the line, heel landing
 * at 1000 px.
 */
const base = (/** @type {Record<string, unknown>} */ o = {}) =>
  assessTakeOffLine({
    line: { status: "ok", xPx: 400 },
    dir: 1,
    startToeX: 400 - 8 / CM,
    nearToeX: "startToeX" in o ? /** @type {number} */ (o.startToeX) : 400 - 8 / CM,
    landHeelX: 1000,
    cmPerPx: CM,
    toesSeen: true,
    heelsSeen: true,
    ...o,
  });

describe('KHOJ Test 5: "The measurement is taken from take-off line to the nearest point of contact on the landing (back of the heels)"', () => {
  it("the distance is the line to the rear heel: (1000 - 400) px at 0.25 cm per px is 150 cm", () => {
    const a = base();
    expect([a.measuredFrom, a.distanceCm, a.foul, codes(a)]).toEqual(["line", 150, null, []]);
  });
  it("not from the athlete's toe: the toe 8 cm behind the line and the toe 1 cm behind it give the same distance", () => {
    expect(base({ startToeX: 400 - 8 / CM }).distanceCm).toBe(base({ startToeX: 400 - 1 / CM }).distanceCm);
  });
  it("jumping to the left is the same measurement, mirrored", () => {
    const a = assessTakeOffLine({
      line: { status: "ok", xPx: 600 },
      dir: -1,
      startToeX: 600 + 8 / CM,
      landHeelX: 0,
      cmPerPx: CM,
      toesSeen: true,
      heelsSeen: true,
    });
    expect([a.measuredFrom, a.distanceCm, a.foul]).toEqual(["line", 150, null]);
  });
  it("mirroring the whole scene gives the same answer, and so does sliding it along the picture (property)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 100, max: 600, noNaN: true }),
        fc.double({ min: 40, max: 160, noNaN: true }),
        fc.double({ min: -300, max: 300, noNaN: true }),
        (lineX, behindPx, slide) => {
          const heel = lineX + 500,
            toe = lineX - behindPx;
          const a = assessTakeOffLine({
            line: { status: "ok", xPx: lineX },
            dir: 1,
            startToeX: toe,
            landHeelX: heel,
            cmPerPx: CM,
            toesSeen: true,
            heelsSeen: true,
          });
          const m = assessTakeOffLine({
            line: { status: "ok", xPx: -lineX },
            dir: -1,
            startToeX: -toe,
            landHeelX: -heel,
            cmPerPx: CM,
            toesSeen: true,
            heelsSeen: true,
          });
          const s = assessTakeOffLine({
            line: { status: "ok", xPx: lineX + slide },
            dir: 1,
            startToeX: toe + slide,
            landHeelX: heel + slide,
            cmPerPx: CM,
            toesSeen: true,
            heelsSeen: true,
          });
          return (
            Math.abs(a.distanceCm - m.distanceCm) < 1e-6 &&
            Math.abs(a.distanceCm - s.distanceCm) < 1e-6 &&
            a.measuredFrom === "line"
          );
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('KHOJ Test 5: "The athlete stands behind a line marked on the ground": a toe over the line at take-off is rejected', () => {
  it("a lead toe clearly over the line is a foul with the distance it was over", () => {
    const a = base({ startToeX: 400 + 10 / CM });
    expect(a.foul).toEqual({ code: "BJ_TOE_OVER_LINE", params: { cm: 10 } });
  });
  it("a toe exactly at the line is not over it", () => {
    expect(base({ startToeX: 400 }).foul).toBeNull();
  });
  it("a toe over the line by no more than the pose error allowed is not rejected: amber with the reason and the distance, since a foul cannot be told from an error", () => {
    const a = base({ startToeX: 400 + BJ_TOE_OVER_LINE_REJECT_CM / CM });
    expect([a.foul, codes(a), a.reasons[0].params, a.measuredFrom]).toEqual([
      null,
      ["BJ_TOE_NEAR_LINE"],
      { cm: BJ_TOE_OVER_LINE_REJECT_CM, tolCm: BJ_TOE_OVER_LINE_REJECT_CM },
      "line",
    ]);
  });
  it("just past that allowance it is a foul", () => {
    expect(base({ startToeX: 400 + (BJ_TOE_OVER_LINE_REJECT_CM + 0.5) / CM }).foul?.code).toBe("BJ_TOE_OVER_LINE");
  });
  it("works to the left as well (the lead toe is the leftmost)", () => {
    const a = assessTakeOffLine({
      line: { status: "ok", xPx: 600 },
      dir: -1,
      startToeX: 600 - 10 / CM,
      nearToeX: 600 - 10 / CM,
      landHeelX: 0,
      cmPerPx: CM,
      toesSeen: true,
      heelsSeen: true,
    });
    expect(a.foul?.code).toBe("BJ_TOE_OVER_LINE");
  });
  it("a line that is far from the athlete (over the allowed offset either way) is not a take-off line for this athlete: amber, measured from the toe, never a foul", () => {
    for (const startToeX of [400 + (BJ_LINE_MAX_OFFSET_CM + 5) / CM, 400 - (BJ_LINE_MAX_OFFSET_CM + 5) / CM]) {
      const a = base({ startToeX });
      expect([a.foul, a.measuredFrom, codes(a)]).toEqual([null, "toe", ["TAKEOFF_LINE_UNVERIFIED"]]);
    }
  });
});

describe("the foul is judged on the camera-side toe only: the far foot is further from the lens, so its toe is displaced along the picture", () => {
  const farOver = (/** @type {number} */ cm) => 400 + cm / CM;
  it("the camera-side toe behind the line and the far toe 10 cm over it on the picture: no foul, amber BJ_FAR_TOE_OVER_LINE with the distance", () => {
    const a = base({ startToeX: farOver(10), nearToeX: 400 - 8 / CM });
    expect([a.foul, codes(a), a.reasons[0].params, a.measuredFrom]).toEqual([
      null,
      ["BJ_FAR_TOE_OVER_LINE"],
      { cm: 10 },
      "line",
    ]);
  });
  it("the camera-side toe 10 cm over the line is the foul, whatever the far toe reads", () => {
    for (const startToeX of [farOver(10), farOver(30), 400 - 8 / CM]) {
      expect(base({ startToeX, nearToeX: farOver(10) }).foul).toEqual({ code: "BJ_TOE_OVER_LINE", params: { cm: 10 } });
    }
  });
  it("the camera-side toe not seen (only the far toe read): never a foul, amber BJ_TOE_NOT_SEEN, and the far toe over the line is said too", () => {
    const a = base({ startToeX: farOver(50), nearToeX: null });
    expect([a.foul, codes(a)]).toEqual([null, ["BJ_FAR_TOE_OVER_LINE", "BJ_TOE_NOT_SEEN"]]);
  });
  it("no camera-side toe given at all is the same as not seen: a missing value never makes a foul", () => {
    const a = assessTakeOffLine({
      line: { status: "ok", xPx: 400 },
      dir: 1,
      startToeX: farOver(50),
      landHeelX: 1000,
      cmPerPx: CM,
      toesSeen: true,
      heelsSeen: true,
    });
    expect(a.foul).toBeNull();
  });
  it("the camera-side toe within the pose allowance and the far toe also over: one amber reason, the near-line one", () => {
    expect(codes(base({ startToeX: farOver(2), nearToeX: farOver(2) }))).toEqual(["BJ_TOE_NEAR_LINE"]);
  });
  it("mirrored, jumping to the left: the far toe over the line is amber, the camera-side toe over it is the foul", () => {
    const mk = (/** @type {number} */ startToeX, /** @type {number} */ nearToeX) =>
      assessTakeOffLine({
        line: { status: "ok", xPx: 600 },
        dir: -1,
        startToeX,
        nearToeX,
        landHeelX: 0,
        cmPerPx: CM,
        toesSeen: true,
        heelsSeen: true,
      });
    expect([mk(600 - 10 / CM, 600 + 8 / CM).foul, codes(mk(600 - 10 / CM, 600 + 8 / CM))]).toEqual([
      null,
      ["BJ_FAR_TOE_OVER_LINE"],
    ]);
    expect(mk(600 - 10 / CM, 600 - 10 / CM).foul?.code).toBe("BJ_TOE_OVER_LINE");
  });
  it("property: with the camera-side toe on or behind the line there is never a foul, wherever the far toe reads", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -60, max: 0, noNaN: true }),
        fc.double({ min: -60, max: 60, noNaN: true }),
        (nearCm, farCm) => {
          return (
            base({ startToeX: Math.max(400 + nearCm / CM, 400 + farCm / CM), nearToeX: 400 + nearCm / CM }).foul ===
            null
          );
        },
      ),
    );
  });
});

describe("the camera-side foot at take-off: chosen once for the attempt by depth, visibility only as a tie-break (T-G1)", () => {
  /**
   * A frame with both toes. zL/zR: depth of each foot (smaller = nearer the camera); visL/visR: how well each was
   * seen.
   */
  const fr = (/** @type {Record<string, unknown>} */ o = {}) => ({
    toeLX: 100,
    toeRX: 130,
    toeLSeen: true,
    toeRSeen: true,
    footZL: -0.1,
    footZR: 0.1,
    footVisL: 0.9,
    footVisR: 0.9,
    ...o,
  });
  const many = (/** @type {number} */ n, /** @type {(i: number) => Record<string, unknown>} */ f) =>
    Array.from({ length: n }, (_, i) => fr(f(i)));
  it("the foot with the smaller depth (nearer the camera) is the camera-side foot: its toe, the median over the frames", () => {
    expect(nearToeAtTakeOff(many(12, () => ({})))).toMatchObject({ x: 100, seen: true, side: "L" });
    expect(nearToeAtTakeOff(many(12, () => ({ footZL: 0.1, footZR: -0.1 })))).toMatchObject({
      x: 130,
      seen: true,
      side: "R",
    });
  });
  it("feet close together with the visibility alternating frame by frame: the same foot all through, so no switch and no foul", () => {
    const frames = many(12, i => ({ footVisL: i % 2 ? 0.95 : 0.4, footVisR: i % 2 ? 0.4 : 0.95 }));
    const a = nearToeAtTakeOff(frames);
    expect([a.side, a.x]).toEqual(["L", 100]);
    // the far toe (R, 130 px = 7.5 cm further than L at 0.25 cm/px) reads over the line, the camera-side toe is
    // behind it: amber, never a foul
    const r = assessTakeOffLine({
      line: { status: "ok", xPx: 120 },
      dir: 1,
      startToeX: 130,
      nearToeX: a.x,
      landHeelX: 1000,
      cmPerPx: CM,
      toesSeen: true,
      heelsSeen: true,
    });
    expect([r.foul, r.reasons.map(x => x.code)]).toEqual([null, ["BJ_FAR_TOE_OVER_LINE"]]);
  });
  it("the same, on the tie path: depths 0.02 apart (under the limit) and the visibility alternating in runs: one foot, the better seen over the window, wherever the runs fall", () => {
    const mk = (/** @type {number} */ shift) =>
      many(12, i => ({
        footZL: 0.0,
        footZR: 0.02,
        footVisL: (i + shift) % 3 ? 0.95 : 0.3,
        footVisR: (i + shift) % 3 ? 0.3 : 0.95,
      }));
    expect([0, 1, 2].map(k => nearToeAtTakeOff(mk(k)).side)).toEqual(["L", "L", "L"]);
  });
  it("the limit itself: a gap of exactly BJ_NEAR_FOOT_MIN_Z_GAP is told by depth, a gap just under it by visibility", () => {
    const at = (/** @type {number} */ gap) =>
      nearToeAtTakeOff(many(12, () => ({ footZL: 0, footZR: gap, footVisL: 0.3, footVisR: 0.95 }))).side;
    expect([at(BJ_NEAR_FOOT_MIN_Z_GAP), at(BJ_NEAR_FOOT_MIN_Z_GAP - 0.001)]).toEqual(["L", "R"]);
  });
  it("a depth read in frames where that toe was not seen is not used (an occluded foot has a guessed depth)", () => {
    // R is the nearer foot by its guessed depth, but R's toe is seen in none of the frames: depth of L alone cannot
    // decide, so visibility does (L)
    const a = nearToeAtTakeOff(many(12, () => ({ toeRSeen: false, footZR: -0.5, footVisL: 0.9, footVisR: 0.4 })));
    expect(a.side).toBe("L");
  });
  it("depths too close to tell (within the tie limit): the better-seen foot over the frames, once, not frame by frame", () => {
    const frames = many(12, i => ({
      footZL: 0.0,
      footZR: BJ_NEAR_FOOT_MIN_Z_GAP / 2,
      footVisL: i < 4 ? 0.95 : 0.5,
      footVisR: i < 4 ? 0.5 : 0.95,
    }));
    expect(nearToeAtTakeOff(frames).side).toBe("R");
  });
  it("one decision for the whole window: the depth of a few noisy frames does not move it", () => {
    const frames = many(12, i => (i === 5 ? { footZL: 0.3, footZR: -0.3 } : {}));
    expect(nearToeAtTakeOff(frames).side).toBe("L");
  });
  it("a depth that was not read for a foot (null or absent) falls back to the visibility; neither known: the left foot, deterministically", () => {
    expect(nearToeAtTakeOff(many(12, () => ({ footZL: null, footVisL: 0.5, footVisR: 0.9 }))).side).toBe("R");
    expect(
      nearToeAtTakeOff(
        many(12, () => ({ footZL: undefined, footZR: undefined, footVisL: undefined, footVisR: undefined })),
      ).side,
    ).toBe("L");
  });
  it("the chosen foot's toe has to be read in at least half of the frames, else not seen and no value", () => {
    expect(nearToeAtTakeOff(many(12, i => ({ toeLSeen: i < 6 })))).toMatchObject({ x: 100, seen: true, side: "L" });
    expect(nearToeAtTakeOff(many(12, i => ({ toeLSeen: i < 5 })))).toMatchObject({ x: null, seen: false, side: "L" });
  });
  it("frames from an older build, with none of these fields, and no frames: not seen, never a value", () => {
    expect(nearToeAtTakeOff([{}, {}])).toMatchObject({ x: null, seen: false, side: "L" });
    expect(nearToeAtTakeOff([])).toMatchObject({ x: null, seen: false, side: null });
  });
  it("property: whatever the visibility does, the side depends only on depth when the depths differ by more than the tie limit", () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true })), {
          minLength: 12,
          maxLength: 12,
        }),
        vis => {
          const frames = vis.map(([l, r]) => fr({ footVisL: l, footVisR: r }));
          return nearToeAtTakeOff(frames).side === "L";
        },
      ),
    );
  });
});

describe("can't verify, so amber with a reason: the line not set, not trusted, or the toes and heels not seen", () => {
  it("line not set: measured from the toe, amber with TAKEOFF_LINE_NOT_SET", () => {
    const a = base({ line: { status: "not_set", xPx: null } });
    expect([a.measuredFrom, a.foul, codes(a)]).toEqual(["toe", null, ["TAKEOFF_LINE_NOT_SET"]]);
    expect(a.distanceCm).toBeCloseTo((1000 - (400 - 8 / CM)) * CM, 6);
  });
  it("line set but the picture moved or could not be compared: measured from the toe, amber with TAKEOFF_LINE_UNVERIFIED", () => {
    const a = base({ line: { status: "unverified", xPx: null } });
    expect([a.measuredFrom, a.foul, codes(a)]).toEqual(["toe", null, ["TAKEOFF_LINE_UNVERIFIED"]]);
  });
  it("toes not seen before take-off: the foul check cannot be done, so amber with BJ_TOE_NOT_SEEN, and never a foul even when the stand-in point is over the line", () => {
    const a = base({ toesSeen: false, startToeX: 400 + 50 / CM });
    expect([a.foul, codes(a), a.measuredFrom, a.distanceCm]).toEqual([null, ["BJ_TOE_NOT_SEEN"], "line", 150]);
  });
  it("toes not seen and no line: the ankle stands in for the toe, and both reasons are given", () => {
    expect(codes(base({ toesSeen: false, line: { status: "not_set", xPx: null } }))).toEqual([
      "TAKEOFF_LINE_NOT_SET",
      "BJ_TOE_NOT_SEEN",
    ]);
  });
  it("heels not seen at landing: the ankle stood in for the heel, amber with BJ_HEEL_NOT_SEEN", () => {
    expect(codes(base({ heelsSeen: false }))).toEqual(["BJ_HEEL_NOT_SEEN"]);
  });
  it("every reason that carries a number carries it", () => {
    const a = base({ startToeX: 400 + 2 / CM });
    expect(a.reasons[0].params).toEqual({ cm: 2, tolCm: BJ_TOE_OVER_LINE_REJECT_CM });
  });
});

describe("resolving the tapped line on the picture of the first recorded frame", () => {
  const W = 1280;
  it("no tapped line: not set", () => {
    expect(
      resolveTakeOffLine({ xFrac: null, shift: { x: 0, y: 0, okx: true, oky: true }, w: 256, h: 144, frameW: W }),
    ).toEqual({ status: "not_set", xPx: null });
  });
  it("a line with no way to compare the picture (no saved picture, or too little texture to measure a shift) is unverified", () => {
    expect(resolveTakeOffLine({ xFrac: 0.4, shift: null, w: 256, h: 144, frameW: W }).status).toBe("unverified");
    expect(
      resolveTakeOffLine({ xFrac: 0.4, shift: { x: 0, y: 0, okx: false, oky: true }, w: 256, h: 144, frameW: W })
        .status,
    ).toBe("unverified");
  });
  it("a picture that has moved by more than the camera-moved limit is unverified: the line is no longer where it was tapped", () => {
    const px = Math.ceil(CAMERA_MOVE_MAX_FRACTION * 256) + 1;
    expect(
      resolveTakeOffLine({ xFrac: 0.4, shift: { x: px, y: 0, okx: true, oky: true }, w: 256, h: 144, frameW: W })
        .status,
    ).toBe("unverified");
    expect(
      resolveTakeOffLine({ xFrac: 0.4, shift: { x: 0, y: px, okx: true, oky: true }, w: 256, h: 144, frameW: W })
        .status,
    ).toBe("unverified");
  });
  it("a small shift moves the line with the picture: 0.4 of 1280 px plus a shift of 2 of 256 analysis pixels is 512 + 10 px", () => {
    expect(
      resolveTakeOffLine({ xFrac: 0.4, shift: { x: 2, y: 0, okx: true, oky: true }, w: 256, h: 144, frameW: W }),
    ).toEqual({ status: "ok", xPx: 522 });
  });
  it("a vertical shift that could not be measured does not matter for a vertical line", () => {
    expect(
      resolveTakeOffLine({ xFrac: 0.4, shift: { x: 0, y: 0, okx: true, oky: false }, w: 256, h: 144, frameW: W }),
    ).toEqual({ status: "ok", xPx: 512 });
  });
});

describe("how much of the take-off and landing the feet were seen", () => {
  it("is the share of frames that carry the flag true; null with no frames", () => {
    expect(seenShare([{ hasToes: true }, { hasToes: true }, { hasToes: false }, {}], "hasToes")).toBe(0.5);
    expect(seenShare([], "hasToes")).toBeNull();
  });
  it("the share needed is half the frames, own design value to tune", () => {
    expect(BJ_MIN_FOOT_SEEN_SHARE).toBe(0.5);
  });
});

describe("a profile that measures from the toe (no take-off line): the line is not looked for", () => {
  it("no line given and the toes not seen: no foul is possible; the line-not-set reason is dropped by the page for this profile, the toe-not-seen reason stays", () => {
    const a = assessTakeOffLine({
      line: null,
      dir: 1,
      startToeX: 100,
      landHeelX: 400,
      cmPerPx: 0.25,
      toesSeen: false,
      heelsSeen: true,
    });
    expect([a.foul, a.measuredFrom, a.reasons.map(r => r.code)]).toEqual([
      null,
      "toe",
      ["TAKEOFF_LINE_NOT_SET", "BJ_TOE_NOT_SEEN"],
    ]);
  });
});

describe("takeOffShift: a phone that stands still is seen to stand still", () => {
  const w = 256,
    h = 144;
  /**
   * A drawn scene, shifted sideways by dx, brighter by add, with noise of +-n.
   * @param {number} dx
   * @param {{add?: number, n?: number, amp?: number, block?: boolean}} [o]
   */
  const scene = (dx, { add = 0, n = 0, amp = 24, block = false } = {}) => {
    const g = new Uint8Array(w * h);
    let r = 7;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        r = (r * 1103515245 + 12345 + dx * 31) & 0x7fffffff;
        const u = x - dx;
        g[y * w + x] = Math.max(
          0,
          Math.min(
            255,
            Math.round(
              110 +
                add +
                amp * Math.sin(u / 7.5) +
                amp * Math.sin(u / 22.6 + 1) +
                amp * Math.sin(y / 6) +
                (n ? ((r / 0x7fffffff) * 2 - 1) * n : 0) +
                (block && x > 100 && x < 130 ? 80 : 0),
            ),
          ),
        );
      }
    return { g, w, h };
  };
  const line = (/** @type {any} */ a, /** @type {any} */ b) =>
    resolveTakeOffLine({ xFrac: 0.4, shift: takeOffShift(a, b), w, h, frameW: 1280 });
  it("the same picture: the line is where it was set, not unverified", () => {
    expect(line(scene(0), scene(0))).toEqual({ status: "ok", xPx: 512 });
  });
  it("the same place with camera noise, other light, or a person in front", () => {
    for (const o of [{ n: 12 }, { add: 15 }, { n: 8, add: -10, block: true }]) {
      const r = line(scene(0), scene(0, o));
      expect(r.status, JSON.stringify(o)).toBe("ok");
      expect(Math.abs(Number(r.xPx) - 512)).toBeLessThan(3);
    }
  });
  it("a small shift moves the line with the picture; a large one is unverified, either way", () => {
    for (const dx of [-3, 3]) {
      const r = line(scene(0), scene(dx));
      expect(r.status).toBe("ok");
      expect(Math.abs(Number(r.xPx) - (512 + dx * 5))).toBeLessThan(3);
    }
    for (const dx of [-12, 12]) expect(line(scene(0), scene(dx)).status).toBe("unverified");
  });
  it("a plain picture says nothing about a move, also with noise: unverified", () => {
    expect(line(scene(0, { amp: 0 }), scene(0, { amp: 0 })).status).toBe("unverified");
    expect(line(scene(0, { amp: 0, n: 3 }), scene(5, { amp: 0, n: 3 })).status).toBe("unverified");
  });
});
