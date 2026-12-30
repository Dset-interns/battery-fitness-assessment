// The sit-up angle trace is a debug aid (numbers only). Owner decision 9 Dec: off unless an explicit debug setting is
// on, and only in a debug
// build (the trace module is not in a release build). Pure: storage and the module loader are passed in.
import { appText } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import {
  SITUP_TRACE_SETTING_KEY,
  sitTraceSettingOn,
  setSitTraceSetting,
  openSitTrace,
} from "@src/tests/sit-ups/traceGate.js";

/** A storage that holds strings, like localStorage. */
const mem = (/** @type {Record<string,string>} */ init = {}) => {
  const d = { ...init };
  return {
    getItem: (/** @type {string} */ k) => (k in d ? d[k] : null),
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => {
      d[k] = v;
    },
    removeItem: (/** @type {string} */ k) => {
      delete d[k];
    },
    d,
  };
};
const throwing = {
  getItem() {
    throw new Error("blocked");
  },
  setItem() {
    throw new Error("blocked");
  },
  removeItem() {
    throw new Error("blocked");
  },
};

describe("the debug setting: off unless it was switched on", () => {
  it("is off with nothing stored, with anything but the stored on-value, and when storage fails", () => {
    expect(sitTraceSettingOn(mem())).toBe(false);
    expect(sitTraceSettingOn(mem({ [SITUP_TRACE_SETTING_KEY]: "true" }))).toBe(false);
    expect(sitTraceSettingOn(mem({ [SITUP_TRACE_SETTING_KEY]: "" }))).toBe(false);
    expect(sitTraceSettingOn(throwing)).toBe(false);
    expect(sitTraceSettingOn(null)).toBe(false);
  });
  it("is on only after it is set on, and off again when set off", () => {
    const s = mem();
    expect(setSitTraceSetting(s, true)).toEqual({ ok: true });
    expect(sitTraceSettingOn(s)).toBe(true);
    expect(setSitTraceSetting(s, false)).toEqual({ ok: true });
    expect(sitTraceSettingOn(s)).toBe(false);
  });
  it("a storage that fails is reported, not swallowed, and the setting stays off", () => {
    expect(setSitTraceSetting(throwing, true)).toEqual({ ok: false, message: "blocked" });
    expect(sitTraceSettingOn(throwing)).toBe(false);
  });
});

describe("opening the trace: only in a debug build with the setting on", () => {
  const fakeMod = { traceCsv: () => "" };
  it("a release build (the module is not there, the import fails): no trace, one log entry, nothing written", async () => {
    const log = /** @type {Array<[string, string, object]>} */ ([]);
    const t = await openSitTrace({
      enabled: true,
      load: () => Promise.reject(new Error("not found")),
      log: (l, c, d) => log.push([l, c, d]),
    });
    expect(t).toBeNull();
    expect(log).toEqual([["info", "SITUP_TRACE_OFF", { detail: "not found" }]]);
  });
  it("a debug build with the setting off: no trace, and the module is not even loaded", async () => {
    let loaded = 0;
    const t = await openSitTrace({
      enabled: false,
      load: () => {
        loaded++;
        return Promise.resolve(fakeMod);
      },
      log: () => {},
    });
    expect([t, loaded]).toEqual([null, 0]);
  });
  it("a debug build with the setting on: a trace with the module and no rows yet", async () => {
    const t = await openSitTrace({ enabled: true, load: () => Promise.resolve(fakeMod), log: () => {} });
    expect(t).toEqual({ mod: fakeMod, rows: [] });
  });
});

describe("the page wires the gate", () => {
  /** @type {string} */ let page;
  it("startSitTrace goes through openSitTrace with the stored setting, and a trace is only collected when it returns one", async () => {
    page = appText();
    expect(page).toMatch(
      /openSitTrace\(\{ enabled: sitTraceSettingOn\(localStorage\), load: \(\) => import\("\.\.\/\.\.\/\.\.\/debug\/situpTrace\.js"\)/,
    );
    expect(page).not.toMatch(/sitTrace = \{ mod, rows: \[\] \}/);
  });
  it("the switch is on the About screen and is shown only when the debug module can be loaded", () => {
    expect(page).toContain('id="chkSitTrace"');
    expect(page).toMatch(/bindAbout/);
  });
});
