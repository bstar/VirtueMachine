/**
 * A creature's blow (__TryHit, C_2337_214D, as COMBAT_AI_Assault strikes),
 * after it has turned to face its opponent (`u6CreatureTryHitRuntime`): the
 * missile, the hit test and what the blow does (__DoHit) to the player
 * character or creature it strikes, in the original's order and with its
 * rolls.
 *
 * Ported: melee blows and the missiles of bows and crossbows (an arrow or
 * bolt used for each), at player characters and creatures; the graze, the
 * wound, death and poison; and the magic arrow, fireball, lightning,
 * sleep, poison, paralyze, charm, fire field, flame wind, web, explosion,
 * invisibility, fear, insect swarm, explosion, energy wind and chain bolt a
 * creature casts (OBJ_150), and the wisp's teleport; the slug's acid and the
 * gremlin's theft; the corpser's drag under; a thrown spear, axe or
 * dagger, which lands where it falls. Not ported (the blow is not struck, as the caller is told before
 * anything is rolled): the other spells and OBJ_039, wands, the glass sword, the
 * triple crossbow, the boomerang's return and the other missiles
 * `u6MissilePortedRuntime` leaves out; and a missile that comes down on a person (NPC) or an object it could strike.
 */

import {
  u6AmmunitionForRuntime,
  u6AttackIsMissileRuntime,
  u6AttackTestRuntime,
  u6DamagePointsRuntime,
  u6HitPointsRollRuntime,
  u6IsThrownWeaponRuntime,
  u6MissilePortedRuntime,
  u6TestIntelRuntime,
  u6MonsterFlagsRuntime,
  u6UndeadDamageRuntime,
  u6CreatureSeverityRuntime,
  U6_MONSTER_FLAG,
  U6_OBJ_GLASS_SWORD,
  type U6CombatRandRuntime,
  type U6CombatantRuntime
} from "../common/u6_combat.ts";
import { U6_NPC_STATUS, u6GetIntRuntime, type U6ActorStatsRuntime } from "../common/u6_actor_stats.ts";
import { u6MonsterClassRuntime, U6_AI, U6_ALIGNMENT, type U6CreatureWeaponRuntime } from "../common/u6_creature.ts";
import {
  U6_EXPLOSION_OFFSETS, U6_EXPLOSION_RANGE, U6_MAGIC_WIND_ATTR, U6_MAGIC_WIND_RANGE, U6_MISSILE_ATTR, U6_TILE_WEB, U6_WEB_ATTR, U6_WEB_RANGE, u6MagicWindTargetsRuntime, u6MissileFlightRuntime, u6WebTargetsRuntime
} from "../common/u6_missiles.ts";
import { u6CreatureCharmRuntime, u6CreatureDexRuntime, u6CreatureFallAsleepRuntime, u6CreatureIntRuntime, u6CreatureStopCharmRuntime, u6CreatureStrRuntime, u6CreatureWakeRuntime } from "./creature_ailments_runtime.ts";
import {
  u6DoHitCreatureRuntime, u6DoHitObjectRuntime, u6LooseHpCreatureRuntime, u6StruckReactionRuntime,
  type BlowMissileRuntime, type U6ObjectLossRuntime, type U6ObjectTargetRuntime
} from "./combat_runtime.ts";
import { U6_OBJ_CREATURE_SPELL, type U6PossessionRuntime } from "../common/u6_creature_possessions.ts";
import { u6EggGenerateRuntime } from "./creature_generate_runtime.ts";
import type { CreatureStoreRuntime, ServerCreatureRuntime } from "./creature_runtime.ts";
import { u6LooseHpRuntime, u6SeverityLineRuntime } from "./trap_runtime.ts";

/** A player character a creature may strike. */
export type CreatureFoePlayerRuntime = {
  kind: "player";
  key: string;
  /** GetObjectString. */
  name: string;
  x: number;
  y: number;
  /** Its type, GetStr and GetDex, for the hit test. */
  combatant: U6CombatantRuntime;
  stats: U6ActorStatsRuntime;
  /** __GetProtection: its readied armour, cursed and protected. */
  armour: number;
  /** FindInv: what it holds itself (not inside a container), in inventory order. */
  inventory: readonly { key: string; type: number; frame: number }[];
};

/** Whom a creature's blow is aimed at, or strikes: a player character or a creature. */
export type CreatureFoeRuntime = CreatureFoePlayerRuntime | { kind: "creature"; creature: ServerCreatureRuntime };

/** C_2337_08F1 for a creature's missile: who is struck on the cell, the attacker itself, an object, nothing, or what this port does not strike yet. */
export type CreatureMissileCellRuntime = CreatureFoeRuntime | { kind: "self" } | { kind: "none" } | U6ObjectTargetRuntime | { kind: "unported" };

/**
 * An actor C_1944_0F02 may chain a bolt to: alive, where it stands (its
 * head), whether it is invisible (IsInvisible) or a player character
 * (IsPlrControl), and the foe, or null for one this port does not strike yet.
 */
export type ChainActorRuntime = { order: number; x: number; y: number; invisible: boolean; player: boolean; foe: CreatureFoeRuntime | null };

/** An actor a magic wind sweeps over: its place in the collision mask's order, and the foe, or null for one this port does not strike yet. */
export type SweptActorRuntime = { order: number; foe: CreatureFoeRuntime | null };

export type CreatureBlowRuntime = {
  attacker: ServerCreatureRuntime;
  weapon: U6CreatureWeaponRuntime;
  /** The opponent (Selection.obj), where it stands. */
  target: CreatureFoeRuntime;
  /** C_2337_0A4E: its Leader, awake and able, stands within one; it will not shoot. */
  interfered: boolean;
  rand: U6CombatRandRuntime;
  /** GetObjectString of a creature: its look name. */
  nameOf: (type: number, frame: number) => string;
  /** MapX, MapY: the centre of the screen, where a wisp teleports about and fear and insect swarm are cast; in multiplayer, the cell of the player nearest the attacker. */
  centre: { x: number; y: number };
  /** C_1E0F_000F for a creature: whether it may stand on the cell (a slime divides, a wisp teleports). */
  canStand: (creature: ServerCreatureRuntime, x: number, y: number) => boolean;
  missile: {
    /** The missile's tile (C_2337_0B99's protTile). */
    tile: number;
    /** Missiles' test of a cell: its map tile and objects let a missile in (a window only `adjacent` to the source). */
    enters: (x: number, y: number, adjacent: boolean) => boolean;
    at: (x: number, y: number) => CreatureMissileCellRuntime;
    /**
     * Missiles' sweep of a cell, for a magic wind: the actors on it (none
     * when its map tile stops missiles, a window only `adjacent` to the
     * source), and whether the missile enters it.
     */
    /**
     * Whether an object holds a trap (FindInvType OBJ_151 SPELL_16). Broken
     * by a creature, it would spring on Party[Active], which multiplayer has
     * no one answer for; this port does not strike such an object yet.
     */
    trapped?: (object: U6ObjectTargetRuntime) => boolean;
    sweep: (x: number, y: number, adjacent: boolean) => { actors: readonly SweptActorRuntime[]; enters: boolean };
    /** FindLoc's actors on a cell, whatever its tile (Explosion's centre). */
    actorsOn: (x: number, y: number) => readonly SweptActorRuntime[];
    /**
     * The living actors on the attacker's level, in object order, that
     * COMBAT_canSee does not rule out whoever looks (not dragged under, not
     * a closed corpser, not IsTileIg): C_1944_0F02's candidates.
     */
    actors: () => readonly ChainActorRuntime[];
  };
};

