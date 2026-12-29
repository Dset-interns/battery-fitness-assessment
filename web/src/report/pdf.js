// A PDF file made of full-page JPEG images, written by hand: no library, no native code, no clock. Used to save
// the report card as a real PDF file on the device (ruling C44 and the owner order of 9 Dec 2026). Pure: bytes in,
// bytes out. The page rasterises the report (src/report/pageSvg.js and the canvas) and hands the JPEGs here.
//
// File layout (PDF 1.4, ISO 32000-1 sections 7.5 and 8.9.5): header, then per page a Page object, a content stream
// that paints the image over the whole page, and an Image XObject whose stream is the JPEG itself (/DCTDecode); a
// catalogue, a page tree and an Info dictionary; a cross-reference table and the trailer. The pages are A4. The
// Info dictionary has the title only: no name, no id, no date, no producer.

/** A4 in points (1/72 in): 210 x 297 mm, ISO 216. */
export const A4_WIDTH_PT = 595.28;

export const A4_HEIGHT_PT = 841.89;

/** The reason a PDF could not be written. `code` is one of PDF_NO_PAGES, PDF_JPEG_INVALID, PDF_TITLE_INVALID. */
export class PdfError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.name = "PdfError";
    this.code = code;
  }
}

/**
 * Size and number of colour components of a JPEG, read from its frame header (the SOF marker). Null if the
 * bytes do not hold a JPEG with one: no start marker, a segment that runs past the end, or no frame header
 * before the image data.
 * @param {Uint8Array} b
 * @returns {{width: number, height: number, components: number, precision: number} | null}
 */
export function jpegInfo(b) {
  if (!(b instanceof Uint8Array) || b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) return null;
    while (b[i + 1] === 0xff) i++; // fill bytes may come before a marker
    const m = b[i + 1];
    if (m === 0xd9 || m === 0xda) return null; // end of image, or the image data begins: no frame header was seen
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      i += 2;
      continue;
    } // markers with no length
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return null;
    const sof = m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc; // C4 is DHT, C8 is JPG, CC is DAC
    if (sof) {
      if (len < 8) return null;
      return {
        precision: b[i + 4],
        height: (b[i + 5] << 8) | b[i + 6],
        width: (b[i + 7] << 8) | b[i + 8],
        components: b[i + 9],
      };
    }
    i += 2 + len;
  }
  return null;
}

/** @param {string} s ASCII text @returns {Uint8Array} */
const ascii = s => {
  const o = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) & 0xff;
  return o;
};

/**
 * A PDF text string: a literal string for plain ASCII, otherwise UTF-16BE with a byte-order mark as hex (ISO
 * 32000-1 7.9.2.2), so Hindi reads right.
 * @param {string} s
 */
function textString(s) {
  if (/^[\x20-\x7e]*$/.test(s)) return "(" + s.replace(/[\\()]/g, c => "\\" + c) + ")";
  let hex = "FEFF";
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0");
  return "<" + hex + ">";
}

/** @param {number} n a page size or a count: no exponent form */
const num = n => String(+n.toFixed(2));

/**
 * Builds the PDF.
 * @param {Array<{jpeg: Uint8Array}>} pages one JPEG per page (8-bit, grey or colour); it is laid over the whole
 *   A4 page
 * @param {{title: string}} meta only the title is written (no name, no id, no date)
 * @returns {Uint8Array}
 * @throws {PdfError} PDF_NO_PAGES, PDF_JPEG_INVALID (the bytes are not a whole 8-bit grey or RGB JPEG),
 *   PDF_TITLE_INVALID
 */
export function buildPdf(pages, meta) {
  if (!Array.isArray(pages) || pages.length === 0) throw new PdfError("PDF_NO_PAGES", "a PDF needs at least one page");
  const title = meta && typeof meta.title === "string" ? meta.title : "";
  if (!title) throw new PdfError("PDF_TITLE_INVALID", "a PDF needs a title");
  const infos = pages.map((p, i) => {
    const j = p && p.jpeg;
    const info = jpegInfo(/** @type {Uint8Array} */ (j));
    const whole = j instanceof Uint8Array && j.length >= 4 && j[j.length - 2] === 0xff && j[j.length - 1] === 0xd9;
    if (
      !info ||
      !whole ||
      info.width < 1 ||
      info.height < 1 ||
      info.precision !== 8 ||
      (info.components !== 1 && info.components !== 3)
    ) {
      throw new PdfError("PDF_JPEG_INVALID", `page ${i + 1} is not a whole 8-bit grey or RGB JPEG`);
    }
    return info;
  });

  /** @type {Uint8Array[]} */ const chunks = [];
  /** @type {number[]} */ const offsets = [];
  let at = 0;
  /** @param {Uint8Array | string} x */
  const put = x => {
    const u = typeof x === "string" ? ascii(x) : x;
    chunks.push(u);
    at += u.length;
  };
  /**
   * @param {number} id
   * @param {string} head
   * @param {Uint8Array} [stream] the dictionary text without the closing, and the stream bytes if any
   */
  const obj = (id, head, stream) => {
    offsets[id] = at;
    if (!stream) {
      put(`${id} 0 obj\n${head}\nendobj\n`);
      return;
    }
    put(`${id} 0 obj\n${head} /Length ${stream.length} >>\nstream\n`);
    put(stream);
    put("\nendstream\nendobj\n");
  };

  const n = pages.length;
  const pageId = (/** @type {number} */ i) => 4 + 3 * i;
  put("%PDF-1.4\n");
  // the comment of four high bytes tells transfer tools the file is binary
  put(Uint8Array.from([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] /Count ${n} >>`);
  obj(3, `<< /Title ${textString(title)} >>`);
  const paint = ascii(`q ${num(A4_WIDTH_PT)} 0 0 ${num(A4_HEIGHT_PT)} 0 0 cm\n/Im0 Do\nQ\n`);
  pages.forEach((p, i) => {
    const info = /** @type {NonNullable<ReturnType<typeof jpegInfo>>} */ (infos[i]);
    obj(
      pageId(i),
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(A4_WIDTH_PT)} ${num(A4_HEIGHT_PT)}] /Resources << /XObject << /Im0 ${pageId(i) + 2} 0 R >> /ProcSet [/PDF /ImageB /ImageC] >> /Contents ${pageId(i) + 1} 0 R >>`,
    );
    obj(pageId(i) + 1, "<<", paint);
    obj(
      pageId(i) + 2,
      `<< /Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} /ColorSpace /${info.components === 1 ? "DeviceGray" : "DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode`,
      p.jpeg,
    );
  });
  const size = 4 + 3 * n;
  const xref = at;
  let table = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let id = 1; id < size; id++) table += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  put(table + `trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(at);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}
