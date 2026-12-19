/**
 * The silver horn (C_27A1_5BCF). With a silver serpent about already, "Not
 * now!". Otherwise it makes three tries at an egg on the edges of the
 * screen, each of eight cells picked at random, each needing the cell and
 * five about it free for a serpent (C_1E0F_000F). Each egg is a lasting one
 * of QualQuan(4, 100), holding a serpent embryo of QualQuan(8, 4 to 8), and
 * hatches at once (EGG_hatches). "None generated!" if no egg was laid, else
 * "Silver snakes are generated!".
 */

import type { U6RandRuntime } from "./u6_creature.ts";

/** OBJ_139. */
export const U6_OBJ_SILVER_HORN = 0x139;
export const U6_SILVER_HORN_NOT_NOW_TEXT = "Not now!";
export const U6_SILVER_HORN_NONE_TEXT = "None generated!";
export const U6_SILVER_HORN_DONE_TEXT = "Silver snakes are generated!";

/** bp_0c: the eggs tried for. */
export const U6_SILVER_HORN_EGGS = 3;
/** QualQuan(4, 100): chaotic serpents that always hatch. */
export const U6_SILVER_HORN_EGG_QUAL = 4;
export const U6_SILVER_HORN_EGG_QUAN = 100;
/** QualQuan(8, OSI_rand(4, 8)): the embryo's mode, and the length of the body. */
export const U6_SILVER_HORN_EMBRYO_QUAL = 8;
const EMBRYO_LENGTH_MIN = 4;
const EMBRYO_LENGTH_MAX = 8;
/** bp_0e: the cells tried for each egg. */
const TRIES = 8;

/** The cells about an egg's that must be free too: west, south, south-west, east, north. */
const ROOM = [[0, 0], [-1, 0], [0, 1], [-1, 1], [1, 0], [0, -1]] as const;

/**
 * One egg's place: the first of eight cells on the edges of the screen about
 * `at` (MapX, MapY) with room for a serpent, or null.
 */
export function u6SilverHornSiteRuntime(
  at: { x: number; y: number }, rand: U6RandRuntime, canStand: (x: number, y: number) => boolean
): { x: number; y: number } | null {
  for (let i = 0; i < TRIES; i++) {
    const side = rand(0, 3);
    const along = rand(0, 10);
    let x: number;
    let y: number;
    switch (side) {
      case 0: x = at.x - 6; y = at.y + along - 6; break;
      case 1: x = at.x + along - 6; y = at.y - 7; break;
      case 2: x = at.x + 7; y = at.y + along - 6; break;
      default: x = at.x + along - 6; y = at.y + 6; break;
    }
    if (ROOM.every(([dx, dy]) => canStand(x + dx, y + dy))) return { x, y };
  }
  return null;
}

/** OSI_rand(4, 8): the embryo's quantity, the pieces of the body less one. */
export function u6SilverHornEmbryoQuanRuntime(rand: U6RandRuntime): number {
  return rand(EMBRYO_LENGTH_MIN, EMBRYO_LENGTH_MAX);
}
