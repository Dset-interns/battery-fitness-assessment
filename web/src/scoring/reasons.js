// The catalogue of result codes, and the renderers that turn a code and its numbers into words.
//
// A stored result never holds display text (KI-007): a reason, a method and an audit line are { code, params } and
// the words are made here, when a screen, the report card, the PDF or an export shows them, in the language of
// that moment. A result made in Hindi and read in English (or the other way round) therefore reads correctly.
//
// Every code has an English and a Hindi template. A template names its numbers as {name}, {name:N} (N decimals),
// {name:pct} (a 0..1 share as a whole percent), {name:mmss} (seconds as m:ss) or {name:code} (the value is itself
// a code of this catalogue, rendered in the same language). An array value is joined with ", ", or with the text
// after a second colon: {legs:2: + }. A missing or non-finite value reads as "–".
//
// Pure: no DOM, no clock.
import { AMBER_CHECKS } from "./texts/amberChecks.js";
import { AMBER_MEASURING } from "./texts/amberMeasuring.js";
import { METHODS } from "./texts/methods.js";
import { DETAILS } from "./texts/details.js";
import { REJECTIONS } from "./texts/rejections.js";
import { SIT_REACH } from "./texts/sitReach.js";
import { JUMPS } from "./texts/jumps.js";
import { RECORDING } from "./texts/recording.js";
import { SIT_UPS } from "./texts/sitUps.js";
import { formatMinSec } from "../shared/format.js";

/** @typedef {{code: string, params?: Record<string, unknown>}} Reason */
/** @typedef {"en"|"hi"} Lang */
/**
 * kind: reject (a red result), reason (why a result is amber), method (how a valid result was measured), audit
 * (a detail line), part (a phrase inside another template). foul: a rejection for a broken rule (the athlete's
 * fault); the others are technical. Which of them use an attempt is decided by src/protocol/rejections.js (a
 * foul does, a technical rejection does not); the assessor's own retake is src/scoring/attempts.js (C23).
 * @typedef {{kind: "reject"|"reason"|"method"|"audit"|"part", en: string, hi: string, foul?: boolean, label?:
 *   string}} Entry
 */

/** @type {Record<string, Entry>} */
const C = {
  ...AMBER_CHECKS,
  ...AMBER_MEASURING,
  ...METHODS,
  ...DETAILS,
  ...REJECTIONS,
  ...SIT_REACH,
  ...JUMPS,
  ...RECORDING,
  ...SIT_UPS,
};

/** The catalogue, read-only. @type {Readonly<Record<string, Readonly<Entry>>>} */
export const CATALOGUE = Object.freeze(C);

/**
 * Short English names for the codes that are better named by hand (used by exports and the sync, never shown to
 * the athlete).
 */
const LABELS = Object.freeze({
  REP_VALID: "Rep #{n}",
  REP_VALID_KNEE_OVER: "Rep #{n}",
  REP_UNSURE: "Rep #{n}",
  REP_FOUL: "Rep #{n}",
  REP_VALID_UNVERIFIED: "Rep #{n}",
  REP_INCOMPLETE: "Rep #{n}",
  REP_IN_PROGRESS: "Rep #{n}",
  AUDIT_JUMP: "Jump #{n}",
  AUDIT_TIMING_SPRINT: "Timing",
  AUDIT_TIMING_SHUTTLE: "Timing",
  AUDIT_TIMING_RUN: "Timing",
  FINISH_FROM_POSE: "Finish",
  FINISH_FROM_MOTION_CENTRE: "Finish",
  AUDIT_LANDING: "Landing",
  AUDIT_HEIGHT: "Standing Height",
  AUDIT_SITREACH: "Peak Held Reach",
  AUDIT_SITREACH_PICTURE: "Peak Held Reach",
  AUDIT_BJUMP: "Standing Broad Jump",
  AUDIT_BJUMP_LINE: "Standing Broad Jump",
  AUDIT_MANUAL: "Manual",
  AUDIT_RETAKE: "Retake",
  AUDIT_REPLACES: "Replaces",
  AUDIT_SUPERSEDED: "Superseded",
  SHORT_CLIP: "Short clip",
  FRAME_RATE_LOW: "Phone limits",
  POSE_ON_CPU: "Phone limits",
  VIDEO_BELOW_REQUIRED: "Video quality",
  TAKE_APP_IN_BACKGROUND: "Recording interrupted",
  TAKE_CAMERA_INTERRUPTED: "Recording interrupted",
  TAKE_RECORDER_PAUSED: "Recording interrupted",
  TAKE_CAMERA_LOST: "Recording interrupted",
  TAKE_RECORDER_FAILED: "Recording interrupted",
  CAMERA_SOURCE_SUSPECT: "Camera source",
});

