// The confidence meter on the screen: the points, the bar with the two limits, one sentence that says why it is green, amber or not saved, and the six rows with what was checked and what
// took points. The points come from src/measure/confidenceMeter.js and are stored with the attempt; nothing is judged here. Pure: words and numbers in, HTML out. Styles: src/ui/kit.js (.km-*).
import { METER_AMBER_MIN, METER_GREEN_MIN, NEEDS } from "../measure/confidenceMeter.js";
import { renderReason } from "../core/reasons.js";
import { L } from "../tests/shared/testPage.js";
import { esc, ICON } from "./kit.js";

/** @typedef {import("../measure/confidenceMeter.js").Meter} Meter */
/** @typedef {import("../measure/confidenceMeter.js").RowId} RowId */

/** The name of each row, and what it looks at when a test has no words of its own. @type {Record<RowId, {name: [string, string], what: [string, string]}>} */
const ROW = {
  scale: { name: ["Ruler", "पैमाना"], what: ["The A4 sheet, tape or lines that give the centimetres", "A4 शीट, टेप या रेखाएँ, जिनसे सेंटीमीटर मिलते हैं"] },
  seen: { name: ["Athlete seen", "एथलीट दिखा"], what: ["The body parts this test needs were visible", "इस टेस्ट के लिए ज़रूरी शरीर के हिस्से दिखे"] },
  phone: { name: ["Phone", "फ़ोन"], what: ["Steady, upright and fast enough", "स्थिर, सीधा और पर्याप्त तेज़"] },
  rules: { name: ["Rules", "नियम"], what: ["The test was done the way the handbook says", "टेस्ट हैंडबुक के अनुसार किया गया"] },
  second: { name: ["Second check", "दूसरी जाँच"], what: ["The same thing measured in another way", "वही चीज़ दूसरे तरीके से मापी गई"] },
  take: { name: ["Recording", "रिकॉर्डिंग"], what: ["One recording without a break", "बिना रुकावट की एक रिकॉर्डिंग"] },
};
/** What the second check is, per test. @type {Record<string, [string, string]>} */
const SECOND = {
  height: ["All pictures agree, and two ways of finding the top of the head agree", "सभी तस्वीरें और सिर का ऊपरी सिरा खोजने के दो तरीके मेल खाते हैं"],
  sit_and_reach: ["Both hands reached equally far", "दोनों हाथ बराबर दूर पहुँचे"],
  vertical_jump: ["Reach and time in the air give the same jump", "पहुँच और हवा में रहने का समय एक ही कूद बताते हैं"],
  broad_jump: ["The feet and the hips travelled a matching distance", "पैर और कूल्हे मेल खाती दूरी चले"],
  medicine_ball_throw: ["The fall of the ball gives the same metre as the tape", "गेंद का गिरना टेप जितना ही मीटर बताता है"],
  sprint_30m: ["Two ways of seeing the finish agree", "फ़िनिश देखने के दो तरीके मेल खाते हैं"],
  shuttle_run: ["Two ways of seeing the finish agree", "फ़िनिश देखने के दो तरीके मेल खाते हैं"],
  sit_ups: ["Every counted sit-up could be checked fully", "गिने गए हर सिट-अप की पूरी जाँच हो सकी"],
  endurance_run: ["The laps took a similar time", "चक्करों में लगभग बराबर समय लगा"],
};

/**
 * What a row says about its points.
 * @param {string} testKey @param {import("../measure/confidenceMeter.js").MeterRow} row @param {Array<import("../core/reasons.js").Reason>} reasons @param {string} lang
 * @returns {{state: "ok"|"part"|"none", says: string[]}}
 */
export function rowSays(testKey, row, reasons, lang) {
  const state = row.got >= row.of ? "ok" : row.got > 0 ? "part" : "none";
  if (row.codes.length) return { state, says: row.codes.map(c => renderReason(reasons.find(r => r.code === c) || { code: c }, /** @type {any} */ (lang))) };
  if (state === "ok") return { state, says: [L(lang, "No problem found", "कोई समस्या नहीं मिली")] };
  if (state === "none" && (NEEDS[testKey] || []).includes(row.id)) return { state, says: [L(lang, "Could not be checked, so no points", "जाँच नहीं हो सकी, इसलिए कोई अंक नहीं")] };
  return { state, says: [L(lang, "Close to the limit", "सीमा के पास")] };
}

/**
 * @param {{lang: string, testKey: string, meter: Meter|null|undefined, confidence: string, reasons?: Array<import("../core/reasons.js").Reason>, id?: string}} d
 * @returns {string} empty for a result without a meter (typed in, refused by a rule, or older than the meter)
 */
export function meterHtml({ lang, testKey, meter, confidence, reasons = [], id = "" }) {
  if (!meter || !Array.isArray(meter.rows)) return "";
  const low = meter.score < METER_AMBER_MIN, band = low ? "r" : confidence === "GREEN" ? "g" : "a";
  const say = low ? L(lang, `Under ${METER_AMBER_MIN} points nothing is saved.`, `${METER_AMBER_MIN} अंक से कम पर कुछ सहेजा नहीं जाता।`)
    : band === "g" ? L(lang, `Green: ${METER_GREEN_MIN} points or more, and nothing speaks against it.`, `हरा: ${METER_GREEN_MIN} या अधिक अंक, और कुछ भी इसके ख़िलाफ़ नहीं।`)
      : meter.score < METER_GREEN_MIN ? L(lang, `Amber: green needs ${METER_GREEN_MIN} points.`, `एम्बर: हरे के लिए ${METER_GREEN_MIN} अंक चाहिए।`)
        : L(lang, "Amber: enough points, but something below speaks against green.", "एम्बर: अंक काफ़ी हैं, पर नीचे की कोई बात हरे के ख़िलाफ़ है।");
  const rows = meter.rows.map(r => {
    const q = rowSays(testKey, r, reasons, lang), w = ROW[r.id]; if (!w) return "";
    const what = r.id === "second" && SECOND[testKey] ? SECOND[testKey] : w.what;
    return `<li class="km-row km-${q.state}"><div class="km-top"><b>${L(lang, ...w.name)}</b><span class="km-pts">${r.got} / ${r.of}</span></div><p class="km-what">${L(lang, ...what)}</p>${q.says.map(s => `<p class="km-says">${esc(s)}</p>`).join("")}</li>`;
  }).join("");
  const title = L(lang, "Confidence", "भरोसा");
  return `<div class="km km-${band}"${id ? ` id="${id}"` : ""}>
 <div class="km-top"><b>${title}</b><span class="km-pts">${L(lang, `${meter.score} of 100 points`, `100 में से ${meter.score} अंक`)}</span></div>
 <div class="km-bar" role="img" aria-label="${title}: ${meter.score} / 100"><i style="width:${meter.score}%"></i><u style="left:${METER_AMBER_MIN}%"></u><u style="left:${METER_GREEN_MIN}%"></u></div>
 <p class="km-say">${say}</p>
 <details class="ks-checks"><summary><span>${L(lang, "What was checked", "क्या जाँचा गया")}</span><span class="hp2-chev">${ICON.chevDown}</span></summary>
  <ul class="km-rows">${rows}</ul>
  <p class="km-what">${L(lang, "The points show how much was checked. They do not say how many centimetres or seconds it may be off.", "अंक बताते हैं कि कितनी जाँच हुई। वे यह नहीं बताते कि नतीजा कितने सेंटीमीटर या सेकंड ग़लत हो सकता है।")}</p>
 </details></div>`;
}