export type CreatureBlowResultRuntime = {
  /** Console text: '`' marks a capital. */
  text: string;
  /** The missile flown, for drawing. */
  missile: BlowMissileRuntime | null;
  /**
   * Fields laid: a fire field (C_1944_27AF) on the opponent's cell, or
   * webs (C_1944_35EC) about the opponent. Each is AddObj'd, kept only if
   * C_1E0F_000F lets it stand on its cell, else deleted.
   */
  fields?: { type: number; x: number; y: number }[];
  /** The web's nine missiles flown at `to`, for drawing. */
  web?: { from: { x: number; y: number }; to: { x: number; y: number } };
  /** The explosion (C_2FC1_10D2) of the explosion spell, for drawing; AfterExplosion follows it there. */
  explosion?: { x: number; y: number; tile: number };
  /** A magic wind blown at `to`, for drawing. */
  wind?: { from: { x: number; y: number }; to: { x: number; y: number }; tile: number };
  /** A chain bolt's later missiles (C_1944_1038), each from the one struck before, for drawing. */
  chain?: BlowMissileRuntime[];
  /**
   * A spear, axe or dagger thrown beyond reach (C_2337_0B99): taken from the
   * thrower, and where it lands (D_EBFE), or null when it is lost on an actor.
   */
  thrown?: { type: number; frame: number; to: { x: number; y: number } | null };
  /** The player characters struck: their stats may have changed. */
  struckPlayers: string[];
  /** LooseHP on an object a missile came down on: its quantity worn down, or it broke. A mirror's karma is no player's. */
  objects?: U6ObjectLossRuntime[];
  /** Objects a player character held that a slug dissolved or a gremlin stole (DeleteObj): their keys. */
  lost?: string[];
};

/** IsMonster_DR: the corpser's class, whose blow drags under. */
const CLASS_DRAGS = 0x08;
/** IsMonster_AC: the slug's class, whose blow dissolves; IsMonster_SF: the gremlin's, whose blow robs. */
const CLASS_ACID = 0x00;
const CLASS_ROBS = 0x17;
/** D_1B7A: what acid dissolves (armour and weapons). */
const DISSOLVABLE: ReadonlySet<number> = new Set([
  0x002, 0x003, 0x004, 0x005, 0x007, 0x00a, 0x00b, 0x00c, 0x00d, 0x00f, 0x013, 0x014, 0x015, 0x016, 0x023, 0x026, 0x02b, 0x071, 0x072
]);
/** D_1BA2: what a gremlin robs (food). */
const ROBBABLE: ReadonlySet<number> = new Set([0x080, 0x081, 0x082, 0x083, 0x084, 0x085, 0x087, 0x0d1, 0x0d2, 0x0d3]);

/**
 * C_2337_1A99: of the objects the victim holds (FindInv) whose type is in
 * the list, the first, each later one taking its place on a coin's toss.
 * The index, or -1 for none.
 */
function pickHeld(held: readonly { type: number }[], types: ReadonlySet<number>, rand: U6CombatRandRuntime): number {
  let picked = -1;
  held.forEach((obj, i) => {
    if (types.has(obj.type) && (picked < 0 || rand(0, 1))) picked = i;
  });
  return picked;
}

/** A victim of __DoHit's class effects: its name, what it holds, how it loses one, and how it is poisoned. */
type AfflictedRuntime = {
  name: string;
  /** SetDraggedUnder. */
  dragUnder: () => void;
  held: readonly { type: number; frame: number }[];
  lose: (index: number) => void;
  poisoned: () => void;
};
/** Spells, wands, the glass sword, the triple crossbow, the boomerang, and the weapons C_2337_0B99 takes from the attacker. */
const UNPORTED_WEAPONS: ReadonlySet<number> = new Set([0x039, 0x150, 0x04f, 0x050, U6_OBJ_GLASS_SWORD, 0x032, 0x031, 0x053, 0x05b]);
/** SPELL_11, SPELL_12, SPELL_14, SPELL_22, SPELL_33, SPELL_44, SPELL_45, SPELL_50, SPELL_53. */
const SPELL_MAGIC_ARROW = 0x11;
const SPELL_POISON = 0x12;
const SPELL_SLEEP = 0x14;
const SPELL_FIREBALL = 0x22;
const SPELL_EXPLOSION = 0x41;
const SPELL_INSECT_SWARM = 0x42;
const SPELL_FIRE_FIELD = 0x33;
const SPELL_LIGHTNING = 0x44;
const SPELL_PARALYZE = 0x45;
const SPELL_CHARM = 0x50;
const SPELL_FLAME_WIND = 0x53;
const SPELL_WEB = 0x59;
const SPELL_CONJURE = 0x31;
const SPELL_SUMMON = 0x77;
const SPELL_CHAIN_BOLT = 0x60;
const SPELL_ENERGY_WIND = 0x62;
const SPELL_FEAR = 0x63;
const SPELL_INVISIBILITY = 0x80;
/** OBJ_035, the web C_1944_35EC lays. */
const OBJ_WEB = 0x035;
const SPELL_TELEPORT = 0x81;
/** OBJ_175, the wisp: the one creature __TryHit teleports for SPELL_81. */
const OBJ_WISP = 0x175;
/** TeleportMsg (D_356A_021D), printed with the console on. */
const TELEPORT_TEXT = "Wisp teleports!\n";
/** MONSTER_IS: sleep does not take it. MONSTER_IP: nor poison. MONSTER_IF: fire does it no harm. MONSTER_DF: fire does it double. */
const MONSTER_IS = 0x0001;
/** MONSTER_ID (IsMonster_0002): fear does not take it. */
const MONSTER_ID = 0x0002;
const MONSTER_IP = 0x0004;
const MONSTER_IF = 0x0008;
const MONSTER_DF = 0x0010;

/** The opponent of a spell, as the spell weighs it: its type, and GetStr, GetDex and GetInt. */
type SpellTargetRuntime = { type: number; str: number; dex: number; int: number };

