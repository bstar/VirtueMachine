import assert from "node:assert/strict";
import {
  u6CrystalBallDegreesRuntime, u6CrystalBallHurtsRuntime, u6CrystalBallInRangeRuntime, u6CrystalBallPlaceRuntime, u6WizardEyeWaitsRuntime
} from "../u6_crystal_ball.ts";

// C_27A1_0205: digits then a compass letter; N and W negate, any other letter or none is 100.
assert.equal(u6CrystalBallDegreesRuntime("45N", "latitude"), -45);
assert.equal(u6CrystalBallDegreesRuntime("45s", "latitude"), 45);
assert.equal(u6CrystalBallDegreesRuntime("12e", "longitude"), 12);
assert.equal(u6CrystalBallDegreesRuntime("12W", "longitude"), -12);
assert.equal(u6CrystalBallDegreesRuntime("12E", "latitude"), 100);
assert.equal(u6CrystalBallDegreesRuntime("45", "latitude"), 100);
assert.equal(u6CrystalBallDegreesRuntime("x", "longitude"), 100);
assert.equal(u6CrystalBallDegreesRuntime("", "longitude"), 100);
assert.equal(u6CrystalBallDegreesRuntime("N", "latitude"), 0);

// The accepted ranges.
assert.ok(u6CrystalBallInRangeRuntime(-44, "latitude") && u6CrystalBallInRangeRuntime(80, "latitude"));
assert.ok(!u6CrystalBallInRangeRuntime(-45, "latitude") && !u6CrystalBallInRangeRuntime(81, "latitude"));
assert.ok(u6CrystalBallInRangeRuntime(-37, "longitude") && u6CrystalBallInRangeRuntime(88, "longitude"));
assert.ok(!u6CrystalBallInRangeRuntime(-38, "longitude") && !u6CrystalBallInRangeRuntime(89, "longitude"));
assert.ok(!u6CrystalBallInRangeRuntime(100, "latitude"));

// Eight tiles a degree from 0x130, 0x168; a quarter of that underground.
assert.deepEqual(u6CrystalBallPlaceRuntime(0, 0, 0), { x: 0x130, y: 0x168 });
assert.deepEqual(u6CrystalBallPlaceRuntime(-44, -37, 0), { x: 0x130 - 296, y: 0x168 - 352 });
assert.deepEqual(u6CrystalBallPlaceRuntime(10, 4, 2), { x: (0x130 + 32) >> 2, y: (0x168 + 80) >> 2 });

// INT 15: rolls under 15 hurt; INT 45 or more never.
assert.equal(u6CrystalBallHurtsRuntime(15, () => 14), true);
assert.equal(u6CrystalBallHurtsRuntime(15, () => 15), false);
assert.equal(u6CrystalBallHurtsRuntime(45, () => 1), false);

// The eye waits while it has moves and stands below TIL_0FC.
assert.equal(u6WizardEyeWaitsRuntime(41, 0x0fb), true);
assert.equal(u6WizardEyeWaitsRuntime(0, 0x010), false);
assert.equal(u6WizardEyeWaitsRuntime(5, 0x0fc), false);

console.log("u6_crystal_ball_test: ok");
