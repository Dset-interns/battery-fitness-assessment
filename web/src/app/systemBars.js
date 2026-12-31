// @ts-nocheck
// Tells the Android and iPhone apps the colours behind the status and navigation bars.
import { edgesSoon, isDark } from "../ui/parts/edgeColours.js";
import { state } from "./state.js";

// ---- Theme, render, toast, events ------------------------------------------- The Android app paints the areas
// behind the status and navigation bars itself: it is told the page's colours at the two edges
// (src/ui/parts/edgeColours.js). At once with the colours a page or panel will have when it has arrived, then looked at
// again: the camera screens change without being drawn anew.
export const EDGE_LOOK_MS = 300;
export let _edges = "";
export let _edgesAt = 0;

export function sendEdges({ top, bottom }) {
  const b = window.AndroidBridge || window.NativeBridge;
  if (!b || !b.setEdges || _edges === top + bottom) return;
  _edges = top + bottom;
  b.setEdges(top, isDark(top), bottom, isDark(bottom));
}

export function tellBars() {
  if (!window.AndroidBridge && !window.NativeBridge) return;
  _edgesAt = performance.now();
  if (state.route !== "capture" || document.getElementById("jgBusy"))
    sendEdges(
      edgesSoon(document, document.documentElement.dataset.theme === "dark" ? "rgb(14, 18, 24)" : "rgb(242, 243, 245)"),
    );
}
