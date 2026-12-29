// Stored results of schema 1 (display text in `method` and `audit`) become schema 2 (codes and numbers):
// representative old records,
// each written the way the earlier versions wrote them.
import { appText, read } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import fs from "node:fs";
import path from "node:path";
import {
  migrateResult,
  migrateState,
  isStructured,
  legacyBackupDecision,
  RESULT_SCHEMA,
  LEGACY_BACKUP_KEY,
  LEGACY_BACKUP_MAX_CHARS,
} from "@src/storage/migrate.js";
import {
  HEIGHT_GREEN_SPREAD_CM_LEGACY,
  HEIGHT_VALID_SPREAD_CM,
  GREEN_FRAME_MS,
  GREEN_MAX_GAPS,
  GREEN_MIN_START_RATIO,
  SITREACH_MIN_EXCURSION_CM,
} from "@src/scoring/bands.js";
import { KNEE_AMBER_DEG } from "@src/tests/sit-ups/limits.js";
import { CATALOGUE, placeholders, renderReason, renderMethod, renderAudit } from "@src/scoring/reasons.js";
import { syncAttemptText, englishMethodLine } from "@src/report/syncText.js";

/** @param {any} r @returns {string[]} */
const codes = r => r.reasons.map((/** @type {any} */ x) => x.code);
/** Every code in a migrated record is known and carries every number its templates name. @param {any} r */
function complete(r) {
  for (const x of [...r.reasons, ...(r.method ? [r.method] : []), ...r.audit]) {
    const e = CATALOGUE[x.code];
    expect(e, x.code).toBeDefined();
    for (const n of placeholders(e.en)) expect(x.params && x.params[n] !== undefined, `${x.code} ${n}`).toBe(true);
    expect(renderReason(x, "en")).not.toMatch(/undefined|NaN|\{/);
  }
  expect(typeof r.method).not.toBe("string");
  for (const a of r.audit) {
    expect(a.label).toBeUndefined();
    expect(a.detail).toBeUndefined();
  }
}
const timing = {
  label: "Timing",
  detail: "5.12 s · 160 frames · 2 tracking gaps · start signal 6.3× noise",
  valid: true,
};
const finishPose = {
  label: "Finish",
  detail: "finish read from the torso midpoint with the pose AI (12 pose frames; 140 ms from the motion estimate)",
  valid: true,
};
const MOTION_WHY =
  "the pose AI was not read near the line (it may still have been loading, or the athlete was too small or hidden)";

describe("migrateResult", () => {
  it("a green 30 m run: the method code and numbers, no reason, the audit as codes", () => {
    const old = {
      valid: true,
      value: 5.12,
      unit: "s",
      confidence: "GREEN",
      method: "AI motion timing · first movement → torso at the finish line · 33 ms per frame",
      audit: [timing, finishPose],
      meta: { fps: 30 },
      video: { key: "v1" },
    };
    const r = migrateResult(old);
    expect([r.reasons, r.method]).toEqual([[], { code: "METHOD_SPRINT_TORSO", params: { frameMs: 33 } }]);
    expect(r.audit).toEqual([
      { code: "AUDIT_TIMING_SPRINT", params: { time: 5.12, frames: 160, gaps: 2, ratio: 6.3 }, valid: true },
      { code: "FINISH_FROM_POSE", params: { poseFrames: 12, deltaMs: 140 }, valid: true },
    ]);
    expect([r.meta, r.video, r.legacy]).toEqual([{ fps: 30 }, { key: "v1" }, undefined]);
    complete(r);
    expect(old.method).toContain("AI motion"); // the argument is not changed
  });
  it("an amber sprint carries every cap its text carried: motion centre, short clip, reduced accuracy, video quality, hand-held", () => {
    const method =
      "AI motion timing · first movement → motion centre at the finish line (torso not read) · 33 ms per frame · hand-held: the camera moved 0.9% of the frame, so the time can be off by a few tenths of a second" +
      " · Short clip: 8 s recorded, under the 10 s minimum, so the result is capped at amber" +
      " · Reduced accuracy: frame rate 20 fps is under the 25 fps this test needs for a green result, so the result is capped at amber" +
      " · Video quality: the camera gave 1280x720 at 28 fps, below 1280x720 at 30 fps, so the result is capped at amber";
    const r = migrateResult({
      valid: true,
      value: 5.4,
      unit: "s",
      confidence: "AMBER",
      method,
      audit: [
        timing,
        {
          label: "Finish",
          detail: `finish read from the motion centre, not the torso, because ${MOTION_WHY}; capped at amber`,
          valid: false,
        },
        {
          label: "Short clip",
          detail: "Short clip: 8 s recorded, under the 10 s minimum, so the result is capped at amber",
          valid: true,
        },
        { label: "Phone limits", detail: "x", valid: true },
        { label: "Video quality", detail: "y", valid: true },
      ],
    });
    expect(codes(r)).toEqual([
      "FINISH_FROM_MOTION_CENTRE",
      "HAND_HELD",
      "SHORT_CLIP",
      "FRAME_RATE_LOW",
      "VIDEO_BELOW_REQUIRED",
    ]);
    expect(r.reasons[0].params).toEqual({ why: "FINISH_WHY_NO_POSE" });
    expect(r.reasons[1].params).toEqual({ camPct: 0.9 });
    expect(r.reasons[3].params).toEqual({ fps: 20, need: 25 });
    expect(r.reasons[4].params).toMatchObject({ w: 1280, h: 720, fps: 28, reqFps: 30 });
    expect(r.method.code).toBe("METHOD_SPRINT_MOTION");
    expect(r.audit.map((/** @type {any} */ a) => a.code)).toEqual(["AUDIT_TIMING_SPRINT", "FINISH_FROM_MOTION_CENTRE"]); // the cap lines became reasons
    expect(r.legacy).toBeUndefined();
    complete(r);
  });
  it("amber causes that the numbers of the old record prove: a slow frame, tracking gaps, a weak start", () => {
    const r = migrateResult({
      valid: true,
      value: 5.2,
      unit: "s",
      confidence: "AMBER",
      method: "AI motion timing · first movement → torso at the finish line · 52 ms per frame",
      audit: [
        { label: "Timing", detail: "5.20 s · 160 frames · 9 tracking gaps · start signal 1.2× noise", valid: true },
        finishPose,
      ],
    });
    expect(codes(r)).toEqual(["FRAME_TIME_HIGH", "TRACKING_GAPS", "START_SIGNAL_WEAK"]);
    complete(r);
  });
  it("a shuttle with legs: the legs stay, the audit is read, the always-amber reason is added", () => {
    const r = migrateResult({
      valid: true,
      value: 10.83,
      unit: "s",
      confidence: "AMBER",
      legs: [2.7, 2.71, 2.69, 2.73],
      method: "AI motion timing · first movement → torso over the start line after 4 lengths · 33 ms per frame",
      audit: [
        {
          label: "Timing",
          detail: "Total 10.83 s · legs 2.70 + 2.71 + 2.69 + 2.73 s · start signal 5.0× noise",
          valid: true,
        },
        finishPose,
      ],
    });
    expect(r.legs).toEqual([2.7, 2.71, 2.69, 2.73]);
    expect(codes(r)).toEqual(["SHUTTLE_LINES_UNVERIFIED"]);
    expect(r.audit[0]).toEqual({
      code: "AUDIT_TIMING_SHUTTLE",
      params: { time: 10.83, legs: [2.7, 2.71, 2.69, 2.73], ratio: 5 },
      valid: true,
    });
    complete(r);
  });
  it("a sit-up set with fouls, English and Hindi: the rep numbers and the rule ids come from the lines", () => {
    const old = {
      valid: true,
      value: 8,
      unit: "reps",
      confidence: "AMBER",
      kneeDeg: 95,
      fouls: 2,
      method: "AI State Machine (45s window) · 8/10 valid reps · Knees 95° (over 90°, flagged; reps still counted)",
      audit: [
        { label: "Rep #1", detail: "✅ Valid rep · Flat 8° → Curl 62° (Knee 95°⚠)", valid: true },
        { label: "Rep #2", detail: "🚫 FOUL — Rule 2a: hands unclasped from neck/head", valid: false },
        {
          label: "Rep #3",
          detail: "🚫 FOUL — नियम 2b: अधूरा कर्ल · नियम 2c: कोहनी ज़मीन पर सीधी वापस नहीं आई",
          valid: false,
        },
        { label: "Rep #11", detail: "Not counted: still in progress when the time ended", valid: false },
      ],
    };
    const r = migrateResult(old);
    expect(codes(r)).toEqual(["KNEE_OVER"]);
    expect(r.method).toEqual({ code: "METHOD_SITUPS", params: { windowSec: 45, counted: 8, reps: 10, kneeDeg: 95 } });
    expect(r.audit).toEqual([
      { code: "REP_VALID_KNEE_OVER", params: { n: 1, flatDeg: 8, curlDeg: 62, kneeDeg: 95, limit: 90 }, valid: true },
      { code: "REP_FOUL", params: { n: 2, rule: "2a", fouls: ["FOUL_2A"] }, valid: false, rule: "2a" },
      {
        code: "REP_FOUL",
        params: { n: 3, rule: "2b", fouls: ["FOUL_2B_PARTIAL", "FOUL_2C"] },
        valid: false,
        rule: "2b",
      },
      { code: "REP_IN_PROGRESS", params: { n: 11 }, valid: false },
    ]);
    expect([r.kneeDeg, r.fouls]).toEqual([95, 2]);
    expect(renderAudit(r.audit[2], "hi")).toContain("अधूरा कर्ल");
    complete(r);
  });
  it("a green sit-up set in a Hindi session", () => {
    const r = migrateResult({
      valid: true,
      value: 22,
      unit: "reps",
      confidence: "GREEN",
      method: "AI State Machine (45s window) · 22/22 valid reps · घुटने 75° ✓",
      audit: [],
    });
    expect([r.reasons, r.method]).toEqual([
      [],
      { code: "METHOD_SITUPS", params: { windowSec: 45, counted: 22, reps: 22, kneeDeg: 75 } },
    ]);
  });
  it("rejections in English and Hindi: too close, no start, a foul of the sit-and-reach hold, a broad-jump foul with its number", () => {
    const rej = (/** @type {string} */ method, /** @type {string} */ detail) =>
      migrateResult({
        valid: false,
        value: null,
        unit: "cm",
        confidence: "RED",
        method,
        audit: [{ label: "Rejected", detail, valid: false }],
      });
    const close = rej(
      "REJECTED — 📏 TOO CLOSE to camera (Step BACK)",
      "🚫 BLOCKED: Athlete is TOO CLOSE! Step BACK until heels are inside the GREEN Floor Zone.",
    );
    expect([codes(close), close.rejectKind, close.method, close.audit]).toEqual([
      ["TOO_CLOSE"],
      "nothing",
      null,
      [{ code: "TOO_CLOSE", valid: false }],
    ]);
    expect(codes(rej("अस्वीकृत — कैमरे से बहुत दूर (पास आएँ)", "x"))).toEqual(["TOO_FAR"]);
    expect(codes(rej("Start not detected", "No movement was seen at the start line."))).toEqual(["NO_START"]);
    expect(codes(rej("शुरुआत नहीं मिली", "x"))).toEqual(["NO_START"]);
    const hold = rej("FOUL — Reach not held for 2 s", "SAI rule: ...");
    expect([codes(hold), hold.rejectKind]).toEqual([["SITREACH_HOLD_NOT_HELD"], "foul"]);
    const walk = rej("FOUL — Preliminary walk-up before takeoff (31 cm)", "SAI Rule Foul: ...");
    expect([walk.reasons, walk.rejectKind]).toEqual([[{ code: "BJ_WALKUP", params: { cm: 31 } }], "foul"]);
    expect(
      codes(
        rej(
          "Time not realistic",
          "The measured time was 1.80 s. Check that the two lines are 30 m apart and that only the athlete moved.",
        ),
      ),
    ).toEqual(["TIME_NOT_REALISTIC"]);
    expect(
      rej(
        "Time not realistic",
        "The measured time was 1.80 s. Check that the two lines are 30 m apart and that only the athlete moved.",
      ).reasons[0].params,
    ).toEqual({ time: 1.8, lineM: 30 });
    expect(
      rej("Recording too short", "Keep recording until the athlete has crossed the start line on the fourth run.")
        .reasons[0].code,
    ).toBe("RECORDING_TOO_SHORT_SHUTTLE");
    expect(rej("3 of 2 laps seen".replace("3 of 2", "1 of 2"), "x").reasons[0]).toEqual({
      code: "RUN_LAPS_SEEN",
      params: { seen: 1, laps: 2 },
    });
    complete(close);
  });
  it("a sit-up rejection: the rep list stays, the reason is the foul", () => {
    const r = migrateResult({
      valid: false,
      value: null,
      unit: "reps",
      confidence: "RED",
      method: "REJECTED — 0/2 valid reps (rule foul)",
      kneeDeg: null,
      fouls: 2,
      audit: [
        { label: "Rep #1", detail: "🚫 FOUL — Rule 2a: hands unclasped from neck/head", valid: false },
        { label: "Rep #2", detail: "🚫 FOUL — Rule 2a: hands unclasped from neck/head", valid: false },
      ],
    });
    expect([codes(r), r.rejectKind, r.audit.map((/** @type {any} */ a) => a.code)]).toEqual([
      ["SITUP_ALL_FOULED"],
      "foul",
      ["REP_FOUL", "REP_FOUL"],
    ]);
    expect(
      codes(
        migrateResult({
          valid: false,
          value: null,
          unit: "reps",
          confidence: "RED",
          method: "No usable frames after 'go'",
          audit: [{ label: "No valid reps", detail: "x", valid: false }],
        }),
      ),
    ).toEqual(["SITUP_NO_FRAMES"]);
    expect(
      migrateResult({
        valid: false,
        value: null,
        unit: "reps",
        confidence: "RED",
        method: "FOUL (Rule 2c) — never lay flat on the back (lowest torso 40° > 28°)",
        audit: [{ label: "No valid reps", detail: "x", valid: false }],
      }).reasons[0].params,
    ).toEqual({ minTorso: 40, maxFlat: 28, minHip: 104 });
  });
  it("a posture-gate rejection is found from the guidance text the old record kept, in either language", () => {
    const en = migrateResult({
      valid: false,
      value: null,
      unit: "cm",
      confidence: "RED",
      method: "REJECTED — posture / landmark gate",
      audit: [{ label: "Rejected", detail: "Stand facing the camera with shoulders square.", valid: false }],
    });
    expect(codes(en)).toEqual(["GATE_FACE_CAMERA"]);
    const hi = migrateResult({
      valid: false,
      value: null,
      unit: "cm",
      confidence: "RED",
      method: "अस्वीकृत — पोस्चर गेट",
      audit: [{ label: "Rejected", detail: "कैमरे की ओर सीधा मुँह करके खड़े हों।", valid: false }],
    });
    expect(codes(hi)).toEqual(["GATE_FACE_CAMERA"]);
  });
  it("heights: an assumed distance, a long spread and unverified posture are read; an unsteady one is a rejection", () => {
    const method = "Height: 170.2 cm (assumes camera distance, unvalidated) · Dist 2.50 m · 120 frames median";
    const line = {
      label: "Standing Height",
      detail:
        "Height: 170.2 cm (assumes camera distance, unvalidated) · Dist 2.50 m · Body 630 px × 0.2700 cm/px · vertex: segmentation_mask · scale: distance · spread 4.1 cm · ⚠ posture not verified (legs not in view) · build 0.2.0 · 2026-11-30",
      valid: true,
    };
    const r = migrateResult({ valid: true, value: 170.2, unit: "cm", confidence: "AMBER", method, audit: [line] });
    expect(codes(r)).toEqual(["HEIGHT_NO_REFERENCE", "HEIGHT_SPREAD", "HEIGHT_POSTURE_UNVERIFIED"]);
    expect(r.audit[0]).toMatchObject({
      code: "AUDIT_HEIGHT",
      params: { h: 170.2, distM: 2.5, bodyPx: 630, cmPerPx: 0.27, vertex: "segmentation_mask", spread: 4.1 },
    });
    complete(r);
    const bad = migrateResult({
      valid: false,
      value: null,
      unit: "cm",
      confidence: "RED",
      method,
      audit: [{ ...line, detail: line.detail.replace("spread 4.1", "spread 7.5"), valid: false }],
    });
    expect([codes(bad), bad.reasons[0].params, bad.rejectKind]).toEqual([
      ["HEIGHT_UNSTEADY"],
      { spread: 7.5, maxCm: 5 },
      "nothing",
    ]);
  });
  it("jumps, the ball and the 800 m run", () => {
    const vj = migrateResult({
      valid: true,
      value: 30.7,
      unit: "cm",
      confidence: "AMBER",
      method:
        "AI Reach Jump · jump reach − standing reach 30.7 cm · Ankle lift 30.2 cm · Flight 500 ms · fingertip and ankle readings differ, check the recording · not side-on to the wall (0% of frames): stand side-on",
      audit: [
        {
          label: "Jump #1",
          detail: "30.7 cm (Ankles +30.2 cm · Hips +29.9 cm · Shoulders +30.0 cm · Airborne 500 ms)",
          valid: true,
        },
      ],
    });
    expect(codes(vj)).toEqual(["CROSS_CHECK_DISAGREE", "NOT_SIDE_ON"]);
    expect(vj.reasons[1].params).toEqual({ share: 0 });
    expect(vj.audit[0].params).toMatchObject({ n: 1, jumpCm: 30.7, flightMs: 500 });
    const bj = migrateResult({
      valid: true,
      value: 201.3,
      unit: "cm",
      confidence: "AMBER",
      method:
        "AI Broad Jump (Toe-to-Heel) · 201.3 cm · Two-foot lift +7.2 cm · Knee 120° · scale from age-table height 163 cm (Height not measured yet)",
      audit: [
        {
          label: "Standing Broad Jump",
          detail:
            "✅ Valid Two-Foot Jump: 201.3 cm (Toe→Heel 201.3 cm · CoM ΔX 210.0 cm · Lift +7.2 cm · Landing spread 9.0 cm ✓)",
          valid: true,
        },
      ],
    });
    expect(bj.reasons).toEqual([{ code: "NO_TAPE_REFERENCE_AGE", params: { cm: 163 } }]);
    const ball = migrateResult({
      valid: true,
      value: 612,
      unit: "cm",
      confidence: "AMBER",
      method: "AI ball tracking · first ground contact 6.12 m from the line · scale from the marker at 4 m",
      audit: [
        {
          label: "Landing",
          detail:
            "6.12 m · 22 tracked points in flight · beyond the marker, scale extended · sparse tracking near the landing",
          valid: true,
        },
      ],
    });
    expect(codes(ball)).toEqual(["BALL_BEYOND_MARKER", "BALL_SPARSE_TRACKING"]);
    const run = migrateResult({
      valid: true,
      value: 183,
      unit: "s",
      confidence: "GREEN",
      method: "AI lap timing · 2 crossings of the line over 800 m (400 m laps) · 33 ms per frame",
      audit: [{ label: "Timing", detail: "3:03 · laps 1:31 · 1:32 · start signal 4.0× noise", valid: true }],
    });
    expect([run.reasons, run.audit[0]]).toEqual([
      [],
      { code: "AUDIT_TIMING_RUN", params: { time: 183, lapTimes: [91, 92], ratio: 4 }, valid: true },
    ]);
    for (const x of [vj, bj, ball, run]) complete(x);
  });
  it("a sit-and-reach on the segment scale is amber for want of a reference", () => {
    const r = migrateResult({
      valid: true,
      value: 31.2,
      unit: "cm",
      confidence: "AMBER",
      method: "Rung 3 Segment Scale · Held reach 31.2 cm (tape reading, 23 cm = heel line)",
      audit: [
        {
          label: "Peak Held Reach",
          detail: "31.2 cm (tape reading, 23 cm = heel line) · Excursion 28.0 cm · Hold 2.10s · Knee ≥172° PASS",
          valid: true,
        },
      ],
    });
    expect(codes(r)).toEqual(["SITREACH_NO_REFERENCE"]);
    expect(r.audit[0].params).toEqual({ score: 31.2, excursion: 28, holdSec: 2.1, kneeDeg: 172 });
  });
  it("manual entries, typed in and overridden", () => {
    const typed = migrateResult({
      valid: true,
      value: 52,
      unit: "kg",
      confidence: "GREEN",
      method: "Assessor Protocol Entry",
      audit: [{ label: "Manual", detail: "Assessor entered 52 kg", valid: true }],
    });
    expect([typed.reasons, typed.method, typed.audit]).toEqual([
      [],
      { code: "METHOD_MANUAL_ENTRY" },
      [{ code: "AUDIT_MANUAL", params: { value: 52, unit: "kg" }, valid: true }],
    ]);
    const over = migrateResult({
      valid: true,
      value: 170,
      unit: "cm",
      confidence: "AMBER",
      method: "Rung 5 Manual Override",
      audit: [{ label: "Manual", detail: "Assessor entered 170 cm", valid: true }],
    });
    expect([codes(over), over.method.code]).toEqual([["MANUAL_OVERRIDE"], "METHOD_MANUAL_OVERRIDE"]);
  });

  describe("what cannot be read is kept, not guessed", () => {
    it("a green result with a method that is not known keeps its text under legacy and gets no reason", () => {
      const r = migrateResult({
        valid: true,
        value: 150.2,
        unit: "cm",
        confidence: "GREEN",
        method: "smoke",
        audit: [{ label: "Odd", detail: "something", valid: true }],
      });
      expect([r.method, r.reasons, r.legacy]).toEqual([
        { code: "LEGACY_TEXT" },
        [],
        { method: "smoke", audit: [{ label: "Odd", detail: "something", valid: true }] },
      ]);
    });
    it("an amber result with a method that is not known gets the reason LEGACY_TEXT", () => {
      const r = migrateResult({
        valid: true,
        value: 1,
        unit: "cm",
        confidence: "AMBER",
        method: "from a very old build",
        audit: [],
      });
      expect([codes(r), r.legacy]).toEqual([["LEGACY_TEXT"], { method: "from a very old build" }]);
    });
    it("an amber vertical jump whose old text says nothing about why is not given an invented reason", () => {
      const r = migrateResult({
        valid: true,
        value: 30.7,
        unit: "cm",
        confidence: "AMBER",
        method: "AI Reach Jump · jump reach − standing reach 30.7 cm · Ankle lift 30.2 cm · Flight 500 ms",
        audit: [],
      });
      expect(codes(r)).toEqual(["LEGACY_TEXT"]);
      expect(r.method.code).toBe("METHOD_VJUMP");
    });
    it("a rejection that is not recognised keeps its text and shows as LEGACY_TEXT, and is never a foul by guess", () => {
      const r = migrateResult({
        valid: false,
        value: null,
        unit: "cm",
        confidence: "RED",
        method: "Something new",
        audit: [{ label: "Rejected", detail: "Do this", valid: false }],
      });
      expect([codes(r), r.method, r.legacy, r.rejectKind]).toEqual([
        ["LEGACY_TEXT"],
        null,
        { method: "Something new", audit: [{ label: "Rejected", detail: "Do this", valid: false }] },
        undefined,
      ]);
    });
    it("a cap text that is not recognised is kept in legacy beside the codes that were", () => {
      const r = migrateResult({
        valid: true,
        value: 5.4,
        unit: "s",
        confidence: "AMBER",
        method:
          "AI motion timing · first movement → torso at the finish line · 33 ms per frame · Reduced accuracy: something odd, so the result is capped at amber",
        audit: [timing, finishPose],
      });
      expect(r.method.code).toBe("METHOD_SPRINT_TORSO");
      expect(r.legacy.method).toContain("something odd");
      expect(codes(r)).toEqual(["LEGACY_TEXT"]);
    });
    it("records with no method, no audit or nothing at all do not throw", () => {
      expect(codes(migrateResult({ valid: true, value: 1, confidence: "AMBER" }))).toEqual(["LEGACY_TEXT"]);
      expect(migrateResult({ valid: true, value: 1, confidence: "GREEN" }).reasons).toEqual([]);
      expect(migrateResult(null)).toBeNull();
      expect(migrateResult(undefined)).toBeUndefined();
    });
  });

  it("every old record migrated has a reason when it is not green, and a green one has none (property over the examples above)", () => {
    const samples = [
      { valid: true, value: 1, unit: "cm", confidence: "GREEN", method: "x", audit: [] },
      { valid: true, value: 1, unit: "cm", confidence: "AMBER", method: "x", audit: [] },
      { valid: false, value: null, unit: "cm", confidence: "RED", method: "x", audit: [] },
      {
        valid: false,
        value: null,
        unit: "cm",
        confidence: "RED",
        method: "TOO FAR",
        audit: [{ label: "Rejected", detail: "x", valid: false }],
      },
    ];
    for (const s of samples) {
      const r = migrateResult(s);
      if (r.confidence === "GREEN") expect(r.reasons).toEqual([]);
      else expect(r.reasons.length).toBeGreaterThan(0);
    }
  });
  it("leaves a record that is already schema 2 as it is (the same object)", () => {
    const r = {
      valid: true,
      value: 1,
      unit: "cm",
      confidence: "GREEN",
      reasons: [],
      method: { code: "METHOD_VJUMP" },
      audit: [],
    };
    expect(isStructured(r)).toBe(true);
    expect(migrateResult(r)).toBe(r);
    const rej = {
      valid: false,
      value: null,
      unit: "cm",
      confidence: "RED",
      reasons: [{ code: "NO_START" }],
      method: null,
      audit: [],
    };
    expect(migrateResult(rej)).toBe(rej);
    expect(
      migrateResult(migrateResult({ valid: true, value: 1, confidence: "GREEN", method: "x", audit: [] })),
    ).toEqual(migrateResult({ valid: true, value: 1, confidence: "GREEN", method: "x", audit: [] }));
  });
});

describe("migrateState", () => {
  const old = (/** @type {string} */ method) => ({
    valid: true,
    value: 5.1,
    unit: "s",
    confidence: "GREEN",
    method,
    audit: [],
  });
  const M = "AI motion timing · first movement → torso at the finish line · 33 ms per frame";
  it("migrates every result and every attempt in its history, sets the schema, and does not change its argument", () => {
    const st = {
      lang: "en",
      results: {
        "1:sprint_30m": {
          ...old(M),
          attemptsHistory: [
            old(M),
            {
              ...old(
                "AI motion timing · first movement → motion centre at the finish line (torso not read) · 33 ms per frame",
              ),
              confidence: "AMBER",
            },
          ],
        },
        "1:weight": old("Assessor Protocol Entry"),
      },
    };
    const copy = JSON.stringify(st);
    const out = migrateState(st);
    expect(JSON.stringify(st)).toBe(copy);
    expect(out.resultSchema).toBe(RESULT_SCHEMA);
    expect(out.lang).toBe("en");
    const r = out.results["1:sprint_30m"];
    expect(r.method.code).toBe("METHOD_SPRINT_TORSO");
    expect(r.attemptsHistory.map((/** @type {any} */ a) => a.method.code)).toEqual([
      "METHOD_SPRINT_TORSO",
      "METHOD_SPRINT_MOTION",
    ]);
    expect(r.attemptsHistory[1].reasons.length).toBeGreaterThan(0);
    expect(out.results["1:weight"].method.code).toBe("METHOD_MANUAL_ENTRY");
    expect(renderMethod(r.method, "hi")).toContain("AI");
  });
  it("leaves a state that is already at the current schema alone, and a missing state as it is", () => {
    const st = { resultSchema: RESULT_SCHEMA, results: { a: old("text that stays") } };
    expect(migrateState(st)).toBe(st);
    expect(migrateState(null)).toBeNull();
    expect(migrateState({})).toEqual({ results: {}, resultSchema: RESULT_SCHEMA });
  });
  it("runs once: migrating the output again changes nothing", () => {
    const once = migrateState({ results: { a: old(M) } });
    expect(migrateState(once)).toBe(once);
  });
});

describe("what the sync sends for the words of an attempt", () => {
  const attempt = {
    valid: true,
    value: 30.7,
    unit: "cm",
    confidence: "AMBER",
    method: { code: "METHOD_VJUMP", params: { jumpCm: 30.7, ankleCm: 30.2, flightMs: 500 } },
    reasons: [
      { code: "NO_TAPE_REFERENCE_AGE", params: { cm: 165 } },
      { code: "SHORT_CLIP", params: { seconds: 8, minSec: 15 } },
    ],
    audit: [
      {
        code: "AUDIT_JUMP",
        params: { n: 1, jumpCm: 30.7, ankleCm: 30.2, hipCm: 29, shCm: 29, flightMs: 500 },
        valid: true,
      },
      { code: "REP_FOUL", params: { n: 2, rule: "2a", fouls: ["FOUL_2A"] }, valid: false, rule: "2a" },
    ],
  };
  it("keeps the old fields in English (method as one line, audit with label and detail) and adds the codes beside them", () => {
    const t = syncAttemptText(attempt);
    expect(t.method).toBe(
      "AI Reach Jump · jump reach − standing reach 30.7 cm · Ankle lift 30.2 cm · Flight 500 ms · No scale reference in the frame: the scale comes from the height for the athlete's age, 165 cm (Height not measured yet), so the result is amber · Short clip: 8.00 s recorded, under the 15 s minimum, so the result is capped at amber",
    );
    expect(t.audit[0]).toMatchObject({ label: "Jump #1", valid: true, code: "AUDIT_JUMP", params: { n: 1 } });
    expect(t.audit[0].detail).toMatch(/^Jump #1: 30\.7 cm/);
    expect(t.audit[1]).toMatchObject({ label: "Rep #2", rule: "2a", valid: false });
    expect(t.reasons).toEqual([
      { code: "NO_TAPE_REFERENCE_AGE", params: { cm: 165 } },
      { code: "SHORT_CLIP", params: { seconds: 8, minSec: 15 } },
    ]);
  });
  it("is English whatever the language of the screen, and never more than the 20 reasons the server takes", () => {
    expect(
      syncAttemptText({ ...attempt, reasons: Array.from({ length: 30 }, () => ({ code: "LAPS_UNEVEN" })) }).reasons,
    ).toHaveLength(20);
    expect(JSON.stringify(syncAttemptText(attempt))).not.toMatch(/[ऀ-ॿ]/);
  });
  it("a rejection sends its reason as the method line; an older record sends its own words", () => {
    expect(englishMethodLine({ valid: false, method: null, reasons: [{ code: "NO_START" }] })).toMatch(
      /^Start not detected/,
    );
    const legacy = migrateResult({
      valid: true,
      value: 1,
      unit: "cm",
      confidence: "AMBER",
      method: "from a very old build",
      audit: [{ label: "Odd", detail: "d", valid: true }],
    });
    const t = syncAttemptText(legacy);
    expect(t.method).toBe("from a very old build");
    expect(t.audit).toEqual([{ label: "Odd", detail: "d", valid: true }]);
  });
});

// ---- M2: nothing readable in an old height record is dropped ----
describe("migrateResult: the scale, the off-wall correction and the posture line of an old height record", () => {
  const heightLine = (/** @type {string} */ tail) =>
    `Height: 170.2 cm (wall reference, unvalidated) · Dist 2.50 m · Body 630 px × 0.2700 cm/px · vertex: segmentation_mask${tail} · build 0.2.0 · 2026-11-30`;
  const method = "Height: 170.2 cm (wall reference, unvalidated) · Dist 2.50 m · 120 frames median";
  const old = (/** @type {string} */ tail) => ({
    valid: true,
    value: 170.2,
    unit: "cm",
    confidence: "AMBER",
    method,
    audit: [{ label: "Standing Height", detail: heightLine(tail), valid: true }],
  });
  it("a wall-mark record with all three: each becomes its own line, the way the scorer writes them now", () => {
    const r = migrateResult(
      old(
        " · scale: sticky note 150 cm · off-wall 12 cm (corrected) · spread 2.1 cm · ⚠ posture not verified (legs not in view)",
      ),
    );
    expect(r.audit).toEqual([
      {
        code: "AUDIT_HEIGHT",
        params: {
          h: 170.2,
          distM: 2.5,
          bodyPx: 630,
          cmPerPx: 0.27,
          vertex: "segmentation_mask",
          spread: 2.1,
          build: "0.2.0 · 2026-11-30",
        },
        valid: true,
      },
      { code: "AUDIT_HEIGHT_SCALE", params: { scale: "sticky note 150 cm" }, valid: true },
      { code: "AUDIT_HEIGHT_OFF_WALL", params: { cm: 12 }, valid: true },
      { code: "AUDIT_HEIGHT_POSTURE_UNVERIFIED", valid: false },
    ]);
    expect(codes(r)).toEqual(["HEIGHT_POSTURE_UNVERIFIED"]);
    expect(r.legacy).toBeUndefined();
    const words = r.audit.map((/** @type {any} */ a) => renderAudit(a, "en")).join(" | ");
    expect(words).toContain("sticky note 150 cm");
    expect(words).toContain("12 cm off the wall");
    expect(words).toContain("Posture not verified");
    complete(r);
  });
  it("only the parts that were there come back: none, or one of them", () => {
    expect(migrateResult(old(" · spread 2.1 cm")).audit.map((/** @type {any} */ a) => a.code)).toEqual([
      "AUDIT_HEIGHT",
    ]);
    expect(migrateResult(old(" · scale: marker · spread 2.1 cm")).audit.map((/** @type {any} */ a) => a.code)).toEqual([
      "AUDIT_HEIGHT",
      "AUDIT_HEIGHT_SCALE",
    ]);
    expect(
      migrateResult(old(" · off-wall 0 cm (corrected) · spread 2.1 cm")).audit.map((/** @type {any} */ a) => [
        a.code,
        a.params && a.params.cm,
      ]),
    ).toEqual([
      ["AUDIT_HEIGHT", undefined],
      ["AUDIT_HEIGHT_OFF_WALL", 0],
    ]);
  });
  it("a rejected height keeps the same lines, and the validity of the old line", () => {
    const bad = migrateResult({
      valid: false,
      value: null,
      unit: "cm",
      confidence: "RED",
      method,
      audit: [
        {
          label: "Standing Height",
          detail: heightLine(
            " · scale: marker · off-wall 5 cm (corrected) · spread 7.5 cm · ⚠ posture not verified (legs not in view)",
          ),
          valid: false,
        },
      ],
    });
    expect(codes(bad)).toEqual(["HEIGHT_UNSTEADY"]);
    expect(bad.audit.map((/** @type {any} */ a) => [a.code, a.valid])).toEqual([
      ["AUDIT_HEIGHT", false],
      ["AUDIT_HEIGHT_SCALE", false],
      ["AUDIT_HEIGHT_OFF_WALL", false],
      ["AUDIT_HEIGHT_POSTURE_UNVERIFIED", false],
    ]);
  });
});

describe("migrateResult: every number of a recognised old audit line is in the migrated record (property)", () => {
  /**
   * Every number written in a piece of data, as numbers: from number values and from the digits of strings.
   * @param {unknown} v
   * @returns {number[]}
   */
  const numbersIn = v => (JSON.stringify(v).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  /**
   * One old audit line of each kind the migration recognises, built from the numbers the property chooses (in the
   * format the old code wrote).
   */
  const d = (/** @type {number} */ n, /** @type {number} */ k) => (n / 10 ** k).toFixed(k);
  const int = fc.integer({ min: 1, max: 9999 });
  const lines = fc.oneof(
    fc
      .record({
        h: int,
        dist: int,
        px: int,
        cpp: int,
        spread: int,
        off: fc.option(fc.integer({ min: 0, max: 99 }), { nil: undefined }),
        scale: fc.boolean(),
        posture: fc.boolean(),
      })
      .map(o => ({
        label: "Standing Height",
        valid: true,
        nums: {
          h: o.h / 10,
          dist: o.dist / 100,
          px: o.px,
          cpp: o.cpp / 10000,
          spread: o.spread / 10,
          ...(o.off === undefined ? {} : { off: o.off }),
        },
        detail: `Height: ${d(o.h, 1)} cm (wall reference, unvalidated) · Dist ${d(o.dist, 2)} m · Body ${o.px} px × ${d(o.cpp, 4)} cm/px · vertex: mask${o.scale ? " · scale: marker" : ""}${o.off === undefined ? "" : ` · off-wall ${o.off} cm (corrected)`} · spread ${d(o.spread, 1)} cm${o.posture ? " · ⚠ posture not verified (legs not in view)" : ""} · build x`,
      })),
    fc.record({ s: int, e: int, h: int, k: fc.integer({ min: 100, max: 180 }) }).map(o => ({
      label: "Peak Held Reach",
      valid: true,
      nums: { s: o.s / 10, e: o.e / 10, h: o.h / 100, k: o.k },
      detail: `${d(o.s, 1)} cm (tape reading, 23 cm = heel line) · Excursion ${d(o.e, 1)} cm · Hold ${d(o.h, 2)}s · Knee ≥${o.k}° PASS`,
    })),
    fc.record({ t: int, f: int, g: fc.integer({ min: 0, max: 99 }), r: int }).map(o => ({
      label: "Timing",
      valid: true,
      nums: { t: o.t / 100, f: o.f, g: o.g, r: o.r / 10 },
      detail: `${d(o.t, 2)} s · ${o.f} frames · ${o.g} tracking gaps · start signal ${d(o.r, 1)}× noise`,
    })),
    fc.record({ t: int, a: int, b: int, c: int, d: int, r: int }).map(o => ({
      label: "Timing",
      valid: true,
      nums: { t: o.t / 100, a: o.a / 100, b: o.b / 100, c: o.c / 100, d: o.d / 100, r: o.r / 10 },
      detail: `Total ${d(o.t, 2)} s · legs ${d(o.a, 2)} + ${d(o.b, 2)} + ${d(o.c, 2)} + ${d(o.d, 2)} s · start signal ${d(o.r, 1)}× noise`,
    })),
    fc.record({ p: fc.integer({ min: 1, max: 99 }), dt: fc.integer({ min: -900, max: 900 }) }).map(o => ({
      label: "Finish",
      valid: true,
      nums: { p: o.p, dt: o.dt },
      detail: `finish read from the torso midpoint with the pose AI (${o.p} pose frames; ${o.dt} ms from the motion estimate)`,
    })),
    fc.record({ m: int, a: fc.integer({ min: 0, max: 99 }) }).map(o => ({
      label: "Landing",
      valid: true,
      nums: { m: o.m / 100, a: o.a },
      detail: `${d(o.m, 2)} m · ${o.a} tracked points in flight`,
    })),
    fc
      .record({
        n: fc.integer({ min: 1, max: 9 }),
        j: int,
        a: int,
        hp: int,
        sh: int,
        f: fc.integer({ min: 100, max: 900 }),
      })
      .map(o => ({
        label: `Jump #${o.n}`,
        valid: true,
        nums: { n: o.n, j: o.j / 10, a: o.a / 10, hp: o.hp / 10, sh: o.sh / 10, f: o.f },
        detail: `${d(o.j, 1)} cm (Ankles +${d(o.a, 1)} cm · Hips +${d(o.hp, 1)} cm · Shoulders +${d(o.sh, 1)} cm · Airborne ${o.f} ms)`,
      })),
    fc.record({ j: int, th: int, c: int, l: int, sp: int }).map(o => ({
      label: "Standing Broad Jump",
      valid: true,
      nums: { j: o.j / 10, th: o.th / 10, c: o.c / 10, l: o.l / 10, sp: o.sp / 10 },
      detail: `✅ Valid Two-Foot Jump: ${d(o.j, 1)} cm (Toe→Heel ${d(o.th, 1)} cm · CoM ΔX ${d(o.c, 1)} cm · Lift +${d(o.l, 1)} cm · Landing spread ${d(o.sp, 1)} cm ✓)`,
    })),
    fc
      .record({
        n: fc.integer({ min: 1, max: 60 }),
        fl: fc.integer({ min: 0, max: 40 }),
        cu: fc.integer({ min: 45, max: 120 }),
        kn: fc.integer({ min: 40, max: 170 }),
      })
      .map(o => ({
        label: `Rep #${o.n}`,
        valid: true,
        nums: { n: o.n, fl: o.fl, cu: o.cu, kn: o.kn },
        detail: `✅ Valid rep · Flat ${o.fl}° → Curl ${o.cu}° (Knee ${o.kn}°✓)`,
      })),
    fc
      .record({ v: int })
      .map(o => ({ label: "Manual", valid: true, nums: { v: o.v / 10 }, detail: `Assessor entered ${d(o.v, 1)} cm` })),
  );
  it("the numbers the old line held are all found again, and the line is recognised (not kept as old text)", () => {
    fc.assert(
      fc.property(lines, line => {
        const out = migrateResult({
          valid: true,
          value: 1,
          unit: "cm",
          confidence: "GREEN",
          method: "Assessor Protocol Entry",
          audit: [{ label: line.label, detail: line.detail, valid: line.valid }],
        });
        expect(out.legacy, `${line.label}: recognised`).toBeUndefined();
        const found = numbersIn(out.audit);
        for (const [name, n] of Object.entries(line.nums))
          expect(found, `${line.label}: ${name}=${n} in ${JSON.stringify(out.audit)}`).toContain(n);
      }),
      { numRuns: 300 },
    );
  });
});

// ---- m1: one odd record never stops the start-up ----
describe("migrateState: a record that cannot be read is kept, marked and reported", () => {
  const odd = {
    valid: true,
    value: 5,
    unit: "cm",
    confidence: "AMBER",
    method: "Assessor Protocol Entry",
    audit: [null],
  };
  it("audit [null]: migrateResult itself throws; migrateState keeps the record, marks it legacy, adds LEGACY_TEXT and reports the key", () => {
    expect(() => migrateResult(odd)).toThrow();
    /** @type {Array<{key: string, message: string}>} */ const seen = [];
    const out = migrateState(
      {
        results: {
          "1:height": odd,
          "2:height": {
            valid: true,
            value: 1,
            unit: "cm",
            confidence: "GREEN",
            method: "Assessor Protocol Entry",
            audit: [],
          },
        },
      },
      e => seen.push(e),
    );
    expect(seen.map(e => e.key)).toEqual(["1:height"]);
    expect(seen[0].message).toMatch(/\S/);
    const r = out.results["1:height"];
    expect([r.value, r.confidence, r.legacy.error, r.legacy.method, r.method, r.audit]).toEqual([
      5,
      "AMBER",
      true,
      "Assessor Protocol Entry",
      { code: "LEGACY_TEXT" },
      [],
    ]);
    expect(codes(r)).toEqual(["LEGACY_TEXT"]);
    expect(r.legacy.audit).toBeUndefined(); // a null holds nothing
    expect(isStructured(r)).toBe(true);
    expect(out.results["2:height"].reasons).toEqual([]); // the next record is migrated as usual
    expect(out.resultSchema).toBe(RESULT_SCHEMA);
    expect(() => syncAttemptText(r)).not.toThrow();
    expect(renderMethod(r.method, "en")).toBeTruthy();
  });
  it("a green record that cannot be read stays green with no reason; a rejection keeps its RED and its kind", () => {
    const green = migrateState({ results: { a: { ...odd, confidence: "GREEN" } } }).results.a;
    expect([green.confidence, green.reasons, green.legacy.error]).toEqual(["GREEN", [], true]);
    const red = migrateState({
      results: {
        a: { valid: false, value: null, unit: "cm", confidence: "RED", rejectKind: "foul", method: "x", audit: [null] },
      },
    }).results.a;
    expect([red.confidence, red.rejectKind, red.method, codes(red)]).toEqual(["RED", "foul", null, ["LEGACY_TEXT"]]);
  });
  it("attemptsHistory [null] and a history entry that throws: the entry is kept, the others are migrated, each failure is reported with its place", () => {
    /** @type {Array<{key: string}>} */ const seen = [];
    const good = {
      valid: true,
      value: 3,
      unit: "cm",
      confidence: "GREEN",
      method: "Assessor Protocol Entry",
      audit: [],
    };
    const st = migrateState({ results: { k: { ...good, attemptsHistory: [null, odd, good] } } }, e => seen.push(e));
    const h = st.results.k.attemptsHistory;
    expect(h[0]).toBeNull();
    expect([h[1].legacy.error, h[2].method]).toEqual([true, { code: "METHOD_MANUAL_ENTRY" }]);
    expect(seen.map(e => e.key)).toEqual(["k#1"]);
    expect(migrateState({ results: { k: { ...good, attemptsHistory: [null] } } }).results.k.attemptsHistory).toEqual([
      null,
    ]);
  });
  it("a result that is not an object (results: { k: 5 }), a missing results, and no callback at all, do not throw", () => {
    expect(migrateState({ results: { k: 5 } }).results).toEqual({ k: 5 });
    expect(migrateState({}).results).toEqual({});
    expect(migrateState({ results: "x" }).results).toEqual({});
    expect(() => migrateState({ results: { a: odd } })).not.toThrow();
    expect(migrateState(null)).toBeNull();
  });
  it("the page logs the failure as MIGRATE_RESULT_FAILED, with the key and the message", () => {
    const page = appText();
    expect(page).toMatch(/migrateState\(parsedSaved, e => logEvent\("error", "MIGRATE_RESULT_FAILED", e\)\)/);
  });
});

// ---- m2: a copy of the old state, before the first save of the migrated one ----
describe("the copy of the old state", () => {
  const old = {
    lang: "en",
    results: { a: { valid: true, value: 1, unit: "cm", confidence: "GREEN", method: "x", audit: [] } },
  };
  it("is kept for a state of schema 1, not for one that is already schema 2, not for nothing", () => {
    expect(legacyBackupDecision(JSON.stringify(old), old)).toBe("keep");
    expect(
      legacyBackupDecision(JSON.stringify({ ...old, resultSchema: RESULT_SCHEMA }), {
        ...old,
        resultSchema: RESULT_SCHEMA,
      }),
    ).toBe("not-needed");
    expect(legacyBackupDecision(null, null)).toBe("not-needed");
    expect(legacyBackupDecision("", null)).toBe("not-needed");
  });
  it("is limited in size: exactly the limit is kept, one more character is not", () => {
    expect(legacyBackupDecision("x".repeat(LEGACY_BACKUP_MAX_CHARS), old)).toBe("keep");
    expect(legacyBackupDecision("x".repeat(LEGACY_BACKUP_MAX_CHARS + 1), old)).toBe("too-large");
  });
  it("the page writes it before anything saves the migrated state, and logs when it is skipped or refused", () => {
    const page = appText();
    const at = (/** @type {string} */ s) => page.indexOf(s);
    expect(at("localStorage.setItem(LEGACY_BACKUP_KEY, rawSaved)")).toBeGreaterThan(0);
    // It stands in state.js, before the state is made; the only place that saves (save.js) needs that state first.
    const made = read("web/src/app/state.js");
    expect(made.indexOf("localStorage.setItem(LEGACY_BACKUP_KEY")).toBeLessThan(made.indexOf("export const state ="));
    expect(made).not.toMatch(/import .*save\.js/);
    expect(read("web/src/app/save.js")).toMatch(/import \{ state \} from "\.\/state\.js"/);
    expect(page).toContain('logEvent("warn", "MIGRATE_BACKUP_SKIPPED"');
    expect(page).toContain('logEvent("warn", "MIGRATE_BACKUP_FAILED"');
    expect(LEGACY_BACKUP_KEY).not.toBe("sai_ios_state_v5");
  });
});

// ---- m3: one constant for the band, the reason and the migration ----
describe("the limits of the bands are named once", () => {
  const read = (/** @type {string} */ f) => fs.readFileSync(path.resolve(import.meta.dirname, "../..", f), "utf8");
  it("migrate.js writes the same limits as the scorer's reasons, from the same constants", () => {
    const sprint = migrateResult({
      valid: true,
      value: 5.2,
      unit: "s",
      confidence: "AMBER",
      method: "AI motion timing · first movement → torso at the finish line · 52 ms per frame",
      audit: [
        { label: "Timing", detail: "5.20 s · 160 frames · 9 tracking gaps · start signal 1.2× noise", valid: true },
        finishPose,
      ],
    });
    expect(sprint.reasons.map((/** @type {any} */ x) => x.params)).toEqual([
      { frameMs: 52, maxMs: GREEN_FRAME_MS },
      { gaps: 9, maxGaps: GREEN_MAX_GAPS },
      { ratio: 1.2, minRatio: GREEN_MIN_START_RATIO },
    ]);
    const height = migrateResult({
      valid: true,
      value: 170,
      unit: "cm",
      confidence: "AMBER",
      method: "Height: 170.0 cm (tape/person reference, unvalidated) · Dist 2.50 m · 120 frames median",
      audit: [
        {
          label: "Standing Height",
          detail:
            "Height: 170.0 cm (tape/person reference, unvalidated) · Dist 2.50 m · Body 630 px × 0.2700 cm/px · vertex: m · spread 4.1 cm · build x",
          valid: true,
        },
      ],
    });
    expect(height.reasons[0].params.maxCm).toBe(HEIGHT_GREEN_SPREAD_CM_LEGACY);
    expect(HEIGHT_GREEN_SPREAD_CM_LEGACY).toBe(3.5); // the limit the old build used: an old record is explained by the rule it was made under
    const unsteady = migrateResult({
      valid: false,
      value: null,
      unit: "cm",
      confidence: "RED",
      method: "Height: 170.0 cm (tape/person reference, unvalidated) · Dist 2.50 m · 120 frames median",
      audit: [
        {
          label: "Standing Height",
          detail:
            "Height: 170.0 cm (tape/person reference, unvalidated) · Dist 2.50 m · Body 630 px × 0.2700 cm/px · vertex: m · spread 7.5 cm · build x",
          valid: false,
        },
      ],
    });
    expect(unsteady.reasons[0].params.maxCm).toBe(HEIGHT_VALID_SPREAD_CM);
    expect(
      migrateResult({
        valid: false,
        value: null,
        unit: "cm",
        confidence: "RED",
        method: "REJECTED — sitting still (<5.0 cm forward reach)",
        audit: [{ label: "Rejected", detail: "x", valid: false }],
      }).reasons[0].params,
    ).toEqual({ minCm: SITREACH_MIN_EXCURSION_CM });
    const never = migrateResult({
      valid: false,
      value: null,
      unit: "reps",
      confidence: "RED",
      method: "FOUL (Rule 2c) — never lay flat on the back (lowest torso 40° > 28°)",
      audit: [{ label: "No valid reps", detail: "x", valid: false }],
    });
    expect(never.reasons[0].params).toEqual({ minTorso: 40, maxFlat: 28, minHip: 104 });
    const cycle = migrateResult({
      valid: false,
      value: null,
      unit: "reps",
      confidence: "RED",
      method: "No sit-up curl cycle (torso 12° range)",
      audit: [{ label: "No valid reps", detail: "x", valid: false }],
    });
    expect(cycle.reasons[0].params).toMatchObject({ maxFlat: 28, minTop: 46 });
    const knee = migrateResult({
      valid: true,
      value: 22,
      unit: "reps",
      confidence: "AMBER",
      method: "AI State Machine (45s window) · 22/22 valid reps · Knees 150° (over 90°)",
      audit: [],
    });
    expect(knee.reasons[0].params).toEqual({ kneeDeg: 150, limit: KNEE_AMBER_DEG });
  });
  it("no band condition and no reason in the page or in migrate.js carries a bare limit", () => {
    const page = read("web/index.html"),
      mig = read("web/src/storage/migrate.js");
    const bare = [
      /\ban\.frameMs\s*[<>]=?\s*\d/,
      /\ban\.gaps\s*[<>]=?\s*\d/,
      /\ban\.ratio\s*[<>]=?\s*\d/,
      /\bspread\s*[<>]=?\s*\d/,
      /\broll\s*[<>]=?\s*\d/,
      /\bframeMs\s*[<>]=?\s*\d/,
      /max(?:Ms|Cm|Deg|Gaps)\s*:\s*\d/,
      /minRatio\s*:\s*\d/,
      /minCm\s*:\s*\d/,
      /limit\s*:\s*\d/,
      /maxFlat\s*:\s*\d/,
      /minHip\s*:\s*\d/,
      /minTop\s*:\s*\d/,
      /\bexcursion\s*<\s*\d/,
      /crossDiffCm\s*[<>]=?\s*-?\d/,
      /0\.65\s*\*\s*centerTravelCm|1\.05\s*\*\s*centerTravelCm/,
    ];
    for (const re of bare) {
      expect(re.test(page), `index.html has a bare limit: ${re}`).toBe(false);
      expect(re.test(mig), `migrate.js has a bare limit: ${re}`).toBe(false);
    }
  });
});
