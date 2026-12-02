/**
 * C_27A1_4FC6, Use of a readied pick (OBJ_067) or shovel (OBJ_068): asks
 * "Direction:", then digs the cell next to the user that way. On the surface
 * the one cell at (0x2c3, 0x343) opens the hole down to the pirates' cave;
 * on the dirt floors of dungeon levels 1 to 4 a dig finds a fountain one
 * time in 32, otherwise a gold nugget one time in 10.
 */

import { U6_DIRECTION_NAMES, U6_DIRECTION_STEPS } from "../common/u6_direction.ts";

export const U6_OBJ_PICK = 0x067;
export const U6_OBJ_SHOVEL = 0x068;
/** OBJ_134, the hole a dig opens. */
export const U6_OBJ_DUG_HOLE = 0x134;
export const U6_OBJ_GOLD_NUGGET = 0x059;
export const U6_OBJ_FOUNTAIN = 0x0ea;

/** The surface cell where a dig opens the pirates' cave. */
const PIRATE_CAVE_DIG = { x: 0x2c3, y: 0x343 } as const;
/** SetQual(hole, 0x13): the hole's quality, in Amount's high byte. */
const PIRATE_CAVE_HOLE_QUALITY = 0x13;
/** TIL_06C..TIL_06F, the dungeons' dirt floors. */
const DIRT_TILE_FIRST = 0x06c;
const DIRT_TILE_LAST = 0x06f;

/** The first console line, straight after "Use-<name>". */
export const U6_DIG_DIRECTION_PROMPT = "Direction:";

export function isU6DigToolTypeRuntime(type: unknown): boolean {
  const t = Number(type) & 0x3ff;
  return t === U6_OBJ_PICK || t === U6_OBJ_SHOVEL;
}

export type DigUseInputRuntime = {
  /** GetCoordUse(tool) == EQUIP */
  readied: boolean;
  /** AdvanceDir from the answer, 0..7 from North round to Northwest; undefined asks "Direction:". */
  dir?: number;
  /** MapX, MapY, MapZ: where the user stands. */
  x: number;
  y: number;
  z: number;
  /** GetTileAtXYZ */
  tileAt: (x: number, y: number, z: number) => number;
  /** __SearchTypeAt(x, y, z, OBJ_134) != -1 */
  holeAt: (x: number, y: number, z: number) => boolean;
  /** OSI_rand(lo, hi), inclusive. */
  rand: (lo: number, hi: number) => number;
};

/** AddObj(0, xyz, type, 0, amount): a new object on the map. */
export type DigSpawnRuntime = { type: number; amount: number; x: number; y: number; z: number };

export type DigUsePlanRuntime =
  /** "\nNot readied.\n", a line after a blank one. */
  | { kind: "text"; text: string }
  /** "Direction:" waits for a direction key; nothing has changed. */
  | { kind: "prompt"; text: typeof U6_DIG_DIRECTION_PROMPT }
  /**
   * The answer: `direction` ends the prompt's line ("North."), `text` follows
   * a blank line, and `spawn` is what the dig turned up.
   */
  | { kind: "dig"; direction: string; text: string; spawn: DigSpawnRuntime | null };

export function u6DigUseRuntime(input: DigUseInputRuntime): DigUsePlanRuntime {
  if (!input.readied) return { kind: "text", text: "Not readied." };
  if (input.dir === undefined) return { kind: "prompt", text: U6_DIG_DIRECTION_PROMPT };
  const dir = input.dir & 7;
  const [dx, dy] = U6_DIRECTION_STEPS[dir];
  const x = input.x + dx;
  const y = input.y + dy;
  const z = input.z;
  const direction = `${U6_DIRECTION_NAMES[dir]}.`;
  const tile = input.tileAt(x, y, z);
  if (z === 0 && x === PIRATE_CAVE_DIG.x && y === PIRATE_CAVE_DIG.y && !input.holeAt(x, y, z)) {
    return { kind: "dig", direction, text: "You dig a hole.", spawn: { type: U6_OBJ_DUG_HOLE, amount: PIRATE_CAVE_HOLE_QUALITY << 8, x, y, z } };
  }
  if (z >= 1 && z <= 4 && tile >= DIRT_TILE_FIRST && tile <= DIRT_TILE_LAST) {
    if (input.rand(0, 31) === 0) return { kind: "dig", direction, text: "You find a water fountain.", spawn: { type: U6_OBJ_FOUNTAIN, amount: 0, x, y, z } };
    if (input.rand(0, 9) === 0) return { kind: "dig", direction, text: "You find a gold nugget.", spawn: { type: U6_OBJ_GOLD_NUGGET, amount: 1, x, y, z } };
    return { kind: "dig", direction, text: "Failed", spawn: null }; // D_0DDC[1]
  }
  return { kind: "dig", direction, text: "No effect", spawn: null }; // D_0DDC[2]
}
