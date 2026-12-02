/**
 * Use handlers from seg_27a1 that work on the user's own inventory: drinks,
 * the rubber duck, the Gargish scroll, the beehive, the butter churn, the
 * well, the cow, the fishing pole, the wishing fountain and the fan. Each returns the console text and the effects to apply, in the order
 * the original applies them; the caller owns objects and persistence.
 */

import { U6_OBJ_COW } from "../common/world_use_contract.ts";
import { u6FanWindRuntime } from "./wind_runtime.ts";

export { U6_OBJ_COW };

export const U6_OBJ_BUCKET = 0x0b2;
export const U6_OBJ_BUCKET_OF_WATER = 0x0b3;
export const U6_OBJ_MILK = 0x0b4;
export const U6_OBJ_BUTTER = 0x060;
export const U6_OBJ_HONEY_JAR = 0x0b7;
export const U6_OBJ_HONEY = 0x0b8;
export const U6_OBJ_FISH = 0x109;
/** OBJ_081, a portion of meat: what the fountain gives. */
export const U6_OBJ_MEAT_PORTION = 0x081;

/** C_27A1_6179's cases for these handlers. */
const HOUSEHOLD_HANDLERS: Readonly<Record<number, HouseholdHandler>> = {
  0x073: "drink", 0x074: "drink", 0x075: "drink",
  0x0a9: "squeak",
  0x061: "study",
  0x0b6: "beehive",
  0x0b5: "churn",
  0x0e9: "well",
  [U6_OBJ_COW]: "cow",
  0x108: "fish",
  0x0ea: "fountain",
  0x0d4: "fan",
  0x05d: "sextant"
};

type HouseholdHandler = "drink" | "squeak" | "study" | "beehive" | "churn" | "well" | "cow" | "fish" | "fountain" | "fan" | "sextant";

export function isU6HouseholdUseTypeRuntime(type: unknown): boolean {
  return Object.hasOwn(HOUSEHOLD_HANDLERS, Number(type) & 0x3ff);
}

export type HouseholdUseEffectRuntime<O> =
  | { kind: "delete"; obj: O }
  | { kind: "set_type"; obj: O; type: number }
  /** GiveObj(actor, type, 1): one new object of a single (QuanType 0) type in the inventory. */
  | { kind: "give"; type: number }
  /** DrunkCounter ++ */
  | { kind: "drunk" }
  /** D_2CA8 = 1: Gargish text is shown from now on. */
  | { kind: "speaks_gargish" }
  /** AddInvObj(OBJ_109, INVEN, 1, actor) and CaughtFish = 1. */
  | { kind: "catch_fish"; type: number }
  /** WindDir changes for the world (`wind_runtime.ts`). */
  | { kind: "wind"; dir: number };

export type HouseholdUsePlanRuntime<O> = {
  /** The line after "Use-<name>" and its blank line, or the prompt itself, which has no blank line before it. */
  text: string;
  effects: HouseholdUseEffectRuntime<O>[];
  /** The handler waits at the console: "wish" is the fountain's Y/N key and then its "Wish for: " line. */
  prompt?: "wish";
};

export type HouseholdUseInputRuntime<O> = {
  type: number;
  target: O;
  /** FindInvType(actor, type, 0): the actor's own direct inventory, quality 0. */
  findInvType: (type: number) => O | null;
  /** GetStr of the actor (STREN). */
  strength: number;
  /** WeightInven + WeightEquip after C_155D_0748, in tenths of a stone. */
  carriedWeight: number;
  /** What the fishing pole needs; without it the pole finds no water. */
  fishing?: {
    /** IsTerrainWet(GetTileAtXYZ(actor x + dx, actor y + dy, MapZ)) */
    wetAt: (dx: number, dy: number) => boolean;
    /** CaughtFish: a fish was caught this game hour. */
    caughtFish: boolean;
    /** OSI_rand(lo, hi), inclusive. */
    rand: (lo: number, hi: number) => number;
  };
  /**
   * The fountain's answer: undefined asks "Make a wish?"; a string is what was
   * typed at "Wish for: " after a Y (CON_gets, at most 9 characters).
   */
  wish?: string;
  /** OSI_rand(lo, hi), inclusive: the fountain's and the fan's rolls. */
  rand?: (lo: number, hi: number) => number;
  /** What the fan needs: the world's WindDir and the user's level. */
  wind?: { dir: number; z: number };
  /** The user's cell (MapX, MapY, MapZ): the sextant reads it. */
  position?: { x: number; y: number; z: number };
};

const DONE = "Done"; // D_0DDC[7]
const NOT_USABLE = "Not usable"; // D_0DDC[11]

