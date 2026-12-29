// The faint-sheet search (src/vision/sheet/a4FaintSearch.js) and the exposure guard (src/camera/exposureGuard.js),
// with a stand-in worker and camera.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createFaintSearch, FAINT_ANSWER_MS } from "@src/vision/sheet/a4FaintSearch.js";
import { startExposureGuard, cameraReader, GUARD_EVERY_MS } from "@src/camera/exposureGuard.js";
import { HAND_EXPOSURE } from "@src/camera/camExposure.js";
import { FAINT_N, FAINT_GRAB_MS } from "@src/vision/sheet/a4Faint.js";

describe("createFaintSearch", () => {
  const make = () => {
    const w = /** @type {any} */ ({
      sent: [],
      pics: 0,
      resets: 0,
      ended: 0,
      postMessage(/** @type {any} */ m) {
        if (m.add) this.pics++;
        else if (m.reset) this.resets++;
        else this.sent.push(m);
      },
      terminate() {
        this.ended++;
      },
    });
    let t = 0;
    const fails = /** @type {string[]} */ ([]);
    const s = createFaintSearch({ makeWorker: () => w, onFail: m => fails.push(m), now: () => t });
    const fill = (size = 4) => {
      for (let i = 0; i < FAINT_N; i++) s.add(new Uint8ClampedArray(4 * size), size / 2, 2, i * FAINT_GRAB_MS);
    };
    return {
      w,
      s,
      fails,
      fill,
      tick: (/** @type {number} */ ms) => {
        t += ms;
      },
    };
  };
  it("asks only with enough pictures and one at a time; each answer is handed out once", () => {
    const { w, s, fill } = make();
    s.ask(2, 2, null);
    expect(w.sent).toHaveLength(0);
    fill();
    s.ask(2, 2, null);
    expect(s.due(1e9)).toBe(false);
    s.ask(2, 2, null);
    expect(w.sent).toHaveLength(1);
    expect(w.pics).toBe(FAINT_N);
    w.onmessage({ data: { id: w.sent[0].id, found: ["sheet"], way: "colour", ms: 130 } });
    expect(s.lastWay()).toBe("colour");
    expect(s.due(1e9)).toBe(true);
    const last = (FAINT_N - 1) * FAINT_GRAB_MS;
    expect([s.due(last + 100), s.due(last + 100, 200)]).toEqual([true, false]);
    expect(s.take()).toEqual(["sheet"]);
    expect(s.take()).toEqual([]);
    expect(s.lastMs()).toBe(130);
  });
  it("an old answer, or one from before Find was pressed, is not used", () => {
    const { w, s, fill, tick } = make();
    fill();
    s.ask(2, 2, null);
    w.onmessage({ data: { id: 1, found: ["a"], ms: 1 } });
    tick(FAINT_ANSWER_MS);
    expect(s.take()).toEqual([]);
    s.ask(2, 2, null);
    s.reset();
    expect(w.resets).toBe(1);
    w.onmessage({ data: { id: 2, found: ["b"], ms: 1 } });
    expect(s.take()).toEqual([]);
  });
  it("the camera closing ends the worker, and it starts again with the next camera; a worker that fails is not tried again", () => {
    const { w, s, fill, fails } = make();
    fill();
    s.ask(2, 2, null);
    s.stop();
    expect(w.ended).toBe(1);
    fill();
    s.ask(2, 2, null);
    expect(w.sent).toHaveLength(2);
    w.onerror({ message: "no modules" });
    expect(fails).toEqual(["no modules"]);
    fill();
    s.ask(2, 2, null);
    expect(w.sent).toHaveLength(2);
    expect(s.due(1e9)).toBe(false);
  });
});

