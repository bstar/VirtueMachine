/** The LZW of U6's compressed files (lzobjblk, lzdngblk, lzmap): a 32-bit length, then 9- to 12-bit codes. */
export function decompressU6Lzw(bytes: Buffer): Buffer {
  if (!bytes || bytes.length < 4) {
    return bytes;
  }
  const target = bytes.readUInt32LE(0);
  if (target <= 0) {
    return bytes;
  }
  const src = bytes.subarray(4);
  const out = Buffer.alloc(target);
  let outPos = 0;
  let bitPos = 0;
  let codeSize = 9;
  let nextCode = 258;
  const CLEAR = 256;
  const END = 257;
  const table: Array<Buffer | undefined> = new Array(4096);
  for (let i = 0; i < 256; i += 1) {
    table[i] = Buffer.from([i]);
  }
  let prev: Buffer | null = null;

  function readCode(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i += 1) {
      const bi = (bitPos + i) >> 3;
      const bt = (bitPos + i) & 7;
      if (bi >= src.length) {
        return -1;
      }
      v |= ((src[bi] >> bt) & 1) << i;
    }
    bitPos += n;
    return v;
  }

  while (outPos < out.length) {
    const code = readCode(codeSize);
    if (code < 0) {
      break;
    }
    if (code === CLEAR) {
      for (let i = 258; i < table.length; i += 1) {
        table[i] = undefined;
      }
      codeSize = 9;
      nextCode = 258;
      prev = null;
      continue;
    }
    if (code === END) {
      break;
    }

    let entry;
    if (table[code]) {
      entry = table[code];
    } else if (code === nextCode && prev) {
      entry = Buffer.concat([prev, prev.subarray(0, 1)]);
    } else {
      break;
    }

    entry.copy(out, outPos);
    outPos += entry.length;

    if (prev && nextCode < 4096) {
      table[nextCode] = Buffer.concat([prev, entry.subarray(0, 1)]);
      nextCode += 1;
      if ((nextCode === 512 || nextCode === 1024 || nextCode === 2048) && codeSize < 12) {
        codeSize += 1;
      }
    }
    prev = entry;
  }
  return out.subarray(0, outPos);
}
