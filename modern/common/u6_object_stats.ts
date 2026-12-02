import { u6QuanTypeRuntime } from "./u6_object_constants.ts";

/** seg_2337.c D_1A87 / D_1ABB: GetArmorPoints. */
const U6_ARMOR_POINTS: ReadonlyMap<number, number> = new Map([
  [0x001, 1], [0x002, 2], [0x003, 3], [0x004, 3], [0x005, 2], [0x006, 2], [0x007, 3], [0x008, 5],
  [0x009, 2], [0x00a, 3], [0x00b, 3], [0x00c, 3], [0x00d, 2], [0x00e, 2], [0x00f, 4], [0x010, 5],
  [0x011, 1], [0x012, 2], [0x013, 3], [0x014, 4], [0x015, 5], [0x016, 7], [0x017, 10], [0x023, 1],
  [0x018, 2], [0x100, 5]
]);

/** seg_2337.c D_1B0B / D_1B55: GetDamagePoints for objects (actors use their monster class). */
const U6_DAMAGE_POINTS: ReadonlyMap<number, number> = new Map([
  [0x004, 4], [0x021, 6], [0x022, 8], [0x023, 8], [0x024, 10], [0x025, 10], [0x026, 6], [0x027, 15],
  [0x028, 15], [0x029, 10], [0x02a, 12], [0x02b, 15], [0x02c, 20], [0x02d, 20], [0x02e, 20], [0x02f, 30],
  [0x031, 8], [0x032, 12], [0x030, 255], [0x00d, 4], [0x0dd, 90], [0x053, 4], [0x036, 20], [0x06d, 2],
  [0x064, 6], [0x065, 4], [0x067, 4], [0x068, 4], [0x069, 4], [0x071, 4], [0x072, 4], [0x08d, 4],
  [0x19c, 30], [0x05b, 0], [0x04e, 4], [0x04f, 30], [0x050, 20]
]);

/** seg_155D.c D_081F: gold and the eight reagents weigh a tenth of their type weight each. */
const U6_TENTH_WEIGHT_TYPES: ReadonlySet<number> = new Set([0x058, 0x041, 0x042, 0x043, 0x044, 0x045, 0x046, 0x047, 0x048]);

const U6_OBJ_TORCH = 0x05a;

export type U6WeighedObjectRuntime = {
  amount?: unknown;
  frame?: unknown;
  type?: unknown;
};

export function u6ArmorPointsRuntime(type: unknown): number {
  return U6_ARMOR_POINTS.get(Number(type) & 0x3ff) ?? 0;
}

/** -1 when the type does no damage, as in the original. */
export function u6ObjectDamagePointsRuntime(type: unknown): number {
  return U6_DAMAGE_POINTS.get(Number(type) & 0x3ff) ?? -1;
}

/** GetWeight (C_155D_0661), in tenths of a stone; 255 means "too heavy" and becomes 10000. */
export function u6ObjectWeightRuntime(obj: U6WeighedObjectRuntime, typeWeights: ArrayLike<number> | null | undefined): number {
  const type = Number(obj.type) & 0x3ff;
  const quanType = u6QuanTypeRuntime(type);
  const amount = Number(obj.amount) & 0xffff;
  let qty = 1;
  if (quanType === 4) qty = (amount << 16) >> 16;
  else if (quanType === 2 && (type !== U6_OBJ_TORCH || (Number(obj.frame) | 0) !== 1)) qty = amount & 0xff;
  const typeWeight = Number(typeWeights?.[type]) | 0;
  const weight = U6_TENTH_WEIGHT_TYPES.has(type) ? Math.trunc((typeWeight * qty) / 10) : typeWeight * qty;
  return weight === 255 ? 10000 : weight;
}

/** Encumbrance (C_155D_0707): the summed GetWeight of every object nested inside. */
export function u6EncumbranceRuntime(descendants: readonly U6WeighedObjectRuntime[], typeWeights: ArrayLike<number> | null | undefined): number {
  return descendants.reduce((sum, obj) => sum + u6ObjectWeightRuntime(obj, typeWeights), 0);
}

/** C_27A1_066D: books, scrolls and the like, readable when carried or within reach. */
const U6_READABLE_BOOK_TYPES: ReadonlySet<number> = new Set([0x097, 0x03d, 0x098, 0x10e, 0x03b]);
/** C_27A1_06A2: signs and plaques, readable from anywhere. */
const U6_READABLE_SIGN_TYPES: ReadonlySet<number> = new Set([0x14c, 0x14d, 0x08f, 0x0fe, 0x0ff]);

/** C_27A1_06D7: whether Look reads the object's text instead of searching it. */
export function u6LookCanReadRuntime(type: unknown, args: { carried: boolean; withinReach: boolean }): boolean {
  const t = Number(type) & 0x3ff;
  if (U6_READABLE_BOOK_TYPES.has(t)) return args.carried || args.withinReach;
  return U6_READABLE_SIGN_TYPES.has(t);
}
