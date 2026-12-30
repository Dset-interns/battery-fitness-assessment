// Job consent-save (CTO re-gate R1 / T13): registering an athlete and recording a consent must check that the save
// worked.
// When the storage is full (QuotaExceededError) nothing is half-stored: the athlete or the consent is put back as it
// was, no "Consent recorded"
// message is shown, the assessor is told in both languages, and, because the in-memory consent is what lets an
// athlete be picked and recorded,
// recording stays blocked until athlete and consent are saved. Synthetic data and a fake storage only.
import { appText } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import { actionOf, loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { createSaveWatch } from "@src/storage/stateSave.js";
import { LEGACY_BACKUP_KEY } from "@src/storage/migrate.js";

const STATE_KEY = "sai_ios_state_v5";

/** A localStorage that can be told to refuse every write. */
class FakeStorage {
  constructor() {
    /** @type {Map<string, string>} */ this.m = new Map();
    this.failAll = false;
  }
  /** @param {string} k */ getItem(k) {
    return this.m.has(k) ? /** @type {string} */ (this.m.get(k)) : null;
  }
  /** @param {string} k @param {string} v */
  setItem(k, v) {
    if (this.failAll) throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });
    this.m.set(k, v);
  }
  /** @param {string} k */ removeItem(k) {
    this.m.delete(k);
  }
}

const FORM = {
  name: "Test Adult",
  age: "30",
  g: "Female",
  school: "Synthetic School",
  idType: "none",
  idNo: "",
  date: "2026-12-05",
  motherCm: "",
  motherSrc: "",
  fatherCm: "",
  fatherSrc: "",
};
const CONSENT = {
  v: 1,
  at: 1,
  signer: "Test Adult",
  rel: "self",
  minor: false,
  items: { assess: true, video: true, data: true, parentHeight: false, location: false },
  sigKey: "s:9:consent:x",
  sigBytes: 10,
  assessor: "A",
};

