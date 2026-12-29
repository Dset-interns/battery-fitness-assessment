// What the eye sees on a new-look screen: its text sizes and its round back button, read from the browser, so an
// older style rule that wins over the shared look is found.
import { expect } from "@playwright/test";

/** The six text sizes of src/ui/parts/kit.js, in px. */
const SIZES = [48, 30, 20, 16, 14, 12];

/** @param {import("@playwright/test").Page} page @param {string} root  only text inside this */
export async function expectSharedSizes(page, root) {
  const found = await page.evaluate(sel => {
    /** @type {Record<string, string>} */ const out = {};
    for (const r of document.querySelectorAll(sel))
      for (const e of [r, ...r.querySelectorAll("*")]) {
        const own =
          [...e.childNodes].some(n => n.nodeType === 3 && (n.textContent || "").trim()) ||
          e.tagName === "SELECT" ||
          (e.tagName === "INPUT" && !["checkbox", "radio"].includes(/** @type {HTMLInputElement} */ (e).type));
        if (own && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest("svg"))
          out[getComputedStyle(e).fontSize] ||=
            `${e.tagName}.${e.className}#${e.id} "${(e.textContent || "").trim().slice(0, 30)}"`;
      }
    return out;
  }, root);
  expect(Object.keys(found).length, `text found in ${root}`).toBeGreaterThan(0);
  expect(
    Object.fromEntries(Object.entries(found).filter(([k]) => !SIZES.includes(parseFloat(k)))),
    `text sizes outside the shared list in ${root}`,
  ).toEqual({});
}

/** The white round button at the top left. @param {import("@playwright/test").Page} page @param {string} sel */
export async function expectRoundBack(page, sel) {
  const b = await page.locator(sel).evaluate(e => {
    const c = getComputedStyle(e),
      r = e.getBoundingClientRect();
    return {
      w: Math.round(r.width),
      h: Math.round(r.height),
      x: Math.round(r.x),
      y: Math.round(r.y),
      bg: c.backgroundColor,
      ink: c.color,
      round: c.borderRadius,
      shadow: c.boxShadow !== "none",
    };
  });
  expect(b, sel).toEqual({
    w: 44,
    h: 44,
    x: 16,
    y: 14,
    bg: "rgb(255, 255, 255)",
    ink: "rgb(17, 19, 24)",
    round: "50%",
    shadow: true,
  });
}
