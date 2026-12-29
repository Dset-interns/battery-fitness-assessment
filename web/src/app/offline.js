// @ts-nocheck
// Is everything the app needs stored on the phone?
import { NB } from "./view.js";

// Ephemeral UI state (never persisted)
// Offline readiness: the service worker is registered and the app plus the pose files are in its cache.
export async function checkOfflineReady() {
  try {
    if (NB) return true; // the apps carry the page and the pose-AI files inside them
    if (!("serviceWorker" in navigator) || !("caches" in window) || !(await navigator.serviceWorker.getRegistration()))
      return false;
    for (const u of [
      "index.html",
      "vendor/mediapipe/vision_bundle.mjs",
      "vendor/mediapipe/wasm/vision_wasm_internal.wasm",
      "vendor/mediapipe/pose_landmarker_full.task",
    ]) {
      if (!(await caches.match(new URL(u, location.href).href, { ignoreSearch: true }))) return false;
    }
    return true;
  } catch {
    return false;
  }
}
