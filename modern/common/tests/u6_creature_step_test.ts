import assert from "node:assert/strict";
import { u6ActorBlocksStepRuntime, u6CreatureCanStepRuntime, u6CreatureMovesRuntime, type U6StepObjectRuntime } from "../u6_creature_step.ts";

const HORSE = 0x1ae;
const GUARD = 0x17e;
const BAT = 0x158;
const SQUID = 0x159;
const GHOST = 0x160;
const MOUSE = 0x162;
const BIRD = 0x164;
const RABBIT = 0x167;
const ROT_WORMS = 0x168;
const CYCLOPS = 0x1a8;
const ALLIGATOR = 0x1ad;

// Tiles: 1 grass, 2 wall (TERRAIN_FLAG_02), 3 deep water (01 | 02), 4 mountain (02 | 04), 5 swamp (08),
// 6 a bridge (IsTileBr), 7 a door tile (02), 8 a 2×2 tile, 9 a tile with TERRAIN_FLAG_04 only.
const TERRAIN: Record<number, number> = { 1: 0, 2: 0x02, 3: 0x03, 4: 0x06, 5: 0x08, 6: 0, 7: 0x02, 8: 0, 9: 0x04 };
function canStep(type: number, ground: number, objects: U6StepObjectRuntime[] = [], over: { big2x2?: boolean; moving?: boolean; sacredQuest?: boolean } = {}): boolean {
  return u6CreatureCanStepRuntime({
    type, ground: TERRAIN[ground], objects,
    big2x2: over.big2x2 ?? false, moving: over.moving ?? true, sacredQuest: over.sacredQuest ?? false,
    terrain: (tile) => TERRAIN[tile] ?? 0,
    tileFlags1: (tile) => (tile === 8 ? 0xc0 : 0),
    tileFlags2: (tile) => (tile === 6 ? 0x04 : 0)
  });
}
const obj = (type: number, tile: number, over: Partial<U6StepObjectRuntime> = {}): U6StepObjectRuntime => ({ type, frame: 0, tile, anchored: true, ...over });

// How each moves, by its class.
assert.deepEqual(u6CreatureMovesRuntime(BAT), { flies: true, swims: false, ethereal: false, walks: false });
assert.deepEqual(u6CreatureMovesRuntime(SQUID), { flies: false, swims: true, ethereal: false, walks: false });
assert.equal(u6CreatureMovesRuntime(GHOST).ethereal, true);
assert.equal(u6CreatureMovesRuntime(ALLIGATOR).walks, true);

// Walkers: the ground, then the objects over the cell.
assert.equal(canStep(HORSE, 1), true);
assert.equal(canStep(HORSE, 2), false);
assert.equal(canStep(HORSE, 3), false);
assert.equal(canStep(HORSE, 3, [obj(0x0b0, 6)]), true, "a bridge carries a walker over water");
assert.equal(canStep(HORSE, 1, [obj(0x0a0, 2)]), false, "an object tile with TERRAIN_FLAG_02 stops it");
assert.equal(canStep(HORSE, 1, [obj(0x0a0, 9)]), true, "a walker passes TERRAIN_FLAG_04 alone");

// TERRAIN_FLAG_08: refused as a creature steps of itself (D_17B4), not as it is put down.
assert.equal(canStep(HORSE, 5), false);
assert.equal(canStep(HORSE, 5, [], { moving: false }), true);
assert.equal(canStep(HORSE, 1, [obj(0x0a0, 5)]), false);
assert.equal(canStep(ROT_WORMS, 5), true, "rot worms keep to it");
assert.equal(canStep(ROT_WORMS, 1), false);

// Fliers pass over anything but TERRAIN_FLAG_04.
assert.equal(canStep(BAT, 3), true);
assert.equal(canStep(BAT, 2), true);
assert.equal(canStep(BAT, 4), false);
assert.equal(canStep(BAT, 1, [obj(0x0a0, 2)]), true);
assert.equal(canStep(BAT, 1, [obj(0x0a0, 9)]), false);

// Swimmers keep to deep water.
assert.equal(canStep(SQUID, 3), true);
assert.equal(canStep(SQUID, 1), false);
assert.equal(canStep(SQUID, 3, [obj(0x0a0, 2)]), false);

// The ethereal pass through walls and the objects on them.
assert.equal(canStep(GHOST, 2, [obj(0x0a0, 2)]), true);

// A person passes doors not locked (frame below 8), and gates; others do not.
assert.equal(canStep(GUARD, 1, [obj(0x12a, 7, { frame: 5 })]), true);
assert.equal(canStep(GUARD, 1, [obj(0x12a, 7, { frame: 9 })]), false, "a locked door stops it");
assert.equal(canStep(GUARD, 1, [obj(0x116, 7)]), true);
assert.equal(canStep(HORSE, 1, [obj(0x12a, 7, { frame: 5 })]), false);
// A type of no class, as an object an egg teleports, reads MONSTER_4000 | MONSTER_2000: a walking person.
assert.deepEqual(u6CreatureMovesRuntime(0x59), { flies: false, swims: false, ethereal: false, walks: true });
assert.equal(canStep(0x59, 1, [obj(0x12a, 7, { frame: 5 })]), true);
assert.equal(canStep(0x59, 3), false);

// A mouse runs under its holes.
assert.equal(canStep(MOUSE, 2, [obj(0x0d5, 2)]), true);

// A 2×2 creature: stopped by an object anchored there with a 2×2 tile, and the big ones by TERRAIN_FLAG_04.
assert.equal(canStep(CYCLOPS, 1, [obj(0x0a0, 8)], { big2x2: true }), false);
assert.equal(canStep(CYCLOPS, 1, [obj(0x0a0, 8, { anchored: false })], { big2x2: true }), true);
assert.equal(canStep(CYCLOPS, 1, [obj(0x0a0, 9)]), false);

// The sacred quest's barrier.
assert.equal(canStep(HORSE, 1, [obj(0x1a0, 1)]), false);
assert.equal(canStep(HORSE, 1, [obj(0x1a0, 1)], { sacredQuest: true }), true);

// Actors: the small ones are passed over, unless of the mover's type; a swimmer is stopped by anyone; fliers stop fliers.
assert.equal(u6ActorBlocksStepRuntime(GUARD, MOUSE), false);
assert.equal(u6ActorBlocksStepRuntime(GUARD, HORSE), true);
assert.equal(u6ActorBlocksStepRuntime(MOUSE, MOUSE), true);
assert.equal(u6ActorBlocksStepRuntime(BAT, RABBIT), false);
assert.equal(u6ActorBlocksStepRuntime(BAT, BIRD), true);
assert.equal(u6ActorBlocksStepRuntime(SQUID, MOUSE), true);

// A serpent's pieces (tiles with TERRAIN_FLAG_02): a serpent's head passes all but a neck; a walker is stopped, a bird flies over.
{
  const SERPENT = 0x19d;
  assert.equal(canStep(SERPENT, 1, [obj(SERPENT, 7, { qual: 3 })]), true);
  assert.equal(canStep(SERPENT, 1, [obj(SERPENT, 7, { qual: 1 })]), false, "any serpent's neck");
  assert.equal(canStep(SERPENT, 2, [obj(SERPENT, 7, { qual: 3 })]), false, "the ground still counts");
  assert.equal(canStep(HORSE, 1, [obj(SERPENT, 7, { qual: 3 })]), false);
  assert.equal(canStep(BIRD, 1, [obj(SERPENT, 7, { qual: 3 })]), true);
}

console.log("u6_creature_step_test: ok");
