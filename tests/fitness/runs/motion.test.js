// The three runs on made-up runners with a known time: 30 m, 4 x 10 m and 800 m.
import { describe, it, expect } from "vitest";
import { enduranceAnalyze } from "@src/tests/run-800m/measure.js";
import { sprintAnalyze } from "@src/tests/sprint-30m/measure.js";
import { shuttleAnalyze } from "@src/tests/shuttle/measure.js";
import { ok, failed } from "../../helpers/narrow.js";
import { motionFrames, sprintAt, shuttleAt, lapsAt } from "../../helpers/gen.js";

const FRAME = 1000 / 30;

describe("30 m run (sprintAnalyze) on a runner with a known time", () => {
  const L30 = { startX: 0.1, finishX: 0.9 };
  for (const T of [4.0, 5.0, 6.5]) {
    it(`reads ${T} s to within a few frames (true answer ${T})`, () => {
      const fr = motionFrames({ seconds: 2 + T + 2, at: sprintAt({ T }) });
      const r = ok(sprintAnalyze(fr, L30));
      expect(r.err).toBeUndefined();
      expect(Math.abs(r.time - T)).toBeLessThan((4 * FRAME) / 1000); // the shipped code is frame-limited; see pinned values below
    });
  }
  it("pinned value for the 5.0 s case (characterisation of the shipped code)", () => {
    const r = ok(sprintAnalyze(motionFrames({ seconds: 9, at: sprintAt({ T: 5 }) }), L30));
    expect(r.time).toBeCloseTo(PINNED.sprint5, 6);
  });
  it("works when the runner goes right to left", () => {
    const fr = motionFrames({ seconds: 9, at: sprintAt({ startX: 0.9, finishX: 0.1, T: 5 }) });
    const r = ok(sprintAnalyze(fr, { startX: 0.9, finishX: 0.1 }));
    expect(Math.abs(r.time - 5)).toBeLessThan((4 * FRAME) / 1000);
  });
  it("rejects lines that are not set or too close together", () => {
    const fr = motionFrames({ seconds: 9, at: sprintAt({ T: 5 }) });
    expect(sprintAnalyze(fr, null).err).toBe("lines");
    expect(sprintAnalyze(fr, { startX: 0.4, finishX: 0.5 }).err).toBe("lines");
  });
  it("rejects a recording that is too short", () => {
    expect(sprintAnalyze(motionFrames({ seconds: 0.5, at: sprintAt({ T: 5 }) }), L30).err).toBe("short");
  });
  it("reports no finish when the runner never reaches the line", () => {
    const fr = motionFrames({ seconds: 5, at: sprintAt({ T: 30 }) });
    expect(sprintAnalyze(fr, L30).err).toBe("nofinish");
  });
  it("reports no start when nothing moves near the start line", () => {
    const fr = motionFrames({ seconds: 6, at: () => ({ cx: 0.1, active: false }) });
    expect(sprintAnalyze(fr, L30).err).toBe("nostart");
  });
});

describe("4 x 10 m shuttle (shuttleAnalyze)", () => {
  const LS = { startX: 0.1, finishX: 0.9 };
  it("reads four runs of 2.7 s as about 10.8 s", () => {
    const r = ok(shuttleAnalyze(motionFrames({ seconds: 2 + 10.8 + 2, at: shuttleAt({ leg: 2.7 }) }), LS));
    expect(r.err).toBeUndefined();
    expect(Math.abs(r.time - 10.8)).toBeLessThan(0.25);
  });
  it("reports how many lengths were seen when the athlete stops early", () => {
    const fr = motionFrames({ seconds: 9, at: shuttleAt({ leg: 2.7 }) });
    const r = failed(shuttleAnalyze(fr.slice(0, Math.round(7 * 30)), LS));
    expect(r.err).toBe("turns");
    expect(r.lengths).toBeGreaterThanOrEqual(1);
  });
});

describe("800 m run (enduranceAnalyze), one line, laps counted by crossings", () => {
  it("2 laps of 400 m at 90 s a lap read as about 180 s", () => {
    const fr = motionFrames({ seconds: 2 + 182, at: lapsAt({ lapSeconds: 90 }) });
    const r = ok(enduranceAnalyze(fr, { lineX: 0.5, lapM: 400 }));
    expect(r.err).toBeUndefined();
    expect(r.laps).toBe(2);
    expect(Math.abs(r.time - 180)).toBeLessThan(0.3);
  });
  it("4 laps of 200 m at 45 s a lap read as about 180 s", () => {
    const fr = motionFrames({ seconds: 2 + 182, at: lapsAt({ lapSeconds: 45 }) });
    const r = ok(enduranceAnalyze(fr, { lineX: 0.5, lapM: 200 }));
    expect(r.laps).toBe(4);
    expect(Math.abs(r.time - 180)).toBeLessThan(0.3);
  });
  it("asks for more recording when fewer laps than needed were seen", () => {
    const fr = motionFrames({ seconds: 2 + 100, at: lapsAt({ lapSeconds: 90 }) });
    const r = enduranceAnalyze(fr, { lineX: 0.5, lapM: 400 });
    expect(r.err).toBe("laps");
    expect(r.seen).toBe(1);
  });
});

// Values the shipped code returned on 30 Nov 2026 for the generated data above. If one changes, a behaviour changed:
// either a deliberate fix (update the number in the same change and say why) or a regression.
const PINNED = { sprint5: 5 };
