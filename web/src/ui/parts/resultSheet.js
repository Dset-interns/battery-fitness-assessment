// The sheet after a recording, the same for every test: the number large, one plain line that says whether it can
// be used, why not, the attempts, the details folded away, and one main button for what comes next. Pure: words
// and numbers in, HTML out. It scores nothing: which attempt counts comes from src/scoring/attempts.js and
// best.js, the reasons from the stored codes. Styles: src/ui/parts/kit.js (.ks-*).
import { bestAttempt } from "../../scoring/best.js";
import { L, attemptsHtml } from "../../tests/shared/testPage.js";
import { ICON, esc, kBtn, kGrab } from "./kit.js";

/**
 * @typedef {"good"|"estimate"|"rejected"|"technical"} Verdict rejected: no value was saved; technical: the
 *   same, and no attempt was used
 */
/**
 * @typedef {{html: string, a: Record<string, string|boolean|null|undefined>}} Action its words (safe HTML) and
 *   its attributes
 */
/** So many reasons are shown at once; the others open with one tap. Layout only. */
export const REASONS_SHOWN = 2;

/**
 * The boxes of the attempts for the sheet, from the page's view of them; null for a test where the latest
 * reading counts (Height, Weight).
 * @param {string} testKey
 * @param {ReturnType<typeof import("../../scoring/attempts.js").attemptsView>} view
 * @param {(v: number) => string} words a value with its unit
 */
export function attemptBoxes(testKey, view, words) {
  if (view.latest) return null;
  const best = bestAttempt(testKey, view.counted);
  const slots = view.entries
    .filter(e => e.status === "counted")
    .map(e => ({
      value: e.attempt.valid && typeof e.attempt.value === "number" ? words(e.attempt.value) : null,
      best: !!best && e.attempt === best,
    }));
  return { permitted: view.permitted, used: view.slotsUsed, canRecord: view.canRecord, slots };
}

/**
 * What the main button does: record again while the last attempt gave no value or attempts are left, otherwise
 * go on to the next test.
 * @param {{saved: boolean, latest: boolean, canRecord: boolean}} d
 * @returns {"record"|"next"}
 */
export const mainStep = d => (d.canRecord && (!d.saved || !d.latest) ? "record" : "next");

const fold = (/** @type {string} */ id, /** @type {string} */ title, /** @type {string} */ body) =>
  `<details class="ks-checks" id="${id}"><summary><span>${title}</span><span class="hp2-chev">${ICON.chevDown}</span></summary>${body}</details>`;

