// The way through the whole app, from the login to the report: online and offline, both languages, both orders.
import { test, expect } from "../../helpers/fixtures.mjs";
import {
  WORDS,
  openApp,
  setLanguage,
  loginAssessor,
  registerAthlete,
  signConsent,
  saveOrder,
  startCoachSession,
  enterTyped,
  seedResult,
  readState,
  attempted,
  downloadPdfText,
  waitForServiceWorker,
} from "../../helpers/app.mjs";

/** @typedef {import("../../helpers/app.mjs").Lang} Lang */
/** @typedef {import("../../helpers/app.mjs").Order} Order */

const NAME = "Asha Verma";
const ASSESSOR = "Coach Meera";

/**
 * The whole main path on one phone: register, consent, reload, session (coach), three results, reload, report card,
 * PDF.
 * @param {import("@playwright/test").Page} page
 * @param {Lang} lang @param {Order} order
 */
async function mainPath(page, lang, order) {
  await setLanguage(page, lang);
  await loginAssessor(page, ASSESSOR);

  await registerAthlete(page, { name: NAME, age: 21, gender: "Female", school: "Test School" }, "home");
  await signConsent(page);
  await expect(page.locator('.sn-new [data-act="startsession"]')).toBeVisible(); // back on the session setup screen

  // (1) forced reload after the consent: the athlete and the signed consent are still there
  await page.reload();
  await expect(page.locator('.sn-new [data-act="startsession"]')).toBeVisible();
  let s = await readState(page);
  const ath = s.athletes.find((/** @type {any} */ a) => a.name === NAME);
  expect(ath, "athlete saved").toBeTruthy();
  expect(ath.consent, "consent saved").toMatchObject({
    signer: NAME,
    rel: "self",
    minor: false,
    items: { assess: true, video: true, data: true },
  });
  expect(ath.consent.sigKey, "the signature image is kept").toBeTruthy();
  expect(s.lang).toBe(lang);
  await expect(page.locator(`.k-lines [data-act="pick"][data-a="${ath.id}"]`)).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(`.k-lines [data-act="consentath"][data-a="${ath.id}"]`)).toHaveCount(0); // no "Sign consent" button

  await saveOrder(page, order);
  await startCoachSession(page, order);
  await enterTyped(page, "weight", "58");
  expect(await attempted(page)).toBe(1);

  // third result: the 800 m run is camera only, so it is stored as the app stores an accepted recording (see
  // seedResult)
  await seedResult(page, "endurance_run", 215, "s");

  // (1) forced reload in the middle of the session: athlete, consent, session, the first result and the order are
  // still there
  await page.reload();
  await expect(page.locator('[role="progressbar"]')).toBeVisible();
  s = await readState(page);
  expect(s.session, "session saved").toMatchObject({ mode: "COACH", athleteIds: [ath.id] });
  expect(s.sequencing).toBe(order);
  expect(s.lang).toBe(lang);
  expect(s.athletes.find((/** @type {any} */ a) => a.id === ath.id).consent.signer).toBe(NAME);
  expect(Object.keys(s.results).sort()).toEqual([`${ath.id}:endurance_run`, `${ath.id}:weight`]);
  expect(await attempted(page)).toBe(2);

  await enterTyped(page, "height", "162");
  expect(await attempted(page)).toBe(3);
  s = await readState(page);
  expect(s.results[`${ath.id}:height`]).toMatchObject({ valid: true, value: 162, unit: "cm" });
  expect(s.results[`${ath.id}:weight`]).toMatchObject({ valid: true, value: 58, unit: "kg" });

  // report card and PDF
  const pdf = await downloadPdfText(page);
  const W = WORDS[lang];
  expect(pdf).toContain(W.reportTitle);
  expect(pdf).toContain(NAME);
  expect(pdf).toContain(ASSESSOR);
  expect(pdf).toMatch(/162\.0\s*cm/);
  expect(pdf).toMatch(/58\s*kg/);
  expect(pdf).toMatch(/3:35\s*min/);
  expect(pdf).toContain(W.heightName);
  expect(pdf).toContain(W.weightName);
  if (lang === "hi") expect(pdf).toMatch(/[ऀ-ॿ]{3}/);
  else expect(pdf).not.toMatch(/[ऀ-ॿ]/);
  // the report card on screen shows the same three results
  const card = await page.locator(".recsheet").innerText();
  for (const re of [/162\.0/, /\b58\b/, /3:35/]) expect(card).toMatch(re);
}

for (const lang of /** @type {Lang[]} */ (["en", "hi"])) {
  for (const order of /** @type {Order[]} */ (["ATHLETE_WISE", "TEST_WISE"])) {
    test(`main path, online, ${lang}, ${order}`, async ({ page }) => {
      await openApp(page);
      await mainPath(page, lang, order);
    });
  }
}

for (const lang of /** @type {Lang[]} */ (["en", "hi"])) {
  test(`main path, browser context offline after the service worker is ready, ${lang}`, async ({
    page,
    context,
    watch,
  }) => {
    // Offline, the service worker still asks the network first for the page, for the app's own modules (src/...js) and
    // for its styles (styles/...css), then answers from its cache: those tries of
    // its own fail by design, and so does the browser's request for /favicon.ico (not in the cache). Nothing else may
    // fail, and no request of the page itself for a module or a style.
    watch.tolerate.push(
      /\/(index\.html)? net::ERR_INTERNET_DISCONNECTED/,
      /\/src\/[^?]+\.js net::ERR_INTERNET_DISCONNECTED \[service worker\]$/,
      /\/styles\/[^?/]+\.css net::ERR_INTERNET_DISCONNECTED \[service worker\]$/,
      /favicon\.ico/,
    );
    await openApp(page);
    await waitForServiceWorker(page);
    const modules = /** @type {string[]} */ ([]),
      styles = /** @type {string[]} */ ([]),
      notFromCache = /** @type {string[]} */ ([]); // what the page was given for its own files while offline
    page.on("response", r => {
      const file = new URL(r.url()).pathname;
      const isStyle = /\/styles\/.+\.css$/.test(file);
      if (!isStyle && !/\/src\/.+\.js$/.test(file)) return;
      (isStyle ? styles : modules).push(r.url());
      const type = isStyle ? /text\/css/ : /javascript/;
      if (!r.ok() || !r.fromServiceWorker() || !type.test(r.headers()["content-type"] ?? ""))
        notFromCache.push(`${r.status()} ${r.url()}`);
    });
    await context.setOffline(true);
    await page.reload(); // the page itself now comes from the service worker's cache
    await expect(page.locator(".hm-act")).toBeVisible();
    expect(modules.length, "the app's modules were asked for").toBeGreaterThan(50);
    expect(styles.length, "the styles were asked for").toBeGreaterThan(20);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    await mainPath(page, lang, "ATHLETE_WISE");
    expect(notFromCache, "every module and style came whole from the service worker's cache").toEqual([]);
  });
}
