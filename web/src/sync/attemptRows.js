// The attempts the sync batch sends for one test of one athlete. Pure: no DOM, no clock.
//
// The server takes the best of the VALID attempts it receives (backend/app/deid.py best_attempt). So an attempt
// that does not count, because the assessor set it aside ("retake: not a fair opportunity", ruling C23) or because
// it is beyond the permitted number (KHOJ: best of the permitted attempts), is sent as not valid, with no value
// and the reason, so the server cannot pick it. Its audit lines and its video stay with it: the value it had is in
// the AUDIT_RETAKE line.
import { syncAttemptText } from "../report/syncText.js";
import { attemptsView } from "../scoring/attempts.js";
import { historyForServer } from "../scoring/newSession.js";
import { renderAudit } from "../scoring/reasons.js";

/** The most attempts the server accepts per test (docs/API_Spec.yaml, ResultIn.attempts maxItems). */
export const SYNC_MAX_ATTEMPTS = 12;

/**
 * The signed declaration of an attempt in the shape the server takes (SignedDeclaration, docs/API_Spec.yaml):
 * the exact bytes that were signed, the signature and the public key that made it, or, for an attempt that
 * could not be signed, why. The server verifies `canonical` with the key the device registered and only then
 * accepts the video (backend/app/uploads.py). An attempt with no declaration at all (made before declarations
 * existed, or a typed value) sends none.
 * @param {{signed?: boolean, canonical?: string, signatureDer?: string, publicKeyRaw?: string, reason?:
 *   string}|null|undefined} d as stored with the attempt
 * @returns {{signed: true, canonical: string, signature_der: string, public_key_raw: string}|{signed: false,
 *   reason: string}|null}
 */
export function declarationOut(d) {
  if (!d || typeof d !== "object") return null;
  if (
    d.signed === true &&
    typeof d.canonical === "string" &&
    typeof d.signatureDer === "string" &&
    typeof d.publicKeyRaw === "string"
  ) {
    return { signed: true, canonical: d.canonical, signature_der: d.signatureDer, public_key_raw: d.publicKeyRaw };
  }
  // never a half-signed declaration presented as signed
  return { signed: false, reason: String(d.reason || (d.signed === true ? "INCOMPLETE" : "UNKNOWN")).slice(0, 60) };
}

/**
 * @param {string|number} athleteId
 * @param {string} testKey
 * @param {any[]} history attemptsHistory as stored
 * @param {number} permitted from the rules in force
 * @param {(event: {code: "SYNC_ATTEMPTS_TRUNCATED", total: number, sent: number, dropped: number,
 *   droppedNumbers: number[]}) => void} log called once when more than SYNC_MAX_ATTEMPTS attempts had to be cut
 *   (never silent)
 * @returns {Array<Record<string, any>>} at most SYNC_MAX_ATTEMPTS attempts, numbered by their place in the
 *   whole history, in order. A cell can hold more (no cap on retakes or on technical re-recordings), so the cut
 *   keeps first every attempt that is not a technical rejection (the counted one, set-aside, superseded and
 *   beyond-N attempts matter to the server: it may hold one as valid from an earlier sync), then the newest
 *   technical rejections; if the others alone are too many, the counted ones and then the newest others.
 *   Technical rejections are never valid, so dropping the oldest is safe.
 */
export function syncAttempts(athleteId, testKey, history, permitted, log) {
  const view = attemptsView(historyForServer(history, permitted), permitted);
  const rows = view.entries.map(e => {
    const h = e.attempt;
    const text = syncAttemptText(h);
    const counts = e.status === "counted";
    const valid = counts && !!(h.valid && h.value != null);
    /** @param {{no: number, attempt: any, replacedBy: number|null}} x */
    const sup = x => ({
      n: x.no,
      value: x.attempt.value,
      unit: x.attempt.unit || "",
      by: x.replacedBy,
      at: typeof x.attempt.atMs === "number" ? new Date(x.attempt.atMs).toISOString() : null,
    });
    /** @type {Array<{code: string, params: Record<string, unknown>}>} */
    let reasons = text.reasons;
    if (e.status === "retaken")
      reasons = [{ code: "ATTEMPT_RETAKEN", params: { why: h.retake ? h.retake.code : null, by: e.replacedBy } }];
    else if (e.status === "not_counted")
      reasons = [{ code: "ATTEMPT_NOT_COUNTED", params: { permitted: view.permitted } }];
    else if (e.status === "earlier") reasons = [{ code: "ATTEMPT_EARLIER", params: {} }];
    else if (e.status === "superseded") reasons = [{ code: "ATTEMPT_SUPERSEDED", params: { by: e.replacedBy } }];
    // an earlier Height or Weight reading keeps its value and its time in an audit line: the sent attempt itself
    // is not valid, so the server sees only the latest
    const audit =
      e.status === "superseded"
        ? [
            ...text.audit,
            {
              label: "Superseded",
              detail: renderAudit({ code: "AUDIT_SUPERSEDED", params: sup(e) }, "en"),
              valid: null,
              code: "AUDIT_SUPERSEDED",
              params: sup(e),
            },
          ]
        : text.audit;
    return {
      attempt_id: h.video ? h.video.key : `${athleteId}:${testKey}:${e.no}`,
      attempt_no: e.no,
      valid,
      value: valid ? Number(h.value) : null,
      unit: h.unit || "",
      confidence: counts && ["GREEN", "AMBER", "RED"].includes(String(h.confidence)) ? h.confidence : "RED",
      ...text,
      audit,
      reasons,
      video: h.video
        ? {
            key: h.video.key,
            duration_s: h.video.durationSec || null,
            size_bytes: h.video.sizeBytes || null,
            declaration: h.video.decl || null,
          }
        : null,
      declaration: declarationOut(h.declaration),
    };
  });
  if (rows.length <= SYNC_MAX_ATTEMPTS) return rows;
  // rank: lower is kept first. counted 0, other non-technical 1 (newest first within the group), technical 2
  // (newest first)
  const rank = (/** @type {number} */ i) =>
    view.entries[i].status === "counted" ? 0 : view.entries[i].status === "technical" ? 2 : 1;
  const order = rows.map((_, i) => i).sort((x, y) => rank(x) - rank(y) || y - x);
  const keep = new Set(order.slice(0, SYNC_MAX_ATTEMPTS));
  const droppedNumbers = rows.filter((_, i) => !keep.has(i)).map(r => r.attempt_no);
  log({
    code: "SYNC_ATTEMPTS_TRUNCATED",
    total: rows.length,
    sent: SYNC_MAX_ATTEMPTS,
    dropped: droppedNumbers.length,
    droppedNumbers,
  });
  return rows.filter((_, i) => keep.has(i));
}
