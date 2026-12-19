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
  type ChainActorRuntime,
  type CreatureMissileCellRuntime,
  type SweptActorRuntime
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
  return { kind: "player", key: "p1", name: "Avatar", x, y, stats: full, combatant: { type: U6_OBJ_AVATAR, str: full.str, dex: full.dex }, armour, inventory: [] };
}

const BARE: U6CreatureWeaponRuntime = { index: -1, type: U6_OBJ_GUARD, range: 1, loaded: true };

function setup(attacker: ServerCreatureRuntime, target: CreatureBlowRuntime["target"], rolls: number[], fields: Partial<CreatureBlowRuntime> = {}) {
  const store = createCreatureStoreRuntime();
  store.creatures.push(attacker);
  if (target.kind === "creature") store.creatures.push(target.creature);
  const r = scripted(rolls);
  const blow: CreatureBlowRuntime = {
    attacker, weapon: BARE, target, interfered: false, rand: r.rand,
    nameOf: (type) => NAMES[type] ?? "thing", canStand: () => true, centre: { x: 20, y: 20 },
    missile: { tile: 0x1f0, enters: () => true, at: (): CreatureMissileCellRuntime => ({ kind: "none" }), sweep: () => ({ actors: [], enters: true }), actorsOn: () => [], actors: () => [] },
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

// A corpser (MONSTER_DR) opens up and drags what it strikes under, before the wound is told.
{
  const foe = avatar(12, 10);
  const corpser = creature(0x165);
  const { store, blow, r } = setup(corpser, foe, [30, 2], { weapon: { ...BARE, type: 0x165 } });
  assert.equal(u6CreatureBlowRuntime(store, blow)?.text, "`Avatar dragged under!\nAvatar barely wounded.\n");
  assert.equal(r.left(), 0);
  assert.equal(foe.stats.dragged_under, true);
  assert.equal(corpser.frame, 1, "it opens");
  const horse = creature(U6_OBJ_HORSE, { id: 0x1001, x: 12 });
  const other = setup(creature(0x165), { kind: "creature", creature: horse }, [30, 2], { weapon: { ...BARE, type: 0x165 } });
  assert.match(String(u6CreatureBlowRuntime(other.store, other.blow)?.text), /^`horse dragged under!\n/);
  assert.equal(horse.draggedUnder, true);
}

// C_2337_1A99: a gremlin robs one of the foods held, each later one taking the place on a coin's toss.
{
  const foe = { ...avatar(12, 10), inventory: [
    { key: "bread", type: 0x080, frame: 0 }, { key: "sword", type: 0x02b, frame: 0 }, { key: "ham", type: 0x081, frame: 0 }, { key: "cake", type: 0x082, frame: 0 }
  ] };
  const { store, blow, r } = setup(creature(0x161), foe, [30, 1, 0], { weapon: { ...BARE, type: 0x161 } });
  const out = u6CreatureBlowRuntime(store, blow);
  // A gremlin's one point of damage is not rolled.
  assert.deepEqual(r.asked, [[1, 30], [0, 1], [0, 1]], "a toss for the ham and the cake, none for the sword");
  assert.deepEqual(out?.lost, ["ham"]);
  assert.match(out?.text ?? "", /^`Avatar has been robbed!\n/);
  // A creature robbed loses it from its possessions.
  const victim = creature(U6_OBJ_GUARD, { x: 12, possessions: [{ type: 0x087, frame: 0, qual: 0, quan: 1, equipped: false }] });
  const robbed = setup(creature(0x161), { kind: "creature", creature: victim }, [30], { weapon: { ...BARE, type: 0x161 } });
  assert.match(u6CreatureBlowRuntime(robbed.store, robbed.blow)?.text ?? "", /^`guard has been robbed!\n/);
  assert.deepEqual(victim.possessions, []);
}

// A slug dissolves armour or a weapon held: "A slug dissolves %s's %s!".
{
  const foe = { ...avatar(12, 10), inventory: [{ key: "ham", type: 0x081, frame: 0 }, { key: "helm", type: 0x002, frame: 0 }] };
  const { store, blow } = setup(creature(0x16c), foe, [30, 1], { weapon: { ...BARE, type: 0x16c }, nameOf: (type) => type === 0x002 ? "leather helm" : "slug" });
  const out = u6CreatureBlowRuntime(store, blow);
  assert.deepEqual(out?.lost, ["helm"]);
  assert.match(out?.text ?? "", /^A slug dissolves Avatar's leather helm!\n/);
  // Nothing to dissolve: nothing rolled, nothing lost.
  const bare = setup(creature(0x16c), avatar(12, 10), [30, 1], { weapon: { ...BARE, type: 0x16c } });
  assert.equal(u6CreatureBlowRuntime(bare.store, bare.blow)?.lost, undefined);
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

  // Strayed onto an object, it strikes it untested: LooseHP wears its quantity down, or it breaks.
  const chest = { kind: "object" as const, key: "k", type: 0x062, frame: 0, amount: 0x0305, quanType: 0 };
  const onObject = (rolls: number[], fields: Partial<CreatureBlowRuntime["missile"]> = {}) => {
    const shooter = creature(U6_OBJ_GUARD, { x: 10, possessions: [
      { type: BOLTS, frame: 0, qual: 0, quan: 3, equipped: false },
      { type: CROSSBOW, frame: 0, qual: 0, quan: 0, equipped: true }
    ] });
    const set = setup(shooter, avatar(15, 10), rolls, { weapon });
    set.blow.missile = { ...set.blow.missile, at: (x, y) => x === 16 && y === 9 ? chest : { kind: "none" }, ...fields };
    return { ...set, shooter };
  };
  const worn = onObject([1, 2, 0, 4]);
  const struck = u6CreatureBlowRuntime(worn.store, worn.blow);
  assert.deepEqual(worn.r.asked, [[1, 30], [0, 2], [0, 2], [1, 12]]);
  assert.deepEqual([struck?.text, struck?.objects], ["", [{ key: "k", loss: { kind: "damaged", amount: 0x0301 } }]]);
  const smashed = onObject([1, 2, 0, 9]);
  const broke = u6CreatureBlowRuntime(smashed.store, smashed.blow);
  assert.deepEqual([broke?.text, broke?.objects], ["`thing broken!\n", [{ key: "k", loss: { kind: "broken", frame: null, karma: 0 } }]]);
  // A trap inside would spring on no one this port can name: the blow is not struck, its bolt kept.
  const trapped = onObject([1, 2, 0], { trapped: () => true });
  assert.equal(u6CreatureBlowRuntime(trapped.store, trapped.blow), null);
  assert.equal(trapped.shooter.possessions[0].quan, 3);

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

// A drake's spells (C_1944_12FC): the missile flies up to eight cells and strikes the opponent; the console stays quiet.
{
  const DRAKE = 0x171;
  const SLUG = 0x16c;
  const DRAGON = 0x19b;
  const spell = (qual: number) => ({ possessions: [{ type: 0x150, frame: 0, qual, quan: 1, equipped: true, invisible: true as const }] });
  const SPELL: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  const foe = avatar(14, 10);
  const lightning = setup(creature(DRAKE, spell(0x44)), foe, [17], { weapon: SPELL });
  const out = u6CreatureBlowRuntime(lightning.store, lightning.blow);
  assert.deepEqual(lightning.r.asked, [[1, 30]]);
  assert.deepEqual(out, { text: "", missile: { from: { x: 11, y: 10 }, to: { x: 14, y: 10 }, tile: 0x188, range: 8 }, struckPlayers: ["p1"] });
  assert.equal(foe.stats.hp, 13);

  // A fireball does a slug double; the NEUTRAL horse it angers turns on the caster's side and is weighed after.
  const slug = creature(SLUG, { id: 0x1001, x: 13, hp: 30, level: 1, alignment: U6_ALIGNMENT.NEUTRAL, mode: U6_AI.GRAZE });
  const fire = setup(creature(DRAKE, spell(0x22)), { kind: "creature", creature: slug }, [6], { weapon: SPELL });
  assert.equal(u6CreatureBlowRuntime(fire.store, fire.blow)?.text, "");
  assert.deepEqual([slug.hp, slug.alignment, slug.mode], [18, U6_ALIGNMENT.GOOD, U6_AI.ASSAULT]);

  // Fire does a dragon no harm: nothing is rolled.
  const dragon = creature(DRAGON, { id: 0x1002, x: 13 });
  const proof = setup(creature(DRAKE, spell(0x22)), { kind: "creature", creature: dragon }, [], { weapon: SPELL });
  assert.equal(u6CreatureBlowRuntime(proof.store, proof.blow)?.missile?.tile, 0x17e);
  assert.equal(dragon.hp, 100);

  // A squid's magic arrow: shrugged off when (DEX/2 + 30 - the caster's INT)/2 beats 1d30, else 1 to 10 points.
  const SQUID = 0x159;
  const dodger = avatar(14, 10, { dex: 20 });
  const shrugged = setup(creature(SQUID, { ...spell(0x11), int: 9 }), dodger, [14], { weapon: SPELL });
  assert.equal(u6CreatureBlowRuntime(shrugged.store, shrugged.blow)?.missile?.tile, 0x236);
  assert.equal(dodger.stats.hp, 30);
  const arrow = setup(creature(SQUID, { ...spell(0x11), int: 9 }), dodger, [15, 7], { weapon: SPELL });
  assert.deepEqual(u6CreatureBlowRuntime(arrow.store, arrow.blow)?.struckPlayers, ["p1"]);
  assert.deepEqual([arrow.r.asked, dodger.stats.hp], [[[1, 30], [1, 10]], 23]);

  // A wall stops it short, and one standing next to the caster keeps it from casting at a distance.
  const walled = setup(creature(DRAKE, spell(0x44)), avatar(14, 10), [], { weapon: SPELL });
  walled.blow.missile.enters = (x) => x < 13;
  assert.deepEqual(u6CreatureBlowRuntime(walled.store, walled.blow)?.missile?.to, { x: 13, y: 10 }, "where it was refused");
  const crowded = setup(creature(DRAKE, spell(0x44)), avatar(14, 10), [], { weapon: SPELL, interfered: true });
  assert.deepEqual(u6CreatureBlowRuntime(crowded.store, crowded.blow), { text: "", missile: null, struckPlayers: [] });

  // Sleep: shrugged off when INT/2 + 15 - the caster's INT beats 1d30 (20/2 + 15 - 9 = 16).
  const thinker = avatar(14, 10, { int: 20 });
  const dozing = setup(creature(SQUID, spell(0x14)), thinker, [15], { weapon: SPELL });
  assert.equal(u6CreatureBlowRuntime(dozing.store, dozing.blow)?.missile?.tile, 0x17d);
  assert.equal(thinker.stats.npc_status & U6_NPC_STATUS.ASLEEP, 0);
  const slept = setup(creature(SQUID, spell(0x14)), thinker, [16], { weapon: SPELL });
  assert.deepEqual(u6CreatureBlowRuntime(slept.store, slept.blow)?.struckPlayers, ["p1"]);
  assert.equal(thinker.stats.npc_status & U6_NPC_STATUS.ASLEEP, U6_NPC_STATUS.ASLEEP);
  // Struck, the sleeper wakes (COMBAT_showHit).
  const woken = setup(creature(DRAKE, spell(0x44)), thinker, [3], { weapon: SPELL });
  u6CreatureBlowRuntime(woken.store, woken.blow);
  assert.equal(thinker.stats.npc_status & U6_NPC_STATUS.ASLEEP, 0);

  // A creature put to sleep lies in its body's shape.
  const troll = creature(0x173, { id: 0x1003, x: 13, frame: 3 });
  const lulled = setup(creature(SQUID, spell(0x14)), { kind: "creature", creature: troll }, [10], { weapon: SPELL });
  u6CreatureBlowRuntime(lulled.store, lulled.blow);
  assert.deepEqual([troll.type, troll.frame, troll.status, troll.awake], [0x153, 0, U6_NPC_STATUS.ASLEEP, { type: 0x173, frame: 0 }]);

  // Poison: shrugged off when (STR/2 + 30 - the caster's INT)/2 beats 1d30 ((10 + 30 - 9)/2 = 15).
  const strong = avatar(14, 10, { str: 20 });
  const venom = setup(creature(SQUID, spell(0x12)), strong, [14], { weapon: SPELL });
  assert.equal(u6CreatureBlowRuntime(venom.store, venom.blow)?.missile?.tile, 0x17c);
  assert.equal(strong.stats.npc_status & U6_NPC_STATUS.POISONED, 0);
  const poisoned = setup(creature(SQUID, spell(0x12)), strong, [15], { weapon: SPELL });
  u6CreatureBlowRuntime(poisoned.store, poisoned.blow);
  assert.equal(strong.stats.npc_status & U6_NPC_STATUS.POISONED, U6_NPC_STATUS.POISONED);

  // Paralyze always takes, with no roll.
  const held = creature(SLUG, { id: 0x1004, x: 13 });
  const frozen = setup(creature(SQUID, spell(0x45)), { kind: "creature", creature: held }, [], { weapon: SPELL });
  assert.equal(u6CreatureBlowRuntime(frozen.store, frozen.blow)?.missile?.tile, 0x17f);
  assert.equal(held.status, U6_NPC_STATUS.PARALYZED);

  // Charm: shrugged off as sleep is (10/2 + 15 - 9 = 11); else it takes the charmer's side and assaults; charmed again, it is freed.
  const GAZER = 0x163;
  const grazer = creature(SLUG, { id: 0x1005, x: 13, int: 10, alignment: U6_ALIGNMENT.NEUTRAL, mode: U6_AI.GRAZE, comMode: U6_AI.WANDER });
  const shrug = setup(creature(GAZER, spell(0x50)), { kind: "creature", creature: grazer }, [10], { weapon: SPELL });
  u6CreatureBlowRuntime(shrug.store, shrug.blow);
  assert.equal(grazer.charmed, undefined);
  const charm = setup(creature(GAZER, spell(0x50)), { kind: "creature", creature: grazer }, [11], { weapon: SPELL });
  u6CreatureBlowRuntime(charm.store, charm.blow);
  assert.deepEqual([grazer.charmed, grazer.alignment, grazer.bk_alignment, grazer.mode], [true, U6_ALIGNMENT.EVIL, U6_ALIGNMENT.NEUTRAL, U6_AI.ASSAULT]);
  const free = setup(creature(GAZER, spell(0x50)), { kind: "creature", creature: grazer }, [20], { weapon: SPELL });
  u6CreatureBlowRuntime(free.store, free.blow);
  assert.deepEqual([grazer.charmed, grazer.alignment, grazer.mode], [false, U6_ALIGNMENT.NEUTRAL, U6_AI.WANDER]);
  // A character charmed stands out of its player's hands.
  const fool = avatar(14, 10, { int: 10 });
  const fooled = setup(creature(GAZER, spell(0x50)), fool, [11], { weapon: SPELL });
  assert.deepEqual(u6CreatureBlowRuntime(fooled.store, fooled.blow)?.struckPlayers, ["p1"]);
  assert.equal(fool.stats.charmed, true);
}

// A sea serpent's flame wind (C_1944_3DB8): five missiles fan out about the Avatar three cells east
// (north and south of it, two each); everyone on a cell they enter is burnt, in actor order.
{
  const SERPENT = 0x15a;
  const SLUG = 0x16c;
  const WIND: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  const serpent = () => creature(SERPENT, { possessions: [{ type: 0x150, frame: 0, qual: 0x53, quan: 1, equipped: true, invisible: true as const }] });
  const foe = avatar(14, 10);
  const slug = creature(SLUG, { id: 0x1001, x: 14, y: 12, hp: 30, level: 1, alignment: U6_ALIGNMENT.NEUTRAL, mode: U6_AI.GRAZE });
  const swept: string[] = [];
  const sweep = (x: number, y: number) => {
    swept.push(`${x},${y}`);
    const actors: SweptActorRuntime[] = [];
    if (x === 14 && y === 12) actors.push({ order: 0x11001, foe: { kind: "creature", creature: slug } });
    if (x === 14 && y === 10) actors.push({ order: 0, foe });
    return { actors, enters: !(x === 14 && y === 9) };
  };
  const wind = setup(serpent(), foe, [5, 6], { weapon: WIND });
  wind.store.creatures.push(slug);
  wind.blow.missile.sweep = sweep;
  const out = u6CreatureBlowRuntime(wind.store, wind.blow);
  assert.deepEqual(wind.r.asked, [[1, 20], [1, 20]], "the Avatar first, then the slug");
  assert.deepEqual([foe.stats.hp, slug.hp, slug.alignment], [25, 18, U6_ALIGNMENT.GOOD]);
  assert.deepEqual(out, { text: "", missile: null, struckPlayers: ["p1"], wind: { from: { x: 11, y: 10 }, to: { x: 14, y: 10 }, tile: 0x18d } });
  // Each step, each path in turn enters a cell (Missiles collects every actor on it once).
  assert.equal(swept.join(" "), "12,10 12,10 12,10 12,10 12,10 12,11 12,9 12,11 13,10 13,10 13,11 13,9 13,11 13,9 13,12 13,8 14,10 14,9 14,11 14,8 14,12");

  // A fire field (C_1944_27AF) is laid on the Avatar when its missile reaches it; stopped short at a wall, none is laid.
  const fire = (qual: number) => creature(SERPENT, { possessions: [{ type: 0x150, frame: 0, qual, quan: 1, equipped: true, invisible: true as const }] });
  const field = setup(fire(0x33), avatar(14, 10), [], { weapon: WIND });
  assert.deepEqual(u6CreatureBlowRuntime(field.store, field.blow), {
    text: "", missile: { from: { x: 11, y: 10 }, to: { x: 14, y: 10 }, tile: 0x17e, range: 8 }, struckPlayers: [], fields: [{ type: 0x13d, x: 14, y: 10 }]
  });
  const walled = setup(fire(0x33), avatar(14, 10), [], { weapon: WIND });
  walled.blow.missile.enters = (x) => x < 13;
  const short = u6CreatureBlowRuntime(walled.store, walled.blow);
  assert.deepEqual([short?.missile?.to, short?.fields], [{ x: 13, y: 10 }, undefined]);

  // A web (C_1944_35EC): nine missiles about the Avatar, then a web on each cell of the three by three, by column.
  const webs = setup(fire(0x59), avatar(14, 10), [], { weapon: WIND });
  const entered = new Set<string>();
  webs.blow.missile.enters = (x, y) => { entered.add(`${x},${y}`); return true; };
  const cells = [[13, 9], [13, 10], [13, 11], [14, 9], [14, 10], [14, 11], [15, 9], [15, 10], [15, 11]];
  assert.deepEqual(u6CreatureBlowRuntime(webs.store, webs.blow), {
    text: "", missile: null, struckPlayers: [], web: { from: { x: 11, y: 10 }, to: { x: 14, y: 10 } },
    fields: cells.map(([x, y]) => ({ type: 0x035, x, y }))
  });
  assert.ok(cells.every(([x, y]) => entered.has(`${x},${y}`)), "every missile reaches its cell");
  // A missile stopped short of its cell: no web is laid.
  const torn = setup(fire(0x59), avatar(14, 10), [], { weapon: WIND });
  torn.blow.missile.enters = (x, y) => !(x === 12 && y === 10);
  assert.deepEqual(u6CreatureBlowRuntime(torn.store, torn.blow), {
    text: "", missile: null, struckPlayers: [], web: { from: { x: 11, y: 10 }, to: { x: 14, y: 10 } }
  });

  // Someone this port does not strike yet in its path: nothing is cast or rolled.
  const held = setup(serpent(), avatar(14, 10), [], { weapon: WIND });
  held.blow.missile.sweep = (x, y) => ({ actors: x === 13 && y === 10 ? [{ order: -1, foe: null }] : [], enters: true });
  assert.equal(u6CreatureBlowRuntime(held.store, held.blow), null);
}

// A wisp's SPELL_81 (__TryHit): it is moved to the centre of the screen (here, the nearest player)
// and teleports to the first of eight cells about it that it may stand on, or goes back.
{
  const wisp = () => creature(0x175, { possessions: [{ type: 0x150, frame: 0, qual: 0x81, quan: 1, equipped: true, invisible: true as const }] });
  const SPELL: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  const tried: string[] = [];
  const hop = setup(wisp(), avatar(13, 10), [1, 1, 4, 4, 2, 2, 3, 3], {
    weapon: SPELL, canStand: (_c, x, y) => { tried.push(`${x},${y}`); return tried.length === 2; }
  });
  assert.deepEqual(u6CreatureBlowRuntime(hop.store, hop.blow), { text: "Wisp teleports!\n", missile: null, struckPlayers: [] });
  assert.deepEqual(tried, ["17,23", "19,21"]);
  assert.deepEqual([hop.blow.attacker.x, hop.blow.attacker.y], [19, 21]);
  const stuck = setup(wisp(), avatar(13, 10), Array(32).fill(1), { weapon: SPELL, canStand: () => false });
  assert.deepEqual(u6CreatureBlowRuntime(stuck.store, stuck.blow)?.text, "");
  assert.deepEqual([stuck.blow.attacker.x, stuck.blow.attacker.y, stuck.r.left()], [11, 10, 0]);
}

// SPELL_80 (C_1944_4260): the caster turns invisible, unless it already is; nothing is rolled or said.
{
  const daemon = creature(0x16f, { possessions: [{ type: 0x150, frame: 0, qual: 0x80, quan: 1, equipped: true, invisible: true as const }] });
  const SPELL: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  for (let cast = 0; cast < 2; cast++) {
    const veil = setup(daemon, avatar(14, 10), [], { weapon: SPELL });
    assert.deepEqual(u6CreatureBlowRuntime(veil.store, veil.blow), { text: "", missile: null, struckPlayers: [] });
    assert.equal(daemon.invisible, true);
  }
}

// SPELL_63 (C_1944_2A15): about the centre of the screen, column by column, each actor not GOOD
// that COMBAT_TestIntel does not let shrug it off takes fright, unless its class is MONSTER_ID.
{
  const TROLL = 0x15f;
  const ghost = creature(0x160, { possessions: [{ type: 0x150, frame: 0, qual: 0x63, quan: 1, equipped: true, invisible: true as const }] });
  const SPELL: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  const fear = setup(ghost, avatar(13, 10), [10, 11, 11], { weapon: SPELL });
  const shrugs = creature(TROLL, { id: 1, x: 15, y: 13, int: 10 });
  const daemon = creature(0x16f, { id: 2, x: 15, y: 16, int: 10 });
  const flees = creature(TROLL, { id: 3, x: 15, y: 20, int: 10 });
  const good = creature(TROLL, { id: 4, x: 16, y: 20, alignment: U6_ALIGNMENT.GOOD });
  const far = creature(TROLL, { id: 5, x: 28, y: 20 });
  fear.store.creatures.push(flees, good, far, daemon, shrugs);
  assert.deepEqual(u6CreatureBlowRuntime(fear.store, fear.blow), { text: "", missile: null, struckPlayers: [] });
  assert.deepEqual(fear.r.asked, [[1, 30], [1, 30], [1, 30]]);
  assert.deepEqual([shrugs, daemon, flees, good, far, ghost].map((c) => c.mode), [U6_AI.ASSAULT, U6_AI.ASSAULT, U6_AI.FEAR, U6_AI.ASSAULT, U6_AI.ASSAULT, U6_AI.ASSAULT]);
}

// SPELL_42 (C_1944_34CF): eight times EGG_generate makes insects at the centre of the screen and
// tries eight cells within five; on the first they may stand on they assault on the caster's side,
// else they are deleted.
{
  const reaper = creature(0x15b, { alignment: U6_ALIGNMENT.CHAOTIC, possessions: [{ type: 0x150, frame: 0, qual: 0x42, quan: 1, equipped: true, invisible: true as const }] });
  const SPELL: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  let tries = 0;
  const swarm = setup(reaper, avatar(13, 10), [], { weapon: SPELL, canStand: () => { tries += 1; return tries <= 14 && tries % 2 === 0; } });
  const places: Array<[number, number]> = [];
  swarm.blow.rand = (lo, hi) => {
    if (lo === 0 && hi === 10) places.push([lo, hi]);
    return lo;
  };
  const before = swarm.store.nextId;
  assert.deepEqual(u6CreatureBlowRuntime(swarm.store, swarm.blow), { text: "", missile: null, struckPlayers: [] });
  assert.deepEqual([tries, places.length, swarm.store.nextId - before], [22, 44, 8]);
  const insects = swarm.store.creatures.slice(1);
  assert.equal(insects.length, 7);
  for (const c of insects) {
    assert.deepEqual([c.type, c.x, c.y, c.z, c.alignment, c.mode], [0x157, 15, 15, 0, U6_ALIGNMENT.CHAOTIC, U6_AI.ASSAULT]);
  }
}

// SPELL_41 (C_1944_256A): TIL_189 flies at the opponent; only if it reaches does Explosion go off
// there, C_1944_1232 striking the actors its missiles reach (in actor order), then those on the centre.
{
  const TROLL = 0x15f;
  const blaster = () => creature(0x16a, { possessions: [{ type: 0x150, frame: 0, qual: 0x41, quan: 1, equipped: true, invisible: true as const }] });
  const SPELL: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  const foe = avatar(14, 10);
  const troll = creature(TROLL, { id: 7, x: 15, y: 10, hp: 40, mode: U6_AI.ASSAULT });
  const swept: string[] = [];
  const boom = setup(blaster(), foe, [5, 7], {
    weapon: SPELL,
    missile: {
      tile: 0, enters: () => true, at: (): CreatureMissileCellRuntime => ({ kind: "none" }),
      sweep: (x, y) => {
        swept.push(`${x},${y}`);
        return { actors: x === 15 && y === 10 ? [{ order: 0x10007, foe: { kind: "creature", creature: troll } }] : [], enters: true };
      },
      actorsOn: (x, y) => x === 14 && y === 10 ? [{ order: 0, foe }] : [],
      actors: () => []
    }
  });
  boom.store.creatures.push(troll);
  const out = u6CreatureBlowRuntime(boom.store, boom.blow);
  assert.ok(out);
  assert.deepEqual([out.missile, out.explosion, out.struckPlayers], [
    { from: { x: 11, y: 10 }, to: { x: 14, y: 10 }, tile: 0x189, range: 8 }, { x: 14, y: 10, tile: 0x17e }, ["p1"]
  ]);
  assert.deepEqual([troll.hp, foe.stats.hp, boom.r.left()], [35, U6_DEFAULT_ACTOR_STATS.hp - 7, 0]);
  assert.ok(swept.includes("15,10") && !swept.includes("14,10"));
  // Stopped short at a wall: no explosion, nothing rolled.
  const walled = setup(blaster(), avatar(14, 10), [], { weapon: SPELL });
  walled.blow.missile.enters = (x) => x < 13;
  const short = u6CreatureBlowRuntime(walled.store, walled.blow);
  assert.deepEqual([short?.missile?.to, short?.explosion], [{ x: 13, y: 10 }, undefined]);
  // An explosion that would reach a person is not cast.
  const crowded = setup(blaster(), avatar(14, 10), [], { weapon: SPELL });
  crowded.blow.missile.actorsOn = () => [{ order: -1, foe: null }];
  assert.equal(u6CreatureBlowRuntime(crowded.store, crowded.blow), null);
}

// SPELL_62 (C_1944_3DB8): energy wind, 1 to 30 to each actor it sweeps over.
{
  const troll = creature(0x15f, { id: 7, x: 13, y: 10, hp: 40 });
  const SPELL: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  const caster = creature(0x176, { possessions: [{ type: 0x150, frame: 0, qual: 0x62, quan: 1, equipped: true, invisible: true as const }] });
  const gust = setup(caster, avatar(14, 10), [12], { weapon: SPELL });
  gust.blow.missile.sweep = (x, y) => ({ actors: x === 13 && y === 10 ? [{ order: 0x10007, foe: { kind: "creature", creature: troll } }] : [], enters: true });
  gust.store.creatures.push(troll);
  const out = u6CreatureBlowRuntime(gust.store, gust.blow);
  assert.equal(out?.wind?.tile, 0x188);
  assert.deepEqual([gust.r.asked, troll.hp], [[[1, 30]], 28]);
}

// SPELL_60 (C_1944_1038): the chain bolt strikes the opponent, then leaps six times to the actor
// nearest the one last struck (within four of the centre); one as near takes its place on a coin's toss.
{
  const SPELL: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  const bolter = () => creature(0x176, { possessions: [{ type: 0x150, frame: 0, qual: 0x60, quan: 1, equipped: true, invisible: true as const }] });
  const chained = (rolls: number[]) => {
    const foe = avatar(14, 10);
    const t1 = creature(0x15f, { id: 7, x: 15, y: 10, hp: 40 });
    const t2 = creature(0x15f, { id: 8, x: 16, y: 10, hp: 40 });
    const run = setup(bolter(), foe, rolls, { weapon: SPELL, centre: { x: 14, y: 10 } });
    run.store.creatures.push(t1, t2);
    const actors: ChainActorRuntime[] = [
      { order: 0, x: 14, y: 10, invisible: false, player: true, foe },
      { order: 0x10000, x: 11, y: 10, invisible: false, player: false, foe: { kind: "creature", creature: run.blow.attacker } },
      { order: 0x10007, x: 15, y: 10, invisible: false, player: false, foe: { kind: "creature", creature: t1 } },
      { order: 0x10008, x: 16, y: 10, invisible: false, player: false, foe: { kind: "creature", creature: t2 } }
    ];
    run.blow.missile.actors = () => actors;
    return { ...run, foe, t1, t2, actors };
  };
  const full = chained([10, 5, 0, 6, 3, 1, 4, 2, 0, 1]);
  const out = u6CreatureBlowRuntime(full.store, full.blow);
  assert.ok(out);
  assert.equal(full.r.left(), 0);
  assert.deepEqual(out.missile, { from: { x: 11, y: 10 }, to: { x: 14, y: 10 }, tile: 0x188, range: 8 });
  assert.deepEqual(out.chain?.map((m) => `${m.from.x}>${m.to.x}`), ["14>15", "15>16", "16>15", "15>14", "14>15", "15>16"]);
  assert.deepEqual([full.foe.stats.hp, full.t1.hp, full.t2.hp], [U6_DEFAULT_ACTOR_STATS.hp - 14, 30, 33]);
  // A leap stopped short ends the chain (a missile refused at its target cell still reaches it).
  const short = chained([10]);
  short.actors[2].invisible = true;
  short.blow.missile.enters = (x) => x !== 15;
  assert.deepEqual(u6CreatureBlowRuntime(short.store, short.blow)?.chain?.length, 1);
  assert.equal(short.t2.hp, 40);
  // The invisible are passed over.
  const hidden = chained([10, 5, 1, 1, 1, 1, 1]);
  hidden.actors[2].invisible = true;
  hidden.actors.splice(1, 1);
  hidden.actors.push({ order: 0x10009, x: 30, y: 10, invisible: false, player: false, foe: null });
  const one = u6CreatureBlowRuntime(hidden.store, hidden.blow);
  assert.deepEqual([one?.chain?.[0].to, hidden.t2.hp], [{ x: 16, y: 10 }, 33]);
  // A person about the centre: not cast, nothing rolled.
  const crowded = chained([]);
  crowded.actors.push({ order: -1, x: 13, y: 12, invisible: false, player: false, foe: null });
  assert.equal(u6CreatureBlowRuntime(crowded.store, crowded.blow), null);
}

// C_1944_2BFD: conjure (SPELL_31) rolls its creature (OSI_rand(0, 15)) and makes it about the centre, on the
// caster's side; summon (SPELL_77) makes a daemon, hostile (CHAOTIC) when COMBAT_TestIntel lets it shrug the caster off.
{
  const caster = (spell: number) => creature(0x17a, { alignment: U6_ALIGNMENT.EVIL, int: 9, possessions: [{ type: 0x150, frame: 0, qual: spell, quan: 1, equipped: true, invisible: true as const }] });
  const SPELL: U6CreatureWeaponRuntime = { index: 0, type: 0x150, range: 5, loaded: true };
  const lowest = (lo: number) => lo;
  const conjure = setup(caster(0x31), avatar(14, 10), [], { weapon: SPELL, rand: lowest });
  assert.ok(u6CreatureBlowRuntime(conjure.store, conjure.blow));
  const troll = conjure.store.creatures[1];
  assert.deepEqual([troll.type, troll.x, troll.y, troll.alignment, troll.mode], [0x173, 15, 15, U6_ALIGNMENT.EVIL, U6_AI.ASSAULT]);
  const asked: Array<[number, number]> = [];
  const summon = setup(caster(0x77), avatar(14, 10), [], { weapon: SPELL, rand: (lo, hi) => { asked.push([lo, hi]); return lo; } });
  u6CreatureBlowRuntime(summon.store, summon.blow);
  assert.deepEqual(asked[0], [0, 15], "the conjured creature is rolled even for summon");
  const daemon = summon.store.creatures[1];
  assert.deepEqual([daemon.type, daemon.alignment, daemon.mode], [0x16f, U6_ALIGNMENT.CHAOTIC, U6_AI.ASSAULT]);
  assert.deepEqual(asked.at(-1), [1, 30], "COMBAT_TestIntel after the cell is found");
  // No cell to stand on: nothing is made.
  const walled = setup(caster(0x31), avatar(14, 10), [], { weapon: SPELL, rand: lowest, canStand: () => false });
  u6CreatureBlowRuntime(walled.store, walled.blow);
  assert.equal(walled.store.creatures.length, 1);
}

// C_2337_0B99: a spear thrown beyond reach is taken from the thrower (one in the pack before the one readied);
// it is lost on an actor it comes down on, else lands where it falls.
{
  const SPEAR = 0x026;
  const spears = () => [
    { type: SPEAR, frame: 0, qual: 0, quan: 0, equipped: true },
    { type: 0x058, frame: 0, qual: 0, quan: 5, equipped: false },
    { type: SPEAR, frame: 0, qual: 0, quan: 0, equipped: false }
  ];
  const weapon: U6CreatureWeaponRuntime = { index: 0, type: SPEAR, range: 4, loaded: true };
  const hits = setup(creature(U6_OBJ_GUARD, { x: 10, possessions: spears() }), avatar(13, 10), [30, 3], { weapon });
  const out = u6CreatureBlowRuntime(hits.store, hits.blow);
  assert.deepEqual(out?.thrown, { type: SPEAR, frame: 0, to: null });
  assert.deepEqual(hits.blow.attacker.possessions.map((p) => [p.type, p.equipped]), [[SPEAR, true], [0x058, false]]);
  const misses = setup(creature(U6_OBJ_GUARD, { x: 10, possessions: spears().slice(0, 1) }), avatar(13, 10), [1, 2, 1], { weapon });
  const astray = u6CreatureBlowRuntime(misses.store, misses.blow);
  assert.deepEqual([astray?.thrown?.to, misses.blow.attacker.possessions.length, misses.r.left()], [{ x: 14, y: 10 }, 0, 0]);
  // Within reach, it is not thrown.
  const close = setup(creature(U6_OBJ_GUARD, { x: 12, possessions: spears() }), avatar(13, 10), [30, 3], { weapon });
  assert.equal(u6CreatureBlowRuntime(close.store, close.blow)?.thrown, undefined);
}

// Not ported: SPELL_81 but for a wisp; nothing is rolled.
{
  const charmer = creature(U6_OBJ_GUARD, { possessions: [{ type: 0x150, frame: 0, qual: 0x81, quan: 1, equipped: true }] });
  const caster = setup(charmer, avatar(12, 10), [], { weapon: { index: 0, type: 0x150, range: 7, loaded: true } });
  assert.equal(u6CreatureBlowRuntime(caster.store, caster.blow), null);
}

assert.deepEqual(u6ConsoleLinesRuntime("`guard grazed.\n`avatar killed!\n"), ["Guard grazed.", "Avatar killed!"]);

console.log("creature_combat_runtime_test: ok");
