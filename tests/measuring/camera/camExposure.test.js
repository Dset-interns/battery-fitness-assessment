// The camera keeps 30 fps in a dim room (src/camera/camExposure.js): synthetic numbers only.
import { describe, it, expect } from "vitest";
import { gainStep, HAND_EXPOSURE, ISO_STEP_MAX } from "@src/camera/camExposure.js";

describe("gainStep", () => {
  const s = { iso: 800, bright: 100, want: 100, isoMin: 100, isoMax: 16000, tol: 0.12 };
  it("the exposure set by hand allows 30 frames a second and is whole flickers of 50 Hz lamps", () => {
    expect(HAND_EXPOSURE).toBeLessThan(1e4 / 30);
    expect(HAND_EXPOSURE % 100).toBe(0);
  });
  it("bright enough: kept", () => {
    expect(gainStep(s)).toEqual({ do: "keep", iso: 800 });
    expect(gainStep({ ...s, bright: 90 }).do).toBe("keep");
  });
  it("half as bright: twice the gain; a very dark picture goes up by one step at most", () => {
    expect(gainStep({ ...s, bright: 50 })).toEqual({ do: "set", iso: 1600 });
    expect(gainStep({ ...s, bright: 0 })).toEqual({ do: "set", iso: 800 * ISO_STEP_MAX });
  });
  it("at the camera's limits: automatic when too bright, dark when under half, kept in between", () => {
    expect(gainStep({ ...s, iso: 100, bright: 200 }).do).toBe("auto");
    expect(gainStep({ ...s, iso: 16000, bright: 30 }).do).toBe("dark");
    expect(gainStep({ ...s, iso: 16000, bright: 70 }).do).toBe("keep");
  });
});
