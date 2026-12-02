import fs from "node:fs";
import path from "node:path";
import { u6ObjblkFilesRuntime } from "../common/u6_objblk_files.ts";
import { buildObjectAnchorIndex } from "./world_object_collision.ts";
import {
  buildWorldObjectStateRuntime,
  parseBaseTileMapRuntime,
  parseObjBlkRecordsRuntime
} from "./world_object_state_runtime.ts";
import type { WorldObject, WorldObjectState } from "./world_object_types.ts";
import {
  loadTileFlag2Map,
  loadTerrainTypeMap,
  loadTileFlagMap,
  loadTypeWeightMap
} from "./world_map_runtime.ts";

export type WorldObjectBaselineRuntime = {
  baseline_count: number;
  files_loaded: number;
  loaded_at: string;
  objects: WorldObject[];
  source_dir: string;
};

export function loadBaseTileMapForWorldObjectsRuntime(runtimeDir: string): Uint16Array {
  const basetilePath = path.join(runtimeDir, "basetile");
  try {
    const buf = fs.readFileSync(basetilePath);
    return parseBaseTileMapRuntime(buf);
  } catch (_err) {
    return parseBaseTileMapRuntime(null);
  }
}

export function assertObjectBaselineDirRuntime(dir: string): string {
  const names: string[] = fs.readdirSync(dir);
  const objblkCount = names.filter((name: string) => /^objblk[a-h][a-h]$/i.test(name)).length;
  if (objblkCount < 64) {
    throw new Error(`incomplete object baseline in ${dir}: expected >=64 objblk files, found ${objblkCount}`);
  }
  if (!names.some((name: string) => /^objlist$/i.test(name))) {
    throw new Error(`missing objlist in object baseline dir: ${dir}`);
  }
  return dir;
}

export function loadWorldObjectBaselineRuntime(args: {
  nowIso: () => string;
  objectBaselineDir: string;
  runtimeDir: string;
}): WorldObjectBaselineRuntime {
  const sourceDir = assertObjectBaselineDirRuntime(args.objectBaselineDir);
  const loadedAt = args.nowIso();
  const baseTileMap = loadBaseTileMapForWorldObjectsRuntime(args.runtimeDir);
  const objects: WorldObject[] = [];
  let filesLoaded = 0;
  // The surface's 64 areas, then the five dungeon levels; a missing file loads nothing.
  for (const { name, areaId } of u6ObjblkFilesRuntime()) {
    let bytes: Buffer | null = null;
    try {
      bytes = fs.readFileSync(path.join(sourceDir, name));
    } catch (_err) {
      continue;
    }
    for (const row of parseObjBlkRecordsRuntime(bytes, areaId, baseTileMap, true)) objects.push(row);
    filesLoaded += 1;
  }
  return {
    source_dir: sourceDir,
    loaded_at: loadedAt,
    files_loaded: filesLoaded >>> 0,
    baseline_count: objects.length >>> 0,
    objects
  };
}

export function buildWorldObjectStateFromBaselineRuntime(args: {
  nowIso: () => string;
  nowMs: () => number;
  objectBaselineDir: string;
  rawDeltas: unknown;
  runtimeDir: string;
}): WorldObjectState {
  const baseline = loadWorldObjectBaselineRuntime({
    nowIso: args.nowIso,
    objectBaselineDir: args.objectBaselineDir,
    runtimeDir: args.runtimeDir
  });
  return buildWorldObjectStateRuntime({
    baseline,
    buildObjectAnchorIndex,
    nowMs: args.nowMs(),
    rawDeltas: args.rawDeltas,
    tileFlags: loadTileFlagMap(args.runtimeDir),
    tileFlags2: loadTileFlag2Map(args.runtimeDir),
    terrainType: loadTerrainTypeMap(args.runtimeDir),
    typeWeights: loadTypeWeightMap(args.runtimeDir)
  });
}
