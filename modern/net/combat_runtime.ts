/**
 * A player character's blow at a creature (C_2337_2875 and __TryHit), as the
 * Attack command strikes once for each readied weapon: the console text,
 * from "Attack with" to the wound, and what it changes, in the original's
 * order and with its rolls (`common/u6_combat.ts`).
 *
 * Ported: blows at creatures, objects (a tangle vine's piece kills the end
 * that left it; anything else whose quantity is its hit points may break) and
 * empty cells, melee and missile (bows, crossbows, slings, wands, thrown
 * spears, axes and daggers), at oneself ("pass."), out of range and out of
 * ammunition. Not ported (the caller is told, before anything is changed):
 * blows at people, other players or the dead, a missile that comes down on
 * any of those, and the missiles `u6MissilePortedRuntime` names.
 */

import {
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
  u6IsThrownWeaponRuntime,
  u6IsWandRuntime,
  u6KillExperienceRuntime,
  u6MissilePortedRuntime,
  u6MonsterFlagsRuntime,
  u6TestIntelRuntime,
  u6OutOfAmmunitionLineRuntime,
  u6ProtectionRuntime,
  u6UndeadDamageRuntime,
  u6WeaponRangeRuntime,
  U6_CLASS_SLIME,
  U6_MONSTER_FLAG,
  U6_OBJ_BLOOD,
  U6_OBJ_GLASS_SWORD,
  U6_OBJ_BOOMERANG,
  U6_OBJ_FLASK_OF_OIL,
  U6_OBJ_TRIPLE_CROSSBOW,
  U6_OBJ_ZU_YLEM,
  type U6CombatRandRuntime
} from "../common/u6_combat.ts";
import { U6_AI, U6_ALIGNMENT, U6_OBJ_TANGLE_VINE, u6MonsterClassRuntime } from "../common/u6_creature.ts";
import { U6_OBJ_SHIP } from "../common/u6_vehicle.ts";
import { u6MissileFlightRuntime, u6TripleCrossbowTargetsRuntime } from "../common/u6_missiles.ts";
import {
  u6CreatureDexRuntime, u6CreatureFallAsleepRuntime, u6CreatureIntRuntime, u6CreatureProtectionAdjustRuntime, u6CreatureStrRuntime, u6CreatureWakeRuntime
} from "./creature_ailments_runtime.ts";
import type { CreatureStoreRuntime, ServerCreatureRuntime } from "./creature_runtime.ts";
import { u6EggGenerateRuntime } from "./creature_generate_runtime.ts";
import { U6_STOP_THIEF_KARMA } from "./theft_runtime.ts";
import { u6LooseObjectHpRuntime } from "./use_cannon_runtime.ts";

/** LooseHP's SubKarma for killing a NEUTRAL actor. */
export const U6_KILL_NEUTRAL_KARMA = 5;

export type CombatPlayerRuntime = {
  /** The character's id. */
  key: string;
  /** The player's type: the Avatar, or the horse with rider when mounted. */
  type: number;
  x: number;
  y: number;
  /** GetDirection: for a ship, which fires broadside, the way it last stepped or fired. */
  dir?: number;
  /** GetStr, GetDex and GetInt. */
  str: number;
  dex: number;
  int: number;
  /** NPCStatus & 0x60. */
  alignment: number;
};

