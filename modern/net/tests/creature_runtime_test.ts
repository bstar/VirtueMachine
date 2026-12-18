import assert from "node:assert/strict";
import { u6QuanTypeRuntime } from "../../common/u6_object_constants.ts";
import {
  createCreatureStoreRuntime,
  refreshCreatureAreasRuntime,
  u6CreatureEggPortedRuntime,
  type CreatureEggObjectRuntime,
  type CreatureEggRuntime,
  type CreatureHatchDepsRuntime,
  type CreaturePlayerRuntime
} from "../creature_runtime.ts";

const NUGGET = 0x59;
const NIGHTSHADE = 0x46;
const RAT = 0x166;

// EGG_hatches: an embryo below the monsters is an object, put on the map (AddMapObj).
assert.equal(u6CreatureEggPortedRuntime({ type: NUGGET, qual: 0, quan: 3 }), true);
assert.equal(u6CreatureEggPortedRuntime({ type: 0x062, qual: 0, quan: 1 }), false, "OBJ_062 is generated, as a creature");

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

console.log("creature_runtime_test: ok");
