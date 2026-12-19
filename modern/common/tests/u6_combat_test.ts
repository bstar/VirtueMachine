import assert from "node:assert/strict";
import {
  u6ProtectionRuntime,
  U6_CLASS_SLIME,
  U6_MONSTER_FLAG,
  U6_OBJ_AVATAR,
  U6_OBJ_BLOOD,
  U6_OBJ_GLASS_SWORD,
  u6AddExperienceRuntime,
  u6AmmunitionForRuntime,
  u6AttackIsMissileRuntime,
  u6AttackTestRuntime,
  u6AttackWithTextRuntime,
  u6CombatRangeRuntime,
  u6CreatureDeathRuntime,
  u6CreatureSeverityRuntime,
  u6DamagePointsRuntime,
  u6HitPointsRollRuntime,
  u6IsImmortalRuntime,
  u6KillExperienceRuntime,
  u6MonsterFlagsRuntime,
  u6OutOfAmmunitionLineRuntime,
  u6ReadiedWeaponsRuntime,
  u6UndeadDamageRuntime,
  u6WeaponRangeRuntime
} from "../u6_combat.ts";
import { U6_AI, U6_ALIGNMENT, U6_OBJ_GUARD, u6MonsterClassRuntime } from "../u6_creature.ts";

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
const SKELETON = 0x16f;
const HORSE = 0x1ae;
const MORNING_STAR = 0x028;
const BOW = 0x029;
const CROSSBOW = 0x02a;
const DAGGER = 0x026;

// D_3522_0242: the Avatar and the guard are people who bleed and hit by strength; the skeleton is undead.
assert.equal(u6MonsterFlagsRuntime(U6_OBJ_AVATAR), 0x6020);
assert.equal(u6MonsterFlagsRuntime(U6_OBJ_GUARD), 0x6020);
assert.ok(u6MonsterFlagsRuntime(SKELETON) & U6_MONSTER_FLAG.UNDEAD);
assert.equal(u6MonsterFlagsRuntime(0x100), 0);
assert.equal(u6MonsterClassRuntime(SLIME), U6_CLASS_SLIME);

// COMBAT_range: D_196C, then 9 past seven either way.
assert.equal(u6CombatRangeRuntime(10, 10, 11, 11), 1);
assert.equal(u6CombatRangeRuntime(10, 10, 12, 12), 2);
assert.equal(u6CombatRangeRuntime(10, 10, 13, 13), 4);
assert.equal(u6CombatRangeRuntime(10, 10, 17, 10), 7);
assert.equal(u6CombatRangeRuntime(10, 10, 18, 10), 9);

// __GetWeaponRange: bare hands and most weapons reach one.
assert.equal(u6WeaponRangeRuntime(U6_OBJ_AVATAR), 1);
assert.equal(u6WeaponRangeRuntime(MORNING_STAR), 2);
assert.equal(u6WeaponRangeRuntime(CROSSBOW), 7);
assert.equal(u6WeaponRangeRuntime(0x01d), 1);

// __TryHit's missile flag: reach weapons never throw; bows always do; anything else past one cell.
assert.equal(u6AttackIsMissileRuntime(MORNING_STAR, 2, 0), false);
assert.equal(u6AttackIsMissileRuntime(BOW, 1, 0), true);
assert.equal(u6AttackIsMissileRuntime(DAGGER, 1, 1), false);
assert.equal(u6AttackIsMissileRuntime(DAGGER, 2, 0), true);

// Ammunition: arrows for bows, bolts for crossbows.
assert.equal(u6AmmunitionForRuntime(BOW), 0x037);
assert.equal(u6AmmunitionForRuntime(CROSSBOW), 0x038);
assert.equal(u6AmmunitionForRuntime(DAGGER), null);
assert.equal(u6OutOfAmmunitionLineRuntime(0x037), "Out of arrows!");
assert.equal(u6OutOfAmmunitionLineRuntime(0x038), "Out of bolts!");

// GetDamagePoints: bare hands by class (the Avatar's 4), weapons from D_1B55, -1 for what does none.
assert.equal(u6DamagePointsRuntime({ type: U6_OBJ_AVATAR, actor: true }), 4);
assert.equal(u6DamagePointsRuntime({ type: MORNING_STAR, actor: false }), 15);
assert.equal(u6DamagePointsRuntime({ type: U6_OBJ_GLASS_SWORD, actor: false }), 255);
assert.equal(u6DamagePointsRuntime({ type: 0x01d, actor: false }), -1);

// C_2337_27C5: the readied objects that do damage, at most eight; the line after "Attack".
assert.deepEqual(u6ReadiedWeaponsRuntime([{ type: 0x01d }, { type: DAGGER }, { type: MORNING_STAR }]).map((o) => o.type), [DAGGER, MORNING_STAR]);
assert.equal(u6ReadiedWeaponsRuntime(Array.from({ length: 10 }, () => ({ type: DAGGER }))).length, 8);
assert.equal(u6AttackWithTextRuntime(null, false), "with bare hands-");
assert.equal(u6AttackWithTextRuntime(null, true), "with ship cannons-");
assert.equal(u6AttackWithTextRuntime("dagger", false), "with dagger-");

