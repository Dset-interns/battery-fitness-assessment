// The rule-by-rule checks of a vertical jump (src/tests/vertical-jump/checklist.js).
import { describe, it, expect } from "vitest";
import { jumpChecklist } from "@src/tests/vertical-jump/checklist.js";

/** @param {number} t @param {object} [o] */
const row = (t, o = {}) => ({
  t,
  present: true,
  sideOn: true,
  armUp: true,
  tipY: 100,
  heelRaisePx: 2,
  footY: 1000,
  bodyPx: 800,
  ...o,
});
const ctx = { cmPerPx: 0.2, scaleTapped: true, refHeightCm: 170, camShiftMaxPx: 5 };
const byId = (/** @type {any[]} */ rules) => Object.fromEntries(rules.map(r => [r.id, r]));

describe("jumpChecklist", () => {
  it("passes every rule for a clean take: side-on, arm held 1.5 s, heels down, a clear jump, a steady camera", () => {
    const hold = Array.from({ length: 30 }, (_, i) => row(i * 60));
    const air = Array.from({ length: 8 }, (_, i) => row(1800 + i * 60, { footY: 900, armUp: false }));
    const after = Array.from({ length: 10 }, (_, i) => row(2300 + i * 60, { armUp: false }));
    const r = byId(jumpChecklist([...hold, ...air, ...after], ctx));
    for (const id of ["scale", "inview", "side", "arm", "steady", "heels", "jump", "camera"])
      expect(r[id].ok, id).toBe(true);
  });
  it("fails the arm rule when the arm was never raised and says what to do", () => {
    const r = byId(
      jumpChecklist(
        Array.from({ length: 40 }, (_, i) => row(i * 60, { armUp: false, tipY: null })),
        ctx,
      ),
    );
    expect(r.arm.ok).toBe(false);
    expect(r.arm.value).toBe("0 s");
    expect(r.arm.hint).toMatch(/hold still/);
    expect(r.steady.ok).toBe(null);
  });
  it("fails the side rule for a front-facing athlete and the scale rule for a guessed scale", () => {
    const r = byId(
      jumpChecklist(
        Array.from({ length: 30 }, (_, i) => row(i * 60, { sideOn: false })),
        { ...ctx, scaleTapped: false },
      ),
    );
    expect(r.side.ok).toBe(false);
    expect(r.scale.ok).toBe(false);
    expect(r.scale.value).toMatch(/guessed from height 170/);
  });
  it("fails the jump rule when the feet never leave the floor, and the camera rule on a large shift", () => {
    const r = byId(
      jumpChecklist(
        Array.from({ length: 40 }, (_, i) => row(i * 60)),
        { ...ctx, camShiftMaxPx: 80 },
      ),
    );
    expect(r.jump.ok).toBe(false);
    expect(r.camera.ok).toBe(false);
  });
  it("reports body-in-view and unmeasurable rules for an empty log without throwing", () => {
    const r = byId(jumpChecklist([], ctx));
    expect(r.inview.ok).toBe(false);
    expect(r.side.ok).toBe(null);
    expect(r.heels.ok).toBe(null);
  });

  describe("jumpChecklist with the numbers of the read clip", () => {
    const log = [
      { t: 0, present: true, sideOn: true, armUp: false, tipY: null, heelRaisePx: 30, footY: 900, bodyPx: 700 },
    ];
    const base = { cmPerPx: 0.25, scaleTapped: true, refHeightCm: 170 };
    it("passes the hold, the fingertip and the heels on the clip's own numbers, so the report agrees with the result", () => {
      const rows = jumpChecklist(log, {
        ...base,
        analysis: { armFrames: 60, holdMs: 1700, driftCm: 2.2, reachShare: 0.62, heelCm: 0.4, heelBaseCm: 7.5 },
      });
      const by = Object.fromEntries(rows.map(r => [r.id, r]));
      expect(by.arm.ok).toBe(true);
      expect(by.steady.ok).toBe(true);
      expect(by.heels.ok).toBe(true);
      expect(by.heels.value).toMatch(/compared with standing/);
    });
    it("fails the fingertip when it was at one height less than half the time, even if the spread is small", () => {
      const rows = jumpChecklist(log, {
        ...base,
        analysis: { armFrames: 60, holdMs: 1700, driftCm: 2.2, reachShare: 0.3, heelCm: 0.4 },
      });
      expect(rows.find(r => r.id === "steady")?.ok).toBe(false);
    });
  });
});
