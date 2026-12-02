import assert from "node:assert/strict";
import { u6BalloonPlansUseRuntime } from "../use_balloon_plans_runtime.ts";

// Nothing carried: every part's line, in order.
assert.deepEqual(u6BalloonPlansUseRuntime(() => null), {
  kind: "missing",
  lines: ["Missing a mammoth silk bag.", "Missing a balloon basket.", "Missing a cauldron.", "Missing a rope."]
});
// One missing: only its line.
assert.deepEqual(u6BalloonPlansUseRuntime((type) => (type === 0x093 ? null : `part-${type}`)), { kind: "missing", lines: ["Missing a cauldron."] });
// All four: they are used, and "Done!".
assert.deepEqual(u6BalloonPlansUseRuntime((type) => `part-${type}`), {
  kind: "built", lines: ["Done!"], parts: ["part-421", "part-422", "part-147", "part-284"]
});

console.log("use_balloon_plans_runtime_test: ok");
