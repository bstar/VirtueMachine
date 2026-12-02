/**
 * Use handlers from seg_27a1 that move or change map mechanisms, run by the
 * server. Each returns the console text and the change to make; the caller
 * owns objects and persistence.
 */

export const U6_OBJ_PASSTHROUGH_V = 0x116;
export const U6_OBJ_PASSTHROUGH_H = 0x118;
export const U6_OBJ_LEVER = 0x10c;
export const U6_OBJ_SWITCH = 0x0ae;
/** OBJ_12D with a quality: where a lever or switch puts its portcullis or force field. */
export const U6_OBJ_MECHANISM_MARKER = 0x12d;
export const U6_OBJ_PORTCULLIS = 0x136;
export const U6_OBJ_FORCE_FIELD = 0x0af;
export const U6_OBJ_CRANK = 0x120;
/** OBJ_10D: every tile of a drawbridge, raised (frames 6-8) or lowered (frames 0-5). */
export const U6_OBJ_DRAWBRIDGE = 0x10d;

export function isU6MechanismUseTypeRuntime(type: unknown): boolean {
  const t = Number(type) & 0x3ff;
  return t === U6_OBJ_PASSTHROUGH_V || t === U6_OBJ_PASSTHROUGH_H || t === U6_OBJ_LEVER || t === U6_OBJ_SWITCH || t === U6_OBJ_CRANK;
}

export function isU6PassthroughTypeRuntime(type: unknown): boolean {
  const t = Number(type) & 0x3ff;
  return t === U6_OBJ_PASSTHROUGH_V || t === U6_OBJ_PASSTHROUGH_H;
}

export type MechanismUsePlanRuntime = {
  /** The line after "Use-<name>" and its blank line. */
  text: string;
  /** MoveObj and SetFrame, or null when nothing changes. */
  change: { x: number; y: number; frame: number } | null;
};

export type PassthroughUseInputRuntime = {
  type: number;
  frame: number;
  x: number;
  y: number;
  /** FindLoc(x, y, MapZ) is an actor (object number below 0x100). */
  actorAt: (x: number, y: number) => boolean;
};

/**
 * C_27A1_5DF2. Frame 0 slides the passthrough up (0x116) or left (0x118) and
 * sets frame bit 1; any other frame slides it back, unless an actor stands
 * there, and keeps only frame bit 0.
 */
export function u6PassthroughUseRuntime(input: PassthroughUseInputRuntime): MechanismUsePlanRuntime {
  const vertical = (Number(input.type) & 0x3ff) === U6_OBJ_PASSTHROUGH_V;
  const frame = Number(input.frame) | 0;
  if (frame === 0) {
    return {
      text: "Open the passthrough.",
      change: vertical ? { x: input.x, y: input.y - 1, frame: frame | 2 } : { x: input.x - 1, y: input.y, frame: frame | 2 }
    };
  }
  const to = vertical ? { x: input.x, y: input.y + 1 } : { x: input.x + 1, y: input.y };
  if (input.actorAt(to.x, to.y)) return { text: "Not now!", change: null };
  return { text: "Close the passthrough.", change: { ...to, frame: frame & 1 } };
}

export type LeverUseInputRuntime<O> = {
  /** U6_OBJ_LEVER (C_27A1_4479) or U6_OBJ_SWITCH (C_27A1_4672). */
  type: number;
  /** GetQual of the lever or switch. */
  quality: number;
  /** The OBJ_12D markers with that quality on the level, in SearchArea (Link) order. */
  markers: ReadonlyArray<{ x: number; y: number; frame: number }>;
  /** __SearchTypeAt(x, y, MapZ, type): the portcullis or force field already there. */
  findAt: (x: number, y: number, type: number) => O | null;
  /** C_27A1_3E9A: an actor stands on the cell. */
  actorAt: (x: number, y: number) => boolean;
};

export type LeverChangeRuntime<O> =
  | { kind: "add"; x: number; y: number; type: number; frame: number }
  | { kind: "delete"; obj: O };

export type LeverUsePlanRuntime<O> = {
  text: string;
  /** SetFrame(lever, frame ^ 1): always. */
  toggle: true;
  /** AddObj / DeleteObj, in order. */
  changes: LeverChangeRuntime<O>[];
};

/**
 * C_27A1_4479 (lever) and C_27A1_4672 (switch): toggle the lever's frame, then
 * at every marker of its quality remove the portcullis (force field) there or
 * put one down. A lever stops at the first marker where an actor stands in the
 * way of a new portcullis; markers before it stay changed.
 */
export function u6LeverUseRuntime<O>(input: LeverUseInputRuntime<O>): LeverUsePlanRuntime<O> {
  const lever = (Number(input.type) & 0x3ff) === U6_OBJ_LEVER;
  const barrier = lever ? U6_OBJ_PORTCULLIS : U6_OBJ_FORCE_FIELD;
  const changes: LeverChangeRuntime<O>[] = [];
  const added = new Set<string>();
  const deleted = new Set<O>();
  let outcome: 0 | 1 | 2 = 0;
  if (input.quality) {
    for (const marker of input.markers) {
      const cell = `${marker.x},${marker.y}`;
      const existing = input.findAt(marker.x, marker.y, barrier);
      if (added.has(cell)) {
        // A marker on a cell this Use already filled finds the new barrier and takes it away again.
        changes.splice(changes.findIndex((c) => c.kind === "add" && `${c.x},${c.y}` === cell), 1);
        added.delete(cell);
      } else if (existing !== null && !deleted.has(existing)) {
        changes.push({ kind: "delete", obj: existing });
        deleted.add(existing);
      } else {
        if (lever && input.actorAt(marker.x, marker.y)) {
          outcome = 2;
          break;
        }
        changes.push({ kind: "add", x: marker.x, y: marker.y, type: barrier, frame: lever ? ((marker.frame & 2) ? 3 : 1) : 0 });
        added.add(cell);
      }
      outcome = 1;
    }
  }
  const lead = lever ? "Switch the lever, " : "Operate the switch, ";
  const tail = outcome === 0 ? "strange, nothing happened." : outcome === 1 ? "you hear a noise." : "can't close the portcullis.";
  return { text: lead + tail, toggle: true, changes };
}

