import assert from "node:assert/strict";
import { u6DrunkStaggerRuntime, u6SoberHourRuntime, u6StepSqueezedRuntime } from "../u6_step.ts";

// C_1E0F_1B0E: OSI_rand(0, 1) is rolled only past three drinks, then the way 0..7.
const rolls = (values: number[]) => {
  const asked: Array<[number, number]> = [];
  return { asked, rand: (lo: number, hi: number) => { asked.push([lo, hi]); return values.shift() ?? 0; } };
};
{
  const r = rolls([1, 6]);
  assert.equal(u6DrunkStaggerRuntime(3, r.rand), null);
  assert.deepEqual(r.asked, [], "three drinks roll nothing");
  assert.equal(u6DrunkStaggerRuntime(4, r.rand), 6);
  assert.deepEqual(r.asked, [[0, 1], [0, 7]]);
}
{
  const r = rolls([0]);
  assert.equal(u6DrunkStaggerRuntime(9, r.rand), null);
  assert.deepEqual(r.asked, [[0, 1]], "a steady step rolls once");
}

// Diagonals squeezed between two blocked cells are refused; one open side lets them through.
const open = (cells: string[]) => (ox: number, oy: number) => cells.includes(`${ox},${oy}`);
assert.equal(u6StepSqueezedRuntime(1, 1, open([])), true);
assert.equal(u6StepSqueezedRuntime(1, 1, open(["1,0"])), false);
assert.equal(u6StepSqueezedRuntime(1, 1, open(["0,1"])), false);
assert.equal(u6StepSqueezedRuntime(1, 0, open([])), false, "a straight step is never squeezed");

assert.equal(u6SoberHourRuntime(2), 1);
assert.equal(u6SoberHourRuntime(0), 0);

console.log("u6_step_test: ok");
