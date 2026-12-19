/**
 * The world's creatures: what eggs hatch near the players, and their turns.
 *
 * The original hatches eggs as the party's 40-tile area moves
 * (EGG_hatchArea), and when the area moves on it deletes the temporary
 * actors left outside it and lets the eggs there hatch again (C_1184_19AA).
 * Here every player has an area: an egg hatches when it comes into a
 * player's area, and creatures and hatched eggs are cleared once they are
 * outside every player's area.
 *
 * Creatures are kept in memory only, as the original's temporary actors are
 * gone once the party moves on: a restarted server starts with none and
 * every egg unhatched.
 */

import {
  U6_AI,
  U6_ALIGNMENT,
  U6_OBJ_GUARD,
  U6_OBJ_HORSE,
  u6CreatureModePortedRuntime,
  u6CreatureRoundRuntime,
  u6EggHatchRuntime,
  U6_GARGOYLES,
  u6EggHatchesAtHourRuntime,
  u6EmbryoIsObjectRuntime,
  u6IsTwoPartAnimalRuntime,
  u6BornDirectionRuntime,
  u6TryTeleportRuntime,
  u6TwoPartRearRuntime,
  u6BodyPartsRuntime,
  u6SerpentBodyRuntime,
  U6_OBJ_SILVER_SERPENT,
  U6_OBJ_TANGLE_VINE,
  U6_OBJ_TANGLE_VINE_POD,
  u6TangleVineEndsRuntime,
  type U6SerpentSegmentRuntime,
  type U6CreatureActorRuntime,
  type U6CreatureWorldRuntime,
  type U6EmbryoRuntime,
  type U6RandRuntime
} from "../common/u6_creature.ts";
import { u6FormationRuntime, type U6FormationRuntime } from "../common/u6_creature_formation.ts";
import { u6ClassSpellsRuntime, type U6PossessionRuntime } from "../common/u6_creature_possessions.ts";
import { u6CreatureSpellPortedRuntime } from "./creature_combat_runtime.ts";
import { u6EggGenerateRuntime } from "./creature_generate_runtime.ts";
import { u6QuanTypeRuntime } from "../common/u6_object_constants.ts";
import { U6_DIR_INCR_X, U6_DIR_INCR_Y } from "../common/u6_vehicle.ts";
import { U6_NPC_STATUS } from "../common/u6_actor_stats.ts";

/** Creature ids start past the objlist's 256 actors, and never repeat while the server runs. */
export const CREATURE_ID_FIRST = 0x1000;
/** AREA_W, AREA_H: the tiles about the party that are kept live. */
export const U6_AREA_SIZE = 40;

export type ServerCreatureRuntime = U6CreatureActorRuntime & {
  id: number;
  str: number;
  int: number;
  /** The egg it hatched from. */
  egg_key: string;
  /** For a guard making an arrest (AI_ARREST): the character it is after. */
  arrest_of: string | null;
  /** What it carries (C_2E2D_00BE), rolled as it hatched. */
  possessions: U6PossessionRuntime[];
  /**
   * Multiplayer: the character it turned on, for wrong that character did
   * (struck, or resisted arrest). Among the players it fights only them; one
   * hostile by nature fights any.
   */
  foe_of?: string | null;
  /** ObjStatus CURSED, INVISIBLE and CHARMED (`creature_ailments_runtime.ts`). */
  cursed?: boolean;
  invisible?: boolean;
  charmed?: boolean;
  /** A two-part animal born two-headed (EGG_generate's MUTANT): its rear is a second head. */
  mutant?: true;
  /** The alignment it had before it was charmed (GetBKAlignment), which it returns to. */
  bk_alignment?: number;
  /** OrigShapeType while it lies asleep in its body's shape: what it wakes to. */
  awake?: { type: number; frame: number } | null;
};

/** An egg on the map and what is in it. `local` is its LOCAL status bit. */
export type CreatureEggRuntime = {
  key: string;
  x: number;
  y: number;
  z: number;
  qual: number;
  quan: number;
  local: boolean;
  embryos: U6EmbryoRuntime[];
};

/** Where a player stands; `key` tells players apart. */
export type CreaturePlayerRuntime = { key: string; x: number; y: number; z: number };

/**
 * What a creature leaves as it dies (SetTypeUnconscious): its body, or
 * itself, and its blood. The original's dead actor keeps its slot, shape
 * changed, until the area moves on; here it leaves the creatures for these,
 * which only lie there and are cleared with the area in the same way.
 */
