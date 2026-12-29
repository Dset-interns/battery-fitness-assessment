// Sit-ups, after the recording: every sit-up is found in the readings of the pictures and judged by itself. A
// clear foul is not counted; when the pictures do not decide it, the sit-up counts and is marked amber, with its
// picture (user, 28 Dec 2026). So each rule has two limits: up to the first it is kept, over the second it is
// broken, in between nobody can say. Handbook Test 9, rules 2a, 2b, 2c. Pure: numbers in, sit-ups out.
import { median, pct } from "../../shared/numeric.js";
import {
  ELBOW_FLAT_TOLERANCE_RATIO,
  ELBOW_LAND_WAIT_MS,
  END_ELBOW_WINDOW_MS,
  MIN_LANDMARK_SHARE,
  PUSHOFF_ELBOW_SHARE,
  PUSHOFF_MIN_FRAMES,
  WRIST_EAR_MAX_RATIO,
  WRIST_EAR_PERCENTILE,
} from "./counter.js";
import { turns } from "./secondCount.js";

/**
 * A rise or fall of the back of this many degrees is a movement; a rise that ends lower than TRY_DEG is no try
 * at a sit-up. Own design.
 */
export const SWING_DEG = 20;
export const TRY_DEG = 34;

/**
 * The back is flat again up to this many degrees over the athlete's own lying angle, and clearly not flat from
 * the second on. Ten degrees are about 9 cm at the shoulder. Own design.
 */
export const BACK_OK_DEG = 10;
export const BACK_CLEAR_DEG = 20;

/** The athlete's own lying angle is believed up to this (degrees). Own design. */
export const LYING_MOST_DEG = 15;

/**
 * Elbow to knee, joint to joint, as a share of the thigh: touching up to the first (about 17 cm; two joints
 * that touch are about 10 cm apart), clearly not touching over the second, and over REACH_GAP when background
 * is seen between them. The live count alone used 0.68. Own design.
 */
export const REACH_OK = 0.4;
export const REACH_GAP = 0.5;
export const REACH_CLEAR = 0.6;

/**
 * The hands are clearly off the neck over this wrist-to-ear distance (share of the back); from
 * WRIST_EAR_MAX_RATIO on it is not sure. Own design.
 */
export const HAND_CLEAR = 0.6;

/**
 * The elbows are clearly off the floor at the end over this height (share of the back); from
 * ELBOW_FLAT_TOLERANCE_RATIO on it is not sure. Own design.
 */
export const ELBOW_CLEAR = 0.4;

/**
 * Pushing with the elbow: it stays on the floor until the back has risen this far over lying (degrees): not
 * sure from the first, clear from the second. Looked at from PUSH_FROM_DEG on. Own design.
 */
export const PUSH_FROM_DEG = 10;
export const PUSH_UNSURE_DEG = 18;
export const PUSH_CLEAR_DEG = 28;

/** The top of a sit-up: where the back is within this many degrees of its highest. Own design. */
export const TOP_DEG = 12;

/** A foul is only clear when the point it rests on was at least this sure (the model's own visibility). Own design. */
export const POINT_SURE = 0.6;

/**
 * @typedef {{t: number, torso: number|null, knee: number, reach: number|null, gap: boolean|null, hand:
 *   number|null, elbow: number|null, elbowSure: number, handSure: number}} Look torso: degrees over the level,
 *   null when the athlete was not seen; reach: elbow to knee, share of the thigh; gap: background was seen
 *   between them; hand: wrist to ear, share of the back; elbow: height over the floor, share of the back
 */
/**
 * @typedef {{n: number, startMs: number, topMs: number, tMs: number, counted: boolean, fouls: string[], unsure:
 *   string[], unverified: string[], flatDeg: number, curlDeg: number, kneeDeg: number, reach: number|null}} Rep
 *   fouls, unsure: codes of core/reasons.js; unverified: "2a", "2b", "2c", "incomplete"
 */

const nums = (/** @type {Array<number|null>} */ v) => /** @type {number[]} */ (v.filter(x => x !== null));

const enough = (/** @type {unknown[]} */ seen, /** @type {unknown[]} */ of) =>
  of.length > 0 && seen.length / of.length >= MIN_LANDMARK_SHARE;

const sin = (/** @type {number} */ deg) => Math.sin((deg * Math.PI) / 180);

/**
 * @param {Look[]} looks in time order, also from before "go" @param {{goMs: number, windowSec: number}} o
 * @returns {{reps: Rep[], open: number, small: number, base: number}} open: sit-ups still going on when the
 *   time ended (0 or 1); small: rises too small to be a try; base: the athlete's lying angle
 */
