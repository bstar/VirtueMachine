/**
 * The instruments (C_27A1_335A): Use waits for keys, and each digit plays
 * its note of the scale D_1CEE through the instrument's sound (MUS_0065).
 * The first other key ends it. Nothing is printed after the name.
 */

/** Each instrument's MUS_0065 sound. */
export const U6_INSTRUMENT_SOUND: Readonly<Record<number, number>> = {
  0x09d: 2, // OBJ_09D
  0x09c: 3, // OBJ_09C
  0x09e: 0x12, // OBJ_09E
  0x099: 0x13, // OBJ_099
  0x128: 0x14 // OBJ_128
};

/** D_1CEE: the frequency each digit plays, '0' to '9'. */
export const U6_INSTRUMENT_SCALE: readonly number[] = [0x1eab, 0x0c2c, 0x0da9, 0x0f56, 0x103f, 0x123c, 0x1478, 0x16fa, 0x1857, 0x1b53];

/** The MUS_0065 sound of an instrument type, or null for anything else. */
export function u6InstrumentSoundRuntime(type: number): number | null {
  return U6_INSTRUMENT_SOUND[type & 0x3ff] ?? null;
}

/** The frequency a key plays (isdigit), or null for a key that ends the playing. */
export function u6InstrumentNoteRuntime(key: string): number | null {
  return key.length === 1 && key >= "0" && key <= "9" ? U6_INSTRUMENT_SCALE[key.charCodeAt(0) - 48] : null;
}
