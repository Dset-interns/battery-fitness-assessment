// @ts-nocheck
// Starts a sync, builds what is sent, and connects the runner to the phone.
import { render } from "../app/render.js";
import { athletesToSync, cellKey } from "../app/roster.js";
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import { VW } from "../app/view.js";
import { rules } from "../protocol/active.js";
import { permittedAttempts } from "../protocol/profiles.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import { VDB } from "../storage/videoStore.js";
import { BATTERY_TESTS } from "../tests/batteryTests.js";
import { buildSyncBatch, testResultsOf } from "./batch.js";
import { athleteFingerprint } from "./fingerprint.js";
import { markUploaded, mediaItemsFor } from "./mediaItems.js";
import { enqueue, reconnected, retryByHand } from "./queue.js";
import { athletesForRun, refusalEffects, refusalSummary } from "./refusals.js";
import { batchSentEffects } from "./removal.js";
import { runSync } from "./runner.js";
import { delayAfterRun, reconnectRuns } from "./schedule.js";
import { checkServerUrl } from "./serverUrl.js";
import { registerSigningKey } from "./signingKey.js";
import { refreshSyncMsg, setSyncMsg } from "./syncCard.js";

// ---- Sync to the programme server (rulings C10, C29, C42) ------------------------------------------------------
// Results, signed consent and attempts go after the video has been processed on this phone. Videos and the scale
// photo go only when the assessor turns that on, because the consent wording says they stay on the phone. Only an
// https address, or an http one on this phone or the local network, is used (src/sync/serverUrl.js; owner decision
// 11 Dec: TLS for any non-local server). A refused address is "no address": nothing is sent to it.
export const syncUrl = () => {
  const c = checkServerUrl(state.sync.url);
  return c.ok ? c.url : "";
};

export const syncUrlRefusal = () => {
  const c = checkServerUrl(state.sync.url);
  return !c.ok && !c.empty ? c : null;
};

// ---- Sync in the background (src/sync/runner.js, queue.js, mediaItems.js, uploader.js)
// ------------------------------------------------------------------- Results go first, then the signed videos
// (the one of the attempt that counted in each test, and the scale photo: ruling C42), each upload resumable. A
// lost connection only means "try again later" (backoff); the queue lives in the state, so a restart loses
// nothing. It runs when the phone comes back online, every SYNC_TICK_MS while there is something unsent, a few
// seconds after a result is saved, and when the assessor presses Sync now. It never runs on the camera screen: the
// live analysis comes first. SYNC_TICK_MS and the rules for the runs after a reconnection are in
// src/sync/schedule.js (tested with a fake clock): the "within 30 s of reconnection" target is met by those, about
// 16 s at the longest.
// own design: a short wait after a result is saved, so a quick second attempt does not start an upload at once
export const SYNC_AFTER_RESULT_MS = 4_000;

const syncOn = () => !!(syncUrl() && state.sync.key.trim());

function syncDeps(manual = false) {
  const url = syncUrl();
  const headers = { "X-API-Key": state.sync.key.trim() };
  return {
    base: url,
    headers,
    deviceId: state.deviceId,
    fetchFn: (u, init) => fetch(u, init),
    now: () => Date.now(),
    random: Math.random,
    online: () => navigator.onLine !== false,
    shouldStop: () => state.route === "capture",
    getQueue: () => state.sync.queue,
    setQueue: q => {
      state.sync.queue = q;
      persist();
    },
    registerKey: () => registerSigningKey(url, headers),
    changedAthletes: () =>
      athletesForRun(
        athletesToSync(state.athletes)
          .map(a => ({
            id: a.id,
            fp: athleteFingerprint(
              a,
              BATTERY_TESTS.map(te => state.results[cellKey(a.id, te.key)]),
            ),
          }))
          .filter(c => state.sync.sent[c.id] !== c.fp),
        state.sync.refused,
        manual,
      ),
    buildBatch: ids => buildSyncBatch(state.athletes.filter(a => ids.includes(a.id))),
    // Only athletes that are still on the phone are marked; one removed during the run whom the server
    // nevertheless received gets its erase queued (src/sync/removal.js).
    onBatchSent: sent => {
      const e = batchSentEffects(sent, new Set(state.athletes.map(a => a.id)));
      Object.assign(state.sync.sent, e.fps);
      Object.assign(state.sync.uids, e.uids);
      const rf = refusalEffects(sent, id => state.athletes.some(a => String(a.id) === id));
      Object.assign(state.sync.refused, rf.remember);
      for (const id of rf.forget) delete state.sync.refused[id];
      for (const o of e.orphans) {
        state.sync.queue = enqueue(state.sync.queue, [
          { kind: "withdrawal", athleteId: o.athleteId, key: o.uid },
        ]).queue;
        logEvent("warn", "SYNC_REMOVED_ATHLETE_RECEIVED", { athleteId: o.athleteId });
      }
      persist();
    },
    mediaCandidates: () =>
      !state.sync.media
        ? []
        : athletesToSync(state.athletes)
            .filter(a => state.sync.uids[a.id])
            .flatMap(a =>
              mediaItemsFor({
                athleteId: a.id,
                results: testResultsOf(a),
                permitted: k => permittedAttempts(rules(a), k).count,
                weightPhoto: (state.results[cellKey(a.id, "weight")] || {}).photo || null,
              }),
            ),
    uidOf: id => state.sync.uids[id],
    loadBlob: async item => {
      const rec = await VDB.get(item.key);
      return rec && rec.blob
        ? { blob: rec.blob, mime: rec.mime || (item.kind === "photo" ? "image/jpeg" : "video/webm") }
        : null;
    },
    // Mark it uploaded and save that FIRST; only then, if the assessor chose it and the server's confirmation
    // named the same hash and size, free the phone's copy.
    onUploaded: async (item, { mayDeleteLocal }) => {
      markUploaded({ results: testResultsOf({ id: item.athleteId }) }, item, { now: Date.now() });
      if (!persist() || !(mayDeleteLocal && item.kind === "video" && state.sync.deleteAfter)) return false;
      try {
        await VDB.del(String(item.key));
      } catch (e) {
        logEvent("warn", "SYNC_LOCAL_DELETE_FAILED", { message: errText(e) });
        return false;
      }
      markUploaded({ results: testResultsOf({ id: item.athleteId }) }, item, { now: Date.now(), localDeleted: true });
      persist();
      return true;
    },
    log: e =>
      logEvent(
        e.code === "SYNC_AUTH_REFUSED" || e.code === "SYNC_UPLOAD_FAILED" || e.code === "SYNC_FILE_SIZE_MISMATCH"
          ? "warn"
          : "info",
        e.code,
        Object.fromEntries(Object.entries(e).filter(([k]) => k !== "code")),
      ),
  };
}