export function judgeSitups(looks, { goMs, windowSec }) {
  const end = goMs + windowSec * 1000;
  const seen = looks.filter(l => l.torso !== null);
  const T = (/** @type {Look} */ l) => /** @type {number} */ (l.torso);
  const none = { reps: /** @type {Rep[]} */ ([]), open: 0, small: 0, base: 0 };
  if (seen.length < 3) return none;
  const smooth = seen.map((l, i) => ({ ...l, torso: median(seen.slice(Math.max(0, i - 1), i + 2).map(T)) }));
  const set = smooth.filter(l => l.t >= goMs && l.t <= end + ELBOW_LAND_WAIT_MS);
  if (!set.length) return none;
  const lying = smooth.filter(l => l.t >= goMs - 1000 && l.t <= goMs + 300).map(l => l.torso);
  const base = Math.min(
    LYING_MOST_DEG,
    lying.length
      ? median(lying)
      : pct(
          set.map(l => l.torso),
          0.05,
        ),
  );
  const flat = base + BACK_OK_DEG;
  const rest = nums(smooth.filter(l => l.t <= goMs + 300 && l.torso <= flat).map(l => l.elbow));
  const elbowRest = rest.length ? median(rest) : null;
  const all = turns(
    set.map(l => ({ t: l.t, v: l.torso })),
    SWING_DEG,
  );
  const reps = /** @type {Rep[]} */ ([]);
  let open = 0;
  let small = 0;
  all.forEach((top, k) => {
    const from = all[k - 1];
    const to = all[k + 1];
    if (!top.high || !from || top.t > end) return; // no low before it: this one was begun before "go"
    if (top.v < TRY_DEG) {
      small++;
      return;
    }
    const down = set.find(l => l.t > top.t && l.torso <= flat && (!to || l.t <= to.t));
    if (!to || (to.open && !down)) {
      open = 1;
      return;
    }
    const tMs = down ? down.t : to.t;
    if (tMs > end) {
      open = 1;
      return;
    }
    const before = reps.length ? reps[reps.length - 1].tMs : from.t;
    const lift = [...set].reverse().find(l => l.t < top.t && l.t >= from.t && l.torso <= flat);
    const startMs = lift ? lift.t : from.t;
    const next = set.find(l => l.t > to.t && l.torso > base + BACK_CLEAR_DEG);
    const part = set.filter(l => l.t >= before && l.t <= tMs);
    const fouls = /** @type {string[]} */ ([]);
    const unsure = /** @type {string[]} */ ([]);
    const unverified = /** @type {string[]} */ ([]);
    const say = (
      /** @type {boolean} */ clear,
      /** @type {boolean} */ maybe,
      /** @type {boolean} */ sure,
      /** @type {string} */ code,
    ) => {
      if (clear && sure) fouls.push(code);
      else if (clear || maybe) unsure.push(code);
    };
    const sureOf = (/** @type {Look[]} */ v, /** @type {"handSure"|"elbowSure"} */ key) =>
      v.length > 0 && median(v.map(l => l[key])) >= POINT_SURE;
    // 2a: the hands, over the whole sit-up
    const hands = part.filter(l => l.hand !== null);
    if (!enough(hands, part)) unverified.push("2a");
    else {
      const h = pct(nums(hands.map(l => l.hand)), WRIST_EAR_PERCENTILE);
      say(
        h > HAND_CLEAR,
        h > WRIST_EAR_MAX_RATIO,
        sureOf(
          hands.filter(l => Number(l.hand) > WRIST_EAR_MAX_RATIO),
          "handSure",
        ),
        "FOUL_2A",
      );
    }
    // 2b: the elbow stays down while the back is already on its way up
    const rise = set.filter(l => l.t >= startMs && l.t <= top.t && l.torso >= base + PUSH_FROM_DEG);
    const arm = rise.filter(l => l.elbow !== null);
    let held = 0;
    let inRow = 0;
    if (!enough(arm, rise) || elbowRest === null) unverified.push("2b");
    else {
      for (const l of arm) {
        const e = Number(l.elbow);
        if (e > ELBOW_FLAT_TOLERANCE_RATIO || e - elbowRest > PUSHOFF_ELBOW_SHARE * (sin(l.torso) - sin(base))) break;
        inRow++;
        held = l.torso - base;
      }
      if (inRow < PUSHOFF_MIN_FRAMES) held = 0;
      say(held >= PUSH_CLEAR_DEG, held >= PUSH_UNSURE_DEG, sureOf(arm.slice(0, inRow), "elbowSure"), "FOUL_2B_PUSHOFF");
    }
    // the elbows to the knees
    const high = set.filter(l => l.t >= startMs && l.t <= tMs && l.torso >= top.v - TOP_DEG);
    const near = high.filter(l => l.reach !== null).sort((a, b) => Number(a.reach) - Number(b.reach));
    let reach = /** @type {number|null} */ (null);
    if (!enough(near, high)) unverified.push("incomplete");
    else {
      reach = Number(near[Math.min(1, near.length - 1)].reach);
      const gaps = near.slice(0, 3).filter(l => l.gap !== null);
      const apart = gaps.length > 0 && gaps.filter(l => l.gap).length * 2 > gaps.length;
      say(
        reach > REACH_CLEAR || (reach > REACH_GAP && apart),
        reach > REACH_OK || apart,
        sureOf(near.slice(0, 3), "elbowSure"),
        "INCOMPLETE_REP",
      );
    }
    // 2c: the back and the elbows down again before the next one
    const back = Math.min(to.v, down ? down.torso : to.v) - base;
    say(back > BACK_CLEAR_DEG, back > BACK_OK_DEG, true, "FOUL_2C_BACK");
    const land = set.filter(
      l =>
        l.t >= tMs - END_ELBOW_WINDOW_MS &&
        l.t <= Math.min(tMs + ELBOW_LAND_WAIT_MS, next ? next.t : Infinity) &&
        l.elbow !== null,
    );
    if (!land.length) unverified.push("2c");
    else {
      const e = Math.min(...nums(land.map(l => l.elbow)));
      say(e > ELBOW_CLEAR, e > ELBOW_FLAT_TOLERANCE_RATIO, sureOf(land, "elbowSure"), "FOUL_2C");
    }
    reps.push({
      n: reps.length + 1,
      startMs,
      topMs: top.t,
      tMs,
      counted: !fouls.length,
      fouls,
      unsure,
      unverified,
      flatDeg: to.v,
      curlDeg: top.v,
      kneeDeg: pct(
        part.map(l => l.knee),
        0.85,
      ),
      reach,
    });
  });
  return { reps, open, small, base };
}
