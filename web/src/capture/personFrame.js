// @ts-nocheck
// One camera frame of the pose tests: who is the athlete, how they stand, and what the screen shows.
import { t } from "../shared/i18n.js";
import { errText, logOnce } from "../shared/log.js";
import { fail } from "../shared/result.js";
import { rig } from "../camera/rig.js";
import { tgTick } from "../tests/ball-throw/live.js";
import { bgTick } from "../tests/broad-jump/live.js";
import { wallFootLook } from "../tests/height/evaluate.js";
import { readPlanes, readyStep } from "../tests/height/live.js";
import { reachPlace, rrTick } from "../tests/sit-reach/live.js";
import { athleteOf, levelled } from "../tests/sit-ups/guide.js";
import { showLiveReps } from "../tests/sit-ups/live.js";
import { evalSitUps } from "../tests/sit-ups/measure.js";
import { jgTick } from "../tests/vertical-jump/live.js";
import { jumpSample } from "../tests/vertical-jump/sample.js";
import { maskReader } from "../vision/bodyMask.js";
import { newSmoother, smoothLandmarks } from "../vision/landmarkSmoother.js";
import { isA4Scale } from "../vision/scaleInUse.js";
import { drawMeasureOverlay, drawSkeleton } from "./drawing.js";
import { evaluateLiveFrame, pickAthlete, seg } from "./evaluateFrame.js";
import { logFeetBlocked, logSoles } from "./frameLogs.js";
import { showEval } from "./hud.js";
import { recordFrame } from "./recordFrame.js";
import { bjCameraNow, currentCalib } from "./scale.js";

/** The live guide of the test takes its step. */
function guideStep(cap, person, { W, H, now, tFrame }) {
  if (cap.test.key === "vertical_jump") return jgTick(cap, person, W, H, tFrame);
  if (!cap.isBroad && !cap.isBall && cap.test.key !== "sit_ups") return;
  cap.bgClock = tFrame - now;
  if (cap.isBroad) bgTick(cap, person, W, H, tFrame);
  else if (cap.isBall) tgTick(cap, person, W, H, tFrame);
}

/** Puts the athlete first in the list. */
function athleteFirst(cap, people, masks, W, H) {
  const sitUps = cap.test.key === "sit_ups";
  // Handbook Test IX: "feet are held by his/her partner", so a second person is expected for Sit-Ups. Who lies is the
  // athlete; after "go" it is the one with the hips in the same place, never the partner.
  const lock = sitUps && cap.sitUi ? cap.sitUi.lock : null;
  const lies = sitUps ? athleteOf(people, W, H, lock) : -1;
  if (lock && lies < 0) people.length = 0;
  if (people.length < 2) return;
  const at = lies >= 0 ? lies : pickAthlete(people, W, H, cap.test.key);
  if (at <= 0) return;
  people.unshift(people.splice(at, 1)[0]);
  // Sit-ups read the athlete's body outline (the buttocks): the mask must be the athlete's, not the partner's who was
  // first in the list.
  if (sitUps && masks.length > at) masks.unshift(masks.splice(at, 1)[0]);
}

function secondPerson(cap, people) {
  if (cap.test.key === "sit_ups" || cap.test.key === "sit_and_reach" || people.length < 2) return false;
  const sure = [0, 11, 12, 23, 24].reduce((s, i) => s + (people[1][i]?.visibility ?? 0), 0) / 5;
  return sure > 0.55;
}

function nobody(cap) {
  const ev = fail(t("No one in the picture", "तस्वीर में कोई नहीं"), t("Step into the picture.", "तस्वीर में आएँ।"), {
    gate: "GATE_NO_PERSON",
  });
  drawMeasureOverlay(cap, ev);
  return { ev, view: ev };
}

function tooMany(cap, other) {
  const ev = fail(
    t("Multiple people", "एक से अधिक व्यक्ति"),
    t("Only the athlete may be in the frame.", "फ्रेम में केवल एथलीट रहे।"),
    { gate: "GATE_MULTIPLE_PEOPLE" },
  );
  drawSkeleton(cap, other, "#FF5A4E");
  drawMeasureOverlay(cap, ev);
  return { ev, view: ev };
}

