// After a vertical jump attempt: every rule that matters, with the number it was judged on, pass or fail, so a
// rejection is never a mystery. It reads the guide's own per-frame log (src/tests/vertical-jump/guide.js samples),
// not the
// frames the frozen scoring used, so it still works when the live check threw frames away. It does not change or
// replace the result: the scoring's own reason codes are shown next to it.
import { AIR_AGREE_CM } from "./airTime.js";
import { MIN_SIDE_ON_SHARE, VJ_HEEL_RAISE_MAX_CM } from "./measure.js";
import { STANDING_REACH_HOLD_MS, STANDING_REACH_MAX_DRIFT_CM } from "./standingReach.js";
import { jumpTrace } from "./trace.js";

/**
 * @typedef {{t: number, present: boolean, sideOn: boolean|null, armUp: boolean, tipY: number|null, heelRaisePx:
 *   number|null, footY: number|null, bodyPx: number|null}} LogRow
 */
/**
 * @typedef {{id: string, en: string, hi: string, ok: boolean|null, value: string, need: string, hint: string,
 *   hintHi: string}} Rule ok null: not measurable
 */

const r1 = (/** @type {number} */ x) => Math.round(x * 10) / 10;

/**
 * @param {LogRow[]} log one row per analysed frame while recording
 * @param {{cmPerPx: number, scaleTapped: boolean, refHeightCm: number, camShiftMaxPx?: number|null, byHeight?:
 *   boolean, analysis?: {gravity?: {ok: boolean, jumpCm: number|null, handCm?: number}|null, size?: {sure:
 *   boolean, distCm: number, n: number}|null, armFrames?: number, holdMs?: number, driftCm?: number, reachShare?:
 *   number, heelCm?: number, heelBaseCm?: number}|null}} ctx
 * @returns {Rule[]}
 */
