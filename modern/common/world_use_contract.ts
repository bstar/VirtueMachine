/**
 * Use verb results from sim-core `u6_world_use` (seg_27a1 Use handlers).
 * Codes match `U6WorldUseMessage`; text matches the original console strings.
 */
export const WORLD_USE_MESSAGE = {
  NONE: 0,
  OPENED: 1,
  CLOSED: 2,
  LOCKED: 3,
  MAGIC_LOCKED: 4,
  LIT: 5,
  DOUSED: 6,
  NO_EFFECT: 7,
  NOT_USABLE: 8,
  NOT_NOW: 9,
  OUT_OF_RANGE: 10,
  LOCK_DONE: 11,
  UNLOCKED: 12,
  CANT_LOCK_OPEN: 13,
  KEY_BROKE: 14,
  /** A trap (C_27A1_28A3) springs in place of "opened!"; its text comes from `worldTrapLinesRuntime`. */
  TRAP: 15,
  /** C_27A1_5F43 */
  EAT: 16,
  /** A server-side handler's own line, carried in `message_text` (drinks, the well, the churn, ...). */
  TEXT: 17
} as const;

/** Tools whose Use asks "On " for a second target (C_27A1_2D8E). */
export const WORLD_USE_KEY_TYPES: ReadonlySet<number> = new Set([
  0x03f, // lock pick
  0x040 // key
]);

/** Food that C_27A1_6179 hands to C_27A1_5F43. */
export const WORLD_USE_FOOD_TYPES: ReadonlySet<number> = new Set([
  0x05f, 0x060, 0x080, 0x081, 0x082, 0x083, 0x084, 0x085, 0x087, 0x0b4, 0x0b8, 0x0d1, 0x0d2, 0x109
]);

/** Handlers on the user's own inventory, run by the server (`net/use_household_runtime.ts`). */
export const WORLD_USE_HOUSEHOLD_TYPES: ReadonlySet<number> = new Set([
  0x073, 0x074, 0x075, // drinks (C_27A1_4E6F)
  0x0a9, // rubber duck (C_27A1_60BD)
  0x061, // Gargish scroll (C_27A1_47E0)
  0x0b6, // beehive (C_27A1_37D3)
  0x0b5, // butter churn (C_27A1_376D)
  0x0e9, // well (C_27A1_3661)
  0x0ea, // fountain (C_27A1_4E9B): "Make a wish?"
  0x0d4, // fan (C_27A1_60D6): turns the wind
  0x108, // fishing pole (C_27A1_4D46)
  0x05d // sextant (C_1944_42AC)
]);

/** Tools whose Use asks "Direction:" and digs (C_27A1_4FC6, `net/use_dig_runtime.ts`). */
export const WORLD_USE_DIG_TYPES: ReadonlySet<number> = new Set([
  0x067, // pick
  0x068 // shovel
]);

/** Map mechanisms the server moves or changes (`net/use_mechanism_runtime.ts`). */
export const WORLD_USE_MECHANISM_TYPES: ReadonlySet<number> = new Set([
  0x116, 0x118, // passthroughs (C_27A1_5DF2)
  0x10c, // lever (C_27A1_4479)
  0x0ae, // switch (C_27A1_4672)
  0x120 // crank (C_27A1_433D)
]);

/** OBJ_1AC: the one actor whose Use handler is ported (C_27A1_36E7), through `/api/world/actors/use`. */
export const U6_OBJ_COW = 0x1ac;

export type WorldUseMessageCode = typeof WORLD_USE_MESSAGE[keyof typeof WORLD_USE_MESSAGE];

