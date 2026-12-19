import assert from "node:assert/strict";
import { U6_OBJ_AVATAR, U6_OBJ_BLOOD } from "../../common/u6_combat.ts";
import { U6_NPC_STATUS } from "../../common/u6_actor_stats.ts";
import { U6_AI, U6_ALIGNMENT, U6_OBJ_GUARD } from "../../common/u6_creature.ts";
import { createCreatureStoreRuntime, type ServerCreatureRuntime } from "../creature_runtime.ts";
import { U6_VINE_KILLED_TEXT, u6AttackDirRuntime, u6LooseHpCreatureRuntime, u6PlayerBlowRuntime, type MissileCellRuntime, type PlayerBlowRuntime, type U6ObjectTargetRuntime } from "../combat_runtime.ts";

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

const SLIME = 0x177;
const NAMES: Record<number, string> = { [U6_OBJ_GUARD]: "guard", [SLIME]: "slime", [0x07b]: "mirror" };

function creature(type: number, fields: Partial<ServerCreatureRuntime> = {}): ServerCreatureRuntime {
  return {
    id: 0x1000, type, frame: 0, x: 11, y: 10, z: 0, mode: U6_AI.AI_10, comMode: U6_AI.AI_10, points: 0, dex: 20, alignment: U6_ALIGNMENT.NEUTRAL,
    direction: 0, walking: false, str: 30, int: 9, hp: 100, level: 4, egg_key: "e", arrest_of: null, possessions: [], ...fields
  };
}

function setup(target: ServerCreatureRuntime, rolls: number[], fields: Partial<PlayerBlowRuntime> = {}) {
  const store = createCreatureStoreRuntime();
  store.creatures.push(target);
  store.nextId = 0x2000;
  const r = scripted(rolls);
  const blow: PlayerBlowRuntime = {
    attacker: { key: "p1", type: U6_OBJ_AVATAR, x: 10, y: 10, str: 20, dex: 20, int: 20, alignment: U6_ALIGNMENT.GOOD },
    weapon: null, hasAmmunition: false, at: { x: target.x, y: target.y },
    target: { kind: "creature", creature: target }, rand: r.rand,
    nameOf: (type) => NAMES[type] ?? "thing", canStand: () => true, ...fields
  };
  return { store, blow, r };
}

// Bare hands at a guard: hit (17 >= (20 + 30 - 20) / 2), 3 of 4 points; the guard yells, turns, and is barely hurt.
{
  const guard = creature(U6_OBJ_GUARD);
  const { store, blow, r } = setup(guard, [17, 3]);
  const out = u6PlayerBlowRuntime(store, blow);
  assert.ok(out);
  assert.equal(out.text, "Attack with bare hands-guard.\n\n`guard yells for help!\n`guard barely wounded.\n");
  assert.deepEqual(r.asked, [[1, 30], [1, 4]]);
  assert.equal(guard.hp, 97);
  assert.equal(guard.alignment, U6_ALIGNMENT.CHAOTIC);
  assert.equal(guard.mode, U6_AI.ASSAULT);
  assert.deepEqual([out.karmaLoss, out.hueAndCry, out.exp], [5, true, 0]);
  assert.equal(guard.foe_of, "p1", "multiplayer: it holds the grudge against the one who struck it");
  assert.equal(guard.leader ?? null, null, "on watch (AI_10) it takes no Leader");
}

// A blow from beside one in a combat mode makes the attacker its Leader (C_2337_0A4E keeps it from shooting).
{
  const guard = creature(U6_OBJ_GUARD, { mode: U6_AI.ASSAULT, alignment: U6_ALIGNMENT.EVIL });
  const { store, blow } = setup(guard, [17, 3]);
  u6PlayerBlowRuntime(store, blow);
  assert.equal(guard.leader, "p1");
}

// A guard in plate (0x016, 7 points) and a helm (0x003, 3): rand(1, 10) of armour comes off the blow's 4.
{
  const armour = [0x016, 0x003].map((type) => ({ type, frame: 0, qual: 0, quan: 1, equipped: true }));
  const guard = creature(U6_OBJ_GUARD, { possessions: [...armour, { type: 0x058, frame: 0, qual: 0, quan: 30, equipped: false }] });
  const { store, blow, r } = setup(guard, [17, 4, 5]);
  const out = u6PlayerBlowRuntime(store, blow);
  assert.ok(out);
  assert.deepEqual(r.asked, [[1, 30], [1, 4], [1, 10]]);
  assert.equal(out.text, "Attack with bare hands-guard.\n\n`guard grazed.\n");
  assert.equal(guard.hp, 100);
}

