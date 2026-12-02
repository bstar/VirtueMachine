import type { U6ObjectFootprintTileRuntime } from "./u6_object_footprint.ts";
import { U6_OBJ_SHIP, u6BoatFloatsRuntime, type U6MoverRuntime } from "./u6_vehicle.ts";

export type CollisionRuntimeObject = {
  renderable?: boolean;
  type: number;
};

export type CollisionRuntimeEntity = {
  id: number;
  x: number;
  y: number;
  z: number;
};

export type CollisionRuntimeDeps<TObject extends CollisionRuntimeObject> = {
  avatarEntityId: number;
  entities?: readonly CollisionRuntimeEntity[] | null;
  mapTileAt: (x: number, y: number, z: number) => number;
  objectFootprintTiles: (obj: TObject, ox: number, oy: number) => readonly U6ObjectFootprintTileRuntime[];
  /** The objects anchored on a cell, top first (FindLoc). */
  objectsAt?: ((x: number, y: number, z: number) => readonly TObject[]) | null;
  /** TerrainType. */
  terrainFlagsForTile: (tileId: number) => number;
  /** D_B3EF; without it no object tile counts as a bridge. */
  tileFlags2ForTile?: ((tileId: number) => number) | null;
  /** TileFlag (flags1); only the balloon, a 2×2 mover, asks it. */
  tileFlags1ForTile?: ((tileId: number) => number) | null;
  /** Who steps: a walker (the default), a skiff or raft the character rides, the ship, or the balloon. */
  mover?: U6MoverRuntime;
  /** For the ship: where its middle is, and its facing (0 to 3). */
  shipFrom?: { x: number; y: number; facing: number } | null;
};

export type { U6MoverRuntime };

/** TERRAIN_FLAG_02: a walker cannot stand on this tile (C_1E0F_000F). */
export const TERRAIN_WALKER_BLOCK = 0x02;
/** TERRAIN_FLAG_01 and TERRAIN_FLAG_02 together: water a swimmer, the ship, may cross. */
export const TERRAIN_DEEP_WATER = 0x03;
/** TERRAIN_FLAG_04: a flier cannot pass over this tile. */
export const TERRAIN_FLIER_BLOCK = 0x04;
/** TILE_FLAG1_80 and TILE_FLAG1_40: a tile double wide and double high; both make a 2×2 tile. */
export const TILE_FLAG1_DOUBLE = 0xc0;
/** IsTileBr: a walker may stand on this object tile whatever the ground under it (a lowered drawbridge, a cave mouth). */
export const TILE_FLAG2_BRIDGE = 0x04;
/** IsTileIg: after a bridge tile the search goes on to the objects below it. */
export const TILE_FLAG2_IGNORE = 0x10;

/** The four anchors whose footprint can cover a cell: the cell itself, then its neighbours to the east and south (FindLoc). */
function footprintSources(wx: number, wy: number) {
  return [[wx, wy], [wx + 1, wy], [wx, wy + 1], [wx + 1, wy + 1]] as const;
}

/**
 * The object tiles over a cell, top first: each covering object's tile at
 * that cell, and whether the object is anchored there (FindLoc's D_0658 of 0).
 */
function coveringCellsRuntime<TObject extends CollisionRuntimeObject>(
  wx: number, wy: number, wz: number, deps: CollisionRuntimeDeps<TObject>
): Array<{ tile: number; anchored: boolean; type: number }> {
  if (!deps.objectsAt) return [];
  const tx = wx & 0x3ff;
  const ty = wy & 0x3ff;
  const cells: Array<{ tile: number; anchored: boolean; type: number }> = [];
  for (const [ox, oy] of footprintSources(wx, wy)) {
    for (const obj of deps.objectsAt(ox, oy, wz)) {
      if (obj.renderable === false) continue;
      for (const cell of deps.objectFootprintTiles(obj, ox, oy)) {
        if ((cell.x | 0) === tx && (cell.y | 0) === ty) cells.push({ tile: cell.tileId & 0x07ff, anchored: ox === wx && oy === wy, type: Number(obj.type) & 0x3ff });
      }
    }
  }
  return cells;
}

function coveringTilesRuntime<TObject extends CollisionRuntimeObject>(
  wx: number, wy: number, wz: number, deps: CollisionRuntimeDeps<TObject>
): number[] {
  return coveringCellsRuntime(wx, wy, wz, deps).map((cell) => cell.tile);
}

