import assert from "node:assert/strict";
import {
  compareLegacyWorldObjectOrder,
  buildWorldObjectStateRuntime,
  containedObjectsInFindInvOrderRuntime,
  containedObjectsDeepRuntime,
  consumeOneOfStackRuntime,
  containerHasTrapRuntime,
  deleteWorldObjectRuntime,
  lookSearchWorldObjectRuntime,
  spillContainerContentsRuntime,
  findActiveObjectByKey,
  inventorySafetyIssuesForSpawnedWorldObjectsRuntime,
  normalizeWorldObjectDeltas,
  parseBaseTileMapRuntime,
  parseObjBlkRecordsRuntime,
  persistPatchedObject,
  spawnedWorldObjectDeltaFromObjectRuntime,
  useUpOneRuntime,
  persistObjectTypeRuntime,
  spawnMapObjectRuntime,
  giveInventoryObjectRuntime,
  worldObjectMeta
} from "../world_object_state_runtime.ts";
import type { WorldObject, WorldObjectStateContainer } from "../world_object_types.ts";
import { OBJ_COORD_USE_EQUIP, OBJ_COORD_USE_INVEN, OBJ_COORD_USE_MASK } from "../../common/u6_object_constants.ts";
import { buildObjectAnchorIndex } from "../world_object_collision.ts";

function writeU16LE(bytes: Uint8Array, off: number, value: number) {
  bytes[off] = value & 0xff;
  bytes[off + 1] = (value >> 8) & 0xff;
}

function encodePackedCoord(x: number, y: number, z: number): [number, number, number] {
  return [
    x & 0xff,
    ((x >> 8) & 0x03) | ((y & 0x3f) << 2),
    ((y >> 6) & 0x0f) | ((z & 0x0f) << 4)
  ];
}

function writeObjRecord(bytes: Uint8Array, index: number, args: {
  amount?: number;
  assocIndex?: number;
  frame?: number;
  status: number;
  type: number;
  x?: number;
  y?: number;
  z?: number;
}) {
  const off = 2 + (index * 8);
  bytes[off] = args.status & 0xff;
  if ((args.status & 0x18) !== 0) {
    writeU16LE(bytes, off + 1, args.assocIndex ?? 0);
    bytes[off + 3] = 0;
  } else {
    const [raw0, raw1, raw2] = encodePackedCoord(args.x ?? 0, args.y ?? 0, args.z ?? 0);
    bytes[off + 1] = raw0;
    bytes[off + 2] = raw1;
    bytes[off + 3] = raw2;
  }
  writeU16LE(bytes, off + 4, ((args.frame ?? 0) << 10) | (args.type & 0x3ff));
  writeU16LE(bytes, off + 6, args.amount ?? 0);
}

const baseTileMap = parseBaseTileMapRuntime(new Uint8Array([0x00, 0x02, 0x34, 0x12]));
assert.equal(baseTileMap.length, 0x400);
assert.equal(baseTileMap[0], 0x0200);
assert.equal(baseTileMap[1], 0x1234);
assert.equal(parseBaseTileMapRuntime(null)[0], 0);

const objblk = new Uint8Array(2 + (3 * 8));
writeU16LE(objblk, 0, 5);
writeObjRecord(objblk, 0, { status: 0, type: 10, frame: 2, amount: 7, x: 5, y: 6, z: 0 });
writeObjRecord(objblk, 1, { status: 0x10, type: 11, assocIndex: 0 });
writeObjRecord(objblk, 2, { status: 0, type: 12, x: 3, y: 4, z: 0 });
const objectBaseTiles = new Uint16Array(0x400);
objectBaseTiles[10] = 0x200;
objectBaseTiles[11] = 0x300;
objectBaseTiles[12] = 0x400;
const parsedObjblk = parseObjBlkRecordsRuntime(objblk, 0x2a, objectBaseTiles);
assert.equal(parsedObjblk.length, 2);
assert.equal(parsedObjblk[0].object_key, "a2ai000");
assert.equal(parsedObjblk[0].type, 10);
assert.equal(parsedObjblk[0].frame, 2);
assert.equal(parsedObjblk[0].tile_id, 0x202);
assert.equal(parsedObjblk[0].amount, 7);
assert.equal(parsedObjblk[0].x, 5);
assert.equal(parsedObjblk[0].y, 6);
assert.equal(parsedObjblk[0].assoc_child_count, 1);
assert.equal(parsedObjblk[0].assoc_child_0010_count, 1);
assert.equal(parsedObjblk[0].legacy_order, 2);
assert.equal(parsedObjblk[1].object_key, "a2ai002");
assert.equal(parsedObjblk[1].legacy_order, 1);
assert.deepEqual(parseObjBlkRecordsRuntime(new Uint8Array([0]), 0, objectBaseTiles), []);

const deltas = normalizeWorldObjectDeltas({
  schema_version: 1,
  removed: {
    a00i001: true,
    a00i002: false
  },
  moved: {
    a00i003: {
      x: 10,
      y: 11,
      z: 0,
      status: 0x10,
      holder_kind: "npc",
      holder_id: "avatar"
    }
  },
  spawned: [
    {
      object_key: "inv:a00i001:avatar:1",
      type: 88,
      frame: 1,
      tile_id: 0x220,
      x: 4,
      y: 5,
      z: 0
    }
  ],
  respawns: {
    a00i001: {
      due_at_ms: 2000,
      taken_at_ms: 1000,
      respawn_ms: 600000,
      policy: "default"
    },
    invalid: {
      due_at_ms: -1
    }
  }
});

