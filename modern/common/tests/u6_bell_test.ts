import assert from "node:assert/strict";
import { U6_BELL_SWING_STEPS, u6BellSwingFrameRuntime } from "../u6_bell.ts";

// Four redraws on each of the four frames.
assert.deepEqual(Array.from({ length: U6_BELL_SWING_STEPS }, (_, step) => u6BellSwingFrameRuntime(step)),
  [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);

console.log("u6_bell_test: ok");
