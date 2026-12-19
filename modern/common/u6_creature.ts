/**
 * Creatures: the monster classes (seg_3522), what an egg hatches (seg_2E2D)
 * and how a creature acts in its turn (seg_1E0F, seg_2337).
 *
 * Everything here is pure: the world a creature lives in is handed in as
 * callbacks, and every random roll goes through `rand` (OSI_rand) in the
 * original's order.
 */

import { u6MissileRangeRuntime } from "./u6_missiles.ts";
import { u6MaxHpRuntime } from "./u6_actor_stats.ts";
import { U6_DIR_INCR_X, U6_DIR_INCR_Y, u6TurnFacingRuntime } from "./u6_vehicle.ts";
import { u6Int16Runtime as i16, type U6FormationRuntime } from "./u6_creature_formation.ts";

export type U6RandRuntime = (lo: number, hi: number) => number;

/** OBJ_14F: an egg; its contents are the embryos it hatches. */
export const U6_OBJ_EGG = 0x14f;
/** OBJ_1AE: a horse. */
export const U6_OBJ_HORSE = 0x1ae;
/** OBJ_1AF: a horse with its rider. */
export const U6_OBJ_HORSE_WITH_RIDER = 0x1af;
/** Types from OBJ_1AA on are animals two tiles long, a head and a rear. */
export const U6_OBJ_TWO_PART_FIRST = 0x1aa;
/** OBJ_17E: a guard. */
export const U6_OBJ_GUARD = 0x17e;
/** OBJ_0FC: a chair; its frame is the way one sitting on it faces. */
export const U6_OBJ_CHAIR = 0x0fc;
/** OBJ_147, whose frame 2 is a seat facing east. */
export const U6_OBJ_SEAT_147 = 0x147;

/** ai.h: the modes the port names. */
export const U6_AI = Object.freeze({
  MOTIONLESS: 0x00,
  FOLLOW: 0x01,
  /** The party member the player controls. */
  COMMAND: 0x02,
  FRONT: 0x03,
  REAR: 0x04,
  FLANK: 0x05,
  BERSEK: 0x06,
  RETREAT: 0x07,
  ASSAULT: 0x08,
  SHY: 0x09,
  LIKE: 0x0a,
  UNFRIENDLY: 0x0b,
  GRAZE: 0x0c,
  /** A tangle vine's growing (COMBAT_AI_Tangle). */
  TANGLE: 0x0d,
  IMMOBILE: 0x0e,
  /** A guard pacing east and west. */
  AI_0F: 0x0f,
  /** A guard pacing north and south. */
  AI_10: 0x10,
  ARREST: 0x12,
  FEAR: 0x13,
  SCHEDULE: 0x80,
  FINDPATH: 0x81,
  AI_86: 0x86,
  WANDER: 0x8f,
  BRAWL: 0x99,
  VIGILANTE: 0x9b,
  AI_9A: 0x9a
});

/** Alignments (NPCStatus & 0x60). */
export const U6_ALIGNMENT = Object.freeze({ NEUTRAL: 0x00, EVIL: 0x20, GOOD: 0x40, CHAOTIC: 0x60 });

/** D_3522_0000: the type of each monster class. */
const CLASS_TYPES: readonly number[] = Object.freeze([
  0x16c, 0x1ad, 0x1ab, 0x19a, 0x158, 0x180, 0x164, 0x17d, 0x165, 0x1ac, 0x1a8, 0x16f, 0x15e, 0x15d, 0x19b, 0x171,
  0x183, 0x181, 0x178, 0x16a, 0x16b, 0x163, 0x160, 0x161, 0x17e, 0x172, 0x1ae, 0x1af, 0x176, 0x157, 0x17f, 0x199,
  0x182, 0x17a, 0x17c, 0x062, 0x174, 0x162, 0x167, 0x156, 0x15b, 0x168, 0x1aa, 0x15a, 0x15c, 0x19c, 0x19d, 0x170,
  0x177, 0x166, 0x169, 0x159, 0x179, 0x16e, 0x173, 0x17b, 0x175, 0x15f, 0x16d, 0x19e, 0x19f, 0x1a7, 0x184, 0x107
]);
/** D_3522_0082: strength. */
const CLASS_STR: readonly number[] = Object.freeze([
  5, 20, 16, 25, 5, 8, 1, 8, 17, 14, 27, 35, 11, 5, 40, 22, 10, 15, 20, 15, 25, 2, 1, 2, 30, 19, 22, 22, 26, 1, 14, 30,
  12, 10, 12, 22, 20, 2, 3, 5, 21, 3, 13, 17, 5, 30, 60, 10, 6, 3, 9, 24, 15, 20, 18, 11, 1, 8, 20, 20, 10, 10, 4, 11
]);
/** D_3522_00C2: dexterity. */
const CLASS_DEX: readonly number[] = Object.freeze([
  5, 10, 15, 25, 25, 8, 28, 8, 6, 7, 8, 26, 18, 16, 35, 22, 14, 15, 17, 32, 19, 10, 10, 26, 30, 13, 27, 27, 11, 40, 16, 30,
  16, 14, 12, 9, 27, 25, 9, 13, 20, 17, 13, 17, 10, 30, 21, 14, 6, 7, 11, 20, 18, 25, 14, 12, 40, 16, 5, 20, 10, 10, 18, 12
]);
/** D_3522_0102: intelligence. */
const CLASS_INT: readonly number[] = Object.freeze([
  2, 3, 2, 25, 4, 9, 4, 9, 3, 5, 7, 31, 5, 8, 27, 13, 15, 10, 11, 33, 8, 21, 9, 7, 9, 8, 7, 7, 2, 1, 12, 30,
  14, 22, 18, 8, 13, 3, 3, 4, 16, 2, 3, 9, 4, 30, 8, 7, 2, 6, 4, 8, 12, 1, 9, 12, 20, 8, 1, 20, 10, 10, 8, 12
]);
/** D_3522_0142: armour. */
const CLASS_ARM: readonly number[] = Object.freeze([
  0, 6, 3, 0, 0, 0, 0, 0, 0, 0, 4, 10, 0, 0, 12, 4, 0, 0, 0, 5, 10, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 30,
  0, 0, 0, 5, 4, 0, 0, 0, 4, 0, 3, 2, 0, 30, 15, 0, 0, 1, 0, 0, 0, 4, 4, 0, 0, 0, 4, 20, 10, 10, 0, 0
]);
/** D_3522_0182: damage. */
const CLASS_DMG: readonly number[] = Object.freeze([
  1, 10, 8, 4, 6, 3, 1, 2, 15, 3, 20, 20, 2, 3, 30, 10, 4, 4, 6, 6, 15, 1, 12, 1, 8, 12, 3, 3, 15, 1, 4, 255,
  4, 4, 4, 15, 20, 2, 2, 6, 20, 2, 8, 30, 2, 30, 60, 6, 4, 2, 8, 20, 4, 1, 6, 4, 1, 4, 1, 20, 10, 10, 2, 4
]);
/** D_3522_01C2: hit points. */
const CLASS_HP: readonly number[] = Object.freeze([
  10, 30, 10, 30, 5, 6, 3, 6, 40, 10, 40, 100, 8, 6, 150, 50, 8, 8, 20, 50, 30, 20, 20, 5, 100, 20, 15, 15, 50, 1, 8, 255,
  8, 30, 8, 30, 30, 5, 5, 8, 30, 5, 20, 70, 6, 30, 200, 20, 15, 5, 10, 50, 15, 30, 15, 8, 40, 8, 30, 20, 10, 10, 6, 8
]);
/** D_3522_0202: alignment. */
const CLASS_ALN: readonly number[] = Object.freeze([
  0x60, 0x60, 0x60, 0x40, 0x60, 0x60, 0, 0x60, 0x60, 0, 0x20, 0x20, 0, 0, 0x20, 0x20,
  0, 0, 0x60, 0x20, 0x20, 0x20, 0x20, 0x60, 0x20, 0x20, 0, 0, 0x60, 0x60, 0x60, 0x40,
  0x60, 0x20, 0x20, 0x60, 0x20, 0, 0, 0x60, 0x60, 0x60, 0x60, 0x20, 0, 0x60, 0x60, 0x20,
  0x60, 0x60, 0x60, 0x20, 0x60, 0x60, 0x20, 0x60, 0x60, 0x60, 0x60, 0x60, 0x60, 0x60, 0, 0x60
]);

/** GetMonsterClass: the class of a type, or -1. */
export function u6MonsterClassRuntime(type: number): number {
  return CLASS_TYPES.indexOf(type & 0x3ff);
}

/** A class's table values, for callers that show or use them (armour, damage). */
export function u6MonsterClassStatsRuntime(cls: number): { str: number; dex: number; int: number; arm: number; dmg: number; hp: number; alignment: number } | null {
  if (cls < 0 || cls >= CLASS_TYPES.length) return null;
  return { str: CLASS_STR[cls], dex: CLASS_DEX[cls], int: CLASS_INT[cls], arm: CLASS_ARM[cls], dmg: CLASS_DMG[cls], hp: CLASS_HP[cls], alignment: CLASS_ALN[cls] };
}

/** mkRandom (C_2E2D_0088): about the value, give or take half of it. */
export function u6MkRandomRuntime(value: number, rand: U6RandRuntime): number {
  const half = value >> 1;
  if (!half) return value;
  // Both rolls are made, left to right, as the original adds them.
  const a = rand(0, half);
  const b = rand(0, half);
  return a + (value - half) + b;
}

export type U6CreatureStatsRuntime = { str: number; dex: number; int: number; hp: number; level: number; alignment: number };

