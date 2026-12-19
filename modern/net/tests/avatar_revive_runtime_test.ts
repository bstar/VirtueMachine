import assert from "node:assert/strict";
import { U6_DEFAULT_ACTOR_STATS, U6_NPC_STATUS } from "../../common/u6_actor_stats.ts";
import {
  U6_REVIVE_LINES, U6_REVIVE_POSITION, u6IsDeadRuntime, u6ReviveCoordUseRuntime, u6ReviveStatsRuntime
} from "../avatar_revive_runtime.ts";

const PLR = U6_NPC_STATUS.PLRCONTROL;
const dead = {
  ...U6_DEFAULT_ACTOR_STATS, level: 3, hp: 0, int: 22, magic: 4, cursed: true, charmed: true, invisible: true,
  npc_status: PLR | U6_NPC_STATUS.DEAD | U6_NPC_STATUS.POISONED | U6_NPC_STATUS.ASLEEP | U6_NPC_STATUS.PARALYZED | U6_NPC_STATUS.PROTECTED
};
assert.equal(u6IsDeadRuntime(dead), true);
const revived = u6ReviveStatsRuntime({ ...dead, exp: 1000 }, 75);
assert.deepEqual(
  [revived.hp, revived.magic, revived.npc_status, revived.cursed, revived.charmed, revived.invisible, u6IsDeadRuntime(revived)],
  [90, 22, PLR | U6_NPC_STATUS.PROTECTED, false, false, false, false],
  "full hit points, magic from INT, ailments gone; protection is not among them"
);
assert.equal(dead.hp, 0, "the input is left alone");
assert.equal(revived.exp, 750, "karma below 98 keeps that share of the experience");
assert.equal(u6ReviveStatsRuntime({ ...dead, exp: 1000 }, 98).exp, 1000, "karma of 98 or more keeps it all");
assert.equal(u6ReviveStatsRuntime({ ...dead, exp: 333 }, 50).exp, 166);

assert.deepEqual(U6_REVIVE_POSITION, { x: 0x133, y: 0x160, z: 0 });
assert.deepEqual(U6_REVIVE_LINES, ["", "An unending darkness engulfs thee...", "", "A voice in the darkness intones, \"KAL LOR!\""]);
assert.equal(u6ReviveCoordUseRuntime(0x04c), "equip");
assert.equal(u6ReviveCoordUseRuntime(0x05a), "inven");

console.log("avatar_revive_runtime_test: ok");
