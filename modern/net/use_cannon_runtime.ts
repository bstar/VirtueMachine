/**
 * The cannon (OBJ_0DD, C_27A1_3A35): "Fire!", then a cannonball flies up to
 * five tiles the way the cannon faces (COMBAT_Missile, Missiles C_2FC1_042D).
 * Where it stops short of its mark it explodes; whatever is on top at its last
 * cell takes OSI_rand(1, 60) hit points (LooseHP).
 */

export const U6_OBJ_CANNON = 0x0dd;

/** "\nFire!\n" */
export const U6_CANNON_FIRE_TEXT = "Fire!";

/** COMBAT_Missile's range for the cannon. */
const CANNON_RANGE = 5;

/** D_1D02 and D_1D06: the cannon's frame faces north, east, south or west. */
const CANNON_DX = [0, 1, 0, -1] as const;
const CANNON_DY = [-1, 0, 1, 0] as const;

/** LooseHP's damage: OSI_rand(1, 60). */
export const U6_CANNON_DAMAGE = { min: 1, max: 60 } as const;

export type CannonWorldRuntime = {
  /** FindLoc's first object at the cell is an actor (object number below 0x100). */
  actorOnTop: (x: number, y: number) => boolean;
  /** The map tile blocks missiles (IsTileNos). */
  tileNos: (x: number, y: number) => boolean;
  /** The map tile is a window (IsTileWin), which a missile next to its start passes. */
  tileWin: (x: number, y: number) => boolean;
  /** An object at the cell has a tile that blocks missiles. */
  objectNos: (x: number, y: number) => boolean;
};

export type CannonShotRuntime = {
  /** The cell the cannonball aimed for: the first actor within five tiles, else the sixth tile. */
  aim: { x: number; y: number };
  /** D_EBFE after the shot: where LooseHP strikes the top object. */
  hit: { x: number; y: number };
  /** The ball stopped short (Missiles returned 0): Explosion at `hit`. */
  exploded: boolean;
};

/**
 * C_27A1_3A35's flight. The ball moves one tile at a time along the facing
 * (Missiles in 16ths of a tile along a straight line visits each tile in
 * turn). A tile is entered when it lies within range and its map tile lets
 * missiles pass (or is a window next to the cannon) and no object on it
 * blocks; D_EBFE follows the entered tiles. When the ball stops before its
 * aim, D_EBFE moves one more tile along, and the explosion is there.
 */
export function u6CannonShotRuntime(frame: number, x: number, y: number, world: CannonWorldRuntime): CannonShotRuntime {
  const facing = (Number(frame) | 0) & 3;
  const dx = CANNON_DX[facing];
  const dy = CANNON_DY[facing];
  let distance = 1;
  for (; distance < CANNON_RANGE + 1; distance++) {
    if (world.actorOnTop(x + dx * distance, y + dy * distance)) break;
  }
  const aim = { x: x + dx * distance, y: y + dy * distance };
  let last = { x, y };
  let reached = true;
  for (let step = 1; step <= distance; step++) {
    const cx = x + dx * step;
    const cy = y + dy * step;
    // D_196C along a straight line is the distance itself.
    const passes = step <= CANNON_RANGE
      && ((step <= 1 && world.tileWin(cx, cy)) || !world.tileNos(cx, cy))
      && !world.objectNos(cx, cy);
    if (!passes) {
      reached = false;
      break;
    }
    last = { x: cx, y: cy };
  }
  if (reached) return { aim, hit: last, exploded: false };
  return { aim, hit: { x: last.x + dx, y: last.y + dy }, exploded: true };
}

/**
 * LooseHP (C_2337_12F5) on an object that is not an actor: one whose quantity
 * byte is its hit points (QuanType 0, quantity not 0) loses them, unless it is
 * a magically locked door (frames 12 and up) or a chest at frame 3. At no more
 * than the damage it breaks ("`%s broken!"): a mirror (OBJ_07B) turns to its
 * broken frame 2; anything else is deleted.
 */
export function u6LooseObjectHpRuntime(input: { type: number; frame: number; amount: number; quanType: number; damage: number }):
  { kind: "none" } | { kind: "damaged"; amount: number } | { kind: "broken"; frame: number | null } {
  const type = Number(input.type) & 0x3ff;
  const frame = Number(input.frame) | 0;
  const quantity = Number(input.amount) & 0xff;
  if (input.quanType !== 0 || quantity === 0 || input.damage < 0) return { kind: "none" };
  if ((type >= 0x129 && type <= 0x12c && frame >= 12) || (type === 0x062 && frame === 3)) return { kind: "none" };
  if (quantity > input.damage) return { kind: "damaged", amount: (Number(input.amount) & 0xff00) | (quantity - input.damage) };
  return { kind: "broken", frame: type === 0x07b ? 2 : null };
}
