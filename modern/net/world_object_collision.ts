import { isBlockedAtRuntime } from "../common/world_collision_runtime.ts";
import {
  OBJ_COORD_USE_LOCXYZ,
  coordUseOfStatus,
  OBJECT_TYPE_CLOSEABLE_DOOR_VALUES,
  OBJECT_TYPE_DOOR_VALUES,
  OBJECT_TYPE_SOLID_ENV_VALUES,
  u6ObjectTypeSet
} from "../common/u6_object_constants.ts";
import {
  isU6ImplicitSolidObjectTileRuntime,
  u6ObjectFootprintTilesRuntime
} from "../common/u6_object_footprint.ts";
import type { NpcStepTarget, WorldObject, WorldObjectRuntimeState } from "./world_object_types.ts";
import type { U6MoverRuntime } from "../common/u6_vehicle.ts";
import type { U6StepObjectRuntime } from "../common/u6_creature_step.ts";

function objectCoordUse(obj: WorldObject): number {
  return obj.status == null ? (Number(obj.coord_use) | 0) : coordUseOfStatus(obj.status);
}

const OBJECT_TYPES_DOOR = u6ObjectTypeSet(OBJECT_TYPE_DOOR_VALUES);
const OBJECT_TYPES_CLOSEABLE_DOOR = u6ObjectTypeSet(OBJECT_TYPE_CLOSEABLE_DOOR_VALUES);
const OBJECT_TYPES_SOLID_ENV = u6ObjectTypeSet(OBJECT_TYPE_SOLID_ENV_VALUES);

export interface ObjectFootprintCell {
  x: number;
  y: number;
  z: number;
  tile_id: number;
}

export function objectFootprintCells(obj: WorldObject, tileFlags: Uint8Array | null | undefined): ObjectFootprintCell[] {
  const z = Number(obj.z) | 0;
  return u6ObjectFootprintTilesRuntime(
    obj.x,
    obj.y,
    obj.tile_id,
    (tileId) => tileFlags ? (tileFlags[tileId & 0x07ff] ?? 0) : 0
  ).map((cell) => ({
    x: cell.x,
    y: cell.y,
    z,
    tile_id: cell.tileId
  }));
}

export function objectAnchorIndexKey(x: unknown, y: unknown, z: unknown): string {
  return `${Number(x) & 0x3ff},${Number(y) & 0x3ff},${Number(z) & 0x0f}`;
}

export function buildObjectAnchorIndex(objects: WorldObject[]): Map<string, WorldObject[]> {
  const out = new Map<string, WorldObject[]>();
  for (const obj of Array.isArray(objects) ? objects : []) {
    if (!obj || objectCoordUse(obj) !== OBJ_COORD_USE_LOCXYZ) {
      continue;
    }
    const key = objectAnchorIndexKey(obj.x, obj.y, obj.z);
    const bucket = out.get(key);
    if (bucket) {
      bucket.push(obj);
    } else {
      out.set(key, [obj]);
    }
  }
  return out;
}

export function refreshWorldObjectIndexes(state: WorldObjectRuntimeState): void {
  if (!state?.worldObjects) {
    return;
  }
  state.worldObjects.activeByAnchor = buildObjectAnchorIndex(state.worldObjects.active);
  state.worldObjects.revision = ((state.worldObjects.revision || 0) + 1) >>> 0;
}

export function activeObjectsAnchoredAt(state: WorldObjectRuntimeState, x: unknown, y: unknown, z: unknown): WorldObject[] {
  const key = objectAnchorIndexKey(x, y, z);
  const indexed = state?.worldObjects?.activeByAnchor;
  if (indexed && typeof indexed.get === "function") {
    return indexed.get(key) || [];
  }
  return (state?.worldObjects?.active || []).filter((obj) => (
    objectCoordUse(obj) === OBJ_COORD_USE_LOCXYZ
    && ((Number(obj.x) & 0x3ff) === (Number(x) & 0x3ff))
    && ((Number(obj.y) & 0x3ff) === (Number(y) & 0x3ff))
    && ((Number(obj.z) & 0x0f) === (Number(z) & 0x0f))
  ));
}

function isCloseableDoorType(type: unknown): boolean {
  return OBJECT_TYPES_CLOSEABLE_DOOR.has(Number(type) & 0x03ff);
}

function isDoorFrameOpen(type: unknown, frame: unknown): boolean {
  const t = Number(type) & 0x03ff;
  const f = Number(frame) | 0;
  if (!isCloseableDoorType(t)) {
    return false;
  }
  if (t === 0x14e) {
    return (f & 1) !== 0;
  }
  return f >= 0 && f < 4;
}