/** EGG_generate's stats: rolled about the class's, or tens for a type with no class. */
export function u6CreatureStatsRuntime(type: number, rand: U6RandRuntime): U6CreatureStatsRuntime {
  const cls = u6MonsterClassRuntime(type);
  if (cls < 0) return { str: 10, dex: 10, int: 10, hp: 30, level: 1, alignment: U6_ALIGNMENT.EVIL };
  const str = u6MkRandomRuntime(CLASS_STR[cls], rand);
  const dex = u6MkRandomRuntime(CLASS_DEX[cls], rand);
  const int = u6MkRandomRuntime(CLASS_INT[cls], rand);
  const hp = u6MkRandomRuntime(CLASS_HP[cls], rand);
  return { str, dex, int, hp, level: Math.trunc((hp + 29) / 30), alignment: CLASS_ALN[cls] };
}

/** Whether the type is a two-part animal: a head, and a rear one step behind it. */
export function u6IsTwoPartAnimalRuntime(type: number): boolean {
  const t = type & 0x3ff;
  return t >= U6_OBJ_TWO_PART_FIRST && t <= U6_OBJ_HORSE_WITH_RIDER;
}

/** EGG_generate's frame for a new two-part animal (facing west), and its rear's, one step east. */
export const U6_TWO_PART_BORN_FRAME = 6;
export const U6_TWO_PART_BORN_REAR = Object.freeze({ frame: 0x0e, dx: 1, dy: 0 });

/**
 * Where the rear of a two-part animal is, and its frame, for the head's
 * frame: one step behind the way it faces (frame >> 1, north round to west),
 * with frame (frame & 7) + 8; a two-headed (mutant) one's rear is a second
 * head facing back, (frame & 7) ^ 4 (EGG_generate's frame 2 for one born
 * facing west, kept by C_1E0F_0664 as it steps).
 */
export function u6TwoPartRearRuntime(frame: number, mutant = false): { frame: number; dx: number; dy: number } {
  const facing = (frame >> 1) & 3;
  // 0 - n rather than -n: a negative zero would not equal 0 where offsets are compared.
  return { frame: mutant ? (frame & 7) ^ 4 : (frame & 7) + 8, dx: 0 - U6_DIR_INCR_X[facing << 1], dy: 0 - U6_DIR_INCR_Y[facing << 1] };
}

/** OBJ_165, a corpser: hidden below (frame 0) until it strikes. */
export const U6_OBJ_CORPSER = 0x165;

/** OBJ_19B: a dragon, a body (frames 0 to 7) with a head, tail and wings (frames 8 and up) on the cells about it. */
export const U6_OBJ_DRAGON = 0x19b;

/** D_17CE: a dragon part's frame by the body's facing (rows north, east, south, west) and its cell's way from the body (the same order). */
const DRAGON_PART_FRAMES: readonly number[] = [
  0x08, 0x20, 0x10, 0x18,
  0x1a, 0x0a, 0x22, 0x12,
  0x14, 0x1c, 0x0c, 0x24,
  0x26, 0x16, 0x1e, 0x0e
];

/**
 * A dragon's parts for its body's frame: one on each cell north, east,
 * south and west of it (EGG_generate puts them there, C_1184_116D moves
 * them with the body), each with frame D_17CE[way + facing * 4], which
 * C_1E0F_0664 sets as the body turns. Their idle flapping (OtherAnimations)
 * is not kept: the frames are still.
 */
export function u6DragonPartsRuntime(frame: number): Array<{ frame: number; dx: number; dy: number }> {
  const facing = (frame & 6) >> 1;
  return [0, 1, 2, 3].map((way) => ({
    frame: DRAGON_PART_FRAMES[way + facing * 4],
    dx: U6_DIR_INCR_X[way << 1],
    dy: U6_DIR_INCR_Y[way << 1]
  }));
}

/** OBJ_176: a hydra, a body with a tentacle (OBJ_1A9) on each of the eight cells about it. */
export const U6_OBJ_HYDRA = 0x176;
export const U6_OBJ_TENTACLE = 0x1a9;

/**
 * The parts on the cells about a creature of many parts, by its body's
 * frame: a dragon's head, tail and wings (`u6DragonPartsRuntime`), or a
 * hydra's tentacles, one each way round from north with frame way * 4
 * (EGG_generate); C_1184_116D moves them with the body. Their idle motion
 * (OtherAnimations) is not kept. None for any other creature.
 */
export function u6BodyPartsRuntime(type: number, frame: number): Array<{ type: number; frame: number; dx: number; dy: number }> {
  const t = type & 0x3ff;
  if (t === U6_OBJ_DRAGON) return frame < 8 ? u6DragonPartsRuntime(frame).map((part) => ({ type: t, ...part })) : [];
  if (t !== U6_OBJ_HYDRA) return [];
  return U6_DIR_INCR_X.map((dx, way) => ({ type: U6_OBJ_TENTACLE, frame: way << 2, dx, dy: U6_DIR_INCR_Y[way] }));
}

/**
 * OBJ_19D: a silver serpent. Its head (frame 0, 2, 4 or 6, the way it
 * faces) is the actor; its body is a chain of OBJ_19D map objects, each
 * holding its place in the chain (qual, from 1 at the neck) and its head
 * (quan): straight pieces and curves (frames 8 to 13) and a tail (1, 3, 5 or
 * 7). Each piece's frame says which of its sides it joins.
 */
export const U6_OBJ_SILVER_SERPENT = 0x19d;

/** A piece of a serpent's body, in the order of the chain from the neck. */
export type U6SerpentSegmentRuntime = { x: number; y: number; frame: number };

const LINK_N = 0x80;
const LINK_E = 0x40;
const LINK_S = 0x20;
const LINK_W = 0x10;

/**
 * The sides each frame of OBJ_19D joins: TerrainType's high nibble
 * (TERRAIN_FLAG_80 north, 40 east, 20 south, 10 west) for its tiles, as the
 * game's tileflag gives it.
 */
const SERPENT_LINKS: readonly number[] = [
  LINK_S, LINK_N, LINK_W, LINK_E, LINK_N, LINK_S, LINK_E, LINK_W,
  LINK_N | LINK_S, LINK_E | LINK_W, LINK_N | LINK_E, LINK_E | LINK_S, LINK_S | LINK_W, LINK_N | LINK_W, LINK_S, LINK_W
];

/**
 * D_0747, the mask that drops the side a chain is followed from (by
 * direction, north to west), and D_074E, the piece that joins two sides (by
 * their links >> 4), which lies after it: C_1184_0CBE reads D_0747 past its
 * seven bytes for a tail it does not find, as the two run on here.
 */
const D_0747_074E: readonly number[] = [
  ~LINK_N & 0xff, 0, ~LINK_E & 0xff, 0, ~LINK_S & 0xff, 0, ~LINK_W & 0xff,
  0x00, 0x07, 0x05, 0x0c, 0x03, 0x09, 0x0b, 0x00, 0x01, 0x0d, 0x08, 0x00, 0x0a, 0x00, 0x00, 0x00
];
const JOINING_PIECE = (links: number) => D_0747_074E[7 + ((links >> 4) & 0xf)];

/** D_28A9, D_28AD, D_28B1 and D_28B5: the coil EGG_generate lays, its curves and tails, and their cells from the head. */
const COIL_CURVES = [0x0d, 0x0a, 0x0b, 0x0c];
const COIL_TAILS = [0x01, 0x03, 0x05, 0x07];
const COIL_DX = [0, -1, -1, 0];
const COIL_DY = [1, 1, 0, 0];

/**
 * EGG_generate's body for a serpent hatched with its head (frame 0, facing
 * north) at (x, y): the embryo's quantity and one more pieces, coiled on the
 * head's cell and the three south and west of it, the last a tail.
 * AddMapObj places each wherever it is.
 */
export function u6SerpentBodyRuntime(x: number, y: number, quan: number): U6SerpentSegmentRuntime[] {
  const body: U6SerpentSegmentRuntime[] = [];
  for (let i = 0; i <= quan; i += 1) {
    body.push({ x: COIL_DX[i & 3] + x, y: COIL_DY[i & 3] + y, frame: i === quan ? COIL_TAILS[i & 3] : COIL_CURVES[i & 3] });
  }
  return body;
}

/** The way a link points, as C_1184_0CBE reads it (the first of north, east, south, west), reversed; null for none. */
function chainWay(links: number): number | null {
  if (links & LINK_N) return 4;
  if (links & LINK_E) return 6;
  if (links & LINK_S) return 0;
  if (links & LINK_W) return 2;
  return null;
}

/** The tail that joins the first of the sides north, east, south, west a link names: frame 1, 3, 5 or 7. */
function tailFrame(links: number): number | null {
  if (links & LINK_N) return 1;
  if (links & LINK_E) return 3;
  if (links & LINK_S) return 5;
  if (links & LINK_W) return 7;
  return null;
}

/**
 * MoveObj's refusal for a serpent's head (C_1184_1DAF): it goes only one
 * cell, north, east, south or west, and not back the way it faces.
 */
