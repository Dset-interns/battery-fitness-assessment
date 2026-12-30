// The rules of the shared movements (src/ui/motion/): which way a page goes, and one set of times and curves.
import { appText, notImported, packedStyles } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import { pageWay } from "@src/ui/motion/pages.js";
import { pictureMove } from "@src/ui/motion/press.js";
import { added, ringFrom } from "@src/ui/motion/progress.js";
import { T } from "@src/ui/motion/tokens.js";

describe("pageWay", () => {
  it("forward to a page not on the way here, back to one that is", () => {
    expect(pageWay("session", "cell", ["home", "session"])).toBe("f");
    expect(pageWay("cell", "session", ["home", "session", "cell"])).toBe("b");
  });
  it("between the tabs, and to and from the camera, there is no direction", () => {
    expect(pageWay("home", "reports", ["home"])).toBe("t");
    expect(pageWay("setup", "reports", ["home", "setup"])).toBe("t");
    expect(pageWay("home", "setup", ["home"])).toBe("f");
    expect(pageWay("setup", "home", ["home", "setup"])).toBe("b");
    expect(pageWay("cell", "capture", ["home", "cell"])).toBe("c");
    expect(pageWay("capture", "saved", [])).toBe("c");
  });
  it("nothing moves when the app opens or the same page is drawn again", () => {
    expect(pageWay(null, "home", [])).toBe("");
    expect(pageWay("cell", "cell", ["home", "cell"])).toBe("");
  });
});
describe("the times", () => {
  it("are short enough not to be waited for", () => {
    for (const ms of Object.values(T)) {
      expect(ms).toBeGreaterThanOrEqual(150);
      expect(ms).toBeLessThanOrEqual(450);
    }
  });
  it("are the same four in the styles, and no style has a time of its own beside the endless ones", () => {
    const css = packedStyles();
    expect(Object.fromEntries([...css.matchAll(/--ms-(\w+):(\d+)ms/g)].map(m => [m[1], Number(m[2])]))).toEqual(T);
    const own = [...css.matchAll(/(?:transition|animation):[^;}]*/g)]
      .map(m => m[0])
      .filter(x => /[\d.]+m?s\b/.test(x.replace(/var\([^)]*\)|\b0(?:ms|s)\b/g, "")) && !/infinite|sp-late/.test(x));
    expect(own).toEqual(["transition:visibility 0s .2s"]);
  });
  it("the page and its modules take what leaves from one place", () => {
    const html = appText();
    expect(notImported(["createPageMotion", "patch", "bindPress", "playStart"])).toEqual([]);
    expect(html).toMatch(/patch\(root, html\); else root\.innerHTML = html;/);
  });
});
describe("the picture in a button", () => {
  const b = (/** @type {string} */ id) =>
    /** @type {any} */ ({ matches: (/** @type {string} */ s) => s.split(",").includes(id) });
  it("Back steps to the left, the camera switch turns over, any other button has none", () => {
    expect(JSON.stringify(pictureMove(b("[data-act=back]")))).toContain("-7px");
    expect(JSON.stringify(pictureMove(b("#hsFlip")))).toContain("-180deg");
    expect(pictureMove(b("#other"))).toBeNull();
  });
});
describe("what was just done", () => {
  it("a ring moves on only when the same ring has grown", () => {
    expect(ringFrom(60, 70)).toBe(60);
    expect(ringFrom(0, 10)).toBe(0);
    expect(ringFrom(70, 70)).toBeNull();
    expect(ringFrom(70, 60)).toBeNull();
    expect(ringFrom(undefined, 70)).toBeNull();
  });
  it("only what is new in a list seen before draws its border", () => {
    expect(added(new Set(["1:height|50 cm"]), ["1:height|50 cm", "1:weight|46 kg"])).toEqual(["1:weight|46 kg"]);
    expect(added(new Set(["1:height|50 cm"]), ["1:height|51 cm"])).toEqual(["1:height|51 cm"]);
    expect(added(undefined, ["1:height|50 cm"])).toEqual([]);
  });
});
