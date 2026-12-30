// The vertical jump's own modules (src/tests/vertical-jump), moved out of the page on 25 Dec 2026: one frame, one
// recording, the guide of a recording and the saved clip.
// Synthetic skeleton and frames only (tests/helpers/gen.js, e2e/helpers/fakePose.mjs). The scoring itself is tested
// through the page in tests/vertical_jump*.test.js.
import { describe, it, expect, vi } from "vitest";
import { renderReason } from "@src/scoring/reasons.js";
import { jumpFrame } from "@src/tests/vertical-jump/frame.js";
import { jumpAttemptResult } from "@src/tests/vertical-jump/result.js";
import { recordedPitch, jumpFromClip, standTimes, gyroCalStore } from "@src/tests/vertical-jump/read.js";
import { newJumpRun, stepJumpRun, lookDue, liveScale } from "@src/tests/vertical-jump/run.js";
import { jumpSample } from "@src/tests/vertical-jump/sample.js";
import { jumpFrames } from "../../helpers/gen.js";
import { jumpScenario, e2eJumpLandmarks } from "../../../e2e/helpers/fakePose.mjs";

const W = 720,
  H = 1280,
  PX = 3,
  t = (/** @type {string} */ en) => en;
const sc = jumpScenario({
  fPx: 1e6, // from far away: one scale for the whole picture
  statureCm: 160,
  pxPerCm: PX,
  sideOn: true,
  armAt: 2,
  armDur: 0.6,
  dipAt: 7.5,
  dipDur: 0.4,
  dipDepthCm: 14,
  upDur: 0.25,
  riseCm: 35,
  absorbDepthCm: 8,
  absorbDur: 0.5,
  jitterPx: 0,
});
const lmAt = (/** @type {number} */ s, i = 0) => /** @type {any} */ (e2eJumpLandmarks(sc, s, W, H, i));
const reason = { code: "NO_TAPE_REFERENCE_AGE", params: { cm: 160 } };

const ref = { refHeightCm: 160, refHeightReason: reason, heelsDownChecked: true };

describe("one frame", () => {
  it("reads the raised hand and side-on, and refuses a body that is not whole", () => {
    expect(jumpFrame(lmAt(0), W, H, t)).toMatchObject({ postureOk: true, armUp: false, tipY: null });
    expect(jumpFrame(lmAt(4), W, H, t)).toMatchObject({ postureOk: true, armUp: true, sideOn: true });
    const cut = lmAt(4);
    cut[27].visibility = 0.1;
    expect(jumpFrame(cut, W, H, t)).toMatchObject({ postureOk: false, gate: "GATE_FULL_BODY" });
  });
});

describe("one recording", () => {
  it("a 0.5 s flight is about 30.7 cm; without a scale it is amber with the reason the page gives", () => {
    const ok = /** @type {any} */ (jumpFrames({})),
      a = /** @type {any} */ (jumpAttemptResult(ok, { calib: { cmPerPx: 0.25 }, ...ref }));
    expect(Math.abs(a.value - 30.7)).toBeLessThan(2);
    expect(a.confidence).toBe("GREEN");
    expect(jumpAttemptResult(ok, { calib: null, ...ref })).toMatchObject({ confidence: "AMBER", reasons: [reason] });
  });
  it("a rejection is a code, for the page to say", () => {
    expect(
      jumpAttemptResult(/** @type {any} */ (jumpFrames({ armUpSec: 0 })), { calib: { cmPerPx: 0.25 }, ...ref }),
    ).toEqual({ reject: "VJ_NO_STANDING_REACH" });
  });
});

/** The guide run over the scripted jump, 30 pictures a second. */
function wholeRun() {
  const run = newJumpRun(5000),
    frames = [],
    changes = [];
  for (let i = 0; i < 390; i++) {
    const at = (i * 1000) / 30,
      lm = lmAt(at / 1000, i);
    frames.push({ t: at, lm, camY: 0, camOk: true });
    const r = stepJumpRun(run, jumpSample(lm, W, H), 5000 + at, { cmPerPx: 1 / PX, recStartedAt: 5000 });
    if (r.changed) changes.push(r.phase);
  }
  return { run, frames, changes };
}

const { run, frames, changes } = wholeRun();
const clip = { frames, W, H, durationMs: 13000, window: null };
const opts = {
  openMs: 1,
  marks: run.marks,
  tilt: [],
  gyroCal: gyroCalStore({ getItem: () => null, setItem() {} }, () => {}),
  refHeightCm: 160,
  pictureShifted: false,
};

