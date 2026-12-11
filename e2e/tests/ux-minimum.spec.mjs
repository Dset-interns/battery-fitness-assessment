// UX minimum (owner decision 8 Dec 2026): the test instructions are bullet points with a "More detail" part, in both languages; the signature pad has a
// clear-and-sign-again button. Synthetic athlete only; no camera.
import { test, expect } from "../helpers/fixtures.mjs";
import { STATE_KEY } from "../helpers/app.mjs";

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`the Sit and Reach instructions are at most five numbered steps with More detail (${lang})`, async ({ page, watch }) => {
    await page.goto("/index.html");
    await page.evaluate(([k, l]) => localStorage.setItem(k, JSON.stringify({
      lang: l, route: "cell", sequencing: "ATHLETE_WISE", cameraDistanceM: 2.5, calib: {}, assessor: "Test Assessor",
      athletes: [{ id: 1, name: "Sample Athlete", age: 16, gender: "M", consent: { v: 2, at: Date.now(), signer: "Sample Athlete", rel: "self", minor: false, items: { assess: true, video: true, data: true, parent_height: false, location: false } } }],
      selectedAthleteId: 1, selectedTestKey: "sit_and_reach", results: {}, session: { mode: "COACH", athleteIds: [1], startedAt: Date.now(), date: new Date().toISOString().slice(0, 10) },
    })), /** @type {const} */ ([STATE_KEY, lang]));
    await page.reload();
    const steps = page.locator("ol.guide-steps").first().locator("li");
    await expect(steps).toHaveCount(5);      // owner decision 11 Dec: at most five numbered steps (src/core/testGuides.js)
    await expect(steps.first()).toContainText(lang === "en" ? "on a stand or a fixed surface" : "स्टैंड या स्थिर सतह पर");
    const more = page.locator("details", { hasText: lang === "en" ? "More detail" : "और विवरण" });
    await expect(more).toHaveCount(1);
    await expect(more.locator("li").first(), "the later bullets are hidden until More detail is opened").toBeHidden();
    await more.locator("summary").click();
    await expect(more.locator("li").first()).toBeVisible();
    expect(watch.errors).toEqual([]);
  });
}
