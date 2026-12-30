// Finding the A4 sheet in a drawn picture (src/vision/sheet/a4Find.js).
import { describe, it, expect } from "vitest";
import { findA4, findA4In, mid } from "@src/vision/sheet/a4Find.js";
import { sheetPlane } from "@src/vision/sheet/a4Plane.js";
import { A4_RATIO } from "@src/vision/sheet/a4Detect.js";

const W = 540,
  H = 960;
/** a wall of grey `wall`, with rectangles (x, y, w, h, value, soft = ramp px) and a little noise */
function scene(
  wall = 120,
  rects = /** @type {Array<{x: number, y: number, w: number, h: number, v: number, soft?: number}>} */ ([]),
  noise = 1.5,
) {
  const g = new Uint8Array(W * H);
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = wall;
      for (const r of rects) {
        const dx = Math.min(x - r.x, r.x + r.w - 1 - x),
          dy = Math.min(y - r.y, r.y + r.h - 1 - y),
          d = Math.min(dx, dy),
          soft = r.soft || 0;
        if (d >= 0) v = soft ? wall + (r.v - wall) * Math.min(1, (d + 1) / soft) : r.v;
      }
      g[y * W + x] = Math.max(0, Math.min(255, v + (rnd() - 0.5) * 2 * noise));
    }
  return g;
}
/** a face-on A4 sheet 100 px long (long side up) */
const sheet = (/** @type {number} */ v, /** @type {number} */ x = 380, /** @type {number} */ y = 300) => ({
  x,
  y,
  w: 71,
  h: 100,
  v,
});

describe("findA4: a face-on sheet", () => {
  it("a clear white sheet: found, upright, 100 px long, sharp edges", () => {
    const c = findA4(scene(110, [sheet(235)]), W, H);
    expect(c.length).toBeGreaterThan(0);
    expect(c[0].kind).toBe("upright");
    expect(c[0].longPx).toBeGreaterThan(98);
    expect(c[0].longPx).toBeLessThan(102);
    expect(c[0].edge).toBeGreaterThan(30);
  });
  it("a white sheet on a nearly white wall (only 9 grey levels brighter): still found", () => {
    const c = findA4(scene(215, [sheet(224)]), W, H);
    expect(c.length).toBeGreaterThan(0);
    expect(c[0].kind).toBe("upright");
    expect(Math.abs(c[0].longPx - 100)).toBeLessThan(3);
  });
  it("a sheet in a dim room (wall 60, sheet 80): found", () => {
    const c = findA4(scene(60, [sheet(80)]), W, H);
    expect(c.length).toBeGreaterThan(0);
    expect(Math.abs(c[0].longPx - 100)).toBeLessThan(3);
  });
  it("a sheet turned on its side (landscape) is the same sheet: long side still 100 px", () => {
    const c = findA4(scene(110, [{ x: 300, y: 400, w: 100, h: 71, v: 235 }]), W, H);
    expect(c[0].kind).toBe("upright");
    expect(Math.abs(c[0].longPx - 100)).toBeLessThan(3);
  });
  it("nothing but a wall: nothing found", () => {
    expect(findA4(scene(120, []), W, H)).toEqual([]);
  });
  it("a shape cut off by the picture's edge is not used", () => {
    expect(
      findA4(scene(110, [{ x: 0, y: 300, w: 71, h: 100, v: 235 }]), W, H).filter(c => c.kind === "upright"),
    ).toEqual([]);
  });
  it("a shape that is not in the ratio of an A4 (a square) is not a sheet", () => {
    expect(findA4(scene(110, [{ x: 300, y: 300, w: 90, h: 90, v: 235 }]), W, H)).toEqual([]);
  });
});

