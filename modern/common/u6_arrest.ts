/**
 * A guard's arrest (C_1E0F_3B60): caught beside a guard, the offender is
 * asked to come quietly, and answers Y or N.
 *
 * Yes: the guard strikes them unconscious and they wake in Britain's jail
 * (PartyTeleport to 0xe7,0xba,0). Their lock picks (OBJ_03F) are taken, the
 * jail key (OBJ_040 of quality 9) is put in the desk (OBJ_0B1) at
 * 0xeb,0xb7,0, and the cell door (OBJ_12C at 0xe7,0xb8,0) is locked (frame
 * 9). No: "Then defend thyself, rogue!", the hue and cry again
 * (C_2337_1B0E, five more karma), and the guards turn on them.
 *
 * Multiplayer deviations: the world clock does not run on to eight o'clock
 * as the original's does (each player's time is the world's); and while the
 * question waits the world goes on, but the offender takes no step.
 */

/** C_1E0F_3B60 asks only once TalkFlags[5] & 0x80 is set; before that the guard lets them be. */
export const U6_ARREST_TALK_FLAG = Object.freeze({ npc: 5, bit: 0x80 });

/** ArrestMsg (D_356A_025F), a line at a time; the last, ":", waits for the answer. */
export const U6_ARREST_LINES: readonly string[] = Object.freeze(["", "\"Thou art under arrest!\"", "", "\"Wilt thou come quietly?\"", "", ":"]);
/** GotoJailMsg (D_356A_0297): its first word ends the prompt line, the rest follow. */
export const U6_ARREST_YES = "Yes";
export const U6_GOTO_JAIL_LINES: readonly string[] = Object.freeze(["", "The guard strikes thee unconscious!", "", "Thou dost awaken to...", ""]);
/** D_356A_02D9. */
export const U6_ARREST_NO = "No";
export const U6_RESIST_ARREST_LINES: readonly string[] = Object.freeze(["", "\"Then defend thyself, rogue!\""]);

export const U6_JAIL_POSITION = Object.freeze({ x: 0x0e7, y: 0x0ba, z: 0 });
export const U6_OBJ_LOCK_PICK = 0x03f;
export const U6_OBJ_KEY = 0x040;
/** The jail key's quality. */
export const U6_JAIL_KEY_QUALITY = 9;
export const U6_OBJ_JAIL_DESK = 0x0b1;
export const U6_JAIL_DESK_AT = Object.freeze({ x: 0x0eb, y: 0x0b7, z: 0 });
export const U6_OBJ_JAIL_DOOR = 0x12c;
export const U6_JAIL_DOOR_AT = Object.freeze({ x: 0x0e7, y: 0x0b8, z: 0 });
/** The cell door's frame, closed and locked. */
export const U6_JAIL_DOOR_LOCKED_FRAME = 9;

/** Whether the guard asks (C_1E0F_3B60's TalkFlags[5] & 0x80), from the offender's talk flags. */
export function u6ArrestAsksRuntime(talkFlags: readonly number[]): boolean {
  return ((Number(talkFlags[U6_ARREST_TALK_FLAG.npc]) | 0) & U6_ARREST_TALK_FLAG.bit) !== 0;
}

/** The answer C_1E0F_3B60's CON_getch loop takes: Y or N, either case; null for any other key. */
export function u6ArrestAnswerRuntime(key: unknown): "Y" | "N" | null {
  const k = String(key ?? "").toUpperCase();
  return k === "Y" || k === "N" ? k : null;
}

export type U6JailItemRuntime = { type: number; quality: number };

/**
 * What the jail does to each object the offender carries: lock picks are
 * deleted, the jail key goes into the desk, the rest stay. The door is
 * locked as the loop goes over them, so only when they carry something.
 */
export function u6JailItemsRuntime<T extends U6JailItemRuntime>(held: readonly T[]): { remove: T[]; toDesk: T[]; lockDoor: boolean } {
  const remove = held.filter((obj) => (obj.type & 0x3ff) === U6_OBJ_LOCK_PICK);
  const toDesk = held.filter((obj) => (obj.type & 0x3ff) === U6_OBJ_KEY && obj.quality === U6_JAIL_KEY_QUALITY);
  return { remove, toDesk, lockDoor: held.length > 0 };
}
