import assert from "node:assert/strict";
import {
  U6_THEFT_SOUND, u6IsOkToGetRuntime, u6OnThiefScreenRuntime, u6TheftRuntime, u6TheftWitnessRuntime
} from "../theft_runtime.ts";

// IsOkToGet: the object and everything inside it.
assert.equal(u6IsOkToGetRuntime([0x01, 0x09]), true);
assert.equal(u6IsOkToGetRuntime([0x01, 0x08]), false, "an unowned thing in an owned bag");
assert.equal(u6IsOkToGetRuntime([0x00]), false);

// Only on the surface.
assert.equal(u6TheftRuntime({ okToGet: false, z: 1, witnessed: true }), null);
assert.equal(u6TheftRuntime({ okToGet: true, z: 0, witnessed: true }), null);
assert.deepEqual(u6TheftRuntime({ okToGet: false, z: 0, witnessed: false }), { karma: 1, lines: ["", "Stealing!!!"], sound: U6_THEFT_SOUND });
assert.deepEqual(u6TheftRuntime({ okToGet: false, z: 0, witnessed: true }), { karma: 6, lines: ["", "\"Stop Thief!!!\""], sound: 13 });

// C_1703_0153's reach: four tiles each way.
assert.equal(u6OnThiefScreenRuntime({ x: 10, y: 10 }, { x: 14, y: 6 }), true);
assert.equal(u6OnThiefScreenRuntime({ x: 10, y: 10 }, { x: 15, y: 10 }), false);

// Who cries thief: NPCs 1..0xdf, NEUTRAL, awake.
assert.equal(u6TheftWitnessRuntime({ id: 5, npcStatus: 0x00, asleep: false }), true);
assert.equal(u6TheftWitnessRuntime({ id: 5, npcStatus: 0x40, asleep: false }), false, "GOOD");
assert.equal(u6TheftWitnessRuntime({ id: 5, npcStatus: 0x00, asleep: true }), false);
assert.equal(u6TheftWitnessRuntime({ id: 0xe0, npcStatus: 0x00, asleep: false }), false);
assert.equal(u6TheftWitnessRuntime({ id: 0, npcStatus: 0x00, asleep: false }), false);

console.log("theft_runtime_test: ok");