function syncWork() {
  const d = syncDeps();
  return (
    state.sync.queue.some(i => i.state !== "failed") || d.changedAthletes().length > 0 || d.mediaCandidates().length > 0
  );
}

function syncReport(r, manual) {
  const q = r.queue;
  const left = q.pending + q.waiting;
  if (r.outcome === "stopped") return;
  if (r.outcome === "offline") {
    if (manual)
      setSyncMsg(
        t("No connection. It will be sent when this phone is online.", "कनेक्शन नहीं है। फ़ोन ऑनलाइन होते ही भेज दिया जाएगा।"),
        false,
      );
    return;
  }
  if (r.outcome === "auth")
    return setSyncMsg(
      t("The server refused the key. Check the device key.", "सर्वर ने की स्वीकार नहीं की। डिवाइस की जाँचें।"),
      true,
    );
  if (r.outcome === "partial")
    return setSyncMsg(
      `${left ? `${left} ${t("waiting to be sent", "भेजने के इंतज़ार में")}` : ""}${left && q.failed ? ", " : ""}${q.failed ? `${q.failed} ${t("could not be sent", "भेजे नहीं जा सके")}` : ""}`,
      q.failed > 0,
    );
  VW.syncMsg = null;
  VW.syncBad = false;
  // The server refused some athletes (consent incomplete, ...): never "everything is sent"; the reasons are the
  // server's own words, no names.
  const rs = refusalSummary(r.rejected || []);
  if (rs.n)
    return setSyncMsg(
      `${rs.n} ${t("athlete(s) were refused by the server and are not sent", "एथलीट को सर्वर ने स्वीकार नहीं किया और भेजे नहीं गए")}${rs.reasons.length ? `: ${rs.reasons.join("; ")}` : ""}. ${t("Fix them and press Sync now.", "उन्हें ठीक करें और अभी सिंक दबाएँ।")}`,
      true,
    );
  if (manual) setSyncMsg(t("Everything is sent.", "सब कुछ भेज दिया गया।"), false);
}

export async function syncRun(manual) {
  if (VW.syncing || !syncOn()) return;
  if (!manual && !state.sync.auto) return;
  VW.syncing = true;
  try {
    if (manual)
      state.sync.queue = state.sync.queue.map(i =>
        i.state === "waiting" ? { ...i, notBefore: 0 } : retryByHand([i], i.id)[0],
      ); // "Sync now" tries what is waiting and what failed, now
    if (manual) setSyncMsg(t("Sending…", "भेज रहे हैं…"), false);
    const r = await runSync(syncDeps(manual));
    if (r.athletes || r.attempts || r.uploaded)
      state.sync.last = {
        at: new Date().toISOString(),
        athletes: r.athletes,
        attempts: r.attempts,
        media: r.uploaded,
        rejected: r.rejected.map(x => ({ local_id: x.local_id, reason: x.reason })),
      };
    for (const p of r.problems) logEvent("warn", "SYNC_PROBLEM", { text: p });
    persist();
    syncReport(r, manual);
    // a run that left something waiting by time: the next run is when it is due, not at the next 30 s tick
    const again = delayAfterRun({ outcome: r.outcome, queue: state.sync.queue, now: Date.now() });
    if (again !== null) scheduleSync(again);
  } catch (e) {
    logEvent("error", "SYNC_RUN_FAILED", { message: errText(e) });
    if (manual) setSyncMsg(`${t("Not sent", "नहीं भेजा गया")}: ${errText(e)}`, true);
  } finally {
    VW.syncing = false;
    if (manual) render();
    else refreshSyncMsg();
  }
}

export function scheduleSync(delay, slot = "next") {
  if (!syncOn() || !state.sync.auto) return;
  scheduleSync.timers = scheduleSync.timers || {};
  clearTimeout(scheduleSync.timers[slot]);
  scheduleSync.timers[slot] = setTimeout(() => syncRun(false), delay);
}

export function onlineAgain() {
  state.sync.queue = reconnected(state.sync.queue, Date.now());
  persist();
  const [first, last] = reconnectRuns();
  scheduleSync(first);
  scheduleSync(last, "reconnect");
  // what only waited for the network: a run at once, and one after the end of the random spread, so none waits for
  // the 30 s tick
}

export function syncTick() {
  if (!syncOn() || !state.sync.auto || VW.syncing || state.route === "capture" || navigator.onLine === false) return;
  if (syncWork()) syncRun(false);
}
