import assert from "node:assert/strict";
import {
  U6_AI,
  U6_ALIGNMENT,
  U6_OBJ_GUARD,
  U6_OBJ_HORSE,
  u6ArrestStepRuntime,
  u6BornDirectionRuntime,
  u6CreatureActRuntime,
  u6CreatureRoundRuntime,
  u6CreatureStatsRuntime,
  u6EggHatchRuntime,
  u6EggHatchesAtHourRuntime,
  u6MkRandomRuntime,
  u6MonsterClassRuntime,
  u6MonsterClassStatsRuntime,
  u6PickOpponentRuntime,
  u6RefillPointsRuntime,
  u6TryMoveToRuntime,
  u6TryTeleportRuntime,
  u6TwoPartRearRuntime,
  u6DragonPartsRuntime,
  u6SerpentBodyRuntime,
  u6SerpentMayMoveRuntime,
  u6SerpentMoveRuntime,
  u6TwoPartStepRuntime,
  u6WalkerStepFrameRuntime,
  u6CreatureTurnFrameRuntime,
  u6BersekRuntime,
  u6ImmobileRuntime,
  u6FrontRuntime,
  u6RearRuntime,
  u6FlankRuntime,
  u6TangleRuntime,
  u6TangleVineEndsRuntime,
  U6_OBJ_TANGLE_VINE,
  type U6CreatureActorRuntime,
  u6CreatureTalkRefusalRuntime,
  type U6CreatureWeaponRuntime,
  type U6CreatureWorldRuntime,
  type U6SeenActorRuntime
} from "../u6_creature.ts";
import { u6FormationRuntime, type U6FormationRuntime } from "../u6_creature_formation.ts";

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
assert.deepEqual(u6TwoPartRearRuntime(6, true), { frame: 2, dx: 1, dy: 0 }, "a two-headed one born facing west: EGG_generate's frame 2 east");
assert.deepEqual(u6TwoPartRearRuntime(1, true), { frame: 5, dx: 0, dy: 1 }, "its second head faces back");

// C_1E0F_0664: facing turns, legs alternate, the rear follows.
const open = () => false;
assert.deepEqual(u6TwoPartStepRuntime({ frame: 6, rearFrame: 14, x: 9, y: 10, dir: 6, sideBlocked: open }), { frame: 7, rear: { frame: 15, x: 10, y: 10 } });
assert.deepEqual(u6TwoPartStepRuntime({ frame: 7, rearFrame: 15, x: 9, y: 9, dir: 0, sideBlocked: open }), { frame: 0, rear: { frame: 8, x: 9, y: 10 } });
// A diagonal keeps the facing MACRO_A gives, unless the cell beside it is impassable.
assert.equal(u6TwoPartStepRuntime({ frame: 2, rearFrame: 10, x: 9, y: 9, dir: 7, sideBlocked: open }).frame, 7, "east to north-west turns west");
assert.equal(u6TwoPartStepRuntime({ frame: 2, rearFrame: 10, x: 9, y: 9, dir: 7, sideBlocked: (x, y) => x === 10 && y === 9 }).frame, 1,
  "with the cell it left to the east blocked, it faces north");

function horse(over: Partial<U6CreatureActorRuntime> = {}): U6CreatureActorRuntime {
  return { type: U6_OBJ_HORSE, frame: 6, x: 10, y: 10, z: 0, mode: U6_AI.GRAZE, comMode: U6_AI.GRAZE, points: 27, dex: 27, hp: 60, level: 2, alignment: 0, direction: 0, walking: false, ...over };
}
function playerAt(x: number, y: number, over: Partial<U6SeenActorRuntime> = {}): U6SeenActorRuntime {
  return { key: "p1", x, y, mode: U6_AI.COMMAND, alignment: U6_ALIGNMENT.GOOD, fightable: true, might: 30, ...over };
}
function world(rand: (lo: number, hi: number) => number, over: Partial<U6CreatureWorldRuntime> = {}): U6CreatureWorldRuntime {
  return {
    rand,
    canStep: () => true,
    terrainPoints: () => 5,
    sideBlocked: () => false,
    player: () => ({ x: 12, y: 10 }),
    party: () => [],
    seen: () => [],
    pickWeapon: () => ({ index: -1, type: U6_OBJ_HORSE, range: 1, loaded: true }),
    missileReaches: () => true,
    strike: () => assert.fail("no blow"),
    seatFacing: () => null,
    quake: () => undefined,
    doorway: () => undefined,
    arrestee: () => null,
    caught: () => undefined,
    underground: () => assert.fail("none dragged under"),
    vine: () => assert.fail("no vine grows"),
    formation: () => ({ area: { x: 0, y: 0 }, party: { x: 12, y: 10 }, enemies: { x: 10, y: 10 }, enemyCount: 0, leader: null, left: null, right: null, actors: [] }),
    actorAt: () => false,
    ...over
  };
}

