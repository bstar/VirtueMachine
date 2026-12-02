/**
 * Peer (C_2FC1_1FD6): the peer gem (C_27A1_319F, which then uses one up) and
 * the Peer spell draw the 40x40 area around the view (AreaX, AreaY) four
 * pixels to a tile over the map view, at 8,8 to 167,167, and wait for a key.
 *
 * The area starts black. Each map tile is a checkerboard of half its 4x4
 * pixels: damaging terrain 12, impassable water 9, other impassable terrain 7,
 * the rest 10. Objects on top draw the same way, except passable objects
 * (tiles from TIL_100), which draw nothing; a double-width or double-height
 * object draws its other parts too. Actors draw the other half of their
 * pixels white, so a creature over ground fills its square. Actor 0 (the
 * party's vehicle slot) shows only while the party is aboard. The view's
 * centre, the user, is a solid white square.
 *
 * Underground (levels 1 to 4) a tile, object or actor shows only where the
 * walk from the centre reaches (C_1100_0131 with bp06 2): it spreads to all
 * eight neighbours of any cell that is not opaque, and a window only from the
 * centre's own row or column within a step.
 *
 * Pure: the caller hands in the map, flags and what stands in the area.
 */

/** OBJ_04D. */
export const U6_OBJ_PEER_GEM = 0x04d;
/** AREA_W, AREA_H. */
export const U6_PEER_AREA_TILES = 40;
/** Pixels a tile on the peer map. */
export const U6_PEER_TILE_PIXELS = 4;
/** The picture's width and height in pixels: 8..167. */
export const U6_PEER_PICTURE_PIXELS = U6_PEER_AREA_TILES * U6_PEER_TILE_PIXELS;

/** Palette colours: D_2A4A, D_2A4E, D_2A5A, D_2A4C, and black and white. */
export const U6_PEER_COLOR = {
  unseen: 0,
  damage: 12,
  water: 9,
  impassable: 7,
  passable: 10,
  actor: 15
} as const;

const TIL_0FF = 0x0ff;
const TIL_100 = 0x100;
const TERRAIN_WET = 0x01;
const TERRAIN_IMPASS = 0x02;
const TERRAIN_DAMAGE = 0x08;
const TILE_OPAQUE = 0x04;
const TILE_WINDOW = 0x08;
const TILE_DOUBLE_V = 0x40;
const TILE_DOUBLE_H = 0x80;
/** D_BBCC/D_BCCC: the walk's queue, 256 cells round. */
const WALK_QUEUE = 0x100;
/** D_062C/D_0634: each step from the last, round the eight neighbours from north. */
const WALK_STEPS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [0, 1], [-1, 0], [-1, 0], [0, -1], [0, -1]];

/** C_101C_0306: the area's top left for a view centred on x, y, and the centre's cell in it. */
export function u6PeerAreaRuntime(x: number, y: number): { areaX: number; areaY: number; centreX: number; centreY: number } {
  const areaX = (x - 0x10) & 0x3f8;
  const areaY = (y - 0x10) & 0x3f8;
  // ViewX + 5: the centre of the 11x11 view inside the area.
  return { areaX, areaY, centreX: ((x - areaX - 5) & 0x1f) + 5, centreY: ((y - areaY - 5) & 0x1f) + 5 };
}

/**
 * The rows and columns drawn: on the surface near the map's right and bottom
 * edges the original draws only part of the area (bp_0c..bp_0a, bp_10..bp_0e).
 */
export function u6PeerBoundsRuntime(areaX: number, areaY: number, z: number): { col0: number; col1: number; row0: number; row1: number } {
  let row0 = 0;
  let col0 = 0;
  let row1 = U6_PEER_AREA_TILES;
  let col1 = U6_PEER_AREA_TILES;
  if (z === 0) {
    if (areaX === 0x3f0) col0 = 8;
    else if (areaX === 0x3e0) col1 = 0x20;
    else if (areaY >= 0x3f0) row0 = 0x400 - areaY;
    else if (areaY === 0x3e0 || areaY === 0x3e8) row1 = 0x400 - areaY;
  }
  return { col0, col1, row0, row1 };
}

export type U6PeerSourcesRuntime = {
  /** Where the view is centred, normally the user. */
  x: number;
  y: number;
  z: number;
  /** The map tile at a place on level z (AreaTiles wraps the area round the map). */
  tileAt: (x: number, y: number) => number;
  /** TerrainType[tile]. */
  terrainOf: (tile: number) => number;
  /** TileFlag[tile] (TILE_FLAG1). */
  tileFlagOf: (tile: number) => number;
  /** What stands in the area: an object's tile, or an actor. */
  things: readonly ({ x: number; y: number; tile: number } | { x: number; y: number; actor: true })[];
};

/**
 * C_1100_0131(ViewX + 5, ViewY + 5, 40, 2): the cells of the area the walk
 * from the centre reaches, as AreaFlags 0x80. `tileAtCell` reads AreaTiles.
 */
