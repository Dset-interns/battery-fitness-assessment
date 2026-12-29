// @ts-nocheck
// After a crash: recordings that were not finished are kept and shown.
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import { closeRecovered, recover as recoverRecordings } from "../storage/attemptStore.js";
import { VDB } from "../storage/videoStore.js";
import { toast } from "./render.js";
import { persist } from "./save.js";
import { state } from "./state.js";

// After the app was closed or killed in the middle of a recording: put every unfinished recording right
// (src/storage/attemptStore.js). The video is kept; the attempt was never counted, so the assessor records it
// again. Running this twice, or being killed during it, does no harm.
export async function recoverUnfinishedRecordings() {
  try {
    const hasResult = key =>
      Object.values(state.results).some(r => (r.attemptsHistory || [r]).some(h => h && h.video && h.video.key === key));
    const out = await recoverRecordings(VDB, hasResult);
    if (out.empty.length || out.cleaned.length)
      logEvent("info", "RECORDING_JOURNALS_CLEANED", { empty: out.empty.length, cleaned: out.cleaned.length });
    if (!out.recovered.length) return;
    const known = new Set((state.recoveredRecordings || []).map(r => r.key));
    state.recoveredRecordings = [
      ...(state.recoveredRecordings || []),
      ...out.recovered
        .filter(r => !known.has(r.key))
        .map(r => ({
          key: r.key,
          athleteId: r.athleteId,
          testKey: r.testKey,
          attemptNo: r.attemptNo,
          sizeBytes: r.sizeBytes,
          from: r.from,
          at: Date.now(),
        })),
    ];
    // (The list above is extended in memory before the save and not put back if the save fails: it only states a
    // fact, that the video exists and was not counted, and it is idempotent by key, so a later good save writes a
    // true statement.) The journals are closed only once the list of recovered recordings is really saved;
    // otherwise they stay and the next start finds them again.
    if (!persist()) {
      logEvent("error", "RECOVERY_NOT_SAVED", { n: out.recovered.length });
      return;
    }
    for (const r of out.recovered) await closeRecovered(VDB, r.key);
    logEvent("warn", "RECORDINGS_RECOVERED", { n: out.recovered.length, from: out.recovered.map(r => r.from) });
    toast(
      t(
        `${out.recovered.length} unfinished recording(s) found after the app closed. The video is kept; that attempt was not counted, so record it again.`,
        `ऐप बंद होने के बाद ${out.recovered.length} अधूरी रिकॉर्डिंग मिली। वीडियो सुरक्षित है; वह प्रयास गिना नहीं गया, इसलिए उसे फिर रिकॉर्ड करें।`,
      ),
    );
  } catch (e) {
    logEvent("error", "RECOVERY_FAILED", { message: errText(e) });
  }
}
