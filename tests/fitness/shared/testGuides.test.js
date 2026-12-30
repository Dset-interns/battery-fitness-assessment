// The on-screen guide of every test: at most five numbered steps in English and Hindi, then More detail (owner
// decision 11 Dec, items 2d and 2e). Text only.
import { appText, notImported } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import { TEST_GUIDES, GUIDE_MAX_STEPS, guideSteps } from "@src/tests/testGuides.js";

const page = appText();
const KEYS = [
  "height",
  "weight",
  "sit_and_reach",
  "vertical_jump",
  "broad_jump",
  "medicine_ball_throw",
  "sprint_30m",
  "shuttle_run",
  "sit_ups",
  "endurance_run",
];
const CAMERA = KEYS.filter(k => k !== "weight");
const DEVANAGARI = /[ऀ-ॿ]/;

describe("every test has a guide of at most five numbered steps, in both languages", () => {
  it("all ten tests are there, no extra", () => {
    expect(Object.keys(TEST_GUIDES).sort()).toEqual([...KEYS].sort());
  });
  for (const k of KEYS) {
    it(`${k}: 1 to ${GUIDE_MAX_STEPS} steps, the same number in English and Hindi, none empty, Hindi really Hindi`, () => {
      const en = guideSteps(k, "en"),
        hi = guideSteps(k, "hi");
      expect(en.length).toBeGreaterThanOrEqual(1);
      expect(en.length).toBeLessThanOrEqual(GUIDE_MAX_STEPS);
      expect(hi.length).toBe(en.length);
      for (const x of [...en, ...hi]) expect(x.trim().length).toBeGreaterThan(8);
      for (const x of hi) expect(x).toMatch(DEVANAGARI);
    });
  }
  it("an unknown test has no steps", () => {
    expect(guideSteps("nope", "en")).toEqual([]);
  });
});

describe("the phone is on a stand or a fixed surface, never held (owner decision 11 Dec)", () => {
  for (const k of CAMERA) {
    it(`${k}: the first step puts the phone on a stand or a fixed surface, with a distance or place, in both languages`, () => {
      const en = guideSteps(k, "en")[0],
        hi = guideSteps(k, "hi")[0];
      if (k === "height") {
        expect(en).toMatch(/on a stand\b.*Do not hold it/);
        expect(hi).toMatch(/स्टैंड पर.*हाथ में न पकड़ें/);
        return;
      } // 23 Dec 2026: the Height page's own words (src/tests/height/guide.js)
      expect(en).toMatch(/on a stand( or a fixed surface|, a stool or a pile of books)/); // the vertical jump guide is in plain words for a school teacher (12 Dec)
      expect(hi).toMatch(/स्टैंड( या (किसी )?स्थिर सतह|, स्टूल या किताबों के ढेर) पर/);
      expect(en).toMatch(/\d+(\.\d+)?( to \d+)? ?m\b|\bfloor\b|\bwall\b|\blane\b|\btrack\b|\bline\b/i);
    });
  }
  it("no guide, hint or card anywhere on the page tells the assessor to hold the phone steady", () => {
    expect(page).not.toMatch(
      /held steady|hold the phone steady|Hold the phone steady|hold the phone still|स्थिर पकड़|स्थिर और समतल पकड़/,
    );
    for (const k of KEYS)
      for (const lang of /** @type {const} */ (["en", "hi"]))
        expect(guideSteps(k, lang).join(" ")).not.toMatch(/held steady|hold the phone|स्थिर पकड़|हाथ में पकड़ें/);
  });
});