// A miss: the text stops after the target; the guard still turns, but none yells, for nothing was hit.
{
  const guard = creature(U6_OBJ_GUARD);
  const { store, blow } = setup(guard, [14]);
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with bare hands-guard.\n\n");
  assert.equal(guard.alignment, U6_ALIGNMENT.NEUTRAL);
  assert.equal(out?.hueAndCry, false);
}

// A dagger hits by DEX ((20 + 30 - 20) / 2 = 15); its 2 points roll 1, which a creature, with no armour, takes whole.
{
  const guard = creature(U6_OBJ_GUARD);
  const armoured = setup(guard, [25, 1], { weapon: { type: 0x026, name: "dagger" } });
  const out = u6PlayerBlowRuntime(armoured.store, armoured.blow);
  assert.equal(out?.text, "Attack with dagger-guard.\n\n`guard yells for help!\n`guard barely wounded.\n");
  assert.equal(guard.hp, 99);
}

// A kill: NEUTRAL, so karma goes twice (LooseHP and the yell); the guard leaves its body and blood.
{
  const guard = creature(U6_OBJ_GUARD, { hp: 3 });
  const { store, blow, r } = setup(guard, [17, 4, 2]);
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with bare hands-guard.\n\n`guard yells for help!\n`guard killed!\n");
  assert.deepEqual(r.asked, [[1, 30], [1, 4], [0, 2]]);
  assert.equal(store.creatures.length, 0);
  assert.deepEqual(store.remains, [
    { id: 0x1000, type: 0x153, frame: 4, x: 11, y: 10, z: 0 },
    { id: 0x2000, type: U6_OBJ_BLOOD, frame: 2, x: 11, y: 10, z: 0 }
  ]);
  assert.deepEqual([out?.karmaLoss, out?.exp], [10, 0]);
}

// A gazer killed vanishes, and lets out insects on its cell (EGG_generate), assaulting.
{
  const gazer = creature(0x163, { hp: 2, egg_key: "g" });
  const store = createCreatureStoreRuntime();
  store.creatures.push(gazer);
  u6LooseHpCreatureRuntime(store, gazer, 5, (lo) => lo, () => true);
  assert.equal(store.remains.length, 0);
  assert.equal(store.creatures.length, 1);
  const [insects] = store.creatures;
  assert.deepEqual([insects.type, insects.x, insects.y, insects.mode, insects.comMode, insects.egg_key], [0x157, gazer.x, gazer.y, U6_AI.ASSAULT, U6_AI.ASSAULT, "g"]);
}

// An EVIL slime killed: experience, no karma; it leaves nothing.
{
  const slime = creature(SLIME, { alignment: U6_ALIGNMENT.EVIL, hp: 2, dex: 6, mode: U6_AI.ASSAULT });
  const { store, blow } = setup(slime, [10, 2]);
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with bare hands-slime.\n\n`slime killed!\n");
  assert.deepEqual([out?.karmaLoss, out?.exp], [0, (6 + 6 + 2 + 0 + 4 + 15) >> 2]);
  assert.deepEqual([store.creatures.length, store.remains.length], [0, 0]);
}

// A slime hurt divides onto the first cell it may stand on; a critical wound sends it off if clever enough.
{
  const slime = creature(SLIME, { alignment: U6_ALIGNMENT.EVIL, hp: 12, dex: 6, level: 1, int: 2, mode: U6_AI.ASSAULT });
  const { store, blow, r } = setup(slime, [10, 3, 0, 0, 2, 1], { canStand: (_c, x, y) => x === 12 && y === 10 });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with bare hands-slime.\n\nSlime divides!\n`slime heavily wounded.\n");
  assert.deepEqual(r.asked, [[1, 30], [1, 4], [0, 2], [0, 2], [0, 2], [0, 2]]);
  assert.equal(store.creatures.length, 2);
  assert.deepEqual([store.creatures[1].x, store.creatures[1].y, store.creatures[1].hp, store.creatures[1].id], [12, 10, 9, 0x2000]);
}

