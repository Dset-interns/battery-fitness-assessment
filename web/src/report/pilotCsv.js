// CSV files for the pilot (validation) runs: what the app measured, one row per attempt, and a template for the
// reference measurements to be filled in beside it (docs/VALIDATION.md). The two files are joined later by
// tools/validation/agreement.mjs.
//
// No name, school, ID number or video reference ever goes into these files: a participant is a short code (P + the
// last six digits of the phone's athlete number), plus age and gender, which the analysis needs to split results
// by group.
//
// Pure: no DOM and no clock; the page gives it the data and saves the text it returns.
import { attemptsView } from "../scoring/attempts.js";
import { storedHeightView } from "../vision/heightVertex.js";
import { legsCell } from "./legs.js";
import {
  auditNumber,
  finishSource,
  heelRaiseCm,
  reasonCm,
  reasonCodes,
  reasonLabels,
  reasonParams,
  setupConfirmed,
  toeOverLineCm,
} from "./pilotReasons.js";

/** Columns of the results file, in order. */
export const RESULT_COLUMNS = Object.freeze([
  "participant_code",
  "age_years",
  "gender",
  "test_key",
  "attempt_no",
  "attempt_status",
  "attempt_at",
  "retake_reason",
  "replaces_attempt",
  "app_value",
  "unit",
  "valid",
  "confidence",
  "reason_codes",
  "reason_labels",
  "fps",
  "fps_effective",
  "camera_w",
  "camera_h",
  "camera_fps",
  "tier",
  "pose_ms",
  "frames",
  "usable_frames",
  "clip_seconds",
  "go_ms",
  "legs_s",
  "build",
  "protocol_profile",
  "session_date",
  // The numbers behind the checks of the jumps and Sit and Reach (CTO gate freeze2, T-F9): field validation
  // computes false-foul and amber rates from them.
  "toe_over_line_cm",
  "vj_heel_raise_cm",
  "sr_foot_deg",
  "sr_heel_gap_cm",
  "sr_fingertip_cm",
  "sr_palm_tilt",
  "sr_bounce_cycles",
  "sr_peak_speed",
  "sr_setup_confirmed",
  // Broad jump: the far foot's toe over the line (amber, never a foul; owner decision 9 Dec). Appended at the end
  // so the earlier columns keep their place.
  "far_toe_over_line_cm",
  // 30 m run and shuttle: "pose" when the finish was read from the torso with the pose model, "motion" when it
  // fell back to the motion centre (field day: count both).
  "finish_source",
  // Calibration (11 Dec): the params of every reason of the attempt as compact JSON keyed by code, plus
  // CAMERA_MOVEMENT (camPct, shiftMaxPx) for every attempt, accepted ones too.
  "reason_params",
  // Appended after reason_params, after the earlier pilot's columns. Was the recording one continuous take
  // (src/integrity/continuity.js): yes, no, or empty when it was not checked; what broke it; the longest gap
  // between frames; the recording time minus the duration the stored file reports (empty when the file gave none).
  "take_continuous",
  "take_breaks",
  "max_frame_gap_ms",
  "file_missing_ms",
]);

/** Columns of the reference template. app_value is left out on purpose: the observer must not see the app's number. */
export const REFERENCE_COLUMNS = Object.freeze([
  "participant_code",
  "test_key",
  "attempt_no",
  "unit",
  "reference_value",
  "reference_value_b",
  "reference_instrument",
  "observer",
  "device_model",
  "lighting",
  "notes",
]);

/** @param {number|string} id the phone's athlete number @returns {string} */
export const participantCode = id => "P" + String(id).replace(/\D/g, "").slice(-6).padStart(6, "0");

/**
 * @typedef {Object} ExportInput
 * @property {Array<{id: number|string, age: number, gender: string}>} athletes only these fields are read
 * @property {Record<string, any>} results the page's results, keyed by cellKey
 * @property {(athleteId: number|string, testKey: string) => string} cellKey
 * @property {readonly string[]} testKeys in battery order
 * @property {string} sessionDate yyyy-mm-dd
 * @property {string} profileId protocol profile in force (KHOJ_2026)
 * @property {string} build build id
 * @property {(testKey: string, athlete: {id: number|string, age: number, gender: string}) => number} permitted
 *   the attempts the rules in force allow for a test: an attempt beyond them is "not_counted"; REQUIRED: without
 *   it the status of an attempt cannot be told, so the export fails closed (throws) instead of counting every
 *   attempt
 */

/** Every attempt of every athlete and test, oldest first, with whether it counted. @param {ExportInput} x */
function* attempts(x) {
  if (typeof x.permitted !== "function")
    throw new Error(
      "the export needs `permitted` (the attempts the rules in force allow per test): it cannot tell which attempts counted",
    );
  for (const a of x.athletes) {
    for (const testKey of x.testKeys) {
      const r = x.results[x.cellKey(a.id, testKey)];
      if (!r) continue;
      const hist = r.attemptsHistory && r.attemptsHistory.length ? r.attemptsHistory : [r];
      // An old height stored as GREEN without a mask-measured head top is exported as AMBER, like the screen shows
      // it (the stored copy is not changed)
      const histView = testKey === "height" ? hist.map((/** @type {any} */ h) => storedHeightView(h)) : hist;
      const view = attemptsView(histView, x.permitted(testKey, a));
      for (const e of view.entries)
        yield { a, testKey, n: e.no, at: e.attempt, status: e.status, replaces: e.replaces };
    }
  }
}

