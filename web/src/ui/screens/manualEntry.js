// @ts-nocheck
// The page for typing a result by hand (height, weight).
import { nav } from "../../app/navigation.js";
import { toast } from "../../app/render.js";
import { ageGrp, cellKey } from "../../app/roster.js";
import { persist } from "../../app/save.js";
import { state } from "../../app/state.js";
import { VW, curA } from "../../app/view.js";
import { rules } from "../../protocol/active.js";
import { permittedAttempts } from "../../protocol/profiles.js";
import { appendAttempt, attemptsView, cellResult } from "../../scoring/attempts.js";
import { earlierCount } from "../../scoring/newSession.js";
import { reason as rsn } from "../../scoring/reasons.js";
import { t } from "../../shared/i18n.js";
import { errText, logEvent } from "../../shared/log.js";
import { VDB } from "../../storage/videoStore.js";
import { TESTS, TKEY, UNIT, canManual, dT, tname } from "../../tests/batteryTests.js";
import { heightManualHtml } from "../../tests/height/page.js";
import { attemptListHtml, readingsOf } from "../../tests/shared/testPage.js";
import { weightKg, weightPhoto, weightUnusual } from "../../tests/weight/entry.js";
import { weightMissing, weightPageHtml } from "../../tests/weight/page.js";
import { barH, chipH, esc } from "../parts/html.js";
import { ICON } from "../parts/kit.js";
import { bandOf, fmtS, timeText } from "../parts/values.js";
import { attemptRows } from "./testAttempts.js";

export function manualScreen() {
  const a = curA();
  const te = dT(TKEY[state.selectedTestKey]) || TESTS[0];
  const isRun = te.id === "run";
  const E = VW.entry;
  if (te.id === "height") return heightManualHtml({ lang: state.lang, who: a.name, val: E.val });
  if (te.id === "weight") {
    // Weight: one page, no camera (src/tests/weight/page.js)
    const hist = state.results[cellKey(a.id, te.key)]?.attemptsHistory || [];
    const view = attemptsView(hist, permittedAttempts(rules(a.raw), te.key).count);
    const { last, earlier } = readingsOf(view.entries, earlierCount(hist), { value: v => fmtS(te, v), when: timeText });
    return weightPageHtml({
      lang: state.lang,
      who: `${a.name} · ${t("Test", "टेस्ट")} ${te.n} ${t("of", "/")} 10`,
      val: E.val,
      photoUrl: E.photoUrl,
      earlier,
      latest: last
        ? {
            value: fmtS(te, last.attempt.value),
            no: last.no - earlierCount(hist),
            entry: last.no,
            band: bandOf(a, te.id) === "G" ? "G" : "A",
            when: timeText(last.attempt.atMs),
          }
        : null,
    });
  }
  const field = isRun
    ? `<div class="kv"><div><input data-f2="m" value="${esc(E.m)}" inputmode="numeric" maxlength="2" aria-label="${t("Minutes", "मिनट")}" placeholder="0"><label>${t("min", "मिनट")}</label></div><span>:</span><div><input data-f2="s" value="${esc(E.s)}" inputmode="numeric" maxlength="2" aria-label="${t("Seconds", "सेकंड")}" placeholder="00"><label>${t("sec", "सेकंड")}</label></div></div>`
    : `<div class="kv"><div><input data-f2="val" value="${esc(E.val)}" inputmode="decimal" style="width:5.2ch" aria-label="${te.u}" placeholder="0"><label>${UNIT[te.u] || te.u}</label></div></div>`;
  const hint = isRun
    ? t("Enter the time from the stopwatch.", "स्टॉपवॉच का समय दर्ज करें।")
    : t(`Enter the measured value in ${te.u}.`, `मापा गया मान ${te.u} में दर्ज करें।`);
  return `<div class="scr pg sn">${barH(tname(a, te), `${esc(a.name)} · ${ageGrp(a)}`)}
<main class="main" style="gap:18px">
 <div class="k-card" style="padding:8px 16px 20px">${field}<p class="sub" style="text-align:center">${hint}</p></div>${attemptListHtml(state.lang, attemptRows(te, attemptsView(state.results[cellKey(a.id, te.key)]?.attemptsHistory || [], permittedAttempts(rules(a.raw), te.key).count)))}
 <div class="k-card k-lines"><div class="k-row" style="min-height:56px"><span class="grow small">${t("Method", "तरीका")}</span><span class="k-pill k-n">${t("Manual", "मैन्युअल")}</span></div><div class="k-row" style="min-height:56px"><span class="grow small">${t("Shown on the report as", "रिपोर्ट में दिखेगा")}</span>${chipH(te.m === "manual" ? "G" : "A", te.m === "manual" ? null : t("Amber · estimate", "पीला · अनुमान"))}</div></div>
</main>
<div class="k-bar k-fix k-duo" style="flex-direction:column;gap:4px"><button class="k-btn k-main" data-act="savemanual">${t("Save result", "परिणाम सहेजें")}</button><button class="k-btn k-link" data-act="back">${t("Not run today", "आज नहीं हुआ")}</button></div></div>`;
}

