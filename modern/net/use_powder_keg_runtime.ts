/**
 * The powder keg (OBJ_0DF): Use lights it (C_27A1_3B59), the fuse burns down
 * one count a game minute (C_0A33_1355), and the keg goes off (Detonate,
 * C_27A1_3D2B): an explosion, then AfterExplosion (C_27A1_3BE1) sets off the
 * kegs and blows the doors around it.
 */

export const U6_OBJ_POWDER_KEG = 0x0df;

/** D_2CA4 = 3 when a keg is lit. */
export const U6_POWDER_FUSE_MINUTES = 3;

/** D_2CA4 and D_2CA6: one fuse burns at a time, in the whole world. */
export type U6PowderFuseRuntime = { minutes: number; object_key: string };

export type PowderKegUsePlanRuntime = {
  /** The line after "Use-<name>" and its blank line. */
  text: string;
  /** SetFrame(keg, 1) and the fuse starts. */
  light: boolean;
};

/**
 * C_27A1_3B59. A keg at frame 0 lights unless a fuse already burns ("Not now",
 * without the "!" of the Use verb's own refusal); a lit keg is "No effect"
 * (D_0DDC[2]).
 */
export function u6PowderKegUseRuntime(frame: number, fuseBurning: boolean): PowderKegUsePlanRuntime {
  if ((Number(frame) | 0) !== 0) return { text: "No effect", light: false };
  if (fuseBurning) return { text: "Not now", light: false };
  return { text: "Powder lit!", light: true };
}

/**
 * C_0A33_1355's powder keg step: the fuse loses the minutes passed, and when
 * no more are left the keg it names detonates.
 */
export function u6PowderFuseStepRuntime(fuse: U6PowderFuseRuntime | null, minutes: number): { fuse: U6PowderFuseRuntime | null; detonate: string | null } {
  if (!fuse || fuse.minutes <= 0) return { fuse: null, detonate: null };
  if (fuse.minutes > minutes) return { fuse: { ...fuse, minutes: fuse.minutes - minutes }, detonate: null };
  return { fuse: null, detonate: fuse.object_key };
}

export function normalizeU6PowderFuseRuntime(raw: unknown): U6PowderFuseRuntime | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as { minutes?: unknown; object_key?: unknown };
  const minutes = Number(row.minutes) | 0;
  const key = String(row.object_key || "");
  return minutes > 0 && key ? { minutes, object_key: key } : null;
}

/**
 * The cells AfterExplosion visits around (x, y), in its order: x - 2 to x + 2,
 * and for each, y - 2 to y + 1 (its `j < y + 2` leaves out the bottom row).
 */
export function u6AfterExplosionCellsRuntime(x: number, y: number): Array<{ x: number; y: number }> {
  const cells: Array<{ x: number; y: number }> = [];
  for (let i = x - 2; i <= x + 2; i++) {
    for (let j = y - 2; j < y + 2; j++) cells.push({ x: i, y: j });
  }
  return cells;
}

/** AfterExplosion asks for these door types in turn. */
const BLOWN_DOOR_TYPES = [0x12c, 0x129, 0x12a, 0x12b] as const;

/**
 * The door AfterExplosion blows up at a cell: the first of its door types
 * found there (`findType`, __SearchTypeAt) whose frame is not 12 to 15 (a
 * magically locked door stands).
 */
export function u6BlownDoorRuntime<O extends { frame?: unknown }>(findType: (type: number) => O | null): O | null {
  for (const type of BLOWN_DOOR_TYPES) {
    const door = findType(type);
    if (door && ((Number(door.frame) | 0) & 0xc) !== 0xc) return door;
  }
  return null;
}

/** Detonate's damage to each actor the explosion reaches: OSI_rand(1, 60). */
export const U6_POWDER_KEG_DAMAGE = { min: 1, max: 60 } as const;
