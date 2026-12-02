/**
 * KARMA (D_2C4A, a byte at objlist 0x1bf9): the party's karma, 75 until a
 * save is loaded over it. The original keeps one for the party; in
 * multiplayer each character keeps its own.
 */

/** D_2C4A.c: `unsigned char KARMA = 75`. */
export const U6_KARMA_DEFAULT = 75;
/** Where the savegame keeps it: obj_2C4A starts at objlist 0x1bf1. */
export const U6_OBJLIST_KARMA_OFFSET = 0x1bf9;
/** KARMA below this costs experience at death (seg_101C, seg_1944). */
export const U6_KARMA_FULL_EXPERIENCE = 98;

const byte = (n: number): number => n & 0xff;

/** SubKarma (C_0A33_0008); the conversation's SUBKARMA is the same. */
export function u6SubKarmaRuntime(karma: number, n: number): number {
  return karma > n ? byte(karma - n) : 0;
}

/** AddKarma (C_0A33_0030). */
export function u6AddKarmaRuntime(karma: number, n: number): number {
  return karma + n < 100 ? byte(karma + n) : 99;
}

/** The conversation's ADDKARMA (seg_1703 OP_ADDKARMA): the byte wraps before it is capped. */
export function u6TalkAddKarmaRuntime(karma: number, n: number): number {
  const sum = byte(karma + n);
  return sum > 99 ? 99 : sum;
}

/** The experience left after dying (seg_101C:396, seg_1944:1215). */
export function u6DeathExperienceRuntime(exp: number, karma: number): number {
  return karma < U6_KARMA_FULL_EXPERIENCE ? Math.floor((exp * karma) / 100) : exp;
}

export function normalizeU6KarmaRuntime(value: unknown, fallback: number = U6_KARMA_DEFAULT): number {
  return Number.isInteger(value) ? byte(Number(value)) : fallback;
}