describe("findA4: reflections and several shapes", () => {
  it("a bright patch with soft edges (a reflection, fading over 25 px) is not taken as a sheet", () => {
    expect(findA4(scene(110, [{ x: 300, y: 300, w: 110, h: 155, v: 200, soft: 25 }]), W, H)).toEqual([]);
  });
  it("a real sheet and a soft reflection: the sheet is first and the reflection is not a candidate", () => {
    const c = findA4(scene(110, [sheet(235, 100, 300), { x: 330, y: 500, w: 110, h: 155, v: 200, soft: 25 }]), W, H);
    expect(c.length).toBe(1);
    expect(Math.abs(mid(c[0]).x - 135.5)).toBeLessThan(4);
  });
  it("two real sheets: both are candidates", () => {
    const c = findA4(scene(110, [sheet(235, 100, 300), { x: 330, y: 500, w: 71, h: 100, v: 175 }]), W, H);
    expect(c.length).toBe(2);
    expect(c.map(q => Math.round(mid(q).x)).sort((a, b) => a - b)).toEqual([135, 365]);
  });
});

describe("findA4: the shape decides, not the colour", () => {
  /** an RGBA picture: a wall colour, shapes painted on it (a test per pixel), a little noise */
  function rgbaScene(
    /** @type {number[]} */ wall,
    /** @type {Array<{inside: (x: number, y: number) => boolean, c: number[]}>} */ shapes,
    noise = 2,
  ) {
    const d = new Uint8ClampedArray(W * H * 4);
    let seed = 11;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let c = wall;
        for (const s of shapes) if (s.inside(x, y)) c = s.c;
        for (let k = 0; k < 3; k++) d[4 * (y * W + x) + k] = c[k] + (rnd() - 0.5) * 2 * noise;
        d[4 * (y * W + x) + 3] = 255;
      }
    return sheetPlane(d, W * H);
  }
  const WHITE = [238, 238, 236],
    YELLOW = [250, 222, 40];
  /** a sheet turned by `deg` around its middle (cx, cy), long side `L` px */
  const turned = (
    /** @type {number} */ cx,
    /** @type {number} */ cy,
    /** @type {number} */ L,
    /** @type {number} */ deg,
  ) => {
    const a = (deg * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a),
      hl = L / 2,
      hs = L / A4_RATIO / 2;
    return (/** @type {number} */ x, /** @type {number} */ y) => {
      const u = (x + 0.5 - cx) * c + (y + 0.5 - cy) * s,
        v = -(x + 0.5 - cx) * s + (y + 0.5 - cy) * c;
      return Math.abs(u) <= hs && Math.abs(v) <= hl;
    };
  };
  it("a white sheet on a bright yellow wall (nearly as bright in grey): found, length right", () => {
    const c = findA4(rgbaScene(YELLOW, [{ inside: turned(300, 400, 110, 0), c: WHITE }]), W, H);
    expect(c.length).toBeGreaterThan(0);
    expect(Math.abs(c[0].longPx - 110)).toBeLessThan(1);
  });
  it("a white sheet on a yellow wall, turned 20 degrees: found, length right", () => {
    const c = findA4(rgbaScene(YELLOW, [{ inside: turned(300, 400, 120, 20), c: WHITE }]), W, H);
    expect(c.length).toBeGreaterThan(0);
    expect(Math.abs(c[0].longPx - 120)).toBeLessThan(1);
  });
  it("a round white sink (an oval about the size of a sheet) is not a sheet", () => {
    const sink = (/** @type {number} */ x, /** @type {number} */ y) =>
      ((x - 250) / 45) ** 2 + ((y - 500) / 64) ** 2 <= 1;
    expect(findA4(rgbaScene([120, 110, 100], [{ inside: sink, c: WHITE }]), W, H)).toEqual([]);
  });
  it("a white shape with well rounded corners, in the ratio of a sheet, is not a sheet", () => {
    const rr = (/** @type {number} */ x, /** @type {number} */ y) => {
      const dx = Math.max(0, Math.abs(x - 250) - (36 - 18)),
        dy = Math.max(0, Math.abs(y - 500) - (51 - 18));
      return Math.abs(x - 250) <= 36 && Math.abs(y - 500) <= 51 && dx * dx + dy * dy <= 18 * 18;
    };
    expect(findA4(rgbaScene([120, 110, 100], [{ inside: rr, c: WHITE }]), W, H)).toEqual([]);
  });
  it("a long white strip (a sink edge, a tube light) is not a sheet", () => {
    expect(
      findA4(
        rgbaScene([120, 110, 100], [{ inside: (x, y) => x >= 150 && x < 350 && y >= 600 && y < 640, c: WHITE }]),
        W,
        H,
      ),
    ).toEqual([]);
  });
  it("the sheet's length is measured to a fraction of a pixel (a 95.5 px sheet)", () => {
    const c = findA4(rgbaScene([110, 110, 110], [{ inside: turned(300, 400, 95.5, 0), c: WHITE }]), W, H);
    expect(c.length).toBeGreaterThan(0);
    expect(Math.abs(c[0].longPx - 95.5)).toBeLessThan(0.5);
  });
});

