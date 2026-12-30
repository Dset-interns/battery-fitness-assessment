// The catalogue of result codes (src/scoring/reasons.js): every code has English and Hindi, every number a template
// names is a number the
// producers supply, and the renderers make the words from the stored code at the moment of showing.
import { describe, it, expect } from "vitest";
import {
  CATALOGUE,
  placeholders,
  renderReason,
  renderMethod,
  renderAudit,
  renderReasons,
  englishLabel,
  isFoulCode,
  rejectKindOf,
  reason,
  foulCode,
  finishWhyCode,
  withReasons,
} from "@src/scoring/reasons.js";
import { FINISH_REASONS } from "@src/tests/shared/runFinish.js";
import { checkContinuity, FINDING_CODES } from "@src/integrity/continuity.js";

const KINDS = ["reject", "reason", "method", "audit", "part"];
const DEVANAGARI = /[ऀ-ॿ]/;

describe("the catalogue", () => {
  const entries = Object.entries(CATALOGUE);
  it("is large enough to cover the app's results", () => {
    expect(entries.length).toBeGreaterThan(140);
  });
  it("names every code in UPPER_SNAKE", () => {
    for (const [code] of entries) expect(code, code).toMatch(/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/);
  });
  it("gives every code a known kind and non-empty English AND Hindi text, the Hindi in Devanagari", () => {
    for (const [code, e] of entries) {
      expect(KINDS, code).toContain(e.kind);
      expect(e.en.trim().length, `${code} en`).toBeGreaterThan(3);
      expect(e.hi.trim().length, `${code} hi`).toBeGreaterThan(3);
      expect(e.hi, `${code} hi is Hindi`).toMatch(DEVANAGARI);
    }
  });
  it("uses well-formed placeholders, and the Hindi names no number the English does not", () => {
    for (const [code, e] of entries) {
      for (const text of [e.en, e.hi])
        expect(text.replace(/\{\w+(:[^:}]*(:[^}]*)?)?\}/g, ""), `${code}: a stray brace`).not.toMatch(/[{}]/);
      const en = new Set(placeholders(e.en));
      for (const name of placeholders(e.hi))
        expect(en.has(name), `${code}: Hindi names {${name}} that the English does not`).toBe(true);
    }
  });
  it("marks only rejections as fouls", () => {
    for (const [code, e] of entries) if (e.foul) expect(e.kind, code).toBe("reject");
  });
  it("lists the rule fouls the handbook names (sit-and-reach hold, knees, two hands, fingertips, palms, toes, heels, bouncing, jerks; jump run-up, standing reach; broad-jump toe over the take-off line; broad-jump fouls; sit-up rules)", () => {
    const fouls = entries
      .filter(([, e]) => e.foul)
      .map(([c]) => c)
      .sort();
    expect(fouls).toEqual([
      "BJ_STEPPED_BACK",
      "BJ_TOE_OVER_LINE",
      "BJ_TWO_FOOT",
      "BJ_WALKUP",
      "SITREACH_BOUNCING",
      "SITREACH_FINGERTIPS_NOT_ALIGNED",
      "SITREACH_HEELS_TOO_WIDE",
      "SITREACH_HOLD_NOT_HELD",
      "SITREACH_JERKY",
      "SITREACH_KNEES",
      "SITREACH_PALMS_NOT_DOWN",
      "SITREACH_TOES_NOT_UP",
      "SITREACH_UNEVEN_REACH",
      "SITUP_ALL_FOULED",
      "SITUP_ALL_INCOMPLETE",
      "SITUP_NEVER_FLAT",
      "VJ_RUNUP",
    ]);
  });
  it("has the code behind every sub-phrase a template points at (the finish reasons and the sit-up fouls)", () => {
    for (const v of Object.values(FINISH_REASONS)) expect(CATALOGUE[finishWhyCode(v)], v).toBeDefined();
    expect(finishWhyCode("nonsense")).toBe("FINISH_WHY_UNKNOWN");
    for (const label of ["2a", "2b-pushoff", "2b-partial", "2b-knees", "2c"])
      expect(CATALOGUE[foulCode(label)], label).toBeDefined();
  });
  it("has the codes the spec names", () => {
    for (const c of [
      "SHORT_CLIP",
      "FRAME_RATE_LOW",
      "VIDEO_BELOW_REQUIRED",
      "NOT_SIDE_ON",
      "NO_TAPE_REFERENCE",
      "FINISH_FROM_MOTION_CENTRE",
      "REP_FOUL",
      "NO_START",
      "LEGACY_TEXT",
    ])
      expect(CATALOGUE[c], c).toBeDefined();
  });
});

