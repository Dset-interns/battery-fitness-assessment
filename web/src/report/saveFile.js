// @ts-nocheck
// Saves or shares a file from the phone.
import { BUILD_ID } from "../app/buildId.js";
import { toast } from "../app/render.js";
import { athSummary, cellKey, sessDate } from "../app/roster.js";
import { state } from "../app/state.js";
import { ATH, NB, curA } from "../app/view.js";
import { ACTIVE_PROFILE, rules } from "../protocol/active.js";
import { permittedAttempts } from "../protocol/profiles.js";
import { t } from "../shared/i18n.js";
import { logEvent } from "../shared/log.js";
import { TESTS } from "../tests/batteryTests.js";
import { esc } from "../ui/parts/html.js";
import { ICON } from "../ui/parts/kit.js";

export const safeName = v =>
  String(v)
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

// Saves text as a file: through the app's bridge inside the Android and iPhone apps, or as a download in a browser.
export function saveTextFile(fname, mime, text) {
  // the byte-order mark makes a spreadsheet read the file as UTF-8
  const bytes = new TextEncoder().encode("\uFEFF" + text);
  if (NB && NB.saveFile) {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    if (!NB.saveFile(fname, mime, btoa(bin))) {
      logEvent("error", "FILE_SAVE_FAILED", { name: fname });
      toast(t("Could not save the file", "फ़ाइल सहेजी नहीं जा सकी"));
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fname;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const csvInput = () => ({
  athletes: state.athletes,
  results: state.results,
  cellKey,
  testKeys: TESTS.map(x => x.key),
  sessionDate: sessDate(),
  profileId: ACTIVE_PROFILE,
  build: BUILD_ID,
  permitted: (testKey, ath) => permittedAttempts(rules(ath), testKey).count,
});

// Saves bytes as a file: through the app's bridge (Downloads) or as a browser download. Throws if the bridge refuses.
export function saveBinaryFile(fname, mime, bytes) {
  if (NB && NB.saveFile) {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    if (!NB.saveFile(fname, mime, btoa(bin))) throw new Error("the app could not save the file");
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fname;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function shareModal(k) {
  const all = k === "all";
  const pages = all ? ATH.filter(x => athSummary(x).rec).length + 1 : 1;
  return `<div class="scrim" data-act="back"></div><div class="k-sheet sheet" role="dialog" aria-modal="true"><div class="k-grab-line"></div><div class="shd"><h2 class="grow" style="font-size:var(--t-l);padding-top:10px;font-weight:600">${t("Download PDF", "PDF डाउनलोड करें")}</h2><button class="k-round" data-act="back" aria-label="${t("Close", "बंद करें")}">${ICON.close}</button></div><div class="sbody" style="gap:14px"><div class="note">${ICON.sheet}<span>${all ? `${pages - 1} ${t("report cards and a roster summary", "रिपोर्ट कार्ड और एक सूची सारांश")}` : esc(curA().name)} · ${pages} ${t("page(s) · A4", "पृष्ठ · A4")}</span></div>
 <div class="field"><label for="f-as">${t("Assessor name (printed on the signature line)", "मूल्यांकनकर्ता का नाम (हस्ताक्षर रेखा पर छपेगा)")}</label><input id="f-as" data-f3="assessor" value="${esc(state.assessor)}" autocomplete="name"></div></div><div class="k-bar k-fix k-duo"><button class="k-btn k-main" data-act="print" data-k="${all ? "all" : "athlete"}">${ICON.dl}${t("Download", "डाउनलोड")}</button></div></div>`;
}
