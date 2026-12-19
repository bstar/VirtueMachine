/**
 * The original's melee combat (seg_2337.c): the hit test (__AttackTest), the
 * damage roll against armour (__DoHit), weapon ranges, the wound line
 * (COMBAT_displaySeverity), what a creature leaves when it dies
 * (SetTypeUnconscious) and the experience it is worth (LooseHP). Rolls are
 * drawn through `rand` in the original's order.
 */

import { u6MonsterClassRuntime, u6MonsterClassStatsRuntime, U6_AI } from "./u6_creature.ts";
import { u6ArmorPointsRuntime, u6ObjectDamagePointsRuntime } from "./u6_object_stats.ts";
import { u6MaxHpRuntime } from "./u6_actor_stats.ts";

export type U6CombatRandRuntime = (lo: number, hi: number) => number;

/** OBJ_19A: the Avatar, the type of every player character here. */
export const U6_OBJ_AVATAR = 0x19a;
/** OBJ_030: the glass sword, which always hits and breaks after one blow. */
export const U6_OBJ_GLASS_SWORD = 0x030;

/** D_3522_0242's bits. */
export const U6_MONSTER_FLAG = Object.freeze({
  /** MONSTER_IS (0001): sleep does not take it. */
  SLEEPLESS: 0x0001,
  /** MONSTER_0020: hits by strength, not dexterity. */
  STR_ATTACK: 0x0020,
  /** MONSTER_0040: its blows may poison. */
  POISONS: 0x0040,
  /** MONSTER_UN: undead; most weapons do half damage. */
  UNDEAD: 0x0080,
  FLIES: 0x0100,
  SWIMS: 0x0200,
  ETHEREAL: 0x0400,
  /** MONSTER_0800: leaves no body. */
  NO_BODY: 0x0800,
  /** MONSTER_1000: vanishes, body and all. */
  VANISHES: 0x1000,
  /** MONSTER_2000: bleeds. */
  BLEEDS: 0x2000,
  /** MONSTER_4000: a person, who yells for help. */
  HUMAN: 0x4000
});

/** D_3522_0242, by monster class. */
const CLASS_FLAGS: readonly number[] = Object.freeze([
  0x1011, 0x2824, 0x2821, 0x6020, 0x2900, 0x6020, 0x2900, 0x6020, 0x0811, 0x2820, 0x2020, 0x21ab, 0x2000, 0x2000, 0x1108, 0x2108,
  0x6020, 0x6020, 0x6020, 0x2121, 0x2020, 0x1121, 0x148f, 0x0800, 0x6020, 0x2020, 0x2820, 0x2020, 0x1029, 0x0901, 0x6020, 0x6020,
  0x6020, 0x6020, 0x6020, 0x0025, 0x2100, 0x2000, 0x2800, 0x2844, 0x0031, 0x0855, 0x2841, 0x0a00, 0x2000, 0x0200, 0x1040, 0x00af,
  0x1051, 0x2040, 0x2040, 0x0a41, 0x6020, 0x0031, 0x2020, 0x6020, 0x142b, 0x2000, 0x0031, 0x0200, 0x0200, 0x0100, 0x2000, 0x0800
]);

/** IsMonster_IM: class 0x1F never loses hit points. */
const CLASS_IMMORTAL = 0x1f;
/** IsMonster_SP: class 0x30, the slime (OBJ_177), divides when hurt. */
export const U6_CLASS_SLIME = 0x30;

/** D_3522_0242 for a type: 0 when it has no monster class. */
export function u6MonsterFlagsRuntime(type: number): number {
  const cls = u6MonsterClassRuntime(type);
  return cls < 0 ? 0 : CLASS_FLAGS[cls];
}

/** D_196C: COMBAT_range's distance for offsets up to 7 each way. */
const RANGE: readonly (readonly number[])[] = Object.freeze([
  [0, 1, 2, 3, 4, 5, 6, 7],
  [1, 1, 2, 3, 4, 5, 6, 7],
  [2, 2, 2, 3, 4, 5, 6, 7],
  [3, 3, 3, 4, 5, 6, 7, 7],
  [4, 4, 4, 5, 6, 7, 7, 8],
  [5, 5, 5, 6, 7, 7, 8, 8],
  [6, 6, 6, 7, 7, 8, 8, 8],
  [7, 7, 7, 7, 8, 8, 8, 8]
]);

/** COMBAT_range (C_2337_2BEE): 9 past seven either way. */
export function u6CombatRangeRuntime(x0: number, y0: number, x1: number, y1: number): number {
  const dx = Math.abs(x0 - x1);
  const dy = Math.abs(y0 - y1);
  return dx < 8 && dy < 8 ? RANGE[dx][dy] : 9;
}

