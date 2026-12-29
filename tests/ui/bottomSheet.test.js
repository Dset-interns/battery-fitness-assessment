// The bottom sheet (src/ui/parts/bottomSheet.js): drag anywhere, flick to snap, the list inside scrolls first.
// Synthetic touch events only.
import { describe, it, expect } from "vitest";
import { snapTarget, dragOwner, attachSheet, nearestStop, FLICK_PX_PER_MS } from "@src/ui/parts/bottomSheet.js";

describe("snapTarget", () => {
  it("a slow release goes to the nearer end", () => {
    expect(snapTarget(100, 0, 300)).toBe(0);
    expect(snapTarget(200, 0, 300)).toBe(300);
  });
  it("a flick goes the way it was flicked, even from near the other end", () => {
    expect(snapTarget(20, FLICK_PX_PER_MS + 0.1, 300)).toBe(300);
    expect(snapTarget(280, -(FLICK_PX_PER_MS + 0.1), 300)).toBe(0);
  });
});

describe("dragOwner", () => {
  it("fully open: pulling down at the top of the list moves the sheet; anything else scrolls the list", () => {
    expect(dragOwner(20, 0, 0)).toBe("sheet");
    expect(dragOwner(20, 0, 50)).toBe("scroll");
    expect(dragOwner(-20, 0, 0)).toBe("scroll");
  });
  it("not fully open: any drag moves the sheet", () => {
    expect(dragOwner(-20, 150, 0)).toBe("sheet");
    expect(dragOwner(20, 150, 80)).toBe("sheet");
  });
});

/** a stand-in element that records listeners and style */
const el = () => {
  const ls = /** @type {Record<string, Function>} */ ({});
  return {
    ls,
    style: /** @type {Record<string, string>} */ ({}),
    scrollTop: 0,
    addEventListener: (/** @type {string} */ n, /** @type {Function} */ f) => {
      ls[n] = f;
    },
  };
};
const touch = (/** @type {number} */ y) => ({
  touches: [{ clientY: y }],
  cancelable: true,
  prevented: false,
  preventDefault() {
    this.prevented = true;
  },
});

describe("attachSheet", () => {
  it("a slow drag down past half closes it; a drag back up opens it; moves are reported", () => {
    const sheet = el(),
      seen = /** @type {number[]} */ ([]);
    const s = attachSheet(
      /** @type {any} */ ({ sheet, closed: () => 300, onMove: (/** @type {number} */ o) => seen.push(o) }),
    );
    let t = 0;
    const at = (/** @type {number} */ y) => {
      const e = touch(y);
      globalThis.performance.now = () => (t += 1000);
      return e;
    };
    const now0 = performance.now;
    try {
      sheet.ls.touchstart(at(100));
      const e1 = at(300);
      sheet.ls.touchmove(e1);
      sheet.ls.touchend();
      expect(e1.prevented).toBe(true);
      expect(s.offset()).toBe(300);
      expect(s.isOpen()).toBe(false);
      sheet.ls.touchstart(at(400));
      sheet.ls.touchmove(at(150));
      sheet.ls.touchend();
      expect(s.offset()).toBe(0);
      expect(seen.length).toBeGreaterThan(2);
    } finally {
      performance.now = now0;
    }
  });
  it("open with the list scrolled down: a drag down scrolls the list and does not move the sheet", () => {
    const sheet = el(),
      list = el();
    list.scrollTop = 120;
    const s = attachSheet(/** @type {any} */ ({ sheet, scroller: list, closed: () => 300 }));
    const e = touch(200);
    sheet.ls.touchstart(touch(100));
    sheet.ls.touchmove(e);
    sheet.ls.touchend();
    expect(e.prevented).toBe(false);
    expect(s.offset()).toBe(0);
  });
  it("a tiny move is a tap, not a drag (buttons inside still work)", () => {
    const sheet = el();
    const s = attachSheet(/** @type {any} */ ({ sheet, closed: () => 300 }));
    const e = touch(103);
    sheet.ls.touchstart(touch(100));
    sheet.ls.touchmove(e);
    sheet.ls.touchend();
    expect(e.prevented).toBe(false);
    expect(s.offset()).toBe(0);
  });
  it("starts closed when asked", () => {
    expect(attachSheet(/** @type {any} */ ({ sheet: el(), closed: () => 200, start: "closed" })).offset()).toBe(200);
  });
});

describe("a sheet with a middle place", () => {
  it("rests at the nearest of the three; a flick goes one place on", () => {
    expect(nearestStop(130, 0, [0, 120, 400])).toBe(120);
    expect(nearestStop(20, 0, [0, 120, 400])).toBe(0);
    expect(nearestStop(390, 0, [0, 120, 400])).toBe(400);
    expect(nearestStop(130, 1, [0, 120, 400])).toBe(400);
    expect(nearestStop(300, -1, [0, 120, 400])).toBe(120);
    expect(nearestStop(0, -1, [0, 120, 400])).toBe(0);
  });
  it("starts there, and a tap on the handle opens it and brings it back", () => {
    const handle = el(),
      s = attachSheet(/** @type {any} */ ({ sheet: el(), handle, closed: () => 400, mid: () => 120, start: "mid" }));
    expect(s.offset()).toBe(120);
    handle.ls.click();
    expect(s.offset()).toBe(0);
    handle.ls.click();
    expect(s.offset()).toBe(120);
  });
});
