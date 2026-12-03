import { OBJ_COORD_USE_CONTAINED, OBJ_COORD_USE_EQUIP, OBJ_COORD_USE_INVEN, OBJ_COORD_USE_LOCXYZ, OBJ_COORD_USE_MASK, coordUseOfStatus, u6QuanTypeRuntime } from "../common/u6_object_constants.ts";
import { normalizeWorldObjectHolderKindRuntime } from "../common/world_object_contract.ts";
import { activeObjectsAnchoredAt } from "./world_object_collision.ts";
import {
  DEFAULT_DROPPED_CLONE_DESPAWN_MS,
  DEFAULT_PICKUP_RESPAWN_MS,
  normalizeWorldObjectAmountRuntime,
  sourceObjectKeyFromInventoryCloneKeyRuntime
} from "./world_object_policy.ts";
import type {
  MovedWorldObjectDelta,
  RespawnWorldObjectDelta,
  SpawnedWorldObjectDelta,
  WorldObject,
  WorldObjectDeltas,
  WorldObjectState,
  WorldObjectStateContainer
} from "./world_object_types.ts";

type WorldObjectDeltasSourceRuntime = {
  moved?: unknown;
  removed?: unknown;
  respawns?: unknown;
  spawned?: unknown;
};

type WorldObjectRemovedDeltaMapSourceRuntime = {
  [objectKey: string]: unknown;
};

type WorldObjectMovedDeltaMapSourceRuntime = {
  [objectKey: string]: unknown;
};

type WorldObjectRespawnDeltaMapSourceRuntime = {
  [objectKey: string]: unknown;
};

type MovedWorldObjectDeltaSourceRuntime = {
  amount?: unknown;
  type?: unknown;
  frame?: unknown;
  shape_type?: unknown;
  tile_id?: unknown;
  holder_id?: unknown;
  holder_key?: unknown;
  holder_kind?: unknown;
  status?: unknown;
  x?: unknown;
  y?: unknown;
  z?: unknown;
};

type SpawnedWorldObjectDeltaSourceRuntime = MovedWorldObjectDeltaSourceRuntime & {
  amount?: unknown;
  despawn_at_ms?: unknown;
  dropped_at_ms?: unknown;
  frame?: unknown;
  object_key?: unknown;
  shape_type?: unknown;
  source_area?: unknown;
  source_index?: unknown;
  source_object_key?: unknown;
  tile_id?: unknown;
  type?: unknown;
};

type RespawnWorldObjectDeltaSourceRuntime = {
  due_at_ms?: unknown;
  policy?: unknown;
  respawn_ms?: unknown;
  taken_at_ms?: unknown;
};

export type WorldObjectMetaRuntime = {
  active_count: number;
  baseline_count: number;
  baseline_dir: string;
  delta_moved_count: number;
  delta_removed_count: number;
  delta_spawned_count: number;
  files_loaded: number;
  hidden_objects: Array<{
    due_at_ms: number;
    object_key: string;
    policy: string;
    respawn_ms: number;
  }>;
  loaded_at?: string;
  source_dir?: string;
};

export type WorldObjectInventorySafetyIssueRuntime = {
  code: string;
  object_key: string;
};

function parseU16LE(bytes: Uint8Array, off: number): number {
  return (bytes[off] | (bytes[off + 1] << 8)) >>> 0;
}

