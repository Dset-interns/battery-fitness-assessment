// @ts-nocheck
// Height: the ground line on the picture that can be dragged.
import { sessionStamp } from "../../app/roster.js";
import { persist } from "../../app/save.js";
import { state } from "../../app/state.js";
import { layerBox, layerPoint } from "../../camera/camWorld.js";
import { rig } from "../../camera/rig.js";
import { containFit, toBox, toPicture } from "../../vision/sheet/scalePick.js";
import { groundNow } from "./evaluate.js";
import { drawGround, groundRowAt } from "./groundAndSheet.js";

export function bindGroundHandle(cap) {
  if (cap.glH) {
    let gd = false;
    const gy = e => {
      const wrap = cap.videoEl.closest(".cam-wrap");
      const fit = containFit(layerBox(wrap).w, layerBox(wrap).h, cap.frameW, cap.frameH);
      return Math.max(
        0,
        Math.min(cap.frameH - 1, toPicture({ x: 0, y: layerPoint(e.clientX, e.clientY, wrap).y }, fit).y),
      );
    };
    cap.glH.onpointerdown = e => {
      gd = true;
      cap.glH.setPointerCapture(e.pointerId);
      e.preventDefault();
    };
    cap.glH.onpointermove = e => {
      if (!gd) return;
      const raw = gy(e);
      const y = raw;
      state.groundLine = { v: 2, y, frameH: cap.frameH, at: Date.now(), session: sessionStamp() };
      // v 2: lines saved before 23 Dec 2026 could be a stray touch and are not used
      rig._floorLine = { x: cap.frameW / 2, y, slope: 0, at: performance.now(), manual: true };
    };
    cap.glH.onpointerup = cap.glH.onpointercancel = () => {
      if (gd) {
        gd = false;
        persist();
      }
    };
  }
}

// The ground line across the picture, with a handle the assessor can drag.
export function drawGroundLine(cap) {
  const gl = groundNow();
  if (cap.test.key === "height" && gl) drawGround(cap.ctx, gl, cap.frameW);
}

export function placeGroundHandle(cap) {
  if (!cap.glH) return;
  const wrap = cap.videoEl.closest(".cam-wrap");
  if (!wrap || !cap.frameW) return;
  const show = !cap.isRecording && !cap.analysing && !wrap.classList.contains("spm");
  wrap.classList.toggle("gl", show);
  if (!show) return;
  const fit = containFit(layerBox(wrap).w, layerBox(wrap).h, cap.frameW, cap.frameH);
  const gl = groundNow();
  const y = gl ? groundRowAt(gl, cap.frameW / 2) : cap.frameH * 0.8;
  cap.glH.style.transform = gl ? `rotate(${((Math.atan(gl.slope) * 180) / Math.PI).toFixed(2)}deg)` : "";
  cap.glH.style.top = toBox({ x: 0, y }, fit).y + "px";
}
