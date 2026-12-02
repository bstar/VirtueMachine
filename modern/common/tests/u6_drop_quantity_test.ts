import assert from "node:assert/strict";
import {
  u6DropHowManyCountRuntime,
  u6HowManyAnswerRuntime,
  u6SplitStackAmountsRuntime,
  u6StackCountRuntime
} from "../u6_drop_quantity.ts";

const INVEN = 0x10;
const EQUIP = 0x18;

// GetQuan by QuanType: arrows (0x037) count the low byte, gold (0x058) the whole Amount.
assert.equal(u6StackCountRuntime(0x037, 0x0312), 0x12);
assert.equal(u6StackCountRuntime(0x058, 300), 300);
assert.equal(u6StackCountRuntime(0x0b0, 7), 1, "a single object");

// C_27A1_13BE asks only for a counted, unreadied stack of more than one.
assert.equal(u6DropHowManyCountRuntime({ type: 0x037, amount: 12, status: INVEN }), 12);
assert.equal(u6DropHowManyCountRuntime({ type: 0x058, amount: 300, status: INVEN }), 300);
assert.equal(u6DropHowManyCountRuntime({ type: 0x037, amount: 1, status: INVEN }), null, "a count of 1");
assert.equal(u6DropHowManyCountRuntime({ type: 0x037, amount: 12, status: EQUIP }), null, "readied arrows");
assert.equal(u6DropHowManyCountRuntime({ type: 0x0b0, amount: 3, status: INVEN }), null, "not QuanType");

// The answer, as C_27A1_0205 reads it.
assert.deepEqual(u6HowManyAnswerRuntime("", false, 12), { quantity: 12, line: "How many? 12" }, "Enter on nothing: all");
assert.deepEqual(u6HowManyAnswerRuntime("5", true, 12), { quantity: 0, line: "How many? 0" }, "Esc clears and ends it");
assert.deepEqual(u6HowManyAnswerRuntime("5", false, 12), { quantity: 5, line: "How many? 5" });
assert.deepEqual(u6HowManyAnswerRuntime("012", false, 12), { quantity: 12, line: "How many? 012" }, "leading zeros count");
assert.deepEqual(u6HowManyAnswerRuntime("13", false, 12), { quantity: 0, line: "How many? 0" }, "more than there are");
assert.deepEqual(u6HowManyAnswerRuntime("0", false, 12), { quantity: 0, line: "How many? 0" });
assert.deepEqual(u6HowManyAnswerRuntime("3a", false, 12), { quantity: 0, line: "How many? 0" }, "a letter is -2");

// The split: QualQuan keeps the quality byte; gold is all count.
assert.deepEqual(u6SplitStackAmountsRuntime(0x037, 0x020c, 5), { dropped: 0x0205, remaining: 0x0207 });
assert.deepEqual(u6SplitStackAmountsRuntime(0x058, 300, 120), { dropped: 120, remaining: 180 });

console.log("u6_drop_quantity_test: ok");
