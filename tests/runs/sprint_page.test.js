// The 30 m run and the shuttle through the page's computeAttemptResult, and the wiring of the pose reading near the
// finish (C48).
import { appText } from "../helpers/source.js";
import { renderReason } from "@src/scoring/reasons.js";
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../helpers/legacy.js";
import { present } from "../helpers/narrow.js";
import { motionFrames, shuttleAt, withPose, overrunAt, linearTorso } from "../helpers/gen.js";

const page = appText();
const TRACK = { startX: 0.1, finishX: 0.9 };
const ATH = { id: 1, age: 16, gender: "M" };
/** @typedef {import("@src/shared/types.js").Result & { legs?: number[] }} AttemptResult */
/** @typedef {import("@src/shared/types.js").MotionFrame} MotionFrame */
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => {
  L = loadLegacy({ ...(await moduleGlobals()), t: tEn, state: { lang: "en", athletes: [], results: {}, calib: {} } });
});
const T30 = { key: "sprint_30m", number: 7, attempts: 1, unit: "s", mode: "AI" };
/**
 * The page's scorer, typed by what these tests read from its result.
 * @param {unknown[]} args
 * @returns {AttemptResult}
 */
const compute = (...args) => L.computeAttemptResult(...args);
/** @param {boolean} pose */
const run30 = pose => {
  const f = motionFrames({ seconds: 10, at: overrunAt({ T: 5, lead: 0.02 }) });
  return ok(pose ? withPose(f, { torsoAt: linearTorso({ T: 5 }), from: 6200, to: 7700 }) : f);
};
const calib = { trackLines: TRACK };
/** @param {MotionFrame[]} fr */
const ok = fr => fr.map(f => ({ postureOk: true, ...f })); // the capture loop marks every motion record usable

describe("30 m result", () => {
  it("is green and says the finish was read from the torso when the pose was read at the line", () => {
    const r = compute(T30, ATH, run30(true), 30, calib);
    expect(r.valid).toBe(true);
    expect(r.confidence).toBe("GREEN");
    expect(present(r.method).code).toBe("METHOD_SPRINT_TORSO");
    expect(r.reasons).toEqual([]);
    expect(present(r.audit.find(a => a.code === "FINISH_FROM_POSE")).valid).toBe(true);
    expect(Math.abs(present(r.value) - 5)).toBeLessThan(0.1);
  });
  it("is capped at amber, with the reason, when the pose was not read: the motion centre stands in", () => {
    const r = compute(T30, ATH, run30(false), 30, calib);
    expect(r.valid).toBe(true);
    expect(r.confidence).toBe("AMBER");
    expect(present(r.method).code).toBe("METHOD_SPRINT_MOTION");
    expect(r.reasons.map((/** @type {{code: string}} */ x) => x.code)).toEqual(["FINISH_FROM_MOTION_CENTRE"]);
    expect(present(r.audit.find(a => a.code === "FINISH_FROM_MOTION_CENTRE")).valid).toBe(false);
    expect(renderReason(r.reasons[0], "en")).toMatch(/motion centre, not the torso, because .*capped at amber/);
  });
  it("a picture that froze during the run is said, and never green; the same run without the freeze is green", () => {
    const all = run30(true),
      a = all.find(f => f.t > 3000),
      t0 = present(a).t;
    const froze = compute(
        T30,
        ATH,
        all.filter(f => f.t <= t0 || f.t >= t0 + 430),
        30,
        calib,
      ),
      code = "TIMING_PICTURE_FROZE";
    expect(froze.confidence).toBe("AMBER");
    const why = present(froze.reasons.find((/** @type {{code: string}} */ x) => x.code === code));
    expect(renderReason(why, "en")).toMatch(/froze for 0\.\d s during the run/);
    const short = compute(
      T30,
      ATH,
      all.filter(f => f.t <= t0 || f.t >= t0 + 150),
      30,
      calib,
    );
    expect(
      short.reasons.map((/** @type {{code: string}} */ x) => x.code),
      "a short gap is no freeze",
    ).not.toContain(code);
  });
  it("the torso time is later than the motion time by the lead of the motion centre, so the two differ in the result", () => {
    const a = present(compute(T30, ATH, run30(true), 30, calib).value),
      b = present(compute(T30, ATH, run30(false), 30, calib).value);
    expect(a).toBeGreaterThan(b + 0.08);
  });
});

describe("shuttle result", () => {
  const TS = { key: "shuttle_run", number: 8, attempts: 1, unit: "s", mode: "AI" };
  it("carries the four legs and reports the finish source in the audit", () => {
    const r = compute(TS, ATH, ok(motionFrames({ seconds: 17, at: shuttleAt({ leg: 2.7 }) })), 30, calib);
    expect(r.valid).toBe(true);
    expect(r.legs).toHaveLength(4);
    expect(r.audit.find(a => a.code.startsWith("FINISH_FROM_"))).toBeDefined();
    expect(r.reasons.map((/** @type {{code: string}} */ x) => x.code)).toContain("SHUTTLE_LINES_UNVERIFIED");
    expect(r.confidence).toBe("AMBER");
  });
});

describe("page wiring", () => {
  it("reads the pose only when the live loop says the athlete is near the line, and only in the 30 m run and the shuttle", () => {
    expect(page).toMatch(
      /if \(!torsoFinish \|\| !poseForFinish \|\| !linesOk\(\)\) return null; if \(isShuttle && shuttleLengths < 3\) return null;/,
    );
    expect(page).toMatch(/wantPose\(recordedFrames, lineX, dir\)/);
    expect(page).toMatch(/torsoFinish = test\.key === "sprint_30m" \|\| test\.key === "shuttle_run"/);
  });
  it("loads the pose model in the background for those two runs, and logs when it is unavailable instead of failing the run", () => {
    expect(page).toMatch(
      /if \(torsoFinish\) ensureMediaPipeLoaded\(test\.key\)\.then\(\(\) => \{ finishPoseLoaded = true; \}, err => logEvent\("warn", "POSE_FINISH_UNAVAILABLE"/,
    );
  });
  it("runs the pose model for the first time between takes, never in one: its first run can hold the page for seconds", () => {
    expect(page).toMatch(/if \(torsoFinish && !isRecording\) warmFinishPose\(now\)/);
    expect(page.match(/poseForFinish = true/g), "only the warm-up lets the pose be read near the finish").toHaveLength(
      1,
    );
  });
  it("records the torso x on the frame, so the analysers need no second data path", () => {
    expect(page).toMatch(/rec\.tx = tx/);
  });
});