assert.equal(deltas.schema_version, 1);
assert.deepEqual(deltas.removed, { a00i001: true });
assert.equal(deltas.moved.a00i003.x, 10);
assert.equal(deltas.spawned[0].object_key, "inv:a00i001:avatar:1");
assert.equal(deltas.spawned[0].type, 88);
assert.equal(deltas.respawns.a00i001.due_at_ms, 2000);
assert.equal(deltas.respawns.invalid, undefined);

const clampedAmountDeltas = normalizeWorldObjectDeltas({
  spawned: [{
    object_key: "inv:a00i001:avatar:amount-negative",
    amount: -1
  }, {
    object_key: "inv:a00i001:avatar:amount-fractional",
    amount: 17.9
  }, {
    object_key: "inv:a00i001:avatar:amount-oversized",
    amount: 0x1ffff
  }]
});
assert.deepEqual(clampedAmountDeltas.spawned.map((obj) => obj.amount), [0, 17, 0xffff]);

const malformedDeltaMaps = normalizeWorldObjectDeltas({
  removed: ["a00i001"],
  moved: [{ x: 9, y: 9, z: 0 }],
  respawns: [{ due_at_ms: 2000 }]
});
assert.deepEqual(malformedDeltaMaps.removed, {});
assert.deepEqual(malformedDeltaMaps.moved, {});
assert.deepEqual(malformedDeltaMaps.respawns, {});

const builtWorldState = buildWorldObjectStateRuntime({
  baseline: {
    source_dir: "/baseline",
    objects: [
      { object_key: "hidden", status: 0, x: 1, y: 1, z: 0, legacy_order: 2 },
      { object_key: "respawned", status: 0, x: 2, y: 2, z: 0, legacy_order: 3 },
      { object_key: "moved", status: 0, x: 3, y: 3, z: 0, legacy_order: 1 }
    ]
  },
  buildObjectAnchorIndex: (objects) => new Map([["all", objects]]),
  nowMs: 1000,
  rawDeltas: {
    removed: {
      hidden: true,
      respawned: true
    },
    moved: {
      moved: {
        x: 30,
        y: 31,
        z: 1,
        status: null,
        holder_kind: "npc",
        holder_id: "avatar",
        holder_key: "k"
      }
    },
    respawns: {
      respawned: {
        due_at_ms: 999,
        taken_at_ms: 1,
        respawn_ms: 10,
        policy: "default"
      }
    },
    spawned: [
      {
        object_key: "spawned",
        x: 9,
        y: 9,
        z: 0,
        status: 0,
        type: 88,
        frame: 0,
        tile_id: 0x200
      }
    ]
  },
  terrainType: new Uint8Array([1]),
  tileFlags: new Uint8Array([2]),
  typeWeights: new Uint8Array([3])
});
assert.deepEqual(builtWorldState.active.map((obj) => obj.object_key), ["spawned", "moved", "respawned"]);
assert.equal(builtWorldState.active[1].source_kind, "baseline_moved");
assert.equal(builtWorldState.active[1].x, 30);
assert.equal(builtWorldState.active[1].status, 0);
assert.equal(builtWorldState.active[2].source_kind, "baseline");
assert.equal(builtWorldState.active[0].source_kind, "spawned");
assert.equal(builtWorldState.activeByAnchor?.get("all")?.length, 3);
assert.equal(builtWorldState.tileFlags?.[0], 2);
assert.equal(builtWorldState.terrainType?.[0], 1);
assert.equal(builtWorldState.typeWeights?.[0], 3);

assert.equal(
  compareLegacyWorldObjectOrder(
    { object_key: "b", legacy_order: 2, status: 0, x: 0, y: 0, z: 0 },
    { object_key: "a", legacy_order: 1, status: 0, x: 0, y: 0, z: 0 }
  ) > 0,
  true
);

const state: WorldObjectStateContainer = {
  worldObjects: {
    baseline: {
      source_dir: "/runtime/savegame",
      loaded_at: "2026-01-01T00:00:00.000Z",
      files_loaded: 64,
      baseline_count: 2
    },
    active: [
      {
        object_key: "a00i003",
        source_kind: "baseline",
        source_area: 0,
        source_index: 3,
        x: 1,
        y: 2,
        z: 0,
        status: 0,
        holder_kind: "none"
      },
      {
        object_key: "inv:a00i001:avatar:1",
        source_kind: "spawned",
        x: 4,
        y: 5,
        z: 0,
        status: 0x10,
        holder_kind: "npc",
        holder_id: "avatar"
      }
    ],
    deltas
  }
};

assert.equal(findActiveObjectByKey(state, "a00i003")?.x, 1);
assert.equal(findActiveObjectByKey(state, "objblk:0:3")?.object_key, "a00i003");
persistPatchedObject(state, {
  object_key: "a00i003",
  source_kind: "baseline",
  x: 20,
  y: 21,
  z: 0,
  status: 0x10,
  holder_kind: "npc",
  holder_id: "avatar"
});
assert.equal(state.worldObjects.deltas.moved.a00i003.x, 20);

