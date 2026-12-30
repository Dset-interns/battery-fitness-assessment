// Was the recording one continuous take? (Concept Note 6.3: "Continuous, unedited single take ... Each video
// should be detected by the model itself whether the uploaded is uncut or edited or not.")
//
// The app records live from the camera and has no upload of a ready-made file, so a clip cannot be cut and joined
// before it reaches the app. What can happen is a break DURING the take: the app was sent to the background,
// another app or a call took the camera, the recorder paused or failed, or frames stopped arriving for a while.
// This module judges the evidence the page gathers while recording and says whether the take was continuous, and
// if not, what broke it, when and for how long.
//
// An edit AFTER the take is a different question and is already answered elsewhere: the SHA-256 of the stored
// video is inside the signed declaration (declaration.js, signer.js), so a changed file no longer matches its
// declaration.
//
// A fact that was not gathered (no frame times, no file duration) is never counted against the take: that check is
// reported as not run. With no check run at all the answer is `null`, not `true`.
//
// The page gathers the evidence with newTake() while it records and keeps takeSummary() with the attempt
// (meta.take); the pilot CSV shows it. A break the phone itself reported (the page left the foreground, the camera
// or the recorder stopped) caps a green result at AMBER with that break as its reason (applyTakeBreak; owner
// decision of 9 Dec); the result is never rejected and never raised. The two findings that rest on an own-design
// limit (frames stopped, file shorter) are recorded in the CSV and never change a result, because those limits are
// not measured on a phone. The assessor is told in a short message after the attempt is saved; the words are in
// the catalogue (src/scoring/reasons.js).
import { reason, withReasons } from "../scoring/reasons.js";
import { BREAK_FINAL, BREAK_PAIRS, eventFindings, fin, frameGaps, sec } from "./takeFindings.js";

//
// Pure: no DOM, no clock.

/**
 * The longest time between two frames the analysis loop saw, and between the start or the stop of the recorder
 * and the nearest frame, before the take counts as broken. Own design, not measured on a phone: the slowest
 * frame rate any test accepts for a green result is 5 fps (MIN_FPS_FOR_GREEN.height in
 * src/scoring/confidence.js), a frame every 200 ms; one second is five of those, and is also the length of one
 * recorder piece (recorder.start(1000) in the page). To be listed in docs/development/TUNABLES.md as "tune from
 * pilot" when wired: look at `stats.maxFrameGapMs` of unbroken takes on the slowest phone.
 */
export const MAX_FRAME_GAP_MS = 1000;

/**
 * How much shorter than the recording time the stored file's own duration may be: the larger of the floor and
 * the share of the recording time. Own design, not measured on a phone: the recorder's last piece and the
 * container's rounding account for well under a second on a short clip, and a share is needed so that the 17
 * minute run (ruling C38) is not held to the same second. "Tune from pilot" when wired: look at
 * `stats.missingMs` of unbroken takes.
 */
export const DURATION_TOLERANCE_FLOOR_MS = 1000;

export const DURATION_TOLERANCE_SHARE = 0.03;

/** Every event type the page may note, in one list, so the page and the tests cannot drift from this module. */
export const EVENT_TYPES = Object.freeze([
  ...Object.keys(BREAK_PAIRS),
  ...Object.values(BREAK_PAIRS).map(p => p.end),
  ...Object.keys(BREAK_FINAL),
]);

/** @typedef {{type: string, tMs: number}} TakeEvent  tMs on the same clock as startedMs and stoppedMs */
/**
 * @typedef {{code: string, params: Record<string, number>}} Finding the same shape as a Reason of
 *   src/scoring/reasons.js
 */
/**
 * @typedef {object} TakeEvidence
 * @property {number} startedMs when the recorder started
 * @property {number} stoppedMs when the recorder was stopped (the same clock)
 * @property {ReadonlyArray<TakeEvent>|null} [events] what happened in between; null or missing: not gathered
 * @property {ReadonlyArray<number>|null} [frameTimesMs] the time of each frame the analysis loop saw, in order
 *   (the same clock); null or missing: not gathered
 * @property {number|null} [fileDurationMs] the duration the stored file itself reports; null or missing: could
 *   not be read
 */
/**
 * @typedef {object} Continuity
 * @property {boolean|null} continuous true: every check that ran found nothing; false: at least one finding;
 *   null: nothing could be checked
 * @property {Finding[]} findings in the order events, frames, duration; times are seconds from the start of the
 *   recording, one decimal
 * @property {{events: boolean, frames: boolean, duration: boolean}} checked which checks ran
 * @property {{wallMs: number|null, frames: number|null, maxFrameGapMs: number|null, fileDurationMs:
 *   number|null, missingMs: number|null}} stats numbers for tuning; no personal data
 */

/**
 * Judge one recording.
 * @param {TakeEvidence} take
 * @param {{maxFrameGapMs?: number, toleranceFloorMs?: number, toleranceShare?: number}} [limits] the constants
 *   above unless given
 * @returns {Continuity}
 */
