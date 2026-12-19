/**
 * Missiles (C_2FC1_042D): one or more missiles fly from a tile to their
 * targets, a screen pixel at a time along Bresenham lines from tile centre
 * to tile centre. A missile stops at the first tile it may not enter: out of
 * range (D_196C), a map tile that blocks missiles, or a cell holding an
 * object that does. Every `refreshRate` pixels the missiles are redrawn, and
 * the first of them plays its sound (MUS_0065).
 *
 * The server traces the flight for what it hits; the client for what it draws.
 */

/** Missiles' attr bits. */
export const U6_MISSILE_ATTR = {
  /** Fly from the target back to the source (the boomerang's return). */
  REVERSE: 1,
  /** Leave each drawn sprite on the screen (explosions), and redraw every 6 pixels. */
  TRAIL: 2,
  /** Play the explosion's sound (MUS_0065(16)) instead of the missile's (MUS_0065(5)). */
  EXPLOSION_SOUND: 4,
  /** One unrotated sprite for every missile. */
  NO_ROTATION: 8
} as const;

/** D_2B5C: the missile tiles that have their own type; any other tile is type 0. */
const MISSILE_TILES = [
  0,
  0x223, 0x224, 0x225, 0x230, 0x236,
  0x237, 0x188, 0x189, 0x235, 0x18a,
  0x18b, 0x18c, 0x18d, 0x17c, 0x17d,
  0x17e, 0x17f
] as const;
/** D_2B80: subtracted from a flight's angle, for the way the tile is drawn. */
const ANGLE_PHASE = [0x40, 0x10, 0x00, 0x10, 0x00, 0x00, 0x00, 0x20, 0x20, 0x00, 0x20, 0x20, 0x20, 0x20, 0x00, 0x00, 0x00, 0x00] as const;
/** D_2B92: added to the angle at each redraw (a spinning missile). */
const SPIN = [0x00, 0x00, 0x0a, 0x0a, 0x0a, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0a, 0x0a, 0x0a, 0x0a] as const;
/** D_2BA4 and D_2BB6: the point in the tile it turns about, 0x7f being the middle (of 0x100). */
const PIVOT_X = [0x7f, 0x75, 0x7f, 0x86, 0x7a, 0x71, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f] as const;
const PIVOT_Y = [0x7f, 0x7f, 0x7f, 0x8b, 0x7f, 0x46, 0x3d, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f] as const;
/** D_2BC8: pixels between redraws. */
const REFRESH_RATE = [0x06, 0x03, 0x02, 0x02, 0x04, 0x04, 0x04, 0x02, 0x02, 0x03, 0x02, 0x02, 0x02, 0x02, 0x02, 0x02, 0x02, 0x02] as const;