export type PlayerBlowRuntime = {
  attacker: CombatPlayerRuntime;
  /** The readied weapon, with its name (GetObjectString), or null for bare hands. */
  weapon: { type: number; name: string } | null;
  /** For a bow or crossbow: whether its arrows or bolts are carried (FindInvType). */
  hasAmmunition: boolean;
  /** For the triple crossbow: how many bolts are carried, all stacks together (TestObj); 1 if left out. */
  ammunitionCount?: number;
  /** The selected cell, and what is there (C_2337_08F1): the attacker itself, a creature (on its head or rear), an object, or nothing. */
  at: { x: number; y: number };
  target: { kind: "self" } | { kind: "creature"; creature: ServerCreatureRuntime } | U6ObjectTargetRuntime | U6EmptyCellTargetRuntime | U6OwnPartTargetRuntime;
  rand: U6CombatRandRuntime;
  /** GetObjectString of a creature: its look name. */
  nameOf: (type: number, frame: number) => string;
  /** C_1E0F_000F for a creature: whether it may stand on the cell. */
  canStand: (creature: ServerCreatureRuntime, x: number, y: number) => boolean;
  /** For a missile: its tile, and the world it flies through. */
  missile?: {
    tile: number;
    /** Missiles' test of a cell: its map tile and objects let a missile in (a window only `adjacent` to the source). */
    enters: (x: number, y: number, adjacent: boolean) => boolean;
    /** C_2337_08F1: what a missile coming down on the cell strikes. */
    at: (x: number, y: number) => MissileCellRuntime;
    /** BaseTile: a type's first tile, for the boomerang's flight back. */
    baseTileOf?: (type: number) => number;
  };
  /** An object broken: what else that does, as a trap inside it springing (C_27A1_28A3); its console text. */
  broken?: (object: U6ObjectTargetRuntime) => string;
};

/**
 * An object on the map that a blow strikes: its key, type, frame and amount
 * (the quantity byte its hit points), and QuanType. For a tangle vine's piece
 * (OBJ_16E), the end that left it (its qual), if it is still about.
 */
export type U6ObjectTargetRuntime = {
  kind: "object"; key: string; type: number; frame: number; amount: number; quanType: number; grower?: ServerCreatureRuntime | null;
};

/**
 * A part of the attacker other than where it stands, a ship's bow or stern:
 * named as itself, its head the attacker (COMBAT_getHead), so tested against
 * itself and never struck.
 */
export type U6OwnPartTargetRuntime = { kind: "own"; name: string };

/** A cell with nothing on it: Attack names its tile (GetTileString), or "nothing!" for the void (TIL_0FF, TIL_1BC) when `name` is null. */
export type U6EmptyCellTargetRuntime = { kind: "cell"; name: string | null };

/** VineKilledMsg. */
export const U6_VINE_KILLED_TEXT = "Tangle vine killed!\n";

/** What is struck on a cell: a creature, the attacker, nothing, or someone or something this port does not strike yet. */
export type MissileCellRuntime = { kind: "creature"; creature: ServerCreatureRuntime } | { kind: "self" } | { kind: "none" } | U6ObjectTargetRuntime | { kind: "unported" };

/**
 * A missile's flight, for drawing: from the attacker to where it came down;
 * the triple crossbow's other bolts to where they came down; the boomerang's
 * flight `back` with its tile, after the blow.
 */
export type BlowMissileRuntime = {
  from: { x: number; y: number }; to: { x: number; y: number }; tile: number; range: number; more?: { x: number; y: number }[]; back?: number;
};

export type PlayerBlowResultRuntime = {
  /** Console text: '`' marks a capital, as the main console prints it. */
  text: string;
  /** AddXP's experience for the attacker. */
  exp: number;
  /** SubKarma's total. */
  karmaLoss: number;
  /** C_2337_1B0E's call to the creatures about the attacker ("yells for help"). */
  hueAndCry: boolean;
  /** The glass sword shattered, or the wand vanished: delete it. */
  weaponBroke: boolean;
  /** The missile flown, and where in `text` it flies (after the target's name). */
  missile: BlowMissileRuntime | null;
  missileAt: number;
  /**
   * Arrows or bolts used, or the flask of oil or zu ylem thrown (TakeObj): `ammunitionTaken` of this type are taken from its
   * first stack, which goes when it has no more than that.
   */
  ammunitionUsed: number | null;
  ammunitionTaken: number;
  /** A thrown weapon: where it lands (D_EBFE), or null when it is lost on an actor. Undefined when nothing was thrown. */
  thrownTo?: { x: number; y: number } | null;
  /** Whether a creature changed or one was added or removed. */
  changed: boolean;
  /**
   * SetDirection: the attacker turns to strike, a ship to bring its cannons to bear. The
   * Avatar faces it (C_1E0F_0664); a ship's frame is not turned, D_17A3 being unset.
   */
  turnedTo?: number;
  /** A flask of oil: where it came down (D_EBFE), for a fire field there unless the map tile is TERRAIN_FLAG_01 (AddMapObj OBJ_13D). */
  fireAt?: { x: number; y: number };
  /** Zu ylem come down on the attacker, who falls asleep (SetAsleep). */
  attackerAsleep?: boolean;
  /** LooseHP on each object struck (not a vine's piece), in turn: its quantity worn down, or it broke (a mirror to frame 2, anything else deleted). */
  objects: U6ObjectLossRuntime[];
};

