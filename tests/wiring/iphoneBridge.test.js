// The iPhone app's bridge (the script inside ios/webapp/Sources/WebViewController.swift) gives the page the same signing
// answers as the Android app. The Swift side is played by a software key.
import { sign, generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { signDeclaration } from "../../web/src/integrity/signer.js";

const swift = fs.readFileSync("ios/webapp/Sources/WebViewController.swift", "utf8");
const script = /** @type {RegExpExecArray} */ (/bridgeScript = """\n([\s\S]*?)\n\s*"""/.exec(swift))[1];

/** The bridge as the page sees it; answer stands for DeclarationSigner.swift.
 * @param {(op: string, argument: string) => string|null} answer */
function bridge(answer) {
  /** @type {unknown[]} */
  const sent = [];
  /** @type {any} */
  const window = {
    prompt: (/** @type {string} */ question, /** @type {string} */ argument) =>
      answer(question.replace(/^bfa:/, ""), argument),
    webkit: { messageHandlers: { bfa: { postMessage: (/** @type {unknown} */ m) => sent.push(m) } } },
  };
  new Function("window", script)(window);
  return { native: window.NativeBridge, sent };
}

function softwareKey() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const publicKeyRaw = publicKey.export({ type: "spki", format: "der" }).subarray(-65).toString("base64");
  return (/** @type {string} */ op, /** @type {string} */ argument) => {
    if (op === "ensureSigningKey") return JSON.stringify({ ok: true, publicKeyRaw });
    if (op !== "signDeclaration") return null;
    const signatureDer = sign("sha256", Buffer.from(argument, "base64"), privateKey).toString("base64");
    return JSON.stringify({ ok: true, signatureDer, publicKeyRaw });
  };
}

const input = {
  athleteLocalId: "7",
  testKey: "vertical_jump",
  attemptNo: 1,
  recordedAtMs: 1790000000000,
  athleteConfirmed: true,
  coachConfirmed: true,
  minor: false,
  assessor: "Sample Assessor",
  video: { sha256: "a".repeat(64), bytes: 1000, mime: "video/mp4", durationSec: 4 },
  gps: { noFix: "consent_not_given" },
  build: "test",
};
const run = (/** @type {any} */ native) => signDeclaration({ bridge: native, subtle: crypto.subtle, input });

describe("the iPhone app's bridge", () => {
  it("signs an attempt, and the page accepts the signature", async () => {
    const r = await run(bridge(softwareKey()).native);
    expect(r).toMatchObject({ signed: true });
  });

  it("leaves the attempt unsigned when the app gives no answer", async () => {
    expect(await run(bridge(() => null).native)).toMatchObject({ signed: false, reason: "BAD_BRIDGE_ANSWER" });
  });

  it("tells the app whether the top of the page is dark", () => {
    const { native, sent } = bridge(() => null);
    native.setEdges("#000000", true, "#ffffff", false);
    expect(sent).toEqual([{ op: "edges", topDark: true }]);
  });

  it("asks only for what the Swift signer answers", () => {
    const signer = fs.readFileSync("ios/webapp/Sources/DeclarationSigner.swift", "utf8");
    const asked = [...script.matchAll(/"bfa:(\w+)"/g)].map(m => m[1]);
    expect(asked).toHaveLength(3);
    for (const op of asked) expect(signer).toContain(`case "${op}":`);
  });
});
