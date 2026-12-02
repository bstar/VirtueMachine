import assert from "node:assert/strict";
import { u6TelescopePathRuntime } from "../u6_telescope.ts";

// North from 10,50 over open ground: the view moves 41 tiles.
const open = u6TelescopePathRuntime({ x: 10, y: 50 }, 0, () => 0x001);
assert.equal(open.length, 41);
assert.deepEqual(open[0], { x: 10, y: 49 });
assert.deepEqual(open.at(-1), { x: 10, y: 9 });

// It stops on the first tile of TIL_0FC or above, showing it.
const wall = u6TelescopePathRuntime({ x: 10, y: 50 }, 3, (x) => (x === 13 ? 0x0fc : 0x0fb));
assert.deepEqual(wall, [{ x: 11, y: 51 }, { x: 12, y: 52 }, { x: 13, y: 53 }]);

console.log("u6_telescope_test: ok");
