// The phone's Back always goes up the page tree (src/app/navStack.js). A stand-in browser history that, like the real
// one, answers go() later.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createNavStack, GO_TIMEOUT_MS } from "@src/app/navStack.js";

const PARENT = /** @type {Record<string, string>} */ ({
  session: "home",
  setup: "home",
  height: "session",
  weight: "session",
  camera: "height",
  result: "session",
});
function app(start = "home", deadGo = false) {
  let entries = /** @type {any[]} */ ([null]),
    i = 0,
    page = start,
    exits = 0;
  const history = {
    get state() {
      return entries[i];
    },
    replaceState: (/** @type {any} */ s) => {
      entries[i] = s;
    },
    pushState: (/** @type {any} */ s) => {
      entries = [...entries.slice(0, i + 1), s];
      i++;
    },
    go: (/** @type {number} */ n) => {
      if (!deadGo)
        setTimeout(() => {
          i += n;
          nav.popped(entries[i]);
        }, 5);
    },
  };
  const chain = () => {
    const c = [page];
    while (c[0] !== "home") c.unshift(PARENT[c[0]]);
    return c;
  };
  const nav = createNavStack({
    history,
    chain,
    show: l => {
      page = l;
      nav.sync();
    },
  });
  nav.sync();
  const settle = () => vi.advanceTimersByTime(GO_TIMEOUT_MS * 3);
  return {
    go: (/** @type {string} */ p) => {
      page = p;
      nav.sync();
    },
    settle,
    back: () => {
      if (i === 0) {
        exits++;
        return;
      }
      i--;
      nav.popped(entries[i]);
      settle();
    },
    forward: () => {
      if (i < entries.length - 1) {
        i++;
        nav.popped(entries[i]);
        settle();
      }
    },
    page: () => page,
    depth: () => i,
    exits: () => exits,
    open: (/** @type {string[]} */ ...ps) => {
      for (const p of ps) {
        page = p;
        nav.sync();
        settle();
      }
    },
  };
}
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Back", () => {
  it("field test 23 Dec: after a recording, Back from the session goes home, never into the result, the camera or Height", () => {
    const a = app();
    a.open("session", "height", "camera", "result", "session");
    a.back();
    expect(a.page()).toBe("home");
    a.back();
    expect(a.exits()).toBe(1);
  });
  it("from every page Back goes to its parent, however it was reached", () => {
    const a = app();
    a.open("session", "height", "camera", "result", "weight", "height", "camera");
    for (const p of ["height", "session", "home"]) {
      a.back();
      expect(a.page()).toBe(p);
    }
  });
  it("the app opened again on a deep page: Back still goes up, then leaves", () => {
    const a = app("camera");
    for (const p of ["height", "session", "home"]) {
      a.back();
      expect(a.page()).toBe(p);
    }
    a.back();
    expect(a.exits()).toBe(1);
  });
  it("pages changed quickly, before the browser has answered, end up right", () => {
    const a = app();
    a.open("session", "height", "camera");
    a.go("session");
    a.go("weight");
    a.settle();
    expect(a.page()).toBe("weight");
    expect(a.depth()).toBe(2);
    a.back();
    expect(a.page()).toBe("session");
  });
  it("a swipe forward does not bring back a page that was left", () => {
    const a = app();
    a.open("session", "height");
    a.back();
    a.forward();
    expect(a.page()).toBe("session");
    a.back();
    expect(a.page()).toBe("home");
  });
  it("a browser that never answers does not leave Back stuck", () => {
    const a = app("home", true);
    a.open("session", "height");
    a.go("session");
    a.settle();
    a.go("height");
    a.settle();
    expect(a.page()).toBe("height");
  });
});