describe("the renderers", () => {
  it("make the words of the stored code in either language from the same data", () => {
    const r = { code: "SHORT_CLIP", params: { seconds: 20, minSec: 30 } };
    expect(renderReason(r, "en")).toBe(
      "Short clip: 20.00 s recorded, under the 30 s minimum, so the result is capped at amber",
    );
    expect(renderReason(r, "hi")).toContain("20");
    expect(renderReason(r, "hi")).toMatch(DEVANAGARI);
    expect(renderReason(r, "en")).not.toBe(renderReason(r, "hi"));
  });
  it("format numbers by their placeholder: decimals, percent of a share, minutes and seconds, a list, a code", () => {
    expect(
      renderMethod({ code: "METHOD_VJUMP", params: { jumpCm: 30.66, ankleCm: 30.2, flightMs: 500.4 } }, "en"),
    ).toBe("AI Reach Jump · jump reach − standing reach 30.7 cm · Ankle lift 30.2 cm · Flight 500 ms");
    expect(renderReason({ code: "NOT_SIDE_ON", params: { share: 0.123 } }, "en")).toContain("only 12% of the frames");
    expect(
      renderAudit({ code: "AUDIT_TIMING_RUN", params: { time: 183.4, lapTimes: [91.2, 92.3], ratio: 4 } }, "en"),
    ).toBe("3:03 · laps 1:31 · 1:32 · start signal 4.0 times the noise");
    expect(
      renderAudit(
        { code: "AUDIT_TIMING_SHUTTLE", params: { time: 10.8, legs: [2.7, 2.71, 2.69, 2.7], ratio: 4 } },
        "en",
      ),
    ).toContain("legs 2.70 + 2.71 + 2.69 + 2.70 s");
    expect(renderReason({ code: "FINISH_FROM_MOTION_CENTRE", params: { why: "FINISH_WHY_GAP" } }, "en")).toContain(
      "because the pose frames around the crossing were too far apart;",
    );
    expect(
      renderAudit({ code: "REP_FOUL", params: { n: 3, rule: "2b", fouls: ["FOUL_2B_PARTIAL", "FOUL_2C"] } }, "en"),
    ).toBe("Rep #3: foul (rule 2b): partial curl · elbows did not return flat to the floor");
  });
  it("show a missing or non-finite number as a dash and never print undefined or NaN", () => {
    expect(renderReason({ code: "FRAME_RATE_LOW", params: { fps: null } }, "en")).toContain(
      "frame rate of – fps is under the – fps",
    );
    expect(renderReason({ code: "HAND_HELD", params: { camPct: NaN } }, "en")).not.toMatch(/NaN|undefined/);
    expect(renderReason({ code: "HAND_HELD" }, "hi")).not.toMatch(/undefined/);
  });
  it("show an unknown code as the code itself, never as a guess, and nothing for no item", () => {
    expect(renderReason({ code: "FROM_A_NEWER_APP" }, "hi")).toBe("FROM_A_NEWER_APP");
    expect([renderReason(null, "en"), renderMethod(undefined, "en"), renderAudit(null, "hi")]).toEqual(["", "", ""]);
  });
  it("treat any language but hi as English, and join several reasons", () => {
    expect(renderReason({ code: "LAPS_UNEVEN" }, /** @type {any} */ ("fr"))).toBe(
      renderReason({ code: "LAPS_UNEVEN" }, "en"),
    );
    expect(
      renderReasons([{ code: "LAPS_UNEVEN" }, { code: "TRAVEL_DISAGREE" }], "en", " | ").split(" | "),
    ).toHaveLength(2);
    expect(renderReasons(undefined, "en")).toBe("");
  });
  it("give a short English label for exports, with the rep number where there is one", () => {
    expect(englishLabel("SHORT_CLIP")).toBe("Short clip");
    expect(englishLabel("NO_TAPE_REFERENCE_AGE")).toBe("No tape reference age");
    expect(englishLabel("REP_FOUL", { n: 4 })).toBe("Rep #4");
    expect(englishLabel("REP_FOUL")).toBe("Rep #?");
  });
  it("know which rejections count as an attempt", () => {
    expect([isFoulCode("VJ_RUNUP"), isFoulCode("NO_START"), isFoulCode("X")]).toEqual([true, false, false]);
    expect([rejectKindOf("SITUP_NEVER_FLAT"), rejectKindOf("TOO_CLOSE")]).toEqual(["foul", "nothing"]);
  });
  it("build stored items without empty params, and add reasons without repeating a code or changing the result", () => {
    expect(reason("LAPS_UNEVEN")).toEqual({ code: "LAPS_UNEVEN" });
    expect(reason("SHORT_CLIP", { seconds: 1, minSec: 2 })).toEqual({
      code: "SHORT_CLIP",
      params: { seconds: 1, minSec: 2 },
    });
    const base = { reasons: [reason("LAPS_UNEVEN")] },
      more = withReasons(base, reason("LAPS_UNEVEN"), reason("TRAVEL_DISAGREE"));
    expect(more.reasons.map(r => r.code)).toEqual(["LAPS_UNEVEN", "TRAVEL_DISAGREE"]);
    expect(base.reasons).toHaveLength(1);
    expect(
      withReasons(/** @type {{reasons?: import("@src/scoring/reasons.js").Reason[]}} */ ({}), reason("LAPS_UNEVEN"))
        .reasons,
    ).toHaveLength(1);
  });
});

