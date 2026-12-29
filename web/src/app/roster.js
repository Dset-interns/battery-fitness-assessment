// @ts-nocheck
// Who is tested, what is done, and who is next.
import { todayISO } from "../shared/dates.js";
import { t } from "../shared/i18n.js";
import { BATTERY_TESTS, TESTS } from "../tests/batteryTests.js";
import { bandOf } from "../ui/parts/values.js";
import { state } from "./state.js";
import { ATH, VW } from "./view.js";

export function cellKey(athleteId, testKey) {
  return `${athleteId}:${testKey}`;
}

// The roster for the running session. Falls back to every registered athlete
// until a session has been started from Session Setup.
export function rosterAthletes() {
  const ids = state.session?.athleteIds;
  const list = ids?.length ? state.athletes.filter(a => ids.includes(a.id)) : state.athletes;
  return list.length ? list : state.athletes;
}

function getTraversal() {
  const cells = [];
  const roster = rosterAthletes();
  if (state.sequencing === "ATHLETE_WISE") {
    for (const a of roster) {
      for (const test of BATTERY_TESTS) cells.push({ athleteId: a.id, testKey: test.key });
    }
  } else {
    for (const test of BATTERY_TESTS) {
      for (const a of roster) cells.push({ athleteId: a.id, testKey: test.key });
    }
  }
  return cells;
}

// ------------------------------------------------------------------------- Scale Calibration Ladder (Rung 1/2
// Tape/Person -> Rung 3 Athlete Height -> Rung 4 Portrait Pinhole Optics)
// ------------------------------------------------------------------------- A scale reference is only good for the
// session and the camera position it was set in: it is stamped with the session, and, when it was set from the
// live camera, with a small picture of the scene, so a later capture can see that the phone has moved
// (cameraMoved).
export const sessionStamp = () => String(state.session?.startedAt ?? state.session?.date ?? "none");

export const ageGrp = a => a.g; // gender label; age no longer changes any test rule

export function athSummary(a) {
  let rec = 0;
  let ai = 0;
  let g = 0;
  let am = 0;
  let rj = 0;
  let nr = 0;
  const rt = [];
  const lim = [];
  TESTS.forEach(te => {
    const r = a.r[te.id];
    const b = bandOf(a, te.id);
    if (r.status === "rec") {
      rec++;
      if (te.m === "ai") ai++;
      if (b === "G") g++;
      if (b === "A") am++;
    }
    if (b === "R") rj++;
    if (b === "P" || b === "N") nr++;
    if (r.retest) rt.push(te);
    if (r.limit && !r.retest) lim.push(te);
  });
  return { rec, ai, g, am, rj, nr, rt, lim };
}

export function spreadOf(te, r) {
  const v = r.attempts.filter(x => x.ok).map(x => x.v);
  return v.length < 2 ? null : Math.max(...v) - Math.min(...v);
}

export function sess() {
  let att = 0;
  let tot = 0;
  let g = 0;
  let am = 0;
  let rj = 0;
  let pe = 0;
  ATH.forEach(a =>
    TESTS.forEach(te => {
      if (te.m === "planned") return;
      tot++;
      const b = bandOf(a, te.id);
      if (b !== "P") att++;
      if (b === "G") g++;
      if (b === "A") am++;
      if (b === "R") rj++;
      if (b === "P") pe++;
    }),
  );
  return { att, tot, g, am, rj, pe };
}

export function pendingList() {
  const q = [];
  getTraversal().forEach(c => {
    const te = TESTS.find(x => x.key === c.testKey);
    const a = ATH.find(x => x.id === c.athleteId);
    if (!te || !a || te.m === "planned") return;
    if (bandOf(a, te.id) === "P") q.push({ a, te });
  });
  return q;
}

export function retestList() {
  const q = [];
  TESTS.forEach(te =>
    ATH.forEach(a => {
      const r = a.r[te.id];
      if (r.retest) q.push({ a, te, why: r.retest });
    }),
  );
  return q;
}

export const headline = sm =>
  `${sm.rec} ${t("of 10 tests recorded", "/10 टेस्ट दर्ज")} · ${sm.ai} ${t("measured by AI", "AI द्वारा मापे")} · ` +
  (sm.rt.length ? `${sm.rt.length} ${t("to re-test", "दोबारा टेस्ट")}` : t("nothing to re-test", "दोबारा टेस्ट नहीं"));

export const sessDate = () => state.session?.date || todayISO();

// Who may be put in a session: picked AND with a saved consent. The setup count and the ids startsession stores
// both come from here, so an athlete who has no consent (registered from the setup screen and not signed, or a
// consent that could not be saved) is never counted or started, whatever the pick list says. (CN-7.1.1, U-DP.1/2;
// job consent-save, senior review MAJOR 1.)
export function eligibleAthletes(athletes, picked) {
  return athletes.filter(a => a.consent && picked[a.id]);
}

// The pick handler sends an athlete without a consent to the consent screen instead of picking it.
export function pickNeedsConsent(athletes, id) {
  return !athletes.find(x => x.id === id)?.consent;
}

// The athletes whose records are sent to the server: those with a signed consent.
export function athletesToSync(athletes) {
  return athletes.filter(a => a.consent);
}

// Screens that enter or record a result for the selected athlete. They refuse an athlete without a saved consent
// (fail closed); the athlete is the one curA() would give (the selected one, else the first).
export function consentBlocks(route, athletes, athleteId) {
  const CONSENT_ROUTES = ["cell", "manual", "capture"]; // the screens that enter or record a result
  if (!CONSENT_ROUTES.includes(route)) return false;
  const a = athletes.find(x => x.id === athleteId) || athletes[0];
  return !!a && !a.consent;
}

export function consentBlockedMessage(tr) {
  return tr(
    "This athlete has no saved consent, so no result can be recorded yet. Sign the consent first.",
    "इस एथलीट की सहमति सहेजी नहीं है, इसलिए अभी कोई नतीजा दर्ज नहीं हो सकता। पहले सहमति पर हस्ताक्षर करें।",
  );
}

export function pickedMap() {
  if (!VW.picked) {
    VW.picked = {};
    const ids = state.session?.athleteIds;
    state.athletes.forEach(a => {
      VW.picked[a.id] = !!a.consent && (ids ? ids.includes(a.id) : true);
    });
    if (VW.mode === "indiv") {
      const f = state.athletes.find(a => VW.picked[a.id]);
      VW.picked = {};
      if (f) VW.picked[f.id] = true;
    }
  }
  return VW.picked;
}
