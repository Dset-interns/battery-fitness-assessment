// Broad jump: the drawing and the step titles of its page (src/tests/shared/attemptsPage.js).

import { L } from "../shared/testPage.js";
import { heroSvg, ground, phoneFlat, sight, distance, laneLine } from "../shared/heroParts.js";

/** The athlete in the air between the take-off line and the landing, arms forward, knees drawn up; the A4 sheet stands by the line. */
const FIGURE = `<path class="ln" d="M186 112L170 84L192 58M170 84L196 100L190 124L206 126M188 64L216 60"/><circle class="hd" cx="200" cy="46" r="10"/><path class="ar" d="M104 122Q180 22 280 128M268 126L281 129L281 116"/><rect class="ph" x="80" y="130" width="12" height="18" rx="1" style="fill:var(--k-card);stroke:var(--k-ink);stroke-width:2"/>`;

/** @type {import("../shared/attemptsPage.js").PageOf} */
export const BJUMP_PAGE = {
  key: "broad_jump",
  title: ["Broad jump", "लंबी कूद"],
  steps: [["Put the phone on a stand, knee high", "फ़ोन को घुटने की ऊँचाई पर रखें"], ["Tape the line, stand an A4 sheet", "रेखा बनाएँ, A4 शीट खड़ी करें"], ["Put the lines in place", "रेखाएँ सही जगह रखें"], ["Stand still, then jump", "स्थिर खड़े हों, फिर कूदें"], ["Record three attempts", "तीन प्रयास रिकॉर्ड करें"]],
  hero: (/** @type {string} */ lang) => heroSvg(L(lang, "Phone sideways on a low stand, looking straight across the lane; the athlete jumps from the take-off line with both feet, an A4 sheet stands beside the line", "नीचे स्टैंड पर आड़ा फ़ोन, लेन के आर-पार; एथलीट दोनों पैरों से टेक-ऑफ़ रेखा से कूदता है, रेखा के पास A4 शीट खड़ी है"),
    ground(148) + FIGURE + laneLine(104, 148, 168) + distance(104, 284, 180, L(lang, "result", "नतीजा"), 56) + sight(195, 206, [[60, 156], [330, 156]]) + phoneFlat(195, 208, 20)),
};
