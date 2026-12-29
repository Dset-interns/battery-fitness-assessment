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
const CACHE = "bfa-shell-v135";
const SHELL = [
  "./",
  "index.html",
  "styles/tokens.css",
  "styles/base.css",
  "styles/layout.css",
  "styles/capture.css",
  "styles/print.css",
  "styles/splash.css",
  "styles/kit.css",
  "styles/pages.css",
  "styles/test-page.css",
  "styles/setup-sheet.css",
  "styles/weight.css",
  "styles/vertical-jump.css",
  "styles/test-drawings.css",
  "styles/rows-setup.css",
  "styles/sit-ups.css",
  "styles/home.css",
  "styles/session.css",
  "styles/athletes.css",
  "styles/lists.css",
  "styles/pick-list.css",
  "styles/motion.css",
  "styles/picture-viewer.css",
  "manifest.json",
  "sai-logo.png",
  "dset_logo.png",
  "apple-touch-icon.png",
  "a4_marker.html",
];
// The measurement modules the page imports (web/src). tests/project/build_files.test.js fails if one is missing here.
const MODULES = [
  "src/app/actions.js",
  "src/app/athleteEdit.js",
  "src/app/buildId.js",
  "src/app/buildInfo.js",
  "src/app/main.js",
  "src/app/navStack.js",
  "src/app/navTrail.js",
  "src/app/navigation.js",
  "src/app/offline.js",
  "src/app/recover.js",
  "src/app/render.js",
  "src/app/roster.js",
  "src/app/save.js",
  "src/app/screens.js",
  "src/app/state.js",
  "src/app/systemBars.js",
  "src/app/tuning.js",
  "src/app/view.js",
  "src/camera/athleteCrop.js",
  "src/camera/camExposure.js",
  "src/camera/camTurn.js",
  "src/camera/camWorld.js",
  "src/camera/clipReader.js",
  "src/camera/exposureGuard.js",
  "src/camera/gyroShift.js",
  "src/camera/mp4Frames.js",
  "src/camera/readPictures.js",
  "src/camera/rig.js",
  "src/camera/stopCamera.js",
  "src/camera/tilt.js",
  "src/capture/analysis.js",
  "src/capture/attemptResult.js",
  "src/capture/capture.js",
  "src/capture/declarations.js",
  "src/capture/drawing.js",
  "src/capture/evaluateFrame.js",
  "src/capture/hud.js",
  "src/capture/onFrame.js",
  "src/capture/recorder.js",
  "src/capture/scale.js",
  "src/capture/scalePicker.js",
  "src/capture/scoreAndSave.js",
  "src/capture/screen.js",
  "src/capture/setupPanel.js",
  "src/capture/stream.js",
  "src/capture/takeWatch.js",
  "src/capture/trackLines.js",
  "src/capture/videoCheck.js",
  "src/integrity/cameraSource.js",
  "src/integrity/continuity.js",
  "src/integrity/declaration.js",
  "src/integrity/gps.js",
  "src/integrity/position.js",
  "src/integrity/sha256.js",
  "src/integrity/signer.js",
  "src/protocol/active.js",
  "src/protocol/jumpRules.js",
  "src/protocol/limits.js",
  "src/protocol/profiles.js",
  "src/protocol/rejections.js",
  "src/protocol/retake.js",
  "src/protocol/sitReach.js",
  "src/protocol/storage.js",
  "src/protocol/videoQuality.js",
  "src/report/bmiScale.js",
  "src/report/exportPdf.js",
  "src/report/legs.js",
  "src/report/pageSvg.js",
  "src/report/pdf.js",
  "src/report/pilotCsv.js",
  "src/report/printPages.js",
  "src/report/saveFile.js",
  "src/report/syncText.js",
  "src/scoring/attempts.js",
  "src/scoring/bands.js",
  "src/scoring/best.js",
  "src/scoring/confidence.js",
  "src/scoring/confidenceMeter.js",
  "src/scoring/lastRecorded.js",
  "src/scoring/newSession.js",
  "src/scoring/reasons.js",
  "src/scoring/rejected.js",
  "src/shared/dates.js",
  "src/shared/format.js",
  "src/shared/geometry.js",
  "src/shared/i18n.js",
  "src/shared/log.js",
  "src/shared/numeric.js",
  "src/shared/result.js",
  "src/storage/attemptStore.js",
  "src/storage/migrate.js",
  "src/storage/stateSave.js",
  "src/storage/videoStore.js",
  "src/sync/attemptRows.js",
  "src/sync/backoff.js",
  "src/sync/fingerprint.js",
  "src/sync/mediaItems.js",
  "src/sync/queue.js",
  "src/sync/refusals.js",
  "src/sync/removal.js",
  "src/sync/runner.js",
  "src/sync/schedule.js",
  "src/sync/serverUrl.js",
  "src/sync/syncCard.js",
  "src/sync/syncNow.js",
  "src/sync/uploadPlan.js",
  "src/sync/uploader.js",
  "src/tests/ball-throw/analyseLive.js",
  "src/tests/ball-throw/flight3d.js",
  "src/tests/ball-throw/guide.js",
  "src/tests/ball-throw/live.js",
  "src/tests/ball-throw/liveResult.js",
  "src/tests/ball-throw/measure.js",
  "src/tests/ball-throw/movingSpots.js",
  "src/tests/ball-throw/page.js",
  "src/tests/ball-throw/pictures.js",
  "src/tests/ball-throw/read.js",
  "src/tests/ball-throw/result.js",
  "src/tests/ball-throw/setup.js",
  "src/tests/batteryTests.js",
  "src/tests/broad-jump/evaluate.js",
  "src/tests/broad-jump/guide.js",
  "src/tests/broad-jump/live.js",
  "src/tests/broad-jump/liveFouls.js",
  "src/tests/broad-jump/liveResult.js",
  "src/tests/broad-jump/liveTracks.js",
  "src/tests/broad-jump/measure.js",
  "src/tests/broad-jump/page.js",
  "src/tests/broad-jump/pictures.js",
  "src/tests/broad-jump/read.js",
  "src/tests/broad-jump/result.js",
  "src/tests/broad-jump/setup.js",
  "src/tests/cameraTests.js",
  "src/tests/height/evaluate.js",
  "src/tests/height/groundAndSheet.js",
  "src/tests/height/groundLine.js",
  "src/tests/height/guide.js",
  "src/tests/height/headNod.js",
  "src/tests/height/live.js",
  "src/tests/height/measure.js",
  "src/tests/height/page.js",
  "src/tests/height/pictureLines.js",
  "src/tests/height/pictures.js",
  "src/tests/height/read.js",
  "src/tests/height/ready.js",
  "src/tests/height/reread.js",
  "src/tests/height/result.js",
  "src/tests/height/setup.js",
  "src/tests/height/sheetShape.js",
  "src/tests/height/wallFoot.js",
  "src/tests/height/wallTurn.js",
  "src/tests/run-800m/page.js",
  "src/tests/run-800m/result.js",
  "src/tests/run-800m/setup.js",
  "src/tests/shared/athleteHeight.js",
  "src/tests/shared/attemptsPage.js",
  "src/tests/shared/beep.js",
  "src/tests/shared/cues.js",
  "src/tests/shared/finishPose.js",
  "src/tests/shared/frozenPicture.js",
  "src/tests/shared/guideBullets.js",
  "src/tests/shared/heroParts.js",
  "src/tests/shared/linePictures.js",
  "src/tests/shared/measuredHeight.js",
  "src/tests/shared/motionTiming.js",
  "src/tests/shared/outdoors.js",
  "src/tests/shared/phoneLean.js",
  "src/tests/shared/rowsSetup.js",
  "src/tests/shared/runFinish.js",
  "src/tests/shared/setupSheet.js",
  "src/tests/shared/sideOn.js",
  "src/tests/shared/sidePicture.js",
  "src/tests/shared/standingSize.js",
  "src/tests/shared/testPage.js",
  "src/tests/shuttle/page.js",
  "src/tests/shuttle/result.js",
  "src/tests/shuttle/setup.js",
  "src/tests/sit-reach/evaluate.js",
  "src/tests/sit-reach/fingertip.js",
  "src/tests/sit-reach/guide.js",
  "src/tests/sit-reach/handAndHeels.js",
  "src/tests/sit-reach/live.js",
  "src/tests/sit-reach/measure.js",
  "src/tests/sit-reach/page.js",
  "src/tests/sit-reach/read.js",
  "src/tests/sit-reach/result.js",
  "src/tests/sit-reach/setup.js",
  "src/tests/sit-ups/counter.js",
  "src/tests/sit-ups/guide.js",
  "src/tests/sit-ups/judge.js",
  "src/tests/sit-ups/live.js",
  "src/tests/sit-ups/liveCues.js",
  "src/tests/sit-ups/liveWords.js",
  "src/tests/sit-ups/measure.js",
  "src/tests/sit-ups/page.js",
  "src/tests/sit-ups/pictures.js",
  "src/tests/sit-ups/read.js",
  "src/tests/sit-ups/result.js",
  "src/tests/sit-ups/secondCount.js",
  "src/tests/sit-ups/setup.js",
  "src/tests/sit-ups/traceGate.js",
  "src/tests/sprint-30m/page.js",
  "src/tests/sprint-30m/result.js",
  "src/tests/sprint-30m/setup.js",
  "src/tests/testGuides.js",
  "src/tests/vertical-jump/airTime.js",
  "src/tests/vertical-jump/analysis.js",
  "src/tests/vertical-jump/checklist.js",
  "src/tests/vertical-jump/frame.js",
  "src/tests/vertical-jump/guide.js",
  "src/tests/vertical-jump/live.js",
  "src/tests/vertical-jump/measure.js",
  "src/tests/vertical-jump/overlay.js",
  "src/tests/vertical-jump/page.js",
  "src/tests/vertical-jump/pictures.js",
  "src/tests/vertical-jump/read.js",
  "src/tests/vertical-jump/result.js",
  "src/tests/vertical-jump/run.js",
  "src/tests/vertical-jump/setup.js",
  "src/tests/vertical-jump/trace.js",
  "src/tests/weight/entry.js",
  "src/tests/weight/page.js",
  "src/ui/motion/index.js",
  "src/ui/motion/leave.js",
  "src/ui/motion/pages.js",
  "src/ui/motion/patch.js",
  "src/ui/motion/press.js",
  "src/ui/motion/start.js",
  "src/ui/motion/tokens.js",
  "src/ui/parts/bottomSheet.js",
  "src/ui/parts/busyScreen.js",
  "src/ui/parts/edgeColours.js",
  "src/ui/parts/html.js",
  "src/ui/parts/kit.js",
  "src/ui/parts/meterView.js",
  "src/ui/parts/pickList.js",
  "src/ui/parts/resultSheet.js",
  "src/ui/parts/resultView.js",
  "src/ui/parts/values.js",
  "src/ui/screens/about.js",
  "src/ui/screens/aboutPage.js",
  "src/ui/screens/athletes.js",
  "src/ui/screens/athletesPage.js",
  "src/ui/screens/consent.js",
  "src/ui/screens/home.js",
  "src/ui/screens/homePage.js",
  "src/ui/screens/login.js",
  "src/ui/screens/manualEntry.js",
  "src/ui/screens/pictureViewer.js",
  "src/ui/screens/register.js",
  "src/ui/screens/report.js",
  "src/ui/screens/reports.js",
  "src/ui/screens/roster.js",
  "src/ui/screens/saved.js",
  "src/ui/screens/session.js",
  "src/ui/screens/sessionAsk.js",
  "src/ui/screens/sessionPage.js",
  "src/ui/screens/settings.js",
  "src/ui/screens/settingsPage.js",
  "src/ui/screens/testAttempts.js",
  "src/ui/texts.js",
  "src/vision/bgShift.js",
  "src/vision/bodyMask.js",
  "src/vision/bodyOutline.js",
  "src/vision/bodyScale.js",
  "src/vision/calibration.js",
  "src/vision/frameMotion.js",
  "src/vision/groundPlane.js",
  "src/vision/heightVertex.js",
  "src/vision/landmarkSmoother.js",
  "src/vision/modelManifest.js",
  "src/vision/modelVerify.js",
  "src/vision/poseModel.js",
  "src/vision/poseOptions.js",
  "src/vision/ray.js",
  "src/vision/scaleInUse.js",
  "src/vision/sheet/a4Detect.js",
  "src/vision/sheet/a4Faint.js",
  "src/vision/sheet/a4FaintSearch.js",
  "src/vision/sheet/a4FaintWorker.js",
  "src/vision/sheet/a4Find.js",
  "src/vision/sheet/levelScale.js",
  "src/vision/sheet/liveA4.js",
  "src/vision/sheet/scalePick.js",
  "src/vision/upright.js",
];
const VENDOR = [
  "vendor/mediapipe/vision_bundle.mjs",
  "vendor/mediapipe/wasm/vision_wasm_internal.js",
  "vendor/mediapipe/wasm/vision_wasm_internal.wasm",
  "vendor/mediapipe/wasm/vision_wasm_nosimd_internal.js",
  "vendor/mediapipe/wasm/vision_wasm_nosimd_internal.wasm",
  "models/pose_landmarker_full.task",
  "models/pose_landmarker_lite.task",
];