// Out of range: the name, then the line; nothing is rolled.
{
  const guard = creature(U6_OBJ_GUARD, { x: 12 });
  const { store, blow, r } = setup(guard, []);
  assert.equal(u6PlayerBlowRuntime(store, blow)?.text, "Attack with bare hands-guard.\n\nOut of range!\n");
  assert.equal(r.asked.length, 0);
}

// At oneself: "pass."; a bow with no arrows: "Out of arrows!" before the target.
{
  const guard = creature(U6_OBJ_GUARD);
  const self = setup(guard, [], { target: { kind: "self" } });
  assert.equal(u6PlayerBlowRuntime(self.store, self.blow)?.text, "Attack with bare hands-pass.\n");
  const bow = setup(guard, [], { weapon: { type: 0x029, name: "bow" } });
  assert.equal(u6PlayerBlowRuntime(bow.store, bow.blow)?.text, "Attack with bow-Out of arrows!\n");
  // With arrows but no world to fly through, the missile cannot be flown: null, and nothing changes.
  const armed = setup(guard, [], { weapon: { type: 0x029, name: "bow" }, hasAmmunition: true });
  assert.equal(u6PlayerBlowRuntime(armed.store, armed.blow), null);
  assert.equal(guard.alignment, U6_ALIGNMENT.NEUTRAL);
}

// The glass sword always hits for 255, and shatters.
{
  const guard = creature(U6_OBJ_GUARD);
  const { store, blow } = setup(guard, [1], { weapon: { type: 0x030, name: "glass sword" } });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with glass sword-guard.\n\n`guard yells for help!\n`guard killed!\nThy sword hath shattered!\n");
  assert.equal(out?.weaponBroke, true);
}

// Missiles: the world a missile flies through, open but for `walls`, with creatures where `cells` says.
function missileWorld(cells: Record<string, MissileCellRuntime> = {}, walls: string[] = []) {
  return {
    tile: 0x1f0,
    enters: (x: number, y: number) => !walls.includes(`${x},${y}`),
    at: (x: number, y: number): MissileCellRuntime => cells[`${x},${y}`] ?? { kind: "none" }
  };
}
const BOW = { type: 0x029, name: "bow" };

// A bow's hit: the arrow flies after the name, and one is used; then the wound, as in melee.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const { store, blow, r } = setup(guard, [17, 4], { weapon: BOW, hasAmmunition: true, missile: missileWorld() });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with bow-guard.\n\n`guard yells for help!\n`guard barely wounded.\n");
  assert.equal(out?.missileAt, "Attack with bow-guard.\n\n".length);
  assert.deepEqual(out?.missile, { from: { x: 10, y: 10 }, to: { x: 13, y: 10 }, tile: 0x1f0, range: 5 });
  assert.equal(out?.ammunitionUsed, 0x037);
  assert.deepEqual(r.asked, [[1, 30], [1, 10]]);
  assert.equal(guard.hp, 96);
}

// A miss goes astray to a cell about the mark; on empty ground it strikes nothing, and angers no one.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const { store, blow, r } = setup(guard, [1, 2, 1], { weapon: BOW, hasAmmunition: true, missile: missileWorld() });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with bow-guard.\n\n");
  assert.deepEqual(out?.missile?.to, { x: 14, y: 10 });
  assert.deepEqual(r.asked, [[1, 30], [0, 2], [0, 2]]);
  assert.equal(guard.alignment, U6_ALIGNMENT.NEUTRAL);
  assert.equal(out?.ammunitionUsed, 0x037);
}