persistPatchedObject(state, {
  object_key: "inv:a00i001:avatar:1",
  source_kind: "spawned",
  x: 30,
  y: 31,
  z: 0,
  status: 0x10,
  holder_kind: "npc",
  holder_id: "avatar"
});
assert.equal(state.worldObjects.deltas.spawned[0].x, 30);

assert.deepEqual(spawnedWorldObjectDeltaFromObjectRuntime({
  object_key: "inv:a00i099:avatar:9",
  source_object_key: "",
  source_area: 1,
  source_index: 0x99,
  status: 0x10,
  shape_type: 0x113,
  amount: 2,
  type: 0x113,
  frame: 1,
  tile_id: 0x451,
  x: 40,
  y: 41,
  z: 0,
  holder_kind: "npc",
  holder_id: "avatar",
  holder_key: "",
  dropped_at_ms: 0,
  despawn_at_ms: 0
}), {
  object_key: "inv:a00i099:avatar:9",
  source_object_key: "a00i099",
  source_area: 1,
  source_index: 0x99,
  status: 0x10,
  shape_type: 0x113,
  amount: 2,
  type: 0x113,
  frame: 1,
  tile_id: 0x451,
  x: 40,
  y: 41,
  z: 0,
  holder_kind: "npc",
  holder_id: "avatar",
  holder_key: "",
  dropped_at_ms: 0,
  despawn_at_ms: 0
});

assert.equal(spawnedWorldObjectDeltaFromObjectRuntime({
  object_key: "inv:a00i099:avatar:amount-negative",
  source_area: 1,
  source_index: 0x99,
  status: 0x10,
  shape_type: 0x113,
  amount: -1,
  type: 0x113,
  frame: 1,
  tile_id: 0x451,
  x: 40,
  y: 41,
  z: 0,
  holder_kind: "npc",
  holder_id: "avatar",
  holder_key: ""
}).amount, 0);
assert.equal(spawnedWorldObjectDeltaFromObjectRuntime({
  object_key: "inv:a00i099:avatar:amount-oversized",
  source_area: 1,
  source_index: 0x99,
  status: 0x10,
  shape_type: 0x113,
  amount: 0x1ffff,
  type: 0x113,
  frame: 1,
  tile_id: 0x451,
  x: 40,
  y: 41,
  z: 0,
  holder_kind: "npc",
  holder_id: "avatar",
  holder_key: ""
}).amount, 0xffff);

const missingSpawnedDeltaState: WorldObjectStateContainer = {
  worldObjects: {
    baseline: {},
    active: [],
    deltas: normalizeWorldObjectDeltas({})
  }
};
persistPatchedObject(missingSpawnedDeltaState, {
  object_key: "inv:a00i099:avatar:9",
  source_kind: "spawned",
  source_area: 1,
  source_index: 0x99,
  status: 0,
  shape_type: 0x113,
  amount: 0,
  type: 0x113,
  frame: 1,
  tile_id: 0x451,
  x: 42,
  y: 43,
  z: 0,
  holder_kind: "none",
  holder_id: "",
  holder_key: "",
  dropped_at_ms: 1000,
  despawn_at_ms: 2000
});
assert.deepEqual(missingSpawnedDeltaState.worldObjects.deltas.spawned.map((obj) => ({
  object_key: obj.object_key,
  source_object_key: obj.source_object_key,
  x: obj.x,
  y: obj.y,
  dropped_at_ms: obj.dropped_at_ms,
  despawn_at_ms: obj.despawn_at_ms
})), [{
  object_key: "inv:a00i099:avatar:9",
  source_object_key: "a00i099",
  x: 42,
  y: 43,
  dropped_at_ms: 1000,
  despawn_at_ms: 2000
}]);

assert.deepEqual(worldObjectMeta(state, "savegame"), {
  baseline_dir: "savegame",
  source_dir: "/runtime/savegame",
  loaded_at: "2026-01-01T00:00:00.000Z",
  files_loaded: 64,
  baseline_count: 2,
  active_count: 2,
  delta_removed_count: 1,
  delta_moved_count: 1,
  delta_spawned_count: 1,
  hidden_objects: []
});

const hiddenMetaState: WorldObjectStateContainer = {
  worldObjects: {
    ...state.worldObjects,
    deltas: normalizeWorldObjectDeltas({
      ...state.worldObjects.deltas,
      removed: {
        a00i001: true,
        a00i003: true,
        a00i002: true
      },
      respawns: {
        a00i001: {
          due_at_ms: 1000 + 600000,
          taken_at_ms: 1000,
          respawn_ms: 600000,
          policy: "default"
        },
        a00i003: {
          due_at_ms: 1000 + 300000,
          taken_at_ms: 1000,
          respawn_ms: 300000,
          policy: "fast"
        },
        a00i002: {
          due_at_ms: 1000 + 300000,
          taken_at_ms: 1000,
          respawn_ms: 300000,
          policy: "fast"
        }
      }
    })
  }
};
assert.deepEqual(worldObjectMeta(hiddenMetaState, "savegame", 1000).hidden_objects.map((row) => ({
  object_key: row.object_key,
  respawn_ms: row.respawn_ms,
  policy: row.policy
})), [{
  object_key: "a00i002",
  respawn_ms: 300000,
  policy: "fast"
}, {
  object_key: "a00i003",
  respawn_ms: 300000,
  policy: "fast"
}, {
  object_key: "a00i001",
  respawn_ms: 600000,
  policy: "default"
}]);
assert.deepEqual(worldObjectMeta(hiddenMetaState, "savegame", 1000 + 600001).hidden_objects, []);

