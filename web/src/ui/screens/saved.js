// @ts-nocheck
// The page after a recording: result, reasons, what is next.
import { cellKey, pendingList } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { VW, curA } from "../../app/view.js";
import { rules } from "../../protocol/active.js";
import { permittedAttempts } from "../../protocol/profiles.js";
import { attemptsView } from "../../scoring/attempts.js";
import { lastRecorded } from "../../scoring/lastRecorded.js";
import { earlierCount } from "../../scoring/newSession.js";
import { renderReason } from "../../scoring/reasons.js";
import { methodText, shortWhy } from "../parts/resultView.js";
import { t } from "../../shared/i18n.js";
import { TESTS, TKEY, dT, tN, tname } from "../../tests/batteryTests.js";
import { SNAP_MS, attachSheet } from "../parts/bottomSheet.js";
import { esc, noDash } from "../parts/html.js";
import { meterHtml } from "../parts/meterView.js";
import { attemptBoxes, mainStep, resultSheetHtml } from "../parts/resultSheet.js";
import { bandOf, fmtS, fmtV } from "../parts/values.js";
import { X } from "../texts.js";
import { bindShots } from "./pictureViewer.js";
import { attemptLabel, replacedLine } from "./testAttempts.js";

// Saved result sheet with "Next up" (replaces the old jump back to the test screen)
export function savedScreen() {
  const a = curA();
  const te = dT(TKEY[state.selectedTestKey]) || TESTS[0];
  const r = a.r[te.id];
  const b = bandOf(a, te.id);
  const hist = state.results[cellKey(a.id, te.key)]?.attemptsHistory || [];
  const nPerm = permittedAttempts(rules(a.raw), te.key).count;
  const nx = pendingList()[0];
  const savedView = attemptsView(hist, nPerm);
  // The sheet describes the attempt JUST recorded (field test 23 Dec 2026: a rejected attempt showed the earlier
  // counted reading as "Saved · Green")
  const lr = lastRecorded(te.key, hist, nPerm, VW.attempt);
  const seen = lr ? savedView.entries[lr.no - 1] : null;
  const before = earlierCount(hist);
  // Every reason in full; an older record keeps its own words
  const whysOf = x => {
    const w = (x.reasons || []).map(q => noDash(renderReason(q, state.lang)).replace(/^[^A-Za-z0-9ऀ-ॿ]+/, ""));
    return !w.length || x.reasons[0].code === "LEGACY_TEXT" ? [shortWhy(x), ...w.slice(1)] : w;
  };
  const none = lr ? !lr.saved : b === "R";
  const other = !!(lr && lr.saved && (lr.stillCounts || lr.status !== "counted"));
  const green = other ? lr.attempt.confidence === "GREEN" : b === "G";
  const f = fmtV(te, none ? null : other ? lr.attempt.value : r.best);
  const whys = none
    ? lr
      ? whysOf(lr.attempt)
      : [r.reason]
    : green
      ? []
      : other
        ? (lr.attempt.reasons || []).length
          ? whysOf(lr.attempt)
          : []
        : r.whys && r.whys.length
          ? r.whys.map(noDash)
          : [r.reason];
  const how = none
    ? []
    : other
      ? [lr.attempt.method ? methodText(lr.attempt) : ""]
      : // scaleAmber points at "the reasons below", which this sheet shows above
        [r.reason === X("scaleAmber") ? "" : r.reason, r.method, r.limit];
  const toNext = nx
    ? {
        html: `${t("Next", "अगला")}: ${tname(nx.a, nx.te)} · ${esc(nx.a.name.split(" ")[0])}`,
        a: { "data-act": "open", "data-a": String(nx.a.id), "data-t": nx.te.key },
      }
    : { html: t("Back to session", "सत्र पर वापस"), a: { "data-act": "go", "data-s": "session" } };
  const record = savedView.canRecord
    ? {
        html: `${t("Record again", "फिर रिकॉर्ड करें")}${savedView.latest ? "" : ` · ${attemptLabel(savedView)}`}`,
        a: { "data-act": "go", "data-s": "capture" },
      }
    : null;
  const first = mainStep({ saved: !none, latest: savedView.latest, canRecord: savedView.canRecord }) === "record";
  return resultSheetHtml({
    lang: state.lang,
    sub: `${tN(te)} · ${a.name} · ${lr && lr.status === "earlier" ? t("Earlier assessment", "पहले का मूल्यांकन") : `${t("Attempt", "प्रयास")} ${(lr ? lr.no : savedView.entries.length) - before}`}`,
    verdict: none ? (lr && lr.status === "technical" ? "technical" : "rejected") : green ? "good" : "estimate",
    value: f.v,
    unit: f.u,
    whys,
    note: seen && ["retaken", "superseded"].includes(seen.status) ? replacedLine(seen, savedView) : "",
    counts: lr && lr.stillCounts ? { value: fmtS(te, lr.stillCounts.value), no: lr.stillCountsNo - before } : null,
    boxes: attemptBoxes(te.key, savedView, v => fmtS(te, v)),
    how: how
      .filter(Boolean)
      .map(noDash)
      .filter(x => !whys.includes(x)),
    checks:
      lr && lr.no === hist.length && VW.checks && VW.checks.key === cellKey(a.id, te.key) && VW.checks.n === hist.length
        ? VW.checks.html
        : "",
    lines: lr && lr.attempt.meta ? lr.attempt.meta.lines : null,
    linesSay: te.key === "sit_ups" ? t("See each sit-up", "हर सिट-अप देखें") : undefined,
    meter: lr
      ? meterHtml({
          lang: state.lang,
          testKey: te.key,
          meter: lr.attempt.meter,
          confidence: lr.attempt.confidence,
          reasons: lr.attempt.reasons,
          id: "savedMeter",
          saidAbove: whys.length > 0,
        })
      : "",
    main: first && record ? record : toNext,
    second: first && record ? toNext : record,
    retakeNo: lr && lr.status === "counted" && !savedView.latest ? lr.no : null,
  });
}

