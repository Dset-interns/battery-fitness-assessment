// @ts-nocheck
// The scale of the picture (cm per pixel) while the camera is open, and whether the phone moved.
import { cellKey, sessionStamp } from "../app/roster.js";
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import { NB } from "../app/view.js";
import { nextQuarter, tiltFor, tiltIn } from "../camera/camTurn.js";
import { frameSource as camSrcOf, placeLayers, setTurn as camSetTurn, turn as camTurnNow } from "../camera/camWorld.js";
import { rig } from "../camera/rig.js";
import { cameraPitchUp, frontCam } from "../camera/tilt.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent, logOnce } from "../shared/log.js";
import { trackRefLoad } from "../storage/videoStore.js";
import { turnCm } from "../tests/height/wallTurn.js";
import { calibrationState, cameraMoved } from "../vision/calibration.js";
import { sprGray, sprShift } from "../vision/frameMotion.js";
import { focalPxFor, horizonRow } from "../vision/groundPlane.js";
import { calibLabel, calibMoved, getCalib, scaleMovedCounts, stampCalib } from "../vision/scaleInUse.js";
import { freshState as liveFresh } from "../vision/sheet/liveA4.js";

// The scale for the live frame, as the sheet gave it; the tilt is taken out in evalHeight
export function currentCalib(cap) {
  return cap.frameW ? getCalib(cap.test.key, cap.frameW, cap.frameH) : null;
}

export function refreshCalStatus(cap) {
  const el = document.getElementById("calStatus");
  if (!el) return;
  const c = state.calib?.[cap.test.key];
  const cst = calibrationState(c, Date.now(), cap.frameW, cap.frameH, {
    sessionId: sessionStamp(),
    moved: scaleMovedCounts(cap.test.key) && !!calibMoved[cap.test.key],
  });
  if (c && c.cmPerPx && (cst === "stale" || cst === "size_changed" || cst === "other_session" || cst === "moved")) {
    const why = {
      stale: t(
        "The saved reference is old: set it again, or the result is rated amber",
        "सहेजा संदर्भ पुराना है: दोबारा तय करें, नहीं तो नतीजा एम्बर होगा",
      ),
      size_changed: t(
        "The picture changed since the reference was set: set it again",
        "संदर्भ तय करने के बाद तस्वीर बदली: दोबारा तय करें",
      ),
      other_session: t(
        "The saved reference is from an earlier session: set it again, or the result is rated amber",
        "सहेजा संदर्भ पिछले सत्र का है: दोबारा तय करें, नहीं तो नतीजा एम्बर होगा",
      ),
      moved: t(
        "The phone moved since the reference was set: set it again, or the result is rated amber",
        "संदर्भ तय करने के बाद फ़ोन हिला: दोबारा तय करें, नहीं तो नतीजा एम्बर होगा",
      ),
    }[cst];
    el.innerHTML = `⚠ ${why}`;
    el.style.color = "var(--amber)";
  } else if (c && c.cmPerPx) {
    el.innerHTML = `✅ ${calibLabel(c)} · ${c.cmPerPx.toFixed(3)} cm/px`;
    el.style.color = "var(--green)";
  } else if (cap.test.key === "height") {
    el.innerHTML = `✅ ${t("Guided 2.50 m Floor-Zone Gate Active (keep heels in Green Zone (or Lock Wall / Tape)", "2.50 मी फ़र्श-ज़ोन गेट सक्रिय) एड़ी हरे ज़ोन में रखें")}`;
    el.style.color = "var(--k-accent)";
  } else {
    const hVal = state.results[cellKey(cap.athlete.id, "height")]?.value;
    el.innerHTML = hVal
      ? t(
          `No scale set. Using the athlete's saved height (${hVal} cm) instead: less exact, so the result is amber at best.`,
          `स्केल तय नहीं है। खिलाड़ी की सहेजी ऊँचाई (${hVal} cm) उपयोग हो रही है: कम सटीक, इसलिए नतीजा अधिकतम एम्बर।`,
        )
      : t(
          "No scale set. Using an estimate from the athlete's body: less exact, so the result is amber at best.",
          "स्केल तय नहीं है। खिलाड़ी के शरीर से अनुमान उपयोग हो रहा है: कम सटीक, इसलिए नतीजा अधिकतम एम्बर।",
        );
    el.style.color = "var(--k-accent)";
  }
  // The row shows a short status; the full sentence goes inside the section, where it has room.
  const longEl = document.getElementById("calStatusLong");
  if (longEl) {
    const stale = !!(c && c.cmPerPx && ["stale", "size_changed", "other_session", "moved"].includes(cst));
    longEl.innerHTML = el.innerHTML;
    longEl.style.color = el.style.color;
    el.textContent = stale
      ? t("⚠ Set it again", "⚠ फिर तय करें")
      : c && c.cmPerPx
        ? t("✓ Set", "✓ तय")
        : cap.test.key === "height"
          ? t("Guided", "निर्देशित")
          : t("⚠ Not set", "⚠ तय नहीं");
  }
}

