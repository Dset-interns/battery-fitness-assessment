// @ts-nocheck
// The session page: collects what sessionPage.js shows.
import { pendingList, retestList, sess } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { ATH, VW } from "../../app/view.js";
import { participantCode } from "../../report/pilotCsv.js";
import { t } from "../../shared/i18n.js";
import { TESTS, tN, tname } from "../../tests/batteryTests.js";
import { barH, esc, shape } from "../parts/html.js";
import { bandOf, fmtS } from "../parts/values.js";
import { BW } from "../texts.js";
import { sessionHtml } from "./sessionPage.js";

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
      mark: b === "P" ? "" : shape(b, 12),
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
  return `<div class="scr pg sn">${barH(single ? esc(ATH[0].name) : t("Session", "सत्र"))}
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
  counts: [
    { mark: shape("G", 12), label: t("Measured", "मापे गए"), n: s.g },
    { mark: shape("A", 12), label: t("Estimates", "अनुमान"), n: s.am },
    { mark: shape("R", 12), label: bw.R, n: s.rj },
  ],
})}</div>`;
}
