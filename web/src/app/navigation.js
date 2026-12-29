// @ts-nocheck
// Going from page to page, and the phone's Back.
import { stopCamera } from "../camera/stopCamera.js";
import { rules } from "../protocol/active.js";
import { permittedAttempts } from "../protocol/profiles.js";
import { setAsideEarlier } from "../scoring/newSession.js";
import { todayISO } from "../shared/dates.js";
import { t } from "../shared/i18n.js";
import { logEvent } from "../shared/log.js";
import { TESTS } from "../tests/batteryTests.js";
import { createNavStack } from "./navStack.js";
import { stepTrail } from "./navTrail.js";
import { render, toast } from "./render.js";
import { cellKey } from "./roster.js";
import { persist } from "./save.js";
import { state } from "./state.js";
import { ATH, VW } from "./view.js";

// ---- Navigation: Back always goes up this tree (src/app/navStack.js; Android back button, iOS swipe) ----------
// Starts an assessment for these athletes: fresh (their earlier attempts are kept but no longer count,
// src/scoring/newSession.js), or going on with today's.
export function beginSession(ids, fresh) {
  if (!ids.length) return;
  const before = { session: state.session, results: state.results };
  const mode = VW.mode === "indiv" ? "INDIVIDUAL" : "COACH";
  if (fresh) {
    state.results = setAsideEarlier(state.results, ids, {
      session: state.session,
      atMs: Date.now(),
      permittedOf: k => {
        const a = state.athletes.find(x => String(x.id) === k.split(":")[0]);
        return a ? permittedAttempts(rules(a), k.slice(k.indexOf(":") + 1)).count : null;
      },
    });
    state.session = { mode, athleteIds: ids, startedAt: Date.now(), date: todayISO() };
  } else state.session = { ...state.session, mode, athleteIds: ids };
  if (!persist()) {
    Object.assign(state, before);
    return toast(
      t(
        "The assessment could not be saved on this phone (storage is full). Nothing was changed.",
        "मूल्यांकन इस फ़ोन पर सहेजा नहीं जा सका (स्टोरेज भरा है)। कुछ नहीं बदला।",
      ),
    );
  }
  logEvent("info", fresh ? "SESSION_STARTED" : "SESSION_CONTINUED", { athletes: ids.length });
  if (VW.mode === "indiv") state.sequencing = "ATHLETE_WISE";
  state.selectedAthleteId = ids[0];
  VW.list = state.sequencing === "ATHLETE_WISE" ? "athletes" : "stations";
  VW.askIds = null;
  nav("session");
}

const PARENT = {
  settings: "home",
  athletes: "home",
  about: "settings",
  login: "settings",
  setup: "home",
  session: "home",
  cell: "session",
  manual: "cell",
  capture: "cell",
  saved: "session",
  reports: "session",
  report: "reports",
  roster: "reports",
};

export function nav(route, extra = {}) {
  if (extra.aid != null) state.selectedAthleteId = Number(extra.aid);
  if (extra.key) state.selectedTestKey = extra.key;
  state.route = route;
  VW.sheet = VW.modal = null;
  VW.rm = null;
  VW.retake = extra.retake ? { no: extra.retake, code: null } : null;
  VW.attempt = extra.attempt || null;
  render();
  window.scrollTo(0, 0);
}

export function overlay(k, v) {
  VW[k] = v;
  render();
}

const parentOf = route =>
  route === "manual"
    ? VW.manualFrom || "session"
    : route === "report" && ATH.length === 1
      ? "session"
      : route === "register"
        ? VW.athFrom || "home"
        : route === "consent"
          ? VW.consentReturn || "setup"
          : PARENT[route] || "home";

// The levels from home to what is shown now: the pages of the tree, then an open sheet or pop-up.
export let trail = []; // the pages from home to this one, as they were opened (src/app/navTrail.js)

function navChain() {
  trail = stepTrail(trail, state.route, parentOf, !!VW.attempt);
  const c = trail.map(route => ({ route, sheet: null, modal: null }));
  if (VW.sheet) c.push({ route: state.route, sheet: VW.sheet, modal: null });
  if (VW.modal) c.push({ route: state.route, sheet: VW.sheet, modal: VW.modal });
  return c;
}

function showLevel(l) {
  if (state.route === "capture" && l.route !== "capture") stopCamera();
  state.route = l.route;
  VW.sheet = l.sheet;
  VW.modal = l.modal;
  VW.rm = null;
  VW.retake = null;
  render();
}

export const navStack = createNavStack({ history, chain: navChain, show: showLevel });

export function goBack() {
  const c = navChain();
  if (c.length > 1) showLevel(c[c.length - 2]);
  return c.length > 1;
}

export function openTest(a, te) {
  if (te.m === "manual") {
    VW.manualFrom = "session";
    openManual(a.id, te.key, "session");
  } else nav("cell", { aid: a.id, key: te.key });
}

export function openManual(aid, key, from) {
  const r = state.results[cellKey(aid, key)];
  const te = TESTS.find(x => x.key === key);
  VW.manualFrom = from || "cell";
  VW.entry = { m: "", s: "", val: "" };
  if (r && r.valid && r.value != null) {
    if (te.id === "run") {
      VW.entry.m = String(Math.floor(r.value / 60));
      VW.entry.s = String(Math.round(r.value % 60));
    } else VW.entry.val = String(r.value);
  }
  nav("manual", { aid, key });
}
