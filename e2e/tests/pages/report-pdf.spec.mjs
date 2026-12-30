// The report card saved as a real PDF file on the device (ruling C44, owner order of 9 Dec 2026), in the real page,
// with SYNTHETIC data only (a made-up athlete
// "Sample Athlete" and numbers; no photo, no video, no person). What it checks:
//   1. TIME: the milliseconds from the tap on Download to the file, and the page's own figure (the PDF_REPORT_SAVED
// log entry), for one athlete in English and in
//      Hindi, three runs each (the first on a fresh page, two more on the same page). The numbers are printed
// ("REPORT_PDF_MS ...") and the test FAILS if any is
//      over 10 000 ms. This is THIS LAPTOP's Chrome. It says nothing about a phone: the field team times it on the
// phones (docs/USER_GUIDE.md, KI-021).
//   2. The file: starts with %PDF-1.4, one page, A4, JPEG image of 1240 x 1754 pixels (150 dpi), a title and nothing
// else in Info, no name anywhere, a file
//      name report_<participant code>_<date>.pdf with no athlete name.
//   3. NOT BLANK: the page image is decoded in the browser and the pixels that are not white are counted; it must be
// at least MIN_INK_FRACTION of the page, in
//      both languages, and the Hindi page must differ from the English one (so the Hindi text was drawn, not only the
// shared frame).
//   4. The report markup that went into the PDF holds the shuttle legs, the BMI scale (for ages 5, 17, 18 and 25,
// with the under-18 note only under 18), and
//      fits on one A4 page.
//   5. Failure: when the picture cannot be made, the assessor sees a bilingual message, a structured log entry is
// written and the print screen opens.
// Run on a private port:  E2E_PORT=47420 npx playwright test -c e2e/playwright.config.mjs e2e/tests/pages/report-pdf.spec.mjs
import { test, expect } from "../../helpers/fixtures.mjs";
import { seedState, loadState } from "../../helpers/seed.mjs";
import { pageFitScale, MIN_FIT_SCALE } from "../../../web/src/report/pageSvg.js";

test.setTimeout(120_000);

/**
 * The most the PDF may take on this laptop, in milliseconds: the report card must be made within 10 s (Concept
 * Note 6.1, second-hand; owner order of 9 Dec 2026).
 */
const BUDGET_MS = 10_000;
/**
 * A pixel is "not white" when any colour channel is at or below this (JPEG noise on the white ground stays above
 * it).
 */
const NOT_WHITE_LEVEL = 235;
/**
 * The least share of the page's pixels that must be not white. A report page with a header, a table and a footer
 * is far above it; a blank or nearly blank image is far below.
 */
const MIN_INK_FRACTION = 0.02;
/** The Hindi page must differ from the English page in at least this share of the pixels. */
const MIN_LANGUAGE_DIFF_FRACTION = 0.005;
const PX = { width: 1240, height: 1754 };

/** @param {number} cm @param {string} unit */
const entry = (cm, unit) => ({
  valid: true,
  value: cm,
  unit,
  confidence: "GREEN",
  reasons: [],
  method: { code: "METHOD_MANUAL_ENTRY" },
  audit: [],
});
/** @param {object} e */
const withHistory = e => ({ ...e, attemptsHistory: [{ ...e }] });
const LEGS = [2.7, 2.71, 2.69, 2.73];

/**
 * The saved state of one made-up athlete with a height, a weight (BMI 22.8) and a shuttle result with four legs,
 * opened on the report card.
 * @param {"en"|"hi"} lang
 * @param {number} age
 */
function reportState(lang, age) {
  const s = seedState({
    lang,
    testKey: "shuttle_run",
    results: {
      "1:height": withHistory(entry(170, "cm")),
      "1:weight": withHistory(entry(66, "kg")),
      "1:shuttle_run": withHistory({
        ...entry(10.83, "s"),
        confidence: "AMBER",
        reasons: [{ code: "SHUTTLE_LINES_UNVERIFIED" }],
        method: { code: "METHOD_SHUTTLE_TORSO", params: { frameMs: 33 } },
        legs: LEGS,
      }),
    },
  });
  s.route = "report";
  s.athletes[0].age = age;
  return s;
}

