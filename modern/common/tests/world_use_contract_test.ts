import assert from "node:assert/strict";
import {
  isWorldUseKeyTypeRuntime,
  worldUseKeyLedgerLinesRuntime,
  WORLD_USE_MESSAGE,
  isWorldUsePortedTypeRuntime,
  worldUseLedgerLinesRuntime,
  worldUseMessageTextRuntime,
  worldTrapLinesRuntime,
  parseWorldTrapResultRuntime,
  parseWorldCannonShotRuntime
} from "../world_use_contract.ts";

// Ported handlers: doors, secret door, chest, barrel, crate and the seg_27a1 light sources.
for (const type of [0x062, 0x07a, 0x091, 0x0a4, 0x0ba, 0x0c0, 0x0ce, 0x0fd, 0x129, 0x12c, 0x14e]) {
  assert.equal(isWorldUsePortedTypeRuntime(type), true, `type 0x${type.toString(16)} is ported`);
}
assert.equal(isWorldUsePortedTypeRuntime(0x12d), false, "doorframes keep no Use handler yet");
assert.equal(isWorldUsePortedTypeRuntime(0x113), true, "potions go to the server (C_27A1_3832)");
assert.equal(isWorldUsePortedTypeRuntime(0x05a), true, "torches go to the server (C_27A1_2FD1)");
assert.equal(isWorldUsePortedTypeRuntime(0x400 | 0x0a4), true, "frame bits above the type are ignored");

assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.OPENED, 0x129), "opened!");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.CLOSED, 0x062), "closed!");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.LOCKED, 0x129), "locked");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.MAGIC_LOCKED, 0x129), "magically locked!");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.LIT, 0x091), "candelabra is lit.");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.DOUSED, 0x0fd), "campfire is doused.");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.NO_EFFECT, 0x062), "No effect");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.NOT_USABLE, 0x0ce), "Not usable");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.NOT_NOW, 0x129), "Not now!");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.OUT_OF_RANGE, 0x0a4), "Out of range!");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.NONE, 0x14e), "", "secret doors print nothing");

assert.deepEqual(worldUseLedgerLinesRuntime("door", "opened!"), ["Use-door", "", "opened!"]);
assert.deepEqual(worldUseLedgerLinesRuntime(" stone ", ""), ["Use-stone"]);
assert.deepEqual(worldUseLedgerLinesRuntime("moonstone", "buried.", "", true), ["Use-moonstone", "buried."]);
assert.deepEqual(
  worldUseLedgerLinesRuntime("chest", "opened!", "Searching here, you find nothing."),
  ["Use-chest", "", "opened!", "", "Searching here, you find nothing."]
);
assert.deepEqual(
  worldUseLedgerLinesRuntime("barrel", "", "Searching here, you find a sword."),
  ["Use-barrel", "", "Searching here, you find a sword."],
  "a barrel opens silently before the search"
);

assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.LOCK_DONE, 0x129), "locked!");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.UNLOCKED, 0x062), "unlocked!");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.CANT_LOCK_OPEN, 0x129), "Can't (Un)lock an opened door");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.KEY_BROKE, 0x129), "Key broke.");
assert.equal(worldUseMessageTextRuntime(WORLD_USE_MESSAGE.EAT, 0x081), "You eat the food.");
for (const food of [0x05f, 0x060, 0x080, 0x081, 0x082, 0x083, 0x084, 0x085, 0x087, 0x0b4, 0x0b8, 0x0d1, 0x0d2, 0x109]) {
  assert.equal(isWorldUsePortedTypeRuntime(food), true, `food 0x${food.toString(16)} is ported`);
}
assert.equal(isWorldUsePortedTypeRuntime(0x086), false, "0x086 is not food");
assert.deepEqual(worldUseLedgerLinesRuntime("bread", "You eat the food."), ["Use-bread", "", "You eat the food."]);
assert.equal(isWorldUseKeyTypeRuntime(0x040), true);
assert.equal(isWorldUseKeyTypeRuntime(0x03f | 0x400), true);
assert.equal(isWorldUseKeyTypeRuntime(0x041), false);
assert.deepEqual(worldUseKeyLedgerLinesRuntime("key", "door", "unlocked!", true), ["Use-key", "On door", "", "unlocked!"]);
assert.deepEqual(worldUseKeyLedgerLinesRuntime("lock pick", "barrel", "No effect"), ["Use-lock pick", "On barrel", "No effect"]);
assert.deepEqual(worldUseKeyLedgerLinesRuntime("key", ""), ["Use-key", "On nothing"]);

assert.deepEqual(worldTrapLinesRuntime({ kind: "acid", hits: [{ severity: "Iolo lightly wounded." }] }), ["Acid!", "", "Iolo lightly wounded."]);
assert.deepEqual(worldTrapLinesRuntime({ kind: "acid", hits: [{ severity: "" }] }), ["Acid!", ""], "the newline stands even when no severity prints");
assert.deepEqual(
  worldTrapLinesRuntime({ kind: "bomb", hits: [{ severity: "Iolo barely wounded." }, { severity: "" }, { severity: "Dupre critical!" }] }),
  ["Bomb!", "", "Iolo barely wounded.", "", "", "Dupre critical!"]
);
assert.deepEqual(worldTrapLinesRuntime({ kind: "bomb", hits: [] }), ["Bomb!"]);
assert.deepEqual(worldTrapLinesRuntime({ kind: "poison", hits: [{ severity: "" }] }), ["Poison!"]);
assert.deepEqual(worldTrapLinesRuntime({ kind: "gas", hits: [{ severity: "" }, { severity: "" }] }), ["Gas!"]);
assert.deepEqual(
  worldUseLedgerLinesRuntime("chest", worldTrapLinesRuntime({ kind: "poison", hits: [] }), "Searching here, you find nothing."),
  ["Use-chest", "", "Poison!", "", "Searching here, you find nothing."],
  "a trap stands in for opened! before the search"
);
assert.deepEqual(parseWorldTrapResultRuntime({ kind: "gas", hits: [{ character_id: "c", severity: "" }] }), { kind: "gas", hits: [{ severity: "" }], at: null });
assert.deepEqual(parseWorldTrapResultRuntime({ kind: "bomb", hits: [], at: { x: 3, y: 4, z: 0 } })?.at, { x: 3, y: 4, z: 0 }, "where the bomb goes off");
assert.equal(parseWorldTrapResultRuntime(null), null);
assert.deepEqual(parseWorldCannonShotRuntime({ from: { x: 1, y: 2, z: 0 }, aim: { x: 7, y: 2, z: 0 }, to: { x: 7, y: 2, z: 0 }, exploded: true }),
  { from: { x: 1, y: 2, z: 0 }, aim: { x: 7, y: 2, z: 0 }, to: { x: 7, y: 2, z: 0 }, exploded: true });
assert.equal(parseWorldCannonShotRuntime({ from: { x: 1, y: 2, z: 0 }, to: { x: 7, y: 2, z: 0 } }), null, "no aim, no shot");
assert.equal(parseWorldTrapResultRuntime({ kind: "lava", hits: [] }), null);
assert.equal(parseWorldTrapResultRuntime({ kind: "toString", hits: [] }), null);
assert.equal(parseWorldTrapResultRuntime({ kind: "acid" }), null);

console.log("world_use_contract_test: ok");
