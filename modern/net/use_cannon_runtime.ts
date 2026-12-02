/**
 * The cannon (OBJ_0DD, C_27A1_3A35): "Fire!", then a cannonball flies up to
 * five tiles the way the cannon faces (COMBAT_Missile, Missiles C_2FC1_042D).
 * Where it stops short of its mark it explodes; whatever is on top at D_EBFE
 * then takes OSI_rand(1, 60) hit points (LooseHP).
 */

import {
  U6_EXPLOSION_OFFSETS,
  U6_EXPLOSION_RANGE,
  U6_MISSILE_ATTR,
  U6_TILE_CANNONBALL,
  U6_TILE_EXPLOSION,
  u6MissileFlightRuntime
} from "../common/u6_missiles.ts";

export const U6_OBJ_CANNON = 0x0dd;

/** "\nFire!\n" */
export const U6_CANNON_FIRE_TEXT = "Fire!";

/** COMBAT_Missile's range for the cannon. */
export const U6_CANNON_RANGE = 5;

/** D_1D02 and D_1D06: the cannon's frame faces north, east, south or west. */
const CANNON_DX = [0, 1, 0, -1] as const;
const CANNON_DY = [-1, 0, 1, 0] as const;

/** LooseHP's damage: OSI_rand(1, 60). */
export const U6_CANNON_DAMAGE = { min: 1, max: 60 } as const;

export type CannonWorldRuntime = {
  /** FindLoc's first object at the cell is an actor (object number below 0x100). */
  actorOnTop: (x: number, y: number) => boolean;
  /**
   * A missile may enter the cell: its map tile lets missiles pass (or is a
   * window `adjacent` to where the missile left), and no object there stops it.
   */
  enters: (x: number, y: number, adjacent: boolean) => boolean;
};

export type CannonShotRuntime = {
  /** The cell the cannonball aimed for: the first actor within five tiles, else the sixth tile. */
  aim: { x: number; y: number };
  /** Where the ball came down: its aim, or where it exploded. */
  to: { x: number; y: number };
  /** The ball stopped short (Missiles returned 0): Explosion at `to`. */
  exploded: boolean;
  /** D_EBFE after the shot: where LooseHP strikes the top object. */
  hit: { x: number; y: number };
};

/**
 * C_27A1_3A35's shot. The ball flies at its aim; D_EBFE follows the tiles it
 * enters. When it stops before its aim, D_EBFE moves one more tile along and
 * explodes there. Explosion's own Missiles call starts D_EBFE again at its
 * centre and follows its first missile, the one to (+2, -1), so the blow
 * lands at the last tile that missile entered.
 */
export function u6CannonShotRuntime(frame: number, x: number, y: number, world: CannonWorldRuntime): CannonShotRuntime {
  const facing = (Number(frame) | 0) & 3;
  const dx = CANNON_DX[facing];
  const dy = CANNON_DY[facing];
  let distance = 1;
  for (; distance < U6_CANNON_RANGE + 1; distance++) {
    if (world.actorOnTop(x + dx * distance, y + dy * distance)) break;
  }
  const aim = { x: x + dx * distance, y: y + dy * distance };
  const ball = u6MissileFlightRuntime({
    from: { x, y }, to: [aim], maxRange: U6_CANNON_RANGE, tile: U6_TILE_CANNONBALL, attr: 0,
    enters: (tx, ty, adjacent) => world.enters(tx, ty, adjacent)
  });
  if (ball.reached) return { aim, to: aim, exploded: false, hit: ball.entered[0] };
  const centre = { x: ball.entered[0].x + dx, y: ball.entered[0].y + dy };
  const blast = u6MissileFlightRuntime({
    from: centre,
    to: U6_EXPLOSION_OFFSETS.map((o) => ({ x: centre.x + o.dx, y: centre.y + o.dy })),
    maxRange: U6_EXPLOSION_RANGE, tile: U6_TILE_EXPLOSION,
    attr: U6_MISSILE_ATTR.TRAIL | U6_MISSILE_ATTR.EXPLOSION_SOUND,
    enters: (tx, ty, adjacent) => world.enters(tx, ty, adjacent)
  });
  return { aim, to: centre, exploded: true, hit: blast.entered[0] };
}

/** What breaking a mirror costs (C_2337_12F5: SubKarma(10)). */
export const U6_MIRROR_BREAK_KARMA = 10;

/**
 * LooseHP (C_2337_12F5) on an object that is not an actor: one whose quantity
 * byte is its hit points (QuanType 0, quantity not 0) loses them, unless it is
 * a magically locked door (frames 12 and up) or a chest at frame 3. At no more
 * than the damage it breaks ("`%s broken!"): a mirror (OBJ_07B) turns to its
 * broken frame 2, with the sound of glass (MUS_0065(15)) and SubKarma(10);
 * anything else is deleted.
 */
export function u6LooseObjectHpRuntime(input: { type: number; frame: number; amount: number; quanType: number; damage: number }):
  { kind: "none" } | { kind: "damaged"; amount: number } | { kind: "broken"; frame: number | null; karma: number } {
  const type = Number(input.type) & 0x3ff;
  const frame = Number(input.frame) | 0;
  const quantity = Number(input.amount) & 0xff;
  if (input.quanType !== 0 || quantity === 0 || input.damage < 0) return { kind: "none" };
  if ((type >= 0x129 && type <= 0x12c && frame >= 12) || (type === 0x062 && frame === 3)) return { kind: "none" };
  if (quantity > input.damage) return { kind: "damaged", amount: (Number(input.amount) & 0xff00) | (quantity - input.damage) };
  return type === 0x07b ? { kind: "broken", frame: 2, karma: U6_MIRROR_BREAK_KARMA } : { kind: "broken", frame: null, karma: 0 };
}
