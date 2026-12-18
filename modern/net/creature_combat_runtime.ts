/**
 * A creature's blow (__TryHit, C_2337_214D, as COMBAT_AI_Assault strikes),
 * after it has turned to face its opponent (`u6CreatureTryHitRuntime`): the
 * missile, the hit test and what the blow does (__DoHit) to the player
 * character or creature it strikes, in the original's order and with its
 * rolls.
 *
 * Ported: melee blows and the missiles of bows and crossbows (an arrow or
 * bolt used for each), at player characters and creatures; the graze, the
 * wound, death and poison. Not ported (the blow is not struck, as the caller
 * is told before anything is rolled): spells (OBJ_039, OBJ_150), thrown
 * weapons, wands, the glass sword, the triple crossbow, the boomerang's
 * return and the other missiles `u6MissilePortedRuntime` leaves out; the
 * classes that drag under, dissolve or rob; and a missile that comes down on
 * a person (NPC) or an object it could strike.
 */

import {
  u6AmmunitionForRuntime,
  u6AttackIsMissileRuntime,
  u6AttackTestRuntime,
  u6DamagePointsRuntime,
  u6HitPointsRollRuntime,
  u6IsThrownWeaponRuntime,
  u6MissilePortedRuntime,
  u6MonsterFlagsRuntime,
  u6UndeadDamageRuntime,
  U6_MONSTER_FLAG,
  U6_OBJ_GLASS_SWORD,
  type U6CombatRandRuntime,
  type U6CombatantRuntime
} from "../common/u6_combat.ts";
import { U6_NPC_STATUS, type U6ActorStatsRuntime } from "../common/u6_actor_stats.ts";
import { u6MonsterClassRuntime, type U6CreatureWeaponRuntime } from "../common/u6_creature.ts";
import { u6MissileFlightRuntime } from "../common/u6_missiles.ts";
import { u6DoHitCreatureRuntime, type BlowMissileRuntime } from "./combat_runtime.ts";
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
};

/** Whom a creature's blow is aimed at, or strikes: a player character or a creature. */
export type CreatureFoeRuntime = CreatureFoePlayerRuntime | { kind: "creature"; creature: ServerCreatureRuntime };

/** C_2337_08F1 for a creature's missile: who is struck on the cell, the attacker itself, nothing, or what this port does not strike yet. */
export type CreatureMissileCellRuntime = CreatureFoeRuntime | { kind: "self" } | { kind: "none" } | { kind: "unported" };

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
  /** C_1E0F_000F for a creature: whether it may stand on the cell (a slime divides). */
  canStand: (creature: ServerCreatureRuntime, x: number, y: number) => boolean;
  missile: {
    /** The missile's tile (C_2337_0B99's protTile). */
    tile: number;
    /** Missiles' test of a cell: its map tile and objects let a missile in (a window only `adjacent` to the source). */
    enters: (x: number, y: number, adjacent: boolean) => boolean;
    at: (x: number, y: number) => CreatureMissileCellRuntime;
  };
};

export type CreatureBlowResultRuntime = {
  /** Console text: '`' marks a capital. */
  text: string;
  /** The missile flown, for drawing. */
  missile: BlowMissileRuntime | null;
  /** The player characters struck: their stats may have changed. */
  struckPlayers: string[];
};

/** IsMonster_AC, IsMonster_DR, IsMonster_SF: the slug, the corpser and the gremlin, whose blows this port does not strike yet. */
const UNPORTED_CLASSES: ReadonlySet<number> = new Set([0x00, 0x08, 0x17]);
/** Spells, wands, the glass sword, the triple crossbow, the boomerang, and the weapons C_2337_0B99 takes from the attacker. */
const UNPORTED_WEAPONS: ReadonlySet<number> = new Set([0x039, 0x150, 0x04f, 0x050, U6_OBJ_GLASS_SWORD, 0x032, 0x031, 0x053, 0x05b]);
/** OBJ_165, which shows it has struck (SetFrame 1). */
const OBJ_165 = 0x165;