/** D_1AD5 / D_1AF9: __GetWeaponRange; anything else, bare hands included, reaches 1. */
const WEAPON_RANGE: ReadonlyMap<number, number> = new Map([
  [0x028, 2], [0x02f, 2], [0x026, 3], [0x053, 5], [0x021, 4], [0x025, 3], [0x024, 4], [0x029, 5],
  [0x02a, 7], [0x039, 7], [0x150, 5], [0x031, 5], [0x032, 7], [0x19c, 5], [0x05b, 4], [0x036, 7],
  [0x04f, 7], [0x050, 7]
]);

export function u6WeaponRangeRuntime(type: number): number {
  return WEAPON_RANGE.get(type & 0x3ff) ?? 1;
}

/** The weapons __TryHit sends as missiles, whatever the distance. */
const MISSILE_WEAPONS: ReadonlySet<number> = new Set([0x021, 0x025, 0x029, 0x02a, 0x031, 0x053, 0x032, 0x05b, 0x04f, 0x050]);
/** The morning star (OBJ_028) and the halberd (OBJ_02F) reach two cells but never throw. */
const REACH_WEAPONS: ReadonlySet<number> = new Set([0x028, 0x02f]);

/** __TryHit's `some_weapon_flag`: the blow is a missile, by its weapon or by the distance. */
export function u6AttackIsMissileRuntime(weaponType: number, dx: number, dy: number): boolean {
  const t = weaponType & 0x3ff;
  if (REACH_WEAPONS.has(t)) return false;
  return Math.abs(dx) > 1 || Math.abs(dy) > 1 || MISSILE_WEAPONS.has(t);
}

/** OBJ_032: the triple crossbow, three bolts at once. */
export const U6_OBJ_TRIPLE_CROSSBOW = 0x032;
/** OBJ_031: the boomerang, which flies back to the thrower. */
export const U6_OBJ_BOOMERANG = 0x031;
/** OBJ_053: a flask of oil, thrown, which lays a fire field (OBJ_13D) where it comes down. */
export const U6_OBJ_FLASK_OF_OIL = 0x053;
/** OBJ_05B: zu ylem, thrown, which puts the one it comes down on to sleep and does no harm. */
export const U6_OBJ_ZU_YLEM = 0x05b;
/** OBJ_13D: a fire field. */
export const U6_OBJ_FIRE_FIELD = 0x13d;

/** Missiles this port does not fly yet: spells cast by OBJ_039 and OBJ_150. */
const UNPORTED_MISSILE_WEAPONS: ReadonlySet<number> = new Set([0x039, 0x150]);

export function u6MissilePortedRuntime(weaponType: number): boolean {
  return !UNPORTED_MISSILE_WEAPONS.has(weaponType & 0x3ff);
}

/** C_2337_0B99's thrown weapons (spear, axe, dagger): they land where they fall, or are lost on an actor. */
const THROWN_WEAPONS: ReadonlySet<number> = new Set([0x024, 0x025, 0x026]);

export function u6IsThrownWeaponRuntime(weaponType: number): boolean {
  return THROWN_WEAPONS.has(weaponType & 0x3ff);
}

/** The wands (OBJ_04F, OBJ_050): one shot in a hundred, OSI_rand(1, 100) == 37, makes the wand vanish. */
export function u6IsWandRuntime(weaponType: number): boolean {
  const t = weaponType & 0x3ff;
  return t === 0x04f || t === 0x050;
}

/**
 * C_2337_0B99's missile tile: an arrow or bolt for bows and crossbows, the
 * wands' and the cannon's own tiles, a sling stone (TIL_18E) for the sling,
 * else the weapon's own tile.
 */
export function u6MissileTileRuntime(weaponType: number, weaponTile: number, baseTileOf: (type: number) => number): number {
  const t = weaponType & 0x3ff;
  if (t === 0x029 || t === 0x036) return baseTileOf(0x037);
  if (t === 0x02a || t === 0x032) return baseTileOf(0x038);
  if (t === 0x04f) return 0x188;
  if (t === 0x050) return 0x189;
  if (t === 0x19c) return 0x18f;
  if (t === 0x021) return 0x18e;
  return weaponTile;
}

/** Bows and crossbows, and what they shoot (C_2337_2875): OBJ_037 arrows, OBJ_038 bolts. */
export function u6AmmunitionForRuntime(weaponType: number): number | null {
  const t = weaponType & 0x3ff;
  if (t === 0x029 || t === 0x036) return 0x037;
  if (t === 0x02a || t === 0x032) return 0x038;
  return null;
}

/** "Out of arrows!\n" / "Out of bolts!\n" */
export function u6OutOfAmmunitionLineRuntime(ammunition: number): string {
  return ammunition === 0x037 ? "Out of arrows!" : "Out of bolts!";
}

/**
 * GetDamagePoints (C_2337_10E4): an actor's (bare hands) by its monster
 * class, an object's from D_1B55; -1 when it does none.
 */
