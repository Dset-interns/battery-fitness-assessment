// buildPdf: a valid PDF 1.4 made of full-page JPEG images, with no library (report card as a PDF on the device,
// ruling C44 and the owner order of 9 Dec 2026).
// The tests read the bytes back with their own small parser, so the writer is not judged by itself. JPEGs here are
// synthetic (a header and filler bytes):
// buildPdf only reads the size and the number of colour components from them; the real encoder (the browser's canvas)
// is covered by the Playwright test.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { buildPdf, A4_WIDTH_PT, A4_HEIGHT_PT, jpegInfo, PdfError } from "@src/report/pdf.js";
import { present } from "../../helpers/narrow.js";

/**
 * A byte string that has the structure buildPdf reads from a JPEG: SOI, a baseline frame header (SOF0) with the size
 * and the components, filler, EOI.
 * @param {number} w @param {number} h @param {number} [comps] @param {number} [filler]
 */
function fakeJpeg(w, h, comps = 3, filler = 200) {
  const sof = [0xff, 0xc0, 0, 8 + 3 * comps, 8, h >> 8, h & 255, w >> 8, w & 255, comps];
  for (let c = 0; c < comps; c++) sof.push(c + 1, 0x11, 0);
  const body = Array.from({ length: filler }, (_, i) => (i * 37 + 11) & 0xfe); // never 0xFF, so no accidental marker
  return Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0x4a, 0x46, ...sof, ...body, 0xff, 0xd9]);
}
const latin1 = (/** @type {Uint8Array} */ b) => new TextDecoder("latin1").decode(b);
const PAGE = { jpeg: fakeJpeg(1240, 1754) };

/** @param {Uint8Array} bytes */
function parse(bytes) {
  const text = latin1(bytes);
  const sx = text.lastIndexOf("startxref");
  const xrefAt = Number(/^startxref\n(\d+)\n%%EOF\n$/.exec(text.slice(sx))?.[1]);
  const lines = text.slice(xrefAt).split("\n");
  const head = /^xref$/.exec(lines[0]) && /^0 (\d+)$/.exec(lines[1]);
  const count = Number(present(head, "the xref header")[1]);
  const entries = lines
    .slice(2, 2 + count)
    .map(l => ({ off: Number(l.slice(0, 10)), gen: l.slice(11, 16), kind: l[17], len: l.length + 1 }));
  return { text, xrefAt, count, entries, trailer: /trailer\n<<([^>]*)>>/.exec(text.slice(xrefAt))?.[1] ?? "" };
}

describe("the file's frame", () => {
  const bytes = buildPdf([PAGE], { title: "Battery Fitness Report Card" });
  it("starts with the PDF 1.4 header and a binary-marker comment, and ends with %%EOF", () => {
    expect(latin1(bytes.subarray(0, 9))).toBe("%PDF-1.4\n");
    expect([...bytes.subarray(9, 14)].slice(1, 5).every(b => b > 127)).toBe(true);
    expect(latin1(bytes.subarray(bytes.length - 6))).toBe("%%EOF\n");
  });
  it("is A4: 595.28 x 841.89 pt", () => {
    expect([A4_WIDTH_PT, A4_HEIGHT_PT]).toEqual([595.28, 841.89]);
    expect(latin1(bytes)).toContain("/MediaBox [0 0 595.28 841.89]");
  });
  it("the cross-reference table points at every object, entries are 20 bytes, and startxref points at the table", () => {
    const p = parse(bytes);
    expect(p.xrefAt).toBeGreaterThan(0);
    expect(p.text.slice(p.xrefAt, p.xrefAt + 4)).toBe("xref");
    expect(p.entries[0]).toMatchObject({ off: 0, gen: "65535", kind: "f" });
    p.entries.slice(1).forEach((e, i) => {
      expect(e.kind).toBe("n");
      expect(e.gen).toBe("00000");
      expect(e.len).toBe(20);
      expect(p.text.slice(e.off, e.off + `${i + 1} 0 obj\n`.length)).toBe(`${i + 1} 0 obj\n`);
    });
    expect(p.trailer).toContain(`/Size ${p.count}`);
    expect(p.trailer).toContain("/Root 1 0 R");
  });
  it("every object ends with endobj and the first object is the catalogue", () => {
    const t = latin1(bytes);
    expect((t.match(/ 0 obj\n/g) ?? []).length).toBe((t.match(/endobj\n/g) ?? []).length);
    expect(t).toMatch(/1 0 obj\n<< \/Type \/Catalog \/Pages 2 0 R >>/);
  });
});