/**
 * The three continuity cells of an attempt. An attempt recorded before the check existed, or one where nothing
 * could be checked, has empty cells: "not checked" is never written as "yes".
 * @param {unknown} take meta.take as stored: { continuous, findings, maxFrameGapMs }
 * @returns {{take_continuous: string, take_breaks: string, max_frame_gap_ms: number|string, file_missing_ms:
 *   number|string}}
 */
function takeCells(take) {
  const t =
    /** @type {{continuous?: unknown, findings?: unknown, maxFrameGapMs?: unknown, fileMissingMs?: unknown}} */ (
      take && typeof take === "object" ? take : {}
    );
  const n = (/** @type {unknown} */ v) => (typeof v === "number" && Number.isFinite(v) ? v : "");
  const codes = (Array.isArray(t.findings) ? t.findings : [])
    .map(f => (f && typeof f.code === "string" ? f.code : ""))
    .filter(Boolean);
  return {
    take_continuous: t.continuous === true ? "yes" : t.continuous === false ? "no" : "",
    take_breaks: codes.join(";"),
    max_frame_gap_ms: n(t.maxFrameGapMs),
    file_missing_ms: n(t.fileMissingMs),
  };
}

/**
 * The app's results, one row per attempt.
 * @param {ExportInput} x
 * @returns {Array<Record<string, unknown>>}
 */
export function resultRows(x) {
  const out = [];
  for (const { a, testKey, n, at, status, replaces } of attempts(x)) {
    const ok = !!(at.valid && at.value !== null && at.value !== undefined);
    const meta = at.meta || {};
    out.push({
      participant_code: participantCode(a.id),
      age_years: a.age,
      gender: a.gender,
      test_key: testKey,
      attempt_no: n,
      attempt_status: status,
      attempt_at: typeof at.atMs === "number" ? new Date(at.atMs).toISOString() : "",
      retake_reason: at.retake ? at.retake.code : "",
      replaces_attempt: replaces ?? "",
      app_value: ok ? at.value : "",
      unit: at.unit || "",
      valid: ok ? "yes" : "no",
      confidence: at.confidence || "",
      reason_codes: reasonCodes(at),
      reason_labels: reasonLabels(at),
      fps: meta.fps ?? "",
      fps_effective: meta.fpsEffective ?? "",
      camera_w: meta.camW ?? "",
      camera_h: meta.camH ?? "",
      camera_fps: meta.camFps ?? "",
      tier: meta.tier ?? "",
      pose_ms: meta.poseMs ?? "",
      frames: meta.frames ?? "",
      usable_frames: meta.usableFrames ?? "",
      clip_seconds: meta.clipSec ?? "",
      go_ms: meta.goMs ?? "",
      legs_s: legsCell(at.legs),
      build: meta.build || x.build,
      protocol_profile: x.profileId,
      session_date: x.sessionDate,
      toe_over_line_cm: toeOverLineCm(at),
      vj_heel_raise_cm: heelRaiseCm(at),
      sr_foot_deg: auditNumber(at, "AUDIT_SITREACH_CHECKS", "footDeg"),
      sr_heel_gap_cm: auditNumber(at, "AUDIT_SITREACH_CHECKS", "heelGapCm"),
      sr_fingertip_cm: auditNumber(at, "AUDIT_SITREACH_CHECKS", "fingertipCm"),
      sr_palm_tilt: auditNumber(at, "AUDIT_SITREACH_CHECKS", "palmTilt"),
      sr_bounce_cycles: auditNumber(at, "AUDIT_SITREACH_CHECKS", "bounceCycles"),
      sr_peak_speed: auditNumber(at, "AUDIT_SITREACH_CHECKS", "peakSpeed"),
      sr_setup_confirmed: setupConfirmed(at, testKey),
      far_toe_over_line_cm: reasonCm(at, "BJ_FAR_TOE_OVER_LINE"),
      finish_source: finishSource(at),
      reason_params: reasonParams(at),
      ...takeCells(meta.take),
    });
  }
  return out;
}

/**
 * The template for the reference measurements: one row per attempt the app recorded, with the observer's
 * columns empty and without the app's value.
 * @param {ExportInput} x
 * @param {Record<string, string>} unitOf unit of each test key
 * @returns {Array<Record<string, unknown>>}
 */
export function referenceRows(x, unitOf) {
  return Array.from(attempts(x), ({ a, testKey, n }) => ({
    participant_code: participantCode(a.id),
    test_key: testKey,
    attempt_no: n,
    unit: unitOf[testKey] || "",
    reference_value: "",
    reference_value_b: "",
    reference_instrument: "",
    observer: "",
    device_model: "",
    lighting: "",
    notes: "",
  }));
}