export type CreatureRemainsRuntime = { id: number; type: number; frame: number; x: number; y: number; z: number };

export type CreatureStoreRuntime = {
  creatures: ServerCreatureRuntime[];
  remains: CreatureRemainsRuntime[];
  /** The eggs hatched (SetHatched), by key, kept to clear them when no player is near. */
  hatched: Map<string, CreatureEggRuntime>;
  nextId: number;
  /** Each player's area as last seen, by player key. */
  areas: Map<string, string>;
};

export function createCreatureStoreRuntime(): CreatureStoreRuntime {
  return { creatures: [], remains: [], hatched: new Map(), nextId: CREATURE_ID_FIRST, areas: new Map() };
}

function mapMask(z: number): number {
  return z ? 0xff : 0x3ff;
}

/** AreaX, AreaY: the corner of the area about (x, y), on an eight-tile grid. */
export function u6AreaOriginRuntime(x: number, y: number, z: number): { x: number; y: number } {
  const mask = mapMask(z) & ~7;
  return { x: (x - 0x10) & mask, y: (y - 0x10) & mask };
}

/** Whether (x, y, z) lies in the area of a player. */
export function u6InPlayerAreaRuntime(player: { x: number; y: number; z: number }, x: number, y: number, z: number): boolean {
  if (player.z !== z) return false;
  const origin = u6AreaOriginRuntime(player.x, player.y, player.z);
  const mask = mapMask(z);
  return ((x - origin.x) & mask) < U6_AREA_SIZE && ((y - origin.y) & mask) < U6_AREA_SIZE;
}

function areaKey(player: CreaturePlayerRuntime): string {
  const origin = u6AreaOriginRuntime(player.x, player.y, player.z);
  return `${player.z}:${origin.x}:${origin.y}`;
}

/** CLOSE_ENOUGH(d): within d both across and down. */
function closeEnough(d: number, a: { x: number; y: number }, x: number, y: number): boolean {
  return Math.abs(a.x - x) <= d && Math.abs(a.y - y) <= d;
}

/**
 * The cells a creature covers, where a blow or missile strikes it
 * (COMBAT_getHead): its own, a two-part animal's rear, the parts of a
 * dragon or hydra (`u6BodyPartsRuntime`), and a serpent's body.
 */
export function creatureCellsRuntime(creature: Pick<U6CreatureActorRuntime, "type" | "frame" | "x" | "y" | "body">): Array<{ x: number; y: number }> {
  const own = { x: creature.x, y: creature.y };
  if (creature.body) return [own, ...creature.body.map((piece) => ({ x: piece.x, y: piece.y }))];
  const parts = u6BodyPartsRuntime(creature.type, creature.frame);
  if (parts.length) return [own, ...parts.map((part) => ({ x: creature.x + part.dx, y: creature.y + part.dy }))];
  if (!u6IsTwoPartAnimalRuntime(creature.type)) return [own];
  const rear = u6TwoPartRearRuntime(creature.frame);
  return [own, { x: creature.x + rear.dx, y: creature.y + rear.dy }];
}

/**
 * The cells a creature keeps others from (C_1E0F_000F): those it covers,
 * but for a dragon's or hydra's parts, whose tiles neither block nor are
 * kept to, and a serpent's body, whose pieces are objects that block by
 * their tiles (`creatureObjectsOn`).
 */
export function creatureBlockingCellsRuntime(creature: Pick<U6CreatureActorRuntime, "type" | "frame" | "x" | "y" | "body">): Array<{ x: number; y: number }> {
  if (creature.body || u6BodyPartsRuntime(creature.type, creature.frame).length) return [{ x: creature.x, y: creature.y }];
  return creatureCellsRuntime(creature);
}

export type CreatureHatchDepsRuntime = {
  players: readonly CreaturePlayerRuntime[];
  /** The eggs in an area (of `U6_AREA_SIZE` from the corner) on a level. */
  eggsIn: (x: number, y: number, z: number) => readonly CreatureEggRuntime[];
  hour: number;
  rand: U6RandRuntime;
  /** Whether the port makes creatures of this embryo's type, in the mode it gives them, yet. */
  ported: (embryo: U6EmbryoRuntime) => boolean;
  /** C_1E0F_000F for a new creature (or an object) of the type: whether it may stand on the cell. */
  canStand: (type: number, x: number, y: number, z: number) => boolean;
  /** FindInvType(1, OBJ_04C, -1): the player holds the amulet of submission itself (forceGarglGraze). */
  submissive: (player: CreaturePlayerRuntime) => boolean;
  /** AddMapObj(type, OK, amount, ...): an egg's objects, put on the map as temporary (LOCAL) objects. */
  place: (objects: readonly CreatureEggObjectRuntime[]) => void;
  /** C_1184_19AA: deletes the temporary objects on the map that `inSomeArea` is false for. */
  clearOutside: (inSomeArea: (x: number, y: number, z: number) => boolean) => void;
};

