// @ts-nocheck
// Saves the state, and counts an attempt only when it is saved.
import { minSeconds } from "../protocol/limits.js";
import { renderReason } from "../scoring/reasons.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import { commitResult } from "../storage/attemptStore.js";
import { LEGACY_BACKUP_KEY } from "../storage/migrate.js";
import { createSaveWatch, saveState } from "../storage/stateSave.js";
import { VDB } from "../storage/videoStore.js";
import { nav } from "./navigation.js";
import { toast } from "./render.js";
import { state } from "./state.js";
import { VW } from "./view.js";

// Saving never throws into the screen: when the storage is full the copy of the old state (KI-009) is dropped and
// the save tried once more. persist() returns whether the state was really saved; callers that must not claim
// success without it (saveCountedResult, storeManualEntry, removeAthlete) check it. VW.saveFailed is true while
// saves fail and false from the first good save; render() draws a banner for it (saveBanner), not on the capture
// screen, so it is there when the assessor leaves it. One log entry per run of failures.
const saveWatch = createSaveWatch();

// The state this page last saved successfully, as text. A redraw saves the whole state, and most redraws change
// nothing (a toast hiding, the dark mode flipping, the network coming back); writing then would only overwrite
// whatever else has been put in storage since, with this page's older copy. So nothing is written when the state
// is the same as the last save and storage still holds something; a changed state, an empty storage or a failed
// earlier save is written as before (tests/e2e redraw-keeps-storage.spec.mjs).
const saveMemo = { json: null }; // json: the text of the last good save

export function persist() {
  const json = JSON.stringify(state);
  if (json === saveMemo.json && !VW.saveFailed && localStorage.getItem("sai_ios_state_v5") !== null) return true;
  const r = saveState(localStorage, {
    stateKey: "sai_ios_state_v5",
    backupKey: LEGACY_BACKUP_KEY,
    json,
    log: logEvent,
  });
  if (saveWatch.note(r.ok).log) logEvent("error", "STATE_SAVE_FAILED", { message: r.error, chars: json.length });
  VW.saveFailed = !r.ok;
  saveMemo.json = r.ok ? json : null;
  return r.ok;
}

// Counts an attempt's result: the result goes into the state and is saved, and only then is the recording journal
// closed. A result that is only in memory must not close the journal (the video could then never be recovered) and
// must not stay in the state (it would be shown, exported and written by the next good save with nobody deciding
// it), so a failed save puts the state back as it was and throws; the journal stays.
async function saveCountedResult(recKey, key, stored) {
  const had = Object.prototype.hasOwnProperty.call(state.results, key);
  const before = state.results[key];
  await commitResult(VDB, recKey, () => {
    state.results[key] = stored;
    if (!persist()) {
      if (had) state.results[key] = before;
      else delete state.results[key];
      throw Object.assign(new Error("the state could not be saved"), { code: "STATE_NOT_SAVED" });
    }
  });
}

// Counts the attempt and says whether it was NOT saved (true): the failure is logged, the journal stays, the state
// is as it was.
export async function countAttempt(recKey, key, stored) {
  try {
    await saveCountedResult(recKey, key, stored);
    return false;
  } catch (e) {
    if (e && e.code === "STATE_NOT_SAVED") {
      logEvent("error", "RESULT_NOT_SAVED", { message: errText(e) });
      return true;
    } // the video is recovered at the next start
    // the result is counted and saved; recovery cleans the journal next time
    logEvent("error", "JOURNAL_CLOSE_FAILED", { message: errText(e) });
    return false;
  }
}

// After an attempt is counted: the saved screen, or when it was not saved the cell screen (as saveFailed() does)
// with the message.
export function showCounted(notSaved, shortClip, testKey) {
  if (notSaved) {
    nav("cell");
    toast(
      t(
        "This result could not be saved on this phone (storage is full). The video is kept; free some space.",
        "यह नतीजा इस फ़ोन पर सहेजा नहीं जा सका (स्टोरेज भरा है)। वीडियो रखा गया है; जगह खाली करें।",
      ),
    );
    return;
  }
  nav("saved");
  if (shortClip)
    toast(
      t(
        `Short clip: under ${minSeconds(testKey)} s, so this result is rated amber`,
        `छोटी क्लिप: ${minSeconds(testKey)} सेकंड से कम, इसलिए यह नतीजा एम्बर है`,
      ),
    );
}

// The recording was broken (src/integrity/continuity.js). A green result is capped at amber (applyTakeBreak): the
// assessor is told once, on the saved screen, and decides whether to record again (ruling C23). Only for a break
// the phone itself reported; nothing is said when the result could not be saved (showCounted says that).
export function tellTakeBreak(takeBreak) {
  // the reason is a whole sentence and says the result is amber
  if (takeBreak) toast(t(renderReason(takeBreak, "en"), renderReason(takeBreak, "hi")));
}
