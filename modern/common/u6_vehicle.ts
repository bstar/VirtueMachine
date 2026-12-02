/**
 * Skiffs and rafts (C_27A1_5289, Board, Unboard, and their parts of
 * C_1E0F_000F and C_1E0F_1B0E). Boarding turns the party into the vehicle:
 * the vehicle object leaves the map, and the party moves as it by water.
 * Leaving it next to land sets it down where it floats, with its hit points
 * as its amount and no quality, so no deed is asked for it again.
 *
 * Multiplayer: each character boards on its own, and the vehicle it rides is
 * kept in its progress. The balloon (C_27A1_49C3 inflates it) flies, and
 * only with the wind. The ship is not ported yet.
 */

export const U6_OBJ_DEED = 0x095;
export const U6_OBJ_SHIP = 0x19c;
export const U6_OBJ_SKIFF = 0x19e;
export const U6_OBJ_RAFT = 0x19f;
export const U6_OBJ_BALLOON = 0x1a7;
/** OBJ_1A4: the balloon folded up, as it is carried and as Unboard leaves it. */
export const U6_OBJ_DEFLATED_BALLOON = 0x1a4;
/** The frame the balloon is inflated to (C_27A1_49C3). */
export const U6_BALLOON_INFLATED_FRAME = 3;

/** The status Unboard gives the vehicle it sets down (AddMapObj(..., 1, ...)): OK to get. */
export const U6_UNBOARD_STATUS = 0x01;

/** The key a client names its own vehicle by, as the original's Use selects Party[Active]. */
export const U6_ABOARD_TARGET_KEY = "aboard";

export const U6_NOT_ABOARD_SHIP = "Not while aboard ship!";
export const U6_NO_WIND = "Thou canst not move without wind!";

/** What a character rides: Party[Active] while IN_VEHICLE. */
export type U6VehicleRuntime = {
  type: number;
  frame: number;
  /** HitPoints, from the vehicle object's GetQuan. */
  hp: number;
};

/** DirIncrX and DirIncrY: 0 north, round clockwise to 7 north-west. */
export const U6_DIR_INCR_X = [0, 1, 1, 1, 0, -1, -1, -1] as const;
export const U6_DIR_INCR_Y = [-1, -1, 0, 1, 1, 1, 0, -1] as const;

/** D_181A: a raft's way, by the water's flow (row) and the way the wind blows (column). */
const RAFT_DRIFT = [
  [0, 0, 1, 1, 0, 7, 7, 0],
  [1, 1, 1, 2, 2, 1, 0, 0],
  [1, 2, 2, 2, 3, 3, 2, 1],
  [2, 2, 3, 3, 3, 4, 4, 3],
  [4, 3, 3, 4, 4, 4, 5, 5],
  [6, 5, 4, 4, 5, 5, 5, 6],
  [7, 7, 6, 5, 5, 6, 6, 6],
  [7, 0, 0, 7, 6, 6, 7, 7]
] as const;

/** The flowing water tiles, TIL_008 to TIL_00F, each flowing its own way. */
const FLOW_TILE_FIRST = 0x008;
const FLOW_TILE_END = 0x010;

/** Whether the type is one this port boards. */
export function u6IsBoardableBoatRuntime(type: unknown): boolean {
  const t = Number(type) & 0x3ff;
  return t === U6_OBJ_SKIFF || t === U6_OBJ_RAFT || t === U6_OBJ_BALLOON;
}

/** Who steps, for C_1E0F_000F: a walker, a skiff or raft (they swim), or the balloon (class 0x3d flies). */
export type U6MoverRuntime = "walker" | "boat" | "balloon";

export function u6MoverRuntime(vehicle: U6VehicleRuntime | null): U6MoverRuntime {
  if (!vehicle) return "walker";
  return (vehicle.type & 0x3ff) === U6_OBJ_BALLOON ? "balloon" : "boat";
}

/** Whether Pass moves the vehicle with the wind (the game loop's Pass, aboard a raft or balloon, calls C_1E0F_1B0E). */
export function u6DriftsOnPassRuntime(vehicle: U6VehicleRuntime | null, wind: number): boolean {
  if (!vehicle || wind < 0) return false;
  const t = vehicle.type & 0x3ff;
  return t === U6_OBJ_RAFT || t === U6_OBJ_BALLOON;
}

/** The direction of a step of one, or -1. */
export function u6DirOfStepRuntime(dx: number, dy: number): number {
  for (let dir = 0; dir < 8; dir += 1) {
    if (U6_DIR_INCR_X[dir] === Math.sign(dx) && U6_DIR_INCR_Y[dir] === Math.sign(dy)) return dir;
  }
  return -1;
}

/**
 * C_1E0F_1B0E's choice of way for a raft: the wind blows it (WindDir ^ 4,
 * the wind being where it comes from), and flowing water turns that by
 * D_181A; with no wind it goes the water's way, or where it is steered on
 * still water. Any other vehicle goes where it is steered. Null is no wind
 * for a vehicle that needs one (the balloon).
 */
export function u6VehicleStepDirRuntime(args: { type: number; dir: number; wind: number; groundTile: number }): number | null {
  const type = args.type & 0x3ff;
  if (type !== U6_OBJ_RAFT && type !== U6_OBJ_BALLOON) return args.dir;
  let flow = args.dir;
  const blown = args.wind < 0 ? -1 : (args.wind ^ 4);
  if (type === U6_OBJ_RAFT) {
    const tile = args.groundTile & 0x7ff;
    if (tile >= FLOW_TILE_FIRST && tile < FLOW_TILE_END) flow = tile - FLOW_TILE_FIRST;
    return blown < 0 ? flow : RAFT_DRIFT[flow][blown];
  }
  return blown < 0 ? null : blown;
}

