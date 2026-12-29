// @ts-nocheck
// Height: the A4 sheet, found again in the live picture.
import { sessionStamp } from "../../app/roster.js";
import { persist } from "../../app/save.js";
import { state } from "../../app/state.js";
import { frameSource as camSrcOf } from "../../camera/camWorld.js";
import { rig } from "../../camera/rig.js";
import { cameraPitchUp } from "../../camera/tilt.js";
import { refreshCalStatus } from "../../capture/scale.js";
import { errText, logEvent, logOnce } from "../../shared/log.js";
import { calibMoved, stampCalib } from "../../vision/scaleInUse.js";
import { FAINT_GRAB_MS, FAINT_GRAB_RECORDING_MS } from "../../vision/sheet/a4Faint.js";
import { findA4, findA4In } from "../../vision/sheet/a4Find.js";
import { lineSegments } from "../../vision/sheet/a4Edges.js";
import { sheetPlane } from "../../vision/sheet/a4Plane.js";
import {
  A4_CM,
  A4_IN_VIEW_MS,
  HEIGHT_SMOOTH_N,
  LOOK_FIRST_MS,
  LOOK_LOCKED_MS,
  LOOK_RECORDING_MS,
  liveStep,
  opticsPx as a4OpticsPx,
} from "../../vision/sheet/liveA4.js";
import { _wallFoot, faintSearch } from "./evaluate.js";
import { PLAIN_EDGE_MIN, shapeOk, sheetShape } from "./sheetShape.js";
import { wallTurn } from "./wallTurn.js";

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
