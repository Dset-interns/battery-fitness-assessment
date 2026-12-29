// @ts-nocheck
// The result of a recording: scored from what was seen live, then read again from the saved clip.
import { turn as camTurnNow } from "../camera/camWorld.js";
import { reason as rsn, withReasons } from "../scoring/reasons.js";
import { rejected } from "../scoring/rejected.js";
import { errText, logEvent } from "../shared/log.js";
import { analyseThrow } from "../tests/ball-throw/live.js";
import { analyseBroadJump, bgFrames } from "../tests/broad-jump/live.js";
import { rereadHeight } from "../tests/height/live.js";
import { withReread } from "../tests/height/reread.js";
import { analyseReach } from "../tests/sit-reach/live.js";
import { analyseSitups } from "../tests/sit-ups/live.js";
import { analyseVerticalJump } from "../tests/vertical-jump/live.js";
import { computeAttemptResult } from "./attemptResult.js";

/** A result that stands, but amber and with the reason why. */
const amberWith = (scored, code) =>
  scored && scored.valid ? { ...withReasons(scored, rsn(code)), confidence: "AMBER" } : scored;

/**
 * How each test's clip is read. `read` gives { scored, note }; the note (numbers only) is kept with the attempt.
 * `unread` is the result when reading fails: the live result where there is one, else a rejection.
 */
const READERS = {
  vertical_jump: {
    log: ["warn", "CLIP_ANALYSIS_FAILED"],
    read: async (cap, video) => analyseVerticalJump(cap, await video),
    unread: (cap, scored) => amberWith(scored, "VJ_CLIP_NOT_READ"),
  },
  broad_jump: {
    log: ["error", "BROAD_JUMP_READ_FAILED"],
    read: async (cap, video, scored) => analyseBroadJump(cap, await video, scored),
    unread: cap => rejected(cap.test, "BJ_CLIP_NOT_READ"),
  },
  ball_throw: {
    log: ["error", "BALL_THROW_READ_FAILED"],
    read: async (cap, video) => analyseThrow(cap, await video),
    unread: cap => rejected(cap.test, "BALL_CLIP_NOT_READ"),
  },
  sit_ups: {
    log: ["error", "SITUPS_READ_FAILED"],
    read: async (cap, video, scored) => analyseSitups(cap, await video, scored),
    unread: (cap, scored) => amberWith(scored, "SITUP_CLIP_NOT_READ"),
  },
  sit_and_reach: {
    log: ["error", "SITREACH_READ_FAILED"],
    read: (cap, video, scored, srSetup) => analyseReach(cap, srSetup),
    unread: cap => rejected(cap.test, "SITREACH_SIT_NOT_READ"),
  },
  height: {
    log: ["warn", "HEIGHT_REREAD_FAILED"],
    read: async (cap, video, scored) =>
      rereadHeight(cap, await video, scored, cap._planes, cap.recordedFrames, camTurnNow()),
    unread: (cap, scored) => withReread(scored, { reasons: [rsn("HEIGHT_CLIP_NOT_READ")], proof: [] }),
  },
};

function readerOf(cap, scored) {
  if (cap.isBroad) return READERS.broad_jump;
  if (cap.isBall) return READERS.ball_throw;
  if (cap.test.key === "height" && !(scored && scored.valid)) return null; // nothing to read again
  return READERS[cap.test.key] || null;
}

/** The phone's lean while the height was measured. */
function heightTilt(cap) {
  if (cap.test.key !== "height") return undefined;
  return cap._planes ? { pitchUp: cap._planes.pitchUp, roll: cap._planes.roll } : null;
}

/**
 * The result from the frames seen while recording. Sit and reach and the ball throw have none: only the clip
 * counts.
 */
function liveResult(cap, calibUsed) {
  if (cap.test.key === "sit_and_reach" || cap.isBall) return null;
  const frames = cap.isBroad ? bgFrames(cap) : cap.recordedFrames;
  return computeAttemptResult(cap.test, cap.athlete, frames, cap.fps, calibUsed, {
    goMs: cap.sitUi ? (cap.sitUi.goMs ?? Infinity) : null,
    standEnds: cap.isBroad ? cap.bgStands.slice() : null,
    scaleMode: cap.isBroad ? "height" : undefined,
    frameW: cap.frameW,
    tilt: heightTilt(cap),
    camera: cap.isBroad ? cap.bjCam : null,
  });
}

/**
 * @param {any} cap
 * @param {Promise<Blob>} wholeVideo
 * @param {any} calibUsed
 * @param {boolean} srSetup  sit and reach: the set-up was ticked for this attempt
 * @returns {Promise<{scored: any, analysisNote: any}>}
 */
export async function readRecording(cap, wholeVideo, calibUsed, srSetup) {
  const scored = liveResult(cap, calibUsed);
  const reader = readerOf(cap, scored);
  if (!reader) return { scored, analysisNote: null };
  try {
    const read = await reader.read(cap, wholeVideo, scored, srSetup);
    return { scored: read.scored, analysisNote: read.note };
  } catch (e) {
    logEvent(reader.log[0], reader.log[1], { message: errText(e) });
    return { scored: reader.unread(cap, scored), analysisNote: { ok: false, failed: errText(e) } };
  }
}
