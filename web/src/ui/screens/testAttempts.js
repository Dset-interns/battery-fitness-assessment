// @ts-nocheck
// The page of one test of one athlete: its attempts and the retake.
import { nav } from "../../app/navigation.js";
import { render, toast } from "../../app/render.js";
import { cellKey } from "../../app/roster.js";
import { persist } from "../../app/save.js";
import { state } from "../../app/state.js";
import { VW, curA } from "../../app/view.js";
import { rules } from "../../protocol/active.js";
import { HOLD_REQUIRED } from "../../protocol/limits.js";
import { permittedAttempts } from "../../protocol/profiles.js";
import { RETAKE_REASON_CODES } from "../../protocol/retake.js";
import { attemptsView, cellResult, markRetake } from "../../scoring/attempts.js";
import { earlierCount } from "../../scoring/newSession.js";
import { renderAudit, renderReason } from "../../scoring/reasons.js";
import { t } from "../../shared/i18n.js";
import { logEvent } from "../../shared/log.js";
import { TESTS, TKEY, canManual, dT, tN } from "../../tests/batteryTests.js";
import { CAMERA_TESTS } from "../../tests/cameraTests.js";
import { heightSteps } from "../../tests/height/guide.js";
import { heightPageHtml } from "../../tests/height/page.js";
import { attemptsPageHtml } from "../../tests/shared/attemptsPage.js";
import { guideBullets, guideSentences } from "../../tests/shared/guideBullets.js";
import {
  attemptListHtml,
  bindTestPage,
  bindTestPage as bindHeightPage,
  readingsOf,
} from "../../tests/shared/testPage.js";
import { guideSteps } from "../../tests/testGuides.js";
import { jumpPageHtml } from "../../tests/vertical-jump/page.js";
import { barH, esc, icoH } from "../parts/html.js";
import { ICON } from "../parts/kit.js";
import { ballWeightHtml, bandOf, fmtS, timeText } from "../parts/values.js";
import { bindShots } from "./pictureViewer.js";

// "2 / 3" for a test with a limit, "new reading" for Height and Weight (no limit, the latest value stands).
export function attemptLabel(view) {
  return view.latest
    ? t("new reading", "नई रीडिंग")
    : `${t("attempt", "प्रयास")} ${view.slotsUsed + 1} / ${view.permitted}`;
}

export function replacedLine(e, view) {
  if (e.status === "retaken") {
    const tail = e.replacedBy
      ? `${t("Replaced by attempt", "बदले में प्रयास")} ${e.replacedBy}`
      : t("No new attempt recorded yet", "नया प्रयास अभी दर्ज नहीं हुआ");
    return `${renderAudit({ code: "AUDIT_RETAKE", params: { n: e.no, why: e.attempt.retake.code } }, state.lang)} · ${tail}`;
  }
  if (e.status === "superseded")
    return renderAudit(
      {
        code: "AUDIT_SUPERSEDED",
        params: {
          n: e.no,
          value: e.attempt.value,
          unit: e.attempt.unit || "",
          by: e.replacedBy,
          at: timeText(e.attempt.atMs),
        },
      },
      state.lang,
    );
  if (e.status === "technical")
    return t("Technical problem: not counted as an attempt", "तकनीकी समस्या: प्रयास में नहीं गिना गया");
  if (e.replaces)
    return renderAudit(
      {
        code: "AUDIT_REPLACES",
        params: { n: e.no, replaces: e.replaces, why: view.entries[e.replaces - 1]?.attempt?.retake?.code },
      },
      state.lang,
    );
  return "";
}

// The attempts of one cell as rows of the shared list (src/tests/shared/testPage.js attemptListHtml): a tap opens
// the result page of that attempt.
export function attemptRows(te, view) {
  const before = view.entries.filter(e => e.status === "earlier").length;
  const kinds = { earlier: "earlier", retaken: "set_aside", not_counted: "not_counted", superseded: "replaced" };
  return view.entries.map(e => {
    const has = e.attempt.valid && e.attempt.value !== null;
    return {
      entry: e.no,
      no: e.no - before,
      value: has ? fmtS(te, e.attempt.value) : null,
      band: e.attempt.confidence === "GREEN" ? "G" : "A",
      kind: kinds[e.status] || (has ? "counted" : "not_saved"),
      when: timeText(e.attempt.atMs),
    };
  });
}

