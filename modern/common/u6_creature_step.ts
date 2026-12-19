/**
 * C_1E0F_000F for a creature: whether it may step onto a cell, by its
 * class's way of moving (walking, flying, swimming, ethereal), the ground,
 * the object tiles over the cell and the actors on it.
 */
import { U6_MONSTER_FLAG, u6MonsterFlagsRuntime } from "./u6_combat.ts";
import { u6MonsterClassRuntime } from "./u6_creature.ts";

const TERRAIN_FLAG_01 = 0x01;
const TERRAIN_FLAG_02 = 0x02;
const TERRAIN_FLAG_04 = 0x04;
/** TERRAIN_FLAG_08: ground a creature will not step onto as it moves (D_17B4), and the rot worms' only ground. */
const TERRAIN_FLAG_08 = 0x08;
/** TILE_FLAG1_80 | TILE_FLAG1_40: a 2×2 tile. */
const TILE_FLAG1_DOUBLE = 0xc0;
/** IsTileBr. */
const TILE_FLAG2_BRIDGE = 0x04;
/** IsTileIg. */
const TILE_FLAG2_IGNORE = 0x10;

/** IsMonster_AM: class 1, the alligator, walks and swims. */
const CLASS_AMPHIBIOUS = 0x01;
const OBJ_ROT_WORMS = 0x168;
const OBJ_MOUSE = 0x162;
const OBJ_SACRED_BARRIER = 0x1a0;
/** What a mouse may run under (OBJ_0D5, OBJ_11A, OBJ_136). */
const MOUSE_HOLES: ReadonlySet<number> = new Set([0x0d5, 0x11a, 0x136]);
/** Doors (OBJ_129 to OBJ_12C, closed or open below frame 8) and OBJ_116, OBJ_118: a person (MONSTER_4000) passes them. */
const DOOR_TYPES: ReadonlySet<number> = new Set([0x129, 0x12a, 0x12b, 0x12c]);
const GATE_TYPES: ReadonlySet<number> = new Set([0x116, 0x118]);
/** The small actors others may share a cell with, unless of their own type. */
const SMALL_ACTORS: ReadonlySet<number> = new Set([0x164, 0x162, 0x157, 0x167, 0x165]);
/** The big creatures stopped by any tile with TERRAIN_FLAG_04 over the cell. */
const BIG_TYPES: ReadonlySet<number> = new Set([0x16a, 0x1a8, 0x19b, 0x1a9]);

/** An object's tile over the cell, top first (FindLoc), and whether the object is anchored there (D_0658 of 0). */
export type U6StepObjectRuntime = {
  type: number; frame: number; tile: number; anchored: boolean;
  /** GetQual: a serpent's piece's place in its chain (1 at the neck). */
  qual?: number;
};

/** OBJ_19D, the silver serpent, whose head is refused only the neck of a serpent among the pieces. */
const OBJ_SILVER_SERPENT = 0x19d;

/**
 * D_3522_0242[GetMonsterClass(type)]. A type of no class (-1), as an object
 * an egg teleports, reads the word before the table: the last two
 * alignments of D_3522_0202, NEUTRAL and CHAOTIC, MONSTER_4000 | MONSTER_2000.
 */
const NO_CLASS_FLAGS = 0x6000;

function classFlags(type: number): number {
  return u6MonsterClassRuntime(type) < 0 ? NO_CLASS_FLAGS : u6MonsterFlagsRuntime(type);
}

/** How a type moves, by its class's flags (D_3522_0242). */
export type U6CreatureMovesRuntime = { flies: boolean; swims: boolean; ethereal: boolean; walks: boolean };

export function u6CreatureMovesRuntime(type: number): U6CreatureMovesRuntime {
  const flags = classFlags(type);
  const flies = (flags & U6_MONSTER_FLAG.FLIES) !== 0;
  const swims = (flags & U6_MONSTER_FLAG.SWIMS) !== 0;
  const ethereal = (flags & U6_MONSTER_FLAG.ETHEREAL) !== 0;
  return { flies, swims, ethereal, walks: (!swims && !flies) || u6MonsterClassRuntime(type) === CLASS_AMPHIBIOUS };
}

