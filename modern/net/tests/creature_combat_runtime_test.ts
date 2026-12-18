import assert from "node:assert/strict";
import { U6_DEFAULT_ACTOR_STATS, U6_NPC_STATUS, type U6ActorStatsRuntime } from "../../common/u6_actor_stats.ts";
import { U6_OBJ_AVATAR } from "../../common/u6_combat.ts";
import { U6_AI, U6_ALIGNMENT, U6_OBJ_GUARD, U6_OBJ_HORSE, type U6CreatureWeaponRuntime } from "../../common/u6_creature.ts";
import { createCreatureStoreRuntime, type ServerCreatureRuntime } from "../creature_runtime.ts";
import {
  u6ConsoleLinesRuntime,
  u6CreatureBlowRuntime,
  type CreatureBlowRuntime,
  type CreatureFoePlayerRuntime,
  type CreatureMissileCellRuntime
} from "../creature_combat_runtime.ts";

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
  return { rand, asked, left: () => values.length };
}

const NAMES: Record<number, string> = { [U6_OBJ_GUARD]: "guard", [U6_OBJ_HORSE]: "horse" };
/** A class whose blows may poison (MONSTER_0040), with 2 points of damage. */
const POISONER = 0x168;
const CROSSBOW = 0x02a;
const BOLTS = 0x038;

function creature(type: number, fields: Partial<ServerCreatureRuntime> = {}): ServerCreatureRuntime {
  return {
    id: 0x1000, type, frame: 0, x: 11, y: 10, z: 0, mode: U6_AI.ASSAULT, comMode: U6_AI.ASSAULT, points: 0, dex: 20, alignment: U6_ALIGNMENT.EVIL,
    direction: 0, walking: false, str: 30, int: 9, hp: 100, level: 4, egg_key: "e", arrest_of: null, possessions: [], ...fields
  };
}

function avatar(x: number, y: number, stats: Partial<U6ActorStatsRuntime> = {}, armour = 0): CreatureFoePlayerRuntime {
  const full = { ...U6_DEFAULT_ACTOR_STATS, ...stats };
  return { kind: "player", key: "p1", name: "Avatar", x, y, stats: full, combatant: { type: U6_OBJ_AVATAR, str: full.str, dex: full.dex }, armour };
}

const BARE: U6CreatureWeaponRuntime = { index: -1, type: U6_OBJ_GUARD, range: 1, loaded: true };

function setup(attacker: ServerCreatureRuntime, target: CreatureBlowRuntime["target"], rolls: number[], fields: Partial<CreatureBlowRuntime> = {}) {
  const store = createCreatureStoreRuntime();
  store.creatures.push(attacker);
  if (target.kind === "creature") store.creatures.push(target.creature);
  const r = scripted(rolls);
  const blow: CreatureBlowRuntime = {
    attacker, weapon: BARE, target, interfered: false, rand: r.rand,
    nameOf: (type) => NAMES[type] ?? "thing", canStand: () => true,
    missile: { tile: 0x1f0, enters: () => true, at: (): CreatureMissileCellRuntime => ({ kind: "none" }) },
    ...fields
  };
  return { store, blow, r };
}

// A guard's fist: a hit, 5 of its 8 points; the Avatar (30 of 30) is barely wounded.
{
  const foe = avatar(12, 10);
  const { store, blow, r } = setup(creature(U6_OBJ_GUARD), foe, [30, 5]);
  const out = u6CreatureBlowRuntime(store, blow);
  assert.ok(out);
  assert.deepEqual(r.asked, [[1, 30], [1, 8]]);
  assert.equal(out.text, "Avatar barely wounded.\n");
  assert.equal(foe.stats.hp, 25);
  assert.deepEqual([out.struckPlayers, out.missile], [["p1"], null]);
}

// A miss prints nothing; armour may turn a blow aside.
{
  const { store, blow, r } = setup(creature(U6_OBJ_GUARD), avatar(12, 10), [1]);
  assert.deepEqual(u6CreatureBlowRuntime(store, blow), { text: "", missile: null, struckPlayers: [] });
  assert.equal(r.left(), 0);
  const plated = avatar(12, 10, {}, 10);
  const armoured = setup(creature(U6_OBJ_GUARD), plated, [30, 5, 6]);
  assert.equal(u6CreatureBlowRuntime(armoured.store, armoured.blow)?.text, "`Avatar grazed.\n");
  assert.deepEqual(armoured.r.asked, [[1, 30], [1, 8], [1, 10]]);
  assert.equal(plated.stats.hp, 30);
}

