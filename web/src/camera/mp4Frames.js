// Every frame of a recording, one by one: the phone's recorder writes an MP4 in pieces (moov, then moof + mdat
// again and again); its index is read here and the pictures are decoded with the phone's own video decoder
// (WebCodecs). Playing the clip in a hidden player skipped 44 to 85 frames of a jump (five recordings, 28 Dec
// 2026); this skips none. parseMp4 is pure (bytes in, index out); openFrames needs the browser. Any file of
// another kind gives null, and the caller plays the clip instead (clipReader.js).

/** @typedef {{t: number, off: number, size: number, key: boolean}} Mp4Sample  t: ms from the first frame */
/** @typedef {{codec: string, description: Uint8Array, W: number, H: number, samples: Mp4Sample[]}} Mp4Index */

/**
 * So many frames may be inside the decoder, and so many finished pictures may wait (a phone's decoder has only
 * a few to give out). Own design.
 */
export const IN_DECODER = 16;
export const WAITING = 3;

/** Nothing came out of the decoder for this long (ms): give up, the clip is played instead. Own design. */
export const STALL_MS = 5000;

/** @param {ArrayBuffer} buffer @returns {Mp4Index|null} */
export function parseMp4(buffer) {
  const d = new DataView(buffer);
  const u8 = new Uint8Array(buffer);
  const boxes = (/** @type {number} */ a, /** @type {number} */ end) => {
    const out = /** @type {Array<{type: string, at: number, body: number, end: number}>} */ ([]);
    while (a + 8 <= end) {
      let size = d.getUint32(a);
      let head = 8;
      const type = String.fromCharCode(u8[a + 4], u8[a + 5], u8[a + 6], u8[a + 7]);
      if (size === 1) {
        if (a + 16 > end) break;
        size = Number(d.getBigUint64(a + 8));
        head = 16;
      } else if (size === 0) size = end - a;
      if (size < head || a + size > end) break; // cut off: what came before still counts
      out.push({ type, at: a, body: a + head, end: a + size });
      a += size;
    }
    return out;
  };
  const inside = (/** @type {{body: number, end: number}|undefined} */ b, /** @type {string} */ type, skip = 0) =>
    b ? boxes(b.body + skip, b.end).find(x => x.type === type) : undefined;
  const top = boxes(0, buffer.byteLength);
  const moov = top.find(b => b.type === "moov");
  if (!moov) return null;
  for (const trak of boxes(moov.body, moov.end).filter(b => b.type === "trak")) {
    const tkhd = inside(trak, "tkhd");
    const mdia = inside(trak, "mdia");
    const mdhd = inside(mdia, "mdhd");
    const stsd = inside(inside(inside(mdia, "minf"), "stbl"), "stsd");
    const entry = stsd ? boxes(stsd.body + 8, stsd.end)[0] : undefined;
    if (!tkhd || !mdhd || !entry || !/^avc[13]$/.test(entry.type)) continue;
    const m = tkhd.body + (u8[tkhd.body] ? 52 : 40);
    const one = 0x10000;
    if (d.getInt32(m) !== one || d.getInt32(m + 4) !== 0 || d.getInt32(m + 12) !== 0 || d.getInt32(m + 16) !== one)
      return null; // a turned picture: the player turns it, this reader does not
    const id = d.getUint32(tkhd.body + (u8[tkhd.body] ? 20 : 12));
    const scale = d.getUint32(mdhd.body + (u8[mdhd.body] ? 20 : 12));
    const avcC = inside(entry, "avcC", 78);
    if (!avcC || !scale) return null;
    const trex = boxes(moov.body, moov.end)
      .filter(b => b.type === "mvex")
      .flatMap(b => boxes(b.body, b.end))
      .find(b => b.type === "trex" && d.getUint32(b.body + 4) === id);
    const base = trex
      ? { dur: d.getUint32(trex.body + 12), size: d.getUint32(trex.body + 16), flags: d.getUint32(trex.body + 20) }
      : { dur: 0, size: 0, flags: 0 };
    const raw = /** @type {Array<{dts: number, cts: number, off: number, size: number, key: boolean}>} */ ([]);
    let clock = 0;
    for (const moof of top.filter(b => b.type === "moof")) {
      for (const traf of boxes(moof.body, moof.end).filter(b => b.type === "traf")) {
        const kids = boxes(traf.body, traf.end);
        const tfhd = kids.find(b => b.type === "tfhd");
        const tfdt = kids.find(b => b.type === "tfdt");
        if (!tfhd || d.getUint32(tfhd.body + 4) !== id) continue;
        const tf = d.getUint32(tfhd.body) & 0xffffff;
        const def = { ...base };
        let p = tfhd.body + 8;
        let from = moof.at;
        if (tf & 1) {
          from = Number(d.getBigUint64(p));
          p += 8;
        }
        if (tf & 2) p += 4;
        if (tf & 8) {
          def.dur = d.getUint32(p);
          p += 4;
        }
        if (tf & 16) {
          def.size = d.getUint32(p);
          p += 4;
        }
        if (tf & 32) def.flags = d.getUint32(p);
        if (tfdt) clock = u8[tfdt.body] ? Number(d.getBigUint64(tfdt.body + 4)) : d.getUint32(tfdt.body + 4);
        let next = from;
        for (const trun of kids.filter(b => b.type === "trun")) {
          const fl = d.getUint32(trun.body) & 0xffffff;
          const n = d.getUint32(trun.body + 4);
          let q = trun.body + 8;
          let off = next;
          let first = /** @type {number|null} */ (null);
          if (fl & 1) {
            off = from + d.getInt32(q);
            q += 4;
          }
          if (fl & 4) {
            first = d.getUint32(q);
            q += 4;
          }
          for (let i = 0; i < n; i++) {
            let dur = def.dur;
            let size = def.size;
            let flags = i === 0 && first !== null ? first : def.flags;
            let cto = 0;
            if (fl & 0x100) {
              dur = d.getUint32(q);
              q += 4;
            }
            if (fl & 0x200) {
              size = d.getUint32(q);
              q += 4;
            }
            if (fl & 0x400) {
              flags = d.getUint32(q);
              q += 4;
            }
            if (fl & 0x800) {
              cto = d.getInt32(q);
              q += 4;
            }
            if (off + size > buffer.byteLength) break;
            raw.push({ dts: clock, cts: clock + cto, off, size, key: !(flags & 0x10000) });
            clock += dur;
            off += size;
          }
          next = off;
        }
      }
    }
    if (!raw.length || !raw[0].key) return null;
    const t0 = Math.min(...raw.map(s => s.cts));
    const hex = (/** @type {number} */ v) => v.toString(16).padStart(2, "0");
    const description = u8.slice(avcC.body, avcC.end);
    return {
      codec: `avc1.${hex(description[1])}${hex(description[2])}${hex(description[3])}`,
      description,
      W: d.getUint16(entry.body + 24),
      H: d.getUint16(entry.body + 26),
      samples: raw.map(s => ({ t: ((s.cts - t0) * 1000) / scale, off: s.off, size: s.size, key: s.key })),
    };
  }
  return null;
}