/**
 * The blow, or null when it would be a missile, which is not ported. A
 * missile is only known once the target is in range, so null comes after
 * the ammunition and range checks have passed, with nothing printed or rolled.
 */
export function u6PlayerBlowRuntime(store: CreatureStoreRuntime, blow: PlayerBlowRuntime): PlayerBlowResultRuntime | null {
  const out: PlayerBlowResultRuntime = {
    text: "", exp: 0, karmaLoss: 0, hueAndCry: false, weaponBroke: false, changed: false, missile: null, missileAt: 0, ammunitionUsed: null,
    ammunitionTaken: 0, objects: []
  };
  const { attacker, rand } = blow;
  const weaponType = blow.weapon?.type ?? null;
  const strikeType = weaponType ?? attacker.type;
  let text = `Attack ${u6AttackWithTextRuntime(blow.weapon?.name ?? null, attacker.type === U6_OBJ_SHIP)}`;
  const ammunition = weaponType === null ? null : u6AmmunitionForRuntime(weaponType);
  if (ammunition !== null && !blow.hasAmmunition) {
    out.text = `${text}${u6OutOfAmmunitionLineRuntime(ammunition)}\n`;
    return out;
  }
  if (blow.target.kind === "self") {
    out.text = `${text}pass.\n`;
    return out;
  }
  const aimed = blow.target;
  // __DoHit takes the name before the blow: a creature killed is named, not its body.
  const name = aimed.kind === "creature" ? blow.nameOf(aimed.creature.type, aimed.creature.frame)
    : aimed.kind === "object" ? blow.nameOf(aimed.type, aimed.frame) : aimed.name;
  const own = aimed.kind === "own";
  // COMBAT_attack names the selection; an empty cell of the void is "nothing!" (NothingMsg).
  const named = name === null ? "nothing!\n" : `${name}.\n`;
  const range = u6WeaponRangeRuntime(strikeType);
  if (u6CombatRangeRuntime(blow.at.x, blow.at.y, attacker.x, attacker.y) > range) {
    out.text = `${text}${named}\nOut of range!\n`;
    return out;
  }
  const isMissile = u6AttackIsMissileRuntime(strikeType, blow.at.x - attacker.x, blow.at.y - attacker.y);
  if (isMissile && (!blow.missile || !u6MissilePortedRuntime(strikeType))) return null;
  text += `${named}\n`;
  out.turnedTo = u6AttackDirRuntime(attacker, blow.at.x - attacker.x, blow.at.y - attacker.y);

  const points = u6DamagePointsRuntime({ type: strikeType, actor: weaponType === null });
  const damage = points < 0 ? 1 : points;
  const selected = aimed.kind === "creature" ? aimed.creature : null;
  const defender = (c: ServerCreatureRuntime) => ({ type: c.type, str: u6CreatureStrRuntime(c), dex: u6CreatureDexRuntime(c) });
  let struck: MissileCellRuntime = aimed.kind === "creature" ? { kind: "creature", creature: aimed.creature }
    : aimed.kind === "object" ? aimed : own ? { kind: "self" } : { kind: "none" };
  // __AttackTest is asked only of an actor (the attacker too, through its own part); any object is hit.
  let hit = selected ? u6AttackTestRuntime(attacker, defender(selected), weaponType, rand)
    : own ? u6AttackTestRuntime(attacker, attacker, weaponType, rand) : true;
  /** The triple crossbow's other bolts: where each came down (D_EC02, D_EC08). */
  let bolts: { x: number; y: number }[] = [];
  if (isMissile && blow.missile) {
    const missile = blow.missile;
    let x = blow.at.x;
    let y = blow.at.y;
    let tested = hit;
    if (!hit) {
      // A missile that misses goes astray, to a cell about its mark.
      tested = false;
      x += rand(0, 2) - 1;
      y += rand(0, 2) - 1;
      struck = missile.at(x, y);
    }
    const from = { x: attacker.x, y: attacker.y };
    // C_2337_0B99: the triple crossbow flies as many bolts as are carried, up to three, fanned about the mark.
    const aims = weaponType === U6_OBJ_TRIPLE_CROSSBOW
      ? u6TripleCrossbowTargetsRuntime(from, { x, y }).slice(0, Math.max(1, Math.min(3, blow.ammunitionCount ?? 1)))
      : [{ x, y }];
    const flight = u6MissileFlightRuntime({
      from, to: aims, maxRange: range, tile: missile.tile, attr: 0,
      enters: (tx, ty, adjacent) => missile.enters(tx, ty, adjacent)
    });
    const lands = aims.map((aim, i) => {
      const end = flight.ends[i] ?? aim;
      return end.x === aim.x && end.y === aim.y ? aim : { x: end.x, y: end.y };
    });
    if (lands[0] !== aims[0]) {
      // Stopped short, Missiles takes what it came down on (D_EC9E); the test already made stands, C_2337_0B99 returning 1.
      x = lands[0].x;
      y = lands[0].y;
      struck = missile.at(x, y);
    }
    bolts = lands.slice(1);
    if (struck.kind === "unported" || bolts.some((b) => missile.at(b.x, b.y).kind === "unported")) return null;
    out.missile = { from, to: { x, y }, tile: missile.tile, range, ...(bolts.length ? { more: bolts.map((b) => ({ ...b })) } : {}) };
    // __TryHit's last: the boomerang flies back to the thrower (Missiles, range 100, attr 1), whatever it struck.
    if (weaponType === U6_OBJ_BOOMERANG && missile.baseTileOf) out.missile.back = missile.baseTileOf(U6_OBJ_BOOMERANG);
    out.missileAt = text.length;
    if (ammunition !== null) {
      out.ammunitionUsed = ammunition;
      out.ammunitionTaken = weaponType === U6_OBJ_TRIPLE_CROSSBOW ? 3 : 1;
    }
    if (weaponType !== null && u6IsThrownWeaponRuntime(weaponType)
      && (Math.abs(x - attacker.x) > 1 || Math.abs(y - attacker.y) > 1)) {
      out.thrownTo = struck.kind === "creature" || struck.kind === "self" ? null : { ...flight.entered[0] };
    }
    if (weaponType === U6_OBJ_FLASK_OF_OIL || weaponType === U6_OBJ_ZU_YLEM) {
      out.ammunitionUsed = weaponType;
      out.ammunitionTaken = 1;
    }
    if (weaponType === U6_OBJ_FLASK_OF_OIL) out.fireAt = { ...flight.entered[0] };
    // C_1944_0AD0 on what it came down on (D_EC9E), hit or miss.
    if (weaponType === U6_OBJ_ZU_YLEM && struck.kind === "creature") {
      const c = struck.creature;
      if (!(u6MonsterFlagsRuntime(c.type) & U6_MONSTER_FLAG.SLEEPLESS) && !u6TestIntelRuntime(attacker.int, u6CreatureIntRuntime(c), rand)) {
        u6CreatureWakeRuntime(c);
        u6CreatureFallAsleepRuntime(c);
      }
    }
    if (weaponType === U6_OBJ_ZU_YLEM && struck.kind === "self" && !u6TestIntelRuntime(attacker.int, attacker.int, rand)) {
      out.attackerAsleep = true;
    }
    if (weaponType !== null && u6IsWandRuntime(weaponType) && rand(1, 100) === 37) {
      text += "A wand has vanished!\n";
      out.weaponBroke = true;
    }
    if (!tested) {
      // Tested again on what it came down on; the attacker tests against itself.
      if (struck.kind === "creature") hit = u6AttackTestRuntime(attacker, defender(struck.creature), weaponType, rand);
      else if (struck.kind === "self") hit = u6AttackTestRuntime(attacker, attacker, weaponType, rand);
      else hit = true;
    }
  }
  out.changed = true;
  // Zu ylem does no harm (__TryHit leaves out __DoHit for OBJ_05B).
  if (weaponType === U6_OBJ_ZU_YLEM) hit = false;
  text += strikeRuntime(store, blow, struck, hit, struck.kind === "creature" && struck.creature === selected || struck === aimed ? name : null, selected, damage, out);
  if (hit && (struck.kind === "object" || struck.kind === "creature") && weaponType === U6_OBJ_GLASS_SWORD) {
    text += "Thy sword hath shattered!\n";
    out.weaponBroke = true;
  }
  for (const bolt of bolts) {
    // Each further bolt strikes what it came down on (C_2337_08F1), tested as it comes: an actor, the attacker or an empty cell is rolled for.
    const cell = blow.missile?.at(bolt.x, bolt.y) ?? { kind: "none" };
    const on: MissileCellRuntime = cell.kind === "object" ? boltObjectRuntime(cell, out) : cell.kind === "unported" ? { kind: "none" } : cell;
    const boltHit = on.kind === "creature" ? u6AttackTestRuntime(attacker, defender(on.creature), weaponType, rand)
      : on.kind === "self" ? u6AttackTestRuntime(attacker, attacker, weaponType, rand)
      : on.kind === "none" ? u6AttackTestRuntime(attacker, U6_NOBODY, weaponType, rand)
      : true;
    text += strikeRuntime(store, blow, on, boltHit, null, selected, damage, out);
  }
  out.text = text;
  return out;
}

