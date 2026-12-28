/*
 * Service worker: keeps the app and the pose-AI files on the phone so it works with no internet.
 *
 * - The app shell is network-first, so a new version appears as soon as the phone is online, and the
 *   cached copy opens it when it is not.
 * - Everything else from this origin (logos, the MediaPipe runtime and models in vendor/) is cache-first.
 * - Cross-origin requests are left alone.
 *
 * Browsers only run service workers on HTTPS (or localhost) with a certificate they trust.
 * Raise CACHE when the list of files below changes.
 */
const CACHE = "bfa-shell-v134";
const SHELL = ["./", "index.html", "manifest.json", "sai-logo.png", "dset_logo.png", "apple-touch-icon.png", "a4_marker.html"];
// The measurement modules the page imports (ios/iphone-pwa/src). tests/project/build_files.test.js fails if one is missing here.
const MODULES = [
  "src/sync/runner.js",
  "src/sync/removal.js",
  "src/sync/refusals.js",
  "src/sync/schedule.js",
  "src/sync/serverUrl.js",
  "src/sync/mediaItems.js",
  "src/sync/fingerprint.js",
  "src/integrity/continuity.js", "src/integrity/cameraSource.js",
  "src/core/numeric.js", "src/core/geometry.js", "src/core/result.js", "src/core/i18n.js", "src/core/build-info.js", "src/core/log.js",
  "src/models/manifest.js", "src/models/verify.js", "src/about/about.js",
  "src/measure/situps.js", "src/measure/situpCounter.js", "src/core/cues.js", "src/core/format.js", "src/core/frozenPicture.js", "src/core/reasons.js", "src/core/migrate.js", "src/export/syncText.js", "src/export/pilotCsv.js", "src/export/legs.js", "src/integrity/sha256.js", "src/integrity/declaration.js", "src/integrity/gps.js", "src/integrity/position.js", "src/integrity/seal.js", "src/integrity/signer.js", "src/sync/uploadPlan.js", "src/sync/backoff.js", "src/sync/queue.js", "src/sync/uploader.js", "src/measure/motionTiming.js", "src/measure/bands.js", "src/measure/heightVertex.js", "src/storage/stateSave.js", "src/measure/sprintFinish.js", "src/measure/frameMotion.js", "src/measure/calibration.js", "src/measure/verticalJump.js", "src/measure/confidence.js", "src/measure/best.js", "src/protocol/active.js", "src/protocol/profiles.js", "src/protocol/limits.js", "src/protocol/storage.js", "src/storage/attemptStore.js", "src/storage/stateStore.js", "src/protocol/videoQuality.js", "src/protocol/targets.js", "src/measure/attempts.js", "src/protocol/retake.js", "src/protocol/rejections.js", "src/sync/attemptRows.js", "src/measure/bodyOutline.js", "src/measure/measuredHeight.js", "src/measure/bodyScale.js", "src/core/takeoffLine.js", "src/core/camTurn.js", "src/core/groundRow.js", "src/core/groundPlane.js", "src/ui/camWorld.js",
  "src/protocol/sitReach.js", "src/measure/sitReach.js", "src/measure/fingertip.js", "src/measure/reachPicture.js", "src/measure/ballFlight.js", "src/measure/confidenceMeter.js", "src/ui/meterView.js",
  "src/measure/broadJump.js", "src/core/broadPicture.js", "src/tests/bjump/bjumpRead.js", "src/tests/bjump/bjumpResult.js", "src/tests/bjump/bjumpLines.js", "src/core/ballFlight3d.js", "src/core/ballPicture.js", "src/core/throwGuide.js", "src/ui/athleteCrop.js", "src/tests/throw/throwRead.js", "src/tests/throw/throwResult.js", "src/tests/throw/throwLines.js", "src/core/situpGuide.js", "src/core/situpMotion.js", "src/tests/situps/situpsRead.js", "src/tests/situps/situpsJudge.js", "src/tests/situps/situpsResult.js", "src/tests/situps/situpsPictures.js", "src/protocol/jumpRules.js", "src/core/athleteEdit.js", "src/core/liveCues.js", "src/core/guideBullets.js", "src/core/sitTraceGate.js", "src/core/testGuides.js", "src/tests/cameraTests.js", "src/tests/shared/attemptsPage.js", "src/tests/shared/rowsSetup.js", "src/tests/shared/heroParts.js", "src/tests/sprint/sprintPage.js", "src/tests/sprint/sprintSetup.js", "src/tests/shuttle/shuttlePage.js", "src/tests/shuttle/shuttleSetup.js", "src/tests/run800/runPage.js", "src/tests/run800/runSetup.js", "src/core/bmiScale.js", "src/core/landmarkSmoother.js", "src/core/poseOptions.js", "src/core/jumpTrace.js", "src/core/bgShift.js", "src/core/gyroShift.js", "src/core/scalePick.js", "src/core/a4Detect.js", "src/core/floorLine.js", "src/core/liveA4.js", "src/core/a4Find.js", "src/core/broadGuide.js", "src/core/scaleRefine.js", "src/core/levelScale.js", "src/core/jumpGuide.js", "src/core/jumpChecklist.js", "src/ui/jumpOverlay.js", "src/core/jumpAnalysis.js", "src/ui/clipReader.js", "src/ui/mp4Frames.js", "src/ui/jumpReader.js", "src/core/jumpSize.js", "src/core/jumpGravity.js", "src/tests/vjump/jumpLines.js", "src/export/pdf.js", "src/export/pageSvg.js", "src/core/lastRecorded.js", "src/tests/height/heightText.js", "src/tests/height/heightFrame.js", "src/tests/height/heightResult.js", "src/tests/height/heightPage.js", "src/tests/vjump/jumpPage.js", "src/tests/vjump/jumpSetup.js", "src/tests/vjump/jumpFrame.js", "src/tests/vjump/jumpResult.js", "src/tests/vjump/jumpClip.js", "src/tests/vjump/jumpRun.js", "src/tests/weight/weightEntry.js", "src/tests/weight/weightPage.js", "src/tests/shared/testPage.js", "src/tests/shared/outdoors.js", "src/tests/shared/setupSheet.js", "src/tests/height/heightSetup.js", "src/ui/bottomSheet.js", "src/ui/edgeColours.js", "src/core/camExposure.js", "src/core/tuning.js", "src/ui/kit.js", "src/core/a4Faint.js", "src/ui/a4FaintWorker.js", "src/ui/a4FaintSearch.js", "src/ui/exposureGuard.js", "src/ui/navStack.js", "src/ui/navTrail.js", "src/ui/sessionAsk.js", "src/core/newSession.js", "src/tests/height/heightCamera.js", "src/tests/height/heightReady.js", "src/tests/height/wallFoot.js", "src/tests/height/wallTurn.js", "src/tests/height/heightReread.js", "src/ui/heightReader.js", "src/ui/busyScreen.js", "src/ui/pickList.js", "src/ui/motion/index.js", "src/ui/motion/tokens.js", "src/ui/motion/start.js", "src/ui/motion/press.js", "src/ui/motion/leave.js", "src/ui/motion/patch.js", "src/ui/motion/pages.js", "src/ui/motion/css.js", "src/tests/height/heightLines.js", "src/tests/height/heightHead.js", "src/tests/height/sheetShape.js", "src/tests/height/heightShot.js", "src/tests/situps/situpsPage.js", "src/tests/throw/throwPage.js", "src/tests/throw/throwSetup.js", "src/tests/bjump/bjumpPage.js", "src/tests/bjump/bjumpSetup.js", "src/tests/reach/reachPage.js", "src/tests/reach/reachSetup.js", "src/tests/reach/reachRun.js", "src/tests/reach/reachRead.js", "src/tests/throw/throwPage.js", "src/tests/throw/throwSetup.js", "src/tests/bjump/bjumpPage.js", "src/tests/bjump/bjumpSetup.js", "src/tests/reach/reachPage.js", "src/tests/reach/reachSetup.js", "src/tests/situps/situpsSetup.js", "src/tests/situps/situpsLive.js", "src/ui/homePage.js", "src/ui/sessionPage.js", "src/ui/settingsPage.js", "src/ui/athletesPage.js", "src/ui/pagesCss.js", "src/ui/resultSheet.js"
];
const VENDOR = [
  "vendor/mediapipe/vision_bundle.mjs",
  "vendor/mediapipe/wasm/vision_wasm_internal.js",
  "vendor/mediapipe/wasm/vision_wasm_internal.wasm",
  "vendor/mediapipe/wasm/vision_wasm_nosimd_internal.js",
  "vendor/mediapipe/wasm/vision_wasm_nosimd_internal.wasm",
  "models/pose_landmarker_full.task",
  "models/pose_landmarker_lite.task"
];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // A missing vendor file (fetch_vendor.py not run yet) must not stop the app itself from being cached.
    const notCached = [];
    await Promise.all([...SHELL, ...MODULES, ...VENDOR].map(u => c.add(new Request(u, { cache: "reload" })).catch(err => { notCached.push(u + " (" + (err && err.message) + ")"); return null; })));
    // The page's own offline check (checkOfflineReady) tells the assessor when a file is missing; this leaves a trace for a developer.
    if (notCached.length) console.warn("sw: not cached:", notCached.join(", "));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.method === "HEAD") { e.respondWith(caches.match(req, { ignoreMethod: true, ignoreSearch: true }).then(r => r || fetch(req))); return; }
  if (req.method !== "GET") return;
  // The page and the app's own modules (src/...js) are asked for first from the network (the app's own files, so it is instant) and kept as the offline copy: a changed
  // module is never hidden by an old cached one when the cache name was not raised. Large vendor files and models stay cache-first.
  const shell = req.mode === "navigate" || url.pathname.endsWith("/index.html") || url.pathname.endsWith("/") || /\/src\/.+\.js$/.test(url.pathname);
  if (shell) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(async () => (await caches.match(req, { ignoreSearch: true })) || (await caches.match("index.html")) || (await caches.match("./"))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
