// The body scale of the broad jump (src/vision/bodyScale.js): the steadiest straight stand of the recording, and the
// comparison with the sheet's scale. Synthetic numbers only.
import { describe, it, expect } from "vitest";
import {
  standingStaturePx,
  compareScales,
  pickBroadScale,
  BODY_STILL_MS,
  BJ_SCALE_HEIGHT_DISAGREE,
} from "@src/vision/bodyScale.js";

/** frames at 30 fps for `s` seconds: the height in pixels and the knee angle as functions of the time (ms) */
const clip = (
  /** @type {number} */ s,
  /** @type {(t: number) => number|null} */ px,
  /** @type {(t: number) => number} */ knee = () => 175,
) =>
  Array.from({ length: Math.round(s * 30) }, (_, i) => {
    const t = (i * 1000) / 30;
    return { t, staturePx: px(t), kneeDeg: knee(t) };
  });

describe("standingStaturePx: the athlete standing still and straight", () => {
  it("2 s standing at 600 px: found, 600 px", () => {
    const r = standingStaturePx(
      clip(2, () => 600),
      Infinity,
    );
    expect(r?.px).toBe(600);
    expect(r && r.toT - r.fromT).toBeGreaterThanOrEqual(0.9 * BODY_STILL_MS);
  });
  it("only 1 s of standing: not enough", () => {
    expect(
      standingStaturePx(
        clip(1, () => 600),
        Infinity,
      ),
    ).toBeNull();
  });
  it("knees bent (a crouch) is not a stand", () => {
    expect(
      standingStaturePx(
        clip(
          3,
          () => 600,
          () => 120,
        ),
        Infinity,
      ),
    ).toBeNull();
  });
  it("the height wavering 5 percent is not still", () => {
    expect(
      standingStaturePx(
        clip(3, t => 600 + 15 * Math.sin(t / 100)),
        Infinity,
      ),
    ).toBeNull();
  });
  it("a crouch and a jump after 2 s of standing: the stand before is used, not the jump", () => {
    const r = standingStaturePx(
      clip(
        4,
        t => (t < 2000 ? 600 : 540 + 30 * Math.sin(t / 50)),
        t => (t < 2000 ? 175 : 110),
      ),
      Infinity,
    );
    expect(r?.px).toBe(600);
    expect(r && r.toT).toBeLessThan(2000);
  });
  it("frames from the take-off on are not used", () => {
    expect(
      standingStaturePx(
        clip(3, () => 600),
        1000,
      ),
    ).toBeNull();
  });
  it("missing readings (head not seen) are skipped, but a long gap breaks the stand", () => {
    expect(
      standingStaturePx(
        clip(2.5, t => (Math.floor(t / 100) % 3 === 0 ? null : 600)),
        Infinity,
      )?.px,
    ).toBe(600);
    expect(
      standingStaturePx(
        clip(2.5, t => (t > 700 && t < 1500 ? null : 600)),
        Infinity,
      ),
    ).toBeNull(); // 0.7 s before the gap, 1 s after: neither is a stand
  });
});

describe("compareScales", () => {
  it("150 cm over 600 px is 0.25 cm per px; a sheet of 0.25 agrees", () => {
    expect(compareScales({ heightCm: 150, stand: { px: 600 }, sheetCmPerPx: 0.25 })).toEqual({
      bodyCmPerPx: 0.25,
      off: 0,
      agree: true,
    });
  });
  it("just inside and just outside the limit", () => {
    expect(
      compareScales({ heightCm: 150, stand: { px: 600 }, sheetCmPerPx: 0.25 * (1 + BJ_SCALE_HEIGHT_DISAGREE * 0.9) })
        .agree,
    ).toBe(true);
    expect(
      compareScales({ heightCm: 150, stand: { px: 600 }, sheetCmPerPx: 0.25 * (1 + BJ_SCALE_HEIGHT_DISAGREE * 1.1) })
        .agree,
    ).toBe(false);
  });
  it("no height, no stand or no sheet: nothing to compare", () => {
    expect(compareScales({ heightCm: null, stand: { px: 600 }, sheetCmPerPx: 0.25 }).agree).toBeNull();
    expect(compareScales({ heightCm: 150, stand: null, sheetCmPerPx: 0.25 }).bodyCmPerPx).toBeNull();
    expect(compareScales({ heightCm: 150, stand: { px: 600 }, sheetCmPerPx: null })).toEqual({
      bodyCmPerPx: 0.25,
      off: null,
      agree: null,
    });
  });
});

describe("pickBroadScale: the athlete's height or the A4 sheet, chosen by the assessor", () => {
  const base = { bodyCmPerPx: 0.25, sheetCmPerPx: 0.26, legCmPerPx: 0.3, heightGreen: true };
  it("height: the body scale, green only if the Height result was green", () => {
    expect(pickBroadScale({ ...base, mode: "height" })).toEqual({
      cmPerPx: 0.25,
      source: "body",
      codes: [],
      greenScale: true,
    });
    expect(pickBroadScale({ ...base, mode: "height", heightGreen: false })).toEqual({
      cmPerPx: 0.25,
      source: "body",
      codes: ["BJ_SCALE_HEIGHT_AMBER"],
      greenScale: false,
    });
  });
  it("height with no body scale: the sheet, then the leg, both amber with BJ_SCALE_HEIGHT_MISSING", () => {
    expect(pickBroadScale({ ...base, mode: "height", bodyCmPerPx: null })).toEqual({
      cmPerPx: 0.26,
      source: "sheet",
      codes: ["BJ_SCALE_HEIGHT_MISSING"],
      greenScale: false,
    });
    expect(pickBroadScale({ ...base, mode: "height", bodyCmPerPx: null, sheetCmPerPx: null })).toEqual({
      cmPerPx: 0.3,
      source: "leg",
      codes: ["BJ_SCALE_HEIGHT_MISSING"],
      greenScale: false,
    });
  });
  it("a4: the sheet (green allowed), then the body, then the leg (as before)", () => {
    expect(pickBroadScale({ ...base, mode: "a4" })).toMatchObject({ cmPerPx: 0.26, source: "sheet", greenScale: true });
    expect(pickBroadScale({ ...base, mode: "a4", sheetCmPerPx: null })).toMatchObject({
      cmPerPx: 0.25,
      source: "body",
      greenScale: false,
    });
    expect(pickBroadScale({ ...base, mode: "a4", sheetCmPerPx: null, bodyCmPerPx: null })).toMatchObject({
      cmPerPx: 0.3,
      source: "leg",
      greenScale: false,
    });
  });
});
