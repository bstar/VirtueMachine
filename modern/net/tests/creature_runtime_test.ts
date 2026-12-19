import assert from "node:assert/strict";
import { u6QuanTypeRuntime } from "../../common/u6_object_constants.ts";
import {
  createCreatureStoreRuntime,
  creatureBlockingCellsRuntime,
  creatureCellsRuntime,
  creatureViewRuntime,
  refreshCreatureAreasRuntime,
  u6CreatureEggPortedRuntime,
  u6SlimeFramesRuntime,
  type CreatureEggObjectRuntime,
  type CreatureEggRuntime,
  type CreatureHatchDepsRuntime,
  type CreaturePlayerRuntime
} from "../creature_runtime.ts";
import { u6EggGenerateRuntime } from "../creature_generate_runtime.ts";

const NUGGET = 0x59;
const NIGHTSHADE = 0x46;
const RAT = 0x166;

// EGG_hatches: an embryo below the monsters is an object, put on the map (AddMapObj).
assert.equal(u6CreatureEggPortedRuntime({ type: NUGGET, qual: 0, quan: 3 }), true);
assert.equal(u6CreatureEggPortedRuntime({ type: 0x062, qual: 0x0e, quan: 1 }), true, "OBJ_062 is generated as a creature, a mimic, which poisons and charms");
assert.equal(u6CreatureEggPortedRuntime({ type: 0x062, qual: 0x99, quan: 1 }), false, "not in a mode the port has no turns for");

function deps(players: CreaturePlayerRuntime[], eggs: CreatureEggRuntime[], over: Partial<CreatureHatchDepsRuntime> = {}) {
  const placed: CreatureEggObjectRuntime[] = [];
  const cleared: Array<{ x: number; y: number; z: number }> = [];
  const temporaries = [{ x: 100, y: 100, z: 0 }, { x: 400, y: 400, z: 0 }];
  const d: CreatureHatchDepsRuntime = {
    players,
    eggsIn: (x, y, z) => eggs.filter((e) => e.z === z && e.x >= x && e.x < x + 40 && e.y >= y && e.y < y + 40),
    hour: 12,
    // The lowest roll each time: teleports go three up and left of the egg.
    rand: (lo) => lo,
    ported: u6CreatureEggPortedRuntime,
    canStand: () => true,
    submissive: () => false,
    place: (objects) => { placed.push(...objects); },
    clearOutside: (inSomeArea) => { cleared.push(...temporaries.filter((t) => !inSomeArea(t.x, t.y, t.z))); },
    ...over
  };
  return { d, placed, cleared };
}

{
  const store = createCreatureStoreRuntime();
  const egg: CreatureEggRuntime = {
    key: "egg-1", x: 100, y: 100, z: 0, qual: 0, quan: 100, local: false,
    embryos: [{ type: NUGGET, qual: 0, quan: 2 }, { type: NIGHTSHADE, qual: 0, quan: 1 }, { type: RAT, qual: 0x08, quan: 1 }]
  };
  const { d, placed, cleared } = deps([{ key: "p1", x: 104, y: 104, z: 0 }], [egg]);
  assert.equal(refreshCreatureAreasRuntime(store, d), true);
  // The first is born on the egg, the rest teleported; a counted type has a quantity of one.
  assert.deepEqual(placed.map((o) => [o.type, o.x, o.y, o.amount, o.egg_key]), [
    [NUGGET, 100, 100, u6QuanTypeRuntime(NUGGET) ? 1 : 0, "egg-1"],
    [NUGGET, 97, 97, u6QuanTypeRuntime(NUGGET) ? 1 : 0, "egg-1"],
    [NIGHTSHADE, 97, 97, u6QuanTypeRuntime(NIGHTSHADE) ? 1 : 0, "egg-1"]
  ]);
  // An object takes no mode: the rat takes its own embryo's.
  assert.deepEqual(store.creatures.map((c) => [c.type, c.mode, c.x]), [[RAT, 0x08, 97]]);
  // C_1184_19AA: the temporary objects outside every area go as the area moves.
  assert.deepEqual(cleared, [{ x: 400, y: 400, z: 0 }]);
}

