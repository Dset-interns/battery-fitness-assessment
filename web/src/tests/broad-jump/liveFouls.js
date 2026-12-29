// @ts-nocheck
// Broad jump, live reading: the fouls (walk-up, one foot, a step back). Clear is a foul, unsure is amber.
import { median, pct, round1 } from "../../shared/numeric.js";
import {
  BJ_FLIGHT_SPREAD_CM,
  BJ_LANDING_SPREAD_LIMIT_CM,
  BJ_STEPBACK_REJECT_CM,
  BJ_WALKUP_AMBER_CM,
  BJ_WALKUP_REJECT_CM,
  assessStepBack,
  assessWalkUp,
  flightOf,
  landingSpread,
  lateStepBack,
  takeOffPlace,
} from "./measure.js";

/**
 * A walk-up or run-up, judged in the 1.5 s just before take-off, on a sustained share of that window (measure.js
 * assessWalkUp, reject audit B2), not against the start of the clip.
 */
function walkUpOf(ok, tracks, jump, cmPerPx) {
  const tMs = ok.map(f => f.t);
  const { takeIdx, dir } = jump;
  // the last stand before the take-off
  const standEnd = jump.stands.filter(t => t <= ok[takeIdx].t).reduce((a, b) => Math.max(a, b), -Infinity);
  return assessWalkUp({
    ankX: tracks.ankX,
    tMs,
    takeIdx,
    startAnkX: takeOffPlace(tracks.ankX, tMs, takeIdx),
    dir,
    cmPerPx,
    fromMs: Number.isFinite(standEnd) ? standEnd : null,
  });
}

/** How far apart the feet are at each part of the jump, and how high they rise. */
function feetOf(ok, tracks, jump, cmPerPx) {
  const { spreadX, footY } = tracks;
  const { takeIdx, landIdx, preStart, preEnd, postStart, postEnd } = jump;
  // The landing spread is read after the legs have settled (measure.js landingSpread, reject audit B3b)
  const land = landingSpread({ spreadPx: spreadX, tMs: ok.map(f => f.t), landIdx, cmPerPx });
  const floorY = Math.max(median(footY.slice(preStart, preEnd)), median(footY.slice(postStart, postEnd)));
  const highestY = Math.min(...footY.slice(Math.max(0, takeIdx - 2), Math.min(ok.length, landIdx + 3)));
  return {
    startCm: median(spreadX.slice(preStart, preEnd)) * cmPerPx,
    // the old window is only the audit number when the settle is not in the clip
    endCm: land ? land.cm : median(spreadX.slice(postStart, postEnd)) * cmPerPx,
    landOver: land !== null && land.cm > BJ_LANDING_SPREAD_LIMIT_CM,
    maxCm: pct(spreadX.slice(takeIdx, landIdx + 1), 0.9) * cmPerPx,
    floorY,
    liftCm: Math.max(0, (floorY - highestY) * cmPerPx),
  };
}

/** The first clear foul, or null; what is unsure goes on the list. */
function judge(ok, tracks, jump, cmPerPx, feet, unsure) {
  const { takeIdx, landIdx, dir } = jump;
  const { liftCm } = feet;
  const doubt = (code, cm) => unsure.push({ code, params: { cm } });

  const walkUp = walkUpOf(ok, tracks, jump, cmPerPx);
  if (walkUp.state === "foul") return { code: "BJ_WALKUP", params: { cm: walkUp.cm } };
  if (walkUp.state === "unsure") doubt("BJ_WALKUP_UNSURE", round1(walkUp.cm));

  // two feet at take-off and landing, not a step
  if ((feet.maxCm > 38.0 && liftCm < 2.2) || feet.startCm > 26.0 || jump.peakCmPerSec < 55.0) {
    return { code: "BJ_TWO_FOOT", params: { sepCm: Math.max(feet.startCm, feet.endCm, feet.maxCm), liftCm } };
  }

  // The flight itself: steps on the floor before it are a run-up, and feet apart through half of it a one-foot jump,
  // however high (measure.js flightOf)
  const { ankX, footY, spreadX: spreadPx } = tracks;
  const flight = flightOf({ footY, ankX, spreadPx, takeIdx, landIdx, dir, cmPerPx, floorY: feet.floorY });
  if (flight.runCm > BJ_WALKUP_REJECT_CM) return { code: "BJ_WALKUP", params: { cm: flight.runCm } };
  if (flight.runCm > BJ_WALKUP_AMBER_CM && walkUp.state === "none") doubt("BJ_WALKUP_UNSURE", round1(flight.runCm));
  if (flight.spreadCm !== null && flight.spreadCm > BJ_FLIGHT_SPREAD_CM) {
    return { code: "BJ_TWO_FOOT", params: { sepCm: flight.spreadCm, liftCm } };
  }
  if (flight.earlyCm > BJ_FLIGHT_SPREAD_CM) doubt("BJ_FEET_APART_UNSURE", Math.round(flight.earlyCm));
  if (feet.landOver) doubt("BJ_LANDING_SPREAD_UNSURE", round1(feet.endCm));

  // Stepping or falling back after landing (KHOJ Test 5: "landing on both feet without falling backward"). Judged only
  // in the window after landing (measure.js assessStepBack, reject audit B4): the walk back later is not a foul.
  const after = { ankX, tMs: ok.map(f => f.t), landIdx, dir, cmPerPx };
  const back = assessStepBack(after);
  if (back.state === "foul") return { code: "BJ_STEPPED_BACK", params: { cm: back.cm } };
  if (back.state === "unsure") doubt("BJ_STEPBACK_UNSURE", round1(back.cm));
  const lateCm = back.state === "none" ? lateStepBack(after) : 0;
  if (lateCm > BJ_STEPBACK_REJECT_CM) doubt("BJ_STEPBACK_UNSURE", round1(lateCm));
  return null;
}

/** @returns {{reject: object|null, unsure: object[], liftCm: number, endSpreadCm: number}} */
export function findFouls(ok, tracks, jump, cmPerPx) {
  const feet = feetOf(ok, tracks, jump, cmPerPx);
  const unsure = [];
  const reject = judge(ok, tracks, jump, cmPerPx, feet, unsure);
  return { reject, unsure, liftCm: feet.liftCm, endSpreadCm: feet.endCm };
}
