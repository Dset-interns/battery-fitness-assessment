// @ts-nocheck
// The home page: collects what homePage.js shows.
import { cellKey, retestList, sess } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { VW } from "../../app/view.js";
import { TESTS } from "../../tests/batteryTests.js";
import { homeHtml } from "./homePage.js";

export function homeScreen() {
  // src/ui/screens/homePage.js
  const s = state.session ? sess() : null;
  return homeHtml({
    lang: state.lang,
    dark: document.documentElement.dataset.theme === "dark",
    session: s && { done: s.att, total: s.tot, measured: s.g, estimates: s.am, rejected: s.rj },
    athletes: state.athletes.length,
    reports: state.athletes.filter(a =>
      TESTS.some(te => {
        const r = state.results[cellKey(a.id, te.key)];
        return r && r.valid && !r.earlierOnly;
      }),
    ).length,
    noConsent: state.athletes.filter(a => !a.consent).length,
    retests: s ? retestList().length : 0,
    offlineReady: !!VW.offlineReady,
  });
}