/** Whether this port strikes the creature's blow with the weapon at a foe `dx`, `dy` away. */
export function u6CreatureBlowPortedRuntime(attacker: ServerCreatureRuntime, weapon: U6CreatureWeaponRuntime, dx: number, dy: number): boolean {
  if (UNPORTED_CLASSES.has(u6MonsterClassRuntime(attacker.type))) return false;
  if (weapon.index < 0) return !u6AttackIsMissileRuntime(attacker.type, dx, dy);
  if (UNPORTED_WEAPONS.has(weapon.type)) return false;
  if (!u6AttackIsMissileRuntime(weapon.type, dx, dy)) return true;
  // A thrown weapon's landing waits on a creature's things being objects in the world.
  return !u6IsThrownWeaponRuntime(weapon.type) && u6MissilePortedRuntime(weapon.type);
}

function foeAt(foe: CreatureFoeRuntime): { x: number; y: number } {
  return foe.kind === "player" ? foe : foe.creature;
}

function combatantOf(foe: CreatureFoeRuntime): U6CombatantRuntime {
  return foe.kind === "player" ? foe.combatant : { type: foe.creature.type, str: foe.creature.str, dex: foe.creature.dex };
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
  const points = u6DamagePointsRuntime({ type: weapon.type, actor: self });
  const damage = points < 0 ? 1 : points;
  const attackerCombatant: U6CombatantRuntime = { type: attacker.type, str: attacker.str, dex: attacker.dex };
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
    if (struck.kind === "unported") return null;
    out.missile = { from: { x: attacker.x, y: attacker.y }, to: { x, y }, tile: blow.missile.tile, range: weapon.range };
    useAmmunition(attacker, weapon.type);
    if (!tested) {
      // Tested again on what it came down on; the attacker tests against itself.
      if (struck.kind === "player" || struck.kind === "creature") hit = u6AttackTestRuntime(attackerCombatant, combatantOf(struck), weaponType, rand);
      else if (struck.kind === "self") hit = u6AttackTestRuntime(attackerCombatant, attackerCombatant, weaponType, rand);
      else hit = true;
    }
  }
  if (!hit || (struck.kind !== "player" && struck.kind !== "creature") || (struck.kind === "creature" && struck.creature === attacker)) return out;
  if (attacker.type === OBJ_165 && attacker.frame === 0) attacker.frame = 1;
  const selected = struck === blow.target;
  const flags = u6MonsterFlagsRuntime(attacker.type);
  const poison = (name: string, poisoned: () => void) => () => {
    if (!(flags & U6_MONSTER_FLAG.POISONS) || rand(0, 3) !== 0) return "";
    poisoned();
    return `\`${name} poisoned!\n`;
  };
  if (struck.kind === "creature") {
    const victim = struck.creature;
    const name = nameOf(struck);
    out.text += u6DoHitCreatureRuntime(store, {
      attacker: { key: `creature:${attacker.id}`, x: attacker.x, y: attacker.y, alignment: attacker.alignment, player: false },
      creature: victim, name, damage: u6UndeadDamageRuntime(damage, victim.type, weaponType), selected,
      rand, canStand: blow.canStand,
      // The poison is told; creatures' ailments are not kept yet.
      effects: poison(name, () => undefined)
    }).text;
    return out;
  }
  out.struckPlayers.push(struck.key);
  out.text += doHitPlayer(struck, u6UndeadDamageRuntime(damage, struck.combatant.type, weaponType), rand, poison);
  return out;
}

/** C_2337_0B99: one arrow or bolt is used, from the first stack carried (SubQuan, or DeleteObj the last). */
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
function doHitPlayer(
  foe: CreatureFoePlayerRuntime, damage: number, rand: U6CombatRandRuntime,
  poison: (name: string, poisoned: () => void) => () => string
): string {
  const hitPts = u6HitPointsRollRuntime(damage, foe.armour, rand);
  if (hitPts <= 0) return `\`${foe.name} grazed.\n`;
  u6LooseHpRuntime(foe.stats, hitPts);
  if (foe.stats.hp === 0) return `\`${foe.name} killed!\n`;
  let text = poison(foe.name, () => { foe.stats.npc_status |= U6_NPC_STATUS.POISONED; })();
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
