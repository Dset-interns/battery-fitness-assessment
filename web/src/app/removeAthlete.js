// @ts-nocheck
// Removing an athlete: the question, and everything of them that goes from this phone.
import { t } from "../shared/i18n.js";
import { logEvent } from "../shared/log.js";
import { LEGACY_BACKUP_KEY } from "../storage/migrate.js";
import { dropLegacyBackup } from "../storage/stateSave.js";
import { VDB } from "../storage/videoStore.js";
import { queueAfterRemoval, removalBlocked } from "../sync/removal.js";
import { scheduleSync } from "../sync/syncNow.js";
import { esc } from "../ui/parts/html.js";
import { ICON } from "../ui/parts/kit.js";
import { toast } from "./render.js";
import { persist } from "./save.js";
import { state } from "./state.js";
import { VW } from "./view.js";

// Removes an athlete and everything held for them on this phone: results, the signed consent (part of the athlete),
// the videos, the scale photo and the signature. A copy already sent to the server is not touched from here.
export async function removeAthlete(id) {
  const a = state.athletes.find(x => x.id === id);
  if (!a) return;
  // a sync run may be sending this athlete this moment: wait for it (the run is safe against a late removal, but
  // the assessor is told why)
  const blocked = removalBlocked({ syncing: !!VW.syncing });
  if (blocked.blocked) {
    logEvent("info", blocked.code, { athleteId: id });
    return toast(t(blocked.en, blocked.hi));
  }
  // The copy of the old state (KI-009) holds every athlete of the first start of this version: it goes first, and
  // if it cannot be deleted nothing is removed.
  if (!dropLegacyBackup(localStorage, LEGACY_BACKUP_KEY, logEvent, "athlete_removed").ok)
    return toast(
      t(
        "Could not delete the saved copy of the old data, so the athlete was not removed",
        "पुराने डेटा की सहेजी प्रति हटाई नहीं जा सकी, इसलिए एथलीट को नहीं हटाया गया",
      ),
    );
  try {
    await VDB.removeFor(id);
  } catch {
    return toast(
      t(
        "Could not delete the recordings, so the athlete was not removed",
        "रिकॉर्डिंग हटाई नहीं जा सकी, इसलिए एथलीट को नहीं हटाया गया",
      ),
    );
  }
  const serverUid = forgetAthlete(id);
  if (!persist()) {
    // the athlete must not be reported as removed while the phone still holds the athlete's data
    logEvent("error", "ATHLETE_REMOVAL_NOT_SAVED", {});
    return toast(
      t(
        "Could not save the removal: the athlete may still be stored on this phone",
        "हटाना सहेजा नहीं जा सका: एथलीट अब भी इस फ़ोन पर हो सकता है",
      ),
    );
  }
  toast(
    a.name +
      " " +
      t("removed", "हटाया गया") +
      (serverUid
        ? ". " +
          t(
            "The server's copy will be erased when this phone is online.",
            "सर्वर की प्रति फ़ोन के ऑनलाइन होने पर हटाई जाएगी।",
          )
        : ""),
  );
  if (serverUid) scheduleSync(1_500);
}

/** Takes the athlete out of everything the app remembers. @returns the server's id for them, if they were ever sent */
function forgetAthlete(id) {
  const serverUid = state.sync && state.sync.uids ? state.sync.uids[id] : undefined;
  state.athletes = state.athletes.filter(x => x.id !== id);
  Object.keys(state.results).forEach(k => {
    if (k.startsWith(id + ":")) delete state.results[k];
  });
  if (state.session && state.session.athleteIds)
    state.session.athleteIds = state.session.athleteIds.filter(x => x !== id);
  if (state.sync && state.sync.uids) delete state.sync.uids[id];
  if (state.sync) {
    if (state.sync.sent) delete state.sync.sent[id];
    if (state.sync.refused) delete state.sync.refused[id];
    // nothing more of this athlete is sent, and the server's copy is erased as soon as the phone is online
    state.sync.queue = queueAfterRemoval(state.sync.queue || [], id, serverUid);
  }
  if (VW.picked) delete VW.picked[id];
  if (state.selectedAthleteId === id) state.selectedAthleteId = state.athletes.length ? state.athletes[0].id : null;
  return serverUid;
}

export function removeModal() {
  const a = state.athletes.find(x => x.id === VW.rm);
  if (!a) return "";
  const sent = !!(state.sync && state.sync.uids && state.sync.uids[a.id]);
  return `<div class="scrim" data-act="rmcancel"></div><div class="k-sheet sheet" role="alertdialog" aria-modal="true" aria-label="${t("Remove", "हटाएँ")} ${esc(a.name)}"><div class="k-grab-line"></div><div class="shd"><h2 class="grow" style="font-size:var(--t-l);padding-top:10px;font-weight:600">${t("Remove", "हटाएँ")} ${esc(a.name)}?</h2></div><div class="sbody">
 <p class="sub">${t("This deletes the athlete's results, signed consent, videos and photos from this phone. It cannot be undone.", "इससे इस फ़ोन से एथलीट के परिणाम, हस्ताक्षरित सहमति, वीडियो और फ़ोटो हट जाएँगे। इसे वापस नहीं किया जा सकता।")}</p>
 ${sent ? `<div class="note am">${ICON.info}<span>${t("This athlete was already sent to the server. The server's copy is erased too, as soon as this phone is online and the server address and key are set under Server sync.", "यह एथलीट सर्वर पर भेजा जा चुका है। सर्वर की प्रति भी हटाई जाएगी, जैसे ही फ़ोन ऑनलाइन हो और सर्वर सिंक में सर्वर का पता और की भरी हो।")}</span></div>` : ""}
 <div class="row" style="gap:10px;margin-top:12px"><button class="k-btn k-link" data-act="rmcancel">${t("Cancel", "रद्द करें")}</button><button class="k-btn k-main" data-act="rmconfirm" style="background:var(--red);color:#fff">${t("Remove", "हटाएँ")}</button></div></div></div>`;
}
