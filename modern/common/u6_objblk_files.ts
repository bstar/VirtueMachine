/**
 * The object block files the original reads (C_1184_30A6): one per 128-tile
 * area of the surface, `objblk` + column letter + row letter (aa..hh), and
 * one per dungeon level, `objblkai`..`objblkei` for levels 1 to 5.
 *
 * Area ids number the surface 0..63 by row (y * 8 + x); the dungeon levels
 * take 64..68. Object keys carry them in hex (`a12i000`, `a40i000`).
 */

export type U6ObjblkFileRuntime = { name: string; areaId: number };

export const U6_SURFACE_AREA_COUNT = 64;
export const U6_DUNGEON_LEVEL_COUNT = 5;
/** The area id of dungeon level 1. */
export const U6_DUNGEON_AREA_BASE = U6_SURFACE_AREA_COUNT;

const letter = (i: number) => String.fromCharCode(97 + i);

export function u6SurfaceObjblkFilesRuntime(): U6ObjblkFileRuntime[] {
  const files: U6ObjblkFileRuntime[] = [];
  for (let ay = 0; ay < 8; ay += 1) {
    for (let ax = 0; ax < 8; ax += 1) files.push({ name: `objblk${letter(ax)}${letter(ay)}`, areaId: (ay << 3) | ax });
  }
  return files;
}

export function u6DungeonObjblkFilesRuntime(): U6ObjblkFileRuntime[] {
  return Array.from({ length: U6_DUNGEON_LEVEL_COUNT }, (_, i) => ({ name: `objblk${letter(i)}i`, areaId: U6_DUNGEON_AREA_BASE + i }));
}

export function u6ObjblkFilesRuntime(): U6ObjblkFileRuntime[] {
  return [...u6SurfaceObjblkFilesRuntime(), ...u6DungeonObjblkFilesRuntime()];
}