{
  // EGG_hatches: a berserk gargoyle has twice its STR, DEX and INT (not its move points).
  const GARGOYLE = 0x16b;
  const plain = u6EggGenerateRuntime(createCreatureStoreRuntime(), GARGOYLE, { x: 100, y: 100, z: 0 }, "e", (lo) => lo);
  const store = createCreatureStoreRuntime();
  const egg: CreatureEggRuntime = { key: "egg-g", x: 100, y: 100, z: 0, qual: 0, quan: 100, local: false, embryos: [{ type: GARGOYLE, qual: 0x06, quan: 1 }] };
  refreshCreatureAreasRuntime(store, deps([{ key: "p1", x: 104, y: 104, z: 0 }], [egg]).d);
  assert.deepEqual(store.creatures.map((c) => [c.mode, c.str, c.dex, c.int, c.points]), [[0x06, plain.str * 2, plain.dex * 2, plain.int * 2, plain.dex]]);
  // forceGarglGraze: once a gargoyle embryo comes while the player holds the amulet of submission, the mode is AI_GRAZE.
  const meek = createCreatureStoreRuntime();
  const mixed: CreatureEggRuntime = {
    key: "egg-m", x: 100, y: 100, z: 0, qual: 0, quan: 100, local: false,
    embryos: [{ type: RAT, qual: 0x08, quan: 1 }, { type: GARGOYLE, qual: 0x06, quan: 1 }, { type: RAT, qual: 0x08, quan: 1 }]
  };
  refreshCreatureAreasRuntime(meek, deps([{ key: "p1", x: 104, y: 104, z: 0 }], [mixed], { submissive: (p) => p.key === "p1" }).d);
  assert.deepEqual(meek.creatures.map((c) => [c.type, c.mode, c.str]), [[RAT, 0x08, meek.creatures[0].str], [GARGOYLE, 0x0c, plain.str], [RAT, 0x0c, meek.creatures[2].str]]);
}

{
  // EGG_generate: a two-headed (MUTANT) embryo of a two-part animal is born with a second head for its rear;
  // the MUTANT bit means nothing to any other creature.
  const ANT = 0x1ad;
  assert.equal(u6CreatureEggPortedRuntime({ type: ANT, qual: 0x08, quan: 1, mutant: true }), true);
  const store = createCreatureStoreRuntime();
  const egg: CreatureEggRuntime = {
    key: "egg-x", x: 100, y: 100, z: 0, qual: 0, quan: 100, local: false,
    embryos: [{ type: ANT, qual: 0x08, quan: 1, mutant: true }, { type: RAT, qual: 0x08, quan: 1, mutant: true }, { type: ANT, qual: 0x08, quan: 1 }]
  };
  refreshCreatureAreasRuntime(store, deps([{ key: "p1", x: 104, y: 104, z: 0 }], [egg]).d);
  assert.deepEqual(store.creatures.map((c) => [c.type, c.mutant ?? false]), [[ANT, true], [RAT, false], [ANT, false]]);
  assert.equal(creatureViewRuntime(store.creatures[0]).mutant, true);
  assert.equal("mutant" in creatureViewRuntime(store.creatures[2]), false);
}

{
  // EGG_generate: a cyclops is born in frame 0x13, a rat in AddMonster's 0.
  const store = createCreatureStoreRuntime();
  const roll = (lo: number) => lo;
  assert.equal(u6EggGenerateRuntime(store, 0x1a8, { x: 1, y: 1, z: 0 }, "e", roll).frame, 0x13);
  assert.equal(u6EggGenerateRuntime(store, 0x15c, { x: 1, y: 1, z: 0 }, "e", roll).frame, 0);
}

{
  // C_1184_0BC1: a slime's frame shows the slimes beside it, N=1 E=2 S=4 W=8.
  const slimes = [
    { type: 0x177, frame: 0, x: 10, y: 10, z: 0 },
    { type: 0x177, frame: 0, x: 11, y: 10, z: 0 },
    { type: 0x177, frame: 0, x: 10, y: 9, z: 0 },
    { type: 0x177, frame: 0, x: 11, y: 11, z: 0 },
    { type: 0x177, frame: 9, x: 30, y: 30, z: 0 },
    { type: 0x177, frame: 0, x: 10, y: 11, z: 1 },
    { type: 0x15c, frame: 3, x: 9, y: 10, z: 0 }
  ];
  u6SlimeFramesRuntime(slimes);
  assert.deepEqual(slimes.map((s) => s.frame), [1 | 2, 8 | 4, 4, 1, 0, 0, 3]);
}