describe("attempts and retakes (ruling C23, KHOJ best of the permitted attempts)", () => {
  const codes = [
    "RETAKE_INTERRUPTED",
    "RETAKE_EQUIPMENT",
    "RETAKE_CAPTURE",
    "RETAKE_SIGNAL",
    "RETAKE_ENTRY",
    "RETAKE_OTHER",
    "AUDIT_RETAKE",
    "AUDIT_REPLACES",
    "ATTEMPT_RETAKEN",
    "ATTEMPT_NOT_COUNTED",
    "RETAKE_PENDING",
    "ATTEMPTS_LEGACY_RECOUNT",
  ];
  it("has every code the attempt handling stores, in both languages", () => {
    for (const c of codes) {
      expect(CATALOGUE[c], c).toBeDefined();
      expect(CATALOGUE[c].hi, c).toMatch(DEVANAGARI);
    }
  });
  it("the audit line names the attempt, the reason and the replacement, in English and Hindi", () => {
    const set = { code: "AUDIT_RETAKE", params: { n: 2, why: "RETAKE_INTERRUPTED" } };
    expect(renderAudit(set, "en")).toBe(
      "Attempt 2 set aside by the assessor: retake, not a fair opportunity (Interrupted: someone or something got in the way)",
    );
    expect(renderAudit(set, "hi")).toMatch(DEVANAGARI);
    const rep = { code: "AUDIT_REPLACES", params: { n: 3, replaces: 2, why: "RETAKE_INTERRUPTED" } };
    expect(renderAudit(rep, "en")).toMatch(/Attempt 3 replaces attempt 2/);
  });
  it("the reasons of a set-aside attempt, one beyond the number allowed, a pending retake and a recount all render with their numbers", () => {
    expect(renderReason({ code: "ATTEMPT_NOT_COUNTED", params: { permitted: 3 } }, "en")).toMatch(/first 3 attempts/);
    expect(renderReason({ code: "ATTEMPT_RETAKEN", params: { why: "RETAKE_OTHER", by: 4 } }, "en")).toBe(
      "Set aside: retake, not a fair opportunity (Another reason, in the assessor's judgement)",
    );
    expect(
      renderReason({ code: "ATTEMPTS_LEGACY_RECOUNT", params: { recorded: 4, permitted: 3, was: 55, now: 41 } }, "en"),
    ).toMatch(/55.*41/);
    expect(renderReason({ code: "RETAKE_PENDING", params: { n: 1 } }, "hi")).toMatch(DEVANAGARI);
  });
  it("none of them is a rule foul (a retake is the assessor's call, not the athlete's fault)", () => {
    for (const c of codes) expect(isFoulCode(c), c).toBe(false);
  });
});

describe("Height and Weight: the latest reading stands (owner decision 8 Dec)", () => {
  it("has the codes for a superseded reading, in both languages", () => {
    for (const c of ["AUDIT_SUPERSEDED", "ATTEMPT_SUPERSEDED"]) {
      expect(CATALOGUE[c], c).toBeDefined();
      expect(CATALOGUE[c].hi, c).toMatch(DEVANAGARI);
    }
  });
  it("the audit line keeps the earlier value and its time", () => {
    const x = {
      code: "AUDIT_SUPERSEDED",
      params: { n: 1, value: 171.2, unit: "cm", by: 3, at: "2026-12-08T10:15:00.000Z" },
    };
    expect(renderAudit(x, "en")).toBe(
      "Reading 1 (171.2 cm, 2026-12-08T10:15:00.000Z) was replaced by the later reading 3",
    );
    expect(renderAudit(x, "hi")).toMatch(DEVANAGARI);
  });
  it("is not a rule foul and not a rejection", () => {
    for (const c of ["AUDIT_SUPERSEDED", "ATTEMPT_SUPERSEDED"]) {
      expect(isFoulCode(c)).toBe(false);
      expect(CATALOGUE[c].kind).not.toBe("reject");
    }
  });
});

