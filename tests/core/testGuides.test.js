// The on-screen guide of every test: at most five numbered steps in English and Hindi, then More detail (owner decision 11 Dec, items 2d and 2e). Text only.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { TEST_GUIDES, GUIDE_MAX_STEPS, guideSteps } from "@src/core/testGuides.js";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
const KEYS = ["height", "weight", "sit_and_reach", "vertical_jump", "broad_jump", "medicine_ball_throw", "sprint_30m", "shuttle_run", "sit_ups", "endurance_run"];
const CAMERA = KEYS.filter(k => k !== "weight");
const DEVANAGARI = /[ऀ-ॿ]/;

describe("every test has a guide of at most five numbered steps, in both languages", () => {
  it("all ten tests are there, no extra", () => { expect(Object.keys(TEST_GUIDES).sort()).toEqual([...KEYS].sort()); });
  for (const k of KEYS) {
    it(`${k}: 1 to ${GUIDE_MAX_STEPS} steps, the same number in English and Hindi, none empty, Hindi really Hindi`, () => {
      const en = guideSteps(k, "en"), hi = guideSteps(k, "hi");
      expect(en.length).toBeGreaterThanOrEqual(1);
      expect(en.length).toBeLessThanOrEqual(GUIDE_MAX_STEPS);
      expect(hi.length).toBe(en.length);
      for (const x of [...en, ...hi]) expect(x.trim().length).toBeGreaterThan(8);
      for (const x of hi) expect(x).toMatch(DEVANAGARI);
    });
  }
  it("an unknown test has no steps", () => { expect(guideSteps("nope", "en")).toEqual([]); });
});

describe("the phone is on a stand or a fixed surface, never held (owner decision 11 Dec)", () => {
  for (const k of CAMERA) {
    it(`${k}: the first step puts the phone on a stand or a fixed surface, with a distance or place, in both languages`, () => {
      const en = guideSteps(k, "en")[0], hi = guideSteps(k, "hi")[0];
      if (k === "height") { expect(en).toMatch(/on a stand\b.*Do not hold it/); expect(hi).toMatch(/स्टैंड पर.*हाथ में न पकड़ें/); return; }      // 23 Dec 2026: the Height page's own words (src/tests/height/heightText.js)
      expect(en).toMatch(/on a stand( or a fixed surface|, a stool or a pile of books)/);      // the vertical jump guide is in plain words for a school teacher (12 Dec)
      expect(hi).toMatch(/स्टैंड( या (किसी )?स्थिर सतह|, स्टूल या किताबों के ढेर) पर/);
      expect(en).toMatch(/\d+(\.\d+)?( to \d+)? ?m\b|\bfloor\b|\bwall\b|\blane\b|\btrack\b|\bline\b/i);
    });
  }
  it("no guide, hint or card anywhere on the page tells the assessor to hold the phone steady", () => {
    expect(page).not.toMatch(/held steady|hold the phone steady|Hold the phone steady|hold the phone still|स्थिर पकड़|स्थिर और समतल पकड़/);
    for (const k of KEYS) for (const lang of /** @type {const} */ (["en", "hi"])) expect(guideSteps(k, lang).join(" ")).not.toMatch(/held steady|hold the phone|स्थिर पकड़|हाथ में पकड़ें/);
  });
});