/**
 * A spell C_1944_12FC casts as a missile, that this port casts for a
 * creature, and its missile's tile. One that does harm gives the points it
 * strikes for, or null when it does nothing (rolled in the original's
 * order); the hit points C_2337_1C1E is told; and whether
 * COMBAT_displaySeverity weighs the wound before C_2337_1C1E rather than
 * after. One that ails gives the ailment it lays on, or null.
 */
type CreatureSpellRuntime = { tile: number } & ({
  /** __TryHit's own SPELL_81 for a wisp: it teleports about the centre of the screen (COMBAT_TryTeleport). */
  kind: "teleport";
} | {
  /** A field laid where the missile comes down (C_1944_27AF): the field's type. */
  kind: "field";
  field: number;
} | {
  /** C_1944_35EC: webs (OBJ_035) about the opponent, once all nine of C_2FC1_131E's missiles reach their cells. */
  kind: "web";
} | {
  /** C_1944_34CF: eight swarms of insects (OBJ_157) about the centre of the screen, on the caster's side. */
  kind: "swarm";
} | {
  /** C_1944_2BFD: a creature conjured (SPELL_31) or a daemon summoned (SPELL_77) about the centre of the screen. */
  kind: "summon";
} | {
  /** C_1944_4260: the caster turns invisible (SetInvisible), unless it is already. */
  kind: "invisibility";
} | {
  /** C_1944_2A15's fear: C_1944_29AA on the first object of each cell within seven of the centre of the screen. */
  kind: "fear";
} | {
  /** C_1944_1038: a bolt that strikes the opponent, then leaps to the nearest actor, up to six times. */
  kind: "chain";
} | {
  /**
   * A missile at the opponent, a magic wind (C_1944_3DB8) that strikes every
   * actor it sweeps over, or a missile whose explosion (C_1944_256A) strikes
   * every actor it reaches.
   */
  kind: "harm" | "wind" | "explosion";
  damage: (caster: ServerCreatureRuntime, target: SpellTargetRuntime, rand: U6CombatRandRuntime) => number | null;
  told: (damage: number) => number;
  weighFirst: boolean;
} | {
  kind: "ail";
  ailment: (caster: ServerCreatureRuntime, target: SpellTargetRuntime, rand: U6CombatRandRuntime) => SpellAilmentRuntime | null;
});

type HarmSpellRuntime = CreatureSpellRuntime & { kind: "harm" | "wind" | "explosion" };

/** What an ailing spell lays on: SetAsleep (and SetTypeUnconscious), SetPoisoned, SetParalyzed, or charm (C_1944_0CA3). */
type SpellAilmentRuntime = "sleep" | "poison" | "paralyze" | "charm";

/** COMBAT_TestIntel (C_2337_0482): the opponent shrugs the spell off when INT/2 + 15 - the caster's INT beats 1d30. */
function testIntel(caster: ServerCreatureRuntime, target: SpellTargetRuntime, rand: U6CombatRandRuntime): boolean {
  return u6TestIntelRuntime(u6CreatureIntRuntime(caster), target.int, rand);
}

/** C_1944_1232's points: 1 to 20, twice that to a class fire burns double, null for one it does not harm. */
function fireDamage(_caster: ServerCreatureRuntime, target: SpellTargetRuntime, rand: U6CombatRandRuntime): number | null {
  const flags = u6MonsterFlagsRuntime(target.type);
  if (flags & MONSTER_IF) return null;
  return flags & MONSTER_DF ? rand(1, 20) << 1 : rand(1, 20);
}

const CREATURE_SPELLS: ReadonlyMap<number, CreatureSpellRuntime> = new Map<number, CreatureSpellRuntime>([
  // C_1944_0B85: C_1944_0278 lets the opponent shrug it off, else 1 to 10 points.
  [SPELL_MAGIC_ARROW, {
    kind: "harm", tile: 0x236,
    damage: (caster, target, rand) => Math.trunc((Math.trunc(target.dex / 2) + 30 - u6CreatureIntRuntime(caster)) / 2) > rand(1, 30) ? null : rand(1, 10),
    told: (damage) => damage, weighFirst: false
  }],
  // C_1944_1232: 1 to 20, twice that to a class fire burns double, nothing to one it does not harm.
  [SPELL_FIREBALL, { kind: "harm", tile: 0x17e, damage: fireDamage, told: () => 1, weighFirst: false }],
  // C_1944_256A: a missile (TIL_189), then an explosion of fire (TIL_17E), C_1944_1232 on each actor it reaches.
  [SPELL_EXPLOSION, { kind: "explosion", tile: 0x189, damage: fireDamage, told: () => 1, weighFirst: false }],
  [SPELL_TELEPORT, { kind: "teleport", tile: 0 }],
  [SPELL_INVISIBILITY, { kind: "invisibility", tile: 0 }],
  [SPELL_FEAR, { kind: "fear", tile: 0 }],
  [SPELL_INSECT_SWARM, { kind: "swarm", tile: 0 }],
  // C_1944_27AF: a fire field (OBJ_13D).
  [SPELL_FIRE_FIELD, { kind: "field", tile: 0x17e, field: 0x13d }],
  // C_1944_3DB8: C_1944_1232 on each actor the wind sweeps over.
  [SPELL_WEB, { kind: "web", tile: U6_TILE_WEB }],
  [SPELL_FLAME_WIND, { kind: "wind", tile: 0x18d, damage: fireDamage, told: () => 1, weighFirst: false }],
  // C_1944_3DB8: 1 to 30 to each actor the wind sweeps over, weighed before C_2337_1C1E.
  [SPELL_ENERGY_WIND, { kind: "wind", tile: 0x188, damage: (_caster, _target, rand) => rand(1, 30), told: () => 1, weighFirst: true }],
  [SPELL_CHAIN_BOLT, { kind: "chain", tile: 0x188 }],
  [SPELL_CONJURE, { kind: "summon", tile: 0 }],
  [SPELL_SUMMON, { kind: "summon", tile: 0 }],
  [SPELL_LIGHTNING, { kind: "harm", tile: 0x188, damage: (_caster, _target, rand) => rand(1, 30), told: () => 1, weighFirst: true }],
  // C_1944_0AD0: a class sleep takes, unless COMBAT_TestIntel lets it shrug it off.
  [SPELL_SLEEP, {
    kind: "ail", tile: 0x17d,
    ailment: (caster, target, rand) => u6MonsterFlagsRuntime(target.type) & MONSTER_IS || testIntel(caster, target, rand) ? null : "sleep"
  }],
  // C_1944_0B32: a class poison takes, unless C_1944_0232 lets it shrug it off.
  [SPELL_POISON, {
    kind: "ail", tile: 0x17c,
    ailment: (caster, target, rand) => u6MonsterFlagsRuntime(target.type) & MONSTER_IP
      || Math.trunc((Math.trunc(target.str / 2) + 30 - u6CreatureIntRuntime(caster)) / 2) > rand(1, 30) ? null : "poison"
  }],
  // Paralyze always takes.
  [SPELL_PARALYZE, { kind: "ail", tile: 0x17f, ailment: () => "paralyze" }],
  // C_1944_0CA3: COMBAT_TestIntel lets the opponent shrug it off; one charmed already is freed.
  [SPELL_CHARM, { kind: "ail", tile: 0x17f, ailment: (caster, target, rand) => testIntel(caster, target, rand) ? null : "charm" }]
]);

