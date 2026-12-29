// @ts-nocheck
// Everything that happens for one camera frame.
import { sessionStamp } from "../app/roster.js";
import { state } from "../app/state.js";
import { frameSize as camFrameSize, frameSource as camSrcOf } from "../camera/camWorld.js";
import { rig } from "../camera/rig.js";
import { cameraPitchUp, currentOrientation, phoneLevel } from "../camera/tilt.js";
import { t } from "../shared/i18n.js";
import { errText, logOnce } from "../shared/log.js";
import { fail } from "../shared/result.js";
import { trackRefLoad } from "../storage/videoStore.js";
import { tgTick } from "../tests/ball-throw/live.js";
import { bgTick } from "../tests/broad-jump/live.js";
import { groundNow, wallFootLook } from "../tests/height/evaluate.js";
import { soleLogLine } from "../tests/height/groundAndSheet.js";
import { liveA4Look, readPlanes, readyStep } from "../tests/height/live.js";
import { readTorsoX, warmFinishPose } from "../tests/shared/finishPose.js";
import { wantPose } from "../tests/shared/runFinish.js";
import { reachPlace, rrTick } from "../tests/sit-reach/live.js";
import { newSitUpCount, stepSitUpCount } from "../tests/sit-ups/counter.js";
import { athleteOf, levelled } from "../tests/sit-ups/guide.js";
import { REACH_CLEAR } from "../tests/sit-ups/judge.js";
import { onSitUpEvent, showLiveReps, sitGuideTick } from "../tests/sit-ups/live.js";
import { evalSitUps } from "../tests/sit-ups/measure.js";
import { jumpSample } from "../tests/vertical-jump/guide.js";
import { jgTick } from "../tests/vertical-jump/live.js";
import { lookDue } from "../tests/vertical-jump/run.js";
import { sheetMoving } from "../ui/parts/bottomSheet.js";
import { maskFeetBottomY, maskReader } from "../vision/bodyMask.js";
import { calibrationState } from "../vision/calibration.js";
import { sprGray, sprMotion, sprShift } from "../vision/frameMotion.js";
import { newSmoother, smoothLandmarks } from "../vision/landmarkSmoother.js";
import { alignPose } from "../vision/poseModel.js";
import { calibMoved, isA4Scale } from "../vision/scaleInUse.js";
import { linesOk } from "./declarations.js";
import { drawCalibOverlay, drawMeasureOverlay, drawSkeleton } from "./drawing.js";
import { evaluateLiveFrame, pickAthlete, seg } from "./evaluateFrame.js";
import { showEval } from "./hud.js";
import { bjCameraNow, checkCameraMoved, currentCalib, refreshCalStatus, syncTurn } from "./scale.js";
import { schedule } from "./stream.js";
import { drawSprintLines, trackL } from "./trackLines.js";