/**
 * C_1E0F_000F for a creature: the ground lets it by its way of moving, and
 * TERRAIN_FLAG_08 ground or tiles refuse it when it steps of itself. Then each object tile over the
 * cell, top first: a walker passes tiles without TERRAIN_FLAG_02 and stands
 * on bridges (IsTileBr, ending the search unless IsTileIg); a swimmer passes
 * deep water and IsTileIg tiles; a flier passes tiles without
 * TERRAIN_FLAG_04; an ethereal creature passes any object; a person passes
 * doors and gates; a mouse runs under its holes. Any other tile stops it,
 * and the four big creatures are stopped by any tile with TERRAIN_FLAG_04.
 * A 2×2 creature is stopped by any object anchored there whose tile is 2×2.
 * The sacred quest's barrier (OBJ_1A0) stops it until the quest is taken.
 * A silver serpent's head passes the pieces of serpents (OBJ_19D) but a
 * neck (qual 1); to others they are tiles like any.
 *
 * Actors on the cell are the caller's (`u6ActorBlocksStepRuntime`); skiffs
 * and rafts are not creatures here, and a two-part creature's rear is not
 * an object.
 */
export function u6CreatureCanStepRuntime(args: {
  type: number;
  /** Whether the creature's own tile is 2×2. */
  big2x2: boolean;
  /** TerrainType of the ground tile. */
  ground: number;
  objects: readonly U6StepObjectRuntime[];
  terrain: (tile: number) => number;
  tileFlags1: (tile: number) => number;
  tileFlags2: (tile: number) => number;
  /** VarInt['Q' - 0x37]: the sacred quest is taken, and its barrier passes. */
  sacredQuest: boolean;
  /** D_17B4: the creature steps of itself (TryStraightMove, __TryDiagMove), and TERRAIN_FLAG_08 refuses it. */
  moving: boolean;
}): boolean {
  const type = args.type & 0x3ff;
  const moves = u6CreatureMovesRuntime(type);
  const person = (classFlags(type) & U6_MONSTER_FLAG.HUMAN) !== 0;
  let ok = false;
  if (type === OBJ_ROT_WORMS) {
    ok = (args.ground & TERRAIN_FLAG_08) !== 0;
  } else {
    const g = args.ground;
    if ((moves.walks && !(g & TERRAIN_FLAG_02))
      || (moves.swims && (g & TERRAIN_FLAG_02) && (g & TERRAIN_FLAG_01))
      || (moves.flies && !(g & TERRAIN_FLAG_04))
      || moves.ethereal) ok = true;
    if ((g & TERRAIN_FLAG_08) && args.moving) return false;
  }
  for (const obj of args.objects) {
    const objType = obj.type & 0x3ff;
    if (objType === OBJ_SACRED_BARRIER && !args.sacredQuest) return false;
    if (type === OBJ_MOUSE && MOUSE_HOLES.has(objType)) {
      ok = true;
      continue;
    }
    const tile = obj.tile & 0x7ff;
    if (args.big2x2 && obj.anchored && (args.tileFlags1(tile) & TILE_FLAG1_DOUBLE)) return false;
    if (moves.walks && (args.tileFlags2(tile) & TILE_FLAG2_BRIDGE)) {
      ok = true;
      if (!(args.tileFlags2(tile) & TILE_FLAG2_IGNORE)) break;
    }
    const flags = args.terrain(tile);
    if ((flags & TERRAIN_FLAG_08) && args.moving) return false;
    // A head's qual is 0: a piece of qual 1, any serpent's neck, stops it.
    if (type === OBJ_SILVER_SERPENT && objType === OBJ_SILVER_SERPENT) {
      if (obj.qual === 1) return false;
      continue;
    }
    let passes = false;
    if (moves.walks && !(flags & TERRAIN_FLAG_02)) passes = true;
    else if (moves.swims && (((flags & TERRAIN_FLAG_02) && (flags & TERRAIN_FLAG_01)) || (args.tileFlags2(tile) & TILE_FLAG2_IGNORE))) passes = true;
    else if (moves.flies && !(flags & TERRAIN_FLAG_04)) passes = true;
    else if (moves.ethereal) passes = true;
    else if (person && ((DOOR_TYPES.has(objType) && obj.frame < 8) || GATE_TYPES.has(objType))) passes = true;
    if (!passes) return false;
    if ((flags & TERRAIN_FLAG_04) && BIG_TYPES.has(type)) return false;
  }
  return ok;
}

/**
 * C_1E0F_000F's actors: another actor on the cell stops a creature, unless
 * it is a bird, mouse, insects, rabbit or corpser of another type than the
 * creature's and the creature walks, or flies over one that does not fly.
 * A creature that only swims is stopped by anyone.
 */
export function u6ActorBlocksStepRuntime(moverType: number, actorType: number): boolean {
  const moves = u6CreatureMovesRuntime(moverType);
  const other = actorType & 0x3ff;
  const small = SMALL_ACTORS.has(other) && other !== (moverType & 0x3ff);
  if (moves.walks) return !small;
  if (moves.flies && !u6CreatureMovesRuntime(other).flies) return !small;
  return true;
}
