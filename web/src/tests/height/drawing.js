// Height: the moving drawing at the top of its page: the white wall with the A4 sheet, the phone on its tripod in
// front of it, and the athlete: the sheet is found, the athlete steps back to the wall, presses the hair flat,
// stands still while the timer counts, and the height is measured. The athlete's film and the times of the lines
// are in styles/height-film.css. Pure: the language in, SVG out.
import { esc } from "../../ui/parts/kit.js";
import { drawnPart, phoneStand, room, shade, timer } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** In front of the wall, looking at the athlete. */
const STAND = phoneStand("phone-stand-back.webp", 72, 207, 0.95);

/** At waist height beside the athlete, 29.7 cm of an athlete of about 1.6 m. */
const SHEET = `<rect class="a4" x="166" y="80" width="18" height="25.5"/>`;

/** The sheet with the drawings of the athlete; styles/height-film.css moves it behind a window of one drawing. */
const FILM = `<svg x="-46.51" y="-139.32" width="93.54" height="139.98" viewBox="0 0 93.54 139.98"><image class="ht-film" href="height-film.webp" width="748.32" height="839.88" preserveAspectRatio="none"/></svg>`;

/**
 * The phone finds the A4 sheet (outline and tick), counts while the athlete stands still, then marks the top of
 * the head; the height is the arrow from the floor. With the panel pulled down the view goes up to the athlete
 * (hr-view).
 * @param {string} lang
 */
export const heightDrawing = lang => {
  const label = L(
    lang,
    "Phone on a stand in front of the wall, an A4 sheet on the wall at waist height. The student steps back to the wall, presses the hair flat and stands still for three seconds; a line marks the top of the head",
    "दीवार के सामने स्टैंड पर फ़ोन, दीवार पर कमर की ऊँचाई पर A4 शीट। विद्यार्थी पीछे हटकर दीवार से सटता है, बाल दबाता है और तीन सेकंड स्थिर खड़ा रहता है; एक रेखा सिर का सिरा दिखाती है",
  );
  const lines =
    drawnPart("ht", "sheet", "hr-mark", "M163 77H187V108.5H163Z") +
    drawnPart("ht", "tick", "hr-mark", "M170 93L174 97L181 88") +
    drawnPart("ht", "top", "hr-mark", "M206 40H296") +
    drawnPart("ht", "tall", "hr-mark", "M286 177V44M281 50L286 44L291 50");
  const athlete = `<g transform="translate(235 178)"><g class="ht-step">${shade(0, -3, 30)}${FILM}</g></g>`;
  return `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(label)}">
<g class="hr-view ht-view">${room(169)}${SHEET}${lines}${timer("ht", 292, 74, 3)}${athlete}<g class="hr-far">${STAND}</g></g></svg>`;
};
