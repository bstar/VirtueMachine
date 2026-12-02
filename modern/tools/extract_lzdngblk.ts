#!/usr/bin/env bun
/**
 * Expands a new game's dungeon objects: `lzdngblk` holds the five dungeon
 * levels' object blocks one after another (a count, then 8 bytes an object),
 * then the new game's OBJLIST. Writes `objblkai`..`objblkei`, as the original
 * names them for a saved game, and `objlist.new`.
 */
"use strict";

const fs: typeof import("fs") = require("fs");
const path: typeof import("path") = require("path");
const { decompressU6Lzw }: typeof import("./u6_lzw.ts") = require("./u6_lzw.ts");
const { u6DungeonObjblkFilesRuntime }: typeof import("../common/u6_objblk_files.ts") = require("../common/u6_objblk_files.ts");

const MAX_OBJBLK_RECORDS = 0x0c00;

function main(): void {
  const args = process.argv.slice(2);
  if (args.length !== 2) {
    console.error("Usage: extract_lzdngblk.ts <lzdngblk_path> <out_dir>");
    process.exit(2);
  }
  const dec = decompressU6Lzw(fs.readFileSync(path.resolve(args[0])));
  const outDir = path.resolve(args[1]);
  fs.mkdirSync(outDir, { recursive: true });
  let off = 0;
  for (const { name } of u6DungeonObjblkFilesRuntime()) {
    if (off + 2 > dec.length) throw new Error(`truncated lzdngblk before ${name} at offset ${off}`);
    const count = dec.readUInt16LE(off);
    if (count > MAX_OBJBLK_RECORDS) throw new Error(`invalid object count ${count} for ${name} at offset ${off}`);
    const len = 2 + count * 8;
    if (off + len > dec.length) throw new Error(`${name} overruns the decoded stream`);
    fs.writeFileSync(path.join(outDir, name), dec.subarray(off, off + len));
    off += len;
  }
  fs.writeFileSync(path.join(outDir, "objlist.new"), dec.subarray(off));
}

main();
