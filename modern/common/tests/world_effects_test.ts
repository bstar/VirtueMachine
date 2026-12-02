import assert from "node:assert/strict";
import { unseenWorldEffectsRuntime, worldEffectPlaceRuntime } from "../world_effects.ts";

const shot = { from: { x: 1, y: 2, z: 0 }, aim: { x: 7, y: 2, z: 0 }, to: { x: 7, y: 2, z: 0 }, exploded: true };
const rows = [
  { seq: 4, by: null, kind: "explosion", at: { x: 5, y: 6, z: 0 }, tile: 0x189 },
  { seq: 3, by: "other", kind: "shot", shot },
  { seq: 5, by: "me", kind: "explosion", at: { x: 1, y: 1, z: 0 }, tile: 0x17e },
  { seq: 6, by: null, kind: "lava" }
];

// The first poll only learns where the effects are up to.
assert.deepEqual(unseenWorldEffectsRuntime(rows, 6, null, "me"), { effects: [], seen: 6 });
// Later polls draw the new ones in order, leaving out the client's own and what it cannot read.
assert.deepEqual(unseenWorldEffectsRuntime(rows, 6, 2, "me"), {
  effects: [
    { seq: 3, by: "other", kind: "shot", shot },
    { seq: 4, by: null, kind: "explosion", at: { x: 5, y: 6, z: 0 }, tile: 0x189 }
  ],
  seen: 6
});
assert.deepEqual(unseenWorldEffectsRuntime(rows, 6, 4, "me").effects, []);
// The server started again: its numbers start lower, and nothing old is drawn.
assert.deepEqual(unseenWorldEffectsRuntime(rows, 1, 6, "me"), { effects: [], seen: 1 });
// No number, nothing learned.
assert.deepEqual(unseenWorldEffectsRuntime(rows, undefined, 3, "me"), { effects: [], seen: 3 });

assert.deepEqual(worldEffectPlaceRuntime({ kind: "shot", shot }), { x: 1, y: 2, z: 0 });
assert.deepEqual(worldEffectPlaceRuntime({ kind: "explosion", at: { x: 5, y: 6, z: 0 }, tile: 0x189 }), { x: 5, y: 6, z: 0 });

console.log("world_effects_test: ok");
