// The guided steps of the standing broad jump, like the vertical jump's: side-on -> stand still -> jump -> landing
// -> hold still -> done. Pure: the page feeds one sample per analysed frame and shows the phase, the message and
// the timer. Nothing here scores a jump (the scoring is in src/measure and the page); this only tells the athlete
// what to do next and when. Thresholds are provisional and listed in docs/development/TUNABLES.md.
import { BODY_STILL_MS } from "../../vision/bodyScale.js";
import { SIDE_ON_MAX_SHOULDER_RATIO } from "../shared/sideOn.js";

/** A condition (side-on, still) must hold this long before the guide moves on. Provisional. */
export const BG_STABLE_MS = 400;

/**
 * The athlete must stand still this long (the timer shown), the hips drifting no more than BG_STILL_CM in that
 * time: the stand the body scale is read from (BODY_STILL_MS, src/vision/bodyScale.js; 16 Dec: was 1000 ms).
 * Provisional.
 */
export const BG_READY_MS = BODY_STILL_MS;
export const BG_STILL_CM = 6;

/**
 * After the stand, the athlete has this long to jump (a countdown on the screen); later, the guide asks for the
 * stand again, so the jump always follows a stand. Provisional.
 */
// was 5000: on 28 Dec 2026 two of five real attempts came later than that, one 0.1 s later
export const BG_JUMP_MS = 10000;

/** A jump that starts this soon after the time ran out still counts: the athlete was already on the way. Own design. */
export const BG_LATE_JUMP_MS = 1500;

/**
 * In the air for longer than this (ms) is no flight: a short jump that has settled is a landing, anything else
 * goes back to the stand. Own design.
 */
export const BG_AIR_MOST_MS = 3000;

/**
 * The hips moving this far (cm) from where the athlete stood is take-off; this much, then slowing, is landing.
 * Provisional.
 */
export const BG_TAKEOFF_CM = 30;
export const BG_LAND_MIN_CM = 60;

/** The hips slower than this (cm/s) for BG_SETTLE_MS after travelling are landed. Provisional. */
export const BG_LAND_SPEED = 25;
export const BG_SETTLE_MS = 400;

/** The recording goes on this long after landing, then the guide says done. */
export const BG_AFTER_LANDING_MS = 1200;

/** A lost body (not seen) must stay lost this long before the guide sends the athlete back a step. */
export const BG_LOSS_GRACE_MS = 500;

/**
 * The toes further than this (cm) from the take-off line, when it is set, get a hint to stand at the line.
 * Provisional.
 */
export const BG_LINE_HINT_CM = 80;

const vis = (/** @type {any} */ lm, /** @type {number} */ i, m = 0.45) => !!lm[i] && (lm[i].visibility ?? 0) >= m;

/**
 * One reading of the body for the guide, from the raw pose points (normalised x, y).
 * @param {Array<{x: number, y: number, visibility?: number}>} lm @param {number} W @param {number} H
 * @returns {{present: boolean, sideOn: boolean|null, hipX: number|null, toeX: number|null, footY: number|null,
 *   bodyPx: number|null}}
 */
export function broadSample(lm, W, H) {
  const none = { present: false, sideOn: null, hipX: null, toeX: null, footY: null, bodyPx: null };
  if (!lm || lm.length < 33) return none;
  const score = (/** @type {number[]} */ ids) => ids.reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0) / ids.length;
  const left = score([11, 23, 25, 27]) >= score([12, 24, 26, 28]);
  const [sh, hip, an, toe] = left ? [11, 23, 27, 31] : [12, 24, 28, 32];
  if (!vis(lm, sh) || !vis(lm, hip) || !vis(lm, an)) return none;
  const dx = Math.abs(lm[11].x - lm[12].x) * W;
  const dy = Math.abs((lm[11].y + lm[12].y) / 2 - (lm[23].y + lm[24].y) / 2) * H;
  const torso = Math.hypot(((lm[11].x + lm[12].x) / 2 - (lm[23].x + lm[24].x) / 2) * W, dy);
  const ratio = torso > 1 ? dx / torso : null;
  return {
    present: true,
    sideOn: ratio === null ? null : ratio <= SIDE_ON_MAX_SHOULDER_RATIO,
    hipX: lm[hip].x * W,
    toeX: vis(lm, toe, 0.35) ? lm[toe].x * W : lm[an].x * W,
    footY: lm[an].y * H,
    bodyPx: Math.max(H * 0.22, (lm[an].y - lm[sh].y) * H),
  };
}

