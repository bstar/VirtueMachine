import assert from "node:assert/strict";
import {
  U6_AI,
  U6_OBJ_HORSE,
  u6CreatureActRuntime,
  u6CreatureRoundRuntime,
  u6CreatureStatsRuntime,
  u6EggHatchRuntime,
  u6EggHatchesAtHourRuntime,
  u6MkRandomRuntime,
  u6MonsterClassRuntime,
  u6MonsterClassStatsRuntime,
  u6RefillPointsRuntime,
  u6TryMoveToRuntime,
  u6TryTeleportRuntime,
  u6TwoPartRearRuntime,
  u6TwoPartStepRuntime,
  type U6CreatureActorRuntime,
  type U6CreatureWorldRuntime
} from "../u6_creature.ts";

/** A roll source that replays `values` and records each (lo, hi) asked. */
function scripted(values: number[]) {
  const asked: Array<[number, number]> = [];
  const rand = (lo: number, hi: number) => {
    asked.push([lo, hi]);
    if (!values.length) throw new Error(`unscripted roll ${lo}..${hi}`);
    const v = values.shift() as number;
    assert.ok(v >= lo && v <= hi, `roll ${v} outside ${lo}..${hi}`);
    return v;
  };
  return { rand, asked };
}

// Classes: the horse is class 0x1a, the rider 0x1b.
assert.equal(u6MonsterClassRuntime(U6_OBJ_HORSE), 0x1a);
assert.equal(u6MonsterClassRuntime(0x1af), 0x1b);
assert.equal(u6MonsterClassRuntime(0x17a), 0x21);
assert.equal(u6MonsterClassRuntime(0x100), -1);
assert.deepEqual(u6MonsterClassStatsRuntime(0x1a), { str: 22, dex: 27, int: 7, arm: 0, dmg: 3, hp: 15, alignment: 0 });

// mkRandom: half below and half above; nothing to roll for one.
assert.equal(u6MkRandomRuntime(1, () => { throw new Error("no roll"); }), 1);
assert.equal(u6MkRandomRuntime(27, scripted([0, 0]).rand), 14);
assert.equal(u6MkRandomRuntime(27, scripted([13, 13]).rand), 40);

// A horse's stats, in EGG_generate's order: STR, DEX, INT, HP, two rolls each.
{
  const { rand, asked } = scripted([5, 6, 6, 7, 1, 2, 3, 4]);
  assert.deepEqual(u6CreatureStatsRuntime(U6_OBJ_HORSE, rand), { str: 22, dex: 27, int: 7, hp: 15, level: 1, alignment: 0 });
  assert.deepEqual(asked, [[0, 11], [0, 11], [0, 13], [0, 13], [0, 3], [0, 3], [0, 7], [0, 7]]);
}

// Eggs by the hour.
assert.equal(u6EggHatchesAtHourRuntime(11, 6), true);
assert.equal(u6EggHatchesAtHourRuntime(11, 19), false);
assert.equal(u6EggHatchesAtHourRuntime(21, 12), false);
assert.equal(u6EggHatchesAtHourRuntime(21, 5), true);
assert.equal(u6EggHatchesAtHourRuntime(1, 3), true);

// Hatching: the chance, the count, the first on the egg, the rest teleported or lost.
{
  const born: string[] = [];
  const settled: Array<[string, number, number | null]> = [];
  let n = 0;
  const { rand } = scripted([33, 3]);
  const hatched = u6EggHatchRuntime({
    egg: { qual: 1, quan: 33 },
    embryos: [{ type: U6_OBJ_HORSE, qual: U6_AI.SHY, quan: 6 }],
    rand,
    born: (type) => { const id = `${type.toString(16)}#${n += 1}`; born.push(id); return id; },
    teleport: (id) => id !== "1ae#2",
    lost: (id) => born.push(`lost ${id}`),
    settle: (id, mode, alignment) => settled.push([id, mode, alignment])
  });
  assert.equal(hatched, true);
  assert.deepEqual(born, ["1ae#1", "1ae#2", "lost 1ae#2", "1ae#3"]);
  assert.deepEqual(settled, [["1ae#1", U6_AI.SHY, 0], ["1ae#3", U6_AI.SHY, 0]], "quality 1 gives alignment (1 - 1) << 5");
}
assert.equal(u6EggHatchRuntime({
  egg: { qual: 0, quan: 33 }, embryos: [], rand: scripted([34]).rand,
  born: () => null, teleport: () => true, lost: () => undefined, settle: () => undefined
}), false, "the roll missed");
{
  const settled: number[] = [];
  u6EggHatchRuntime({
    egg: { qual: 0, quan: 100 }, embryos: [{ type: U6_OBJ_HORSE, qual: U6_AI.GRAZE, quan: 2 }], rand: scripted([100]).rand,
    born: () => 1, teleport: () => true, lost: () => undefined, settle: (_c, mode, alignment) => { settled.push(mode); assert.equal(alignment, null); }
  });
  assert.deepEqual(settled, [U6_AI.GRAZE, U6_AI.GRAZE], "a sure egg gives exactly its count");
}

