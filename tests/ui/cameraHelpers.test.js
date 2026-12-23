// The faint-sheet search (src/ui/a4FaintSearch.js) and the exposure guard (src/ui/exposureGuard.js), with a stand-in worker and camera.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createFaintSearch, FAINT_ANSWER_MS } from "@src/ui/a4FaintSearch.js";
import { startExposureGuard, GUARD_EVERY_MS, SETTLE_MS } from "@src/ui/exposureGuard.js";
import { FAINT_N, FAINT_GRAB_MS } from "@src/core/a4Faint.js";

describe("createFaintSearch", () => {
  const make = () => {
    const w = /** @type {any} */ ({ sent: [], pics: 0, resets: 0, ended: 0, postMessage(/** @type {any} */ m) { if (m.add) this.pics++; else if (m.reset) this.resets++; else this.sent.push(m); }, terminate() { this.ended++; } }); let t = 0; const fails = /** @type {string[]} */ ([]);
    const s = createFaintSearch({ makeWorker: () => w, onFail: m => fails.push(m), now: () => t });
    const fill = (size = 4) => { for (let i = 0; i < FAINT_N; i++) s.add(new Uint8ClampedArray(4 * size), size / 2, 2, i * FAINT_GRAB_MS); };
    return { w, s, fails, fill, tick: (/** @type {number} */ ms) => { t += ms; } };
  };
  it("asks only with enough pictures and one at a time; each answer is handed out once", () => {
    const { w, s, fill } = make(); s.ask(2, 2, null); expect(w.sent).toHaveLength(0);
    fill(); s.ask(2, 2, null); expect(s.due(1e9)).toBe(false); s.ask(2, 2, null); expect(w.sent).toHaveLength(1); expect(w.pics).toBe(FAINT_N);
    w.onmessage({ data: { id: w.sent[0].id, found: ["sheet"], way: "colour", ms: 130 } }); expect(s.lastWay()).toBe("colour"); expect(s.due(1e9)).toBe(true); const last = (FAINT_N - 1) * FAINT_GRAB_MS; expect([s.due(last + 100), s.due(last + 100, 200)]).toEqual([true, false]);
    expect(s.take()).toEqual(["sheet"]); expect(s.take()).toEqual([]); expect(s.lastMs()).toBe(130);
  });
  it("an old answer, or one from before Find was pressed, is not used", () => {
    const { w, s, fill, tick } = make(); fill(); s.ask(2, 2, null); w.onmessage({ data: { id: 1, found: ["a"], ms: 1 } }); tick(FAINT_ANSWER_MS); expect(s.take()).toEqual([]);
    s.ask(2, 2, null); s.reset(); expect(w.resets).toBe(1); w.onmessage({ data: { id: 2, found: ["b"], ms: 1 } }); expect(s.take()).toEqual([]);
  });
  it("the camera closing ends the worker, and it starts again with the next camera; a worker that fails is not tried again", () => {
    const { w, s, fill, fails } = make(); fill(); s.ask(2, 2, null); s.stop(); expect(w.ended).toBe(1);
    fill(); s.ask(2, 2, null); expect(w.sent).toHaveLength(2);
    w.onerror({ message: "no modules" }); expect(fails).toEqual(["no modules"]); fill(); s.ask(2, 2, null); expect(w.sent).toHaveLength(2); expect(s.due(1e9)).toBe(false);
  });
});

describe("startExposureGuard", () => {
  afterEach(() => { vi.useRealTimers(); });
  const camera = (/** @type {number} */ exp, takes = true) => { const c = /** @type {any} */ ({ readyState: "live", asked: [], s: { exposureTime: exp, iso: 400 }, getSettings() { return { ...this.s }; }, getCapabilities: () => ({ exposureTime: { max: 3e5 }, iso: { min: 100, max: 16000 }, exposureMode: ["continuous", "manual"] }), async applyConstraints(/** @type {any} */ q) { const a = q.advanced[0]; this.asked.push(a); if (takes && a.exposureTime) this.s.exposureTime = a.exposureTime; } }); return { c, stream: /** @type {any} */ ({ getVideoTracks: () => [c] }) }; };
  it("a lit room is left alone; a dim one is capped, once", async () => {
    vi.useFakeTimers(); const lit = camera(100), dim = camera(500), log = vi.fn(); startExposureGuard(lit.stream, log); startExposureGuard(dim.stream, log);
    await vi.advanceTimersByTimeAsync(3 * GUARD_EVERY_MS + SETTLE_MS);
    expect(lit.c.asked).toHaveLength(0); expect(dim.c.asked).toHaveLength(1); expect(log).toHaveBeenCalledWith("info", "CAMERA_EXPOSURE_CAPPED", expect.anything());
  });
  it("a phone that ignores it goes back to automatic and is left alone", async () => {
    vi.useFakeTimers(); const p = camera(500, false), log = vi.fn(); startExposureGuard(p.stream, log); await vi.advanceTimersByTimeAsync(6 * GUARD_EVERY_MS);
    expect(p.c.asked.map((/** @type {any} */ a) => a.exposureMode)).toEqual(["manual", "continuous"]); expect(log).toHaveBeenCalledWith("warn", "CAMERA_EXPOSURE_NOT_TAKEN", expect.anything());
  });
  it("stops when asked, and with no camera does nothing", async () => { vi.useFakeTimers(); const p = camera(500); startExposureGuard(p.stream, vi.fn())(); await vi.advanceTimersByTimeAsync(5000); expect(p.c.asked).toHaveLength(0); expect(() => startExposureGuard(null, vi.fn())()).not.toThrow(); });
});