self.addEventListener("install", e => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(CACHE);
      // A missing vendor file (fetch_vendor.py not run yet) must not stop the app itself from being cached.
      const notCached = [];
      await Promise.all(
        [...SHELL, ...MODULES, ...VENDOR].map(u =>
          c.add(new Request(u, { cache: "reload" })).catch(err => {
            notCached.push(u + " (" + (err && err.message) + ")");
            return null;
          }),
        ),
      );
      // The page's own offline check (checkOfflineReady) tells the assessor when a file is missing; this leaves a trace for a developer.
      if (notCached.length) console.warn("sw: not cached:", notCached.join(", "));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", e => {
  const req = e.request,
    url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.method === "HEAD") {
    e.respondWith(caches.match(req, { ignoreMethod: true, ignoreSearch: true }).then(r => r || fetch(req)));
    return;
  }
  if (req.method !== "GET") return;
  // The page and the app's own modules (src/...js) are asked for first from the network (the app's own files, so it is instant) and kept as the offline copy: a changed
  // module is never hidden by an old cached one when the cache name was not raised. Large vendor files and models stay cache-first.
  const shell =
    req.mode === "navigate" ||
    url.pathname.endsWith("/index.html") ||
    url.pathname.endsWith("/") ||
    /\/src\/.+\.js$/.test(url.pathname);
  if (shell) {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy));
          }
          return res;
        })
        .catch(
          async () =>
            (await caches.match(req, { ignoreSearch: true })) ||
            (await caches.match("index.html")) ||
            (await caches.match("./")),
        ),
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      hit =>
        hit ||
        fetch(req).then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
