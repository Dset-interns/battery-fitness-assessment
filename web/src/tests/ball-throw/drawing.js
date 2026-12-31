// Ball throw: the moving drawing at the top of its page: the phone sideways on its stand at the side of the lane, and
// the athlete with the back to the lane, who stands still for two seconds, swings the ball down and throws it backward
// over the head. The film, the way of the ball and the times of the lines are in styles/throw-film.css. Pure: the
// language in, SVG out.
import { esc } from "../../ui/parts/kit.js";
import { drawnPart, phoneStand, room, shade, timer } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** Nearer to us than the lane, seen from behind: its screen shows the throw. */
const STAND = phoneStand("phone-stand-throw.webp", 196, 219, 0.55);

/** The sheet with the drawings of the athlete; styles/throw-film.css moves it behind a window of one drawing. */
const FILM = `<svg x="-30.52" y="-116.62" width="63.26" height="117.79" viewBox="0 0 63.26 117.79"><image class="bt-film" href="throw-film.webp" width="759.12" height="588.95" preserveAspectRatio="none"/></svg>`;

/** The ball after it has left the hands. */
const BALL = `<g class="bt-ball"><image href="throw-ball.webp" x="-7.63" y="-7.63" width="15.26" height="15.26"/></g>`;

/**
 * Line 1 at the back of the heels, line 2 where the ball lands, and between them the band: the score. The heels are the
 * zero of the drawing. With the panel pulled down the view goes up to the athlete (hr-view).
 * @param {string} lang
 */
export const throwDrawing = lang => {
  const label = L(
    lang,
    "Phone sideways on a stand at the side of the lane; the athlete stands with the back to the lane, holds the ball low and still, swings it down and throws it backward over the head; one line at the heels and one where the ball lands show the distance",
    "लेन के किनारे स्टैंड पर आड़ा फ़ोन; एथलीट लेन की ओर पीठ करके गेंद नीचे पकड़े स्थिर खड़ा होता है, उसे नीचे झुलाता है और सिर के ऊपर से पीछे फेंकता है; एड़ियों पर और गेंद गिरने की जगह पर एक-एक रेखा दूरी दिखाती है",
  );
  const lines =
    drawnPart("bt", "gap", "bt-band", "M0 1H-227.8") +
    drawnPart("bt", "one", "hr-mark", "M3 -7L-3 9") +
    drawnPart("bt", "two", "hr-mark", "M-224.8 -7L-230.8 9");
  const floor = `<g transform="translate(9 -2)">${shade(0, 0, 22)}</g>`;
  const dark = `<g class="bt-dark">${shade(0, -0.5, 10)}</g>`;
  const athlete = `<g class="bt-body"><g class="bt-move">${FILM}</g></g>`;
  return `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(label)}">
<g class="hr-view bt-view">${room(166)}<g transform="translate(296 184)"><g class="bt-body">${floor}</g>${lines}${dark}${athlete}${BALL}</g>${timer("bt", 250, 100, 2)}<g class="hr-far">${STAND}</g></g></svg>`;
};