console.log("creature_runtime_test: ok");

// A dragon is struck on its body and its four parts, but keeps others from its body alone.
{
  const dragon = { type: 0x19b, frame: 2, x: 10, y: 10 };
  assert.deepEqual(creatureCellsRuntime(dragon), [{ x: 10, y: 10 }, { x: 10, y: 9 }, { x: 11, y: 10 }, { x: 10, y: 11 }, { x: 9, y: 10 }]);
  assert.deepEqual(creatureBlockingCellsRuntime(dragon), [{ x: 10, y: 10 }]);
  assert.deepEqual(creatureBlockingCellsRuntime({ type: 0x1ae, frame: 6, x: 10, y: 10 }), [{ x: 10, y: 10 }, { x: 11, y: 10 }], "a horse's rear keeps others off");
}

// A hydra: a tentacle on each of the eight cells about it, struck for the body.
{
  const hydra = { type: 0x176, frame: 0, x: 10, y: 10 };
  assert.deepEqual(creatureCellsRuntime(hydra).length, 9);
  assert.deepEqual(creatureCellsRuntime(hydra)[2], { x: 11, y: 9 }, "north-east");
  assert.deepEqual(creatureBlockingCellsRuntime(hydra), [{ x: 10, y: 10 }]);
}

// A silver serpent: one of the embryo however many it holds (after the roll), its body coiled about it, struck for the head; the pieces block by their tiles, not as an actor.
{
  const store = createCreatureStoreRuntime();
  const egg: CreatureEggRuntime = { key: "egg-s", x: 100, y: 100, z: 0, qual: 0, quan: 50, local: false, embryos: [{ type: 0x19d, qual: 0x0b, quan: 8 }] };
  refreshCreatureAreasRuntime(store, deps([{ key: "p1", x: 104, y: 104, z: 0 }], [egg]).d);
  const [serpent] = store.creatures;
  assert.equal(store.creatures.length, 1);
  assert.deepEqual([serpent.type, serpent.frame, serpent.x, serpent.y, serpent.body?.length], [0x19d, 0, 100, 100, 9]);
  assert.deepEqual(creatureCellsRuntime(serpent).slice(0, 3), [{ x: 100, y: 100 }, { x: 100, y: 101 }, { x: 99, y: 101 }]);
  assert.deepEqual(creatureBlockingCellsRuntime(serpent), [{ x: 100, y: 100 }]);
  const view = creatureViewRuntime(serpent);
  assert.deepEqual(view.body, serpent.body);
  assert.notEqual(view.body, serpent.body, "the view is a copy");
}

// A tangle vine: the pod hatches with its four ends about it, chaotic as the egg makes the pod, growing (AI_TANGLE).
{
  const store = createCreatureStoreRuntime();
  const egg: CreatureEggRuntime = { key: "egg-t", x: 100, y: 100, z: 0, qual: 4, quan: 100, local: false, embryos: [{ type: 0x16d, qual: 0x0e, quan: 1 }] };
  refreshCreatureAreasRuntime(store, deps([{ key: "p1", x: 104, y: 104, z: 0 }], [egg]).d);
  assert.deepEqual(store.creatures.map((c) => [c.type, c.x, c.y, c.frame, c.direction, c.mode, c.alignment]), [
    [0x16d, 100, 100, 0, 0, 0x0e, 0x60],
    [0x16e, 100, 99, 1, 0, 0x0d, 0x60], [0x16e, 101, 100, 0, 2, 0x0d, 0x60],
    [0x16e, 100, 101, 1, 4, 0x0d, 0x60], [0x16e, 99, 100, 0, 6, 0x0d, 0x60]
  ]);
  assert.ok(u6CreatureEggPortedRuntime({ type: 0x16d, qual: 0x08, quan: 1 }), "a pod assaulting hatches too");
}
