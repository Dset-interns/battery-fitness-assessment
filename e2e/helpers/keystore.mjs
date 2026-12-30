// TEST ONLY: a bridge object with the shape of the Android Keystore bridge (docs/development/BRIDGE_SIGNING.md),
// installed in the page before it runs. The real bridge
// answers synchronously, so this one asks the test server (e2e/server.mjs) with synchronous requests; the server
// signs with a software P-256 key.
// Nothing here is part of the app, and the release-hygiene check proves none of it is in the APK.

/** @param {import("@playwright/test").Page} page */
export async function installTestKeystore(page) {
  await page.addInitScript(() => {
    const call = (/** @type {string} */ method, /** @type {string} */ url, /** @type {string|null} */ body) => {
      const x = new XMLHttpRequest();
      x.open(method, url, false);
      x.send(body);
      return JSON.parse(x.responseText);
    };
    /** @type {any} */ (window).AndroidBridge = {
      ensureSigningKey: () =>
        JSON.stringify({
          ok: true,
          alias: "bfa_declaration_v1",
          ...call("GET", "/__test_key", null),
          hardwareBacked: false,
          strongBox: false,
          created: false,
        }),
      signDeclaration: (/** @type {string} */ canonicalBase64) =>
        JSON.stringify({ ok: true, ...call("POST", "/__test_sign", canonicalBase64) }),
    };
  });
}