// __AttackTest: OSI_rand(1, 30) >= (DEX + 30 - STR or DEX) / 2; bare hands by the class's flag.
{
  const avatar = { type: U6_OBJ_AVATAR, str: 20, dex: 10 };
  const guard = { type: U6_OBJ_GUARD, str: 30, dex: 25 };
  // Bare hands hit by STR 20: (25 + 30 - 20) / 2 = 17.
  assert.equal(u6AttackTestRuntime(avatar, guard, null, scripted([17]).rand), true);
  assert.equal(u6AttackTestRuntime(avatar, guard, null, scripted([16]).rand), false);
  // A dagger hits by DEX 10: (25 + 30 - 10) / 2 = 22.
  assert.equal(u6AttackTestRuntime(avatar, guard, DAGGER, scripted([21]).rand), false);
  assert.equal(u6AttackTestRuntime(avatar, guard, DAGGER, scripted([22]).rand), true);
  // A club (OBJ_004) hits by STR; the glass sword always, without a roll.
  assert.equal(u6AttackTestRuntime(avatar, guard, 0x004, scripted([17]).rand), true);
  const none = scripted([]);
  assert.equal(u6AttackTestRuntime(avatar, guard, U6_OBJ_GLASS_SWORD, none.rand), true);
  assert.equal(none.asked.length, 0);
}

// The undead take half, rounded up, from all but the glass sword, the triple crossbow and the magic bow.
assert.equal(u6UndeadDamageRuntime(15, SKELETON, MORNING_STAR), 8);
assert.equal(u6UndeadDamageRuntime(4, SKELETON, null), 2);
assert.equal(u6UndeadDamageRuntime(255, SKELETON, U6_OBJ_GLASS_SWORD), 255);
assert.equal(u6UndeadDamageRuntime(15, U6_OBJ_GUARD, MORNING_STAR), 15);

// __DoHit's roll: 1..damage for 2..254, less 1..armour; 1 and 255 are not rolled.
{
  const r = scripted([3]);
  assert.equal(u6HitPointsRollRuntime(4, 0, r.rand), 3);
  assert.deepEqual(r.asked, [[1, 4]]);
  const armoured = scripted([3, 4]);
  assert.equal(u6HitPointsRollRuntime(4, 5, armoured.rand), -1);
  assert.equal(u6HitPointsRollRuntime(1, 0, scripted([]).rand), 1);
  assert.equal(u6HitPointsRollRuntime(255, 5, scripted([]).rand), 255);
  assert.equal(u6HitPointsRollRuntime(-1, 0, scripted([]).rand), 1);
}

// COMBAT_displaySeverity: by quarter of MaxHP (30 a level); a critical wound sends a clever one off.
{
  const at = (hp: number, int = 9, mode: number = U6_AI.ASSAULT) => u6CreatureSeverityRuntime("guard", { hp, level: 4, int, mode });
  assert.deepEqual(at(120), { line: "", retreat: false });
  assert.deepEqual(at(90), { line: "`guard barely wounded.", retreat: false });
  assert.deepEqual(at(60), { line: "`guard lightly wounded.", retreat: false });
  assert.deepEqual(at(30), { line: "`guard heavily wounded.", retreat: false });
  assert.deepEqual(at(29), { line: "`guard critical!", retreat: true });
  assert.deepEqual(at(29, 4), { line: "`guard critical!", retreat: false });
  assert.deepEqual(at(29, 9, U6_AI.IMMOBILE), { line: "`guard critical!", retreat: false });
  assert.deepEqual(at(0), { line: "", retreat: false });
}

// SetTypeUnconscious: a guard leaves its body and bleeds; a horse its carcass; a slime nothing.
assert.deepEqual(u6CreatureDeathRuntime(0x19b, 2), { remains: null, bleeds: false }, "a dragon (MONSTER_1000) fades away");
assert.deepEqual(u6CreatureDeathRuntime(U6_OBJ_GUARD, 2), { remains: { type: 0x153, frame: 4 }, bleeds: true });
assert.deepEqual(u6CreatureDeathRuntime(HORSE, 3), { remains: { type: 0x086, frame: 1 }, bleeds: true });
assert.deepEqual(u6CreatureDeathRuntime(SLIME, 0), { remains: null, bleeds: false });
// With no body and no MONSTER_0800 or MONSTER_1000, it lies there itself.
assert.deepEqual(u6CreatureDeathRuntime(0x15f, 1), { remains: { type: 0x15f, frame: 1 }, bleeds: true });
assert.equal(U6_OBJ_BLOOD, 0x152);

// LooseHP's experience: only for one that attacks players, its six class values over four.
assert.equal(u6KillExperienceRuntime(U6_OBJ_GUARD, U6_ALIGNMENT.NEUTRAL), 0);
assert.equal(u6KillExperienceRuntime(U6_OBJ_GUARD, U6_ALIGNMENT.EVIL), (30 + 30 + 9 + 0 + 8 + 100) >> 2);
assert.equal(u6KillExperienceRuntime(SLIME, U6_ALIGNMENT.CHAOTIC), (6 + 6 + 2 + 0 + 4 + 15) >> 2);
assert.equal(u6AddExperienceRuntime(100, 46), 146);
assert.equal(u6AddExperienceRuntime(9990, 46), 9999);

// IsMonster_IM: class 0x1F never loses hit points.
assert.equal(u6IsImmortalRuntime(U6_OBJ_GUARD), false);

// __GetProtection: armour points of what is equipped, -3 cursed, +3 protected.
assert.equal(u6ProtectionRuntime([0x016, 0x003, 0x02f], false, false), 10);
assert.equal(u6ProtectionRuntime([0x001], true, false), -2);
assert.equal(u6ProtectionRuntime([], false, true), 3);

console.log("u6_combat_test: ok");
