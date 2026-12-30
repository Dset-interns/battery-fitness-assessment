// The network guard: a request to another host is refused and written down, and the app makes none when it opens.
import { test, expect } from "../../helpers/fixtures.mjs";
import { openApp } from "../../helpers/app.mjs";

// The guard itself: a request to another host is refused and recorded, so the other tests' "no external request"
// check means something.
test("the network guard blocks and records a request to another host", async ({ page, watch }) => {
  await openApp(page);
  const outcome = await page.evaluate(() =>
    fetch("https://example.com/").then(
      () => "reached",
      () => "blocked",
    ),
  );
  expect(outcome).toBe("blocked");
  expect(watch.external).toEqual(["GET https://example.com/"]);
  watch.external.length = 0; // expected here, so the fixture's own check passes
  watch.tolerate.push(/example\.com/); // Chrome logs the blocked fetch as a console error
});

test("the app opens and shows the home screen with no request outside localhost", async ({ page, watch }) => {
  await openApp(page);
  await expect(page.locator('[data-act="lang"]')).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(watch.external).toEqual([]);
});
