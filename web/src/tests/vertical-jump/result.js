// Standing vertical jump, one recording: the number and its band from the frames that passed the checks
// (src/tests/vertical-jump/frame.js). Moved from the vertical jump part of computeAttemptResultCore in
// web/index.html with nothing changed: same thresholds, reasons and audit. This is the live scoring;
// the clip that is read again after the recording (src/tests/vertical-jump/read.js) replaces it when that works. Score
// = jump reach - standing reach (handbook Test 4, ruling C21), read at the raised fingertip. The coupled-body
// detector below finds the jump itself and rejects fakes: Requires BOTH ankles, hips, and shoulders to rise
// simultaneously above their local upright standing baselines and return to the same floor level. Standing still,
// toe-landmark flicker, walking back, or squatting = REJECTED.
import { VJ_CROSS_MAX_CM, VJ_CROSS_MIN_CM, crossCheckAgrees } from "../../scoring/bands.js";
import { reason } from "../../scoring/reasons.js";
import { ceilTo, median, medianFilter, pct } from "../../shared/numeric.js";
import {
  VJ_HEEL_RAISE_MAX_CM,
  VJ_PHONE_POST_MS,
  VJ_PHONE_PRE_MS,
  VJ_SIZE_AMBER_PCT,
  armVerifiedAtStandingReach,
  bodySizeChange,
  dipSeen,
  findStandingReach,
  heelsDownAtStandingReach,
  phoneTiltShift,
  sideOnShare,
} from "./measure.js";

/**
 * @param {Array<Record<string, any>>} ok the frames that passed the checks, in order
 * @param {{calib: {cmPerPx: number}|null|undefined, refHeightCm: number, refHeightReason: {code: string,
 *   params?: Record<string, any>}, heelsDownChecked: boolean}} ctx calib: the scale in force (null: the scale
 *   comes from the athlete's height, and the result is amber with refHeightReason) heelsDownChecked: the active
 *   rules judge the heels at the standing reach (src/protocol/jumpRules.js)
 * @returns {{reject: string, params?: Record<string, any>} | Record<string, any>} {reject: code} when nothing
 *   can be counted (the page turns it into a rejection)
 */