/**
 * __TryHit's SetDirection: the way to the target along its longer axis; a
 * ship turns broadside to it instead, keeping its way if that is across the
 * target's, else turning a quarter.
 */
export function u6AttackDirRuntime(attacker: Pick<CombatPlayerRuntime, "type" | "dir">, dx: number, dy: number): number {
  const toward = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 6 : 2) : (dy < 0 ? 0 : 4);
  if (attacker.type !== U6_OBJ_SHIP) return toward;
  const dir = attacker.dir ?? 0;
  return (((dir & 6) ^ toward) & 2) ? dir : toward ^ 2;
}

/** __AttackTest against no one (an empty cell): it rolls all the same, against nothing's dexterity, and what it says is not used. */
const U6_NOBODY = { type: 0, str: 0, dex: 0 };

/**
 * A blow come down on a cell (`hit` its __AttackTest): __DoHit on the
 * creature or object there; nothing on the attacker itself or an empty cell.
 * `name` is the selection's, taken before the blow; others are named as struck.
 */
function strikeRuntime(
  store: CreatureStoreRuntime, blow: PlayerBlowRuntime, struck: MissileCellRuntime, hit: boolean, name: string | null,
  selected: ServerCreatureRuntime | null, damage: number, out: PlayerBlowResultRuntime
): string {
  if (!hit) return "";
  const weaponType = blow.weapon?.type ?? null;
  if (struck.kind === "object") return objectStruckRuntime(store, blow, struck, name ?? blow.nameOf(struck.type, struck.frame), damage, out);
  if (struck.kind !== "creature") return "";
  const { attacker, rand } = blow;
  const target = struck.creature;
  const hitOut = u6DoHitCreatureRuntime(store, {
    attacker: { key: attacker.key, x: attacker.x, y: attacker.y, alignment: attacker.alignment, player: true },
    creature: target, name: name ?? blow.nameOf(target.type, target.frame),
    damage: u6UndeadDamageRuntime(damage, target.type, weaponType), selected: target === selected,
    rand, canStand: blow.canStand
  });
  out.exp += hitOut.exp;
  out.karmaLoss += hitOut.karmaLoss;
  out.hueAndCry ||= hitOut.hueAndCry;
  return hitOut.text;
}