function isObjectSourceRuntime(value: unknown): value is object {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asWorldObjectDeltasSourceRuntime(value: unknown): WorldObjectDeltasSourceRuntime | null {
  return isObjectSourceRuntime(value) ? value as WorldObjectDeltasSourceRuntime : null;
}

function asWorldObjectRemovedDeltaMapSourceRuntime(value: unknown): WorldObjectRemovedDeltaMapSourceRuntime | null {
  return isObjectSourceRuntime(value) ? value as WorldObjectRemovedDeltaMapSourceRuntime : null;
}

function asWorldObjectMovedDeltaMapSourceRuntime(value: unknown): WorldObjectMovedDeltaMapSourceRuntime | null {
  return isObjectSourceRuntime(value) ? value as WorldObjectMovedDeltaMapSourceRuntime : null;
}

function asWorldObjectRespawnDeltaMapSourceRuntime(value: unknown): WorldObjectRespawnDeltaMapSourceRuntime | null {
  return isObjectSourceRuntime(value) ? value as WorldObjectRespawnDeltaMapSourceRuntime : null;
}

function asMovedWorldObjectDeltaSourceRuntime(value: unknown): MovedWorldObjectDeltaSourceRuntime | null {
  return isObjectSourceRuntime(value) ? value as MovedWorldObjectDeltaSourceRuntime : null;
}

function asSpawnedWorldObjectDeltaSourceRuntime(value: unknown): SpawnedWorldObjectDeltaSourceRuntime | null {
  return isObjectSourceRuntime(value) ? value as SpawnedWorldObjectDeltaSourceRuntime : null;
}

function asRespawnWorldObjectDeltaSourceRuntime(value: unknown): RespawnWorldObjectDeltaSourceRuntime | null {
  return isObjectSourceRuntime(value) ? value as RespawnWorldObjectDeltaSourceRuntime : null;
}

function decodePackedCoord(raw0: number, raw1: number, raw2: number): { x: number; y: number; z: number } {
  return {
    x: (raw0 | ((raw1 & 0x03) << 8)) >>> 0,
    y: ((raw1 >> 2) | ((raw2 & 0x0f) << 6)) >>> 0,
    z: ((raw2 >> 4) & 0x0f) >>> 0
  };
}

export function parseBaseTileMapRuntime(bytes: Uint8Array | Buffer | null | undefined): Uint16Array {
  const map = new Uint16Array(0x400);
  if (!bytes) {
    return map;
  }
  const n = Math.min(0x400, Math.floor(bytes.length / 2));
  for (let i = 0; i < n; i += 1) {
    map[i] = parseU16LE(bytes, i * 2) & 0xffff;
  }
  return map;
}

export function parseObjBlkRecordsRuntime(
  bytes: Uint8Array | Buffer | null | undefined,
  areaId: number,
  baseTileMap: Uint16Array | readonly number[],
  includeContained = false
): WorldObject[] {
  if (!bytes || bytes.length < 2) {
    return [];
  }
  let count = parseU16LE(bytes, 0);
  const maxCount = Math.min(0x0c00, Math.floor((bytes.length - 2) / 8));
  if (count > maxCount) {
    count = maxCount;
  }
  const decoded: WorldObject[] = [];
  for (let i = 0; i < count; i += 1) {
    const off = 2 + (i * 8);
    const status = bytes[off + 0] >>> 0;
    const pos = decodePackedCoord(bytes[off + 1], bytes[off + 2], bytes[off + 3]);
    const shapeType = parseU16LE(bytes, off + 4);
    const type = shapeType & 0x03ff;
    const frame = (shapeType >> 10) & 0x003f;
    const amount = parseU16LE(bytes, off + 6);
    const baseTile = baseTileMap[type] ?? 0;
    const tileId = (baseTile + frame) & 0xffff;
    const coordUse = status & 0x18;
    const assocIndex = ((bytes[off + 1] | (bytes[off + 2] << 8)) & 0xffff) >>> 0;
    decoded.push({
      index: i >>> 0,
      coord_use: coordUse >>> 0,
      assoc_index: assocIndex >>> 0,
      object_key: `a${(areaId >>> 0).toString(16).padStart(2, "0")}i${i.toString(16).padStart(3, "0")}`,
      source_area: areaId >>> 0,
      source_index: i >>> 0,
      status: status & 0xff,
      shape_type: shapeType & 0xffff,
      amount: amount & 0xffff,
      type: type & 0x3ff,
      frame: frame & 0x3f,
      tile_id: tileId & 0xffff,
      x: pos.x & 0x3ff,
      y: pos.y & 0x3ff,
      z: pos.z & 0x0f,
      holder_kind: "none",
      holder_id: "",
      holder_key: ""
    });
  }
  for (const row of decoded) {
    const ai = Number(row.assoc_index) | 0;
    if (ai >= 0 && ai < decoded.length) {
      row.assoc_obj = decoded[ai];
    }
  }
  const childCounts = new Uint16Array(count);
  const child0010Counts = new Uint16Array(count);
  for (const row of decoded) {
    if ((Number(row.coord_use) | 0) === 0) {
      continue;
    }
    const ai = Number(row.assoc_index) | 0;
    if (ai < 0 || ai >= count) {
      continue;
    }
    childCounts[ai] = (childCounts[ai] + 1) & 0xffff;
    if ((Number(row.status) & 0x10) !== 0) {
      child0010Counts[ai] = (child0010Counts[ai] + 1) & 0xffff;
    }
  }
  const out: WorldObject[] = [];
  const ordered = decoded.slice().sort((a, b) => {
    const aUse = (Number(a.status) & 0x18) >>> 0;
    const bUse = (Number(b.status) & 0x18) >>> 0;
    if (aUse !== 0 && bUse === 0) return -1;
    if (bUse !== 0 && aUse === 0) return 1;
    if ((Number(a.y) | 0) !== (Number(b.y) | 0)) return (Number(a.y) | 0) - (Number(b.y) | 0);
    if ((Number(a.x) | 0) !== (Number(b.x) | 0)) return (Number(a.x) | 0) - (Number(b.x) | 0);
    if ((Number(a.z) | 0) !== (Number(b.z) | 0)) return (Number(b.z) | 0) - (Number(a.z) | 0);
    if (isStatus0010(a.status) !== isStatus0010(b.status)) {
      return isStatus0010(a.status) ? -1 : 1;
    }
    if ((Number(a.source_area) | 0) !== (Number(b.source_area) | 0)) return (Number(a.source_area) | 0) - (Number(b.source_area) | 0);
    if ((Number(a.source_index) | 0) !== (Number(b.source_index) | 0)) return (Number(a.source_index) | 0) - (Number(b.source_index) | 0);
    return (Number(a.index) | 0) - (Number(b.index) | 0);
  });
  const legacyOrderByIndex = new Int32Array(count);
  legacyOrderByIndex.fill(-1);
  for (let i = 0; i < ordered.length; i += 1) {
    const idx = Number(ordered[i].index) | 0;
    if (idx >= 0 && idx < count) {
      legacyOrderByIndex[idx] = i;
    }
  }
  for (const row of decoded) {
    const use = Number(row.coord_use) | 0;
    if (use !== 0 && !(includeContained && use === 0x08)) continue;
    if (use === 0x08) {
      row.holder_kind = "object";
      row.holder_id = `a${areaId.toString(16).padStart(2, "0")}i${Number(row.assoc_index).toString(16).padStart(3, "0")}`;
      row.holder_key = row.holder_id;
    }
    // Assoc pointers are represented by stable keys in persisted/runtime records.
    const { assoc_obj: _assocObject, ...record } = row;
    out.push({
      ...record,
      ...(!includeContained ? { assoc_obj: row.assoc_obj } : {}),
      legacy_order: legacyOrderByIndex[Number(row.index) | 0] | 0,
      assoc_child_count: Number(childCounts[Number(row.index) | 0] || 0) >>> 0,
      assoc_child_0010_count: Number(child0010Counts[Number(row.index) | 0] || 0) >>> 0
    });
  }
  return out;
}

function repairSpawnedCloneIdentity(
  spawned: SpawnedWorldObjectDelta,
  baselineByKey: Map<string, WorldObject>,
  nowMs: number
): SpawnedWorldObjectDelta {
  const sourceObjectKey = String(spawned.source_object_key || sourceObjectKeyFromInventoryCloneKeyRuntime(spawned.object_key)).trim();
  const isLooseInventoryClone = String(spawned.object_key || "").startsWith("inv:")
    && coordUseOfStatus(spawned.status) === 0
    && normalizeWorldObjectHolderKindRuntime(spawned.holder_kind) === "none";
  const migratedDropTimestamps = isLooseInventoryClone && !(Number(spawned.despawn_at_ms) > 0)
    ? {
        dropped_at_ms: Math.floor(nowMs),
        despawn_at_ms: Math.floor(nowMs + DEFAULT_DROPPED_CLONE_DESPAWN_MS)
      }
    : {};
  if (!sourceObjectKey) {
    return { ...spawned, ...migratedDropTimestamps };
  }
  const parent = baselineByKey.get(sourceObjectKey);
  if (!parent) {
    return { ...spawned, source_object_key: sourceObjectKey, ...migratedDropTimestamps };
  }
  const sourceMatchesParent = (Number(spawned.source_area) >>> 0) === (Number(parent.source_area) >>> 0)
    && (Number(spawned.source_index) >>> 0) === (Number(parent.source_index) >>> 0);
  if (!sourceMatchesParent) {
    return { ...spawned, source_object_key: sourceObjectKey, ...migratedDropTimestamps };
  }
  return {
    ...spawned,
    ...migratedDropTimestamps,
    source_object_key: sourceObjectKey,
    shape_type: Number(parent.shape_type) & 0xffff,
    type: Number(parent.type) & 0x3ff,
    frame: Number(parent.frame) & 0x3f,
    tile_id: Number(parent.tile_id) & 0xffff
  };
}

function spawnedDeltaFromRecord(value: SpawnedWorldObjectDeltaSourceRuntime, index: number): SpawnedWorldObjectDelta {
  const objectKey = String(value.object_key || `spawn_${index}`);
  const sourceObjectKey = String(value.source_object_key || sourceObjectKeyFromInventoryCloneKeyRuntime(objectKey));
  return {
    object_key: objectKey,
    source_object_key: sourceObjectKey,
    despawn_at_ms: Number.isFinite(Number(value.despawn_at_ms)) ? Math.max(0, Math.floor(Number(value.despawn_at_ms))) : 0,
    dropped_at_ms: Number.isFinite(Number(value.dropped_at_ms)) ? Math.max(0, Math.floor(Number(value.dropped_at_ms))) : 0,
    source_area: Number(value.source_area) >>> 0,
    source_index: Number(value.source_index) >>> 0,
    status: Number(value.status) & 0xff,
    shape_type: Number(value.shape_type) & 0xffff,
    amount: normalizeWorldObjectAmountRuntime(value.amount),
    type: Number(value.type) & 0x3ff,
    frame: Number(value.frame) & 0x3f,
    tile_id: Number(value.tile_id) & 0xffff,
    x: Number(value.x) | 0,
    y: Number(value.y) | 0,
    z: Number(value.z) | 0,
    holder_kind: normalizeWorldObjectHolderKindRuntime(value.holder_kind),
    holder_id: String(value.holder_id || ""),
    holder_key: String(value.holder_key || "")
  };
}

export function spawnedWorldObjectDeltaFromObjectRuntime(obj: WorldObject): SpawnedWorldObjectDelta {
  return {
    object_key: String(obj.object_key || ""),
    source_object_key: String(obj.source_object_key || sourceObjectKeyFromInventoryCloneKeyRuntime(obj.object_key)),
    despawn_at_ms: Number(obj.despawn_at_ms) > 0 ? Math.floor(Number(obj.despawn_at_ms)) : 0,
    dropped_at_ms: Number(obj.dropped_at_ms) > 0 ? Math.floor(Number(obj.dropped_at_ms)) : 0,
    source_area: Number(obj.source_area) >>> 0,
    source_index: Number(obj.source_index) >>> 0,
    status: Number(obj.status) & 0xff,
    shape_type: Number(obj.shape_type) & 0xffff,
    amount: normalizeWorldObjectAmountRuntime(obj.amount),
    type: Number(obj.type) & 0x3ff,
    frame: Number(obj.frame) & 0x3f,
    tile_id: Number(obj.tile_id) & 0xffff,
    x: Number(obj.x) | 0,
    y: Number(obj.y) | 0,
    z: Number(obj.z) | 0,
    holder_kind: normalizeWorldObjectHolderKindRuntime(obj.holder_kind),
    holder_id: String(obj.holder_id || ""),
    holder_key: String(obj.holder_key || "")
  };
}

export function normalizeWorldObjectDeltas(raw: unknown): WorldObjectDeltas {
  const out: WorldObjectDeltas = {
    schema_version: 1,
    removed: {},
    moved: {},
    spawned: [],
    respawns: {}
  };
  const src = asWorldObjectDeltasSourceRuntime(raw);
  if (!src) {
    return out;
  }
  const removed = asWorldObjectRemovedDeltaMapSourceRuntime(src.removed);
  if (removed) {
    for (const [key, value] of Object.entries(removed)) {
      if (value) {
        out.removed[String(key)] = true;
      }
    }
  }
  const moved = asWorldObjectMovedDeltaMapSourceRuntime(src.moved);
  if (moved) {
    for (const [key, value] of Object.entries(moved)) {
      const entry = asMovedWorldObjectDeltaSourceRuntime(value);
      if (!entry) {
        continue;
      }
      out.moved[String(key)] = {
        ...(entry.amount != null && Number.isFinite(Number(entry.amount)) ? { amount: Number(entry.amount) & 0xffff } : {}),
        ...(entry.type != null && Number.isFinite(Number(entry.type)) ? { type: Number(entry.type) & 0x3ff } : {}),
        ...(entry.frame != null && Number.isFinite(Number(entry.frame)) ? { frame: Number(entry.frame) & 0x3f } : {}),
        ...(entry.shape_type != null && Number.isFinite(Number(entry.shape_type)) ? { shape_type: Number(entry.shape_type) & 0xffff } : {}),
        ...(entry.tile_id != null && Number.isFinite(Number(entry.tile_id)) ? { tile_id: Number(entry.tile_id) & 0xffff } : {}),
        x: Number(entry.x) | 0,
        y: Number(entry.y) | 0,
        z: Number(entry.z) | 0,
        status: Number.isFinite(Number(entry.status)) ? (Number(entry.status) & 0xff) : null,
        holder_kind: normalizeWorldObjectHolderKindRuntime(entry.holder_kind),
        holder_id: String(entry.holder_id || ""),
        holder_key: String(entry.holder_key || "")
      };
    }
  }
  if (Array.isArray(src.spawned)) {
    out.spawned = src.spawned
      .map((value, index) => {
        const entry = asSpawnedWorldObjectDeltaSourceRuntime(value);
        return entry ? spawnedDeltaFromRecord(entry, index) : null;
      })
      .filter((value): value is SpawnedWorldObjectDelta => !!value);
  }
  const respawns = asWorldObjectRespawnDeltaMapSourceRuntime(src.respawns);
  if (respawns) {
    for (const [key, value] of Object.entries(respawns)) {
      const entry = asRespawnWorldObjectDeltaSourceRuntime(value);
      if (!entry) {
        continue;
      }
      const dueAtMs = Number(entry.due_at_ms);
      const takenAtMs = Number(entry.taken_at_ms);
      const respawnMs = Number(entry.respawn_ms);
      if (!Number.isFinite(dueAtMs) || dueAtMs <= 0) {
        continue;
      }
      out.respawns[String(key)] = {
        due_at_ms: Math.floor(dueAtMs),
        taken_at_ms: Number.isFinite(takenAtMs) ? Math.floor(takenAtMs) : 0,
        respawn_ms: Number.isFinite(respawnMs) ? Math.max(0, Math.floor(respawnMs)) : DEFAULT_PICKUP_RESPAWN_MS,
        policy: String(entry.policy || "default")
      };
    }
  }
  return out;
}

export function buildWorldObjectStateRuntime(args: {
  baseline: {
    baseline_count?: number;
    files_loaded?: number;
    loaded_at?: string;
    objects?: WorldObject[];
    source_dir?: string;
    [key: string]: unknown;
  };
  buildObjectAnchorIndex: (objects: WorldObject[]) => Map<string, WorldObject[]>;
  nowMs: number;
  rawDeltas: unknown;
  terrainType: Uint8Array;
  tileFlags: Uint8Array;
  tileFlags2?: Uint8Array;
  typeWeights?: Uint8Array;
}): WorldObjectState {
  const baselineObjects = Array.isArray(args.baseline.objects) ? args.baseline.objects : [];
  const deltas = normalizeWorldObjectDeltas(args.rawDeltas);
  const nowMs = Number(args.nowMs);
  const baselineByKey = new Map<string, WorldObject>();
  for (const b of baselineObjects) {
    const key = String(b.object_key || "");
    if (key) {
      baselineByKey.set(key, b);
    }
  }
  deltas.spawned = deltas.spawned
    .map((spawned) => repairSpawnedCloneIdentity(spawned, baselineByKey, nowMs));
  const active: WorldObject[] = [];
  for (const b of baselineObjects) {
    const objectKey = String(b.object_key || "");
    const respawn = deltas.respawns[objectKey];
    const hiddenByPickup = deltas.removed[objectKey]
      && !(respawn && Number(respawn.due_at_ms) <= nowMs);
    if (hiddenByPickup) {
      continue;
    }
    const moved = deltas.moved[objectKey];
    if (moved) {
      active.push({
        ...b,
        amount: moved.amount ?? b.amount,
        type: moved.type ?? b.type,
        frame: moved.frame ?? b.frame,
        shape_type: moved.shape_type ?? b.shape_type,
        tile_id: moved.tile_id ?? (moved.frame != null ? ((Number(b.tile_id) - Number(b.frame) + moved.frame) & 0xffff) : b.tile_id),
        x: moved.x | 0,
        y: moved.y | 0,
        z: moved.z | 0,
        status: Number.isFinite(Number(moved.status)) ? (Number(moved.status) & 0xff) : (Number(b.status) & 0xff),
        // A moved holder replaces the baseline one, even when it is now "none".
        holder_kind: normalizeWorldObjectHolderKindRuntime(moved.holder_kind || b.holder_kind),
        holder_id: String((moved.holder_kind ? moved.holder_id : b.holder_id) || ""),
        holder_key: String((moved.holder_kind ? moved.holder_key : b.holder_key) || ""),
        source_kind: "baseline_moved"
      });
    } else {
      active.push({ ...b, source_kind: "baseline" });
    }
  }
  for (const s of deltas.spawned) {
    const despawnAtMs = Number(s.despawn_at_ms) || 0;
    if (despawnAtMs > 0 && despawnAtMs <= nowMs) {
      continue;
    }
    active.push({ ...s, source_kind: "spawned" });
  }
  active.sort(compareLegacyWorldObjectOrder);
  return {
    baseline: args.baseline,
    tileFlags: args.tileFlags,
    tileFlags2: args.tileFlags2,
    terrainType: args.terrainType,
    typeWeights: args.typeWeights,
    deltas,
    active,
    activeByAnchor: args.buildObjectAnchorIndex(active)
  };
}

export function inventorySafetyIssuesForSpawnedWorldObjectsRuntime(
  spawnedObjects: readonly SpawnedWorldObjectDelta[] | null | undefined
): WorldObjectInventorySafetyIssueRuntime[] {
  const issues: WorldObjectInventorySafetyIssueRuntime[] = [];
  for (const obj of spawnedObjects || []) {
    if (coordUseOfStatus(obj.status) !== 0x10) {
      continue;
    }
    const objectKey = String(obj.object_key || "").trim();
    const sourceObjectKey = String(obj.source_object_key || "").trim();
    const holderKind = normalizeWorldObjectHolderKindRuntime(obj.holder_kind);
    const holderId = String(obj.holder_id || "").trim();
    if (!objectKey.startsWith("inv:")) {
      issues.push({ code: "held_inventory_key_not_clone", object_key: objectKey });
    }
    if (!sourceObjectKey) {
      issues.push({ code: "held_inventory_missing_source", object_key: objectKey });
    }
    if (objectKey && sourceObjectKey && objectKey === sourceObjectKey) {
      issues.push({ code: "held_inventory_aliases_source", object_key: objectKey });
    }
    if (holderKind !== "npc" || !holderId) {
      issues.push({ code: "held_inventory_missing_holder", object_key: objectKey });
    }
    if (Number(obj.dropped_at_ms) > 0 || Number(obj.despawn_at_ms) > 0) {
      issues.push({ code: "held_inventory_has_drop_timer", object_key: objectKey });
    }
  }
  return issues;
}

function isStatus0010(status: unknown): boolean {
  return (Number(status) & 0x10) !== 0;
}

export function compareLegacyWorldObjectOrder(a: WorldObject, b: WorldObject): number {
  if ((Number(a.legacy_order) | 0) !== (Number(b.legacy_order) | 0)) {
    return (Number(a.legacy_order) | 0) - (Number(b.legacy_order) | 0);
  }
  const aUse = coordUseOfStatus(a.status);
  const bUse = coordUseOfStatus(b.status);
  if (aUse !== 0 && bUse === 0) {
    return -1;
  }
  if (bUse !== 0 && aUse === 0) {
    return 1;
  }
  if ((Number(a.y) | 0) !== (Number(b.y) | 0)) {
    return (Number(a.y) | 0) - (Number(b.y) | 0);
  }
  if ((Number(a.x) | 0) !== (Number(b.x) | 0)) {
    return (Number(a.x) | 0) - (Number(b.x) | 0);
  }
  if ((Number(a.z) | 0) !== (Number(b.z) | 0)) {
    return (Number(b.z) | 0) - (Number(a.z) | 0);
  }
  if (isStatus0010(a.status) !== isStatus0010(b.status)) {
    return isStatus0010(a.status) ? -1 : 1;
  }
  if ((Number(a.source_area) | 0) !== (Number(b.source_area) | 0)) {
    return (Number(a.source_area) | 0) - (Number(b.source_area) | 0);
  }
  if ((Number(a.source_index) | 0) !== (Number(b.source_index) | 0)) {
    return (Number(a.source_index) | 0) - (Number(b.source_index) | 0);
  }
  return String(a.object_key || "").localeCompare(String(b.object_key || ""));
}

export function worldObjectMeta(state: WorldObjectStateContainer, baselineDir: string, nowMs = Date.now()): WorldObjectMetaRuntime {
  const wo = state.worldObjects;
  const respawns = wo.deltas.respawns || {};
  const hiddenObjects = Object.keys(wo.deltas.removed || {})
    .filter((key) => !!wo.deltas.removed[key])
    .filter((key) => {
      const respawn = respawns[key];
      return !respawn || Number(respawn.due_at_ms) > nowMs;
    })
    .map((key) => {
      const respawn: RespawnWorldObjectDeltaSourceRuntime = respawns[key] || {};
      return {
        object_key: key,
        due_at_ms: Number(respawn.due_at_ms) || 0,
        respawn_ms: Number(respawn.respawn_ms) || 0,
        policy: String(respawn.policy || "")
      };
    })
    .sort((a, b) => {
      if (a.due_at_ms !== b.due_at_ms) {
        return a.due_at_ms - b.due_at_ms;
      }
      return a.object_key.localeCompare(b.object_key);
    });
  return {
    baseline_dir: baselineDir,
    source_dir: wo.baseline?.source_dir,
    loaded_at: wo.baseline?.loaded_at,
    files_loaded: Number(wo.baseline?.files_loaded) >>> 0,
    baseline_count: Number(wo.baseline?.baseline_count) >>> 0,
    active_count: wo.active.length >>> 0,
    delta_removed_count: Object.keys(wo.deltas.removed || {}).length >>> 0,
    delta_moved_count: Object.keys(wo.deltas.moved || {}).length >>> 0,
    delta_spawned_count: Array.isArray(wo.deltas.spawned) ? wo.deltas.spawned.length >>> 0 : 0,
    hidden_objects: hiddenObjects
  };
}

export function findActiveObjectByKey(state: WorldObjectStateContainer, objectKey: unknown): WorldObject | null {
  const key = String(objectKey || "");
  if (!key) {
    return null;
  }
  const direct = state.worldObjects.active.find((obj) => String(obj.object_key || "") === key);
  if (direct) {
    return direct;
  }
  const legacyObjblk = key.match(/^objblk:(\d+):(\d+)$/);
  if (!legacyObjblk) {
    return null;
  }
  const sourceArea = Number(legacyObjblk[1]) | 0;
  const sourceIndex = Number(legacyObjblk[2]) | 0;
  return state.worldObjects.active.find((obj) => (
    (Number(obj.source_area) | 0) === sourceArea
    && (Number(obj.source_index) | 0) === sourceIndex
  )) || null;
}

export function movedWorldObjectDeltaFromObject(obj: WorldObject): MovedWorldObjectDelta {
  return {
    x: Number(obj.x) | 0,
    y: Number(obj.y) | 0,
    z: Number(obj.z) | 0,
    status: Number(obj.status) & 0xff,
    holder_kind: normalizeWorldObjectHolderKindRuntime(obj.holder_kind),
    holder_id: String(obj.holder_id || ""),
    holder_key: String(obj.holder_key || "")
  };
}

export function respawnWorldObjectDeltaFromRecord(value: RespawnWorldObjectDeltaSourceRuntime): RespawnWorldObjectDelta {
  const dueAtMs = Number(value.due_at_ms);
  const takenAtMs = Number(value.taken_at_ms);
  const respawnMs = Number(value.respawn_ms);
  return {
    due_at_ms: Math.floor(dueAtMs),
    taken_at_ms: Number.isFinite(takenAtMs) ? Math.floor(takenAtMs) : 0,
    respawn_ms: Number.isFinite(respawnMs) ? Math.max(0, Math.floor(respawnMs)) : DEFAULT_PICKUP_RESPAWN_MS,
    policy: String(value.policy || "default")
  };
}

export function persistPatchedObject(state: WorldObjectStateContainer, obj: WorldObject): void {
  if (!obj || !obj.object_key) {
    return;
  }
  if (String(obj.source_kind || "").startsWith("spawned")) {
    const index = state.worldObjects.deltas.spawned.findIndex((s) => String(s.object_key || "") === String(obj.object_key));
    if (index >= 0) {
      const moved = movedWorldObjectDeltaFromObject(obj);
      state.worldObjects.deltas.spawned[index] = {
        ...state.worldObjects.deltas.spawned[index],
        x: moved.x,
        y: moved.y,
        z: moved.z,
        status: moved.status ?? (Number(state.worldObjects.deltas.spawned[index].status) & 0xff),
        holder_kind: moved.holder_kind,
        holder_id: moved.holder_id,
        holder_key: moved.holder_key,
        despawn_at_ms: Number(obj.despawn_at_ms) > 0 ? Math.floor(Number(obj.despawn_at_ms)) : 0,
        dropped_at_ms: Number(obj.dropped_at_ms) > 0 ? Math.floor(Number(obj.dropped_at_ms)) : 0
      };
    } else {
      state.worldObjects.deltas.spawned.push(spawnedWorldObjectDeltaFromObjectRuntime(obj));
    }
    return;
  }
  // Keep a frame, amount or type persisted earlier (SetFrame, SetQuan, SetType): a move does not undo them.
  const key = String(obj.object_key);
  state.worldObjects.deltas.moved[key] = { ...state.worldObjects.deltas.moved[key], ...movedWorldObjectDeltaFromObject(obj) };
}

export function persistObjectFrameRuntime(state: WorldObjectStateContainer, obj: WorldObject, frame: number): void {
  const baseTile = (Number(obj.tile_id) - Number(obj.frame)) & 0xffff;
  obj.frame = frame;
  obj.shape_type = (Number(obj.type) & 0x3ff) | (frame << 10);
  obj.tile_id = (baseTile + frame) & 0xffff;
  persistPatchedObject(state, obj);
  const frameState = { frame: obj.frame, shape_type: obj.shape_type, tile_id: obj.tile_id };
  const spawned = state.worldObjects.deltas.spawned.find(row => row.object_key === obj.object_key);
  if (spawned) Object.assign(spawned, frameState);
  else if (obj.object_key) Object.assign(state.worldObjects.deltas.moved[obj.object_key], frameState);
}

/** SetType: the object becomes another type with the same frame, and keeps it across restarts. */
export function persistObjectTypeRuntime(state: WorldObjectStateContainer, obj: WorldObject, type: number, baseTiles: ArrayLike<number>): void {
  const frame = Number(obj.frame) & 0x3f;
  obj.type = type & 0x3ff;
  obj.shape_type = obj.type | (frame << 10);
  obj.tile_id = ((Number(baseTiles[obj.type]) || 0) + frame) & 0xffff;
  persistPatchedObject(state, obj);
  const typeState = { type: obj.type, shape_type: obj.shape_type, tile_id: obj.tile_id };
  const spawned = state.worldObjects.deltas.spawned.find(row => row.object_key === obj.object_key);
  if (spawned) Object.assign(spawned, typeState);
  else if (obj.object_key) Object.assign(state.worldObjects.deltas.moved[obj.object_key], typeState);
}

/** GiveObj adds to a counted stack only up to this quantity (C_1184_2241). */
const GIVE_STACK_MAX = 0x90;

/**
 * GiveObj (C_1184_2241) of one object, quality 0, to a character. A counted
 * type (QuanType 2) adds one to the first quality-0 stack carried, not
 * readied, below 0x90; gold-like QuanType 4 adds to the first one held.
 * Otherwise, or when there is no such stack, a new object of quantity 1 goes
 * at the end of the inventory. `objectKey` names that new object.
 */
export function giveInventoryObjectRuntime(state: WorldObjectStateContainer, args: {
  characterId: string; type: number; objectKey: string; baseTiles: ArrayLike<number>;
}): WorldObject {
  const type = args.type & 0x3ff;
  const quanType = u6QuanTypeRuntime(type);
  if (quanType === 2 || quanType === 4) {
    // FindInvType(owner, type, quality): objects the character holds directly, not in containers.
    const stack = state.worldObjects.active.find((obj) => obj.holder_kind === "npc"
      && String(obj.holder_key || obj.holder_id || "") === args.characterId
      && (Number(obj.type) & 0x3ff) === type
      && (quanType === 4 || (coordUseOfStatus(obj.status) === OBJ_COORD_USE_INVEN && ((Number(obj.amount) >> 8) & 0xff) === 0)));
    const amount = Number(stack?.amount) & 0xffff;
    if (stack && quanType === 4) {
      persistObjectAmountRuntime(state, stack, amount + 1);
      return stack;
    }
    // SetQuan(si, 0x90) of a full stack changes nothing when the stack is already at 0x90.
    if (stack && (amount & 0xff) < GIVE_STACK_MAX) {
      persistObjectAmountRuntime(state, stack, (amount & 0xff00) | ((amount & 0xff) + 1));
      return stack;
    }
  }
  return addInventoryObjectRuntime(state, { ...args, coordUse: OBJ_COORD_USE_INVEN, amount: 1 });
}

/** AddInvObj(type, coordUse, amount, owner): a new object, frame 0, held by the character. */
export function addInventoryObjectRuntime(state: WorldObjectStateContainer, args: {
  characterId: string; type: number; objectKey: string; baseTiles: ArrayLike<number>;
  coordUse: typeof OBJ_COORD_USE_INVEN | typeof OBJ_COORD_USE_EQUIP; amount: number;
}): WorldObject {
  const type = args.type & 0x3ff;
  const object: WorldObject = {
    object_key: args.objectKey,
    source_object_key: args.objectKey,
    source_kind: "spawned", source_area: 0, source_index: 0,
    status: args.coordUse | 0x01, type, shape_type: type, frame: 0, coord_use: args.coordUse,
    tile_id: (Number(args.baseTiles[type]) || 0) & 0xffff,
    amount: args.amount & 0xffff,
    x: 0, y: 0, z: 0, holder_kind: "npc", holder_id: args.characterId, holder_key: "",
    despawn_at_ms: 0, dropped_at_ms: 0
  };
  state.worldObjects.active.push(object);
  state.worldObjects.deltas.spawned.push(spawnedWorldObjectDeltaFromObjectRuntime(object));
  return object;
}

/** SetCoordUse: the held object is readied or goes back to the bag, and stays so across restarts. */
export function persistObjectCoordUseRuntime(state: WorldObjectStateContainer, obj: WorldObject, coordUse: number): void {
  obj.status = ((Number(obj.status) & ~OBJ_COORD_USE_MASK) | (coordUse & OBJ_COORD_USE_MASK)) & 0xff;
  obj.coord_use = coordUse & OBJ_COORD_USE_MASK;
  persistPatchedObject(state, obj);
}

/** AddObj(status 0, x/y/z, type, frame, amount 0) with ClrLocal: a lasting new object on the map. */
export function spawnMapObjectRuntime(state: WorldObjectStateContainer, args: {
  type: number; frame: number; x: number; y: number; z: number; objectKey: string; baseTiles: ArrayLike<number>; amount?: number; status?: number;
}): WorldObject {
  const type = args.type & 0x3ff;
  const frame = args.frame & 0x3f;
  const object: WorldObject = {
    object_key: args.objectKey,
    source_object_key: args.objectKey,
    source_kind: "spawned", source_area: 0, source_index: 0,
    status: (Number(args.status) || 0) & 0xe7, type, shape_type: type | (frame << 10), frame, coord_use: 0,
    tile_id: ((Number(args.baseTiles[type]) || 0) + frame) & 0xffff,
    amount: (Number(args.amount) || 0) & 0xffff,
    x: args.x & 0x3ff, y: args.y & 0x3ff, z: args.z & 0x0f, holder_kind: "none", holder_id: "", holder_key: "",
    despawn_at_ms: 0, dropped_at_ms: 0
  };
  state.worldObjects.active.push(object);
  state.worldObjects.active.sort(compareLegacyWorldObjectOrder);
  state.worldObjects.deltas.spawned.push(spawnedWorldObjectDeltaFromObjectRuntime(object));
  return object;
}

/** SetQuan/QualQuan: stores a new Amount and keeps it across restarts. */
export function persistObjectAmountRuntime(state: WorldObjectStateContainer, obj: WorldObject, amount: number): void {
  obj.amount = amount & 0xffff;
  persistPatchedObject(state, obj);
  const spawned = state.worldObjects.deltas.spawned.find(row => row.object_key === obj.object_key);
  if (spawned) spawned.amount = obj.amount;
  else if (obj.object_key) state.worldObjects.deltas.moved[obj.object_key].amount = obj.amount;
}

/**
 * TakeObj of part of a stack with an AddObj of that part (Drop's "How
 * many?"): the part is a new object, otherwise a copy of `obj`, and `obj`
 * keeps the rest. The caller moves the part and persists it.
 */
export function splitStackRuntime(state: WorldObjectStateContainer, obj: WorldObject, args: {
  droppedAmount: number; remainingAmount: number; objectKey: string;
}): WorldObject {
  const part: WorldObject = {
    ...obj,
    object_key: args.objectKey,
    source_object_key: args.objectKey,
    source_kind: "spawned", source_area: 0, source_index: 0,
    amount: args.droppedAmount & 0xffff
  };
  state.worldObjects.active.push(part);
  persistObjectAmountRuntime(state, obj, args.remainingAmount);
  return part;
}

/**
 * DeleteObj for an object without contents: a spawned object is dropped from
 * the deltas, a baseline one is marked removed for good (no respawn).
 */
export function deleteWorldObjectRuntime(state: WorldObjectStateContainer, obj: WorldObject): void {
  const key = String(obj.object_key || "");
  const deltas = state.worldObjects.deltas;
  if (String(obj.source_kind || "").startsWith("spawned")) {
    deltas.spawned = deltas.spawned.filter((row) => String(row.object_key || "") !== key);
  } else if (key) {
    deltas.removed[key] = true;
    delete deltas.moved[key];
    delete deltas.respawns[key];
  }
  state.worldObjects.active = state.worldObjects.active.filter((row) => row !== obj);
}

/**
 * Uses up one of a counted stack (QuanType 2): the quantity byte drops by one,
 * and the last one is deleted, as C_27A1_2D8E does with a broken lock pick.
 * Returns false when the object was deleted.
 */
export function consumeOneOfStackRuntime(state: WorldObjectStateContainer, obj: WorldObject): boolean {
  const amount = Number(obj.amount) & 0xffff;
  const quantity = amount & 0xff;
  if (quantity === 1) {
    deleteWorldObjectRuntime(state, obj);
    return false;
  }
  // SetQuan(obj, GetQuan(obj) - 1) writes only the quantity byte.
  persistObjectAmountRuntime(state, obj, (amount & 0xff00) | ((quantity - 1) & 0xff));
  return true;
}

/**
 * C_27A1_5F43's use of one: SubQuan for a counted type (QuanType) with more
 * than one, DeleteObj otherwise. Returns false when the object was deleted.
 */
export function useUpOneRuntime(state: WorldObjectStateContainer, obj: WorldObject): boolean {
  if (u6QuanTypeRuntime(obj.type) !== 0 && (Number(obj.amount) & 0xff) > 1) return consumeOneOfStackRuntime(state, obj);
  deleteWorldObjectRuntime(state, obj);
  return false;
}

/** OBJ_150 and OBJ_151 (traps) stay in a searched container. */
const SEARCH_HIDDEN_OBJECT_TYPES: ReadonlySet<number> = new Set([0x150, 0x151]);

/**
 * FindInv/NextInv (seg_1184): the objects directly inside `container`. Contents
 * follow their container in the original's Link chain, so baseline objects keep
 * their file order; objects put in later follow them.
 */
export function containedObjectsInFindInvOrderRuntime(state: WorldObjectStateContainer, container: WorldObject): WorldObject[] {
  const key = String(container.object_key || "");
  if (!key) return [];
  const contents = state.worldObjects.active.filter((obj) => (
    obj.holder_kind === "object" && String(obj.holder_key || obj.holder_id || "") === key
  ));
  const spawned = (obj: WorldObject) => String(obj.source_kind || "").startsWith("spawned");
  const baseline = contents.filter((obj) => !spawned(obj))
    .sort((a, b) => (Number(a.source_index) | 0) - (Number(b.source_index) | 0));
  return [...baseline, ...contents.filter(spawned)];
}

/** FindInvType(container, OBJ_151, SPELL_16) != -1: the container holds a trap. */
export function containerHasTrapRuntime(state: WorldObjectStateContainer, container: WorldObject): boolean {
  return containedObjectsInFindInvOrderRuntime(state, container)
    .some((obj) => (Number(obj.type) & 0x3ff) === 0x151 && ((Number(obj.amount) >> 8) & 0xff) === 0x16);
}

/**
 * The search in C_27A1_09A1: every object inside `container` except OBJ_150 and
 * OBJ_151 moves onto the container's cell, in FindInv order, which is also the
 * order the search line names them. Nested contents stay in their own holders.
 */
export function spillContainerContentsRuntime(state: WorldObjectStateContainer, container: WorldObject): WorldObject[] {
  const spilled = containedObjectsInFindInvOrderRuntime(state, container)
    .filter((obj) => !SEARCH_HIDDEN_OBJECT_TYPES.has(Number(obj.type) & 0x3ff));
  const at = { x: Number(container.x) | 0, y: Number(container.y) | 0, z: Number(container.z) | 0 };
  for (const obj of spilled) moveObjectToMapRuntime(state, obj, at);
  return spilled;
}

/** MoveObj(obj, x, y, z): the object lies on the map there, wherever it was, and stays so across restarts. */
export function moveObjectToMapRuntime(state: WorldObjectStateContainer, obj: WorldObject, at: { x: number; y: number; z: number }): void {
  obj.x = at.x & 0x3ff;
  obj.y = at.y & 0x3ff;
  obj.z = at.z & 0x0f;
  obj.status = Number(obj.status) & ~OBJ_COORD_USE_MASK & 0xff;
  obj.coord_use = OBJ_COORD_USE_LOCXYZ;
  obj.holder_kind = "none";
  obj.holder_id = "";
  obj.holder_key = "";
  persistPatchedObject(state, obj);
}

/** InsertObj(obj, container, CONTAINED): the object is inside the container, wherever it was, and stays so across restarts. */
export function moveObjectIntoContainerRuntime(state: WorldObjectStateContainer, obj: WorldObject, container: WorldObject): void {
  const key = String(container.object_key || "");
  obj.x = Number(container.x) & 0x3ff;
  obj.y = Number(container.y) & 0x3ff;
  obj.z = Number(container.z) & 0x0f;
  obj.status = ((Number(obj.status) & ~OBJ_COORD_USE_MASK) | OBJ_COORD_USE_CONTAINED) & 0xff;
  obj.coord_use = OBJ_COORD_USE_CONTAINED;
  obj.holder_kind = "object";
  obj.holder_id = key;
  obj.holder_key = key;
  persistPatchedObject(state, obj);
}

/** Every object nested inside `container` at any depth: the Link-chain walk of Encumbrance (C_155D_0707). */
export function containedObjectsDeepRuntime(state: WorldObjectStateContainer, container: WorldObject): WorldObject[] {
  const out: WorldObject[] = [];
  const seen = new Set<WorldObject>([container]);
  const visit = (holder: WorldObject) => {
    for (const obj of containedObjectsInFindInvOrderRuntime(state, holder)) {
      if (seen.has(obj)) continue;
      seen.add(obj);
      out.push(obj);
      visit(obj);
    }
  };
  visit(container);
  return out;
}

const U6_OBJ_SPELLBOOK = 0x039;
const U6_OBJ_SECRET_DOOR = 0x14e;
/** C_27A1_08D3: chests, crates and barrels are only searched when open (frame 0). */
const U6_CLOSABLE_CONTAINER_TYPES: ReadonlySet<number> = new Set([0x062, 0x0c0, 0x0ba]);

export type WorldLookSearchRuntime =
  | { secretDoor: true; found: [] }
  | { secretDoor: false; found: WorldObject[] };

/**
 * C_27A1_09A1 as Look runs it on a map object, after its reach check: a hidden
 * secret door is revealed (frame bit 0 set); otherwise the object, or the first
 * non-ignorable object under an ignorable one (C_27A1_0919), spills its contents
 * unless it is a closed chest, crate or barrel. Returns null when the original
 * prints nothing at all (terrain-damage tiles and spellbooks).
 */
export function lookSearchWorldObjectRuntime(state: WorldObjectStateContainer, target: WorldObject): WorldLookSearchRuntime | null {
  const tileFlags = state.worldObjects.tileFlags;
  const terrainType = state.worldObjects.terrainType;
  const tileOf = (obj: WorldObject) => Number(obj.tile_id) & 0x7ff;
  const ignorable = (obj: WorldObject) => !!tileFlags && (tileFlags[tileOf(obj)] & 0x10) !== 0;
  const type = Number(target.type) & 0x3ff;
  if (terrainType && (terrainType[tileOf(target)] & 0x08) !== 0) return null;
  if (type === U6_OBJ_SPELLBOOK) return null;
  if (type === U6_OBJ_SECRET_DOOR) {
    const frame = Number(target.frame) | 0;
    if (frame & 1) return { secretDoor: false, found: [] };
    persistObjectFrameRuntime(state, target, frame ^ 1);
    return { secretDoor: true, found: [] };
  }
  const searched = ignorable(target)
    ? activeObjectsAnchoredAt(state, target.x, target.y, target.z).find((obj) => obj !== target && !ignorable(obj)) ?? null
    : target;
  if (!searched) return { secretDoor: false, found: [] };
  const searchedType = Number(searched.type) & 0x3ff;
  const closed = (U6_CLOSABLE_CONTAINER_TYPES.has(searchedType) && (Number(searched.frame) | 0) !== 0)
    || searchedType === U6_OBJ_SPELLBOOK;
  if (closed) return { secretDoor: false, found: [] };
  return { secretDoor: false, found: spillContainerContentsRuntime(state, searched) };
}
