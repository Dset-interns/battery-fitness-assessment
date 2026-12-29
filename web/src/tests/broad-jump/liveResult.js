// @ts-nocheck
// Broad jump: the live reading. It looks for the fouls and measures from the body points; the final number comes from
// the pictures (result.js).
import { jumpRules } from "../../protocol/jumpRules.js";
import { BJ_TRAVEL_MAX_RATIO, BJ_TRAVEL_MIN_RATIO, travelAgrees } from "../../scoring/bands.js";
import { reason as rsn } from "../../scoring/reasons.js";
import { rejected } from "../../scoring/rejected.js";
import { median, round1 } from "../../shared/numeric.js";
import { GP_MAX_PITCH_DEG, GP_MAX_ROLL_DEG, GP_MAX_YAW_DEG } from "../../vision/groundPlane.js";
import { findFouls } from "./liveFouls.js";
import { broadScale, findJump, smoothTracks } from "./liveTracks.js";
import { leftPicture } from "./measure.js";
import { BJ_MIN_FOOT_SEEN_SHARE, assessTakeOffLine, nearToeAtTakeOff, seenShare } from "./takeOffLine.js";

/** The foot further forward ("lead") or further back ("rear") of the two, by one of its points. */
function footEnd(point, front, dir) {
  return f => {
    const a = f[`${point}LX`] ?? f[`${point}X`];
    const b = f[`${point}RX`] ?? f[`${point}X`];
    return dir > 0 === front ? Math.max(a, b) : Math.min(a, b);
  };
}

/** Did the athlete leave the picture while still moving? */
function leftTheFrame(ok, jump, frameW) {
  const leadFoot = ok.map(f => {
    const v = [f.toeLX, f.toeRX, f.toeX, f.ankX].filter(Number.isFinite);
    return jump.dir0 > 0 ? Math.max(...v) : Math.min(...v);
  });
  return leftPicture({
    footX: leadFoot,
    tMs: ok.map(f => f.t),
    landIdx: jump.landIdx,
    dir: jump.dir0,
    frameW: frameW || 0,
    moving: jump.landIdx >= ok.length - 2,
  });
}

/**
 * KHOJ Test 5: "The measurement is taken from take-off line to the nearest point of contact on the landing (back of
 * the heels)." The line is the one the assessor tapped (opts.takeOffLine); the rear-most heel at landing (median of the
 * 12 frames after) is the other end. The lead toe at take-off is used to see whether a toe was over the line, and, with
 * no usable line, as the start with an amber reason. Every check that cannot be done is amber with a reason
 * (measure.js); only a toe clearly over the line is a foul.
 */
function measureJump(ok, jump, cmPerPx, opts) {
  const { dir } = jump;
  const before = ok.slice(jump.preStart, jump.preEnd);
  const after = ok.slice(jump.postStart, jump.postEnd);
  const startToeX = median(before.map(footEnd("toe", true, dir)));
  const landHeelX = median(after.map(footEnd("heel", false, dir)));
  const toeToHeelCm = Math.max(0, (landHeelX - startToeX) * dir * cmPerPx);
  const travelCm = 0.6 * jump.ankTravelCm + 0.4 * jump.hipTravelCm;
  const byLine = jumpRules().broadJumpMeasuredFrom === "take_off_line";
  const nearToe = nearToeAtTakeOff(before); // the camera-side toe: the foul is judged on it alone
  const line = assessTakeOffLine({
    line: byLine ? opts.takeOffLine : null,
    dir,
    startToeX,
    nearToeX: nearToe.x,
    nearToeXs: nearToe.xs,
    nearToeFrames: nearToe.frames,
    landHeelX,
    cmPerPx,
    // seen: the landmark itself was read; a frame from an older build without the flag does not count as seen
    toesSeen: (seenShare(before, "hasToes") ?? 0) >= BJ_MIN_FOOT_SEEN_SHARE,
    heelsSeen: (seenShare(after, "hasHeels") ?? 0) >= BJ_MIN_FOOT_SEEN_SHARE,
  });
  // Body travel is only a sanity check on the toe and heel points (it includes the foot offset), so it is read
  // against the toe-to-heel distance whatever the start of the score is.
  return { line, byLine, toeToHeelCm, travelCm, travelOk: travelAgrees(toeToHeelCm, travelCm) };
}

/** The camera at the start of the recording: tilted too far, not level, or not square to the lane. */
function cameraDoubts(cam) {
  if (!cam) return [];
  const out = [];
  const check = (v, maxDeg, code) => {
    if (Number.isFinite(v) && Math.abs(v) > maxDeg) out.push(rsn(code, { deg: round1(Math.abs(v)), maxDeg }));
  };
  check(cam.pitchUp, GP_MAX_PITCH_DEG, "BJ_CAMERA_TILTED");
  check(cam.roll, GP_MAX_ROLL_DEG, "BJ_CAMERA_ROLLED");
  check(cam.yaw, GP_MAX_YAW_DEG, "BJ_CAMERA_NOT_SQUARE");
  return out;
}