export function u6SerpentMayMoveRuntime(frame: number, dx: number, dy: number): boolean {
  if ((dx && dy) || (!dx && !dy) || Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
  return !(U6_DIR_INCR_X[frame & 7] === -dx && U6_DIR_INCR_Y[frame & 7] === -dy);
}

/**
 * C_1184_0CBE, as a serpent's head has moved from (fromX, fromY): the head
 * faces the way it went; the chain is followed from the neck by each
 * piece's links to the tail, every piece one further from the head, and the
 * tail is moved to where the head was, as the piece that joins the old neck
 * to the head (or, next to the head, a tail facing it); the piece before it
 * becomes the tail. A chain broken short ends where it breaks.
 */
export function u6SerpentMoveRuntime(head: { x: number; y: number; frame: number; body?: U6SerpentSegmentRuntime[] }, fromX: number, fromY: number): void {
  const body = head.body ?? [];
  let links = SERPENT_LINKS[head.frame & 0xf];
  let way = chainWay(links) ?? 0;
  let facing = way;
  // The old head's cell joins its neck and the way the head went.
  if (head.x > fromX) { facing = 2; links |= LINK_E; }
  else if (head.x < fromX) { facing = 6; links |= LINK_W; }
  else if (head.y > fromY) { facing = 4; links |= LINK_S; }
  else if (head.y < fromY) { facing = 0; links |= LINK_N; }
  head.frame = facing;
  // Indexes into the body; -1 is the head.
  let before = -1;
  let last = -1;
  let cx = fromX;
  let cy = fromY;
  for (;;) {
    const next = body[last + 1];
    if (!next || next.x !== cx - U6_DIR_INCR_X[way] || next.y !== cy - U6_DIR_INCR_Y[way]) break;
    before = last;
    last += 1;
    cx = next.x;
    cy = next.y;
    way = chainWay(SERPENT_LINKS[next.frame & 0xf] & D_0747_074E[way]) ?? way;
    if ((next.frame & 0xf) < 8) break;
  }
  if (before >= 0) {
    const tail = tailFrame(SERPENT_LINKS[body[before].frame & 0xf] & D_0747_074E[(body[last].frame & 0xf) ^ 5]);
    if (tail !== null) body[before].frame = tail;
  }
  if (last < 0) return;
  const moved = body.splice(last, 1)[0];
  moved.frame = before >= 0 ? JOINING_PIECE(links) : head.frame + 1;
  moved.x = fromX;
  moved.y = fromY;
  body.unshift(moved);
}

/**
 * C_1E0F_0664 for a two-part animal that has stepped `dir` to (x, y): a
 * diagonal step past an obstacle at its side (C_1E0F_05D8) faces along the
 * way it could go, the facing turns (MACRO_A), and the legs move. The rear
 * keeps its kind of frame: one with bit 8 follows the head's, + 8.
 */
export function u6TwoPartStepRuntime(args: {
  frame: number; rearFrame: number; x: number; y: number; dir: number;
  sideBlocked: (x: number, y: number) => boolean;
}): { frame: number; rear: { frame: number; x: number; y: number } } {
  let dir = args.dir & 7;
  if (dir & 1) {
    if (args.sideBlocked(args.x, args.y - U6_DIR_INCR_Y[dir])) dir = (dir & 4) + 2;
    else if (args.sideBlocked(args.x - U6_DIR_INCR_X[dir], args.y)) dir = (dir + 1) & 4;
  }
  const facing = u6TurnFacingRuntime(dir, (args.frame >> 1) & 3);
  const frame = (args.frame & 1 ? 0 : 1) + (facing << 1);
  const rearFrame = args.rearFrame & 8 ? (frame & 7) + 8 : (frame & 7) ^ 4;
  return { frame, rear: { frame: rearFrame, x: args.x - U6_DIR_INCR_X[facing << 1], y: args.y - U6_DIR_INCR_Y[facing << 1] } };
}

// ---------------------------------------------------------------- eggs

/** An egg's quality and quantity (its amount's high and low bytes). */
export type U6EggRuntime = { qual: number; quan: number };
/** An embryo: its type, how many (quan), the AI mode they take (qual), and whether it is two-headed (MUTANT). */
export type U6EmbryoRuntime = { type: number; qual: number; quan: number; mutant?: boolean };

/** EGG_hatches: an embryo below the monsters (OBJ_156), but for OBJ_062, is an object put on the map (AddMapObj), not a creature. */
export function u6EmbryoIsObjectRuntime(type: number): boolean {
  return type < 0x156 && type !== 0x062;
}

/** EGG_hatches' time check: a day egg (qual / 10 = 1) hatches from 6 to 18 o'clock, a night egg (2) from 19 to 5. */
export function u6EggHatchesAtHourRuntime(qual: number, hour: number): boolean {
  const when = Math.trunc(qual / 10);
  if (when === 1 && !(hour >= 6 && hour <= 18)) return false;
  if (when === 2 && hour > 5 && hour < 19) return false;
  return true;
}

/** COMBAT_TryTeleport: eight tries at a cell near `at`, none within five of the player when `onScreenNotOk`. */
export function u6TryTeleportRuntime(args: {
  at: { x: number; y: number }; onScreenNotOk: boolean; rand: U6RandRuntime;
  nearPlayer: (x: number, y: number) => boolean;
  canStand: (x: number, y: number) => boolean;
}): { x: number; y: number } | null {
  for (let i = 0; i < 8; i += 1) {
    const x = args.rand(1, 4) + args.rand(1, 4) + args.at.x - 5;
    const y = args.rand(1, 4) + args.rand(1, 4) + args.at.y - 5;
    if (args.onScreenNotOk && args.nearPlayer(x, y)) continue;
    if (args.canStand(x, y)) return { x, y };
  }
  return null;
}

/** OBJ_16A and OBJ_16B, the winged gargoyle and the gargoyle. */
export const U6_GARGOYLES: ReadonlySet<number> = new Set([0x16a, 0x16b]);

/**
 * EGG_hatches for an egg not hatched yet whose hour has come: the egg's
 * quantity is the percent chance it hatches; each embryo gives 1 to its
 * quantity of creatures (exactly that many when the egg is sure, 100). The
 * first is born on the egg, the rest are teleported near it or lost. All
 * take the first embryo's quality as their mode, and the egg's alignment
 * when its quality gives one; but once a gargoyle embryo (OBJ_16A, OBJ_16B)
 * comes while the party is `submissive` (a gargoyle among it, or the
 * Avatar holding the amulet of submission), the mode is AI_GRAZE. `born` makes a creature (EGG_generate, which
 * rolls its stats) on the egg, or for an object embryo the object
 * (AddMapObj), which takes no mode and is not settled; `teleport` moves it,
 * false when it is lost; `grow` lays what comes with it. A silver serpent
 * embryo gives one serpent, its quantity the pieces of its body.
 * Returns whether the hatch roll succeeded. The caller marks the egg hatched
 * either way.
 */
export function u6EggHatchRuntime<C>(args: {
  egg: U6EggRuntime;
  embryos: readonly U6EmbryoRuntime[];
  rand: U6RandRuntime;
  /** forceGarglGraze. */
  submissive?: boolean;
  /** EGG_generate, told whether the embryo is two-headed (MUTANT). */
  born: (type: number, mutant: boolean) => C | null;
  teleport: (creature: C) => boolean;
  lost: (creature: C) => void;
  settle: (creature: C, mode: number, alignment: number | null) => void;
  /** What EGG_hatches lays about a creature it keeps: a silver serpent's body (`u6SerpentBodyRuntime`). */
  grow?: (creature: C, embryo: U6EmbryoRuntime) => void;
}): boolean {
  const { egg, rand } = args;
  if (rand(1, 100) > egg.quan) return false;
  const alignment = egg.qual % 10 ? ((egg.qual % 10) - 1) << 5 : null;
  let mode: number = U6_AI.MOTIONLESS;
  let firstBorn = true;
  for (const embryo of args.embryos) {
    let count = embryo.quan;
    if (egg.quan !== 100) count = rand(1, count);
    // One silver serpent, however many the embryo holds: they are its body.
    if (embryo.type === U6_OBJ_SILVER_SERPENT) count = 1;
    if (args.submissive && U6_GARGOYLES.has(embryo.type)) mode = U6_AI.GRAZE;
    for (let i = 0; i < count; i += 1) {
      const creature = args.born(embryo.type, !!embryo.mutant);
      if (creature === null) continue;
      let kept = true;
      if (!firstBorn) {
        if (!args.teleport(creature)) { args.lost(creature); kept = false; }
      } else {
        firstBorn = false;
      }
      // An object is no actor (si >= 0x100).
      if (u6EmbryoIsObjectRuntime(embryo.type)) continue;
      // The mode is taken from the embryo even when the creature was lost.
      if (mode === U6_AI.MOTIONLESS) mode = embryo.qual;
      if (kept) {
        args.settle(creature, mode, alignment);
        args.grow?.(creature, embryo);
      }
    }
  }
  return true;
}

// ---------------------------------------------------------------- turns

/**
 * A creature as its turn sees it. A two-part animal's rear is not kept: it
 * is always one step behind the head (`u6TwoPartRearRuntime`).
 */
export type U6CreatureActorRuntime = {
  type: number;
  frame: number;
  x: number;
  y: number;
  z: number;
  mode: number;
  /** NPCComMode: the mode it was born to (EGG_generate), which a retreat returns to. */
  comMode: number;
  points: number;
  dex: number;
  hp: number;
  level: number;
  alignment: number;
  /** GetDirection (NPCFlag & 7): the way it last stepped. */
  direction: number;
  /** IsWalking: which leg a walker's next step swings. */
  walking: boolean;
  /**
   * Leader: in a combat mode, the key of the one who struck it from close by
   * (__DoHit) since its last action; it is itself again after each action.
   */
  leader?: string | null;
  /** NPCStatus's ailment bits (U6_NPC_STATUS): PROTECTED, PARALYZED, ASLEEP, POISONED. */
  status?: number;
  /** IsDraggedUnder: dragged under by a corpser; its turns go to C_1E0F_0FA9 until it is regurgitated. */
  draggedUnder?: true;
  /** A silver serpent's body, from the neck (`u6SerpentMoveRuntime`). */
  body?: U6SerpentSegmentRuntime[];
};

/** An actor a creature sees, as COMBAT_pickOpponent weighs it. */
export type U6SeenActorRuntime = {
  key: string;
  x: number;
  y: number;
  mode: number;
  /** GetAlignment. */
  alignment: number;
  /**
   * Whether this port lets a creature fight it. One that is not still counts
   * for the modes that only flee.
   */
  fightable: boolean;
  /** STREN + DEXTE + INTEL, as COMBAT_AI_Bersek weighs it. */
  might: number;
};

/**
 * What __PickWeapon chose: the item's index in what the creature carries, or
 * -1 for itself; its type, its __GetWeaponRange, and whether its arrows or
 * bolts are carried (__TryHit's FindInvType).
 */
export type U6CreatureWeaponRuntime = { index: number; type: number; range: number; loaded: boolean };

/** The world a creature acts in. */
export type U6CreatureWorldRuntime = {
  rand: U6RandRuntime;
  /** C_1E0F_000F: whether the creature may step onto the cell. */
  canStep: (actor: U6CreatureActorRuntime, x: number, y: number) => boolean;
  /** SubTerrainMov's points for the creature's cell, before SubMov. */
  terrainPoints: (actor: U6CreatureActorRuntime) => number;
  /** C_1E0F_05D8: whether the cell is impassable, by its tile or an object on it. */
  sideBlocked: (x: number, y: number, z: number) => boolean;
  /** MapX, MapY: the player the creature acts towards (the nearest one). */
  player: (actor: U6CreatureActorRuntime) => { x: number; y: number };
  /** Party: the player characters on the creature's level, for COMBAT_AI_Like and COMBAT_AI_Unfriendly. */
  party: (actor: U6CreatureActorRuntime) => readonly { x: number; y: number }[];
  /**
   * The other actors the creature can see (COMBAT_canSee), alive, in the
   * order COMBAT_pickOpponent goes through them.
   */
  seen: (actor: U6CreatureActorRuntime) => readonly U6SeenActorRuntime[];
  /** __PickWeapon: its rolls, and the weapon chosen against the opponent (null when there is none). */
  pickWeapon: (actor: U6CreatureActorRuntime, opponent: U6SeenActorRuntime | null) => U6CreatureWeaponRuntime;
  /** COMBAT_Missile with no tile: whether a missile from the creature would reach (x, y) within `range`. */
  missileReaches: (actor: U6CreatureActorRuntime, x: number, y: number, range: number) => boolean;
  /**
   * The rest of __TryHit, once the creature has turned to face the opponent:
   * the blow, its missile and what it does to whoever it strikes.
   */
  strike: (actor: U6CreatureActorRuntime, opponent: U6SeenActorRuntime, weapon: U6CreatureWeaponRuntime) => void;
  /**
   * C_1E0F_0FA9 on a creature dragged under, as its turn comes: whether it
   * stays under (its turn lost) or is regurgitated (and takes its turn).
   */
  underground: (actor: U6CreatureActorRuntime) => boolean;
  /**
   * C_1E0F_2001 as a creature steps: a person (MONSTER_4000) closes the door
   * on the cell it leaves (`closing`) and opens the one on the cell it enters.
   */
  doorway: (actor: U6CreatureActorRuntime, x: number, y: number, closing: boolean) => void;
  /**
   * C_1E0F_0664's chair test for a cell: the frame of a chair (OBJ_0FC) on
   * it, 2 for OBJ_147 frame 2, or null when there is no seat.
   */
  seatFacing: (x: number, y: number, z: number) => number | null;
  /** CyclopsFlag: a cyclops stepped, and the ground shakes for `duration` (ShakeScreen as the turn's animations end). */
  quake: (actor: U6CreatureActorRuntime, duration: number) => void;
  /**
   * C_1E0F_39B3 for a guard arresting: the one it is after, and whether it
   * sees them (COMBAT_canSee); null when there is no one to go after.
   */
  arrestee: (actor: U6CreatureActorRuntime) => { x: number; y: number; seen: boolean } | null;
  /** C_1E0F_3B60: the guard has caught the one it is after, and stands beside them. */
  caught: (actor: U6CreatureActorRuntime) => void;
  /** C_1E0F_4746's battle lines about the player the creature acts towards (`u6_creature_formation.ts`). */
  formation: (actor: U6CreatureActorRuntime) => U6FormationRuntime<U6CreatureActorRuntime>;
  /** C_1184_0B3D: whether a living actor stands on the cell. */
  actorAt: (x: number, y: number, z: number) => boolean;
  /**
   * AddMapObj(OBJ_16E, LOCAL, QualQuan(vine, 0), ...): a piece of the vine
   * left on the cell it grew from, in the frame given. False when it could
   * not be laid.
   */
  vine: (actor: U6CreatureActorRuntime, x: number, y: number, frame: number) => boolean;
};

/** COMBAT_getCathesus: the larger of the distances across and down. */
export function u6CathesusRuntime(a: { x: number; y: number }, x: number, y: number): number {
  return Math.max(Math.abs(a.x - x), Math.abs(a.y - y));
}

/** SubMov: a rider's cost is halved, and at least one point is spent. */
function subMov(actor: U6CreatureActorRuntime, points: number): void {
  const charged = actor.type === U6_OBJ_HORSE_WITH_RIDER ? points >> 1 : points;
  actor.points -= charged < 1 ? 1 : charged;
}

function subTerrainMov(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  subMov(actor, world.terrainPoints(actor));
}

/** Whether C_1E0F_0664 moves the type as a walker of four frames a facing (OBJ_178..OBJ_183, OBJ_199, OBJ_19A). */
export function u6IsFourFrameWalkerRuntime(type: number): boolean {
  const t = type & 0x3ff;
  return (t >= 0x178 && t <= 0x183) || t === 0x199 || t === 0x19a;
}

/**
 * C_1E0F_0664 for a walker of four frames a facing (frame = facing × 4 +
 * pose): on a seat it sits (pose 3) facing the seat's way; otherwise it
 * turns (MACRO_A) and its legs go 1, 0 or 2, 1, as IsWalking alternates.
 */
export function u6WalkerStepFrameRuntime(args: { frame: number; walking: boolean; dir: number; seat: number | null }): { frame: number; walking: boolean } {
  if (args.seat !== null) return { frame: 3 + (args.seat << 2), walking: args.walking };
  const facing = u6TurnFacingRuntime(args.dir & 7, args.frame >> 2);
  let pose: number;
  let walking = args.walking;
  switch (args.frame & 3) {
    case 0: walking = false; pose = 1; break;
    case 1: pose = walking ? 0 : 2; break;
    case 2: walking = true; pose = 1; break;
    default: pose = 1;
  }
  return { frame: pose + (facing << 2), walking };
}

/** C_1E0F_0664's two-frames-a-facing types below the two-part animals (frame = facing × 2 + pose). */
export function u6IsTwoFrameFacerRuntime(type: number): boolean {
  const t = type & 0x3ff;
  return t === 0x15c || t === 0x15d || t === 0x15e || t === 0x156 || t === 0x166 || t === 0x169 ||
    t === 0x15f || t === 0x15a || (t >= 0x16f && t <= 0x174) || t === 0x188;
}

/** The facing-per-frame types whose frame is their facing (OBJ_162, OBJ_167, OBJ_19E, OBJ_184). */
const FACING_FRAME_TYPES: ReadonlySet<number> = new Set([0x162, 0x167, 0x19e, 0x184]);

/**
 * C_1E0F_0664 for the creatures that are neither four-frame walkers nor
 * two-part animals; null for a type it leaves alone. The facing turns by
 * MACRO_A, then:
 * - OBJ_16A: twelve frames a facing, its pose going 7, 3 or 11, 7 as IsWalking alternates;
 * - OBJ_164 (a bird): a random frame, 0 to 2, whichever way it goes;
 * - OBJ_16B: three frames a facing, its pose going 1, 0 or 2, 1;
 * - a two-frame facer: a diagonal step past an obstacle at its side
 *   (C_1E0F_05D8) faces along the way it could go, and the pose flips;
 * - OBJ_162, OBJ_167, OBJ_19E, OBJ_184: the frame is the facing;
 * - OBJ_1A8 (a cyclops): eight frames a facing, its pose flipping between
 *   3 and 7; inside the area (as every creature this port keeps is), the
 *   ground shakes for OSI_rand(2, 4) (CyclopsFlag, which OtherAnimations
 *   hands to ShakeScreen);
 * - OBJ_19B (a dragon): a body (frame below 8) takes frame dir & 6, without
 *   MACRO_A, and its parts are framed anew for it.
 */
export function u6CreatureTurnFrameRuntime(args: {
  type: number; frame: number; walking: boolean; dir: number; x: number; y: number;
  rand: U6RandRuntime; sideBlocked: (x: number, y: number) => boolean;
}): { frame: number; walking: boolean; quake?: number } | null {
  const t = args.type & 0x3ff;
  const frame = args.frame;
  let dir = args.dir & 7;
  let walking = args.walking;
  if (t === 0x16a) {
    const facing = u6TurnFacingRuntime(dir, Math.trunc(frame / 12));
    let pose: number;
    switch (frame % 12) {
      case 3: walking = false; pose = 7; break;
      case 7: pose = walking ? 3 : 11; break;
      case 11: walking = true; pose = 7; break;
      default: pose = 7;
    }
    return { frame: pose + facing * 12, walking };
  }
  if (t === 0x164) return { frame: args.rand(0, 2), walking };
  if (t === 0x16b) {
    const facing = u6TurnFacingRuntime(dir, Math.trunc(frame / 3));
    let pose: number;
    switch (frame % 3) {
      case 0: walking = false; pose = 1; break;
      case 1: pose = walking ? 0 : 2; break;
      case 2: walking = true; pose = 1; break;
      default: pose = 1;
    }
    return { frame: pose + facing * 3, walking };
  }
  if (u6IsTwoFrameFacerRuntime(t)) {
    if (dir & 1) {
      if (args.sideBlocked(args.x, args.y - U6_DIR_INCR_Y[dir])) dir = (dir & 4) + 2;
      else if (args.sideBlocked(args.x - U6_DIR_INCR_X[dir], args.y)) dir = (dir + 1) & 4;
    }
    const facing = u6TurnFacingRuntime(dir, frame >> 1);
    return { frame: (frame & 1 ? 0 : 1) + (facing << 1), walking };
  }
  if (FACING_FRAME_TYPES.has(t)) return { frame: u6TurnFacingRuntime(dir, frame), walking };
  if (t === 0x1a8) {
    const facing = u6TurnFacingRuntime(dir, frame >> 3);
    return { frame: (frame & 4 ? 3 : 7) + (facing << 3), walking, quake: args.rand(2, 4) };
  }
  // A dragon's body faces the way it goes, a diagonal taken as the way before it; its parts follow (`u6DragonPartsRuntime`).
  if (t === U6_OBJ_DRAGON) return frame < 8 ? { frame: dir & 6, walking } : null;
  return null;
}

/** MoveObj (which closes a corpser, OBJ_165, to frame 0, and draws a serpent's body after its head, refusing it a step back) and SetDirection, then C_1E0F_0664: a walker or a two-part animal turns and moves its legs. */
function moveCreature(actor: U6CreatureActorRuntime, x: number, y: number, dir: number, world: U6CreatureWorldRuntime): void {
  const type = actor.type & 0x3ff;
  const from = { x: actor.x, y: actor.y };
  if (type === U6_OBJ_SILVER_SERPENT && !u6SerpentMayMoveRuntime(actor.frame, x - from.x, y - from.y)) {
    actor.direction = dir & 7;
    return;
  }
  world.doorway(actor, actor.x, actor.y, true);
  actor.x = x;
  actor.y = y;
  if (type === U6_OBJ_CORPSER) actor.frame = 0;
  if (type === U6_OBJ_SILVER_SERPENT) u6SerpentMoveRuntime(actor, from.x, from.y);
  turnCreature(actor, dir, world);
  world.doorway(actor, x, y, false);
}

/** SetDirection, then C_1E0F_0664 where the creature stands. */
function turnCreature(actor: U6CreatureActorRuntime, dir: number, world: U6CreatureWorldRuntime): void {
  const { x, y } = actor;
  actor.direction = dir & 7;
  if (u6IsFourFrameWalkerRuntime(actor.type)) {
    const step = u6WalkerStepFrameRuntime({ frame: actor.frame, walking: actor.walking, dir, seat: world.seatFacing(x, y, actor.z) });
    actor.frame = step.frame;
    actor.walking = step.walking;
    return;
  }
  if (!u6IsTwoPartAnimalRuntime(actor.type)) {
    const turned = u6CreatureTurnFrameRuntime({
      type: actor.type, frame: actor.frame, walking: actor.walking, dir, x, y,
      rand: world.rand, sideBlocked: (sx, sy) => world.sideBlocked(sx, sy, actor.z)
    });
    if (turned) {
      actor.frame = turned.frame;
      actor.walking = turned.walking;
      if (turned.quake) world.quake(actor, turned.quake);
    }
    return;
  }
  actor.frame = u6TwoPartStepRuntime({
    frame: actor.frame, rearFrame: U6_TWO_PART_BORN_REAR.frame, x, y, dir,
    sideBlocked: (sx, sy) => world.sideBlocked(sx, sy, actor.z)
  }).frame;
}

/** TryStraightMove (C_1E0F_32D6): pays for the cell left, then steps if it may. */
export function u6TryStraightMoveRuntime(actor: U6CreatureActorRuntime, dir: number, world: U6CreatureWorldRuntime): boolean {
  const d = dir & 7;
  subTerrainMov(actor, world);
  const x = actor.x + U6_DIR_INCR_X[d];
  const y = actor.y + U6_DIR_INCR_Y[d];
  if (!world.canStep(actor, x, y)) return false;
  moveCreature(actor, x, y, d, world);
  return true;
}

/** __TryDiagMove (C_1E0F_3470): a diagonal, when one of its sides is open too. */
function tryDiagMove(actor: U6CreatureActorRuntime, hDir: number, vDir: number, world: U6CreatureWorldRuntime): boolean {
  if (actor.type === 0x19d) return false;
  const dir = vDir === 0 && hDir === 6 ? 7 : (vDir + hDir) >> 1;
  subTerrainMov(actor, world);
  const x = actor.x + U6_DIR_INCR_X[dir];
  const y = actor.y + U6_DIR_INCR_Y[dir];
  const side = world.canStep(actor, x, actor.y) || world.canStep(actor, actor.x, y);
  if (!side || !world.canStep(actor, x, y)) return false;
  moveCreature(actor, x, y, dir, world);
  return true;
}

/**
 * TryMoveTo (C_1E0F_35A7): a step towards (x, y), straight along the longer
 * way first (by chance when far), then the diagonal, then the other way,
 * then perhaps back along the other. False when no step was taken.
 */
export function u6TryMoveToRuntime(actor: U6CreatureActorRuntime, x: number, y: number, world: U6CreatureWorldRuntime): boolean {
  const { rand } = world;
  const dx = x - actor.x;
  const dy = y - actor.y;
  if ((dx === 0 && dy === 0) || actor.mode === U6_AI.IMMOBILE) {
    subMov(actor, 5);
    return false;
  }
  const hDir = dx === 0 ? (rand(0, 1) ? 2 : 6) : dx < 0 ? 6 : 2;
  const vDir = dy === 0 ? (rand(0, 1) ? 0 : 4) : dy < 0 ? 0 : 4;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const vertical = ax < 4 && ay < 4
    ? ax < ay || (ax === ay && rand(0, 1) !== 0)
    : rand(1, ax + ay) > ax;
  const [first, second] = vertical ? [vDir, hDir] : [hDir, vDir];
  const moved = u6TryStraightMoveRuntime(actor, first, world)
    || tryDiagMove(actor, hDir, vDir, world)
    || u6TryStraightMoveRuntime(actor, second, world)
    || (rand(0, 1) === 0 && u6TryStraightMoveRuntime(actor, second ^ 4, world));
  if (moved) return true;
  subTerrainMov(actor, world);
  return false;
}

/** C_1E0F_37DB: grazing and wandering, a step one time in eight, else a rest. */
export function u6WanderRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  if (actor.mode !== U6_AI.IMMOBILE && world.rand(0, 7) === 0) {
    u6TryStraightMoveRuntime(actor, world.rand(0, 3) << 1, world);
    return;
  }
  subMov(actor, 5);
}