describe("pages", () => {
  it("one page object per page, each with the A4 box, one image and its own content stream; /Count agrees", () => {
    const pages = [
      { jpeg: fakeJpeg(1240, 1754) },
      { jpeg: fakeJpeg(1240, 1754, 3, 300) },
      { jpeg: fakeJpeg(1240, 1754, 3, 50) },
    ];
    const t = latin1(buildPdf(pages, { title: "x" }));
    expect((t.match(/\/Type \/Page(?![s\w])/g) ?? []).length).toBe(3);
    expect(t).toMatch(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count 3/);
    expect((t.match(/\/Subtype \/Image/g) ?? []).length).toBe(3);
    expect((t.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g) ?? []).length).toBe(3);
    expect(t).toContain("q 595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n");
  });
  it("the Kids list names the page objects in order and each page's parent is the Pages object", () => {
    const t = latin1(buildPdf([PAGE, PAGE], { title: "x" }));
    const kids = present(/\/Kids \[([^\]]*)\]/.exec(t))[1]
      .trim()
      .split(" R")
      .filter(Boolean)
      .map(s => Number(s.trim().split(" ")[0]));
    expect(kids.length).toBe(2);
    for (const k of kids) expect(t).toMatch(new RegExp(`\\n${k} 0 obj\\n<< /Type /Page /Parent 2 0 R `));
  });
  it("the number of pages in the file is the number given (property, 1 to 12 pages)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 12 }), fc.integer({ min: 0, max: 400 }), (n, filler) => {
        const pages = Array.from({ length: n }, (_, i) => ({ jpeg: fakeJpeg(1240, 1754, 3, filler + i) }));
        const bytes = buildPdf(pages, { title: "t" }),
          p = parse(bytes),
          t = p.text;
        const pageObjs = (t.match(/\/Type \/Page(?![s\w])/g) ?? []).length;
        return (
          pageObjs === n &&
          t.includes(`/Count ${n}`) &&
          p.count === 3 + 3 * n + 1 &&
          p.entries.slice(1).every((e, i) => t.startsWith(`${i + 1} 0 obj\n`, e.off))
        );
      }),
      { numRuns: 60 },
    );
  });
  it("is deterministic: the same pages and title give the same bytes (no clock, no random id)", () => {
    expect(buildPdf([PAGE], { title: "x" })).toEqual(buildPdf([PAGE], { title: "x" }));
  });
});

describe("the JPEG streams", () => {
  it("each image stream holds the JPEG bytes unchanged and /Length is exactly their number", () => {
    const j1 = fakeJpeg(1240, 1754, 3, 123),
      j2 = fakeJpeg(1240, 1754, 3, 4567);
    const bytes = buildPdf([{ jpeg: j1 }, { jpeg: j2 }], { title: "x" }),
      t = latin1(bytes);
    const found = [];
    for (const m of t.matchAll(/\/Subtype \/Image[^>]*\/Length (\d+) >>\nstream\n/g)) {
      const start = (m.index ?? 0) + m[0].length,
        len = Number(m[1]);
      expect(t.slice(start + len, start + len + 11)).toBe("\nendstream\n");
      found.push(bytes.subarray(start, start + len));
    }
    expect(found.length).toBe(2);
    expect(found[0]).toEqual(j1);
    expect(found[1]).toEqual(j2);
  });
  it("the image dictionary has the pixel size read from the JPEG, 8 bits, DCTDecode, and the colour space of its components", () => {
    const t = latin1(buildPdf([{ jpeg: fakeJpeg(1240, 1754, 3) }, { jpeg: fakeJpeg(600, 800, 1) }], { title: "x" }));
    expect(t).toMatch(/\/Width 1240 \/Height 1754 \/ColorSpace \/DeviceRGB \/BitsPerComponent 8 \/Filter \/DCTDecode/);
    expect(t).toMatch(/\/Width 600 \/Height 800 \/ColorSpace \/DeviceGray \/BitsPerComponent 8 \/Filter \/DCTDecode/);
  });
  it("the content stream's /Length is exact too", () => {
    const t = latin1(buildPdf([PAGE], { title: "x" }));
    const m = present(/<< \/Length (\d+) >>\nstream\n/.exec(t));
    const start = (m.index ?? 0) + m[0].length,
      body = "q 595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n";
    expect(Number(m[1])).toBe(body.length);
    expect(t.slice(start, start + body.length)).toBe(body);
  });
});

