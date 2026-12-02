import assert from "node:assert/strict";
import {
  u6ArmorPointsRuntime,
  u6EncumbranceRuntime,
  u6LookCanReadRuntime,
  u6ObjectDamagePointsRuntime,
  u6ObjectWeightRuntime
} from "../u6_object_stats.ts";

const weights = new Uint8Array(0x400);
weights[0x058] = 1; // gold coin
weights[0x041] = 1; // a reagent
weights[0x037] = 2; // arrows
weights[0x05a] = 10; // torch
weights[0x02b] = 30; // sword
weights[0x0b1] = 255; // too heavy to lift
weights[0x062] = 50; // chest

// GetWeight (C_155D_0661).
assert.equal(u6ObjectWeightRuntime({ type: 0x058, amount: 300 }, weights), 30, "gold weighs a tenth per coin over its whole Amount");
assert.equal(u6ObjectWeightRuntime({ type: 0x058, amount: 9 }, weights), 0, "integer division");
assert.equal(u6ObjectWeightRuntime({ type: 0x041, amount: 0x0a14 }, weights), 2, "reagents count only the quantity byte");
assert.equal(u6ObjectWeightRuntime({ type: 0x037, amount: 0x0312 }, weights), 36, "stackables multiply by the quantity byte");
assert.equal(u6ObjectWeightRuntime({ type: 0x05a, amount: 3, frame: 0 }, weights), 30);
assert.equal(u6ObjectWeightRuntime({ type: 0x05a, amount: 3, frame: 1 }, weights), 10, "a lit torch counts as one");
assert.equal(u6ObjectWeightRuntime({ type: 0x02b, amount: 5 }, weights), 30, "single objects ignore the amount");
assert.equal(u6ObjectWeightRuntime({ type: 0x0b1 }, weights), 10000, "255 means immovable");
assert.equal(u6ObjectWeightRuntime({ type: 0x100 }, null), 0);

// Encumbrance (C_155D_0707).
assert.equal(u6EncumbranceRuntime([{ type: 0x02b }, { type: 0x058, amount: 100 }], weights), 40);
assert.equal(u6EncumbranceRuntime([], weights), 0);

// GetArmorPoints / GetDamagePoints (seg_2337).
assert.equal(u6ArmorPointsRuntime(0x001), 1);
assert.equal(u6ArmorPointsRuntime(0x017), 10);
assert.equal(u6ArmorPointsRuntime(0x100), 5);
assert.equal(u6ArmorPointsRuntime(0x02b), 0);
assert.equal(u6ObjectDamagePointsRuntime(0x02b), 15);
assert.equal(u6ObjectDamagePointsRuntime(0x030), 255);
assert.equal(u6ObjectDamagePointsRuntime(0x05b), 0);
assert.equal(u6ObjectDamagePointsRuntime(0x001), -1);
assert.equal(u6ObjectDamagePointsRuntime(0x004), 4, "a type can both protect and do damage");
assert.equal(u6ArmorPointsRuntime(0x004), 3);

// C_27A1_06D7.
assert.equal(u6LookCanReadRuntime(0x097, { carried: true, withinReach: false }), true);
assert.equal(u6LookCanReadRuntime(0x097, { carried: false, withinReach: false }), false, "books on the map need reach");
assert.equal(u6LookCanReadRuntime(0x097, { carried: false, withinReach: true }), true);
assert.equal(u6LookCanReadRuntime(0x08f, { carried: false, withinReach: false }), true, "signs read from afar");
assert.equal(u6LookCanReadRuntime(0x062, { carried: true, withinReach: true }), false);

console.log("u6_object_stats_test: ok");
