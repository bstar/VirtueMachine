/**
 * What a hatched creature carries (C_2E2D_00BE, called at the end of
 * EGG_generate): the spells it knows, and the weapons, armour and treasure
 * of its class (D_3522_02C2, D_3522_0342), each rolled in the original's
 * order. Pure: every roll goes through `rand` (OSI_rand).
 */

import { u6DamagePointsRuntime, u6WeaponRangeRuntime } from "./u6_combat.ts";
import { u6MonsterClassRuntime, type U6RandRuntime } from "./u6_creature.ts";

/** OBJ_150: a spell a creature knows, its number in the quality. Equipped and invisible. */
export const U6_OBJ_CREATURE_SPELL = 0x150;
/** OBJ_151: a trap (SPELL_16) in a chest. */
export const U6_OBJ_TRAP = 0x151;
/** OBJ_062: a chest; a creature's holds treasure. */
export const U6_OBJ_CHEST = 0x062;
/** OBJ_058: gold coins. */
export const U6_OBJ_GOLD = 0x058;
/** OBJ_03A in a class's treasure: not given itself, but rolled as gold, food and a potion. */
export const U6_OBJ_LOOT_BAG = 0x03a;
/** OBJ_037: arrows, which come with a bow (OBJ_029) or magic bow (OBJ_036). */
export const U6_OBJ_ARROWS = 0x037;
/** OBJ_038: bolts, which come with a crossbow (OBJ_02A) or triple crossbow (OBJ_032). */
export const U6_OBJ_BOLTS = 0x038;

const SPELL_TRAP = 0x16;
const OBJ_BOW = 0x029;
const OBJ_MAGIC_BOW = 0x036;
const OBJ_CROSSBOW = 0x02a;
const OBJ_TRIPLE_CROSSBOW = 0x032;
/** OBJ_024..026: daggers, throwing axes and spears, which come six to twelve at a time. */
const THROWN_IN_NUMBERS: ReadonlySet<number> = new Set([0x024, 0x025, 0x026]);
/** D_28A3: the food a chest or purse may hold. */
const FOOD: readonly number[] = Object.freeze([0x081, 0x085, 0x080]);
/** OBJ_05A: torches. */
const OBJ_TORCH = 0x05a;
/** OBJ_04D: peer gems. */
const OBJ_PEER_GEM = 0x04d;
/** OBJ_113: a potion; its frame, rolled, is its kind. */
const OBJ_POTION = 0x113;
/** IsMonster_AC: the class whose chest has no trap. */
const CLASS_NO_TRAP = 0x00;
/** IsMonster_13: the class whose purse has no gold. */
const CLASS_NO_PURSE_GOLD = 0x13;

/**
 * An item carried: equipped (EQUIP) or in the pack (INVEN), and what a
 * container holds (CONTAINED). Weapons are added with quantity 0, as the
 * original does for an item that does not stack.
 */
export type U6PossessionRuntime = {
  type: number;
  frame: number;
  qual: number;
  quan: number;
  equipped: boolean;
  invisible?: true;
  contents?: U6PossessionRuntime[];
};

type ClassPossessions = { spells: readonly number[]; weapons: readonly number[]; armours: readonly number[]; treasures: readonly number[] };