export function u6DamagePointsRuntime(weapon: { type: number; actor: boolean }): number {
  if (weapon.actor) {
    const stats = u6MonsterClassStatsRuntime(u6MonsterClassRuntime(weapon.type));
    if (stats) return stats.dmg;
  }
  return u6ObjectDamagePointsRuntime(weapon.type);
}

/**
 * C_2337_27C5: the readied objects that do damage, in inventory order, at
 * most eight. None means bare hands.
 */
export function u6ReadiedWeaponsRuntime<T extends { type: number }>(readied: readonly T[]): T[] {
  return readied.filter((obj) => u6ObjectDamagePointsRuntime(obj.type) >= 0).slice(0, 8);
}

/** C_2337_27C5's line after "Attack": "with ship cannons-", "with bare hands-" or "with <weapon>-". */
export function u6AttackWithTextRuntime(weaponName: string | null, aboardShip: boolean): string {
  if (weaponName !== null) return `with ${weaponName}-`;
  return aboardShip ? "with ship cannons-" : "with bare hands-";
}

/** A fighter's side of the hit test: its type, and its GetStr and GetDex (curse and sleep already applied). */
export type U6CombatantRuntime = { type: number; str: number; dex: number };

/** The weapons that hit by strength (C_2337_18CF). */
const STR_WEAPONS: ReadonlySet<number> = new Set([0x004, 0x022, 0x027, 0x02c]);

/**
 * __AttackTest (C_2337_18CF) on an actor: the glass sword always hits;
 * otherwise OSI_rand(1, 30) >= (defender's DEX + 30 - attacker's STR or DEX) / 2.
 * `weaponType` null is bare hands, which hit by strength for a class with MONSTER_0020.
 */
export function u6AttackTestRuntime(attacker: U6CombatantRuntime, defender: U6CombatantRuntime, weaponType: number | null, rand: U6CombatRandRuntime): boolean {
  if (weaponType !== null && (weaponType & 0x3ff) === U6_OBJ_GLASS_SWORD) return true;
  const byStr = weaponType === null
    ? (u6MonsterFlagsRuntime(attacker.type) & U6_MONSTER_FLAG.STR_ATTACK) !== 0
    : STR_WEAPONS.has(weaponType & 0x3ff);
  const strDex = byStr ? attacker.str : attacker.dex;
  return rand(1, 30) >= Math.trunc((defender.dex + 30 - strDex) / 2);
}

/** COMBAT_TestIntel (C_2337_0482): whether the one a spell is laid on shrugs it off, INT/2 + 15 - the caster's INT beating 1d30. */
export function u6TestIntelRuntime(casterInt: number, targetInt: number, rand: U6CombatRandRuntime): boolean {
  return Math.trunc(targetInt / 2) + 15 - casterInt > rand(1, 30);
}

/** __TryHit's halving: undead take half from all but the glass sword, the triple crossbow and the magic bow. */
export function u6UndeadDamageRuntime(damage: number, defenderType: number, weaponType: number | null): number {
  if (!(u6MonsterFlagsRuntime(defenderType) & U6_MONSTER_FLAG.UNDEAD)) return damage;
  const t = weaponType === null ? -1 : weaponType & 0x3ff;
  if (t === U6_OBJ_GLASS_SWORD || t === 0x032 || t === 0x036) return damage;
  return (damage + 1) >> 1;
}

/**
 * __GetProtection (C_2337_09BF): the armour points (GetArmorPoints) of what
 * an actor has equipped, 3 less when it is cursed and 3 more when protected.
 */
export function u6ProtectionRuntime(equippedTypes: readonly number[], cursed: boolean, isProtected: boolean): number {
  let points = 0;
  for (const type of equippedTypes) points += u6ArmorPointsRuntime(type);
  if (cursed) points -= 3;
  if (isProtected) points += 3;
  return points;
}

/**
 * __DoHit's roll (C_2337_1D20): OSI_rand(1, damage) for damage 2..254, less
 * OSI_rand(1, armour) when there is armour and the damage is not 255.
 * At most 0 is a graze.
 */
export function u6HitPointsRollRuntime(damage: number, armour: number, rand: U6CombatRandRuntime): number {
  let hit = damage === -1 ? 1 : damage;
  if (hit > 1 && hit < 255) hit = rand(1, hit);
  if (armour > 0 && hit < 255) hit -= rand(1, armour);
  return hit;
}

/** The modes a critical wound does not send into retreat (COMBAT_displaySeverity). */
const STEADFAST_MODES: ReadonlySet<number> = new Set([U6_AI.BERSEK, U6_AI.IMMOBILE, U6_AI.COMMAND, U6_AI.FRONT, U6_AI.FOLLOW, U6_AI.MOTIONLESS]);

