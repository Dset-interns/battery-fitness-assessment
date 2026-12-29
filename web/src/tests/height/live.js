// @ts-nocheck
// Height: the live steps, the still-hold and the A4 sheet in the live picture.
import { sessionStamp } from "../../app/roster.js";
import { persist } from "../../app/save.js";
import { state } from "../../app/state.js";
import { frameSource as camSrcOf } from "../../camera/camWorld.js";
import { rig } from "../../camera/rig.js";
import { cameraPitchUp } from "../../camera/tilt.js";
import { busyBox, busyShare, openAnalysisPose } from "../../capture/analysis.js";
import { phoneTilt, refreshCalStatus } from "../../capture/scale.js";
import { HOLD_REQUIRED } from "../../protocol/limits.js";
import { rejected } from "../../scoring/rejected.js";
import { t } from "../../shared/i18n.js";
import { errText, logEvent, logOnce } from "../../shared/log.js";
import { maskReader } from "../../vision/bodyMask.js";
import { horizonRow, typicalFocalPx } from "../../vision/groundPlane.js";
import { calibMoved, stampCalib } from "../../vision/scaleInUse.js";
import { FAINT_GRAB_MS, FAINT_GRAB_RECORDING_MS } from "../../vision/sheet/a4Faint.js";
import { findA4, findA4In, lineSegments, sheetPlane } from "../../vision/sheet/a4Find.js";
import {
  A4_CM,
  A4_IN_VIEW_MS,
  HEIGHT_SMOOTH_N,
  LOOK_FIRST_MS,
  LOOK_LOCKED_MS,
  LOOK_RECORDING_MS,
  freshState as liveFresh,
  liveStep,
  opticsPx as a4OpticsPx,
} from "../../vision/sheet/liveA4.js";
import { playCue } from "../shared/cues.js";
import { _wallFoot, faintSearch } from "./evaluate.js";
import { tiltCmWords, tiltWords, wallCmWords } from "./pictureLines.js";
import { createShots } from "./pictures.js";
import { readHeightClip } from "./read.js";
import { newReady, nextReady, readyLeft } from "./ready.js";
import { judgeReread, withReread } from "./reread.js";
import { PLAIN_EDGE_MIN, shapeOk, sheetShape } from "./sheetShape.js";
import { wallTurn } from "./wallTurn.js";

export function prepareHeight(cap) {
  // The scale picker (src/vision/sheet/scalePick.js): two handles dragged onto the ends of something of known length, a
  // magnifier above the finger, one card at the bottom.
  cap.spPts = null; // the two ends in picture px, kept for the next time the picker opens
  // The A4 sheet is the one physical reference for the height, and it is looked for again in the live picture
  // (src/vision/sheet/liveA4.js): 5 agreeing pictures lock the scale to it, then it is looked at about every 5 s and the
  // scale follows what is seen there. The sheet being seen where it was is also the proof that the camera has not
  // moved. No sheet, no scale: the result is then amber. Everything set earlier by another way (a sticky note, a
  // photo, a known height, the distance, a hand-set scale) is dropped when the height camera opens.
  if (cap.test.key === "height" && state.calib?.[cap.test.key] && !state.calib[cap.test.key].live) {
    delete state.calib[cap.test.key];
    persist();
  }
  // Height: the floor, the sheet's wall and the student as planes (src/tests/height/heightPlanes.js), from the
  // last good frame; saved with the attempt
  cap._planes = /** @type {any} */ (null);
  cap.ready = newReady();
  // Height: the countdown before anything is measured (src/tests/height/ready.js), and its sound
  cap.readyCtx = /** @type {any} */ (null);
  // pictures of the measurement with its lines (src/tests/height/pictures.js)
  cap.shots = createShots(() => document.createElement("canvas"));
  // the Height camera set-up overlay (src/tests/height/setup.js)
  cap.hsUi = /** @type {{refresh: () => void}|null} */ (null);
  cap._a4LogAt = -Infinity;
  cap._badShape = /** @type {{shape: number|null, at: number}|null} */ (null);
  cap.a4Faint = false; // the sheet was last seen by the averaged search
  cap.a4SeenAt = -Infinity; // when the sheet was last really seen in this camera view
  cap.liveSt = liveFresh();
  cap.liveAt = 0;
  cap.liveCv = null;
  cap._liveLm = null;
  cap._liveN = 0;
  // The camera now, for the ground plane (src/vision/groundPlane.js): the focal length (from the Android app's lens
  // list for the camera in use, or the typical value), the pitch and the roll from the tilt sensor. Null when
  // there is no tilt reading.
  cap._lenses = /** @type {Array<{facing: string, focalMm: number[], sensorMm: number[]}>|null|undefined} */ (
    undefined
  );
  cap.TURN_LOOK_MS = 1200;
  cap.TURN_BODY_AWAY = 0.27;
  // with nobody in the picture yet: a student of this height, this share of the picture's width beside the sheet
  // (own design)
  cap.TURN_BODY_CM = 165;
  cap._turnAt = -Infinity;
  cap._turns = /** @type {Array<number|null>} */ ([]);
}

