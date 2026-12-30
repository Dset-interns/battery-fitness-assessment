// An athlete the server refused is remembered by fingerprint: automatic runs do not resend it for ever; "Sync now"
// and an edit do (senior round 2, R2-5). Pure, synthetic.
import { describe, it, expect } from "vitest";
import { athletesForRun, refusalEffects, refusalSummary } from "@src/sync/refusals.js";

const cands = [
  { id: 1, fp: "a" },
  { id: 2, fp: "b" },
];

describe("which athletes a run sends", () => {
  it("an automatic run skips an athlete refused with the same fingerprint, and sends one that changed since", () => {
    expect(athletesForRun(cands, { 1: "a" }, false)).toEqual([{ id: 2, fp: "b" }]);
    expect(athletesForRun(cands, { 1: "old" }, false)).toEqual(cands); // edited since the refusal: the fingerprint differs
    expect(athletesForRun(cands, {}, false)).toEqual(cands);
  });
  it("'Sync now' always tries again, so a fix on the server is picked up when the assessor asks", () => {
    expect(athletesForRun(cands, { 1: "a", 2: "b" }, true)).toEqual(cands);
  });
  it("an automatic run with every candidate refused has nothing to send (no endless loop)", () => {
    expect(athletesForRun(cands, { 1: "a", 2: "b" }, false)).toEqual([]);
  });
});

describe("what a batch answer changes", () => {
  it("remembers the refusals of athletes still on the phone, forgets the ones accepted now", () => {
    const e = refusalEffects({ refusedFps: { 1: "a", 3: "c" }, fps: { 2: "b" } }, id => id !== "3");
    expect(e).toEqual({ remember: { 1: "a" }, forget: ["2"] });
  });
  it("no refusals in the answer is nothing to remember", () => {
    expect(refusalEffects({ fps: { 1: "a" } }, () => true)).toEqual({ remember: {}, forget: ["1"] });
  });
});

describe("the summary shown to the assessor", () => {
  it("counts the refused athletes and gives at most three distinct reasons, shortened, never a name", () => {
    const s = refusalSummary([
      { local_id: "1", reason: "consent incomplete" },
      { local_id: "2", reason: "consent incomplete" },
      { local_id: "3", reason: "x".repeat(200) },
    ]);
    expect(s.n).toBe(3);
    expect(s.reasons).toEqual(["consent incomplete", "x".repeat(60)]);
  });
  it("nothing refused: n is 0", () => {
    expect(refusalSummary([])).toEqual({ n: 0, reasons: [] });
  });
});
