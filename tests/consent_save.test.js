// Job consent-save (CTO re-gate R1 / T13): registering an athlete and recording a consent must check that the save worked.
// When the storage is full (QuotaExceededError) nothing is half-stored: the athlete or the consent is put back as it was, no "Consent recorded"
// message is shown, the assessor is told in both languages, and, because the in-memory consent is what lets an athlete be picked and recorded,
// recording stays blocked until athlete and consent are saved. Synthetic data and a fake storage only.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadLegacy, tEn, moduleGlobals } from "./helpers/legacy.js";
import { createSaveWatch } from "@src/storage/stateSave.js";
import { LEGACY_BACKUP_KEY } from "@src/core/migrate.js";

const STATE_KEY = "sai_ios_state_v5";

/** A localStorage that can be told to refuse every write. */
class FakeStorage {
  constructor() { /** @type {Map<string, string>} */ this.m = new Map(); this.failAll = false; }
  /** @param {string} k */ getItem(k) { return this.m.has(k) ? /** @type {string} */ (this.m.get(k)) : null; }
  /** @param {string} k @param {string} v */
  setItem(k, v) { if (this.failAll) throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" }); this.m.set(k, v); }
  /** @param {string} k */ removeItem(k) { this.m.delete(k); }
}

const FORM = { name: "Test Adult", age: "30", g: "Female", school: "Synthetic School", idType: "none", idNo: "", date: "2026-12-05", motherCm: "", motherSrc: "", fatherCm: "", fatherSrc: "" };
const CONSENT = { v: 1, at: 1, signer: "Test Adult", rel: "self", minor: false, items: { assess: true, video: true, data: true, parentHeight: false, location: false }, sigKey: "s:9:consent:x", sigBytes: 10, assessor: "A" };

describe("consent-save: the page's own functions with a storage that is full", () => {
  /** @type {ReturnType<typeof loadLegacy>} */ let L;
  /** @type {any} */ let ctx = {};
  const load = async (/** @type {FakeStorage} */ storage, /** @type {any} */ over = {}) => {
    const mods = await moduleGlobals();
    const navs = /** @type {string[]} */ ([]), entries = /** @type {any[]} */ ([]), toasts = /** @type {string[]} */ ([]);
    const state = { lang: "en", route: "home", athletes: [{ id: 1, name: "Riya", age: 30, motherCm: 160, motherSrc: "self", fatherCm: 170, fatherSrc: "self" }], results: {}, selectedAthleteId: 1, session: null, sync: null };
    const VW = { picked: {}, toast: null, saveFailed: false };
    const g = { ...mods, createSaveWatch, IC: { info: "<svg></svg>" }, __replace: ["toast", "nav"], recoverRecordings: mods.recover, minSeconds: () => 10, nav: (/** @type {string} */ route) => { navs.push(route); }, t: tEn, localStorage: storage,
      logEvent: (/** @type {string} */ level, /** @type {string} */ code, /** @type {any} */ data) => { entries.push({ level, code, data }); },
      toast: (/** @type {string} */ m) => { toasts.push(m); },
      todayISO: () => "2026-12-05", state, VW,
      LEGACY_BACKUP_KEY, errText: (/** @type {any} */ e) => (e instanceof Error ? e.message : String(e)), ...over.globals };
    L = loadLegacy(g);
    ctx = { state, VW, entries, toasts, storage, navs };
    return L;
  };
  const saved = (/** @type {FakeStorage} */ s) => JSON.parse(s.getItem(STATE_KEY) || "{}");

  // ---- registering an athlete (saveath)
  it("registerAthlete: a full storage takes the athlete out again, leaves the selection and the pick list as they were, and says so", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    ctx.VW.picked = { 1: true };
    expect(L.registerAthlete({ ...FORM })).toBeNull();
    expect(ctx.state.athletes.map((/** @type {any} */ a) => a.id)).toEqual([1]);
    expect([ctx.state.selectedAthleteId, ctx.VW.picked]).toEqual([1, { 1: true }]);
    expect(ctx.toasts).toHaveLength(1);
    expect(ctx.toasts[0]).toMatch(/could not be saved on this phone/);
    expect(ctx.toasts[0]).toMatch(/Nothing was registered/);
    s.failAll = false; L.persist();
    expect(JSON.stringify(saved(s))).not.toContain("Test Adult");      // a later good save does not write the athlete either
  });
  it("registerAthlete: the log entry has the code and no personal data", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    L.registerAthlete({ ...FORM });
    const e = ctx.entries.find((/** @type {any} */ x) => x.code === "ATHLETE_NOT_SAVED");
    expect(e && e.level).toBe("error");
    expect(JSON.stringify(ctx.entries)).not.toMatch(/Test Adult|Synthetic School/);
  });
  it("registerAthlete: a storage that works registers, selects and saves the athlete, with no message", async () => {
    const s = new FakeStorage();
    await load(s);
    const a = L.registerAthlete({ ...FORM });
    expect(a && a.name).toBe("Test Adult");
    expect([ctx.state.selectedAthleteId, ctx.VW.picked[a.id], ctx.toasts]).toEqual([a.id, true, []]);
    expect(saved(s).athletes.map((/** @type {any} */ x) => x.name)).toEqual(["Riya", "Test Adult"]);
  });
  it("registerAthlete: the message has Hindi", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    L.registerAthlete({ ...FORM });
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
  });

  // ---- recording a consent (consentsave)
  it("recordConsent: a full storage puts the athlete back as it was (no consent, parents' heights kept), is not reported as recorded, and says so", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    const a = ctx.state.athletes[0];
    expect(L.recordConsent(a, { ...CONSENT }, true)).toBe(false);
    expect("consent" in a).toBe(false);
    expect([a.motherCm, a.motherSrc, a.fatherCm, a.fatherSrc]).toEqual([160, "self", 170, "self"]);
    expect(ctx.toasts).toHaveLength(1);
    expect(ctx.toasts[0]).toMatch(/could not be saved on this phone/);
    expect(ctx.toasts.join(" ")).not.toMatch(/Consent recorded/);
    expect(ctx.entries.some((/** @type {any} */ e) => e.code === "CONSENT_NOT_SAVED")).toBe(true);
    expect(JSON.stringify(ctx.entries)).not.toMatch(/Riya|Test Adult/);
    s.failAll = false; L.persist();
    expect(saved(s).athletes[0].consent).toBeUndefined();      // a later good save does not write it
  });
  it("recordConsent: a re-signature that cannot be saved keeps the earlier consent (the same object)", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    const a = ctx.state.athletes[0], earlier = { ...CONSENT, signer: "Earlier" };
    a.consent = earlier;
    expect(L.recordConsent(a, { ...CONSENT, signer: "Later" }, false)).toBe(false);
    expect(a.consent).toBe(earlier);
  });
  it("recordConsent: recording is blocked after the failure: the athlete has no consent in memory, so it cannot be picked", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s);
    L.recordConsent(ctx.state.athletes[0], { ...CONSENT }, false);
    expect(ctx.state.athletes.filter((/** @type {any} */ x) => x.consent)).toEqual([]);      // pick, startsession and the sync list all read a.consent
  });
  it("recordConsent: a storage that works records the consent and, without parent height, clears the parents' heights; no message", async () => {
    const s = new FakeStorage();
    await load(s);
    const a = ctx.state.athletes[0];
    expect(L.recordConsent(a, { ...CONSENT }, true)).toBe(true);
    expect([a.consent.signer, a.motherCm, a.fatherCm, ctx.toasts]).toEqual(["Test Adult", null, null, []]);
    expect(saved(s).athletes[0].consent.signer).toBe("Test Adult");
  });
  it("recordConsent: the message has Hindi", async () => {
    const s = new FakeStorage(); s.failAll = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    L.recordConsent(ctx.state.athletes[0], { ...CONSENT }, false);
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
  });

  // ---- the two handlers use them (a second layer, as for finishRecording)
  const page = fs.readFileSync(new URL("../ios/iphone-pwa/index.html", import.meta.url), "utf8");
  const handler = (/** @type {string} */ name, /** @type {string} */ next) => { const at = page.indexOf(`      ${name}: `); return page.slice(at, page.indexOf(`      ${next}: `, at)); };
  it("saveath goes through registerAthlete and leaves the form and the screen alone when it returns null", () => {
    const h = handler("saveath", "addath");
    expect(h).toContain("registerAthlete(R)");
    expect(h).toMatch(/if \(!athlete\) return;/);
    expect(h.indexOf("if (!athlete) return;")).toBeLessThan(h.indexOf("VW.reg = {"));
    expect(h.indexOf("if (!athlete) return;")).toBeLessThan(h.indexOf('nav("consent")'));
    expect(h).not.toMatch(/state\.athletes\.push/);
  });
  it("consentsave goes through recordConsent, shows 'Consent recorded' and goes back only when it returned true, and removes the stored signature when it did not", () => {
    const h = handler("consentsave", "csvresults");
    expect(h).toContain("recordConsent(a,");
    expect(h).not.toMatch(/a\.consent = \{/);
    const ok = h.indexOf("if (!recordConsent("), tick = h.indexOf("Consent recorded");
    expect(ok).toBeGreaterThan(0);
    expect(ok).toBeLessThan(tick);
    expect(h.slice(ok, tick)).toContain("VDB.del(sigKey)");
    expect(h.slice(ok, tick)).toContain("return;");
  });
});
