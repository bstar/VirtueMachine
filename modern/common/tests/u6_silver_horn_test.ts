import assert from "node:assert/strict";
import test from "node:test";
import { u6SilverHornEmbryoQuanRuntime, u6SilverHornSiteRuntime } from "../u6_silver_horn.ts";

/** Rolls from a list, checking each range asked for. */
function rolls(...values: Array<[number, number, number]>) {
  return (lo: number, hi: number) => {
    const next = values.shift();
    assert.ok(next, "no more rolls");
    assert.deepEqual([lo, hi], [next[0], next[1]]);
    return next[2];
  };
}

test("each side of the screen, and the cells about the egg that must be free", () => {
  const at = { x: 100, y: 200 };
  const asked: string[] = [];
  const site = u6SilverHornSiteRuntime(at, rolls([0, 3, 0], [0, 10, 4]), (x, y) => { asked.push(`${x},${y}`); return true; });
  assert.deepEqual(site, { x: 94, y: 198 });
  assert.deepEqual(asked, ["94,198", "93,198", "94,199", "93,199", "95,198", "94,197"]);
  assert.deepEqual(u6SilverHornSiteRuntime(at, rolls([0, 3, 1], [0, 10, 10]), () => true), { x: 104, y: 193 });
  assert.deepEqual(u6SilverHornSiteRuntime(at, rolls([0, 3, 2], [0, 10, 0]), () => true), { x: 107, y: 194 });
  assert.deepEqual(u6SilverHornSiteRuntime(at, rolls([0, 3, 3], [0, 10, 6]), () => true), { x: 100, y: 206 });
});

test("eight tries, then none", () => {
  const tries: Array<[number, number, number]> = [];
  for (let i = 0; i < 8; i++) tries.push([0, 3, 0], [0, 10, 0]);
  let asked = 0;
  assert.equal(u6SilverHornSiteRuntime({ x: 50, y: 50 }, rolls(...tries), () => { asked += 1; return false; }), null);
  assert.equal(asked, 8, "a blocked cell ends a try");
});

test("the embryo's length is rolled 4 to 8", () => {
  assert.equal(u6SilverHornEmbryoQuanRuntime(rolls([4, 8, 6])), 6);
});