const cloneLifecycleBaseline = {
  source_dir: "/baseline",
  objects: [
    {
      object_key: "a00i010",
      source_area: 0,
      source_index: 0x10,
      source_kind: "baseline",
      status: 0,
      x: 10,
      y: 11,
      z: 0,
      legacy_order: 1
    }
  ]
};
const cloneLifecycleDeltas = {
  removed: {
    a00i010: true
  },
  respawns: {
    a00i010: {
      due_at_ms: 2000,
      taken_at_ms: 1000,
      respawn_ms: 1000,
      policy: "default"
    }
  },
  spawned: [{
    object_key: "inv:a00i010:avatar:1",
    source_object_key: "a00i010",
    source_area: 0,
    source_index: 0x10,
    status: 0x10,
    type: 0x123,
    frame: 0,
    tile_id: 0x345,
    x: 10,
    y: 11,
    z: 0,
    holder_kind: "npc",
    holder_id: "avatar",
    holder_key: ""
  }]
};
const hiddenParentState = buildWorldObjectStateRuntime({
  baseline: cloneLifecycleBaseline,
  buildObjectAnchorIndex: (objects) => new Map([["all", objects]]),
  nowMs: 1500,
  rawDeltas: cloneLifecycleDeltas,
  terrainType: new Uint8Array(),
  tileFlags: new Uint8Array()
});
assert.deepEqual(
  hiddenParentState.active.map((obj) => String(obj.object_key || "")),
  ["inv:a00i010:avatar:1"],
  "picked-up parent should hide while clone persists"
);
const respawnedParentState = buildWorldObjectStateRuntime({
  baseline: cloneLifecycleBaseline,
  buildObjectAnchorIndex: (objects) => new Map([["all", objects]]),
  nowMs: 2500,
  rawDeltas: cloneLifecycleDeltas,
  terrainType: new Uint8Array(),
  tileFlags: new Uint8Array()
});
assert.deepEqual(
  respawnedParentState.active.map((obj) => String(obj.object_key || "")).sort(),
  ["a00i010", "inv:a00i010:avatar:1"],
  "respawned parent should return without deleting existing clone"
);
assert.equal(respawnedParentState.active.find((obj) => obj.object_key === "a00i010")?.source_kind, "baseline");
assert.equal(respawnedParentState.active.find((obj) => obj.object_key === "inv:a00i010:avatar:1")?.source_kind, "spawned");
assert.equal(respawnedParentState.active.find((obj) => obj.object_key === "inv:a00i010:avatar:1")?.source_object_key, "a00i010");

const legacyCloneDeltas = normalizeWorldObjectDeltas({
  spawned: [{
    object_key: "inv:a00i010:avatar:2",
    source_object_key: "",
    source_area: 0,
    source_index: 0x10,
    status: 0x10,
    type: 0x123,
    frame: 0,
    tile_id: 0x345,
    x: 10,
    y: 11,
    z: 0,
    holder_kind: "npc",
    holder_id: "avatar",
    holder_key: ""
  }]
});
assert.equal(
  legacyCloneDeltas.spawned[0]?.source_object_key,
  "a00i010",
  "legacy inventory clone records should recover the parent object key from inv:<parent>:... ids"
);

const corruptedCloneIdentityState = buildWorldObjectStateRuntime({
  baseline: {
    objects: [{
      object_key: "a00i020",
      source_area: 0,
      source_index: 0x20,
      shape_type: 0,
      type: 0x132,
      frame: 1,
      tile_id: 0x470,
      status: 0,
      x: 20,
      y: 21,
      z: 0
    }]
  },
  buildObjectAnchorIndex: (objects) => new Map([["all", objects]]),
  nowMs: 2500,
  rawDeltas: {
    spawned: [{
      object_key: "inv:a00i020:avatar:3",
      source_area: 0,
      source_index: 0x20,
      status: 0x10,
      type: 0x0e8,
      frame: 0,
      tile_id: 0x357,
      x: 20,
      y: 21,
      z: 0,
      holder_kind: "npc",
      holder_id: "avatar"
    }]
  },
  terrainType: new Uint8Array(),
  tileFlags: new Uint8Array()
});
const repairedClone = corruptedCloneIdentityState.deltas.spawned.find((obj) => obj.object_key === "inv:a00i020:avatar:3");
assert.equal(repairedClone?.source_object_key, "a00i020");
assert.equal(repairedClone?.type, 0x132);
assert.equal(repairedClone?.frame, 1);
assert.equal(repairedClone?.tile_id, 0x470);