// Puts a manual entry into the state and saves it. If the save fails the state is put back as it was (a new key
// removed, an earlier entry restored) and the assessor is told in both languages; returns whether it was saved.
function storeManualEntry(key, entry) {
  const had = Object.prototype.hasOwnProperty.call(state.results, key);
  const before = state.results[key];
  state.results[key] = entry;
  if (persist()) return true;
  if (had) state.results[key] = before;
  else delete state.results[key];
  toast(
    t(
      "This value could not be saved on this phone (storage is full). Nothing was recorded; free some space and enter it again.",
      "यह मान इस फ़ोन पर सहेजा नहीं जा सका (स्टोरेज भरा है)। कुछ दर्ज नहीं हुआ; जगह खाली करें और फिर दर्ज करें।",
    ),
  );
  return false;
}

export function saveManual() {
  const a = curA();
  const te = dT(TKEY[state.selectedTestKey]) || TESTS[0];
  const E = VW.entry;
  if (!canManual(te)) return toast(t("This test is measured by the camera only", "यह टेस्ट केवल कैमरे से मापा जाता है"));
  const prevPhoto = state.results[cellKey(a.id, te.key)]?.photo;
  const prevValue = state.results[cellKey(a.id, te.key)]?.value;
  // A typed result is an attempt like any other: it is refused when no attempt is left (KHOJ; a retake, ruling
  // C23, frees one). Fails closed.
  const nAtt = permittedAttempts(rules(a.raw), te.key).count;
  const prevHist = state.results[cellKey(a.id, te.key)]?.attemptsHistory || [];
  if (!attemptsView(prevHist, nAtt).canRecord) {
    logEvent("warn", "ATTEMPTS_FULL", { test: te.key, permitted: nAtt });
    return toast(
      t(
        `All ${nAtt} permitted attempt(s) are used. To change this value, mark the attempt as a retake (not a fair opportunity) with a reason first.`,
        `अनुमत सभी ${nAtt} प्रयास हो चुके हैं। यह मान बदलने के लिए पहले प्रयास को कारण सहित “दोबारा लें” चिह्नित करें।`,
      ),
    );
  }
  let val;
  if (te.id === "run") {
    const m = parseInt(E.m || "0", 10);
    const s = parseInt(E.s || "0", 10);
    val = m * 60 + s;
    if (!(val > 0) || s > 59) return toast(t("Enter a valid time (seconds under 60)", "सही समय दर्ज करें (सेकंड 60 से कम)"));
  } else {
    val = te.id === "weight" ? weightKg(E.val) : parseFloat(String(E.val).replace(",", "."));
    if (!(val > 0))
      return toast(
        te.id === "weight"
          ? weightMissing(state.lang)
          : t("Enter a value above zero, or choose Not run today", "शून्य से अधिक मान दर्ज करें या “आज नहीं हुआ” चुनें"),
      );
  }
  if (te.id === "weight" && weightUnusual(val) && E.askedKg !== val) {
    E.askedKg = val;
    return toast(
      t(
        `${val} kg is unusual. If the scale really shows it, press Save again.`,
        `${val} kg असामान्य है। मशीन सच में यही दिखाती है तो फिर से सहेजें दबाएँ।`,
      ),
    );
  }
  const key = cellKey(a.id, te.key);
  const entry = {
    atMs: Date.now(),
    valid: true,
    value: val,
    unit: te.b.unit,
    confidence: te.m === "manual" ? "GREEN" : "AMBER",
    reasons: te.m === "manual" ? [] : [rsn("MANUAL_OVERRIDE")],
    method: rsn(te.m === "manual" ? "METHOD_MANUAL_ENTRY" : "METHOD_MANUAL_OVERRIDE"),
    audit: [{ code: "AUDIT_MANUAL", params: { value: val, unit: te.b.unit }, valid: true }],
  };
  let photoToStore = null;
  if (te.id === "weight") {
    const ph = weightPhoto({
      athleteId: a.id,
      readingNo: prevHist.length + 1,
      blob: E.photoBlob,
      prevPhoto,
      prevValue,
      value: val,
    });
    if (ph.photo) entry.photo = ph.photo;
    photoToStore = ph.store;
  }
  const ap = appendAttempt(prevHist, entry, nAtt); // cannot fail here: the check above found a free attempt
  if (!ap.ok) return toast(t("This value could not be added as an attempt.", "यह मान प्रयास के रूप में जोड़ा नहीं जा सका।"));
  // not saved: the state is as it was and the assessor was told
  if (!storeManualEntry(key, cellResult(te.key, ap.history, nAtt))) return;
  // the photo goes to the store only once the entry that refers to it is saved (a failed save must not replace the
  // earlier photo)
  if (photoToStore)
    VDB.put(photoToStore.pk, {
      blob: photoToStore.blob,
      mime: "image/jpeg",
      sizeBytes: photoToStore.blob.size,
      athleteId: a.id,
      testKey: te.key,
      savedAt: Date.now(),
    }).catch(e => logEvent("error", "WEIGHT_PHOTO_STORE_FAILED", { message: errText(e) }));
  nav("session");
  toast(`${ICON.tick} ${t("Saved", "सहेजा")} · ${tname(a, te)} · ${fmtS(te, val)}`);
}
