import assert from "node:assert/strict";
import { isBlockedAtRuntime } from "../sim/collision_runtime.ts";
import type { ObjectFootprintTileRuntime } from "../sim/object_footprint_runtime.ts";

type TestObject = { renderable?: boolean; type: number; tiles?: readonly ObjectFootprintTileRuntime[] };

/** C_1E0F_000F for a walker: TERRAIN_FLAG_02 on the ground or on an object tile over the cell stops it. */
function deps(overrides: {
  entities?: { id: number; x: number; y: number; z: number }[];
  mapTile?: number;
  objectsAt?: (x: number, y: number, z: number) => readonly TestObject[];
  terrain?: (tileId: number) => number;
  tileFlags2?: (tileId: number) => number;
} = {}) {
  return {
    avatarEntityId: 1,
    entities: overrides.entities ?? [],
    mapTileAt: () => overrides.mapTile ?? 0x001,
    objectFootprintTiles: (obj: TestObject) => obj.tiles ?? [{ x: 10, y: 20, tileId: 0x400 }],
    objectsAt: overrides.objectsAt ?? null,
    terrainFlagsForTile: overrides.terrain ?? (() => 0),
    tileFlags2ForTile: overrides.tileFlags2 ?? null
  };
}
const on = (objs: readonly TestObject[], ax = 10, ay = 20) => (x: number, y: number) => (x === ax && y === ay ? objs : []);

assert.equal(isBlockedAtRuntime(10, 20, 0, deps()), false, "open ground");
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({ terrain: () => 0x13 })), true, "water stops walkers");
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({ terrain: () => 0x04 })), false, "TERRAIN_FLAG_04 stops only fliers");

// Objects: only their tile's TERRAIN_FLAG_02 stops a walker; a bed or a fireplace does not.
const wallTerrain = (tile: number) => (tile === 0x400 ? 0x02 : 0);
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({ objectsAt: on([{ type: 0x129 }]), terrain: wallTerrain })), true, "a closed door's tile");
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({ objectsAt: on([{ type: 0x0a3, tiles: [{ x: 10, y: 20, tileId: 0x2c1 }] }]), terrain: wallTerrain })), false, "a bed");
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({ objectsAt: on([{ type: 0x129, renderable: false }]), terrain: wallTerrain })), false, "an object not shown is not there");
// A double-width object anchored to the east covers the cell with its other tile.
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({
  objectsAt: on([{ type: 0x100, tiles: [{ x: 11, y: 20, tileId: 0x3ff }, { x: 10, y: 20, tileId: 0x400 }] }], 11, 20), terrain: wallTerrain
})), true, "covered from beside");

// IsTileBr: a lowered drawbridge or a cave mouth carries a walker over impassable ground.
const bridge = (tile: number) => (tile === 0x393 ? 0x04 : tile === 0x394 ? 0x14 : 0);
const water = (tile: number) => (tile === 0x001 ? 0x13 : tile === 0x400 ? 0x02 : 0);
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({
  terrain: water, objectsAt: on([{ type: 0x10d, tiles: [{ x: 10, y: 20, tileId: 0x393 }] }]), tileFlags2: bridge
})), false, "a lowered drawbridge over water");
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({
  terrain: water, objectsAt: on([{ type: 0x10d, tiles: [{ x: 10, y: 20, tileId: 0x399 }] }]), tileFlags2: bridge
})), true, "a raised one is no bridge");
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({
  terrain: water, objectsAt: on([{ type: 0x10d, tiles: [{ x: 10, y: 20, tileId: 0x393 }] }, { type: 0x129 }]), tileFlags2: bridge
})), false, "a bridge ends the search: what lies under it does not count");
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({
  terrain: water, objectsAt: on([{ type: 0x10d, tiles: [{ x: 10, y: 20, tileId: 0x394 }] }, { type: 0x129 }]), tileFlags2: bridge
})), true, "unless it is IsTileIg");

assert.equal(isBlockedAtRuntime(10, 20, 0, deps({ entities: [{ id: 2, x: 10, y: 20, z: 0 }] })), true, "another creature");
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({ entities: [{ id: 1, x: 10, y: 20, z: 0 }] })), false, "the avatar itself");
assert.equal(isBlockedAtRuntime(10, 20, 0, deps({ entities: [{ id: 2, x: 10, y: 20, z: 1 }] })), false, "on another level");

