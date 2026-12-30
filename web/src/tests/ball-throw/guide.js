// The guided steps of the backward ball throw: side-on -> stand still with the back to the throw -> throw -> the
// ball flies -> done. Pure: one sample per analysed frame in, the step and its words out. Nothing here scores a
// throw; the ball is read from the recording afterwards (src/tests/ball-throw/read.js). This only says what to do
// next, and about when the ball was let go. Values are provisional, docs/development/TUNABLES.md.
import { SIDE_ON_MAX_SHOULDER_RATIO } from "../shared/sideOn.js";

/**
 * Side-on for this long; still for this long, the hips and feet moving less than STILL_CM; then so long to
 * throw (ms). Own design.
 */
export const TG_STABLE_MS = 400;
export const TG_READY_MS = 2000;
export const TG_STILL_CM = 8;
export const TG_THROW_MS = 15000;

/**
 * The swing: the hands under the hips, and within SWING_MS over the head: let go. The ball is given FLY_MS to
 * land (a throw of 60 degrees and 11 m takes 2.2 s). Own design.
 */
export const TG_SWING_MS = 2500;
export const TG_FLY_MS = 3500;
export const TG_LOST_MS = 800;

/**
 * The hands of a small, fast athlete are not always read. The hands this far (share of the height) from where
 * they were, or the athlete lost, is a swing as well; so long after the last of it without a release seen, the
 * guide goes on, and the ball is looked for in all of that time. Own design.
 */
export const TG_MOVED = 0.2;
export const TG_SWUNG_MS = 4000;

/**
 * @typedef {{present: boolean, sideOn: boolean|null, x: number, hand: number, tall: number, faces: number}}
 *   Sample x: hips, px; hand: the higher wrist, 0 at the soles, 1 at the nose; tall: nose to soles, px; faces: 1
 *   toes point right, -1 left
 */
/** @param {any[]|null} lm @param {number} W @param {number} H @returns {Sample} */
export function throwSample(lm, W, H) {
  if (!lm || lm.length < 33) return { present: false, sideOn: null, x: 0, hand: 0, tall: 0, faces: 0 };
  const P = (/** @type {number} */ i) => ({ x: lm[i].x * W, y: lm[i].y * H });
  const low = Math.max(P(29).y, P(30).y, P(31).y, P(32).y);
  const tall = low - P(0).y;
  const body = Math.hypot((P(11).x + P(12).x - P(23).x - P(24).x) / 2, (P(11).y + P(12).y - P(23).y - P(24).y) / 2);
  const ratio = body > 1 ? Math.hypot(P(11).x - P(12).x, P(11).y - P(12).y) / body : null;
  return {
    present: tall > 0,
    sideOn: ratio === null ? null : ratio <= SIDE_ON_MAX_SHOULDER_RATIO,
    x: (P(23).x + P(24).x) / 2,
    hand: tall > 0 ? (low - Math.min(P(15).y, P(16).y)) / tall : 0,
    tall,
    faces: Math.sign(P(31).x + P(32).x - P(29).x - P(30).x),
  };
}

/** @typedef {"side"|"ready"|"throw"|"fly"|"done"} Phase */
/**
 * @typedef {{phase: Phase, since: number, ok: number|null, lost: number|null, xs: Array<{t: number, x:
 *   number}>, lowAt: number|null, letGo: number|null, late: boolean, rest: number|null, swing: {from: number, to:
 *   number}|null}} ThrowState
 */
/** @returns {ThrowState} */
export const newThrowGuide = () => ({
  phase: "side",
  since: 0,
  ok: null,
  lost: null,
  xs: [],
  lowAt: null,
  letGo: null,
  late: false,
  rest: null,
  swing: null,
});

/**
 * @param {ThrowState} g
 * @param {Sample} s
 * @param {number} now ms
 * @param {number} heightCm
 * @returns {{state: ThrowState, phase: Phase, why: string|null, leftMs: number|null}}
 */