/** The modes in which COMBAT_pickOpponent takes anyone, whatever their alignment. */
const ANY_OPPONENT_MODES: ReadonlySet<number> = new Set([U6_AI.SHY, U6_AI.AI_9A, U6_AI.FEAR, U6_AI.RETREAT, U6_AI.BRAWL]);

/**
 * COMBAT_pickOpponent (C_2337_2D6E): the nearest actor seen within eight, by
 * straight distance, ties broken by chance; one that is retreating counts only
 * within five of the player. In a mode that does not flee, alignment decides
 * who counts: a NEUTRAL creature fights no one (a vigilante fights the GOOD),
 * no one fights the NEUTRAL, CHAOTIC spares CHAOTIC, GOOD fights those who
 * attack players (EVIL, CHAOTIC) and EVIL those who attack monsters (GOOD,
 * CHAOTIC).
 */
export function u6PickOpponentRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): U6SeenActorRuntime | null {
  const player = world.player(actor);
  const anyone = ANY_OPPONENT_MODES.has(actor.mode);
  const own = actor.alignment;
  let best: U6SeenActorRuntime | null = null;
  let bestDist2 = 0x7fff;
  for (const other of world.seen(actor)) {
    if (!anyone) {
      if (!other.fightable) continue;
      if (own === U6_ALIGNMENT.NEUTRAL && (actor.mode !== U6_AI.VIGILANTE || other.alignment !== U6_ALIGNMENT.GOOD)) continue;
      if (own === U6_ALIGNMENT.CHAOTIC && other.alignment === U6_ALIGNMENT.CHAOTIC) continue;
      if (other.alignment === U6_ALIGNMENT.NEUTRAL) continue;
      if (own === U6_ALIGNMENT.GOOD && !(other.alignment & 0x20)) continue;
      if (own === U6_ALIGNMENT.EVIL && !(other.alignment & 0x40)) continue;
    }
    if (u6CathesusRuntime(actor, other.x, other.y) > 8) continue;
    if (other.mode === U6_AI.RETREAT && u6CathesusRuntime(player, other.x, other.y) > 5) continue;
    const dist2 = (other.x - actor.x) ** 2 + (other.y - actor.y) ** 2;
    if (dist2 < bestDist2 || (dist2 === bestDist2 && world.rand(0, 1) !== 0)) {
      bestDist2 = dist2;
      best = other;
    }
  }
  return best;
}