/**
 * An object a later bolt comes down on, as an earlier one left it: worn down,
 * or, broken, gone (a mirror stays, at frame 2). What lay under a broken one
 * is not looked for again; the cell is taken as empty.
 */
function boltObjectRuntime(object: U6ObjectTargetRuntime, out: PlayerBlowResultRuntime): MissileCellRuntime {
  const before = out.objects.filter((o) => o.key === object.key).pop();
  if (!before) return object;
  if (before.loss.kind === "damaged") return { ...object, amount: before.loss.amount };
  if (before.loss.kind === "broken" && before.loss.frame !== null) return { ...object, frame: before.loss.frame };
  return { kind: "none" };
}

/** An object's loss to a blow, for the server to make. */
export type U6ObjectLossRuntime = { key: string; loss: { kind: "damaged"; amount: number } | { kind: "broken"; frame: number | null; karma: number } };

/**
 * __DoHit on an object: no armour, so the blow rolls 1 to its damage; then
 * LooseHP (C_2337_12F5): a tangle vine's piece kills the end that left it; an
 * object whose quantity is its hit points loses them, and at no more than the
 * blow breaks ("`%s broken!"), a trap inside it springing (`broken`).
 * No experience comes of it; a mirror costs ten karma.
 */
export function u6DoHitObjectRuntime(
  store: CreatureStoreRuntime,
  hit: { object: U6ObjectTargetRuntime; name: string; damage: number; weaponType: number | null; rand: U6CombatRandRuntime; broken?: (object: U6ObjectTargetRuntime) => string }
): { text: string; lost: U6ObjectLossRuntime | null } {
  const { object, name } = hit;
  const hitPts = u6HitPointsRollRuntime(u6UndeadDamageRuntime(hit.damage, object.type, hit.weaponType), 0, hit.rand);
  if (hitPts <= 0) return { text: `\`${name} grazed.\n`, lost: null };
  if ((object.type & 0x3ff) === U6_OBJ_TANGLE_VINE) return { text: u6VinePieceStruckRuntime(store, object.grower ?? null), lost: null };
  const loss = u6LooseObjectHpRuntime({ type: object.type, frame: object.frame, amount: object.amount, quanType: object.quanType, damage: hitPts });
  if (loss.kind === "none") return { text: "", lost: null };
  const lost = { key: object.key, loss };
  if (loss.kind === "damaged") return { text: "", lost };
  return { text: `\`${name} broken!\n${hit.broken?.(object) ?? ""}`, lost };
}

