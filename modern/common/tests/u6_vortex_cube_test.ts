import assert from "node:assert/strict";
import { u6VortexCubeWorksRuntime, U6_VORTEX_CODEX_PLACE } from "../u6_vortex_cube.ts";

const ready = {
  frames: [0, 1, 2, 3, 4, 5, 6, 7],
  hasBritannianLens: true,
  hasGargoyleLens: true,
  hasCodex: true,
  viewX: U6_VORTEX_CODEX_PLACE.x,
  viewY: U6_VORTEX_CODEX_PLACE.y + 3
};
assert.equal(u6VortexCubeWorksRuntime(ready), true);
// Each moonstone frame must be held; duplicates do not stand in for a missing one.
assert.equal(u6VortexCubeWorksRuntime({ ...ready, frames: [0, 1, 2, 3, 4, 5, 6, 6] }), false);
assert.equal(u6VortexCubeWorksRuntime({ ...ready, frames: [7, 6, 5, 4, 3, 2, 1, 0, 9] }), true);
assert.equal(u6VortexCubeWorksRuntime({ ...ready, hasBritannianLens: false }), false);
assert.equal(u6VortexCubeWorksRuntime({ ...ready, hasGargoyleLens: false }), false);
assert.equal(u6VortexCubeWorksRuntime({ ...ready, hasCodex: false }), false);
// Within five tiles of the Codex, inclusive.
assert.equal(u6VortexCubeWorksRuntime({ ...ready, viewX: U6_VORTEX_CODEX_PLACE.x + 5, viewY: U6_VORTEX_CODEX_PLACE.y - 5 }), true);
assert.equal(u6VortexCubeWorksRuntime({ ...ready, viewX: U6_VORTEX_CODEX_PLACE.x - 6 }), false);
assert.equal(u6VortexCubeWorksRuntime({ ...ready, viewY: U6_VORTEX_CODEX_PLACE.y + 6 }), false);

console.log("u6_vortex_cube_test: ok");
