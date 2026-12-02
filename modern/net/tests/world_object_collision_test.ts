import assert from "node:assert/strict";
import { OBJ_COORD_USE_LOCXYZ } from "../../common/u6_object_constants.ts";
import {
  buildObjectAnchorIndex,
  canNpcStepInto,
  canAvatarStepInto,
  npcDoorFrameRuntime,
  objectBlocksCell,
  objectFootprintCells
} from "../world_object_collision.ts";
import type { WorldObject, WorldObjectRuntimeState } from "../world_object_types.ts";

const flags = new Uint8Array(0x800);
flags[0x220] = 0x80;

assert.deepEqual(
  objectFootprintCells({ x: 10, y: 20, z: 0, tile_id: 0x220 }, flags),
  [
    { x: 10, y: 20, z: 0, tile_id: 0x220 },
    { x: 9, y: 20, z: 0, tile_id: 0x21f }
  ]
);

const bed: WorldObject = {
  object_key: "a00i001",
  coord_use: OBJ_COORD_USE_LOCXYZ,
  type: 0x0a3,
  frame: 0,
  tile_id: 0x200,
  x: 30,
  y: 40,
  z: 0
};
assert.equal(objectBlocksCell(bed, 30, 40, 0, flags), true);
assert.equal(objectBlocksCell(bed, 31, 40, 0, flags), false);
assert.equal(objectBlocksCell({ ...bed, status: 0x10 }, 30, 40, 0, flags), false, "held clones cannot retain stale world collision");
assert.equal(objectBlocksCell({ ...bed, coord_use: 0x10, status: 0 }, 30, 40, 0, flags), true, "dropped objects use their authoritative status");

const table: WorldObject = {
  object_key: "a00i002",
  coord_use: OBJ_COORD_USE_LOCXYZ,
  type: 0x0fa,
  frame: 0,
  tile_id: 0x300,
  x: 50,
  y: 60,
  z: 0
};
assert.equal(objectBlocksCell(table, 50, 60, 0, flags), true, "tables must block scheduled NPC pathing");

// C_1E0F_000F: a human NPC passes a door that is not locked; the Avatar and other walkers do not.
const door: WorldObject = { object_key: "a00i003", coord_use: OBJ_COORD_USE_LOCXYZ, type: 0x12a, frame: 5, tile_id: 0x400, x: 70, y: 80, z: 0 };
assert.equal(objectBlocksCell(door, 70, 80, 0, flags), true, "a closed door blocks");
assert.equal(objectBlocksCell(door, 70, 80, 0, flags, { opensDoors: true }), false, "a human NPC passes a closed door");
assert.equal(objectBlocksCell({ ...door, frame: 9 }, 70, 80, 0, flags, { opensDoors: true }), true, "but not a locked one");
assert.equal(objectBlocksCell({ ...door, type: 0x116, frame: 0 }, 70, 80, 0, flags, { opensDoors: true }), false, "a human NPC walks into a passthrough");
assert.equal(objectBlocksCell({ ...door, type: 0x14e, frame: 0 }, 70, 80, 0, flags, { opensDoors: true }), true, "nor a secret door");
// C_1E0F_2001 keeps the facing in the low two bits.
assert.equal(npcDoorFrameRuntime(5, false), 1);
assert.equal(npcDoorFrameRuntime(1, true), 5);
assert.equal(npcDoorFrameRuntime(2, true), 6);

const state: WorldObjectRuntimeState = {
  mapRuntime: {
    tileAt: () => 0x001
  },
  worldObjects: {
    terrainType: new Uint8Array(0x800),
    tileFlags: flags,
    active: [bed, table],
    activeByAnchor: buildObjectAnchorIndex([bed, table]),
    deltas: {
      schema_version: 1,
      removed: {},
      moved: {},
      spawned: [],
      respawns: {}
    }
  }
};
assert.equal(canNpcStepInto(state, { to_x: 30, to_y: 40, to_z: 0 }), false);
assert.equal(canNpcStepInto(state, { to_x: 31, to_y: 40, to_z: 0 }), true);
assert.equal(canNpcStepInto(state, { to_x: 50, to_y: 60, to_z: 0 }), false, "NPCs must not walk over tables");

assert.ok(state.worldObjects?.terrainType);
state.worldObjects.terrainType[0x001] = 0x04;
assert.equal(canNpcStepInto(state, { to_x: 31, to_y: 40, to_z: 0 }), false);

console.log("world_object_collision_test: ok");

// C_1E0F_000F: a door's tiles carry TERRAIN_FLAG_02 while closed; open, the doorway's tile does not, the lintel above still does.
const castleDoor = { object_key: "door", type: 0x129, frame: 7, status: 0, x: 311, y: 360, z: 0, tile_id: 1031 };
const castleFrame = { ...castleDoor, object_key: "frame", type: 0x12d, frame: 3, tile_id: 1091 };
const terrain = state.worldObjects.terrainType;
terrain[1] = 0;
flags[1031] = 0x40; flags[1027] = 0x40; flags[1091] = 0x40;
terrain[1031] = 0x06; terrain[1030] = 0x02; terrain[1027] = 0; terrain[1026] = 0x02; terrain[1091] = 0; terrain[1090] = 0x02;
state.worldObjects.active = [castleDoor, castleFrame];
state.worldObjects.activeByAnchor = buildObjectAnchorIndex(state.worldObjects.active);
assert.equal(canAvatarStepInto(state, { to_x: 311, to_y: 360, to_z: 0 }), false, "a closed door");
castleDoor.frame = 3; castleDoor.tile_id = 1027;
assert.equal(canAvatarStepInto(state, { to_x: 311, to_y: 360, to_z: 0 }), true, "an open door and its frame");
assert.equal(canAvatarStepInto(state, { to_x: 311, to_y: 359, to_z: 0 }), false, "the lintel above");
// A bed (tiles without TERRAIN_FLAG_02) does not stop the avatar.
state.worldObjects.active = [bed];
state.worldObjects.activeByAnchor = buildObjectAnchorIndex(state.worldObjects.active);
assert.equal(canAvatarStepInto(state, { to_x: 30, to_y: 40, to_z: 0 }), true, "a bed");
terrain[1] = 0x06;
assert.equal(canAvatarStepInto(state, { to_x: 310, to_y: 360, to_z: 0 }), false, "walls still block the avatar");

// C_1E0F_000F: water (TERRAIN_FLAG_02) stops walkers; a lowered drawbridge tile (IsTileBr) carries them across.
state.worldObjects.terrainType[1] = 0x13;
assert.equal(canAvatarStepInto(state, { to_x: 400, to_y: 400, to_z: 0 }), false, "water blocks the avatar");
assert.equal(canNpcStepInto(state, { to_x: 400, to_y: 400, to_z: 0 }), false, "water blocks NPCs");
const deck = { object_key: "deck", type: 0x10d, frame: 4, status: 0, x: 400, y: 400, z: 0, tile_id: 0x396 };
state.worldObjects.tileFlags2 = new Uint8Array(0x800);
state.worldObjects.tileFlags2[0x396] = 0x64;
state.worldObjects.active = [deck];
state.worldObjects.activeByAnchor = buildObjectAnchorIndex(state.worldObjects.active);
assert.equal(canAvatarStepInto(state, { to_x: 400, to_y: 400, to_z: 0 }), true, "a lowered drawbridge carries the avatar");
assert.equal(canNpcStepInto(state, { to_x: 400, to_y: 400, to_z: 0 }), true, "and NPCs");
assert.equal(canAvatarStepInto(state, { to_x: 401, to_y: 400, to_z: 0 }), false, "only where it lies");