/** D_1D0A: the tiles where a lowered drawbridge ends (C_27A1_3ED1). */
const DRAWBRIDGE_LANDING_TILES: ReadonlySet<number> = new Set([0x010, 0x01c, 0x020, 0x02c, 0x0d6]);
/** The original walks south until it meets a landing tile; this stops a bridge with none. */
const DRAWBRIDGE_MAX_ROWS = 64;

export type DrawbridgeUseInputRuntime = {
  /** The bridge tile the crank found: its position, frame and quality. */
  piece: { x: number; y: number; frame: number; quality: number };
  /** __SearchTypeAt(x, y, MapZ, OBJ_10D) >= 0 */
  pieceAt(x: number, y: number): boolean;
  /** C_27A1_3E59: an object other than a bridge tile, or an actor, is at the cell. */
  occupiedAt(x: number, y: number): boolean;
  /** GetTileAtXYZ: the map tile. */
  tileAt(x: number, y: number): number;
};

export type DrawbridgePieceRuntime = { x: number; y: number; frame: number; quality: number };

export type DrawbridgeUsePlanRuntime = {
  text: string;
  /** Cells whose bridge tile is deleted, then the tiles added (AddObj, ClrLocal). */
  deletes: { x: number; y: number }[];
  adds: DrawbridgePieceRuntime[];
};

const DRAWBRIDGE_TEXT = [
  "Strange, nothing happened.",
  "Close the drawbridge.",
  "Open the drawbridge.",
  "Can't close the drawbridge.",
  "Can't open the drawbridge."
] as const;

/**
 * C_27A1_3F47, as the crank (C_27A1_433D) calls it. A lowered bridge's
 * top-left tile (frame 3) raises it: unless something stands on any of its
 * tiles, every row is deleted and a raised row of frame 6, 7s and 8 goes one
 * row above, one tile further left. A raised bridge's left tile (frame 6)
 * lowers it: rows of 3, 4s and 5 run south from one row down and one tile
 * right until a landing tile, which gets the row of 0, 1s and 2. Only the
 * first width-2 tiles of each middle row are checked for something in the
 * way, as in the original, and only the 6 and the 3s keep the quality.
 */
export function u6DrawbridgeUseRuntime(input: DrawbridgeUseInputRuntime): DrawbridgeUsePlanRuntime {
  const { x: objX, y: objY, frame, quality } = input.piece;
  const plan = (code: number, deletes: DrawbridgeUsePlanRuntime["deletes"] = [], adds: DrawbridgePieceRuntime[] = []) =>
    ({ text: DRAWBRIDGE_TEXT[code], deletes, adds });
  const rowFrom = (y: number) => {
    const cells: number[] = [];
    for (let x = objX; input.pieceAt(x, y); x += 1) cells.push(x);
    return cells;
  };
  if (frame === 3) {
    const rows: { y: number; xs: number[] }[] = [];
    for (let y = objY; input.pieceAt(objX, y) && rows.length < DRAWBRIDGE_MAX_ROWS; y += 1) rows.push({ y, xs: rowFrom(y) });
    if (rows.some((row) => row.xs.some((x) => input.occupiedAt(x, row.y)))) return plan(3);
    const width = rows[0].xs.length;
    const adds: DrawbridgePieceRuntime[] = [{ x: objX - 1, y: objY - 1, frame: 6, quality }];
    for (let i = 0; i < width - 1; i += 1) adds.push({ x: objX + i, y: objY - 1, frame: 7, quality: 0 });
    adds.push({ x: objX + width - 1, y: objY - 1, frame: 8, quality: 0 });
    return plan(1, rows.flatMap((row) => row.xs.map((x) => ({ x, y: row.y }))), adds);
  }
  if (frame === 6) {
    const top = rowFrom(objY);
    // bp_04: one more than the raised row's tiles; a lowered row is bp_04 - 2 wide.
    const span = top.length + 1;
    const middleRows: number[] = [];
    let y = objY + 1;
    while (!DRAWBRIDGE_LANDING_TILES.has(input.tileAt(objX + 1, y) & 0xff)) {
      if (middleRows.length >= DRAWBRIDGE_MAX_ROWS) return plan(0);
      for (let i = 0; i < span - 4; i += 1) {
        if (input.occupiedAt(objX + 1 + i, y)) return plan(4);
      }
      middleRows.push(y);
      y += 1;
    }
    const adds: DrawbridgePieceRuntime[] = [];
    const row = (rowY: number, left: number, middle: number, right: number, leftQuality: number) => {
      adds.push({ x: objX + 1, y: rowY, frame: left, quality: leftQuality });
      for (let i = 0; i < span - 4; i += 1) adds.push({ x: objX + 2 + i, y: rowY, frame: middle, quality: 0 });
      adds.push({ x: objX + span - 2, y: rowY, frame: right, quality: 0 });
    };
    for (const rowY of middleRows) row(rowY, 3, 4, 5, quality);
    row(y, 0, 1, 2, 0);
    return plan(2, top.map((x) => ({ x, y: objY })), adds);
  }
  return plan(0);
}

/** C_27A1_433D's line when no bridge tile has the crank's quality. */
export const U6_NO_DRAWBRIDGE_TEXT = "No correspondent drawbridge";