// Astray onto another creature: tested again, and struck, but only the one selected calls for help.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const other = creature(U6_OBJ_GUARD, { id: 0x1001, x: 13, y: 11 });
  const { store, blow, r } = setup(guard, [1, 1, 2, 20, 2], {
    weapon: BOW, hasAmmunition: true, missile: missileWorld({ "13,11": { kind: "creature", creature: other } })
  });
  store.creatures.push(other);
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with bow-guard.\n\n`guard barely wounded.\n");
  assert.deepEqual(r.asked, [[1, 30], [0, 2], [0, 2], [1, 30], [1, 10]]);
  assert.deepEqual([other.hp, other.alignment, out?.karmaLoss], [98, U6_ALIGNMENT.NEUTRAL, 0]);
}

// A wall stops the arrow short: it comes down there, on what is there, here nothing.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const { store, blow } = setup(guard, [20], { weapon: BOW, hasAmmunition: true, missile: missileWorld({}, ["12,10"]) });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with bow-guard.\n\n");
  assert.deepEqual(out?.missile?.to, { x: 12, y: 10 });
  assert.equal(guard.hp, 100);
}

// A missile coming down on someone the port does not strike yet: null, before anything changes.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const { store, blow } = setup(guard, [1, 1, 1], { weapon: BOW, hasAmmunition: true, missile: missileWorld({ "13,10": { kind: "unported" } }) });
  assert.equal(u6PlayerBlowRuntime(store, blow), null);
}

// A thrown dagger: lost on the creature it strikes; astray, it lands on the last cell it entered.
{
  const guard = creature(U6_OBJ_GUARD, { x: 12 });
  const dagger = { type: 0x026, name: "dagger" };
  const struck = setup(guard, [20, 1], { weapon: dagger, missile: missileWorld() });
  assert.equal(u6PlayerBlowRuntime(struck.store, struck.blow)?.thrownTo, null);
  const astray = setup(creature(U6_OBJ_GUARD, { x: 12 }), [1, 2, 2], { weapon: dagger, missile: missileWorld() });
  assert.deepEqual(u6PlayerBlowRuntime(astray.store, astray.blow)?.thrownTo, { x: 13, y: 11 });
  // Beside the attacker a dagger strikes in hand, thrown nowhere.
  const near = setup(creature(U6_OBJ_GUARD), [20, 1], { weapon: dagger, missile: missileWorld() });
  const melee = u6PlayerBlowRuntime(near.store, near.blow);
  assert.deepEqual([melee?.thrownTo, melee?.missile], [undefined, null]);
}

// A wand's shot: one in a hundred (37) it vanishes, after the flight and before the wound.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const { store, blow, r } = setup(guard, [20, 37, 5], { weapon: { type: 0x04f, name: "wand" }, missile: missileWorld() });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.equal(out?.text, "Attack with wand-guard.\n\nA wand has vanished!\n`guard yells for help!\n`guard barely wounded.\n");
  assert.deepEqual(r.asked, [[1, 30], [1, 100], [1, 30]]);
  assert.equal(out?.weaponBroke, true);
}

// A tangle vine's piece: no attack test, no armour; the end that left it is killed and lies inert.
const piece = (grower: ServerCreatureRuntime | null): U6ObjectTargetRuntime =>
  ({ kind: "object", key: "vine", type: 0x16e, frame: 5, amount: 0, quanType: 0, grower });
{
  const end = creature(0x16e, { mode: U6_AI.TANGLE, comMode: U6_AI.TANGLE, x: 14, y: 12, frame: 3 });
  const { store, blow, r } = setup(end, [2], { at: { x: 11, y: 10 }, target: piece(end) });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.ok(out);
  assert.equal(out.text, `Attack with bare hands-thing.\n\n${U6_VINE_KILLED_TEXT}`);
  assert.deepEqual(r.asked, [[1, 4]]);
  assert.equal(out.exp, 0);
  assert.equal(out.changed, true);
  assert.deepEqual(out.objects, []);
  assert.equal(store.creatures.length, 0);
  assert.deepEqual([end.hp, end.mode], [0, U6_AI.MOTIONLESS]);
  assert.deepEqual(store.remains.map((x) => [x.type, x.x, x.y]), [[0x16e, 14, 12]]);
  // With its grower gone already, a piece still says so.
  const orphan = setup(creature(SLIME), [1], { at: { x: 11, y: 10 }, target: piece(null) });
  assert.equal(u6PlayerBlowRuntime(orphan.store, orphan.blow)?.text, `Attack with bare hands-thing.\n\n${U6_VINE_KILLED_TEXT}`);
  assert.equal(orphan.store.creatures.length, 1);
  // A dagger thrown at a piece flies, untested, kills the end, and lies on the piece's cell.
  const thrown = setup(creature(SLIME), [1], {
    weapon: { type: 0x026, name: "dagger" }, missile: missileWorld(), at: { x: 12, y: 10 }, target: piece(null)
  });
  const flown = u6PlayerBlowRuntime(thrown.store, thrown.blow);
  assert.equal(flown?.text, `Attack with dagger-thing.\n\n${U6_VINE_KILLED_TEXT}`);
  assert.deepEqual(flown?.thrownTo, { x: 12, y: 10 });
}

// LooseHP on an object whose quantity is its hit points: worn down by the blow, or broken at no more.
const thing = (fields: Partial<U6ObjectTargetRuntime> = {}): U6ObjectTargetRuntime =>
  ({ kind: "object", key: "k", type: 0x0fd, frame: 0, amount: 0x0305, quanType: 0, ...fields });
{
  const worn = setup(creature(SLIME), [3], { at: { x: 11, y: 10 }, target: thing() });
  const out = u6PlayerBlowRuntime(worn.store, worn.blow);
  assert.equal(out?.text, "Attack with bare hands-thing.\n\n");
  assert.deepEqual(out?.objects, [{ key: "k", loss: { kind: "damaged", amount: 0x0302 } }]);
  assert.deepEqual(worn.r.asked, [[1, 4]]);
  // Broken: BrokenMsg, then a trap inside springing.
  const broke = setup(creature(SLIME), [3], { at: { x: 11, y: 10 }, target: thing({ amount: 0x0303 }), broken: () => "Acid!\n" });
  const gone = u6PlayerBlowRuntime(broke.store, broke.blow);
  assert.equal(gone?.text, "Attack with bare hands-thing.\n\n`thing broken!\nAcid!\n");
  assert.deepEqual(gone?.objects, [{ key: "k", loss: { kind: "broken", frame: null, karma: 0 } }]);
  // A mirror turns to its broken frame, and costs ten karma.
  const mirror = setup(creature(SLIME), [1], { at: { x: 11, y: 10 }, target: thing({ type: 0x07b, amount: 1 }) });
  const glass = u6PlayerBlowRuntime(mirror.store, mirror.blow);
  assert.equal(glass?.text, "Attack with bare hands-mirror.\n\n`mirror broken!\n");
  assert.deepEqual([glass?.objects[0]?.loss, glass?.karmaLoss], [{ kind: "broken", frame: 2, karma: 10 }, 10]);
  // A counted stack (QuanType) is untouched; the glass sword shatters on it all the same.
  const coins = setup(creature(SLIME), [4], { at: { x: 11, y: 10 }, target: thing({ quanType: 2 }), weapon: { type: 0x030, name: "glass sword" } });
  const struck = u6PlayerBlowRuntime(coins.store, coins.blow);
  assert.equal(struck?.text, "Attack with glass sword-thing.\n\nThy sword hath shattered!\n");
  assert.deepEqual([struck?.objects, struck?.weaponBroke], [[], true]);
}