/** An object an egg puts on the map: its amount is 1 for a counted type (QuanType), else 0. */
export type CreatureEggObjectRuntime = { type: number; amount: number; x: number; y: number; z: number; egg_key: string };

/**
 * Keeps the creatures to the players' areas, as each area moves:
 * C_1184_19AA clears what is outside every area, then EGG_hatchArea hatches
 * the eggs in each moved area that are not within eight of a player (or
 * LOCAL ones). A player new to the world hatches its area's eggs whatever
 * the distance, as the original does on loading (ForceHatching). Only eggs
 * whose embryos are all of ported types and modes are hatched; the rest wait, unhatched,
 * for their creatures to be ported. Returns whether anything changed.
 */
export function refreshCreatureAreasRuntime(store: CreatureStoreRuntime, deps: CreatureHatchDepsRuntime): boolean {
  const moved: Array<{ player: CreaturePlayerRuntime; forced: boolean }> = [];
  const present = new Set<string>();
  for (const player of deps.players) {
    present.add(player.key);
    const key = areaKey(player);
    const was = store.areas.get(player.key);
    if (was !== key) moved.push({ player, forced: was === undefined });
    store.areas.set(player.key, key);
  }
  let left = false;
  for (const key of [...store.areas.keys()]) {
    if (!present.has(key)) {
      store.areas.delete(key);
      left = true;
    }
  }
  if (!moved.length && !left) return false;

  const inSomeArea = (x: number, y: number, z: number) => deps.players.some((p) => u6InPlayerAreaRuntime(p, x, y, z));
  const before = store.creatures.length + store.remains.length;
  store.creatures = store.creatures.filter((c) => inSomeArea(c.x, c.y, c.z));
  store.remains = store.remains.filter((r) => inSomeArea(r.x, r.y, r.z));
  let changed = store.creatures.length + store.remains.length !== before;
  deps.clearOutside(inSomeArea);
  for (const [key, egg] of [...store.hatched]) {
    if (!inSomeArea(egg.x, egg.y, egg.z)) store.hatched.delete(key);
  }

  for (const { player, forced } of moved) {
    const origin = u6AreaOriginRuntime(player.x, player.y, player.z);
    for (const egg of deps.eggsIn(origin.x, origin.y, player.z)) {
      if (!egg.embryos.length || !egg.embryos.every((e) => deps.ported(e))) continue;
      const near = deps.players.some((p) => p.z === egg.z && closeEnough(8, p, egg.x, egg.y));
      if (!(forced || !near || egg.local)) continue;
      changed = hatchEgg(store, egg, forced, deps.submissive(player), deps) || changed;
    }
  }
  return changed;
}

/**
 * EGG_hatches for an egg laid just now (the silver horn's), not forced:
 * ForceHatching is set only as a game loads. Returns whether anything hatched.
 */
export function hatchEggNowRuntime(store: CreatureStoreRuntime, egg: CreatureEggRuntime, submissive: boolean, deps: CreatureHatchDepsRuntime): boolean {
  return hatchEgg(store, egg, false, submissive, deps);
}

/**
 * EGG_hatches, for one egg. Multiplayer: the party whose submission makes
 * gargoyles graze is the player whose area brought the egg in.
 */