describe("the Info dictionary: the title and nothing else", () => {
  /** @param {string} t */
  const info = t => present(/\n3 0 obj\n<<([^]*?)>>\nendobj/.exec(t))[1];
  it("has only /Title, and the trailer points at it", () => {
    const t = latin1(buildPdf([PAGE], { title: "Battery Fitness Report Card" }));
    expect(info(t).trim()).toBe("/Title (Battery Fitness Report Card)");
    expect(t).toMatch(/\/Info 3 0 R/);
    for (const key of ["/Author", "/Creator", "/Producer", "/CreationDate", "/ModDate", "/Subject", "/Keywords"])
      expect(t).not.toContain(key);
  });
  it("carries no name and no id even if the caller passes them: only the title is read", () => {
    const meta = /** @type {any} */ ({
      title: "Report",
      name: "Asha Verma",
      athleteName: "Asha Verma",
      id: "P000123",
      author: "Asha Verma",
    });
    const t = latin1(buildPdf([PAGE], meta));
    expect(t).not.toContain("Asha");
    expect(t).not.toContain("P000123");
    expect(t).not.toContain("Verma");
  });
  it("writes a Hindi title as UTF-16BE with a byte-order mark, so a reader shows it correctly", () => {
    const title = "बैटरी फिटनेस रिपोर्ट कार्ड";
    const t = latin1(buildPdf([PAGE], { title }));
    const hex = present(/\/Title <([0-9A-F]+)>/.exec(info(t)))[1];
    expect(hex.startsWith("FEFF")).toBe(true);
    const units = hex.slice(4).match(/.{4}/g) ?? [];
    expect(String.fromCharCode(...units.map(u => parseInt(u, 16)))).toBe(title);
  });
  it("escapes brackets and backslashes in an ASCII title", () => {
    expect(info(latin1(buildPdf([PAGE], { title: "a (b) \\ c" }))).trim()).toBe("/Title (a \\(b\\) \\\\ c)");
  });
});

describe("it refuses what it cannot write (fail closed, with a reason code)", () => {
  /** @param {() => unknown} fn @param {string} code */
  const fails = (fn, code) => {
    try {
      fn();
    } catch (e) {
      expect(e).toBeInstanceOf(PdfError);
      expect(/** @type {PdfError} */ (e).code).toBe(code);
      return;
    }
    throw new Error("did not throw");
  };
  it("no pages", () => {
    fails(() => buildPdf([], { title: "x" }), "PDF_NO_PAGES");
    fails(() => buildPdf(/** @type {any} */ (null), { title: "x" }), "PDF_NO_PAGES");
  });
  it("a page without JPEG bytes, or bytes that are not a JPEG", () => {
    fails(() => buildPdf([/** @type {any} */ ({})], { title: "x" }), "PDF_JPEG_INVALID");
    fails(() => buildPdf([{ jpeg: new Uint8Array([1, 2, 3, 4]) }], { title: "x" }), "PDF_JPEG_INVALID");
    fails(() => buildPdf([{ jpeg: new Uint8Array(0) }], { title: "x" }), "PDF_JPEG_INVALID");
  });
  it("a JPEG cut short (no end marker) or without a frame header", () => {
    const j = fakeJpeg(1240, 1754);
    fails(() => buildPdf([{ jpeg: j.subarray(0, j.length - 2) }], { title: "x" }), "PDF_JPEG_INVALID");
    fails(() => buildPdf([{ jpeg: Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]) }], { title: "x" }), "PDF_JPEG_INVALID");
  });
  it("a JPEG with a zero size, or four components (CMYK), or not 8 bits", () => {
    fails(() => buildPdf([{ jpeg: fakeJpeg(0, 10) }], { title: "x" }), "PDF_JPEG_INVALID");
    fails(() => buildPdf([{ jpeg: fakeJpeg(10, 10, 4) }], { title: "x" }), "PDF_JPEG_INVALID");
    const j = fakeJpeg(10, 10);
    j[12] = 12;
    fails(() => buildPdf([{ jpeg: j }], { title: "x" }), "PDF_JPEG_INVALID");
  });
  it("a missing title", () => {
    fails(() => buildPdf([PAGE], /** @type {any} */ ({})), "PDF_TITLE_INVALID");
    fails(() => buildPdf([PAGE], { title: "" }), "PDF_TITLE_INVALID");
  });
});

describe("jpegInfo", () => {
  it("reads the size and components, skipping other segments and fill bytes before a marker", () => {
    const j = fakeJpeg(321, 654, 3);
    expect(jpegInfo(j)).toEqual({ width: 321, height: 654, components: 3, precision: 8 });
    const withFill = Uint8Array.from([0xff, 0xd8, 0xff, 0xff, 0xe1, 0, 4, 9, 9, ...j.subarray(2)]);
    expect(jpegInfo(withFill)).toEqual({ width: 321, height: 654, components: 3, precision: 8 });
  });
  it("is not fooled by the DHT marker (0xC4) that sits between the frame-type markers", () => {
    const dht = [0xff, 0xc4, 0, 4, 1, 2];
    const j = fakeJpeg(321, 654, 3);
    expect(jpegInfo(Uint8Array.from([0xff, 0xd8, ...dht, ...j.subarray(2)]))).toEqual({
      width: 321,
      height: 654,
      components: 3,
      precision: 8,
    });
  });
  it("is null for bytes that are not a usable JPEG", () => {
    expect(jpegInfo(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});