describe("findA4: sheets that are harder to find", () => {
  const text = [0, 1, 2, 3, 4].map(i => ({ x: 392, y: 312 + i * 16, w: 46, h: 5, v: 70 }));
  it("a sheet with lines of printed text on it (about a quarter dark): still found, 100 px long", () => {
    const c = findA4(scene(110, [sheet(235), ...text]), W, H);
    expect(c.length).toBeGreaterThan(0);
    expect(c[0].kind).toBe("upright");
    expect(Math.abs(c[0].longPx - 100)).toBeLessThan(3);
  });
  it("a sheet in a very dim room (wall 45, sheet 62): found", () => {
    const c = findA4(scene(45, [sheet(62)]), W, H);
    expect(c.length).toBeGreaterThan(0);
    expect(Math.abs(c[0].longPx - 100)).toBeLessThan(3);
  });
  it("says why shapes were passed over (numbers for reading from the phone)", () => {
    const dbg = /** @type {any} */ ({});
    findA4(scene(110, [{ x: 300, y: 300, w: 90, h: 90, v: 235 }]), W, H, { dbg });
    expect(dbg.rej.ratio).toBeGreaterThan(0);
    expect(dbg.near.why).toBe("ratio");
    expect(dbg.near.ratio).toBeCloseTo(1, 1);
  });
});

describe("findA4: the edge search (a sheet covered in print, on a busy cloth, beside a patch of nearly the same colour)", () => {
  /**
   * a cloth of random coloured blocks, a cream patch touching the sheet's left side, and the sheet with dense
   * lines of print
   */
  function busy(/** @type {number} */ L, /** @type {number} */ x0, /** @type {number} */ y0) {
    const S = Math.round(L / A4_RATIO),
      d = new Uint8ClampedArray(W * H * 4);
    let seed = 3;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const pal = [
      [150, 30, 40],
      [200, 170, 120],
      [90, 40, 30],
      [230, 200, 150],
      [60, 60, 90],
      [180, 60, 50],
    ];
    const flowers = Array.from({ length: 1400 }, () => ({
      x: rnd() * W,
      y: rnd() * H,
      r: 3 + rnd() * 9,
      c: pal[Math.floor(rnd() * pal.length)],
    })); // a floral cloth: round flowers of six colours on red
    const cloth = new Array(W * H).fill(null);
    for (const fl of flowers)
      for (let y = Math.max(0, Math.floor(fl.y - fl.r)); y < Math.min(H, fl.y + fl.r); y++)
        for (let x = Math.max(0, Math.floor(fl.x - fl.r)); x < Math.min(W, fl.x + fl.r); x++)
          if ((x - fl.x) ** 2 + (y - fl.y) ** 2 <= fl.r ** 2) cloth[y * W + x] = fl.c;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let c = /** @type {number[]} */ (cloth[y * W + x] || [140, 25, 35]);
        if (x >= x0 - 30 && x < x0 && y >= y0 - 10 && y < y0 + L + 10) c = [232, 222, 200]; // the cream patch
        if (x >= x0 && x < x0 + S && y >= y0 && y < y0 + L) {
          c = [240, 240, 236];
          const u = x - x0,
            v = y - y0;
          if (u >= 6 && u < S - 6 && v >= 8 && v < L - 8 && v % 5 < 2 && (u * 7 + v * 3) % 11 < 7) c = [40, 40, 40]; // print
        }
        for (let k = 0; k < 3; k++) d[4 * (y * W + x) + k] = c[k] + (rnd() - 0.5) * 4;
        d[4 * (y * W + x) + 3] = 255;
      }
    return sheetPlane(d, W * H);
  }
  it("found, with the length right to a pixel", () => {
    const dbg = /** @type {any} */ ({}),
      c = findA4(busy(120, 260, 380), W, H, { dbg });
    expect(c.length, JSON.stringify(dbg)).toBeGreaterThan(0);
    expect(Math.abs(c[0].longPx - 120)).toBeLessThan(1);
  });
  it("a small, far sheet (70 px) in the same scene: found", () => {
    const c = findA4(busy(70, 260, 380), W, H);
    expect(c.length).toBeGreaterThan(0);
    expect(Math.abs(c[0].longPx - 70)).toBeLessThan(1);
  });
});