function hatchEgg(store: CreatureStoreRuntime, egg: CreatureEggRuntime, forced: boolean, submissive: boolean, deps: CreatureHatchDepsRuntime): boolean {
  if (!u6EggHatchesAtHourRuntime(egg.qual, deps.hour)) return false;
  if (store.hatched.has(egg.key)) return false;
  store.hatched.set(egg.key, egg);
  const onScreenNotOk = egg.local ? false : !forced;
  const born: ServerCreatureRuntime[] = [];
  const placed: CreatureEggObjectRuntime[] = [];
  u6EggHatchRuntime<ServerCreatureRuntime | CreatureEggObjectRuntime>({
    egg: { qual: egg.qual, quan: egg.quan },
    embryos: egg.embryos,
    rand: deps.rand,
    submissive,
    born: (type, mutant) => {
      if (u6EmbryoIsObjectRuntime(type)) {
        const object: CreatureEggObjectRuntime = { type, amount: u6QuanTypeRuntime(type) ? 1 : 0, x: egg.x, y: egg.y, z: egg.z, egg_key: egg.key };
        placed.push(object);
        return object;
      }
      const creature = u6EggGenerateRuntime(store, type, egg, egg.key, deps.rand);
      // EGG_generate gives only a two-part animal a second head.
      if (mutant && u6IsTwoPartAnimalRuntime(type)) creature.mutant = true;
      born.push(creature);
      return creature;
    },
    teleport: (creature) => {
      const at = u6TryTeleportRuntime({
        at: creature, onScreenNotOk, rand: deps.rand,
        nearPlayer: (x, y) => deps.players.some((p) => p.z === creature.z && closeEnough(5, p, x, y)),
        canStand: (x, y) => deps.canStand(creature.type, x, y, creature.z)
      });
      if (!at) return false;
      creature.x = at.x;
      creature.y = at.y;
      return true;
    },
    lost: (hatchling) => {
      if ("id" in hatchling) born.splice(born.indexOf(hatchling), 1);
      else placed.splice(placed.indexOf(hatchling), 1);
    },
    settle: (hatchling, mode, alignment) => {
      const creature = hatchling as ServerCreatureRuntime;
      creature.mode = mode;
      creature.comMode = mode;
      creature.direction = u6BornDirectionRuntime(mode, creature.direction);
      if (alignment !== null) creature.alignment = alignment;
      // A berserk gargoyle has twice its strength, dexterity and intelligence (unsigned bytes); MovePts keeps the dexterity it was born with.
      if (U6_GARGOYLES.has(creature.type) && mode === U6_AI.BERSEK) {
        creature.str = (creature.str << 1) & 0xff;
        creature.dex = (creature.dex << 1) & 0xff;
        creature.int = (creature.int << 1) & 0xff;
      }
    },
    grow: (hatchling, embryo) => {
      const creature = hatchling as ServerCreatureRuntime;
      if (creature.type === U6_OBJ_SILVER_SERPENT) {
        creature.frame = 0;
        creature.body = u6SerpentBodyRuntime(creature.x, creature.y, embryo.quan);
      } else if (creature.type === U6_OBJ_TANGLE_VINE_POD) {
        creature.frame = 0;
        for (const end of u6TangleVineEndsRuntime(creature.x, creature.y)) {
          const vine = u6EggGenerateRuntime(store, U6_OBJ_TANGLE_VINE, { ...end, z: creature.z }, egg.key, deps.rand);
          vine.direction = end.direction;
          vine.frame = end.frame;
          vine.alignment = creature.alignment;
          vine.mode = U6_AI.TANGLE;
          vine.comMode = U6_AI.TANGLE;
          born.push(vine);
        }
      }
    }
  });
  store.creatures.push(...born);
  if (placed.length) deps.place(placed);
  return born.length + placed.length > 0;
}

/**
 * A round of creature turns as a game minute passes. A creature acts only in
 * a player's area, towards the nearest player there.
 */
export function runCreatureRoundRuntime(store: CreatureStoreRuntime, players: readonly CreaturePlayerRuntime[], world: U6CreatureWorldRuntime): boolean {
  if (!store.creatures.length) return false;
  const moved = new Map(store.creatures.map((c) => [c, `${c.x}:${c.y}:${c.frame}`]));
  u6CreatureRoundRuntime(store.creatures, world, (c) => players.some((p) => u6InPlayerAreaRuntime(p, c.x, c.y, c.z)));
  return store.creatures.some((c) => moved.get(c) !== `${c.x}:${c.y}:${c.frame}`);
}

/** The player nearest a cell on its level (MapX, MapY for the creature), or null. */
export function nearestPlayerRuntime(players: readonly CreaturePlayerRuntime[], at: { x: number; y: number; z: number }): CreaturePlayerRuntime | null {
  let best: CreaturePlayerRuntime | null = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.z !== at.z) continue;
    const d = Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y));
    if (d < bestDist) { best = p; bestDist = d; }
  }
  return best;
}

/**
 * C_1E0F_4746's battle lines about `player`, facing (`facingDx`, `facingDy`):
 * the party is the players in their area, they first; the actors are the
 * creatures there, in the store's order.
 */
