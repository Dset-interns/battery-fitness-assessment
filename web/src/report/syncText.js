// What the sync sends for the words of an attempt (resultSchema 2). The stored result holds codes and numbers; the
// server's older fields `method` and `audit` (label, detail, valid) still get English sentences made here, and the
// new `reasons` and the audit lines' `code`, `params` and `rule` go beside them, so a server that reads only the
// old fields keeps working and one that reads the codes can count them.
//
// Pure: no DOM, no clock.
import { englishLabel, renderAudit, renderMethod, renderReason } from "../scoring/reasons.js";

/**
 * The English line for `method`: how a valid result was measured, then every reason (the caps and the notes) as
 * the earlier versions appended them; a rejection has no method, so the line is its reason. An older record
 * whose method could not be read gives its own words.
 * @param {any} r a stored attempt
 * @returns {string}
 */
export function englishMethodLine(r) {
  const own =
    r && r.method && r.method.code === "LEGACY_TEXT" && r.legacy && r.legacy.method
      ? String(r.legacy.method)
      : renderMethod(r && r.method, "en");
  const why = (r && Array.isArray(r.reasons) ? r.reasons : [])
    .filter((/** @type {any} */ x) => !(x.code === "LEGACY_TEXT" && own))
    .map((/** @type {any} */ x) => renderReason(x, "en"));
  return [own, ...why].filter(Boolean).join(" · ");
}

/**
 * The text fields of one attempt in the sync batch.
 * @param {any} r a stored attempt
 * @returns {{method: string, audit: Array<Record<string, unknown>>, reasons: Array<{code: string, params:
 *   Record<string, unknown>}>}}
 */
export function syncAttemptText(r) {
  const audit = (r.audit || []).map((/** @type {any} */ x) => ({
    label: englishLabel(x.code, x.params),
    detail: renderAudit(x, "en"),
    valid: x.valid == null ? null : !!x.valid,
    code: x.code,
    params: x.params || {},
    ...(x.rule ? { rule: x.rule } : {}),
  }));
  const old =
    r.legacy && Array.isArray(r.legacy.audit)
      ? r.legacy.audit.map((/** @type {any} */ x) => ({
          label: String(x.label || ""),
          detail: String(x.detail || ""),
          valid: x.valid == null ? null : !!x.valid,
        }))
      : [];
  return {
    method: englishMethodLine(r),
    audit: audit.concat(old),
    reasons: (r.reasons || []).slice(0, 20).map((/** @type {any} */ x) => ({ code: x.code, params: x.params || {} })),
  };
}
