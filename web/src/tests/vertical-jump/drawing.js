// Vertical jump: the moving drawing at the top of its page: a white room, the phone on its tripod and the athlete.
// The athlete's film and the times of the lines are in styles/jump-film.css. Pure: the language in, SVG out.
import { esc } from "../../ui/parts/kit.js";
import { drawnPart, phoneStand, room, shade } from "../shared/heroParts.js";
import { L } from "../shared/testPage.js";

/** On the side of the raised arm, looking at the athlete: the picture looks right, so it is turned round. */
const STAND = phoneStand("phone-stand.webp", 328, 195, 0.75, -1);

/** The sheet with the drawings of the athlete; styles/jump-film.css moves it behind a window of one drawing. */
const FILM = `<svg x="109.05" y="43.67" width="61.63" height="153.24" viewBox="0 0 61.63 153.24"><image class="vj-film" href="vertical-jump.webp" width="616.3" height="919.44" preserveAspectRatio="none"/></svg>`;

/**
 * One athlete, who stands with an arm up (line 1), jumps (line 2) and lands; the arrow is the gap between the two
 * lines, the score. With the panel pulled down the view goes up to the athlete (hr-view).
 * @param {string} lang
 */
export const jumpDrawing = lang => {
  const label = L(
    lang,
    "Phone on a stand. The student stands side-on with the arm nearer the phone straight up, then jumps; two lines mark the two reaches",
    "स्टैंड पर फ़ोन। बगल से खड़ा विद्यार्थी फ़ोन की ओर वाला हाथ सीधा ऊपर रखता है, फिर कूदता है; दो रेखाएँ दोनों पहुँच दिखाती हैं",
  );
  const lines =
    drawnPart("vj", "one", "vj-one", "M96 52H220") +
    drawnPart("vj", "two", "vj-mark", "M96 15H220") +
    drawnPart("vj", "gap", "vj-mark", "M206 49V19M201 25L206 19L211 25");
  const words = `<text class="vj-show-one" x="227" y="57">1</text><text class="vj-show-two" x="227" y="20">2</text>`;
  const floor = shade(141, 192.5, 34, "vj-shade");
  return `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(label)}">
<g class="hr-view vj-view">${room(174)}${floor}${STAND}${lines}<g class="vj-move">${FILM}</g>${words}</g></svg>`;
};