export function creatureFormationRuntime(
  store: CreatureStoreRuntime, players: readonly CreaturePlayerRuntime[], player: CreaturePlayerRuntime, facing: { dx: number; dy: number }
): U6FormationRuntime<ServerCreatureRuntime> {
  return u6FormationRuntime({
    player: { x: player.x, y: player.y, facingDx: facing.dx, facingDy: facing.dy },
    area: u6AreaOriginRuntime(player.x, player.y, player.z),
    party: [player, ...players.filter((p) => p !== player && u6InPlayerAreaRuntime(player, p.x, p.y, p.z))],
    actors: store.creatures.filter((c) => c.hp > 0 && u6InPlayerAreaRuntime(player, c.x, c.y, c.z))
  });
}

export type CreatureViewRuntime = {
  id: number; type: number; frame: number; x: number; y: number; z: number; mode: number; alignment: number; dead?: true; mutant?: true;
  /** A silver serpent's body, from the neck. */
  body?: U6SerpentSegmentRuntime[];
};

/** What a client is sent of a creature. */
export function creatureViewRuntime(c: ServerCreatureRuntime): CreatureViewRuntime {
  return {
    id: c.id, type: c.type, frame: c.frame, x: c.x, y: c.y, z: c.z, mode: c.mode, alignment: c.alignment,
    ...(c.mutant ? { mutant: true as const } : {}),
    ...(c.body ? { body: c.body.map((piece) => ({ ...piece })) } : {})
  };
}

/** OBJ_177, the slime. */
export const U6_OBJ_SLIME = 0x177;

/**
 * C_1184_0BC1: every slime's frame shows on which of its four sides another
 * slime lies (north 1, east 2, south 4, west 8), so they draw as one mass.
 * The original runs it as a slime is added, moved or deleted.
 */
export function u6SlimeFramesRuntime(creatures: readonly Pick<ServerCreatureRuntime, "type" | "frame" | "x" | "y" | "z">[]): void {
  const slimes = creatures.filter((c) => c.type === U6_OBJ_SLIME);
  const at = new Set(slimes.map((c) => `${c.x},${c.y},${c.z}`));
  for (const slime of slimes) {
    let frame = 0;
    for (let dir = 0, bit = 1; dir < 8; dir += 2, bit <<= 1) {
      if (at.has(`${slime.x + U6_DIR_INCR_X[dir]},${slime.y + U6_DIR_INCR_Y[dir]},${slime.z}`)) frame |= bit;
    }
    slime.frame = frame;
  }
}

/** What a client is sent of remains: a dead actor, motionless. */
export function remainsViewRuntime(r: CreatureRemainsRuntime): CreatureViewRuntime {
  return { id: r.id, type: r.type, frame: r.frame, x: r.x, y: r.y, z: r.z, mode: U6_AI.MOTIONLESS, alignment: U6_ALIGNMENT.NEUTRAL, dead: true };
}

/** The modes a hatched guard may have that this port has turns for: grazing, pacing on watch, assault and the battle lines. */
const GUARD_PORTED_MODES: ReadonlySet<number> = new Set([U6_AI.GRAZE, U6_AI.AI_0F, U6_AI.AI_10, U6_AI.ASSAULT, U6_AI.FRONT, U6_AI.REAR, U6_AI.FLANK]);

/**
 * The beasts that are only their class, mode and blows: no spells, no blow
 * the port does not strike and no swarm at death. Rats, bats, sheep, dogs,
 * deer, wolves, birds, snakes, rabbits, mice, insects, rot worms,
 * skeletons, headlesses, trolls, mongbats, slimes (which divide as they are
 * struck), gremlins (which rob), slugs (whose acid dissolves), cyclopses
 * (whose steps shake the ground), gargoyles, the two-part scorpions, ants,
 * cows, alligators, corpsers (which drag their victims under), silver
 * serpents (whose bodies follow their heads) and tangle vines (whose ends
 * grow); and the people that hatch:
 * fighters, swashbucklers, villagers, merchants, children, jesters,
 * peasants, farmers, musicians, women, and cats.
 */