const droppedCloneBeforeDespawnState = buildWorldObjectStateRuntime({
  baseline: { objects: [] },
  buildObjectAnchorIndex: (objects) => new Map([["all", objects]]),
  nowMs: 1500,
  rawDeltas: {
    spawned: [{
      object_key: "inv:a00i020:avatar:4",
      source_object_key: "a00i020",
      source_area: 0,
      source_index: 0x20,
      status: 0,
      type: 0x132,
      frame: 1,
      tile_id: 0x470,
      x: 20,
      y: 21,
      z: 0,
      holder_kind: "none",
      holder_id: "",
      holder_key: "",
      dropped_at_ms: 1000,
      despawn_at_ms: 2000
    }]
  },
  terrainType: new Uint8Array(),
  tileFlags: new Uint8Array()
});
assert.equal(droppedCloneBeforeDespawnState.active.some((obj) => obj.object_key === "inv:a00i020:avatar:4"), true);
assert.equal(droppedCloneBeforeDespawnState.deltas.spawned.length, 1);

const droppedCloneAfterDespawnState = buildWorldObjectStateRuntime({
  baseline: { objects: [] },
  buildObjectAnchorIndex: (objects) => new Map([["all", objects]]),
  nowMs: 2500,
  rawDeltas: droppedCloneBeforeDespawnState.deltas,
  terrainType: new Uint8Array(),
  tileFlags: new Uint8Array()
});
assert.equal(droppedCloneAfterDespawnState.active.some((obj) => obj.object_key === "inv:a00i020:avatar:4"), false);
assert.equal(
  droppedCloneAfterDespawnState.deltas.spawned.length,
  1,
  "state rebuild should hide but not erase expired clones before lifecycle expiration persists cleanup"
);

const legacyLooseCloneTimerState = buildWorldObjectStateRuntime({
  baseline: { objects: [] },
  buildObjectAnchorIndex: (objects) => new Map([["all", objects]]),
  nowMs: 3000,
  rawDeltas: {
    spawned: [{
      object_key: "inv:a00i020:avatar:5",
      source_object_key: "a00i020",
      source_area: 0,
      source_index: 0x20,
      status: 0,
      type: 0x132,
      frame: 1,
      tile_id: 0x470,
      x: 20,
      y: 21,
      z: 0,
      holder_kind: "none",
      holder_id: "",
      holder_key: ""
    }, {
      object_key: "inv:a00i020:avatar:6",
      source_object_key: "a00i020",
      source_area: 0,
      source_index: 0x20,
      status: 0x10,
      type: 0x132,
      frame: 1,
      tile_id: 0x470,
      x: 20,
      y: 21,
      z: 0,
      holder_kind: "npc",
      holder_id: "avatar",
      holder_key: ""
    }]
  },
  terrainType: new Uint8Array(),
  tileFlags: new Uint8Array()
});
const migratedLooseClone = legacyLooseCloneTimerState.deltas.spawned.find((obj) => obj.object_key === "inv:a00i020:avatar:5");
const heldClone = legacyLooseCloneTimerState.deltas.spawned.find((obj) => obj.object_key === "inv:a00i020:avatar:6");
assert.equal(migratedLooseClone?.dropped_at_ms, 3000);
assert.equal(migratedLooseClone?.despawn_at_ms, 603000);
assert.equal(heldClone?.dropped_at_ms, 0);
assert.equal(heldClone?.despawn_at_ms, 0);
assert.deepEqual(inventorySafetyIssuesForSpawnedWorldObjectsRuntime(legacyLooseCloneTimerState.deltas.spawned), []);
assert.deepEqual(inventorySafetyIssuesForSpawnedWorldObjectsRuntime([{
  object_key: "a00i020",
  source_object_key: "a00i020",
  source_area: 0,
  source_index: 0x20,
  status: 0x10,
  shape_type: 0x132,
  amount: 0,
  type: 0x132,
  frame: 1,
  tile_id: 0x470,
  x: 20,
  y: 21,
  z: 0,
  holder_kind: "none",
  holder_id: "",
  holder_key: "",
  dropped_at_ms: 3000,
  despawn_at_ms: 603000
}]).map((issue) => issue.code), [
  "held_inventory_key_not_clone",
  "held_inventory_aliases_source",
  "held_inventory_missing_holder",
  "held_inventory_has_drop_timer"
]);

