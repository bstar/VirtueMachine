import assert from "node:assert/strict";
import { stormCloakStaticRuntime, wearsStormCloakRuntime } from "../ui/storm_cloak_static_runtime.ts";

// Status bits 3..4 are the coord use; 0x18 is readied.
assert.equal(wearsStormCloakRuntime([{ type: 0x051, status: 0x18 }]), true);
assert.equal(wearsStormCloakRuntime([{ type: 0x051, status: 0x10 }]), false, "in the bag");
assert.equal(wearsStormCloakRuntime([{ type: 0x102, status: 0x18 }]), false);
assert.equal(wearsStormCloakRuntime(null), false);

const calls: Array<[number, number]> = [];
const dots = stormCloakStaticRuntime((lo, hi) => { calls.push([lo, hi]); return calls.length; });
assert.equal(dots.length, 100);
assert.deepEqual(dots[0], { x: 1, y: 2 });
assert.ok(calls.every(([lo, hi]) => lo === 8 && hi === 167));

console.log("storm_cloak_static_test: ok");
