import assert from "node:assert/strict";
import { U6_DIRECTION_NAMES, U6_DIRECTION_STEPS, u6DirectionForKeyRuntime } from "../u6_direction.ts";

assert.equal(U6_DIRECTION_NAMES.length, 8);
assert.deepEqual(U6_DIRECTION_STEPS[0], [0, -1], "North is up");
assert.deepEqual(U6_DIRECTION_STEPS[3], [1, 1]);

// seg_0C9C: arrows, Home/PgUp/End/PgDn, and the keypad with NumLock on.
assert.deepEqual(["ArrowUp", "PageUp", "ArrowRight", "PageDown", "ArrowDown", "End", "ArrowLeft", "Home"].map((k) => u6DirectionForKeyRuntime(k)), [0, 1, 2, 3, 4, 5, 6, 7]);
assert.deepEqual(["8", "9", "6", "3", "2", "1", "4", "7"].map((k) => u6DirectionForKeyRuntime(k, `Numpad${k}`)), [0, 1, 2, 3, 4, 5, 6, 7]);
assert.equal(u6DirectionForKeyRuntime("8", "Digit8"), null, "the top row digits are not directions");
assert.equal(u6DirectionForKeyRuntime("Enter"), null);
assert.equal(u6DirectionForKeyRuntime("n", "KeyN"), null);

console.log("u6_direction_test: ok");
