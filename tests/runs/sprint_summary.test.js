// The numbers tools/validation/sprint_check.mjs prints, from synthetic frame records (no clip, no person).
import { describe, it, expect } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { summarise, agreementOverClips } from "../../tools/validation/sprintSummary.mjs";
import { present } from "../helpers/narrow.js";
import { motionFrames, withPose, overrunAt, linearTorso, shuttleAt } from "../helpers/gen.js";

const LINES = { startX: 0.1, finishX: 0.9 };
/** @param {boolean} pose */
const clip = pose => {
  const f = motionFrames({ seconds: 10, at: overrunAt({ T: 5, lead: 0.02 }) });
  return pose ? withPose(f, { torsoAt: linearTorso({ T: 5 }), from: 6200, to: 7700 }) : f;
};

describe("summarise", () => {
  it("reports the torso time, the motion-only time and the error of each against the truth", () => {
    const s = summarise(clip(true), LINES, { truth: 5.0, poseMs: 61.234 });
    expect(s.finish_source).toBe("pose");
    expect(Math.abs(present(s.error_s))).toBeLessThan(0.04);
    expect(s.error_motion_only_s).toBeLessThan(-0.08); // the motion centre leads the torso, so it stops the clock early
    expect(present(s.time_s) - present(s.time_motion_only_s)).toBeGreaterThan(0.08);
    expect(s.pose_frames).toBeGreaterThan(10);
    expect(s.pose_ms).toBe(61.23);
    expect(s.pose_minus_motion_ms).toBeGreaterThan(80);
  });
  it("says the motion centre stood in, and why, when no pose was read; both times are then the same", () => {
    const s = summarise(clip(false), LINES, { truth: 5.0 });
    expect(s.finish_source).toBe("motion");
    expect(s.finish_reason).toBe("no_pose");
    expect(s.time_s).toBe(s.time_motion_only_s);
    expect(s.finish_note).toMatch(/capped at amber/);
  });
  it("leaves the errors out when there is no truth", () => {
    const s = summarise(clip(true), LINES);
    expect(s.error_s).toBeNull();
    expect(s.error_motion_only_s).toBeNull();
    expect(s.truth_s).toBeNull();
  });
  it("reports why a clip cannot be read instead of numbers", () => {
    const s = summarise(motionFrames({ seconds: 6, at: () => ({ cx: 0.1, active: false }) }), LINES);
    expect(s.error).toBe("nostart");
    expect(s.time_s).toBeUndefined();
  });
  it("gives the four legs for the shuttle", () => {
    const f = motionFrames({ seconds: 17, at: shuttleAt({ leg: 2.7 }) });
    const s = summarise(f, LINES, { shuttle: true, truth: 10.8 });
    expect(s.test).toBe("shuttle_run");
    expect(s.legs_s).toHaveLength(4);
    expect(Math.abs(present(s.error_s))).toBeLessThan(0.1);
  });
  it("holds nothing but numbers and short texts: no frame data leaves the function", () => {
    const s = summarise(clip(true), LINES, { truth: 5 });
    for (const v of Object.values(s)) expect(["number", "string", "object"]).toContain(typeof v);
    expect(JSON.stringify(s).length).toBeLessThan(2000);
  });
});

describe("agreementOverClips", () => {
  it("is the mean absolute error of the app's time and of the motion-only time", () => {
    const a = agreementOverClips([
      { error_s: 0.1, error_motion_only_s: -0.3 },
      { error_s: -0.1, error_motion_only_s: -0.1 },
      { error_s: null, error_motion_only_s: null },
    ]);
    expect(a).toEqual({ clips: 2, mae_s: 0.1, mae_motion_only_s: 0.2 });
  });
  it("is null with no truths", () => {
    expect(agreementOverClips([{ error_s: null }])).toBeNull();
    expect(agreementOverClips([])).toBeNull();
  });
});

describe("the command line", () => {
  const cli = path.resolve(import.meta.dirname, "../../tools/validation/sprint_check.mjs");
  /** @param {string[]} args */
  const run = args => spawnSync("node", [cli, ...args], { encoding: "utf8" });
  it("refuses to run without a clip, with lines outside the frame or too close together, or a bad frame rate", () => {
    for (const args of [
      [],
      ["--video", "x.mp4", "--start", "-1", "--finish", "0.5"],
      ["--video", "x.mp4", "--start", "0.5", "--finish", "0.6"],
      ["--video", "x.mp4", "--start", "0.1", "--finish", "0.9", "--fps", "1"],
      ["--video", "x", "--start", "0.1", "--finish", "0.9", "--model", "big"],
    ]) {
      const r = run(args);
      expect(r.status).toBe(2);
      expect(r.stderr).toMatch(/^sprint_check: /);
    }
  });
  it("names an argument it does not know", () => {
    expect(() => execFileSync("node", [cli, "--frames"], { stdio: "pipe" })).toThrow();
  });
});