// A silver serpent: EGG_generate coils its body on its cell and the three south and west; the last piece is a tail.
{
  const piece = (x: number, y: number, frame: number) => ({ x, y, frame });
  const body = u6SerpentBodyRuntime(10, 10, 8);
  assert.deepEqual(body, [
    piece(10, 11, 0xd), piece(9, 11, 0xa), piece(9, 10, 0xb), piece(10, 10, 0xc),
    piece(10, 11, 0xd), piece(9, 11, 0xa), piece(9, 10, 0xb), piece(10, 10, 0xc), piece(10, 11, 1)
  ]);
  // C_1184_0CBE: north, the tail comes to the old head's cell as a straight piece, the piece before it a tail.
  const head = { x: 10, y: 9, frame: 0, body };
  u6SerpentMoveRuntime(head, 10, 10);
  assert.equal(head.frame, 0);
  assert.deepEqual(head.body, [
    piece(10, 10, 8), piece(10, 11, 0xd), piece(9, 11, 0xa), piece(9, 10, 0xb), piece(10, 10, 0xc),
    piece(10, 11, 0xd), piece(9, 11, 0xa), piece(9, 10, 0xb), piece(10, 10, 7)
  ]);
  // Then east: it faces east, a curve joins its old cell to the neck, and the next tail faces south.
  head.x = 11;
  u6SerpentMoveRuntime(head, 10, 9);
  assert.equal(head.frame, 2);
  assert.deepEqual(head.body.slice(0, 2), [piece(10, 9, 0xb), piece(10, 10, 8)]);
  assert.deepEqual(head.body[8], piece(9, 10, 5));
  // One of a single piece: it follows as a tail facing the head.
  const short = { x: 11, y: 10, frame: 0, body: u6SerpentBodyRuntime(10, 10, 0) };
  assert.deepEqual(short.body, [piece(10, 11, 1)]);
  u6SerpentMoveRuntime(short, 10, 10);
  assert.deepEqual([short.frame, short.body], [2, [piece(10, 10, 3)]]);
  // MoveObj: one cell straight, not back the way it faces.
  assert.equal(u6SerpentMayMoveRuntime(0, 0, -1), true);
  assert.equal(u6SerpentMayMoveRuntime(0, 1, 0), true);
  assert.equal(u6SerpentMayMoveRuntime(0, 0, 1), false, "facing north, not south");
  assert.equal(u6SerpentMayMoveRuntime(0, 1, -1), false);
  // Grazing, it steps west from (10, 10): the tail follows.
  const s = horse({ type: 0x19d, frame: 0, body: u6SerpentBodyRuntime(10, 10, 2) });
  u6CreatureActRuntime(s, world(scripted([0, 3]).rand));
  assert.deepEqual([s.x, s.y, s.frame, s.body?.[0]], [9, 10, 6, piece(10, 10, 0x0c)]);
}

// Grazing: one in eight it steps, paying for the cell it leaves.
{
  // MoveObj closes a corpser that has struck.
  const corpser = horse({ type: 0x165, frame: 1 });
  u6CreatureActRuntime(corpser, world(scripted([0, 3]).rand));
  assert.deepEqual([corpser.x, corpser.frame], [9, 0]);
}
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
  u6CreatureActRuntime(h, world(scripted([0]).rand, { seen: () => [playerAt(12, 10)] }));
  assert.deepEqual([h.x, h.y, h.points], [9, 10, 22]);
  const stuck = horse({ mode: U6_AI.SHY });
  u6CreatureActRuntime(stuck, world(scripted([0, 1]).rand, { canStep: () => false, seen: () => [playerAt(12, 10)] }));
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
{
  // The paralyzed (0x02) and the sleeping (0x04) are passed over.
  const held = horse({ points: 0, status: 0x02 });
  const sleeper = horse({ points: 0, status: 0x04 });
  const acted = u6CreatureRoundRuntime([held, sleeper], world(() => 5), () => true);
  assert.equal(acted.size, 0);
}
{
  // C_1E0F_4E0A: one following, out of the party (a cow's egg holds one), is passed over with its points.
  const follower = horse({ points: 0, mode: U6_AI.FOLLOW, comMode: U6_AI.FOLLOW });
  const acted = u6CreatureRoundRuntime([follower], world(() => 5), () => true);
  assert.equal(acted.size, 0);
  assert.equal(follower.points, follower.dex);
}
{
  // C_1E0F_0FA9: one dragged under spends its turn below unless regurgitated, then acts.
  const held = horse({ points: 0, draggedUnder: true });
  let rolls = 0;
  const acted = u6CreatureRoundRuntime([held], world(() => 5, { underground: () => { rolls += 1; return true; } }), () => true);
  assert.equal(rolls, 1, "one roll, and its points are gone");
  assert.equal(acted.has(held), true);
  assert.equal(held.points, 0);
  const freed = horse({ points: 0, draggedUnder: true });
  u6CreatureRoundRuntime([freed], world(() => 5, { underground: (c) => { delete c.draggedUnder; return false; } }), () => true);
  assert.equal(freed.points, -3, "regurgitated, it takes its turn");
}

// A walker's legs: 1, 0 or 2, then 1 again, as IsWalking alternates; a seat sits it down.
{
  let at = { frame: 0, walking: true };
  const poses: number[] = [];
  for (let i = 0; i < 5; i += 1) {
    at = u6WalkerStepFrameRuntime({ ...at, dir: 2, seat: null });
    poses.push(at.frame);
  }
  assert.deepEqual(poses, [5, 6, 5, 4, 5], "facing east (1 × 4): 1, 2, 1, 0, 1");
  assert.deepEqual(u6WalkerStepFrameRuntime({ frame: 5, walking: true, dir: 2, seat: 3 }), { frame: 15, walking: true });
  assert.equal(u6WalkerStepFrameRuntime({ frame: 4, walking: false, dir: 1, seat: null }).frame >> 2, 1, "a diagonal keeps a facing beside it");
}