// A skiff or raft floats on TERRAIN_FLAG_01 and over objects that are water too or IsTileIg.
const boat = (o: Parameters<typeof deps>[0]) => ({ ...deps(o), mover: "boat" as const });
const sea = (tile: number) => (tile === 0x001 ? 0x01 : tile === 0x400 ? 0x02 : 0);
assert.equal(isBlockedAtRuntime(10, 20, 0, boat({ terrain: sea })), false, "water floats a boat");
assert.equal(isBlockedAtRuntime(10, 20, 0, boat({ terrain: () => 0 })), true, "land stops a boat");
assert.equal(isBlockedAtRuntime(10, 20, 0, boat({ terrain: sea, objectsAt: on([{ type: 1 }]) })), true, "an object on the water");
assert.equal(isBlockedAtRuntime(10, 20, 0, boat({ terrain: sea, objectsAt: on([{ type: 1 }]), tileFlags2: () => 0x10 })), false, "an ignored tile");
assert.equal(isBlockedAtRuntime(10, 20, 0, boat({ terrain: sea, entities: [{ id: 2, x: 10, y: 20, z: 0 }] })), true, "a creature in the way");

// The balloon flies over what lacks TERRAIN_FLAG_04, and being 2×2 is stopped
// by a double-wide or double-high object anchored on the cell.
const balloon = (o: Parameters<typeof deps>[0], flags1: (tile: number) => number = () => 0) =>
  ({ ...deps(o), mover: "balloon" as const, tileFlags1ForTile: flags1 });
assert.equal(isBlockedAtRuntime(10, 20, 0, balloon({ terrain: () => 0x13 })), false, "over water");
assert.equal(isBlockedAtRuntime(10, 20, 0, balloon({ terrain: () => 0x04 })), true, "TERRAIN_FLAG_04 ground");
assert.equal(isBlockedAtRuntime(10, 20, 0, balloon({ objectsAt: on([{ type: 0x129 }]), terrain: wallTerrain })), false, "over a wall's tile");
assert.equal(isBlockedAtRuntime(10, 20, 0, balloon({ objectsAt: on([{ type: 1 }]), terrain: (t) => (t === 0x400 ? 0x04 : 0) })), true, "a tall object");
assert.equal(isBlockedAtRuntime(10, 20, 0, balloon({ objectsAt: on([{ type: 1 }]) }, (t) => (t === 0x400 ? 0x80 : 0))), true, "a double-wide object anchored there");
assert.equal(isBlockedAtRuntime(10, 20, 0, balloon({
  objectsAt: on([{ type: 1, tiles: [{ x: 11, y: 20, tileId: 0x401 }, { x: 10, y: 20, tileId: 0x400 }] }], 11, 20)
}, (t) => (t === 0x400 || t === 0x401 ? 0x80 : 0))), false, "one anchored beside it");
assert.equal(isBlockedAtRuntime(10, 20, 0, balloon({ entities: [{ id: 2, x: 10, y: 20, z: 0 }] })), true, "a creature in the way");

// The ship swims: deep water only (TERRAIN_FLAG_01 and 02), and it passes over
// another ship's part ahead of or behind it along its facing.
const shipMover = (o: Parameters<typeof deps>[0], from = { x: 10, y: 21, facing: 0 }) => ({ ...deps(o), mover: "ship" as const, shipFrom: from });
const deepSea = (tile: number) => (tile === 0x001 ? 0x03 : tile === 0x400 ? 0x22 : 0);
assert.equal(isBlockedAtRuntime(10, 20, 0, shipMover({ terrain: deepSea })), false, "deep water");
assert.equal(isBlockedAtRuntime(10, 20, 0, shipMover({ terrain: () => 0x01 })), true, "shallows a skiff could take");
assert.equal(isBlockedAtRuntime(10, 20, 0, shipMover({ terrain: deepSea, objectsAt: on([{ type: 0x19c }]) })), false, "a ship's part ahead");
assert.equal(isBlockedAtRuntime(10, 20, 0, shipMover({ terrain: deepSea, objectsAt: on([{ type: 0x19c }]) }, { x: 11, y: 20, facing: 0 })), true, "one beside it");
assert.equal(isBlockedAtRuntime(10, 20, 0, shipMover({ terrain: deepSea, objectsAt: on([{ type: 1 }]) })), true, "anything else");

console.log("collision_runtime_test: ok");
