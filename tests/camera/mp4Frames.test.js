// The index of a recording as the phone's recorder writes it (src/camera/mp4Frames.js): a made file with the same
// boxes and flags as the real ones of 28 Dec 2026, no picture in it.
import { describe, it, expect } from "vitest";
import { parseMp4, openFrames } from "@src/camera/mp4Frames.js";

const u32 = (/** @type {number[]} */ ...v) =>
  v.flatMap(x => [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]);
const zeros = (/** @type {number} */ n) => Array(n).fill(0);
const box = (/** @type {string} */ t, /** @type {number[]} */ ...b) => [
  ...u32(8 + b.length),
  ...[...t].map(c => c.charCodeAt(0)),
  ...b,
];
/** @param {{turned?: boolean, kind?: string}} [o] */
function file({ turned = false, kind = "avc1" } = {}) {
  const one = 0x10000,
    matrix = turned ? [0, one, 0, -one, 0, 0, 0, 0, 0x40000000] : [one, 0, 0, 0, one, 0, 0, 0, 0x40000000];
  const tkhd = box(
    "tkhd",
    1,
    0,
    0,
    3,
    ...zeros(16),
    ...u32(1),
    ...zeros(28),
    ...u32(...matrix),
    ...u32(720 << 16, 1280 << 16),
  );
  const mdhd = box("mdhd", 1, 0, 0, 0, ...zeros(16), ...u32(30000), ...zeros(12));
  const entry = box(kind, ...zeros(24), 2, 208, 5, 0, ...zeros(50), ...box("avcC", 1, 0x42, 0xe0, 0x1f, 0xff));
  const moov = box(
    "moov",
    ...box(
      "trak",
      ...tkhd,
      ...box("mdia", ...mdhd, ...box("minf", ...box("stbl", ...box("stsd", ...u32(0, 1), ...entry)))),
    ),
    ...box("mvex", ...box("trex", ...u32(0, 1, 1, 0, 0, 0))),
  );
  const piece = (/** @type {number} */ start) => {
    const make = (/** @type {number} */ off) =>
      box(
        "moof",
        ...box("mfhd", ...u32(0, 1)),
        ...box(
          "traf",
          ...box("tfhd", ...u32(0x020020, 1, 0x01010000)),
          ...box("tfdt", ...u32(0x01000000, 0, start)),
          ...box("trun", ...u32(0x01000305, 3, off, 0x02000000, 1000, 5, 1100, 6, 1000, 7)),
        ),
      );
    return [...make(make(0).length + 8), ...box("mdat", ...Array.from({ length: 18 }, (_, i) => i))];
  };
  return new Uint8Array([...box("ftyp", ...zeros(8)), ...moov, ...piece(600), ...piece(3700)]).buffer;
}

describe("the index of a recording", () => {
  it("finds every frame: its time, its bytes and where the decoder may start", () => {
    const buf = file(),
      ix = parseMp4(buf);
    expect(ix).toMatchObject({ codec: "avc1.42e01f", W: 720, H: 1280 });
    const s = /** @type {NonNullable<typeof ix>} */ (ix).samples;
    expect(s.map(x => Math.round(x.t * 10) / 10)).toEqual([0, 33.3, 70, 103.3, 136.7, 173.3]);
    expect(s.map(x => x.key)).toEqual([true, false, false, true, false, false]);
    expect(s.map(x => x.size)).toEqual([5, 6, 7, 5, 6, 7]);
    expect(s.slice(0, 3).map(x => new Uint8Array(buf)[x.off])).toEqual([0, 5, 11]);
  });
  it("a file cut off in the middle keeps the frames before the cut", () => {
    const b = file();
    expect(parseMp4(b.slice(0, b.byteLength - 30))?.samples.length).toBe(3);
  });
  it("another kind of file, or a turned picture, is left to the player", async () => {
    expect(parseMp4(new Uint8Array(40).buffer)).toBeNull();
    expect(parseMp4(file({ kind: "vp09" }))).toBeNull();
    expect(parseMp4(file({ turned: true }))).toBeNull();
    expect(await openFrames(new Blob([]))).toBeNull();
  });
});
