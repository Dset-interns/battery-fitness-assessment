// The page of a camera test with a fixed number of attempts (30 m run, shuttle run and the others): the shared
// test page with the test's drawing and titles. What each step says is the test's guide (src/tests/testGuides.js),
// so its words are kept in one place. Pure: data in, HTML out.
import { guideSteps } from "../testGuides.js";
import { guideSentences } from "./guideBullets.js";
import { L, attemptsHtml, testPageHtml } from "./testPage.js";

/**
 * What a test gives to its page.
 * @typedef {{key: string, title: readonly [string, string], steps: ReadonlyArray<readonly [string, string]>,
 *   hero: (lang: string) => string}} PageOf title: English and Hindi; steps: the short title of each step of the
 *   guide, in its order; hero: the drawing (safe HTML)
 */

/**
 * The steps of the page, each opening with its arrow; the last row is the whole protocol text.
 * @param {PageOf} p
 * @param {string} lang
 * @param {string} rules
 * @returns {import("./testPage.js").Step[]}
 */
export function pageSteps(p, lang, rules) {
  const words = guideSteps(p.key, lang === "hi" ? "hi" : "en");
  const more = guideSentences(rules);
  const steps = p.steps.map(([en, hi], i) => ({ title: L(lang, en, hi), detail: words[i] || "", tips: false }));
  return more.length
    ? [...steps, { title: L(lang, "More detail", "और विवरण"), detail: more.join("\n"), tips: true }]
    : steps;
}

/**
 * @param {PageOf} p
 * @param {{lang: string, who: string, rules: string, attempts: Parameters<typeof attemptsHtml>[0], extra?:
 *   string}} d rules: the protocol text; extra: a row above the attempts (safe HTML)
 * @returns {string}
 */
export function attemptsPageHtml(p, d) {
  const { lang, attempts: a } = d;
  return testPageHtml({
    key: p.key,
    lang,
    title: L(lang, ...p.title),
    who: d.who,
    hero: p.hero(lang),
    steps: pageSteps(p, lang, d.rules),
    latest: null,
    earlier: [],
    canRecord: a.canRecord,
    manual: null,
    extra: (d.extra || "") + attemptsHtml(a),
    start: a.canRecord
      ? L(lang, `Start attempt ${a.used + 1}`, `प्रयास ${a.used + 1} शुरू करें`)
      : L(lang, "No attempt left", "कोई प्रयास शेष नहीं"),
  });
}