/** Whether this port casts the spell (an OBJ_150's quality) for a creature. */
export function u6CreatureSpellPortedRuntime(spell: number): boolean {
  return CREATURE_SPELLS.has(spell);
}

/** C_1944_12FC's range for these spells. */
const SPELL_RANGE = 8;
/** OBJ_165, which shows it has struck (SetFrame 1). */
const OBJ_165 = 0x165;

/** Whether this port strikes the creature's blow with the weapon at a foe `dx`, `dy` away. */
export function u6CreatureBlowPortedRuntime(attacker: ServerCreatureRuntime, weapon: U6CreatureWeaponRuntime, dx: number, dy: number): boolean {
  if (weapon.index < 0) return !u6AttackIsMissileRuntime(attacker.type, dx, dy);
  if (weapon.type === U6_OBJ_CREATURE_SPELL) return u6CreatureSpellPortedRuntime(attacker.possessions[weapon.index]?.qual ?? -1);
  if (UNPORTED_WEAPONS.has(weapon.type)) return false;
  if (!u6AttackIsMissileRuntime(weapon.type, dx, dy)) return true;
  return u6MissilePortedRuntime(weapon.type);
}

function foeAt(foe: CreatureFoeRuntime): { x: number; y: number } {
  return foe.kind === "player" ? foe : foe.creature;
}

function combatantOf(foe: CreatureFoeRuntime): U6CombatantRuntime {
  return foe.kind === "player" ? foe.combatant : { type: foe.creature.type, str: u6CreatureStrRuntime(foe.creature), dex: u6CreatureDexRuntime(foe.creature) };
}

/**
 * The blow, or null when this port does not strike it: then nothing has
 * changed or been rolled, except for a missile that comes down on what this
 * port does not strike, which has made its rolls.
 */
export function u6CreatureBlowRuntime(store: CreatureStoreRuntime, blow: CreatureBlowRuntime): CreatureBlowResultRuntime | null {
  const { attacker, weapon, rand } = blow;
  const out: CreatureBlowResultRuntime = { text: "", missile: null, struckPlayers: [] };
  const at = foeAt(blow.target);
  const dx = at.x - attacker.x;
  const dy = at.y - attacker.y;
  if (!u6CreatureBlowPortedRuntime(attacker, weapon, dx, dy)) return null;
  const self = weapon.index < 0;
  const weaponType = self ? null : weapon.type;
  const isMissile = u6AttackIsMissileRuntime(weapon.type, dx, dy);
  if (isMissile && blow.interfered) return out;
  if (weapon.type === U6_OBJ_CREATURE_SPELL) return castSpell(store, blow, attacker.possessions[weapon.index].qual, out);
  const points = u6DamagePointsRuntime({ type: weapon.type, actor: self });
  const damage = points < 0 ? 1 : points;
  const attackerCombatant: U6CombatantRuntime = { type: attacker.type, str: u6CreatureStrRuntime(attacker), dex: u6CreatureDexRuntime(attacker) };
  // __DoHit names its victim before the blow: a creature killed is named, not its body.
  const nameOf = (foe: CreatureFoeRuntime) => foe.kind === "player" ? foe.name : blow.nameOf(foe.creature.type, foe.creature.frame);
  let struck: CreatureMissileCellRuntime = blow.target;
  let hit = u6AttackTestRuntime(attackerCombatant, combatantOf(blow.target), weaponType, rand);
  if (isMissile) {
    let { x, y } = at;
    const tested = hit;
    if (!hit) {
      // A missile that misses goes astray, to a cell about its mark.
      x += rand(0, 2) - 1;
      y += rand(0, 2) - 1;
      struck = blow.missile.at(x, y);
    }
    const flight = u6MissileFlightRuntime({
      from: { x: attacker.x, y: attacker.y }, to: [{ x, y }], maxRange: weapon.range, tile: blow.missile.tile, attr: 0,
      enters: (tx, ty, adjacent) => blow.missile.enters(tx, ty, adjacent)
    });
    if (!flight.reached) {
      x = flight.ends[0].x;
      y = flight.ends[0].y;
      struck = blow.missile.at(x, y);
    }
    if (struck.kind === "unported" || (struck.kind === "object" && blow.missile.trapped?.(struck))) return null;
    out.missile = { from: { x: attacker.x, y: attacker.y }, to: { x, y }, tile: blow.missile.tile, range: weapon.range };
    useAmmunition(attacker, weapon.type);
    if (u6IsThrownWeaponRuntime(weapon.type) && (Math.abs(x - attacker.x) > 1 || Math.abs(y - attacker.y) > 1)) {
      const item = throwItem(attacker, weapon);
      const onActor = struck.kind === "player" || struck.kind === "creature" || struck.kind === "self";
      out.thrown = { type: item.type, frame: item.frame, to: onActor ? null : { ...flight.entered[0] } };
    }
    if (!tested) {
      // Tested again on what it came down on; the attacker tests against itself.
      if (struck.kind === "player" || struck.kind === "creature") hit = u6AttackTestRuntime(attackerCombatant, combatantOf(struck), weaponType, rand);
      else if (struck.kind === "self") hit = u6AttackTestRuntime(attackerCombatant, attackerCombatant, weaponType, rand);
      else hit = true;
    }
  }
  if (hit && struck.kind === "object") {
    const { text, lost } = u6DoHitObjectRuntime(store, { object: struck, name: blow.nameOf(struck.type, struck.frame), damage, weaponType, rand });
    if (lost) out.objects = [lost];
    out.text += text;
    return out;
  }
  if (!hit || (struck.kind !== "player" && struck.kind !== "creature") || (struck.kind === "creature" && struck.creature === attacker)) return out;
  if (attacker.type === OBJ_165 && attacker.frame === 0) attacker.frame = 1;
  const selected = struck === blow.target;
  const flags = u6MonsterFlagsRuntime(attacker.type);
  const cls = u6MonsterClassRuntime(attacker.type);
  /** __DoHit on a victim that lives: a corpser drags it under, a slug's acid dissolves, a gremlin robs, and a poisonous blow may poison. */
  const afflict = (victim: AfflictedRuntime) => () => {
    let text = "";
    if (cls === CLASS_DRAGS) {
      // MUS_0065(9) is not played.
      text += `\`${victim.name} dragged under!\n`;
      victim.dragUnder();
    }
    if (cls === CLASS_ACID) {
      const i = pickHeld(victim.held, DISSOLVABLE, rand);
      if (i >= 0) {
        text += `A slug dissolves ${victim.name}'s ${blow.nameOf(victim.held[i].type, victim.held[i].frame)}!\n`;
        victim.lose(i);
      }
    }
    if (cls === CLASS_ROBS) {
      const i = pickHeld(victim.held, ROBBABLE, rand);
      if (i >= 0) {
        text += `\`${victim.name} has been robbed!\n`;
        victim.lose(i);
      }
    }
    if (flags & U6_MONSTER_FLAG.POISONS && rand(0, 3) === 0) {
      victim.poisoned();
      text += `\`${victim.name} poisoned!\n`;
    }
    return text;
  };
  if (struck.kind === "creature") {
    const victim = struck.creature;
    const name = nameOf(struck);
    out.text += u6DoHitCreatureRuntime(store, {
      attacker: { key: `creature:${attacker.id}`, x: attacker.x, y: attacker.y, alignment: attacker.alignment, player: false },
      creature: victim, name, damage: u6UndeadDamageRuntime(damage, victim.type, weaponType), selected,
      rand, canStand: blow.canStand,
      effects: afflict({
        name, held: victim.possessions, lose: (i) => { victim.possessions.splice(i, 1); },
        dragUnder: () => { victim.draggedUnder = true; },
        poisoned: () => { victim.status = (victim.status ?? 0) | U6_NPC_STATUS.POISONED; }
      })
    }).text;
    return out;
  }
  out.struckPlayers.push(struck.key);
  const player = struck;
  out.text += doHitPlayer(player, u6UndeadDamageRuntime(damage, player.combatant.type, weaponType), rand, afflict({
    name: player.name, held: player.inventory,
    dragUnder: () => { player.stats.dragged_under = true; },
    lose: (i) => { (out.lost ??= []).push(player.inventory[i].key); },
    poisoned: () => { player.stats.npc_status |= U6_NPC_STATUS.POISONED; }
  }));
  return out;
}

