/**
 * Movement points: what a step costs (C_1E0F_1B0E's SubMov calls) and how
 * the port paces steps by it.
 *
 * The original is turn based. Each actor spends MovePts as it acts, and when
 * every actor has spent its points, each is given its DEXTE again and a minute passes
 * (C_1E0F_4E0A). A ship sailing into the wind, a skiff rowed against the
 * flow, or a walk through swamp costs more, so the world gets more turns
 * per step.
 *
 * The port's world runs on wall time, shared by every player, so the clock
 * cannot wait for one of them. A step's points pace the stepper instead: a
 * round of `U6_MOVE_ROUND_MS` gives an actor its DEXTE, so a step costing
 * `points` takes `points / DEXTE` of a round. The pace is spread evenly
 * rather than spent in bursts at each round's start, which keeps the same
 * rate and makes movement smooth.
 */

import { U6_OBJ_RAFT, U6_OBJ_SHIP, U6_OBJ_SKIFF, U6_OBJ_BALLOON } from "./u6_vehicle.ts";

/** D_180A: a ship's cost, by its way less the wind's ((dir − WindDir) & 7). */
export const U6_SHIP_WIND_COST: readonly number[] = Object.freeze([10, 5, 3, 4, 5, 4, 3, 5]);
/** D_1812: a skiff's cost, by its way less the flow's ((dir − flow) & 7). */
export const U6_SKIFF_FLOW_COST: readonly number[] = Object.freeze([3, 4, 5, 7, 10, 7, 5, 4]);
/** OBJ_1AF: a rider on a horse; SubMov halves its costs. */
export const U6_OBJ_MOUNTED_HORSE = 0x1af;

/** The wall time of a round, in which an actor is given its DEXTE again. */
export const U6_MOVE_ROUND_MS = 500;
/**
 * How far early a step may arrive and still be taken at once: requests are
 * sent one after another, so a little network jitter is all it covers.
 */
export const U6_MOVE_PACE_TOLERANCE_MS = 40;

const TERRAIN_IMPASSABLE = 0x02;
/** Ground tiles 0x008..0x00f are water flowing each of the eight ways. */
const TILE_FLOW_FIRST = 0x008;
const TILE_FLOW_LAST = 0x00f;

/**
 * SubMov (C_1E0F_0F54): a rider's cost is halved, and every charge is at
 * least one point. (SpellFx[10] and SpellFx[7] are not modelled.)
 */
export function u6SubMovRuntime(points: number, actorType: number): number {
  const halved = actorType === U6_OBJ_MOUNTED_HORSE ? points >> 1 : points;
  return halved < 1 ? 1 : halved;
}

/**
 * SubTerrainMov (C_1E0F_31F7): five, plus each passable tile's terrain cost
 * (TerrainType >> 4), the ground's and each object's anchored on the cell.
 */
export function u6TerrainStepPointsRuntime(
  groundTile: number,
  objectTiles: Iterable<number>,
  terrainOf: (tile: number) => number
): number {
  const cost = (tile: number): number => {
    const terrain = terrainOf(tile & 0x7ff) & 0xff;
    return terrain & TERRAIN_IMPASSABLE ? 0 : terrain >> 4;
  };
  let points = 5 + cost(groundTile);
  for (const tile of objectTiles) points += cost(tile);
  return points;
}

/**
 * The points a step costs, read where it starts. `type` is what the party
 * leader is: a vehicle, a rider, or anything else walking. `wind` is
 * WindDir (negative when there is none). Returns 0 for a ship without wind,
 * which the original does not charge.
 */
export function u6StepPointsRuntime(args: {
  type: number;
  dir: number;
  wind: number;
  groundTile: number;
  objectTiles: Iterable<number>;
  terrainOf: (tile: number) => number;
}): number {
  const { type, dir } = args;
  if (type === U6_OBJ_SHIP) return args.wind >= 0 ? u6SubMovRuntime(U6_SHIP_WIND_COST[(dir - args.wind) & 7], type) : 0;
  if (type === U6_OBJ_SKIFF) {
    const ground = args.groundTile & 0x7ff;
    const flow = ground >= TILE_FLOW_FIRST && ground <= TILE_FLOW_LAST ? ground - TILE_FLOW_FIRST : dir;
    return u6SubMovRuntime(U6_SKIFF_FLOW_COST[(dir - flow) & 7], type);
  }
  if (type === U6_OBJ_RAFT || type === U6_OBJ_BALLOON) return u6SubMovRuntime(5, type);
  const terrain = u6SubMovRuntime(u6TerrainStepPointsRuntime(args.groundTile, args.objectTiles, args.terrainOf), type);
  // A diagonal pays SubTerrainMov and then five more.
  return dir & 1 ? terrain + u6SubMovRuntime(5, type) : terrain;
}

/** The wall time `points` take an actor of `dex` (DEXTE) to earn back. */
export function u6StepPaceMsRuntime(points: number, dex: number, roundMs = U6_MOVE_ROUND_MS): number {
  return (Math.max(0, points) * roundMs) / Math.max(1, dex);
}

/**
 * How long a step asked at `nowMs` must wait, given when the stepper's last
 * steps are paid for (`readyAtMs`). Zero when it may go now.
 */
export function u6MoveWaitMsRuntime(readyAtMs: number, nowMs: number, toleranceMs = U6_MOVE_PACE_TOLERANCE_MS): number {
  return Math.max(0, readyAtMs - toleranceMs - nowMs);
}

/** When the stepper is paid up again after a step taken at `nowMs` that takes `paceMs`. */
export function u6MoveReadyAfterStepRuntime(readyAtMs: number, nowMs: number, paceMs: number): number {
  return Math.max(readyAtMs, nowMs) + paceMs;
}
