// The floor under the heels from the toes (src/tests/height/heightFloor.js), on a made-up room: a level or tilted camera, a wall, feet against it.
import { describe, it, expect } from "vitest";
import { heelGapCm, createHeelGap } from "@src/tests/height/heightFloor.js";
import { focalPx } from "@src/core/levelScale.js";

const W = 720, H = 1280, f = focalPx(W, H);
/** @param {{lens: number, wall: number, pitch?: number, heelAt: number}} o  heelAt: the heel point's true height above the floor, 3 cm in front of the wall */
const room = ({ lens, wall, pitch = 0, heelAt }) => {
  const row = (/** @type {number} */ z, /** @type {number} */ d) => H / 2 - f * Math.tan(Math.atan((z - lens) / d) - pitch * Math.PI / 180);
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0, visibility: 0 }));
  lm[0] = { x: 0.5, y: row(136, wall - 12) / H, visibility: 1 }; lm[29] = lm[30] = { x: 0.5, y: row(heelAt, wall - 3) / H, visibility: 1 };
  return { lm, toeY: row(0, wall - 23), pitchUp: pitch, cmPerPx: (wall - 6.5) / f, W, H };
};
describe("the heel point's height above the floor", () => {
  it("is found within 1.5 cm for a camera near or far, level or tilted, the point above or below the floor", () => {
    for (const [lens, wall] of [[65, 210], [95, 170], [100, 250]]) for (const pitch of [-5, 0, 2]) for (const heelAt of [-3, 0, 3]) expect(Math.abs(Number(heelGapCm(room({ lens, wall, pitch, heelAt }))) - heelAt)).toBeLessThan(1.5);
  });
  it("is not given without the tilt, the feet's outline or a believable value", () => {
    const r = room({ lens: 95, wall: 170, heelAt: 3 });
    expect(heelGapCm({ ...r, pitchUp: null })).toBeNull(); expect(heelGapCm({ ...r, toeY: null })).toBeNull(); expect(heelGapCm({ ...r, toeY: r.toeY + 150 })).toBeNull();
  });
  it("keeps the middle value, from three frames on", () => { const g = createHeelGap(); expect(g.add(1)).toBeNull(); expect(g.add(null)).toBeNull(); g.add(9); expect(g.add(2)).toBe(2); expect(g.add(null)).toBe(2); });
});