// Height: the same recording measured a second time, everything anew (src/tests/height/reread.js). The live
// number stays; it is confirmed, made amber, or refused.
export async function rereadHeight(cap, blob, scored, planes, frames, turnQ) {
  busyBox(cap, "measure");
  cap.analysing = true;
  let pl = null;
  try {
    if (!blob || !planes || !planes.corners) throw new Error("no recording or no sheet to compare with");
    const fr = frames.filter(f => f.postureOk);
    const t0 = frames[0].t;
    const len = frames[frames.length - 1].t - t0 || 1; // the part in which the athlete was measured
    pl = await openAnalysisPose(cap, { masks: true, poses: 2 });
    const c = planes.corners;
    const mid = { x: c.reduce((s, q) => s + q.x, 0) / 4, y: c.reduce((s, q) => s + q.y, 0) / 4 };
    const r = await readHeightClip(blob, {
      pose: pl,
      readMask: maskReader,
      turn: turnQ,
      from: (fr[0].t - t0) / len,
      to: (fr[fr.length - 1].t - t0) / len,
      live: { refPx: planes.refPx, refCm: planes.refCm, mid },
      horizonY: horizonRow(planes.pitchUp || 0, typicalFocalPx(cap.frameW, cap.frameH), cap.frameH),
      onProgress: p => busyShare(cap, p),
    });
    const j = judgeReread(r, {
      value: scored.value,
      groundY: planes.groundY,
      pitchUp: planes.pitchUp,
      refCm: planes.refCm,
    });
    logEvent("info", "HEIGHT_REREAD", { ...j.note, code: j.reject ? j.reject.code : null });
    return {
      scored: j.reject ? rejected(cap.test, j.reject.code, j.reject.params) : withReread(scored, j),
      note: j.note,
    };
  } finally {
    cap.analysing = false;
    try {
      if (pl) pl.close();
    } catch (e) {
      logEvent("warn", "POSE_CLOSE_FAILED", { message: errText(e) });
    }
    busyBox(cap, "save");
  }
}

export function readyText(cap) {
  const n = readyLeft(cap.ready, performance.now());
  return n === null ? "" : String(n);
}

export function heldText(cap, /** @type {number} */ sec) {
  return `${sec} ${t("s", "से")} / ${HOLD_REQUIRED.height.sec} ${t("s", "से")}`;
} // the seconds measured, with their unit, so they do not look like the countdown