/** The names inside a template. @param {string} text @returns {string[]} */
export function placeholders(text) {
  return [...text.matchAll(/\{(\w+)(?::[^:}]*(?::[^}]*)?)?\}/g)].map(m => m[1]);
}

/**
 * @param {unknown} v
 * @param {string|undefined} fmt
 * @param {string|undefined} sep
 * @param {Lang} lang
 * @returns {string}
 */
function show(v, fmt, sep, lang) {
  if (Array.isArray(v)) return v.map(x => show(x, fmt, undefined, lang)).join(sep ?? ", ");
  if (v === null || v === undefined || (typeof v === "number" && !Number.isFinite(v))) return "–";
  if (fmt === "code") return renderCode(String(v), undefined, lang);
  if (fmt === "mmss") return formatMinSec(Number(v)) || "–";
  if (fmt === "pct") return (100 * Number(v)).toFixed(0);
  if (fmt && /^\d+$/.test(fmt)) return Number(v).toFixed(Number(fmt));
  return String(v);
}

/**
 * The words for a code and its numbers. An unknown code (a result from a newer app) shows as the code itself,
 * never as a guess.
 * @param {string} code
 * @param {Record<string, unknown>|undefined} params
 * @param {Lang} lang
 * @returns {string}
 */
function renderCode(code, params, lang) {
  const e = C[code];
  if (!e) return code;
  const p = params || {};
  return (lang === "hi" ? e.hi : e.en).replace(/\{(\w+)(?::([^:}]*)(?::([^}]*))?)?\}/g, (_m, name, fmt, sep) =>
    show(p[name], fmt, sep, lang),
  );
}

/** @param {Reason|null|undefined} r @param {Lang} lang @returns {string} */
export function renderReason(r, lang) {
  return r ? renderCode(r.code, r.params, lang === "hi" ? "hi" : "en") : "";
}

/** @param {{code: string, params?: Record<string, unknown>}|null|undefined} a @param {Lang} lang @returns {string} */
export function renderAudit(a, lang) {
  return a ? renderCode(a.code, a.params, lang === "hi" ? "hi" : "en") : "";
}

/** @param {Reason|null|undefined} m @param {Lang} lang @returns {string} */
export function renderMethod(m, lang) {
  return m ? renderCode(m.code, m.params, lang === "hi" ? "hi" : "en") : "";
}

/**
 * Several reasons in one line.
 * @param {Array<Reason>|null|undefined} list
 * @param {Lang} lang
 * @param {string} [sep]
 * @returns {string}
 */
export function renderReasons(list, lang, sep = "; ") {
  return (list || []).map(r => renderReason(r, lang)).join(sep);
}

/**
 * A short English name for a code, for the CSV and the sync (never shown on a screen). `params.n` fills a
 * "#{n}" in the name.
 * @param {string} code
 * @param {Record<string, unknown>} [params]
 * @returns {string}
 */
export function englishLabel(code, params) {
  const hand = /** @type {Record<string, string|undefined>} */ (LABELS)[code];
  const base =
    hand ??
    code
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/^./, c => c.toUpperCase());
  return base.replace(/\{n\}/g, () => String(params && params.n !== undefined ? params.n : "?"));
}

/**
 * @param {string} code
 * @returns {boolean} true when the code is a rejection for breaking a rule (it counts as an attempt)
 */
export const isFoulCode = code => !!(C[code] && C[code].foul);

/** @param {string} code @returns {"foul"|"nothing"} the kind of a rejection with this code */
export const rejectKindOf = code => (isFoulCode(code) ? "foul" : "nothing");

/**
 * A reason, method or audit item in the stored shape. `params` is left out when there are none.
 * @param {string} code
 * @param {Record<string, unknown>} [params]
 * @returns {Reason}
 */
export function reason(code, params) {
  return params && Object.keys(params).length ? { code, params } : { code };
}

/**
 * The catalogue code of a sit-up foul label ("2b-pushoff" gives "FOUL_2B_PUSHOFF").
 * @param {string} label
 * @returns {string}
 */
export const foulCode = label => "FOUL_" + label.toUpperCase().replace(/-/g, "_");

/**
 * The code for why the torso was not read at the finish (see FINISH_REASONS).
 * @param {string|null|undefined} why
 * @returns {string}
 */
export const finishWhyCode = why =>
  why && C["FINISH_WHY_" + why.toUpperCase()] ? "FINISH_WHY_" + why.toUpperCase() : "FINISH_WHY_UNKNOWN";

/**
 * Add reasons to a result without changing it. A reason with a code already listed is not added twice.
 * @template {{reasons?: Reason[]}} R
 * @param {R} result
 * @param {...Reason} add
 * @returns {R}
 */
export function withReasons(result, ...add) {
  const have = result.reasons || [];
  const fresh = add.filter(a => !have.some(h => h.code === a.code));
  return { ...result, reasons: have.concat(fresh) };
}