/** D_3522_02C2 / D_3522_0342, the classes with anything (the rest point at four empty lists). */
const CLASS_POSSESSIONS: ReadonlyMap<number, ClassPossessions> = new Map<number, ClassPossessions>([
  [0x05, { spells: [], weapons: [0x026, 0x022], armours: [0x0b9], treasures: [] }],
  [0x09, { spells: [], weapons: [], armours: [], treasures: [0x081] }],
  [0x0a, { spells: [], weapons: [0x02c, 0x021, 0x022], armours: [0x014, 0x003, 0x00d], treasures: [0x062] }],
  [0x0b, { spells: [0x011, 0x080, 0x022, 0x050], weapons: [], armours: [], treasures: [] }],
  [0x0c, { spells: [], weapons: [], armours: [], treasures: [0x081] }],
  [0x0e, { spells: [0x022, 0x053, 0x044, 0x060, 0x077], weapons: [], armours: [], treasures: [0x062, 0x058, 0x058] }],
  [0x0f, { spells: [0x022, 0x044], weapons: [], armours: [], treasures: [0x058, 0x058] }],
  [0x10, { spells: [], weapons: [0x026], armours: [0x0b9], treasures: [0x058] }],
  [0x11, { spells: [], weapons: [0x069, 0x065], armours: [0x011], treasures: [0x058] }],
  [0x12, { spells: [], weapons: [0x02b, 0x02a], armours: [0x015, 0x00a, 0x003, 0x016], treasures: [0x058, 0x058] }],
  [0x13, { spells: [0x044, 0x041, 0x045], weapons: [0x02e, 0x029, 0x02f, 0x031], armours: [0x012, 0x001], treasures: [0x03a] }],
  [0x14, { spells: [], weapons: [0x022, 0x031, 0x025], armours: [0x001, 0x009, 0x012, 0x014], treasures: [] }],
  [0x15, { spells: [0x014, 0x044, 0x050], weapons: [], armours: [], treasures: [] }],
  [0x16, { spells: [0x080, 0x063], weapons: [], armours: [], treasures: [] }],
  [0x18, { spells: [], weapons: [0x02a, 0x02f], armours: [0x016, 0x00a, 0x003], treasures: [0x058] }],
  [0x19, { spells: [], weapons: [0x022, 0x024], armours: [0x011, 0x009], treasures: [0x058] }],
  [0x1c, { spells: [0x045, 0x060, 0x062, 0x044], weapons: [], armours: [], treasures: [] }],
  [0x1e, { spells: [], weapons: [0x026, 0x021], armours: [0x011], treasures: [0x058] }],
  [0x20, { spells: [], weapons: [0x029, 0x021, 0x02b], armours: [0x013, 0x001, 0x009], treasures: [0x058, 0x09e] }],
  [0x21, { spells: [0x011, 0x022, 0x014, 0x031, 0x044, 0x050, 0x045, 0x053], weapons: [0x026], armours: [0x011, 0x001], treasures: [0x03a, 0x062, 0x058] }],
  [0x22, { spells: [], weapons: [0x026, 0x02b], armours: [0x011, 0x001], treasures: [0x058] }],
  [0x23, { spells: [0x012, 0x050], weapons: [], armours: [], treasures: [0x062, 0x062] }],
  [0x24, { spells: [], weapons: [0x026, 0x02b, 0x024, 0x025], armours: [0x009, 0x011, 0x012], treasures: [0x062, 0x058] }],
  [0x28, { spells: [0x011, 0x050, 0x042, 0x044], weapons: [], armours: [], treasures: [0x03a, 0x058] }],
  [0x2b, { spells: [0x022, 0x053, 0x033], weapons: [], armours: [], treasures: [] }],
  [0x2c, { spells: [], weapons: [], armours: [], treasures: [0x081] }],
  [0x2f, { spells: [], weapons: [0x02b, 0x024, 0x025, 0x029, 0x026], armours: [0x009, 0x001], treasures: [0x058] }],
  [0x32, { spells: [0x059], weapons: [], armours: [], treasures: [0x081] }],
  [0x33, { spells: [0x011, 0x044], weapons: [], armours: [], treasures: [] }],
  [0x34, { spells: [], weapons: [0x02b, 0x029, 0x021], armours: [0x013, 0x001, 0x009], treasures: [0x058, 0x058] }],
  [0x36, { spells: [], weapons: [0x025, 0x024, 0x02b, 0x029, 0x022], armours: [0x009, 0x012, 0x001, 0x013], treasures: [0x062, 0x058, 0x058] }],
  [0x37, { spells: [], weapons: [0x02b, 0x021], armours: [0x011], treasures: [0x058] }],
  [0x38, { spells: [0x014, 0x045, 0x081], weapons: [], armours: [], treasures: [] }],
  [0x3a, { spells: [0x014], weapons: [], armours: [], treasures: [] }]
]);

/** The spells a creature of `type` is given as it hatches (D_3522_0342's first list), as OBJ_150 qualities. */
export function u6ClassSpellsRuntime(type: number): readonly number[] {
  return CLASS_POSSESSIONS.get(u6MonsterClassRuntime(type))?.spells ?? [];
}

const item = (type: number, quan: number, equipped: boolean, frame = 0, qual = 0): U6PossessionRuntime => ({ type, frame, qual, quan, equipped });

/**
 * Some food, AddInvObj(D_28A3[OSI_rand(0, 2)], .., OSI_rand(1, 10), ..).
 * Turbo C evaluates a call's arguments right to left, so the number is
 * rolled before the kind.
 */
function foodRuntime(rand: U6RandRuntime): U6PossessionRuntime {
  const quan = rand(1, 10);
  return item(FOOD[rand(0, 2)], quan, false);
}

