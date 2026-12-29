// @ts-nocheck
// The A4 picker used as a ruler: the length between the two dots, from the scale that is saved.
import { state } from "../app/state.js";
import { cameraPitchUp } from "../camera/tilt.js";
import { t } from "../shared/i18n.js";
import { errText, logOnce } from "../shared/log.js";
import { levelLengthCm } from "../vision/sheet/levelScale.js";

/** Written this long after the dots stop moving, so the final position is the one kept. */
const WRITE_AFTER_MS = 600;
const KEEP = 30;

/** The length with the phone's lean taken out; null when the scale was not set on a sheet with a tilt reading. */
function levelLength(p, scale, pitch) {
  if (scale.method !== "tape" || !scale.ends || scale.pitchV !== 3 || (scale.frameH || p.H) !== p.H) return null;
  const ref = { refCm: scale.refCm, ends: scale.ends, rawPx: scale.refPx, pitch0: scale.pitch0 };
  return levelLengthCm(ref, p.pts[0], p.pts[1], pitch ?? NaN, p.W, p.H);
}

function writeCheck(row) {
  try {
    const rows = JSON.parse(localStorage.getItem("bfa.checkLog") || "[]");
    localStorage.setItem("bfa.checkLog", JSON.stringify([...rows, row].slice(-KEEP)));
  } catch (err) {
    logOnce("warn", "CHECK_LOG_FAILED", { message: errText(err) });
  }
}

export function showCheckedLength(p) {
  const scale = state.calib?.[p.cap.test.key];
  const px = Math.hypot(p.pts[1].x - p.pts[0].x, p.pts[1].y - p.pts[0].y);
  const plain = px * scale.cmPerPx * ((scale.frameH || p.H) / p.H);
  const pitch = cameraPitchUp();
  const level = levelLength(p, scale, pitch);
  // Numbers only, kept so a scale check can be read from the phone afterwards: the plain and the tilt-corrected
  // length, the tilt now and when the scale was set, the dots and the sheet.
  const row = {
    at: Date.now(),
    plain: Number(plain.toFixed(1)),
    corrected: level === null ? null : Number(level.toFixed(1)),
    pitchNow: pitch,
    pitch0: scale.pitch0 ?? null,
    refPx: Math.round(scale.refPx),
    refined: scale.refined || 0,
    ends: scale.ends,
    dots: p.pts.map(q => ({ x: Math.round(q.x), y: Math.round(q.y) })),
  };
  clearTimeout(window.__chkT);
  window.__chkT = setTimeout(() => writeCheck(row), WRITE_AFTER_MS);
  p.el.save.disabled = false;
  p.el.info.className = "";
  const cm = (level ?? plain).toFixed(1);
  const length = t(`Length between the dots: ${cm} cm`, `बिंदुओं के बीच की लंबाई: ${cm} cm`);
  const tilt =
    level !== null
      ? t(`tilt ${pitch.toFixed(1)}° corrected`, `झुकाव ${pitch.toFixed(1)}° सुधारा गया`)
      : t("no tilt reading, not corrected", "झुकाव का रीडिंग नहीं, सुधार नहीं");
  p.el.info.textContent = `${length} · ${tilt}`;
}
