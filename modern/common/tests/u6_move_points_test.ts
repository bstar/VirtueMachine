import assert from "node:assert/strict";
import {
  U6_OBJ_MOUNTED_HORSE,
  u6MoveReadyAfterStepRuntime,
  u6MoveWaitMsRuntime,
  u6StepPaceMsRuntime,
  u6StepPointsRuntime,
  u6SubMovRuntime,
  u6TerrainStepPointsRuntime
} from "../u6_move_points.ts";
import { U6_OBJ_BALLOON, U6_OBJ_RAFT, U6_OBJ_SHIP, U6_OBJ_SKIFF } from "../u6_vehicle.ts";

// Terrain: high nibble is the cost; impassable tiles (FLAG_02) add nothing.
const terrain: Record<number, number> = { 0x10: 0x30, 0x11: 0x22, 0x200: 0x10 };
const terrainOf = (tile: number) => terrain[tile] ?? 0;
assert.equal(u6TerrainStepPointsRuntime(0x40, [], terrainOf), 5, "plain ground costs five");
assert.equal(u6TerrainStepPointsRuntime(0x10, [0x200], terrainOf), 9, "ground three, an object one");
assert.equal(u6TerrainStepPointsRuntime(0x11, [], terrainOf), 5, "impassable terrain adds nothing");

// SubMov: a rider halves, never below one.
assert.equal(u6SubMovRuntime(5, U6_OBJ_MOUNTED_HORSE), 2);
assert.equal(u6SubMovRuntime(1, U6_OBJ_MOUNTED_HORSE), 1);
assert.equal(u6SubMovRuntime(0, 0x17a), 1);

const step = (type: number, dir: number, extra: Partial<Parameters<typeof u6StepPointsRuntime>[0]> = {}) =>
  u6StepPointsRuntime({ type, dir, wind: 0, groundTile: 0x40, objectTiles: [], terrainOf, ...extra });

// Walking: a diagonal pays five more.
assert.equal(step(0x17a, 2), 5);
assert.equal(step(0x17a, 3), 10);
assert.equal(step(0x17a, 3, { groundTile: 0x10 }), 13);
assert.equal(step(U6_OBJ_MOUNTED_HORSE, 3, { groundTile: 0x10 }), 4 + 2, "a rider halves both charges");

// D_180A by the wind; no wind, no charge.
assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((dir) => step(U6_OBJ_SHIP, dir, { wind: 2 })), [3, 5, 10, 5, 3, 4, 5, 4]);
assert.equal(step(U6_OBJ_SHIP, 0, { wind: -1 }), 0);

// D_1812 by the flow under the skiff; still water flows the skiff's way.
assert.equal(step(U6_OBJ_SKIFF, 4), 3);
assert.equal(step(U6_OBJ_SKIFF, 4, { groundTile: 0x008 }), 10, "rowing south against a northward flow");
assert.equal(step(U6_OBJ_SKIFF, 5, { groundTile: 0x00c }), 4);

assert.equal(step(U6_OBJ_RAFT, 3), 5);
assert.equal(step(U6_OBJ_BALLOON, 1), 5);

// Pacing: DEXTE points a round, spread evenly.
assert.equal(u6StepPaceMsRuntime(5, 20, 500), 125);
assert.equal(u6StepPaceMsRuntime(10, 0, 500), 5000, "no DEXTE paces as one");
assert.equal(u6MoveWaitMsRuntime(1000, 900, 40), 60);
assert.equal(u6MoveWaitMsRuntime(1000, 960, 40), 0, "within the tolerance");
assert.equal(u6MoveReadyAfterStepRuntime(1000, 1100, 125), 1225, "a rested stepper starts from now");
assert.equal(u6MoveReadyAfterStepRuntime(1000, 970, 125), 1125, "an early one from when it was due");

console.log("u6_move_points_test: ok");
