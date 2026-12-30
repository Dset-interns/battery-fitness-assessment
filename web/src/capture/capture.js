// @ts-nocheck
// One recording from opening the camera to the end: makes `cap`, which holds all it knows.
import { nav, openManual } from "../app/navigation.js";
import { render } from "../app/render.js";
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import { VW } from "../app/view.js";
import { newAthleteCrop } from "../camera/athleteCrop.js";
import { rig } from "../camera/rig.js";
import { rules } from "../protocol/active.js";
import { permittedAttempts } from "../protocol/profiles.js";
import { t } from "../shared/i18n.js";
import { newThrowGuide } from "../tests/ball-throw/guide.js";
import { BATTERY_TESTS, LANDSCAPE_TESTS, TKEY, canManual, dT } from "../tests/batteryTests.js";
import { newBroadGuide } from "../tests/broad-jump/guide.js";
import { bindGroundHandle } from "../tests/height/groundLine.js";
import { prepareHeight } from "../tests/height/live.js";
import { hasNewCameraScreens } from "../tests/shared/setupSheet.js";
import { newJumpRun } from "../tests/vertical-jump/run.js";
import { barH, esc } from "../ui/parts/html.js";
import { ICON } from "../ui/parts/kit.js";
import { bindDeclarations } from "./declarations.js";
import { prepareHud } from "./hud.js";
import { bindRecord } from "./recorder.js";
import { drawCaptureScreen, findCaptureParts } from "./screen.js";
import { bindCameraButtons, bindPanelButtons, bindSetupPanel, bindStart } from "./setupPanel.js";
import { prepareFrames, startStream } from "./stream.js";
import { bindLineButtons } from "./trackLines.js";

/**
 * Everything one recording knows, from the open camera to the stored result. Returns null when the camera could
 * not be opened: that page is drawn instead.
 */