// The other creatures' frames as they step (C_1E0F_0664).
{
  const open = () => false;
  const roll = (n: number) => () => n;
  const turn = (type: number, frame: number, dir: number, walking = false, sideBlocked: (x: number, y: number) => boolean = open) =>
    u6CreatureTurnFrameRuntime({ type, frame, walking, dir, x: 9, y: 9, rand: roll(2), sideBlocked });
  // A two-frame facer (a wolf): the pose flips and the facing turns.
  assert.deepEqual(turn(0x15f, 0, 2), { frame: 3, walking: false });
  assert.deepEqual(turn(0x15f, 3, 2), { frame: 2, walking: false });
  assert.equal(turn(0x15f, 2, 7)?.frame, 7, "east to north-west turns west");
  assert.equal(turn(0x15f, 2, 7, false, (x, y) => x === 10 && y === 9)?.frame, 1, "west blocked: it faces north");
  // OBJ_16B: three frames a facing.
  let at = { frame: 3, walking: true };
  const poses: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    at = turn(0x16b, at.frame, 2, at.walking) ?? at;
    poses.push(at.frame);
  }
  assert.deepEqual(poses, [4, 5, 4, 3], "facing east (1 × 3): 1, 2, 1, 0");
  // OBJ_16A: twelve frames a facing, its poses 7, 11, 7, 3.
  at = { frame: 12 + 3, walking: true };
  poses.length = 0;
  for (let i = 0; i < 4; i += 1) {
    at = turn(0x16a, at.frame, 2, at.walking) ?? at;
    poses.push(at.frame);
  }
  assert.deepEqual(poses, [19, 23, 19, 15]);
  assert.deepEqual(turn(0x164, 0, 4), { frame: 2, walking: false }, "a bird takes a random frame");
  assert.deepEqual(turn(0x162, 0, 6), { frame: 3, walking: false }, "a mouse's frame is its facing");
  assert.deepEqual(turn(0x1a8, 0, 4), { frame: 7 + 16, walking: false, quake: 2 }, "a cyclops' pose flips 7, 3, and the ground shakes");
  assert.deepEqual(turn(0x1a8, 23, 4), { frame: 3 + 16, walking: false, quake: 2 });
  assert.equal(turn(0x175, 0, 2), null, "a wisp has one look");
  // A dragon's body takes dir & 6, a diagonal its way before; its parts are left alone.
  assert.deepEqual(turn(0x19b, 1, 3), { frame: 2, walking: false });
  assert.deepEqual(turn(0x19b, 2, 7), { frame: 6, walking: false }, "no MACRO_A: north-west from east faces west");
  assert.equal(turn(0x19b, 8, 2), null);
}

// A dragon's parts (D_17CE): north, east, south, west of the body, framed by its facing.
assert.deepEqual(u6DragonPartsRuntime(0), [
  { frame: 0x08, dx: 0, dy: -1 }, { frame: 0x20, dx: 1, dy: 0 }, { frame: 0x10, dx: 0, dy: 1 }, { frame: 0x18, dx: -1, dy: 0 }
], "EGG_generate's head, right wing, tail and left wing for one born facing north");
assert.deepEqual(u6DragonPartsRuntime(5).map((p) => p.frame), [0x14, 0x1c, 0x0c, 0x24], "facing south: the head is south");

function guard(over: Partial<U6CreatureActorRuntime> = {}): U6CreatureActorRuntime {
  return horse({ type: U6_OBJ_GUARD, frame: 0, mode: U6_AI.AI_0F, direction: 2, ...over });
}

// Born on watch: AI_0F faces east, AI_10 north.
assert.equal(u6BornDirectionRuntime(U6_AI.AI_0F, 0), 2);
assert.equal(u6BornDirectionRuntime(U6_AI.AI_10, 6), 0);
assert.equal(u6BornDirectionRuntime(U6_AI.GRAZE, 6), 6);

// On watch: half the time it stands; otherwise on the way it went, or back.
{
  const g = guard();
  u6CreatureActRuntime(g, world(scripted([1]).rand));
  assert.deepEqual([g.x, g.y, g.direction, g.frame, g.points], [11, 10, 2, 5, 22]);
  const rests = guard();
  u6CreatureActRuntime(rests, world(scripted([0]).rand));
  assert.deepEqual([rests.x, rests.points], [10, 22]);
  const wall = guard();
  u6CreatureActRuntime(wall, world(scripted([1]).rand, { canStep: (_a, x) => x < 10 }));
  assert.deepEqual([wall.x, wall.direction, wall.frame >> 2, wall.points], [9, 6, 3, 22], "it turns back, paying only for the step it took");
}