// The panel that asks why an attempt was not a fair opportunity (a bottom sheet, so the list does not grow).
export function retakeSheetHtml() {
  const pick = VW.retake;
  if (!pick) return "";
  return `<div class="scrim" data-act="retakeCancel"></div><div class="k-sheet sheet" id="retakePicker" role="dialog" aria-modal="true" aria-label="${t("Retake", "दोबारा लें")}"><div class="k-grab-line"></div>
<div class="shd"><h2 class="grow" style="font-size:var(--t-l);padding:10px 0 0 14px">${t("Retake", "दोबारा लें")} · ${t("Attempt", "प्रयास")} ${pick.no}</h2></div>
<div class="sbody"><span class="eyebrow">${t("Why was it not a fair opportunity?", "निष्पक्ष अवसर क्यों नहीं मिला?")}</span>
${RETAKE_REASON_CODES.map(c => `<button class="k-btn ${pick.code === c ? "k-main" : "k-plain"}" data-act="retakeReason" data-c="${c}" aria-pressed="${pick.code === c}">${esc(renderReason({ code: c }, state.lang))}</button>`).join("")}</div>
<div class="k-bar k-fix k-duo"><button class="k-btn k-link" data-act="retakeCancel">${t("Cancel", "रद्द करें")}</button><button class="k-btn k-main" data-act="retakeConfirm" ${pick.code ? "" : "disabled"}>${t("Set this attempt aside", "इस प्रयास को अलग रखें")}</button></div></div>`;
}

// The assessor confirmed a retake: the attempt is set aside (nothing is deleted), the cell's result is made again
// from the attempts that count, and it is saved. If the save fails the state is put back as it was and the
// assessor is told.
export function applyRetake() {
  const rt = VW.retake;
  if (!rt || !rt.code) return;
  const a = curA();
  const te = dT(TKEY[state.selectedTestKey]) || TESTS[0];
  const key = cellKey(a.id, te.key);
  const had = Object.prototype.hasOwnProperty.call(state.results, key);
  const before = state.results[key];
  const nAtt = permittedAttempts(rules(a.raw), te.key).count;
  const r = markRetake(before?.attemptsHistory || [], rt.no, rt.code, {
    atMs: Date.now(),
    by: (state.assessor || "").trim(),
  });
  if (!r.ok) {
    logEvent("warn", "RETAKE_REFUSED", { code: r.code, test: te.key, attempt: rt.no });
    VW.retake = null;
    return toast(
      t(
        "This attempt cannot be set aside (it is already set aside, or the reason is missing).",
        "यह प्रयास अलग नहीं रखा जा सकता (वह पहले से अलग है या कारण नहीं चुना गया)।",
      ),
    );
  }
  state.results[key] = cellResult(te.key, r.history, nAtt);
  if (!persist()) {
    if (had) state.results[key] = before;
    else delete state.results[key];
    logEvent("error", "RETAKE_NOT_SAVED", { test: te.key, attempt: rt.no });
    return toast(
      t(
        "The retake could not be saved on this phone (storage is full). Nothing was changed.",
        "दोबारा लेना इस फ़ोन पर सहेजा नहीं जा सका (स्टोरेज भरा है)। कुछ नहीं बदला।",
      ),
    );
  }
  logEvent("info", "RETAKE_SET_ASIDE", { test: te.key, attempt: rt.no, why: rt.code });
  VW.retake = null;
  render();
  toast(
    `${t("Attempt", "प्रयास")} ${rt.no} ${t("set aside. Record a new attempt.", "अलग रखा गया। नया प्रयास रिकॉर्ड करें।")}`,
  );
}