/**
 * The first part of __TryHit (C_2337_214D) for a creature: with no arrows or
 * bolts for its bow or crossbow it does nothing; otherwise it turns to face
 * the target, the longer way (a centaur, OBJ_170..OBJ_174, raises its arms),
 * and strikes (`world.strike`). The range is already known to be enough.
 */
export function u6CreatureTryHitRuntime(actor: U6CreatureActorRuntime, opponent: U6SeenActorRuntime, weapon: U6CreatureWeaponRuntime, world: U6CreatureWorldRuntime): void {
  if (!weapon.loaded) return;
  const dx = opponent.x - actor.x;
  const dy = opponent.y - actor.y;
  let dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 6 : 2) : (dy < 0 ? 0 : 4);
  const type = actor.type & 0x3ff;
  if (type === 0x19c) dir = ((actor.direction & 6) ^ dir) & 2 ? actor.direction : dir ^ 2;
  turnCreature(actor, dir, world);
  if (type >= 0x170 && type <= 0x174) actor.frame = (actor.frame & 0xc) + 2;
  world.strike(actor, opponent, weapon);
}

/**
 * COMBAT_AI_Assault (C_2337_2F3E): the creature picks its opponent and its
 * weapon. With the opponent in the weapon's reach and a missile's way clear
 * it strikes, for ten; in reach but with no way clear, it steps aside, to a
 * side of the line between them chosen by chance; out of reach it goes after
 * them (one in AI_FRONT stands). With no opponent it wanders (or stands).
 */
