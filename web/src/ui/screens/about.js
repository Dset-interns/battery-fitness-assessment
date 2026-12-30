// @ts-nocheck
// The About page.
import { BUILD_INFO } from "../../app/buildInfo.js";
import { t } from "../../shared/i18n.js";
import { errText, getLog, logEvent, logOnce } from "../../shared/log.js";
import { VDB } from "../../storage/videoStore.js";
import { setSitTraceSetting, sitTraceSettingOn } from "../../tests/sit-ups/traceGate.js";
import { MODEL_MANIFEST } from "../../vision/modelManifest.js";
import { LOGO, barH, esc } from "../parts/html.js";
import { aboutModel } from "./aboutPage.js";

export function aboutScreen() {
  const m = aboutModel({ build: BUILD_INFO, models: MODEL_MANIFEST, log: getLog() });
  const kv = (k, v) =>
    `<div class="row" style="justify-content:space-between;gap:12px"><span class="small">${k}</span><b style="text-align:right;word-break:break-word">${esc(v)}</b></div>`;
  const hhmm = at => {
    const d = new Date(at);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  return `<div class="scr pg sn">${barH(t("About", "ऐप के बारे में"), esc(m.team))}
<main class="main" style="gap:16px">
 <div class="k-card stack" style="gap:8px;padding:14px 16px"><span class="eyebrow">${t("This app", "यह ऐप")}</span>
  ${kv(t("Version", "संस्करण"), m.version)}${kv(t("Build date", "निर्माण तिथि"), m.buildDate)}${kv(t("Team", "टीम"), m.team)}${kv(t("Build", "बिल्ड"), m.buildId)}</div>
 <div class="k-card stack" style="gap:8px;padding:14px 16px"><span class="eyebrow">${t("Pose-AI models", "पोज़ AI मॉडल")}</span>
  ${m.models.map(x => kv(x.file, `${x.megabytes} MB · ${x.shaShort}…`)).join("")}
  <p class="small">${t("MediaPipe Pose Landmarker, used as published by Google, from this app's own files. Nothing is downloaded, and the video is analysed on this phone.", "MediaPipe Pose Landmarker, Google द्वारा प्रकाशित रूप में, इस ऐप की अपनी फ़ाइलों से। कुछ भी डाउनलोड नहीं होता, और वीडियो इसी फ़ोन पर जाँचा जाता है।")}</p></div>
 <div class="k-card stack" style="gap:8px;padding:14px 16px"><span class="eyebrow">${t("Your data", "आपका डेटा")}</span>
  <p class="small">${t("Video stays on this phone unless you choose to upload it to the SAI or NeGD servers. It is never sent to a commercial cloud service.", "वीडियो इसी फ़ोन पर रहता है, जब तक आप उसे SAI या NeGD सर्वर पर अपलोड करना न चुनें। उसे किसी व्यावसायिक क्लाउड सेवा को कभी नहीं भेजा जाता।")}</p></div>
 <div class="k-card stack" style="gap:8px;padding:14px 16px"><span class="eyebrow">${t("Recent problems", "हाल की समस्याएँ")}</span>
  ${m.problems.length ? m.problems.map(p => kv(p.code, `${p.level} · ${hhmm(p.at)}`)).join("") : `<p class="small">${t("None since this app was opened.", "ऐप खुलने के बाद से कोई नहीं।")}</p>`}</div>
 <div class="k-card stack" id="dbgTraceCard" hidden style="gap:8px;padding:14px 16px"><span class="eyebrow">${t("Debug build only", "केवल डिबग बिल्ड")}</span>
  <label class="small" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="chkSitTrace" ${sitTraceSettingOn(localStorage) ? "checked" : ""}> <span>${t("Save a sit-up angle trace (numbers only, no video) after each sit-up attempt, for the team's replay tool. Off by default.", "हर सिट-अप प्रयास के बाद कोण का ट्रेस (केवल संख्याएँ, वीडियो नहीं) सहेजें, टीम के रीप्ले टूल के लिए। डिफ़ॉल्ट रूप से बंद।")}</span></label></div>
 <div class="about-by">${LOGO.dset()}</div>
</main></div>`;
}

// The sit-up trace switch is shown only when the debug module can be loaded (a debug build); a release build never
// shows it.
export function bindAbout() {
  import("../../../debug/situpTrace.js").then(
    dbg => {
      const card = document.getElementById("dbgTraceCard");
      const chk = document.getElementById("chkSitTrace");
      if (!card || !chk) return;
      card.hidden = false;
      dbg.addClearTrials?.(card, { t, store: VDB, log: logEvent });
      chk.onchange = () => {
        const r = setSitTraceSetting(localStorage, chk.checked);
        if (!r.ok) {
          chk.checked = sitTraceSettingOn(localStorage);
          logEvent("warn", "SITUP_TRACE_SETTING_NOT_SAVED", { message: r.message });
        }
      };
    },
    e => logOnce("info", "SITUP_TRACE_SWITCH_HIDDEN", { detail: errText(e) }),
  ); // a release build: no debug module, the switch stays hidden (logged once)
}