// Arrest: towards the one it is after; caught when seen and beside them.
{
  const g = guard({ mode: U6_AI.ARREST });
  let caught = 0;
  // TryMoveTo rolls which way to go across when it need not (dy 0).
  u6CreatureActRuntime(g, world(scripted([0]).rand, {
    arrestee: () => ({ x: 12, y: 10, seen: true }),
    caught: () => { caught += 1; }
  }));
  assert.deepEqual([g.x, g.mode, caught], [11, U6_AI.FINDPATH, 1]);
  const blind = guard({ mode: U6_AI.ARREST });
  u6CreatureActRuntime(blind, world(scripted([0]).rand, { arrestee: () => ({ x: 12, y: 10, seen: false }), caught: () => assert.fail("not seen") }));
  assert.deepEqual([blind.x, blind.mode], [11, U6_AI.ARREST], "unseen, it still closes in");
  // At a squared distance of exactly 50 (7, 1) a roll says whether it counts; it is not beside them either way.
  const far = guard({ mode: U6_AI.ARREST });
  const { rand, asked } = scripted([1, 1]);
  assert.equal(u6ArrestStepRuntime(far, world(rand, { arrestee: () => ({ x: 17, y: 11, seen: true }) })), false);
  assert.deepEqual(asked[0], [0, 1]);
}

// Fear: away from anyone near; a good one goes to the player.
{
  const good = horse({ mode: U6_AI.FEAR, alignment: U6_ALIGNMENT.GOOD });
  u6CreatureActRuntime(good, world(scripted([0, 1]).rand, { player: () => ({ x: 14, y: 10 }), seen: () => [playerAt(14, 10)] }));
  assert.deepEqual([good.x, good.y], [11, 10]);
}

// COMBAT_pickOpponent: alignment decides who counts, outside the modes that flee.
{
  const npc = playerAt(11, 10, { key: "npc", alignment: U6_ALIGNMENT.EVIL, fightable: false });
  const chaotic = playerAt(11, 11, { key: "c", alignment: U6_ALIGNMENT.CHAOTIC });
  const good = playerAt(13, 10);
  const evil = playerAt(14, 10, { key: "e", alignment: U6_ALIGNMENT.EVIL });
  const pick = (mode: number, alignment: number, seen: U6SeenActorRuntime[]) =>
    u6PickOpponentRuntime(horse({ mode, alignment }), world(() => assert.fail("no tie"), { seen: () => seen }))?.key ?? null;
  assert.equal(pick(U6_AI.ASSAULT, U6_ALIGNMENT.CHAOTIC, [npc, chaotic, good]), "p1", "the chaotic spare the chaotic");
  assert.equal(pick(U6_AI.ASSAULT, U6_ALIGNMENT.NEUTRAL, [good]), null, "the neutral fight no one");
  assert.equal(pick(U6_AI.VIGILANTE, U6_ALIGNMENT.NEUTRAL, [evil, good]), "p1", "a vigilante fights the good");
  assert.equal(pick(U6_AI.ASSAULT, U6_ALIGNMENT.EVIL, [evil, good]), "p1");
  assert.equal(pick(U6_AI.ASSAULT, U6_ALIGNMENT.GOOD, [good, evil]), "e");
  assert.equal(pick(U6_AI.FEAR, U6_ALIGNMENT.NEUTRAL, [npc, good]), "npc", "one fleeing flees anyone");
  assert.equal(pick(U6_AI.ASSAULT, U6_ALIGNMENT.EVIL, [playerAt(19, 10)]), null, "beyond eight no one counts");
  const { rand, asked } = scripted([1]);
  const tied = u6PickOpponentRuntime(horse({ mode: U6_AI.ASSAULT, alignment: U6_ALIGNMENT.EVIL }),
    world(rand, { seen: () => [good, playerAt(7, 10, { key: "p2" })] }));
  assert.deepEqual([tied?.key, asked], ["p2", [[0, 1]]], "a tie is rolled for");
}

// COMBAT_AI_Assault: a blow when the way is clear, for ten; the creature turns to face its foe.
{
  const guard = (over: Partial<U6CreatureActorRuntime> = {}) =>
    horse({ type: U6_OBJ_GUARD, frame: 0, mode: U6_AI.ASSAULT, alignment: U6_ALIGNMENT.EVIL, points: 20, dex: 20, ...over });
  const crossbow: U6CreatureWeaponRuntime = { index: 0, type: 0x02a, range: 7, loaded: true };
  const struck: Array<[string, number]> = [];
  const g = guard({ leader: "p1" });
  u6CreatureActRuntime(g, world(() => assert.fail("no roll"), {
    seen: () => [playerAt(15, 12)],
    pickWeapon: () => crossbow,
    strike: (actor, opponent, weapon) => { struck.push([opponent.key, weapon.index]); assert.equal(actor.direction, 2); }
  }));
  assert.deepEqual(struck, [["p1", 0]]);
  assert.deepEqual([g.points, g.direction, g.frame, g.leader], [10, 2, u6WalkerStepFrameRuntime({ frame: 0, walking: false, dir: 2, seat: null }).frame, null],
    "facing east; Leader is itself again after the action");

  const empty = guard();
  u6CreatureActRuntime(empty, world(() => assert.fail("no roll"), { seen: () => [playerAt(15, 12)], pickWeapon: () => ({ ...crossbow, loaded: false }) }));
  assert.deepEqual([empty.points, empty.frame], [10, 0], "with no bolts it does nothing, for ten");

  // In reach, but no clear way: a step to one side of the line between them.
  const blocked = guard();
  u6CreatureActRuntime(blocked, world(scripted([1, 0]).rand, {
    seen: () => [playerAt(13, 10)], pickWeapon: () => crossbow, missileReaches: () => false
  }));
  assert.deepEqual([blocked.x, blocked.y], [10, 11], "rand 1: towards (x - dy, dx + y) = (10, 13)");

  // Out of reach: after them.
  const fist = guard();
  u6CreatureActRuntime(fist, world(scripted([0]).rand, {
    seen: () => [playerAt(13, 10)], pickWeapon: () => ({ index: -1, type: U6_OBJ_GUARD, range: 1, loaded: true })
  }));
  assert.deepEqual([fist.x, fist.y, fist.points], [11, 10, 15]);

  // No opponent: it wanders.
  const idle = guard({ alignment: U6_ALIGNMENT.NEUTRAL });
  u6CreatureActRuntime(idle, world(scripted([3]).rand, { seen: () => [playerAt(11, 10)] }));
  assert.deepEqual([idle.x, idle.points], [10, 15]);
}