const list = (/** @type {string[]} */ items, /** @type {string} */ id = "") =>
  `<ul class="ks-why"${id ? ` id="${id}"` : ""}>${items.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;

/**
 * @param {{lang: string, sub: string, verdict: Verdict, value: string, unit: string, whys: string[], counts:
 *   {value: string, no: number}|null, note?: string, boxes: ReturnType<typeof attemptBoxes>, how: string[],
 *   checks?: string, meter?: string, lines?: string|null, linesSay?: string, main: Action, second: Action|null,
 *   retakeNo: number|null}} d sub: the test, the athlete and the attempt; whys: every reason, in words; counts:
 *   the result that counts when it is another attempt; how: how it was measured and its limits; checks: a further
 *   folded list (safe HTML); meter: the confidence meter (src/ui/parts/meterView.js, safe HTML); lines: the key of the
 *   picture with its lines
 * @returns {string}
 */
export function resultSheetHtml(d) {
  const { lang } = d;
  const none = d.verdict === "rejected" || d.verdict === "technical";
  const head = none
    ? `<span class="ks-no">${L(lang, "Not saved", "सहेजा नहीं")}</span>`
    : `<span class="ks-v">${esc(d.value)}</span><span class="ks-u">${esc(d.unit)}</span>`;
  const say =
    d.verdict === "good"
      ? L(lang, "Measured", "मापा गया")
      : d.verdict === "estimate"
        ? L(lang, "Estimate", "अनुमान")
        : d.verdict === "technical"
          ? L(
              lang,
              "This did not use an attempt. Fix it and record again.",
              "इससे कोई प्रयास खर्च नहीं हुआ। ठीक करके फिर रिकॉर्ड करें।",
            )
          : L(lang, "This recording gave no result.", "इस रिकॉर्डिंग से कोई नतीजा नहीं मिला।");
  const rest = d.whys.slice(REASONS_SHOWN);
  const why =
    (d.whys.length ? list(d.whys.slice(0, REASONS_SHOWN), "savedWhy") : "") +
    (rest.length ? fold("savedWhyMore", `${L(lang, "More reasons", "और कारण")} (${rest.length})`, list(rest)) : "");
  const counts = d.counts
    ? `<p class="ks-line">${L(lang, "Result that counts", "गिना जाने वाला नतीजा")}: <b>${esc(d.counts.value)}</b> (${L(lang, "attempt", "प्रयास")} ${d.counts.no})</p>`
    : "";
  const note = d.note ? `<p class="ks-line">${esc(d.note)}</p>` : "";
  const boxes =
    d.boxes && d.boxes.permitted > 1
      ? attemptsHtml({ lang, ...d.boxes, canRecord: true, rows: [], awaiting: null })
      : "";
  const icon = d.verdict === "good" ? ICON.tick : none ? ICON.close : ICON.ruler;
  const row = (/** @type {string} */ words, /** @type {string} */ a) =>
    `<button class="k-row" ${a}><span class="k-tx"><b>${words}</b></span>${ICON.chevRight}</button>`;
  const rows =
    row(L(lang, "All attempts", "सभी प्रयास"), 'id="savedAll" data-act="go" data-s="cell"') +
    (d.retakeNo
      ? row(
          L(lang, "Not fair? Retake", "निष्पक्ष नहीं? दोबारा लें"),
          `id="btnRetakeLast" data-act="retakelast" data-n="${d.retakeNo}"`,
        )
      : "");
  return `<div class="ks-wrap ks-is-${d.verdict}"><div class="ks-rule" aria-hidden="true"></div>
<header class="ks-hero" id="savedHead"><p class="ks-sub" id="savedSub">${esc(d.sub)}</p><div id="savedMainWords"><div class="ks-val">${head}</div><p class="ks-say" id="savedSay"><span aria-hidden="true">${icon}</span>${say}</p></div></header>
<section class="k-sheet ks-sheet" id="savedSheet" role="region" aria-label="${L(lang, "Result", "नतीजा")}">
 ${kGrab(L(lang, "Move this panel", "यह पैनल खिसकाएँ"), { id: "savedGrab" })}
 <div class="ks-body" id="savedBody">
  ${why ? `<div class="k-card ks-part">${d.whys.length ? `<h2>${none ? L(lang, "What to change", "क्या बदलें") : L(lang, "Why it is an estimate", "यह अनुमान क्यों है")}</h2>` : ""}${why}</div>` : ""}
  ${d.meter ? `<div class="k-card ks-part">${d.meter}</div>` : ""}${note || counts || boxes ? `<div class="ks-att">${note}${counts}${boxes}</div>` : ""}
  <div class="k-card k-lines">${rows}</div>
  ${d.lines ? kBtn(d.linesSay || L(lang, "Check the lines", "रेखाएँ जाँचें"), "plain", { "data-lines": d.lines }) : ""}
  ${d.how.length || d.checks ? `<div class="k-card k-lines">${d.how.length ? fold("savedHow", L(lang, "How it was measured", "कैसे मापा गया"), list(d.how)) : ""}${d.checks || ""}</div>` : ""}
 </div>
</section>
<div class="k-bar ks-bar">${kBtn(d.main.html, "main", { id: "savedMain", ...d.main.a })}${d.second ? kBtn(d.second.html, "plain", { id: "savedSecond", ...d.second.a }) : ""}</div></div>`;
}