/** D_2A5C[dy + 7][dx + 7]: the angle of a flight, 0x80 to a turn, counterclockwise from east. */
const ANGLES: readonly (readonly number[])[] = [
  [0x30, 0x2E, 0x2D, 0x2B, 0x28, 0x26, 0x23, 0x20, 0x1D, 0x1A, 0x18, 0x15, 0x13, 0x12, 0x10, 0x0F],
  [0x32, 0x30, 0x2E, 0x2C, 0x29, 0x26, 0x23, 0x20, 0x1D, 0x1A, 0x17, 0x14, 0x12, 0x10, 0x0E, 0x0D],
  [0x34, 0x32, 0x30, 0x2E, 0x2B, 0x27, 0x24, 0x20, 0x1C, 0x19, 0x15, 0x12, 0x10, 0x0E, 0x0D, 0x0B],
  [0x35, 0x34, 0x32, 0x30, 0x2D, 0x29, 0x25, 0x20, 0x1B, 0x17, 0x13, 0x10, 0x0E, 0x0C, 0x0B, 0x09],
  [0x38, 0x37, 0x35, 0x33, 0x30, 0x2C, 0x26, 0x20, 0x1A, 0x14, 0x10, 0x0D, 0x0B, 0x09, 0x08, 0x07],
  [0x3A, 0x3A, 0x39, 0x37, 0x34, 0x30, 0x29, 0x20, 0x17, 0x10, 0x0C, 0x09, 0x07, 0x06, 0x06, 0x05],
  [0x3D, 0x3D, 0x3C, 0x3B, 0x3A, 0x37, 0x30, 0x20, 0x10, 0x09, 0x06, 0x05, 0x04, 0x03, 0x03, 0x03],
  [0x40, 0x40, 0x40, 0x40, 0x40, 0x40, 0x40, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  [0x43, 0x43, 0x44, 0x45, 0x46, 0x49, 0x50, 0x60, 0x70, 0x77, 0x7A, 0x7B, 0x7C, 0x7D, 0x7D, 0x7D],
  [0x46, 0x46, 0x47, 0x49, 0x4C, 0x50, 0x57, 0x60, 0x69, 0x70, 0x74, 0x77, 0x79, 0x7A, 0x7A, 0x7B],
  [0x48, 0x49, 0x4B, 0x4D, 0x50, 0x54, 0x5A, 0x60, 0x66, 0x6C, 0x70, 0x73, 0x75, 0x77, 0x78, 0x79],
  [0x4B, 0x4C, 0x4E, 0x50, 0x53, 0x57, 0x5B, 0x60, 0x65, 0x69, 0x6D, 0x70, 0x72, 0x74, 0x75, 0x77],
  [0x4D, 0x4E, 0x50, 0x52, 0x55, 0x59, 0x5C, 0x60, 0x64, 0x67, 0x6B, 0x6E, 0x70, 0x72, 0x73, 0x75],
  [0x4E, 0x50, 0x52, 0x54, 0x57, 0x5A, 0x5D, 0x60, 0x63, 0x66, 0x69, 0x6C, 0x6E, 0x70, 0x72, 0x73],
  [0x50, 0x52, 0x53, 0x55, 0x58, 0x5A, 0x5D, 0x60, 0x63, 0x66, 0x68, 0x6B, 0x6D, 0x6E, 0x70, 0x71],
  [0x51, 0x53, 0x55, 0x57, 0x59, 0x5B, 0x5D, 0x60, 0x63, 0x65, 0x67, 0x69, 0x6B, 0x6D, 0x6F, 0x70]
];

/** D_196C: the range of a tile dx, dy away (each 0 to 7). */
const RANGE: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7],
  [1, 1, 2, 3, 4, 5, 6, 7],
  [2, 2, 2, 3, 4, 5, 6, 7],
  [3, 3, 3, 4, 5, 6, 7, 7],
  [4, 4, 4, 5, 6, 7, 7, 8],
  [5, 5, 5, 6, 7, 7, 8, 8],
  [6, 6, 6, 7, 7, 8, 8, 8],
  [7, 7, 7, 7, 8, 8, 8, 8]
];

/** D_2BDA and D_2BEA: Explosion's (C_2FC1_10D2) 16 missiles fly to these offsets. */
export const U6_EXPLOSION_OFFSETS: readonly { readonly dx: number; readonly dy: number }[] = [
  [2, -1], [1, 2], [0, -2], [1, -1], [-1, 2], [-1, -1], [-2, 0], [-1, 1],
  [0, 2], [-1, -2], [-2, -1], [-2, 1], [2, 1], [2, 0], [1, 1], [1, -2]
].map(([dx, dy]) => ({ dx, dy }));

/** Explosion's maximum range. */
export const U6_EXPLOSION_RANGE = 3;

/** The tiles thrown about. */
export const U6_TILE_CANNONBALL = 0x18f;
/** The powder keg's and the cannon's explosion. */
export const U6_TILE_EXPLOSION = 0x189;
/** A bomb trap's explosion. */
export const U6_TILE_BOMB_EXPLOSION = 0x17e;
/** A gas trap's cloud. */
export const U6_TILE_GAS_EXPLOSION = 0x17c;

/**
 * D_19AC[dy + 5][dx + 5]: for a target dx, dy from the source, the two
 * directions (high and low nibble, DirIncr's) a magic wind fans out along.
 */
