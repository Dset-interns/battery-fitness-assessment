// Sit and reach from drawn pictures: the heels on a shiny floor, in the shade, turned or moved, and the hands
// (src/tests/sit-reach/handAndHeels.js).
import { describe, it, expect } from "vitest";
import { pxPerCm } from "@src/vision/ray.js";
import { heelsIn, steadyHeels, shiftOf } from "@src/tests/sit-reach/handAndHeels.js";
import { newSkin } from "@src/tests/sit-reach/skin.js";
import { HEEL, NEAR, empty, heelAt, off, read, scene, see } from "../../helpers/reachScene.js";

describe("the reach from three pictures", () => {
  it("a shiny floor that mirrors the soles does not pull the heels towards the phone", () => {
    expect(off({ past: 0, shine: true })).toBeLessThan(1);
  });
  it("a mirror image as brown as skin (attempt of 27 Dec 2026, 23:43: read 17.3 for a true 23) does not pull a heel either, on one side or on both", () => {
    for (const shine of /** @type {const} */ (["brown", "brown-left"]))
      for (const past of [-10, 0, 10]) expect(off({ past, shine }), `${shine} ${past}`).toBeLessThan(NEAR);
  });
  it("a sole in the shade that is not skin-coloured down to its end in single pictures (28 Dec 2026: perfect holds came out amber): every picture gets the heels where they are, and feet that moved are still seen", () => {
    const good = read({ past: -10 }),
      f = good.floor,
      h = /** @type {any} */ (good.h),
      k = /** @type {number} */ (pxPerCm(h.left, f)),
      shift = { x: 0, y: 0 },
      bad = { left: { x: h.left.x - 9, y: h.left.y - Math.round(6 * k) }, right: h.right },
      pic = scene({ past: -10 }),
      dy = Math.round(3 * k);
    const pics = [good.was, h, bad, h, bad, null].map(heels => ({ pic, heels: /** @type {any} */ (heels), shift })),
      all = steadyHeels(pics, f);
    for (const q of all) {
      expect(Math.abs((q?.left.y ?? NaN) - h.left.y)).toBeLessThanOrEqual(1);
      expect(Math.abs((q?.right.y ?? NaN) - h.right.y)).toBeLessThanOrEqual(1);
    }
    const early = scene({ past: null, z: HEEL + 7 }),
      e = heelAt({ z: HEEL + 7 }).map(p => see(p.x, 0, p.z, 3)),
      moved = steadyHeels([{ pic: early, heels: { left: e[0], right: e[1] }, shift }, ...pics.slice(1)], f)[0];
    expect(moved ? h.left.y - moved.left.y : NaN).toBeGreaterThan(dy / 2);
    expect(Math.abs((moved?.left.y ?? NaN) - e[0].y)).toBeLessThanOrEqual(3);
    expect(steadyHeels([{ pic, heels: null, shift }], f)).toEqual([null]);
  });
  it("a foot that slid 5 cm sideways after sitting has not left its line (28 Dec 2026: feet moved 11.6 cm was said)", () => {
    const good = read({ past: -10 }),
      f = good.floor,
      h = /** @type {any} */ (good.h),
      k = /** @type {number} */ (pxPerCm(h.left, f)),
      shift = { x: 0, y: 0 },
      pic = scene({ past: -10 }),
      wide = scene({ past: null, gap: 40 }),
      [a, b] = heelAt({ gap: 40 }).map(p => see(p.x, 0, p.z, 3));
    const sat = steadyHeels(
      [{ pic: wide, heels: { left: a, right: b }, shift }, ...[1, 2, 3].map(() => ({ pic, heels: h, shift }))],
      f,
    )[0];
    for (const side of /** @type {const} */ (["left", "right"])) {
      expect(Math.abs((sat?.[side].y ?? NaN) - h[side].y)).toBeLessThan(k);
    }
  });
  it("a camera that got a third darker is not a phone that moved", () => {
    const a = empty(),
      b = empty(4);
    for (let i = 0; i < b.data.length; i++) if (i % 4 !== 3) b.data[i] = b.data[i] * 0.66;
    const s = shiftOf(a, b, { x0: 0, y0: 0, x1: 0, y1: 0 }, 6);
    expect([s.x, s.y]).toEqual([4, 0]);
    expect(s.left, "the light is taken out: under a third of the limit of 30").toBeLessThan(10);
  });
  it("no dark line at the heel: the end of the skin is used", () => {
    expect(off({ past: 0, line: false })).toBeLessThan(1.5);
  });
  it("feet a little turned: the line through both heels is used", () => {
    expect(Math.abs(read({ past: 0, turn: 12 }).r?.cm ?? NaN)).toBeLessThan(1.5);
  });
  it("one hand 8 cm ahead of the other is seen", () => {
    const q = read({ past: 0, other: -8 });
    expect(Math.abs(Math.abs(q.sides[0] - q.sides[1]) - 8)).toBeLessThan(1.5);
  });
  it("hands on the thighs: no fingertip", () => {
    const q = read({ past: null });
    expect(q.h).not.toBeNull();
    expect(q.t).toBeNull();
  });
  it("no feet in the picture: no heels", () => {
    const f = read({ past: 0 }).floor,
      e = empty();
    expect(
      heelsIn(
        e,
        newSkin(e, e, { x0: 200, y0: 1300, x1: 900, y1: 1800 }),
        [
          { x: 430, y: 1600 },
          { x: 640, y: 1600 },
        ],
        f,
      ),
    ).toBeNull();
  });
});
