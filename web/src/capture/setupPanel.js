// @ts-nocheck
// The buttons of the camera set-up panel.
import { nav } from "../app/navigation.js";
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import { TUNE_DEFAULTS, TUNE_FIELDS, TUNE_KEY, readTuning, tuningChanges } from "../app/tuning.js";
import { rig } from "../camera/rig.js";
import { stopCamera } from "../camera/stopCamera.js";
import { cameraPitchUp } from "../camera/tilt.js";
import { errText, logEvent } from "../shared/log.js";
import { throwKg } from "../tests/ball-throw/live.js";
import { bindThrowSetup } from "../tests/ball-throw/setup.js";
import { bindBjumpSetup, broadLeans } from "../tests/broad-jump/setup.js";
import { _wallFoot, faintSearch, groundNow } from "../tests/height/evaluate.js";
import { setupProblem } from "../tests/height/groundAndSheet.js";
import { a4InView } from "../tests/height/live.js";
import { tiltWords } from "../tests/height/pictureLines.js";
import { TURN_GREEN_CM, TURN_MAX_CM } from "../tests/height/reread.js";
import { bindHeightSetup, heightSetupHtml } from "../tests/height/setup.js";
import { refHeightInfo } from "../tests/shared/athleteHeight.js";
import { bindRowsSetup } from "../tests/shared/rowsSetup.js";
import { bindReachSetup } from "../tests/sit-reach/setup.js";
import { bindSitupsSetup, situpsSetupHtml } from "../tests/sit-ups/setup.js";
import { jgEnd } from "../tests/vertical-jump/live.js";
import { bindJumpSetup, jumpLeans, jumpSetupHtml } from "../tests/vertical-jump/setup.js";
import { switchPicture } from "../ui/motion/press.js";
import { calibMoved, getCalib, isA4Scale } from "../vision/scaleInUse.js";
import { freshState as liveFresh } from "../vision/sheet/liveA4.js";
import { camNote, declNodes, declOk, linesOk, readyOk, syncDecl } from "./declarations.js";
import { discardRecording } from "./recorder.js";
import { bjCameraNow, phoneTilt, turnNow } from "./scale.js";
import { openScalePicker } from "./scalePicker.js";
import { guardExposure, startStream } from "./stream.js";
import { unwatchTake } from "./takeWatch.js";
import { refreshSprintStatus, trackL } from "./trackLines.js";