/**
 * The frames of a recording, or null when this phone or this file cannot be read that way. each: every frame
 * between two times (ms) that `want` asks for, in order, drawn on one canvas that is used again; the work done
 * with it is waited for.
 * @param {Blob} blob
 * @returns {Promise<{W: number, H: number, times: number[], each: (fromMs: number, toMs: number, want: (t:
 *   number) => boolean, work: (c: HTMLCanvasElement, t: number) => void|Promise<void>) => Promise<number>}|null>}
 */
export async function openFrames(blob) {
  if (typeof VideoDecoder === "undefined") return null;
  const buffer = await blob.arrayBuffer();
  const ix = parseMp4(buffer);
  if (!ix) return null;
  const config = {
    codec: ix.codec,
    description: ix.description,
    codedWidth: ix.W,
    codedHeight: ix.H,
    optimizeForLatency: true,
  };
  if (!(await VideoDecoder.isConfigSupported(config)).supported) return null;
  const canvas = document.createElement("canvas");
  canvas.width = ix.W;
  canvas.height = ix.H;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  return {
    W: ix.W,
    H: ix.H,
    times: ix.samples.map(s => s.t),
    async each(fromMs, toMs, want, work) {
      const S = ix.samples;
      let i = 0;
      let last = -1;
      let seen = 0;
      S.forEach((s, k) => {
        if (s.key && s.t <= fromMs) i = k;
        if (s.t <= toMs) last = k;
      });
      const ready = /** @type {VideoFrame[]} */ ([]);
      let bad = /** @type {Error|null} */ (null);
      let wake = () => {};
      let flushed = false;
      let flushing = false;
      let inside = 0;
      const dec = new VideoDecoder({
        output: f => {
          inside--;
          ready.push(f);
          wake();
        },
        error: e => {
          bad = e;
          wake();
        },
      });
      try {
        dec.configure(config);
        for (;;) {
          while (i <= last && inside < IN_DECODER && ready.length < WAITING) {
            const s = S[i++];
            inside++;
            dec.decode(
              new EncodedVideoChunk({
                type: s.key ? "key" : "delta",
                timestamp: Math.round(s.t * 1000),
                data: new Uint8Array(buffer, s.off, s.size),
              }),
            );
          }
          if (i > last && !flushing) {
            flushing = true;
            dec.flush().then(
              () => {
                flushed = true;
                wake();
              },
              e => {
                bad = bad || e;
                wake();
              },
            );
          }
          if (bad) throw bad;
          const f = ready.shift();
          if (!f) {
            if (flushed) return seen;
            await new Promise((ok, no) => {
              const to = setTimeout(() => no(new Error("the decoder stopped")), STALL_MS);
              wake = () => {
                clearTimeout(to);
                ok(undefined);
              };
            });
            continue;
          }
          const t = f.timestamp / 1000;
          const use = t >= fromMs - 0.5 && t <= toMs + 0.5 && want(t);
          if (use) ctx.drawImage(f, 0, 0, ix.W, ix.H);
          f.close();
          if (use) {
            seen++;
            await work(canvas, t);
          }
        }
      } finally {
        ready.forEach(f => f.close());
        if (dec.state !== "closed") dec.close();
      }
    },
  };
}
