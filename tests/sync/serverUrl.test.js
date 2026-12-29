// The server address the phone sends to (src/sync/serverUrl.js): https for any server that is not on this phone or on
// the local network (owner decision 11 Dec: TLS for any non-local server).
import { describe, it, expect } from "vitest";
import { checkServerUrl, isLocalHost } from "@src/sync/serverUrl.js";

describe("an address the phone may send to", () => {
  it("an https address is accepted as it is, without a trailing slash", () => {
    expect(checkServerUrl("https://bfa.example.org/")).toEqual({ ok: true, url: "https://bfa.example.org" });
    expect(checkServerUrl("  HTTPS://bfa.example.org:8443  ")).toEqual({
      ok: true,
      url: "HTTPS://bfa.example.org:8443",
    });
  });
  it("a bare host name gets https", () => {
    expect(checkServerUrl("bfa.example.org")).toEqual({ ok: true, url: "https://bfa.example.org" });
  });
  it("an empty address is not an address (nothing to refuse, nothing to send to)", () => {
    expect(checkServerUrl("  ")).toEqual({ ok: false, empty: true });
  });
  it("http is accepted for this phone and the local network: localhost, 127.x, ::1, 10.x, 192.168.x, 172.16 to 172.31, .local and .lan names, a name with no dot", () => {
    for (const h of [
      "localhost",
      "127.0.0.1",
      "127.8.0.2",
      "[::1]",
      "10.1.2.3",
      "192.168.1.20",
      "172.16.0.5",
      "172.31.255.1",
      "bfa-server.local",
      "bfa.lan",
      "bfaserver",
    ]) {
      expect(checkServerUrl(`http://${h}:8000`), h).toMatchObject({ ok: true });
    }
  });
  it("http is refused, with a code and a message in both languages, for any other server", () => {
    for (const h of [
      "bfa.example.org",
      "8.8.8.8",
      "172.32.0.1",
      "172.15.0.1",
      "192.169.1.1",
      "11.0.0.1",
      "localhost.example.org",
      "10.0.0.1.evil.com",
      "192.168.1.1.evil.com",
      "127.0.0.1.evil.com",
    ]) {
      const r = checkServerUrl(`http://${h}`);
      expect(r, h).toMatchObject({ ok: false, code: "SERVER_URL_NOT_HTTPS" });
      if (!r.ok && !r.empty) {
        expect(r.en).toMatch(/https/);
        expect(r.hi).toMatch(/[ऀ-ॿ]/);
      }
    }
  });
  it("a user name in the address cannot make a public host look local", () => {
    expect(checkServerUrl("http://localhost@evil.example.org/")).toMatchObject({
      ok: false,
      code: "SERVER_URL_NOT_HTTPS",
    });
    expect(checkServerUrl("http://192.168.1.1:80@evil.example.org")).toMatchObject({ ok: false });
  });
  it("an address that cannot be read is refused, not sent to", () => {
    expect(checkServerUrl("http://")).toMatchObject({ ok: false });
    expect(checkServerUrl("ftp://x.org")).toMatchObject({ ok: false });
  });
  it("isLocalHost on its own", () => {
    expect(isLocalHost("10.0.0.1")).toBe(true);
    expect(isLocalHost("example.org")).toBe(false);
  });
});

describe("an address that only looks local is not local: the host is what the URL parser (and fetch) reads (senior round 2, R2-2)", () => {
  it("refuses plain http to a backslash trick, a decimal or hex form of a public IP, and a public IP", () => {
    for (const u of [
      "http://evil.com\\@localhost",
      "http://134744072",
      "http://0x08080808",
      "http://8.8.8.8",
      "http://localhost.evil.com",
      "http://192.168.1.1.evil.com",
      "http://localhost@evil.example.org",
      "http://evil.com#@localhost",
      "http://evil.com?@localhost",
    ]) {
      const r = checkServerUrl(u);
      expect(r.ok, u).toBe(false);
      expect(/** @type {any} */ (r).code, u).toBe("SERVER_URL_NOT_HTTPS");
    }
  });
  it("still allows plain http to this phone and the local network, including their other spellings", () => {
    for (const u of [
      "http://localhost:8000",
      "http://127.0.0.1",
      "http://0x7f000001",
      "http://2130706433",
      "http://192.168.1.5:8000",
      "http://10.0.0.2",
      "http://172.20.1.1",
      "http://[::1]:8000",
      "http://sync.local",
      "http://sync",
      "http://user@192.168.0.9",
    ]) {
      expect(checkServerUrl(u).ok, u).toBe(true);
    }
  });
  it("an https address is accepted whatever the host", () => {
    expect(checkServerUrl("https://sync.example.org").ok).toBe(true);
  });
});