// C_27A1_09A1 container search: FindInv order, traps stay, nested contents stay nested.
const inChest = (key: string, index: number, type: number, amount = 0) => ({
  object_key: key, source_index: index, status: 0x08, type, amount, x: 0, y: 0, z: 0,
  holder_kind: "object" as const, holder_id: "chest", holder_key: "chest"
});
const searchBaseline = {
  objects: [
    { object_key: "chest", source_index: 1, status: 0, type: 0x062, frame: 1, x: 40, y: 41, z: 2 },
    inChest("bread", 5, 0x080, 2),
    inChest("trap", 2, 0x151, 0x1600),
    inChest("bag", 3, 0x0bc),
    { ...inChest("ring", 4, 0x0fc), holder_id: "bag", holder_key: "bag" },
    inChest("other", 6, 0x150)
  ]
};
const searchWorld = {
  worldObjects: buildWorldObjectStateRuntime({
    baseline: searchBaseline,
    buildObjectAnchorIndex: () => new Map(),
    nowMs: 0,
    rawDeltas: null,
    terrainType: new Uint8Array(0),
    tileFlags: new Uint8Array(0)
  })
} as WorldObjectStateContainer;
const searchChest = findActiveObjectByKey(searchWorld, "chest");
assert.ok(searchChest);
assert.deepEqual(
  containedObjectsInFindInvOrderRuntime(searchWorld, searchChest).map((obj) => obj.object_key),
  ["trap", "bag", "bread", "other"],
  "direct contents in Link order"
);
assert.equal(containerHasTrapRuntime(searchWorld, searchChest), true, "OBJ_151 with quality SPELL_16");
assert.equal(containerHasTrapRuntime(searchWorld, findActiveObjectByKey(searchWorld, "bag")!), false);
const spilledContents = spillContainerContentsRuntime(searchWorld, searchChest);
assert.deepEqual(spilledContents.map((obj) => obj.object_key), ["bag", "bread"], "OBJ_150 and OBJ_151 stay inside");
for (const obj of spilledContents) {
  assert.deepEqual([obj.x, obj.y, obj.z, obj.status, obj.holder_kind, obj.holder_key], [40, 41, 2, 0, "none", ""]);
}
assert.equal(findActiveObjectByKey(searchWorld, "ring")?.holder_key, "bag", "nested contents stay in the bag");
assert.equal(findActiveObjectByKey(searchWorld, "trap")?.holder_key, "chest");
// A moved baseline object that now has no holder must not regain its baseline holder on reload.
const reloadedSearch = buildWorldObjectStateRuntime({
  baseline: searchBaseline,
  buildObjectAnchorIndex: () => new Map(),
  nowMs: 0,
  rawDeltas: searchWorld.worldObjects.deltas,
  terrainType: new Uint8Array(0),
  tileFlags: new Uint8Array(0)
});
const reloadedBread = reloadedSearch.active.find((obj) => obj.object_key === "bread");
assert.deepEqual([reloadedBread?.x, reloadedBread?.holder_kind, reloadedBread?.holder_key], [40, "none", ""]);

// Look's search (C_27A1_09A1 from C_27A1_0C67): secret doors, ignorable tiles, closed containers.
const lookTileFlags = new Uint8Array(0x800);
lookTileFlags[0x300] = 0x10; // an ignorable rug
const lookTerrain = new Uint8Array(0x800);
lookTerrain[0x301] = 0x08; // a terrain-damage tile (fire field)
const onFloor = (key: string, type: number, tile: number, x: number, extra: Record<string, unknown> = {}) => ({
  object_key: key, source_index: x, status: 0, type, frame: 0, tile_id: tile, x, y: 7, z: 0, ...extra
});
const inside = (key: string, holder: string, index: number, type: number) => ({
  object_key: key, source_index: index, status: 0x08, type, amount: 1, x: 0, y: 0, z: 0, tile_id: 0x200,
  holder_kind: "object" as const, holder_id: holder, holder_key: holder
});
const lookWorld = {
  worldObjects: buildWorldObjectStateRuntime({
    baseline: {
      objects: [
        onFloor("secret", 0x14e, 0x4e4, 1),
        onFloor("rug", 0x0ae, 0x300, 2),
        onFloor("sack", 0x0bc, 0x302, 2),
        inside("apple", "sack", 100, 0x080),
        inside("pouch", "sack", 101, 0x0bc),
        inside("gem", "pouch", 102, 0x04d),
        onFloor("chest", 0x062, 0x303, 3, { frame: 1 }),
        inside("coin", "chest", 103, 0x058),
        onFloor("fire", 0x13b, 0x301, 4),
        inside("ash", "fire", 104, 0x080),
        onFloor("book", 0x039, 0x304, 5),
        inside("page", "book", 105, 0x080)
      ]
    },
    buildObjectAnchorIndex,
    nowMs: 0,
    rawDeltas: null,
    terrainType: lookTerrain,
    tileFlags: lookTileFlags
  })
} as WorldObjectStateContainer;
const lookAt = (key: string) => {
  const obj = findActiveObjectByKey(lookWorld, key);
  assert.ok(obj, key);
  return obj;
};
assert.deepEqual(containedObjectsDeepRuntime(lookWorld, lookAt("sack")).map((obj) => obj.object_key), ["apple", "pouch", "gem"], "Encumbrance counts nested contents");
assert.deepEqual(lookSearchWorldObjectRuntime(lookWorld, lookAt("secret")), { secretDoor: true, found: [] });
assert.equal(lookAt("secret").frame, 1, "the secret door is revealed");
assert.deepEqual(lookSearchWorldObjectRuntime(lookWorld, lookAt("secret")), { secretDoor: false, found: [] }, "a revealed door finds nothing");
assert.equal(lookAt("secret").frame, 1);
const underRug = lookSearchWorldObjectRuntime(lookWorld, lookAt("rug"));
assert.deepEqual(underRug?.found.map((obj) => obj.object_key), ["apple", "pouch"], "an ignorable object searches what lies with it (C_27A1_0919)");
assert.equal(lookAt("gem").holder_key, "pouch");
assert.deepEqual(lookSearchWorldObjectRuntime(lookWorld, lookAt("chest")), { secretDoor: false, found: [] }, "a closed chest keeps its contents");
assert.equal(lookAt("coin").holder_key, "chest");
assert.equal(lookSearchWorldObjectRuntime(lookWorld, lookAt("fire")), null, "terrain-damage tiles are not searched");
assert.equal(lookSearchWorldObjectRuntime(lookWorld, lookAt("book")), null, "spellbooks are not searched");
assert.equal(lookAt("page").holder_key, "book");

