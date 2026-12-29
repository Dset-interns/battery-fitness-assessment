// @ts-nocheck
// The camera set-up screen of the height test: the sheet and the ground line are found by the app (owner design E).
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import { TUNE_DEFAULTS, TUNE_FIELDS, TUNE_KEY, readTuning, tuningChanges } from "../app/tuning.js";
import { rig } from "../camera/rig.js";
import { errText, logEvent } from "../shared/log.js";
import { _wallFoot, faintSearch, groundNow } from "../tests/height/evaluate.js";
import { setupProblem } from "../tests/height/groundAndSheet.js";
import { a4InView } from "../tests/height/liveSheet.js";
import { tiltWords } from "../tests/height/pictureLines.js";
import { TURN_GREEN_CM, TURN_MAX_CM } from "../tests/height/reread.js";
import { bindHeightSetup, heightSetupHtml } from "../tests/height/setup.js";
import { calibMoved, getCalib, isA4Scale } from "../vision/scaleInUse.js";
import { freshState as liveFresh } from "../vision/sheet/liveA4.js";
import { camNote, declOk, readyOk } from "./declarations.js";
import { phoneTilt, turnNow } from "./scale.js";
import { openScalePicker } from "./scalePicker.js";
import { guardExposure } from "./stream.js";

/** A sheet that looks bent is told for this long after it was seen. */
const BAD_SHAPE_MS = 3000;

function sheetState(cap) {
  const has = !!cap.frameW && isA4Scale(getCalib("height", cap.frameW, cap.frameH));
  if (has && !calibMoved.height && a4InView(cap)) return "found";
  if (!cap.liveSt.lock) return "finding";
  return calibMoved.height ? "moved" : "lost"; // "moved" only after a sheet was locked in this view
}

function problemOf(cap, a4, tilt, turn) {
  const bent = a4 !== "found" && cap._badShape && performance.now() - cap._badShape.at < BAD_SHAPE_MS;
  const problem = setupProblem({
    pitchUp: tilt ? tilt.pitchUp : null,
    rollDeg: tilt ? tilt.roll : null,
    corners: a4 === "found" ? state.calib?.height?.corners : null,
    shape: bent ? cap._badShape.shape : null,
  });
  return problem || (turn && turn.cm > TURN_MAX_CM ? "turn" : null);
}

function heightState(cap) {
  const a4 = sheetState(cap);
  const tilt = phoneTilt(cap);
  const turn = a4 === "found" ? turnNow(cap) : null;
  const problem = problemOf(cap, a4, tilt, turn);
  const ground = groundNow();
  return {
    a4,
    problem,
    turnTo: turn && turn.cm > TURN_GREEN_CM ? turn.to : null,
    tilt: tiltWords(tilt ? tilt.pitchUp : null, tilt ? tilt.roll : null, state.lang),
    ground: ground ? (ground.manual ? "manual" : "auto") : "none",
    declNeeded: !declOk(cap),
    ready: a4 === "found" && !problem && readyOk(cap),
    note: camNote(cap),
  };
}

/** The search for the sheet starts from nothing. */
function findAgain(cap) {
  cap.liveSt = liveFresh();
  cap.liveAt = 0;
  cap.a4Faint = false;
  faintSearch.reset();
}

/** The debug settings (src/app/tuning.js): saved on this phone, used from the next frame. */
function saveTuning(cap, v) {
  try {
    if (v) localStorage.setItem(TUNE_KEY, JSON.stringify(v));
    else localStorage.removeItem(TUNE_KEY);
  } catch (e) {
    logEvent("warn", "TUNING_SAVE_FAILED", { message: errText(e) });
  }
  rig.TUNE = readTuning(v ? JSON.stringify(v) : null);
  logEvent("info", "TUNING_SAVED", tuningChanges(rig.TUNE));
  if (rig.mediaStream) guardExposure(cap);
}

/** @param {any} cap @param {any} common  what every set-up screen does @returns {any} */
export function bindHeightPanel(cap, common) {
  cap.wrapEl.insertAdjacentHTML("beforeend", heightSetupHtml(state.lang));
  return bindHeightSetup(document, {
    ...common,
    state: () => heightState(cap),
    onFlip: () => {
      calibMoved.height = true; // the sheet is found again with the other camera
      _wallFoot.reset();
      findAgain(cap);
      common.onFlip();
    },
    onFind: () => {
      findAgain(cap);
      logEvent("info", "A4_FIND_AGAIN", {});
    },
    onAdjust: () => openScalePicker(cap),
    onGround: () => {
      if (!state.groundLine) return;
      delete state.groundLine; // back to the heels
      rig._floorLine = null;
      persist();
    },
    tune: {
      fields: TUNE_FIELDS,
      defaults: TUNE_DEFAULTS,
      values: () => rig.TUNE,
      onSave: v => saveTuning(cap, v),
    },
  });
}