export function u6AssaultRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  const opponent = u6PickOpponentRuntime(actor, world);
  const weapon = world.pickWeapon(actor, opponent);
  if (!opponent) {
    if (actor.mode === U6_AI.FRONT) subMov(actor, 5);
    else u6WanderRuntime(actor, world);
    return;
  }
  const dx = opponent.x - actor.x;
  const dy = opponent.y - actor.y;
  if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && u6MissileRangeRuntime(dx, dy) <= weapon.range) {
    if (world.missileReaches(actor, opponent.x, opponent.y, weapon.range)) {
      u6CreatureTryHitRuntime(actor, opponent, weapon, world);
      subMov(actor, 10);
      return;
    }
    if (world.rand(0, 1)) u6TryMoveToRuntime(actor, actor.x - dy, dx + actor.y, world);
    else u6TryMoveToRuntime(actor, dy + actor.x, actor.y - dx, world);
    return;
  }
  if (actor.mode === U6_AI.FRONT) subMov(actor, 5);
  else u6TryMoveToRuntime(actor, opponent.x, opponent.y, world);
}

/**
 * COMBAT_AI_Retreat for a retreating, shy or frightened creature: it does
 * nothing far from the player; it steps away from anyone within three
 * (eight when retreating); a good one that is not shy goes to the player;
 * otherwise it wanders. A frightened or retreating one that cannot get away
 * turns on its foe (COMBAT_AI_Assault). One retreating that had someone to
 * flee then heals a point one turn in four, and goes back to its own mode
 * (NPCComMode) once it is out of the critical quarter.
 */
export function u6RetreatRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  const player = world.player(actor);
  if (u6CathesusRuntime(actor, player.x, player.y) > 7) {
    actor.points = 0;
    return;
  }
  const opponent = u6PickOpponentRuntime(actor, world);
  if (!opponent) {
    u6WanderRuntime(actor, world);
    return;
  }
  const dx = opponent.x - actor.x;
  const dy = opponent.y - actor.y;
  const reach = actor.mode === U6_AI.RETREAT ? 8 : 3;
  const shy = actor.mode === U6_AI.SHY || actor.mode === U6_AI.AI_9A;
  if (Math.abs(dx) < reach && Math.abs(dy) < reach) {
    const before = actor.points;
    if (!u6TryMoveToRuntime(actor, actor.x - dx, actor.y - dy, world)) {
      actor.points = before;
      if (!shy) u6AssaultRuntime(actor, world);
    }
  } else if (actor.alignment === U6_ALIGNMENT.GOOD && !shy) {
    u6TryMoveToRuntime(actor, player.x, player.y, world);
  } else {
    u6WanderRuntime(actor, world);
  }
  if (actor.mode === U6_AI.RETREAT && world.rand(0, 3) === 0) {
    const maxHp = u6MaxHpRuntime(actor.level);
    if (maxHp > actor.hp) actor.hp += 1;
    if (Math.trunc(actor.hp * 4 / maxHp) > 0) actor.mode = actor.comMode;
  }
}

/** Whether any of the party is within three of the creature each way (CLOSE_ENOUGH_S). */
function partyClose(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): boolean {
  return world.party(actor).some((p) => Math.abs(p.x - actor.x) < 3 && Math.abs(p.y - actor.y) < 3);
}

/**
 * The idle half of COMBAT_AI_Like and COMBAT_AI_Unfriendly: half the time
 * it heads ten away along a way rolled for, otherwise it rests.
 */
function roam(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  const { rand } = world;
  if (rand(0, 1)) {
    let { x, y } = actor;
    if (rand(0, 1)) x += rand(0, 1) ? 10 : -10;
    else y += rand(0, 1) ? 10 : -10;
    u6TryMoveToRuntime(actor, x, y, world);
    return;
  }
  subMov(actor, 5);
}

/** COMBAT_AI_Like (C_2337_407F): beside the party, half the time it goes to the player; otherwise it roams. */
export function u6LikeRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  if (partyClose(actor, world) && world.rand(0, 1) === 0) {
    const player = world.player(actor);
    u6TryMoveToRuntime(actor, player.x, player.y, world);
    return;
  }
  roam(actor, world);
}

/** COMBAT_AI_Unfriendly (C_2337_41B7): beside the party, one turn in eight it turns to AI_ASSAULT and assaults; otherwise it roams. */
export function u6UnfriendlyRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  if (partyClose(actor, world) && world.rand(0, 7) === 0) {
    actor.mode = U6_AI.ASSAULT;
    u6AssaultRuntime(actor, world);
    return;
  }
  roam(actor, world);
}

/**
 * A guard on watch (AI_0F, AI_10): half the time it stands; otherwise it
 * steps the way it last went, or back the other way when it cannot (giving
 * back what the failed step cost).
 */
export function u6PatrolRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  if (world.rand(0, 1) === 0) {
    subMov(actor, 5);
    return;
  }
  const dir = actor.direction;
  const before = actor.points;
  if (!u6TryStraightMoveRuntime(actor, dir, world)) {
    actor.points = before;
    u6TryStraightMoveRuntime(actor, dir ^ 4, world);
  }
}

/** EGG_generate's facing for a guard on watch: AI_0F faces east, AI_10 north; anything else keeps `direction`. */
export function u6BornDirectionRuntime(mode: number, direction: number): number {
  if (mode === U6_AI.AI_0F) return 2;
  if (mode === U6_AI.AI_10) return 0;
  return direction;
}

/**
 * C_1E0F_39B3: a guard making an arrest steps towards the one it is after.
 * One it sees counts while within a squared distance of 50 (at exactly 50
 * by a roll); one it does not, it goes towards all the same (PartyGravity).
 * Returns whether it has them: it sees them and stands beside them.
 */
export function u6ArrestStepRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): boolean {
  const target = world.arrestee(actor);
  if (!target) {
    subMov(actor, 5);
    return false;
  }
  let chosen = false;
  if (target.seen) {
    const dist = (target.x - actor.x) ** 2 + (target.y - actor.y) ** 2;
    chosen = dist < 50 || (dist === 50 && world.rand(0, 1) !== 0);
  }
  u6TryMoveToRuntime(actor, target.x, target.y, world);
  return chosen && Math.abs(target.x - actor.x) <= 1 && Math.abs(target.y - actor.y) <= 1;
}

/**
 * C_2337_310E for a creature in the front line: it takes its place in the
 * line beside the leader (D_EBF7), across the axis from the party to the
 * enemies: the leader's own cell, then, while an actor stands there, the
 * next cell along whichever of its two sideways steps (the side of the axis
 * it stands on) keeps nearer the leader's depth. When it has a place to go
 * to it goes, or, blocked, assaults (COMBAT_AI_Assault), and is done (false).
 * With no enemies, no leader, its place outside the area or its place
 * already reached, it is not done (true): with no enemies it has spent five.
 */
function takePlaceInLine(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): boolean {
  const f = world.formation(actor);
  const leader = f.leader;
  if (f.enemyCount === 0 || !leader) {
    subMov(actor, 5);
    return true;
  }
  const { x, y } = actor;
  const px = f.party.x;
  const py = f.party.y;
  const ax = i16(leader.x - px);
  const ay = i16(leader.y - py);
  const across = i16(i16((x - px) * ay) - i16((y - py) * ax));
  const side = across === 0 ? world.rand(0, 1) !== 0 : across > 0;
  let stepX = ay > 0 ? 1 : -1;
  let stepY = ax > 0 ? -1 : 1;
  if (!side) {
    stepX = -stepX;
    stepY = -stepY;
  }
  const depth = i16(i16((leader.x - px) * ax) + i16((leader.y - py) * ay));
  const length = i16(ax * ax + ay * ay) || 1;
  let tx = i16(Math.trunc(i16(depth * ax) / length) + px);
  let ty = i16(Math.trunc(i16(depth * ay) / length) + py);
  for (;;) {
    if (tx < f.area.x || f.area.x + 39 < tx || ty < f.area.y || f.area.y + 39 < ty || (x === tx && y === ty)) return true;
    if (!world.actorAt(tx, ty, actor.z)) break;
    const alongX = i16(i16((tx + stepX - px) * ax) + i16((ty - py) * ay));
    const alongY = i16(i16((tx - px) * ax) + i16((ty + stepY - py) * ay));
    if (Math.abs(alongX - depth) < Math.abs(alongY - depth)) tx += stepX;
    else ty += stepY;
  }
  const points = actor.points;
  if (!u6TryMoveToRuntime(actor, tx, ty, world)) {
    actor.points = points;
    u6AssaultRuntime(actor, world);
  }
  return false;
}

/**
 * COMBAT_AI_Front (C_2337_3464): a creature in the front line takes its
 * place in it (C_2337_310E). When it has none to go to: within eight of the
 * party's centre it assaults, the leader one time in eight going to the
 * centre instead; farther off it stands, for five.
 */
export function u6FrontRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  if (!takePlaceInLine(actor, world)) return;
  const f = world.formation(actor);
  if (u6CathesusRuntime(actor, f.party.x, f.party.y) < 8) {
    if (f.leader === actor && world.rand(0, 7) === 0) {
      u6TryMoveToRuntime(actor, f.party.x, f.party.y, world);
      return;
    }
  } else {
    subMov(actor, 5);
    return;
  }
  u6AssaultRuntime(actor, world);
}

