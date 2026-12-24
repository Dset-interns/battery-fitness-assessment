// The vertical jump's own modules (src/tests/vjump), moved out of the page on 25 Dec 2026: one frame, one recording, the guide of a recording and the saved clip.
// Synthetic skeleton and frames only (tests/helpers/gen.js, e2e/helpers/fakePose.mjs). The scoring itself is tested through the page in tests/vertical_jump*.test.js.
import { describe, it, expect, vi } from "vitest";
import { jumpFrame } from "@src/tests/vjump/jumpFrame.js";
import { jumpAttemptResult } from "@src/tests/vjump/jumpResult.js";
import { jumpFromClip, gyroCalStore } from "@src/tests/vjump/jumpClip.js";
import { newJumpRun, stepJumpRun } from "@src/tests/vjump/jumpRun.js";
import { jumpSample } from "@src/core/jumpGuide.js";
import { jumpFrames } from "../helpers/gen.js";
import { jumpScenario, e2eJumpLandmarks } from "../../e2e/helpers/fakePose.mjs";

const W = 720, H = 1280, PX = 3, t = (/** @type {string} */ en) => en;
const sc = jumpScenario({ statureCm: 160, pxPerCm: PX, sideOn: true, armAt: 2, armDur: 0.6, dipAt: 5.5, dipDur: 0.4, dipDepthCm: 14, upDur: 0.25, riseCm: 35, absorbDepthCm: 8, absorbDur: 0.5, jitterPx: 0 });
const lmAt = (/** @type {number} */ s, i = 0) => /** @type {any} */ (e2eJumpLandmarks(sc, s, W, H, i));
const reason = { code: "NO_TAPE_REFERENCE_AGE", params: { cm: 160 } };

const ref = { refHeightCm: 160, refHeightReason: reason, heelsDownChecked: true };

describe("one frame", () => {
  it("reads the raised hand and side-on, and refuses a body that is not whole", () => {
    expect(jumpFrame(lmAt(0), W, H, t)).toMatchObject({ postureOk: true, armUp: false, tipY: null });
    expect(jumpFrame(lmAt(4), W, H, t)).toMatchObject({ postureOk: true, armUp: true, sideOn: true });
    const cut = lmAt(4); cut[27].visibility = 0.1;
    expect(jumpFrame(cut, W, H, t)).toMatchObject({ postureOk: false, gate: "GATE_FULL_BODY" });
  });
});

describe("one recording", () => {
  it("a 0.5 s flight is about 30.7 cm; without a scale it is amber with the reason the page gives", () => {
    const ok = /** @type {any} */ (jumpFrames({})), a = /** @type {any} */ (jumpAttemptResult(ok, { calib: { cmPerPx: 0.25 }, ...ref }));
    expect(Math.abs(a.value - 30.7)).toBeLessThan(2); expect(a.confidence).toBe("GREEN");
    expect(jumpAttemptResult(ok, { calib: null, ...ref })).toMatchObject({ confidence: "AMBER", reasons: [reason] });
  });
  it("a rejection is a code, for the page to say", () => { expect(jumpAttemptResult(/** @type {any} */ (jumpFrames({ armUpSec: 0 })), { calib: { cmPerPx: 0.25 }, ...ref })).toEqual({ reject: "VJ_NO_STANDING_REACH" }); });
});

/** The guide run over the scripted jump, 30 pictures a second. */
function wholeRun() {
  const run = newJumpRun(5000), frames = [], changes = [];
  for (let i = 0; i < 330; i++) {
    const at = i * 1000 / 30, lm = lmAt(at / 1000, i); frames.push({ t: at, lm, camY: 0, camOk: true });
    const r = stepJumpRun(run, jumpSample(lm, W, H), 5000 + at, { cmPerPx: 1 / PX, recStartedAt: 5000 }); if (r.changed) changes.push(r.phase);
  }
  return { run, frames, changes };
}

describe("the guide of a recording, and the clip read again", () => {
  const { run, frames, changes } = wholeRun();
  it("goes through the steps once, in order, and notes when each began", () => {
    expect(changes).toEqual(["side", "arm", "hold", "jump", "landed", "done"]);
    expect(run.phases.map(p => p[0].split(":")[0]).filter((p, i, a) => p !== a[i - 1])).toEqual(changes); expect(run.log).toHaveLength(330);
    const m = run.marks; expect(m.start).toBe(5000);
    expect([m.arm, m.hold, m.jump, m.landed].every((v, i, a) => v !== null && (i === 0 || v > /** @type {number} */ (a[i - 1])))).toBe(true);
  });
  const clip = { frames, W, H, durationMs: 11000, window: null };
  const opts = { openMs: 1, marks: run.marks, tilt: [], gyroCal: gyroCalStore({ getItem: () => null, setItem() {} }, () => {}), refHeightCm: 160, pictureShifted: false };
  it("measures the scripted 35 cm rise within 1 cm with a scale, and says why without one", () => {
    const J = jumpFromClip(clip, { ...opts, scale: { cmPerPx: 1 / PX } });
    expect(J.reject).toBeNull(); expect(Math.abs(/** @type {any} */ (J.result).value - 35)).toBeLessThan(1); expect(J.note.shakeSrc).toBe("background"); expect(J.log).toHaveLength(330);
    expect(/** @type {any} */ (jumpFromClip(clip, { ...opts, scale: null }).result)).toMatchObject({ confidence: "AMBER" });
  });
  it("a clip with no jump is a rejection with its numbers kept", () => {
    const J = jumpFromClip({ ...clip, frames: frames.slice(0, 150) }, { ...opts, scale: { cmPerPx: 1 / PX } });
    expect(J.result).toBeNull(); expect(J.reject && J.reject.code).toMatch(/^VJ_/); expect(J.note.trace.t).toHaveLength(150);
  });
});

describe("the saved tilt fit", () => {
  it("comes back for 30 days, and a storage that fails is reported, not thrown", () => {
    /** @type {Record<string, string>} */ const box = {}; const err = vi.fn();
    const s = gyroCalStore({ getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = v; } }, err);
    expect(s.load()).toBeNull(); s.save({ lagMs: 20 }); expect(s.load()).toMatchObject({ lagMs: 20 });
    const k = Object.keys(box)[0]; box[k] = JSON.stringify({ lagMs: 20, at: Date.now() - 31 * 864e5 }); expect(s.load()).toBeNull();
    box[k] = "{"; expect(s.load()).toBeNull(); expect(err).toHaveBeenCalledWith("GYRO_CAL_READ_FAILED", expect.any(String));
    gyroCalStore({ getItem: () => null, setItem() { throw new Error("full"); } }, err).save({}); expect(err).toHaveBeenCalledWith("GYRO_CAL_SAVE_FAILED", "full");
  });
});