/** The plan for a household Use, or null for a type these handlers do not cover. */
export function u6HouseholdUseRuntime<O>(input: HouseholdUseInputRuntime<O>): HouseholdUsePlanRuntime<O> | null {
  const handler = HOUSEHOLD_HANDLERS[Number(input.type) & 0x3ff];
  switch (handler) {
    case "drink": // C_27A1_4E6F
      return { text: "You drink it.", effects: [{ kind: "delete", obj: input.target }, { kind: "drunk" }] };
    case "squeak": // C_27A1_60BD; its MUS_0065(22) sound is the client's (U6_SFX.RUBBER_DUCK)
      return { text: "Squeak!", effects: [] };
    case "study": // C_27A1_47E0
      return { text: "You study the scroll!", effects: [{ kind: "speaks_gargish" }] };
    case "beehive": { // C_27A1_37D3
      const jar = input.findInvType(U6_OBJ_HONEY_JAR);
      if (jar === null) return { text: "You need a honey jar.", effects: [] };
      return { text: DONE, effects: [{ kind: "set_type", obj: jar, type: U6_OBJ_HONEY }] };
    }
    case "churn": { // C_27A1_376D
      const milk = input.findInvType(U6_OBJ_MILK);
      if (milk === null) return { text: "You need some milk.", effects: [] };
      return { text: DONE, effects: [{ kind: "delete", obj: milk }, { kind: "give", type: U6_OBJ_BUTTER }, { kind: "give", type: U6_OBJ_BUCKET }] };
    }
    case "well": { // C_27A1_3661
      const bucket = input.findInvType(U6_OBJ_BUCKET);
      if (bucket === null) return { text: "You need a bucket.", effects: [] };
      if (input.strength * 20 < input.carriedWeight + 32) return { text: "The bucket of water is too heavy for you.", effects: [] };
      return { text: DONE, effects: [{ kind: "delete", obj: bucket }, { kind: "give", type: U6_OBJ_BUCKET_OF_WATER }] };
    }
    case "cow": { // C_27A1_36E7: the well's bucket, with milk
      const bucket = input.findInvType(U6_OBJ_BUCKET);
      if (bucket === null) return { text: "You need a bucket.", effects: [] };
      if (input.strength * 20 < input.carriedWeight + 32) return { text: "The bucket of milk is too heavy for you.", effects: [] };
      return { text: DONE, effects: [{ kind: "delete", obj: bucket }, { kind: "give", type: U6_OBJ_MILK }] };
    }
    case "fish": // C_27A1_4D46
      return fishPlan(input);
    case "fountain": // C_27A1_4E9B
      return fountainPlan(input);
    case "fan": { // C_27A1_60D6
      const wind = input.wind;
      const dir = wind && input.rand ? u6FanWindRuntime(wind.dir, wind.z, input.rand) : null;
      return { text: "You feel a breeze.", effects: wind && dir !== null && dir !== wind.dir ? [{ kind: "wind", dir }] : [] };
    }
    case "sextant": { // C_27A1_6179 case OBJ_05D
      const at = input.position;
      if (!at || (at.z !== 0 && at.z !== 5)) return { text: NOT_USABLE, effects: [] };
      return { text: u6SextantReadingRuntime(at), effects: [] };
    }
    default:
      return null;
  }
}

/**
 * C_1944_42AC: latitude and longitude from Lord British's throne at 0x130,
 * 0x168, one degree ("{" in the U6 font) per 8 tiles; a level's tiles count four
 * times over. South and east are positive; zero reads north and west.
 */
export function u6SextantReadingRuntime(at: { x: number; y: number; z: number }): string {
  const scale = at.z ? 4 : 1;
  const lat = ((at.y * scale) - 0x168) >> 3;
  const lon = ((at.x * scale) - 0x130) >> 3;
  return `${Math.abs(lat)}{${lat > 0 ? "S" : "N"}, ${Math.abs(lon)}{${lon > 0 ? "E" : "W"}`;
}

/**
 * C_27A1_4D46. The original's loop offsets both coordinates by its outer
 * index, so it only ever looks at the tiles north-west, under and south-east
 * of the actor; the port keeps that.
 */
function fishPlan<O>(input: HouseholdUseInputRuntime<O>): HouseholdUsePlanRuntime<O> {
  const fishing = input.fishing;
  for (let si = 0; si < 3; si += 1) {
    for (let col = 0; col < 3; col += 1) {
      if (si === 1 && col === 1) continue;
      if (!fishing?.wetAt(si - 1, si - 1)) continue;
      if (fishing.caughtFish || fishing.rand(0, 4) !== 0) return { text: "Didn't get a fish.", effects: [] };
      if (input.strength * 20 < input.carriedWeight + 5) return { text: "Got it, but can't carry it.", effects: [] };
      return { text: "Got it!", effects: [{ kind: "catch_fish", type: U6_OBJ_FISH }] };
    }
  }
  return { text: "You need to stand next to water.", effects: [] };
}

/** D_1D3F: the wishes the fountain grants. */
const FOUNTAIN_WISHES = ["Food", "Mutton", "Wine", "Fruit", "Meat"] as const;
/** CON_gets(bp_0a, 9) */
export const U6_FOUNTAIN_WISH_MAX_CHARS = 9;

/**
 * C_27A1_4E9B. Asked first, it prints "Make a wish?" and waits. Given the
 * wish, a case-insensitive match of D_1D3F succeeds one time in five: food
 * goes to the actor if STREN * 20 covers what they carry plus 2. The
 * original's loop runs to 10 over a five-word table and so compares against
 * whatever strings follow it; the port matches the five words only. Nuvie
 * swaps "Failed" and "No effect" and lists "Mead"; the original's order and
 * "Meat" are kept.
 */
function fountainPlan<O>(input: HouseholdUseInputRuntime<O>): HouseholdUsePlanRuntime<O> {
  if (input.wish === undefined) return { text: "Make a wish?", effects: [], prompt: "wish" };
  const wish = String(input.wish).slice(0, U6_FOUNTAIN_WISH_MAX_CHARS).toLowerCase();
  if (!FOUNTAIN_WISHES.some((word) => word.toLowerCase() === wish)) return { text: "No effect", effects: [] }; // D_0DDC[2]
  if (!input.rand || input.rand(0, 4) !== 0) return { text: "Failed", effects: [] }; // D_0DDC[1]
  if (input.strength * 20 < input.carriedWeight + 2) return { text: "You got food, but you can't carry it.", effects: [] };
  return { text: "You got food.", effects: [{ kind: "give", type: U6_OBJ_MEAT_PORTION }] };
}