// Fear: one that cannot get away turns on its foe.
{
  const struck: string[] = [];
  const h = horse({ mode: U6_AI.FEAR, alignment: U6_ALIGNMENT.CHAOTIC });
  u6CreatureActRuntime(h, world(scripted([0, 1]).rand, {
    canStep: () => false, seen: () => [playerAt(11, 10)], strike: (_a, o) => { struck.push(o.key); }
  }));
  assert.deepEqual(struck, ["p1"]);
  assert.equal(h.points, 17, "the failed flight is given back; the blow costs ten");
}

// Like and Unfriendly: by the party, to the player or into assault; otherwise ten away or a rest.
{
  const near = { party: () => [{ x: 12, y: 10 }], player: () => ({ x: 12, y: 10 }) };
  const liking = horse({ mode: U6_AI.LIKE });
  u6CreatureActRuntime(liking, world(scripted([0, 0]).rand, near));
  assert.deepEqual([liking.x, liking.points], [11, 22], "rand(0, 1) 0: a step to the player");
  const roaming = horse({ mode: U6_AI.LIKE });
  // Not by the party: rand(0, 1) 1 roams; 0 picks y; 1 makes it +10; TryMoveTo (10, 20): h_dir rolled, then 10 of 10 goes down.
  u6CreatureActRuntime(roaming, world(scripted([1, 0, 1, 0, 10]).rand));
  assert.deepEqual([roaming.x, roaming.y], [10, 11]);
  const resting = horse({ mode: U6_AI.LIKE });
  u6CreatureActRuntime(resting, world(scripted([1, 0]).rand, near));
  assert.deepEqual([resting.x, resting.points], [10, 22], "by the party, rand 1, then 0 rests");

  const struck: string[] = [];
  const hostile = horse({ mode: U6_AI.UNFRIENDLY, alignment: U6_ALIGNMENT.EVIL });
  u6CreatureActRuntime(hostile, world(scripted([0]).rand, {
    ...near, seen: () => [playerAt(11, 10)], strike: (_a, o) => { struck.push(o.key); }
  }));
  assert.deepEqual([hostile.mode, struck, hostile.points], [U6_AI.ASSAULT, ["p1"], 17]);
  const calm = horse({ mode: U6_AI.UNFRIENDLY, alignment: U6_ALIGNMENT.EVIL });
  u6CreatureActRuntime(calm, world(scripted([1, 0]).rand, near));
  assert.deepEqual([calm.mode, calm.x, calm.points], [U6_AI.UNFRIENDLY, 10, 22], "seven in eight it is left alone");
}

// Retreat: away from anyone within eight; one turn in four a point back, and its own mode once out of the critical quarter.
{
  const seen = { seen: () => [playerAt(15, 10)] };
  // TryMoveTo (5, 10): v_dir rolled, then the far roll (1 of 5: across first), then the healing roll.
  const h = horse({ mode: U6_AI.RETREAT, hp: 14 });
  u6CreatureActRuntime(h, world(scripted([0, 1, 0]).rand, seen));
  assert.deepEqual([h.x, h.points, h.hp, h.mode], [9, 22, 15, U6_AI.GRAZE], "15 of 60 is out of the critical quarter");
  const weak = horse({ mode: U6_AI.RETREAT, hp: 13 });
  u6CreatureActRuntime(weak, world(scripted([0, 1, 0]).rand, seen));
  assert.deepEqual([weak.hp, weak.mode], [14, U6_AI.RETREAT]);
  const unlucky = horse({ mode: U6_AI.RETREAT, hp: 14 });
  u6CreatureActRuntime(unlucky, world(scripted([0, 1, 1]).rand, seen));
  assert.deepEqual([unlucky.hp, unlucky.mode], [14, U6_AI.RETREAT]);
  const shy = horse({ mode: U6_AI.SHY, alignment: U6_ALIGNMENT.CHAOTIC });
  u6CreatureActRuntime(shy, world(scripted([5]).rand, seen));
  assert.deepEqual([shy.x, shy.points], [10, 22], "a shy one five away only wanders");
  const alone = horse({ mode: U6_AI.RETREAT, hp: 1 });
  u6CreatureActRuntime(alone, world(scripted([5]).rand));
  assert.deepEqual([alone.hp, alone.mode], [1, U6_AI.RETREAT], "with no one to flee it wanders and does not heal");
}

