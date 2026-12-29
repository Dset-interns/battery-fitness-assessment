// A zip archive made in the test itself, so that a test which needs one does not depend on a `zip` program being
// installed
// (there is none on Windows). Entries are stored as they are, or deflated when asked: the two forms an APK holds.
import zlib from "node:zlib";

/**
 * @param {Record<string, string|Buffer>} entries  name (with "/") to content
 * @param {{deflate?: boolean, method?: number}} [opt]  deflate: compress the entries; method: write this method
 * number instead (for a test of an unreadable entry)
 * @returns {Buffer} the bytes of the archive
 */
export function makeZip(entries, { deflate = false, method } = {}) {
  /** @type {Buffer[]} */
  const locals = [],
    central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const nameBytes = Buffer.from(name, "utf8"),
      plain = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8"),
      crc = zlib.crc32(plain);
    const data = deflate ? zlib.deflateRawSync(plain) : plain,
      how = method ?? (deflate ? 8 : 0);
    // Local file header: signature, version needed 2.0, no flags, method (0 stored, 8 deflated), time 0, date 1 Jan
    // 1980, crc, sizes, name length, no extra field.
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(how, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(plain.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBytes, data);
    // Central directory entry: the same facts plus where the local header starts.
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0, 8);
    entry.writeUInt16LE(how, 10);
    entry.writeUInt16LE(0, 12);
    entry.writeUInt16LE(0x21, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(plain.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42); // bytes 30 to 41 (extra, comment, disk, attributes) stay zero
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const centralBytes = Buffer.concat(central),
    count = Object.keys(entries).length;
  // End of central directory: one disk, the entry count twice, the size and the start of the central directory, no
  // comment.
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBytes, end]);
}
