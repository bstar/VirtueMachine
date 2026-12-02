/**
 * The moongates. While either moon is up (`common/u6_moons.ts`), a blue
 * moongate `0x055` (frame 1) stands at each buried moonstone's place (D_2C74);
 * when both are down they go (C_0A33_121A).
 *
 * Stepping onto a blue gate (C_1E0F_184D) goes to the place of the moonstone
 * whose phase is the phase of the moon nearer the top of the sky (GateTravel),
 * or nowhere when that moonstone is not buried; at midnight, for ten minutes,
 * it goes to the shrine of Spirituality. A red gate `0x054` (the orb's) goes
 * where its quality says (D_171C, D_174E, D_1780), or nowhere when it has none.
 */

import { isU6MoonUpRuntime, type U6MoonsRuntime } from "../common/u6_moons.ts";

/** OBJ_055: a blue moongate. */
export const U6_OBJ_MOONGATE = 0x055;
/** The frame C_0A33_121A gives it. */
export const U6_MOONGATE_FRAME = 1;
/** OBJ_054: a red moongate, made by the orb of the moons. */
export const U6_OBJ_RED_MOONGATE = 0x054;

export type { U6MoonsRuntime };
export type U6PlaceRuntime = { x: number; y: number; z: number };

/** D_2C74 as the program starts: the moonstones' places by phase (frame). */
export const U6_DEFAULT_MOONSTONES: readonly U6PlaceRuntime[] = [
  { x: 0x3a7, y: 0x106, z: 0 }, { x: 0x1f7, y: 0x166, z: 0 }, { x: 0x09f, y: 0x3ae, z: 0 }, { x: 0x127, y: 0x026, z: 0 },
  { x: 0x33f, y: 0x0a6, z: 0 }, { x: 0x147, y: 0x336, z: 0 }, { x: 0x017, y: 0x016, z: 1 }, { x: 0x397, y: 0x3a6, z: 0 }
];
/** OBJLIST offset of D_2C74 in the saved D_2C4A block. */
export const U6_OBJLIST_MOONSTONES_OFFSET = 0x1c1b;

/** Where the moonstones lie in the saved game: eight x, y, z words. */
export function u6MoonstonesFromObjlistRuntime(objlist: Uint8Array | null | undefined): U6PlaceRuntime[] {
  const at = U6_OBJLIST_MOONSTONES_OFFSET;
  if (!objlist || objlist.length < at + 48) return U6_DEFAULT_MOONSTONES.map((place) => ({ ...place }));
  const word = (i: number) => objlist[at + i * 2] | (objlist[at + i * 2 + 1] << 8);
  return Array.from({ length: 8 }, (_, i) => ({ x: word(i * 3) & 0x3ff, y: word(i * 3 + 1) & 0x3ff, z: word(i * 3 + 2) & 0x0f }));
}

/** Eight places; anything else is replaced by `fallback`. */
export function normalizeU6MoonstonesRuntime(raw: unknown, fallback: readonly U6PlaceRuntime[]): U6PlaceRuntime[] {
  const valid = Array.isArray(raw) && raw.length === 8 && raw.every((p) => p && typeof p === "object"
    && [p.x, p.y, p.z].every((v) => Number.isInteger(v) && v >= 0 && v < 1024));
  return (valid ? raw as U6PlaceRuntime[] : fallback).map(({ x, y, z }) => ({ x, y, z }));
}

/** D_2C74 holds 0, 0, 0 for a moonstone that is not buried. */
export function isU6MoonstoneBuriedRuntime(place: U6PlaceRuntime): boolean {
  return !!(place.x || place.y || place.z);
}

/** C_0A33_121A: blue gates stand while either moon is up. */
export function u6MoongatesOpenRuntime(moons: U6MoonsRuntime): boolean {
  return moons.places.some(isU6MoonUpRuntime);
}

/**
 * C_1E0F_184D on a blue gate. The phase of the moon nearer the top of the sky
 * chooses; when both are as near, the first before the half hour if it is
 * the earlier to rise, otherwise after it.
 */
export function u6MoongatePhaseRuntime(moons: U6MoonsRuntime, minute: number): number {
  const [p1, p2] = moons.places;
  const nearer = Math.abs(7 - p1) - Math.abs(7 - p2);
  if (nearer < 0 || (nearer <= 0 && (minute < 30) === (p1 < p2))) return moons.phases[0];
  return moons.phases[1];
}

/** PartyTeleport(0x018, 0x01d, 1): at midnight a blue gate leads to the shrine of Spirituality. */
export const U6_SPIRITUALITY_SHRINE: U6PlaceRuntime = { x: 0x018, y: 0x01d, z: 1 };

/** Where a blue gate leads, or null to stay (GateTravel with no moonstone buried). */
export function u6MoongateDestinationRuntime(args: {
  hour: number; minute: number; moons: U6MoonsRuntime; moonstones: readonly U6PlaceRuntime[];
}): U6PlaceRuntime | null {
  if (args.hour === 0 && args.minute < 10) return { ...U6_SPIRITUALITY_SHRINE };
  const place = args.moonstones[u6MoongatePhaseRuntime(args.moons, args.minute)];
  return place && isU6MoonstoneBuriedRuntime(place) ? { ...place } : null;
}

/** D_171C, D_174E, D_1780: where a red gate of quality 1 to 25 leads. */
const RED_GATE_X = [0x383, 0x3a7, 0x1b3, 0x1f7, 0x093, 0x397, 0x044, 0x133, 0x0bc, 0x09f, 0x2e3, 0, 0, 0, 0x0e3, 0x017, 0x080, 0x06c, 0x39b, 0x127, 0x04b, 0x147, 0x183, 0x33f, 0x29b];
const RED_GATE_Y = [0x1f3, 0x106, 0x18b, 0x166, 0x373, 0x3a6, 0x02d, 0x160, 0x02d, 0x3ae, 0x2bb, 0, 0, 0, 0x083, 0x016, 0x056, 0x0dd, 0x36c, 0x026, 0x1fb, 0x336, 0x313, 0x0a6, 0x043];
const RED_GATE_Z = [0, 0, 0, 0, 0, 0, 5, 0, 5, 0, 0, 0, 0, 0, 0, 1, 5, 5, 0, 0, 0, 0, 0, 0, 0];

/** Where a red gate leads, or null to stay. */
export function u6RedMoongateDestinationRuntime(quality: number): U6PlaceRuntime | null {
  const i = (Number(quality) & 0xff) - 1;
  if (i < 0 || i >= RED_GATE_X.length) return null;
  return { x: RED_GATE_X[i], y: RED_GATE_Y[i], z: RED_GATE_Z[i] };
}

/** C_27A1_3425: a moonstone can be buried only in open ground, map tiles 0x001 to 0x007 and 0x010 to 0x06F. */
export function isU6MoonstoneBurialTileRuntime(tile: number): boolean {
  return (tile >= 0x001 && tile <= 0x007) || (tile >= 0x010 && tile <= 0x06f);
}
