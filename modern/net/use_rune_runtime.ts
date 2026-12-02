/**
 * The runes of the virtues (C_27A1_4B98). Use asks "Mantra: " and reads up to
 * four characters. The rune's own mantra, said beside a shrine's moonstone of
 * the same virtue, takes down the force field on that moonstone's cell
 * (C_27A1_4B0B) and destroys the gargoyle eggs within 20 tiles of it: "Done".
 * No such moonstone: "No effect". Another mantra, or none: "Wrong mantra!".
 *
 * Pure: the caller finds the moonstones and carries out the clearing.
 */

/** OBJ_0F2 .. OBJ_0F9: honesty, compassion, valor, justice, sacrifice, honor, spirituality, humility. */
export const U6_OBJ_RUNE_FIRST = 0x0f2;
export const U6_OBJ_RUNE_LAST = 0x0f9;
/** OBJ_049: a moonstone; its frame is its virtue. */
export const U6_OBJ_MOONSTONE = 0x049;
/** OBJ_033: a force field. */
export const U6_OBJ_FORCE_FIELD = 0x033;
/** OBJ_14F: an egg, which spawns what it holds. */
export const U6_OBJ_EGG = 0x14f;
/** OBJ_16A and OBJ_16B: winged gargoyle, gargoyle. An egg whose first content is one of them is a gargoyle egg. */
export const U6_GARGOYLE_EGG_CONTENTS: ReadonlySet<number> = new Set([0x16a, 0x16b]);
/** SearchArea(x - 20, y - 20, x + 20, y + 20) around a cleared moonstone. */
export const U6_GARGOYLE_EGG_RANGE = 20;

/** D_1D0F, in rune order. */
export const U6_MANTRAS: readonly string[] = ["Ahm", "Mu", "Ra", "Beh", "Cah", "Summ", "Om", "Lum"];
export const U6_MANTRA_PROMPT_TEXT = "Mantra: ";
/** CON_gets(mantra, 4) */
export const U6_MANTRA_MAX_CHARS = 4;

export function isU6RuneTypeRuntime(type: unknown): boolean {
  const t = Number(type) & 0x3ff;
  return t >= U6_OBJ_RUNE_FIRST && t <= U6_OBJ_RUNE_LAST;
}

export type U6RuneUsePlanRuntime =
  /** "Mantra: " follows the name directly and waits for the typed line. */
  | { prompt: "mantra"; text: string }
  /** The result line, after a blank line; `shrines` are the moonstone cells cleared, as offsets from the user. */
  | { text: string; shrines: Array<{ dx: number; dy: number }> };

export function u6RuneUseRuntime(input: {
  type: number;
  /** What was typed at "Mantra: ", or undefined to ask. */
  mantra?: string;
  /** The frame of the first moonstone on the cell at (dx, dy) from the user (__SearchTypeAt), or null. */
  moonstoneFrameAt: (dx: number, dy: number) => number | null;
}): U6RuneUsePlanRuntime {
  if (input.mantra === undefined) return { prompt: "mantra", text: U6_MANTRA_PROMPT_TEXT };
  const virtue = (Number(input.type) & 0x3ff) - U6_OBJ_RUNE_FIRST;
  const said = String(input.mantra).slice(0, U6_MANTRA_MAX_CHARS).toLowerCase();
  // stricmp against each mantra; the first match must be the rune's own.
  const index = U6_MANTRAS.findIndex((mantra) => mantra.toLowerCase() === said);
  if (index < 0 || index !== virtue) return { text: "Wrong mantra!", shrines: [] };
  const shrines: Array<{ dx: number; dy: number }> = [];
  // The search runs by column; `break` leaves only the inner loop, so each column clears at most one.
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      if (i === 1 && j === 1) continue;
      if (input.moonstoneFrameAt(i - 1, j - 1) === virtue) {
        shrines.push({ dx: i - 1, dy: j - 1 });
        break;
      }
    }
  }
  return { text: shrines.length ? "Done" : "No effect", shrines }; // D_0DDC[7], D_0DDC[2]
}