export function onFrame(cap, nowArg, meta) {
  if (cap.token !== rig.captureToken) return;
  if (cap.analysing) {
    schedule(cap);
    return;
  } // the recording is being read again: the live pass waits
  const now = performance.now();
  if (!cap.isRecording && sheetMoving()) {
    cap.lastFrameTime = now;
    schedule(cap);
    return;
  } // the set-up sheet is being moved: nothing else on this frame (never while recording)
  rig.loopT0 = now;
  if (cap.isRecording && cap.take) cap.take.frame(now); // a gap in these times is a break in the take
  liveA4Look(cap, now);
  if (cap.hsUi) cap.hsUi.refresh();
  const dt = (now - cap.lastFrameTime) / 1000;
  cap.lastFrameTime = now;
  if (dt > 0 && dt < 1) cap.fps = 0.9 * cap.fps + 0.1 * (1 / dt);

  const fresh = cap.useRVFC || cap.videoEl.currentTime !== cap.lastVideoTime;
  if (cap.videoEl.readyState >= 2 && (rig.poseLandmarker || cap.isSprint) && fresh && cap.videoEl.videoWidth) {
    cap.lastVideoTime = cap.videoEl.currentTime;
    if (cap.test.key === "vertical_jump" && cap.isRecording && !lookDue(cap.run, now)) {
      schedule(cap);
      return;
    } // the phone's work goes to the recording; every frame is measured afterwards
    if (!cap.isRecording && !cap.analysing) syncTurn(cap);
    const { w: W, h: H } = camFrameSize(cap.videoEl);
    if (W !== cap.frameW || H !== cap.frameH) {
      cap.frameW = W;
      cap.frameH = H;
      cap.canvasEl.width = W;
      cap.canvasEl.height = H;
      refreshCalStatus(cap);
    }
    cap.ctx.clearRect(0, 0, W, H);
    const lvl = phoneLevel();
    cap.hudTilt.textContent = lvl.known ? `${lvl.ok ? "✅" : "⚠️"} ${lvl.text}` : lvl.text;

    if (cap.isSprint) {
      const wrap = document.querySelector(".cam-wrap");
      const dW = cap.videoEl.videoWidth;
      const dH = cap.videoEl.videoHeight;
      if (wrap && wrap.dataset.ar !== `${dW}x${dH}`) {
        wrap.dataset.ar = `${dW}x${dH}`;
        wrap.style.aspectRatio = `${dW} / ${dH}`;
        wrap.style.maxHeight = "none";
      } // the box takes the camera's own shape: the picture is shown as the camera sees it
      const cur = sprGray(camSrcOf(cap.videoEl), 0);
      const ft = meta && meta.mediaTime ? meta.mediaTime * 1000 : now;
      // The reference frame travels with the lines, so a phone moved between athletes still finds them.
      if (!cap.sprRef || cap.sprRef.w !== cur.w || cap.sprRef.h !== cur.h) {
        cap.sprRef = trackRefLoad(cap.test.key, cur.w, cur.h) || cur;
      }
      cur.G = cap.sprRef === cur ? { x: 0, y: 0 } : sprShift(cap.sprRef, cur);
      cap.sprLast = cur;
      {
        const f = sprMotion(cap.sprintPrev, cur, 22, cap.sprRef);
        cap.sprintPrev = cur;
        if (f && cap.isRecording) {
          const rec = { postureOk: true, t: ft, ...f };
          // Near the finish line the pose is read on this frame too, so the clock can stop at the torso (C48).
          // Elsewhere no pose is run.
          if (cap.torsoFinish && cap.poseForFinish && linesOk(cap) && (!cap.isShuttle || cap.shuttleLengths >= 3)) {
            const L = trackL(cap);
            const lineX = cap.isShuttle ? L.startX : L.finishX;
            const dir = Math.sign(cap.isShuttle ? L.startX - L.finishX : L.finishX - L.startX);
            if (wantPose(cap.recordedFrames, lineX, dir)) {
              const tx = readTorsoX(cap, f.cx, cur, now);
              if (tx != null) rec.tx = tx;
            }
          }
          cap.recordedFrames.push(rec);
        }
        if (cap.torsoFinish && !cap.isRecording) warmFinishPose(cap, now);
        drawSprintLines(cap, W, H, f && f.cx);
      }
      if (now - cap.sprintLastHud > 400) {
        cap.sprintLastHud = now;
        cap.hudFps.textContent = `${Math.round(cap.fps)} fps · ${t("MOTION TIMING", "मोशन टाइमिंग")}`;
        cap.hudMetric.style.display = "none"; // keep the track clear so the lines can be tapped and the athlete seen
        cap.hudLive.textContent = `${linesOk(cap) ? (cap.isRecording ? (cap.isEndurance && cap.enduranceLive ? `${t("Laps seen", "देखे गए चक्कर")}: ${cap.enduranceLive.seen != null ? cap.enduranceLive.seen : 0} / ${(trackL(cap) || {}).lapM === 200 ? 4 : 2}. ${t("Recording stops 17 minutes after the start.", "रिकॉर्डिंग शुरू होने के 17 मिनट बाद रुकती है।")}` : t("Recording. The athlete runs on “go”.", "रिकॉर्डिंग। “गो” पर एथलीट दौड़े।")) : cap.isShuttle ? t("Course ready. The athlete stands still behind the start line.", "कोर्स तैयार। एथलीट शुरुआती रेखा के पीछे स्थिर खड़ा हो।") : t("Track ready. The athlete stands still behind the start line.", "ट्रैक तैयार। एथलीट शुरुआती रेखा के पीछे स्थिर खड़ा हो।")) : cap.isShuttle ? t("Set the start line and the far line.", "शुरुआती रेखा और दूर की रेखा तय करें।") : t("Set the start and finish lines.", "शुरुआती और फ़िनिश रेखा तय करें।")} ${cap.isBall ? t("Yellow boxes show what the camera tracks as the ball.", "पीले बॉक्स वह दिखाते हैं जिसे कैमरा गेंद मान रहा है।") : t("Only the athlete should move.", "केवल एथलीट हिले।")}`;
      }
      schedule(cap);
      return;
    }
    if (cap.supportsCalib && !cap.isRecording && now - cap.moveCheckAt > 1000) {
      cap.moveCheckAt = now;
      checkCameraMoved(cap);
    }
    const tsMs = Math.max(rig.lastMpTimestampMs + 1, Math.round(now));
    rig.lastMpTimestampMs = tsMs;
    const tFrame = meta && meta.mediaTime ? meta.mediaTime * 1000 : now;
    let res = null;
    try {
      const poseT0 = performance.now();
      const shotNow = cap.test.key === "height" && cap.isRecording && cap.ready.phase === "go" && cap.shots.due(now);
      if (cap.isBall) {
        // the athlete is small in this picture: the model gets the part around them (src/camera/athleteCrop.js)
        const q = rig.poseLandmarker.detectForVideo(cap.tgCrop.view(camSrcOf(cap.videoEl), W, H), tsMs);
        const span = (/** @type {any[]} */ p) => Math.max(...p.map(v => v.y)) - Math.min(...p.map(v => v.y));
        const one = cap.tgCrop.took(
          (q.landmarks || []).slice().sort((a, b) => span(b) - span(a))[0] || null,
          W,
          H,
          now,
        );
        res = { landmarks: one ? [one] : [], segmentationMasks: q.segmentationMasks || [] };
      } else
        res = rig.poseLandmarker.detectForVideo(
          shotNow ? cap.shots.grab(camSrcOf(cap.videoEl), cap.frameW, cap.frameH, now) : camSrcOf(cap.videoEl),
          tsMs,
        );
      const poseMs = performance.now() - poseT0;
      rig.poseMsAvg = rig.poseMsAvg === null ? poseMs : 0.9 * rig.poseMsAvg + 0.1 * poseMs;
    } catch (err) {
      cap.hudLive.textContent = `Pose AI error: ${err?.message || err}`;
    }
    if (res) {
      const masks = res.segmentationMasks || [];
      try {
        let ev;
        // evView: what the screen shows, when it differs from the frame's own reading (vertical jump, side-on)
        let evView = null;
        const people = res.landmarks || [];
        if (cap.test.key === "vertical_jump") jgTick(cap, people[0] || null, W, H, tFrame);
        else if (cap.isBroad) {
          cap.bgClock = tFrame - now;
          bgTick(cap, people[0] || null, W, H, tFrame);
        } else if (cap.isBall) {
          cap.bgClock = tFrame - now;
          tgTick(cap, people[0] || null, W, H, tFrame);
        } else if (cap.test.key === "sit_ups") cap.bgClock = tFrame - now;
        let mask = people.length ? maskReader(masks[0]) : null;
        cap._liveLm = people[0] || null;
        // Handbook Test IX: "feet are held by his/her partner", so a second person is expected for Sit-Ups.
        const sitLock = cap.test.key === "sit_ups" && cap.sitUi ? cap.sitUi.lock : null;
        // who lies is the athlete; after "go" it is the one with the hips in the same place, never the partner
        const lies = cap.test.key === "sit_ups" ? athleteOf(people, W, H, sitLock) : -1;
        if (sitLock && lies < 0) people.length = 0;
        if (people.length > 1) {
          const ai = lies >= 0 ? lies : pickAthlete(people, W, H, cap.test.key);
          if (ai > 0) {
            people.unshift(people.splice(ai, 1)[0]);
            // Sit-ups read the athlete's body outline (the buttocks): the mask must be the athlete's, not the
            // partner's who was first in the list.
            if (cap.test.key === "sit_ups" && masks.length > ai) {
              masks.unshift(masks.splice(ai, 1)[0]);
              mask = maskReader(masks[0]);
            }
          }
        }
        const secondVisible =
          cap.test.key !== "sit_ups" &&
          cap.test.key !== "sit_and_reach" &&
          people.length > 1 &&
          [0, 11, 12, 23, 24].reduce((s, i) => s + (people[1][i]?.visibility ?? 0), 0) / 5 > 0.55;
        if (!people.length) {
          ev = fail(t("No one in the picture", "तस्वीर में कोई नहीं"), t("Step into the picture.", "तस्वीर में आएँ।"), {
            gate: "GATE_NO_PERSON",
          });
          drawMeasureOverlay(cap, ev);
        } else if (secondVisible) {
          ev = fail(
            t("Multiple people", "एक से अधिक व्यक्ति"),
            t("Only the athlete may be in the frame.", "फ्रेम में केवल एथलीट रहे।"),
            { gate: "GATE_MULTIPLE_PEOPLE" },
          );
          drawSkeleton(cap, people[1], "#FF5A4E");
          drawMeasureOverlay(cap, ev);
        } else {
          // Jitter is removed from the landmarks of the tests where the body is held still
          // (src/vision/landmarkSmoother.js); the others are read raw.
          if (!rig.lmSmoother || rig.lmSmoother.testKey !== cap.test.key) rig.lmSmoother = newSmoother(cap.test.key);
          const lm = smoothLandmarks(rig.lmSmoother, people[0], tFrame);
          const tE = performance.now();
          ev = cap.isReach
            ? reachPlace(cap, lm, W, H)
            : evaluateLiveFrame(cap.test.key, lm, mask, W, H, currentCalib(cap), cap.athlete);
          // the angles against the level, not against the edge of a leaning phone
          if (cap.test.key === "sit_ups") ev = evalSitUps(levelled(lm, W, H, bjCameraNow(cap)), mask, W, H);
          readPlanes(cap, ev);
          seg("eval", tE);
          // Numbers only, once a second, the last 20 (localStorage "bfa.soleLog"):
          // src/tests/height/groundAndSheet.js soleLogLine
          if (
            cap.test.key === "height" &&
            ev.postureOk &&
            Number.isFinite(ev.soleLmY) &&
            performance.now() - (window.__soleLogAt || 0) > 1000
          ) {
            window.__soleLogAt = performance.now();
            const hc = state.calib?.height;
            const line = soleLogLine({
              ev,
              lm,
              W,
              H,
              cam: bjCameraNow(cap),
              toeY: (x0, x1, from, to) => maskFeetBottomY(mask, W, H, x0, x1, from, to),
              pitchUp: cameraPitchUp(),
              refPx: hc?.refPx || 0,
              atMs: Date.now(),
              scaleState: calibrationState(hc, Date.now(), cap.frameW, cap.frameH, {
                sessionId: sessionStamp(),
                moved: !!calibMoved.height,
              }),
            });
            try {
              localStorage.setItem(
                "bfa.soleLog",
                JSON.stringify([...JSON.parse(localStorage.getItem("bfa.soleLog") || "[]"), line].slice(-20)),
              );
            } catch (err) {
              logOnce("warn", "SOLE_LOG_FAILED", { message: errText(err) });
            }
          }
          if (cap.test.key === "height") {
            const c = currentCalib(cap);
            wallFootLook(cap.videoEl, lm, W, H, isA4Scale(c) ? c.cmPerPx : 0, performance.now());
          }
          // Numbers only, no picture: why the height gate said "feet blocked" (read from the phone afterwards:
          // localStorage "bfa.gateLog", the last 20, one a second).
          if (ev.gate === "GATE_FEET_BLOCKED" && performance.now() - (window.__gateLogAt || 0) > 1000) {
            window.__gateLogAt = performance.now();
            try {
              const g = JSON.parse(localStorage.getItem("bfa.gateLog") || "[]");
              const r = i =>
                lm[i] ? { y: Math.round(lm[i].y * H), v: Number((lm[i].visibility ?? 0).toFixed(2)) } : null;
              g.push({
                at: Date.now(),
                W,
                H,
                calib: currentCalib(cap)?.method,
                vertexY: Math.round(ev.vertexY),
                soleY: Math.round(ev.soleY),
                nose: r(0),
                shL: r(11),
                shR: r(12),
                hipL: r(23),
                hipR: r(24),
                kneeL: r(25),
                kneeR: r(26),
                ankL: r(27),
                ankR: r(28),
                heelL: r(29),
                heelR: r(30),
              });
              localStorage.setItem("bfa.gateLog", JSON.stringify(g.slice(-20)));
            } catch (err) {
              logOnce("warn", "GATE_LOG_FAILED", { message: errText(err) });
            }
          }
          // Vertical jump, side-on: the far shoulder, hip, knee and ankle are hidden behind the body, so the
          // frozen live check says "full body needed" (red). The jump is read from the near side only
          // (src/tests/vertical-jump/guide.js jumpSample), so when that side is seen the screen does not show the red gate.
          // The frame's own reading is kept as it was.
          if (cap.test.key === "vertical_jump" && ev.gate === "GATE_FULL_BODY" && jumpSample(lm, W, H).present)
            evView = {
              ...ev,
              postureOk: true,
              kneeOk: undefined,
              liveMetric: t("Side view: the near side is seen", "बगल से: पास का हिस्सा दिख रहा है"),
              reason: "",
            };
          if (cap.test.key === "height" && cap.isRecording) {
            readyStep(cap, ev.postureOk);
            if (ev.postureOk && cap.ready.phase !== "go")
              evView = { ...ev, liveMetric: t("Get ready: look straight ahead", "तैयार रहें: सीधे सामने देखें") };
          }
          const shown = evView || ev;
          const skelOk = shown.postureOk && shown.kneeOk !== false;
          const tD = performance.now();
          drawSkeleton(cap, lm, skelOk ? "#3BE08A" : "#FF5A4E");
          drawMeasureOverlay(cap, shown);
          seg("draw", tD);
        }
        cap.latestLiveEv = ev;
        const tS = performance.now();
        showEval(cap, evView || ev);
        seg("show", tS);
        // The phone's tilt is kept with each frame so a result can be rejected when the phone itself moved
        if (cap.isRecording) {
          const rec = { ...ev, t: tFrame, ori: currentOrientation() };
          if (cap.test.key === "height" && cap.ready.phase !== "go" && rec.postureOk) {
            rec.postureOk = false;
            rec.gate = "GATE_HOLD_STILL";
          } // getting ready: not measured
          if (cap.test.key === "height" && rec.postureOk && cap._planes) {
            const g = groundNow();
            cap.shots.keep(
              {
                ...cap._planes,
                slope: g ? g.slope : 0,
                bodyX: g ? g.x : W / 2,
                heels: ev.heels || [],
                words: undefined,
              },
              { head: t("Head line", "सिर की रेखा"), ground: t("Ground line", "ज़मीन की रेखा") },
            );
          }
          if (cap.test.key === "vertical_jump" || cap.test.key === "broad_jump") {
            // hand-held: put the frame back on the first frame's grid Reading the camera frame into a canvas costs
            // about 32 ms on a test phone (13 Dec), as much as the pose model itself, so the shift against the
            // first frame is found on every ALIGN_EVERY_N_FRAMESth recorded frame and the last one is reused
            // between (the phone is on a stand, so the shift changes slowly).
            const tG = performance.now();
            const refresh =
              !cap.lastAlign ||
              (!(cap.test.key === "vertical_jump" && ["jump", "landed"].includes(cap.jgLastPhase)) &&
                cap.alignCount++ % cap.ALIGN_EVERY_N_FRAMES === 0);
            const gc = refresh ? sprGray(camSrcOf(cap.videoEl)) : cap.lastAlign;
            seg("gray", tG);
            if (!refresh) {
              /* reuse the last shift */
            } else if (!cap.poseRef || cap.poseRef.w !== gc.w || cap.poseRef.h !== gc.h) {
              cap.poseRef = gc;
              gc.G = { x: 0, y: 0, okx: true, oky: true };
            } else gc.G = sprShift(cap.poseRef, gc);
            if (refresh) cap.lastAlign = gc;
            alignPose(rec, gc.G, W, H, gc.w, gc.h);
          }
          cap.recordedFrames.push(rec);
          if (cap.sitUi) {
            cap.sitUi.lastT = tFrame;
            if (cap.sitUi.goMs === null) sitGuideTick(cap, ev, people[0] || null, W, H, tFrame);
            let goNow = false;
            let stepEvent = null;
            if (cap.sitUi.goPending) {
              cap.sitUi.goPending = false;
              goNow = true;
              cap.sitUi.goMs = tFrame;
              cap.liveSit = newSitUpCount({
                windowSec: cap.sitUi.windowSec,
                goMs: tFrame,
                thresholds: { ELBOW_KNEE_MAX_RATIO: REACH_CLEAR },
              });
            }
            if (cap.liveSit) {
              const r = stepSitUpCount(cap.liveSit, rec);
              cap.liveSit = r.state;
              stepEvent = r.event;
              if (r.event) onSitUpEvent(cap, r.event);
            }
            if (cap.sitTrace)
              cap.sitTrace.rows.push(
                cap.sitTrace.mod.traceRow(
                  rec,
                  cap.liveSit ? cap.liveSit.phase : "PRE",
                  goNow ? "go" : cap.sitTrace.mod.eventLabel(stepEvent),
                ),
              );
          }
        }
        if (cap.sitUi) showLiveReps(cap, cap.sitUi);
        if (cap.isRecording && !cap.finishedOnce && cap.test.key === "sit_and_reach")
          rrTick(cap, people[0] || null, tFrame);
      } catch (err) {
        cap.hudLive.textContent = `Analysis error: ${err?.message || err}`;
      } finally {
        masks.forEach(m => {
          try {
            m.close();
          } catch (err) {
            logOnce("warn", "MASK_CLOSE_FAILED", { message: errText(err) });
          }
        });
      }
    }
    const tC = performance.now();
    drawCalibOverlay(cap);
    seg("calib", tC);
  }
  schedule(cap);
}
