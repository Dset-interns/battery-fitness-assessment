// Sit-ups: from what was read in the recording (situpsRead.js) to the result. The count is the judge's
// (situpsJudge.js); the movement in the picture is counted a second time, and when the two differ the result is
// amber. Pure: numbers in, a result out.
import { reason, rejectKindOf } from "../../scoring/reasons.js";
import { ROLL_MOST_DEG, TILT_MOST_DEG } from "../shared/phoneLean.js";
import { heelCheck, ruleOf } from "./countResult.js";
import {
  KNEE_AMBER_DEG,
  MIN_LANDMARK_SHARE,
  MIN_USABLE_FRAME_SHARE,
  OUT_OF_VIEW_MS,
  SITUP_THRESHOLDS,
} from "./limits.js";
import { judgeSitups } from "./judge.js";
import { mainChange, moves } from "./secondCount.js";
/** @typedef {import("./judge.js").Look} Look */
/** @typedef {import("./judge.js").Rep} Rep */

/** The code of an unsure foul, by the foul. @type {Readonly<Record<string, string>>} */
export const UNSURE = Object.freeze({
  FOUL_2A: "SITUP_HANDS_UNSURE",
  FOUL_2B_PUSHOFF: "SITUP_PUSH_UNSURE",
  INCOMPLETE_REP: "SITUP_REACH_UNSURE",
  FOUL_2C_BACK: "SITUP_BACK_UNSURE",
  FOUL_2C: "SITUP_ELBOWS_UNSURE",
});

/** @type {Readonly<Record<string, string>>} */
const CHECK = Object.freeze({
  "2a": "SITUP_CHECK_2A",
  "2b": "SITUP_CHECK_2B",
  "2c": "SITUP_CHECK_2C",
  incomplete: "SITUP_CHECK_INCOMPLETE",
});

const ruleOfCode = (/** @type {string} */ code) => ruleOf(code.replace("FOUL_", "").toLowerCase());

/**
 * @param {{looks: Look[], greys: Array<{t: number, px: ArrayLike<number>}>, legPx: number|null, seatPx:
 *   number[], heelSeen: number}} read
 * @param {{goMs: number, windowSec: number, heightCm: number|null, tiltKnown: boolean, pitchUpDeg: number,
 *   rollDeg: number}} o heightCm: measured in this session, else null
 * @returns {{result: Record<string, any>, reps: Rep[], note: Record<string, unknown>}}
 */
