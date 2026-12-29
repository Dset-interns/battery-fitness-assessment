// Back returns to the page the user came from (src/app/navTrail.js).
import { describe, it, expect } from "vitest";
import { stepTrail } from "@src/app/navTrail.js";

const UP = /** @type {Record<string, string>} */ ({
  cell: "session",
  capture: "cell",
  reports: "session",
  report: "reports",
  login: "settings",
});
const up = (/** @type {string} */ r) => UP[r] || "home";
const walk = (/** @type {string[]} */ ...pages) =>
  pages.reduce((/** @type {string[]} */ t, p) => stepTrail(t, p, up), []);
const back = (/** @type {string[]} */ ...pages) => walk(...pages).at(-2);

describe("Back goes to the previous page", () => {
  it("reports and a report opened from home go back home, from the session to the session", () => {
    expect(back("home", "reports")).toBe("home");
    expect(back("home", "report")).toBe("home");
    expect(back("home", "session", "report")).toBe("session");
    expect(back("home", "reports", "report")).toBe("reports");
  });
  it("a test opened from the report goes back to the report", () => {
    expect(back("home", "session", "report", "cell")).toBe("report");
  });
  it("after a recording Back goes to the session, never into the test or the camera", () => {
    expect(walk("home", "session", "cell", "capture", "saved")).toEqual(["home", "session", "saved"]);
  });
  it("no page has a fixed way back: the session goes back to where it was started", () => {
    expect(back("home", "session")).toBe("home");
    expect(back("home", "athletes", "session")).toBe("athletes");
    expect(walk("home", "athletes", "session", "cell", "capture", "saved", "session")).toEqual([
      "home",
      "athletes",
      "session",
    ]);
    expect(back("home", "athletes", "reports", "settings")).toBe("reports");
  });
  it("a form is not returned to", () => {
    expect(back("home", "athletes", "register", "consent")).toBe("athletes");
    expect(back("home", "setup", "consent", "setup")).toBe("home");
  });
  it("the app opened again on a deep page goes up the usual way", () => {
    expect(walk("capture")).toEqual(["home", "session", "cell", "capture"]);
    expect(walk("login")).toEqual(["home", "settings", "login"]);
  });
  it("a result opened from the list of attempts goes back to that list, one just recorded does not", () => {
    const at = walk("home", "session", "cell");
    expect(stepTrail(at, "saved", up, true)).toEqual(["home", "session", "cell", "saved"]);
    expect(stepTrail(at, "saved", up)).toEqual(["home", "session", "saved"]);
  });
});