function isSolidEnvObject(obj: WorldObject): boolean {
  return !!obj && OBJECT_TYPES_SOLID_ENV.has(Number(obj.type) & 0x03ff);
}

function isImplicitSolidObjectTile(obj: WorldObject, tileId: unknown, tileFlags: Uint8Array | null | undefined): boolean {
  return isU6ImplicitSolidObjectTileRuntime(
    obj?.type,
    tileId,
    (rawTileId) => tileFlags ? (tileFlags[rawTileId & 0x07ff] ?? 0) : 0
  );
}

/** Doors a scheduled NPC walks through (C_1E0F_000F: OBJ_129-OBJ_12C), and opens and closes (C_1E0F_2001). */
const NPC_DOOR_TYPES: ReadonlySet<number> = new Set([0x129, 0x12a, 0x12b, 0x12c]);

/** Passthroughs, which C_1E0F_000F also lets a human NPC walk into. */
const NPC_PASSTHROUGH_TYPES: ReadonlySet<number> = new Set([0x116, 0x118]);

export type NpcStepRulesRuntime = {
  /**
   * A human NPC (MONSTER_4000, not player-controlled) is not stopped by a door
   * that is not locked (frame < 8) or by a passthrough: C_1E0F_000F skips them.
   */
  opensDoors?: boolean;
};

export function isNpcDoorTypeRuntime(type: unknown): boolean {
  return NPC_DOOR_TYPES.has(Number(type) & 0x3ff);
}

/**
 * C_1E0F_2001: SetFrame(door, (closing << 2) + (frame & 3)). Leaving a door
 * closes it (frames 4-7); stepping onto one opens it (frames 0-3). The low two
 * bits keep the door's facing.
 */
export function npcDoorFrameRuntime(frame: unknown, closing: boolean): number {
  return ((closing ? 1 : 0) << 2) + ((Number(frame) | 0) & 3);
}

export function objectBlocksCell(obj: WorldObject, tx: number, ty: number, tz: number, tileFlags: Uint8Array | null | undefined, rules: NpcStepRulesRuntime = {}): boolean {
  if (!obj || objectCoordUse(obj) !== OBJ_COORD_USE_LOCXYZ || (Number(obj.z) | 0) !== (tz | 0)) {
    return false;
  }
  if (rules.opensDoors && ((isNpcDoorTypeRuntime(obj.type) && (Number(obj.frame) | 0) < 8) || NPC_PASSTHROUGH_TYPES.has(Number(obj.type) & 0x3ff))) {
    return false;
  }
  const isDoor = OBJECT_TYPES_DOOR.has(Number(obj.type) & 0x03ff);
  const doorOpen = isDoor ? isDoorFrameOpen(obj.type, obj.frame) : false;
  for (const cell of objectFootprintCells(obj, tileFlags)) {
    if ((cell.x | 0) !== (tx | 0) || (cell.y | 0) !== (ty | 0) || (cell.z | 0) !== (tz | 0)) {
      continue;
    }
    if (isDoor) {
      if (!doorOpen) {
        return true;
      }
      const ctf = tileFlags ? (tileFlags[Number(cell.tile_id) & 0x07ff] ?? 0) : 0;
      if ((ctf & 0x04) !== 0 || (ctf & 0x20) !== 0) {
        return true;
      }
      continue;
    }
    if (isSolidEnvObject(obj)) {
      return true;
    }
    if (isImplicitSolidObjectTile(obj, cell.tile_id, tileFlags)) {
      return true;
    }
  }
  return false;
}

export function canNpcStepInto(state: WorldObjectRuntimeState, step: NpcStepTarget, rules: NpcStepRulesRuntime = {}): boolean {
  const tx = Number(step?.to_x) | 0;
  const ty = Number(step?.to_y) | 0;
  const tz = Number(step?.to_z) | 0;
  if (!state?.worldObjects || !state?.mapRuntime) {
    return true;
  }
  const rawTile = state.mapRuntime.tileAt(tx, ty, tz) & 0x07ff;
  const worldObjects = state.worldObjects;
  const terrain = worldObjects.terrainType ? (worldObjects.terrainType[rawTile] ?? 0) : 0;
  const tileFlag = worldObjects.tileFlags ? (worldObjects.tileFlags[rawTile] ?? 0) : 0;
  // TERRAIN_FLAG_02 stops walkers (C_1E0F_000F) unless a bridge tile covers the cell.
  if (((terrain & 0x06) !== 0 || (tileFlag & 0x04) !== 0 || (tileFlag & 0x20) !== 0) && !bridgeCoversCell(state, tx, ty, tz)) {
    return false;
  }
  const sources = [
    [tx, ty],
    [tx + 1, ty],
    [tx, ty + 1],
    [tx + 1, ty + 1]
  ];
  const seen = new Set<string>();
  for (const [sx, sy] of sources) {
    for (const obj of activeObjectsAnchoredAt(state, sx, sy, tz)) {
      const key = String(obj.object_key || `${obj.source_area}:${obj.source_index}`);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      if (objectBlocksCell(obj, tx, ty, tz, worldObjects.tileFlags, rules)) {
        return false;
      }
    }
  }
  return true;
}

