/**
 * Harmful ground (C_0A33_0FEB, TerrainDamage C_0A33_0D1D) for a player
 * character: webs, swamps, poison, fire and sleep fields, lava and the like.
 * It strikes when the character steps onto the cell and again each game
 * minute it stays there, unless a step already struck since the last minute
 * (IsSkipSomeTest). Pure: draws `rand` in the original order and returns new
 * stats.
 *
 * Player characters belong to no monster class, so the class immunities
 * (IsMonster_0001/0004/0008/0010) and OBJ_169/OBJ_16E's exemptions never apply.
 */
import { U6_NPC_STATUS, u6GetStrRuntime, type U6ActorStatsRuntime } from "../common/u6_actor_stats.ts";
import { u6LooseHpRuntime } from "./trap_runtime.ts";

/** TERRAIN_FLAG_08, IsTerrainDamage */
export const U6_TERRAIN_FLAG_DAMAGE = 0x08;
/** OBJ_01C, swamp boots: readied, they keep swamp poison off. */
export const U6_OBJ_SWAMP_BOOTS = 0x01c;

const WEB = 0x234;
const SWAMPS = [0x002, 0x003, 0x004, 0x005];
const POISON_FIELD = 0x48d;
const FIRES = [0x0dc, 0x0dd, 0x0de, 0x0df, 0x37a, 0x464, 0x465, 0x46a, 0x46b, 0x48c, 0x4a9];
const FIRE_FIELD_HOT = 0x48c;
const HURTS_1_8 = [0x5b2, 0x5b3, 0x5b4, 0x5b5, 0x5b6, 0x5b7, 0x232, 0x2db];
const HURTS_1_30 = [0x2dc, 0x3f2];
const SLEEP_FIELD = 0x48f;

/**
 * The tile that does harm on the cell, as C_0A33_0FEB looks for it: the map
 * tile first, then each object's tile in FindLoc order. Null when none does.
 */
export function u6TerrainDamageTileRuntime(mapTile: number, objectTiles: readonly number[], terrainType: ArrayLike<number> | null | undefined): number | null {
  const harms = (tile: number) => ((terrainType?.[tile & 0x7ff] ?? 0) & U6_TERRAIN_FLAG_DAMAGE) !== 0;
  if (harms(mapTile)) return mapTile & 0x7ff;
  const tile = objectTiles.find(harms);
  return tile === undefined ? null : tile & 0x7ff;
}

export type U6TerrainDamageResultRuntime = {
  stats: U6ActorStatsRuntime;
  /** Console lines ("`%s poisoned!", "`%s is stuck in a web!"). */
  lines: string[];
  /** COMBAT_showHit or LooseHP: the character visibly took it. */
  hit: boolean;
  killed: boolean;
  changed: boolean;
};

export function u6TerrainDamageRuntime(input: {
  tile: number;
  name: string;
  stats: U6ActorStatsRuntime;
  /** A readied OBJ_01C. */
  swampBoots: boolean;
  rand: (lo: number, hi: number) => number;
}): U6TerrainDamageResultRuntime {
  const stats = { ...input.stats };
  const result: U6TerrainDamageResultRuntime = { stats, lines: [], hit: false, killed: false, changed: false };
  const has = (bit: number) => (stats.npc_status & bit) !== 0;
  if (has(U6_NPC_STATUS.DEAD)) return result;
  const protectedNow = has(U6_NPC_STATUS.PROTECTED);
  const hurt = (damage: number) => {
    result.hit = true;
    if (u6LooseHpRuntime(stats, damage).killed) result.killed = true;
  };
  const tile = input.tile & 0x7ff;
  if (tile === WEB) {
    if (!protectedNow && u6GetStrRuntime(stats) < input.rand(1, 30)) {
      stats.npc_status |= U6_NPC_STATUS.PARALYZED;
      result.lines.push(`${input.name} is stuck in a web!`);
    }
  } else if ((SWAMPS.includes(tile) && !input.swampBoots) || tile === POISON_FIELD) {
    if (!protectedNow && !has(U6_NPC_STATUS.POISONED)) {
      stats.npc_status |= U6_NPC_STATUS.POISONED;
      result.lines.push(`${input.name} poisoned!`);
      result.hit = true;
    }
  } else if (FIRES.includes(tile)) {
    if (!protectedNow) hurt(tile === FIRE_FIELD_HOT ? input.rand(1, 30) : input.rand(1, 8));
  } else if (HURTS_1_8.includes(tile)) {
    if (!protectedNow) hurt(input.rand(1, 8));
  } else if (HURTS_1_30.includes(tile)) {
    if (!protectedNow) hurt(input.rand(1, 30));
  } else if (tile === SLEEP_FIELD) {
    if (!protectedNow && !has(U6_NPC_STATUS.ASLEEP)) {
      stats.npc_status |= U6_NPC_STATUS.ASLEEP;
      result.hit = true;
    }
  }
  stats.npc_status &= 0xff;
  result.changed = JSON.stringify(stats) !== JSON.stringify(input.stats);
  return result;
}
