// @ts-nocheck
// The server part of the settings page and its status line.
import { state } from "../app/state.js";
import { VW } from "../app/view.js";
import { t } from "../shared/i18n.js";
import { esc } from "../ui/parts/html.js";
import { ICON } from "../ui/parts/kit.js";
import { summary as queueSummary, withdrawalsWaiting } from "./queue.js";
import { syncUrlRefusal } from "./syncNow.js";

export function setSyncMsg(txt, bad) {
  VW.syncMsg = txt;
  VW.syncBad = !!bad;
  const el = document.getElementById("syncMsg");
  if (el) {
    el.textContent = txt;
    el.style.color = bad ? "var(--red)" : "var(--k-grey)";
  }
}

// a withdrawal is never parked (sync fix T1): while the server has not confirmed it, the assessor is told
function withdrawBanner() {
  const wdWait = withdrawalsWaiting(state.sync.queue);
  return wdWait
    ? `<div class="note am" role="status" id="syncWithdrawBanner"><span>${t(`${wdWait} athlete(s) asked for their data to be erased. The server has not confirmed it yet; this phone keeps trying and will not stop until it does. Do not clear this phone's data until then.`, `${wdWait} एथलीट ने अपना डेटा हटाने को कहा है। सर्वर ने अभी पुष्टि नहीं की; यह फ़ोन कोशिश करता रहेगा और पुष्टि होने तक नहीं रुकेगा। तब तक इस फ़ोन का डेटा न मिटाएँ।`)}</span></div>`
    : "";
}

/** On the reports page: the way to the server part of the assessor page, and what must not be missed. */
export function syncRowH() {
  const q = queueSummary(state.sync.queue);
  const waiting = q.pending + q.waiting + q.failed;
  return `${withdrawBanner()}<button class="k-row" data-act="go" data-s="login"><span class="k-ico">${ICON.share}</span><span class="k-tx">${t("Send to the server", "सर्वर पर भेजें")}</span><span class="sn-v">${waiting ? `${waiting} ${t("waiting", "बाकी")}` : ""}</span>${ICON.chevRight}</button>`;
}

export function syncCardH() {
  return `<div class="k-card stack" style="gap:10px"><span class="eyebrow">${t("Server sync", "सर्वर सिंक")}</span>
 ${withdrawBanner()}
 <div class="field"><label for="sy-url">${t("Server address", "सर्वर का पता")}</label><input id="sy-url" data-f5="url" value="${esc(state.sync.url)}" placeholder="https://" inputmode="url" autocapitalize="off" autocomplete="off"></div>
 <div class="field"><label for="sy-key">${t("Device key", "डिवाइस की")}</label><input id="sy-key" data-f5="key" type="password" value="${esc(state.sync.key)}" autocapitalize="off" autocomplete="off"></div>
 <label class="chk"><input type="checkbox" data-f5b="media" ${state.sync.media ? "checked" : ""}><span>${t("Also upload the video of the attempt that counted in each test, and the scale photo. Only if the server is run by SAI or NeGD; the consent says videos stay on this phone.", "हर टेस्ट के गिने गए प्रयास का वीडियो और मशीन की फोटो भी अपलोड करें। केवल तब जब सर्वर SAI या NeGD चलाता हो; सहमति में लिखा है कि वीडियो इसी फ़ोन पर रहते हैं।")}</span></label>
 <label class="chk"><input type="checkbox" data-f5b="auto" ${state.sync.auto ? "checked" : ""}><span>${t("Send automatically when this phone is online", "फ़ोन ऑनलाइन होते ही अपने-आप भेजें")}</span></label>
 <label class="chk"><input type="checkbox" data-f5b="deleteAfter" ${state.sync.deleteAfter ? "checked" : ""}><span>${t("After the server has confirmed a video, delete it from this phone to free space", "सर्वर के पुष्टि करने के बाद वीडियो को जगह बचाने के लिए इस फ़ोन से हटा दें")}</span></label>
 <div class="row" style="gap:8px"><button class="k-btn k-plain" data-act="synctest" style="min-height:48px">${t("Test connection", "कनेक्शन जाँचें")}</button><button class="k-btn k-main" data-act="syncnow" style="min-height:48px">${ICON.share}${t("Sync now", "अभी सिंक करें")}</button></div>
 <span class="small" id="syncMsg" style="${VW.syncBad ? "color:var(--red)" : ""}">${esc(syncStatusText())}</span></div>`;
}

function syncQueueLine() {
  const q = queueSummary(state.sync.queue);
  return q.total
    ? ` ${t("In the queue", "कतार में")}: ${q.pending + q.waiting}${q.failed ? ` · ${t("not sent", "नहीं भेजे")}: ${q.failed}` : ""}.`
    : "";
}

function syncStatusText() {
  const L = state.sync.last;
  const when = L
    ? new Date(L.at).toLocaleString(state.lang === "hi" ? "hi-IN" : "en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  const refused = syncUrlRefusal();
  const base = refused
    ? t(refused.en, refused.hi)
    : VW.syncMsg ||
      (L
        ? `${t("Last sync", "पिछला सिंक")} ${when}: ${L.athletes} ${t("athletes", "एथलीट")}, ${L.attempts} ${t("attempts", "प्रयास")}${L.media ? `, ${L.media} ${t("files", "फ़ाइलें")}` : ""}${L.rejected && L.rejected.length ? `. ${L.rejected.length} ${t("not accepted", "स्वीकार नहीं")}: ${L.rejected.map(r => r.reason).join("; ")}` : ""}`
        : t("Nothing sent yet.", "अभी कुछ नहीं भेजा।"));
  return base + syncQueueLine();
}

export function refreshSyncMsg() {
  const el = document.getElementById("syncMsg");
  if (el) {
    el.textContent = syncStatusText();
    el.style.color = VW.syncBad ? "var(--red)" : "var(--k-grey)";
  }
}