describe("what broke a recording (src/integrity/continuity.js)", () => {
  /**
   * The five breaks the phone itself reported: each caps a green result at amber, so each is a reason with a whole
   * sentence.
   */
  const REPORTED = [
    "TAKE_APP_IN_BACKGROUND",
    "TAKE_CAMERA_INTERRUPTED",
    "TAKE_RECORDER_PAUSED",
    "TAKE_CAMERA_LOST",
    "TAKE_RECORDER_FAILED",
  ];
  it("every finding code is in the catalogue in both languages: the five reported breaks are reasons, the two that rest on an own-design limit are phrases", () => {
    expect([...FINDING_CODES].sort()).toEqual([...REPORTED, "TAKE_FILE_SHORTER", "TAKE_FRAMES_STOPPED"].sort());
    for (const code of FINDING_CODES) {
      expect(CATALOGUE[code], code).toBeDefined();
      expect(CATALOGUE[code].hi, code).toMatch(DEVANAGARI);
      expect(CATALOGUE[code].kind, code).toBe(REPORTED.includes(code) ? "reason" : "part"); // a phrase can never change a result's band
    }
  });
  it("the text is made from the numbers the check gives, with nothing left unfilled, in both languages", () => {
    const T0 = 1000,
      every33 = Array.from({ length: 600 }, (_, i) => T0 + 33 * (i + 1));
    const c = checkContinuity({
      startedMs: T0,
      stoppedMs: T0 + 20_000,
      fileDurationMs: 15_000,
      frameTimesMs: every33.filter(t => t < T0 + 5000 || t > T0 + 7500),
      events: [
        { type: "hidden", tMs: T0 + 5000 },
        { type: "visible", tMs: T0 + 7500 },
        { type: "track_muted", tMs: T0 + 9000 },
        { type: "track_unmuted", tMs: T0 + 9400 },
        { type: "recorder_paused", tMs: T0 + 11_000 },
        { type: "recorder_resumed", tMs: T0 + 11_200 },
        { type: "track_ended", tMs: T0 + 15_000 },
        { type: "recorder_error", tMs: T0 + 16_000 },
      ],
    });
    expect(new Set(c.findings.map(f => f.code))).toEqual(new Set(FINDING_CODES));
    for (const f of c.findings)
      for (const lang of /** @type {const} */ (["en", "hi"])) {
        const text = renderReason(f, lang);
        expect(text, `${f.code} ${lang}`).not.toMatch(/[{}–]|undefined|NaN/); // every placeholder filled; "–" is what a missing number reads as
        expect(text.length, f.code).toBeGreaterThan(10);
      }
    expect(renderReason(c.findings[0], "en")).toBe(
      "Recording interrupted: the app was in the background at 5.0 s for 2.5 s, so the result is capped at amber. Check it, or record again",
    );
    expect(
      renderReason(
        c.findings.find(f => f.code === "TAKE_CAMERA_LOST"),
        "en",
      ),
    ).toBe(
      "Recording interrupted: the camera stopped at 15.0 s, so the result is capped at amber. Check it, or record again",
    );
    expect(
      renderReason(
        c.findings.find(f => f.code === "TAKE_FILE_SHORTER"),
        "en",
      ),
    ).toBe("the saved video is 5.0 s shorter than the 20.0 s recorded");
    expect(renderReason(c.findings[0], "hi")).toMatch(/5\.0 सेकंड पर ऐप 2\.5 सेकंड/);
    expect(renderReason(c.findings[0], "hi")).toMatch(/एम्बर/);
  });
  it("a phrase starts in lower case and has no full stop: the page may put it inside a sentence", () => {
    for (const code of FINDING_CODES.filter(c => !REPORTED.includes(c))) {
      expect(CATALOGUE[code].en, code).toMatch(/^[a-z]/);
      expect(CATALOGUE[code].en, code).not.toMatch(/\.$/);
      expect(CATALOGUE[code].hi, code).not.toMatch(/।$/);
    }
  });
  it("the five reasons have a short English label for the pilot file, and the camera reason says what it saw", () => {
    for (const code of REPORTED) expect(englishLabel(code, { atSec: 1, forSec: 1 })).toBe("Recording interrupted");
    expect(renderReason({ code: "CAMERA_SOURCE_SUSPECT", params: { label: "OBS Virtual Camera" } }, "en")).toBe(
      "The camera looks like a virtual or fake camera (OBS Virtual Camera), so the result is capped at amber: record with the phone's own camera",
    );
    expect(renderReason({ code: "CAMERA_SOURCE_SUSPECT", params: { label: "OBS Virtual Camera" } }, "hi")).toMatch(
      /OBS Virtual Camera.*एम्बर/,
    );
    expect(CATALOGUE.CAMERA_SOURCE_SUSPECT.kind).toBe("reason");
  });
});