export function stepThrow(g, s, now, heightCm) {
  let st = { ...g };
  let why = /** @type {string|null} */ (null);
  let left = /** @type {number|null} */ (null);
  if (!st.since) st.since = now;
  const go = (/** @type {Phase} */ p) => {
    st = { ...st, phase: p, since: now, ok: null, lost: null, xs: [], lowAt: null };
  };
  st.lost = s.present ? null : (st.lost ?? now);
  const gone = st.lost !== null && now - st.lost >= TG_LOST_MS;
  if (st.phase === "side") {
    if (!s.present) {
      why = "body";
      st.ok = null;
    } else if (s.sideOn === false) {
      why = "side";
      st.ok = null;
    } else {
      st.ok = st.ok ?? now;
      if (now - st.ok >= TG_STABLE_MS) go("ready");
    }
  } else if (st.phase === "ready") {
    if (gone) {
      go("side");
      why = "body";
    } else if (s.present) {
      st.xs = [...st.xs, { t: now, x: s.x }].filter(p => now - p.t <= TG_READY_MS);
      const v = st.xs.map(p => p.x);
      const cm = ((Math.max(...v) - Math.min(...v)) * heightCm) / (s.tall * 1.07);
      const held = now - st.xs[0].t;
      if (cm > TG_STILL_CM) {
        why = "still";
        st.xs = [{ t: now, x: s.x }];
        left = TG_READY_MS;
      } else if (s.hand > 0.98) {
        why = "arms";
        st.xs = [];
        left = TG_READY_MS;
      } else {
        left = Math.max(0, TG_READY_MS - held);
        if (held >= TG_READY_MS * 0.95) {
          go("throw");
          st.late = false;
          st.rest = s.hand;
          st.swing = null;
          left = TG_THROW_MS;
        } else if (st.late) why = "late";
      }
    }
  } else if (st.phase === "throw") {
    // somebody who bends down and swings is often lost for a moment: that sends nobody back here
    left = Math.max(0, TG_THROW_MS - (now - st.since));
    if (s.present) {
      if (s.hand < 0.5) st.lowAt = now;
      if (s.hand >= 1.02 && st.lowAt !== null && now - st.lowAt <= TG_SWING_MS) {
        const t = now;
        go("fly");
        st.letGo = t;
      }
    }
    if (!s.present || Math.abs(s.hand - (st.rest ?? s.hand)) > TG_MOVED)
      st.swing = { from: st.swing ? st.swing.from : now, to: now };
    if (st.phase === "throw" && st.swing && now - st.swing.to >= TG_SWUNG_MS) go("done");
    else if (st.phase === "throw" && !st.swing && now - st.since > TG_THROW_MS) {
      go("ready");
      st.late = true;
      why = "late";
    }
  } else if (st.phase === "fly" && now - st.since >= TG_FLY_MS) go("done");
  return { state: st, phase: st.phase, why, leftMs: left };
}

/** @type {Record<Phase, [[string, string], [string, string]]>} */
const PHASE = {
  side: [
    ["Stand side-on to the camera", "Show the whole body, head to feet, ball in the hands"],
    ["कैमरे की ओर बगल से खड़े हों", "पूरा शरीर, सिर से पैर तक दिखे, गेंद हाथों में"],
  ],
  ready: [
    ["Stand tall and still", "Back to the throw, heels side by side. Line 1 is at your heels"],
    ["सीधे और स्थिर खड़े रहें", "पीठ थ्रो की ओर, एड़ियाँ बराबर। रेखा 1 आपकी एड़ियों पर है"],
  ],
  throw: [
    ["Throw now", "Swing the ball down between the legs, then back over the head"],
    ["अब फेंकें", "गेंद टाँगों के बीच नीचे झुलाएँ, फिर सिर के ऊपर से पीछे"],
  ],
  fly: [
    ["Leave the ball", "Nobody touches it. The app finds where it lands"],
    ["गेंद को न छुएँ", "कोई उसे न छुए। ऐप देख रहा है कि वह कहाँ गिरती है"],
  ],
  done: [
    ["Done", "Reading the throw"],
    ["हो गया", "थ्रो पढ़ा जा रहा है"],
  ],
};

/** @type {Record<string, [string, string]>} */
const WHY = {
  late: ["Too late: stand still again, then throw when told", "देर हो गई: फिर स्थिर खड़े हों, फिर कहने पर फेंकें"],
  body: ["I cannot see the whole body: move into the picture", "पूरा शरीर नहीं दिख रहा: तस्वीर में आएँ"],
  side: ["Turn so the camera sees your side, not your chest", "ऐसे मुड़ें कि कैमरा आपकी बगल देखे, छाती नहीं"],
  still: ["Hold still: the timer starts again", "स्थिर रहें: गिनती फिर शुरू"],
  arms: ["Hold the ball low until the high beep", "ऊँची बीप तक गेंद नीचे रखें"],
};

/** The steps in order, for the dots on the screen. */
export const THROW_PHASES = Object.freeze(/** @type {Phase[]} */ (["side", "ready", "throw", "fly"]));

/**
 * @param {Phase} phase
 * @param {string|null} why
 * @param {number|null} leftMs
 * @param {string} lang
 * @returns {{title: string, sub: string, timer: string, tone: "go"|"wait"|"fix", step: string}}
 */
export function throwWords(phase, why, leftMs, lang) {
  const i = lang === "hi" ? 1 : 0;
  const p = PHASE[phase][i];
  const n = phase === "done" ? 5 : THROW_PHASES.indexOf(phase) + 1;
  return {
    title: p[0],
    sub: why ? WHY[why][i] : p[1],
    timer:
      leftMs === null
        ? ""
        : phase === "ready"
          ? (Math.ceil(leftMs / 100) / 10).toFixed(1)
          : phase === "throw"
            ? String(Math.ceil(leftMs / 1000))
            : "",
    tone: phase === "throw" ? "go" : why ? "fix" : "wait",
    step: i ? `चरण ${n} / 5` : `Step ${n} of 5`,
  };
}
