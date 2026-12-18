import assert from "node:assert/strict";
import { U6_OBJ_GUARD, U6_OBJ_HORSE } from "../u6_creature.ts";
import { u6CreaturePossessionsRuntime, u6PickWeaponRuntime, type U6PossessionRuntime } from "../u6_creature_possessions.ts";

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

// A horse carries nothing and rolls nothing; nor does a type with no class.
assert.deepEqual(u6CreaturePossessionsRuntime(U6_OBJ_HORSE, scripted([]).rand), []);
assert.deepEqual(u6CreaturePossessionsRuntime(0x100, scripted([]).rand), []);

// A guard (class 0x18): crossbow 1 in 2 (with 12..24 bolts), halberd 1 in 4;
// armour 1 in 2, 1 in 4, 1 in 8; gold 1 in 2, as two rolls of 1..30.
{
  const s = scripted([1, 20, 1, 1, 2, 1, 1, 10, 11]);
  const got = u6CreaturePossessionsRuntime(U6_OBJ_GUARD, s.rand);
  assert.deepEqual(s.asked, [[1, 2], [12, 24], [1, 4], [1, 2], [1, 4], [1, 8], [1, 2], [1, 30], [1, 30]]);
  // In FindInv's order: the last added first.
  assert.deepEqual(got, [
    { type: 0x058, frame: 0, qual: 0, quan: 21, equipped: false },
    { type: 0x003, frame: 0, qual: 0, quan: 1, equipped: true },
    { type: 0x016, frame: 0, qual: 0, quan: 1, equipped: true },
    { type: 0x02f, frame: 0, qual: 0, quan: 0, equipped: true },
    { type: 0x038, frame: 0, qual: 0, quan: 20, equipped: false },
    { type: 0x02a, frame: 0, qual: 0, quan: 0, equipped: true }
  ]);
}

// A guard that rolls badly carries nothing, after the same seven chances.
{
  const s = scripted([2, 2, 2, 2, 2, 2]);
  assert.deepEqual(u6CreaturePossessionsRuntime(U6_OBJ_GUARD, s.rand), []);
  assert.deepEqual(s.asked, [[1, 2], [1, 4], [1, 2], [1, 4], [1, 8], [1, 2]]);
}

// Spells are known for certain, before any roll: equipped and invisible.
{
  const s = scripted([2]);
  // Class 0x3a (type 0x16d) knows SPELL_14 and has nothing else.
  const got = u6CreaturePossessionsRuntime(0x16d, s.rand);
  assert.deepEqual(got, [{ type: 0x150, frame: 0, qual: 0x14, quan: 1, equipped: true, invisible: true }]);
  assert.deepEqual(s.asked, []);
}

// Spears and daggers come six to twelve at a time (class 0x05, type 0x180: spear 1 in 2).
{
  const s = scripted([1, 7, 2, 2]);
  const got = u6CreaturePossessionsRuntime(0x180, s.rand);
  assert.equal(got.length, 7);
  assert.ok(got.every((i) => i.type === 0x026 && i.equipped && i.quan === 0));
  assert.deepEqual(s.asked, [[1, 2], [6, 12], [1, 4], [1, 2]]);
}

// A chest (class 0x0a, type 0x1a8): quantity 1..100, frame 1; a trap,
// gold, food (the number rolled before the kind), a torch and a peer gem.
{
  const s = scripted([2, 2, 2, 2, 2, 2, 1, 55, 1, 1, 40, 1, 7, 2, 0, 3, 0, 4]);
  const [chest] = u6CreaturePossessionsRuntime(0x1a8, s.rand).filter((i) => i.type === 0x062);
  assert.deepEqual(s.asked.slice(6), [[1, 2], [1, 100], [0, 1], [0, 3], [1, 100], [0, 3], [1, 10], [0, 2], [0, 3], [1, 6], [0, 10], [1, 4]]);
  assert.deepEqual(chest, {
    type: 0x062, frame: 1, qual: 0, quan: 55, equipped: false,
    contents: [
      { type: 0x04d, frame: 0, qual: 0, quan: 4, equipped: false },
      { type: 0x05a, frame: 0, qual: 0, quan: 3, equipped: false },
      { type: 0x080, frame: 0, qual: 0, quan: 7, equipped: false },
      { type: 0x058, frame: 0, qual: 0, quan: 40, equipped: false },
      { type: 0x151, frame: 0, qual: 0x16, quan: 0, equipped: false }
    ]
  });
}

// Class 0x13 (type 0x16a) rolls a purse with no gold in it.
{
  const s = scripted([2, 2, 2, 2, 2, 2, 1, 1, 1, 0, 5]);
  const got = u6CreaturePossessionsRuntime(0x16a, s.rand);
  // Three spells, then weapons (4 chances), armour (2), and the purse: gold
  // is rolled but not given, no food, a potion of a rolled kind.
  assert.deepEqual(s.asked.slice(6), [[1, 2], [0, 3], [0, 3], [0, 3], [0, 7]]);
  assert.deepEqual(got[0], { type: 0x113, frame: 5, qual: 0, quan: 1, equipped: false });
  assert.equal(got.length, 4);
  assert.equal(s.left(), 0);
}

// __PickWeapon: the readied weapon doing the most damage that reaches; a ready spell one time in four.
{
  const item = (type: number, equipped = true, qual = 0): U6PossessionRuntime => ({ type, frame: 0, qual, quan: 0, equipped });
  const guard = [item(0x038, false), item(0x02a), item(0x02f), item(0x016)];
  assert.equal(u6PickWeaponRuntime(guard, 1, false, scripted([]).rand), 2, "beside it, the halberd (30) over the crossbow (12)");
  assert.equal(u6PickWeaponRuntime(guard, 5, false, scripted([]).rand), 1, "at five, only the crossbow reaches");
  assert.equal(u6PickWeaponRuntime(guard, 9, false, scripted([]).rand), -1, "beyond reach, itself");
  assert.equal(u6PickWeaponRuntime([item(0x02a, false)], 1, false, scripted([]).rand), -1, "a weapon carried, not readied, is not used");
  const spell = [item(0x150, true, 0x20), item(0x02f)];
  const cast = scripted([0, 15]);
  assert.equal(u6PickWeaponRuntime(spell, 1, false, cast.rand), 0);
  assert.deepEqual(cast.asked, [[0, 3], [0, 0x20]]);
  assert.equal(u6PickWeaponRuntime(spell, 1, false, scripted([0, 16]).rand), 1, "16 or more: no spell");
  assert.equal(u6PickWeaponRuntime(spell, 1, false, scripted([1]).rand), 1, "three times in four, no spell");
  const forbidden = scripted([0]);
  assert.equal(u6PickWeaponRuntime(spell, 1, true, forbidden.rand), 1, "SpellFx[13]: no magic, and no second roll");
  assert.equal(forbidden.left(), 0);
}

console.log("u6_creature_possessions_test: ok");
