import assert from "node:assert/strict";
import { U6_DEFAULT_ACTOR_STATS, U6_NPC_STATUS, type U6ActorStatsRuntime } from "../../common/u6_actor_stats.ts";
import { isU6PotionTypeRuntime, u6PotionUseRuntime } from "../use_potion_runtime.ts";

const PLR = U6_NPC_STATUS.PLRCONTROL;
const stats = (over: Partial<U6ActorStatsRuntime> = {}): U6ActorStatsRuntime => ({ ...U6_DEFAULT_ACTOR_STATS, level: 2, hp: 20, ...over });
const never = () => { throw new Error("no roll expected"); };
const drink = (frame: number, over: Partial<U6ActorStatsRuntime> = {}, type?: number, rand: (lo: number, hi: number) => number = never) =>
  u6PotionUseRuntime({ frame, whom: { name: " Iolo ", type, stats: stats(over) }, rand });

assert.equal(isU6PotionTypeRuntime(0x113), true);
assert.equal(isU6PotionTypeRuntime(0x113 | 0x400), true, "the type is the low 10 bits");
assert.equal(isU6PotionTypeRuntime(0x112), false);

// No selection: "nothing", and the potion stays.
assert.deepEqual(u6PotionUseRuntime({ frame: 2, whom: null, rand: never }),
  { whomText: "nothing", lines: [], consumed: false, stats: null, showHit: false, halo: false, xray: false });

// Not under player control: "No effect" straight after the name, and the potion stays.
const npc = drink(2, { npc_status: 0 });
assert.deepEqual([npc.whomText, npc.lines, npc.consumed, npc.stats], ["Iolo", ["No effect"], false, null]);

// Orange wakes; on someone awake it does nothing but is still drunk.
assert.equal(drink(0, { npc_status: PLR | U6_NPC_STATUS.ASLEEP }).stats?.npc_status, PLR);
assert.deepEqual([drink(0).lines, drink(0).consumed, drink(0).stats], [["", "No effect"], true, null]);

// Red cures poison.
assert.equal(drink(1, { npc_status: PLR | U6_NPC_STATUS.POISONED | U6_NPC_STATUS.PROTECTED }).stats?.npc_status, PLR | U6_NPC_STATUS.PROTECTED);
assert.deepEqual(drink(1).lines, ["", "No effect"]);

// Yellow heals 1..30, up to MaxHP (30 per level); at or past MaxHP it fills.
assert.equal(drink(2, { hp: 20 }, undefined, (lo, hi) => { assert.deepEqual([lo, hi], [1, 30]); return 25; }).stats?.hp, 45);
assert.equal(drink(2, { hp: 40 }, undefined, () => 20).stats?.hp, 60, "40+20 is not under 60: set to MaxHP");
assert.equal(drink(2, { hp: 59 }, undefined, () => 1).stats?.hp, 60);
const dead = drink(2, { npc_status: PLR | U6_NPC_STATUS.DEAD });
assert.deepEqual([dead.lines, dead.consumed, dead.stats], [[], true, null], "the dead are not healed, the potion is gone");

// Green poisons and flashes, except types with MONSTER_IP.
assert.deepEqual([drink(3).stats?.npc_status, drink(3).showHit], [PLR | U6_NPC_STATUS.POISONED, true]);
assert.deepEqual([drink(3, {}, 0x160).lines, drink(3, {}, 0x160).stats], [["", "No effect"], null]);
assert.equal(drink(3, {}, 0x17a).stats?.npc_status, PLR | U6_NPC_STATUS.POISONED, "a type outside the class list has no bits");

// Blue sleeps, except types with MONSTER_UN; 0x1ad is poison-immune only.
assert.equal(drink(4, {}, 0x1ad).stats?.npc_status, PLR | U6_NPC_STATUS.ASLEEP);
assert.deepEqual(drink(4, {}, 0x16f).lines, ["", "No effect"]);

// Purple protects once.
assert.deepEqual([drink(5).stats?.npc_status, drink(5).halo], [PLR | U6_NPC_STATUS.PROTECTED, true]);
assert.deepEqual(drink(5, { npc_status: PLR | U6_NPC_STATUS.PROTECTED }).lines, ["", "No effect"]);

// Black makes invisible once.
assert.deepEqual([drink(6).stats?.invisible, drink(6).halo], [true, true]);
assert.deepEqual([drink(6, { invisible: true }).lines, drink(6, { invisible: true }).stats], [["", "No effect"], null]);

// White: x-ray, then "Done".
assert.deepEqual([drink(7).lines, drink(7).xray, drink(7).consumed, drink(7).stats], [["", "Done"], true, true, null]);

// Any other frame: nothing happens, but the potion is gone.
assert.deepEqual([drink(9).lines, drink(9).consumed], [[], true]);

console.log("use_potion_runtime_test: ok");
