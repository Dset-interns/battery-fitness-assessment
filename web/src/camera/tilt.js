// @ts-nocheck
// The phone's tilt sensor: is the phone level, which way is it turned?
import { t } from "../shared/i18n.js";
import { tiltFor, tiltIn } from "./camTurn.js";
import { turn as camTurnNow } from "./camWorld.js";
import { rig } from "./rig.js";

export async function enableTiltSensor() {
  if (rig.tiltListenerOn) return true;
  try {
    if (
      typeof DeviceOrientationEvent !== "undefined" &&
      typeof DeviceOrientationEvent.requestPermission === "function"
    ) {
      const perm = await DeviceOrientationEvent.requestPermission();
      if (perm !== "granted") return false;
    }
    window.addEventListener("deviceorientation", e => {
      if (e.beta == null || e.gamma == null) return;
      rig.deviceTilt = { alpha: e.alpha, beta: e.beta, gamma: e.gamma, at: performance.now() };
    });
    rig.tiltListenerOn = true;
    return true;
  } catch {
    return false;
  }
}

export function phoneLevel() {
  if (!rig.deviceTilt || performance.now() - rig.deviceTilt.at > 2000) {
    return { known: false, ok: true, pitch: 0, roll: 0, text: t("Tilt unknown", "झुकाव अज्ञात") };
  }
  // on its side too (src/camera/camTurn.js); upright this is beta - 90 and gamma as before
  const tl = tiltIn(rig.deviceTilt.beta, rig.deviceTilt.gamma, camTurnNow());
  const pitch = tl.pitchUp;
  const roll = tl.roll;
  const ok = Math.abs(pitch) <= 8 && Math.abs(roll) <= 8;
  return { known: true, ok, pitch, roll, text: `${t("Tilt", "झुकाव")} ${pitch.toFixed(1)}°` };
}

// The camera's pitch in degrees, up = + (src/camera/camTurn.js tiltIn), for the height scale (levelScale.js). An old
// reading is kept: the sensor sends nothing while the phone is perfectly still, which is what a phone on a stand
// is. Null only when no reading has come at all.
export const frontCam = () =>
  !!(rig.mediaStream && rig.mediaStream.getVideoTracks()[0]?.getSettings?.().facingMode === "user");

export function cameraPitchUp() {
  return rig.deviceTilt && Number.isFinite(rig.deviceTilt.beta)
    ? tiltFor(tiltIn(rig.deviceTilt.beta, rig.deviceTilt.gamma || 0, camTurnNow()), frontCam()).pitchUp
    : null;
}

// Pitch, roll and heading (yaw) of the phone, or null when the tilt sensor is unavailable/stale.
// Used to notice that the phone has been moved or turned since a wall mark was locked.
export function currentOrientation() {
  const l = phoneLevel();
  if (!l.known) return null;
  return {
    pitch: l.pitch,
    roll: l.roll,
    yaw: rig.deviceTilt && rig.deviceTilt.alpha != null ? rig.deviceTilt.alpha : null,
  };
}
