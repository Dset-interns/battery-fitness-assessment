// @ts-nocheck
// Tells the server the phone's public signing key.
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import { errText, logEvent } from "../shared/log.js";

export const b64 = blob =>
  new Promise(r => {
    const fr = new FileReader();
    fr.onload = () => r(String(fr.result).split(",")[1]);
    fr.readAsDataURL(blob);
  });

// The phone's signing key goes to the server before the results: the server checks each attempt's declaration with
// the key it holds at that moment (backend/app/devices.py).
export async function registerSigningKey(url, headers) {
  const bridge = window.AndroidBridge || window.NativeBridge;
  // a browser: the attempts are unsigned and no video is queued
  if (!bridge || typeof bridge.ensureSigningKey !== "function") return { ok: true };
  let k;
  try {
    k = JSON.parse(bridge.ensureSigningKey());
  } catch (e) {
    logEvent("warn", "SYNC_KEY_BRIDGE_FAILED", { message: errText(e) });
    return { ok: false, code: "BRIDGE_ERROR" };
  }
  if (!k || !k.ok || !k.publicKeyRaw) return { ok: false, code: String((k && k.code) || "NO_KEY") };
  const tag = url + "|" + k.publicKeyRaw;
  if (state.sync.keyFor === tag) return { ok: true };
  let res;
  try {
    res = await fetch(`${url}/v1/devices/${encodeURIComponent(state.deviceId)}/signing-key`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        public_key_raw: k.publicKeyRaw,
        alias: k.alias || "",
        hardware_backed: !!k.hardwareBacked,
      }),
    });
  } catch {
    return { ok: false, retry: true };
  }
  if (res.ok) {
    state.sync.keyFor = tag;
    persist();
    return { ok: true };
  }
  if (res.status === 401 || res.status === 403) return { ok: false, auth: true };
  // another key is registered for this device: an administrator must replace it
  if (res.status === 409) return { ok: false, code: "KEY_CONFLICT" };
  return { ok: false, retry: res.status >= 500 || res.status === 429, code: "HTTP_" + res.status };
}