// The dead's remains are an object of quantity 0 (QualQuan(objNum, 0)): the blow rolls, and LooseHP leaves them be.
{
  const body = setup(creature(SLIME), [3], { at: { x: 11, y: 10 }, target: thing({ key: "remains:7", type: 0x162, amount: 0 }) });
  const out = u6PlayerBlowRuntime(body.store, body.blow);
  assert.deepEqual(body.r.asked, [[1, 4]]);
  assert.deepEqual([out?.objects, out?.exp, out?.karmaLoss], [[], 0, 0]);
}

// An empty cell: named by its tile, or "nothing!" in the void; nothing is struck and nothing rolled.
{
  const grass = setup(creature(SLIME), [], { at: { x: 11, y: 10 }, target: { kind: "cell", name: "grass" } });
  assert.equal(u6PlayerBlowRuntime(grass.store, grass.blow)?.text, "Attack with bare hands-grass.\n\n");
  const voidCell = setup(creature(SLIME), [], { at: { x: 11, y: 10 }, target: { kind: "cell", name: null } });
  assert.equal(u6PlayerBlowRuntime(voidCell.store, voidCell.blow)?.text, "Attack with bare hands-nothing!\n\n");
  const far = setup(creature(SLIME), [], { at: { x: 13, y: 10 }, target: { kind: "cell", name: null } });
  assert.equal(u6PlayerBlowRuntime(far.store, far.blow)?.text, "Attack with bare hands-nothing!\n\nOut of range!\n");
  const object = setup(creature(SLIME), [], { at: { x: 13, y: 10 }, target: thing() });
  assert.equal(u6PlayerBlowRuntime(object.store, object.blow)?.text, "Attack with bare hands-thing.\n\nOut of range!\n");
}

