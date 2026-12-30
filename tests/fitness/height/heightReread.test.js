// The second reading of a Height recording against the live one (src/tests/height/reread.js). Numbers only.
import { describe, it, expect } from "vitest";
import { judgeReread, withReread, REREAD_GREEN_CM, REREAD_MAX_CM, SHEET_LOOKS_MIN } from "@src/tests/height/reread.js";
import { applyMeter } from "@src/scoring/confidenceMeter.js";
import { rejectionClass } from "@src/protocol/rejections.js";
import { CATALOGUE } from "@src/scoring/reasons.js";
import { linesHeight } from "@src/tests/height/pictureLines.js";

const W = 720,
  H = 1280,
  TOP = 446,
  FLOOR = 1057;
const sheet = (px = 106.2, x = 340, wide = px / Math.SQRT2) => ({
  px,
  ends: [
    { x, y: 658 - px / 2 },
    { x, y: 658 + px / 2 },
  ],
  corners: [
    { x: x - wide / 2, y: 658 - px / 2 },
    { x: x + wide / 2, y: 658 - px / 2 },
    { x: x + wide / 2, y: 658 + px / 2 },
    { x: x - wide / 2, y: 658 + px / 2 },
  ],
});
const looks = (/** @type {(i: number) => any} */ f = () => ({}), n = 20) =>
  Array.from({ length: n }, (_, i) => ({ stands: true, topY: TOP, heelX: 440, sheet: sheet(), ...f(i) }));
const straight = { turn: 0, lean: 0, edges: 6, error: 0.004 };
const reread = (/** @type {any} */ o = {}) => ({
  looks: looks(),
  ground: { y: FLOOR },
  halves: [{ y: FLOOR }, { y: FLOOR }],
  turn: straight,
  W,
  H,
  readMs: 1,
  ...o,
});
const VALUE = /** @type {any} */ (
  linesHeight({
    topY: TOP,
    groundY: FLOOR,
    refPx: 106.2,
    refCm: 29.7,
    ends: sheet().ends,
    pitch0: 0,
    pitchNow: 0,
    W,
    H,
  })
).cm;
const live = (/** @type {number} */ add = 0) => ({ value: VALUE + add, groundY: FLOOR, pitchUp: 0, refCm: 29.7 });
const codes = (/** @type {any} */ j) => j.reasons.map((/** @type {any} */ r) => r.code);
const base = {
  valid: true,
  value: VALUE,
  confidence: "GREEN",
  reasons: [],
  proof: [
    { row: /** @type {"second"} */ ("second"), used: 0.1 },
    { row: /** @type {"phone"} */ ("phone"), used: 0.2 },
  ],
};

describe("Height: the second reading", () => {
  it("agrees in everything: nothing against it, still green", () => {
    const j = judgeReread(reread(), live());
    expect([j.reject, codes(j), j.note.ok]).toEqual([null, [], true]);
    const m = /** @type {any} */ (applyMeter(withReread(base, j), "height"));
    expect([m.confidence, m.meter.score]).toEqual(["GREEN", 100]);
  });
  it("the wrong green of 27 Dec 2026 (167.5 cm): the phone was turned 4 degrees, not saved", () => {
    const j = judgeReread(
      reread({ looks: looks(() => ({ sheet: sheet(106.2, 347), heelX: 540 })), turn: { ...straight, turn: 0.0703 } }),
      live(),
    );
    expect(j.reject?.code).toBe("HEIGHT_PHONE_TURNED");
    expect(j.note.turnCm).toBeGreaterThan(2);
  });
  it("turned a little: amber; the same turn with the sheet close beside the athlete: no harm", () => {
    expect(
      codes(
        judgeReread(
          reread({ looks: looks(() => ({ sheet: sheet(106.2, 240) })), turn: { ...straight, turn: 0.04 } }),
          live(),
        ),
      ),
    ).toEqual(["HEIGHT_PHONE_TURNED_LITTLE"]);
    expect(
      codes(
        judgeReread(
          reread({ looks: looks(() => ({ sheet: sheet(106.2, 400) })), turn: { ...straight, turn: 0.04 } }),
          live(),
        ),
      ),
    ).toEqual([]);
  });
  it("turn not seen: amber when the sheet is far from the athlete, not when it is close", () => {
    expect(codes(judgeReread(reread({ turn: null }), live()))).toEqual(["HEIGHT_TURN_UNKNOWN"]);
    expect(
      codes(judgeReread(reread({ turn: null, looks: looks(() => ({ sheet: sheet(106.2, 400) })) }), live())),
    ).toEqual([]);
  });
  it("the two readings apart: amber over the green limit, not saved over the largest", () => {
    expect(codes(judgeReread(reread(), live(REREAD_GREEN_CM + 0.1)))).toEqual(["HEIGHT_REREAD_DIFFERS"]);
    expect(judgeReread(reread(), live(-REREAD_MAX_CM - 0.1)).reject?.code).toBe("HEIGHT_REREAD_MISMATCH");
  });
  it("the sheet: seen too seldom, changing its length, or not the shape of an A4", () => {
    expect(
      codes(judgeReread(reread({ looks: looks(i => (i < SHEET_LOOKS_MIN - 1 ? {} : { sheet: null })) }), live())),
    ).toEqual(["HEIGHT_SHEET_NOT_SEEN"]);
    expect(
      codes(judgeReread(reread({ looks: looks(i => ({ sheet: sheet(i % 2 ? 105.4 : 107) })) }), live())),
    ).toContain("HEIGHT_SHEET_VARIES");
    expect(
      judgeReread(reread({ looks: looks(() => ({ sheet: sheet(106.2, 340, 106.2 / 1.36) })) }), live()).reject?.code,
    ).toBe("HEIGHT_SHEET_WRONG");
  });
  it("the ground line: not found, or at another place in the second half", () => {
    expect(codes(judgeReread(reread({ ground: null, halves: [null, null] }), live()))).toEqual([
      "HEIGHT_GROUND_UNSURE",
    ]);
    expect(codes(judgeReread(reread({ halves: [{ y: FLOOR }, { y: FLOOR + 5 }] }), live()))).toEqual([
      "HEIGHT_GROUND_UNSURE",
    ]);
  });
  it("the athlete at the edge of the picture: amber", () => {
    expect(
      codes(judgeReread(reread({ looks: looks(() => ({ heelX: 94, sheet: sheet(106.2, 150) })) }), live())),
    ).toEqual(["HEIGHT_NEAR_EDGE"]);
  });
  it("too few pictures of the athlete: said so, and never green", () => {
    const j = judgeReread(reread({ looks: looks(i => ({ stands: i < 3 })) }), live());
    expect(codes(j)).toEqual(["HEIGHT_CLIP_NOT_READ"]);
    expect(applyMeter(withReread(base, j), "height").confidence).toBe("AMBER");
  });
  it("any single doubt is enough for amber, and the three refusals use up no attempt", () => {
    for (const [c, e] of Object.entries(CATALOGUE))
      if (/^HEIGHT_(CLIP_NOT|SHEET_NOT|SHEET_VAR|GROUND_UN|REREAD_DIF|PHONE_TURNED_L|TURN_UN|NEAR_E)/.test(c)) {
        expect(e.kind).toBe("reason");
        expect(applyMeter(withReread(base, { reasons: [{ code: c }], proof: [] }), "height").confidence, c).toBe(
          "AMBER",
        );
      }
    for (const c of ["HEIGHT_SHEET_WRONG", "HEIGHT_REREAD_MISMATCH", "HEIGHT_PHONE_TURNED"])
      expect(rejectionClass(c)).toEqual({ class: "technical", known: true });
  });
});
