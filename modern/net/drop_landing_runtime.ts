/**
 * Where a dropped object lands (C_27A1_14DA, "drop"): thrown more than a step
 * away, a breakable object breaks ("It broke!"); dropped on an open container
 * that is not standing on a surface, it goes inside; otherwise it lands on the
 * cell. Pure: the caller says what is on the landing cell.
 *
 * Left out: the missile flight (COMBAT_Missile), which can stop a throw short
 * of the cell; the port keeps its own range and blocking check.
 */

/** D_1C00: the containers a drop can fall into (C_27A1_0082). */
export const U6_DROP_CONTAINER_TYPES: readonly number[] = [0x062, 0x063, 0x039, 0x0ba, 0x0bc, 0x0bf, 0x0c0, 0x153, 0x03e];
/** D_1C12: what breaks when thrown (C_27A1_012C). */
export const U6_BREAKABLE_TYPES: readonly number[] = [
  0x053, 0x05c, 0x09b, 0x07b, 0x073, 0x074, 0x075, 0x076, 0x077, 0x078, 0x0b7, 0x0b8, 0x113, 0x0a1, 0x1a1
];
/** The containers that take a drop only in frame 0 and are never dropped into another. */
const FRAMED_CONTAINERS: readonly number[] = [0x062, 0x0ba, 0x0c0];
/** OBJ_1A1 and OBJ_07B stay where they land, in their broken frame. */
const BROKEN_FRAMES: ReadonlyMap<number, number> = new Map([[0x1a1, 1], [0x07b, 2]]);

export const U6_IT_BROKE_LINES: readonly string[] = ["", "It broke!"];

const typeOf = (type: unknown) => Number(type) & 0x3ff;

export function isU6BreakableTypeRuntime(type: unknown): boolean {
  return U6_BREAKABLE_TYPES.includes(typeOf(type));
}

/** C_27A1_00A9: `container`, the top object of the cell, takes an object of `droppedType`. */
export function u6DropsIntoContainerRuntime(container: { type?: unknown; frame?: unknown } | null, droppedType: unknown): boolean {
  if (!container) return false;
  const type = typeOf(container.type);
  if (!U6_DROP_CONTAINER_TYPES.includes(type) || type === 0x039 || type === 0x153) return false;
  if (FRAMED_CONTAINERS.includes(type) && (Number(container.frame) & 0xff) !== 0) return false;
  return !FRAMED_CONTAINERS.includes(typeOf(droppedType));
}

/**
 * C_27A1_1330: going down the cell's objects from the top, a surface (a table,
 * IsTileSu) comes before anything impassable.
 */
export function u6CellHasSurfaceRuntime(cellTopFirst: ReadonlyArray<{ surface: boolean; impassable: boolean }>): boolean {
  for (const obj of cellTopFirst) {
    if (obj.surface) return true;
    if (obj.impassable) return false;
  }
  return false;
}

export type U6DropLandingRuntime =
  /** It broke. `remove`: a counted object, the count dropped is gone; `delete`: the object is; `frame`: it lands broken. */
  | { kind: "broke"; action: "remove" | "delete" | "frame"; frame?: number; lines: readonly string[] }
  | { kind: "container" }
  | { kind: "ground" };

export function u6DropLandingRuntime(input: {
  type: unknown;
  /** QuanType of the dropped object is not 0 (a counted stack). */
  counted: boolean;
  actor: { x: number; y: number };
  drop: { x: number; y: number };
  /** FindLoc's first object on the landing cell. */
  top: { type?: unknown; frame?: unknown } | null;
  /** C_27A1_1330 for the landing cell. */
  surface: boolean;
}): U6DropLandingRuntime {
  const thrown = Math.abs(input.drop.x - input.actor.x) > 1 || Math.abs(input.drop.y - input.actor.y) > 1;
  if (thrown && isU6BreakableTypeRuntime(input.type)) {
    if (input.counted) return { kind: "broke", action: "remove", lines: U6_IT_BROKE_LINES };
    const frame = BROKEN_FRAMES.get(typeOf(input.type));
    return frame === undefined
      ? { kind: "broke", action: "delete", lines: U6_IT_BROKE_LINES }
      : { kind: "broke", action: "frame", frame, lines: U6_IT_BROKE_LINES };
  }
  if (u6DropsIntoContainerRuntime(input.top, input.type) && !input.surface) return { kind: "container" };
  return { kind: "ground" };
}