// An arrow that hit its mark but stops short strikes what it came down on, untested: C_2337_0B99 always returns 1.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const { store, blow, r } = setup(guard, [17, 3], {
    weapon: BOW, hasAmmunition: true, missile: missileWorld({ "12,10": thing() }, ["12,10"])
  });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.deepEqual(r.asked, [[1, 30], [1, 10]]);
  assert.equal(out?.text, "Attack with bow-guard.\n\n");
  assert.deepEqual(out?.objects, [{ key: "k", loss: { kind: "damaged", amount: 0x0302 } }]);
  assert.equal(guard.hp, 100);
}

// The triple crossbow: three bolts fanned about the mark (D_19AC: north and south of a mark due east), three bolts taken.
// The first is tested and strikes as a bow's does; each other strikes what it came down on, tested as it comes, the empty cell too.
const TRIPLE = { type: 0x032, name: "triple crossbow" };
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const other = creature(U6_OBJ_GUARD, { id: 0x1001, x: 13, y: 9 });
  const { store, blow, r } = setup(guard, [17, 4, 20, 5, 9], {
    weapon: TRIPLE, hasAmmunition: true, ammunitionCount: 7,
    missile: missileWorld({ "13,9": { kind: "creature", creature: other } })
  });
  store.creatures.push(other);
  const out = u6PlayerBlowRuntime(store, blow);
  assert.deepEqual(out?.missile?.more, [{ x: 13, y: 9 }, { x: 13, y: 11 }]);
  assert.deepEqual(r.asked, [[1, 30], [1, 12], [1, 30], [1, 12], [1, 30]]);
  assert.equal(out?.text, "Attack with triple crossbow-guard.\n\n`guard yells for help!\n`guard barely wounded.\n`guard barely wounded.\n");
  assert.deepEqual([guard.hp, other.hp], [96, 95]);
  assert.deepEqual([out?.ammunitionUsed, out?.ammunitionTaken], [0x038, 3]);
  // Two bolts carried: two fly, and three are still taken (C_2337_0B99 takes three, or the stack).
  const few = setup(creature(U6_OBJ_GUARD, { x: 13 }), [3, 1, 1, 9], { weapon: TRIPLE, hasAmmunition: true, ammunitionCount: 2, missile: missileWorld() });
  const two = u6PlayerBlowRuntime(few.store, few.blow);
  assert.deepEqual(few.r.asked, [[1, 30], [0, 2], [0, 2], [1, 30]], "a miss goes astray about the mark, then the second bolt's empty cell is rolled for");
  assert.equal(two?.missile?.more?.length, 1);
  assert.equal(two?.ammunitionTaken, 3);
}

// A flask of oil: thrown, even from beside, and taken; it strikes as a thrown dagger would and lays a fire where it came down.
{
  const guard = creature(U6_OBJ_GUARD, { x: 11 });
  const { store, blow, r } = setup(guard, [17, 4], { weapon: { type: 0x053, name: "flask of oil" }, missile: missileWorld() });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.deepEqual(r.asked, [[1, 30], [1, 4]]);
  assert.equal(out?.text, "Attack with flask of oil-guard.\n\n`guard yells for help!\n`guard barely wounded.\n");
  assert.deepEqual([out?.ammunitionUsed, out?.ammunitionTaken, out?.fireAt, out?.missile?.to], [0x053, 1, { x: 11, y: 10 }, { x: 11, y: 10 }]);
  assert.equal(guard.hp, 96);
}

