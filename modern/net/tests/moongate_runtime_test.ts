import assert from "node:assert/strict";
import { isU6MoonUpRuntime, u6MoonsRuntime } from "../../common/u6_moons.ts";
import {
  U6_DEFAULT_MOONSTONES, U6_OBJLIST_MOONSTONES_OFFSET, U6_SPIRITUALITY_SHRINE, isU6MoonstoneBurialTileRuntime,
  isU6MoonstoneBuriedRuntime, u6MoongateDestinationRuntime, u6MoongatePhaseRuntime, u6MoongatesOpenRuntime,
  u6MoonstonesFromObjlistRuntime, u6RedMoongateDestinationRuntime
} from "../moongate_runtime.ts";
import { u6LevelChangeRuntime, u6StepTriggerRuntime } from "../step_trigger_runtime.ts";

// D_036A and the places: day 4 is phases 6 and 6.
assert.deepEqual(u6MoonsRuntime(4, 8), { phases: [6, 6], places: [28 % 24, 30 % 24] });
assert.deepEqual(u6MoonsRuntime(1, 20).places, [254, 0], "18 - 20 kept in an unsigned char");
assert.deepEqual(u6MoonsRuntime(29, 0), u6MoonsRuntime(1, 0), "the month wraps");
assert.equal(isU6MoonUpRuntime(14), true);
assert.equal(isU6MoonUpRuntime(15), false);
assert.equal(isU6MoonUpRuntime(254), false);
assert.equal(u6MoongatesOpenRuntime(u6MoonsRuntime(1, 20)), true, "the second moon is rising");
assert.equal(u6MoongatesOpenRuntime({ phases: [0, 0], places: [15, 254] }), false);

// The moon nearer 7 chooses; on a tie the half hour and the order of rising decide.
assert.equal(u6MoongatePhaseRuntime({ phases: [2, 5], places: [6, 3] }, 0), 2);
assert.equal(u6MoongatePhaseRuntime({ phases: [2, 5], places: [3, 6] }, 0), 5);
assert.equal(u6MoongatePhaseRuntime({ phases: [2, 5], places: [5, 9] }, 10), 2, "tie, first is earlier, before :30");
assert.equal(u6MoongatePhaseRuntime({ phases: [2, 5], places: [5, 9] }, 40), 5);
assert.equal(u6MoongatePhaseRuntime({ phases: [2, 5], places: [9, 5] }, 40), 2, "tie, first is later, after :30");

const stones = U6_DEFAULT_MOONSTONES.map((p, i) => (i === 5 ? { x: 0, y: 0, z: 0 } : { ...p }));
const moons = { phases: [3, 5] as [number, number], places: [7, 2] as [number, number] };
assert.deepEqual(u6MoongateDestinationRuntime({ hour: 9, minute: 0, moons, moonstones: stones }), stones[3]);
assert.equal(u6MoongateDestinationRuntime({ hour: 9, minute: 0, moons: { ...moons, places: [2, 7] }, moonstones: stones }), null, "moonstone 5 is not buried");
assert.deepEqual(u6MoongateDestinationRuntime({ hour: 0, minute: 9, moons, moonstones: stones }), U6_SPIRITUALITY_SHRINE);
assert.deepEqual(u6MoongateDestinationRuntime({ hour: 0, minute: 10, moons, moonstones: stones }), stones[3]);
assert.equal(isU6MoonstoneBuriedRuntime({ x: 0, y: 0, z: 1 }), true);

assert.deepEqual(u6RedMoongateDestinationRuntime(0x0100 >> 8), { x: 0x383, y: 0x1f3, z: 0 });
assert.deepEqual(u6RedMoongateDestinationRuntime(7), { x: 0x044, y: 0x02d, z: 5 });
assert.equal(u6RedMoongateDestinationRuntime(0), null);
assert.equal(u6RedMoongateDestinationRuntime(26), null);

// The saved game's D_2C74.
const objlist = new Uint8Array(U6_OBJLIST_MOONSTONES_OFFSET + 48);
objlist.set([0x27, 0x01, 0x26, 0x00, 0x00, 0x00], U6_OBJLIST_MOONSTONES_OFFSET + 18);
const saved = u6MoonstonesFromObjlistRuntime(objlist);
assert.deepEqual([saved[0], saved[3]], [{ x: 0, y: 0, z: 0 }, { x: 0x127, y: 0x26, z: 0 }]);
assert.deepEqual(u6MoonstonesFromObjlistRuntime(null), U6_DEFAULT_MOONSTONES);

assert.deepEqual([0x000, 0x001, 0x007, 0x008, 0x00f, 0x010, 0x06f, 0x070].map(isU6MoonstoneBurialTileRuntime),
  [false, true, true, false, false, true, true, false]);

// C_101C_089E.
assert.deepEqual(u6LevelChangeRuntime({ x: 0x3a5, y: 0x1d3, z: 0, upLadder: false, quality: 0 }), { x: 0xe8 + 5, y: 0x70 + 3, z: 1 });
assert.deepEqual(u6LevelChangeRuntime({ x: 0xed, y: 0x73, z: 1, upLadder: true, quality: 0x0f }), { x: 0x3a0 + 5 + 0x18, y: 0x1c0 + 3 + 0x18, z: 0 });
assert.deepEqual(u6LevelChangeRuntime({ x: 0xed, y: 0x73, z: 1, upLadder: true, quality: 0x06 }), { x: 0x3a0 + 5 + 0x10, y: 0x1c0 + 3 + 8, z: 0 });
assert.deepEqual(u6LevelChangeRuntime({ x: 10, y: 20, z: 2, upLadder: false, quality: 0 }), { x: 10, y: 20, z: 3 });
assert.deepEqual(u6LevelChangeRuntime({ x: 10, y: 20, z: 2, upLadder: true, quality: 0 }), { x: 10, y: 20, z: 1 });
assert.deepEqual(u6LevelChangeRuntime({ x: 10, y: 20, z: 5, upLadder: false, quality: 0 }), { x: 10, y: 20, z: 4 }, "every way out of the Gargoyle lands is up");

// C_1E0F_184D: the first trigger on the cell, top first.
const at = { x: 100, y: 100, z: 0 };
const step = (objects: Parameters<typeof u6StepTriggerRuntime>[0]["objects"]) => u6StepTriggerRuntime({
  at, objects, hour: 9, minute: 0, moons, moonstones: stones
});
const obj = (type: number, extra: Partial<Parameters<typeof step>[0][number]> = {}) => ({ type, frame: 0, quality: 0, x: 100, y: 100, anchored: true, ...extra });
assert.equal(step([obj(0x0a0)]), null);
assert.deepEqual(step([obj(0x055)]), { kind: "gate", type: 0x055, to: stones[3] });
assert.deepEqual(step([obj(0x055, { anchored: false })]), null, "a gate counts only on its own cell");
assert.deepEqual(step([obj(0x054)]), { kind: "gate", type: 0x054, to: at }, "a red gate of no quality leads nowhere");
assert.deepEqual(step([obj(0x054, { quality: 2 })]), { kind: "gate", type: 0x054, to: { x: 0x3a7, y: 0x106, z: 0 } });
assert.deepEqual(step([obj(0x146, { anchored: false, x: 101 }), obj(0x055)]), { kind: "level", to: { x: ((101 >> 2) & 0xf8) + 5, y: ((100 >> 2) & 0xf8) + 4, z: 1 } });

console.log("moongate_runtime_test: ok");
