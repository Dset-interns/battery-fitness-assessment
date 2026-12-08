// The attempts the sync batch sends for one test of one athlete. Pure: no DOM, no clock.
//
// The server takes the best of the VALID attempts it receives (backend/app/deid.py best_attempt). So an attempt that does not count, because the
// assessor set it aside ("retake: not a fair opportunity", ruling C23) or because it is beyond the permitted number (KHOJ: best of the permitted
// attempts), is sent as not valid, with no value and the reason, so the server cannot pick it. Its audit lines and its video stay with it:
// the value it had is in the AUDIT_RETAKE line.
import { attemptsView } from "../measure/attempts.js";
import { syncAttemptText } from "../export/syncText.js";
import { renderAudit } from "../core/reasons.js";

/** The most attempts the server accepts per test (docs/API_Spec.yaml, ResultIn.attempts maxItems). */
export const SYNC_MAX_ATTEMPTS = 12;

/**
 * @param {string|number} athleteId
 * @param {string} testKey
 * @param {any[]} history  attemptsHistory as stored
 * @param {number} permitted  from the rules in force
 * @returns {Array<Record<string, any>>} at most the last SYNC_MAX_ATTEMPTS attempts, numbered by their place in the whole history
 */
export function syncAttempts(athleteId, testKey, history, permitted) {
  const view = attemptsView(history, permitted);
  const rows = view.entries.map(e => {
    const h = e.attempt, text = syncAttemptText(h), counts = e.status === "counted";
    const valid = counts && !!(h.valid && h.value != null);
    /** @param {{no: number, attempt: any, replacedBy: number|null}} x */
    const sup = x => ({ n: x.no, value: x.attempt.value, unit: x.attempt.unit || "", by: x.replacedBy, at: typeof x.attempt.atMs === "number" ? new Date(x.attempt.atMs).toISOString() : null });
    /** @type {Array<{code: string, params: Record<string, unknown>}>} */
    let reasons = text.reasons;
    if (e.status === "retaken") reasons = [{ code: "ATTEMPT_RETAKEN", params: { why: h.retake ? h.retake.code : null, by: e.replacedBy } }];
    else if (e.status === "not_counted") reasons = [{ code: "ATTEMPT_NOT_COUNTED", params: { permitted: view.permitted } }];
    else if (e.status === "superseded") reasons = [{ code: "ATTEMPT_SUPERSEDED", params: { by: e.replacedBy } }];
    // an earlier Height or Weight reading keeps its value and its time in an audit line: the sent attempt itself is not valid, so the server sees only the latest
    const audit = e.status === "superseded"
      ? [...text.audit, { label: "Superseded", detail: renderAudit({ code: "AUDIT_SUPERSEDED", params: sup(e) }, "en"), valid: null, code: "AUDIT_SUPERSEDED", params: sup(e) }]
      : text.audit;
    return {
      attempt_id: h.video ? h.video.key : `${athleteId}:${testKey}:${e.no}`, attempt_no: e.no, valid, value: valid ? Number(h.value) : null,
      unit: h.unit || "", confidence: counts && ["GREEN", "AMBER", "RED"].includes(String(h.confidence)) ? h.confidence : "RED",
      ...text, audit, reasons,
      video: h.video ? { key: h.video.key, duration_s: h.video.durationSec || null, size_bytes: h.video.sizeBytes || null, declaration: h.video.decl || null } : null,
    };
  });
  return rows.slice(-SYNC_MAX_ATTEMPTS);
}