const WIND_FAN: readonly (readonly number[])[] = [
  [0x42, 0x52, 0x52, 0x52, 0x52, 0x62, 0x63, 0x63, 0x63, 0x63, 0x64],
  [0x41, 0x42, 0x52, 0x52, 0x52, 0x62, 0x63, 0x63, 0x63, 0x64, 0x74],
  [0x41, 0x41, 0x42, 0x52, 0x52, 0x62, 0x63, 0x63, 0x64, 0x74, 0x74],
  [0x41, 0x41, 0x41, 0x42, 0x52, 0x62, 0x63, 0x64, 0x74, 0x74, 0x74],
  [0x41, 0x41, 0x41, 0x41, 0x42, 0x62, 0x64, 0x74, 0x74, 0x74, 0x74],
  [0x40, 0x40, 0x40, 0x40, 0x40, 0x00, 0x04, 0x04, 0x04, 0x04, 0x04],
  [0x30, 0x30, 0x30, 0x30, 0x20, 0x26, 0x06, 0x05, 0x05, 0x05, 0x05],
  [0x30, 0x30, 0x30, 0x20, 0x27, 0x26, 0x16, 0x06, 0x05, 0x05, 0x05],
  [0x30, 0x30, 0x20, 0x27, 0x27, 0x26, 0x16, 0x16, 0x06, 0x05, 0x05],
  [0x30, 0x20, 0x27, 0x27, 0x27, 0x26, 0x16, 0x16, 0x16, 0x06, 0x05],
  [0x20, 0x27, 0x27, 0x27, 0x27, 0x26, 0x16, 0x16, 0x16, 0x16, 0x06]
];
const DIR_INCR_X = [0, 1, 1, 1, 0, -1, -1, -1] as const;
const DIR_INCR_Y = [-1, -1, 0, 1, 1, 1, 0, -1] as const;

/** MagicWind's (C_2FC1_11EB) Missiles range and attr. */
export const U6_MAGIC_WIND_RANGE = 7;
export const U6_MAGIC_WIND_ATTR = U6_MISSILE_ATTR.TRAIL | U6_MISSILE_ATTR.EXPLOSION_SOUND;

/**
 * MagicWind (C_2FC1_11EB): the five cells its missiles fly to, for a target
 * up to five cells from the source each way: the target, a cell either side
 * of it along the fan's two directions, and one more beyond each.
 */
export function u6MagicWindTargetsRuntime(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
  const fan = WIND_FAN[to.y - from.y + 5]?.[to.x - from.x + 5] ?? 0;
  const a = fan >> 4;
  const b = fan & 0xf;
  const one = { x: to.x + DIR_INCR_X[a], y: to.y + DIR_INCR_Y[a] };
  const two = { x: to.x + DIR_INCR_X[b], y: to.y + DIR_INCR_Y[b] };
  return [
    { x: to.x, y: to.y }, one, two,
    { x: one.x + DIR_INCR_X[a], y: one.y + DIR_INCR_Y[a] },
    { x: two.x + DIR_INCR_X[b], y: two.y + DIR_INCR_Y[b] }
  ];
}

/**
 * C_2337_0B99's three bolts of the triple crossbow (D_EC02, D_EC08): the
 * target, then a cell either side of it along D_19AC's two directions, as a
 * magic wind's first three.
 */
export function u6TripleCrossbowTargetsRuntime(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
  return u6MagicWindTargetsRuntime(from, to).slice(0, 3);
}

/** The web's (C_2FC1_131E) Missiles range and attr, and its tile (BaseTile[OBJ_035]). */
export const U6_WEB_RANGE = 7;
export const U6_WEB_ATTR = U6_MISSILE_ATTR.NO_ROTATION | U6_MISSILE_ATTR.EXPLOSION_SOUND;
export const U6_TILE_WEB = 0x234;