// COMBAT_TryTeleport: off-screen cells only when asked.
{
  const { rand } = scripted([1, 1, 1, 1, 4, 4, 4, 4]);
  const at = u6TryTeleportRuntime({ at: { x: 100, y: 100 }, onScreenNotOk: true, rand, nearPlayer: (x) => x < 100, canStand: () => true });
  assert.deepEqual(at, { x: 103, y: 103 });
}
assert.equal(u6TryTeleportRuntime({ at: { x: 0, y: 0 }, onScreenNotOk: false, rand: () => 1, nearPlayer: () => false, canStand: () => false }), null);

// The rear: one behind the way the head faces.
assert.deepEqual(u6TwoPartRearRuntime(6), { frame: 14, dx: 1, dy: 0 }, "a horse born facing west has its rear east");
assert.deepEqual(u6TwoPartRearRuntime(1), { frame: 9, dx: 0, dy: 1 });

// C_1E0F_0664: facing turns, legs alternate, the rear follows.
const open = () => false;
assert.deepEqual(u6TwoPartStepRuntime({ frame: 6, rearFrame: 14, x: 9, y: 10, dir: 6, sideBlocked: open }), { frame: 7, rear: { frame: 15, x: 10, y: 10 } });
assert.deepEqual(u6TwoPartStepRuntime({ frame: 7, rearFrame: 15, x: 9, y: 9, dir: 0, sideBlocked: open }), { frame: 0, rear: { frame: 8, x: 9, y: 10 } });
// A diagonal keeps the facing MACRO_A gives, unless the cell beside it is impassable.
assert.equal(u6TwoPartStepRuntime({ frame: 2, rearFrame: 10, x: 9, y: 9, dir: 7, sideBlocked: open }).frame, 7, "east to north-west turns west");
assert.equal(u6TwoPartStepRuntime({ frame: 2, rearFrame: 10, x: 9, y: 9, dir: 7, sideBlocked: (x, y) => x === 10 && y === 9 }).frame, 1,
  "with the cell it left to the east blocked, it faces north");

function horse(over: Partial<U6CreatureActorRuntime> = {}): U6CreatureActorRuntime {
  return { type: U6_OBJ_HORSE, frame: 6, x: 10, y: 10, z: 0, mode: U6_AI.GRAZE, points: 27, dex: 27, alignment: 0, ...over };
}
function world(rand: (lo: number, hi: number) => number, over: Partial<U6CreatureWorldRuntime> = {}): U6CreatureWorldRuntime {
  return {
    rand,
    canStep: () => true,
    terrainPoints: () => 5,
    sideBlocked: () => false,
    player: () => ({ x: 12, y: 10 }),
    seen: () => [],
    ...over
  };
}

// Grazing: one in eight it steps, paying for the cell it leaves.
{
  const h = horse();
  u6CreatureActRuntime(h, world(scripted([0, 3]).rand));
  assert.deepEqual([h.x, h.y, h.points, h.frame], [9, 10, 22, 7]);
  const r = horse();
  u6CreatureActRuntime(r, world(scripted([5]).rand));
  assert.deepEqual([r.x, r.points], [10, 22], "otherwise it rests for five");
  const blocked = horse();
  u6CreatureActRuntime(blocked, world(scripted([0, 0]).rand, { canStep: () => false }));
  assert.equal(blocked.points, 22, "a blocked step still pays SubTerrainMov");
}

// Shy: nothing far from the player; away from anyone within three.
{
  const far = horse({ mode: U6_AI.SHY });
  u6CreatureActRuntime(far, world(() => { throw new Error("no roll"); }, { player: () => ({ x: 30, y: 10 }) }));
  assert.equal(far.points, 0);
  const h = horse({ mode: U6_AI.SHY });
  // The player two east: TryMoveTo (8, 10): v_dir rolled (0 → south), the horizontal way first.
  u6CreatureActRuntime(h, world(scripted([0]).rand, { seen: () => [{ x: 12, y: 10, mode: 2 }] }));
  assert.deepEqual([h.x, h.y, h.points], [9, 10, 22]);
  const stuck = horse({ mode: U6_AI.SHY });
  u6CreatureActRuntime(stuck, world(scripted([0, 1]).rand, { canStep: () => false, seen: () => [{ x: 12, y: 10, mode: 2 }] }));
  assert.equal(stuck.points, 17, "a failed flight gives back its points, then the action costs ten");
}

// TryMoveTo to its own cell rests.
{
  const h = horse();
  assert.equal(u6TryMoveToRuntime(h, 10, 10, world(() => 0)), false);
  assert.equal(h.points, 22);
}

// Rounds: refilled, then the readiest acts until none has points.
assert.equal(u6RefillPointsRuntime(-3, 27), 24);
assert.equal(u6RefillPointsRuntime(4, 27), 27);
{
  const a = horse({ points: 0 });
  const still = horse({ mode: U6_AI.MOTIONLESS, points: 0 });
  const away = horse({ points: 0, x: 500 });
  const acted = u6CreatureRoundRuntime([a, still, away], world(() => 5), (c) => c.x < 100);
  assert.equal(acted.has(a), true);
  assert.equal(acted.has(still), false);
  assert.equal(away.points, 0, "out of the area its points are taken");
  assert.equal(a.points, -3, "27 spent five at a time, the last overspent");
}

console.log("u6_creature_test: ok");