export function checkContinuity(
  take,
  {
    maxFrameGapMs = MAX_FRAME_GAP_MS,
    toleranceFloorMs = DURATION_TOLERANCE_FLOOR_MS,
    toleranceShare = DURATION_TOLERANCE_SHARE,
  } = {},
) {
  const t0 = take ? take.startedMs : NaN;
  const t1 = take ? take.stoppedMs : NaN;
  /** @type {Continuity} */
  const result = {
    continuous: null,
    findings: [],
    checked: { events: false, frames: false, duration: false },
    stats: { wallMs: null, frames: null, maxFrameGapMs: null, fileDurationMs: null, missingMs: null },
  };
  if (!fin(t0) || !fin(t1) || t1 <= t0) return result; // no recording window: nothing can be said
  const wallMs = t1 - t0;
  result.stats.wallMs = Math.round(wallMs);

  if (Array.isArray(take.events)) {
    result.checked.events = true;
    result.findings.push(...eventFindings(take.events, t0, t1));
  }
  if (Array.isArray(take.frameTimesMs)) {
    result.checked.frames = true;
    const g = frameGaps(take.frameTimesMs, t0, t1, maxFrameGapMs);
    result.stats.frames = g.frames;
    result.stats.maxFrameGapMs = Math.round(g.maxGapMs);
    if (g.finding) result.findings.push(g.finding);
  }
  const fileMs = take.fileDurationMs;
  if (fin(fileMs) && fileMs > 0) {
    result.checked.duration = true;
    const missing = wallMs - fileMs;
    const allowed = Math.max(toleranceFloorMs, toleranceShare * wallMs);
    result.stats.fileDurationMs = Math.round(fileMs);
    result.stats.missingMs = Math.round(missing);
    if (missing > allowed)
      result.findings.push({
        code: "TAKE_FILE_SHORTER",
        params: { recordedSec: sec(wallMs), fileSec: sec(fileMs), missingSec: sec(missing), allowedSec: sec(allowed) },
      });
  }
  const anyChecked = result.checked.events || result.checked.frames || result.checked.duration;
  result.continuous = result.findings.length ? false : anyChecked ? true : null;
  return result;
}

/**
 * Cap a green result at amber when the take was interrupted by something the phone itself reported, with that
 * break (the first in time) as the reason. Never raises a confidence, never rejects a result, never changes its
 * input; a result that is not green, or a take with no reported break, comes back as it was.
 * @template {{valid?: boolean, confidence?: string, reasons?: Array<import("../scoring/reasons.js").Reason>}} R
 * @param {R|null|undefined} result
 * @param {{findings?: ReadonlyArray<Finding>}|null|undefined} summary a Continuity or a takeSummary
 * @returns {R}
 */
export function applyTakeBreak(result, summary) {
  const b = firstReportedBreak(summary);
  if (!result || !result.valid || result.confidence !== "GREEN" || !b) return /** @type {R} */ (result);
  return { ...withReasons(result, reason(b.code, b.params)), confidence: "AMBER" };
}

/**
 * The evidence of one recording, gathered as it happens. The page gives every time, all from one clock; nothing
 * here reads a clock. An event of a type this module does not read, and a time that is not a number, are not
 * kept.
 * @param {number} startedMs when the recorder started
 */
export function newTake(startedMs) {
  /** @type {TakeEvent[]} */
  const events = [];
  /** @type {number[]} */
  const frameTimesMs = [];
  return {
    /**
     * Something happened to the page, the camera or the recorder.
     * @param {string} type one of EVENT_TYPES
     * @param {number} tMs
     */
    note(type, tMs) {
      if (EVENT_TYPES.includes(type) && fin(tMs)) events.push({ type, tMs });
    },
    /** The analysis loop saw a frame. @param {number} tMs */
    frame(tMs) {
      if (fin(tMs)) frameTimesMs.push(tMs);
    },
    /**
     * The recording stopped: the evidence, as copies.
     * @param {number} stoppedMs
     * @param {number|null} [fileDurationMs]
     * @returns {TakeEvidence}
     */
    end(stoppedMs, fileDurationMs = null) {
      return { startedMs, stoppedMs, events: events.slice(), frameTimesMs: frameTimesMs.slice(), fileDurationMs };
    },
  };
}

/**
 * What is kept with the attempt: the verdict, what broke the take, and the longest gap between frames (the
 * number the frame limit is tuned from). Small on purpose: it is stored with every attempt on the phone.
 * @param {Continuity} c fileMissingMs is the recording time minus the duration the stored file reports (the
 *   number the duration allowance is tuned from), or null when the file gave no duration.
 * @returns {{continuous: boolean|null, findings: Finding[], maxFrameGapMs: number|null, fileMissingMs:
 *   number|null}}
 */
export function takeSummary(c) {
  return {
    continuous: c.continuous,
    findings: c.findings.map(f => ({ code: f.code, params: { ...f.params } })),
    maxFrameGapMs: c.stats.maxFrameGapMs,
    fileMissingMs: c.stats.missingMs,
  };
}

/**
 * The findings that rest on something the phone itself reported (the page left the foreground, the camera or
 * the recorder stopped), as opposed to the two that rest on an own-design limit (TAKE_FRAMES_STOPPED,
 * TAKE_FILE_SHORTER). Only these are told to the assessor: a limit that has not been measured on phones must
 * not put a false alarm on the screen.
 */
export const REPORTED_CODES = /** @type {ReadonlyArray<string>} */ (
  Object.freeze([...Object.values(BREAK_PAIRS).map(p => p.code), ...Object.values(BREAK_FINAL)])
);

/**
 * The first finding, in time order, that the phone itself reported, or null.
 * @param {{findings?: ReadonlyArray<Finding>}|null|undefined} summary  a Continuity or a takeSummary
 * @returns {Finding|null}
 */
export function firstReportedBreak(summary) {
  const list = summary && Array.isArray(summary.findings) ? summary.findings : [];
  return list.find(f => f && REPORTED_CODES.includes(f.code)) || null;
}

/**
 * Every code a finding can carry: the catalogue entries to add (English and Hindi) when a screen starts to show
 * them.
 */
export const FINDING_CODES = Object.freeze([
  ...new Set([
    ...Object.values(BREAK_PAIRS).map(p => p.code),
    ...Object.values(BREAK_FINAL),
    "TAKE_FRAMES_STOPPED",
    "TAKE_FILE_SHORTER",
  ]),
]);