/**
 * __TryHit's spell (OBJ_150, which costs no magic): C_1944_43D5 casts it
 * with the console off (TextOn 0), so only LooseHP's own text is seen.
 * C_1944_12FC flies its missile at the opponent, up to eight cells (a
 * field spell, C_1944_27AF, lays its field there if it reaches it); on
 * reaching it the spell strikes the opponent itself, whatever stands
 * between, for the points `CREATURE_SPELLS` gives (LooseHP). A spell that
 * does harm angers a creature struck
 * (C_2337_1C1E), and its wound is weighed (COMBAT_displaySeverity, which
 * may send it to retreat), in the spell's own order. The caster's
 * experience (AddXP) is not kept for creatures.
 */
function castSpell(store: CreatureStoreRuntime, blow: CreatureBlowRuntime, spellNum: number, out: CreatureBlowResultRuntime): CreatureBlowResultRuntime | null {
  const { attacker, rand } = blow;
  const spell = CREATURE_SPELLS.get(spellNum) as CreatureSpellRuntime;
  if (spell.kind === "wind") return castWind(store, blow, spell, out);
  if (spell.kind === "explosion") return castExplosion(store, blow, spell, out);
  if (spell.kind === "web") return castWeb(blow, out);
  if (spell.kind === "invisibility") {
    // MagicalHalo's flash is not drawn by this port.
    attacker.invisible = true;
    return out;
  }
  if (spell.kind === "fear") return castFear(store, blow, out);
  if (spell.kind === "swarm") return castSwarm(store, blow, out);
  if (spell.kind === "summon") return castSummon(store, blow, spellNum, out);
  if (spell.kind === "chain" && chainUnported(blow)) return null;
  // Not a wisp, SPELL_81 goes to C_1944_43D5, which this port does not cast.
  if (spell.kind === "teleport") return attacker.type === OBJ_WISP ? teleport(blow, out) : null;
  const at = foeAt(blow.target);
  const from = { x: attacker.x, y: attacker.y };
  const flight = u6MissileFlightRuntime({
    from, to: [{ x: at.x, y: at.y }], maxRange: SPELL_RANGE, tile: spell.tile, attr: 0,
    enters: (tx, ty, adjacent) => blow.missile.enters(tx, ty, adjacent)
  });
  out.missile = { from, to: flight.reached ? { x: at.x, y: at.y } : flight.ends[0], tile: spell.tile, range: SPELL_RANGE };
  // C_1944_27AF lays its field only when COMBAT_Missile reaches the opponent's cell.
  if (spell.kind === "field") {
    if (flight.reached) out.fields = [{ type: spell.field, x: at.x, y: at.y }];
    return out;
  }
  if (!flight.reached) return out;
  const target = blow.target;
  if (spell.kind === "chain") return chainBolt(store, blow, out);
  if (spell.kind === "ail") {
    const ailment = spell.ailment(attacker, spellTargetOf(target), rand);
    if (ailment) ail(target, ailment, attacker.alignment);
    if (ailment && target.kind === "player") out.struckPlayers.push(target.key);
    return out;
  }
  harm(store, blow, spell, target, out);
  return out;
}

/**
 * C_1944_2A15's fear, about the centre of the screen: on each cell from
 * seven before it to seven past it (by column), the first object, if an
 * actor (a creature here: it stands at its head), not GOOD, that
 * COMBAT_TestIntel does not let shrug it off and whose class is not
 * MONSTER_ID, takes fright (AI_FEAR). The caster is not spared. Its
 * console line and sound 14 are lost with the console off and are not
 * played by this port; people (NPCs) are not frightened until their
 * combat is ported.
 */
function castFear(store: CreatureStoreRuntime, blow: CreatureBlowRuntime, out: CreatureBlowResultRuntime): CreatureBlowResultRuntime {
  const { attacker, rand, centre } = blow;
  for (let x = centre.x - 7; x <= centre.x + 7; x++) {
    for (let y = centre.y - 7; y <= centre.y + 7; y++) {
      const creature = store.creatures.find((c) => c.z === attacker.z && c.x === x && c.y === y);
      if (!creature || creature.alignment === U6_ALIGNMENT.GOOD) continue;
      if (testIntel(attacker, spellTargetOf({ kind: "creature", creature }), rand)) continue;
      if (!(u6MonsterFlagsRuntime(creature.type) & MONSTER_ID)) creature.mode = U6_AI.FEAR;
    }
  }
  return out;
}

/** OBJ_157, the insects C_1944_34CF sends. */
const OBJ_INSECTS = 0x157;

