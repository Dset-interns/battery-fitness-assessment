// Height: time to get ready before anything is measured (src/tests/height/ready.js).
import { describe, it, expect } from "vitest";
import { newReady, nextReady, readyLeft, READY_MS, READY_SLIP_MS, READY_LOST_MS } from "@src/tests/height/ready.js";

/**
 * pictures every 70 ms; ok(t) says whether the student stands right
 * @returns the first time measuring is on, and the last state
 */
const run = (/** @type {(t: number) => boolean} */ ok, end = 12000) => {
  let s = newReady(),
    go = null;
  for (let t = 0; t <= end; t += 70) {
    s = nextReady(s, ok(t), t);
    if (s.phase === "go" && go === null) go = t;
  }
  return { go, s };
};
describe("time to get ready", () => {
  it("nobody there: it waits, with no number", () => {
    const { go, s } = run(() => false);
    expect(go).toBeNull();
    expect(s.phase).toBe("wait");
    expect(readyLeft(s, 12000)).toBeNull();
  });
  it("measuring starts a full countdown after the student stands right, not when they appear", () => {
    const { go } = run(t => t >= 4000);
    expect(go).toBeGreaterThanOrEqual(4000 + READY_MS);
    expect(go).toBeLessThan(4000 + READY_MS + 200);
  });
  it("counts 3, 2, 1", () => {
    let s = nextReady(newReady(), true, 1000);
    expect([1000, 2100, 3900].map(t => readyLeft(s, t))).toEqual([3, 2, 1]);
    s = { ...s, phase: "go" };
    expect(readyLeft(s, 4000)).toBeNull();
  });
  it("moving in the countdown starts it again; one unclear picture does not", () => {
    expect(run(t => !(t > 2000 && t < 2000 + READY_SLIP_MS + 300)).go).toBeGreaterThanOrEqual(
      2000 + READY_SLIP_MS + 300 + READY_MS,
    );
    expect(run(t => !(t > 2000 && t < 2100)).go).toBeLessThan(READY_MS + 200);
  });
  it("never starts on a picture where the student is not right", () => {
    let s = nextReady(newReady(), true, 0);
    for (let t = 100; t < 2900; t += 100) s = nextReady(s, true, t);
    expect(nextReady(s, false, 3050).phase).toBe("count");
  });
  it("walking off after it: ready is asked for again; a short slip is not walking off", () => {
    let s = { ...newReady(), phase: /** @type {"go"} */ ("go"), okAt: 5000 };
    expect(nextReady(s, false, 5000 + READY_LOST_MS - 10).phase).toBe("go");
    s = /** @type {any} */ (nextReady(s, false, 5000 + READY_LOST_MS + 10));
    expect(s.phase).toBe("wait");
  });
});
