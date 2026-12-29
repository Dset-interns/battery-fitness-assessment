// Old results: the lines with the details of a measurement, turned into codes with numbers.
import { foulCode } from "../scoring/reasons.js";
import { KNEE_AMBER_DEG } from "../tests/sit-ups/limits.js";
import { RULE_TEXT, finishReasonFromAudit, num } from "./migrateMethod.js";

/** @typedef {import("../shared/types.js").AuditLine} AuditLine */

// The sit-up limits that were in force when the OLD (schema 1) records were made. A record keeps the numbers it
// was scored with: moving the live thresholds (job situps, STEP2: flat 28 to 20 degrees) must not rewrite what an
// old rejection said. Never follow the live constants here.
export const LEGACY_FLAT_TORSO_MAX_DEG = 28;

export const LEGACY_FLAT_HIP_MIN_DEG = 104;

export const LEGACY_TOP_TORSO_MIN_DEG = 46;

/**
 * One old audit line as a code line, or null when it is not recognised.
 * @param {{label?: unknown, detail?: unknown, valid?: unknown}} a
 * @returns {AuditLine|AuditLine[]|"drop"|null}  an array when one old line held several things
 */
export function parseAuditLine(a) {
  const label = String(a.label ?? "");
  const detail = String(a.detail ?? "");
  const valid = a.valid == null ? null : !!a.valid;
  let m;
  // these became reasons, read from the method
  if (["Short clip", "Phone limits", "Video quality"].includes(label)) return "drop";
  if ((m = label.match(/^Rep #(\d+)$/))) {
    const n = num(m[1]);
    if ((m = detail.match(/^✅ Valid rep · Flat (\d+)° → Curl (\d+)° \(Knee (\d+)°(⚠| ✓|✓)\)$/)))
      return {
        code: m[4] === "⚠" ? "REP_VALID_KNEE_OVER" : "REP_VALID",
        params: { n, flatDeg: num(m[1]), curlDeg: num(m[2]), kneeDeg: num(m[3]), limit: KNEE_AMBER_DEG },
        valid,
      };
    if (/^Not counted: still in progress/.test(detail)) return { code: "REP_IN_PROGRESS", params: { n }, valid };
    if ((m = detail.match(/^🚫 FOUL — (.*)$/))) {
      const labels = m[1].split(" · ").map(p => RULE_TEXT.find(r => r[1] === p || r[2] === p)?.[0]);
      if (labels.length && labels.every(Boolean)) {
        const ls = /** @type {string[]} */ (labels);
        return {
          code: "REP_FOUL",
          params: { n, rule: ls[0].slice(0, 2), fouls: ls.map(foulCode) },
          valid,
          rule: ls[0].slice(0, 2),
        };
      }
    }
    return null;
  }
  if (
    label === "Standing Height" &&
    (m = detail.match(
      /^Height: ([\d.]+) cm \(.+?\) · Dist ([\d.]+) m · Body (\d+) px × ([\d.]+) cm\/px · vertex: (\S+?)(?: · scale: (.+?))?(?: · off-wall (-?\d+) cm \(corrected\))? · spread ([\d.]+) cm( · ⚠ posture not verified \(legs not in view\))? · build (.+)$/,
    ))
  ) {
    // One old line held four things; the new scorer writes them as separate lines, so each that is present becomes
    // its own line (nothing is dropped).
    /** @type {AuditLine[]} */
    const lines = [
      {
        code: "AUDIT_HEIGHT",
        params: {
          h: num(m[1]),
          distM: num(m[2]),
          bodyPx: num(m[3]),
          cmPerPx: num(m[4]),
          vertex: m[5],
          spread: num(m[8]),
          build: m[10],
        },
        valid,
      },
    ];
    if (m[6] !== undefined) lines.push({ code: "AUDIT_HEIGHT_SCALE", params: { scale: m[6] }, valid });
    if (m[7] !== undefined) lines.push({ code: "AUDIT_HEIGHT_OFF_WALL", params: { cm: num(m[7]) }, valid });
    if (m[9] !== undefined) lines.push({ code: "AUDIT_HEIGHT_POSTURE_UNVERIFIED", valid: false });
    return lines;
  }
  if (
    label === "Peak Held Reach" &&
    (m = detail.match(
      /^([\d.]+) cm \(tape reading, 23 cm = heel line\) · Excursion ([\d.]+) cm · Hold ([\d.]+)s · Knee ≥(\d+)° PASS$/,
    ))
  ) {
    return {
      code: "AUDIT_SITREACH",
      params: { score: num(m[1]), excursion: num(m[2]), holdSec: num(m[3]), kneeDeg: num(m[4]) },
      valid,
    };
  }
  if (label === "Timing") {
    if (
      (m = detail.match(
        /^([\d.]+) s · (\d+) frames · (\d+) tracking gaps · start signal ([\d.]+)× noise(?: · hand-held.*)?$/,
      ))
    )
      return {
        code: "AUDIT_TIMING_SPRINT",
        params: { time: num(m[1]), frames: num(m[2]), gaps: num(m[3]), ratio: num(m[4]) },
        valid,
      };
    if ((m = detail.match(/^Total ([\d.]+) s · legs ([\d. +]+) s · start signal ([\d.]+)× noise$/)))
      return {
        code: "AUDIT_TIMING_SHUTTLE",
        params: { time: num(m[1]), legs: m[2].split(" + ").map(num), ratio: num(m[3]) },
        valid,
      };
    if ((m = detail.match(/^(\d+):(\d\d) · laps ([\d: ·]+) · start signal ([\d.]+)× noise$/))) {
      const sec = (/** @type {string} */ s) => {
        const p = s.trim().split(":");
        return 60 * Number(p[0]) + Number(p[1]);
      };
      return {
        code: "AUDIT_TIMING_RUN",
        params: { time: sec(`${m[1]}:${m[2]}`), lapTimes: m[3].split("·").map(sec), ratio: num(m[4]) },
        valid,
      };
    }
    return null;
  }
  if (label === "Finish") {
    if (
      (m = detail.match(
        /^finish read from the torso midpoint with the pose AI \((\d+) pose frames; (-?\d+) ms from the motion estimate\)$/,
      ))
    )
      return { code: "FINISH_FROM_POSE", params: { poseFrames: num(m[1]), deltaMs: num(m[2]) }, valid };
    if (/^finish read from the motion centre, not the torso, because /.test(detail)) {
      const r = finishReasonFromAudit(detail);
      return { code: r.code, params: r.params, valid };
    }
    return null;
  }
  if (label === "Landing" && (m = detail.match(/^([\d.]+) m · (\d+) tracked points in flight/)))
    return { code: "AUDIT_LANDING", params: { m: num(m[1]), airPoints: num(m[2]) }, valid };
  if ((m = label.match(/^Jump #(\d+)$/))) {
    const d = detail.match(
      /^([\d.]+) cm \(Ankles \+(-?[\d.]+) cm · Hips \+(-?[\d.]+) cm · Shoulders \+(-?[\d.]+) cm · Airborne (\d+) ms\)$/,
    );
    return d
      ? {
          code: "AUDIT_JUMP",
          params: {
            n: num(m[1]),
            jumpCm: num(d[1]),
            ankleCm: num(d[2]),
            hipCm: num(d[3]),
            shCm: num(d[4]),
            flightMs: num(d[5]),
          },
          valid,
        }
      : null;
  }
  if (
    label === "Standing Broad Jump" &&
    (m = detail.match(
      /^✅ Valid Two-Foot Jump: ([\d.]+) cm \(Toe→Heel (-?[\d.]+) cm · CoM ΔX (-?[\d.]+) cm · Lift \+([\d.]+) cm · Landing spread (-?[\d.]+) cm ✓\)/,
    ))
  ) {
    return {
      code: "AUDIT_BJUMP",
      params: { jumpCm: num(m[1]), toeHeelCm: num(m[2]), travelCm: num(m[3]), liftCm: num(m[4]), spreadCm: num(m[5]) },
      valid,
    };
  }
  if (label === "Manual" && (m = detail.match(/^Assessor entered ([\d.]+) (\S+)$/)))
    return { code: "AUDIT_MANUAL", params: { value: num(m[1]), unit: m[2] }, valid };
  return null;
}

/** The audit lines that only repeated a rejection's headline. */
export const MIRROR_LABELS = ["Rejected", "No valid reps", "Age needed"];
