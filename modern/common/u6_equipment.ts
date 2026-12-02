/**
 * Readying and unreadying (seg_155D): which paperdoll slot an object fits
 * (STAT_GetEquipSlot), how the slots fill from what a character has readied
 * (C_155D_07E0), and the Ready and Unready commands (C_155D_144B,
 * C_155D_1738). Shared by the server, which applies them, and the client,
 * which draws the paperdoll.
 */

export const U6_SLOT_HEAD = 0;
export const U6_SLOT_NECK = 1;
export const U6_SLOT_RIGHT_HAND = 2;
export const U6_SLOT_RIGHT_FINGER = 3;
export const U6_SLOT_CHEST = 4;
export const U6_SLOT_LEFT_HAND = 5;
export const U6_SLOT_LEFT_FINGER = 6;
export const U6_SLOT_FEET = 7;
/** STAT_GetEquipSlot only: takes both hands, shown in the right. */
export const U6_SLOT_TWO_HANDED = 8;
/** STAT_GetEquipSlot only: either finger, right first. */
export const U6_SLOT_RING = 9;
export const U6_EQUIPMENT_SLOT_COUNT = 8;

export const U6_OBJ_TORCH = 0x05a;
/** OBJ_04C, the amulet of submission: it cannot be unreadied. */
export const U6_OBJ_AMULET_OF_SUBMISSION = 0x04c;

/** D_07DD: the tiles that go in a hand (SLOT_RHND). */
const RIGHT_HAND_TILES: ReadonlySet<number> = new Set([
  0x220, 0x221, 0x223, 0x224, 0x225, 0x226, 0x227, 0x22a,
  0x22f, 0x230, 0x238, 0x254, 0x256, 0x255, 0x259, 0x262,
  0x263, 0x264, 0x270, 0x271, 0x272, 0x273, 0x274, 0x275,
  0x279, 0x27d, 0x27e, 0x27f, 0x280, 0x281, 0x2a2, 0x2a3,
  0x2b9
]);

/** STAT_GetEquipSlot, by the object's tile (BaseTile[type] + frame): a slot, SLOT_2HND, SLOT_RING, or -1. */
export function u6EquipSlotForTileRuntime(tile: number): number {
  const t = Number(tile) & 0xffff;
  if (t === 0x21a || t === 0x21b) return U6_SLOT_FEET;
  if (t === 0x258 || (t >= 0x37d && t <= 0x37f)) return U6_SLOT_RING;
  if (t === 0x219 || (t >= 0x250 && t <= 0x252) || t === 0x217 || t === 0x101) return U6_SLOT_NECK;
  if (t >= 0x200 && t <= 0x207) return U6_SLOT_HEAD;
  if ((t >= 0x210 && t <= 0x216) || t === 0x218 || t === 0x28c || t === 0x28e || t === 0x29d || t === 0x257) return U6_SLOT_CHEST;
  if (t === 0x228 || t === 0x229 || t === 0x231 || t === 0x235 || (t >= 0x22b && t <= 0x22e)) return U6_SLOT_TWO_HANDED;
  if ((t >= 0x208 && t <= 0x20f) || t === 0x222) return U6_SLOT_LEFT_HAND;
  return RIGHT_HAND_TILES.has(t) ? U6_SLOT_RIGHT_HAND : -1;
}

/**
 * Equipment[]: what fills each of the 8 slots. A two-handed object sits in
 * the right hand and `"both_hands"` fills the left (the original's 1).
 */
export type U6EquipmentRuntime<O> = Array<O | "both_hands" | null>;

