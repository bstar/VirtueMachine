import assert from "node:assert/strict";
import {
  U6_OBJLIST_WIND_OFFSET, u6FanWindRuntime, u6WindAtLevelRuntime, u6WindFromObjlistRuntime, u6WindNameRuntime, u6WindStepRuntime
} from "../wind_runtime.ts";

const objlist = (byte: number) => { const d = new Uint8Array(U6_OBJLIST_WIND_OFFSET + 1); d[U6_OBJLIST_WIND_OFFSET] = byte; return d; };
assert.equal(u6WindFromObjlistRuntime(objlist(2)), 2);
assert.equal(u6WindFromObjlistRuntime(objlist(0xff)), -1, "0xff is calm");
assert.equal(u6WindFromObjlistRuntime(objlist(9)), -1);
assert.equal(u6WindFromObjlistRuntime(null), -1);

assert.deepEqual([-1, 0, 1, 2, 7].map(u6WindNameRuntime), ["C ", "N ", "NE", "E ", "NW"]);

const rolls = (...values: number[]) => {
  const asked: Array<[number, number]> = [];
  const rand = (lo: number, hi: number) => { asked.push([lo, hi]); return values.shift()!; };
  return { rand, asked };
};
const kept = rolls(5);
assert.equal(u6WindStepRuntime(3, kept.rand), 3, "63 calls in 64 keep the wind");
assert.deepEqual(kept.asked, [[0, 63]]);
const changed = rolls(0, 0);
assert.equal(u6WindStepRuntime(3, changed.rand), -1, "a new wind may be calm");
assert.deepEqual(changed.asked, [[0, 63], [0, 8]]);
assert.equal(u6WindStepRuntime(3, rolls(0, 8).rand), 7);

assert.equal(u6WindAtLevelRuntime(4, 0), 4);
assert.equal(u6WindAtLevelRuntime(4, 5), 4, "the Gargoyle lands have wind");
assert.equal(u6WindAtLevelRuntime(4, 1), -1);
assert.equal(u6WindAtLevelRuntime(4, 4), -1);

assert.equal(u6FanWindRuntime(2, 0, rolls(1).rand), 3, "the fan turns the wind one step");
assert.equal(u6FanWindRuntime(7, 0, rolls(1).rand), 0, "NW turns to N");
assert.equal(u6FanWindRuntime(-1, 5, rolls(1).rand), 0, "calm turns to N");
assert.equal(u6FanWindRuntime(2, 0, rolls(0, 6).rand), 5, "and the wind may change straight after");
const below = rolls();
assert.equal(u6FanWindRuntime(2, 3, below.rand), 2, "below ground the breeze is gone at once");
assert.deepEqual(below.asked, []);

console.log("wind_runtime_test: ok");
