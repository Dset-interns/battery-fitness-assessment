// @ts-nocheck
// Height: one live camera frame, with the wall foot and the search for a faint sheet.
import { sessionStamp } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { tiltIn } from "../../camera/camTurn.js";
import { frameSource as camSrcOf, turn as camTurnNow } from "../../camera/camWorld.js";
import { rig } from "../../camera/rig.js";
import { cameraPitchUp } from "../../camera/tilt.js";
import { errText, logOnce } from "../../shared/log.js";
import { horizonRow, typicalFocalPx } from "../../vision/groundPlane.js";
import { calibMoved, getCalib, isA4Scale } from "../../vision/scaleInUse.js";
import { createFaintSearch } from "../../vision/sheet/a4FaintSearch.js";
import { groundShown, manualGroundY, nextGround } from "./groundAndSheet.js";
import { evalHeightFrame, groundSlope, heelPoint } from "./measure.js";
import { linesHeight } from "./pictureLines.js";
import { FOOT_NEAR_CM, createWallFoot } from "./wallFoot.js";

// Height: the background search for a sheet almost the colour of the wall (src/vision/sheet/a4FaintSearch.js); it
// ends with
// the camera.
export const faintSearch = createFaintSearch({
  makeWorker: () => new Worker(new URL("./src/vision/sheet/a4FaintWorker.js", document.baseURI), { type: "module" }),
  onFail: m => logOnce("warn", "A4_FAINT_WORKER_FAILED", { message: m }),
});

// =========================================================================
// Per-Frame Evaluators (All 4 AI Tests)
// =========================================================================

let _prevHeightVertexY = null;
let _prevHeightShX = null;

// Field tuning from the debug settings of the camera set-up (src/app/tuning.js): read once here, changed when
// saved there. Height's ground line (src/tests/height/groundAndSheet.js): from the heels of this frame, or the one
// set by hand (state.groundLine).
export const groundNow = () => groundShown(rig._floorLine, performance.now());

// Where the wall meets the floor (src/tests/height/wallFoot.js): the ground line when it is seen beside the feet.
// A strip of the picture around the heels is read a few times a second.
export const _wallFoot = createWallFoot();
let _footCv = null;

export function wallFootLook(videoEl, lm, W, H, cmPerPx, nowMs) {
  if (
    !(cmPerPx > 0) ||
    !videoEl.videoWidth ||
    !_wallFoot.due(nowMs) ||
    ![29, 30].every(i => lm[i] && (lm[i].visibility ?? 0) >= 0.35)
  )
    return;
  try {
    const heelY = ((lm[29].y + lm[30].y) / 2) * H;
    const xRef = ((lm[29].x + lm[30].x) / 2) * W;
    const xs = [27, 28, 29, 30, 31, 32].map(i => lm[i].x * W);
    const nearPx = FOOT_NEAR_CM / cmPerPx;
    const b = _wallFoot.band(heelY, nearPx, H);
    if (!_footCv || _footCv.width !== W || _footCv.height !== b.rows) {
      _footCv = document.createElement("canvas");
      _footCv.width = W;
      _footCv.height = b.rows;
      _footCv.ctx = _footCv.getContext("2d", { willReadFrequently: true });
    }
    const src = camSrcOf(videoEl);
    _footCv.ctx.drawImage(src, 0, -b.y0, W, H);
    const d = _footCv.ctx.getImageData(0, 0, W, b.rows).data;
    const g = new Float32Array(W * b.rows);
    for (let i = 0; i < g.length; i++) g[i] = (d[4 * i] * 77 + d[4 * i + 1] * 150 + d[4 * i + 2] * 29) / 256;
    const front = !!(rig.mediaStream && rig.mediaStream.getVideoTracks()[0]?.getSettings?.().facingMode === "user");
    const roll =
      rig.deviceTilt && Number.isFinite(rig.deviceTilt.beta) && !front
        ? tiltIn(rig.deviceTilt.beta, rig.deviceTilt.gamma || 0, camTurnNow()).roll
        : null;
    _wallFoot.add(
      g,
      W,
      {
        heelY,
        xRef,
        skip: [Math.min(...xs) - 0.08 * W, Math.max(...xs) + 0.08 * W],
        nearPx,
        slope0: groundSlope(roll),
      },
      nowMs,
    );
  } catch (err) {
    logOnce("warn", "WALL_FOOT_FAILED", { message: errText(err) });
  }
}