/** IsTileBr on any object tile covering the cell (a lowered drawbridge). */
function bridgeCoversCell(state: WorldObjectRuntimeState, tx: number, ty: number, tz: number): boolean {
  const flags2 = state.worldObjects?.tileFlags2;
  if (!flags2) return false;
  for (const [sx, sy] of [[tx, ty], [tx + 1, ty], [tx, ty + 1], [tx + 1, ty + 1]]) {
    for (const obj of activeObjectsAnchoredAt(state, sx, sy, tz)) {
      for (const cell of objectFootprintCells(obj, state.worldObjects?.tileFlags)) {
        if ((cell.x | 0) === (tx | 0) && (cell.y | 0) === (ty | 0) && ((flags2[Number(cell.tile_id) & 0x07ff] ?? 0) & 0x04) !== 0) return true;
      }
    }
  }
  return false;
}

/** Avatar and browser prediction share terrain/object collision semantics. */
export function canAvatarStepInto(
  state: WorldObjectRuntimeState, step: NpcStepTarget, mover: U6MoverRuntime = "walker",
  shipFrom: { x: number; y: number; facing: number } | null = null
): boolean {
  if (!state.worldObjects || !state.mapRuntime) return true;
  const objects = state.worldObjects;
  const topFirst = (a: WorldObject, b: WorldObject) => (Number(b.legacy_order) | 0) - (Number(a.legacy_order) | 0);
  return !isBlockedAtRuntime(Number(step.to_x), Number(step.to_y), Number(step.to_z), {
    avatarEntityId: 1,
    mover,
    shipFrom,
    mapTileAt: (x, y, z) => state.mapRuntime?.tileAt(x, y, z) || 0,
    terrainFlagsForTile: tile => objects.terrainType?.[tile & 0x7ff] || 0,
    tileFlags2ForTile: tile => objects.tileFlags2?.[tile & 0x7ff] || 0,
    tileFlags1ForTile: tile => objects.tileFlags?.[tile & 0x7ff] || 0,
    objectsAt: (x, y, z) => activeObjectsAnchoredAt(state, x, y, z).slice().sort(topFirst).map(obj => ({ ...obj, type: Number(obj.type) })),
    objectFootprintTiles: obj => objectFootprintCells(obj, objects.tileFlags).map(cell => ({ x: cell.x, y: cell.y, tileId: cell.tile_id }))
  });
}

/**
 * The object tiles over a cell for C_1E0F_000F, as FindLoc gives them: the
 * objects anchored on the cell, then those reaching over from the east, the
 * south and the south-east, each top first, with the tile each has over the
 * cell and whether it is anchored there (D_0658 of 0).
 */
export function objectTilesOverCell(state: WorldObjectRuntimeState, x: number, y: number, z: number): U6StepObjectRuntime[] {
  const objects = state.worldObjects;
  if (!objects) return [];
  const tx = x & 0x3ff;
  const ty = y & 0x3ff;
  const topFirst = (a: WorldObject, b: WorldObject) => (Number(b.legacy_order) | 0) - (Number(a.legacy_order) | 0);
  const out: U6StepObjectRuntime[] = [];
  for (const [ox, oy] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) {
    for (const obj of activeObjectsAnchoredAt(state, ox, oy, z).slice().sort(topFirst)) {
      for (const cell of objectFootprintCells(obj, objects.tileFlags)) {
        if ((cell.x | 0) !== tx || (cell.y | 0) !== ty) continue;
        out.push({ type: Number(obj.type) & 0x3ff, frame: Number(obj.frame) | 0, tile: Number(cell.tile_id) & 0x7ff, anchored: ox === x && oy === y });
      }
    }
  }
  return out;
}