/** C_155D_07E0: the slots, filled from the readied objects in inventory order. */
export function u6EquipmentLayoutRuntime<O>(readied: readonly O[], tileOf: (obj: O) => number): U6EquipmentRuntime<O> {
  const slots: U6EquipmentRuntime<O> = new Array(U6_EQUIPMENT_SLOT_COUNT).fill(null);
  for (const obj of readied) {
    let slot = u6EquipSlotForTileRuntime(tileOf(obj));
    if (slot === U6_SLOT_TWO_HANDED) {
      slot = U6_SLOT_RIGHT_HAND;
      slots[U6_SLOT_LEFT_HAND] = "both_hands";
    } else if (slot === U6_SLOT_RIGHT_HAND && slots[U6_SLOT_RIGHT_HAND] !== null) {
      slot = U6_SLOT_LEFT_HAND;
    } else if (slot === U6_SLOT_LEFT_HAND && slots[U6_SLOT_LEFT_HAND] !== null) {
      slot = U6_SLOT_RIGHT_HAND;
    } else if (slot === U6_SLOT_RING) {
      slot = slots[U6_SLOT_RIGHT_FINGER] !== null ? U6_SLOT_LEFT_FINGER : U6_SLOT_RIGHT_FINGER;
    }
    // The original indexes Equipment[-1] for an object that fits no slot; it is left out here.
    if (slot >= 0 && slot < U6_EQUIPMENT_SLOT_COUNT) slots[slot] = obj;
  }
  return slots;
}

export type U6ReadyInputRuntime<O> = {
  type: number;
  tile: number;
  /** TypeWeight[type] */
  typeWeight: number;
  /** WeightEquip: TypeWeight of everything readied. */
  weightEquip: number;
  /** STREN */
  strength: number;
  equipment: U6EquipmentRuntime<O>;
};

export type U6ReadyPlanRuntime =
  /**
   * The line after "Ready-<name>", after a blank one; nothing changes. ""
   * is the amulet of submission: InsertObj refuses it outside the scripts
   * that set D_065A, and nothing is printed.
   */
  | { ok: false; text: "Can't be readied!" | "Too heavy!" | "No place to put!" | "" }
  /**
   * The object goes to `slot`. A torch is split: one torch is readied, taken
   * off the stack (SubQuan, deleted at 0), and the rest stays in the bag.
   */
  | { ok: true; slot: number; splitTorch: boolean };

/** C_155D_144B */
export function u6ReadyPlanRuntime<O>(input: U6ReadyInputRuntime<O>): U6ReadyPlanRuntime {
  let slot = u6EquipSlotForTileRuntime(input.tile);
  if (slot === -1) return { ok: false, text: "Can't be readied!" };
  if (input.typeWeight + input.weightEquip > input.strength * 10) return { ok: false, text: "Too heavy!" };
  const eq = input.equipment;
  const filled = (s: number) => eq[s] !== null && eq[s] !== undefined;
  if (slot === U6_SLOT_TWO_HANDED) {
    // With a hand already full this lands on it and fails below.
    slot = filled(U6_SLOT_RIGHT_HAND) ? U6_SLOT_RIGHT_HAND : filled(U6_SLOT_LEFT_HAND) ? U6_SLOT_LEFT_HAND : U6_SLOT_RIGHT_HAND;
  } else if (slot === U6_SLOT_RIGHT_HAND && filled(U6_SLOT_RIGHT_HAND) && !filled(U6_SLOT_LEFT_HAND)) {
    slot = U6_SLOT_LEFT_HAND;
  } else if (slot === U6_SLOT_LEFT_HAND && filled(U6_SLOT_LEFT_HAND) && !filled(U6_SLOT_RIGHT_HAND)) {
    slot = U6_SLOT_RIGHT_HAND;
  } else if (slot === U6_SLOT_RING) {
    slot = filled(U6_SLOT_RIGHT_FINGER) ? U6_SLOT_LEFT_FINGER : U6_SLOT_RIGHT_FINGER;
  }
  if (filled(slot)) return { ok: false, text: "No place to put!" };
  const type = Number(input.type) & 0x3ff;
  if (type === U6_OBJ_AMULET_OF_SUBMISSION) return { ok: false, text: "" };
  return { ok: true, slot, splitTorch: type === U6_OBJ_TORCH };
}

