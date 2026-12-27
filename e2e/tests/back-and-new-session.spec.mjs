// Field test 23 Dec 2026: Back from the session opened an old page again, and "New assessment" opened with the old results in it. Real browser history, synthetic data.
import { test, expect } from "../helpers/fixtures.mjs";
import { readState } from "../helpers/app.mjs";
import { seedState, loadState, heightResult } from "../helpers/seed.mjs";

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** @param {import("@playwright/test").Page} page */ const route = async page => (await readState(page)).route;
/** Presses the browser's Back and waits until the page has settled on a route. @param {import("@playwright/test").Page} page @param {string} to */
const back = async (page, to) => { await page.goBack().catch(() => {}); await expect.poll(() => route(page)).toBe(to); };

test("Back always goes up: test page, session, home, also after typing a result and after going round again", async ({ page }) => {
  await loadState(page, seedState({ lang: "en", testKey: "height", results: {} }));
  await page.locator('[data-act="manualfromcell"]').click();
  await page.locator('[data-f2="val"]').fill("150.5"); await page.locator('[data-act="savemanual"]').click();
  await expect.poll(() => route(page)).toBe("session");
  await back(page, "home");
  await page.locator('[data-act="startflow"]').click(); await expect.poll(() => route(page)).toBe("session");
  await page.locator('main [data-t="height"]').first().click(); await expect.poll(() => route(page)).toBe("cell");
  await back(page, "session"); await back(page, "home");
});

test("New assessment: asks when there are results from today, can go on with them, and a new one starts empty and keeps the old", async ({ page }) => {
  const st = /** @type {any} */ (seedState({ lang: "en", testKey: "height", results: heightResult(148) }));
  st.session = { ...st.session, date: today() }; st.route = "home"; await loadState(page, st);
  const open = async () => { await page.locator('[data-act="newgroup"]').click(); await page.locator('.sn-new [data-act="startsession"]').click(); await expect(page.locator(".k-ask")).toBeVisible(); };
  await open(); await page.goBack(); await expect(page.locator(".k-ask")).toHaveCount(0); expect(await route(page)).toBe("setup");      // Back closes the question only
  await page.locator('.sn-new [data-act="startsession"]').click(); await page.locator('[data-act="continuesession"]').click();
  await expect(page.locator('[role="progressbar"]')).toHaveAttribute("aria-valuenow", "1"); expect((await readState(page)).results["1:height"].value).toBe(148);
  await back(page, "setup"); await back(page, "home");      // the session was opened from the choice of athletes, so Back goes there first (owner, 25 Dec 2026)
  await open(); await page.locator('[data-act="freshsession"]').click();
  await expect(page.locator('[role="progressbar"]')).toHaveAttribute("aria-valuenow", "0");
  const h = (await readState(page)).results["1:height"].attemptsHistory; expect(h).toHaveLength(1); expect(h[0].value).toBe(148); expect(h[0].earlier.date).toBe(today());
  await page.locator('main [data-t="height"]').first().click(); await expect(page.locator(".hp2-card")).toContainText("No reading yet"); await page.locator(".hp2-card summary").click(); await expect(page.locator(".hp2-earlier")).toContainText("Earlier assessment");
  await page.reload(); await expect(page.locator(".hp2-card")).toContainText("No reading yet"); await back(page, "session"); await back(page, "home");      // the same after the app is opened again
});
