// Audible cues for the sit-up test: "ready", "go" and "stop" (KHOJ K-9.9, K-9.10: the timer gives the signal 'ready-go' and stops the
// performance on the word 'stop'). Every cue is a beep pattern (works with no installed voice, so it works offline) and, where the
// phone has a speech voice, the word as well in the app's language. The cue never decides anything: counting is driven by the frame
// clock, not by when a sound happened to play.
//
// Not pure by nature (it makes sound), so it takes its environment as a parameter and is tested with fakes.
import { logEvent } from "./log.js";

/** Time from pressing Start to the spoken "ready", and to "go": own design. The handbook fixes no timing; the lead-in lets the athlete lie down. */
export const READY_AT_MS = 1500;
export const GO_AT_MS = 3500;

/** @type {Record<string, {en: string, hi: string, beeps: Array<[number, number, number]>}>} beeps: [frequency Hz, start s, length s] */
export const CUES = {
  ready: { en: "Ready", hi: "तैयार", beeps: [[660, 0, 0.12], [660, 0.22, 0.12]] },
  go: { en: "Go", hi: "शुरू", beeps: [[1046, 0, 0.45]] },
  hold: { en: "Stand still", hi: "स्थिर खड़े रहें", beeps: [[1046, 0, 0.45]] },      // Height: the countdown is over, the measuring begins
  stop: { en: "Stop", hi: "रुकिए", beeps: [[880, 0, 0.18], [880, 0.28, 0.18], [880, 0.56, 0.4]] },
};

/**
 * Create (and resume) the audio context. Call it from the tap on Start: a phone allows sound only after a tap.
 * @param {Record<string, any>} [env]  globalThis, or a fake in tests
 * @returns {any|null} the context, or null when the phone has none (a warning is logged)
 */
export function unlockAudio(env = globalThis) {
  const Ctx = env.AudioContext || env.webkitAudioContext;
  if (!Ctx) { logEvent("warn", "CUE_NO_AUDIO_CONTEXT"); return null; }
  try {
    const ctx = new Ctx();
    if (ctx.state === "suspended" && typeof ctx.resume === "function") ctx.resume();
    return ctx;
  } catch (e) {
    logEvent("warn", "CUE_AUDIO_FAILED", { stage: "unlock", message: String(e && /** @type {Error} */ (e).message) });
    return null;
  }
}

/**
 * Play one cue.
 * @param {"ready"|"go"|"hold"|"stop"} kind
 * @param {{ctx: any|null, lang: "en"|"hi", env?: Record<string, any>}} o
 * @returns {{beeped: boolean, spoken: boolean}}  what actually happened; both false means the assessor heard nothing
 */
export function playCue(kind, { ctx, lang, env = globalThis }) {
  const cue = CUES[kind];
  let beeped = false, spoken = false;
  if (ctx) {
    try {
      const t0 = ctx.currentTime;
      for (const [hz, start, len] of cue.beeps) {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.frequency.value = hz; gain.gain.value = 0.25;
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t0 + start); osc.stop(t0 + start + len);
      }
      beeped = true;
    } catch (e) {
      logEvent("warn", "CUE_AUDIO_FAILED", { stage: "beep", cue: kind, message: String(e && /** @type {Error} */ (e).message) });
    }
  }
  if (env.speechSynthesis && env.SpeechSynthesisUtterance) {
    try {
      const u = new env.SpeechSynthesisUtterance(lang === "hi" ? cue.hi : cue.en);
      u.lang = lang === "hi" ? "hi-IN" : "en-IN";
      env.speechSynthesis.speak(u);
      spoken = true;
    } catch (e) {
      logEvent("warn", "CUE_SPEECH_FAILED", { cue: kind, message: String(e && /** @type {Error} */ (e).message) });
    }
  }
  if (!beeped && !spoken) logEvent("warn", "CUE_SILENT", { cue: kind });
  return { beeped, spoken };
}
