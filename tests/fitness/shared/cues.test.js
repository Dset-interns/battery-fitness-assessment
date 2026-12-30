// The spoken and sounded signals of a test (src/tests/shared/cues.js).
import { describe, it, expect, beforeEach } from "vitest";
import { unlockAudio, playCue, CUES } from "@src/tests/shared/cues.js";
import { getLog, clearLog } from "@src/shared/log.js";

// Stand-ins for the browser's audio and speech objects: only the parts cues.js touches. The src types the environment
// as a loose record.
/**
 * @typedef {{ frequency: { value: number }, connect(): void, start(at: number): void, stop(at: number): void,
 *   startAt?: number, stopAt?: number }} FakeOscillator
 */
/** @returns {Record<string, any>} */
const fakeCtx = () => {
  const made = /** @type {FakeOscillator[]} */ ([]);
  /** @type {Record<string, any>} */
  const ctx = {
    currentTime: 10,
    state: "suspended",
    destination: {},
    resumed: false,
    made,
    resume() {
      this.resumed = true;
    },
    createGain: () => ({ gain: { value: 0 }, connect() {} }),
    createOscillator: () => {
      /** @type {FakeOscillator} */
      const o = {
        frequency: { value: 0 },
        connect() {},
        start(at) {
          o.startAt = at;
        },
        stop(at) {
          o.stopAt = at;
        },
      };
      made.push(o);
      return o;
    },
  };
  return ctx;
};
/** @param {{ speech?: boolean }} [o] @returns {Record<string, any>} */
const fakeEnv = ({ speech = true } = {}) => {
  const said = /** @type {unknown[]} */ ([]);
  /** @type {Record<string, any>} */
  const env = {
    AudioContext: function () {
      return fakeCtx();
    },
  };
  if (speech) {
    env.speechSynthesis = { speak: (/** @type {unknown} */ u) => said.push(u) };
    env.SpeechSynthesisUtterance = /** @this {{ text?: string }} @param {string} text */ function (text) {
      this.text = text;
    };
  }
  env.said = said;
  return env;
};
beforeEach(clearLog);

describe("sit-up cues", () => {
  it("has ready, go and stop, each with English and Hindi words and a beep pattern", () => {
    for (const k of ["ready", "go", "stop"])
      expect([typeof CUES[k].en, typeof CUES[k].hi, CUES[k].beeps.length > 0]).toEqual(["string", "string", true]);
  });
  it("unlockAudio makes a context and resumes it", () => {
    const c = unlockAudio(fakeEnv());
    expect(c.resumed).toBe(true);
  });
  it("plays the beeps at the scheduled times and says the word in English", () => {
    const env = fakeEnv(),
      ctx = unlockAudio(env);
    expect(playCue("ready", { ctx, lang: "en", env })).toEqual({ beeped: true, spoken: true });
    expect(
      ctx.made.map((/** @type {{ frequency: { value: number }, startAt?: number, stopAt?: number }} */ o) => [
        o.frequency.value,
        o.startAt,
        o.stopAt,
      ]),
    ).toEqual([
      [660, 10, 10.12],
      [660, 10.22, 10.34],
    ]);
    expect([env.said[0].text, env.said[0].lang]).toEqual(["Ready", "en-IN"]);
  });
  it("says the word in Hindi when the app is in Hindi", () => {
    const env = fakeEnv(),
      ctx = unlockAudio(env);
    playCue("go", { ctx, lang: "hi", env });
    expect([env.said[0].text, env.said[0].lang]).toEqual(["शुरू", "hi-IN"]);
  });
  it("still beeps when the phone has no speech voice", () => {
    const env = fakeEnv({ speech: false }),
      ctx = unlockAudio(env);
    expect(playCue("stop", { ctx, lang: "en", env })).toEqual({ beeped: true, spoken: false });
    expect(getLog()).toEqual([]);
  });
  it("with no audio at all it says so, and logs a warning instead of staying silent about it", () => {
    const env = {};
    expect(unlockAudio(env)).toBeNull();
    expect(playCue("go", { ctx: null, lang: "en", env })).toEqual({ beeped: false, spoken: false });
    expect(getLog().map(e => e.code)).toEqual(["CUE_NO_AUDIO_CONTEXT", "CUE_SILENT"]);
  });
  it("a failing oscillator is logged and the word is still said", () => {
    const env = fakeEnv(),
      ctx = unlockAudio(env);
    ctx.createOscillator = () => {
      throw new Error("boom");
    };
    expect(playCue("go", { ctx, lang: "en", env })).toEqual({ beeped: false, spoken: true });
    expect(getLog().map(e => e.code)).toEqual(["CUE_AUDIO_FAILED"]);
  });
  it("a failing speech engine is logged and the beep is still played", () => {
    const env = fakeEnv(),
      ctx = unlockAudio(env);
    env.speechSynthesis.speak = () => {
      throw new Error("no voice");
    };
    expect(playCue("go", { ctx, lang: "en", env })).toEqual({ beeped: true, spoken: false });
    expect(getLog().map(e => e.code)).toEqual(["CUE_SPEECH_FAILED"]);
  });
  it("a context that cannot be created is logged", () => {
    const env = {
      AudioContext: function () {
        throw new Error("blocked");
      },
    };
    expect(unlockAudio(env)).toBeNull();
    expect(getLog().map(e => e.code)).toEqual(["CUE_AUDIO_FAILED"]);
  });
});
