/**
 * C_0A33_1355's pass over an actor under player control as time passes:
 * readied lit torches burn down, magic rings and the storm cloak may vanish,
 * a regeneration ring heals, and the actor's spells and ailments wear off
 * (invisibility, protection, curse, charm, paralysis, sleep) or bite (poison).
 * Pure: it mutates nothing it is given, and draws `rand` in the original order.
 *
 * Left out: the light radius (bp_0c), the storm cloak's
 * SpellFx[13], and the eruption and other world-wide rolls. Terrain damage
 * (C_0A33_0FEB) follows it in `terrain_damage_runtime.ts`.
 */
import {
  U6_NPC_STATUS, u6GetIntRuntime, u6GetStrRuntime, u6MaxHpRuntime, type U6ActorStatsRuntime
} from "../common/u6_actor_stats.ts";
import { U6_OBJ_INVISIBILITY_RING, U6_OBJ_STORM_CLOAK, U6_OBJ_TORCH } from "../common/u6_equipment.ts";
import { u6LooseHpRuntime } from "./trap_runtime.ts";

/** OBJ_101, the regeneration ring. */
export const U6_OBJ_REGENERATION_RING = 0x101;

/** BurnOutMsg (D_356A_01F3) */
export const U6_BURN_OUT_TEXT = "A torch burned out.";
/** RingVanishedMsg (D_356A_040E) */
export const u6VanishedTextRuntime = (what: "ring" | "cloak"): string => `A ${what} has vanished!`;

/** A readied object of the actor (FindInv, skipping INVEN), in inventory order. */
export type U6MinuteReadiedRuntime = { key: string; type: number; frame: number; amount: number };

export type U6StatusMinuteResultRuntime = {
  stats: U6ActorStatsRuntime;
  /** Objects deleted: burned-out torches and vanished rings or cloaks. */
  deleted: string[];
  /** New Amounts: torches burning down (SubQuan). */
  amounts: Array<{ key: string; amount: number }>;
  /** Console lines, in order. */
  lines: string[];
  /** LooseHP killed the actor (poison). */
  killed: boolean;
  /** Anything about the actor or its objects changed. */
  changed: boolean;
};

export function u6StatusMinuteRuntime(input: {
  stats: U6ActorStatsRuntime;
  readied: readonly U6MinuteReadiedRuntime[];
  minutes: number;
  rand: (lo: number, hi: number) => number;
}): U6StatusMinuteResultRuntime {
  const { rand } = input;
  const minutes = Math.max(0, Math.trunc(input.minutes));
  const stats = { ...input.stats };
  const result: U6StatusMinuteResultRuntime = { stats, deleted: [], amounts: [], lines: [], killed: false, changed: false };
  const before = JSON.stringify(input.stats);
  let ringKeepsInvisible = false;
  for (const obj of input.readied) {
    const type = Number(obj.type) & 0x3ff;
    let vanished: "ring" | "cloak" | null = null;
    if (type === U6_OBJ_TORCH && (Number(obj.frame) & 0x3f) === 1) {
      if (rand(0, 1)) {
        const quan = Number(obj.amount) & 0xff;
        if (quan <= minutes) {
          result.lines.push(U6_BURN_OUT_TEXT);
          result.deleted.push(obj.key);
        } else {
          result.amounts.push({ key: obj.key, amount: (Number(obj.amount) & 0xff00) | (quan - minutes) });
        }
      }
    } else if (type === U6_OBJ_INVISIBILITY_RING) {
      if (rand(0, 1000) === 0x1ad) {
        vanished = "ring";
        stats.invisible = false;
      } else {
        ringKeepsInvisible = true;
      }
    } else if (type === U6_OBJ_REGENERATION_RING) {
      const max = u6MaxHpRuntime(stats.level);
      stats.hp = stats.hp + minutes < max ? stats.hp + minutes : max;
      if (rand(0, 1000) === 0x2de) vanished = "ring";
    } else if (type === U6_OBJ_STORM_CLOAK) {
      if (rand(0, 1000) === 0x24c) vanished = "cloak";
    }
    if (vanished) {
      result.lines.push(u6VanishedTextRuntime(vanished));
      result.deleted.push(obj.key);
    }
  }
  for (let minute = 0; minute < minutes; minute += 1) {
    const has = (bit: number) => (stats.npc_status & bit) !== 0;
    if (stats.invisible && !ringKeepsInvisible && rand(0, 63) === 0 && u6GetIntRuntime(stats) <= rand(1, 30)) stats.invisible = false;
    if (has(U6_NPC_STATUS.PROTECTED) && rand(0, 63) === 0 && u6GetIntRuntime(stats) <= rand(1, 30)) stats.npc_status &= ~U6_NPC_STATUS.PROTECTED;
    if (stats.cursed && rand(0, 15) === 0 && u6GetIntRuntime(stats) >= rand(1, 30)) stats.cursed = false;
    // COMBAT_stopCharm: one under player control is GOOD again.
    if (stats.charmed && rand(0, 7) === 0 && u6GetIntRuntime(stats) >= rand(1, 30)) stats.charmed = false;
    if (has(U6_NPC_STATUS.PARALYZED) && rand(0, 3) === 0 && u6GetStrRuntime(stats) >= rand(1, 30)) stats.npc_status &= ~U6_NPC_STATUS.PARALYZED;
    // A player character is never in AI_SLEEP mode, so sleep always may end.
    if (has(U6_NPC_STATUS.ASLEEP) && rand(0, 15) === 0) stats.npc_status &= ~U6_NPC_STATUS.ASLEEP;
    if (has(U6_NPC_STATUS.POISONED) && !has(U6_NPC_STATUS.PROTECTED) && rand(0, 7) === 0) {
      if (u6LooseHpRuntime(stats, 1).killed) result.killed = true;
    }
  }
  stats.npc_status &= 0xff;
  result.changed = result.deleted.length > 0 || result.amounts.length > 0 || JSON.stringify(stats) !== before;
  return result;
}