/** Object types whose Use handler is ported to sim-core. */
export const WORLD_USE_PORTED_TYPES: ReadonlySet<number> = new Set([
  ...WORLD_USE_FOOD_TYPES,
  ...WORLD_USE_HOUSEHOLD_TYPES,
  ...WORLD_USE_MECHANISM_TYPES,
  ...WORLD_USE_DIG_TYPES,
  0x062, // chest
  0x07a, // candle
  0x091, // candelabra
  0x0a4, // fireplace
  0x0ba, // barrel
  0x0c0, // crate
  0x0ce, // brazier
  0x0fd, // campfire
  0x113, // potion
  0x0f2, 0x0f3, 0x0f4, 0x0f5, 0x0f6, 0x0f7, 0x0f8, 0x0f9, // runes (C_27A1_4B98)
  0x05a, // torch
  0x049, // moonstone (C_27A1_3425)
  0x131, // ladder (C_101C_089E)
  0x057, // orb of the moons (C_27A1_5789)
  0x09a, // telescope (C_27A1_5A97)
  0x139, // silver horn (C_27A1_5BCF)
  0x09b, // crystal ball (C_27A1_5935)
  0x04d, // peer gem (C_27A1_319F)
  0x10e, // balloon plans (C_27A1_47F3)
  0x0ec, 0x1a3, // bell, and its pull chain (C_27A1_338D)
  0x099, 0x09c, 0x09d, 0x09e, 0x128, // instruments (C_27A1_335A)
  0x03e, // vortex cube (C_27A1_5FAC)
  0x0df, // powder keg (C_27A1_3B59)
  0x0dd, // cannon (C_27A1_3A35)
  0x19e, 0x19f, // skiff and raft (C_27A1_5289)
  0x19c, // the ship (C_27A1_5289)
  0x1a7, // the balloon (C_27A1_5289)
  0x1a4, // the deflated balloon (C_27A1_49C3)
  0x129, 0x12a, 0x12b, 0x12c, // doors
  0x14e // secret door
]);

/** C_27A1_31F6 prints its own lowercase name rather than the look string. */
const LIGHT_SOURCE_NAMES: Readonly<Record<number, string>> = {
  0x0a4: "fireplace",
  0x0ce: "brazier",
  0x091: "candelabra",
  0x0fd: "campfire",
  0x07a: "candle"
};

export function isWorldUsePortedTypeRuntime(type: unknown): boolean {
  return WORLD_USE_PORTED_TYPES.has(Number(type) & 0x3ff);
}

export function isWorldUseKeyTypeRuntime(type: unknown): boolean {
  return WORLD_USE_KEY_TYPES.has(Number(type) & 0x3ff);
}

/** The result line printed after the object name, or "" when the original prints nothing. */
export function worldUseMessageTextRuntime(message: unknown, type: unknown): string {
  const light = LIGHT_SOURCE_NAMES[Number(type) & 0x3ff] || "";
  switch (Number(message)) {
    case WORLD_USE_MESSAGE.OPENED: return "opened!";
    case WORLD_USE_MESSAGE.CLOSED: return "closed!";
    case WORLD_USE_MESSAGE.LOCKED: return "locked";
    case WORLD_USE_MESSAGE.MAGIC_LOCKED: return "magically locked!";
    case WORLD_USE_MESSAGE.LIT: return `${light} is lit.`;
    case WORLD_USE_MESSAGE.DOUSED: return `${light} is doused.`;
    case WORLD_USE_MESSAGE.NO_EFFECT: return "No effect";
    case WORLD_USE_MESSAGE.NOT_USABLE: return "Not usable";
    case WORLD_USE_MESSAGE.NOT_NOW: return "Not now!";
    case WORLD_USE_MESSAGE.OUT_OF_RANGE: return "Out of range!";
    case WORLD_USE_MESSAGE.LOCK_DONE: return "locked!";
    case WORLD_USE_MESSAGE.UNLOCKED: return "unlocked!";
    case WORLD_USE_MESSAGE.CANT_LOCK_OPEN: return "Can't (Un)lock an opened door";
    case WORLD_USE_MESSAGE.KEY_BROKE: return "Key broke.";
    case WORLD_USE_MESSAGE.EAT: return "You eat the food.";
    default: return "";
  }
}

/**
 * Ledger lines for a Use command, following the original character stream:
 * "Use-" + object name, then a blank line and the handler's result line, then
 * a blank line and the search result when the handler searched (C_27A1_09A1).
 * A handler that prints straight after the name (`directly`, such as the
 * moonstone's "buried.") has no blank line before its result.
 */
export function worldUseLedgerLinesRuntime(objectName: unknown, messageText: unknown, searchLine: unknown = "", directly = false): string[] {
  const name = String(objectName || "").trim();
  const lines = [`Use-${name}`];
  // A trap's several lines stand in for the single result line.
  const result = Array.isArray(messageText) ? messageText.map(String) : [String(messageText || "")].filter(Boolean);
  if (result.length) lines.push(...(directly ? [] : [""]), ...result);
  const search = String(searchLine || "");
  if (search) lines.push("", search);
  return lines;
}