function newCapture(root) {
  const cap = { root };

  cap.athlete = state.athletes.find(a => a.id === state.selectedAthleteId) || state.athletes[0];
  cap.test = BATTERY_TESTS.find(x => x.key === state.selectedTestKey) || BATTERY_TESTS[0];
  // the attempts the rules in force allow for this test (KHOJ; the page keeps no count)
  cap.permittedN = permittedAttempts(rules(cap.athlete), cap.test.key).count;
  if (VW.capFail) {
    const d = VW.capFail === "denied";
    cap.root.innerHTML = `<div class="scr pg sn">${barH(state.lang === "hi" ? cap.test.nameHi : cap.test.nameEn, esc(cap.athlete.name))}
 <main class="main" style="gap:14px;padding-top:32px"><span style="color:var(--k-grey)">${ICON.camOff}</span><h2 style="font-size:var(--t-xl);line-height:1.25;font-weight:600">${d ? t("Camera access is off", "कैमरा एक्सेस बंद है") : t("No camera found", "कैमरा नहीं मिला")}</h2><p class="sub" style="font-size:var(--t-m)">${d ? t("To measure with AI, allow the camera for this app.", "AI से मापने के लिए इस ऐप को कैमरा अनुमति दें।") : t("You can still enter results measured with a tape or stopwatch. They will be marked Manual.", "टेप या स्टॉपवॉच से मापे परिणाम फिर भी दर्ज कर सकते हैं। वे मैन्युअल चिह्नित होंगे।")}</p>
 ${d ? `<div class="note">${ICON.info}<span>${t("iPhone: Settings › Safari › Camera › Allow. Android: Site settings › Camera › Allow.", "iPhone: Settings › Safari › Camera › Allow। Android: Site settings › Camera › Allow।")}</span></div>` : ""}</main>
 <div class="k-bar k-fix k-duo" style="flex-direction:column;gap:4px">${d ? `<button class="k-btn k-main" id="btnCamRetry">${t("Try again", "फिर कोशिश करें")}</button>` : ""}<button class="k-btn ${d ? "k-link" : "k-main"}" id="btnCamManual">${canManual(dT(TKEY[cap.test.key])) ? t("Enter result manually", "परिणाम मैन्युअल दर्ज करें") : t("Back to the test", "टेस्ट पर वापस")}</button></div></div>`;
    document.getElementById("btnCamManual").onclick = () => {
      VW.capFail = null;
      if (canManual(dT(TKEY[cap.test.key]))) openManual(cap.athlete.id, cap.test.key, "cell");
      else nav("cell");
    };
    const rb = document.getElementById("btnCamRetry");
    if (rb)
      rb.onclick = () => {
        VW.capFail = null;
        render();
      };
    return;
  }
  rig.captureElapsed = 0;
  cap.recordedFrames = [];
  cap.fps = 30;
  cap.isRecording = false;
  cap.finishedOnce = false; // the attempt is scored once, whichever of timer, Stop button or auto-stop gets there first
  cap.rr = /** @type {ReturnType<typeof newReachRun>|null} */ (null);
  cap.rrLens = 0; // sit and reach: the guide of this recording and its pictures; the focal length in px
  // Sit-ups: the counter state of this recording (the same machine scores the result), created at "go"
  cap.liveSit = null;
  cap.recStartedAt = 0; // performance.now() when the recording began, for the length the limits are checked against
  // Sit-ups: { phase: lie|ready|go, guide, lock, lying, cam, goPending, goMs, lastT, flash, flashAt, ctx,
  // windowSec } for the screen, the cues and the reading afterwards
  cap.sitUi = null;
  // Sit-ups, DEBUG BUILDS ONLY: { mod, rows } the angle trace of this attempt; stays null in a release build (the
  // module is not shipped)
  cap.sitTrace = null;
  cap.recorder = null;
  cap.recKey = null;
  cap.recMeta = null;
  cap.chunkN = 0;
  cap.memChunks = [];
  cap.pendingSaves = [];
  // the recording in progress: its key, what the journal says, the pieces (in memory and, one per second, on disk)
  cap.recMime = "";
  // the position request of this recording (only with the person's consent to location): a promise, read when the
  // recording ends
  cap.positionAsked = null;
  cap.take = null;
  // the continuity evidence of the recording in progress, and the handle that removes its listeners
  // (src/integrity/continuity.js)
  cap.takeWatch = null;
  // room for one attempt (src/protocol/storage.js)
  cap.storageSt = { state: "unknown", freeBytes: null, needBytes: null };
  cap.supportsCalib = cap.test.key === "height";
  cap.isSprint =
    LANDSCAPE_TESTS.includes(cap.test.key) && cap.test.key !== "broad_jump" && cap.test.key !== "medicine_ball_throw";
  cap.isShuttle = cap.test.key === "shuttle_run";
  cap.isEndurance = cap.test.key === "endurance_run";
  cap.isBall = cap.test.key === "medicine_ball_throw";
  // the set-up, sheet-marking and recording screens in the shared new look (src/tests/shared/setupSheet.js)
  cap.newCam = hasNewCameraScreens(cap.test.key);
  // read from still pictures after the recording (src/tests/sit-reach/read.js)
  cap.isReach = cap.test.key === "sit_and_reach";
  // read from pictures after the recording (src/tests/broad-jump/read.js): the app draws both lines, nothing is
  // set by hand
  cap.isBroad = cap.test.key === "broad_jump";
  // takes its scale from the sheet only; both jumps take their size from the athlete's height
  cap.liveRef = cap.test.key === "height";
  if (cap.test.key === "vertical_jump" && state.calib && state.calib.vertical_jump) {
    delete state.calib.vertical_jump;
    persist();
  }
  if (cap.isBroad && state.calib && state.calib.broad_jump) {
    delete state.calib.broad_jump;
    persist();
  } // a sheet saved by an earlier version is not used any more
  if (cap.isBall && state.trackLines && state.trackLines.medicine_ball_throw) {
    delete state.trackLines.medicine_ball_throw;
    persist();
    // the tapped line and marker of an earlier version; the throw is read from the recording now
    // (src/tests/ball-throw/read.js)
  }
  // the finish is read from the torso with the pose (C48)
  cap.torsoFinish = cap.test.key === "sprint_30m" || cap.test.key === "shuttle_run";
  cap.poseForFinish = false; // the pose model has run once and may be read near the finish line
  cap.finishPoseLoaded = false;
  cap.finishPoseSawPerson = false;
  cap.finishPoseWarmAt = -Infinity; // see warmFinishPose
  // shuttle: lengths seen so far, from the live analysis (the pose is read only on the last run)
  cap.shuttleLengths = 0;
  cap.sprintSet = null;
  cap.sprintPrev = null;
  cap.sprintLastHud = 0;
  cap.enduranceLive = null;
  // docs/development/TUNABLES.md: how often the jump tests read the camera frame to find its shift (it costs as much
  // as the pose model)
  cap.ALIGN_EVERY_N_FRAMES = 3;
  cap.lastAlign = null;
  cap.alignCount = 0;
  // ---- Vertical jump: the guided steps (src/tests/vertical-jump/guide.js) run on the raw body points while
  // recording; none
  // of this feeds the scoring ----
  cap.jgTiltOn = null; // the tilt listener of the recording in progress
  cap.run = newJumpRun(0);
  cap.jgLastPhase = "";
  cap.jgLens = 0;
  cap.jgAudio = /** @type {AudioContext|null} */ (null);
  // run: the guide of this recording, its times, its log and the phone's tilt (src/tests/vertical-jump/run.js)
  cap.jgCount = 0;
  // The other camera tests have no guided steps: the full-screen camera shows the test's name, the same calm
  // status line and the elapsed time, and the same two round buttons.
  cap.ovObs = [];
  // The broad jump's guide (src/tests/broad-jump/guide.js): the same screen as the vertical jump's, with its own steps.
  cap.bg = newBroadGuide();
  cap.bgStands = /** @type {number[]} */ ([]);
  cap.bgPhases = /** @type {Array<[string, number]>} */ ([]);
  cap.bjCam = /** @type {ReturnType<typeof bjCameraNow>} */ (null);
  cap.bjLive = /** @type {ReturnType<typeof newBroadLive>|null} */ (null);
  cap.bgClock = 0;
  // bgClock: the camera's frame time minus the page's time (on Android they are far apart; in a desktop browser
  // they are not); bgDoneAt: when the guide said done
  cap.bgDoneAt = Infinity;
  // The ball throw's guide (src/tests/ball-throw/guide.js), on the same screen. It says what to do next and about when
  // the ball was let go; the throw itself is read from the recording.
  cap.tg = newThrowGuide();
  cap.tgCrop = newAthleteCrop();
  cap.tgStand = /** @type {number|null} */ (null);
  // the end of the stand (frame time), and where the athlete stood
  cap.tgSquare = /** @type {{x: number, y: number, side: number, w: number}|null} */ (null);
  // ---- After the recording: the clip is read again, every frame, side-on, and measured
  // (src/tests/vertical-jump/analysis.js). The live scoring of this test is kept as the fallback. ----
  cap.analysing = false;
  cap.jgShot = /** @type {{blob: Blob, sum: Record<string, any>}|null} */ (null);
  // Broad jump: both lines are read from the recording (src/tests/broad-jump/read.js); the live pass only judged
  // the fouls.
  cap.bjShot = /** @type {{blob: Blob, sum: Record<string, any>}|null} */ (null);
  cap.poseRef = null; // jump tests: the first recorded frame, which later frames are aligned to
  cap.sprRef = null;
  cap.sprLast = null; // reference frame (saved with the lines) and the latest frame, for a hand-held phone
  cap.frameW = 0;
  cap.frameH = 0;
  return cap;
}

export function renderCapture(root) {
  const cap = newCapture(root);
  if (!cap) return;
  drawCaptureScreen(cap);
  findCaptureParts(cap);
  bindDeclarations(cap);
  prepareHeight(cap);
  bindLineButtons(cap);
  prepareFrames(cap);
  bindGroundHandle(cap);
  prepareHud(cap);
  bindCameraButtons(cap);
  bindStart(cap);
  bindSetupPanel(cap);
  bindPanelButtons(cap);
  bindRecord(cap);
  startStream(cap);
}
