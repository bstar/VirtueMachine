import assert from "node:assert/strict";
import { U6_DEFAULT_ACTOR_STATS, U6_NPC_STATUS, type U6ActorStatsRuntime } from "../../common/u6_actor_stats.ts";
import { u6TerrainDamageRuntime, u6TerrainDamageTileRuntime } from "../terrain_damage_runtime.ts";

const PLR = U6_NPC_STATUS.PLRCONTROL;
const stats = (over: Partial<U6ActorStatsRuntime> = {}): U6ActorStatsRuntime => ({ ...U6_DEFAULT_ACTOR_STATS, level: 2, hp: 40, str: 20, npc_status: PLR, ...over });
function hit(tile: number, s: U6ActorStatsRuntime, draws: Array<[number, number, number]>, swampBoots = false) {
  let i = 0;
  const out = u6TerrainDamageRuntime({
    tile, name: "Iolo", stats: s, swampBoots,
    rand: (lo, hi) => {
      const next = draws[i++];
      assert.ok(next, `unexpected draw ${lo}..${hi}`);
      assert.deepEqual([lo, hi], [next[0], next[1]]);
      return next[2];
    }
  });
  assert.equal(i, draws.length, "every draw made");
  return out;
}

// The map tile comes first, then object tiles in FindLoc order.
const terrain = new Uint8Array(0x800);
terrain[0x0dc] = 0x08; terrain[0x234] = 0x08; terrain[0x100] = 0x02;
assert.equal(u6TerrainDamageTileRuntime(0x0dc, [0x234], terrain), 0x0dc);
assert.equal(u6TerrainDamageTileRuntime(0x100, [0x050, 0x234], terrain), 0x234);
assert.equal(u6TerrainDamageTileRuntime(0x100, [0x050], terrain), null);
assert.equal(u6TerrainDamageTileRuntime(0x0dc, [], null), null);

// A web holds the weak: STR below the roll.
const web = hit(0x234, stats(), [[1, 30, 21]]);
assert.deepEqual([web.stats.npc_status, web.lines], [PLR | U6_NPC_STATUS.PARALYZED, ["Iolo is stuck in a web!"]]);
assert.equal(hit(0x234, stats(), [[1, 30, 20]]).changed, false, "STR 20 is not below 20");
assert.equal(hit(0x234, stats({ npc_status: PLR | U6_NPC_STATUS.PROTECTED }), []).changed, false);

// Swamps poison, unless swamp boots are readied; a poison field always does.
assert.deepEqual(hit(0x003, stats(), []).lines, ["Iolo poisoned!"]);
assert.equal(hit(0x003, stats(), [], true).changed, false, "swamp boots");
assert.deepEqual(hit(0x48d, stats(), [], true).lines, ["Iolo poisoned!"], "boots do not help in a poison field");
assert.equal(hit(0x48d, stats({ npc_status: PLR | U6_NPC_STATUS.POISONED }), []).changed, false, "already poisoned");

// Fire burns 1-8, the hot field 1-30; lava and the like the same.
assert.equal(hit(0x0dc, stats(), [[1, 8, 5]]).stats.hp, 35);
assert.equal(hit(0x48c, stats(), [[1, 30, 25]]).stats.hp, 15);
assert.equal(hit(0x5b2, stats(), [[1, 8, 2]]).stats.hp, 38);
assert.equal(hit(0x2dc, stats(), [[1, 30, 30]]).stats.hp, 10);
assert.equal(hit(0x0dc, stats({ npc_status: PLR | U6_NPC_STATUS.PROTECTED }), []).changed, false, "protection, and no roll");
const burned = hit(0x48c, stats({ hp: 3 }), [[1, 30, 4]]);
assert.deepEqual([burned.killed, burned.stats.hp], [true, 0]);

// A sleep field puts the character to sleep, quietly.
const slept = hit(0x48f, stats(), []);
assert.deepEqual([slept.stats.npc_status, slept.lines, slept.hit], [PLR | U6_NPC_STATUS.ASLEEP, [], true]);

// The dead are past harm.
assert.equal(hit(0x0dc, stats({ hp: 0, npc_status: PLR | U6_NPC_STATUS.DEAD }), []).changed, false);

console.log("terrain_damage_runtime_test: ok");
