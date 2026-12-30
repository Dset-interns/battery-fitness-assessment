// Height keeps reading the held sheet while it records: a phone that drifts nearer changes the sheet and the student
// together, so the height must not change.
import { appText } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import { liveStep, pinned, freshState, HEIGHT_SMOOTH_N, LOOK_RECORDING_MS } from "@src/vision/sheet/liveA4.js";

const page = appText(),
  F = 940;
const sheet = (/** @type {number} */ d, x = 200) => {
  const px = (29.7 * F) / d;
  return {
    longPx: px,
    mid: { x, y: 700 },
    ends: [
      { x, y: 700 - px / 2 },
      { x, y: 700 + px / 2 },
    ],
    kind: "upright",
    score: 1,
  };
};
const ctx = { w: 720, opticsPx: 130, locking: false, smoothN: HEIGHT_SMOOTH_N };

describe("the sheet while recording", () => {
  it("a phone drifting 6 cm nearer over 10 s: the last reading is right within 1.5 cm; with the sheet read once it is more than 4 cm off", () => {
    let st = {
      .../** @type {any} */ (freshState()),
      lock: { px: sheet(210).longPx, mid: { x: 200, y: 700 }, ends: sheet(210).ends, kind: "upright", pinned: false },
      buf: [sheet(210).longPx],
    };
    let d = 210;
    for (let t = 0; t <= 10000; t += LOOK_RECORDING_MS) {
      d = 210 - (6 * t) / 10000;
      st = liveStep(st, [sheet(d)], ctx).st;
    }
    const bodyPx = (152 * F) / d;
    expect(Math.abs((bodyPx * 29.7) / st.lock.px - 152)).toBeLessThan(1.5);
    expect((bodyPx * 29.7) / sheet(210).longPx - 152).toBeGreaterThan(4);
  });
  it("another shape never takes over, and a sheet marked by hand is not lost", () => {
    let st = /** @type {any} */ (pinned(sheet(210)));
    for (let k = 0; k < 6; k++) st = liveStep(st, [sheet(260, 500)], ctx).st;
    expect(st.lock.mid.x).toBe(200);
    st = { ...st, lock: { ...st.lock, pinned: false } };
    for (let k = 0; k < 6; k++) st = liveStep(st, [sheet(260, 500)], ctx).st;
    expect(st.lock.mid.x).toBe(200);
  });
  it("the page does this for Height only, and makes no new lock while recording", () => {
    expect(page).toMatch(
      /if \(test\.key !== "height" \|\| \(isRecording && \(!liveSt\.lock \|\| liveSt\.lock\.pinned\)\)/,
    );
    expect(page).toMatch(/locking: !isRecording/);
    expect(page).toMatch(/if \(!isRecording\) calibMoved\[test\.key\] = false;/);
  });
});
