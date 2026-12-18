import { U6_NPC_STATUS, u6MaxHpRuntime, type U6ActorStatsRuntime } from "../common/u6_actor_stats.ts";
import type { OsiRandRuntime } from "./server_rng_runtime.ts";
import { U6_EXPLOSION_OFFSETS, U6_EXPLOSION_RANGE, U6_MISSILE_ATTR, u6MissileFlightRuntime } from "../common/u6_missiles.ts";

/** C_27A1_28A3: OSI_rand(0, 3) picks the trap. */
export const U6_TRAP_KINDS = ["acid", "poison", "bomb", "gas"] as const;
export type U6TrapKindRuntime = typeof U6_TRAP_KINDS[number];

/** An object on a cell, in FindLoc order: an actor, or something whose tile may stop missiles. */
export type ExplosionCellEntryRuntime<A> = { actor: A | null; nos: boolean };

export type ExplosionWorldRuntime<A> = {
  /** GetTileAtXYZ, through IsTileNos (TILE_FLAG1_20) and IsTileWin (TILE_FLAG1_08). */
  tileNos: (x: number, y: number) => boolean;
  tileWin: (x: number, y: number) => boolean;
  /** FindLoc at the cell. */
  cellEntries: (x: number, y: number) => readonly ExplosionCellEntryRuntime<A>[];
  /** The actor's number, the order Missiles' collision mask lists hits in. */
  actorOrder: (actor: A) => number;
};

/** The actors a FindLoc walk collects: all of them up to the first object that stops missiles. */
function collectCell<A>(entries: readonly ExplosionCellEntryRuntime<A>[], into: A[]): boolean {
  for (const entry of entries) {
    if (entry.actor !== null) into.push(entry.actor);
    if (entry.nos) return true;
  }
  return false;
}

/**
 * The actors an explosion at (x, y) hits: Missiles' (`u6MissileFlightRuntime`)
 * 16 paths collect every actor on each cell they enter, in actor order; then
 * the actors on the centre cell. A path stops at a tile that blocks missiles
 * (windows next to the centre let it through) or at a cell holding a blocking
 * object, after collecting the actors before it.
 */
export function u6ExplosionHitsRuntime<A>(x: number, y: number, world: ExplosionWorldRuntime<A>): A[] {
  const lineHits = new Set<A>();
  u6MissileFlightRuntime({
    from: { x, y },
    to: U6_EXPLOSION_OFFSETS.map((o) => ({ x: x + o.dx, y: y + o.dy })),
    maxRange: U6_EXPLOSION_RANGE,
    tile: 0,
    attr: U6_MISSILE_ATTR.TRAIL | U6_MISSILE_ATTR.EXPLOSION_SOUND,
    enters: (tx, ty, adjacent) => {
      if (!((adjacent && world.tileWin(tx, ty)) || !world.tileNos(tx, ty))) return false;
      const hits: A[] = [];
      const stopped = collectCell(world.cellEntries(tx, ty), hits);
      for (const actor of hits) lineHits.add(actor);
      return !stopped;
    }
  });
  const ordered = [...lineHits].sort((a, b) => world.actorOrder(a) - world.actorOrder(b));
  collectCell(world.cellEntries(x, y), ordered);
  return ordered;
}

/** One actor's part in a trap. */
export type TrapHitRuntime = {
  damage: number;
  poisoned: boolean;
  /** The console line COMBAT_displaySeverity prints, or "" when it prints nothing. */
  severity: string;
  killed: boolean;
};

/**
 * LooseHP (C_2337_12F5) on a player character: hit points drop, and an actor
 * with no more than the damage left dies; COMBAT_showHit wakes a sleeper first. Monsters, boats and the party
 * reshuffle on death are not part of a trap on a player character.
 */
export function u6LooseHpRuntime(stats: U6ActorStatsRuntime, damage: number): { killed: boolean } {
  if (damage < 0) return { killed: false };
  stats.npc_status &= ~U6_NPC_STATUS.ASLEEP; // COMBAT_showHit wakes a sleeper.
  if (stats.hp <= damage) {
    const killed = stats.hp !== 0;
    stats.hp = 0;
    stats.npc_status |= U6_NPC_STATUS.DEAD;
    return { killed };
  }
  stats.hp = (stats.hp - damage) & 0xff;
  return { killed: false };
}

/** COMBAT_displaySeverity (C_2337_198F), reduced to its console line. */
export function u6SeverityLineRuntime(name: string, stats: U6ActorStatsRuntime): string {
  if (stats.hp === 0) return "";
  const band = Math.floor((stats.hp << 2) / u6MaxHpRuntime(stats.level));
  if (band >= 4) return "";
  if (band === 0) return `${name} critical!`;
  return `${name} ${["", "heavily", "lightly", "barely"][band]} wounded.`;
}

/** A character a trap may reach. */
export type TrapActorRuntime = { name: string; stats: U6ActorStatsRuntime };

/**
 * C_27A1_28A3 for the character who sprang it. Acid and poison strike that
 * character; a bomb hurts, and gas poisons, everyone the explosion reaches.
 * Draws OSI_rand in the original order. Mutates the actors' stats.
 */
export function u6SpringTrapRuntime<A extends TrapActorRuntime>(args: {
  rand: OsiRandRuntime;
  victim: A;
  explosion: () => A[];
}): { kind: U6TrapKindRuntime; hits: Array<{ actor: A } & TrapHitRuntime> } {
  const kind = U6_TRAP_KINDS[args.rand(0, 3)];
  const hurt = (actor: A) => {
    const damage = args.rand(1, 20);
    const { killed } = u6LooseHpRuntime(actor.stats, damage);
    return { actor, damage, poisoned: false, killed, severity: u6SeverityLineRuntime(actor.name, actor.stats) };
  };
  const poison = (actor: A) => {
    actor.stats.npc_status |= U6_NPC_STATUS.POISONED;
    return { actor, damage: 0, poisoned: true, killed: false, severity: "" };
  };
  switch (kind) {
    case "acid": return { kind, hits: [hurt(args.victim)] };
    case "poison": return { kind, hits: [poison(args.victim)] };
    case "bomb": return { kind, hits: args.explosion().map(hurt) };
    case "gas": return { kind, hits: args.explosion().map(poison) };
  }
}
