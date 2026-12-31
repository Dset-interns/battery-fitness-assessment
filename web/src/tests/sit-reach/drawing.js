// Sit and reach: the moving drawing at the top of its page: the phone on its stand in front of the feet, and the
// athlete, who stands facing it, sits down with straight open legs, reaches forward between the feet and holds for two
// seconds. The film and the times of the lines are in styles/reach-film.css. Pure: the language in, SVG out.
import { esc } from "../../ui/parts/kit.js";
import { drawnPart, phoneStand, room, shade, timer } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** In front of the feet, looking at the athlete; its screen shows the athlete sitting. */
const STAND = phoneStand("phone-stand-reach.webp", 306, 212, 0.85);

/** The sheet with the drawings of the athlete; styles/reach-film.css moves it behind a window of one drawing. */
const FILM = `<svg x="-49.83" y="-138.75" width="95.01" height="150.18" viewBox="0 0 95.01 150.18"><image class="sr-film" href="reach-film.webp" width="950.1" height="1351.62" preserveAspectRatio="none"/></svg>`;

/**
 * The line at the heels, the line at the fingertips, and between them a band: the score. With the panel pulled down
 * the view goes up to the athlete (hr-view).
 * @param {string} lang
 */
export const reachDrawing = lang => {
  const label = L(
    lang,
    "Phone on a stand in front of the feet. The athlete stands facing it, sits down with straight legs, heels about 30 cm apart, reaches forward along the floor between the feet and holds for two seconds; two lines mark the heels and the fingertips",
    "पैरों के सामने स्टैंड पर फ़ोन। एथलीट उसकी ओर मुँह करके खड़ा होता है, पैर सीधे करके बैठता है, एड़ियाँ लगभग 30 cm दूर, पैरों के बीच फ़र्श पर आगे पहुँचता है और दो सेकंड रुकता है; दो रेखाएँ एड़ियाँ और उँगलियों के सिरे दिखाती हैं",
  );
  const lines =
    drawnPart("sr", "heels", "hr-mark", "M141.5 195.6L219.5 186.2") +
    drawnPart("sr", "tips", "hr-mark", "M154.7 200.2L222.7 192") +
    drawnPart("sr", "gap", "sr-band", "M147.3 198.2L221.3 189.2");
  const shades = `<g class="sr-up">${shade(0, -3, 27)}</g><g class="sr-down">${shade(6, -2, 50)}</g>`;
  const athlete = `<g transform="translate(150 188)"><g class="sr-body">${FILM}</g></g>`;
  return `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(label)}">
<g class="hr-view sr-view">${room(169)}<g transform="translate(150 188)"><g class="sr-body">${shades}</g></g>${lines}${timer("sr", 214, 92, 2)}${athlete}<g class="hr-far">${STAND}</g></g></svg>`;
};