/** C_2FC1_131E: the nine cells the web's missiles fly to, the eight about the target in DirIncr's order, then the target. */
export function u6WebTargetsRuntime(to: { x: number; y: number }): { x: number; y: number }[] {
  return [...DIR_INCR_X.map((dx, dir) => ({ x: to.x + dx, y: to.y + DIR_INCR_Y[dir] })), { x: to.x, y: to.y }];
}

/** D_196C at a tile dx, dy from the source, or Infinity beyond its 7 by 7. */
export function u6MissileRangeRuntime(dx: number, dy: number): number {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  return ax <= 7 && ay <= 7 ? RANGE[ax][ay] : Infinity;
}

/** D_2A5C: a flight's angle, 0x80 to a turn, counterclockwise from east; dx and dy run from -7 to 8. */
export function u6MissileAngleRuntime(dx: number, dy: number): number {
  return ANGLES[dy + 7]?.[dx + 7] ?? 0;
}

/** A missile's type: its index in D_2B5C, 0 for a tile not there. */
function missileType(tile: number): number {
  const at = MISSILE_TILES.indexOf((Number(tile) | 0) as typeof MISSILE_TILES[number]);
  return at > 0 ? at : 0;
}

export type MissileSpriteRuntime = {
  dst: number;
  /** Absolute screen pixels: a tile's 16 pixels times its coordinate, plus the pixel within. */
  px: number;
  py: number;
  /** The sprite's turn, 0x80 to a whole turn, counterclockwise. */
  rot: number;
};

export type MissileRedrawRuntime = {
  /** The pixel step, Missiles' i. */
  step: number;
  /** The sprites drawn at this redraw (with a trail, those drawn before stay). */
  sprites: MissileSpriteRuntime[];
  /** MUS_0065's sound and its index, played before this redraw; null when none plays. */
  sound: { id: 5 | 16; index: number } | null;
};

export type MissileFlightRuntime = {
  redraws: MissileRedrawRuntime[];
  /** Each missile's tile_x and tile_y at the end: the last tile it entered, or the one it was refused within range. */
  ends: { x: number; y: number }[];
  /** Each missile's last tile entered (for the first missile, D_EBFE): the source when it entered none. */
  entered: { x: number; y: number }[];
  /** Missiles' return: every missile reached its target. */
  reached: boolean;
  /** The sprite's pivot, in 256ths of the tile. */
  pivot: { x: number; y: number };
  /** Sprites stay drawn until the flight ends. */
  trail: boolean;
  /** Sprites are drawn unrotated. */
  unrotated: boolean;
};

export type MissileFlightInputRuntime = {
  from: { x: number; y: number };
  to: readonly { x: number; y: number }[];
  maxRange: number;
  tile: number;
  attr: number;
  /**
   * Whether a missile may enter the tile (tx, ty): its map tile lets missiles
   * pass (or is a window and `adjacent` to the source), and no object at the
   * cell stops it. The range check is made before it is asked.
   */
  enters: (tx: number, ty: number, adjacent: boolean, dst: number) => boolean;
  /** Whether a sprite at these screen pixels is drawn (inside the view). Defaults to always. */
  visible?: (px: number, py: number) => boolean;
};