// Killed: the character is dead, and wakes in the castle at its next turn.
{
  const foe = avatar(12, 10, { hp: 3 });
  const { store, blow } = setup(creature(U6_OBJ_GUARD), foe, [30, 5]);
  assert.equal(u6CreatureBlowRuntime(store, blow)?.text, "`Avatar killed!\n");
  assert.equal(foe.stats.hp, 0);
  assert.ok(foe.stats.npc_status & U6_NPC_STATUS.DEAD);
}

// Poison, one time in four, before the wound is told.
{
  const foe = avatar(12, 10);
  const { store, blow } = setup(creature(POISONER), foe, [30, 2, 0], { weapon: { ...BARE, type: POISONER } });
  assert.equal(u6CreatureBlowRuntime(store, blow)?.text, "`Avatar poisoned!\nAvatar barely wounded.\n");
  assert.ok(foe.stats.npc_status & U6_NPC_STATUS.POISONED);
  const spared = avatar(12, 10);
  const other = setup(creature(POISONER), spared, [30, 2, 3], { weapon: { ...BARE, type: POISONER } });
  assert.equal(u6CreatureBlowRuntime(other.store, other.blow)?.text, "Avatar barely wounded.\n");
  assert.equal(spared.stats.npc_status & U6_NPC_STATUS.POISONED, 0);
}

// A crossbow at five: the bolt flies and is used; the last bolt goes with it.
{
  const guard = creature(U6_OBJ_GUARD, { x: 10, possessions: [
    { type: BOLTS, frame: 0, qual: 0, quan: 1, equipped: false },
    { type: CROSSBOW, frame: 0, qual: 0, quan: 0, equipped: true }
  ] });
  const foe = avatar(15, 10);
  const weapon = { index: 1, type: CROSSBOW, range: 7, loaded: true };
  const { store, blow, r } = setup(guard, foe, [30, 4], { weapon });
  const out = u6CreatureBlowRuntime(store, blow);
  assert.ok(out);
  assert.deepEqual(r.asked, [[1, 30], [1, 12]]);
  assert.deepEqual(out.missile, { from: { x: 10, y: 10 }, to: { x: 15, y: 10 }, tile: 0x1f0, range: 7 });
  assert.equal(foe.stats.hp, 26);
  assert.deepEqual(guard.possessions.map((item) => item.type), [CROSSBOW]);

  // A miss strays about the mark and comes down on nothing.
  const stray = creature(U6_OBJ_GUARD, { x: 10, possessions: [
    { type: BOLTS, frame: 0, qual: 0, quan: 3, equipped: false },
    { type: CROSSBOW, frame: 0, qual: 0, quan: 0, equipped: true }
  ] });
  const missed = setup(stray, avatar(15, 10), [1, 2, 0], { weapon });
  const miss = u6CreatureBlowRuntime(missed.store, missed.blow);
  assert.deepEqual(miss?.missile?.to, { x: 16, y: 9 });
  assert.equal(miss?.text, "");
  assert.equal(stray.possessions[0].quan, 2);

  // One struck from close by since its last action does not shoot.
  const held = setup(creature(U6_OBJ_GUARD, { x: 10, possessions: [...stray.possessions] }), avatar(15, 10), [], { weapon, interfered: true });
  assert.deepEqual(u6CreatureBlowRuntime(held.store, held.blow), { text: "", missile: null, struckPlayers: [] });
}

// At a creature: a neutral horse struck by an evil guard turns good and fights back.
{
  const horse = creature(U6_OBJ_HORSE, { id: 0x1001, x: 12, alignment: U6_ALIGNMENT.NEUTRAL, mode: U6_AI.GRAZE, dex: 10 });
  const { store, blow } = setup(creature(U6_OBJ_GUARD), { kind: "creature", creature: horse }, [30, 5]);
  const out = u6CreatureBlowRuntime(store, blow);
  assert.ok(out);
  assert.equal(horse.hp, 95);
  assert.deepEqual([horse.alignment, horse.mode, horse.foe_of ?? null], [U6_ALIGNMENT.GOOD, U6_AI.ASSAULT, null], "no grudge against a player");
  assert.deepEqual(out.struckPlayers, []);
}

// Not ported: a spell, and a thrown spear at a distance; nothing is rolled.
{
  const caster = setup(creature(U6_OBJ_GUARD), avatar(12, 10), [], { weapon: { index: 0, type: 0x150, range: 7, loaded: true } });
  assert.equal(u6CreatureBlowRuntime(caster.store, caster.blow), null);
  const thrower = setup(creature(U6_OBJ_GUARD, { x: 10 }), avatar(13, 10), [], { weapon: { index: 0, type: 0x026, range: 4, loaded: true } });
  assert.equal(u6CreatureBlowRuntime(thrower.store, thrower.blow), null);
}

assert.deepEqual(u6ConsoleLinesRuntime("`guard grazed.\n`avatar killed!\n"), ["Guard grazed.", "Avatar killed!"]);

console.log("creature_combat_runtime_test: ok");
