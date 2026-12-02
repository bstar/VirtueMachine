import assert from "node:assert/strict";
import { createOsiRandRuntime, serverRngSeedFromEnvRuntime, clockRngSeedRuntime } from "../server_rng_runtime.ts";

const a = createOsiRandRuntime(42);
const b = createOsiRandRuntime(42);
const draws = Array.from({ length: 200 }, () => a(1, 30));
assert.deepEqual(Array.from({ length: 200 }, () => b(1, 30)), draws, "a seed repeats the sequence");
assert.ok(draws.every((n) => Number.isInteger(n) && n >= 1 && n <= 30), "inclusive range");
assert.ok(draws.includes(1) && draws.includes(30), "both ends are drawn");
const os = createOsiRandRuntime();
for (let i = 0; i < 100; i++) {
  const n = os(0, 3);
  assert.ok(n >= 0 && n <= 3);
}
assert.equal(os(5, 5), 5);
assert.equal(a(7, 2), 7, "an empty range gives its low end");

assert.equal(serverRngSeedFromEnvRuntime({ VM_SERVER_RNG_SEED: "123" }), 123);
assert.equal(serverRngSeedFromEnvRuntime({ VM_SERVER_RNG_SEED: "abc" }), null);
assert.equal(serverRngSeedFromEnvRuntime({}), null);

// The clock's stream is its own: a seed gives a different, still repeatable seed.
assert.equal(clockRngSeedRuntime(null), null);
assert.equal(clockRngSeedRuntime(11), clockRngSeedRuntime(11));
assert.notEqual(clockRngSeedRuntime(11), 11);

console.log("server_rng_runtime_test: ok");
