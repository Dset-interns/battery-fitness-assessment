// Vertical jump: the test page (the shared one, src/tests/shared/testPage.js, with the jump's drawing, steps and attempts). Pure: data in, HTML out.
// The steps say what the code asks for: the hold and the time to jump are its own numbers (src/core/jumpGuide.js).

import { GUIDE_HOLD_MS, GUIDE_JUMP_WINDOW_MS } from "../../core/jumpGuide.js";
import { esc } from "../../ui/kit.js";
import { L, testPageHtml, attemptsHtml } from "../shared/testPage.js";

/** The drawing: the phone facing the wall, the A4 sheet, the student side-on with one arm up under a mark. @param {string} lang */
const heroSvg = lang => `<svg class="hp2-svg" viewBox="0 0 390 236" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(L(lang, "Phone on a stand at waist height facing the wall, an A4 sheet on the wall, the student side-on with one arm straight up", "दीवार की ओर कमर की ऊँचाई पर स्टैंड पर फ़ोन, दीवार पर A4 शीट, बगल में खड़ा विद्यार्थी, एक हाथ सीधा ऊपर"))}">
<rect class="w" x="244" y="-400" width="800" height="596"/><line class="e" x1="244" y1="-400" x2="244" y2="196"/><rect class="f" x="-800" y="196" width="2000" height="40"/>
<rect class="a4" x="258" y="104" width="27" height="38" rx="1.5"/><path class="st" d="M64 196V118M64 144L44 196M64 144L84 196"/><rect class="ph" x="54" y="84" width="20" height="34" rx="4"/>
<g transform="translate(330 196) scale(.8)"><path class="ln" d="M0 -156L-2 -84M-2 -84L0 -42L-4 0M-2 -84L3 -42L2 0M0 -136L9 -184L12 -222M0 -136L-6 -118L-4 -84"/><circle class="hd" cx="0" cy="-170" r="14"/></g>
<path class="vj-mark" d="M306 14h40"/><path class="sl" d="M76 101L258 60M76 101L258 190"/></svg>`;

const sec = (/** @type {number} */ ms) => String(Math.round(ms / 100) / 10);

/** The steps of the page, each opening with its arrow; the last row is the tips. @param {string} lang @returns {import("../shared/testPage.js").Step[]} */
export function jumpSteps(lang) {
  const hold = sec(GUIDE_HOLD_MS), win = sec(GUIDE_JUMP_WINDOW_MS);
  return [
    { title: L(lang, "Put the phone on a stand", "फ़ोन को स्टैंड पर रखें"), tips: false,
      detail: L(lang, "Facing the wall, at waist height. The whole student and the space above the head must be in the picture.", "दीवार की ओर, कमर की ऊँचाई पर। पूरा विद्यार्थी और सिर के ऊपर की जगह तस्वीर में दिखे।") },
    { title: L(lang, "Stick an A4 sheet on the wall", "दीवार पर A4 शीट चिपकाएँ"), tips: false,
      detail: L(lang, "Beside the jumping place, clear of the student. The camera finds it by itself.", "कूदने की जगह के बगल में, विद्यार्थी से दूर। कैमरा उसे अपने आप ढूँढ लेता है।") },
    { title: L(lang, "First the reach", "पहले खड़े होकर पहुँच"), tips: false,
      detail: L(lang, `Side-on to the wall, heels flat, one arm straight up. Hold still for ${hold} seconds.`, `दीवार के बगल में, एड़ियाँ ज़मीन पर, एक हाथ सीधा ऊपर। ${hold} सेकंड स्थिर रहें।`) },
    { title: L(lang, "Then the jump", "फिर कूद"), tips: false,
      detail: L(lang, `Within ${win} seconds, straight up from the same spot, the hand up until the landing. The score is jump minus reach.`, `${win} सेकंड के भीतर, उसी जगह से सीधा ऊपर, उतरने तक हाथ ऊपर। स्कोर = कूद की पहुँच घटा खड़े होकर पहुँच।`) },
    { title: L(lang, "Tips for a good reading", "अच्छी रीडिंग के लिए सुझाव"), tips: true, detail: [
      L(lang, "Do not move the phone after the A4 sheet is found.", "A4 शीट मिलने के बाद फ़ोन न हिलाएँ।"),
      L(lang, "Heels off the floor during the reach, or a step before the jump: do it again.", "पहुँच के समय एड़ियाँ उठीं, या कूदने से पहले कदम चला: फिर से करें।"),
    ].join("\n") },
  ];
}

/**
 * @param {{lang: string, who: string, attempts: Parameters<typeof attemptsHtml>[0]}} d
 * @returns {string}
 */
export function jumpPageHtml(d) {
  const { lang, attempts: a } = d;
  return testPageHtml({ lang, title: L(lang, "Vertical jump", "वर्टिकल जंप"), who: d.who, hero: heroSvg(lang), steps: jumpSteps(lang), latest: null, earlier: [], canRecord: a.canRecord, manual: null,
    extra: attemptsHtml(a), start: a.canRecord ? L(lang, `Start attempt ${a.used + 1}`, `प्रयास ${a.used + 1} शुरू करें`) : L(lang, "No attempt left", "कोई प्रयास शेष नहीं") });
}

export const JUMP_CSS = `
.hp2-svg .vj-mark{stroke:var(--k-accent);stroke-width:3;fill:none}
.gcam.ht .jg .jgdots i{background:#DCDEE2}.gcam.ht .jg .jgdots i.on{background:var(--k-accent)}.gcam.ht .jg .jgdots i.now{background:#111318}
.ks-checks{border-top:1px solid var(--k-line);margin-top:6px}
.ks-checks summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:48px;cursor:pointer;font-size:var(--t-s);font-weight:600;color:var(--k-ink)}
.ks-checks summary::-webkit-details-marker{display:none}.ks-checks summary span:first-child{flex:1}.ks-checks .hp2-chev{color:var(--k-grey)}
.ks-checks ul{list-style:none;margin:0;padding:0;text-align:left}.ks-checks .jgr{padding:10px 0;font-size:var(--t-s)}.ks-checks .jgc{margin:8px 0 0}.ks-checks .jgv,.ks-checks .jgh,.ks-checks .jgc{font-size:var(--t-xs)}
.gcam.ht .jg .jgbar i{background:#fff}
.jgrp h2{font-size:var(--t-l);font-weight:800}.jgrp .jgs{font-size:var(--t-s)}
`;