export function saveCalib(cap, method, refCm, refPx) {
  if (!state.calib) state.calib = {};
  state.calib[cap.test.key] = {
    cmPerPx: refCm / refPx,
    refCm,
    refPx,
    method,
    frameW: cap.frameW || 720,
    frameH: cap.frameH || 1280,
    at: Date.now(),
    pitch0: method === "tape" ? cameraPitchUp() : null,
    // (3: the sign of 23 Dec 2026) the phone's pitch when the sheet was set: the scale is put back to a level
    // camera (levelScale.js)
    pitchV: 3,
    // where the two dots were set: the yellow line is drawn there
    ends: method === "tape" && cap.spPts ? cap.spPts.map(q => ({ x: q.x, y: q.y })) : null,
  };
  stampCalib(cap.test.key, cap.videoEl);
  delete state.groundLine; // a new scale usually means the phone was moved: the floor line is found or dragged again
  persist();
  cap.canvasEl.style.pointerEvents = "none";
  refreshCalStatus(cap);
}

export function phoneTilt(cap) {
  return rig.deviceTilt && Number.isFinite(rig.deviceTilt.beta)
    ? tiltFor(tiltIn(rig.deviceTilt.beta, rig.deviceTilt.gamma || 0, camTurnNow()), frontCam())
    : null;
}

export function bjCameraNow(cap) {
  if (!cap.frameW || !rig.deviceTilt || !Number.isFinite(rig.deviceTilt.beta)) return null;
  if (cap._lenses === undefined) {
    try {
      cap._lenses = NB && typeof NB.cameraLenses === "function" ? JSON.parse(NB.cameraLenses()) : null;
    } catch (err) {
      cap._lenses = null;
      logOnce("warn", "CAMERA_LENSES_FAILED", { message: errText(err) });
    }
  }
  const tr =
    cap.videoEl.srcObject && typeof cap.videoEl.srcObject.getVideoTracks === "function"
      ? cap.videoEl.srcObject.getVideoTracks()[0]
      : null;
  const facing = tr && tr.getSettings && tr.getSettings().facingMode === "user" ? "front" : "back";
  const fp = focalPxFor(cap._lenses || null, facing, cap.frameW, cap.frameH);
  const tl = tiltFor(tiltIn(rig.deviceTilt.beta, rig.deviceTilt.gamma || 0, camTurnNow()), facing === "front");
  return {
    fPx: fp.fPx,
    from: fp.from,
    facing,
    pitchUp: tl.pitchUp,
    roll: tl.roll,
    H: cap.frameH,
    horizonY: horizonRow(tl.pitchUp, fp.fPx, cap.frameH),
  };
}

// What the phone's sideways turn would do to the height now, in cm (+: too tall), and which way to turn it back;
// null when the room does not show it.
export function turnNow(cap) {
  const v = cap._turns.filter(x => x !== null).sort((a, b) => a - b);
  const c = state.calib?.height;
  if (v.length < 2 || !c || !c.ends) return null;
  const turn = v[v.length >> 1];
  const sx = (c.ends[0].x + c.ends[1].x) / 2;
  const h =
    cap._liveLm && [29, 30].every(i => (cap._liveLm[i]?.visibility ?? 0) > 0.5)
      ? ((cap._liveLm[29].x + cap._liveLm[30].x) / 2) * cap.frameW
      : sx + (sx < cap.frameW / 2 ? 1 : -1) * cap.TURN_BODY_AWAY * cap.frameW;
  return {
    cm: Math.abs(turnCm(turn, sx, h, cap.TURN_BODY_CM, cap.frameW, cap.frameH)),
    to: /** @type {"right"|"left"} */ (turn > 0 ? "right" : "left"),
  };
}

export function syncTurn(cap) {
  const scr = (screen.orientation && screen.orientation.angle) || 0;
  const want = scr
    ? 0
    : rig.deviceTilt
      ? nextQuarter(rig.deviceTilt.beta, rig.deviceTilt.gamma, camTurnNow())
      : camTurnNow();
  if (cap.camWrapEl) cap.camWrapEl.classList.toggle("q0", want === 0);
  if (want === camTurnNow()) return;
  camSetTurn(want);
  cap.liveSt = liveFresh();
  if (cap.camWrapEl) placeLayers(cap.camWrapEl);
  logEvent("info", "CAMERA_TURN", { turn: want });
}

export function checkCameraMoved(cap) {
  const c = state.calib?.[cap.test.key];
  if (!c || c.method === "distance" || calibMoved[cap.test.key] || !cap.videoEl.videoWidth) return;
  // the sheet the app follows shows itself whether the phone moved (liveA4.js: found again at the new place)
  if (cap.test.key === "height" && !(cap.liveSt.lock && cap.liveSt.lock.pinned)) return;
  const cur = sprGray(camSrcOf(cap.videoEl));
  const ref = trackRefLoad("cal_" + cap.test.key, cur.w, cur.h);
  if (!ref) return;
  if (cameraMoved(sprShift(ref, cur), cur.w, cur.h, rig.TUNE.moveFraction)) {
    calibMoved[cap.test.key] = true;
    logEvent("info", "CALIB_CAMERA_MOVED", { test: cap.test.key });
    refreshCalStatus(cap);
  }
}
