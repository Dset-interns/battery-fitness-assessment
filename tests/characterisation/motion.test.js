import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../helpers/legacy.js";
import { motionFrames, sprintAt, shuttleAt, lapsAt } from "../helpers/gen.js";

let L;
beforeAll(async () => { L = loadLegacy({ ...(await moduleGlobals()), t: tEn }); });
const FRAME = 1000 / 30;

describe("30 m run (sprintAnalyze) on a runner with a known time", () => {
  const L30 = { startX: 0.1, finishX: 0.9 };
  for (const T of [4.0, 5.0, 6.5]) {
    it(`reads ${T} s to within a few frames (true answer ${T})`, () => {
      const fr = motionFrames({ seconds: 2 + T + 2, at: sprintAt({ T }) });
      const r = L.sprintAnalyze(fr, L30);
      expect(r.err).toBeUndefined();
      expect(Math.abs(r.time - T)).toBeLessThan(4 * FRAME / 1000);     // the shipped code is frame-limited; see pinned values below
    });
  }
  it("pinned value for the 5.0 s case (characterisation of the shipped code)", () => {
    const r = L.sprintAnalyze(motionFrames({ seconds: 9, at: sprintAt({ T: 5 }) }), L30);
    expect(r.time).toBeCloseTo(PINNED.sprint5, 6);
  });
  it("works when the runner goes right to left", () => {
    const fr = motionFrames({ seconds: 9, at: sprintAt({ startX: 0.9, finishX: 0.1, T: 5 }) });
    const r = L.sprintAnalyze(fr, { startX: 0.9, finishX: 0.1 });
    expect(Math.abs(r.time - 5)).toBeLessThan(4 * FRAME / 1000);
  });
  it("rejects lines that are not set or too close together", () => {
    const fr = motionFrames({ seconds: 9, at: sprintAt({ T: 5 }) });
    expect(L.sprintAnalyze(fr, null).err).toBe("lines");
    expect(L.sprintAnalyze(fr, { startX: 0.4, finishX: 0.5 }).err).toBe("lines");
  });
  it("rejects a recording that is too short", () => {
    expect(L.sprintAnalyze(motionFrames({ seconds: 0.5, at: sprintAt({ T: 5 }) }), L30).err).toBe("short");
  });
  it("reports no finish when the runner never reaches the line", () => {
    const fr = motionFrames({ seconds: 5, at: sprintAt({ T: 30 }) });
    expect(L.sprintAnalyze(fr, L30).err).toBe("nofinish");
  });
  it("reports no start when nothing moves near the start line", () => {
    const fr = motionFrames({ seconds: 6, at: () => ({ cx: 0.1, active: false }) });
    expect(L.sprintAnalyze(fr, L30).err).toBe("nostart");
  });
});

describe("4 x 10 m shuttle (shuttleAnalyze)", () => {
  const LS = { startX: 0.1, finishX: 0.9 };
  it("reads four runs of 2.7 s as about 10.8 s", () => {
    const r = L.shuttleAnalyze(motionFrames({ seconds: 2 + 10.8 + 2, at: shuttleAt({ leg: 2.7 }) }), LS);
    expect(r.err).toBeUndefined();
    expect(Math.abs(r.time - 10.8)).toBeLessThan(0.25);
  });
  it("currently returns only THREE split times (far, start, far); task A6 changes this to all four legs", () => {
    const r = L.shuttleAnalyze(motionFrames({ seconds: 15, at: shuttleAt({ leg: 2.7 }) }), LS);
    expect(r.splits).toHaveLength(3);
    expect(r.splits.map(x => +x.toFixed(2))).toEqual(PINNED.shuttleSplits);
  });
  it("reports how many lengths were seen when the athlete stops early", () => {
    const fr = motionFrames({ seconds: 9, at: shuttleAt({ leg: 2.7 }) });
    const r = L.shuttleAnalyze(fr.slice(0, Math.round(7 * 30)), LS);
    expect(r.err).toBe("turns");
    expect(r.lengths).toBeGreaterThanOrEqual(1);
  });
});

describe("800 m run (enduranceAnalyze), one line, laps counted by crossings", () => {
  it("2 laps of 400 m at 90 s a lap read as about 180 s", () => {
    const fr = motionFrames({ seconds: 2 + 182, at: lapsAt({ lapSeconds: 90 }) });
    const r = L.enduranceAnalyze(fr, { lineX: 0.5, lapM: 400 });
    expect(r.err).toBeUndefined();
    expect(r.laps).toBe(2);
    expect(Math.abs(r.time - 180)).toBeLessThan(0.3);
  });
  it("4 laps of 200 m at 45 s a lap read as about 180 s", () => {
    const fr = motionFrames({ seconds: 2 + 182, at: lapsAt({ lapSeconds: 45 }) });
    const r = L.enduranceAnalyze(fr, { lineX: 0.5, lapM: 200 });
    expect(r.laps).toBe(4);
    expect(Math.abs(r.time - 180)).toBeLessThan(0.3);
  });
  it("asks for more recording when fewer laps than needed were seen", () => {
    const fr = motionFrames({ seconds: 2 + 100, at: lapsAt({ lapSeconds: 90 }) });
    const r = L.enduranceAnalyze(fr, { lineX: 0.5, lapM: 400 });
    expect(r.err).toBe("laps");
    expect(r.seen).toBe(1);
  });
});

// Values the shipped code returned on 30 Nov 2026 for the generated data above. If one changes, a behaviour changed:
// either a deliberate fix (update the number in the same change and say why) or a regression.
const PINNED = { sprint5: 5, shuttleSplits: [2.4, 5, 7.8] };
