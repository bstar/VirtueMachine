/**
 * What a step onto a cell sets off (C_1E0F_184D, at the end of C_1E0F_1B0E):
 * the first object on the cell, top first, that is a blue moongate, a red
 * moongate, a cave entrance `0x146` or a hole `0x134` decides. The gates
 * only count on the cell they stand on; an entrance on any cell it covers.
 * Entrances and ladders go a level down or up (C_101C_089E).
 *
 * The original refuses all of these outside party mode ("You must be in party
 * mode to enter."); every player here is a party of one and always enters.
 * Shamino's naming of a dungeon or shrine as the party enters needs Shamino
 * in the party, which no player has.
 */

import {
  U6_OBJ_MOONGATE, U6_OBJ_RED_MOONGATE, u6MoongateDestinationRuntime, u6RedMoongateDestinationRuntime,
  type U6MoonsRuntime, type U6PlaceRuntime
} from "./moongate_runtime.ts";

/** OBJ_146: a cave or dungeon entrance. */
export const U6_OBJ_CAVE_ENTRANCE = 0x146;
/** OBJ_134: a hole in the ground, dug or found. */
export const U6_OBJ_HOLE = 0x134;
/** OBJ_131: a ladder; frame 1 leads up. */
export const U6_OBJ_LADDER = 0x131;

export type U6StepObjectRuntime = {
  type: number; frame: number; quality: number; x: number; y: number;
  /** Whether the object stands on the cell itself rather than covering it from beside (D_0658 == 0). */
  anchored: boolean;
};

/**
 * C_101C_089E: from a ladder or entrance at (x, y) on level z, where the
 * party comes out. Down from the surface the 1024-tile world folds into a
 * 256-tile level by its 32-tile blocks; up to it the quality's bits say which
 * of the 4 by 4 blocks the ladder came from.
 */
export function u6LevelChangeRuntime(args: { x: number; y: number; z: number; upLadder: boolean; quality: number }): U6PlaceRuntime {
  const up = args.z !== 0 && (args.z === 5 || args.upLadder);
  const z = args.z + (up ? -1 : 1);
  let { x, y } = args;
  if (z === 1 && !up) {
    x = ((x >> 2) & 0xf8) + (x & 7);
    y = ((y >> 2) & 0xf8) + (y & 7);
  } else if (z === 0 && up) {
    x = ((x << 2) & 0x3e0) + (x & 7);
    y = ((y << 2) & 0x3e0) + (y & 7);
    if (args.quality & 1) x += 8;
    if (args.quality & 2) x += 0x10;
    if (args.quality & 4) y += 8;
    if (args.quality & 8) y += 0x10;
  }
  return { x, y, z };
}

export type U6StepTriggerRuntime =
  /** PartyTeleport: through a moongate, possibly to where the party stands (`to` equal to `at`). */
  | { kind: "gate"; type: number; to: U6PlaceRuntime }
  /** C_101C_089E through an entrance. */
  | { kind: "level"; to: U6PlaceRuntime };

export function u6StepTriggerRuntime(args: {
  at: U6PlaceRuntime;
  /** FindLoc's objects on the cell, top first. */
  objects: readonly U6StepObjectRuntime[];
  hour: number; minute: number; moons: U6MoonsRuntime; moonstones: readonly U6PlaceRuntime[];
}): U6StepTriggerRuntime | null {
  for (const obj of args.objects) {
    const type = obj.type & 0x3ff;
    if (type === U6_OBJ_MOONGATE && obj.anchored) {
      const to = u6MoongateDestinationRuntime(args);
      return { kind: "gate", type, to: to ?? { ...args.at } };
    }
    if (type === U6_OBJ_RED_MOONGATE && obj.anchored) {
      return { kind: "gate", type, to: u6RedMoongateDestinationRuntime(obj.quality) ?? { ...args.at } };
    }
    if (type === U6_OBJ_CAVE_ENTRANCE || type === U6_OBJ_HOLE) {
      return { kind: "level", to: u6LevelChangeRuntime({ x: obj.x, y: obj.y, z: args.at.z, upLadder: false, quality: obj.quality }) };
    }
  }
  return null;
}
