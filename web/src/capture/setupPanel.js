// @ts-nocheck
// The buttons of the camera set-up panel.
import { nav } from "../app/navigation.js";
import { state } from "../app/state.js";
import { rig } from "../camera/rig.js";
import { stopCamera } from "../camera/stopCamera.js";
import { cameraPitchUp } from "../camera/tilt.js";
import { logEvent } from "../shared/log.js";
import { throwKg } from "../tests/ball-throw/live.js";
import { bindThrowSetup } from "../tests/ball-throw/setup.js";
import { bindBjumpSetup, broadLeans } from "../tests/broad-jump/setup.js";
import { refHeightInfo } from "../tests/shared/athleteHeight.js";
import { bindRowsSetup } from "../tests/shared/rowsSetup.js";
import { bindReachSetup } from "../tests/sit-reach/setup.js";
import { bindSitupsSetup, situpsSetupHtml } from "../tests/sit-ups/setup.js";
import { jgEnd } from "../tests/vertical-jump/live.js";
import { bindJumpSetup, jumpLeans, jumpSetupHtml } from "../tests/vertical-jump/setup.js";
import { switchPicture } from "../ui/motion/press.js";
import { camNote, declNodes, declOk, linesOk, readyOk, syncDecl } from "./declarations.js";
import { bindHeightPanel } from "./heightSetupPanel.js";
import { cancelRecording } from "./recorder.js";
import { bjCameraNow } from "./scale.js";
import { startStream } from "./stream.js";
import { refreshSprintStatus, trackL } from "./trackLines.js";

export function bindCameraButtons(cap) {
  document.getElementById("btnCancelCam").onclick = () => {
    cancelRecording(cap);
    jgEnd(cap);
    stopCamera();
    nav("cell");
  };
  document.getElementById("btnFlipCam").onclick = () => {
    rig.facingMode = rig.facingMode === "environment" ? "user" : "environment";
    switchPicture(/** @type {HTMLVideoElement|null} */ (document.getElementById("camVideo")));
    startStream(cap);
  };
}