// Talk (TalkDriver): no response from one arresting or evil; "Funny" from one with no conversation.
{
  const talkTo = (type: number, mode: number, alignment: number) => u6CreatureTalkRefusalRuntime({ type, mode, alignment });
  assert.equal(talkTo(U6_OBJ_GUARD, U6_AI.AI_10, U6_ALIGNMENT.NEUTRAL), null);
  assert.deepEqual(talkTo(U6_OBJ_GUARD, U6_AI.ARREST, U6_ALIGNMENT.NEUTRAL), ["", "No response"]);
  assert.deepEqual(talkTo(U6_OBJ_GUARD, U6_AI.AI_10, U6_ALIGNMENT.EVIL), ["", "No response"]);
  assert.deepEqual(talkTo(0x1ae, U6_AI.GRAZE, U6_ALIGNMENT.GOOD), ["Funny, no response."]);
  assert.deepEqual(talkTo(0x16a, 0, U6_ALIGNMENT.NEUTRAL), ["Funny, no response."]);
}


// A berserker goes for the mightiest it takes on within eight, and always spends five more.
{
  const struck: string[] = [];
  const weak = playerAt(11, 10, { key: "weak", might: 20 });
  const strong = playerAt(10, 11, { key: "strong", might: 50 });
  const far = playerAt(19, 10, { key: "far", might: 90 });
  const friend = playerAt(9, 10, { key: "friend", might: 99, alignment: U6_ALIGNMENT.EVIL });
  const b = horse({ mode: U6_AI.BERSEK, alignment: U6_ALIGNMENT.EVIL });
  u6BersekRuntime(b, world(scripted([]).rand, { seen: () => [weak, friend, far, strong], strike: (_a, o) => { struck.push(o.key); } }));
  assert.deepEqual(struck, ["strong"]);
  assert.equal(b.points, 27 - 10 - 5);
  // Out of reach it goes after them, paying for the cell it leaves, then five.
  const c = horse({ mode: U6_AI.BERSEK, alignment: U6_ALIGNMENT.EVIL });
  u6BersekRuntime(c, world(scripted([0, 1]).rand, { seen: () => [playerAt(14, 10)] }));
  assert.deepEqual([c.x, c.points], [11, 27 - 5 - 5]);
  // A NEUTRAL berserker takes on anyone it may fight.
  const n = horse({ mode: U6_AI.BERSEK, alignment: U6_ALIGNMENT.NEUTRAL });
  const hits: string[] = [];
  u6BersekRuntime(n, world(scripted([]).rand, { seen: () => [friend, weak], strike: (_a, o) => { hits.push(o.key); } }));
  assert.deepEqual(hits, ["friend"]);
}

// One immobile tries sixteen cells within four for a foe it sees; a NEUTRAL one never strikes.
{
  const struck: string[] = [];
  const r = horse({ type: 0x15b, mode: U6_AI.IMMOBILE, alignment: U6_ALIGNMENT.EVIL });
  // Two misses, then (11, 10): x 10 + 5 - 4, y 10 + 4 - 4.
  u6ImmobileRuntime(r, world(scripted([0, 0, 8, 8, 5, 4]).rand, {
    seen: () => [playerAt(11, 10)], strike: (_a, o) => { struck.push(o.key); }
  }));
  assert.deepEqual([struck, r.points, r.x], [["p1"], 17, 10]);
  const out = horse({ type: 0x15b, mode: U6_AI.IMMOBILE, alignment: U6_ALIGNMENT.EVIL });
  u6ImmobileRuntime(out, world(scripted([8, 4]).rand, { seen: () => [playerAt(14, 10)] }));
  assert.equal(out.points, 17, "out of its weapon's reach it does not strike, but spends ten");
  const neutral = horse({ type: 0x15b, mode: U6_AI.IMMOBILE, alignment: U6_ALIGNMENT.NEUTRAL });
  u6ImmobileRuntime(neutral, world(scripted([]).rand, { seen: () => [playerAt(11, 10)] }));
  assert.equal(neutral.points, 22);
}

