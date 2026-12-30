// Drives the real UI of the app. Selectors are the page's own data-act / data-f / data-ck attributes and ids, which
// do not change with the language.
import { expect } from "@playwright/test";

/** @typedef {import("@playwright/test").Page} Page */
/** @typedef {import("@playwright/test").BrowserContext} BrowserContext */
/** @typedef {"en"|"hi"} Lang */
/** @typedef {"ATHLETE_WISE"|"TEST_WISE"} Order */

export const STATE_KEY = "sai_ios_state_v5";

/** What the page is expected to print, per language. The unit labels and headings are the page's own words. */
export const WORDS = {
  en: {
    reportTitle: "Battery Fitness Report Card",
    heightName: "Height",
    weightName: "Weight",
    runName: "800 m Endurance Run",
    cm: "cm",
    kg: "kg",
    min: "min",
    assessor: "Assessor:",
  },
  hi: {
    reportTitle: "बैटरी फिटनेस रिपोर्ट कार्ड",
    heightName: "ऊँचाई (Height)",
    weightName: "वज़न (Weight)",
    runName: "",
    cm: "cm",
    kg: "kg",
    min: "min",
    assessor: "",
  },
};

/** @param {Page} page */
export async function readState(page) {
  return page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
}

/**
 * Opens the app and waits for the home screen (the launch splash is tap-to-skip; Playwright waits for it to stop
 * covering what it clicks).
 */
/** @param {Page} page */
export async function openApp(page) {
  await page.goto("/index.html");
  await expect(page.locator('[data-act="newgroup"]')).toBeVisible();
}

/**
 * From the home page to the choice of athletes for a group. While an assessment is open, One group is in the menu of
 * Start new.
 * @param {Page} page
 */
export async function startGroup(page) {
  await expect(page.locator(".hm-act")).toBeVisible();
  const startNew = page.locator('.hm-act > [data-act="modal"][data-v="new"]');
  if (await startNew.isVisible()) await startNew.click();
  await page.locator('[data-act="newgroup"]').click();
}

/** Switches the language with the toggle on the home screen. @param {Page} page @param {Lang} lang */
export async function setLanguage(page, lang) {
  const current = (await readState(page))?.lang ?? "en";
  if (current !== lang) await page.locator('[data-act="lang"]').click();
  await expect.poll(async () => (await readState(page))?.lang).toBe(lang);
}

/**
 * Assessor sign-in (printed on the report's signature line); from home and back to home.
 * @param {Page} page
 * @param {string} name
 */
export async function loginAssessor(page, name) {
  await page.locator('[data-act="go"][data-s="settings"]').click();
  await page.locator('[data-act="go"][data-s="login"]').click();
  await page.locator("#f-an").fill(name);
  await page.locator("#btnLogin").click();
  await expect.poll(async () => (await readState(page))?.assessor).toBe(name);
  await page.locator('.hm-nav [data-s="home"]').click();
  await expect(page.locator(".hm-act")).toBeVisible();
}

/**
 * Registers an athlete through the registration form; the app then opens the consent screen.
 * @param {Page} page
 * @param {{name: string, age: number, gender: "Female"|"Male"|"Other", school?: string}} a
 * @param {"home"|"setup"} from  where the Register screen is opened from
 */
export async function registerAthlete(page, a, from) {
  if (from === "home") await startGroup(page); // Group opens the choice of athletes, where one is added
  await page.locator('[data-act="addath"]').click();
  await expect(page.locator("#f-name")).toBeVisible();
  await expect(page.locator("#btnSaveAth")).toBeDisabled();
  await page.locator("#f-name").fill(a.name);
  await page.locator("#f-age").fill(String(a.age));
  await page.locator(`[data-act="reg"][data-k="g"][data-v="${a.gender}"]`).click();
  if (a.school) await page.locator("#f-sch").fill(a.school);
  await expect(page.locator("#btnSaveAth")).toBeEnabled();
  await page.locator("#btnSaveAth").click();
  await expect(page.locator("#sigpad")).toBeAttached();
}