// Lock picks (QuanType 2): SetQuan writes only the quantity byte, and the last one is deleted.
const pickWorld = {
  worldObjects: buildWorldObjectStateRuntime({
    baseline: { objects: [
      { object_key: "picks", source_index: 1, status: 0, type: 0x03f, frame: 0, amount: 0x0703, x: 10, y: 11, z: 0 },
      { object_key: "pick", source_index: 2, status: 0, type: 0x03f, frame: 0, amount: 1, x: 12, y: 11, z: 0 }
    ] },
    buildObjectAnchorIndex: () => new Map(),
    nowMs: 0,
    rawDeltas: null,
    terrainType: new Uint8Array(0),
    tileFlags: new Uint8Array(0)
  })
} as WorldObjectStateContainer;
const picks = findActiveObjectByKey(pickWorld, "picks")!;
assert.equal(consumeOneOfStackRuntime(pickWorld, picks), true);
assert.equal(picks.amount, 0x0702, "the quality byte stays");
assert.equal(pickWorld.worldObjects.deltas.moved.picks?.amount, 0x0702, "the new amount persists");
const reloadedPicks = buildWorldObjectStateRuntime({
  baseline: { objects: [{ object_key: "picks", source_index: 1, status: 0, type: 0x03f, frame: 0, amount: 0x0703, x: 10, y: 11, z: 0 }] },
  buildObjectAnchorIndex: () => new Map(),
  nowMs: 0,
  rawDeltas: JSON.parse(JSON.stringify(pickWorld.worldObjects.deltas)),
  terrainType: new Uint8Array(0),
  tileFlags: new Uint8Array(0)
});
assert.equal(reloadedPicks.active.find((obj) => obj.object_key === "picks")?.amount, 0x0702, "amount survives a reload");
const lastPick = findActiveObjectByKey(pickWorld, "pick")!;
assert.equal(consumeOneOfStackRuntime(pickWorld, lastPick), false, "the last pick is deleted");
assert.equal(findActiveObjectByKey(pickWorld, "pick"), null);
assert.equal(pickWorld.worldObjects.deltas.removed.pick, true, "a baseline object stays removed");
deleteWorldObjectRuntime(pickWorld, picks);
assert.equal(pickWorld.worldObjects.deltas.moved.picks, undefined, "a deleted object leaves no moved delta");

// Food (C_27A1_5F43): SubQuan only for a counted type with more than one; anything else is deleted.
const foodWorld = {
  worldObjects: buildWorldObjectStateRuntime({
    baseline: { objects: [
      { object_key: "loaves", source_index: 1, status: 0, type: 0x080, frame: 0, amount: 0x0003, x: 10, y: 11, z: 0 },
      { object_key: "ham", source_index: 2, status: 0, type: 0x084, frame: 0, amount: 0x0005, x: 11, y: 11, z: 0 },
      { object_key: "loaf", source_index: 3, status: 0, type: 0x080, frame: 0, amount: 0x0001, x: 12, y: 11, z: 0 }
    ] },
    buildObjectAnchorIndex: () => new Map(),
    nowMs: 0,
    rawDeltas: null,
    terrainType: new Uint8Array(0),
    tileFlags: new Uint8Array(0)
  })
} as WorldObjectStateContainer;
const loaves = findActiveObjectByKey(foodWorld, "loaves")!;
assert.equal(useUpOneRuntime(foodWorld, loaves), true);
assert.equal(loaves.amount, 0x0002, "a counted stack loses one");
assert.equal(useUpOneRuntime(foodWorld, findActiveObjectByKey(foodWorld, "ham")!), false, "an uncounted type is deleted whatever its amount");
assert.equal(findActiveObjectByKey(foodWorld, "ham"), null);
assert.equal(useUpOneRuntime(foodWorld, findActiveObjectByKey(foodWorld, "loaf")!), false, "the last of a stack is deleted");
assert.equal(foodWorld.worldObjects.deltas.removed.loaf, true);

// The beehive (SetType) and churn/well (GiveObj) keep their results across a reload.
const baseTiles = new Uint16Array(0x400);
baseTiles[0x0b7] = 700; baseTiles[0x0b8] = 710; baseTiles[0x060] = 400;
const hiveWorld = {
  worldObjects: buildWorldObjectStateRuntime({
    baseline: { objects: [{ object_key: "jar", source_index: 1, status: 0, type: 0x0b7, frame: 0, amount: 0, x: 10, y: 11, z: 0 }] },
    buildObjectAnchorIndex: () => new Map(), nowMs: 0, rawDeltas: null,
    terrainType: new Uint8Array(0), tileFlags: new Uint8Array(0)
  })
} as WorldObjectStateContainer;
persistObjectTypeRuntime(hiveWorld, findActiveObjectByKey(hiveWorld, "jar")!, 0x0b8, baseTiles);
const butter = giveInventoryObjectRuntime(hiveWorld, { characterId: "c1", type: 0x060, objectKey: "inv:butter", baseTiles });
assert.deepEqual([butter.holder_kind, butter.holder_id, butter.tile_id, butter.amount], ["npc", "c1", 400, 1]);
const reloadedHive = buildWorldObjectStateRuntime({
  baseline: { objects: [{ object_key: "jar", source_index: 1, status: 0, type: 0x0b7, frame: 0, amount: 0, x: 10, y: 11, z: 0 }] },
  buildObjectAnchorIndex: () => new Map(), nowMs: 0,
  rawDeltas: JSON.parse(JSON.stringify(hiveWorld.worldObjects.deltas)),
  terrainType: new Uint8Array(0), tileFlags: new Uint8Array(0)
});
const reloadedJar = reloadedHive.active.find((obj) => obj.object_key === "jar");
assert.deepEqual([reloadedJar?.type, reloadedJar?.tile_id], [0x0b8, 710], "the new type survives a reload");
const reloadedButter = reloadedHive.active.find((obj) => obj.object_key === "inv:butter");
assert.deepEqual([reloadedButter?.type, reloadedButter?.holder_kind, reloadedButter?.holder_id], [0x060, "npc", "c1"], "a given object survives a reload");

