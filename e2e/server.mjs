// Small static server for the end-to-end tests: serves ios/iphone-pwa on a fixed port, listening on localhost only.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

import { PORT } from "./port.mjs";
const WEB = path.resolve(import.meta.dirname, "../ios/iphone-pwa");
/** @type {Record<string, string>} */
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm",
  ".json": "application/json", ".png": "image/png", ".task": "application/octet-stream", ".css": "text/css",
};

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url || "/", "http://localhost").pathname);
  let file = path.join(WEB, pathname === "/" ? "index.html" : pathname);
  if (!file.startsWith(WEB + path.sep) && file !== WEB) { res.writeHead(403); res.end(); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
  fs.createReadStream(file).pipe(res);
});
server.listen(PORT, "127.0.0.1", () => console.log(`e2e static server on http://127.0.0.1:${PORT}`));