describe("consent-save: the page's own functions with a storage that is full", () => {
  /** @type {ReturnType<typeof loadLegacy>} */ let L;
  /** @type {any} */ let ctx = {};
  const load = async (/** @type {FakeStorage} */ storage, /** @type {any} */ over = {}) => {
    const mods = await moduleGlobals();
    const navs = /** @type {string[]} */ ([]),
      entries = /** @type {any[]} */ ([]),
      toasts = /** @type {string[]} */ ([]);
    const state = {
      lang: "en",
      route: "home",
      athletes: [{ id: 1, name: "Riya", age: 30, motherCm: 160, motherSrc: "self", fatherCm: 170, fatherSrc: "self" }],
      results: {},
      selectedAthleteId: 1,
      session: null,
      sync: null,
    };
    const VW = { picked: {}, toast: null, saveFailed: false };
    const g = {
      ...mods,
      createSaveWatch,
      IC: { info: "<svg></svg>" },
      __replace: ["toast", "nav"],
      recoverRecordings: mods.recover,
      minSeconds: () => 10,
      nav: (/** @type {string} */ route) => {
        navs.push(route);
      },
      t: tEn,
      localStorage: storage,
      logEvent: (/** @type {string} */ level, /** @type {string} */ code, /** @type {any} */ data) => {
        entries.push({ level, code, data });
      },
      toast: (/** @type {string} */ m) => {
        toasts.push(m);
      },
      todayISO: () => "2026-12-05",
      state,
      VW,
      LEGACY_BACKUP_KEY,
      errText: (/** @type {any} */ e) => (e instanceof Error ? e.message : String(e)),
      ...over.globals,
    };
    L = loadLegacy(g);
    ctx = { state, VW, entries, toasts, storage, navs };
    return L;
  };
  const saved = (/** @type {FakeStorage} */ s) => JSON.parse(s.getItem(STATE_KEY) || "{}");

  // ---- registering an athlete (saveath)
  it("registerAthlete: a full storage takes the athlete out again, leaves the selection and the pick list as they were, and says so", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s);
    ctx.VW.picked = { 1: true };
    expect(L.registerAthlete({ ...FORM })).toBeNull();
    expect(ctx.state.athletes.map((/** @type {any} */ a) => a.id)).toEqual([1]);
    expect([ctx.state.selectedAthleteId, ctx.VW.picked]).toEqual([1, { 1: true }]);
    expect(ctx.toasts).toHaveLength(1);
    expect(ctx.toasts[0]).toMatch(/could not be saved on this phone/);
    expect(ctx.toasts[0]).toMatch(/Nothing was registered/);
    s.failAll = false;
    L.persist();
    expect(JSON.stringify(saved(s))).not.toContain("Test Adult"); // a later good save does not write the athlete either
  });
  it("registerAthlete: the log entry has the code and no personal data", async () => {
    const s = new FakeStorage();
    s.failAll = true;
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
    expect([ctx.state.selectedAthleteId, ctx.VW.picked[a.id], ctx.toasts]).toEqual([a.id, undefined, []]); // not picked: it has no consent yet
    expect(saved(s).athletes.map((/** @type {any} */ x) => x.name)).toEqual(["Riya", "Test Adult"]);
  });
  it("registerAthlete: the message has Hindi", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    L.registerAthlete({ ...FORM });
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
  });

  // ---- recording a consent (consentsave)
  it("recordConsent: a full storage puts the athlete back as it was (no consent, parents' heights kept), is not reported as recorded, and says so", async () => {
    const s = new FakeStorage();
    s.failAll = true;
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
    s.failAll = false;
    L.persist();
    expect(saved(s).athletes[0].consent).toBeUndefined(); // a later good save does not write it
  });
  it("recordConsent: a re-signature that cannot be saved keeps the earlier consent (the same object)", async () => {
    const s = new FakeStorage();
    s.failAll = true;
    await load(s);
    const a = ctx.state.athletes[0],
      earlier = { ...CONSENT, signer: "Earlier" };
    a.consent = earlier;
    expect(L.recordConsent(a, { ...CONSENT, signer: "Later" }, false)).toBe(false);
    expect(a.consent).toBe(earlier);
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
    const s = new FakeStorage();
    s.failAll = true;
    await load(s, { globals: { t: (/** @type {string} */ _en, /** @type {string} */ hi) => hi } });
    L.recordConsent(ctx.state.athletes[0], { ...CONSENT }, false);
    expect(ctx.toasts[0]).toMatch(/[ऀ-ॿ]/);
  });

  // ---- an athlete with no saved consent cannot be picked, started or sent (round 2: senior MAJOR 1, MINOR 3)
  // The page's own functions: pickedMap (the setup screen's pick list), eligibleAthletes (the setup count and the ids
  // startsession stores),
  // pickNeedsConsent (the pick handler), athletesToSync (the sync list), consentBlocks (the gate on the cell, manual
  // and capture screens).
  const ids = (/** @type {any[]} */ l) => l.map(a => a.id);
  /**
   * Registers a second athlete the way ACT.saveath does when the assessor is on the setup screen, with a working
   * storage; the consent is not given.
   */
  const registerSecondFromSetup = async (/** @type {FakeStorage} */ s) => {
    await load(s);
    ctx.state.athletes[0].consent = { ...CONSENT };
    ctx.VW.picked = null;
    L.pickedMap(); // the setup screen has been drawn: athlete 1 is picked
    return L.registerAthlete({ ...FORM });
  };
  it("an athlete registered from the setup screen and not yet consented is not picked, not counted, not in the stored session ids", async () => {
    const a = await registerSecondFromSetup(new FakeStorage());
    expect(ctx.VW.picked[a.id], "registering does not pick it").toBeFalsy();
    expect(ids(L.eligibleAthletes(ctx.state.athletes, L.pickedMap())), "count and startsession ids").toEqual([1]);
  });
  it("the same holds if the pick list was dropped and is built again (the setup screen is redrawn)", async () => {
    const a = await registerSecondFromSetup(new FakeStorage());
    ctx.VW.picked = null;
    expect(L.pickedMap()[a.id]).toBe(false);
    expect(ids(L.eligibleAthletes(ctx.state.athletes, L.pickedMap()))).toEqual([1]);
  });
  it("a pick list that says true for an athlete without consent (an old or damaged list) still does not make it eligible", async () => {
    const a = await registerSecondFromSetup(new FakeStorage());
    ctx.VW.picked[a.id] = true;
    expect(ids(L.eligibleAthletes(ctx.state.athletes, ctx.VW.picked))).toEqual([1]);
  });
  it("after the consent is saved the athlete is picked and counted again (the consent-return path rebuilds the list)", async () => {
    const s = new FakeStorage();
    const a = await registerSecondFromSetup(s);
    expect(L.recordConsent(a, { ...CONSENT, sigKey: "s:2:consent:y" }, true)).toBe(true);
    ctx.VW.picked = null; // what ACT.consentsave does after a saved consent
    expect(ids(L.eligibleAthletes(ctx.state.athletes, L.pickedMap()))).toEqual([1, a.id]);
  });
  it("after a consent that could not be saved: it cannot be picked, started, or sent to the server", async () => {
    const s = new FakeStorage();
    const a = await registerSecondFromSetup(s);
    s.failAll = true;
    expect(L.recordConsent(a, { ...CONSENT }, true)).toBe(false);
    ctx.VW.picked = null; // even when the list is rebuilt
    expect(L.pickNeedsConsent(ctx.state.athletes, a.id), "pick sends it to the consent screen").toBe(true);
    expect(L.pickNeedsConsent(ctx.state.athletes, 1), "an athlete with a consent is picked normally").toBe(false);
    expect(ids(L.eligibleAthletes(ctx.state.athletes, L.pickedMap())), "startsession ids and the count").toEqual([1]);
    expect(ids(L.athletesToSync(ctx.state.athletes)), "the sync list").toEqual([1]);
  });
  it("consentBlocks: the cell, manual and capture screens refuse an athlete without a consent, and no other screen is affected", async () => {
    await load(new FakeStorage());
    const withC = { id: 1, consent: { ...CONSENT } },
      without = { id: 2 };
    for (const route of ["cell", "manual", "capture"]) {
      expect(L.consentBlocks(route, [withC, without], 2), route).toBe(true);
      expect(L.consentBlocks(route, [withC, without], 1), route).toBe(false);
    }
    for (const route of ["home", "setup", "consent", "register", "session", "reports", "report", "roster", "saved"])
      expect(L.consentBlocks(route, [withC, without], 2), route).toBe(false);
    expect(
      L.consentBlocks("cell", [without, withC], 99),
      "an unknown id falls back to the first athlete, as curA() does",
    ).toBe(true);
    expect(L.consentBlocks("cell", [], 1), "no athletes").toBe(false);
  });
  it("consentBlocks: the message is in both languages", async () => {
    await load(new FakeStorage());
    expect(L.consentBlockedMessage((/** @type {string} */ en) => en)).toMatch(/consent/i);
    expect(L.consentBlockedMessage((/** @type {string} */ _en, /** @type {string} */ hi) => hi)).toMatch(/[ऀ-ॿ]/);
  });

  // ---- the signature image of an unsaved consent (round 2: senior MINOR 4)
  it("discardUnsavedSignature: deletes the stored image by its key and logs nothing when that works", async () => {
    const deleted = /** @type {string[]} */ ([]);
    await load(new FakeStorage(), {
      globals: {
        VDB: {
          del: async (/** @type {string} */ k) => {
            deleted.push(k);
          },
        },
      },
    });
    await L.discardUnsavedSignature("s:2:consent:z");
    expect([deleted, ctx.entries, ctx.toasts]).toEqual([["s:2:consent:z"], [], []]);
  });
  it("discardUnsavedSignature: a delete that fails is logged once as CONSENT_SIGNATURE_CLEANUP_FAILED (no personal data), does not throw, and changes no state", async () => {
    await load(new FakeStorage(), {
      globals: {
        VDB: {
          del: async () => {
            throw new Error("the media store refused");
          },
        },
      },
    });
    const before = JSON.stringify(ctx.state);
    await expect(L.discardUnsavedSignature("s:2:consent:z")).resolves.toBeUndefined();
    const hits = ctx.entries.filter((/** @type {any} */ e) => e.code === "CONSENT_SIGNATURE_CLEANUP_FAILED");
    expect(hits).toHaveLength(1);
    expect(hits[0].level).toBe("error");
    expect(JSON.stringify(ctx.entries)).not.toMatch(/Riya|Test Adult/);
    expect([JSON.stringify(ctx.state), ctx.navs, ctx.toasts]).toEqual([before, [], []]);
  });

  // ---- the handlers use them (a second layer, as for finishRecording)
  const page = appText();
  const handler = (/** @type {string} */ name) => actionOf(name);
  it("saveath goes through registerAthlete and leaves the form and the screen alone when it returns null", () => {
    const h = handler("saveath");
    expect(h).toContain("registerAthlete(R)");
    expect(h).toMatch(/if \(!athlete\) return;/);
    // the form is reset only after registerAthlete returned an athlete (the edit branch of saveath, which has its own
    // reset, comes before it and is tested in e2e/tests/pages/athlete-edit.spec.mjs)
    expect(h.indexOf("if (!athlete) return;")).toBeLessThan(
      h.indexOf("VW.reg = emptyForm()", h.indexOf("registerAthlete(R)")),
    );
    expect(h.indexOf("if (!athlete) return;")).toBeLessThan(h.indexOf('nav("consent")'));
    expect(h).not.toMatch(/state\.athletes\.push/);
  });
  it("consentsave goes through recordConsent, shows 'Consent recorded' and goes back only when it returned true, and removes the stored signature when it did not", () => {
    const h = handler("consentsave");
    expect(h).toContain("recordConsent(a,");
    expect(h).not.toMatch(/a\.consent = \{/);
    const ok = h.indexOf("if (!recordConsent("),
      tick = h.indexOf("Consent recorded");
    expect(ok).toBeGreaterThan(0);
    expect(ok).toBeLessThan(tick);
    expect(h.slice(ok, tick)).toContain("await discardUnsavedSignature(sigKey);");
    expect(h.slice(ok, tick)).toContain("return;");
  });
  it("startsession, the setup count, pick and the sync list use the functions tested above, and render gates the result screens", () => {
    expect(handler("startsession")).toContain("eligibleAthletes(state.athletes, pickedMap())");
    expect(handler("pick")).toContain("pickNeedsConsent(state.athletes, id)");
    expect(handler("syncnow")).toContain("athletesToSync(state.athletes)");
    // the count on the set-up page needs a tick and a consent (src/ui/screens/athletesPage.js,
    // tests/screens/look/homePage.test.js); the page hands both over as they are
    expect(page).toContain("consent: !!a.consent, picked: !!P[a.id]");
    expect(page).toMatch(
      /function render\(\) \{\s*if \(consentBlocks\(state\.route, state\.athletes, state\.selectedAthleteId\)\)/,
    );
    expect(handler("saveath")).not.toMatch(/picked/);
  });
});
