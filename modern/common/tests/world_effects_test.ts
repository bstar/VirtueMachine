import assert from "node:assert/strict";
import { parseWorldMissileRuntime, unseenWorldEffectsRuntime, worldEffectPlaceRuntime } from "../world_effects.ts";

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

// A magic wind is drawn from its caster; one without a tile is not read.
const wind = { kind: "wind" as const, from: { x: 1, y: 2, z: 0 }, to: { x: 4, y: 2, z: 0 }, tile: 0x18d };
assert.deepEqual(unseenWorldEffectsRuntime([{ seq: 7, by: null, ...wind }, { seq: 8, by: null, ...wind, tile: "x" }], 8, 6, "me").effects, [{ seq: 7, by: null, ...wind }]);
assert.deepEqual(worldEffectPlaceRuntime(wind), { x: 1, y: 2, z: 0 });
// A cyclops' quake is seen about where it stepped.
const quake = { kind: "quake" as const, at: { x: 3, y: 4, z: 0 }, duration: 3 };
assert.deepEqual(unseenWorldEffectsRuntime([{ seq: 10, by: null, ...quake }, { seq: 11, by: null, ...quake, duration: 1.5 }], 11, 9, "me").effects, [{ seq: 10, by: null, ...quake }]);
assert.deepEqual(worldEffectPlaceRuntime(quake), { x: 3, y: 4, z: 0 });
// A web is read as a wind is.
const web = { ...wind, kind: "web" as const, tile: 0x234 };
assert.deepEqual(unseenWorldEffectsRuntime([{ seq: 9, by: null, ...web }], 9, 8, "me").effects, [{ seq: 9, by: null, ...web }]);

// A missile row: a triple crossbow's other bolts and a boomerang's flight back come through; malformed cells are dropped.
{
  const base = { from: { x: 1, y: 2, z: 0 }, to: { x: 5, y: 2, z: 0 }, tile: 0x1f0, range: 7 };
  assert.deepEqual(parseWorldMissileRuntime({ ...base, more: [{ x: 5, y: 1 }, { x: "a" }], back: 0x1f3 }), { ...base, more: [{ x: 5, y: 1 }], back: 0x1f3 });
  assert.deepEqual(parseWorldMissileRuntime({ ...base, more: [], back: "x" }), base);
  assert.equal(parseWorldMissileRuntime({ ...base, tile: null }), null);
}

console.log("world_effects_test: ok");
