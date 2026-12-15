import { describe, it, expect } from "vitest";
import { liveStep, freshState, opticsPx, LOCK_SAMPLES, pickByOrder, pinned } from "@src/core/liveA4.js";

const W = 720, H = 1280, opt = opticsPx(2.5, W, H);
const seen = (/** @type {number} */ px, x = 480, y = 590) => ({ longPx: px, mid: { x, y }, ends: [{ x, y: y - px / 2 }, { x, y: y + px / 2 }] });
const ctx = { w: W, opticsPx: opt };
/** @param {any} st @param {any[]} seq @param {any} [c] */
const run = (st, seq, c = ctx) => { let ev = "none", lock = null; for (const s of seq) { const r = liveStep(st, s, c); st = r.st; ev = r.event; lock = r.lock; } return { st, ev, lock }; };

describe("the A4 sheet found again and again", () => {
  it("the optics expect about 112 px at 2.5 m", () => { expect(opt).toBeGreaterThan(105); expect(opt).toBeLessThan(120); });
  it("locks after 5 pictures in a row that agree", () => {
    const r = run(freshState(), Array.from({ length: LOCK_SAMPLES }, (_, i) => seen(110 + (i % 2) * 0.4)));
    expect(r.ev).toBe("lock"); expect(r.lock?.px).toBeCloseTo(110, 0);
  });
  it("4 pictures are not enough; a gap (nothing seen) starts the count again", () => {
    expect(run(freshState(), Array.from({ length: 4 }, () => seen(110))).ev).toBe("none");
    expect(run(freshState(), [seen(110), seen(110), seen(110), null, seen(110), seen(110)]).st.lock).toBeNull();
  });
  it("pictures that disagree do not lock", () => { expect(run(freshState(), [110, 118, 104, 121, 108].map(v => seen(v))).st.lock).toBeNull(); });
  it("a shape too small or too large for the optics is not the sheet", () => {
    expect(run(freshState(), Array.from({ length: 6 }, () => seen(40))).st.lock).toBeNull(); expect(run(freshState(), Array.from({ length: 6 }, () => seen(260))).st.lock).toBeNull();
  });
  it("a shape in the athlete's box is the shirt, not the sheet", () => {
    expect(run(freshState(), Array.from({ length: 6 }, () => seen(110, 300, 600)), { ...ctx, exclude: { x0: 200, y0: 300, x1: 420, y1: 1100 } }).st.lock).toBeNull();
  });
  const locked = () => run(freshState(), Array.from({ length: 5 }, () => seen(110))).st;
  it("once locked, the scale follows the sheet that is seen again (median of the last 3)", () => {
    const r = run(locked(), [seen(112), seen(113), seen(112.5)]); expect(r.ev).toBe("update"); expect(r.lock?.px).toBeCloseTo(112.5, 1);
  });
  it("something that is not where the sheet was, or not its length, changes nothing", () => {
    const st = locked(); expect(run(st, [seen(110, 150, 400)]).lock).toBeNull(); expect(run(st, [seen(130)]).lock).toBeNull();
  });
  it("nothing seen: the lock stays", () => { expect(run(locked(), [null, null]).st.lock?.px).toBeCloseTo(110, 0); });
  it("a new place seen 3 times in a row moves the lock (the sheet was moved)", () => {
    const r = run(locked(), [seen(100, 200, 500), seen(100.5, 200, 500), seen(100, 201, 500)]); expect(r.ev).toBe("relock"); expect(r.lock?.px).toBeCloseTo(100, 0); expect(r.lock?.mid.x).toBeCloseTo(201, 0);
  });
  it("during a recording no new lock is made and the lock is not moved, but it still follows its own sheet", () => {
    const c = { ...ctx, locking: false };
    expect(run(freshState(), Array.from({ length: 6 }, () => seen(110)), c).st.lock).toBeNull();
    expect(run(locked(), [seen(100, 200, 500), seen(100, 200, 500), seen(100, 200, 500)], c).ev).toBe("none");
    expect(run(locked(), [seen(111)], c).ev).toBe("update");
  });
});

describe("the order of trust: a facing sheet, then a flat one, and what is allowed", () => {
  const flat = (/** @type {number} */ px, x = 300, y = 800) => ({ ...seen(px, x, y), kind: /** @type {"flat"} */ ("flat"), score: 0.7 });
  const up = (/** @type {number} */ px, x = 480, y = 590, score = 0.9) => ({ ...seen(px, x, y), kind: /** @type {"upright"} */ ("upright"), score });
  it("pickByOrder: an upright sheet beats a flat one even with a lower score; flat only where allowed", () => {
    expect(pickByOrder([flat(110), up(110, 480, 590, 0.3)], true)?.kind).toBe("upright");
    expect(pickByOrder([flat(110)], true)?.kind).toBe("flat"); expect(pickByOrder([flat(110)], false)).toBeNull();
  });
  it("with two upright candidates (a sheet and a reflection) the better scored is taken", () => {
    expect(pickByOrder([up(110, 100, 300, 0.4), up(110, 400, 700, 0.9)], false)?.mid.x).toBe(400);
  });
  it("a flat sheet locks after 5 pictures where flat sheets are allowed, and not where they are not", () => {
    const five = Array.from({ length: 5 }, () => [flat(110)]);
    expect(run(freshState(), five, { ...ctx, allowFlat: true }).lock?.kind).toBe("flat");
    expect(run(freshState(), five, ctx).st.lock).toBeNull();
  });
  it("a sheet and a reflection in the same picture: the lock is on the sheet, and the reflection beside it changes nothing", () => {
    const both = [up(110, 480, 590, 0.9), up(110, 150, 900, 0.5)];
    const r = run(freshState(), Array.from({ length: 5 }, () => both)); expect(r.lock?.mid.x).toBe(480);
    const after = run(r.st, [[up(111, 480, 590, 0.9), up(125, 150, 900, 0.8)]]); expect(after.ev).toBe("update"); expect(after.lock?.mid.x).toBe(480);
  });
  it("a held flat sheet gives way to a facing sheet seen 3 times in a row, but a held facing sheet never gives way to a flat one", () => {
    const heldFlat = run(freshState(), Array.from({ length: 5 }, () => [flat(110)]), { ...ctx, allowFlat: true }).st;
    expect(run(heldFlat, Array.from({ length: 3 }, () => [up(100, 200, 500)]), { ...ctx, allowFlat: true }).ev).toBe("relock");
    const heldUp = run(freshState(), Array.from({ length: 5 }, () => [up(110)])).st;
    expect(run(heldUp, Array.from({ length: 6 }, () => [flat(100, 200, 800)]), { ...ctx, allowFlat: true }).ev).toBe("none");
  });
  it("a sheet the assessor chose is pinned: it follows its own sheet and is never left for another shape", () => {
    const st = pinned(up(110));
    expect(run(st, Array.from({ length: 6 }, () => [up(100, 200, 500)])).ev).toBe("none");
    const r = run(st, [[up(112)]]); expect(r.ev).toBe("update"); expect(r.lock?.pinned).toBe(true);
  });
});