/**
 * COMBAT_displaySeverity (C_2337_198F) for a creature: the line ("`guard
 * barely wounded." and so on, "" when it is not shown) and whether it
 * retreats, which a critical wound makes one with INT 5 or more do unless
 * it is berserk, immobile or motionless.
 */
export function u6CreatureSeverityRuntime(name: string, c: { hp: number; level: number; int: number; mode: number }): { line: string; retreat: boolean } {
  if (c.hp === 0) return { line: "", retreat: false };
  const band = Math.trunc((c.hp << 2) / u6MaxHpRuntime(c.level));
  if (band >= 4) return { line: "", retreat: false };
  if (band === 0) return { line: `\`${name} critical!`, retreat: c.int >= 5 && !STEADFAST_MODES.has(c.mode) };
  return { line: `\`${name} ${["", "heavily", "lightly", "barely"][band]} wounded.`, retreat: false };
}

/** DeadShape (D_1A29): the body a type leaves, as type and frame. */
const DEAD_SHAPES: ReadonlyMap<number, { type: number; frame: number }> = new Map([
  [0x1ae, { type: 0x086, frame: 1 }], [0x16f, { type: 0x153, frame: 0 }], [0x16b, { type: 0x153, frame: 0 }],
  [0x173, { type: 0x153, frame: 0 }], [0x172, { type: 0x153, frame: 1 }], [0x1a8, { type: 0x154, frame: 3 }],
  [0x17c, { type: 0x153, frame: 2 }], [0x17b, { type: 0x153, frame: 2 }], [0x183, { type: 0x153, frame: 3 }],
  [0x17a, { type: 0x153, frame: 3 }], [0x17e, { type: 0x153, frame: 4 }], [0x180, { type: 0x153, frame: 5 }],
  [0x179, { type: 0x153, frame: 5 }], [0x178, { type: 0x153, frame: 6 }], [0x19a, { type: 0x153, frame: 7 }],
  [0x182, { type: 0x153, frame: 7 }], [0x188, { type: 0x153, frame: 7 }], [0x17d, { type: 0x153, frame: 8 }],
  [0x181, { type: 0x153, frame: 8 }], [0x187, { type: 0x153, frame: 8 }], [0x17f, { type: 0x153, frame: 8 }],
  [0x170, { type: 0x153, frame: 9 }], [0x16a, { type: 0x155, frame: 3 }]
]);

/** OBJ_152: blood. */
export const U6_OBJ_BLOOD = 0x152;

/**
 * SetTypeUnconscious (C_2337_05B4) for a creature that died: what is left of
 * it, as type and frame (its body from DeadShape; with none, itself, unless
 * its class is MONSTER_0800 or MONSTER_1000, which are deleted; a
 * MONSTER_1000 class leaves no body even with one), and whether it bleeds
 * (MONSTER_2000, OBJ_187, OBJ_188), the blood's frame being OSI_rand(0, 2).
 */
export function u6CreatureDeathRuntime(type: number, frame: number): { remains: { type: number; frame: number } | null; bleeds: boolean } {
  const t = type & 0x3ff;
  const flags = u6MonsterFlagsRuntime(t);
  const shape = DEAD_SHAPES.get(t);
  let remains: { type: number; frame: number } | null;
  if (shape && !(flags & U6_MONSTER_FLAG.VANISHES)) remains = shape;
  else if (u6MonsterClassRuntime(t) >= 0 && (flags & (U6_MONSTER_FLAG.NO_BODY | U6_MONSTER_FLAG.VANISHES))) remains = null;
  else remains = { type: t, frame };
  const bleeds = (flags & U6_MONSTER_FLAG.BLEEDS) !== 0 || t === 0x187 || t === 0x188;
  return { remains, bleeds };
}

/** Is_ATKPLR: an EVIL or CHAOTIC actor (alignment bit 0x20). */
export function u6AttacksPlayersRuntime(alignment: number): boolean {
  return (alignment & 0x20) !== 0;
}

/** LooseHP's experience for killing a creature that attacks players: its class's six values summed, over four. */
export function u6KillExperienceRuntime(type: number, alignment: number): number {
  if (!u6AttacksPlayersRuntime(alignment)) return 0;
  const s = u6MonsterClassStatsRuntime(u6MonsterClassRuntime(type));
  return s ? (s.str + s.dex + s.int + s.arm + s.dmg + s.hp) >> 2 : 0;
}

/** AddXP (C_2337_04F4): experience up to 9999. */
export function u6AddExperienceRuntime(exp: number, add: number): number {
  return exp < 9999 - add ? exp + add : 9999;
}

/** Whether a type never loses hit points (IsMonster_IM). */
export function u6IsImmortalRuntime(type: number): boolean {
  return u6MonsterClassRuntime(type) === CLASS_IMMORTAL;
}