/** Everything that keeps the result from being green. */
function whyAmber({ scale, size, unsure, calib, opts, refReason }) {
  const { pick, cam, body } = scale;
  const out = [];
  if (opts.scaleMode === "height" ? pick.source === "leg" : !calib) out.push(refReason);
  for (const c of pick.codes) out.push(rsn(c));
  // The ground line from the feet and the sheet's bottom edge, compared before the recording
  if (opts.ground && opts.ground.agree === false)
    out.push(rsn("BJ_GROUND_DISAGREE", { pct: round1(opts.ground.off * 100) }));
  out.push(...cameraDoubts(cam));
  // Two independent scales: a sheet that is not A4, not in the lane, or a moved phone shows as a disagreement
  if (body.agree === false) out.push(rsn("BJ_SCALE_BODY_DISAGREE", { pct: Math.round(body.off * 100) }));
  if (!size.travelOk) out.push(rsn("TRAVEL_DISAGREE"));
  for (const r of unsure) out.push(rsn(r.code, r.params));
  for (const r of size.line.reasons) {
    if (size.byLine || r.code !== "TAKEOFF_LINE_NOT_SET") out.push(rsn(r.code, r.params));
  }
  return out;
}

/** The numbers behind the result, kept for checking. */
function auditOf({ scale, size, fouls, calib, jumpCm, fromLine }) {
  const { pick, cam, body, groundCmPerPx } = scale;
  const over = size.line.toeOverLineCm;
  return {
    code: fromLine ? "AUDIT_BJUMP_LINE" : "AUDIT_BJUMP",
    params: {
      scaleFrom: pick.source,
      groundPlane: groundCmPerPx !== null,
      fPx: cam ? Math.round(cam.fPx) : null,
      pitchUp: cam ? round1(cam.pitchUp) : null,
      sheetMmPerPx: calib && calib.cmPerPx ? Number((calib.cmPerPx * 10).toFixed(3)) : null,
      bodyMmPerPx: body.bodyCmPerPx !== null ? Number((body.bodyCmPerPx * 10).toFixed(3)) : null,
      scaleOffPct: body.off !== null ? round1(body.off * 100) : null,
      jumpCm,
      ...(fromLine
        ? { lineToHeelCm: jumpCm, toeOverLineCm: over === null ? null : round1(over) }
        : { toeHeelCm: size.toeToHeelCm }),
      travelCm: size.travelCm,
      liftCm: fouls.liftCm,
      spreadCm: fouls.endSpreadCm,
    },
    valid: true,
  };
}

/**
 * SAI Handbook Test V: a stationary two-foot stance behind the take-off line, take-off and landing with both feet, the
 * distance from the line to the nearest landing contact, no stepping or falling back.
 * @param who {refHeightCm, refReason, bodyHeightCm, heightGreen}: what is known of the athlete's height
 */
export function broadLiveResult(test, ok, calib, opts, who) {
  const scale = broadScale(ok, calib, opts, who);
  const { cmPerPx } = scale.pick;
  const tracks = smoothTracks(ok);
  const jump = findJump(ok, tracks, cmPerPx, opts.standEnds);
  if (leftTheFrame(ok, jump, opts.frameW)) return rejected(test, "BJ_LEFT_PICTURE");
  // standing in place without jumping forward
  const movedCm = Math.max(jump.ankTravelCm, jump.hipTravelCm);
  if (movedCm < 25.0 || jump.hipTravelCm < 20.0) return rejected(test, "BJ_NO_HORIZONTAL", { cm: movedCm });

  const fouls = findFouls(ok, tracks, jump, cmPerPx);
  if (fouls.reject) return rejected(test, fouls.reject.code, fouls.reject.params);
  const size = measureJump(ok, jump, cmPerPx, opts);
  // a toe over the line: a foul, uses the attempt (logged at the capture call site)
  if (size.line.foul) return rejected(test, size.line.foul.code, size.line.foul.params);

  const jumpCm = round1(size.line.distanceCm);
  const fromLine = size.line.measuredFrom === "line";
  const reasons = whyAmber({ scale, size, unsure: fouls.unsure, calib, opts, refReason: who.refReason });
  const middle = 0.5 * (BJ_TRAVEL_MIN_RATIO + BJ_TRAVEL_MAX_RATIO);
  const reach = 0.5 * (BJ_TRAVEL_MAX_RATIO - BJ_TRAVEL_MIN_RATIO);
  return {
    valid: true,
    value: jumpCm,
    unit: "cm",
    confidence: scale.pick.greenScale && size.travelOk && reasons.length === 0 ? "GREEN" : "AMBER",
    reasons,
    proof: [{ row: "second", used: (size.toeToHeelCm / Math.max(1, size.travelCm) - middle) / reach }],
    method: rsn(fromLine ? "METHOD_BJUMP_LINE" : "METHOD_BJUMP", {
      jumpCm,
      liftCm: fouls.liftCm,
      kneeDeg: Math.min(...tracks.knee),
    }),
    audit: [auditOf({ scale, size, fouls, calib, jumpCm, fromLine })],
  };
}
