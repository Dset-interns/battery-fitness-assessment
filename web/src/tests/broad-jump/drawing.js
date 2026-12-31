// Broad jump: the moving drawing at the top of its page: the phone sideways on its stand, looking straight across the
// lane, and the athlete, who stands still for two seconds, swings the arms, jumps with both feet and stays there. The
// film, the way through the air and the times of the lines are in styles/broad-film.css. Pure: language in, SVG out.
import { esc } from "../../ui/parts/kit.js";
import { drawnPart, phoneStand, room, shade, timer } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** Nearer to us than the lane, seen from behind: its screen shows the jump. */
const STAND = phoneStand("phone-stand-flat.webp", 187, 218, 0.6);

/** The sheet with the drawings of the athlete; styles/broad-film.css moves it behind a window of one drawing. */
const FILM = `<svg x="-42.85" y="-122.45" width="86.52" height="124.26" viewBox="0 0 86.52 124.26"><image class="bj-film" href="broad-film.webp" width="1038.24" height="1491.12" preserveAspectRatio="none"/></svg>`;

/**
 * Line 1 at the toes, line 2 at the back of the heels, and between them the band: the score. The toes at the start are
 * the zero of the athlete's way. With the panel pulled down the view goes up to the athlete (hr-view).
 * @param {string} lang
 */
export const broadDrawing = lang => {
  const label = L(
    lang,
    "Phone sideways on a stand, looking straight across the lane; the athlete stands still, jumps with both feet and stays there; one line at the toes and one at the heels show the distance",
    "स्टैंड पर आड़ा फ़ोन, लेन के आर-पार; एथलीट स्थिर खड़ा होता है, दोनों पैरों से कूदता है और वहीं रुकता है; पंजों पर और एड़ियों पर एक-एक रेखा दूरी दिखाती है",
  );
  const lines =
    drawnPart("bj", "gap", "bj-band", "M0 1H154.4") +
    drawnPart("bj", "one", "hr-mark", "M3 -7L-3 9") +
    drawnPart("bj", "two", "hr-mark", "M157.4 -7L151.4 9");
  const floor = `<g transform="translate(-13 -2)">${shade(0, 0, 25, "bj-shade")}</g>`;
  return `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(label)}">
<g class="hr-view bj-view">${room(166)}<g transform="translate(112 184)"><g class="bj-body">${floor}</g>${lines}<g class="bj-body"><g class="bj-move">${FILM}</g></g></g>${timer("bj", 150, 70, 2)}<g class="hr-far">${STAND}</g></g></svg>`;
};
