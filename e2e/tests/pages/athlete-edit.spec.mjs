// Editing a registered athlete's details (UX minimum, owner decision 8 Dec 2026): the change is saved with who, when
// and old to new; the consent and the
// results are not touched; a change that cannot be saved (storage full) is rolled back with a message. Synthetic
// names only; no camera, no video.
import { test, expect } from "../../helpers/fixtures.mjs";
import { openApp, loginAssessor, readState, registerAthlete, signConsent } from "../../helpers/app.mjs";

test.setTimeout(90_000);

const FIRST = { name: "First Adult", age: 22, gender: /** @type {const} */ ("Female"), school: "Synthetic School" };

/** @param {import("@playwright/test").Page} page */
async function openEdit(page) {
  await openApp(page);
  await loginAssessor(page, "Test Assessor");
  await registerAthlete(page, FIRST, "home");
  await signConsent(page);
  await page.locator('[data-act="mode"][data-v="indiv"]').click(); // the names open the form in the One person list
  await page.locator(".at-r", { hasText: FIRST.name }).locator(`[data-act="editath"]`).click();
  await expect(page.locator("#f-age")).toHaveValue("22");
}

test("an edited age is saved with the assessor, the time and old to new; the consent stays", async ({
  page,
  watch,
}) => {
  await openEdit(page);
  await page.locator("#f-age").fill("23");
  await page.locator("#f-sch").fill("Other School");
  await page.locator("#btnSaveAth").click();
  await expect(page.locator(`[data-act="startone"]`)).toBeVisible();
  const s = await readState(page);
  const a = s.athletes.find((/** @type {{name: string}} */ x) => x.name === FIRST.name);
  expect([a.age, a.school]).toEqual([23, "Other School"]);
  expect(a.consent, "the consent is not changed").toBeTruthy();
  expect(a.edits.map((/** @type {any} */ e) => [e.field, e.from, e.to, e.by])).toEqual([
    ["age", 22, 23, "Test Assessor"],
    ["school", "Synthetic School", "Other School", "Test Assessor"],
  ]);
  expect(a.edits.every((/** @type {{at: number}} */ e) => e.at > 1_700_000_000_000)).toBe(true);
  expect(watch.errors).toEqual([]);
});

test("saving without a change adds no audit entry; Back leaves the athlete as it was", async ({ page, watch }) => {
  await openEdit(page);
  await page.locator("#btnSaveAth").click();
  await expect(page.locator(`[data-act="startone"]`)).toBeVisible();
  let a = (await readState(page)).athletes.find((/** @type {{name: string}} */ x) => x.name === FIRST.name);
  expect(a.edits).toBeUndefined();
  await page.locator(".at-r", { hasText: FIRST.name }).locator(`[data-act="editath"]`).click();
  await page.locator("#f-age").fill("24");
  await page.locator('[data-act="back"]').click();
  a = (await readState(page)).athletes.find((/** @type {{name: string}} */ x) => x.name === FIRST.name);
  expect(a.age).toBe(22);
  // "Register" after backing out of an edit is a new registration, not the edit form
  await page.locator('[data-act="addath"]').click();
  await expect(page.locator("#f-name")).toHaveValue("");
  expect(watch.errors).toEqual([]);
});

test("a change that cannot be saved is rolled back with a message; with the storage working again it saves", async ({
  page,
  watch,
}) => {
  await page.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (/** @type {any} */ (window).__failSave && String(k).startsWith("sai_ios_state_v5"))
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return real.call(this, k, v);
    };
  });
  await openEdit(page);
  await page.locator("#f-age").fill("25");
  await page.evaluate(() => {
    /** @type {any} */ (window).__failSave = true;
  });
  await page.locator("#btnSaveAth").click();
  await expect(page.locator(".toast:not(.mo-out)")).toContainText(/change could not be saved on this phone/);
  await expect(page.locator("#f-age"), "the form keeps what was typed").toHaveValue("25");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("sai_ios_state_v5") || "null"));
  const a0 = stored.athletes.find((/** @type {{name: string}} */ x) => x.name === FIRST.name);
  expect([a0.age, a0.edits]).toEqual([22, undefined]);
  await page.evaluate(() => {
    /** @type {any} */ (window).__failSave = false;
  });
  await page.locator("#btnSaveAth").click();
  await expect(page.locator(`[data-act="startone"]`)).toBeVisible();
  const a = (await readState(page)).athletes.find((/** @type {{name: string}} */ x) => x.name === FIRST.name);
  expect([a.age, a.edits.length]).toEqual([25, 1]);
  expect(watch.errors).toEqual([]);
});

test("an age edit across 18 is refused (the saved consent would be signed by the wrong person): message, nothing changed", async ({
  page,
  watch,
}) => {
  await openEdit(page);
  await page.locator("#f-age").fill("16");
  await page.locator("#btnSaveAth").click();
  await expect(page.locator(".toast:not(.mo-out)")).toContainText(/cannot be changed here/);
  await expect(page.locator("#f-age"), "the form keeps what was typed").toHaveValue("16");
  const a = (await readState(page)).athletes.find((/** @type {{name: string}} */ x) => x.name === FIRST.name);
  expect([a.age, a.edits, a.consent?.minor]).toEqual([22, undefined, false]);
  // an age on the same side of 18 saves
  await page.locator("#f-age").fill("19");
  await page.locator("#btnSaveAth").click();
  await expect(page.locator(`[data-act="startone"]`)).toBeVisible();
  expect((await readState(page)).athletes.find((/** @type {{name: string}} */ x) => x.name === FIRST.name).age).toBe(
    19,
  );
  expect(watch.errors).toEqual([]);
});