export function readyStep(cap, /** @type {boolean} */ ok) {
  const was = cap.ready.phase;
  cap.ready = nextReady(cap.ready, ok, performance.now());
  if (cap.ready.phase !== was && cap.ready.phase !== "wait")
    playCue(cap.ready.phase === "count" ? "ready" : "hold", { ctx: cap.readyCtx, lang: state.lang });
  const el = document.getElementById("hudTimer");
  const txt = cap.ready.phase !== "go" ? readyText(cap) : was !== "go" ? heldText(cap, 0) : null;
  if (el && txt !== null && el.textContent !== txt && !el.classList.contains("warn")) el.textContent = txt;
}

export function readPlanes(cap, ev) {
  const c = cap.test.key === "height" ? state.calib?.height : null;
  const tl = phoneTilt(cap);
  if (!c || !ev.postureOk || !cap.frameW) return;
  cap._planes = {
    at: performance.now(),
    words: [
      tiltWords(tl ? tl.pitchUp : null, tl ? tl.roll : null, state.lang),
      tiltCmWords(ev, state.lang),
      wallCmWords(ev, state.lang),
    ],
    pitchUp: tl ? tl.pitchUp : null,
    roll: tl ? tl.roll : null,
    refPx: c.refPx,
    refCm: c.refCm,
    corners: c.corners || null,
    topY: ev.vertexY,
    groundY: ev.soleY,
    noseY: ev.noseY,
    headNod: ev.headNod ?? null,
    plainCm: ev.plainCm,
    tiltCm: ev.tiltCm,
    wallCm: ev.wallCm,
    cm: ev.cm,
    tiltKnown: ev.tiltKnown,
    groundFrom: ev.groundFrom,
  };
}

// Why the sheet was or was not found, numbers only, every 2 seconds, the last 30 (localStorage "bfa.a4Log"): read
// from the phone after a field try
function keepA4Log(cap, /** @type {any} */ d) {
  try {
    localStorage.setItem(
      "bfa.a4Log",
      JSON.stringify([...JSON.parse(localStorage.getItem("bfa.a4Log") || "[]"), d].slice(-30)),
    );
  } catch (err) {
    logOnce("warn", "A4_LOG_FAILED", { message: errText(err) });
  }
}

export function a4InView(cap) {
  return !!cap.liveSt.lock && (cap.liveSt.lock.pinned || performance.now() - cap.a4SeenAt < A4_IN_VIEW_MS);
} // a sheet marked by hand counts until the phone moves

