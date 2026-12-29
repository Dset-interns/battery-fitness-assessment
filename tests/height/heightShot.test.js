// The picture of the measurement with its lines (src/tests/height/pictures.js). A fake canvas; no picture of anyone.
import { describe, it, expect } from "vitest";
import { createShots, drawShot, shotHtml, SHOT_EVERY_MS, SHOT_MAX } from "@src/tests/height/pictures.js";

const fakeCtx = () => {
  const log = /** @type {any[]} */ ([]);
  return {
    log: /** @type {any[]} */ (log),
    save() {},
    restore() {},
    beginPath() {},
    stroke() {},
    drawImage: (/** @type {any[]} */ ...a) => log.push(["img", ...a.slice(1)]),
    moveTo: (/** @type {number} */ x, /** @type {number} */ y) => log.push(["m", x, y]),
    lineTo: (/** @type {number} */ x, /** @type {number} */ y) => log.push(["l", x, y]),
    arc: (/** @type {number} */ x, /** @type {number} */ y) => log.push(["arc", x, y]),
    fillText: (/** @type {string} */ w) => log.push(["t", w]),
  };
};
const canvas = () => {
  const c = fakeCtx();
  return {
    width: 0,
    height: 0,
    c,
    getContext: () => c,
    toBlob: (/** @type {(b: any) => void} */ ok) => ok({ size: 9 }),
  };
};
const s = (/** @type {number} */ cm) => ({
    topY: 100,
    groundY: 900,
    slope: 0.01,
    bodyX: 360,
    heels: [{ x: 340, y: 900 }],
    corners: null,
    cm,
  }),
  words = { head: "Head line", ground: "Ground line" };

describe("the lines picture", () => {
  it("the head line is level at its row; the ground line passes through its row at the body, with the floor's slope; the heels are marked", () => {
    const c = fakeCtx();
    drawShot(
      c,
      720,
      {
        ...s(150),
        corners: [
          { x: 1, y: 2 },
          { x: 3, y: 2 },
          { x: 3, y: 5 },
          { x: 1, y: 5 },
        ],
      },
      words,
    );
    expect(c.log).toContainEqual(["m", 0, 100]);
    expect(c.log).toContainEqual(["l", 720, 100]);
    expect(c.log).toContainEqual(["m", 0, 896.4]);
    expect(c.log).toContainEqual(["l", 720, 903.6]);
    expect(c.log).toContainEqual(["arc", 340, 900]);
    expect(c.log.filter(x => x[0] === "t").map(x => x[1])).toEqual(["Head line", "Ground line", "A4"]);
  });
  it("keeps about one a second up to a limit, and gives the one nearest the result; with no result, the last", async () => {
    const sh = createShots(canvas);
    expect(await sh.nearest(150)).toBeNull();
    let t = 0;
    for (const cm of [150, 152.1, 155]) {
      expect(sh.due(t)).toBe(true);
      expect(sh.grab({}, 720, 1280, t).width).toBe(720);
      expect(sh.due(t + SHOT_EVERY_MS - 1)).toBe(false);
      sh.keep(s(cm), words);
      t += SHOT_EVERY_MS;
    }
    expect(/** @type {any} */ (await sh.nearest(152)).s.cm).toBe(152.1);
    expect(/** @type {any} */ (await sh.nearest(null)).s.cm).toBe(155);
    sh.keep(s(1), words);
    expect(/** @type {any} */ (await sh.nearest(1)).s.cm).toBe(150); // no picture was taken for this one
    for (let i = 3; i < SHOT_MAX; i++) {
      sh.grab({}, 1, 1, t);
      sh.keep(s(i), words);
      t += SHOT_EVERY_MS;
    }
    expect(sh.due(t)).toBe(false);
    sh.reset();
    expect(sh.due(t)).toBe(true);
  });
  it("the page says the sum and has Save and Close", () => {
    const h = shotHtml({ lang: "en", lines: ["a < b"], esc: x => x.replace("<", "&lt;") });
    expect(h).toContain("a &lt; b");
    expect(h).toMatch(/shotSave.*Save picture/);
    expect(h).toMatch(/shotClose/);
    expect(shotHtml({ lang: "hi", lines: [], esc: x => x })).toMatch(/तस्वीर सहेजें/);
  });
});
