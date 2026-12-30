// Development server (never part of a release): serves web with no caching and reloads the open page when a file is
// saved.
//   npm run dev           then open http://localhost:8080 (the app) or http://localhost:8080/__dev/ (the app in a
// phone-sized frame)
// Options: DEV_PORT=8090 npm run dev   |   DEV_HOST=0.0.0.0 npm run dev (reachable from the network; a phone camera
// needs HTTPS or localhost, see docs/development/DEV.md)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = Number(process.env.DEV_PORT || 8080);
const HOST = process.env.DEV_HOST || "127.0.0.1";
const APP = path.resolve(import.meta.dirname, "../../web");
const PREVIEW = path.resolve(import.meta.dirname, "preview");

/** @type {Record<string, string>} */
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".task": "application/octet-stream",
  ".tflite": "application/octet-stream",
  ".txt": "text/plain; charset=utf-8",
};

const RELOAD_TAG = '<script src="/__dev/reload.js"></script>';
const RELOAD_JS = `(() => {
  let lost = false;
  const es = new EventSource("/__dev/events");
  es.onmessage = () => location.reload();
  es.onerror = () => { lost = true; };
  es.onopen = () => { if (lost) location.reload(); };
})();
`;
// The app registers sw.js, which would keep old files in a cache. In development this stand-in clears every cache and
// removes itself.
const SW_STUB = `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(() => self.registration.unregister())));
`;
const NO_CACHE = { "cache-control": "no-store" };

/** @type {Set<http.ServerResponse>} */
const clients = new Set();
let lastBench = "";

/**
 * The file for a URL path inside `root`, or null when the path would leave it.
 * @param {string} root
 * @param {string} rel
 * @returns {string|null}
 */
function inside(root, rel) {
  const full = path.resolve(root, "." + path.posix.normalize("/" + rel));
  return full === root || full.startsWith(root + path.sep) ? full : null;
}

/** @param {http.ServerResponse} res @param {number} code @param {string} text */
function fail(res, code, text) {
  res.writeHead(code, { ...NO_CACHE, "content-type": "text/plain; charset=utf-8" });
  res.end(text);
}

const server = http.createServer((req, res) => {
  /** @type {string} */ let p;
  try {
    p = decodeURIComponent(new URL(req.url || "/", "http://localhost").pathname);
  } catch {
    fail(res, 400, "Bad URL");
    return;
  }

  if (p === "/__dev/events") {
    res.writeHead(200, { ...NO_CACHE, "content-type": "text/event-stream", connection: "keep-alive" });
    res.write(": connected\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }
  // The pose benchmark page (preview/bench.html) posts its numbers here; GET gives the last ones back. Numbers only.
  if (p === "/__dev/bench-result") {
    if (req.method === "POST") {
      /** @type {Buffer[]} */ const parts = [];
      req.on("data", c => parts.push(c));
      req.on("end", () => {
        lastBench = Buffer.concat(parts).toString("utf8");
        process.stdout.write("Benchmark result received.\n");
        res.writeHead(204, NO_CACHE);
        res.end();
      });
      return;
    }
    res.writeHead(200, { ...NO_CACHE, "content-type": "application/json" });
    res.end(lastBench || "null");
    return;
  }
  if (p === "/__dev/reload.js") {
    res.writeHead(200, { ...NO_CACHE, "content-type": "text/javascript" });
    res.end(RELOAD_JS);
    return;
  }
  if (p === "/sw.js") {
    res.writeHead(200, { ...NO_CACHE, "content-type": "text/javascript" });
    res.end(SW_STUB);
    return;
  }

  const preview = p === "/__dev" || p.startsWith("/__dev/");
  const file = preview ? inside(PREVIEW, p.slice("/__dev".length)) : inside(APP, p);
  if (!file) {
    fail(res, 403, "Forbidden");
    return;
  }
  const target = fs.existsSync(file) && fs.statSync(file).isDirectory() ? path.join(file, "index.html") : file;
  fs.readFile(target, (err, data) => {
    if (err) {
      fail(res, 404, "Not found: " + p);
      return;
    }
    const type = TYPES[path.extname(target).toLowerCase()] || "application/octet-stream";
    if (type.startsWith("text/html")) {
      const html = data.toString("utf8");
      // The last </body>: the app's own script holds an earlier one inside a template string
      const at = html.lastIndexOf("</body>");
      const out = at >= 0 ? html.slice(0, at) + RELOAD_TAG + html.slice(at) : html + RELOAD_TAG;
      res.writeHead(200, { ...NO_CACHE, "content-type": type });
      res.end(out);
      return;
    }
    res.writeHead(200, { ...NO_CACHE, "content-type": type });
    res.end(data);
  });
});

// Reload every open page when a file changes (a short wait gathers the several events one save produces).
/** @type {ReturnType<typeof setTimeout>|undefined} */ let timer;
for (const dir of [APP, PREVIEW]) {
  fs.watch(dir, { recursive: true }, (_event, name) => {
    if (name && /(^|[\\/])(\.certs|\.git|node_modules)([\\/]|$)/.test(String(name))) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const c of clients) c.write("data: reload\n\n");
    }, 100);
  });
}
setInterval(() => {
  for (const c of clients) c.write(": keep-alive\n\n");
}, 25000).unref();

server.listen(PORT, HOST, () => {
  process.stdout.write(
    `Dev server on http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}  (the app)\n` +
      `Phone-sized preview:  http://localhost:${PORT}/__dev/\n` +
      "Saving a file under web reloads the open page. Press Ctrl+C to stop.\n",
  );
});