describe("the test-specific points of the 11 Dec plan are in the steps", () => {
  const all = (/** @type {string} */ k, /** @type {"en"|"hi"} */ l) => guideSteps(k, l).join(" ");
  it("Height (23 Dec 2026): the page's four steps, the A4 sheet found by the camera itself, then the red button", () => {
    expect(guideSteps("height", "en")).toHaveLength(4);
    expect(all("height", "en")).toMatch(/A4 sheet/); expect(all("height", "en")).toMatch(/finds the A4 sheet by itself/); expect(all("height", "en")).toMatch(/red button/);
    expect(all("height", "hi")).toMatch(/A4 शीट/); expect(all("height", "hi")).toMatch(/लाल बटन/);
  });
  it("Sit and Reach: the two heel marks 15 cm each side of the tape", () => {
    expect(all("sit_and_reach", "en")).toMatch(/15 cm to each side/); expect(all("sit_and_reach", "hi")).toMatch(/15 cm/);
  });
  it("vertical jump: plain words for a school teacher: the phone place, the A4 paper and the exact buttons to tap, and 'no step, no run' said BEFORE the jump (12 Dec rewrite)", () => {
    const en = guideSteps("vertical_jump", "en"), hi = guideSteps("vertical_jump", "hi");
    expect(en).toHaveLength(5); expect(hi).toHaveLength(5);
    expect(en[0]).toMatch(/on a stand, a stool or a pile of books, facing the wall/); expect(en[0]).toMatch(/Do not hold it in your hand/);
    expect(en[1]).toMatch(/A4 paper/); expect(en[1]).toMatch(/yellow line/); expect(en[1]).toMatch(/do not move the phone/);
    expect(hi[1]).toMatch(/पीली रेखा/);
    expect(en[2]).toMatch(/Point 1, the standing reach/); expect(en[3]).toMatch(/Point 2, the jump reach/); expect(en[3]).toMatch(/point 2 minus point 1/);
    expect(en.findIndex(x => /Point 1/.test(x))).toBeLessThan(en.findIndex(x => /no step, no run/.test(x)));
    expect(en[4]).toMatch(/heels came off the floor/);
    expect(hi.join(" ")).toMatch(/कोई कदम नहीं, दौड़ नहीं/);
  });
  it("broad jump: the camera distance, the take-off line marker, and the heels visible on landing", () => {
    expect(guideSteps("broad_jump", "en")[0]).toMatch(/3 to 4 m/); expect(all("broad_jump", "en")).toMatch(/yellow line/); expect(all("broad_jump", "en")).toMatch(/heels visible at landing/);
    expect(all("broad_jump", "hi")).toMatch(/एड़ियाँ दिखें/);
  });
  it("medicine ball: numbered steps, the throw line and the marker, the ball weights", () => {
    expect(guideSteps("medicine_ball_throw", "en").length).toBe(5); expect(all("medicine_ball_throw", "en")).toMatch(/Set throw line/); expect(all("medicine_ball_throw", "en")).toMatch(/2 kg for males, 1 kg for females/);
  });
  it("weight: the photo must be sharp and show the whole display", () => { expect(all("weight", "en")).toMatch(/whole display[^.]*sharp/); expect(all("weight", "hi")).toMatch(/पूरा डिस्प्ले/); });
  it("sit-ups: the phone and the partner position (this build keeps the fixed countdown: the Ready tap is not in it)", () => {
    expect(guideSteps("sit_ups", "en")[0]).toMatch(/2 to 2\.5 m[^.]*30 to 50 cm above the floor/); expect(all("sit_ups", "en")).toMatch(/partner/);
    expect(all("sit_ups", "en")).not.toMatch(/tap Ready/i);
  });
});

describe("the page shows them", () => {
  it("the protocol card renders the numbered steps, with the old text behind More detail", () => {
    expect(page).toMatch(/import \{ guideSteps \} from "\.\/src\/core\/testGuides\.js";/);
    expect(page).toMatch(/function testGuideHtml\(/);
    expect(page).toMatch(/<ol class="guide-steps"/);
    expect(page).toMatch(/\$\{testGuideHtml\(bt\)\}/);
  });
  it("every camera test's guide names the buttons of the full-screen flow: Start capture and then the red button (the jump says it as its own steps; Height's button is Start)", () => {
    expect(guideSteps("height", "en").join(" ")).toMatch(/Press Start, then the red button/); expect(guideSteps("height", "hi").join(" ")).toMatch(/Start दबाएँ, फिर लाल बटन/);
    for (const k of ["sprint_30m", "shuttle_run", "sit_ups"]) { expect(guideSteps(k, "en").join(" ")).toMatch(/Press Start, then the red button/); expect(guideSteps(k, "hi").join(" ")).toMatch(/Start दबाएँ, फिर लाल बटन/); }      // the new test pages: their button is Start too
    for (const k of ["sit_and_reach", "broad_jump", "medicine_ball_throw", "endurance_run"]) {
      expect(guideSteps(k, "en").join(" ")).toMatch(/Start capture/); expect(guideSteps(k, "hi").join(" ")).toMatch(/Start capture/);
      expect(guideSteps(k, "en").join(" ")).toMatch(/red button/); expect(guideSteps(k, "hi").join(" ")).toMatch(/लाल बटन/);
      expect(guideSteps(k, "en").join(" ")).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
