// @ts-nocheck
// The buttons of the server sync.
import { t } from "../../shared/i18n.js";
import { logEvent } from "../../shared/log.js";
import { setSyncMsg } from "../../sync/syncCard.js";
import { syncRun, syncUrl, syncUrlRefusal } from "../../sync/syncNow.js";
import { athletesToSync } from "../roster.js";
import { state } from "../state.js";
import { VW } from "../view.js";

export const syncActions = {
  synctest: async () => {
    const refused = syncUrlRefusal();
    if (refused) {
      logEvent("warn", refused.code, {});
      return setSyncMsg(t(refused.en, refused.hi), true);
    }
    const url = syncUrl();
    if (!url) return setSyncMsg(t("Enter the server address first", "पहले सर्वर का पता लिखें"), true);
    setSyncMsg(t("Connecting…", "जुड़ रहा है…"));
    try {
      const h = await fetch(url + "/healthz");
      if (!h.ok) throw new Error(`HTTP ${h.status}`);
      const c = await (await fetch(url + "/v1/config")).json();
      setSyncMsg(`${t("Connected", "जुड़ गया")} · ${t("server", "सर्वर")} ${c.version}`);
    } catch (e) {
      setSyncMsg(
        `${t("Could not reach the server", "सर्वर तक नहीं पहुँचा")}: ${e.message}. ${t("An http:// address cannot be used from an https:// page.", "https:// पेज से http:// पता उपयोग नहीं हो सकता।")}`,
        true,
      );
    }
  },
  syncnow: async () => {
    if (VW.syncing) return;
    const refused = syncUrlRefusal();
    if (refused) {
      logEvent("warn", refused.code, {});
      return setSyncMsg(t(refused.en, refused.hi), true);
    }
    const url = syncUrl();
    if (!url || !state.sync.key.trim())
      return setSyncMsg(
        t("Enter the server address and the device key first", "पहले सर्वर का पता और डिवाइस की लिखें"),
        true,
      );
    const list = athletesToSync(state.athletes);
    if (!list.length && !state.sync.queue.length)
      return setSyncMsg(t("No athlete with a signed consent to send", "भेजने के लिए सहमति वाला कोई एथलीट नहीं"), true);
    await syncRun(true);
  },
};
