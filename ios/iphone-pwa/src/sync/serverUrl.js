// The server address the phone sends to. Athletes' data and the device key travel to it, so an address that is not on this phone or on the local network must be https
// (owner decision, 11 Dec 2026: TLS for any non-local server). Plain http is allowed only for a server that cannot be reached over the internet: this phone (localhost,
// 127.x, ::1), the private ranges of RFC 1918 (10.x, 172.16 to 172.31, 192.168.x), the names a local network gives (.local, .lan) and a name with no dot. A user name in
// the address (localhost@some.other.host) is looked at: the host is the part after the "@". Pure.

/** @typedef {{ok: true, url: string} | {ok: false, empty: true} | {ok: false, empty?: false, code: "SERVER_URL_NOT_HTTPS"|"SERVER_URL_UNREADABLE", en: string, hi: string}} UrlCheck */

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
  return !h.includes(".") && !h.includes(":");      // a one-word name on the local network
}

/** @param {string} raw what the assessor typed @returns {UrlCheck} */
export function checkServerUrl(raw) {
  let u = String(raw || "").trim();
  if (!u) return { ok: false, empty: true };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) u = "https://" + u;
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)/i.exec(u);
  const scheme = m ? m[1].toLowerCase() : "", authority = m ? m[2] : "";
  const hostPort = authority.slice(authority.lastIndexOf("@") + 1);      // after any user name
  const host = hostPort.startsWith("[") ? hostPort.slice(1, hostPort.indexOf("]")) : hostPort.replace(/:\d*$/, "");
  if ((scheme !== "http" && scheme !== "https") || !host) return { ok: false, code: "SERVER_URL_UNREADABLE", en: "The server address cannot be read. Use an address that starts with https://", hi: "सर्वर का पता पढ़ा नहीं जा सका। https:// से शुरू होने वाला पता लिखें।" };
  if (scheme === "http" && !isLocalHost(host)) return { ok: false, code: "SERVER_URL_NOT_HTTPS", en: "This server address must start with https:// (only a server on this phone or the local network may use plain http).", hi: "सर्वर का पता https:// से शुरू होना चाहिए (केवल इस फ़ोन या स्थानीय नेटवर्क का सर्वर http:// उपयोग कर सकता है)।" };
  return { ok: true, url: u.replace(/\/+$/, "") };
}