/** @typedef {"side"|"ready"|"jump"|"air"|"landed"|"done"} Phase */
/**
 * @typedef {{phase: Phase, since: number, okSince: number|null, lostSince: number|null, xs: Array<{t: number,
 *   x: number}>, baseX: number|null, lastX: number|null, lastT: number|null, settleSince: number|null, landedAt:
 *   number|null, late?: boolean}} BroadState
 */
/** @returns {BroadState} */
export const newBroadGuide = () => ({
  phase: "side",
  since: 0,
  okSince: null,
  lostSince: null,
  xs: [],
  baseX: null,
  lastX: null,
  lastT: null,
  settleSince: null,
  landedAt: null,
});

/**
 * @param {BroadState} g @param {ReturnType<typeof broadSample>} s @param {number} now ms
 * @param {{cmPerPx: number, lineX: number|null}} cfg
 * @returns {{state: BroadState, phase: Phase, readyLeftMs: number|null, why: string|null, hint: string|null}}
 *   readyLeftMs: the stand's time left, or in the jump phase the time left to jump
 */
export function stepBroad(g, s, now, cfg) {
  let st = { ...g };
  let why = /** @type {string|null} */ (null);
  let hint = /** @type {string|null} */ (null);
  let readyLeft = /** @type {number|null} */ (null);
  const go = (/** @type {Phase} */ p) => {
    st = { ...st, phase: p, since: now, okSince: null, lostSince: null, xs: [], settleSince: null };
  };
  if (st.since === 0) st.since = now;
  const lost = !s.present;
  if (lost) {
    st.lostSince = st.lostSince ?? now;
  } else st.lostSince = null;
  const lostLong = lost && st.lostSince !== null && now - st.lostSince >= BG_LOSS_GRACE_MS;
  if (st.phase === "side") {
    if (lost) {
      why = "body";
      st.okSince = null;
    } else if (s.sideOn === false) {
      why = "side";
      st.okSince = null;
    } else {
      st.okSince = st.okSince ?? now;
      if (now - st.okSince >= BG_STABLE_MS) go("ready");
    }
  } else if (st.phase === "ready") {
    if (lostLong) {
      go("side");
      why = "body";
    } else if (
      !lost &&
      st.late &&
      st.baseX !== null &&
      now - st.since <= BG_LATE_JUMP_MS &&
      Math.abs(/** @type {number} */ (s.hipX) - st.baseX) * cfg.cmPerPx >= BG_TAKEOFF_CM
    )
      st = { ...st, phase: "air", since: now, late: false, xs: [], lastX: s.hipX, lastT: now };
    else if (!lost) {
      if (s.sideOn === false) {
        st.okSince = null;
        hint = "side";
      }
      st.xs = [...st.xs, { t: now, x: /** @type {number} */ (s.hipX) }].filter(p => now - p.t <= BG_READY_MS);
      const span = st.xs.length ? Math.max(...st.xs.map(p => p.x)) - Math.min(...st.xs.map(p => p.x)) : 0;
      const first = st.xs.length ? st.xs[0].t : now;
      const full = now - first >= BG_READY_MS * 0.9;
      if (span * cfg.cmPerPx > BG_STILL_CM) {
        why = "still";
        st.xs = [{ t: now, x: /** @type {number} */ (s.hipX) }];
      } else {
        readyLeft = Math.max(0, BG_READY_MS - (now - first));
        if (full) {
          const xs = st.xs.map(p => p.x).sort((a, b) => a - b);
          st = { ...st, phase: "jump", since: now, baseX: xs[xs.length >> 1], xs: [], lastX: null, lastT: null };
          readyLeft = null;
        }
      }
      if (cfg.lineX !== null && s.toeX !== null && Math.abs(s.toeX - cfg.lineX) * cfg.cmPerPx > BG_LINE_HINT_CM && !why)
        hint = "line";
      if (st.phase === "ready" && st.late && !why) why = "late"; // the message stays until the new stand is done
      if (st.phase === "jump") st.late = false;
    }
  } else if (st.phase === "jump") {
    readyLeft = Math.max(0, BG_JUMP_MS - (now - st.since));
    if (now - st.since > BG_JUMP_MS) {
      go("ready");
      st.late = true;
      why = "late";
      readyLeft = null;
    } else if (!lost) {
      const travel = Math.abs(/** @type {number} */ (s.hipX) - /** @type {number} */ (st.baseX)) * cfg.cmPerPx;
      if (travel >= BG_TAKEOFF_CM) st = { ...st, phase: "air", since: now, lastX: s.hipX, lastT: now };
      if (s.sideOn === false) hint = "side";
    } else if (lostLong) {
      go("side");
      why = "body";
    }
  } else if (st.phase === "air") {
    if (!lost) {
      const travel = Math.abs(/** @type {number} */ (s.hipX) - /** @type {number} */ (st.baseX)) * cfg.cmPerPx;
      const speed =
        st.lastT !== null && now > st.lastT
          ? (Math.abs(/** @type {number} */ (s.hipX) - /** @type {number} */ (st.lastX)) * cfg.cmPerPx) /
            ((now - st.lastT) / 1000)
          : 999;
      st.lastX = s.hipX;
      st.lastT = now;
      const long = now - st.since > BG_AIR_MOST_MS;
      if (long && travel < BG_TAKEOFF_CM) {
        go("ready");
        why = "still";
      } else if ((travel >= BG_LAND_MIN_CM || long) && speed < BG_LAND_SPEED) {
        st.settleSince = st.settleSince ?? now;
        if (now - st.settleSince >= BG_SETTLE_MS) st = { ...st, phase: "landed", since: now, landedAt: now };
      } else st.settleSince = null;
    }
  } else if (st.phase === "landed") {
    if (st.landedAt !== null && now - st.landedAt >= BG_AFTER_LANDING_MS) st = { ...st, phase: "done" };
  }
  return { state: st, phase: st.phase, readyLeftMs: readyLeft, why, hint };
}