/**
 * C_1944_34CF's insect swarm, about the centre of the screen: eight times,
 * EGG_generate makes insects (OBJ_157) there and up to eight cells within
 * five each way (OSI_rand(0, 10) - 5, x then y) are tried; on the first
 * C_1E0F_000F lets them stand on, they go there on the caster's side
 * (its alignment) and assault, else they are deleted. The spell's circle,
 * halo, console line and sound are not played by this port.
 */
function castSwarm(store: CreatureStoreRuntime, blow: CreatureBlowRuntime, out: CreatureBlowResultRuntime): CreatureBlowResultRuntime {
  const { attacker, rand, centre } = blow;
  for (let swarm = 0; swarm < 8; swarm++) {
    const insects = u6EggGenerateRuntime(store, OBJ_INSECTS, { x: centre.x, y: centre.y, z: attacker.z }, attacker.egg_key, rand);
    for (let i = 0; i < 8; i++) {
      const x = centre.x + rand(0, 10) - 5;
      const y = centre.y + rand(0, 10) - 5;
      if (!blow.canStand(insects, x, y)) continue;
      insects.x = x;
      insects.y = y;
      insects.alignment = attacker.alignment;
      insects.mode = U6_AI.ASSAULT;
      store.creatures.push(insects);
      break;
    }
  }
  return out;
}

/** OBJ_16F, the daemon SPELL_77 summons. */
const OBJ_DAEMON = 0x16f;

/** C_1944_2BFD's conjured creature for OSI_rand(0, 15): OBJ_173 to 3, OBJ_156 to 6, OBJ_169 to 9, OBJ_158 to 12, else OBJ_166. */
function conjuredType(roll: number): number {
  if (roll <= 3) return 0x173;
  if (roll <= 6) return 0x156;
  if (roll <= 9) return 0x169;
  if (roll <= 12) return 0x158;
  return 0x166;
}

/**
 * C_1944_2BFD's conjure and summon: the creature conjured is rolled
 * (OSI_rand(0, 15)) even for summon, which makes a daemon (OBJ_16F);
 * EGG_generate makes it at the centre of the screen, and up to eight cells
 * within five each way (OSI_rand(0, 10) - 5, x then y) are tried. On the
 * first C_1E0F_000F lets it stand on, it goes there and assaults, on the
 * caster's side, but for a summoned daemon that COMBAT_TestIntel lets
 * shrug the caster off: it is CHAOTIC ("Hostile daemon summoned."). With no
 * cell, it is deleted. The circle, halo, console and sound are not played.
 */
function castSummon(store: CreatureStoreRuntime, blow: CreatureBlowRuntime, spellNum: number, out: CreatureBlowResultRuntime): CreatureBlowResultRuntime {
  const { attacker, rand, centre } = blow;
  const conjured = conjuredType(rand(0, 15));
  const type = spellNum === SPELL_SUMMON ? OBJ_DAEMON : conjured;
  const made = u6EggGenerateRuntime(store, type, { x: centre.x, y: centre.y, z: attacker.z }, attacker.egg_key, rand);
  for (let i = 0; i < 8; i++) {
    const x = centre.x + rand(0, 10) - 5;
    const y = centre.y + rand(0, 10) - 5;
    if (!blow.canStand(made, x, y)) continue;
    made.x = x;
    made.y = y;
    const hostile = spellNum === SPELL_SUMMON && testIntel(attacker, spellTargetOf({ kind: "creature", creature: made }), rand);
    made.alignment = hostile ? U6_ALIGNMENT.CHAOTIC : attacker.alignment;
    made.mode = U6_AI.ASSAULT;
    store.creatures.push(made);
    return out;
  }
  return out;
}

/**
 * __TryHit's SPELL_81: the wisp is moved to the centre of the screen and
 * COMBAT_TryTeleport tries eight cells up to three away from there
 * (OSI_rand(1, 4) + OSI_rand(1, 4) - 5 each way); it goes to the first it
 * may stand on, or back where it was.
 */
function teleport(blow: CreatureBlowRuntime, out: CreatureBlowResultRuntime): CreatureBlowResultRuntime {
  const { attacker, rand } = blow;
  const back = { x: attacker.x, y: attacker.y };
  attacker.x = blow.centre.x;
  attacker.y = blow.centre.y;
  for (let i = 0; i < 8; i++) {
    const x = rand(1, 4) + rand(1, 4) + attacker.x - 5;
    const y = rand(1, 4) + rand(1, 4) + attacker.y - 5;
    if (blow.canStand(attacker, x, y)) {
      attacker.x = x;
      attacker.y = y;
      out.text += TELEPORT_TEXT;
      return out;
    }
  }
  attacker.x = back.x;
  attacker.y = back.y;
  return out;
}

/**
 * C_1944_35EC cast at the opponent's cell: C_2FC1_131E flies nine missiles,
 * to the eight cells about it and to it, up to seven cells; when every one
 * reaches its cell, a web is laid on each cell of the three by three, by
 * column, where C_1E0F_000F lets it stand. The console is off.
 */
function castWeb(blow: CreatureBlowRuntime, out: CreatureBlowResultRuntime): CreatureBlowResultRuntime {
  const from = { x: blow.attacker.x, y: blow.attacker.y };
  const at = foeAt(blow.target);
  const to = { x: at.x, y: at.y };
  const flight = u6MissileFlightRuntime({
    from, to: u6WebTargetsRuntime(to), maxRange: U6_WEB_RANGE, tile: U6_TILE_WEB, attr: U6_WEB_ATTR,
    enters: (tx, ty, adjacent) => blow.missile.enters(tx, ty, adjacent)
  });
  out.web = { from, to };
  if (!flight.reached) return out;
  out.fields = [];
  for (let x = to.x - 1; x <= to.x + 1; x++) {
    for (let y = to.y - 1; y <= to.y + 1; y++) out.fields.push({ type: OBJ_WEB, x, y });
  }
  return out;
}

/**
 * MagicWind (C_2FC1_11EB) blown from the caster at its opponent: five
 * missiles fan out about it, up to seven cells, and every actor on a cell
 * they enter is struck once, in actor order (Missiles' collision mask).
 * Null, with nothing rolled, when it sweeps over an actor this port does
 * not strike yet.
 */