describe("startExposureGuard", () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  /**
   * A camera whose automatic exposure gives `autoFps`; set by hand it gives `handFps`, and a picture as bright as
   * gain * light. As on the A001 its own numbers are old ones.
   */
  const camera = ({ autoFps = 25, handFps = 30, light = 0.05, autoBright = 115 } = {}) => {
    const c = /** @type {any} */ ({
      readyState: "live",
      asked: [],
      iso: 0,
      light,
      n: 0,
      hide: false,
      getSettings: () => ({ exposureTime: 299.88, iso: 100 }),
      getCapabilities: () => ({
        exposureTime: { max: 4000 },
        iso: { min: 100, max: 16000 },
        exposureMode: ["continuous", "manual"],
      }),
      async applyConstraints(/** @type {any} */ q) {
        const a = q.advanced[0];
        this.asked.push(a);
        this.iso = a.exposureMode === "manual" ? a.iso : 0;
      },
    });
    const log = vi.fn(),
      auto = { fps: autoFps };
    vi.useFakeTimers();
    let t = 0;
    setInterval(() => {
      t += 100;
      c.n += (c.iso ? handFps : auto.fps) / 10;
    }, 100);
    const go = () =>
      startExposureGuard(/** @type {any} */ ({ getVideoTracks: () => [c] }), /** @type {any} */ ({}), log, {
        read: { frames: () => c.n, bright: () => (c.iso ? Math.min(255, c.iso * c.light) : autoBright) },
        now: () => t,
        hidden: () => c.hide,
      });
    return {
      c,
      log,
      auto,
      go,
      run: (/** @type {number} */ looks) => vi.advanceTimersByTimeAsync(looks * GUARD_EVERY_MS),
      codes: () => log.mock.calls.map(q => q[1]),
    };
  };
  it("a camera that gives 30 is left alone", async () => {
    const p = camera({ autoFps: 30 });
    p.go();
    await p.run(8);
    expect(p.c.asked).toHaveLength(0);
  });
  it("25 fps, though the camera says its exposure is short enough: set by hand, and the picture ends as bright as it was", async () => {
    const p = camera();
    p.go();
    await p.run(8);
    expect(p.codes()).toEqual(["CAMERA_EXPOSURE_CAPPED"]);
    expect(
      p.c.asked.every((/** @type {any} */ a) => a.exposureMode === "manual" && a.exposureTime === HAND_EXPOSURE),
    ).toBe(true);
    expect(Math.abs((p.c.iso * p.c.light) / 115 - 1)).toBeLessThan(0.13);
    const n = p.c.asked.length;
    await p.run(8);
    expect(p.c.asked).toHaveLength(n);
  });
  it("still slow when set by hand: the light is not the reason, so back to automatic and left alone", async () => {
    const p = camera({ handFps: 25 });
    p.go();
    await p.run(12);
    expect(p.codes()).toEqual(["CAMERA_EXPOSURE_CAPPED", "CAMERA_EXPOSURE_NOT_TAKEN"]);
    expect(p.c.asked.at(-1).exposureMode).toBe("continuous");
    const n = p.c.asked.length;
    await p.run(6);
    expect(p.c.asked).toHaveLength(n);
  });
  it("too dark even with the most gain: back to automatic", async () => {
    const p = camera({ light: 0.001 });
    p.go();
    await p.run(8);
    expect(p.codes()).toEqual(["CAMERA_EXPOSURE_TOO_DARK"]);
    expect(p.c.asked.at(-1).exposureMode).toBe("continuous");
  });
  it("the lights are switched on: back to automatic, and it keeps watching", async () => {
    const p = camera();
    p.go();
    await p.run(8);
    p.c.light = 3;
    p.auto.fps = 30;
    await p.run(8);
    expect(p.codes()).toEqual(["CAMERA_EXPOSURE_CAPPED", "CAMERA_EXPOSURE_AUTO"]);
    expect(p.c.iso).toBe(0);
    p.c.light = 0.05;
    p.auto.fps = 25;
    await p.run(10);
    expect(p.codes().at(-1)).toBe("CAMERA_EXPOSURE_CAPPED");
  });
  it("a hidden page gets no frames, which is not a slow camera", async () => {
    const p = camera({ autoFps: 30 });
    p.go();
    await p.run(3);
    p.c.hide = true;
    p.auto.fps = 0;
    await p.run(5);
    p.c.hide = false;
    p.auto.fps = 30;
    await p.run(5);
    expect(p.c.asked).toHaveLength(0);
  });
  it("stopped: an exposure set by hand is put back; a camera that refuses is logged and left alone; a closed one is not touched", async () => {
    const p = camera(),
      stop = p.go();
    await p.run(8);
    stop();
    stop();
    expect(p.c.asked.at(-1).exposureMode).toBe("continuous");
    vi.useRealTimers();
    const q = camera();
    q.c.applyConstraints = async () => {
      throw new Error("no");
    };
    q.go();
    await q.run(8);
    expect(q.codes()).toContain("CAMERA_EXPOSURE_FAILED");
    vi.useRealTimers();
    const r = camera();
    r.go();
    r.c.readyState = "ended";
    await r.run(5);
    expect(r.c.asked).toHaveLength(0);
  });
  it("no camera, or one whose exposure cannot be set: does nothing", () => {
    expect(() => startExposureGuard(null, /** @type {any} */ ({}), vi.fn())()).not.toThrow();
  });
});

describe("cameraReader", () => {
  const video = (/** @type {any} */ o) =>
    /** @type {any} */ ({
      videoWidth: 720,
      readyState: 4,
      getVideoPlaybackQuality: () => ({ totalVideoFrames: 7 }),
      ...o,
    });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it("the camera's own count of frames where there is one, else the frames shown", () => {
    expect(cameraReader({ stats: { deliveredFrames: 42 } }, video({})).frames()).toBe(42);
    expect(cameraReader({}, video({})).frames()).toBe(7);
    expect(cameraReader({}, video({ getVideoPlaybackQuality: undefined })).frames()).toBeNull();
  });
  it("the mean brightness of the picture; not known before there is one", () => {
    expect(cameraReader({}, video({ videoWidth: 0 })).bright()).toBeNull();
    vi.stubGlobal("document", {
      createElement: () => ({
        getContext: () => ({
          drawImage() {},
          getImageData: (
            /** @type {number} */ _x,
            /** @type {number} */ _y,
            /** @type {number} */ w,
            /** @type {number} */ h,
          ) => ({ data: new Uint8ClampedArray(4 * w * h).fill(90) }),
        }),
      }),
    });
    expect(cameraReader({}, video({})).bright()).toBe(90);
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
    expect(cameraReader({}, video({})).bright()).toBeNull();
  });
});
