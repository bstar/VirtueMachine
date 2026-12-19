/**
 * Actor attributes as the original keeps them in savegame\objlist (seg_0C9C
 * load): STREN, DEXTE, INTEL, HitPoints, Level, ExpPoints, MAGIC and the
 * NPCStatus bits, plus the CURSED, CHARMED and INVISIBLE bits of ObjStatus. Accessors follow seg_2337.
 */
export const U6_NPC_STATUS = {
  PROTECTED: 0x01,
  PARALYZED: 0x02,
  ASLEEP: 0x04,
  POISONED: 0x08,
  DEAD: 0x10,
  PLRCONTROL: 0x80
} as const;

export type U6ActorStatsRuntime = {
  str: number;
  dex: number;
  int: number;
  hp: number;
  level: number;
  exp: number;
  magic: number;
  /** NPCStatus byte: alignment and the U6_NPC_STATUS bits. */
  npc_status: number;
  /** ObjStatus CURSED (0x40). */
  cursed: boolean;
  /** ObjStatus INVISIBLE (0x02). */
  invisible: boolean;
  /** ObjStatus CHARMED (0x04): under another's spell, out of the player's hands. */
  charmed?: boolean;
  /** NPCFlag 0x10 (IsDraggedUnder): dragged under by a corpser, unseen, until it is regurgitated. */
  dragged_under?: boolean;
};

/** A new character before objlist values are known. */
export const U6_DEFAULT_ACTOR_STATS: Readonly<U6ActorStatsRuntime> = Object.freeze({
  str: 10, dex: 10, int: 10, hp: 30, level: 1, exp: 0, magic: 0, npc_status: U6_NPC_STATUS.PLRCONTROL, cursed: false, invisible: false, charmed: false
});

const byte = (value: unknown, fallback: number): number => {
  const n = Number(value);
  return Number.isInteger(n) ? n & 0xff : fallback;
};

export function normalizeU6ActorStatsRuntime(raw: unknown, fallback: Readonly<U6ActorStatsRuntime> = U6_DEFAULT_ACTOR_STATS): U6ActorStatsRuntime {
  const src = raw && typeof raw === "object" ? raw as Partial<Record<keyof U6ActorStatsRuntime, unknown>> : {};
  const exp = Number(src.exp);
  return {
    str: byte(src.str, fallback.str),
    dex: byte(src.dex, fallback.dex),
    int: byte(src.int, fallback.int),
    hp: byte(src.hp, fallback.hp),
    level: byte(src.level, fallback.level),
    exp: Number.isInteger(exp) ? Math.max(0, Math.min(9999, exp)) : fallback.exp,
    magic: byte(src.magic, fallback.magic),
    npc_status: byte(src.npc_status, fallback.npc_status),
    cursed: typeof src.cursed === "boolean" ? src.cursed : fallback.cursed,
    invisible: typeof src.invisible === "boolean" ? src.invisible : fallback.invisible,
    charmed: typeof src.charmed === "boolean" ? src.charmed : (fallback.charmed ?? false),
    ...(src.dragged_under === true ? { dragged_under: true } : {})
  };
}

/** Cursed actors lose 3 points of an attribute, down to 1 (C_2337_03E7 and its siblings). */
function cursedAttribute(value: number, cursed: boolean): number {
  return cursed ? Math.max(1, value - 3) : value;
}

/** GetStr (C_2337_03E7). */
export function u6GetStrRuntime(stats: U6ActorStatsRuntime): number {
  return cursedAttribute(stats.str, stats.cursed);
}

/**
 * GetDex (C_2337_0411). The SpellFx[14] rule only touches actors not under
 * player control, so it never applies to a player character.
 */
export function u6GetDexRuntime(stats: U6ActorStatsRuntime): number {
  if (stats.npc_status & U6_NPC_STATUS.ASLEEP) return 1;
  return cursedAttribute(stats.dex, stats.cursed);
}

/** GetInt (C_2337_0458). */
export function u6GetIntRuntime(stats: U6ActorStatsRuntime): number {
  return cursedAttribute(stats.int, stats.cursed);
}

/** MaxHP (C_2337_0529): 30 per level, at least 1 and at most 255. */
export function u6MaxHpRuntime(level: number): number {
  const hp = (Number(level) | 0) * 30;
  if (hp === 0) return 1;
  return Math.min(255, hp);
}

/**
 * The turn scheduler (seg_1E0F) passes over a paralyzed, sleeping or dead
 * actor: it takes no turn, so a player character in that state cannot act.
 */
export function u6ActorTakesTurnRuntime(stats: Pick<U6ActorStatsRuntime, "npc_status">): boolean {
  return (stats.npc_status & (U6_NPC_STATUS.PARALYZED | U6_NPC_STATUS.ASLEEP | U6_NPC_STATUS.DEAD)) === 0;
}

/**
 * Whether the player may command the character: one with a turn, and not
 * charmed. The original refuses a charmed party member in solo mode as it
 * refuses a sleeping one ("`%s fails to respond.", D_356A_00DF). Multiplayer:
 * a charmed character does not fight for its charmer; it only stands idle.
 * Nor may one dragged under be commanded (C_0A33's party pick refuses it alike).
 */
export function u6ActorRespondsRuntime(stats: Pick<U6ActorStatsRuntime, "npc_status" | "charmed" | "dragged_under">): boolean {
  return u6ActorTakesTurnRuntime(stats) && !stats.charmed && !stats.dragged_under;
}

/**
 * C_1E0F_0FA9's turn for an actor dragged under: it is regurgitated if
 * OSI_rand(1, 30) falls below its strength (GetStr); otherwise it loses
 * OSI_rand(1, 15) hit points and its turn (MovePts 0).
 */
export function u6DraggedUnderTurnRuntime(str: number, rand: (lo: number, hi: number) => number): { regurgitated: true } | { regurgitated: false; damage: number } {
  if (rand(1, 30) < str) return { regurgitated: true };
  return { regurgitated: false, damage: rand(1, 15) };
}