/**
 * COMBAT_AI_Rear (C_2337_34C9): a creature in the rear keeps behind the
 * front line of its alignment: from the enemies' side, it steps back along
 * the axis while no nearer the party than the nearest of that line; behind
 * it, it steps in towards the line's middle past either end (D_EBF9 on the
 * one side, D_EBF1 on the other). Blocked, or with nowhere to go, it
 * assaults. With no enemies it stands, for five.
 */
export function u6RearRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  const f = world.formation(actor);
  if (f.enemyCount === 0) {
    subMov(actor, 5);
    return;
  }
  const one = f.right ?? actor;
  const other = f.left ?? actor;
  const bx = f.enemies.x;
  const by = f.enemies.y;
  const ax = f.party.x - bx;
  const ay = f.party.y - by;
  let nearest = 0x7fff;
  for (const a of f.actors) {
    if (a.hp <= 0 || a.mode !== U6_AI.FRONT || a.alignment !== actor.alignment) continue;
    const depth = i16(i16((a.x - bx) * ax) + i16((a.y - by) * ay));
    if (depth < nearest) nearest = depth;
  }
  const depth = i16(i16((actor.x - bx) * ax) + i16((actor.y - by) * ay));
  const points = actor.points;
  let stuck: boolean;
  if (depth >= nearest) {
    stuck = !u6TryMoveToRuntime(actor, actor.x - ax, actor.y - ay, world);
  } else {
    const across = (a: { x: number; y: number }) => i16(i16((a.x - bx) * ay) - i16((a.y - by) * ax));
    const own = across(actor);
    if (across(one) < own) stuck = !u6TryMoveToRuntime(actor, actor.x - ay, actor.y + ax, world);
    else if (across(other) > own) stuck = !u6TryMoveToRuntime(actor, actor.x + ay, actor.y - ax, world);
    else stuck = true;
  }
  if (stuck) {
    actor.points = points;
    u6AssaultRuntime(actor, world);
  }
}

/** The modes COMBAT_AI_Flank passes over a foe in, beyond five of the player. */
const FLEEING_MODES: ReadonlySet<number> = new Set([U6_AI.RETREAT, U6_AI.SHY, U6_AI.AI_9A]);

/**
 * COMBAT_AI_Flank (C_2337_37F2): a creature on the flank goes round the
 * side of the axis it stands on, for the foe it sees farthest out on that
 * side (within seven of the player or five of itself; one fleeing only
 * within five of the player). In its weapon's reach with a missile's way
 * clear it strikes, for ten; in reach with no way clear it steps aside; out
 * of reach it makes for the foe's outer side. Blocked, it assaults. With no
 * foe it wanders; with no enemies, or more than seven from the player, it
 * stands, for five.
 */
export function u6FlankRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  const f = world.formation(actor);
  const player = world.player(actor);
  if (f.enemyCount === 0 || u6CathesusRuntime(actor, player.x, player.y) > 7) {
    subMov(actor, 5);
    return;
  }
  const own = actor.alignment;
  const ex = f.enemies.x - f.party.x;
  const ey = f.enemies.y - f.party.y;
  const across = (x: number, y: number) => i16(i16((x - f.party.x) * ey) - i16((y - f.party.y) * ex));
  const mine = across(actor.x, actor.y);
  const side = mine === 0 ? world.rand(0, 1) !== 0 : mine > 0;
  const outX = side ? ey : -ey;
  const outY = side ? -ex : ex;
  let foe: U6SeenActorRuntime | null = null;
  let farthest = -0x8000;
  for (const other of world.seen(actor)) {
    if (!other.fightable || other.alignment === own) continue;
    if (own === U6_ALIGNMENT.GOOD && !(other.alignment & 0x20)) continue;
    if (own === U6_ALIGNMENT.EVIL && !(other.alignment & 0x40)) continue;
    if (FLEEING_MODES.has(other.mode) && u6CathesusRuntime(player, other.x, other.y) > 5) continue;
    if (u6CathesusRuntime(player, other.x, other.y) > 7 && u6CathesusRuntime(actor, other.x, other.y) > 5) continue;
    const out = side ? across(other.x, other.y) : i16(-across(other.x, other.y));
    if (out > farthest) {
      farthest = out;
      foe = other;
    }
  }
  if (!foe) {
    u6WanderRuntime(actor, world);
    return;
  }
  const weapon = world.pickWeapon(actor, foe);
  const dx = foe.x - actor.x;
  const dy = foe.y - actor.y;
  let to: { x: number; y: number };
  if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && u6MissileRangeRuntime(dx, dy) <= weapon.range) {
    if (world.missileReaches(actor, foe.x, foe.y, weapon.range)) {
      u6CreatureTryHitRuntime(actor, foe, weapon, world);
      subMov(actor, 10);
      return;
    }
    to = world.rand(0, 1) ? { x: actor.x - dy, y: actor.y + dx } : { x: actor.x + dy, y: actor.y - dx };
  } else {
    to = { x: foe.x + Math.sign(outX), y: foe.y + Math.sign(outY) };
  }
  const points = actor.points;
  if (!u6TryMoveToRuntime(actor, to.x, to.y, world)) {
    actor.points = points;
    u6AssaultRuntime(actor, world);
  }
}

/** COMBAT_AI_Bersek's alignment test: GOOD takes on EVIL, EVIL takes on GOOD, CHAOTIC spares CHAOTIC and NEUTRAL; NEUTRAL anyone. */
function bersekFoe(own: number, other: number): boolean {
  if (own === U6_ALIGNMENT.GOOD && other !== U6_ALIGNMENT.EVIL) return false;
  if (own === U6_ALIGNMENT.EVIL && other !== U6_ALIGNMENT.GOOD) return false;
  if (own === U6_ALIGNMENT.CHAOTIC && (other === U6_ALIGNMENT.CHAOTIC || other === U6_ALIGNMENT.NEUTRAL)) return false;
  return true;
}

/**
 * COMBAT_AI_Bersek (C_2337_3C3A): the creature goes for the mightiest
 * (STREN + DEXTE + INTEL, the first of equals) it sees within eight that its
 * alignment takes on. In its weapon's reach with a missile's way clear it
 * strikes, for ten; in reach with no way clear it steps aside; out of reach
 * it goes after them. When it cannot step, or sees no one, it assaults
 * (COMBAT_AI_Assault). Whatever it did, it spends five more.
 */
export function u6BersekRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  let foe: U6SeenActorRuntime | null = null;
  let most = 0;
  for (const other of world.seen(actor)) {
    if (!other.fightable || u6CathesusRuntime(actor, other.x, other.y) > 8 || !bersekFoe(actor.alignment, other.alignment)) continue;
    if (other.might > most) {
      most = other.might;
      foe = other;
    }
  }
  if (!foe) {
    u6AssaultRuntime(actor, world);
    subMov(actor, 5);
    return;
  }
  const weapon = world.pickWeapon(actor, foe);
  const dx = foe.x - actor.x;
  const dy = foe.y - actor.y;
  let to = { x: foe.x, y: foe.y };
  if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && u6MissileRangeRuntime(dx, dy) <= weapon.range) {
    if (world.missileReaches(actor, foe.x, foe.y, weapon.range)) {
      u6CreatureTryHitRuntime(actor, foe, weapon, world);
      subMov(actor, 10);
      subMov(actor, 5);
      return;
    }
    to = world.rand(0, 1) ? { x: actor.x - dy, y: actor.y + dx } : { x: actor.x + dy, y: actor.y - dx };
  }
  const points = actor.points;
  if (!u6TryMoveToRuntime(actor, to.x, to.y, world)) {
    actor.points = points;
    u6AssaultRuntime(actor, world);
  }
  subMov(actor, 5);
}

/**
 * COMBAT_AI_Immobile (C_2337_42EE): a creature rooted to the spot (a reaper)
 * tries sixteen cells within four at random for one it sees that is neither
 * of its alignment nor NEUTRAL, and strikes the first if its weapon reaches,
 * for ten; a NEUTRAL one never strikes. Otherwise it spends five.
 */
export function u6ImmobileRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  if (actor.alignment !== U6_ALIGNMENT.NEUTRAL) {
    for (let i = 0; i < 16; i += 1) {
      const x = actor.x + world.rand(0, 8) - 4;
      const y = actor.y + world.rand(0, 8) - 4;
      const at = world.seen(actor).find((other) => other.x === x && other.y === y);
      if (at && at.fightable && at.alignment !== actor.alignment && at.alignment !== U6_ALIGNMENT.NEUTRAL) {
        const weapon = world.pickWeapon(actor, at);
        // __TryHit's own range test: out of reach, the blow is not struck, but the turn is spent.
        if (u6MissileRangeRuntime(x - actor.x, y - actor.y) <= weapon.range) u6CreatureTryHitRuntime(actor, at, weapon, world);
        subMov(actor, 10);
        return;
      }
    }
  }
  subMov(actor, 5);
}

/** OBJ_16D: the pod a tangle vine grows from. */
export const U6_OBJ_TANGLE_VINE_POD = 0x16d;
/** OBJ_16E: a tangle vine's growing end, an actor, and the pieces it leaves, objects. */
export const U6_OBJ_TANGLE_VINE = 0x16e;

/**
 * D_1BB8, read as one row of sixteen frames (the original indexes past a
 * row's two): [facing × 2 + the way grown ÷ 2] is the piece left, joining
 * the two; [the way grown × 2 + 0 to 3] the growing end's.
 */
const VINE_FRAMES: readonly number[] = Object.freeze([1, 3, 1, 4, 5, 0, 4, 0, 1, 2, 1, 5, 2, 0, 3, 0]);

/**
 * EGG_generate's tangle vine: four growing ends about the pod, north, east,
 * south and west, facing out (frame 1 north and south, 0 east and west).
 */
