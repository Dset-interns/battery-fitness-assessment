// The server address the phone sends to. Athletes' data and the device key travel to it, so an address that is not
// on this phone or on the local network must be https (owner decision, 11 Dec 2026: TLS for any non-local server).
// Plain http is allowed only for a server that cannot be reached over the internet: this phone (localhost, 127.x,
// ::1), the private ranges of RFC 1918 (10.x, 172.16 to 172.31, 192.168.x), the names a local network gives
// (.local, .lan) and a name with no dot. The host is taken from the URL parser (new URL), never from our own text
// rules. Pure.

/**
 * @typedef {{ok: true, url: string} | {ok: false, empty: true} | {ok: false, empty?: false, code:
 *   "SERVER_URL_NOT_HTTPS"|"SERVER_URL_UNREADABLE", en: string, hi: string}} UrlCheck
 */

/** @param {string} host the host without a port, lower case, IPv6 without brackets */
export function isLocalHost(host) {
  const h = host.toLowerCase();
  if (h === "localhost" || h === "::1") return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (h.endsWith(".local") || h.endsWith(".lan")) return true;
  return !h.includes(".") && !h.includes(":"); // a one-word name on the local network
}

/** @param {string} raw what the assessor typed @returns {UrlCheck} */
export function checkServerUrl(raw) {
  let u = String(raw || "").trim();
  if (!u) return { ok: false, empty: true };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) u = "https://" + u;
  // The host is what the URL parser reads, the same parser fetch uses: it normalises a backslash, a user name, a
  // decimal or hex IP (a plain number is an IPv4 address in disguise) and an IPv6 address, so a look-alike cannot
  // pass as local. A regular expression of our own is not used for this.
  let parsed = null;
  try {
    parsed = new URL(u);
  } catch {
    parsed = null;
  } // an unreadable address is reported below, not thrown
  const scheme = parsed ? parsed.protocol.replace(/:$/, "").toLowerCase() : "";
  const host = parsed ? parsed.hostname.replace(/^\[|\]$/g, "") : "";
  if ((scheme !== "http" && scheme !== "https") || !host)
    return {
      ok: false,
      code: "SERVER_URL_UNREADABLE",
      en: "The server address cannot be read. Use an address that starts with https://",
      hi: "सर्वर का पता पढ़ा नहीं जा सका। https:// से शुरू होने वाला पता लिखें।",
    };
  if (scheme === "http" && !isLocalHost(host))
    return {
      ok: false,
      code: "SERVER_URL_NOT_HTTPS",
      en: "This server address must start with https:// (only a server on this phone or the local network may use plain http).",
      hi: "सर्वर का पता https:// से शुरू होना चाहिए (केवल इस फ़ोन या स्थानीय नेटवर्क का सर्वर http:// उपयोग कर सकता है)।",
    };
  return { ok: true, url: u.replace(/\/+$/, "") };
}
