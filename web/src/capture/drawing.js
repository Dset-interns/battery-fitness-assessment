// @ts-nocheck
// What is drawn over the live picture: skeleton, scale line, measuring lines.
import { state } from "../app/state.js";
import { cameraPitchUp } from "../camera/tilt.js";
import { vis } from "../shared/geometry.js";
import { drawBroadLines } from "../tests/broad-jump/pictures.js";
import { drawSheet } from "../tests/height/groundAndSheet.js";
import { drawGroundLine, placeGroundHandle } from "../tests/height/groundLine.js";
import { a4InView } from "../tests/height/liveSheet.js";
import { drawHeels } from "../tests/sit-reach/guide.js";
import { KNEE_AMBER_DEG } from "../tests/sit-ups/limits.js";
import { SITUP_CUES, situpLiveCue, situpNumbersText } from "../tests/sit-ups/liveCues.js";
import { jgLines } from "../tests/vertical-jump/live.js";
import { drawJumpLines } from "../tests/vertical-jump/pictures.js";
import { calibMoved } from "../vision/scaleInUse.js";

export function drawSkeleton(cap, lm, color) {
  cap.ctx.strokeStyle = color;
  cap.ctx.fillStyle = color;
  cap.ctx.lineWidth = 3;
  const pairs = [
    [11, 12],
    [11, 13],
    [13, 15],
    [12, 14],
    [14, 16],
    [11, 23],
    [12, 24],
    [23, 24],
    [23, 25],
    [25, 27],
    [27, 29],
    [27, 31],
    [29, 31],
    [24, 26],
    [26, 28],
    [28, 30],
    [28, 32],
    [30, 32],
  ];
  for (const [i, j] of pairs) {
    if (vis(lm, i, 0.35) && vis(lm, j, 0.35)) {
      cap.ctx.beginPath();
      cap.ctx.moveTo(lm[i].x * cap.frameW, lm[i].y * cap.frameH);
      cap.ctx.lineTo(lm[j].x * cap.frameW, lm[j].y * cap.frameH);
      cap.ctx.stroke();
    }
  }
  for (let i = 0; i < lm.length; i++) {
    if (vis(lm, i, 0.35)) {
      cap.ctx.beginPath();
      cap.ctx.arc(lm[i].x * cap.frameW, lm[i].y * cap.frameH, 4, 0, Math.PI * 2);
      cap.ctx.fill();
    }
  }
}

export function drawMeasureOverlay(cap, ev) {
  cap.ctx.save();
  const fontMain = Math.max(16, Math.round(cap.frameH * 0.018));
  cap.ctx.font = `bold ${fontMain}px -apple-system, sans-serif`;
  if (cap.test.key === "height") {
    // Clean drawing, like the jump: two thin lines (top of the head, heels) and one small label with the number.
    // Why a reading is not taken is said in the status line, not drawn on the picture.
    if (ev.postureOk) {
      cap.ctx.lineWidth = 2;
      cap.ctx.strokeStyle = "rgba(255,255,255,.9)";
      cap.ctx.setLineDash([10, 8]);
      cap.ctx.beginPath();
      cap.ctx.moveTo(0, ev.vertexY);
      cap.ctx.lineTo(cap.frameW, ev.vertexY);
      cap.ctx.moveTo(0, ev.soleY);
      cap.ctx.lineTo(cap.frameW, ev.soleY);
      cap.ctx.stroke();
      cap.ctx.setLineDash([]);
      const lab = Number.isFinite(ev.cm) ? `${ev.cm.toFixed(1)} cm` : "";
      if (lab) {
        const fs2 = Math.max(18, Math.round(cap.frameH * 0.022));
        cap.ctx.font = `700 ${fs2}px -apple-system, sans-serif`;
        const more = cap._planes ? cap._planes.words : [];
        const big = cap.ctx.font;
        const small = `600 ${Math.round(fs2 * 0.68)}px -apple-system, sans-serif`;
        const lh = fs2 * 0.95; // under the height: the phone's tilt and what the two corrections did
        let tw = cap.ctx.measureText(lab).width;
        cap.ctx.font = small;
        for (const m of more) tw = Math.max(tw, cap.ctx.measureText(m).width);
        cap.ctx.font = big;
        const pw = tw + 28;
        const h1 = fs2 * 1.9;
        const ph = h1 + (more.length ? more.length * lh + 4 : 0);
        const px = cap.frameW - pw - 14;
        const py = Math.max(8, ev.vertexY - ph - 8);
        cap.ctx.fillStyle = "rgba(0,0,0,.62)";
        cap.ctx.beginPath();
        if (cap.ctx.roundRect) cap.ctx.roundRect(px, py, pw, ph, h1 / 2);
        else cap.ctx.rect(px, py, pw, ph);
        cap.ctx.fill();
        cap.ctx.fillStyle = "#fff";
        cap.ctx.textAlign = "center";
        cap.ctx.textBaseline = "middle";
        cap.ctx.fillText(lab, px + pw / 2, py + h1 / 2 + 1);
        cap.ctx.font = small;
        more.forEach((m, i) => cap.ctx.fillText(m, px + pw / 2, py + h1 + lh * (i + 0.4)));
      }
    }
    cap.ctx.restore();
    return;
  }
  if (cap.test.key === "sit_ups" && ev.postureOk) {
    // A short plain cue on the picture ("Curl up", "Keep knees bent"); the angles are in the collapsible numbers
    // panel (owner decision 8 Dec 2026)
    const cueCode = situpLiveCue(ev);
    const over = ev.kneeOver === true;
    cap.ctx.fillStyle = over ? "#D97B4E" : ev.isSupineFlat ? "#3BE08A" : ev.isCurledUp ? "#D97B4E" : "#00E5FF";
    if (cueCode)
      cap.ctx.fillText(
        SITUP_CUES[cueCode][state.lang === "hi" ? "hi" : "en"],
        (ev.knX || 40) + 10,
        Math.max(28, (ev.knY || 80) - 10),
      );
    const nb = document.getElementById("liveNumbersBody");
    if (nb) nb.textContent = situpNumbersText(ev, KNEE_AMBER_DEG, state.lang === "hi" ? "hi" : "en");
  }
  if (cap.test.key === "broad_jump" || cap.test.key === "medicine_ball_throw") {
    cap.ctx.restore();
    return;
  } // clean picture, like the jump: the two lines are drawn elsewhere, the words are in the guide above
  cap.ctx.restore();
}