// Test prep (protocol, wall reference, attempts, manual fallback) before the live camera
export function cellScreen() {
  const a = curA();
  const te = dT(TKEY[state.selectedTestKey]) || TESTS[0];
  const bt = te.b;
  const key = cellKey(a.id, te.key);
  const existing = state.results[key];
  const hist = existing?.attemptsHistory || [];
  const nAtt = permittedAttempts(rules(a.raw), te.key).count;
  const view = attemptsView(hist, nAtt);
  const used = view.slotsUsed;
  // the scale of the height is set on the camera screen, from the A4 sheet, like the jump; there is no reference
  // photo to upload here
  const refCard = "";

  if (te.key === "height") {
    // Height: one short page (src/tests/height/page.js)
    const { last, earlier } = readingsOf(view.entries, earlierCount(hist), { value: v => fmtS(te, v), when: timeText });
    return heightPageHtml({
      lang: state.lang,
      who: `${a.name} · ${t("Test", "टेस्ट")} ${te.n} ${t("of", "/")} 10`,
      steps: heightSteps(state.lang, HOLD_REQUIRED.height.sec),
      latest: last
        ? {
            value: fmtS(te, last.attempt.value),
            no: last.no - earlierCount(hist),
            entry: last.no,
            band: bandOf(a, te.id) === "G" ? "G" : "A",
            when: timeText(last.attempt.atMs),
            lines: last.attempt.meta ? last.attempt.meta.lines : null,
          }
        : null,
      earlier,
      canRecord: view.canRecord,
      canManual: canManual(te),
    });
  }
  const ct = CAMERA_TESTS[te.key];
  if (te.key === "vertical_jump" || ct) {
    // a page with its attempts: the jump's own (src/tests/vertical-jump/page.js), or the shared one with the test's
    // drawing (src/tests/cameraTests.js)
    const before = earlierCount(hist);
    const good = e => e.status === "counted" && e.attempt.valid && e.attempt.value !== null;
    const best = Math.max(...view.entries.filter(good).map(e => e.attempt.value));
    const slots = view.entries.filter(e => e.status === "counted");
    const bestE = slots.find(e => good(e) && e.attempt.value === best);
    const who = `${a.name} · ${t("Test", "टेस्ट")} ${te.n} ${t("of", "/")} 10 · ${nAtt === 1 ? t("one attempt", "एक प्रयास") : t(`best of ${nAtt} counts`, `${nAtt} में से सर्वश्रेष्ठ गिना जाता है`)}`;
    const attempts = {
      lang: state.lang,
      permitted: nAtt,
      used,
      canRecord: view.canRecord,
      awaiting: view.awaiting === null ? null : view.awaiting - before,
      slots: slots.map(e => ({ value: good(e) ? fmtS(te, e.attempt.value) : null, best: e === bestE })),
      rows: attemptRows(te, view),
    };
    return ct
      ? attemptsPageHtml(ct.page, {
          lang: state.lang,
          who,
          rules: state.lang === "hi" ? bt.guideHi : bt.guideEn,
          attempts,
          extra: te.key === "medicine_ball_throw" ? ballWeightHtml(a) : "",
        })
      : jumpPageHtml({ lang: state.lang, who, attempts });
  }
  const histRows = attemptListHtml(state.lang, attemptRows(te, view));
  return `<div class="scr pg sn">${barH(tN(te), `${esc(a.name)} · ${t("Test", "टेस्ट")} ${te.n} ${t("of", "/")} 10`, `<span class="k-pill k-n ${te.m === "ai" ? "ai" : ""}" style="margin-right:12px">${te.m === "ai" ? "AI" : t("Manual", "मैन्युअल")}</span>`)}
<main class="main" style="gap:14px">
 <div class="k-card stack" style="gap:6px"><span class="eyebrow">${t("How to do it", "कैसे करें")} · ${view.latest ? t("no limit: the latest reading counts", "कोई सीमा नहीं: नवीनतम रीडिंग गिनी जाती है") : `${nAtt} ${t("attempt(s) permitted", "प्रयास अनुमत")}`}</span><div class="sub">${testGuideHtml(bt)}</div>${bt.key === "medicine_ball_throw" ? ballWeightHtml(a) : ""}</div>
 ${refCard}${histRows}
 ${canManual(te) ? `<div class="k-card k-lines"><button class="k-row" data-act="manualfromcell" ${view.canRecord ? "" : "disabled"}>${icoH(ICON.stopwatch)}<span class="k-tx"><b>${te.m === "ai" ? t("Enter result manually", "परिणाम मैन्युअल दर्ज करें") : t("Enter result", "परिणाम दर्ज करें")}</b><small>${te.m === "ai" ? t("Rung 5 override · shown as an estimate", "रंग 5 ओवरराइड · अनुमान के रूप में") : t("Measured by the assessor", "मूल्यांकनकर्ता द्वारा मापा")}</small></span><span class="chev">${ICON.chevRight}</span></button></div>` : `<div class="note">${ICON.info}<span>${t("This test is measured by the camera only. A rejected attempt still uses up an attempt; if the athlete did not get a fair opportunity, mark it as a retake.", "यह टेस्ट केवल कैमरे से मापा जाता है। अस्वीकृत प्रयास भी एक प्रयास गिना जाता है; यदि एथलीट को निष्पक्ष अवसर नहीं मिला, तो उसे “दोबारा लें” चिह्नित करें।")}</span></div>`}
</main>
<div class="k-bar k-fix k-duo">${te.m === "ai" ? `<button class="k-btn k-main" id="btnOpenCamera" ${view.canRecord ? "" : "disabled"}>${ICON.camera}${t("Start capture", "कैप्चर शुरू करें")} · ${view.canRecord ? attemptLabel(view) : t("no attempt left", "कोई प्रयास शेष नहीं")}</button>` : `<button class="k-btn k-main" data-act="manualfromcell" ${view.canRecord ? "" : "disabled"}>${ICON.stopwatch}${t("Enter result", "परिणाम दर्ज करें")}</button>`}</div></div>`;
}

