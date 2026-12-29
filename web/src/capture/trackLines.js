// @ts-nocheck
// The start, finish and throw lines the assessor taps on the picture.
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import { layerBox, layerPoint } from "../camera/camWorld.js";
import { t } from "../shared/i18n.js";
import { trackRefDrop, trackRefSave } from "../storage/videoStore.js";
import { syncDecl } from "./declarations.js";

export function bindLineButtons(cap) {
  if (cap.isSprint) {
    const armSet = k => {
      cap.sprintSet = k;
      cap.canvasEl.style.pointerEvents = "auto";
      refreshSprintStatus(cap);
    };
    document.getElementById("btnSetStart").onclick = () => armSet("start");
    const markSel = document.getElementById("markSel");
    if (markSel)
      markSel.onchange = () => {
        setTrackL(cap, { ...(trackL(cap) || {}), refM: +markSel.value });
        refreshSprintStatus(cap);
        syncDecl(cap);
      };
    document.querySelectorAll("[data-lap]").forEach(
      b =>
        (b.onclick = () => {
          setTrackL(cap, { lapM: 400, ...(trackL(cap) || {}), lapM: +b.dataset.lap });
          refreshSprintStatus(cap);
        }),
    );
    const btnFinish = document.getElementById("btnSetFinish");
    if (btnFinish) btnFinish.onclick = () => armSet("finish");
    document.getElementById("btnSprintReset").onclick = () => {
      if (state.trackLines) delete state.trackLines[cap.test.key];
      trackRefDrop(cap.test.key);
      cap.sprRef = cap.sprLast;
      cap.sprintSet = null;
      cap.canvasEl.style.pointerEvents = "none";
      persist();
      refreshSprintStatus(cap);
      syncDecl(cap);
    };
    cap.canvasEl.addEventListener("pointerdown", e => {
      if (!cap.sprintSet || !cap.frameW) return;
      const cwrap = /** @type {HTMLElement} */ (cap.videoEl.closest(".cam-wrap"));
      const rect = { ...layerBox(cwrap), ...layerPoint(e.clientX, e.clientY, cwrap) };
      const sc = Math.min(rect.w / cap.frameW, rect.h / cap.frameH);
      const ox = (rect.w - cap.frameW * sc) / 2;
      const x = (rect.x - ox) / sc / cap.frameW;
      if (x < 0 || x > 1) return;
      const gxr = cap.sprLast && cap.sprLast.G ? cap.sprLast.G.x / cap.sprLast.w : 0;
      const xr = x - gxr; // where the tap is on the ground, not on the screen
      if (cap.sprRef) trackRefSave(cap.test.key, cap.sprRef);
      setTrackL(cap, {
        ...(cap.isEndurance ? { lapM: 400 } : {}),
        ...(trackL(cap) || {}),
        [cap.isEndurance ? "lineX" : cap.sprintSet === "start" ? "startX" : "finishX"]: xr,
      });
      cap.sprintSet = null;
      cap.canvasEl.style.pointerEvents = "none";
      refreshSprintStatus(cap);
      syncDecl(cap);
    });
    refreshSprintStatus(cap);
  }
}

export function trackL(cap) {
  return (state.trackLines || {})[cap.test.key];
}

function setTrackL(cap, v) {
  state.trackLines = { ...(state.trackLines || {}), [cap.test.key]: v };
  persist();
}

export function refreshSprintStatus(cap) {
  cap.videoEl.closest(".cam-wrap")?.classList.toggle("tapping", !!cap.sprintSet);
  document
    .querySelectorAll("[data-lap]")
    // the lap buttons always show the length the run is timed with, also after Reset
    .forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.lap === ((trackL(cap) || {}).lapM || 400))));
}

export function drawSprintLines(cap, W, H, cx) {
  const L0 = trackL(cap) || {};
  const fs = Math.max(14, Math.round(W / 40));
  const gx = cap.sprLast && cap.sprLast.G ? cap.sprLast.G.x / cap.sprLast.w : 0;
  // the picture has moved by this much since the reference
  const gy = cap.sprLast && cap.sprLast.G ? cap.sprLast.G.y / cap.sprLast.w : 0;
  const L = { ...L0 };
  for (const k of ["lineX", "startX", "finishX", "refX"]) if (L[k] != null) L[k] += gx;
  for (const k of ["lineY", "refY"]) if (L[k] != null) L[k] += gy;
  if (cx != null) cx += gx;
  cap.ctx.lineWidth = Math.max(2, W / 320);
  cap.ctx.font = `700 ${fs}px sans-serif`;
  const line = (x, color, label) => {
    cap.ctx.strokeStyle = color;
    cap.ctx.fillStyle = color;
    cap.ctx.setLineDash([12, 8]);
    cap.ctx.beginPath();
    cap.ctx.moveTo(x * W, 0);
    cap.ctx.lineTo(x * W, H);
    cap.ctx.stroke();
    cap.ctx.setLineDash([]);
    cap.ctx.fillText(label, Math.min(W - fs * 6, x * W + 6), fs * 1.6);
  };
  if (cap.isEndurance) {
    if (L.lineX != null) line(L.lineX, "#3BE08A", t("START / FINISH", "शुरू / फ़िनिश"));
  } else if (L.startX != null) line(L.startX, "#3BE08A", t("START", "शुरू"));
  if (!cap.isEndurance && L.finishX != null)
    line(L.finishX, "#FF5A4E", cap.isShuttle ? t("FAR LINE", "दूर की रेखा") : t("FINISH", "फ़िनिश"));
  if (cx != null) {
    cap.ctx.fillStyle = "#D97B4E";
    cap.ctx.beginPath();
    cap.ctx.arc(cx * W, H * 0.5, fs * 0.45, 0, 6.3);
    cap.ctx.fill();
  }
}