/** The chest's treasure (OBJ_062), rolled as it is added. */
function chestRuntime(cls: number, rand: U6RandRuntime): U6PossessionRuntime {
  const chest: U6PossessionRuntime = { ...item(U6_OBJ_CHEST, rand(1, 100), false, 1), contents: [] };
  const into = chest.contents as U6PossessionRuntime[];
  // Each roll is made before the class is looked at, as the && is written.
  if (rand(0, 1) !== 0 && cls !== CLASS_NO_TRAP) into.push(item(U6_OBJ_TRAP, 0, false, 0, SPELL_TRAP));
  if (rand(0, 3) !== 0) into.push(item(U6_OBJ_GOLD, rand(1, 100), false));
  if (rand(0, 3) !== 0) into.push(foodRuntime(rand));
  if (rand(0, 3) === 0) into.push(item(OBJ_TORCH, rand(1, 6), false));
  if (rand(0, 10) === 0) into.push(item(OBJ_PEER_GEM, rand(1, 4), false));
  into.reverse();
  return chest;
}

/**
 * C_2E2D_00BE for a creature of `type`: its possessions, rolled in the
 * order they are added, and kept in FindInv's order: AddInvObj links each
 * new one at the head of its holder's chain, so the last added comes first.
 * A type with no class has none (the original would read the entry before
 * the index table).
 */
export function u6CreaturePossessionsRuntime(type: number, rand: U6RandRuntime): U6PossessionRuntime[] {
  const cls = u6MonsterClassRuntime(type);
  const table = CLASS_POSSESSIONS.get(cls);
  if (!table) return [];
  const out: U6PossessionRuntime[] = [];
  for (const spell of table.spells) out.push({ ...item(U6_OBJ_CREATURE_SPELL, 1, true, 0, spell), invisible: true });
  let i = 2;
  for (const weapon of table.weapons) {
    if (rand(1, i) === 1) {
      const count = THROWN_IN_NUMBERS.has(weapon) ? rand(6, 12) : 1;
      for (let j = 0; j < count; j += 1) {
        out.push(item(weapon, 0, true));
        if (weapon === OBJ_BOW || weapon === OBJ_MAGIC_BOW) out.push(item(U6_OBJ_ARROWS, rand(12, 24), false));
        if (weapon === OBJ_CROSSBOW || weapon === OBJ_TRIPLE_CROSSBOW) out.push(item(U6_OBJ_BOLTS, rand(12, 24), false));
      }
    }
    i <<= 1;
  }
  i = 2;
  for (const armour of table.armours) {
    if (rand(1, i) === 1) out.push(item(armour, 1, true));
    i <<= 1;
  }
  i = 2;
  for (const treasure of table.treasures) {
    if (rand(1, i) === 1) {
      if (treasure === U6_OBJ_CHEST) {
        out.push(chestRuntime(cls, rand));
      } else if (treasure === U6_OBJ_LOOT_BAG) {
        if (rand(0, 3) !== 0 && cls !== CLASS_NO_PURSE_GOLD) out.push(item(U6_OBJ_GOLD, rand(1, 100), false));
        if (rand(0, 3) === 0) out.push(foodRuntime(rand));
        if (rand(0, 3) === 0) out.push(item(OBJ_POTION, 1, false, rand(0, 7)));
      } else if (treasure === U6_OBJ_GOLD) {
        const a = rand(1, 30);
        out.push(item(U6_OBJ_GOLD, a + rand(1, 30), false));
      } else {
        out.push(item(treasure, 1, false));
      }
    }
    i <<= 1;
  }
  return out.reverse();
}

/** OBJ_039: a spell held ready like a weapon, as OBJ_150 is. */
const OBJ_SPELL_039 = 0x039;

/**
 * __PickWeapon (C_2337_2C43): what a creature strikes with at `range`
 * (COMBAT_range to its opponent). Going through what it carries, newest
 * first, a spell it has ready is cast one time in four (unless SpellFx[13]
 * forbids magic) when OSI_rand(0, its quality) is under 16; otherwise the
 * readied weapon that does the most damage and reaches is used. Returns its
 * index in `possessions`, or -1 for the creature itself.
 */
export function u6PickWeaponRuntime(possessions: readonly U6PossessionRuntime[], range: number, noMagic: boolean, rand: U6RandRuntime): number {
  let chosen = -1;
  let most = 0;
  for (let i = 0; i < possessions.length; i += 1) {
    const item = possessions[i];
    if (!item.equipped) continue;
    if ((item.type === OBJ_SPELL_039 || item.type === U6_OBJ_CREATURE_SPELL)
      && rand(0, 3) === 0 && !noMagic && rand(0, item.qual) < 16) return i;
    const damage = u6DamagePointsRuntime({ type: item.type, actor: false });
    if (damage > most && u6WeaponRangeRuntime(item.type) >= range) {
      most = damage;
      chosen = i;
    }
  }
  return chosen;
}