export function bindCell() {
  const te = dT(TKEY[state.selectedTestKey]) || TESTS[0];
  const cam = document.getElementById("btnOpenCamera");
  if (cam) cam.onclick = () => nav("capture");
  if (te.key === "height") {
    bindHeightPage(document);
    bindShots();
  }
  if (te.key === "vertical_jump" || CAMERA_TESTS[te.key]) bindTestPage(document);
}

// Registers an athlete from the form: the athlete goes into the state and is saved. When the save fails (storage
// full) the athlete is taken out again and the selection is put back, so nothing half-stored is left, nothing is
// shown as registered and the form stays as it was for another try. Returns the athlete, or null when it was not
// saved. (Job consent-save, CTO re-gate R1.) The test instructions as bullets; the later ones are behind "More
// detail" (src/tests/shared/guideBullets.js). The words are the protocol text, split into sentences.
function guideHtml(text) {
  const g = guideBullets(text);
  const li = x => `<li>${esc(x)}</li>`;
  return `<ul class="guide-list" style="margin:4px 0 0 18px;padding:0">${g.lead.map(li).join("")}</ul>${g.more.length ? `<details class="small" style="margin-top:4px"><summary style="font-weight:600;color:var(--k-soft-ink)">${t("More detail", "और विवरण")}</summary><ul class="guide-list" style="margin:4px 0 0 18px;padding:0">${g.more.map(li).join("")}</ul></details>` : ""}`;
}

// The guide of a test: at most five numbered steps (src/tests/testGuides.js), then "More detail" with the whole
// protocol text of the test as bullets. A test with no steps shows the old bullets. Text only: nothing here
// measures anything.
function testGuideHtml(te) {
  const steps = guideSteps(te.key, state.lang);
  const text = state.lang === "hi" ? te.guideHi : te.guideEn;
  if (!steps.length) return guideHtml(text);
  const li = x => `<li>${esc(x)}</li>`;
  const more = guideSentences(text);
  return `<ol class="guide-steps" style="margin:4px 0 0 20px;padding:0">${steps.map(li).join("")}</ol>${more.length ? `<details class="small" style="margin-top:6px"><summary style="font-weight:600;color:var(--k-soft-ink)">${t("More detail", "और विवरण")}</summary><ul class="guide-list" style="margin:4px 0 0 18px;padding:0">${more.map(li).join("")}</ul></details>` : ""}`;
}