function judgePose(cap, lm, mask, W, H) {
  if (cap.isReach) return reachPlace(cap, lm, W, H);
  const live = evaluateLiveFrame(cap.test.key, lm, mask, W, H, currentCalib(cap), cap.athlete);
  // the angles against the level, not against the edge of a leaning phone
  return cap.test.key === "sit_ups" ? evalSitUps(levelled(lm, W, H, bjCameraNow(cap)), mask, W, H) : live;
}

/** What the screen shows, when it differs from the frame's own reading. */
function viewOf(cap, ev, lm, W, H) {
  // Vertical jump, side-on: the far shoulder, hip, knee and ankle are hidden behind the body, so the frozen live check
  // says "full body needed" (red). The jump is read from the near side only (src/tests/vertical-jump/sample.js
  // jumpSample), so when that side is seen the screen does not show the red gate. The frame's own reading is kept.
  if (cap.test.key === "vertical_jump" && ev.gate === "GATE_FULL_BODY" && jumpSample(lm, W, H).present)
    return {
      ...ev,
      postureOk: true,
      kneeOk: undefined,
      liveMetric: t("Side view: the near side is seen", "बगल से: पास का हिस्सा दिख रहा है"),
      reason: "",
    };
  if (cap.test.key === "height" && cap.isRecording) {
    readyStep(cap, ev.postureOk);
    if (ev.postureOk && cap.ready.phase !== "go")
      return { ...ev, liveMetric: t("Get ready: look straight ahead", "तैयार रहें: सीधे सामने देखें") };
  }
  return ev;
}

function readAthlete(cap, person, mask, at) {
  const { W, H, tFrame } = at;
  // Jitter is removed from the landmarks of the tests where the body is held still (src/vision/landmarkSmoother.js);
  // the others are read raw.
  if (!rig.lmSmoother || rig.lmSmoother.testKey !== cap.test.key) rig.lmSmoother = newSmoother(cap.test.key);
  const lm = smoothLandmarks(rig.lmSmoother, person, tFrame);
  const tE = performance.now();
  const ev = judgePose(cap, lm, mask, W, H);
  readPlanes(cap, ev);
  seg("eval", tE);
  logSoles(cap, ev, lm, mask, at);
  if (cap.test.key === "height") {
    const c = currentCalib(cap);
    wallFootLook(cap.videoEl, lm, W, H, isA4Scale(c) ? c.cmPerPx : 0, performance.now());
  }
  logFeetBlocked(cap, ev, lm, at);
  const view = viewOf(cap, ev, lm, W, H);
  const tD = performance.now();
  drawSkeleton(cap, lm, view.postureOk && view.kneeOk !== false ? "#3BE08A" : "#FF5A4E");
  drawMeasureOverlay(cap, view);
  seg("draw", tD);
  return { ev, view };
}

function readPeople(cap, people, masks, at) {
  guideStep(cap, people[0] || null, at);
  cap._liveLm = people[0] || null;
  athleteFirst(cap, people, masks, at.W, at.H);
  if (!people.length) return nobody(cap);
  if (secondPerson(cap, people)) return tooMany(cap, people[1]);
  return readAthlete(cap, people[0], maskReader(masks[0]), at);
}

function closeMasks(masks) {
  masks.forEach(m => {
    try {
      m.close();
    } catch (err) {
      logOnce("warn", "MASK_CLOSE_FAILED", { message: errText(err) });
    }
  });
}

/**
 * @param {any} cap
 * @param {any} res  what the pose model saw
 * @param {{W: number, H: number, now: number, tFrame: number}} at
 */
export function personFrame(cap, res, at) {
  const masks = res.segmentationMasks || [];
  const people = res.landmarks || [];
  try {
    const { ev, view } = readPeople(cap, people, masks, at);
    cap.latestLiveEv = ev;
    const tS = performance.now();
    showEval(cap, view);
    seg("show", tS);
    if (cap.isRecording) recordFrame(cap, ev, people[0] || null, at);
    if (cap.sitUi) showLiveReps(cap, cap.sitUi);
    if (cap.isRecording && !cap.finishedOnce && cap.test.key === "sit_and_reach")
      rrTick(cap, people[0] || null, at.tFrame);
  } catch (err) {
    cap.hudLive.textContent = `Analysis error: ${err?.message || err}`;
  } finally {
    closeMasks(masks);
  }
}
