import type { U6ObjectFootprintTileRuntime } from "./u6_object_footprint.ts";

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
  isDoorObject: (obj: TObject) => boolean;
  isDoorOpen: (obj: TObject) => boolean;
  isImplicitSolidObjectTile: (objType: number, tileId: number) => boolean;
  isSolidEnvObject: (obj: TObject) => boolean;
  mapTileAt: (x: number, y: number, z: number) => number;
  objectFootprintTiles: (obj: TObject, ox: number, oy: number) => readonly U6ObjectFootprintTileRuntime[];
  objectsAt?: ((x: number, y: number, z: number) => readonly TObject[]) | null;
  terrainFlagsForTile: (tileId: number) => number;
  tileFlagsForTile: (tileId: number) => number;
  /** D_B3EF; without it no object tile counts as a bridge. */
  tileFlags2ForTile?: ((tileId: number) => number) | null;
};

/** TERRAIN_FLAG_02 stops walkers (C_1E0F_000F); 0x04, which stops fliers too, was what the port checked before. */
const TERRAIN_WALKER_BLOCK = 0x02 | 0x04;
/** IsTileBr: a walker may stand on this object tile whatever the ground under it (a lowered drawbridge). */
export const TILE_FLAG2_BRIDGE = 0x04;

/** The four anchors whose footprint can cover a cell: the cell itself and its neighbours to the east and south. */
function footprintSources(wx: number, wy: number) {
  return [[wx, wy], [wx + 1, wy], [wx, wy + 1], [wx + 1, wy + 1]] as const;
}

/** C_1E0F_000F: an object tile with IsTileBr at the cell lets a walker cross impassable ground. */
function bridgeCoversCellRuntime<TObject extends CollisionRuntimeObject>(
  wx: number, wy: number, wz: number, deps: CollisionRuntimeDeps<TObject>
): boolean {
  const flags2 = deps.tileFlags2ForTile;
  if (!flags2 || !deps.objectsAt) return false;
  const tx = wx & 0x3ff;
  const ty = wy & 0x3ff;
  for (const [ox, oy] of footprintSources(wx, wy)) {
    for (const obj of deps.objectsAt(ox, oy, wz)) {
      if (obj.renderable === false) continue;
      for (const cell of deps.objectFootprintTiles(obj, ox, oy)) {
        if ((cell.x | 0) === tx && (cell.y | 0) === ty && (flags2(cell.tileId & 0x07ff) & TILE_FLAG2_BRIDGE) !== 0) return true;
      }
    }
  }
  return false;
}

export function isBlockedAtRuntime<TObject extends CollisionRuntimeObject>(
  wx: number,
  wy: number,
  wz: number,
  deps: CollisionRuntimeDeps<TObject>
): boolean {
  const tileId = deps.mapTileAt(wx, wy, wz) & 0x07ff;
  const groundBlocks = (deps.tileFlagsForTile(tileId) & 0x04) !== 0 || (deps.terrainFlagsForTile(tileId) & TERRAIN_WALKER_BLOCK) !== 0;
  if (groundBlocks && !bridgeCoversCellRuntime(wx, wy, wz, deps)) {
    return true;
  }

  if (deps.objectsAt) {
    const wrap10 = (v: number) => v & 0x3ff;
    const tx = wrap10(wx);
    const ty = wrap10(wy);
    for (const [ox, oy] of footprintSources(wx, wy)) {
      for (const obj of deps.objectsAt(ox, oy, wz)) {
        if (obj.renderable === false) {
          continue;
        }
        if (objectBlocksCellRuntime(obj, ox, oy, tx, ty, deps)) {
          return true;
        }
      }
    }
  }

  if (deps.entities) {
    for (const entity of deps.entities) {
      if ((entity.z | 0) !== (wz | 0)) {
        continue;
      }
      if ((entity.x | 0) !== (wx | 0) || (entity.y | 0) !== (wy | 0)) {
        continue;
      }
      if ((entity.id | 0) === (deps.avatarEntityId | 0)) {
        continue;
      }
      return true;
    }
  }

  return false;
}

function objectBlocksCellRuntime<TObject extends CollisionRuntimeObject>(
  obj: TObject,
  ox: number,
  oy: number,
  tx: number,
  ty: number,
  deps: CollisionRuntimeDeps<TObject>
): boolean {
  const isDoor = deps.isDoorObject(obj);
  const doorOpen = isDoor ? deps.isDoorOpen(obj) : false;
  for (const cell of deps.objectFootprintTiles(obj, ox, oy)) {
    if ((cell.x | 0) !== tx || (cell.y | 0) !== ty) {
      continue;
    }
    if (isDoor) {
      if (!doorOpen) {
        return true;
      }
      const cellFlags = deps.tileFlagsForTile(cell.tileId & 0x07ff);
      if ((cellFlags & 0x04) !== 0 || (cellFlags & 0x20) !== 0) {
        return true;
      }
      continue;
    }
    if (deps.isSolidEnvObject(obj)) {
      return true;
    }
    if (deps.isImplicitSolidObjectTile(obj.type, cell.tileId)) {
      return true;
    }
  }
  return false;
}
