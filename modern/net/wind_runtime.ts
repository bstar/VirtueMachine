/**
 * WindDir (D_2C53): -1 is calm, 0 to 7 the direction the wind blows from,
 * N, NE, E and on round to NW (ships sail toward WindDir ^ 4).
 *
 * The original keeps one wind for the party: C_0A33_12F6 makes it calm while
 * the party is on dungeon levels 1 to 4, and on the surface or in the
 * Gargoyle lands rolls a new one, one call in 64. The server keeps one wind
 * for the world, as on the surface, and players on levels 1 to 4 see it calm;
 * the original's wind stays calm after leaving a dungeon until the next roll.
 */

import { u6WindNameRuntime } from "../common/u6_date_line.ts";

export { u6WindNameRuntime };

export const U6_WIND_CALM = -1;
/** OBJLIST offset of WindDir in the saved D_2C4A block. */
export const U6_OBJLIST_WIND_OFFSET = 0x1bfa;

export type WindRandRuntime = (lo: number, hi: number) => number;

/** WindDir as the saved game holds it: a signed char, 0xff for calm. */
export function u6WindFromObjlistRuntime(objlist: Uint8Array | null | undefined): number {
  const byte = objlist && objlist.length > U6_OBJLIST_WIND_OFFSET ? objlist[U6_OBJLIST_WIND_OFFSET] : 0xff;
  return normalizeU6WindRuntime(byte > 0x7f ? byte - 0x100 : byte);
}

/** A stored wind, or calm when it is not one of the nine. */
export function normalizeU6WindRuntime(wind: unknown): number {
  const dir = Number(wind);
  return Number.isInteger(dir) && dir >= U6_WIND_CALM && dir <= 7 ? dir : U6_WIND_CALM;
}

/** C_0A33_12F6(0) on the surface: one call in 64 the wind changes to OSI_rand(0, 8) - 1. */
export function u6WindStepRuntime(wind: number, rand: WindRandRuntime): number {
  if (rand(0, 63)) return wind;
  return rand(0, 8) - 1;
}

/** Dungeon levels 1 to 4 have no wind. */
export function u6WindAtLevelRuntime(wind: number, z: number): number {
  return z > 0 && z < 5 ? U6_WIND_CALM : normalizeU6WindRuntime(wind);
}

/**
 * C_27A1_60D6, the fan: WindDir turns one step clockwise (calm becomes N),
 * then C_0A33_1355(0) runs C_0A33_12F6(0), which calms it again on levels 1
 * to 4 and may roll a new wind elsewhere. Below ground the world's wind is
 * left alone.
 */
export function u6FanWindRuntime(wind: number, z: number, rand: WindRandRuntime): number {
  if (z > 0 && z < 5) return normalizeU6WindRuntime(wind);
  return u6WindStepRuntime((normalizeU6WindRuntime(wind) + 1) & 7, rand);
}
