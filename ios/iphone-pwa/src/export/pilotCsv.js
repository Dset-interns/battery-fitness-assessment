// CSV files for the pilot (validation) runs: what the app measured, one row per attempt, and a template for the reference
// measurements to be filled in beside it (docs/VALIDATION.md). The two files are joined later by tools/validation/agreement.mjs.
//
// No name, school, ID number or video reference ever goes into these files: a participant is a short code (P + the last six digits
// of the phone's athlete number), plus age and gender, which the analysis needs to split results by group.
//
// Pure: no DOM and no clock; the page gives it the data and saves the text it returns.
import { legsCell } from "./legs.js";
import { englishLabel } from "../core/reasons.js";

/** Columns of the results file, in order. */
export const RESULT_COLUMNS = Object.freeze([
  "participant_code", "age_years", "gender", "test_key", "attempt_no", "app_value", "unit", "valid", "confidence", "reason_codes", "reason_labels",
  "fps", "fps_effective", "camera_w", "camera_h", "camera_fps", "tier", "pose_ms", "frames", "usable_frames", "clip_seconds", "go_ms", "legs_s", "build", "protocol_profile", "session_date",
  // Was the recording one continuous take (src/integrity/continuity.js): yes, no, or empty when it was not checked; what broke it; the longest gap between frames;
  // the recording time minus the duration the stored file reports (empty when the file gave none).
  "take_continuous", "take_breaks", "max_frame_gap_ms", "file_missing_ms",
]);
/** Columns of the reference template. app_value is left out on purpose: the observer must not see the app's number. */
export const REFERENCE_COLUMNS = Object.freeze([
  "participant_code", "test_key", "attempt_no", "unit", "reference_value", "reference_value_b", "reference_instrument", "observer",
  "device_model", "lighting", "notes",
]);

/** The codes of an attempt's reasons (why it is amber, or why it was rejected), joined with ";". @param {{reasons?: Array<{code: string}>}} at @returns {string} */
const reasonCodes = at => (Array.isArray(at.reasons) ? at.reasons : []).map(r => r.code).join(";");
/** The same reasons as short English labels, joined with "; ": a name a reader of the sheet can follow, never the sentence of a screen. @param {{reasons?: Array<{code: string, params?: Record<string, unknown>}>}} at @returns {string} */
const reasonLabels = at => (Array.isArray(at.reasons) ? at.reasons : []).map(r => englishLabel(r.code, r.params)).join("; ");

/**
 * One CSV cell. Quotes a cell that holds a comma, a quote or a line break, and defuses a cell that a spreadsheet would run as a
 * formula (it starts with = + - @ or a tab or carriage return) by putting an apostrophe in front, except plain numbers.
 * @param {unknown} v
 * @returns {string}
 */