describe("findA4In: only a box of the picture (the live look around a locked sheet)", () => {
  it("finds the sheet inside the box, in the whole picture's px; nothing outside the box", () => {
    const g = scene(110, [sheet(235, 380, 300)]);
    const c = findA4In(g, W, H, { x0: 300, y0: 220, x1: 520, y1: 480 });
    expect(c.length).toBeGreaterThan(0);
    expect(Math.abs(c[0].longPx - 100)).toBeLessThan(0.5);
    expect(Math.abs(mid(c[0]).x - 415.5)).toBeLessThan(1);
    expect(Math.abs(mid(c[0]).y - 349.5)).toBeLessThan(1);
    expect(findA4In(g, W, H, { x0: 0, y0: 500, x1: 300, y1: 900 })).toEqual([]);
  });
});

describe("the corner check (24 Dec 2026: a sheet with writing in its top corner, on a wall lit from above, was passed over as a round shape)", () => {
  /**
   * a 58 x 81 px sheet 25 levels brighter than a wall that gets `falls` levels darker down the sheet; ink: writing
   * that starts `at` px from the top-left corner; radius: rounded corners
   */
  const lit = (
    /** @type {{falls?: number, at?: number[]|null, radius?: number, corners?: number}} */ {
      falls = 0,
      at = null,
      radius = 0,
    },
  ) => {
    const g = new Uint8Array(W * H),
      L = 143,
      T = 526;
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const u = x - L,
          v = y - T,
          dx = Math.max(radius - u, u - (57 - radius), 0),
          dy = Math.max(radius - v, v - (80 - radius), 0),
          on = u >= 0 && v >= 0 && u < 58 && v < 81 && Math.hypot(dx, dy) <= Math.max(radius, 0.5);
        let q = 150 - (falls * v) / 81 + (on ? 25 : 0);
        if (at && u >= at[0] && u < 30 && v >= at[1] && v < at[1] + 4 && (x >> 1) % 3) q -= 60;
        g[y * W + x] = Math.max(0, Math.min(255, q + (rnd() - 0.5) * 4));
      }
    return findA4In(g, W, H, { x0: 80, y0: 460, x1: 270, y1: 680 });
  };
  it("light that falls off down the wall: found, the length right", () => {
    for (const falls of [15, 30, 50]) {
      const c = lit({ falls });
      expect(c.length, String(falls)).toBeGreaterThan(0);
      expect(Math.abs(c[0].longPx - 81)).toBeLessThan(1.5);
    }
  });
  it("writing at one corner, with even and uneven light: found, the length right", () => {
    for (const falls of [0, 15, 30])
      for (const at of [
        [4, 3],
        [5, 4],
        [6, 5],
      ]) {
        const c = lit({ falls, at });
        expect(c.length, `${falls} ${at}`).toBeGreaterThan(0);
        expect(Math.abs(c[0].longPx - 81), `${falls} ${at}`).toBeLessThan(1.5);
      }
  });
  it("rounded corners are still not a sheet, in even and uneven light", () => {
    for (const falls of [0, 30])
      for (const radius of [14, 20, 28]) expect(lit({ falls, radius }), `${falls} ${radius}`).toEqual([]);
  });
});
