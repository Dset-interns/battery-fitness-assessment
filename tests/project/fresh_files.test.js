// After an update the phone must show the new files: the service worker asks for the page, its modules and its styles
// from the network first, and only the large files that never change from its cache.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, it, expect } from "vitest";

const SW = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/sw.js"), "utf8");
const HOME = "https://phone.test";

/** Which copy the service worker gives when it has an old one and the network has a new one. @param {string} file */
async function served(file) {
  /** @type {Record<string, (e: any) => void>} */ const on = {};
  const old = { text: "old" };
  const fresh = { text: "new", ok: true, clone: () => fresh };
  const self = {
    addEventListener: (/** @type {string} */ k, /** @type {any} */ f) => (on[k] = f),
    location: { origin: HOME },
  };
  const caches = { match: async () => old, open: async () => ({ put: async () => {} }) };
  vm.runInNewContext(SW, { self, caches, fetch: async () => fresh, URL, console });
  let answer = /** @type {Promise<{text: string}>|null} */ (null);
  const request = { url: `${HOME}/${file}`, method: "GET", mode: "no-cors" };
  on.fetch({ request, respondWith: (/** @type {Promise<{text: string}>} */ p) => (answer = p) });
  return (await /** @type {Promise<{text: string}>} */ (/** @type {unknown} */ (answer))).text;
}

describe("after an update", () => {
  for (const file of ["index.html", "src/app/start.js", "src/tests/height/read.js", "styles/base.css"])
    it(`${file} is the new one`, async () => expect(await served(file)).toBe("new"));
  it("a model of the vendor folder comes from the phone", async () =>
    expect(await served("vendor/pose_landmarker_full.task")).toBe("old"));
});