/**
 * Opens the share dialog and taps Download; resolves with the download and the milliseconds from the tap to the
 * download event.
 * @param {import("@playwright/test").Page} page
 */
async function downloadPdf(page) {
  await page.locator('[data-act="modal"][data-v="share"]').click();
  const btn = page.locator('.sheet [data-act="print"]');
  await expect(btn).toBeVisible();
  const t0 = Date.now(),
    dl = page.waitForEvent("download", { timeout: BUDGET_MS + 20_000 });
  await btn.click();
  const d = await dl;
  return { d, wallMs: Date.now() - t0 };
}

/** @param {import("@playwright/test").Download} d @returns {Promise<Buffer>} */
async function bytesOf(d) {
  const { readFile } = await import("node:fs/promises");
  const p = await d.path();
  return readFile(p);
}

/** The JPEG inside a PDF this app wrote, and the facts of the file. @param {Buffer} buf */
function inspectPdf(buf) {
  const text = buf.toString("latin1");
  const m =
    /\/Width (\d+) \/Height (\d+) \/ColorSpace \/DeviceRGB \/BitsPerComponent 8 \/Filter \/DCTDecode \/Length (\d+) >>\nstream\n/.exec(
      text,
    );
  if (!m || m.index === undefined) throw new Error("no JPEG image in the PDF");
  const start = m.index + m[0].length,
    len = Number(m[3]);
  return {
    text,
    width: Number(m[1]),
    height: Number(m[2]),
    jpeg: buf.subarray(start, start + len),
    pages: (text.match(/\/Type \/Page(?![s\w])/g) ?? []).length,
    info: /\n3 0 obj\n<<([^]*?)>>\nendobj/.exec(text)?.[1] ?? "",
  };
}

/**
 * Decodes the JPEG in the browser and counts the pixels that are not white.
 * @param {import("@playwright/test").Page} page
 * @param {Buffer} jpeg
 */