export function bindCameraButtons(cap) {
  document.getElementById("btnCancelCam").onclick = () => {
    const rec = cap.recorder;
    cap.recorder = null;
    if (rec && rec.state !== "inactive") {
      rec.ondataavailable = null;
      try {
        rec.stop();
      } catch (e) {
        logEvent("warn", "RECORDER_STOP_FAILED", { message: errText(e) });
      }
    }
    cap.isRecording = false;
    cap.finishedOnce = true;
    unwatchTake(cap);
    cap.take = null;
    discardRecording(cap);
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

export function bindSetupPanel(cap) {
  if (cap.test.key === "height" && cap.wrapEl) {
    // the camera set-up screen (owner design E): the camera fills the screen, the sheet and the ground line are
    // found by the app
    cap.wrapEl.classList.add("hs");
    cap.wrapEl.insertAdjacentHTML("beforeend", heightSetupHtml(state.lang));
    cap.hsUi = bindHeightSetup(document, {
      lang: state.lang,
      state: () => {
        const has = !!cap.frameW && isA4Scale(getCalib("height", cap.frameW, cap.frameH));
        const a4 =
          has && !calibMoved.height && a4InView(cap)
            ? "found"
            : !cap.liveSt.lock
              ? "finding"
              : calibMoved.height
                ? "moved"
                : "lost"; // "moved" only after a sheet was locked in this view
        const tl = phoneTilt(cap);
        const tn = a4 === "found" ? turnNow(cap) : null;
        const problem =
          setupProblem({
            pitchUp: tl ? tl.pitchUp : null,
            rollDeg: tl ? tl.roll : null,
            corners: a4 === "found" ? state.calib?.height?.corners : null,
            shape:
              a4 !== "found" && cap._badShape && performance.now() - cap._badShape.at < 3000
                ? cap._badShape.shape
                : null,
          }) || (tn && tn.cm > TURN_MAX_CM ? "turn" : null);
        return {
          a4,
          problem,
          turnTo: tn && tn.cm > TURN_GREEN_CM ? tn.to : null,
          tilt: tiltWords(tl ? tl.pitchUp : null, tl ? tl.roll : null, state.lang),
          ground: groundNow() ? (groundNow().manual ? "manual" : "auto") : "none",
          declNeeded: !declOk(cap),
          ready: a4 === "found" && !problem && readyOk(cap),
          note: camNote(cap),
        };
      },
      onBack: () => document.getElementById("btnCancelCam")?.click(),
      onFlip: () => {
        calibMoved.height = true;
        cap.liveSt = liveFresh();
        _wallFoot.reset();
        cap.liveAt = 0;
        cap.a4Faint = false;
        faintSearch.reset();
        /** @type {HTMLElement} */ (document.getElementById("btnFlipCam")).click();
        logEvent("info", "CAMERA_SWITCHED", { facing: rig.facingMode });
      }, // the sheet is found again with the other camera
      onFind: () => {
        cap.liveSt = liveFresh();
        cap.liveAt = 0;
        cap.a4Faint = false;
        faintSearch.reset();
        logEvent("info", "A4_FIND_AGAIN", {});
      },
      onAdjust: () => openScalePicker(cap),
      onGround: () => {
        if (state.groundLine) {
          delete state.groundLine;
          rig._floorLine = null;
          persist();
        }
      }, // back to the heels
      onDone: () => cap.startCapBtn?.click(),
      declNodes: declNodes(cap),
      tune: {
        // the debug settings (src/app/tuning.js): saved on this phone, used from the next frame
        fields: TUNE_FIELDS,
        defaults: TUNE_DEFAULTS,
        values: () => rig.TUNE,
        onSave: v => {
          try {
            if (v) localStorage.setItem(TUNE_KEY, JSON.stringify(v));
            else localStorage.removeItem(TUNE_KEY);
          } catch (e) {
            logEvent("warn", "TUNING_SAVE_FAILED", { message: errText(e) });
          }
          rig.TUNE = readTuning(v ? JSON.stringify(v) : null);
          logEvent("info", "TUNING_SAVED", tuningChanges(rig.TUNE));
          if (rig.mediaStream) guardExposure(cap);
        },
      },
    });
  }
  if (cap.test.key === "vertical_jump" && cap.wrapEl) {
    // the same set-up screen for the jump (src/tests/vertical-jump/setup.js)
    cap.wrapEl.classList.add("hs");
    cap.wrapEl.insertAdjacentHTML("beforeend", jumpSetupHtml(state.lang));
    cap.hsUi = bindJumpSetup(document, {
      lang: state.lang,
      open: true,
      state: () => {
        const h = refHeightInfo(cap.athlete);
        const leans = jumpLeans(cameraPitchUp());
        return {
          a4: "finding",
          problem: leans ? "phone" : null,
          ground: "none",
          declNeeded: !declOk(cap),
          ready: readyOk(cap) && !leans,
          note: camNote(cap),
          rows: { vjView: false, vjHeight: h.fromTest1 },
          heightCm: h.fromTest1 ? h.cm : null,
        };
      },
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
  }
  if (cap.test.key === "sit_ups" && cap.wrapEl) {
    // the same set-up screen with reminders only: nothing is marked in the picture (src/tests/sit-ups/setup.js)
    cap.wrapEl.classList.add("hs");
    cap.wrapEl.insertAdjacentHTML("beforeend", situpsSetupHtml(state.lang));
    cap.hsUi = bindSitupsSetup(document, {
      lang: state.lang,
      state: () => ({
        a4: "finding",
        ground: "none",
        declNeeded: !declOk(cap),
        ready: readyOk(cap),
        note: camNote(cap),
      }),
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
  }
  if (cap.isBroad && cap.wrapEl) {
    // the same set-up screen with the view and the height (src/tests/broad-jump/setup.js)
    cap.wrapEl.classList.add("hs");
    cap.hsUi = bindBjumpSetup(document, {
      lang: state.lang,
      open: true,
      state: () => {
        const h = refHeightInfo(cap.athlete);
        const leans = broadLeans(bjCameraNow(cap));
        return {
          a4: "finding",
          problem: leans ? "phone" : null,
          ground: "none",
          declNeeded: !declOk(cap),
          ready: readyOk(cap) && !leans,
          note: camNote(cap),
          rows: { bjView: false, bjHeight: h.fromTest1 },
          heightCm: h.fromTest1 ? h.cm : null,
        };
      },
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
  }
  if (cap.isBall && cap.wrapEl) {
    // the same set-up screen with the view, the height and the ball (src/tests/ball-throw/setup.js)
    cap.wrapEl.classList.add("hs");
    cap.hsUi = bindThrowSetup(document, {
      lang: state.lang,
      open: true,
      state: () => {
        const h = refHeightInfo(cap.athlete);
        const leans = broadLeans(bjCameraNow(cap));
        const kg = throwKg(cap);
        return {
          a4: "finding",
          problem: leans ? "phone" : null,
          ground: "none",
          declNeeded: !declOk(cap),
          ready: readyOk(cap) && !leans,
          note: camNote(cap),
          rows: { btView: false, btHeight: h.fromTest1, btBall: kg !== null },
          heightCm: h.fromTest1 ? h.cm : null,
          ballKg: kg,
        };
      },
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
  }
  if (cap.test.key === "sit_and_reach" && cap.wrapEl) {
    // the same set-up screen with the view, the height and the V position (src/tests/sit-reach/setup.js)
    cap.wrapEl.classList.add("hs");
    cap.hsUi = bindReachSetup(document, {
      lang: state.lang,
      open: true,
      state: () => {
        const h = refHeightInfo(cap.athlete);
        return {
          a4: "finding",
          ground: "none",
          declNeeded: !declOk(cap),
          ready: readyOk(cap),
          note: camNote(cap),
          rows: { srView: false, srHeight: h.fromTest1 },
          heightCm: h.fromTest1 ? h.cm : null,
        };
      },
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
  }
  if (cap.rowsCfg && cap.wrapEl) {
    // the tests with lines to mark: the same set-up screen with their own rows
    cap.wrapEl.classList.add("hs");
    cap.hsUi = bindRowsSetup(document, cap.rowsCfg, {
      lang: state.lang,
      open: !linesOk(cap),
      state: () => {
        const L = trackL(cap) || {};
        const first = L.startX != null || L.lineX != null;
        const second = L.finishX != null || L.refX != null;
        return {
          a4: "finding",
          ground: "none",
          declNeeded: !declOk(cap),
          ready: readyOk(cap),
          note: camNote(cap),
          linesOk: linesOk(cap),
          rows: { btnSetStart: first, btnSetFinish: second },
          tapping: cap.sprintSet === "start" ? "btnSetStart" : cap.sprintSet ? "btnSetFinish" : null,
        };
      },
      onBack: () => {
        if (cap.sprintSet) {
          cap.sprintSet = null;
          cap.canvasEl.style.pointerEvents = "none";
          refreshSprintStatus(cap);
          return;
        }
        document.getElementById("btnCancelCam")?.click();
      }, // while a line is waited for, back only gives that up
      onFlip: () => {
        /** @type {HTMLElement} */ (document.getElementById("btnFlipCam")).click();
        logEvent("info", "CAMERA_SWITCHED", { facing: rig.facingMode });
      },
      onFind: () => {},
      onAdjust: () => {},
      onDone: () => cap.startCapBtn?.click(),
      declNodes: declNodes(cap),
    });
  }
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