// GiveObj of a counted type (meat, QuanType 2) adds to the first carried quality-0 stack below 0x90.
const meat = (key: string, amount: number, status = 0x01 | OBJ_COORD_USE_INVEN) => ({ object_key: key, source_index: 1, status, type: 0x081, frame: 0, amount, x: 0, y: 0, z: 0 });
const pantry = {
  worldObjects: buildWorldObjectStateRuntime({
    baseline: { objects: [] }, buildObjectAnchorIndex: () => new Map(), nowMs: 0, rawDeltas: null,
    terrainType: new Uint8Array(0), tileFlags: new Uint8Array(0)
  })
} as WorldObjectStateContainer;
const held = (obj: ReturnType<typeof meat>) => Object.assign(obj, { holder_kind: "npc", holder_id: "c1", holder_key: "", coord_use: obj.status & OBJ_COORD_USE_MASK }) as unknown as WorldObject;
const blessed = held(meat("blessed", 0x0105));
const full = held(meat("full", 0x90));
const ready = held(meat("ready", 3, 0x01 | OBJ_COORD_USE_EQUIP));
const plain = held(meat("plain", 4));
pantry.worldObjects.active.push(blessed, full, ready, plain);
const overflow = giveInventoryObjectRuntime(pantry, { characterId: "c1", type: 0x081, objectKey: "inv:meat", baseTiles });
assert.equal(full.amount, 0x90, "the first quality-0 stack is the one found, and a full one stays at 0x90");
assert.deepEqual([overflow.object_key, overflow.amount, pantry.worldObjects.active.at(-1)], ["inv:meat", 1, overflow], "the portion goes on a new stack");
pantry.worldObjects.active.splice(pantry.worldObjects.active.indexOf(full), 1);
pantry.worldObjects.active.pop();
assert.equal(giveInventoryObjectRuntime(pantry, { characterId: "c1", type: 0x081, objectKey: "inv:meat2", baseTiles }), plain, "readied food and a stack of quality 1 are passed over");
assert.deepEqual([plain.amount, blessed.amount, ready.amount], [5, 0x0105, 3]);

// A later move keeps a type, frame or amount persisted earlier.
const movedJar = findActiveObjectByKey(hiveWorld, "jar")!;
movedJar.x = 12;
persistPatchedObject(hiveWorld, movedJar);
const reloadedMovedJar = buildWorldObjectStateRuntime({
  baseline: { objects: [{ object_key: "jar", source_index: 1, status: 0, type: 0x0b7, frame: 0, amount: 0, x: 10, y: 11, z: 0 }] },
  buildObjectAnchorIndex: () => new Map(), nowMs: 0,
  rawDeltas: JSON.parse(JSON.stringify(hiveWorld.worldObjects.deltas)),
  terrainType: new Uint8Array(0), tileFlags: new Uint8Array(0)
}).active.find((obj) => obj.object_key === "jar");
assert.deepEqual([reloadedMovedJar?.x, reloadedMovedJar?.type, reloadedMovedJar?.tile_id], [12, 0x0b8, 710], "moving does not undo SetType");

// A lever's AddObj puts a lasting barrier on the map; deleting it again leaves no trace.
baseTiles[0x136] = 900;
const gate = spawnMapObjectRuntime(hiveWorld, { type: 0x136, frame: 3, x: 20, y: 21, z: 0, objectKey: "mech:gate", baseTiles });
assert.deepEqual(
  [gate.status, gate.shape_type, gate.tile_id, gate.amount, gate.holder_kind],
  [0, 0x136 | (3 << 10), 903, 0, "none"]
);
const reloadedGate = buildWorldObjectStateRuntime({
  baseline: { objects: [] }, buildObjectAnchorIndex: () => new Map(), nowMs: 10 ** 12,
  rawDeltas: JSON.parse(JSON.stringify(hiveWorld.worldObjects.deltas)),
  terrainType: new Uint8Array(0), tileFlags: new Uint8Array(0)
}).active.find((obj) => obj.object_key === "mech:gate");
assert.deepEqual([reloadedGate?.x, reloadedGate?.y, reloadedGate?.frame, reloadedGate?.despawn_at_ms], [20, 21, 3, 0], "a spawned barrier never despawns");
deleteWorldObjectRuntime(hiveWorld, gate);
assert.equal(hiveWorld.worldObjects.deltas.spawned.some((row) => row.object_key === "mech:gate"), false);

console.log("world_object_state_runtime_test: ok");