export function bindStart(cap) {
  // Start capture opens the full-screen camera; the round button there starts the recording. Nothing records
  // before that.
  cap.startCapBtn = document.getElementById("btnStartCapture");
  cap.wrapEl = document.querySelector(".cam-wrap");
  if (cap.startCapBtn) {
    cap.startCapBtn.onclick = () => {
      if (!readyOk(cap)) {
        syncDecl(cap);
        const c = document.getElementById("declCard");
        if (c) c.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      window.scrollTo(0, 0);
      cap.wrapEl.classList.add("rd");
      document.body.style.overflow = "hidden";
    };
  }
}

/** What every set-up screen does. */
const commonActions = cap => ({
  lang: state.lang,
  onBack: () => document.getElementById("btnCancelCam")?.click(),
  onFlip: () => {
    /** @type {HTMLElement} */ (document.getElementById("btnFlipCam")).click();
    logEvent("info", "CAMERA_SWITCHED", { facing: rig.facingMode });
  },
  onFind: () => {},
  onAdjust: () => {},
  onDone: () => cap.startCapBtn?.click(),
  declNodes: declNodes(cap),
});

/** What every set-up screen but the height's shows: nothing is searched for in the picture. */
const commonState = cap => ({
  a4: "finding",
  ground: "none",
  declNeeded: !declOk(cap),
  ready: readyOk(cap),
  note: camNote(cap),
});

/** The rows of the tests that need the athlete's height; `rows` gets whether Test 1 gave it. */
function withHeight(cap, rows) {
  const h = refHeightInfo(cap.athlete);
  return { ...commonState(cap), rows: rows(h.fromTest1), heightCm: h.fromTest1 ? h.cm : null };
}

/** Not ready while the phone leans too much. */
const unlessLeaning = (leans, s) => ({ ...s, problem: leans ? "phone" : null, ready: s.ready && !leans });

function bindJumpPanel(cap, common) {
  cap.wrapEl.insertAdjacentHTML("beforeend", jumpSetupHtml(state.lang));
  return bindJumpSetup(document, {
    ...common,
    open: true,
    state: () =>
      unlessLeaning(
        jumpLeans(cameraPitchUp()),
        withHeight(cap, known => ({ vjView: false, vjHeight: known })),
      ),
  });
}

function bindSitUpsPanel(cap, common) {
  cap.wrapEl.insertAdjacentHTML("beforeend", situpsSetupHtml(state.lang));
  return bindSitupsSetup(document, { ...common, state: () => commonState(cap) }); // reminders only
}

function bindBroadPanel(cap, common) {
  return bindBjumpSetup(document, {
    ...common,
    open: true,
    state: () =>
      unlessLeaning(
        broadLeans(bjCameraNow(cap)),
        withHeight(cap, known => ({ bjView: false, bjHeight: known })),
      ),
  });
}

function bindThrowPanel(cap, common) {
  return bindThrowSetup(document, {
    ...common,
    open: true,
    state: () => {
      const kg = throwKg(cap);
      const s = withHeight(cap, known => ({ btView: false, btHeight: known, btBall: kg !== null }));
      return { ...unlessLeaning(broadLeans(bjCameraNow(cap)), s), ballKg: kg };
    },
  });
}

function bindReachPanel(cap, common) {
  return bindReachSetup(document, {
    ...common,
    open: true,
    state: () => withHeight(cap, known => ({ srView: false, srHeight: known })),
  });
}

/** The tests with lines to mark. */
function bindLinesPanel(cap, common) {
  return bindRowsSetup(document, cap.rowsCfg, {
    ...common,
    open: !linesOk(cap),
    state: () => {
      const L = trackL(cap) || {};
      const first = L.startX != null || L.lineX != null;
      const second = L.finishX != null || L.refX != null;
      return {
        ...commonState(cap),
        linesOk: linesOk(cap),
        rows: { btnSetStart: first, btnSetFinish: second },
        tapping: cap.sprintSet === "start" ? "btnSetStart" : cap.sprintSet ? "btnSetFinish" : null,
      };
    },
    onBack: () => {
      if (!cap.sprintSet) return common.onBack();
      cap.sprintSet = null; // while a line is waited for, back only gives that up
      cap.canvasEl.style.pointerEvents = "none";
      refreshSprintStatus(cap);
    },
  });
}

const PANELS = {
  height: bindHeightPanel,
  vertical_jump: bindJumpPanel,
  sit_ups: bindSitUpsPanel,
  sit_and_reach: bindReachPanel,
};

function panelOf(cap) {
  if (cap.isBroad) return bindBroadPanel;
  if (cap.isBall) return bindThrowPanel;
  return PANELS[cap.test.key] || (cap.rowsCfg ? bindLinesPanel : null);
}

/** The camera fills the screen and the test's own set-up sheet lies over it. */
export function bindSetupPanel(cap) {
  const bind = panelOf(cap);
  if (!bind || !cap.wrapEl) return;
  cap.wrapEl.classList.add("hs");
  cap.hsUi = bind(cap, commonActions(cap));
}

export function bindPanelButtons(cap) {
  const jrCancelBtn = document.getElementById("jrCancel");
  const jrGoBtn = document.getElementById("jrGo");
  if (jrCancelBtn) jrCancelBtn.onclick = () => exitReady(cap);
  if (jrGoBtn)
    jrGoBtn.onclick = () => {
      if (cap.btnRec.disabled) {
        exitReady(cap);
        syncDecl(cap);
        return;
      }
      cap.btnRec.click();
    };
  const jgCancelBtn = document.getElementById("jgCancel");
  // stops the recording, throws it away, counts nothing and leaves the camera
  if (jgCancelBtn) jgCancelBtn.onclick = () => document.getElementById("btnCancelCam").click();
  const jgStopBtn = document.getElementById("jgStop");
  if (jgStopBtn)
    jgStopBtn.onclick = () => {
      if (!cap.btnRec.disabled) cap.btnRec.click();
    };
}

function exitReady(cap) {
  if (cap.wrapEl) cap.wrapEl.classList.remove("rd");
  document.body.style.overflow = "";
}