export function jumpAttemptResult(ok, { calib, refHeightCm, refHeightReason, heelsDownChecked }) {
  const footSm = medianFilter(
    ok.map(f => f.footY),
    3,
  );
  const hipSm = medianFilter(
    ok.map(f => f.hipY),
    3,
  );
  const hipXSm = medianFilter(
    ok.map(f => f.hipX ?? 0),
    3,
  );
  const shSm = medianFilter(
    ok.map(f => f.shY),
    3,
  );
  const shFoot = median(ok.map(f => f.shToFootPx));

  const shToFootCm = refHeightCm * 0.78;
  const cmPerPx = calib?.cmPerPx || shToFootCm / shFoot;

  // Local running floor level (+/- 20 frames) so walking back/forward from camera is tracked smoothly
  const n = ok.length;
  const localFloor = footSm.map((_, i) => {
    const w = footSm.slice(Math.max(0, i - 20), Math.min(n, i + 21));
    return pct(w, 0.75);
  });

  // Minimum simultaneous ankle lift to enter airborne state: at least 3.2 cm above local floor
  const liftThrPx = Math.max(3.2 / cmPerPx, 0.026 * shFoot);

  // Handbook Test 4: score = jump reach - standing reach (ruling C21).
  // Standing reach = the fingertip of the raised dominant arm, held still with the heels down before the jump.
  const tipRaw = ok.map(f => (f.tipY == null ? NaN : f.tipY));
  const armUpA = ok.map(f => !!f.armUp);
  let missingStanding = false;
  let missingTip = false;
  let lowReach = false;
  // anyAnkle: the ankle-on-the-floor filter is dropped (the second try, for an athlete standing on the toes: see
  // the call below)
  /** @param {number} takeIdx @param {number} floorY */
  function standingReachBefore(takeIdx, floorY, anyAnkle = false) {
    const okFrame = (/** @type {number} */ k) =>
      armUpA[k] && isFinite(tipRaw[k]) && (anyAnkle || Math.abs(footSm[k] - floorY) <= liftThrPx * 1.1);
    // Sustained evidence, not every frame (owner rule 2a): a share of the frames, dropouts bridged, a percentile
    // range (src/tests/vertical-jump/measure.js findStandingReach)
    return findStandingReach({
      t: ok.map(f => f.t),
      pass: ok.map((_, k) => okFrame(k)),
      armUp: armUpA,
      tip: tipRaw,
      cmPerPx,
      takeIdx,
    });
  }

  // Checks that tell a real jump from the same picture made by something else (all measured, not assumed):
  // - phoneMovedAround: the median tilt after landing differs from the one before take-off by more than 4 degrees,
  // so the whole picture shifted (e.g. adjusting the
  // camera), which moves feet, hips, shoulders and fingertip up together exactly like a jump
  // - dip: a real jump usually starts with a knee bend (the hips drop before take-off). The handbook does not ask
  // for it, so a missing dip is amber (VJ_NO_DIP_SEEN), never a rejection
  // - scale: walking toward or away from the camera changes the body's size in the picture; a jump does not The
  // ankles were up at the standing reach: a heel reading of "down" contradicts that, so it is not trusted (amber,
  // not seen); "raised" stands.
  const raisedOrUnverified = (/** @type {any} */ h) => (h.status === "down" ? { ...h, status: "unverified" } : h);
  /** @param {number} i0 @param {number} i1 */
  function phoneMovedAround(i0, i1) {
    // The median tilt before take-off against after landing (the jump itself jolts the phone for a few frames:
    // rule 2a, phoneTiltShift)
    let a = i0;
    while (a > 0 && ok[i0].t - ok[a - 1].t <= VJ_PHONE_PRE_MS) a--;
    let b = i1;
    while (b < n - 1 && ok[b + 1].t - ok[i1].t <= VJ_PHONE_POST_MS) b++;
    return phoneTiltShift(
      ok.slice(a, i0).map(f => f.ori),
      ok.slice(i1 + 1, b + 1).map(f => f.ori),
    ).moved; // no tilt data: cannot tell, do not block
  }
  let cameraMoved = false;
  let scaleChanged = false;

  // Find contiguous airborne intervals [sIdx .. eIdx] bounded by ground contact before AND after
  const candidates = [];
  let horizontalRunupFoul = false;
  let sIdx = -1;
  for (let i = 0; i < n; i++) {
    const isAir = footSm[i] < localFloor[i] - liftThrPx;
    if (isAir && sIdx < 0) {
      sIdx = i;
    } else if ((!isAir || i === n - 1) && sIdx >= 0) {
      const eIdx = isAir ? i : i - 1;
      const airFrames = eIdx - sIdx + 1;
      // Must be airborne for at least 2 consecutive frames and bounded by ground frames before & after
      if (airFrames >= 2 && sIdx >= 3 && eIdx <= n - 4) {
        const preFloor = median(footSm.slice(Math.max(0, sIdx - 8), sIdx));
        const postFloor = median(footSm.slice(eIdx + 1, Math.min(n, eIdx + 9)));
        const floorDiffCm = Math.abs(preFloor - postFloor) * cmPerPx;
        // One floor level for both the airborne threshold and the clearance (they used to differ by up to the 6 cm
        // tolerance)
        const meanFloorY = 0.5 * (preFloor + postFloor);
        const floorY = meanFloorY;

        // Grounded frames before takeoff and after landing:
        // Taking the 20th percentile of Y (highest upright position while grounded) automatically ignores
        // any pre-jump crouch or post-landing squat (which have larger Y) AND prevents step-back drift!
        const preGroundHips = [];
        const preGroundShs = [];
        const preGroundHipXs = [];
        for (let k = Math.max(0, sIdx - 25); k < sIdx; k++) {
          if (Math.abs(footSm[k] - preFloor) <= liftThrPx * 1.1) {
            preGroundHips.push(hipSm[k]);
            preGroundShs.push(shSm[k]);
            preGroundHipXs.push(hipXSm[k]);
          }
        }
        const postGroundHips = [];
        const postGroundShs = [];
        const postGroundHipXs = [];
        for (let k = eIdx + 1; k <= Math.min(n - 1, eIdx + 25); k++) {
          if (Math.abs(footSm[k] - postFloor) <= liftThrPx * 1.1) {
            postGroundHips.push(hipSm[k]);
            postGroundShs.push(shSm[k]);
            postGroundHipXs.push(hipXSm[k]);
          }
        }

        if (floorDiffCm <= 6.0 && preGroundHips.length >= 2 && postGroundHips.length >= 2) {
          const standingHipY = Math.min(pct(preGroundHips, 0.25), pct(postGroundHips, 0.25));
          const standingShY = Math.min(pct(preGroundShs, 0.25), pct(postGroundShs, 0.25));
          const horizDriftCm = Math.abs(median(postGroundHipXs) - median(preGroundHipXs)) * cmPerPx;

          // Sub-frame linear interpolation for takeoff and landing timestamps
          const thrY = meanFloorY - liftThrPx;
          const y0 = footSm[sIdx - 1];
          const y1 = footSm[sIdx];
          const fracTake = y0 > y1 ? Math.max(0, Math.min(1, (y0 - thrY) / (y0 - y1))) : 0.5;
          const tTake = ok[sIdx - 1].t + fracTake * (ok[sIdx].t - ok[sIdx - 1].t);

          const y2 = footSm[eIdx];
          const y3 = footSm[eIdx + 1];
          const fracLand = y3 > y2 ? Math.max(0, Math.min(1, (thrY - y2) / (y3 - y2))) : 0.5;
          const tLand = ok[eIdx].t + fracLand * (ok[eIdx + 1].t - ok[eIdx].t);

          const dtAboveThrSec = (tLand - tTake) / 1000.0;
          const liftThrCm = liftThrPx * cmPerPx;
          const rawFlightCm = liftThrCm + 0.125 * 9.81 * dtAboveThrSec * dtAboveThrSec * 100.0;
          const flightSec = Math.sqrt(Math.max(0, (8.0 * (rawFlightCm / 100.0)) / 9.81));

          if (dtAboveThrSec >= 0.06 && flightSec <= 0.75) {
            const rawFootWin = ok.slice(sIdx, eIdx + 1).map(f => f.footY);
            const rawHipWin = ok.slice(sIdx, eIdx + 1).map(f => f.hipY);
            const rawShWin = ok.slice(sIdx, eIdx + 1).map(f => f.shY);

            const apexFootY = Math.min(
              ...footSm.slice(sIdx, eIdx + 1),
              median(
                rawFootWin
                  .slice()
                  .sort((a, b) => a - b)
                  .slice(0, 2),
              ),
            );
            const apexHipY = Math.min(
              ...hipSm.slice(sIdx, eIdx + 1),
              median(
                rawHipWin
                  .slice()
                  .sort((a, b) => a - b)
                  .slice(0, 2),
              ),
            );
            const apexShY = Math.min(
              ...shSm.slice(sIdx, eIdx + 1),
              median(
                rawShWin
                  .slice()
                  .sort((a, b) => a - b)
                  .slice(0, 2),
              ),
            );

            const footClearanceCm = (floorY - apexFootY) * cmPerPx;
            const hipRiseCm = (standingHipY - apexHipY) * cmPerPx;
            const shRiseCm = (standingShY - apexShY) * cmPerPx;

            // Rigid-Body Coupling Check:
            // In a real jump, both ankles, hips, and shoulders ALL rise together by at least 3.5 cm
            // above BOTH pre-jump and post-jump upright standing levels.
            const coMRiseCm = 0.55 * hipRiseCm + 0.45 * shRiseCm;
            const minBodyPartRiseCm = Math.min(footClearanceCm, hipRiseCm, shRiseCm);

            // Countermovement: lowest hip position in the 1.2 s before take-off, relative to standing (image y
            // grows downward)
            let dipK = sIdx;
            while (dipK > 0 && ok[sIdx].t - ok[dipK - 1].t <= 1200) dipK--;
            const dipCm = (Math.max(...hipSm.slice(Math.min(dipK, sIdx - 3), sIdx)) - standingHipY) * cmPerPx;
            // Body size in the picture before take-off vs after landing (walking toward/away from the camera
            // changes it) (rule 2a: the upright size of each window, a percentile, so a crouch or one bad frame is
            // not a change of size; bodySizeChange)
            const sizeChange = bodySizeChange(
              ok.slice(Math.max(0, sIdx - 25), sIdx).map(f => f.shToFootPx),
              ok.slice(eIdx + 1, Math.min(n, eIdx + 26)).map(f => f.shToFootPx),
            );

            if (
              minBodyPartRiseCm >= 3.5 &&
              coMRiseCm >= 3.8 &&
              footClearanceCm >= 3.8 &&
              phoneMovedAround(sIdx, eIdx)
            ) {
              cameraMoved = true;
            } else if (
              minBodyPartRiseCm >= 3.5 &&
              coMRiseCm >= 3.8 &&
              footClearanceCm >= 3.8 &&
              sizeChange.status === "reject"
            ) {
              scaleChanged = true;
            } else if (minBodyPartRiseCm >= 3.5 && coMRiseCm >= 3.8 && footClearanceCm >= 3.8) {
              // SAI Handbook Test IV: Standing Vertical Jump must be vertical on the spot, without shuffling or
              // approach steps (drift over 30 cm is a foul)
              if (horizDriftCm > 30.0) {
                // from the spot: no shuffling and no approach steps
                horizontalRunupFoul = true;
              } else {
                const kinematicCm = Math.min(footClearanceCm * 1.08, coMRiseCm);
                // First the standing reach with the ankles on the floor. If there is none, a second try without
                // that filter: an athlete standing on the toes has the ankles up, and the heel check must see that
                // (amber VJ_HEELS_RAISED), not turn it into "no standing reach" (a foul). KHOJ Test 4: "without
                // raising heels". Order of preference: a strict hold, a hold without the ankle filter, the unsure
                // result of either (arm up for most of the time but no strict hold: amber).
                const srStrict = standingReachBefore(sIdx, preFloor);
                const srToes = srStrict.status === "found" ? srStrict : standingReachBefore(sIdx, preFloor, true);
                const sr =
                  srStrict.status === "found"
                    ? srStrict
                    : srToes.status === "found"
                      ? srToes
                      : srStrict.status === "unsure"
                        ? srStrict
                        : srToes;
                const ankleUpAtReach = sr === srToes && sr !== srStrict;
                const stand = sr.reach;
                const standUnsure = sr.status === "unsure";
                const apexTips = [];
                for (let k = Math.max(0, sIdx - 2); k <= Math.min(n - 1, eIdx + 2); k++)
                  if (isFinite(tipRaw[k])) apexTips.push(tipRaw[k]);
                if (!stand) {
                  missingStanding = true;
                } else if (apexTips.length < 3) {
                  missingTip = true;
                } else {
                  apexTips.sort((a, b) => a - b);
                  const apexTipY = median(apexTips.slice(0, 2));
                  const jumpCm = (stand.y - apexTipY) * cmPerPx; // jump reach - standing reach
                  if (jumpCm < 3.5 || jumpCm > 130) {
                    lowReach = true;
                  } else {
                    // KHOJ Test 4, on the frames of the standing reach: heels down, and the arm seen to be
                    // stretched. Neither can reject the attempt; what cannot be checked or is not as the handbook
                    // says caps the result at amber with a reason.
                    const reachFrames = ok.slice(stand.from, stand.to + 1);
                    candidates.push({
                      // between VJ_SIZE_AMBER_PCT and VJ_SIZE_REJECT_PCT: amber VJ_SIZE_CHANGED_UNSURE
                      sizePct: sizeChange.status === "unsure" ? sizeChange.pct : null,
                      // the arm was up for most of the time before take-off but no strict hold was found: amber
                      // VJ_STANDING_REACH_UNSURE
                      standUnsure,
                      // KHOJ Test 4 does not ask for a knee dip: scored, amber with VJ_NO_DIP_SEEN (rule 2a, owner
                      // 11 Dec)
                      noDip: !dipSeen(dipCm),
                      heels: ankleUpAtReach
                        ? raisedOrUnverified(heelsDownAtStandingReach(reachFrames, cmPerPx))
                        : heelsDownAtStandingReach(reachFrames, cmPerPx),
                      arm: armVerifiedAtStandingReach(reachFrames),
                      // how much of the two "on the spot" limits was used, for the confidence meter
                      movedUsed: Math.max(horizDriftCm / 30, Math.abs(sizeChange.pct ?? 0) / VJ_SIZE_AMBER_PCT),
                      jumpCm,
                      kinematicCm,
                      footClearanceCm,
                      hipRiseCm,
                      shRiseCm,
                      flightSec,
                      flightCm: rawFlightCm,
                      // Cross-check only: the body lift measured at the ankles should be of the same order as the
                      // fingertip rise
                      crossDiffCm: jumpCm - footClearanceCm,
                    });
                  }
                }
              }
            }
          }
        }
      }
      sIdx = -1;
    }
  }

  if (!candidates.length) {
    // Not the athlete's fault, so VJ_PHONE_MOVED is technical and uses no attempt, like VJ_MOVED_TOWARD_CAMERA and
    // VJ_NO_STANDING_REACH; VJ_RUNUP is a rule foul and does (src/protocol/rejections.js)
    if (cameraMoved) return { reject: "VJ_PHONE_MOVED" };
    if (scaleChanged) return { reject: "VJ_MOVED_TOWARD_CAMERA" };
    if (horizontalRunupFoul) return { reject: "VJ_RUNUP" };
    if (missingStanding) return { reject: "VJ_NO_STANDING_REACH" };
    if (missingTip) return { reject: "VJ_TIP_NOT_VISIBLE" };
    if (lowReach) return { reject: "VJ_REACH_NOT_ABOVE" };
    return { reject: "VJ_NO_JUMP" };
  }

  // KHOJ Test 4, "without raising heels": a candidate whose standing reach was taken with the heels clearly raised
  // (over VJ_HEEL_RAISE_MAX_CM) is not counted. The attempt is then a technical rejection VJ_HEELS_RAISED (no
  // attempt used, owner decision 9 Dec). Heels not seen stays amber (VJ_HEELS_NOT_SEEN).
  const heelsChecked = heelsDownChecked;
  const eligible = heelsChecked ? candidates.filter(c => c.heels.status !== "raised") : candidates;
  if (!eligible.length) {
    const worst = candidates.reduce((a, b) => (b.heels.raiseCm > a.heels.raiseCm ? b : a), candidates[0]);
    return {
      reject: "VJ_HEELS_RAISED",
      params: { cm: Number(worst.heels.raiseCm.toFixed(1)), maxCm: VJ_HEEL_RAISE_MAX_CM },
    };
  }
  const best = eligible.reduce((a, b) => (b.jumpCm > a.jumpCm ? b : a), eligible[0]);
  // Engineering guard (not a handbook rule): if the fingertip rise and the ankle lift disagree a lot, a landmark
  // is likely off.
  const crossOk = crossCheckAgrees(best.crossDiffCm);
  const side = sideOnShare(ok); // green needs the athlete side-on to the wall for most of the recording
  // Why it is amber: the three conditions of the band. Without a tape reference the scale comes from the athlete's
  // height (KI-006).
  const whyAmber = [];
  if (!calib) whyAmber.push(refHeightReason);
  if (!crossOk) whyAmber.push(reason("CROSS_CHECK_DISAGREE"));
  if (!side.ok) whyAmber.push(reason("NOT_SIDE_ON", { share: side.share }));
  if (heelsDownChecked) {
    if (best.heels.status === "unverified") whyAmber.push(reason("VJ_HEELS_NOT_SEEN"));
  }
  if (!best.arm.verified) whyAmber.push(reason("VJ_ARM_NOT_VERIFIED"));
  if (best.noDip) whyAmber.push(reason("VJ_NO_DIP_SEEN"));
  if (best.standUnsure) whyAmber.push(reason("VJ_STANDING_REACH_UNSURE"));
  if (best.sizePct !== null) whyAmber.push(reason("VJ_SIZE_CHANGED_UNSURE", { pct: ceilTo(best.sizePct, 1) }));
  return {
    valid: true,
    value: Number(best.jumpCm.toFixed(1)),
    unit: "cm",
    confidence: calib && crossOk && side.ok && whyAmber.length === 0 ? "GREEN" : "AMBER",
    reasons: whyAmber,
    proof: [
      {
        row: "second",
        used: best.crossDiffCm > 0 ? best.crossDiffCm / VJ_CROSS_MAX_CM : best.crossDiffCm / VJ_CROSS_MIN_CM,
      },
      { row: "rules", used: best.movedUsed },
    ],
    method: reason("METHOD_VJUMP", {
      jumpCm: Number(best.jumpCm.toFixed(1)),
      ankleCm: best.footClearanceCm,
      flightMs: best.flightSec * 1000,
    }),
    audit: candidates.map((c, idx) => ({
      code: "AUDIT_JUMP",
      params: {
        n: idx + 1,
        jumpCm: c.jumpCm,
        ankleCm: c.footClearanceCm,
        hipCm: c.hipRiseCm,
        shCm: c.shRiseCm,
        flightMs: c.flightSec * 1000,
      },
      valid: true,
    })),
  };
}