// C_1E0F_4746: the centres, the enemies within 24 (one in retreat only within 5), the front line's leader and ends.
{
  const foe = (x: number, y: number, mode: number, alignment: number = U6_ALIGNMENT.EVIL) => ({ x, y, mode, alignment });
  const leader = foe(16, 12, U6_AI.FRONT);
  const leftEnd = foe(16, 8, U6_AI.FRONT);
  const f = u6FormationRuntime({
    player: { x: 10, y: 10, facingDx: 1, facingDy: 0 }, area: { x: 0, y: 0 }, party: [{ x: 10, y: 10 }],
    actors: [foe(16, 10, U6_AI.ASSAULT), leader, leftEnd, foe(12, 12, U6_AI.FRONT, U6_ALIGNMENT.NEUTRAL), foe(20, 10, U6_AI.RETREAT), foe(34, 10, U6_AI.ASSAULT)]
  });
  assert.deepEqual([f.party, f.enemies, f.enemyCount], [{ x: 10, y: 10 }, { x: 16, y: 10 }, 3]);
  assert.equal(f.leader, leader, "the first in the front line leads");
  assert.equal(f.right, leader, "the end farthest right of the axis");
  assert.equal(f.left, leftEnd, "the end farthest left of the axis");
  const none = u6FormationRuntime({ player: { x: 10, y: 10, facingDx: 0, facingDy: -3 }, area: { x: 0, y: 0 }, party: [{ x: 10, y: 10 }], actors: [] });
  assert.deepEqual([none.enemies, none.enemyCount, none.leader], [{ x: 10, y: 9 }, 0, null], "with no enemies, the cell the player faces");
  const onTop = u6FormationRuntime({
    player: { x: 10, y: 10, facingDx: 1, facingDy: 0 }, area: { x: 0, y: 0 }, party: [{ x: 10, y: 10 }],
    actors: [foe(9, 10, U6_AI.ASSAULT), foe(11, 10, U6_AI.ASSAULT)]
  });
  assert.deepEqual(onTop.enemies, { x: 11, y: 10 }, "centres that meet are drawn apart the way the player faces");
}

function lines(over: Partial<U6FormationRuntime<U6CreatureActorRuntime>> = {}): U6FormationRuntime<U6CreatureActorRuntime> {
  return { area: { x: 0, y: 0 }, party: { x: 10, y: 10 }, enemies: { x: 16, y: 10 }, enemyCount: 1, leader: null, left: null, right: null, actors: [], ...over };
}

// COMBAT_AI_Front: to its place beside the leader, past whoever stands there; in place, the leader sometimes makes for the centre.
{
  const leader = horse({ x: 14, y: 10, mode: U6_AI.FRONT });
  const f = horse({ x: 12, y: 13, mode: U6_AI.FRONT });
  // The leader's cell is taken, so (14, 11), the side of the axis it stands on; the diagonal tie goes across first.
  u6FrontRuntime(f, world(scripted([0]).rand, { formation: () => lines({ leader }), actorAt: (x, y) => x === 14 && y === 10 }));
  assert.deepEqual([f.x, f.y, f.points], [13, 13, 22]);
  const lead = horse({ x: 12, y: 10, mode: U6_AI.FRONT });
  u6FrontRuntime(lead, world(scripted([0, 0, 0]).rand, { formation: () => lines({ leader: lead }) }));
  assert.deepEqual([lead.x, lead.points], [11, 22], "on the axis, one in eight, the leader goes to the centre");
  const far = horse({ x: 30, y: 10, mode: U6_AI.FRONT });
  u6FrontRuntime(far, world(scripted([0]).rand, { formation: () => lines({ leader: far }) }));
  assert.deepEqual([far.x, far.points], [30, 22], "eight or more from the centre it stands");
  const calm = horse({ mode: U6_AI.FRONT });
  u6FrontRuntime(calm, world(scripted([]).rand, { formation: () => lines({ enemyCount: 0 }) }));
  assert.deepEqual([calm.x, calm.points], [10, 17], "with no enemies it spends five, then, near the centre, assaults");
}

// COMBAT_AI_Rear: back along the axis while level with the front line; behind it, in past its ends.
{
  const front = horse({ x: 14, y: 10, mode: U6_AI.FRONT });
  const ahead = horse({ x: 12, y: 10, mode: U6_AI.REAR });
  u6RearRuntime(ahead, world(scripted([0, 1]).rand, { formation: () => lines({ actors: [front, ahead] }) }));
  assert.deepEqual([ahead.x, ahead.points], [13, 22], "nearer the party than the line, it falls back");
  const behind = horse({ x: 17, y: 12, mode: U6_AI.REAR });
  u6RearRuntime(behind, world(scripted([0, 1]).rand, { formation: () => lines({ actors: [front, behind], right: front }) }));
  assert.deepEqual([behind.x, behind.y, behind.points], [17, 11, 22], "outside the line's end, it steps in");
  const calm = horse({ mode: U6_AI.REAR });
  u6RearRuntime(calm, world(scripted([]).rand, { formation: () => lines({ enemyCount: 0 }) }));
  assert.equal(calm.points, 22);
}