async function ink(page, jpeg) {
  return page.evaluate(
    async ([b64, level]) => {
      const bin = atob(String(b64)),
        u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const bmp = await createImageBitmap(new Blob([u], { type: "image/jpeg" }));
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      const g = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
      g.drawImage(bmp, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      const mask = new Uint8Array(c.width * c.height);
      for (let i = 0, p = 0; i < d.length; i += 4, p++)
        if (d[i] <= Number(level) || d[i + 1] <= Number(level) || d[i + 2] <= Number(level)) {
          n++;
          mask[p] = 1;
        }
      let s = "";
      for (let i = 0; i < mask.length; i += 0x4000)
        s += String.fromCharCode(...mask.subarray(i, i + 0x4000).map(x => 48 + x));
      return { width: c.width, height: c.height, notWhite: n, mask: s };
    },
    [jpeg.toString("base64"), NOT_WHITE_LEVEL],
  );
}

/**
 * The app's PDF log entries (the page's own log module, the same instance the page writes to).
 * @param {import("@playwright/test").Page} page
 * @returns {Promise<Array<{code: string, level: string, data: Record<string, any>}>>}
 */
const logOf = page =>
  page.evaluate(async () => {
    const url = "/src/shared/log.js";
    return (await import(/* @vite-ignore */ url))
      .getLog()
      .filter((/** @type {{code: string}} */ e) => /^PDF_REPORT_/.test(e.code));
  });

test("the report card is saved as a PDF in under 10 s, in English and in Hindi, and the page is not blank", async ({
  page,
}, testInfo) => {
  const masks = /** @type {Record<string, string>} */ ({});
  const lines = /** @type {string[]} */ ([]);
  for (const lang of /** @type {const} */ (["en", "hi"])) {
    await page.goto("/index.html");
    await loadState(page, reportState(lang, 16));
    const runs = [];
    for (let run = 1; run <= 3; run++) {
      const { d, wallMs } = await downloadPdf(page);
      const log = (await logOf(page)).filter(e => e.code === "PDF_REPORT_SAVED");
      const inPage = Number(log[log.length - 1].data.ms);
      runs.push({ run, wallMs, inPage });
      lines.push(
        `REPORT_PDF_MS lang=${lang} run=${run} (${run === 1 ? "fresh page" : "same page"}) tap_to_download_ms=${wallMs} in_page_ms=${inPage}`,
      );
      expect.soft(wallMs, `${lang} run ${run}: tap to download`).toBeLessThan(BUDGET_MS);
      expect.soft(inPage, `${lang} run ${run}: the page's own time`).toBeLessThan(BUDGET_MS);
      if (run > 1) {
        await page.keyboard.press("Escape");
        continue;
      }

      // the file, checked once per language
      expect(d.suggestedFilename()).toMatch(/^report_P000001_\d{4}-\d{2}-\d{2}\.pdf$/);
      expect(d.suggestedFilename()).not.toMatch(/Sample|Athlete/i);
      const buf = await bytesOf(d),
        f = inspectPdf(buf);
      expect(buf.subarray(0, 8).toString("latin1")).toBe("%PDF-1.4");
      expect(f.pages).toBe(1);
      expect(f.text).toContain("/MediaBox [0 0 595.28 841.89]");
      expect([f.width, f.height]).toEqual([PX.width, PX.height]);
      expect(f.info.trim()).toMatch(/^\/Title [(<][^)>]+[)>]$/);
      expect(f.text).not.toMatch(/Sample|Test Assessor/);
      expect(buf.length, "the file is a sensible size for one A4 page image").toBeGreaterThan(30_000);
      expect(buf.length).toBeLessThan(3_000_000);
      const px = await ink(page, f.jpeg);
      expect([px.width, px.height]).toEqual([PX.width, PX.height]);
      const frac = px.notWhite / (px.width * px.height);
      lines.push(
        `REPORT_PDF_PAGE lang=${lang} bytes=${buf.length} not_white_pixels=${px.notWhite} of ${px.width * px.height} (${(frac * 100).toFixed(1)} %), threshold ${(MIN_INK_FRACTION * 100).toFixed(1)} % at channel <= ${NOT_WHITE_LEVEL}`,
      );
      expect(frac, `${lang}: the page image must not be blank`).toBeGreaterThan(MIN_INK_FRACTION);
      masks[lang] = px.mask;
      await testInfo.attach(`report_${lang}.pdf`, { body: buf, contentType: "application/pdf" });
      await page.keyboard.press("Escape");
    }
    expect(runs.length).toBe(3);
  }
  // the Hindi page differs from the English page: the text was drawn in each language
  let diff = 0;
  for (let i = 0; i < masks.en.length; i++) if (masks.en[i] !== masks.hi[i]) diff++;
  const share = diff / masks.en.length;
  lines.push(
    `REPORT_PDF_LANG_DIFF pixels=${diff} (${(share * 100).toFixed(1)} %), threshold ${(MIN_LANGUAGE_DIFF_FRACTION * 100).toFixed(1)} %`,
  );
  expect(share, "the Hindi page must differ from the English page").toBeGreaterThan(MIN_LANGUAGE_DIFF_FRACTION);
  for (const l of lines) console.log(l);
  await testInfo.attach("timing.txt", { body: lines.join("\n"), contentType: "text/plain" });
  expect(
    await page.evaluate(() => /** @type {any} */ (window).__printCalls),
    "the print screen is not used when the PDF is made",
  ).toBe(0);
});

