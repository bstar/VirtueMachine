/**
 * C_1E0F_4746: the battle lines the combat modes keep to, worked out before
 * the creatures' turns (C_1E0F_4E0A). The party's centre (PartyGravity) and
 * the enemies' (EnemiesGravity) set an axis; the actors in the front line
 * (AI_FRONT) give its leader, the first of them (D_EBF7), and its two ends,
 * the farthest to the left of the axis (D_EBF1) and to the right (D_EBF9).
 *
 * Multiplayer: the party is the players in the area of the player the
 * creature acts towards (MapX, MapY), that player first; the actors are the
 * creatures there. The lines are drawn once a round for each such area.
 */

import { U6_AI } from "./u6_creature.ts";

/** An actor the lines are drawn from: read again, where it stands now, when the modes use it. */
export type U6FormationActorRuntime = { x: number; y: number; mode: number; alignment: number };

export type U6FormationRuntime<T extends U6FormationActorRuntime> = {
  /** AreaX, AreaY: the corner of the area about the player. */
  area: { x: number; y: number };
  /** PartyGravity. */
  party: { x: number; y: number };
  /** EnemiesGravity: one step the way the player faces when it would fall on the party's. */
  enemies: { x: number; y: number };
  /** EnemiesNum: the actors that attack players (ATKPLR) within 24 of the player. */
  enemyCount: number;
  /** D_EBF7, D_EBF1, D_EBF9: the front line's leader and its left and right ends; null when there is none. */
  leader: T | null;
  left: T | null;
  right: T | null;
  /** The actors, in the order the original goes through them. */
  actors: readonly T[];
};

/** Borland C's int: what a 16-bit product or sum keeps. */
export function u6Int16Runtime(value: number): number {
  return (value << 16) >> 16;
}

/**
 * C_1E0F_4746 for the player at `player`, facing (`facingDx`, `facingDy`):
 * `party` is the players about them (none in AI_FLANK or AI_BERSEK, as
 * players are never), and `actors` the living creatures about them.
 */
export function u6FormationRuntime<T extends U6FormationActorRuntime>(args: {
  player: { x: number; y: number; facingDx: number; facingDy: number };
  area: { x: number; y: number };
  party: readonly { x: number; y: number }[];
  actors: readonly T[];
}): U6FormationRuntime<T> {
  const { player, actors } = args;
  const partySize = args.party.length;
  let party = { x: player.x, y: player.y };
  if (partySize) {
    const sumX = args.party.reduce((sum, p) => sum + p.x, 0);
    const sumY = args.party.reduce((sum, p) => sum + p.y, 0);
    party = { x: Math.trunc(((partySize >> 1) + sumX) / partySize), y: Math.trunc(((partySize >> 1) + sumY) / partySize) };
  }
  let num = 0;
  let sumX = 0;
  let sumY = 0;
  for (const a of actors) {
    if (!(a.alignment & 0x20)) continue;
    const dx = Math.abs(a.x - player.x);
    const dy = Math.abs(a.y - player.y);
    if (a.mode === U6_AI.RETREAT && !(dx <= 5 && dy <= 5)) continue;
    if (dx < 24 && dy < 24) {
      num += 1;
      sumX += a.x;
      sumY += a.y;
    }
  }
  const step = { x: Math.sign(player.facingDx), y: Math.sign(player.facingDy) };
  let enemies: { x: number; y: number };
  let leader: T | null = null;
  let left: T | null = null;
  let right: T | null = null;
  if (num) {
    enemies = { x: Math.trunc(((num >> 1) + sumX) / num), y: Math.trunc(((num >> 1) + sumY) / num) };
    const ex = enemies.x - party.x;
    const ey = enemies.y - party.y;
    let most = 0;
    let least = 0;
    for (const a of actors) {
      if (a.mode !== U6_AI.FRONT) continue;
      const across = u6Int16Runtime((a.x - party.x) * ey - (a.y - party.y) * ex);
      leader ??= a;
      if (across > most) {
        most = across;
        left = a;
      }
      if (across < least) {
        least = across;
        right = a;
      }
    }
  } else {
    enemies = { x: player.x + step.x, y: player.y + step.y };
  }
  if (enemies.x === party.x && enemies.y === party.y) enemies = { x: enemies.x + step.x, y: enemies.y + step.y };
  return { area: args.area, party, enemies, enemyCount: num, leader, left, right, actors };
}