/** MACRO_A: the facing (0 to 3, north round to west) after a step in `dir`; a diagonal turns only when it must. */
export function u6TurnFacingRuntime(dir: number, facing: number): number {
  if (!(dir & 1)) return dir >> 1;
  if ((((dir >> 1) - facing + 1) & 3) > 1) return (facing + 2) & 3;
  return facing;
}

/** A vehicle's frame after it steps (C_1E0F_0664): a skiff faces its way; a raft has one frame. */
export function u6VehicleFrameAfterStepRuntime(type: number, frame: number, dir: number): number {
  return (type & 0x3ff) === U6_OBJ_SKIFF ? u6TurnFacingRuntime(dir, frame & 3) : frame;
}

/**
 * C_1E0F_000F for a skiff or raft: it floats on ground with TERRAIN_FLAG_01,
 * and over objects whose tiles have it too or are IsTileIg; anything else
 * stops it.
 */
export function u6BoatFloatsRuntime(groundTerrain: number, coveringTiles: ReadonlyArray<{ terrain: number; ignored: boolean }>): boolean {
  if ((groundTerrain & 0x01) === 0) return false;
  return coveringTiles.every((tile) => (tile.terrain & 0x01) !== 0 || tile.ignored);
}

/**
 * D_1D59: what Use refuses while aboard (C_27A1_60F5), the vehicles and
 * mounts among them, except the one ridden; a skiff may still board a ship.
 */
const REFUSED_ABOARD_TYPES: ReadonlySet<number> = new Set([
  U6_OBJ_BALLOON, 0x10e, 0x0dd, 0x1a4, 0x1ae, 0x131, U6_OBJ_RAFT, U6_OBJ_SHIP, U6_OBJ_SKIFF, 0x04e
]);

/** C_27A1_60F5: whether Use of an object of this type is refused to one aboard `vehicle`. */
export function u6UseRefusedAboardRuntime(type: number, vehicle: U6VehicleRuntime | null, own: boolean): boolean {
  const t = type & 0x3ff;
  if (!vehicle || own || !REFUSED_ABOARD_TYPES.has(t)) return false;
  return !(vehicle.type === U6_OBJ_SKIFF && t === U6_OBJ_SHIP);
}

/** The commands the game loop refuses aboard, printing the verb and NotOnShipMsg; Attack too, save from a ship. */
export function u6VerbRefusedAboardRuntime(verb: string, vehicle: U6VehicleRuntime | null): boolean {
  if (!vehicle) return false;
  if (verb === "attack") return vehicle.type !== U6_OBJ_SHIP;
  return verb === "cast" || verb === "get" || verb === "drop" || verb === "move";
}

export type U6VehicleUseRuntime =
  | { kind: "refuse"; line: string }
  | { kind: "board" }
  | { kind: "unboard" };

/**
 * C_27A1_5289, the Use of a vehicle. `own` is whether it is the one the
 * character rides; `nextToLand` whether a walker could step beside it
 * (C_27A1_51C4). A skiff or ship with a quality wants a deed of that quality.
 */
export function u6VehicleUseRuntime(args: {
  type: number; quality: number; onMap: boolean; own: boolean; inReach: boolean;
  hasDeed: (quality: number) => boolean; nextToLand: boolean;
}): U6VehicleUseRuntime {
  const type = args.type & 0x3ff;
  if (args.own) return args.nextToLand ? { kind: "unboard" } : { kind: "refuse", line: "Only next to land." };
  if (!args.onMap) return { kind: "refuse", line: "Not usable" };
  if ((type === U6_OBJ_SHIP || type === U6_OBJ_SKIFF) && args.quality !== 0 && !args.hasDeed(args.quality)) {
    return { kind: "refuse", line: "A deed is required." };
  }
  if (!args.inReach) return { kind: "refuse", line: "Out of range!" };
  return { kind: "board" };
}

/**
 * The vehicle a character becomes on boarding the object (Board). Only a
 * skiff may board another vehicle (a ship), so that waits on the ship.
 */
export function u6BoardRuntime(obj: { type: number; frame: number; amount: number }): U6VehicleRuntime {
  return { type: obj.type & 0x3ff, frame: obj.frame & 0x3f, hp: obj.amount & 0xff };
}

/**
 * The object Unboard sets down: the vehicle's type and frame, its hit points
 * as amount; the balloon is left folded up, as OBJ_1A4 frame 0.
 */
export function u6UnboardObjectRuntime(vehicle: U6VehicleRuntime): { type: number; frame: number; amount: number } {
  if ((vehicle.type & 0x3ff) === U6_OBJ_BALLOON) return { type: U6_OBJ_DEFLATED_BALLOON, frame: 0, amount: vehicle.hp & 0xff };
  return { type: vehicle.type & 0x3ff, frame: vehicle.frame & 0x3f, amount: vehicle.hp & 0xff };
}

/**
 * C_27A1_49C3's search for room for the inflated balloon, in its loop order
 * (x outer, y inner). The loop skips its first cell, north-west of the
 * party, not the party's own; that one is still always refused, since the
 * party leader stands on it. The first cell the balloon's walker rule allows
 * is where it goes; with none, "No room!" and the balloon stays on the party.
 */
export const U6_BALLOON_ROOM_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]
];

/** A stored vehicle, or null when it is not one. */
export function normalizeU6VehicleRuntime(value: unknown): U6VehicleRuntime | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!Number.isInteger(v.type) || !Number.isInteger(v.frame) || !Number.isInteger(v.hp)) return null;
  return { type: Number(v.type) & 0x3ff, frame: Number(v.frame) & 0x3f, hp: Number(v.hp) & 0xff };
}