const SAVED_OVER_PX = 22;
// layout only: how far the panel lies over the blue part, and how much of it stays when it is pulled down
const SAVED_PEEK_PX = 40;

// The result is a page of its own: the number on top, the reasons under it, the buttons at the bottom. The white
// panel follows the finger: up for more room to read, down to see only the result (src/ui/parts/bottomSheet.js); the
// number shrinks into the top as the panel rises.
export function bindSaved() {
  bindShots();
  const sh = document.getElementById("savedSheet");
  const body = document.getElementById("savedBody");
  const head = document.getElementById("savedHead");
  const main = document.getElementById("savedMainWords");
  const sub = document.getElementById("savedSub");
  if (!sh || !body || !head || !main || !sub) return;
  const bar = document.querySelector(".ks-bar");
  // the panel ends at the buttons, whatever their height
  if (bar) sh.style.bottom = `${/** @type {HTMLElement} */ (bar).offsetHeight}px`;
  const mid = () => head.offsetHeight - SAVED_OVER_PX - sh.offsetTop;
  const rise = main.offsetTop - sub.offsetTop;
  const say = document.getElementById("savedSay");
  attachSheet({
    sheet: sh,
    scroller: body,
    handle: document.getElementById("savedGrab"),
    start: "mid",
    mid,
    closed: () => sh.offsetHeight - SAVED_PEEK_PX,
    onMove: (off, _max, anim) => {
      const m = mid();
      const up = m > 0 ? Math.max(0, 1 - off / m) : 0;
      const tr = anim ? `transform ${SNAP_MS}ms var(--ease),opacity ${SNAP_MS}ms var(--ease)` : "none";
      for (const e of [main, sub, say]) if (e) e.style.transition = tr;
      main.style.transform = `translateY(${up ? -rise * up : off - m}px) scale(${1 - 0.3 * up})`;
      sub.style.opacity = String(Math.max(0, 1 - 2 * up));
      if (say) say.style.opacity = String(Math.max(0, 1 - 2 * up));
    },
  });
}