describe("the guide of a recording, and the clip read again", () => {
  it("goes through the steps once, in order, and notes when each began", () => {
    expect(changes).toEqual(["side", "arm", "hold", "jump", "landed", "done"]);
    expect(run.phases.map(p => p[0].split(":")[0]).filter((p, i, a) => p !== a[i - 1])).toEqual(changes);
    expect(run.log).toHaveLength(390);
    const m = run.marks;
    expect(m.start).toBe(5000);
    expect(
      [m.arm, m.hold, m.jump, m.landed].every(
        (v, i, a) => v !== null && (i === 0 || v > /** @type {number} */ (a[i - 1])),
      ),
    ).toBe(true);
  });
  it("measures the scripted 35 cm rise within 1 cm with a scale, and says why without one", () => {
    const J = jumpFromClip(clip, { ...opts, scale: { cmPerPx: 1 / PX } });
    expect(J.reject).toBeNull();
    expect(Math.abs(/** @type {any} */ (J.result).value - 35)).toBeLessThan(1);
    expect(J.note.shakeSrc).toBe("background");
    expect(J.log).toHaveLength(390);
    expect(/** @type {any} */ (jumpFromClip(clip, { ...opts, scale: null }).result)).toMatchObject({
      confidence: "AMBER",
    });
  });
  it("a clip with no jump is a rejection with its numbers kept", () => {
    const J = jumpFromClip({ ...clip, frames: frames.slice(0, 150) }, { ...opts, scale: { cmPerPx: 1 / PX } });
    expect(J.result).toBeNull();
    expect(J.reject && J.reject.code).toMatch(/^VJ_/);
    expect(J.note.trace.t).toHaveLength(150);
  });
});

describe("sized by the height", () => {
  it("the athlete stands straight first; both lines follow; the live size comes from standing", () => {
    const run = newJumpRun(0),
      seen = [];
    for (let i = 0; i < 390; i++) {
      const at = (i * 1000) / 30;
      if (!lookDue(run, at)) continue;
      const s = jumpSample(lmAt(at / 1000, i), W, H),
        cm = liveScale(run, s, 160) ?? 0.3,
        r = stepJumpRun(run, s, at, { cmPerPx: cm, recStartedAt: 0, standFirst: true });
      if (r.changed) seen.push(r.phase);
    }
    expect(seen).toEqual(["side", "arm", "hold", "jump", "landed", "done"]);
    expect(run.log.length).toBeLessThan(140);
    const m = /** @type {any} */ (run.marks);
    expect(m.stand).toBeGreaterThanOrEqual(1000);
    expect(m.stand).toBeLessThan(m.hold);
    const gap = (Number(run.line1) - Number(run.line2)) / PX;
    expect(Math.abs(gap - 35)).toBeLessThan(4);
  });
  it("an arm that is up already, or a body cut off by the picture, does not count as standing", () => {
    const go = (/** @type {(s: any) => any} */ f) => {
      const run = newJumpRun(0);
      let r = /** @type {any} */ (null);
      for (let i = 0; i < 60; i++)
        r = stepJumpRun(run, f(jumpSample(lmAt(0.5, i), W, H)), i * 33, {
          cmPerPx: 1 / PX,
          recStartedAt: 0,
          standFirst: true,
        });
      return r;
    };
    expect(go(s => s).phase).toBe("arm");
    expect(go(s => ({ ...s, armUp: true }))).toMatchObject({ phase: "side", why: "down" });
    expect(go(s => ({ ...s, whole: false }))).toMatchObject({ phase: "side", why: "whole" });
  });
  it("the size is read only where the athlete then reached: not while walking in from the phone", () => {
    const near = Array.from({ length: 10 }, (_, i) => ({
        t: -400 + i * 30,
        lm: lmAt(0, i).map((/** @type {any} */ p) => ({ ...p, y: p.y * 1.03 })),
      })),
      straight = [...near, ...frames].map(f => ({
        ...f,
        lm: f.lm.map((/** @type {any} */ p, /** @type {number} */ i) =>
          i === 25 || i === 26
            ? { ...p, x: (f.lm[i - 2].x + f.lm[i + 2].x) / 2, y: (f.lm[i - 2].y + f.lm[i + 2].y) / 2 }
            : p,
        ),
      })), // the drawn figure stands with bent knees
      t = standTimes(straight, W, H, { heightCm: 160, untilMs: 7000 });
    expect(t.length).toBeGreaterThanOrEqual(3);
    expect(t.every(x => x >= 0)).toBe(true);
    expect(standTimes(frames, W, H, { heightCm: 160, untilMs: 7000 })).toEqual([]); // bent knees: not standing straight
    expect(standTimes([], W, H, { heightCm: 160, untilMs: 1 })).toEqual([]);
  });
  it("the hand lines are checked by the time in the air: together no points lost, far apart amber, not read no points; bent knees play no part", () => {
    const J = (/** @type {any} */ c) =>
        /** @type {any} */ (jumpFromClip(c, { ...opts, scale: { cmPerPx: 1 / PX }, heightMeasured: true, tiltDeg: 0 })),
      codes = (/** @type {any} */ j) => j.result.reasons.map((/** @type {any} */ r) => r.code);
    const second = (/** @type {any} */ j) =>
      j.result.proof.filter((/** @type {any} */ p) => /^VJ_AIR/.test(p.why.code))[0];
    const plain = J(clip),
      change = (/** @type {(lm: any, up: boolean) => any} */ f) => ({
        ...clip,
        frames: frames.map(x => ({ ...x, lm: f(x.lm, x.t > 8000 && x.t < 9000) })),
      });
    expect(plain.note.gravity.ok).toBe(true);
    expect(Math.abs(second(plain).used)).toBeLessThan(0.5);
    expect(codes(plain)).not.toContain("CROSS_CHECK_DISAGREE");
    const tucked = J(
      change((lm, up) =>
        lm.map((/** @type {any} */ p, /** @type {number} */ i) =>
          up && i >= 25 ? { ...p, y: p.y - (lm[27].y < 0.9 ? (8 * PX) / H : 0) } : p,
        ),
      ),
    );
    expect(tucked.result.value).toBe(plain.result.value);
    expect(codes(tucked)).not.toContain("VJ_AIR_DISAGREE");
    const high = J(
      change((lm, up) =>
        lm.map((/** @type {any} */ p, /** @type {number} */ i) =>
          up && [16, 18, 20, 22].includes(i) ? { ...p, y: p.y - (14 * PX) / H } : p,
        ),
      ),
    );
    expect(codes(high)).toContain("VJ_AIR_DISAGREE");
    const noFeet = J({ ...clip, frames: frames.map(x => (x.t > 8000 && x.t < 8230 ? { ...x, lm: null } : x)) });
    expect(second(noFeet)).toMatchObject({ used: NaN, why: { code: "VJ_AIR_NOT_READ" } });
  });
  it("every check hands over what happened, in words with their numbers in, for when it comes close to its limit", () => {
    const J = /** @type {any} */ (
        jumpFromClip(clip, { ...opts, scale: null, stands: [], heightMeasured: true, tiltDeg: 0 })
      ),
      whys = J.result.proof.map((/** @type {any} */ p) => p.why);
    expect(whys.length).toBeGreaterThanOrEqual(2);
    for (const w of whys)
      for (const lang of /** @type {const} */ (["en", "hi"])) {
        const t = renderReason(w, lang);
        expect(t).toMatch(lang === "en" ? /\d.*Next time/ : /\d.*अगली बार/);
        expect(t).not.toMatch(/[–{}]/);
      }
  });
  it("no sure size: amber with its reason, never silent; the time in the air is kept beside it", () => {
    const J = jumpFromClip(clip, { ...opts, scale: null, stands: [], heightMeasured: true, tiltDeg: 0 });
    expect(/** @type {any} */ (J.result).reasons.map((/** @type {any} */ r) => r.code)).toContain("VJ_SIZE_UNSURE");
    expect(J.note.gravity).toMatchObject({ ok: expect.any(Boolean), frames: expect.any(Number) });
  });
});

