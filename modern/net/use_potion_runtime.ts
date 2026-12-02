/**
 * C_27A1_3832: drinking (or giving) a potion, OBJ_113. Use asks "On whom: ";
 * the frame is the colour and picks the effect. Pure: the caller resolves the
 * selection, applies the returned stats and deletes the potion.
 */
import { U6_NPC_STATUS, u6MaxHpRuntime, type U6ActorStatsRuntime } from "../common/u6_actor_stats.ts";

export const U6_OBJ_POTION = 0x113;

/** D_0DDC[9] */
export const U6_POTION_PROMPT_TEXT = "On whom: ";

export function isU6PotionTypeRuntime(type: unknown): boolean {
  return (Number(type) & 0x3ff) === U6_OBJ_POTION;
}

/** Types whose D_3522_0242 class has MONSTER_IP (0x0004): green potions do nothing to them. */
const POISON_IMMUNE_TYPES: ReadonlySet<number> = new Set([0x1ad, 0x160, 0x062, 0x156, 0x168, 0x170]);
/**
 * Types whose class has MONSTER_UN (0x0080): blue potions do nothing to them.
 * A type missing from D_3522_0000 reads D_3522_0242[-1], the last two
 * alignment bytes (CHAOTIC, CHAOTIC: 0x6060), which has neither bit.
 */
const SLEEP_IMMUNE_TYPES: ReadonlySet<number> = new Set([0x16f, 0x160, 0x170]);

export type U6PotionWhomRuntime = {
  /** GetObjectString(Selection.obj) */
  name: string;
  /** The actor's object type; leave it out for a player character, who is human (no monster class bits). */
  type?: number;
  stats: U6ActorStatsRuntime;
};

export type U6PotionResultRuntime = {
  /** Printed after "On whom: ": the name, or "nothing". */
  whomText: string;
  /** The lines after that one. */
  lines: string[];
  /** DeleteObj(potion): false when nothing or no one under player control was chosen. */
  consumed: boolean;
  /** The target's attributes afterwards; null when they did not change. */
  stats: U6ActorStatsRuntime | null;
  /** COMBAT_showHit: the target flashes. */
  showHit: boolean;
  /** MagicalHalo(target, 1) */
  halo: boolean;
  /** C_1944_310C(SPELL_49): a moment of x-ray vision for the drinker. */
  xray: boolean;
};

const NO_EFFECT = ["", "No effect"];

/** C_27A1_3832. `whom` is null when the selection found no object ("nothing"). */
export function u6PotionUseRuntime(input: {
  frame: number;
  whom: U6PotionWhomRuntime | null;
  rand: (lo: number, hi: number) => number;
}): U6PotionResultRuntime {
  const idle = { stats: null, showHit: false, halo: false, xray: false };
  const whom = input.whom;
  if (!whom) return { ...idle, whomText: "nothing", lines: [], consumed: false };
  const base = { ...idle, whomText: String(whom.name || "").trim() };
  const status = whom.stats.npc_status;
  if (!(status & U6_NPC_STATUS.PLRCONTROL)) return { ...base, lines: ["No effect"], consumed: false };
  const done = { ...base, consumed: true };
  const withStatus = (npcStatus: number) => ({ ...whom.stats, npc_status: npcStatus & 0xff });
  const type = whom.type === undefined ? -1 : Number(whom.type) & 0x3ff;
  switch (Number(input.frame)) {
    case 0: // orange: awaken
      return status & U6_NPC_STATUS.ASLEEP
        ? { ...done, lines: [], stats: withStatus(status & ~U6_NPC_STATUS.ASLEEP) }
        : { ...done, lines: NO_EFFECT };
    case 1: // red: cure
      return status & U6_NPC_STATUS.POISONED
        ? { ...done, lines: [], stats: withStatus(status & ~U6_NPC_STATUS.POISONED) }
        : { ...done, lines: NO_EFFECT };
    case 2: { // yellow: heal (C_1944_114D(SPELL_06))
      if (status & U6_NPC_STATUS.DEAD) return { ...done, lines: [] };
      const gain = input.rand(1, 30);
      const max = u6MaxHpRuntime(whom.stats.level);
      const hp = max > whom.stats.hp + gain ? whom.stats.hp + gain : max;
      return { ...done, lines: [], stats: { ...whom.stats, hp } };
    }
    case 3: // green: poison
      return POISON_IMMUNE_TYPES.has(type)
        ? { ...done, lines: NO_EFFECT }
        : { ...done, lines: [], stats: withStatus(status | U6_NPC_STATUS.POISONED), showHit: true };
    case 4: // blue: sleep (the original tests MONSTER_UN here, not MONSTER_IS)
      return SLEEP_IMMUNE_TYPES.has(type)
        ? { ...done, lines: NO_EFFECT }
        : { ...done, lines: [], stats: withStatus(status | U6_NPC_STATUS.ASLEEP), showHit: true };
    case 5: // purple: protection
      return status & U6_NPC_STATUS.PROTECTED
        ? { ...done, lines: NO_EFFECT }
        : { ...done, lines: [], stats: withStatus(status | U6_NPC_STATUS.PROTECTED), halo: true };
    case 6: // black: invisibility
      return whom.stats.invisible
        ? { ...done, lines: NO_EFFECT }
        : { ...done, lines: [], stats: { ...whom.stats, invisible: true }, halo: true };
    case 7: // white: x-ray vision, then D_0DDC[7]
      return { ...done, lines: ["", "Done"], xray: true };
    default: // no other frame has an effect; the potion is still used up
      return { ...done, lines: [] };
  }
}