export function csvCell(v) {
  if (v === null || v === undefined) return "";
  let s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : String(v);
  if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * @param {readonly string[]} columns
 * @param {Array<Record<string, unknown>>} rows
 * @returns {string} CSV text with a header line and CRLF line ends (RFC 4180)
 */
export function toCsv(columns, rows) {
  return [columns.join(","), ...rows.map(r => columns.map(c => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
}

/**
 * Parse CSV text (RFC 4180: quoted cells, doubled quotes, line breaks inside quotes). A cell that csvCell defused is restored.
 * @param {string} text
 * @returns {Array<Record<string, string>>} one object per data row, keyed by the header
 */
export function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = []; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  if (!head) return [];
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").replace(/^'(?=[=+\-@\t\r])/, "")])));
}

/** @param {number|string} id the phone's athlete number @returns {string} */
export const participantCode = id => "P" + String(id).replace(/\D/g, "").slice(-6).padStart(6, "0");

/**
 * @typedef {Object} ExportInput
 * @property {Array<{id: number|string, age: number, gender: string}>} athletes  only these fields are read
 * @property {Record<string, any>} results  the page's results, keyed by cellKey
 * @property {(athleteId: number|string, testKey: string) => string} cellKey
 * @property {readonly string[]} testKeys  in battery order
 * @property {string} sessionDate  yyyy-mm-dd
 * @property {string} profileId    protocol profile in force (KHOJ_2026)
 * @property {string} build        build id
 */

/** Every attempt of every athlete and test, oldest first. @param {ExportInput} x */
function* attempts(x) {
  for (const a of x.athletes) for (const testKey of x.testKeys) {
    const r = x.results[x.cellKey(a.id, testKey)];
    if (!r) continue;
    const hist = r.attemptsHistory && r.attemptsHistory.length ? r.attemptsHistory : [r];
    for (let i = 0; i < hist.length; i++) yield { a, testKey, n: i + 1, at: hist[i] };
  }
}

/**
 * The three continuity cells of an attempt. An attempt recorded before the check existed, or one where nothing could be checked, has empty cells:
 * "not checked" is never written as "yes".
 * @param {unknown} take  meta.take as stored: { continuous, findings, maxFrameGapMs }
 * @returns {{take_continuous: string, take_breaks: string, max_frame_gap_ms: number|string, file_missing_ms: number|string}}
 */
function takeCells(take) {
  const t = /** @type {{continuous?: unknown, findings?: unknown, maxFrameGapMs?: unknown, fileMissingMs?: unknown}} */ (take && typeof take === "object" ? take : {});
  const n = (/** @type {unknown} */ v) => (typeof v === "number" && Number.isFinite(v) ? v : "");
  const codes = (Array.isArray(t.findings) ? t.findings : []).map(f => (f && typeof f.code === "string" ? f.code : "")).filter(Boolean);
  return {
    take_continuous: t.continuous === true ? "yes" : t.continuous === false ? "no" : "",
    take_breaks: codes.join(";"),
    max_frame_gap_ms: n(t.maxFrameGapMs), file_missing_ms: n(t.fileMissingMs),
  };
}

/**
 * The app's results, one row per attempt.
 * @param {ExportInput} x
 * @returns {Array<Record<string, unknown>>}
 */
export function resultRows(x) {
  const out = [];
  for (const { a, testKey, n, at } of attempts(x)) {
    const ok = !!(at.valid && at.value !== null && at.value !== undefined);
    const meta = at.meta || {};
    out.push({
      participant_code: participantCode(a.id), age_years: a.age, gender: a.gender, test_key: testKey, attempt_no: n,
      app_value: ok ? at.value : "", unit: at.unit || "", valid: ok ? "yes" : "no", confidence: at.confidence || "",
      reason_codes: reasonCodes(at), reason_labels: reasonLabels(at),
      fps: meta.fps ?? "", fps_effective: meta.fpsEffective ?? "", camera_w: meta.camW ?? "", camera_h: meta.camH ?? "", camera_fps: meta.camFps ?? "", tier: meta.tier ?? "", pose_ms: meta.poseMs ?? "", frames: meta.frames ?? "", usable_frames: meta.usableFrames ?? "", clip_seconds: meta.clipSec ?? "", go_ms: meta.goMs ?? "",
      legs_s: legsCell(at.legs), build: meta.build || x.build, protocol_profile: x.profileId, session_date: x.sessionDate,
      ...takeCells(meta.take),
    });
  }
  return out;
}

/**
 * The template for the reference measurements: one row per attempt the app recorded, with the observer's columns empty and
 * without the app's value.
 * @param {ExportInput} x
 * @param {Record<string, string>} unitOf  unit of each test key
 * @returns {Array<Record<string, unknown>>}
 */
export function referenceRows(x, unitOf) {
  return Array.from(attempts(x), ({ a, testKey, n }) => ({
    participant_code: participantCode(a.id), test_key: testKey, attempt_no: n, unit: unitOf[testKey] || "",
    reference_value: "", reference_value_b: "", reference_instrument: "", observer: "", device_model: "", lighting: "", notes: "",
  }));
}