function objectStruckRuntime(
  store: CreatureStoreRuntime, blow: PlayerBlowRuntime, object: U6ObjectTargetRuntime, name: string, damage: number, out: PlayerBlowResultRuntime
): string {
  const { text, lost } = u6DoHitObjectRuntime(store, { object, name, damage, weaponType: blow.weapon?.type ?? null, rand: blow.rand, broken: blow.broken });
  if (lost) {
    out.objects.push(lost);
    if (lost.loss.kind === "broken") out.karmaLoss += lost.loss.karma;
  }
  return text;
}

/**
 * LooseHP (C_2337_12F5) on a tangle vine's piece: the end that left it is
 * killed where it stands (HitPoints 0, SetDead, AI_MOTIONLESS), with no
 * experience. It does not die as a creature does: SetTypeUnconscious is not
 * called, so it stays, inert, as it was; here it goes to the remains. An end
 * already gone is killed again, in print only.
 */
export function u6VinePieceStruckRuntime(store: CreatureStoreRuntime, grower: ServerCreatureRuntime | null): string {
  const at = grower ? store.creatures.indexOf(grower) : -1;
  if (grower && at >= 0) {
    grower.hp = 0;
    grower.mode = U6_AI.MOTIONLESS;
    store.creatures.splice(at, 1);
    store.remains.push({ id: grower.id, type: grower.type, frame: grower.frame, x: grower.x, y: grower.y, z: grower.z });
  }
  return U6_VINE_KILLED_TEXT;
}

/** __GetProtection for a creature: the armour it was given as it hatched, less a curse, more protection. */
export function creatureProtectionRuntime(creature: ServerCreatureRuntime): number {
  return u6ProtectionRuntime(creature.possessions.filter((item) => item.equipped).map((item) => item.type), false, false)
    + u6CreatureProtectionAdjustRuntime(creature);
}