// A small yellow line where the A4 scale was set, as long as the scale now says the sheet is (it follows the
// refined length). It stays in every camera view; if the camera has moved the line no longer lies on the sheet,
// and it is dashed once the app has noticed the move.
function drawScaleLine(cap) {
  const c0 = state.calib?.[cap.test.key];
  if (!c0 || c0.method !== "tape" || !c0.ends || c0.ends.length !== 2) return;
  if (cap.test.key === "height") {
    if (cap.isRecording || a4InView(cap)) drawSheet(cap.ctx, c0, cap.frameW, cap.frameH, !!calibMoved.height);
    return;
  } // no outline where no sheet is seen
  if (cap.liveRef) {
    if (cap.isRecording || a4InView(cap)) drawSheet(cap.ctx, c0, cap.frameW, cap.frameH, !!calibMoved[cap.test.key]);
    return;
  }
  const sx = cap.frameW / (c0.frameW || cap.frameW);
  const sy = cap.frameH / (c0.frameH || cap.frameH);
  const a = { x: c0.ends[0].x * sx, y: c0.ends[0].y * sy };
  const b = { x: c0.ends[1].x * sx, y: c0.ends[1].y * sy };
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  const half = (c0.refPx * sy) / 2;
  const x0 = mx - ux * half;
  const y0 = my - uy * half;
  const x1 = mx + ux * half;
  const y1 = my + uy * half;
  cap.ctx.save();
  cap.ctx.strokeStyle = "#D97B4E";
  cap.ctx.fillStyle = "#D97B4E";
  cap.ctx.lineWidth = 3;
  cap.ctx.lineCap = "round";
  if (calibMoved[cap.test.key]) cap.ctx.setLineDash([8, 6]);
  if (Array.isArray(c0.corners) && c0.corners.length === 4) {
    cap.ctx.save();
    cap.ctx.lineWidth = 2;
    cap.ctx.beginPath();
    c0.corners.forEach((q, z) => (z ? cap.ctx.lineTo : cap.ctx.moveTo).call(cap.ctx, q.x * sx, q.y * sy));
    cap.ctx.closePath();
    cap.ctx.stroke();
    cap.ctx.restore();
  } // the sheet's outline, so the fit can be seen
  cap.ctx.beginPath();
  cap.ctx.moveTo(x0, y0);
  cap.ctx.lineTo(x1, y1);
  cap.ctx.moveTo(x0 - uy * 10, y0 + ux * 10);
  cap.ctx.lineTo(x0 + uy * 10, y0 - ux * 10);
  cap.ctx.moveTo(x1 - uy * 10, y1 + ux * 10);
  cap.ctx.lineTo(x1 + uy * 10, y1 - ux * 10);
  cap.ctx.stroke();
  cap.ctx.setLineDash([]);
  cap.ctx.font = "700 18px -apple-system, sans-serif";
  cap.ctx.shadowColor = "rgba(0,0,0,.7)";
  cap.ctx.shadowBlur = 4;
  {
    const pn = cameraPitchUp();
    cap.ctx.fillText(
      (calibMoved[cap.test.key] ? "A4 ?" : "A4") + (pn === null ? " · no tilt" : ` · ${pn.toFixed(1)}°`),
      mx + 12,
      my + 6,
    );
  }
  cap.ctx.restore();
}

export function drawCalibOverlay(cap) {
  drawScaleLine(cap);
  drawGroundLine(cap);
  placeGroundHandle(cap);
  if (cap.isRecording && cap.isBroad && cap.bjLive && cap.bjLive.lines())
    drawBroadLines(cap.ctx, cap.frameW, cap.frameH, cap.bjLive.lines(), state.lang);
  if (cap.isRecording && cap.test.key === "vertical_jump")
    drawJumpLines(cap.ctx, cap.frameW, cap.frameH, jgLines(cap), state.lang);
  // sit and reach: how far the heels are apart
  if (cap.isRecording && cap.rr && cap.rr.heels()) drawHeels(cap.ctx, cap.rr.heels(), cap.frameW, cap.frameH);
}