/** @type {Record<string, [string, string][]>} */
const PHASE = {
  side: [
    ["Stand side-on to the camera", "Show the whole body, head to feet, with your side to the camera"],
    ["कैमरे की ओर बगल से खड़े हों", "पूरा शरीर, सिर से पैर तक, बगल से कैमरे को दिखाएँ"],
  ],
  ready: [
    ["Stand tall and still", "Feet side by side, knees straight. Line 1 is drawn at your toes"],
    ["सीधे और स्थिर खड़े रहें", "दोनों पैर बराबर, घुटने सीधे। रेखा 1 आपके पंजों पर बनती है"],
  ],
  jump: [
    ["Jump now", "Both feet together, swing the arms, jump forward"],
    ["अब कूदें", "दोनों पैर साथ, बाँहें झुलाएँ, आगे कूदें"],
  ],
  air: [
    ["Land on both feet", "Do not fall backward"],
    ["दोनों पैरों पर उतरें", "पीछे न गिरें"],
  ],
  landed: [
    ["Stay where you landed", "No step, hold still"],
    ["जहाँ उतरे वहीं रहें", "कदम न बढ़ाएँ, स्थिर रहें"],
  ],
  done: [
    ["Done", "Reading the jump"],
    ["हो गया", "कूद पढ़ी जा रही है"],
  ],
};

/** @type {Record<string, [string, string]>} */
const WHY = {
  late: ["Too late: stand still again, then jump when told", "देर हो गई: फिर स्थिर खड़े हों, फिर कहने पर कूदें"],
  body: ["I cannot see the whole body: step back or move into the picture", "पूरा शरीर नहीं दिख रहा: पीछे हटें या फ़्रेम में आएँ"],
  side: ["Turn so the camera sees your side, not your chest", "ऐसे मुड़ें कि कैमरा आपकी बगल देखे, सीने को नहीं"],
  still: ["Hold still: the timer starts again", "स्थिर रहें: टाइमर फिर शुरू होगा"],
  line: ["Stand with your toes at the take-off line", "पंजे टेक-ऑफ़ रेखा पर रखें"],
};

const STEP = { side: 1, ready: 2, jump: 3, air: 4, landed: 4, done: 5 };

/** The phases in order, for the dots on the screen. */
export const BROAD_PHASES = Object.freeze(["side", "ready", "jump", "air", "landed"]);

/**
 * @param {Phase} phase @param {string|null} why @param {number|null} readyLeftMs @param {"en"|"hi"} lang @param
 *   {string|null} [hint]
 * @returns {{title: string, sub: string, timer: string|null, tone: "go"|"wait"|"fix", step: string, hint:
 *   string}}
 */
export function broadOverlayText(phase, why, readyLeftMs, lang, hint = null) {
  const i = lang === "hi" ? 1 : 0;
  const p = PHASE[phase] || PHASE.side;
  const w = why ? WHY[why] : null;
  const h = hint ? WHY[hint] : null;
  const n = /** @type {any} */ (STEP)[phase];
  return {
    title: p[i][0],
    sub: w ? w[i] : p[i][1],
    timer:
      phase === "ready" && readyLeftMs !== null
        ? (Math.ceil(readyLeftMs / 100) / 10).toFixed(1)
        : phase === "jump" && readyLeftMs !== null
          ? String(Math.ceil(readyLeftMs / 1000))
          : null,
    tone: phase === "jump" ? "go" : w ? "fix" : "wait",
    step: n ? (lang === "hi" ? `चरण ${n} / 5` : `Step ${n} of 5`) : "",
    hint: h ? h[i] : "",
  };
}
