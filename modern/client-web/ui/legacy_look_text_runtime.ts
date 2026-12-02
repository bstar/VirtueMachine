import { u6QuanTypeRuntime } from "../../common/u6_object_constants.ts";
import { u6ArmorPointsRuntime, u6ObjectDamagePointsRuntime } from "../../common/u6_object_stats.ts";
import { LegacyConsoleWriterRuntime } from "./legacy_console_writer_runtime.ts";
import {
  legacyArticleForTileRuntime,
  legacyLookupTileStringRuntime,
  type LegacyLookStringEntryRuntime
} from "./legacy_text_runtime.ts";

export type LegacyLookObjectRuntime = {
  amount: number;
  status: number;
  tileId: number;
  type: number;
};

export type LegacyLookTextContextRuntime = {
  entries: readonly LegacyLookStringEntryRuntime[] | null | undefined;
  tileFlags2: ArrayLike<number> | null | undefined;
};

/** C_27A1_0841: an object's count ("%d ") or its article; returns the count, 1 for an article. */
export function writeLegacyCountOrArticleRuntime(
  writer: LegacyConsoleWriterRuntime,
  obj: LegacyLookObjectRuntime,
  ctx: LegacyLookTextContextRuntime
): number {
  const quanType = u6QuanTypeRuntime(obj.type);
  const lit = (Number(obj.status) & 0x80) !== 0;
  if (quanType === 4) {
    const count = (Number(obj.amount) << 16) >> 16;
    writer.printf("%d ", count);
    return count;
  }
  if (quanType === 2 && !lit) {
    const count = Number(obj.amount) & 0xff;
    writer.printf("%d ", count);
    return count;
  }
  writer.printf(legacyArticleForTileRuntime(obj.tileId, ctx.tileFlags2));
  return 1;
}

export type LegacySearchResultRuntime =
  | { secretDoor: true }
  | { found: readonly LegacyLookObjectRuntime[]; secretDoor?: false };

/** The text C_27A1_09A1 prints once its reach and type checks pass. */
export function writeLegacySearchRuntime(
  writer: LegacyConsoleWriterRuntime,
  search: LegacySearchResultRuntime,
  ctx: LegacyLookTextContextRuntime
): void {
  writer.printf("\nSearching here, you find ");
  if (search.secretDoor) {
    writer.printf("a secret door");
    writer.printf(".\n");
    return;
  }
  const found = search.found;
  if (found.length === 0) {
    writer.printf("nothing.\n");
    return;
  }
  found.forEach((item, i) => {
    if (i > 0) writer.printf(i === found.length - 1 ? " and " : ", ");
    writeLegacyCountOrArticleRuntime(writer, item, ctx);
    writer.printf(legacyLookupTileStringRuntime(item.tileId, ctx.entries));
  });
  writer.printf(".\n");
}

/** The book or sign text C_27A1_078F reads from BOOK.DAT for a given quality, or "" if there is none. */
export function legacyBookTextRuntime(bookDat: ArrayLike<number> | null | undefined, quality: number): string {
  const q = Number(quality) & 0xff;
  if (!bookDat || q === 0) return "";
  const at = (q - 1) * 2;
  if (at + 1 >= bookDat.length) return "";
  const start = (Number(bookDat[at]) | 0) | ((Number(bookDat[at + 1]) | 0) << 8);
  const end = Math.min(bookDat.length, start + 0x2800);
  let text = "";
  for (let i = start; i < end; i += 1) {
    const b = Number(bookDat[i]) & 0xff;
    if (b === 0) break;
    text += String.fromCharCode(b);
  }
  return text;
}

export type LegacyLookInputRuntime =
  /** The cursor rests on a black void tile (D_B6DF). */
  | { kind: "darkness" }
  | { kind: "map"; tileId: number; withinReach: boolean }
  | {
    kind: "actor";
    object: LegacyLookObjectRuntime;
    /** Party members are named by their character name and get no article. */
    partyName?: string | null;
  }
  | {
    kind: "object";
    object: LegacyLookObjectRuntime;
    /** GetWeight + Encumbrance, in tenths of a stone. */
    weight: number;
    /** Readable texts in order, or null when C_27A1_06D7 says the object cannot be read. */
    readableTexts: readonly string[] | null;
    /** The game clock, shown by clocks and, by day, sundials. */
    time: { hour: number; minute: number };
    /** The search C_27A1_09A1 performed, or null when it was out of reach or not attempted. */
    search: LegacySearchResultRuntime | null;
  };

