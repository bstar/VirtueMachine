import assert from "node:assert/strict";
import { isU6TorchTypeRuntime, u6LitTorchAmountRuntime, u6TorchUsePlanRuntime } from "../use_torch_runtime.ts";

const LOCXYZ = 0x00;
const INVEN = 0x10;
const EQUIP = 0x18;
const LIT = 0x80;

assert.equal(isU6TorchTypeRuntime(0x05a), true);
assert.equal(isU6TorchTypeRuntime(0x05a | 0x400), true, "the type is the low 10 bits");
assert.equal(isU6TorchTypeRuntime(0x05b), false);

// IsLit comes first: a lit torch burns out even with both hands full.
assert.deepEqual(u6TorchUsePlanRuntime({ status: EQUIP | LIT, amount: 200, handsFull: true }),
  { kind: "burned_out", lines: ["", "A torch burned out."] });
assert.deepEqual(u6TorchUsePlanRuntime({ status: LOCXYZ | 1, amount: 1, handsFull: true }),
  { kind: "no_free_hand", lines: ["", "No free hand to hold the torch."] }, "the hand check holds on the map too");

// One torch from the bag is readied; a readied or map torch stays where it is.
assert.deepEqual(u6TorchUsePlanRuntime({ status: INVEN | 1, amount: 1, handsFull: false }),
  { kind: "lit", lines: ["", "Torch is lit."], split: false, ready: true });
assert.equal((u6TorchUsePlanRuntime({ status: EQUIP | 1, amount: 1, handsFull: false }) as { ready: boolean }).ready, false);
assert.equal((u6TorchUsePlanRuntime({ status: LOCXYZ | 1, amount: 0, handsFull: false }) as { ready: boolean }).ready, false);

// A stack splits one torch off; the quantity is the low byte.
assert.deepEqual(u6TorchUsePlanRuntime({ status: INVEN | 1, amount: 0x0103, handsFull: false }),
  { kind: "lit", lines: ["", "Torch is lit."], split: true, ready: false });
assert.equal((u6TorchUsePlanRuntime({ status: INVEN | 1, amount: 0x0201, handsFull: false }) as { split: boolean }).split, false);

// SetQuan(200) keeps the quality byte.
assert.equal(u6LitTorchAmountRuntime(0x0201), 0x02c8);
assert.equal(u6LitTorchAmountRuntime(1), 200);

console.log("use_torch_runtime_test: ok");
