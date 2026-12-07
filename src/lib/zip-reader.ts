/**
 * A small ZIP reader using the browser's own DecompressionStream, so the
 * Polar export is unpacked on your device: nothing but the compact results
 * is uploaded. Handles stored and deflated entries (what Polar's export uses).
 */
export interface ZipEntry {
  name: string;
  size: number;
  read: () => Promise<string>;
}

export async function readZip(file: Blob): Promise<ZipEntry[]> {
  // End of central directory: in the last 64 KB + 22 bytes.
  const tailSize = Math.min(file.size, 65557);
  const tail = new DataView(await file.slice(file.size - tailSize).arrayBuffer());
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not-a-zip");
  let count = tail.getUint16(eocd + 10, true);
  let cdSize = tail.getUint32(eocd + 12, true);
  let cdOffset = tail.getUint32(eocd + 16, true);
  if (cdOffset === 0xffffffff || count === 0xffff) {
    // Zip64: the real numbers are in the zip64 end record.
    const locator = eocd - 20;
    if (locator < 0 || tail.getUint32(locator, true) !== 0x07064b50) throw new Error("zip64");
    const recOffset = Number(tail.getBigUint64(locator + 8, true));
    const rec = new DataView(await file.slice(recOffset, recOffset + 56).arrayBuffer());
    count = Number(rec.getBigUint64(32, true));
    cdSize = Number(rec.getBigUint64(40, true));
    cdOffset = Number(rec.getBigUint64(48, true));
  }
  const cd = new DataView(await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer());
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < count && p + 46 <= cd.byteLength; n++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const method = cd.getUint16(p + 10, true);
    let compSize = cd.getUint32(p + 20, true);
    let size = cd.getUint32(p + 24, true);
    const nameLen = cd.getUint16(p + 28, true);
    const extraLen = cd.getUint16(p + 30, true);
    const commentLen = cd.getUint16(p + 32, true);
    let localOffset = cd.getUint32(p + 42, true);
    const name = decoder.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    // Zip64 extra field (id 0x0001) carries sizes/offset when they overflow.
    let e = p + 46 + nameLen;
    const end = e + extraLen;
    while (e + 4 <= end) {
      const id = cd.getUint16(e, true);
      const len = cd.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === 0xffffffff) { size = Number(cd.getBigUint64(q, true)); q += 8; }
        if (compSize === 0xffffffff) { compSize = Number(cd.getBigUint64(q, true)); q += 8; }
        if (localOffset === 0xffffffff) { localOffset = Number(cd.getBigUint64(q, true)); }
      }
      e += 4 + len;
    }
    p = end + commentLen;
    if (name.endsWith("/")) continue;
    const off = localOffset;
    const cs = compSize;
    entries.push({
      name,
      size,
      read: async () => {
        const head = new DataView(await file.slice(off, off + 30).arrayBuffer());
        const start = off + 30 + head.getUint16(26, true) + head.getUint16(28, true);
        const data = file.slice(start, start + cs);
        if (method === 0) return data.text();
        if (method !== 8) throw new Error(`method-${method}`);
        const stream = data.stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return new Response(stream).text();
      },
    });
  }
  return entries;
}
