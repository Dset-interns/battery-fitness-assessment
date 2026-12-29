// Stored results, schema 1 to schema 2 (KI-007).
//
// Schema 1 stored the words: `method` was a sentence (in the language of the screen it was made on) and every
// audit line had a `label` and a `detail` sentence. Schema 2 stores codes and numbers (core/reasons.js) and makes
// the words when they are shown. `migrateResult` turns an old record into the new shape by reading the sentences
// the earlier versions wrote (English, and for the rejections and the sit-up lines Hindi too).
//
// Rules:
// - a part of the old text that is recognised becomes a code with its numbers;
// - a part that is not recognised is kept as it was under `legacy: { method, audit }`, the method then reads
// LEGACY_TEXT, and a result that
// is amber or red and has no reason found gets the reason LEGACY_TEXT. Nothing is lost, and nothing is guessed: a
// reason is only made from
// a number or a sentence the old record really holds;
// - the caps (Short clip, Reduced accuracy, Video quality) that were appended to `method` become reasons;
// - a record that is already schema 2 comes back as it is (the same object).
//
// Pure: no DOM, no clock. Never changes its argument.
import { HEIGHT_VALID_SPREAD_CM } from "../scoring/bands.js";
import { reason, rejectKindOf } from "../scoring/reasons.js";
import { MIRROR_LABELS, parseAuditLine } from "./migrateAudit.js";
import { num, parseMethod, splitCaps } from "./migrateMethod.js";
import { gateFromText, parseRejection } from "./migrateRejection.js";

/** @typedef {import("../shared/types.js").ReasonItem} Item */
/** @typedef {import("../shared/types.js").AuditLine} AuditLine */

/** The version of the stored result shape. 1: display text in `method` and `audit`. 2: codes and numbers. */
export const RESULT_SCHEMA = 2;

/**
 * Is this record already in the structured shape?
 * @param {any} r
 * @returns {boolean}
 */
export function isStructured(r) {
  return (
    !!r &&
    typeof r === "object" &&
    Array.isArray(r.reasons) &&
    (r.method === null || (typeof r.method === "object" && r.method !== undefined)) &&
    Array.isArray(r.audit)
  );
}

// ---- Old sentences that are recognised ----

/**
 * Turn one stored result (or attempt) of schema 1 into schema 2.
 * @param {any} old
 * @returns {any}
 */
export function migrateResult(old) {
  if (!old || typeof old !== "object" || isStructured(old)) return old;
  const oldMethod = typeof old.method === "string" ? old.method : "";
  const oldAudit = /** @type {any[]} */ (Array.isArray(old.audit) ? old.audit : []);
  const valid = !!(old.valid && old.value !== null && old.value !== undefined);
  const green = old.confidence === "GREEN";
  const amber = old.confidence === "AMBER";
  /** @type {Item[]} */ let reasons = [];
  /** @type {Item|null} */ let method = null;
  /** @type {AuditLine[]} */ const audit = [];
  /** @type {any[]} */ const unparsedAudit = [];
  let unparsedMethod = "";
  /** @type {"foul"|"nothing"|undefined} */ let rejectKind = old.rejectKind;

  /** Read every old audit line that is not a rejection's mirror. */
  const readAudit = () => {
    for (const a of oldAudit) {
      if (MIRROR_LABELS.includes(String(a.label ?? ""))) continue;
      const p = parseAuditLine(a);
      if (p === "drop") continue;
      if (Array.isArray(p)) audit.push(...p);
      else if (p) audit.push(p);
      else unparsedAudit.push(a);
    }
  };

  if (!valid) {
    // A rejection: the headline is the method, the guidance the first audit line (or, for sit-ups with reps, the
    // rep list).
    const detail = String((oldAudit[0] || {}).detail ?? "");
    /** @type {Item|null} */
    let why = null;
    if (/^Height: /.test(oldMethod)) {
      const sp = detailOf(oldAudit, /^Standing Height$/).match(/ spread ([\d.]+) cm/);
      why = reason("HEIGHT_UNSTEADY", { spread: sp ? num(sp[1]) : null, maxCm: HEIGHT_VALID_SPREAD_CM });
    }
    why = why || parseRejection(oldMethod, detail) || gateFromText(detail);
    if (why) {
      reasons = [why];
      rejectKind = rejectKind || rejectKindOf(why.code);
      readAudit();
      if (!audit.length) audit.push({ ...why, valid: false });
    } else {
      reasons = [reason("LEGACY_TEXT")];
      if (oldMethod) unparsedMethod = oldMethod;
      unparsedAudit.push(...oldAudit);
    }
  } else {
    const caps = splitCaps(oldMethod);
    const parsed = parseMethod(caps.base, amber, { detail: re => detailOf(oldAudit, re) });
    if (parsed) {
      method = parsed.method;
      reasons = parsed.reasons.concat(caps.reasons);
    } else {
      method = reason("LEGACY_TEXT");
      reasons = caps.reasons;
      unparsedMethod = oldMethod;
    }
    if (caps.unknown) unparsedMethod = oldMethod;
    readAudit();
  }
  // An amber result with no reason we could read keeps the old text and says so, rather than a reason made up now.
  if (!reasons.length && !green) reasons = [reason("LEGACY_TEXT")];
  const { method: _m, audit: _a, ...rest } = old;
  void _m;
  void _a;
  /** @type {any} */
  const out = { ...rest, reasons, method, audit };
  if (!valid && rejectKind) out.rejectKind = rejectKind;
  if (unparsedMethod || unparsedAudit.length)
    out.legacy = {
      ...(unparsedMethod ? { method: unparsedMethod } : {}),
      ...(unparsedAudit.length ? { audit: unparsedAudit } : {}),
    };
  return out;
}