const U6_OBJ_CLOCK = 0x09f;
const U6_OBJ_SUNDIAL = 0x0eb;

/**
 * The text of the Look verb (C_27A1_0C67) after the "Look-" prompt.
 * Not modelled: the spellbook page view, the actor inventory display (C_27A1_02D9)
 * and the 0x4DC / 0x4DD retarget to a neighbouring object.
 */
export function legacyLookTextRuntime(
  input: LegacyLookInputRuntime,
  ctx: LegacyLookTextContextRuntime & { plural?: boolean; speaksGargish?: boolean }
): { lines: string[]; plural: boolean } {
  const writer = new LegacyConsoleWriterRuntime({ plural: ctx.plural, speaksGargish: ctx.speaksGargish });
  writer.printf("Thou dost see ");
  switch (input.kind) {
    case "darkness":
      writer.printf("darkness.\n");
      break;
    case "map":
      writer.printf(legacyArticleForTileRuntime(input.tileId, ctx.tileFlags2));
      writer.printf(legacyLookupTileStringRuntime(input.tileId, ctx.entries));
      writer.printf(".\n");
      if (input.withinReach) writer.printf("\nSearching here, you find nothing.\n");
      break;
    case "actor":
      if (input.partyName) {
        writer.printf(input.partyName);
      } else {
        writeLegacyCountOrArticleRuntime(writer, input.object, ctx);
        writer.printf(legacyLookupTileStringRuntime(input.object.tileId, ctx.entries));
      }
      writer.putch("\n");
      break;
    case "object":
      writeLegacyObjectLookRuntime(writer, input, ctx);
      break;
  }
  return { lines: writer.lines(), plural: writer.plural };
}

function writeLegacyObjectLookRuntime(
  writer: LegacyConsoleWriterRuntime,
  input: Extract<LegacyLookInputRuntime, { kind: "object" }>,
  ctx: LegacyLookTextContextRuntime
): void {
  const obj = input.object;
  const count = writeLegacyCountOrArticleRuntime(writer, obj, ctx);
  writer.printf(legacyLookupTileStringRuntime(obj.tileId, ctx.entries));
  const weight = Number(input.weight) | 0;
  const weightShown = weight !== 0 && weight < 255;
  if (weightShown) {
    writer.printf(count === 1 ? ". It weighs" : ". They weigh");
    writer.printf(" %d.%d stones", Math.trunc(weight / 10), weight % 10);
  }
  const damage = u6ObjectDamagePointsRuntime(obj.type);
  const armor = u6ArmorPointsRuntime(obj.type);
  if (damage > 0) {
    if (!weightShown) writer.printf(". It");
    else if (armor) writer.printf(",");
    else writer.printf(" and");
    writer.printf(" can do %d point\\s of damage", damage);
  }
  if (armor > 0) writer.printf(" and can absorb %d point\\s of damage", armor);
  const type = Number(obj.type) & 0x3ff;
  const hour = Number(input.time.hour) | 0;
  let read = false;
  if (input.readableTexts) {
    for (const text of input.readableTexts) {
      if (!read) writer.printf(":");
      writer.printf("\n\n");
      writer.printf(text);
      read = true;
    }
    writer.putch("\n");
  } else if (type === U6_OBJ_CLOCK || (type === U6_OBJ_SUNDIAL && hour >= 5 && hour < 20)) {
    const minute = Number(input.time.minute) | 0;
    writer.printf("\n\nThe time is ");
    if (hour === 0) writer.printf("12:%02d A.M.\n", minute);
    else if (hour < 12) writer.printf("%d:%02d A.M.\n", hour, minute);
    else if (hour === 12) writer.printf("12:%02d P.M.\n", minute);
    else writer.printf("%d:%02d P.M.\n", hour - 12, minute);
  } else {
    writer.printf(".\n");
  }
  if (!read && input.search) writeLegacySearchRuntime(writer, input.search, ctx);
}

/**
 * The search line alone, for verbs that report it on its own line (Use on a container).
 * `plural` is the console's D_049D on entry; only a printed count changes it.
 */
export function legacySearchFoundLineRuntime(
  items: readonly LegacyLookObjectRuntime[],
  entries: readonly LegacyLookStringEntryRuntime[] | null | undefined,
  tileFlags2: ArrayLike<number> | null | undefined,
  plural = true
): string {
  const writer = new LegacyConsoleWriterRuntime({ plural });
  writeLegacySearchRuntime(writer, { found: items }, { entries, tileFlags2 });
  return writer.lines().filter((line) => line !== "").join(" ");
}
