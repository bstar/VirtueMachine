import assert from "node:assert/strict";
import {
  CREATURE_MUTANT_STATUS,
  creatureEntityAtCellRuntime,
  creatureRearBlockersRuntime,
  creatureRowsFromJsonRuntime,
  isCreatureRemainsEntityRuntime,
  syncCreatureEntitiesRuntime,
  u6BodyPartTilesRuntime,
  u6SerpentPieceTilesRuntime,
  u6TwoPartHeadFrameOfTileRuntime,
  u6TwoPartRearTileRuntime
} from "../sim/creature_entity_runtime.ts";
import type { U6EntityEntryRuntime } from "../sim/entity_layer_runtime.ts";

const baseTiles: number[] = [];
for (let t = 0x1aa; t <= 0x1af; t += 1) baseTiles[t] = 0x600 + (t - 0x1aa) * 16;

const rows = creatureRowsFromJsonRuntime([
  { id: 0x1000, type: 0x1ae, frame: 6, x: 10, y: 10, z: 0, mode: 12 },
  { id: 5, type: 0x1ae, frame: 6, x: 1, y: 1, z: 0, mode: 0 },
  { id: 0x1001, type: "x" }
]);
assert.deepEqual(rows.map((r) => r.id), [0x1000], "only creature ids, and whole rows");

const npc = { id: 7, x: 3, y: 3, z: 0 } as U6EntityEntryRuntime;
const stale = { id: 0x1005, x: 4, y: 4, z: 0 } as U6EntityEntryRuntime;
const entries: U6EntityEntryRuntime[] = [npc, stale];
syncCreatureEntitiesRuntime(entries, rows, baseTiles);
assert.deepEqual(entries.map((e) => e.id), [7, 0x1000], "the clock's list replaces the creatures, NPCs stay");
assert.equal(entries[1].tileId, 0x640 + 6);

// A horse born facing west: its rear is east of it, frame 14.
assert.deepEqual(creatureRearBlockersRuntime(entries), [{ id: 0x1000, x: 11, y: 10, z: 0 }]);
assert.equal(creatureEntityAtCellRuntime(entries, 11, 10, 0)?.id, 0x1000, "Use on the rear finds the head");
assert.equal(creatureEntityAtCellRuntime(entries, 12, 10, 0), null);

// Tiles: a head frame of OBJ_1AE or OBJ_1AF brings its rear; a rear frame brings nothing.
assert.equal(u6TwoPartHeadFrameOfTileRuntime(0x640 + 6, baseTiles), 6);
assert.equal(u6TwoPartHeadFrameOfTileRuntime(0x640 + 14, baseTiles), null);
assert.deepEqual(u6TwoPartRearTileRuntime(0x650 + 1, 5, 5, baseTiles), { tileId: 0x650 + 9, x: 5, y: 6 }, "a rider facing north has the rear south");
assert.equal(u6TwoPartRearTileRuntime(0x100, 5, 5, baseTiles), null);
assert.deepEqual(u6TwoPartRearTileRuntime(0x630 + 6, 5, 5, baseTiles, true), { tileId: 0x630 + 2, x: 6, y: 5 }, "a two-headed ant's rear is a head facing east");
{
  const mutants = creatureRowsFromJsonRuntime([{ id: 0x1002, type: 0x1ad, frame: 6, x: 1, y: 1, z: 0, mode: 8, mutant: true }]);
  assert.equal(mutants[0].mutant, true);
  const layer: U6EntityEntryRuntime[] = [];
  syncCreatureEntitiesRuntime(layer, mutants, baseTiles);
  assert.equal(layer[0].status, CREATURE_MUTANT_STATUS);
}

// Remains: a body sent as a dead creature carries NPCStatus DEAD; it neither blocks nor is found.
{
  const rows = creatureRowsFromJsonRuntime([{ id: 0x1100, type: 0x153, frame: 4, x: 20, y: 20, z: 0, mode: 0x0d, dead: true }]);
  assert.equal(rows[0].dead, true);
  const remains: U6EntityEntryRuntime[] = [];
  syncCreatureEntitiesRuntime(remains, rows, baseTiles);
  assert.equal(remains[0].npcStatus, 0x10);
  assert.equal(isCreatureRemainsEntityRuntime(remains[0]), true);
  assert.equal(creatureEntityAtCellRuntime(remains, 20, 20, 0), null);
  assert.equal(creatureRowsFromJsonRuntime([{ id: 0x1100, type: 0x17e, frame: 0, x: 1, y: 1, z: 0, mode: 0 }])[0].dead, undefined);
}

console.log("creature_entity_runtime_test: ok");

// A dragon's body brings its head, tail and wings; a hydra its tentacles.
{
  const tiles: number[] = [];
  tiles[0x19b] = 0x700;
  tiles[0x1a9] = 0x780;
  assert.deepEqual(u6BodyPartTilesRuntime(0x19b, 2, 5, 5, tiles), [
    { tileId: 0x71a, x: 5, y: 4 }, { tileId: 0x70a, x: 6, y: 5 }, { tileId: 0x722, x: 5, y: 6 }, { tileId: 0x712, x: 4, y: 5 }
  ], "facing east, the head east");
  assert.deepEqual(u6BodyPartTilesRuntime(0x19b, 8, 5, 5, tiles), [], "a part brings nothing");
  assert.deepEqual(u6BodyPartTilesRuntime(0x176, 0, 5, 5, tiles).slice(0, 2), [{ tileId: 0x780, x: 5, y: 4 }, { tileId: 0x784, x: 6, y: 4 }]);
  const dragon = [{ id: 0x1009, type: 0x19b, frame: 0, x: 20, y: 20, z: 0, tileId: 0x700 } as U6EntityEntryRuntime];
  assert.equal(creatureEntityAtCellRuntime(dragon, 21, 20, 0)?.id, 0x1009, "a wing finds the body");
}

// A serpent's body comes with its row, is drawn piece by piece, blocks, and finds the head.
{
  const tiles: number[] = [];
  tiles[0x19d] = 0x740;
  const serpentRows = creatureRowsFromJsonRuntime([
    { id: 0x100a, type: 0x19d, frame: 0, x: 30, y: 30, z: 0, mode: 2, body: [{ x: 30, y: 31, frame: 8 }, { x: 30, y: 32, frame: 1 }] },
    { id: 0x100b, type: 0x19d, frame: 0, x: 40, y: 40, z: 0, mode: 2, body: [{ x: 40, y: "41", frame: 8 }] }
  ]);
  assert.deepEqual(serpentRows[0].body, [{ x: 30, y: 31, frame: 8 }, { x: 30, y: 32, frame: 1 }]);
  assert.equal("body" in serpentRows[1], false, "a broken body is dropped");
  const layer: U6EntityEntryRuntime[] = [];
  syncCreatureEntitiesRuntime(layer, serpentRows, tiles);
  assert.deepEqual(u6SerpentPieceTilesRuntime(layer[0], tiles), [{ tileId: 0x748, x: 30, y: 31 }, { tileId: 0x741, x: 30, y: 32 }]);
  assert.deepEqual(u6SerpentPieceTilesRuntime(layer[1], tiles), []);
  assert.deepEqual(creatureRearBlockersRuntime(layer).map((b) => [b.x, b.y]), [[30, 31], [30, 32]]);
  assert.equal(creatureEntityAtCellRuntime(layer, 30, 32, 0)?.id, 0x100a, "the tail finds the head");
}