export function u6TangleVineEndsRuntime(x: number, y: number): Array<{ x: number; y: number; direction: number; frame: number }> {
  return [0, 2, 4, 6].map((dir) => ({ x: x + U6_DIR_INCR_X[dir], y: y + U6_DIR_INCR_Y[dir], direction: dir, frame: dir & 2 ? 0 : 1 }));
}

/**
 * __TryGrowVine (C_2337_43D2): never back the way the end faces. The end
 * steps (TryStraightMove) and leaves a piece on the cell it left, joining its
 * old facing to the new, and takes a frame of the new at random; if the
 * piece cannot be laid it goes back as it was.
 */
function tryGrowVine(actor: U6CreatureActorRuntime, dir: number, world: U6CreatureWorldRuntime): boolean {
  const way = dir & 6;
  const { x, y } = actor;
  const facing = actor.direction;
  if ((way ^ facing) === 4) return false;
  if (!u6TryStraightMoveRuntime(actor, way, world)) return false;
  if (world.vine(actor, x, y, VINE_FRAMES[facing * 2 + (way >> 1)])) {
    actor.frame = VINE_FRAMES[way * 2 + world.rand(0, 3)];
    return true;
  }
  actor.x = x;
  actor.y = y;
  actor.direction = facing;
  return false;
}

/**
 * COMBAT_AI_Tangle (C_2337_44F6): a tangle vine's end strikes, with itself,
 * an opponent within a step one time in two, for ten. One within four it
 * grows towards one time in four, the longer way first, then the other;
 * having grown the longer way it goes on, as the original does, to what
 * follows. One time in four it grows a random way (turned about if that is
 * the way it faces, which is then back the way it faces, and refused), else
 * its turn ends.
 */
export function u6TangleRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  const opponent = u6PickOpponentRuntime(actor, world);
  if (opponent) {
    const dx = opponent.x - actor.x;
    const dy = opponent.y - actor.y;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2 && world.rand(0, 1)) {
      // __TryHit with the vine for its weapon: within a step, its range of 1 (__GetWeaponRange) always reaches.
      u6CreatureTryHitRuntime(actor, opponent, { index: -1, type: actor.type & 0x3ff, range: 1, loaded: true }, world);
      subMov(actor, 10);
      return;
    }
    if (Math.abs(dx) < 5 && Math.abs(dy) < 5 && world.rand(0, 3) === 0) {
      const across = dx > 0 ? 2 : 6;
      const down = dy > 0 ? 4 : 0;
      const [first, second] = Math.abs(dx) > Math.abs(dy) ? [across, down] : [down, across];
      if (!tryGrowVine(actor, first, world)) {
        tryGrowVine(actor, second, world);
        return;
      }
    }
  }
  if (world.rand(0, 3) === 0) {
    let dir = world.rand(0, 3) << 1;
    if (dir === actor.direction) dir ^= 4;
    tryGrowVine(actor, dir, world);
  } else {
    actor.points = 0;
  }
}

/** The modes this port has turns for; any other only rests (the dispatch's default). */
export function u6CreatureModePortedRuntime(mode: number): boolean {
  return mode === U6_AI.GRAZE || mode === U6_AI.WANDER || mode === U6_AI.SHY || mode === U6_AI.FEAR || mode === U6_AI.RETREAT || mode === U6_AI.MOTIONLESS
    || mode === U6_AI.AI_0F || mode === U6_AI.AI_10 || mode === U6_AI.ARREST || mode === U6_AI.FINDPATH
    || mode === U6_AI.ASSAULT || mode === U6_AI.VIGILANTE || mode === U6_AI.LIKE || mode === U6_AI.UNFRIENDLY
    || mode === U6_AI.BERSEK || mode === U6_AI.IMMOBILE || mode === U6_AI.FRONT || mode === U6_AI.REAR || mode === U6_AI.FLANK
    || mode === U6_AI.TANGLE || mode === U6_AI.FOLLOW;
}

/**
 * One action of a creature's turn (C_1E0F_3E6A): by its mode; an action
 * that spent nothing costs ten. A guard that catches the one it is after
 * (C_1E0F_3B60) is told to the world, and goes to AI_FINDPATH, where a
 * creature, with no schedule, only rests.
 */
export function u6CreatureActRuntime(actor: U6CreatureActorRuntime, world: U6CreatureWorldRuntime): void {
  const before = actor.points;
  switch (actor.mode) {
    case U6_AI.GRAZE:
    case U6_AI.WANDER:
      u6WanderRuntime(actor, world);
      break;
    case U6_AI.RETREAT:
    case U6_AI.SHY:
    case U6_AI.FEAR:
      u6RetreatRuntime(actor, world);
      break;
    case U6_AI.ASSAULT:
    case U6_AI.VIGILANTE:
      u6AssaultRuntime(actor, world);
      break;
    case U6_AI.FRONT:
      u6FrontRuntime(actor, world);
      break;
    case U6_AI.REAR:
      u6RearRuntime(actor, world);
      break;
    case U6_AI.FLANK:
      u6FlankRuntime(actor, world);
      break;
    case U6_AI.BERSEK:
      u6BersekRuntime(actor, world);
      break;
    case U6_AI.IMMOBILE:
      u6ImmobileRuntime(actor, world);
      break;
    case U6_AI.TANGLE:
      u6TangleRuntime(actor, world);
      break;
    case U6_AI.LIKE:
      u6LikeRuntime(actor, world);
      break;
    case U6_AI.UNFRIENDLY:
      u6UnfriendlyRuntime(actor, world);
      break;
    case U6_AI.AI_0F:
    case U6_AI.AI_10:
      u6PatrolRuntime(actor, world);
      break;
    case U6_AI.ARREST:
      if (u6ArrestStepRuntime(actor, world)) {
        actor.mode = U6_AI.FINDPATH;
        world.caught(actor);
      }
      break;
    default:
      subMov(actor, 5);
  }
  if (actor.points === before) subMov(actor, 10);
  // C_1E0F_3E6A's Leader[objNum] = objNum, for the modes C_2337_0A4E heeds.
  if (actor.mode > U6_AI.FOLLOW && actor.mode < U6_AI.AI_10) actor.leader = null;
}

/** C_1E0F_4E0A's refill as a round ends: DEXTE, less what was overspent. */
export function u6RefillPointsRuntime(points: number, dex: number): number {
  return points < 0 ? points + dex : dex;
}

/** U6_NPC_STATUS.PARALYZED and ASLEEP. */
const STATUS_PARALYZED = 0x02;
const STATUS_ASLEEP = 0x04;

/**
 * One round of creature turns (C_1E0F_4E0A): each is given its DEXTE (less
 * what it overspent), then the one with the most points for its DEXTE acts,
 * one action at a time, until none has points left. `active` is whether a
 * creature may act (motionless ones never do; one out of every player's
 * area has its points taken; one following, as the party does, is passed
 * over). One dragged under spends its turn on
 * C_1E0F_0FA9 (`world.underground`) until it is regurgitated. Returns the
 * creatures that acted.
 */
export function u6CreatureRoundRuntime(
  actors: readonly U6CreatureActorRuntime[],
  world: U6CreatureWorldRuntime,
  active: (actor: U6CreatureActorRuntime) => boolean
): Set<U6CreatureActorRuntime> {
  const acted = new Set<U6CreatureActorRuntime>();
  for (const actor of actors) actor.points = u6RefillPointsRuntime(actor.points, actor.dex);
  for (;;) {
    let next: U6CreatureActorRuntime | null = null;
    let most = 0;
    let mostDex = 1;
    for (const actor of actors) {
      // Paralysis and sleep (no creature keeps a schedule) pass an actor over, as death does.
      if (actor.mode === U6_AI.MOTIONLESS || actor.points <= 0 || ((actor.status ?? 0) & (STATUS_PARALYZED | STATUS_ASLEEP))) continue;
      if (!active(actor)) {
        actor.points = 0;
        continue;
      }
      // One following (only a party member should) keeps its points and never acts.
      if (actor.mode === U6_AI.FOLLOW) continue;
      const lead = actor.points * mostDex - actor.dex * most;
      if (actor.points >= actor.dex || lead > 0 || (lead === 0 && actor.dex > mostDex)) {
        next = actor;
        most = actor.points;
        mostDex = actor.dex;
      }
      if (actor.points >= actor.dex) break;
    }
    if (!next || most <= 0) return acted;
    if (next.draggedUnder && world.underground(next)) {
      next.points = 0;
      acted.add(next);
      continue;
    }
    u6CreatureActRuntime(next, world);
    acted.add(next);
  }
}

/**
 * The temporary actors with a conversation (LoadConversation): guard, wisp, gargoyle. TalkDriver also lets
 * 0x16A through, but LoadConversation has none for it, so it is "Funny, no response." all the same.
 */
const TALKING_CREATURE_TYPES: ReadonlySet<number> = new Set([U6_OBJ_GUARD, 0x175, 0x16b]);

/** The modes in which TalkDriver gets no response from an actor. */
const DEAF_MODES: ReadonlySet<number> = new Set([U6_AI.VIGILANTE, U6_AI.FEAR, U6_AI.RETREAT, U6_AI.ARREST]);

/**
 * TalkDriver (C_1703_1E23) on a creature, before its conversation loads: the console lines when it will
 * not talk ("\n\nNo response\n" when it is hostile, fleeing or arresting; "\nFunny, no response.\n" when
 * it has no conversation), or null when its conversation should run.
 */
export function u6CreatureTalkRefusalRuntime(actor: Pick<U6CreatureActorRuntime, "type" | "mode" | "alignment">): string[] | null {
  if (DEAF_MODES.has(actor.mode) || actor.alignment === U6_ALIGNMENT.EVIL || actor.alignment === U6_ALIGNMENT.CHAOTIC) {
    return ["", "No response"];
  }
  if (!TALKING_CREATURE_TYPES.has(actor.type & 0x3ff)) return ["Funny, no response."];
  return null;
}