function castWind(
  store: CreatureStoreRuntime, blow: CreatureBlowRuntime, spell: HarmSpellRuntime, out: CreatureBlowResultRuntime
): CreatureBlowResultRuntime | null {
  const from = { x: blow.attacker.x, y: blow.attacker.y };
  const at = foeAt(blow.target);
  const to = { x: at.x, y: at.y };
  const swept = new Map<number, CreatureFoeRuntime>();
  let unported = false;
  u6MissileFlightRuntime({
    from, to: u6MagicWindTargetsRuntime(from, to), maxRange: U6_MAGIC_WIND_RANGE, tile: spell.tile, attr: U6_MAGIC_WIND_ATTR,
    enters: (x, y, adjacent) => {
      const cell = blow.missile.sweep(x, y, adjacent);
      for (const actor of cell.actors) {
        if (actor.foe) swept.set(actor.order, actor.foe);
        else unported = true;
      }
      return cell.enters;
    }
  });
  if (unported) return null;
  out.wind = { from, to, tile: spell.tile };
  for (const order of [...swept.keys()].sort((a, b) => a - b)) harm(store, blow, spell, swept.get(order) as CreatureFoeRuntime, out);
  return out;
}

/** The fire of the explosion spell's explosion (C_1944_256A's TIL_17E). */
const EXPLOSION_TILE = 0x17e;

/**
 * C_1944_256A's explosion spell: COMBAT_Missile flies TIL_189 at the
 * opponent, up to eight cells; only if it reaches its cell does Explosion
 * (C_2FC1_10D2) go off there. Its sixteen missiles, up to three cells,
 * collect every actor on each cell they enter (in actor order), then the
 * actors on the centre cell; C_1944_1232 strikes each in turn, and
 * AfterExplosion (the caller's) sets off the powder kegs and blows up the
 * doors about the centre. The console stays quiet (SpellResult -1). An
 * explosion that would reach a person (NPC) is not cast: nothing is rolled.
 */
function castExplosion(
  store: CreatureStoreRuntime, blow: CreatureBlowRuntime, spell: HarmSpellRuntime, out: CreatureBlowResultRuntime
): CreatureBlowResultRuntime | null {
  const from = { x: blow.attacker.x, y: blow.attacker.y };
  const at = foeAt(blow.target);
  const flight = u6MissileFlightRuntime({
    from, to: [{ x: at.x, y: at.y }], maxRange: SPELL_RANGE, tile: spell.tile, attr: 0,
    enters: (tx, ty, adjacent) => blow.missile.enters(tx, ty, adjacent)
  });
  const missile = { from, to: flight.reached ? { x: at.x, y: at.y } : flight.ends[0], tile: spell.tile, range: SPELL_RANGE };
  if (!flight.reached) {
    out.missile = missile;
    return out;
  }
  const swept = new Map<number, CreatureFoeRuntime>();
  let unported = false;
  const take = (actors: readonly SweptActorRuntime[], into: (actor: SweptActorRuntime) => void) => {
    for (const actor of actors) {
      if (actor.foe) into(actor);
      else unported = true;
    }
  };
  u6MissileFlightRuntime({
    from: at, to: U6_EXPLOSION_OFFSETS.map((o) => ({ x: at.x + o.dx, y: at.y + o.dy })), maxRange: U6_EXPLOSION_RANGE,
    tile: EXPLOSION_TILE, attr: U6_MISSILE_ATTR.TRAIL | U6_MISSILE_ATTR.EXPLOSION_SOUND,
    enters: (x, y, adjacent) => {
      const cell = blow.missile.sweep(x, y, adjacent);
      take(cell.actors, (actor) => swept.set(actor.order, actor.foe as CreatureFoeRuntime));
      return cell.enters;
    }
  });
  const hits = [...swept.keys()].sort((a, b) => a - b).map((order) => swept.get(order) as CreatureFoeRuntime);
  take(blow.missile.actorsOn(at.x, at.y), (actor) => hits.push(actor.foe as CreatureFoeRuntime));
  if (unported) return null;
  out.missile = missile;
  out.explosion = { x: at.x, y: at.y, tile: EXPLOSION_TILE };
  for (const foe of hits) harm(store, blow, spell, foe, out);
  return out;
}

/** C_1944_1038's bolt: 1 to 30, C_2337_1C1E told 1 before COMBAT_displaySeverity (only the first it strikes is told). */
const CHAIN_BOLT: HarmSpellRuntime = { kind: "harm", tile: 0x188, damage: (_caster, _target, rand) => rand(1, 30), told: () => 1, weighFirst: false };
/** C_1944_0F02 looks no further than four cells from the centre of the screen. */
const CHAIN_REACH = 4;
/** C_1944_1038 leaps up to six times. */
const CHAIN_LEAPS = 6;

function sameFoe(a: CreatureFoeRuntime, b: CreatureFoeRuntime): boolean {
  if (a.kind === "player") return b.kind === "player" && a.key === b.key;
  return b.kind === "creature" && a.creature === b.creature;
}

function nearCentre(blow: CreatureBlowRuntime, actor: { x: number; y: number }): boolean {
  return Math.abs(actor.x - blow.centre.x) <= CHAIN_REACH && Math.abs(actor.y - blow.centre.y) <= CHAIN_REACH;
}

/** A chain bolt that could leap to a person (NPC) about the centre of the screen is not cast: nothing is rolled. */
function chainUnported(blow: CreatureBlowRuntime): boolean {
  return blow.missile.actors().some((actor) => !actor.foe && nearCentre(blow, actor));
}

/**
 * C_1944_0F02: of the actors within four of the centre of the screen that
 * `from` sees (COMBAT_canSee: not invisible, but that one player character
 * sees another), other than it and not on its cell, the nearest; one as near
 * as the nearest so far takes its place on a coin's toss.
 */
function chainNext(blow: CreatureBlowRuntime, from: CreatureFoeRuntime): CreatureFoeRuntime | null {
  const at = foeAt(from);
  let best = 0x7fff;
  let next: CreatureFoeRuntime | null = null;
  for (const actor of blow.missile.actors()) {
    if (!actor.foe || sameFoe(actor.foe, from)) continue;
    if (actor.invisible && !(from.kind === "player" && actor.player)) continue;
    if (!nearCentre(blow, actor)) continue;
    const dist = (actor.x - at.x) ** 2 + (actor.y - at.y) ** 2;
    if (dist <= 0 || dist > best) continue;
    if (dist === best) {
      if (!blow.rand(0, 1)) next = actor.foe;
    } else {
      best = dist;
      next = actor.foe;
    }
  }
  return next;
}

/**
 * C_1944_1038's chain bolt, once C_1944_12FC's missile (TIL_188) reaches
 * the opponent: it strikes it for 1 to 30 (C_2337_1C1E told 1, then
 * COMBAT_displaySeverity); then, up to six times, C_1944_0F02 picks the
 * actor nearest the one last struck, and COMBAT_Missile flies TIL_188 from
 * that one to it, up to eight cells: if it reaches, it strikes for 1 to 30
 * and is weighed (no C_2337_1C1E), else the chain ends. The caster may be
 * struck too.
 */
