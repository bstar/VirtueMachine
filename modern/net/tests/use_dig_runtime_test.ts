import assert from "node:assert/strict";
import { isU6DigToolTypeRuntime, u6DigUseRuntime, type DigUseInputRuntime } from "../use_dig_runtime.ts";

const rolls = (...values: number[]) => {
  const asked: Array<[number, number]> = [];
  const rand = (lo: number, hi: number) => { asked.push([lo, hi]); return values.shift() ?? 1; };
  return { rand, asked };
};
const dig = (over: Partial<DigUseInputRuntime>) => u6DigUseRuntime({
  readied: true, x: 100, y: 100, z: 2, tileAt: () => 0x06d, holeAt: () => false, rand: rolls().rand, ...over
});

assert.ok(isU6DigToolTypeRuntime(0x067) && isU6DigToolTypeRuntime(0x068 | (3 << 10)));
assert.ok(!isU6DigToolTypeRuntime(0x069));

assert.deepEqual(dig({ readied: false }), { kind: "text", text: "Not readied." });
assert.deepEqual(dig({}), { kind: "prompt", text: "Direction:" }, "asks first");

const fountain = rolls(0);
assert.deepEqual(dig({ dir: 2, rand: fountain.rand }), {
  kind: "dig", direction: "East.", text: "You find a water fountain.", spawn: { type: 0x0ea, amount: 0, x: 101, y: 100, z: 2 }
});
assert.deepEqual(fountain.asked, [[0, 31]]);
const nugget = rolls(5, 0);
assert.deepEqual(dig({ dir: 7, rand: nugget.rand }), {
  kind: "dig", direction: "Northwest.", text: "You find a gold nugget.", spawn: { type: 0x059, amount: 1, x: 99, y: 99, z: 2 }
});
assert.deepEqual(nugget.asked, [[0, 31], [0, 9]]);
assert.deepEqual(dig({ dir: 4, rand: rolls(5, 5).rand }), { kind: "dig", direction: "South.", text: "Failed", spawn: null });

const tiles: number[] = [];
dig({ dir: 3, tileAt: (x, y, z) => { tiles.push(x, y, z); return 0x06c; } });
assert.deepEqual(tiles, [101, 101, 2], "digs the cell that way");
assert.deepEqual(dig({ dir: 0, tileAt: () => 0x06b }), { kind: "dig", direction: "North.", text: "No effect", spawn: null }, "only dirt floors");
assert.deepEqual(dig({ dir: 0, z: 0 }), { kind: "dig", direction: "North.", text: "No effect", spawn: null }, "no finds on the surface");
assert.deepEqual(dig({ dir: 0, z: 5 }), { kind: "dig", direction: "North.", text: "No effect", spawn: null }, "nor in the Gargoyle lands");

assert.deepEqual(dig({ dir: 0, z: 0, x: 0x2c3, y: 0x344 }), {
  kind: "dig", direction: "North.", text: "You dig a hole.", spawn: { type: 0x134, amount: 0x1300, x: 0x2c3, y: 0x343, z: 0 }
}, "the pirates' cave");
assert.deepEqual(dig({ dir: 0, z: 0, x: 0x2c3, y: 0x344, holeAt: () => true }), { kind: "dig", direction: "North.", text: "No effect", spawn: null }, "once");

console.log("use_dig_runtime_test: ok");
