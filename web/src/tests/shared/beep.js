// @ts-nocheck
// One short tone while recording: side-on the athlete does not see the screen.

export function jgBeep(cap, /** @type {number} */ hz) {
  if (!cap.jgAudio) return;
  const o = cap.jgAudio.createOscillator();
  const v = cap.jgAudio.createGain();
  o.frequency.value = hz;
  v.gain.value = 0.5;
  o.connect(v).connect(cap.jgAudio.destination);
  o.start();
  o.stop(cap.jgAudio.currentTime + 0.2);
}