export function situpsResult(read, { goMs, windowSec, heightCm, tiltKnown, pitchUpDeg, rollDeg }) {
  const end = goMs + windowSec * 1000;
  const J = judgeSitups(read.looks, { goMs, windowSec });
  const reps = J.reps;
  const counted = reps.filter(r => r.counted);
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  // The second count: the same way of counting, once on the back's angle and once on the picture
  const change = mainChange(read.greys.map(g => g.px));
  const byPicture = change
    ? moves(
        read.greys.map((g, i) => ({ t: g.t, v: change[i] })),
        goMs,
        end,
      )
    : null;
  const byBody = moves(
    read.looks.filter(l => l.torso !== null).map(l => ({ t: l.t, v: Number(l.torso) })),
    goMs,
    end,
  );
  const total = reps.length + J.open;
  const set = read.looks.filter(l => l.t >= goMs && l.t <= end);
  const seen = set.filter(l => l.torso !== null);
  const share = set.length ? seen.length / set.length : 0;
  let hidden = 0;
  let at = goMs;
  for (const l of [...seen.map(l => l.t), set.length ? set[set.length - 1].t : goMs]) {
    hidden = Math.max(hidden, l - at);
    at = l;
  }
  const audit = reps.map(r => ({
    valid: r.counted,
    ...(!r.counted
      ? r.fouls.every(c => c === "INCOMPLETE_REP")
        ? { code: "REP_INCOMPLETE", params: { n: r.n } }
        : {
            code: "REP_FOUL",
            params: { n: r.n, rule: ruleOfCode(r.fouls.filter(c => c !== "INCOMPLETE_REP")[0]), fouls: r.fouls },
            rule: ruleOfCode(r.fouls.filter(c => c !== "INCOMPLETE_REP")[0]),
          }
      : r.unsure.length
        ? { code: "REP_UNSURE", params: { n: r.n, fouls: r.unsure } }
        : {
            code: r.unverified.length
              ? "REP_VALID_UNVERIFIED"
              : r.kneeDeg > KNEE_AMBER_DEG
                ? "REP_VALID_KNEE_OVER"
                : "REP_VALID",
            params: {
              n: r.n,
              flatDeg: r1(r.flatDeg),
              curlDeg: r1(r.curlDeg),
              kneeDeg: r1(r.kneeDeg),
              ...(r.unverified.length ? { rules: r.unverified.map(u => CHECK[u]) } : { limit: KNEE_AMBER_DEG }),
            },
          }),
  }));
  if (J.open)
    audit.push(/** @type {any} */ ({ code: "REP_IN_PROGRESS", params: { n: reps.length + 1 }, valid: false }));
  const fouls = reps.filter(r => r.fouls.some(c => c !== "INCOMPLETE_REP")).length;
  const incomplete = reps.filter(r => !r.counted).length - fouls;
  const kneeDeg = counted.length ? Math.max(...counted.map(r => r.kneeDeg)) : null;
  const note = {
    counted: counted.length,
    reps: reps.length,
    open: J.open,
    small: J.small,
    lyingDeg: r1(J.base),
    byPicture,
    byBody,
    seenShare: Math.round(100 * share) / 100,
    hiddenMs: Math.round(hidden),
    list: reps.map(r => [
      r.n,
      Math.round(r.topMs - goMs),
      r.counted ? 1 : 0,
      r1(r.flatDeg),
      r1(r.curlDeg),
      r.reach === null ? null : Math.round(100 * r.reach) / 100,
      [...r.fouls, ...r.unsure.map(c => "?" + c)].join(" "),
    ]),
  };
  if (!counted.length) {
    const why = reps.length
      ? reason(fouls ? "SITUP_ALL_FOULED" : "SITUP_ALL_INCOMPLETE", { reps: reps.length })
      : reason(seen.length ? "SITUP_NONE_SEEN" : "SITUP_NO_FRAMES");
    return {
      result: {
        valid: false,
        value: null,
        unit: "reps",
        confidence: "RED",
        rejectKind: rejectKindOf(why.code),
        reasons: [why],
        method: null,
        audit: audit.length ? audit : [{ ...why, valid: false }],
        kneeDeg,
        fouls,
        incomplete,
      },
      reps,
      note,
    };
  }
  const reasons = /** @type {import("../../scoring/reasons.js").Reason[]} */ ([]);
  const say = (
    /** @type {boolean} */ on,
    /** @type {string} */ code,
    /** @type {Record<string, unknown>} */ p = {},
  ) => {
    if (on) reasons.push(reason(code, p));
  };
  for (const [foul, code] of Object.entries(UNSURE)) {
    const n = counted.filter(r => r.unsure.includes(foul)).map(r => r.n);
    say(n.length > 0, code, { list: n.join(", ") });
  }
  say(byPicture !== null && (byPicture !== byBody || total < byPicture), "SITUP_COUNT_DIFFERS", {
    picture: byPicture,
    body: byBody !== null && byBody !== byPicture ? byBody : total,
  });
  say(byPicture === null, "SITUP_COUNT_NOT_READ");
  for (const rule of ["2a", "2b", "2c", "incomplete"]) {
    const n = counted.filter(r => r.unverified.includes(rule)).length;
    say(n > 0, rule === "incomplete" ? "SITUP_INCOMPLETE_UNVERIFIED" : `SITUP_${rule.toUpperCase()}_UNVERIFIED`, {
      reps: n,
      minShare: MIN_LANDMARK_SHARE,
    });
  }
  say(kneeDeg !== null && kneeDeg > KNEE_AMBER_DEG, "KNEE_OVER", { kneeDeg, limit: KNEE_AMBER_DEG });
  const samples = Array.from({ length: 20 }, (_, i) => ({ seen: i < 20 * read.heelSeen, leg: read.legPx }));
  const heel = heelCheck(
    { th: { ...SITUP_THRESHOLDS }, start: { open: false, samples, gaps: read.seatPx } },
    heightCm === null ? null : { refHeightCm: heightCm },
  );
  if (heel.reason) reasons.push(heel.reason);
  say(share < MIN_USABLE_FRAME_SHARE, "SITUP_FRAMES_MISSING", { share, minShare: MIN_USABLE_FRAME_SHARE });
  say(hidden > OUT_OF_VIEW_MS, "SITUP_OUT_OF_VIEW", { sec: hidden / 1000 });
  say(!tiltKnown, "PHONE_TILT_UNKNOWN");
  say(Math.abs(pitchUpDeg) > TILT_MOST_DEG, "BJ_CAMERA_TILTED", {
    deg: r1(Math.abs(pitchUpDeg)),
    maxDeg: TILT_MOST_DEG,
  });
  say(Math.abs(rollDeg) > ROLL_MOST_DEG, "BJ_CAMERA_ROLLED", { deg: r1(Math.abs(rollDeg)), maxDeg: ROLL_MOST_DEG });
  const proof = [
    { row: "seen", used: Math.max((1 - share) / (1 - MIN_USABLE_FRAME_SHARE), hidden / OUT_OF_VIEW_MS / 2) },
    { row: "second", used: 0 },
  ];
  return {
    result: {
      valid: true,
      value: counted.length,
      unit: "reps",
      confidence: reasons.length ? "AMBER" : "GREEN",
      reasons,
      method: reason("METHOD_SITUPS_CLIP", { windowSec, counted: counted.length, reps: reps.length }),
      proof,
      audit,
      kneeDeg,
      fouls,
      incomplete,
    },
    reps,
    note,
  };
}
