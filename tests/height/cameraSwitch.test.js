// Height set-up: the camera can be switched, and the tilt is the one of the camera in use (24 Dec 2026: the new
// set-up screen had covered the old button).
import { describe, it, expect } from "vitest";
import { heightSetupHtml } from "@src/tests/height/setup.js";
import { tiltIn, tiltFor } from "@src/camera/camTurn.js";

describe("switching the camera", () => {
  it("the button is on the set-up screen, in both languages", () => {
    expect(heightSetupHtml("en")).toMatch(/aria-label="Switch camera" id="hsFlip"/);
    expect(heightSetupHtml("hi")).toMatch(/aria-label="कैमरा बदलें" id="hsFlip"/);
  });
  it("the front camera looks down when the back one looks up", () => {
    const back = tiltIn(95, 0, 0);
    expect(back.pitchUp).toBeCloseTo(5, 5);
    expect(tiltFor(back, false)).toEqual(back);
    expect(tiltFor(back, true).pitchUp).toBeCloseTo(-5, 5);
    expect(tiltFor({ pitchUp: 1, roll: 2 }, true)).toEqual({ pitchUp: -1, roll: -2 });
  });
});
