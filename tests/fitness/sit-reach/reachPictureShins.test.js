// Sit and reach from drawn pictures: bare shins are not hands (src/tests/sit-reach/handAndHeels.js).
import { describe, it, expect } from "vitest";
import { NEAR, off, read } from "../../helpers/reachScene.js";

describe("the reach from three pictures", () => {
  // one reading in each test: nine in one took as long as the time limit while the coverage is measured
  for (const shorts of [0, 1.5])
    for (const past of [-22, -10, 0, 8])
      it(`bare shins (28 Dec 2026: four attempts in shorts refused) are not hands, also when the legs move 1.5 cm (legs ${shorts}, reach ${past})`, () => {
        expect(off({ past, shorts }), `${shorts} ${past}`).toBeLessThan(NEAR);
      });
  it("bare shins that move while the hands are still on the thighs are not hands", () => {
    expect(read({ past: null, shorts: 1.5 }).t, "hands still on the thighs").toBeNull();
  });
});
