import assert from "node:assert/strict";
import {
  U6_SLOT_CHEST, U6_SLOT_FEET, U6_SLOT_HEAD, U6_SLOT_LEFT_FINGER, U6_SLOT_LEFT_HAND, U6_SLOT_NECK, U6_SLOT_RIGHT_FINGER,
  U6_SLOT_RIGHT_HAND, U6_SLOT_RING, U6_SLOT_TWO_HANDED,
  u6CarriesLitTorchRuntime, u6EquipSlotForTileRuntime, u6EquipmentLayoutRuntime, u6InventoryClickReadiesRuntime, u6ReadyPlanRuntime, u6UnreadyPlanRuntime, u6WornMagicEffectRuntime,
  type U6EquipmentRuntime
} from "../u6_equipment.ts";

// STAT_GetEquipSlot, in the original's order of tests.
assert.equal(u6EquipSlotForTileRuntime(0x21a), U6_SLOT_FEET);
assert.equal(u6EquipSlotForTileRuntime(0x258), U6_SLOT_RING);
assert.equal(u6EquipSlotForTileRuntime(0x37e), U6_SLOT_RING);
assert.equal(u6EquipSlotForTileRuntime(0x219), U6_SLOT_NECK, "TIL_219 is tested for the neck before the chest");
assert.equal(u6EquipSlotForTileRuntime(0x101), U6_SLOT_NECK);
assert.equal(u6EquipSlotForTileRuntime(0x203), U6_SLOT_HEAD);
assert.equal(u6EquipSlotForTileRuntime(0x212), U6_SLOT_CHEST);
assert.equal(u6EquipSlotForTileRuntime(0x22c), U6_SLOT_TWO_HANDED);
assert.equal(u6EquipSlotForTileRuntime(0x20a), U6_SLOT_LEFT_HAND);
assert.equal(u6EquipSlotForTileRuntime(0x222), U6_SLOT_LEFT_HAND);
assert.equal(u6EquipSlotForTileRuntime(0x220), U6_SLOT_RIGHT_HAND);
assert.equal(u6EquipSlotForTileRuntime(0x2b9), U6_SLOT_RIGHT_HAND);
assert.equal(u6EquipSlotForTileRuntime(0x100), -1);

// C_155D_07E0
const tile = (o: { tile: number }) => o.tile;
const sword = { tile: 0x220 }, dagger = { tile: 0x221 }, shield = { tile: 0x20a }, halberd = { tile: 0x22c };
const ring1 = { tile: 0x258 }, ring2 = { tile: 0x258 }, helm = { tile: 0x200 };
assert.deepEqual(u6EquipmentLayoutRuntime([helm, sword, shield], tile), [helm, null, sword, null, null, shield, null, null]);
assert.deepEqual(u6EquipmentLayoutRuntime([sword, dagger], tile), [null, null, sword, null, null, dagger, null, null], "a second weapon goes in the left hand");
assert.deepEqual(u6EquipmentLayoutRuntime([halberd], tile), [null, null, halberd, null, null, "both_hands", null, null]);
assert.deepEqual(u6EquipmentLayoutRuntime([ring1, ring2], tile), [null, null, null, ring1, null, null, ring2, null]);
assert.deepEqual(u6EquipmentLayoutRuntime([{ tile: 0x100 }], tile), [null, null, null, null, null, null, null, null]);