/** C_2FC1_042D's flight, without the drawing. */
export function u6MissileFlightRuntime(input: MissileFlightInputRuntime): MissileFlightRuntime {
  const attr = Number(input.attr) | 0;
  const tile = Number(input.tile) | 0;
  const type = missileType(tile);
  const refreshRate = attr & U6_MISSILE_ATTR.TRAIL ? 6 : REFRESH_RATE[type];
  const trail = (attr & U6_MISSILE_ATTR.TRAIL) !== 0;
  const unrotated = (attr & U6_MISSILE_ATTR.NO_ROTATION) !== 0;
  const visible = input.visible ?? (() => true);
  const targets = input.to.map((t) => ({ x: t.x | 0, y: t.y | 0 }));
  let src = { x: input.from.x | 0, y: input.from.y | 0 };
  if (attr & U6_MISSILE_ATTR.REVERSE && targets.length) {
    const swap = src;
    src = targets[0];
    targets[0] = swap;
  }
  // The range is measured from the source given, before the reverse swap.
  const rangeFrom = { x: input.from.x | 0, y: input.from.y | 0 };

  const missiles = targets.map((target, dst) => {
    let major = Math.abs((target.x - src.x) * 16);
    let minor = Math.abs((target.y - src.y) * 16);
    const sx = target.x < src.x ? -1 : 1;
    const sy = target.y < src.y ? -1 : 1;
    // Step 0 moves along the major axis only, step 1 diagonally.
    let steps: [[number, number], [number, number]] = [[sx, 0], [sx, sy]];
    if (major < minor) {
      [major, minor] = [minor, major];
      steps = [[0, sy], [sx, sy]];
    }
    return {
      px: src.x * 16 + 8, py: src.y * 16 + 8,
      tx: src.x, ty: src.y,
      // D_EBFE starts at the source given, before the reverse swap.
      entered: dst === 0 ? { ...rangeFrom } : { x: src.x, y: src.y },
      length: major,
      error: minor * 2 - major,
      errorStep: [minor * 2, (minor - major) * 2] as const,
      steps,
      rot: u6MissileAngleRuntime(target.x - src.x, target.y - src.y) - ANGLE_PHASE[type]
    };
  });
  const longest = missiles.reduce((n, m) => Math.max(n, m.length), 0);

  const redraws: MissileRedrawRuntime[] = [];
  for (let i = 0; i < longest; i++) {
    let redraw: MissileRedrawRuntime | null = null;
    for (let dst = 0; dst < missiles.length; dst++) {
      const m = missiles[dst];
      if (m.length <= i) continue;
      const dir = m.error >= 0 ? 1 : 0;
      m.error += m.errorStep[dir];
      m.px += m.steps[dir][0];
      m.py += m.steps[dir][1];

      if (tile && refreshRate && i % refreshRate === 0) {
        if (visible(m.px, m.py)) {
          if (!redraw) {
            redraw = { step: i, sprites: [], sound: null };
            if (dst === 0) {
              redraw.sound = attr & U6_MISSILE_ATTR.EXPLOSION_SOUND
                ? { id: 16, index: i }
                : { id: 5, index: attr & U6_MISSILE_ATTR.REVERSE ? longest - i : i };
            }
          }
          redraw.sprites.push({ dst, px: m.px, py: m.py, rot: m.rot });
        }
        // A trail keeps the sprite as first defined; otherwise it is defined again, turned.
        if (SPIN[type]) {
          m.rot += SPIN[type];
          if (!trail && !unrotated && redraw?.sprites.at(-1)?.dst === dst) redraw.sprites.at(-1)!.rot = m.rot;
        }
      }

      if (m.px >> 4 === m.tx && m.py >> 4 === m.ty) continue;
      const dx = Math.abs((m.px >> 4) - rangeFrom.x);
      const dy = Math.abs((m.py >> 4) - rangeFrom.y);
      if (u6MissileRangeRuntime(dx, dy) <= input.maxRange) {
        m.tx = m.px >> 4;
        m.ty = m.py >> 4;
        if (input.enters(m.tx, m.ty, dx <= 1 && dy <= 1, dst)) {
          m.entered = { x: m.tx, y: m.ty };
          continue;
        }
      }
      // The missile stops here, and the missiles after it lose this step.
      m.length = i;
      break;
    }
    if (redraw) {
      // Without a trail only the missiles still flying are drawn.
      if (!trail) redraw.sprites = redraw.sprites.filter((sprite) => missiles[sprite.dst].length > i);
      redraws.push(redraw);
    }
  }

  let reached = true;
  const ends = missiles.map((m, dst) => {
    const target = targets[dst];
    if (!(m.tx === target.x && (m.ty === target.y || attr & U6_MISSILE_ATTR.REVERSE))) reached = false;
    return { x: m.tx, y: m.ty };
  });
  return {
    redraws,
    ends,
    entered: missiles.map((m) => m.entered),
    reached,
    pivot: { x: PIVOT_X[type], y: PIVOT_Y[type] },
    trail,
    unrotated
  };
}
