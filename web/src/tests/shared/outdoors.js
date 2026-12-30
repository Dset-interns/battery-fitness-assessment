// The warning on the page of a test: take it outside, away from surfaces that mirror (user, 28 Dec 2026). A
// mirrored foot, hand, sheet or ball can be read as the real one. Pure: words and HTML.
import { ICON } from "../../ui/parts/kit.js";

/**
 * The tests where a reflection can change the reading: the camera finds feet, hands, floor lines, the A4 sheet
 * or the ball in the picture. The runs are timed by who crosses a line, and weight has no camera.
 */
export const OUTDOOR_TESTS = Object.freeze([
  "height",
  "sit_and_reach",
  "vertical_jump",
  "broad_jump",
  "medicine_ball_throw",
  "sit_ups",
]);

/**
 * @param {string} key the test
 * @param {string} lang
 * @returns {string} safe HTML; empty for a test that does not need it
 */
export function outdoorNoteHtml(key, lang) {
  if (!OUTDOOR_TESTS.includes(key)) return "";
  const [head, text] =
    lang === "hi"
      ? ["यह टेस्ट बाहर करें", "चमकदार फ़र्श, शीशे, काँच और पानी से दूर रहें। परछाईं या प्रतिबिंब से नतीजा ग़लत हो सकता है।"]
      : [
          "Do this test outside",
          "Stay away from shiny floors, mirrors, glass and water. A reflection can make the result wrong.",
        ];
  return `<div class="hp2-warn" role="note" id="outdoorNote"><span class="k-ico">${ICON.sun}</span><p><b>${head}</b>${text}</p></div>`;
}