export function liveA4Look(cap, nowMs) {
  if (
    cap.test.key !== "height" ||
    (cap.isRecording && (!cap.liveSt.lock || cap.liveSt.lock.pinned)) ||
    cap.analysing ||
    !cap.frameW ||
    !cap.videoEl.videoWidth
  )
    return;
  const wrap = cap.videoEl.closest(".cam-wrap");
  if (!wrap || wrap.classList.contains("spm")) return;
  const lookNow =
    // Height keeps following the held sheet while it records
    nowMs - cap.liveAt >= (cap.isRecording ? LOOK_RECORDING_MS : cap.liveSt.lock ? LOOK_LOCKED_MS : LOOK_FIRST_MS);
  const grabNow =
    cap.test.key === "height" &&
    (!cap.liveSt.lock || cap.a4Faint || nowMs - cap.a4SeenAt > 1.5 * LOOK_LOCKED_MS) &&
    faintSearch.due(nowMs, cap.isRecording ? FAINT_GRAB_RECORDING_MS : FAINT_GRAB_MS);
  if (!lookNow && !grabNow) return;
  try {
    const cw = 540;
    const ch = Math.round((cw * cap.frameH) / cap.frameW);
    const k = cap.frameW / cw;
    if (!cap.liveCv || cap.liveCv.width !== cw) {
      cap.liveCv = document.createElement("canvas");
      cap.liveCv.width = cw;
      cap.liveCv.height = ch;
      cap.liveCv.ctx = cap.liveCv.getContext("2d", { willReadFrequently: true });
    }
    cap.liveCv.ctx.drawImage(camSrcOf(cap.videoEl), 0, 0, cw, ch);
    const rgba = cap.liveCv.ctx.getImageData(0, 0, cw, ch).data;
    // brightness and whiteness together: a white sheet stands out on a coloured wall too
    const g = sheetPlane(rgba, cw * ch);
    if (cap.test.key === "height" && !cap.isRecording && nowMs - cap._turnAt >= cap.TURN_LOOK_MS) {
      // is the phone turned to one side? Said before the recording, not only after it (src/tests/height/wallTurn.js)
      cap._turnAt = nowMs;
      const w = wallTurn(lineSegments(g, cw, ch), cw, ch);
      cap._turns = [...cap._turns, w ? w.turn : null].slice(-3);
    }
    if (grabNow) faintSearch.add(rgba, cw, ch, nowMs);
    if (!lookNow) return;
    cap.liveAt = nowMs;
    // once a sheet is locked, four looks in five search only a box around it (three sheet lengths wide); every
    // fifth searches the whole picture, so a moved sheet is found again
    const lk0 = cap.liveSt.lock;
    const roi =
      lk0 && (++cap._liveN % 5 || cap.isRecording)
        ? {
            x0: (lk0.mid.x - 1.5 * lk0.px) / k,
            y0: (lk0.mid.y - 1.5 * lk0.px) / k,
            x1: (lk0.mid.x + 1.5 * lk0.px) / k,
            y1: (lk0.mid.y + 1.5 * lk0.px) / k,
          }
        : null;
    const t0 = performance.now();
    const dbg = {};
    let faint = false;
    let found = roi ? findA4In(g, cw, ch, roi, { dbg }) : findA4(g, cw, ch, { dbg });
    if (cap.test.key === "height") found = found.filter(q => q.edge >= PLAIN_EDGE_MIN);
    const lm = cap._liveLm;
    if (cap.test.key === "height" && !found.some(f => f.kind === "upright")) {
      // nothing in the plain picture: the averaged one
      const more = faintSearch.take(); // each answer counts once: five separate answers lock a sheet
      if (more.length) {
        found = more;
        faint = true;
      }
      faintSearch.ask(cw, ch, roi);
    }
    window.__a4dbg = {
      faint,
      way: faintSearch.lastWay(),
      faintMs: faintSearch.lastMs(),
      at: Date.now(),
      ms: Math.round(performance.now() - t0),
      roi: !!roi,
      segs: dbg.segs,
      quads: dbg.quads,
      n: found.length,
      rej: dbg.rej || {},
      near: dbg.near || null,
      outlineT: dbg.outlineT,
      locked: !!cap.liveSt.lock,
      test: cap.test.key,
      pic: [cw, ch],
      best: found[0]
        ? {
            longPx: Math.round(found[0].longPx * k * 10) / 10,
            straight: Math.round(found[0].straight * 100) / 100,
            edge: Math.round(found[0].edge),
          }
        : null,
    }; // numbers only, for reading from the phone why a sheet was not found
    const xs = lm
      ? [11, 12, 23, 24, 27, 28].filter(i => lm[i] && (lm[i].visibility ?? 0) > 0.3).map(i => lm[i].x * cap.frameW)
      : [];
    const exclude = xs.length
      ? { x0: Math.min(...xs) - 0.04 * cap.frameW, x1: Math.max(...xs) + 0.04 * cap.frameW, y0: 0, y1: cap.frameH }
      : null;
    let seen = found.map(f => ({
      longPx: f.longPx * k,
      mid: { x: ((f.ends[0].x + f.ends[1].x) / 2) * k, y: ((f.ends[0].y + f.ends[1].y) / 2) * k },
      ends: f.ends.map(e => ({ x: e.x * k, y: e.y * k })),
      corners: f.corners.map(e => ({ x: e.x * k, y: e.y * k })),
      kind: f.kind,
      score: f.score,
    }));
    if (cap.test.key === "height") {
      // a sheet of the wrong shape (part of it, a shadow taken with it, curled, or seen at an angle) gives a wrong
      // height: not used, and the set-up says so
      const pitch = cameraPitchUp();
      const all = seen.map(q => ({ q, shape: sheetShape(q.corners, pitch, cap.frameW, cap.frameH) }));
      const good = all.filter(o => shapeOk(o.shape));
      if (good.length) cap._badShape = null;
      else if (all.length) cap._badShape = { shape: all[0].shape, at: nowMs };
      window.__a4dbg.shape = all[0] && all[0].shape ? Math.round(all[0].shape * 1000) / 1000 : null;
      seen = good.map(o => o.q);
      if (nowMs - cap._a4LogAt > 2000) {
        cap._a4LogAt = nowMs;
        keepA4Log(cap, window.__a4dbg);
      }
    }
    const r = liveStep(cap.liveSt, seen, {
      w: cap.frameW,
      opticsPx: a4OpticsPx(state.cameraDistanceM || 2.5, cap.frameW, cap.frameH),
      exclude,
      lockSamples: rig.TUNE.lockSamples,
      locking: !cap.isRecording,
      ...(cap.test.key === "height" ? { smoothN: HEIGHT_SMOOTH_N } : {}),
    });
    cap.liveSt = r.st;
    if (r.lock) {
      cap.a4SeenAt = nowMs;
      cap.a4Faint = faint;
      const prev = state.calib?.[cap.test.key];
      if (!state.calib) state.calib = {};
      state.calib[cap.test.key] = {
        cmPerPx: A4_CM / r.lock.px,
        refCm: A4_CM,
        refPx: r.lock.px,
        method: "tape",
        frameW: cap.frameW,
        frameH: cap.frameH,
        at: Date.now(),
        session: sessionStamp(),
        live: true,
        a4Kind: r.lock.kind,
        pinned: r.lock.pinned,
        // Height: the tilt when the sheet was seen, so currentCalib puts the scale back to a level camera (it was
        // left out for sheets the app found itself until 23 Dec 2026)
        ...(cap.test.key === "height" ? { pitch0: cameraPitchUp(), pitchV: 3 } : { pitch0: null }),
        ends: r.lock.ends,
        refined: (prev && prev.live ? prev.refined || 0 : 0) + 1,
      };
      {
        const L0 = r.lock;
        const near = seen
          .slice()
          .sort(
            (a, b) =>
              Math.hypot(a.mid.x - L0.mid.x, a.mid.y - L0.mid.y) - Math.hypot(b.mid.x - L0.mid.x, b.mid.y - L0.mid.y),
          )[0]; // the outline of the sheet seen now
        if (near && Math.hypot(near.mid.x - L0.mid.x, near.mid.y - L0.mid.y) < 0.05 * cap.frameW) {
          state.calib[cap.test.key].corners = near.corners;
        } else if (prev && prev.corners) state.calib[cap.test.key].corners = prev.corners;
      }
      if (!cap.isRecording) calibMoved[cap.test.key] = false; // a phone that moved during the recording stays noted
      persist();
      refreshCalStatus(cap);
      if (r.event !== "update" && !cap.isRecording) {
        // a new place: the picture the camera is compared with belongs to it. Only a sheet marked by hand saved
        // one, so one found by the app was compared with a picture from an earlier place and "moved" once a second
        // (24 Dec 2026)
        stampCalib(cap.test.key, cap.videoEl);
        if (cap.test.key === "height") _wallFoot.reset();
        if (r.event === "relock" && cap.test.key === "height" && state.groundLine) {
          delete state.groundLine;
          rig._floorLine = null;
          persist();
        } // the phone or the sheet was moved: a line set by hand is no longer on the floor
      }
      if (r.event !== "update")
        logEvent("info", r.event === "lock" ? "A4_LOCKED" : "A4_RELOCKED", { px: Math.round(r.lock.px * 10) / 10 });
    }
  } catch (err) {
    logOnce("warn", "LIVE_A4_FAILED", { message: errText(err) });
  }
}