/**
 * Ledger lines for C_27A1_2D8E: "Use-" + the key, then "On " + the chosen
 * target ("nothing" when none was chosen), then the result. Lock handlers and a
 * wrong key print a blank line first; "No effect" on something without a lock
 * and "Out of range!" follow directly.
 */
export function worldUseKeyLedgerLinesRuntime(toolName: unknown, targetName: unknown, messageText: unknown = "", newline = false): string[] {
  const lines = [`Use-${String(toolName || "").trim()}`, `On ${String(targetName || "").trim() || "nothing"}`];
  const text = String(messageText || "");
  if (text) {
    if (newline) lines.push("");
    lines.push(text);
  }
  return lines;
}

/** The trap that sprang (C_27A1_28A3) and each actor's severity line from COMBAT_displaySeverity. */
export type WorldTrapResultRuntime = {
  kind: "acid" | "poison" | "bomb" | "gas";
  hits: ReadonlyArray<{ severity: string }>;
  /** Where a bomb or gas explodes: the trapped object on the map, else its holder. */
  at?: { x: number; y: number; z: number } | null;
};

const TRAP_HEADINGS: Record<WorldTrapResultRuntime["kind"], string> = { acid: "Acid!", poison: "Poison!", bomb: "Bomb!", gas: "Gas!" };

/**
 * The console lines of a trap: its heading, then for acid and a bomb a
 * newline and the severity line of each actor hurt. Poison and gas print only
 * the heading.
 */
export function worldTrapLinesRuntime(trap: WorldTrapResultRuntime): string[] {
  let text = `${TRAP_HEADINGS[trap.kind]}\n`;
  if (trap.kind === "acid" || trap.kind === "bomb") {
    for (const hit of trap.hits) text += `\n${hit.severity ? `${hit.severity}\n` : ""}`;
  }
  const lines = text.split("\n");
  lines.pop();
  return lines;
}

/** The `trap` field of a Use response, or null when none sprang or it is malformed. */
export function parseWorldTrapResultRuntime(value: unknown): WorldTrapResultRuntime | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { kind, hits, at } = value as { kind?: unknown; hits?: unknown; at?: unknown };
  if (typeof kind !== "string" || !Object.hasOwn(TRAP_HEADINGS, kind) || !Array.isArray(hits)) return null;
  const place = at && typeof at === "object" ? at as { x?: unknown; y?: unknown; z?: unknown } : null;
  return {
    kind: kind as WorldTrapResultRuntime["kind"],
    hits: hits.map((hit) => ({ severity: hit && typeof hit === "object" ? String((hit as { severity?: unknown }).severity || "") : "" })),
    at: place && [place.x, place.y, place.z].every((n) => Number.isInteger(n))
      ? { x: Number(place.x), y: Number(place.y), z: Number(place.z) } : null
  };
}

type WorldCellRuntime = { x: number; y: number; z: number };

/** The cannon's shot (C_27A1_3A35): the ball flies from the cannon at its aim, and explodes at `to` when it stops short. */
export type WorldCannonShotRuntime = { from: WorldCellRuntime; aim: WorldCellRuntime; to: WorldCellRuntime; exploded: boolean };

function parseWorldCell(value: unknown): WorldCellRuntime | null {
  if (!value || typeof value !== "object") return null;
  const { x, y, z } = value as { x?: unknown; y?: unknown; z?: unknown };
  return [x, y, z].every((n) => Number.isInteger(n)) ? { x: Number(x), y: Number(y), z: Number(z) } : null;
}

/** The `shot` field of a Use response, or null when there is none or it is malformed. */
export function parseWorldCannonShotRuntime(value: unknown): WorldCannonShotRuntime | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as { from?: unknown; aim?: unknown; to?: unknown; exploded?: unknown };
  const from = parseWorldCell(row.from);
  const aim = parseWorldCell(row.aim);
  const to = parseWorldCell(row.to);
  return from && aim && to ? { from, aim, to, exploded: row.exploded === true } : null;
}
