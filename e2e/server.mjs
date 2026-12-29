// Small static server for the end-to-end tests: serves web on a fixed port, listening on localhost only.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { generateKeyPairSync, sign as nodeSign } from "node:crypto";

import { PORT } from "./port.mjs";
const WEB = path.resolve(import.meta.dirname, "../web");
/** @type {Record<string, string>} */
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".png": "image/png",
  ".task": "application/octet-stream",
  ".css": "text/css",
};

// TEST ONLY (never served by the app): a software stand-in for the Android Keystore. The page's test bridge
// (e2e/helpers/keystore.mjs) asks it, with a
// synchronous request, for the public key and for ECDSA P-256 signatures in DER form, exactly the shape the real
// bridge answers in.
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = publicKey.export({ format: "jwk" });
const PUBLIC_RAW = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(String(jwk.x), "base64url"),
  Buffer.from(String(jwk.y), "base64url"),
]).toString("base64");

const server = http.createServer((req, res) => {
  if (req.url === "/__test_key") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ publicKeyRaw: PUBLIC_RAW }));
    return;
  }
  if (req.url === "/__test_sign" && req.method === "POST") {
    /** @type {Buffer[]} */ const parts = [];
    req.on("data", c => parts.push(c));
    req.on("end", () => {
      const der = nodeSign("sha256", Buffer.from(Buffer.concat(parts).toString("utf8"), "base64"), {
        key: privateKey,
        dsaEncoding: "der",
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ signatureDer: der.toString("base64"), publicKeyRaw: PUBLIC_RAW }));
    });
    return;
  }
  const pathname = decodeURIComponent(new URL(req.url || "/", "http://localhost").pathname);
  let file = path.join(WEB, pathname === "/" ? "index.html" : pathname);
  if (!file.startsWith(WEB + path.sep) && file !== WEB) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    "content-type": TYPES[path.extname(file)] || "application/octet-stream",
    "cache-control": "no-cache",
  });
  fs.createReadStream(file).pipe(res);
});
server.listen(PORT, "127.0.0.1", () => console.log(`e2e static server on http://127.0.0.1:${PORT}`));
