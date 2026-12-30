// @ts-nocheck
// The session page: collects what sessionPage.js shows.
import { pendingList, retestList, sess } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { ATH, VW } from "../../app/view.js";
import { participantCode } from "../../report/pilotCsv.js";
import { t } from "../../shared/i18n.js";
import { TESTS, tN, tname } from "../../tests/batteryTests.js";
import { barH, esc } from "../parts/html.js";
import { ICON } from "../parts/kit.js";
import { bandOf, fmtS } from "../parts/values.js";
import { BW } from "../texts.js";
import { sessionHtml } from "./sessionPage.js";

/** A longer name than this is written smaller, so that it is never cut beside the button. Layout only. */
const LONG_TITLE = 13;

export function sessionScreen() {
  // the page itself: src/ui/screens/sessionPage.js
  const s = sess();
  const nx = pendingList()[0];
  const single = ATH.length === 1;
  const by = !single && VW.list === "athletes" ? "athletes" : "stations";
  const bw = BW();
  const tests = TESTS.filter(te => te.m !== "planned");
  const cell = (a, te, title) => {
    const b = bandOf(a, te.id);
    return {
      athleteId: a.id,
      testKey: te.key,
      title,
      value: b === "P" ? null : b === "G" || b === "A" ? fmtS(te, a.r[te.id].best) : bw[b],
      band: { G: "sn-ok", A: "sn-est", R: "sn-no" }[b] || "",
      note: b === "A" ? t("Estimate", "अनुमान") : "",
    };
  };
  const groups =
    by === "athletes"
      ? ATH.map((a, i) => ({
          no: String(i + 1),
          title: a.name,
          sub: participantCode(a.id),
          cells: tests.map(te => cell(a, te, tN(te))),
        }))
      : tests.map(te => ({
          no: String(te.n),
          title: tN(te),
          sub: "",
          cells: ATH.map(a => cell(a, te, single ? tname(a, te) : a.name)),
        }));
  const title = single ? ATH[0].name : t("Session", "सत्र");
  const report =
    s.att && nx
      ? `<button class="sn-b sn-rep" data-act="viewreport">${ICON.sheet}${t("Report", "रिपोर्ट")}</button>`
      : "";
  return `<div class="scr pg sn lit${title.length > LONG_TITLE ? " lit-ln" : ""}">${barH(esc(title), "", report)}
${sessionHtml({
  lang: state.lang,
  done: s.att,
  total: s.tot,
  single,
  by,
  groups,
  retests: retestList().length,
  next: nx
    ? {
        athleteId: nx.a.id,
        name: nx.a.name,
        testKey: nx.te.key,
        test: tname(nx.a, nx.te),
        how: nx.te.m === "ai" ? "camera" : "hand",
      }
    : null,
})}</div>`;
}