function chainBolt(store: CreatureStoreRuntime, blow: CreatureBlowRuntime, out: CreatureBlowResultRuntime): CreatureBlowResultRuntime {
  let struck = blow.target;
  harm(store, blow, CHAIN_BOLT, struck, out);
  out.chain = [];
  for (let leap = 0; leap < CHAIN_LEAPS; leap++) {
    const next = chainNext(blow, struck);
    if (!next) break;
    const from = foeAt(struck);
    const to = foeAt(next);
    const flight = u6MissileFlightRuntime({
      from: { x: from.x, y: from.y }, to: [{ x: to.x, y: to.y }], maxRange: SPELL_RANGE, tile: CHAIN_BOLT.tile, attr: 0,
      enters: (tx, ty, adjacent) => blow.missile.enters(tx, ty, adjacent)
    });
    out.chain.push({
      from: { x: from.x, y: from.y }, to: flight.reached ? { x: to.x, y: to.y } : flight.ends[0], tile: CHAIN_BOLT.tile, range: SPELL_RANGE
    });
    if (!flight.reached) break;
    struck = next;
    harm(store, blow, CHAIN_BOLT, struck, out, false);
  }
  return out;
}

/**
 * A harmful spell striking `target`: LooseHP, then C_2337_1C1E and
 * COMBAT_displaySeverity in the spell's order (C_2337_1C1E left out when
 * not `told`).
 */
function harm(
  store: CreatureStoreRuntime, blow: CreatureBlowRuntime, spell: HarmSpellRuntime,
  target: CreatureFoeRuntime, out: CreatureBlowResultRuntime, told = true
): void {
  const { attacker, rand } = blow;
  const damage = spell.damage(attacker, spellTargetOf(target), rand);
  if (damage === null) return;
  if (target.kind === "player") {
    // C_2337_1C1E does nothing to one under player control; the severity is not shown.
    u6LooseHpRuntime(target.stats, damage);
    out.struckPlayers.push(target.key);
    return;
  }
  const creature = target.creature;
  const name = blow.nameOf(creature.type, creature.frame);
  out.text += u6LooseHpCreatureRuntime(store, creature, damage, rand, blow.canStand).text;
  const caster = { key: `creature:${attacker.id}`, x: attacker.x, y: attacker.y, alignment: attacker.alignment, player: false };
  const react = () => { if (told) u6StruckReactionRuntime(caster, creature, name, spell.told(damage), { karmaLoss: 0, hueAndCry: false }); };
  const weigh = () => { if (u6CreatureSeverityRuntime(name, creature).retreat) creature.mode = U6_AI.RETREAT; };
  if (spell.weighFirst) {
    weigh();
    react();
  } else {
    react();
    weigh();
  }
}

function spellTargetOf(foe: CreatureFoeRuntime): SpellTargetRuntime {
  if (foe.kind === "player") return { ...foe.combatant, int: u6GetIntRuntime(foe.stats) };
  return { ...combatantOf(foe), int: u6CreatureIntRuntime(foe.creature) };
}

/**
 * The ailment laid on, with COMBAT_showHit (which wakes a sleeper) as the
 * original calls it: before SetAsleep, after SetPoisoned and SetParalyzed.
 * A character asleep is not laid down in this port's drawing.
 */
function ail(foe: CreatureFoeRuntime, ailment: SpellAilmentRuntime, alignment: number): void {
  const bit = ailment === "poison" ? U6_NPC_STATUS.POISONED : ailment === "paralyze" ? U6_NPC_STATUS.PARALYZED : 0;
  if (ailment === "charm") {
    if (foe.kind === "player") {
      // COMBAT_stopCharm leaves one under player control GOOD; COMBAT_showHit wakes it if newly charmed.
      if (!foe.stats.charmed) foe.stats.npc_status &= ~U6_NPC_STATUS.ASLEEP;
      foe.stats.charmed = !foe.stats.charmed;
    } else if (foe.creature.charmed) u6CreatureStopCharmRuntime(foe.creature);
    else u6CreatureCharmRuntime(foe.creature, alignment);
    return;
  }
  if (foe.kind === "player") {
    foe.stats.npc_status |= bit;
    if (ailment === "sleep") foe.stats.npc_status |= U6_NPC_STATUS.ASLEEP;
    else foe.stats.npc_status &= ~U6_NPC_STATUS.ASLEEP;
    return;
  }
  const c = foe.creature;
  if (ailment === "sleep") {
    u6CreatureWakeRuntime(c);
    u6CreatureFallAsleepRuntime(c);
    return;
  }
  c.status = (c.status ?? 0) | bit;
  u6CreatureWakeRuntime(c);
}

/** C_2337_0B99: one arrow or bolt is used, from the first stack carried (SubQuan, or DeleteObj the last). */
/**
 * C_2337_0B99's thrown weapon: one of the type in the pack (INVEN), else
 * the one readied, taken from the thrower's possessions.
 */
function throwItem(attacker: ServerCreatureRuntime, weapon: U6CreatureWeaponRuntime): U6PossessionRuntime {
  const packed = attacker.possessions.findIndex((item) => !item.equipped && item.type === weapon.type);
  return attacker.possessions.splice(packed >= 0 ? packed : weapon.index, 1)[0];
}

function useAmmunition(attacker: ServerCreatureRuntime, weaponType: number): void {
  const ammunition = u6AmmunitionForRuntime(weaponType);
  if (ammunition === null) return;
  const i = attacker.possessions.findIndex((item) => item.type === ammunition);
  if (i < 0) return;
  if (attacker.possessions[i].quan > 1) attacker.possessions[i].quan -= 1;
  else attacker.possessions.splice(i, 1);
}

/**
 * __DoHit (C_2337_1D20) on a player character: grazed, or wounded (LooseHP);
 * killed; else poisoned perhaps, and how badly hurt. C_2337_1C1E does
 * nothing to one under player control. A character killed wakes in Lord
 * British's castle at its next turn.
 */
function doHitPlayer(foe: CreatureFoePlayerRuntime, damage: number, rand: U6CombatRandRuntime, effects: () => string): string {
  const hitPts = u6HitPointsRollRuntime(damage, foe.armour, rand);
  if (hitPts <= 0) {
    foe.stats.npc_status &= ~U6_NPC_STATUS.ASLEEP; // COMBAT_showHit
    return `\`${foe.name} grazed.\n`;
  }
  u6LooseHpRuntime(foe.stats, hitPts);
  if (foe.stats.hp === 0) return `\`${foe.name} killed!\n`;
  let text = effects();
  const severity = u6SeverityLineRuntime(foe.name, foe.stats);
  if (severity) text += `${severity}\n`;
  return text;
}

/** Console text as lines for a character's console log, '`' made a capital as the console prints it. */
export function u6ConsoleLinesRuntime(text: string): string[] {
  const lines = text.replace(/`([\s\S])/g, (_, c: string) => c.toUpperCase()).split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}
