import assert from "node:assert/strict";
import { u6OrbGateQualityRuntime, u6OrbUseRuntime } from "../use_orb_runtime.ts";
import { u6RedMoongateDestinationRuntime } from "../moongate_runtime.ts";

const user = { x: 100, y: 200 };
const open = () => true;
const empty = () => false;
const use = (where: { x: number; y: number } | null | undefined, extra: Partial<Parameters<typeof u6OrbUseRuntime>[0]> = {}) =>
  u6OrbUseRuntime({ onMap: false, talkFlag: 0xa1, user, where, takesGate: open, hasTypeAt: empty, ...extra });

// On the map, or before its use is learned, it does nothing.
assert.deepEqual(use(undefined, { onMap: true }), { kind: "text", text: "Not usable" });
assert.deepEqual(use(undefined, { talkFlag: 0xdf }), { kind: "text", text: "You can't figure out how to use it." });
// Then "Where: ".
assert.deepEqual(use(undefined), { kind: "prompt", text: "Where: " });

// Beside the user on its row, or under the user: quality 0, a gate to nowhere.
for (const dx of [-1, 0, 1]) assert.equal(u6OrbGateQualityRuntime(dx, 0), 0);
// The rest of the 5x5 square counts from its top left, 1.
assert.equal(u6OrbGateQualityRuntime(-2, -2), 1);
assert.equal(u6OrbGateQualityRuntime(2, -2), 5);
assert.equal(u6OrbGateQualityRuntime(-2, 0), 11);
assert.equal(u6OrbGateQualityRuntime(2, 0), 15);
assert.equal(u6OrbGateQualityRuntime(2, 2), 25);
// Up and to the left, quality 1: Lord British's castle.
assert.deepEqual(use({ x: 98, y: 198 }), { kind: "gate", text: "a red moon gate appears.", x: 98, y: 198, quality: 1 });
assert.deepEqual(u6RedMoongateDestinationRuntime(1), { x: 0x383, y: 0x1f3, z: 0 });
assert.deepEqual(use({ x: 101, y: 200 }), { kind: "gate", text: "a red moon gate appears.", x: 101, y: 200, quality: 0 });
assert.equal(u6RedMoongateDestinationRuntime(0), null);

// Further than two, no cell, a cell no walker could take, or one holding 0x12D/0x12E: "Failed".
const failed = { kind: "failed", text: "Failed" };
assert.deepEqual(use({ x: 103, y: 200 }), failed);
assert.deepEqual(use({ x: 100, y: 197 }), failed);
assert.deepEqual(use(null), failed);
assert.deepEqual(use({ x: 99, y: 199 }, { takesGate: () => false }), failed);
assert.deepEqual(use({ x: 99, y: 199 }, { hasTypeAt: (_x, _y, type) => type === 0x12e }), failed);
assert.equal(use({ x: 99, y: 199 }, { hasTypeAt: (_x, _y, type) => type === 0x12f }).kind, "gate");

console.log("use_orb_runtime_test: ok");