describe("the test-specific points of the 11 Dec plan are in the steps", () => {
  const all = (/** @type {string} */ k, /** @type {"en"|"hi"} */ l) => guideSteps(k, l).join(" ");
  it("Height (23 Dec 2026): the page's four steps, the A4 sheet found by the camera itself, then the red button", () => {
    expect(guideSteps("height", "en")).toHaveLength(4);
    expect(all("height", "en")).toMatch(/A4 sheet/);
    expect(all("height", "en")).toMatch(/finds the A4 sheet by itself/);
    expect(all("height", "en")).toMatch(/red button/);
    expect(all("height", "hi")).toMatch(/A4 शीट/);
    expect(all("height", "hi")).toMatch(/लाल बटन/);
  });
  it("Sit and Reach (27 Dec 2026, no tape any more): the phone in front of the feet, heels about 30 cm apart, the knees watched by the tester", () => {
    const en = all("sit_and_reach", "en"),
      hi = all("sit_and_reach", "hi");
    expect(en).toMatch(/in front of the feet/);
    expect(en).toMatch(/heels about 30 cm apart/);
    expect(en).toMatch(/Watch that the knees stay straight/);
    expect(en).toMatch(/hold the farthest point still for 2 seconds/);
    expect(en).not.toMatch(/side-on|floor tape|box/);
    expect(hi).toMatch(/पैरों के सामने/);
    expect(hi).toMatch(/30 cm/);
    expect(hi).toMatch(/घुटने सीधे/);
  });
  it("vertical jump (28 Dec 2026, sized by the measured height): the phone place, standing straight first, the two lines, 'no step, no run' said BEFORE the jump, and no sheet or wall", () => {
    const en = guideSteps("vertical_jump", "en"),
      hi = guideSteps("vertical_jump", "hi");
    expect(en).toHaveLength(5);
    expect(hi).toHaveLength(5);
    expect(en[0]).toMatch(/3 m from the student/);
    expect(en[0]).toMatch(/Do not hold it in your hand/);
    expect(en[1]).toMatch(/arms down/);
    expect(en[1]).toMatch(/Height test first/);
    expect(hi[1]).toMatch(/ऊँचाई टेस्ट/);
    expect(en[2]).toMatch(/Line 1, the standing reach/);
    expect(en[2]).toMatch(/3, 2, 1/);
    expect(en[3]).toMatch(/Line 2, the jump reach/);
    expect(en[3]).toMatch(/no step, no run/);
    expect(en[3]).toMatch(/line 2 minus line 1/);
    expect(en.join(" ")).not.toMatch(/A4|yellow line|facing the wall/);
  });
  it("broad jump: where the phone stands, no tape and no sheet (the app draws both lines, user 28 Dec 2026), and the heels visible on landing", () => {
    expect(guideSteps("broad_jump", "en")[0]).toMatch(/about 1 m high and 4 m from the lane/);
    expect(all("broad_jump", "en")).toMatch(/No tape line and no A4 sheet: the app draws both lines on the floor/);
    expect(all("broad_jump", "en")).toMatch(/do the Height test first/);
    expect(all("broad_jump", "en")).toMatch(/with the heels visible, and stays there without a step/);
    expect(all("broad_jump", "hi")).toMatch(/एड़ियाँ दिखें/);
  });
  it("medicine ball: numbered steps, no tape and no marker (read from the recording, user 28 Dec 2026), both distances, the ball weights", () => {
    expect(guideSteps("medicine_ball_throw", "en").length).toBe(5);
    expect(all("medicine_ball_throw", "en")).toMatch(/No tape, no marker, nothing to tap/);
    expect(all("medicine_ball_throw", "en")).toMatch(/do the Height test first/);
    expect(all("medicine_ball_throw", "en")).toMatch(
      /from the heels, which is the score, and from the point of release/,
    );
    expect(all("medicine_ball_throw", "hi")).toMatch(/न टेप, न मार्कर/);
    expect(all("medicine_ball_throw", "en")).toMatch(/2 kg for males, 1 kg for females/);
  });
  it("weight: the photo must be sharp and show the whole display", () => {
    expect(all("weight", "en")).toMatch(/whole display[^.]*sharp/);
    expect(all("weight", "hi")).toMatch(/पूरा डिस्प्ले/);
  });
  it("sit-ups: the phone and the partner position (this build keeps the fixed countdown: the Ready tap is not in it)", () => {
    expect(guideSteps("sit_ups", "en")[0]).toMatch(/2 to 2\.5 m[^.]*30 to 50 cm above the floor/);
    expect(all("sit_ups", "en")).toMatch(/partner/);
    expect(all("sit_ups", "en")).not.toMatch(/tap Ready/i);
  });
});

describe("the page shows them", () => {
  it("the protocol card renders the numbered steps, with the old text behind More detail", () => {
    expect(notImported(["guideSteps"])).toEqual([]);
    expect(page).toMatch(/function testGuideHtml\(/);
    expect(page).toMatch(/<ol class="guide-steps"/);
    expect(page).toMatch(/\$\{testGuideHtml\(bt\)\}/);
  });
  it("every camera test's guide names the buttons of the full-screen flow: Start capture and then the red button (the jump says it as its own steps; Height's button is Start)", () => {
    expect(guideSteps("height", "en").join(" ")).toMatch(/Press Start, then the red button/);
    expect(guideSteps("height", "hi").join(" ")).toMatch(/Start दबाएँ, फिर लाल बटन/);
    for (const k of [
      "sprint_30m",
      "shuttle_run",
      "endurance_run",
      "sit_ups",
      "sit_and_reach",
      "broad_jump",
      "medicine_ball_throw",
    ]) {
      expect(guideSteps(k, "en").join(" ")).toMatch(/Press Start, then the red button/);
      expect(guideSteps(k, "hi").join(" ")).toMatch(/Start दबाएँ, फिर लाल बटन/);
    } // the new test pages: their button is Start too
  });
});