describe("the saved tilt fit", () => {
  it("comes back for 30 days, and a storage that fails is reported, not thrown", () => {
    /** @type {Record<string, string>} */ const box = {};
    const err = vi.fn();
    const s = gyroCalStore(
      {
        getItem: k => box[k] ?? null,
        setItem: (k, v) => {
          box[k] = v;
        },
      },
      err,
    );
    expect(s.load()).toBeNull();
    s.save({ lagMs: 20 });
    expect(s.load()).toMatchObject({ lagMs: 20 });
    const k = Object.keys(box)[0];
    box[k] = JSON.stringify({ lagMs: 20, at: Date.now() - 31 * 864e5 });
    expect(s.load()).toBeNull();
    box[k] = "{";
    expect(s.load()).toBeNull();
    expect(err).toHaveBeenCalledWith("GYRO_CAL_READ_FAILED", expect.any(String));
    gyroCalStore(
      {
        getItem: () => null,
        setItem() {
          throw new Error("full");
        },
      },
      err,
    ).save({});
    expect(err).toHaveBeenCalledWith("GYRO_CAL_SAVE_FAILED", "full");
  });
});

describe("how far the phone leaned", () => {
  const stand = Array.from({ length: 20 }, (_, i) => ({ t: 1000 + i * 100, pitch: 1.5 }));
  it("is what it was while the jump was filmed, not what it is once the phone is picked up", () => {
    expect(
      recordedPitch([...stand, { t: 3300, pitch: -76.8 }, { t: 3400, pitch: -76.8 }], { fromMs: 900, toMs: 3500 }, 0),
    ).toBe(1.5);
  });
  it("a phone that stands still sends nothing new: the last reading before, or the one at the start; unknown stays unknown", () => {
    expect(recordedPitch([{ t: 10, pitch: 2 }], { fromMs: 900, toMs: 3500 }, 0)).toBe(2);
    expect(recordedPitch([], { fromMs: 900, toMs: 3500 }, -3)).toBe(-3);
    expect(recordedPitch([], null)).toBeNull();
  });
});