/**
 * The detail of the first old audit line whose label matches.
 * @param {any[]} lines
 * @param {RegExp} re
 * @returns {string}
 */
function detailOf(lines, re) {
  return String((lines.find(x => re.test(String(x.label ?? ""))) || {}).detail ?? "");
}

/**
 * @param {unknown} x
 * @returns {boolean} an entry that can hold an old audit line (a null in the list holds nothing and is not
 *   kept)
 */
const isRecord = x => !!x && typeof x === "object";

/**
 * The record of a result the migration could not read: kept as it was, in the schema 2 shape the screens
 * expect, with its old words under `legacy` and the reason LEGACY_TEXT when it is not green. Never throws.
 * @param {any} old
 * @returns {any}
 */
function keepAsLegacy(old) {
  if (!old || typeof old !== "object" || Array.isArray(old)) return old;
  try {
    const valid = !!(old.valid && old.value !== null && old.value !== undefined);
    const legacy = {
      error: true,
      ...(typeof old.method === "string" && old.method ? { method: old.method } : {}),
      ...(Array.isArray(old.audit) && old.audit.some(isRecord) ? { audit: old.audit.filter(isRecord) } : {}),
    };
    const { method: _m, audit: _a, ...rest } = old;
    void _m;
    void _a;
    return {
      ...rest,
      reasons: old.confidence === "GREEN" ? [] : [reason("LEGACY_TEXT")],
      method: valid ? reason("LEGACY_TEXT") : null,
      audit: [],
      legacy,
    };
  } catch {
    return old;
  }
}

/**
 * One record through `migrateResult`, never throwing: a record that cannot be read is kept (keepAsLegacy) and
 * reported to `onError`.
 * @param {any} r @param {string} where for the report: the result key, with the position in the attempts
 *   history when it is one
 * @param {((e: {key: string, message: string}) => void)|undefined} onError
 * @returns {any}
 */
function migrateOne(r, where, onError) {
  try {
    return migrateResult(r);
  } catch (e) {
    if (onError) onError({ key: where, message: e instanceof Error ? e.message : String(e) });
    return keepAsLegacy(r);
  }
}

/**
 * The persisted page state with every stored result (and every entry of every attempts history) in schema 2. A
 * state that is already at the current `resultSchema` comes back as it is. A record that cannot be read is kept
 * as it was (marked `legacy.error`) and reported through `onError`; one odd record never stops the app from
 * starting (the page logs MIGRATE_RESULT_FAILED).
 * @param {any} st the page state (read from storage, so its shape is not known here)
 * @param {(e: {key: string, message: string}) => void} [onError]
 * @returns {any}
 */
export function migrateState(st, onError) {
  if (!st || typeof st !== "object") return st;
  if (st.resultSchema === RESULT_SCHEMA) return st;
  /** @type {Record<string, any>} */
  const results = {};
  const source = st.results && typeof st.results === "object" ? st.results : {};
  for (const [k, r] of Object.entries(source)) {
    const m = migrateOne(r, k, onError);
    results[k] =
      m && typeof m === "object" && Array.isArray(m.attemptsHistory)
        ? {
            ...m,
            attemptsHistory: m.attemptsHistory.map((/** @type {any} */ h, /** @type {number} */ i) =>
              migrateOne(h, `${k}#${i}`, onError),
            ),
          }
        : m;
  }
  return { ...st, results, resultSchema: RESULT_SCHEMA };
}

/**
 * Where the page keeps the raw state of schema 1 for one release, after it has migrated it (see
 * docs/Known_Issues.md KI-009).
 */
export const LEGACY_BACKUP_KEY = "sai_ios_state_v5_schema1";

/**
 * The most characters of old state worth keeping as a copy. The copy sits in the same storage as the live state
 * and doubles what the state uses there, so a state larger than this is migrated without a copy (the page logs
 * MIGRATE_BACKUP_SKIPPED). Own design value, TUNABLES.md.
 */
export const LEGACY_BACKUP_MAX_CHARS = 600_000;

/**
 * Should the raw text of a stored state be kept as a copy before the migrated state replaces it? Yes when it
 * holds at least one result of schema 1 to migrate, and is not too large. A state with nothing to migrate is
 * not copied: the copy would only duplicate personal data with nothing to recover. Pure: the page does the
 * storing.
 * @param {string|null|undefined} raw the text as it was in storage
 * @param {any} parsed the state parsed from `raw`, before migration
 * @returns {"keep"|"too-large"|"not-needed"}
 */
export function legacyBackupDecision(raw, parsed) {
  if (typeof raw !== "string" || !parsed || typeof parsed !== "object" || parsed.resultSchema === RESULT_SCHEMA)
    return "not-needed";
  const results = parsed.results && typeof parsed.results === "object" ? Object.values(parsed.results) : [];
  if (!results.some(r => !!r && typeof r === "object" && !isStructured(r))) return "not-needed";
  return raw.length <= LEGACY_BACKUP_MAX_CHARS ? "keep" : "too-large";
}
