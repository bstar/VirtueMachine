import assert from "node:assert/strict";
import { U6_DEFAULT_ACTOR_STATS, U6_NPC_STATUS, type U6ActorStatsRuntime } from "../../common/u6_actor_stats.ts";
import { u6StatusMinuteRuntime, type U6MinuteReadiedRuntime } from "../status_minute_runtime.ts";

const PLR = U6_NPC_STATUS.PLRCONTROL;
const stats = (over: Partial<U6ActorStatsRuntime> = {}): U6ActorStatsRuntime => ({ ...U6_DEFAULT_ACTOR_STATS, level: 2, hp: 40, int: 20, str: 20, ...over });

/** OSI_rand that replays `draws` and checks each range it is asked for. */
function scripted(draws: Array<[number, number, number]>) {
  let i = 0;
  const rand = (lo: number, hi: number) => {
    const next = draws[i++];
    assert.ok(next, `unexpected draw ${lo}..${hi}`);
    assert.deepEqual([lo, hi], [next[0], next[1]], `draw ${i}`);
    return next[2];
  };
  return { rand, done: () => assert.equal(i, draws.length, "every draw made") };
}
const run = (s: U6ActorStatsRuntime, readied: U6MinuteReadiedRuntime[], draws: Array<[number, number, number]>, minutes = 1) => {
  const r = scripted(draws);
  const out = u6StatusMinuteRuntime({ stats: s, readied, minutes, rand: r.rand });
  r.done();
  return out;
};

// Nothing to do: no draws, nothing changed.
assert.deepEqual(run(stats(), [], []), { stats: stats(), deleted: [], amounts: [], lines: [], killed: false, changed: false });

// A lit torch burns a minute on a 1 (half the time), and burns out when its minutes run out.
const torch = (amount: number): U6MinuteReadiedRuntime => ({ key: "t", type: 0x05a, frame: 1, amount });
assert.deepEqual(run(stats(), [torch(0x0205)], [[0, 1, 1]]).amounts, [{ key: "t", amount: 0x0204 }], "SubQuan keeps the quality");
assert.equal(run(stats(), [torch(200)], [[0, 1, 0]]).changed, false, "a 0 spares it this time");
const out = run(stats(), [torch(1)], [[0, 1, 1]]);
assert.deepEqual([out.deleted, out.lines], [["t"], ["A torch burned out."]]);
assert.equal(run(stats(), [{ key: "u", type: 0x05a, frame: 0, amount: 1 }], []).changed, false, "an unlit torch does not burn");

// Rings and the cloak vanish on their one-in-1001 roll.
const ring = run(stats({ invisible: true }), [{ key: "r", type: 0x102, frame: 0, amount: 0 }], [[0, 1000, 0x1ad]]);
assert.deepEqual([ring.deleted, ring.lines, ring.stats.invisible], [["r"], ["A ring has vanished!"], false]);
assert.equal(run(stats({ invisible: true }), [{ key: "r", type: 0x102, frame: 0, amount: 0 }], [[0, 1000, 3]]).changed, false,
  "a worn invisibility ring keeps invisibility from wearing off");
const regen = run(stats({ hp: 59 }), [{ key: "g", type: 0x101, frame: 0, amount: 0 }], [[0, 1000, 0x2de]], 1);
assert.deepEqual([regen.stats.hp, regen.lines], [60, ["A ring has vanished!"]], "it heals, then may vanish");
assert.equal(run(stats({ hp: 30 }), [{ key: "g", type: 0x101, frame: 0, amount: 0 }], [[0, 1000, 0]], 1).stats.hp, 31);
assert.deepEqual(run(stats(), [{ key: "c", type: 0x051, frame: 0, amount: 0 }], [[0, 1000, 0x24c]]).lines, ["A cloak has vanished!"]);

// Each minute: invisibility, protection, curse, paralysis and sleep may wear off; poison may bite.
assert.equal(run(stats({ invisible: true }), [], [[0, 63, 0], [1, 30, 20]]).stats.invisible, false, "INT 20 <= 20");
assert.equal(run(stats({ invisible: true }), [], [[0, 63, 0], [1, 30, 19]]).stats.invisible, true);
assert.equal(run(stats({ npc_status: PLR | U6_NPC_STATUS.PROTECTED }), [], [[0, 63, 0], [1, 30, 25]]).stats.npc_status, PLR);
assert.equal(run(stats({ cursed: true }), [], [[0, 15, 0], [1, 30, 17]]).stats.cursed, false, "cursed INT is 17, >= 17");
assert.equal(run(stats({ charmed: true }), [], [[0, 7, 0], [1, 30, 20]]).stats.charmed, false, "charm lifts when INT 20 >= 20");
assert.equal(run(stats({ charmed: true }), [], [[0, 7, 0], [1, 30, 21]]).stats.charmed, true);
assert.equal(run(stats({ npc_status: PLR | U6_NPC_STATUS.PARALYZED }), [], [[0, 3, 0], [1, 30, 20]]).stats.npc_status, PLR);
assert.equal(run(stats({ npc_status: PLR | U6_NPC_STATUS.ASLEEP }), [], [[0, 15, 0]]).stats.npc_status, PLR);
const bitten = run(stats({ npc_status: PLR | U6_NPC_STATUS.POISONED }), [], [[0, 7, 0], [0, 7, 3]], 2);
assert.equal(bitten.stats.hp, 39, "one bite in two minutes");
assert.equal(run(stats({ npc_status: PLR | U6_NPC_STATUS.POISONED | U6_NPC_STATUS.PROTECTED }), [], [[0, 63, 1]]).stats.hp, 40,
  "protection keeps poison off");
const dying = run(stats({ hp: 1, npc_status: PLR | U6_NPC_STATUS.POISONED }), [], [[0, 7, 0]]);
assert.deepEqual([dying.stats.hp, dying.killed, (dying.stats.npc_status & U6_NPC_STATUS.DEAD) !== 0], [0, true, true]);

console.log("status_minute_runtime_test: ok");
