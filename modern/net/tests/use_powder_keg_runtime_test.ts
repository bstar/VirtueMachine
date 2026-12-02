import assert from "node:assert/strict";
import {
  u6AfterExplosionCellsRuntime,
  u6BlownDoorRuntime,
  u6PowderFuseStepRuntime,
  u6PowderKegUseRuntime
} from "../use_powder_keg_runtime.ts";

// C_27A1_3B59
assert.deepEqual(u6PowderKegUseRuntime(0, false), { text: "Powder lit!", light: true });
assert.deepEqual(u6PowderKegUseRuntime(0, true), { text: "Not now", light: false }, "one fuse burns at a time");
assert.deepEqual(u6PowderKegUseRuntime(1, false), { text: "No effect", light: false }, "a lit keg");

// C_0A33_1355: D_2CA4 counts down; the keg goes off when it would reach 0.
const lit = { minutes: 3, object_key: "keg" };
assert.deepEqual(u6PowderFuseStepRuntime(lit, 1), { fuse: { minutes: 2, object_key: "keg" }, detonate: null });
assert.deepEqual(u6PowderFuseStepRuntime({ minutes: 1, object_key: "keg" }, 1), { fuse: null, detonate: "keg" });
assert.deepEqual(u6PowderFuseStepRuntime(lit, 5), { fuse: null, detonate: "keg" });
assert.deepEqual(u6PowderFuseStepRuntime(null, 1), { fuse: null, detonate: null });

// AfterExplosion: five columns of four rows, x outer, the row below left out.
const cells = u6AfterExplosionCellsRuntime(10, 20);
assert.equal(cells.length, 20);
assert.deepEqual(cells[0], { x: 8, y: 18 });
assert.deepEqual(cells[3], { x: 8, y: 21 });
assert.deepEqual(cells[4], { x: 9, y: 18 });
assert.ok(!cells.some((c) => c.y === 22));

// The door chain: OBJ_12C first, then 0x129, 0x12A, 0x12B; frames 12-15 stand.
const doors: Record<number, { frame: number; type: number }> = { 0x12c: { type: 0x12c, frame: 13 }, 0x12a: { type: 0x12a, frame: 5 } };
assert.equal(u6BlownDoorRuntime((t) => doors[t] ?? null)?.type, 0x12a);
assert.equal(u6BlownDoorRuntime((t) => (t === 0x12c ? { frame: 9 } : null))?.frame, 9, "a locked door is blown");
assert.equal(u6BlownDoorRuntime((t) => (t === 0x129 ? { frame: 12 } : null)), null);

console.log("use_powder_keg_runtime_test: ok");
