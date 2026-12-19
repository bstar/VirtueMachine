/**
 * The Avatar's death and return (C_1E0F_4AFA, C_101C_0ACC): when the Avatar
 * is dead at its turn, darkness falls, Lord British's voice intones KAL LOR,
 * and the Avatar wakes in his castle. The corpse (C_1184_1B3A) gives its
 * inventory back (C_1184_1C52): everything goes into the bag but OBJ_04C,
 * which is readied. Hit points are full, the curse, charm, invisibility,
 * poison, sleep and paralysis are gone, and magic points equal intelligence.
 *
 * Multiplayer deviations: each player character returns on its own, at its
 * next step or game minute, with no corpse left in between; the world clock
 * does not run on to Lord British's hours; and the experience karma takes
 * (ExpPoints * KARMA / 100 below 98 karma) is taken from the character's own
 * karma.
 */
import { U6_NPC_STATUS, u6MaxHpRuntime, type U6ActorStatsRuntime } from "../common/u6_actor_stats.ts";
import { u6DeathExperienceRuntime } from "../common/u6_karma.ts";

/** PartyTeleport(0x133, 0x160, 0): Lord British's castle. */
export const U6_REVIVE_POSITION = Object.freeze({ x: 0x133, y: 0x160, z: 0 });
/** OBJ_04C goes back readied (InsertObj EQUIP); everything else into the bag. */
export const U6_OBJ_REVIVE_READIED = 0x04c;
/** D_356A_032D, D_356A_0354 */
export const U6_REVIVE_LINES: readonly string[] = [
  "",
  "An unending darkness engulfs thee...",
  "",
  "A voice in the darkness intones, \"KAL LOR!\""
];

export function u6IsDeadRuntime(stats: Pick<U6ActorStatsRuntime, "npc_status">): boolean {
  return (stats.npc_status & U6_NPC_STATUS.DEAD) !== 0;
}

/** The revived Avatar's stats (ClrDead, MAGIC = INTEL, Rst_0046, Rstbis_001e, MaxHP, and the experience KARMA leaves). */
export function u6ReviveStatsRuntime(stats: U6ActorStatsRuntime, karma: number): U6ActorStatsRuntime {
  const clear = U6_NPC_STATUS.DEAD | U6_NPC_STATUS.POISONED | U6_NPC_STATUS.ASLEEP | U6_NPC_STATUS.PARALYZED;
  return {
    ...stats,
    npc_status: stats.npc_status & ~clear & 0xff,
    magic: stats.int,
    hp: u6MaxHpRuntime(stats.level),
    exp: u6DeathExperienceRuntime(stats.exp, karma),
    cursed: false,
    charmed: false,
    invisible: false
  };
}

/** Where a held object goes as the corpse gives it back. */
export function u6ReviveCoordUseRuntime(type: unknown): "equip" | "inven" {
  return (Number(type) & 0x3ff) === U6_OBJ_REVIVE_READIED ? "equip" : "inven";
}