// C_155D_144B
const empty: U6EquipmentRuntime<object> = [null, null, null, null, null, null, null, null];
const ready = (over: Partial<Parameters<typeof u6ReadyPlanRuntime<object>>[0]>) => u6ReadyPlanRuntime<object>({
  type: 0x020, tile: 0x220, typeWeight: 30, weightEquip: 0, strength: 20, equipment: empty, ...over
});
assert.deepEqual(ready({}), { ok: true, slot: U6_SLOT_RIGHT_HAND, splitTorch: false });
assert.deepEqual(ready({ tile: 0x100 }), { ok: false, text: "Can't be readied!" });
assert.deepEqual(ready({ typeWeight: 30, weightEquip: 171 }), { ok: false, text: "Too heavy!" }, "STREN * 10 is the limit");
assert.deepEqual(ready({ typeWeight: 30, weightEquip: 170 }).ok, true);
const withSword: U6EquipmentRuntime<object> = [null, null, sword, null, null, null, null, null];
assert.deepEqual(ready({ equipment: withSword }), { ok: true, slot: U6_SLOT_LEFT_HAND, splitTorch: false });
assert.deepEqual(ready({ equipment: [null, null, sword, null, null, shield, null, null] }), { ok: false, text: "No place to put!" });
assert.deepEqual(ready({ tile: 0x20a, equipment: [null, null, null, null, null, shield, null, null] }), { ok: true, slot: U6_SLOT_RIGHT_HAND, splitTorch: false }, "a second shield takes the right hand");
assert.deepEqual(ready({ tile: 0x22c }), { ok: true, slot: U6_SLOT_RIGHT_HAND, splitTorch: false });
assert.deepEqual(ready({ tile: 0x22c, equipment: [null, null, null, null, null, shield, null, null] }), { ok: false, text: "No place to put!" }, "two hands need both free");
assert.deepEqual(ready({ tile: 0x258 }), { ok: true, slot: U6_SLOT_RIGHT_FINGER, splitTorch: false });
assert.deepEqual(ready({ tile: 0x258, equipment: [null, null, null, ring1, null, null, null, null] }), { ok: true, slot: U6_SLOT_LEFT_FINGER, splitTorch: false });
assert.deepEqual(ready({ tile: 0x258, equipment: [null, null, null, ring1, null, null, ring2, null] }), { ok: false, text: "No place to put!" });
assert.deepEqual(ready({ type: 0x05a, tile: 0x2b9 }), { ok: true, slot: U6_SLOT_RIGHT_HAND, splitTorch: true });
assert.deepEqual(ready({ type: 0x04c, tile: 0x101 }), { ok: false, text: "" }, "InsertObj refuses the amulet of submission");

// C_155D_1738
assert.deepEqual(u6UnreadyPlanRuntime({ type: 0x020, frame: 0, torchInInventory: false }), { kind: "to_bag" });
assert.deepEqual(u6UnreadyPlanRuntime({ type: 0x04c, frame: 0, torchInInventory: false }).kind, "stuck");
assert.deepEqual(u6UnreadyPlanRuntime({ type: 0x05a, frame: 1, torchInInventory: true }), { kind: "burned_out", text: "A torch burned out." });
assert.deepEqual(u6UnreadyPlanRuntime({ type: 0x05a, frame: 0, torchInInventory: true }), { kind: "restack_torch" });
assert.deepEqual(u6UnreadyPlanRuntime({ type: 0x05a, frame: 0, torchInInventory: false }), { kind: "to_bag" });

assert.equal(u6InventoryClickReadiesRuntime(0x020), true);
assert.equal(u6InventoryClickReadiesRuntime(0x039), true, "OBJ_039 is readied");
assert.equal(u6InventoryClickReadiesRuntime(0x062), false, "a chest opens");

// The invisibility ring and storm cloak on and off (C_155D_144B, C_155D_16E7).
assert.deepEqual(u6WornMagicEffectRuntime(0x102, true), { invisible: true, halo: true });
assert.deepEqual(u6WornMagicEffectRuntime(0x102, false), { invisible: false, halo: true });
assert.deepEqual(u6WornMagicEffectRuntime(0x051, true), { invisible: null, halo: true });
assert.equal(u6WornMagicEffectRuntime(0x101, true), null, "the regeneration ring works as time passes");

assert.equal(u6CarriesLitTorchRuntime([{ type: 0x05a, frame: 1 }]), true);
assert.equal(u6CarriesLitTorchRuntime([{ type: 0x05a, frame: 0 }, { type: 0x058, frame: 1 }]), false, "unlit, or not a torch");

console.log("u6_equipment_test: ok");