/**
 * Signs the consent: ticks the three required statements, draws a signature on the canvas with the mouse, and signs
 * as self (adult)
 * or as a parent (minor: the name of the parent is typed). The two optional statements are left unticked.
 * @param {Page} page
 * @param {{minor?: boolean, signer?: string}} [o]
 */
export async function signConsent(page, o = {}) {
  const save = page.locator("#btnConsent");
  await expect(save).toBeDisabled();
  for (const k of ["assess", "video", "data"]) await page.locator(`[data-ck="${k}"]`).check();
  if (o.minor) {
    await page.locator('[data-rel="parent"]').click();
    await expect(page.locator('[data-rel="parent"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator("#cn-name").fill(o.signer ?? "Parent Name");
  } else {
    // an adult signs as self: the name is filled in already and there is no relationship choice
    await expect(page.locator("[data-rel]")).toHaveCount(0);
  }
  await expect(save, "not enough yet: no signature").toBeDisabled();
  const pad = page.locator("#sigpad");
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  if (!box) throw new Error("signature pad has no box");
  const { x, y, width: w, height: h } = box;
  await page.mouse.move(x + w * 0.15, y + h * 0.6);
  await page.mouse.down();
  await page.mouse.move(x + w * 0.35, y + h * 0.25, { steps: 6 });
  await page.mouse.move(x + w * 0.55, y + h * 0.7, { steps: 6 });
  await page.mouse.move(x + w * 0.85, y + h * 0.35, { steps: 6 });
  await page.mouse.up();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator("#sigpad")).toHaveCount(0);
}

/**
 * Puts the order into the saved state and opens the page again. For one athlete the app has no switch for it, but an
 * order chosen earlier for a group stays saved.
 * @param {Page} page @param {Order} order
 */
export async function saveOrder(page, order) {
  await page.evaluate(([k, o]) => {
    const s = JSON.parse(localStorage.getItem(k) || "null");
    localStorage.setItem(k, JSON.stringify({ ...s, sequencing: o }));
  }, /** @type {[string, string]} */ ([STATE_KEY, order]));
  await page.reload();
}

/**
 * Chooses the coach mode and the order, and starts the session (the roster is every athlete with a signed consent).
 * @param {Page} page @param {Order} order
 */
export async function startCoachSession(page, order) {
  await expect(page.locator('[data-act="mode"][data-v="coach"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('.sn-new [data-act="startsession"]').click();
  await expect(page.locator('[role="progressbar"]')).toBeVisible();
  const list = page.locator(`[data-act="list"][data-v="${order === "ATHLETE_WISE" ? "athletes" : "stations"}"]`);
  if ((await readState(page)).session.athleteIds.length > 1) {
    await list.click(); // the order is chosen on the page of the assessment
    await expect(list).toHaveAttribute("aria-pressed", "true");
  } else await expect(list).toHaveCount(0); // one athlete: there is only one order, and nothing to choose
  const s = await readState(page);
  expect(s.session.mode).toBe("COACH");
  expect(s.sequencing).toBe(order);
}

/**
 * Number of tests attempted so far, from the session screen's progress bar (language independent).
 * @param {Page} page
 */
export async function attempted(page) {
  return Number(await page.locator('[role="progressbar"]').getAttribute("aria-valuenow"));
}

/**
 * Enters a typed value for Weight or Height and saves it.
 * Weight is a manual test (the form opens at once); Height is a camera test with a typed fallback ("Enter result
 * manually").
 * The test is opened from its row in the session list (the station row, or the athlete row that opens that athlete's
 * next test), or,
 * with `via: "next"`, from Start on the "Next" card at the top.
 * @param {Page} page @param {"weight"|"height"} key @param {string} value
 * @param {{athleteId?: number, via?: "list"|"next"}} [o]
 */
export async function enterTyped(page, key, value, o = {}) {
  const before = await attempted(page);
  if (o.via === "next") {
    const next = page.locator('.sn-new [data-act="open"]');
    await expect(next).toHaveAttribute("data-t", key);
    await next.click();
  } else {
    await page.locator(`.k-lines [data-act="open"][data-t="${key}"]`).click();
  }
  if (key === "height") await page.locator('[data-act="manualfromcell"]').first().click();
  const field = page.locator('[data-f2="val"]');
  await expect(field).toBeVisible();
  if (o.athleteId) expect((await readState(page)).selectedAthleteId).toBe(o.athleteId);
  await field.fill(value);
  await page.locator('[data-act="savemanual"]').click();
  await expect(page.locator('[role="progressbar"]')).toBeVisible();
  await expect.poll(() => attempted(page)).toBe(before + 1);
}

/**
 * Stores one finished result in the page's saved state. Only for a test that has no typed entry (the 800 m run is
 * camera only);
 * the real app writes exactly this when a recording is accepted. Call it, then reload the page so the app reads it.
 * @param {Page} page @param {string} testKey @param {number} value @param {string} unit
 */
export async function seedResult(page, testKey, value, unit) {
  await page.evaluate(([k, tk, v, u]) => {
    const s = JSON.parse(localStorage.getItem(String(k)) || "null");
    const entry = {
      valid: true,
      value: v,
      unit: u,
      confidence: "GREEN",
      reasons: [],
      method: { code: "METHOD_SPRINT_TORSO", params: { frameMs: 33 } },
      audit: [],
    };
    s.results[`${s.selectedAthleteId}:${tk}`] = { ...entry, attemptsHistory: [{ ...entry }] };
    localStorage.setItem(String(k), JSON.stringify(s));
  }, /** @type {[string, string, number, string]} */ ([STATE_KEY, testKey, value, unit]));
}

/**
 * The text of the report markup that was handed to the PDF maker (window.__markup, kept by fixtures.mjs), after the
 * PDF was saved as a download.
 * @param {Page} page @returns {Promise<string>}
 */
export async function pdfMarkupText(page) {
  return page.evaluate(() => {
    const d = document.createElement("div");
    d.innerHTML = /** @type {any} */ (window).__markup.slice(-1)[0] || "";
    return d.textContent || "";
  });
}

/**
 * Report card then "Download PDF": waits for the PDF file and returns the text of the page that went into it.
 * window.print is a stub (see fixtures.mjs): the PDF is
 * made without the print screen, which is also checked here.
 * @param {Page} page @returns {Promise<string>}
 */
export async function downloadPdfText(page) {
  await page.locator('[data-act="viewreport"]').first().click();
  await expect(page.locator(".recsheet")).toBeVisible();
  const printsBefore = await page.evaluate(() => /** @type {any} */ (window).__printCalls);
  await page.locator('[data-act="modal"][data-v="share"]').click();
  const dl = page.waitForEvent("download", { timeout: 30_000 });
  await page.locator('.sheet [data-act="print"]').click();
  expect((await dl).suggestedFilename()).toMatch(/^report_P\d{6}_\d{4}-\d{2}-\d{2}\.pdf$/);
  expect(
    await page.evaluate(() => /** @type {any} */ (window).__printCalls),
    "the print screen is not used when the PDF is made",
  ).toBe(printsBefore);
  return pdfMarkupText(page);
}

/**
 * Waits until the service worker controls the page and the app files are in its cache, so the page can then work with
 * no network.
 * @param {Page} page
 */
export async function waitForServiceWorker(page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          if (!navigator.serviceWorker.controller) return "no controller";
          const want = ["index.html", "src/shared/i18n.js", "src/report/pilotCsv.js", "sai-logo.png", "manifest.json"];
          for (const u of want)
            if (!(await caches.match(new URL(u, location.href).href, { ignoreSearch: true })))
              return "not cached: " + u;
          return "ready";
        }),
      { timeout: 30_000 },
    )
    .toBe("ready");
}