const PLAIN_BEASTS: ReadonlySet<number> = new Set([
  0x156, 0x157, 0x158, 0x15c, 0x15d, 0x15e, 0x15f, 0x161, 0x162, 0x164, 0x166, 0x167, 0x168,
  0x16b, 0x16c, 0x170, 0x172, 0x173, 0x174, 0x177, 0x1a8, 0x1aa, 0x1ab, 0x1ac, 0x1ad,
  0x178, 0x179, 0x17b, 0x17c, 0x17d, 0x17f, 0x180, 0x181, 0x182, 0x183, 0x184, 0x165, 0x19d, 0x16d
]);

/** Beasts plain but for their spells, which hatch once this port casts every one their class knows: drakes, squids, gazers, sea serpents, wisps, giant spiders, ghosts, daemons, reapers, winged gargoyles, mages, dragons, hydras and mimics (chests, OBJ_062, that poison and charm). */
const CASTING_BEASTS: ReadonlySet<number> = new Set([0x062, 0x171, 0x159, 0x163, 0x15a, 0x175, 0x169, 0x160, 0x16f, 0x15b, 0x16a, 0x17a, 0x19b, 0x176]);

function u6PlainBeastRuntime(type: number): boolean {
  return PLAIN_BEASTS.has(type) || (CASTING_BEASTS.has(type) && u6ClassSpellsRuntime(type).every(u6CreatureSpellPortedRuntime));
}

/**
 * Whether the port makes an embryo's creatures yet: the reagents, nuggets
 * and other objects an egg puts on the map; horses; guards in a mode the
 * port has turns for; and the plain beasts in such a mode. A two-headed
 * (mutant) embryo's animal has a second head for its rear.
 */
export function u6CreatureEggPortedRuntime(embryo: U6EmbryoRuntime): boolean {
  if (u6EmbryoIsObjectRuntime(embryo.type)) return true;
  if (embryo.type === U6_OBJ_HORSE) return true;
  if (u6PlainBeastRuntime(embryo.type)) return u6CreatureModePortedRuntime(embryo.qual);
  return embryo.type === U6_OBJ_GUARD && GUARD_PORTED_MODES.has(embryo.qual);
}

/**
 * C_2337_1B0E's call to the creatures, as one is seen doing wrong (the
 * karma is the caller's): every NEUTRAL guard on the offender's level within
 * 32 goes to arrest them (AI_ARREST), and any other NEUTRAL creature within
 * six that is not motionless or immobile, nor asleep, paralyzed or dragged
 * under (Isbis_0016, IsDraggedUnder), takes fright (AI_FEAR), unless its
 * mode is one past AI_86 (one wandering), which would hunt the offender
 * (AI_VIGILANTE) and waits on combat. Returns whether any creature changed.
 */
export function u6HueAndCryRuntime(store: CreatureStoreRuntime, offender: CreaturePlayerRuntime): boolean {
  let changed = false;
  for (const c of store.creatures) {
    if (c.z !== offender.z || c.alignment !== U6_ALIGNMENT.NEUTRAL) continue;
    const dist = Math.max(Math.abs(c.x - offender.x), Math.abs(c.y - offender.y));
    if (c.type === U6_OBJ_GUARD) {
      if (dist < 32) {
        c.mode = U6_AI.ARREST;
        c.arrest_of = offender.key;
        changed = true;
      }
      continue;
    }
    if (c.mode === U6_AI.IMMOBILE || c.mode === U6_AI.MOTIONLESS) continue;
    if (((c.status ?? 0) & (U6_NPC_STATUS.ASLEEP | U6_NPC_STATUS.PARALYZED)) || c.draggedUnder || dist >= 6) continue;
    if (c.mode >= U6_AI.SCHEDULE) continue;
    c.mode = U6_AI.FEAR;
    changed = true;
  }
  return changed;
}

/**
 * The second half of C_1E0F_3B60 when the offender will not come quietly:
 * the guard that asked, and every guard making an arrest (C_2337_1B0E has
 * just called them again), turns EVIL and attacks (AI_ASSAULT), which waits
 * on combat. Deviation: only the guards after this offender turn, where the
 * original turns all, as all are after its one party. Returns how many turned.
 */
export function u6ResistArrestRuntime(store: CreatureStoreRuntime, guard: ServerCreatureRuntime | null, offenderKey: string): number {
  let turned = 0;
  for (const c of store.creatures) {
    if (c !== guard && !(c.mode === U6_AI.ARREST && c.arrest_of === offenderKey)) continue;
    c.mode = U6_AI.ASSAULT;
    c.alignment = U6_ALIGNMENT.EVIL;
    c.arrest_of = null;
    c.foe_of = offenderKey;
    turned += 1;
  }
  return turned;
}
