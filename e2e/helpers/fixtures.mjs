// Test fixture: every test gets a network guard and a page-error collector.
//  - Any request whose host is not localhost or 127.0.0.1 is aborted AND recorded; the test fails if one was attempted.
//  - `pageerror` and `console.error` (other than 404s) are recorded; the test fails if there are any.
//  - A same-origin request that failed (for example while the context is offline) is recorded; the test fails if
// there is one.
//  - window.print is replaced before the page runs, so no print dialog opens. Calls are counted in window.__printCalls.
//  - The report PDF is made from the report's HTML (src/report/pdf.js, index.html exportPdf). Every HTML page markup
// the app parses for it is kept in window.__markup,
//    so a test can read the text that went into the PDF (the PDF itself is an image).
import { test as base, expect } from "@playwright/test";

/** @param {string} url */
export function isLocalUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol === "data:" || u.protocol === "blob:" || u.protocol === "about:") return true;
    return u.hostname === "localhost" || u.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

/**
 * @typedef {object} Watch
 * @property {string[]} external  requests to a host that is not local (all were blocked)
 * @property {string[]} errors    page errors and console errors
 * @property {string[]} failed    same-origin requests that failed; one the service worker made itself ends in
 * [service worker] (the page's own request may still have been answered)
 * @property {RegExp[]} tolerate   entries of `failed` and `errors` that match one of these are not counted (a test
 * says why where it adds one)
 */

/**
 * @typedef {import("@playwright/test").PlaywrightTestArgs & import("@playwright/test").PlaywrightTestOptions &
 *   {watch: Watch}} TestArgs
 */
/**
 * @typedef {import("@playwright/test").PlaywrightWorkerArgs & import("@playwright/test").PlaywrightWorkerOptions}
 *   WorkerArgs
 */

// (the fixture is passed untyped to extend() and the result is given its real type, so that `watch` is known in the
// tests)
export const test = /** @type {import("@playwright/test").TestType<TestArgs, WorkerArgs>} */ (
  base.extend(
    /** @type {any} */ ({
      watch: [
        async (
          /** @type {{context: import("@playwright/test").BrowserContext, page: import("@playwright/test").Page}} */ {
            context,
            page,
          },
          /** @type {(w: Watch) => Promise<void>} */ use,
        ) => {
          /** @type {Watch} */
          const w = { external: [], errors: [], failed: [], tolerate: [] };
          // The recording-continuity check (src/integrity/continuity.js, page blobDurationMs) asks the stored file
          // for its own duration through a video element. The fake camera's
          // recording never loads there, so when the 1.5 s limit passes the pending load of that blob address is
          // aborted and the browser logs it (KI-028). Only a blob: address of this
          // origin with those two outcomes is left out of `errors` and `failed` (so tests that assert them empty
          // still can); any other failed request or console error is kept.
          const knownBlobProbe = (/** @type {string} */ x) =>
            /blob:http:\/\/127\.0\.0\.1:\d+\/[0-9a-f-]+/.test(x) && /ERR_(ABORTED|FILE_NOT_FOUND)/.test(x);
          /**
           * @param {import("@playwright/test").Request} r  (the same request is seen by the route and by the
           *   event; it is listed once)
           */
          const note = r => {
            const e = `${r.method()} ${r.url()}`;
            if (!isLocalUrl(r.url()) && !w.external.includes(e)) w.external.push(e);
          };
          await context.route("**/*", route => {
            if (isLocalUrl(route.request().url())) return route.continue();
            note(route.request());
            return route.abort("blockedbyclient");
          });
          context.on("request", note);
          context.on("requestfailed", r => {
            const e = `${r.method()} ${r.url()} ${r.failure()?.errorText ?? ""}${r.serviceWorker() ? " [service worker]" : ""}`;
            if (isLocalUrl(r.url()) && !knownBlobProbe(e)) w.failed.push(e);
          });
          page.on("pageerror", e => w.errors.push("pageerror: " + e.message));
          page.on("console", m => {
            if (m.type() === "error" && !/404/.test(m.text())) {
              const e = `console.error: ${m.text().slice(0, 200)} [${m.location().url}]`;
              if (!knownBlobProbe(e)) w.errors.push(e);
            }
          });
          await page.addInitScript(() => {
            /** @type {any} */ (window).__printCalls = 0;
            window.print = () => {
              /** @type {any} */ (window).__printCalls++;
            };
            /** @type {any} */ (window).__markup = [];
            const real = DOMParser.prototype.parseFromString;
            DOMParser.prototype.parseFromString = function (str, type) {
              if (type === "text/html" && /class="page"/.test(String(str)))
                /** @type {any} */ (window).__markup.push(String(str));
              return real.call(this, str, type);
            };
          });
          await use(w);
          expect.soft(w.external, "the app must not try to reach any host but localhost").toEqual([]);
          /** @param {string[]} list */
          const counted = list => list.filter(x => !w.tolerate.some(re => re.test(x)));
          expect.soft(counted(w.errors), "no page errors and no console errors (404s aside)").toEqual([]);
          expect.soft(counted(w.failed), "no same-origin request may fail").toEqual([]);
        },
        { auto: true },
      ],
    }),
  )
);

export { expect };