// The line, if it is still near this frame's heels.
function wallFootFor(lm, W, H, cmPerPx) {
  const h = cmPerPx > 0 ? heelPoint(lm, W, H) : null;
  const f = h ? _wallFoot.now(performance.now(), h.x) : null;
  return f && Math.abs(f.y - h.y) <= (1.5 * FOOT_NEAR_CM) / cmPerPx ? { y: f.y, slope: f.slope } : null;
}

function heelGroundUpdate(lm, W, H, cmPerPx) {
  const front = !!(rig.mediaStream && rig.mediaStream.getVideoTracks()[0]?.getSettings?.().facingMode === "user");
  rig._floorLine = nextGround(rig._floorLine, {
    lm,
    W,
    H,
    cmPerPx,
    heelCm: rig.TUNE.heelCm,
    nowMs: performance.now(),
    foot: wallFootFor(lm, W, H, cmPerPx),
    rollDeg:
      rig.deviceTilt && Number.isFinite(rig.deviceTilt.beta) && !front
        ? tiltIn(rig.deviceTilt.beta, rig.deviceTilt.gamma || 0, camTurnNow()).roll
        : null,
    manualY: manualGroundY(state.groundLine, {
      H,
      session: sessionStamp(),
      nowMs: Date.now(),
      moved: !!calibMoved.height,
    }),
  });
}

export function evalHeight(lm, mask, W, H, calib) {
  const c = calib || getCalib("height", W, H);
  const prev =
    _prevHeightVertexY !== null && _prevHeightShX !== null
      ? { vertexY: _prevHeightVertexY, shX: _prevHeightShX }
      : null;
  heelGroundUpdate(lm, W, H, isA4Scale(c) ? c.cmPerPx : 0);
  // a line set by hand, or where the wall meets the floor; else the sole is the heel points (heelGroundUpdate)
  const floorY = rig._floorLine && (rig._floorLine.manual || rig._floorLine.foot) ? rig._floorLine.y : null;
  const out = evalHeightFrame({
    lm,
    mask,
    W,
    H,
    scale: isA4Scale(c) ? c : null,
    prev,
    floorY,
    lang: state.lang,
    still: { dy: rig.TUNE.stillDy, dx: rig.TUNE.stillDx },
    heelCm: rig.TUNE.heelCm,
    nodMax: rig.TUNE.nodDeg,
    horizonY: horizonRow(cameraPitchUp() || 0, typicalFocalPx(W, H), H),
  });
  _prevHeightVertexY = out.prev ? out.prev.vertexY : null;
  _prevHeightShX = out.prev ? out.prev.shX : null;
  if (out.ev.postureOk) {
    // the height: from the ground line to the head line, on the sheet's scale, with the tilt
    // (src/tests/height/pictureLines.js)
    const known = c.pitchV === 3 && Number.isFinite(c.pitch0);
    const h = linesHeight({
      topY: out.ev.vertexY,
      groundY: out.ev.soleY,
      refPx: c.refPx,
      refCm: c.refCm,
      ends: c.ends || null,
      pitch0: known ? c.pitch0 : null,
      pitchNow: cameraPitchUp(),
      W,
      H,
    });
    if (h)
      Object.assign(out.ev, {
        ...h,
        groundFrom: out.ev.soleFloorY === null ? "heels" : rig._floorLine.manual ? "hand" : "floor",
        liveMetric: `${h.cm.toFixed(1)} cm`,
        heels: [29, 30].filter(i => (lm[i].visibility ?? 0) >= 0.35).map(i => ({ x: lm[i].x * W, y: lm[i].y * H })),
      });
  }
  return out.ev;
}