/**
 * C_1E0F_000F for the avatar, a walker: the ground stops it when its terrain
 * has TERRAIN_FLAG_02. Then each object tile over the cell, top first: a
 * bridge tile carries it, and ends the search unless it is also IsTileIg;
 * an object tile with TERRAIN_FLAG_02 stops it; any other is passed over.
 * Another creature on the cell stops it too. A boat (`mover: "boat"`) floats
 * by `u6BoatFloatsRuntime` instead. The balloon (`mover: "balloon"`), a
 * flier, passes over ground and object tiles without TERRAIN_FLAG_04; being
 * 2×2, it is also stopped by any object anchored on the cell whose tile is
 * double wide or double high. The ship (`mover: "ship"`) swims: ground and
 * object tiles must carry both TERRAIN_FLAG_01 and TERRAIN_FLAG_02 (deep
 * water), or be IsTileIg, and it passes over ship parts ahead of or behind
 * it along its facing.
 *
 * Not ported: the sacred quest's barrier `0x1A0`, and the D_17B4 refusal of
 * TERRAIN_FLAG_08 ground used only by the original's path search.
 */
export function isBlockedAtRuntime<TObject extends CollisionRuntimeObject>(
  wx: number,
  wy: number,
  wz: number,
  deps: CollisionRuntimeDeps<TObject>
): boolean {
  const terrain = (tile: number) => deps.terrainFlagsForTile(tile & 0x07ff) | 0;
  const flags2 = (tile: number) => (deps.tileFlags2ForTile?.(tile & 0x07ff) ?? 0) | 0;
  if (deps.mover === "boat") {
    const covering = coveringTilesRuntime(wx, wy, wz, deps)
      .map((tile) => ({ terrain: terrain(tile), ignored: (flags2(tile) & TILE_FLAG2_IGNORE) !== 0 }));
    return !u6BoatFloatsRuntime(terrain(deps.mapTileAt(wx, wy, wz)), covering) || actorStandsAt(wx, wy, wz, deps);
  }
  if (deps.mover === "balloon") {
    if ((terrain(deps.mapTileAt(wx, wy, wz)) & TERRAIN_FLIER_BLOCK) !== 0) return true;
    const flags1 = (tile: number) => (deps.tileFlags1ForTile?.(tile & 0x07ff) ?? 0) | 0;
    for (const cell of coveringCellsRuntime(wx, wy, wz, deps)) {
      if (cell.anchored && (flags1(cell.tile) & TILE_FLAG1_DOUBLE) !== 0) return true;
      if ((terrain(cell.tile) & TERRAIN_FLIER_BLOCK) !== 0) return true;
    }
    return actorStandsAt(wx, wy, wz, deps);
  }
  if (deps.mover === "ship") {
    const deep = (flags: number) => (flags & TERRAIN_DEEP_WATER) === TERRAIN_DEEP_WATER;
    if (!deep(terrain(deps.mapTileAt(wx, wy, wz)))) return true;
    const from = deps.shipFrom;
    for (const cell of coveringCellsRuntime(wx, wy, wz, deps)) {
      // C_1E0F_000F: another OBJ_19C off the ship's own row or column along its facing is passed over.
      if (cell.type === U6_OBJ_SHIP && from && ((from.facing & 1) ? from.x !== wx : from.y !== wy)) continue;
      if (!deep(terrain(cell.tile)) && (flags2(cell.tile) & TILE_FLAG2_IGNORE) === 0) return true;
    }
    return actorStandsAt(wx, wy, wz, deps);
  }
  let passable = (terrain(deps.mapTileAt(wx, wy, wz)) & TERRAIN_WALKER_BLOCK) === 0;
  for (const tile of coveringTilesRuntime(wx, wy, wz, deps)) {
    if ((flags2(tile) & TILE_FLAG2_BRIDGE) !== 0) {
      passable = true;
      if ((flags2(tile) & TILE_FLAG2_IGNORE) === 0) break;
    }
    if ((terrain(tile) & TERRAIN_WALKER_BLOCK) !== 0) {
      passable = false;
      break;
    }
  }
  return !passable || actorStandsAt(wx, wy, wz, deps);
}

/** Another creature on the cell. */
function actorStandsAt<TObject extends CollisionRuntimeObject>(wx: number, wy: number, wz: number, deps: CollisionRuntimeDeps<TObject>): boolean {
  return (deps.entities ?? []).some((entity) => (entity.z | 0) === (wz | 0) && (entity.x | 0) === (wx | 0)
    && (entity.y | 0) === (wy | 0) && (entity.id | 0) !== (deps.avatarEntityId | 0));
}
