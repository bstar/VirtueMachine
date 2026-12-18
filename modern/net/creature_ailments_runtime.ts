/**
 * A creature's ailments, kept as the original keeps any actor's: the
 * NPCStatus bits (PROTECTED, PARALYZED, ASLEEP, POISONED) and ObjStatus
 * CURSED, INVISIBLE and CHARMED. The attributes the original reads through them (GetStr, GetDex,
 * GetInt, __GetProtection), the sleep that lays a creature down in its
 * body's shape (SetTypeUnconscious) and the blow that wakes it
 * (COMBAT_showHit), and C_0A33_1355's minute pass, in which they wear off or
 * bite.
 */

import { U6_NPC_STATUS } from "../common/u6_actor_stats.ts";
import { u6CreatureDeathRuntime, u6MonsterFlagsRuntime, U6_MONSTER_FLAG } from "../common/u6_combat.ts";
import { U6_AI, type U6RandRuntime } from "../common/u6_creature.ts";
import type { ServerCreatureRuntime } from "./creature_runtime.ts";

const has = (c: Pick<ServerCreatureRuntime, "status">, bit: number) => ((c.status ?? 0) & bit) !== 0;

/** Cursed actors lose 3 points of an attribute, down to 1. */
const cursed = (c: Pick<ServerCreatureRuntime, "cursed">, value: number) => c.cursed ? Math.max(1, value - 3) : value;

/** GetStr (C_2337_03E7) for a creature. */
export function u6CreatureStrRuntime(c: ServerCreatureRuntime): number {
  return cursed(c, c.str);
}

/** GetDex (C_2337_0411) for a creature: 1 asleep. SpellFx[14] (time stop) is not cast yet. */
export function u6CreatureDexRuntime(c: ServerCreatureRuntime): number {
  if (has(c, U6_NPC_STATUS.ASLEEP)) return 1;
  return cursed(c, c.dex);
}

/** GetInt (C_2337_0458) for a creature. */
export function u6CreatureIntRuntime(c: ServerCreatureRuntime): number {
  return cursed(c, c.int);
}

/** __GetProtection's last part: a curse takes three points off the armour, protection adds three. */
export function u6CreatureProtectionAdjustRuntime(c: ServerCreatureRuntime): number {
  return (c.cursed ? -3 : 0) + (has(c, U6_NPC_STATUS.PROTECTED) ? 3 : 0);
}

/** Whether the turn scheduler (seg_1E0F) passes the creature over: paralyzed, or asleep (no creature keeps a schedule). */
export function u6CreatureIdleRuntime(c: Pick<ServerCreatureRuntime, "status">): boolean {
  return has(c, U6_NPC_STATUS.PARALYZED) || has(c, U6_NPC_STATUS.ASLEEP);
}

/** The types whose shape SetTypeUnconscious keeps as it is (OrigShapeType): the dragon, the many-part beasts, the serpent, the ship. */
function keepsItsShape(type: number): boolean {
  return type === 0x19b || type >= 0x1aa || type === 0x19d || type === 0x19c;
}

/**
 * SetAsleep and SetTypeUnconscious for a creature that lives: it lies in
 * its body's shape (DeadShape, type and frame) unless its class vanishes
 * (MONSTER_1000) or it has none. OrigShapeType, which it wakes to, is its
 * type at frame 0 (AddMonster), or its shape now for those that keep it.
 */
export function u6CreatureFallAsleepRuntime(c: ServerCreatureRuntime): void {
  c.status = (c.status ?? 0) | U6_NPC_STATUS.ASLEEP;
  c.awake = keepsItsShape(c.type) ? { type: c.type, frame: c.frame } : { type: c.type, frame: 0 };
  const { remains } = u6CreatureDeathRuntime(c.type, c.frame);
  // OBJ_1AE takes its body's shape only as it dies.
  const body = c.type !== 0x1ae && remains && remains.type !== c.type && !(u6MonsterFlagsRuntime(c.type) & U6_MONSTER_FLAG.VANISHES) ? remains : null;
  if (body) {
    c.type = body.type;
    c.frame = body.frame;
  }
}

/** ClrAsleep, and ObjShapeType back to OrigShapeType. Returns whether it was asleep. */
export function u6CreatureWakeRuntime(c: ServerCreatureRuntime): boolean {
  if (!has(c, U6_NPC_STATUS.ASLEEP)) return false;
  c.status = (c.status ?? 0) & ~U6_NPC_STATUS.ASLEEP;
  const shape = c.awake ?? { type: c.type, frame: 0 };
  c.type = shape.type;
  c.frame = shape.frame;
  c.awake = null;
  return true;
}

/**
 * C_1944_0CA3's charm taking hold: it keeps its alignment (SetBKAlignment),
 * takes the charmer's, and assaults; COMBAT_showHit wakes it.
 */
export function u6CreatureCharmRuntime(c: ServerCreatureRuntime, alignment: number): void {
  c.bk_alignment = c.alignment;
  c.charmed = true;
  c.alignment = alignment;
  c.mode = U6_AI.ASSAULT;
  u6CreatureWakeRuntime(c);
}

/**
 * COMBAT_stopCharm: its own alignment again, and its mode. Multiplayer:
 * there is no party in combat (InCombat) for a creature to be part of; it
 * goes back to the mode it fights in (NPCComMode), as the original's does
 * when the party is in combat.
 */
export function u6CreatureStopCharmRuntime(c: ServerCreatureRuntime): void {
  c.charmed = false;
  c.alignment = c.bk_alignment ?? c.alignment;
  c.mode = c.comMode;
}

/**
 * C_0A33_1355's pass over a creature for one minute, its rolls in the
 * original's order: invisibility, protection and curse may wear off,
 * charm, paralysis and sleep end, and poison takes a point (`loseHp`,
 * LooseHP; it may kill).
 */
export function u6CreatureMinuteRuntime(c: ServerCreatureRuntime, rand: U6RandRuntime, loseHp: (c: ServerCreatureRuntime, points: number) => void): void {
  if (c.invisible && rand(0, 63) === 0 && u6CreatureIntRuntime(c) <= rand(1, 30)) c.invisible = false;
  if (has(c, U6_NPC_STATUS.PROTECTED) && rand(0, 63) === 0 && u6CreatureIntRuntime(c) <= rand(1, 30)) c.status = (c.status ?? 0) & ~U6_NPC_STATUS.PROTECTED;
  if (c.cursed && rand(0, 15) === 0 && u6CreatureIntRuntime(c) >= rand(1, 30)) c.cursed = false;
  if (c.charmed && rand(0, 7) === 0 && u6CreatureIntRuntime(c) >= rand(1, 30)) u6CreatureStopCharmRuntime(c);
  if (has(c, U6_NPC_STATUS.PARALYZED) && rand(0, 3) === 0 && u6CreatureStrRuntime(c) >= rand(1, 30)) c.status = (c.status ?? 0) & ~U6_NPC_STATUS.PARALYZED;
  if (has(c, U6_NPC_STATUS.ASLEEP) && rand(0, 15) === 0) u6CreatureWakeRuntime(c);
  if (has(c, U6_NPC_STATUS.POISONED) && !has(c, U6_NPC_STATUS.PROTECTED) && rand(0, 7) === 0) loseHp(c, 1);
}