for (const lang of /** @type {const} */ (["en", "hi"])) {
  for (const age of [5, 17, 18, 25]) {
    test(`the report that goes into the PDF holds the four shuttle legs and the BMI scale, fits one A4 page (age ${age}, ${lang})`, async ({
      page,
    }) => {
      await loadState(page, reportState(lang, age));
      await downloadPdf(page);
      const html = await page.evaluate(() => /** @type {any} */ (window).__markup.join("\n")); // kept by e2e/helpers/fixtures.mjs
      expect((html.match(/<section class="page">/g) ?? []).length).toBe(1);
      const W =
        lang === "hi"
          ? {
              legs: "4 × 10 मी शटल: चारों चरण",
              leg: "चरण",
              total: "कुल 10.83 s",
              bands: ["कम वज़न", "सामान्य", "अधिक वज़न", "मोटापा"],
              young: "आयु और लिंग आधारित संदर्भ लागू नहीं",
              ind: "संकेतात्मक",
            }
          : {
              legs: "4 × 10 m shuttle: the four legs",
              leg: "Leg",
              total: "Total 10.83 s",
              bands: ["Underweight", "Normal", "Overweight", "Obese"],
              young: "age- and sex-specific reference is not applied",
              ind: "indicative",
            };
      expect(html).toContain(W.legs);
      for (const [n, s] of [
        [1, "2.70"],
        [2, "2.71"],
        [3, "2.69"],
        [4, "2.73"],
      ])
        expect(html).toContain(`${W.leg} ${n}</span>${s} s`);
      expect(html).toContain(W.total);
      for (const b of W.bands) expect(html).toContain(b);
      for (const e of ["18.5", "25", "30"]) expect(html).toContain(`>${e}</text>`);
      expect(html).toContain("22.8");
      expect(html).toContain(W.ind);
      if (age < 18) expect(html).toContain(W.young);
      else expect(html).not.toContain(W.young);
      // Fits on one A4 page, shrunk by no more than the allowed scale: the markup is put in the page and its content
      // height is compared with the page box (the way the page
      // itself decides), and the scale the page logged for this PDF is the one that rule gives. On a phone with
      // narrower fonts it may fit without shrinking (scale 1).
      const fit = await page.evaluate(async h => {
        const doc = new DOMParser().parseFromString(h, "text/html");
        const host = document.createElement("div");
        host.style.cssText = "position:absolute;left:-20000px;top:0;visibility:hidden";
        host.innerHTML = doc.body.innerHTML;
        document.body.appendChild(host);
        await Promise.all(Array.from(host.querySelectorAll("img")).map(im => im.decode()));
        const pg = /** @type {HTMLElement} */ (host.querySelector(".page"));
        const r = { scroll: pg.scrollHeight, client: pg.clientHeight };
        host.remove();
        return r;
      }, html);
      const want = pageFitScale(fit.scroll, fit.client);
      expect(
        want,
        `the page needs ${fit.scroll} px in a ${fit.client} px box: it must fit by shrinking to no less than ${MIN_FIT_SCALE}`,
      ).not.toBeNull();
      const saved = (await logOf(page)).filter(e => e.code === "PDF_REPORT_SAVED");
      expect(saved.length).toBe(1);
      expect(saved[0].data.scales).toEqual([want]);
      console.log(`REPORT_PDF_FIT age=${age} lang=${lang} content_px=${fit.scroll} box_px=${fit.client} scale=${want}`);
    });
  }
}

test("when the picture cannot be made: a bilingual message, a structured log entry, then the print screen", async ({
  page,
}) => {
  for (const lang of /** @type {const} */ (["en", "hi"])) {
    await page.goto("/index.html");
    await page.evaluate(() => {
      HTMLCanvasElement.prototype.toBlob = function (cb) {
        cb(null);
      };
    });
    await loadState(page, reportState(lang, 16));
    await page.evaluate(() => {
      HTMLCanvasElement.prototype.toBlob = function (cb) {
        cb(null);
      };
      /** @type {any} */ (window).__printCalls = 0;
    });
    let downloaded = false;
    page.once("download", () => {
      downloaded = true;
    });
    await page.locator('[data-act="modal"][data-v="share"]').click();
    await page.locator('.sheet [data-act="print"]').click();
    await expect(page.locator(".toast")).toContainText(lang === "hi" ? "PDF नहीं बन सकी" : "Could not make the PDF");
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__printCalls)).toBeGreaterThan(0);
    const fail = (await logOf(page)).filter(e => e.code === "PDF_REPORT_FAILED");
    expect(fail.length).toBe(1);
    expect(fail[0].level).toBe("error");
    expect(fail[0].data.stage).toBe("draw");
    expect(typeof fail[0].data.reason).toBe("string");
    expect(JSON.stringify(fail[0])).not.toMatch(/Sample|Test Assessor|P000001/);
    expect(downloaded).toBe(false);
  }
});
