// Sit-ups: the set-up words and what the recording screen shows (src/tests/sit-ups). The counting itself:
// tests/fitness/sit-ups/situpCounter.test.js.
import { describe, it, expect } from "vitest";
import { situpsSetupHtml, situpsSetupWords } from "@src/tests/sit-ups/setup.js";
import { noEmoji } from "@src/ui/parts/kit.js";
import { situpsLiveWords, showSitupsLive, FLASH_MS } from "@src/tests/sit-ups/liveWords.js";

it("the status line has no emoji, and keeps its words, numbers and ticks", () => {
  expect(noEmoji("\u2705 FLAT ON BACK (8\u00b0) \u00b7 Knee 75\u00b0 \u2713: \u2B06\uFE0F Curl Up!")).toBe(
    "FLAT ON BACK (8\u00b0) \u00b7 Knee 75\u00b0 \u2713: Curl Up!",
  );
});

const live = (/** @type {any} */ o = {}) => ({
  lang: "en",
  phase: "go",
  counting: true,
  done: false,
  reps: 3,
  fouls: 1,
  leftSec: 31.2,
  flash: null,
  flashAgeMs: 0,
  ...o,
});

describe("the set-up screen", () => {
  it("has reminders only, the folded live numbers, and no A4 sheet or reset", () => {
    const h = situpsSetupHtml("en");
    expect(h).toContain('<div class="k-row" id="suView"');
    expect(h).toContain('<div class="k-row" id="suStart"');
    expect(h).toContain('id="liveNumbersBody"');
    expect(h).not.toMatch(/hsA4Row|btnSprintReset/);
  });
  it("Done follows the page, and the missing declaration is named, in both languages", () => {
    const st = (/** @type {boolean} */ ready) =>
      /** @type {any} */ ({ a4: "finding", ground: "none", declNeeded: !ready, ready });
    expect(situpsSetupWords(st(false), "en")).toMatchObject({
      done: false,
      good: false,
      need: "Before Done: tick both statements.",
    });
    expect(situpsSetupWords(st(true), "en")).toMatchObject({ done: true, good: true, need: "" });
    expect(situpsSetupWords(st(false), "hi").need).toMatch(/[ऀ-ॿ]/);
  });
});

describe("the recording screen", () => {
  it("says ready and go before the count, then the count, the time left and the fouls", () => {
    expect(situpsLiveWords(live({ phase: "lie", why: "hands", counting: false }))).toMatchObject({
      big: "",
      small: "Hands behind the neck",
    });
    expect(situpsLiveWords(live({ phase: "lie", why: "flat", counting: false })).small).toBe("Lie flat on the back");
    expect(situpsLiveWords(live({ phase: "ready", counting: false })).big).toBe("Ready");
    expect(situpsLiveWords(live({ phase: "go", counting: false, lang: "hi" })).big).toBe("शुरू");
    expect(situpsLiveWords(live())).toMatchObject({
      count: "REPS 3 · FOULS 1",
      big: "3",
      small: "32 s · Fouls 1",
      last: "",
    });
    expect(situpsLiveWords(live({ done: true, leftSec: 0 })).small).toBe("Time up · Fouls 1");
  });
  it("tells for a moment whether the last one counted, and why not", () => {
    expect(situpsLiveWords(live({ flash: { ok: true } })).last).toBe("+1");
    expect(situpsLiveWords(live({ flash: { ok: false, why: "hands" } }))).toMatchObject({
      last: "Not counted: hands",
      bad: true,
    });
    expect(situpsLiveWords(live({ flash: { ok: false, why: "hands" }, flashAgeMs: FLASH_MS })).last).toBe("");
  });
  it("writes the live region only when the words change, so a reader hears each sit-up once (KI-008)", () => {
    let writes = 0,
      text = "";
    const region = {
      get textContent() {
        return text;
      },
      set textContent(v) {
        text = v;
        writes++;
      },
    };
    const doc = /** @type {any} */ ({
      getElementById: (/** @type {string} */ id) => (id === "liveRepCount" ? region : null),
    });
    showSitupsLive(doc, live());
    showSitupsLive(doc, live({ leftSec: 30 }));
    expect(writes).toBe(1);
    showSitupsLive(doc, live({ reps: 4 }));
    expect([writes, text]).toEqual([2, "REPS 4 · FOULS 1"]);
  });
});