/** Who strikes a creature: a player character (in AI_COMMAND) or another creature. */
export type CreatureHitAttackerRuntime = { key: string; x: number; y: number; alignment: number; player: boolean };

export type CreatureHitRuntime = {
  attacker: CreatureHitAttackerRuntime;
  creature: ServerCreatureRuntime;
  /** GetObjectString, taken before the blow. */
  name: string;
  damage: number;
  /** Whether it is the one the blow was aimed at (Selection.obj). */
  selected: boolean;
  rand: U6CombatRandRuntime;
  canStand: (creature: ServerCreatureRuntime, x: number, y: number) => boolean;
  /** The attacker's class's part, for one that lives (dragging under, acid, theft, poison): its text. */
  effects?: () => string;
};

/** What __DoHit did: its text, the attacker's experience (AddXP), and the karma lost and the yell for help (a player's doing). */
export type CreatureHitResultRuntime = { text: string; exp: number; karmaLoss: number; hueAndCry: boolean };

/**
 * __DoHit (C_2337_1D20) on a creature. A blow from within two, on one in a
 * combat mode, makes the attacker its Leader, which keeps it from shooting
 * (C_2337_0A4E) until its next action.
 */
export function u6DoHitCreatureRuntime(store: CreatureStoreRuntime, hit: CreatureHitRuntime): CreatureHitResultRuntime {
  const { creature, name, attacker } = hit;
  const out: CreatureHitResultRuntime = { text: "", exp: 0, karmaLoss: 0, hueAndCry: false };
  const hitPts = u6HitPointsRollRuntime(hit.damage, creatureProtectionRuntime(creature), hit.rand);
  if (hitPts <= 0) {
    out.text += `\`${name} grazed.\n`;
    u6CreatureWakeRuntime(creature); // COMBAT_showHit
  } else {
    if (creature.mode > U6_AI.FOLLOW && creature.mode < U6_AI.AI_10
      && Math.abs(creature.x - attacker.x) < 2 && Math.abs(creature.y - attacker.y) < 2) creature.leader = attacker.key;
    const loss = u6LooseHpCreatureRuntime(store, creature, hitPts, hit.rand, hit.canStand);
    out.text += loss.text;
    out.exp += loss.exp;
    out.karmaLoss += loss.karmaLoss;
  }
  // C_2337_1C1E, only on the one selected: a missile gone astray angers no one it strikes.
  if (hit.selected) out.text += u6StruckReactionRuntime(attacker, creature, name, hitPts, out);
  if (creature.hp === 0) {
    out.text += `\`${name} killed!\n`;
    return out;
  }
  if (hit.effects) out.text += hit.effects();
  if (hitPts > 0) {
    const severity = u6CreatureSeverityRuntime(name, creature);
    if (severity.line) out.text += `${severity.line}\n`;
    if (severity.retreat) creature.mode = U6_AI.RETREAT;
  }
  return out;
}

/**
 * LooseHP (C_2337_12F5) for a creature: its text (a slime dividing), the
 * experience it gives, and SubKarma for a NEUTRAL one killed.
 */