export function jumpChecklist(log, ctx) {
  const rows = log.filter(r => r.present);
  const rules = /** @type {Rule[]} */ ([]);
  const add = (/** @type {Rule} */ r) => rules.push(r);

  const sz = ctx.analysis ? ctx.analysis.size : null;
  if (ctx.byHeight) {
    add({
      id: "scale",
      en: "Size from the measured height",
      hi: "नापी हुई ऊँचाई से आकार",
      ok: !!sz && sz.sure,
      value: sz
        ? `${Math.round(ctx.refHeightCm * 10) / 10} cm, ${r1(sz.distCm / 100)} m from the phone, ${sz.n} pictures`
        : "not read",
      need: "standing straight on the spot, arms down",
      hint: "Stand straight and still for a second on the jump spot before raising the arm.",
      hintHi: "हाथ उठाने से पहले कूदने की जगह पर एक सेकंड सीधे और स्थिर खड़े रहें।",
    });
  } else {
    add({
      id: "scale",
      en: "Scale from a measured reference",
      hi: "मापे हुए संदर्भ से स्केल",
      ok: ctx.scaleTapped,
      value: ctx.scaleTapped ? "A4 / tape tapped" : `guessed from height ${Math.round(ctx.refHeightCm)} cm`,
      need: "A4 or tape set on the Scale step",
      hint: "Without it the result can only be amber. Set the scale on the Scale step.",
      hintHi: "इसके बिना नतीजा सिर्फ़ एम्बर हो सकता है। स्केल वाला चरण पूरा करें।",
    });
  }

  add({
    id: "inview",
    en: "Body in view",
    hi: "शरीर फ़्रेम में",
    ok: log.length ? rows.length / log.length >= 0.7 : false,
    value: `${rows.length} of ${log.length} frames`,
    need: "at least 70 % of frames",
    hint: "Stay inside the picture: head to feet, the whole time.",
    hintHi: "पूरा समय सिर से पैर तक फ़्रेम के अंदर रहें।",
  });

  const read = rows.filter(r => r.sideOn !== null);
  const share = read.length ? read.filter(r => r.sideOn === true).length / read.length : null;
  add({
    id: "side",
    en: "Side-on to the phone",
    hi: "फ़ोन के बगल से",
    ok: share === null ? null : share >= MIN_SIDE_ON_SHARE,
    value: share === null ? "not seen" : `${Math.round(share * 100)} % of frames`,
    need: `at least ${Math.round(MIN_SIDE_ON_SHARE * 100)} %`,
    hint: "Stand sideways: one shoulder towards the camera.",
    hintHi: "बगल में खड़े हों: एक कंधा कैमरे की ओर।",
  });

  // The longest stretch with the arm up, side-on, heels down: the standing reach
  /** @type {LogRow[]} */ let best = [];
  let cur = [];
  const heelsOk = (/** @type {LogRow} */ r) =>
    r.heelRaisePx === null || r.heelRaisePx * ctx.cmPerPx <= VJ_HEEL_RAISE_MAX_CM;
  for (const r of log) {
    if (r.present && r.armUp && heelsOk(r)) {
      cur.push(r);
      if (cur.length > best.length) best = cur.slice();
    } else cur = [];
  }
  // When the clip was read again, the three rules below use the numbers it was judged on (the most common
  // fingertip height, the heel raise against the athlete's own stance), so the report never disagrees with the
  // result. Without them (the read did not run) the live log is used.
  const an = ctx.analysis && ctx.analysis.armFrames !== undefined ? ctx.analysis : null;
  const armMs = an && an.holdMs !== undefined ? an.holdMs : best.length > 1 ? best[best.length - 1].t - best[0].t : 0;
  add({
    id: "arm",
    en: "Arm raised and held (standing reach)",
    hi: "हाथ ऊपर और रुका हुआ (स्टैंडिंग रीच)",
    ok: armMs >= STANDING_REACH_HOLD_MS,
    value: `${r1(armMs / 1000)} s`,
    need: `at least ${STANDING_REACH_HOLD_MS / 1000} s, before the jump`,
    hint: "Raise the arm fully, heels down, and hold still for a second before jumping.",
    hintHi: "हाथ पूरा ऊपर, एड़ियाँ ज़मीन पर, कूदने से पहले एक सेकंड रुकें।",
  });

  const tips = best.map(r => /** @type {number} */ (r.tipY));
  const drift =
    an && an.driftCm !== undefined
      ? an.driftCm
      : tips.length
        ? (Math.max(...tips) - Math.min(...tips)) * ctx.cmPerPx
        : null;
  const steadyOk =
    drift === null
      ? null
      : drift <= STANDING_REACH_MAX_DRIFT_CM && (an && an.reachShare !== undefined ? an.reachShare >= 0.5 : true);
  add({
    id: "steady",
    en: "Fingertip steady during the hold",
    hi: "रुकते समय उँगली स्थिर",
    ok: steadyOk,
    value:
      drift === null
        ? "no hold"
        : `${r1(drift)} cm${an && an.reachShare !== undefined ? `, ${Math.round(an.reachShare * 100)} % of the time at one height` : ""}`,
    need: `at most ${STANDING_REACH_MAX_DRIFT_CM} cm${an ? ", at one height at least half the time" : ""}`,
    hint: "Keep the hand still while you count to one.",
    hintHi: "एक गिनने तक हाथ स्थिर रखें।",
  });

  const hr = best.filter(r => r.heelRaisePx !== null).map(r => /** @type {number} */ (r.heelRaisePx) * ctx.cmPerPx);
  const heel =
    an && an.heelCm !== undefined ? an.heelCm : hr.length ? hr.sort((a, b) => a - b)[Math.floor(hr.length / 2)] : null;
  add({
    id: "heels",
    en: "Heels down at the standing reach",
    hi: "स्टैंडिंग रीच पर एड़ियाँ ज़मीन पर",
    ok: heel === null ? null : heel <= VJ_HEEL_RAISE_MAX_CM,
    value:
      heel === null
        ? "heels not seen"
        : `${r1(heel)} cm up${an && an.heelBaseCm !== undefined ? " compared with standing" : ""}`,
    need: `at most ${VJ_HEEL_RAISE_MAX_CM} cm`,
    hint: "Keep both heels flat on the floor while reaching.",
    hintHi: "हाथ ऊपर करते समय दोनों एड़ियाँ ज़मीन पर रखें।",
  });

  const t = jumpTrace(
    rows
      .filter(r => r.footY !== null && r.bodyPx !== null)
      .map(r => ({
        postureOk: true,
        footY: /** @type {number} */ (r.footY),
        shToFootPx: /** @type {number} */ (r.bodyPx),
      })),
    { cmPerPx: ctx.cmPerPx },
    ctx.refHeightCm,
  );
  const lift = t.maxLiftCm ?? 0;
  const need = t.liftNeededCm ?? 3.2;
  const run = t.longestAirRunFrames ?? 0;
  add({
    id: "jump",
    en: "Jump seen (both feet leave the floor)",
    hi: "कूद दिखी (दोनों पैर ज़मीन से उठे)",
    ok: lift >= need && run >= 2,
    value: `${r1(lift)} cm lift, ${run} frames in the air`,
    need: `at least ${r1(need)} cm for 2 frames`,
    hint: "Jump straight up, both feet, as high as you can.",
    hintHi: "दोनों पैरों से सीधे ऊपर, जितना ऊँचा हो सके कूदें।",
  });

  const cam = ctx.camShiftMaxPx ?? null;
  add({
    id: "camera",
    en: "Camera stayed still",
    hi: "कैमरा स्थिर रहा",
    ok: cam === null ? null : cam <= 30,
    value: cam === null ? "not measured" : `${r1(cam)} px shift`,
    need: "at most 30 px (provisional)",
    hint: "Put the phone on a heavy, steady surface away from the jump spot.",
    hintHi: "फ़ोन को भारी, स्थिर सतह पर कूदने की जगह से दूर रखें।",
  });
  const gv = ctx.analysis ? ctx.analysis.gravity : null;
  if (gv) {
    add({
      id: "gravity",
      en: "Checked by the time in the air",
      hi: "हवा में रहने के समय से जाँच",
      ok:
        gv.ok && gv.jumpCm !== null && gv.handCm !== undefined ? Math.abs(gv.jumpCm - gv.handCm) <= AIR_AGREE_CM : null,
      value: gv.ok && gv.jumpCm !== null ? `${gv.jumpCm} cm` : "not read",
      need: `within ${AIR_AGREE_CM} cm of the hand lines`,
      hint: "Stretch the arm fully at line 1 and again at the top.",
      hintHi: "रेखा 1 पर और शिखर पर हाथ पूरा तानें।",
    });
  }
  return rules;
}
