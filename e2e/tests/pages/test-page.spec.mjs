// The page of a test before the camera opens: its attempts, retake, the steps, and the shared text sizes.
import { test, expect } from "../../helpers/fixtures.mjs";
import { seedState, loadState } from "../../helpers/seed.mjs";
import { expectSharedSizes } from "../../helpers/look.mjs";

/** @param {number|null} v @param {string} [code] */
const att = (v, code = "VJ_RUNUP") =>
  v === null
    ? {
        valid: false,
        value: null,
        unit: "cm",
        confidence: "RED",
        rejectKind: "foul",
        reasons: [{ code }],
        method: null,
        audit: [{ code, valid: false }],
        atMs: Date.UTC(2026, 11, 25, 5, 0),
      }
    : {
        valid: true,
        value: v,
        unit: "cm",
        confidence: "GREEN",
        reasons: [],
        method: { code: "METHOD_VJUMP" },
        audit: [],
        atMs: Date.UTC(2026, 11, 25, 5, 5),
      };
test("the test page: the best of the attempts is marked; when all are used Start is off, and Retake with a reason frees one", async ({
  page,
  watch,
}) => {
  const hist = [att(31.5), att(null), att(34.2)];
  await loadState(
    page,
    seedState({
      lang: "en",
      testKey: "vertical_jump",
      results: { "1:vertical_jump": { ...att(34.2), attemptsHistory: hist } },
    }),
  );
  await expect(page.locator(".hp2-tries .best")).toContainText("34.2");
  await expect(page.locator("#btnOpenCamera")).toBeDisabled();
  await expect(page.locator("#attemptsFull")).toBeVisible();
  await page.locator('[data-act="attempt"][data-n="2"]').click();
  await page.locator("#btnRetakeLast").click();
  await page.locator('[data-act="retakeReason"][data-c="RETAKE_INTERRUPTED"]').click();
  await page.locator('[data-act="retakeConfirm"]').click();
  await expect(page.locator("#btnOpenCamera")).toBeEnabled();
  await expect(page.locator("#btnOpenCamera")).toContainText("Start attempt 3");
  await expect(page.locator("#attemptsAwaiting")).toContainText("Attempt 2");
  expect(watch.errors).toEqual([]);
});
for (const lang of /** @type {const} */ (["en", "hi"]))
  test(`the test page, nothing recorded yet (${lang})`, async ({ page }) => {
    await loadState(page, seedState({ lang, testKey: "vertical_jump", results: {} }));
    await expect(page.locator(".hp2-step")).toHaveCount(5);
    await expect(page.locator(".hp2-tries li")).toHaveCount(3);
    await expect(page.locator('[data-act="manualfromcell"]')).toHaveCount(0);
  });
for (const key of ["height", "weight", "vertical_jump"])
  test(`${key}: the test page uses only the shared text sizes`, async ({ page }) => {
    await loadState(
      page,
      seedState({
        lang: "en",
        testKey: key,
        results:
          key === "vertical_jump"
            ? { "1:vertical_jump": { ...att(31.5), attemptsHistory: [att(31.5), att(null)] } }
            : {},
      }),
    );
    if (key === "weight") {
      await page.evaluate(() => /** @type {HTMLElement|null} */ (document.querySelector('[data-act="back"]'))?.click());
      await page.locator('[data-act="open"][data-t="weight"]').first().click();
    }
    await expect(page.locator(".hp2 h1")).toBeVisible();
    for (const d of await page.locator(".hp2 details > summary").all()) await d.click();
    await expectSharedSizes(page, ".hp2");
  });