export type U6UnreadyPlanRuntime =
  /** C_155D_1666 returns 1: D_0DDC[12]; it stays readied. */
  | { kind: "stuck"; text: "Magical energy prevents you from removing the amulet." }
  /** C_155D_1666 returns 2: a lit torch is deleted, "A torch burned out." */
  | { kind: "burned_out"; text: "A torch burned out." }
  /** An unlit torch goes back onto the bag's torches: deleted, then GiveObj(OBJ_05A, 1). */
  | { kind: "restack_torch" }
  /** SetCoordUse(obj, INVEN) */
  | { kind: "to_bag" };

/**
 * C_155D_1738. `torchInInventory` is FindInvType(actor, OBJ_05A, 0) finding a
 * quality-0 torch held directly, readied or not (Is_0010 holds for both);
 * the torch being unreadied counts.
 */
export function u6UnreadyPlanRuntime(input: { type: number; frame: number; torchInInventory: boolean }): U6UnreadyPlanRuntime {
  const type = Number(input.type) & 0x3ff;
  if (type === U6_OBJ_AMULET_OF_SUBMISSION) return { kind: "stuck", text: "Magical energy prevents you from removing the amulet." };
  if (type === U6_OBJ_TORCH && (Number(input.frame) & 0x3f) === 1) return { kind: "burned_out", text: "A torch burned out." };
  if (type === U6_OBJ_TORCH && input.torchInInventory) return { kind: "restack_torch" };
  return { kind: "to_bag" };
}

/** D_1C00 (C_27A1_0082): a click on one of these in the bag opens it rather than readying it; OBJ_039 is readied. */
const CLICK_OPENS_TYPES: ReadonlySet<number> = new Set([0x062, 0x063, 0x0ba, 0x0bc, 0x0bf, 0x0c0, 0x153, 0x03e]);

/** seg_0C9C's inventory click: Ready (CMD_A7) unless the object is a container that opens (CMD_A0). */
export function u6InventoryClickReadiesRuntime(type: unknown): boolean {
  return !CLICK_OPENS_TYPES.has(Number(type) & 0x3ff);
}

/**
 * The console lines for a click on the bag or the paperdoll: "Ready-<name>"
 * or "Unready-<name>", then a refusal after a blank line, if there is one.
 */
export function u6ReadyLedgerLinesRuntime(ready: boolean, name: string, text: string): string[] {
  const lines = [`${ready ? "Ready" : "Unready"}-${String(name || "").trim()}`];
  if (text) lines.push("", text);
  return lines;
}

/** OBJ_102, the invisibility ring. */
export const U6_OBJ_INVISIBILITY_RING = 0x102;
/** OBJ_051, the storm cloak. */
export const U6_OBJ_STORM_CLOAK = 0x051;

/**
 * What putting on or taking off a magic item does to its wearer: readied
 * (C_155D_144B), an invisibility ring makes the wearer invisible and the storm
 * cloak starts SpellFx[13]; taken off, unreadied, dropped or handed over
 * (C_155D_16E7), the ring's invisibility ends and the cloak's spell with it.
 * Both show MagicalHalo on the wearer. Null for anything else.
 */
export function u6WornMagicEffectRuntime(type: unknown, readied: boolean): { invisible: boolean | null; halo: true } | null {
  const objectType = Number(type) & 0x3ff;
  if (objectType === U6_OBJ_INVISIBILITY_RING) return { invisible: readied, halo: true };
  if (objectType === U6_OBJ_STORM_CLOAK) return { invisible: null, halo: true };
  return null;
}

/** A readied lit torch (OBJ_05A frame 1): it lights the night around its bearer (bp_0c in C_0A33_1355). */
export function u6CarriesLitTorchRuntime(readied: ReadonlyArray<{ type?: unknown; frame?: unknown }>): boolean {
  return readied.some((obj) => (Number(obj.type) & 0x3ff) === U6_OBJ_TORCH && (Number(obj.frame) & 0x3f) === 1);
}