// Zu ylem: what it comes down on sleeps unless COMBAT_TestIntel lets it shrug it off, hit or miss; it does no harm.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const zu = { type: 0x05b, name: "zu ylem" };
  const asleep = (c: ServerCreatureRuntime) => ((c.status ?? 0) & U6_NPC_STATUS.ASLEEP) !== 0;
  const { store, blow, r } = setup(guard, [17, 30], { weapon: zu, missile: missileWorld() });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.deepEqual(r.asked, [[1, 30], [1, 30]]);
  assert.equal(out?.text, "Attack with zu ylem-guard.\n\n");
  assert.deepEqual([out?.ammunitionUsed, out?.ammunitionTaken, out?.fireAt, guard.hp], [0x05b, 1, undefined, 100]);
  assert.ok(asleep(guard), "4 + 15 - 20 does not beat the roll");
  assert.equal(guard.alignment, U6_ALIGNMENT.NEUTRAL, "nothing struck it");
  // A miss goes astray, lands on it all the same (C_1944_0AD0 in C_2337_0B99), then the test is made again, to no end.
  const again = creature(U6_OBJ_GUARD, { x: 13 });
  const missed = setup(again, [1, 1, 1, 5, 20], { weapon: zu, missile: missileWorld({ "13,10": { kind: "creature", creature: again } }) });
  u6PlayerBlowRuntime(missed.store, missed.blow);
  assert.deepEqual(missed.r.asked, [[1, 30], [0, 2], [0, 2], [1, 30], [1, 30]]);
  assert.deepEqual([asleep(again), again.hp], [true, 100]);
  // On the thrower: it sleeps, unless it shrugs it off against its own wits.
  const self = setup(creature(SLIME), [1, 0, 1, 30, 20], {
    weapon: zu, at: { x: 11, y: 10 }, target: { kind: "creature", creature: creature(U6_OBJ_GUARD) }, missile: missileWorld({ "10,10": { kind: "self" } })
  });
  assert.equal(u6PlayerBlowRuntime(self.store, self.blow)?.attackerAsleep, true);
}

// A boomerang flies back to the thrower once the blow is struck, with its own first tile.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const { store, blow } = setup(guard, [17, 2], {
    weapon: { type: 0x031, name: "boomerang" }, missile: { ...missileWorld(), baseTileOf: (t: number) => (t === 0x031 ? 0x1f3 : 0) }
  });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.deepEqual(out?.missile, { from: { x: 10, y: 10 }, to: { x: 13, y: 10 }, tile: 0x1f0, range: 5, back: 0x1f3 });
  assert.equal(out?.thrownTo, undefined, "it is not left where it fell");
}

// __TryHit's SetDirection: toward the target, or for a ship, broadside to it.
{
  const avatar = { type: U6_OBJ_AVATAR };
  assert.deepEqual([u6AttackDirRuntime(avatar, 3, 1), u6AttackDirRuntime(avatar, -1, -2), u6AttackDirRuntime(avatar, 2, 2)], [2, 0, 4]);
  const ship = (dir: number) => ({ type: 0x19c, dir });
  assert.equal(u6AttackDirRuntime(ship(0), 3, 0), 0, "sailing north, a mark to the east is abeam already");
  assert.equal(u6AttackDirRuntime(ship(2), 3, 0), 0, "sailing east, it turns a quarter for a mark ahead");
  assert.equal(u6AttackDirRuntime(ship(1), 3, 0), 1, "a diagonal way is kept as it is, ahead or not");
  assert.equal(u6AttackDirRuntime(ship(6), 0, -3), 6);
}

// A ship's cannons: the ship is its own weapon, 30 points at up to five cells; its bow names it and tests it against itself.
{
  const guard = creature(U6_OBJ_GUARD, { x: 13 });
  const { store, blow, r } = setup(guard, [17, 30], {
    attacker: { key: "p1", type: 0x19c, x: 10, y: 10, str: 20, dex: 20, int: 20, alignment: U6_ALIGNMENT.GOOD, dir: 2 }, missile: missileWorld()
  });
  const out = u6PlayerBlowRuntime(store, blow);
  assert.deepEqual(r.asked, [[1, 30], [1, 30]]);
  assert.match(out?.text ?? "", /^Attack with ship cannons-guard\.\n\n`guard yells for help!\n/);
  assert.deepEqual([out?.turnedTo, out?.missile?.range, guard.hp], [0, 5, 70]);
  const bow = setup(creature(SLIME), [9], {
    attacker: { key: "p1", type: 0x19c, x: 10, y: 10, str: 20, dex: 20, int: 20, alignment: U6_ALIGNMENT.GOOD, dir: 2 },
    at: { x: 11, y: 10 }, target: { kind: "own", name: "ship" }, missile: missileWorld()
  });
  const own = u6PlayerBlowRuntime(bow.store, bow.blow);
  assert.deepEqual([own?.text, bow.r.asked, own?.missile], ["Attack with ship cannons-ship.\n\n", [[1, 30]], null]);
}

console.log("combat_runtime_test: ok");
