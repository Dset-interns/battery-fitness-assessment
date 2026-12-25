// A redraw that changed nothing must not rewrite the saved state. The page used to save its whole state on every redraw, so a harmless event (the phone's
// dark mode flipping, the network coming back, a toast hiding) overwrote whatever else had been written to storage in the meantime with the page's own copy.
// This is the cause of the intermittent loss of the seeded result in main-path.spec.mjs (found 9 Dec 2026), and it is a hazard in the field too: a second tab, or a
// restore, written to storage would be undone by the next redraw.
import { test, expect } from "../helpers/fixtures.mjs";
import { openApp, loginAssessor, seedResult, readState } from "../helpers/app.mjs";
import { registerAthlete, signConsent, startCoachSession, enterTyped } from "../helpers/app.mjs";

test("a redraw that changed nothing leaves what is in storage alone", async ({ page }) => {
  await openApp(page);
  await loginAssessor(page, "Coach Meera");
  await registerAthlete(page, { name: "Asha Verma", age: 21, gender: "Female", school: "Test School" }, "home");
  await signConsent(page);
  await startCoachSession(page, "ATHLETE_WISE");
  await enterTyped(page, "weight", "58");
  await page.waitForTimeout(2600);                                  // the "saved" toast has hidden itself: the page is quiet
  await seedResult(page, "endurance_run", 215, "s");               // written to storage behind the page's back
  for (const scheme of /** @type {const} */ (["dark", "light", "dark"])) { await page.emulateMedia({ colorScheme: scheme }); await page.waitForTimeout(150); }   // redraws with no change to the state
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(300);
  const keys = Object.keys((await readState(page)).results).map(k => k.split(":")[1]).sort();
  expect(keys).toEqual(["endurance_run", "weight"]);
});

test("a change to the state is still saved by the next redraw", async ({ page }) => {
  await openApp(page);
  await loginAssessor(page, "Coach Meera");
  await registerAthlete(page, { name: "Asha Verma", age: 21, gender: "Female", school: "Test School" }, "home");
  await signConsent(page);
  await startCoachSession(page, "ATHLETE_WISE");
  await enterTyped(page, "weight", "58");
  expect(Object.keys((await readState(page)).results).map(k => k.split(":")[1])).toEqual(["weight"]);
  await page.evaluate(() => localStorage.removeItem("sai_ios_state_v5"));       // storage emptied behind the page's back
  await page.emulateMedia({ colorScheme: "dark" }); await page.waitForTimeout(300);
  expect(Object.keys((await readState(page)).results).map(k => k.split(":")[1])).toEqual(["weight"]);   // the page writes its state back: nothing is lost
});

test("a message that hides itself leaves the page alone: a signature being drawn for the next athlete stays", async ({ page }) => {
  await page.clock.install();
  await openApp(page);
  await registerAthlete(page, { name: "Asha Verma", age: 21, gender: "Female" }, "home");
  await signConsent(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));      // "Consent recorded" is still shown, and its timer waits for the test
  await registerAthlete(page, { name: "Meena Joshi", age: 22, gender: "Female" }, "setup");
  await expect(page.locator(".toast")).toBeVisible();
  await page.locator("#sigpad").evaluate(e => { e.dataset.same = "yes"; });
  await page.clock.runFor(3000);
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(page.locator("#sigpad"), "the page was not drawn again under the pen").toHaveAttribute("data-same", "yes");
});