export function u6LooseHpCreatureRuntime(
  store: CreatureStoreRuntime, creature: ServerCreatureRuntime, hitPts: number, rand: U6CombatRandRuntime,
  canStand: (creature: ServerCreatureRuntime, x: number, y: number) => boolean
): { text: string; exp: number; karmaLoss: number } {
  // LooseHP reads the type, then COMBAT_showHit wakes a sleeper.
  const type = creature.type;
  u6CreatureWakeRuntime(creature);
  if (u6IsImmortalRuntime(type)) {
    creature.hp = 255;
    return { text: "", exp: 0, karmaLoss: 0 };
  }
  if (creature.hp <= hitPts) {
    const karmaLoss = creature.alignment === U6_ALIGNMENT.NEUTRAL ? U6_KILL_NEUTRAL_KARMA : 0;
    creature.hp = 0;
    const exp = u6KillExperienceRuntime(creature.type, creature.alignment);
    die(store, creature, rand);
    creature.mode = U6_AI.MOTIONLESS;
    return { text: "", exp, karmaLoss };
  }
  creature.hp -= hitPts;
  if (creature.mode === U6_AI.SHY) creature.mode = U6_AI.ASSAULT;
  if (u6MonsterClassRuntime(type) !== U6_CLASS_SLIME) return { text: "", exp: 0, karmaLoss: 0 };
  // The slime divides onto the first of eight tries that it may stand on.
  for (let i = 0; i < 8; i += 1) {
    const x = creature.x + rand(0, 2) - 1;
    const y = creature.y + rand(0, 2) - 1;
    if (!canStand(creature, x, y)) continue;
    // CloneObject; AddMonster leaves the slot's old level, the parent's here.
    // CloneObject copies the actor, not what it carries.
    store.creatures.push({ ...creature, id: store.nextId++, x, y, points: 0, arrest_of: null, possessions: [] });
    return { text: "Slime divides!\n", exp: 0, karmaLoss: 0 };
  }
  return { text: "", exp: 0, karmaLoss: 0 };
}

/** IsMonster_IN's class (the gazer's), and the insects (OBJ_157) its death lets out. */
const U6_CLASS_GAZER = 0x15;
const U6_OBJ_INSECTS = 0x157;

/** SetTypeUnconscious for a creature that died: it leaves the creatures for its remains and blood. */
function die(store: CreatureStoreRuntime, creature: ServerCreatureRuntime, rand: U6CombatRandRuntime): void {
  const { remains, bleeds } = u6CreatureDeathRuntime(creature.type, creature.frame);
  const at = { x: creature.x, y: creature.y, z: creature.z };
  store.creatures.splice(store.creatures.indexOf(creature), 1);
  if (remains) store.remains.push({ id: creature.id, ...remains, ...at });
  // IsMonster_IN: a gazer's death lets out insects (EGG_generate, which assaults).
  if (u6MonsterClassRuntime(creature.type) === U6_CLASS_GAZER) {
    const insects = u6EggGenerateRuntime(store, U6_OBJ_INSECTS, at, creature.egg_key, rand);
    insects.mode = insects.comMode = U6_AI.ASSAULT;
    store.creatures.push(insects);
  }
  if (bleeds) store.remains.push({ id: store.nextId++, type: U6_OBJ_BLOOD, frame: rand(0, 2), ...at });
}

/**
 * C_2337_1C1E on a NEUTRAL creature struck: a person hurt by a player (in
 * AI_COMMAND) yells for help, and C_2337_1B0E calls the world on the
 * attacker; one on a schedule turns vigilante, when a player struck it; any
 * other turns against the attacker's side (CHAOTIC if the attacker is GOOD,
 * else GOOD) and, being a temporary actor, attacks (AI_ASSAULT).
 *
 * Multiplayer: one turned on a player holds the grudge against that player
 * alone (`foe_of`); among the players, it fights only them.
 */
export function u6StruckReactionRuntime(
  attacker: CreatureHitAttackerRuntime, creature: ServerCreatureRuntime, name: string, hitPts: number,
  out: { karmaLoss: number; hueAndCry: boolean }
): string {
  if (creature.alignment !== U6_ALIGNMENT.NEUTRAL) return "";
  let text = "";
  if (attacker.player && (u6MonsterFlagsRuntime(creature.type) & U6_MONSTER_FLAG.HUMAN) && hitPts > 0) {
    text = `\`${name} yells for help!\n`;
    out.karmaLoss += U6_STOP_THIEF_KARMA;
    out.hueAndCry = true;
  }
  if (creature.mode >= U6_AI.SCHEDULE) {
    if (attacker.player) creature.mode = U6_AI.VIGILANTE;
    return text;
  }
  creature.alignment = attacker.alignment === U6_ALIGNMENT.GOOD ? U6_ALIGNMENT.CHAOTIC : U6_ALIGNMENT.GOOD;
  creature.mode = U6_AI.ASSAULT;
  if (attacker.player) creature.foe_of = attacker.key;
  return text;
}
