import assert from "node:assert/strict";
import {
  U6_DEFAULT_ACTOR_STATS,
  U6_NPC_STATUS,
  normalizeU6ActorStatsRuntime,
  u6GetDexRuntime,
  u6GetIntRuntime,
  u6GetStrRuntime,
  u6MaxHpRuntime,
  u6ActorRespondsRuntime,
  u6ActorTakesTurnRuntime,
  u6DraggedUnderTurnRuntime
} from "../u6_actor_stats.ts";

const avatar = normalizeU6ActorStatsRuntime({ str: 25, dex: 21, int: 22, hp: 139, level: 6, exp: 1826, magic: 44, npc_status: 0xc0, cursed: false });
assert.deepEqual(avatar, { str: 25, dex: 21, int: 22, hp: 139, level: 6, exp: 1826, magic: 44, npc_status: 0xc0, cursed: false, invisible: false, charmed: false });
assert.deepEqual(normalizeU6ActorStatsRuntime(null), { ...U6_DEFAULT_ACTOR_STATS });
assert.equal(normalizeU6ActorStatsRuntime({ dex: "x" }, avatar).dex, 21, "bad values fall back");
assert.equal(normalizeU6ActorStatsRuntime({ str: 0x123 }).str, 0x23, "attributes are bytes");
assert.equal(normalizeU6ActorStatsRuntime({ exp: 20000 }).exp, 9999);

// seg_2337 accessors.
assert.equal(u6GetStrRuntime(avatar), 25);
assert.equal(u6GetDexRuntime({ ...avatar, cursed: true }), 18, "a curse costs 3");
assert.equal(u6GetIntRuntime({ ...avatar, int: 2, cursed: true }), 1, "down to 1");
assert.equal(u6GetDexRuntime({ ...avatar, npc_status: avatar.npc_status | U6_NPC_STATUS.ASLEEP }), 1, "sleepers have dexterity 1");
assert.equal(u6MaxHpRuntime(6), 180);
assert.equal(u6MaxHpRuntime(0), 1);
assert.equal(u6MaxHpRuntime(9), 255);

// The scheduler skips the paralyzed, the sleeping and the dead.
assert.equal(u6ActorTakesTurnRuntime({ npc_status: 0x80 | 0x01 | 0x08 }), true, "protected and poisoned still act");
for (const bit of [0x02, 0x04, 0x10]) assert.equal(u6ActorTakesTurnRuntime({ npc_status: 0x80 | bit }), false);
assert.equal(u6ActorRespondsRuntime({ npc_status: 0x80 }), true);
assert.equal(u6ActorRespondsRuntime({ npc_status: 0x80, charmed: true }), false, "a charmed character fails to respond");
assert.equal(u6ActorTakesTurnRuntime({ npc_status: 0x80 }), true, "but still stands in the way");
assert.equal(u6ActorRespondsRuntime({ npc_status: 0x80, dragged_under: true }), false, "nor does one a corpser holds");
assert.equal(normalizeU6ActorStatsRuntime({ dragged_under: true }).dragged_under, true);
assert.equal("dragged_under" in normalizeU6ActorStatsRuntime({}), false);

// C_1E0F_0FA9: OSI_rand(1, 30) under the strength lets go; else OSI_rand(1, 15) hit points.
{
  const rolls = [24, 7, 12];
  const rand = () => rolls.shift() as number;
  assert.deepEqual(u6DraggedUnderTurnRuntime(25, rand), { regurgitated: true });
  assert.deepEqual(u6DraggedUnderTurnRuntime(7, rand), { regurgitated: false, damage: 12 });
}

console.log("u6_actor_stats_test: ok");
