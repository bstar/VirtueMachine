import assert from "node:assert/strict";
import {
  U6_KARMA_DEFAULT,
  normalizeU6KarmaRuntime,
  u6AddKarmaRuntime,
  u6DeathExperienceRuntime,
  u6SubKarmaRuntime,
  u6TalkAddKarmaRuntime
} from "../u6_karma.ts";

assert.equal(U6_KARMA_DEFAULT, 75);
// SubKarma: down to 0.
assert.equal(u6SubKarmaRuntime(75, 5), 70);
assert.equal(u6SubKarmaRuntime(3, 5), 0);
assert.equal(u6SubKarmaRuntime(5, 5), 0);
// AddKarma: up to 99.
assert.equal(u6AddKarmaRuntime(90, 9), 99);
assert.equal(u6AddKarmaRuntime(95, 10), 99);
assert.equal(u6AddKarmaRuntime(50, 10), 60);
// The conversation's ADDKARMA adds into the byte first.
assert.equal(u6TalkAddKarmaRuntime(95, 10), 99);
assert.equal(u6TalkAddKarmaRuntime(90, 200), 34, "90 + 200 wraps to 34 in the byte, under the cap");
// The experience a death leaves.
assert.equal(u6DeathExperienceRuntime(1000, 84), 840);
assert.equal(u6DeathExperienceRuntime(1000, 97), 970);
assert.equal(u6DeathExperienceRuntime(1000, 98), 1000);
assert.equal(u6DeathExperienceRuntime(9999, 0), 0);

assert.equal(normalizeU6KarmaRuntime(undefined, 84), 84);
assert.equal(normalizeU6KarmaRuntime(60), 60);
assert.equal(normalizeU6KarmaRuntime("60"), U6_KARMA_DEFAULT);

console.log("u6_karma_test: ok");