// COMBAT_AI_Flank: for the foe farthest out on its side, round to that foe's outer side; in reach it strikes.
{
  const flankWorld = (rand: number[], seen: U6SeenActorRuntime[], over: Partial<U6CreatureWorldRuntime> = {}) =>
    world(scripted(rand).rand, { formation: () => lines(), player: () => ({ x: 10, y: 10 }), seen: () => seen, ...over });
  const inner = playerAt(15, 12, { key: "inner", alignment: U6_ALIGNMENT.EVIL });
  const outer = playerAt(15, 14, { key: "outer", alignment: U6_ALIGNMENT.EVIL });
  const friend = playerAt(15, 16, { key: "friend", alignment: U6_ALIGNMENT.GOOD });
  const fleeing = playerAt(16, 16, { key: "fleeing", alignment: U6_ALIGNMENT.EVIL, mode: U6_AI.RETREAT });
  const neutral = playerAt(14, 17, { key: "neutral", alignment: U6_ALIGNMENT.NEUTRAL });
  const f = horse({ x: 13, y: 13, mode: U6_AI.FLANK, alignment: U6_ALIGNMENT.GOOD });
  // Below the axis, so it goes for (15, 14) and makes for (15, 15).
  u6FlankRuntime(f, flankWorld([0], [inner, friend, fleeing, neutral, outer]));
  assert.deepEqual([f.x, f.y, f.points], [14, 13, 22]);
  const struck: string[] = [];
  const s = horse({ x: 13, y: 13, mode: U6_AI.FLANK, alignment: U6_ALIGNMENT.GOOD });
  u6FlankRuntime(s, flankWorld([], [playerAt(14, 14, { key: "near", alignment: U6_ALIGNMENT.EVIL })], { strike: (_a, o) => { struck.push(o.key); } }));
  assert.deepEqual([struck, s.points], [["near"], 17]);
  const idle = horse({ x: 13, y: 13, mode: U6_AI.FLANK, alignment: U6_ALIGNMENT.GOOD });
  u6FlankRuntime(idle, flankWorld([1], [friend]));
  assert.deepEqual([idle.x, idle.points], [13, 22], "with no foe it wanders");
  const away = horse({ x: 20, y: 13, mode: U6_AI.FLANK, alignment: U6_ALIGNMENT.GOOD });
  u6FlankRuntime(away, flankWorld([], [outer]));
  assert.deepEqual([away.x, away.points], [20, 22], "more than seven from the player it stands");
}

// A tangle vine (EGG_generate): four ends about the pod, facing out, frame 1 north and south, 0 east and west.
assert.deepEqual(u6TangleVineEndsRuntime(10, 10), [
  { x: 10, y: 9, direction: 0, frame: 1 }, { x: 11, y: 10, direction: 2, frame: 0 },
  { x: 10, y: 11, direction: 4, frame: 1 }, { x: 9, y: 10, direction: 6, frame: 0 }
]);

// COMBAT_AI_Tangle (C_2337_44F6) and __TryGrowVine (C_2337_43D2).
{
  const end = (over: Partial<U6CreatureActorRuntime> = {}) =>
    horse({ type: U6_OBJ_TANGLE_VINE, frame: 1, mode: U6_AI.TANGLE, comMode: U6_AI.TANGLE, alignment: U6_ALIGNMENT.CHAOTIC, points: 20, ...over });
  const laid: Array<[number, number, number]> = [];
  const tangleWorld = (values: number[], foes: U6SeenActorRuntime[], over: Partial<U6CreatureWorldRuntime> = {}) =>
    world(scripted(values).rand, { seen: () => foes, vine: (_a, x, y, frame) => { laid.push([x, y, frame]); return true; }, ...over });

  // Within a step, a coin's toss strikes with the vine itself, for ten.
  const struck: Array<[number, number]> = [];
  const striker = end();
  u6TangleRuntime(striker, tangleWorld([1], [playerAt(11, 10)], { strike: (_a, foe, weapon) => struck.push([foe.x, weapon.type]) }));
  assert.deepEqual([struck, striker.direction, striker.points], [[[11, U6_OBJ_TANGLE_VINE]], 2, 10]);

  // Within four, one time in four it grows the longer way, leaving a piece joining north to east; grown, it
  // goes on to the random growth (here not taken, ending its turn), as the original does.
  const grower = end();
  u6TangleRuntime(grower, tangleWorld([0, 1, 1], [playerAt(13, 11)]));
  assert.deepEqual([grower.x, grower.y, grower.direction, grower.frame, grower.points, laid.splice(0)], [11, 10, 2, 0, 0, [[10, 10, 3]]]);

  // Never back the way it faces: facing east, it grows north instead of west.
  const turned = end({ direction: 2, frame: 0 });
  u6TangleRuntime(turned, tangleWorld([0, 3], [playerAt(7, 10)]));
  assert.deepEqual([turned.x, turned.y, turned.direction, turned.frame, laid.splice(0)], [10, 9, 0, 4, [[10, 10, 5]]]);

  // With no one about, three times in four the turn ends.
  const idle = end();
  u6TangleRuntime(idle, tangleWorld([2], []));
  assert.deepEqual([idle.x, idle.y, idle.points], [10, 10, 0]);

  // One time in four it grows a random way.
  const wanderer = end();
  u6TangleRuntime(wanderer, tangleWorld([0, 1, 2], []));
  assert.deepEqual([wanderer.x, wanderer.y, wanderer.direction, wanderer.frame, laid.splice(0)], [11, 10, 2, 4, [[10, 10, 3]]]);
  // The way it faces is turned about, which is back the way it faces: it does not grow.
  const backwards = end();
  u6TangleRuntime(backwards, tangleWorld([0, 0], []));
  assert.deepEqual([backwards.x, backwards.y, backwards.points, laid.length], [10, 10, 20, 0]);

  // A piece that cannot be laid puts the end back as it was.
  const stuck = end();
  u6TangleRuntime(stuck, tangleWorld([0, 1], [], { vine: () => false }));
  assert.deepEqual([stuck.x, stuck.y, stuck.direction], [10, 10, 0]);
}

console.log("u6_creature_test: ok");