export function u6PeerReachRuntime(centreX: number, centreY: number, tileAtCell: (col: number, row: number) => number, tileFlagOf: (tile: number) => number): Uint8Array {
  const size = U6_PEER_AREA_TILES;
  const reached = new Uint8Array(size * size);
  const queued = new Uint8Array(size * size);
  const queueX = new Int16Array(WALK_QUEUE);
  const queueY = new Int16Array(WALK_QUEUE);
  let read = 0;
  let write = 0;
  const inArea = (x: number, y: number) => x >= 0 && x < size && y >= 0 && y < size;
  // __IsVisible: AreaFlags start cleared, so only the tile counts.
  const visible = (x: number, y: number): boolean => {
    const flags = tileFlagOf(inArea(x, y) ? tileAtCell(x, y) : 0);
    if (flags & TILE_WINDOW) return (centreX === x && Math.abs(centreY - y) < 2) || (centreY === y && Math.abs(centreX - x) < 2);
    return (flags & TILE_OPAQUE) === 0;
  };
  // __SetVisited: a full queue drops the cell, unmarked.
  const visit = (x: number, y: number): void => {
    if (!inArea(x, y)) return;
    queueX[write] = x;
    queueY[write] = y;
    write = (write + 1) % WALK_QUEUE;
    if (write === read) write = (write + WALK_QUEUE - 1) % WALK_QUEUE;
    else queued[y * size + x] = 1;
  };
  if (visible(centreX, centreY)) {
    visit(centreX, centreY);
  } else {
    if (visible(centreX + 1, centreY)) visit(centreX + 1, centreY);
    if (visible(centreX, centreY + 1)) visit(centreX, centreY + 1);
  }
  while (read !== write) {
    let x = queueX[read];
    let y = queueY[read];
    read = (read + 1) % WALK_QUEUE;
    reached[y * size + x] = 1;
    if (!visible(x, y)) continue;
    for (const [dx, dy] of WALK_STEPS) {
      x += dx;
      y += dy;
      if (inArea(x, y) && queued[y * size + x]) continue;
      visit(x, y);
    }
  }
  return reached;
}

/** The peer picture: U6_PEER_PICTURE_PIXELS square, a palette index a pixel, row by row. */
export function u6PeerPictureRuntime(src: U6PeerSourcesRuntime): Uint8Array {
  const size = U6_PEER_AREA_TILES;
  const side = U6_PEER_PICTURE_PIXELS;
  const picture = new Uint8Array(side * side).fill(U6_PEER_COLOR.unseen);
  const { areaX, areaY, centreX, centreY } = u6PeerAreaRuntime(src.x, src.y);
  const wrap = src.z === 0 ? 0x3ff : 0xff;
  const tileAtCell = (col: number, row: number) => src.tileAt((areaX + col) & wrap, (areaY + row) & wrap);
  const underground = src.z > 0 && src.z < 5;
  const reached = underground ? u6PeerReachRuntime(centreX, centreY, tileAtCell, src.tileFlagOf) : null;
  const seen = (col: number, row: number) => !reached || reached[row * size + col] === 1;

  const fill = (color: number, px: number, py: number, pattern: number): void => {
    for (let i = 0; i < U6_PEER_TILE_PIXELS; i += 1) {
      for (let j = 0; j < U6_PEER_TILE_PIXELS; j += 1) {
        if (((i + j) & 1) !== pattern) continue;
        const x = px + i;
        const y = py + j;
        if (x >= 0 && x < side && y >= 0 && y < side) picture[y * side + x] = color;
      }
    }
  };
  // peer_tile: -1 for an actor.
  const peerTile = (tile: number, px: number, py: number): void => {
    if (tile < 0) {
      fill(U6_PEER_COLOR.actor, px, py, 0);
      return;
    }
    const terrain = src.terrainOf(tile);
    let color: number;
    if (tile === TIL_0FF) color = U6_PEER_COLOR.unseen;
    else if (terrain & TERRAIN_DAMAGE) color = U6_PEER_COLOR.damage;
    else if (terrain & TERRAIN_IMPASS) color = terrain & TERRAIN_WET ? U6_PEER_COLOR.water : U6_PEER_COLOR.impassable;
    else if (tile >= TIL_100) return;
    else color = U6_PEER_COLOR.passable;
    fill(color, px, py, 1);
  };

  const bounds = u6PeerBoundsRuntime(areaX, areaY, src.z);
  for (let row = bounds.row0; row < bounds.row1; row += 1) {
    for (let col = bounds.col0; col < bounds.col1; col += 1) {
      peerTile(seen(col, row) ? tileAtCell(col, row) : TIL_0FF, col * U6_PEER_TILE_PIXELS, row * U6_PEER_TILE_PIXELS);
    }
  }
  for (const thing of src.things) {
    const col = (thing.x - areaX) & wrap;
    const row = (thing.y - areaY) & wrap;
    if (col >= size || row >= size || !seen(col, row)) continue;
    const px = col * U6_PEER_TILE_PIXELS;
    const py = row * U6_PEER_TILE_PIXELS;
    if ("actor" in thing) {
      peerTile(-1, px, py);
      continue;
    }
    const tile = thing.tile;
    peerTile(tile, px, py);
    const flags = src.tileFlagOf(tile);
    const step = U6_PEER_TILE_PIXELS;
    if (flags & TILE_DOUBLE_H && col) {
      if (flags & TILE_DOUBLE_V && row) {
        peerTile(tile - 2, px, py - step);
        peerTile(tile - 3, px - step, py - step);
      }
      peerTile(tile - 1, px - step, py);
    } else if (flags & TILE_DOUBLE_V && row) {
      peerTile(tile - 1, px, py - step);
    }
  }
  // GR_12 in colour 15: the view's centre.
  for (let j = 0; j < U6_PEER_TILE_PIXELS; j += 1) {
    for (let i = 0; i < U6_PEER_TILE_PIXELS; i += 1) {
      picture[(centreY * U6_PEER_TILE_PIXELS + j) * side + centreX * U6_PEER_TILE_PIXELS + i] = U6_PEER_COLOR.actor;
    }
  }
  return picture;
}
