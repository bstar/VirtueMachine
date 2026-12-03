/**
 * Stealing (the end of Get, C_27A1_18F5). An object is all right to take when
 * it and everything inside it has the OWNED status bit (IsOkToGet,
 * C_27A1_0153), which the original sets on whatever the party drops, puts
 * away or is given. Taking anything else on the surface (MapZ 0) is
 * stealing: the object and its contents become the party's (SetOkToGet),
 * karma drops by 1, MUS_0065(13) sounds, and if an awake NEUTRAL NPC is on
 * screen it cries "Stop Thief!!!" (C_2337_1B0E: 5 more karma); otherwise the
 * console reads "Stealing!!!".
 *
 * C_2337_1B0E's hue and cry (guards arresting, creatures fleeing) is
 * u6HueAndCryRuntime in creature_runtime.ts. Not ported yet: townsfolk
 * attacking (AI_VIGILANTE), which needs combat AI.
 */

/** ObjStatus OWNED (0x01): all right for the party to take. */
export const U6_OBJ_STATUS_OWNED = 0x01;
/** SubKarma(1) for the theft. */
export const U6_THEFT_KARMA = 1;
/** C_2337_1B0E's SubKarma(5) when the theft is seen. */
export const U6_STOP_THIEF_KARMA = 5;
/** MUS_0065(13, 0). */
export const U6_THEFT_SOUND = 13;
/** NPCStatus alignment (GetAlignment): NEUTRAL is 0. */
export const U6_ALIGNMENT_MASK = 0x60;
export const U6_ALIGNMENT_NEUTRAL = 0x00;
/** The NPCs C_27A1_18F5 asks: 1 to 0xdf. */
export const U6_THEFT_WITNESS_LAST = 0xdf;

/** IsOkToGet: the object and all it holds are OWNED. */
export function u6IsOkToGetRuntime(statuses: readonly number[]): boolean {
  return statuses.every((status) => (Number(status) & U6_OBJ_STATUS_OWNED) !== 0);
}

/** C_1703_0153's reach: within four tiles of the thief across and down. */
export function u6OnThiefScreenRuntime(thief: { x: number; y: number }, npc: { x: number; y: number }): boolean {
  return Math.abs(npc.x - thief.x) < 5 && Math.abs(npc.y - thief.y) < 5;
}

export type U6TheftRuntime = { karma: number; lines: string[]; sound: number };

/** What taking the object costs, or null when it is not a theft. */
export function u6TheftRuntime(input: { okToGet: boolean; z: number; witnessed: boolean }): U6TheftRuntime | null {
  if (input.okToGet || input.z !== 0) return null;
  return input.witnessed
    ? { karma: U6_THEFT_KARMA + U6_STOP_THIEF_KARMA, lines: ["", "\"Stop Thief!!!\""], sound: U6_THEFT_SOUND }
    : { karma: U6_THEFT_KARMA, lines: ["", "Stealing!!!"], sound: U6_THEFT_SOUND };
}

/** Whether an NPC can cry thief: one of 1..0xdf, NEUTRAL and not asleep (sleeping by schedule sets ASLEEP too). */
export function u6TheftWitnessRuntime(npc: { id: number; npcStatus: number; asleep: boolean }): boolean {
  return npc.id >= 1 && npc.id <= U6_THEFT_WITNESS_LAST
    && (npc.npcStatus & U6_ALIGNMENT_MASK) === U6_ALIGNMENT_NEUTRAL && !npc.asleep;
}
