/**
 * The server's creatures (`net/creature_runtime.ts`) in the client's entity
 * layer, and the rear a two-part animal (a horse, or a rider on one) covers.
 *
 * The server sends each creature's head: its type, frame and cell. The rear
 * is never sent; it is one cell behind the way the head faces, with frame
 * (frame & 7) + 8, or a second head facing back for a two-headed (mutant)
 * one (`u6TwoPartRearRuntime`).
 */

import type { U6EntityEntryRuntime } from "./entity_layer_runtime.ts";
import { U6_OBJ_TWO_PART_FIRST, U6_OBJ_HORSE_WITH_RIDER, U6_OBJ_DRAGON, u6DragonPartsRuntime, u6TwoPartRearRuntime } from "../../common/u6_creature.ts";

/** Creature ids, as the server numbers them; any entity id from here on is a creature's. */
export const CREATURE_ENTITY_ID_FIRST = 0x1000;

/**
 * `dead`: remains (a body or blood) left by a creature killed, drawn as a
 * dead actor. `mutant`: a two-headed two-part animal.
 */
export type CreatureRowRuntime = { id: number; type: number; frame: number; x: number; y: number; z: number; mode: number; dead?: boolean; mutant?: boolean };

/** ObjStatus's MUTANT bit, which the entity of a two-headed animal carries. */
export const CREATURE_MUTANT_STATUS = 0x40;

/** NPCStatus's DEAD bit, which the entity of remains carries. */
export const CREATURE_DEAD_NPC_STATUS = 0x10;

/** The creature rows of a clock payload; malformed rows are dropped. */
export function creatureRowsFromJsonRuntime(raw: unknown): CreatureRowRuntime[] {
  if (!Array.isArray(raw)) return [];
  const out: CreatureRowRuntime[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const fields = [r.id, r.type, r.frame, r.x, r.y, r.z, r.mode];
    if (!fields.every((v) => typeof v === "number" && Number.isInteger(v))) continue;
    const [id, type, frame, x, y, z, mode] = fields as number[];
    if (id < CREATURE_ENTITY_ID_FIRST) continue;
    out.push({ id, type: type & 0x3ff, frame, x, y, z, mode, ...(r.dead === true ? { dead: true } : {}), ...(r.mutant === true ? { mutant: true } : {}) });
  }
  return out;
}

export function isCreatureEntityRuntime(entity: Pick<U6EntityEntryRuntime, "id">): boolean {
  return (entity.id | 0) >= CREATURE_ENTITY_ID_FIRST;
}

/** Remains of a creature: neither in the way nor anyone to talk to or strike. */
export function isCreatureRemainsEntityRuntime(entity: Pick<U6EntityEntryRuntime, "id" | "npcStatus">): boolean {
  return isCreatureEntityRuntime(entity) && ((Number(entity.npcStatus) | 0) & CREATURE_DEAD_NPC_STATUS) !== 0;
}

/**
 * Replaces the creature entries in `entries` with `rows`, in place: the
 * clock's list is the whole of what the client may see.
 */
export function syncCreatureEntitiesRuntime(
  entries: U6EntityEntryRuntime[],
  rows: readonly CreatureRowRuntime[],
  baseTiles: ArrayLike<number>
): void {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (isCreatureEntityRuntime(entries[i])) entries.splice(i, 1);
  }
  for (const row of rows) {
    const baseTile = Number(baseTiles[row.type]) | 0;
    entries.push({
      id: row.id, type: row.type, frame: row.frame, x: row.x, y: row.y, z: row.z,
      baseTile, tileId: (baseTile + row.frame) & 0xffff,
      status: row.mutant ? CREATURE_MUTANT_STATUS : 0, npcStatus: row.dead ? CREATURE_DEAD_NPC_STATUS : 0, npcMode: row.mode, npcComMode: 0, npcFlag: 0, direction: 0, walkingFlag: false,
      origType: row.type, origFrame: row.frame, order: 0
    });
  }
}

/**
 * The head frame of a two-part animal's tile (OBJ_1AA..OBJ_1AF, frames
 * 0..7), or null for any other tile.
 */
export function u6TwoPartHeadFrameOfTileRuntime(tileId: number, baseTiles: ArrayLike<number>): number | null {
  const tile = tileId & 0x7ff;
  for (let type = U6_OBJ_TWO_PART_FIRST; type <= U6_OBJ_HORSE_WITH_RIDER; type += 1) {
    const frame = tile - (Number(baseTiles[type]) | 0);
    if (frame >= 0 && frame < 8) return frame;
  }
  return null;
}

/** The rear drawn for a two-part animal's head tile drawn at (x, y), two-headed or not: its tile and cell, or null. */
export function u6TwoPartRearTileRuntime(
  tileId: number, x: number, y: number, baseTiles: ArrayLike<number>, mutant = false
): { tileId: number; x: number; y: number } | null {
  const frame = u6TwoPartHeadFrameOfTileRuntime(tileId, baseTiles);
  if (frame === null) return null;
  const rear = u6TwoPartRearRuntime(frame, mutant);
  return { tileId: (tileId - frame + rear.frame) & 0xffff, x: x + rear.dx, y: y + rear.dy };
}

/** The head, tail and wings drawn about a dragon's body tile drawn at (x, y): their tiles and cells, none for any other tile. */
export function u6DragonPartTilesRuntime(
  tileId: number, x: number, y: number, baseTiles: ArrayLike<number>
): Array<{ tileId: number; x: number; y: number }> {
  const frame = (tileId & 0x7ff) - (Number(baseTiles[U6_OBJ_DRAGON]) | 0);
  if (frame < 0 || frame >= 8) return [];
  return u6DragonPartsRuntime(frame).map((part) => ({ tileId: (tileId - frame + part.frame) & 0xffff, x: x + part.dx, y: y + part.dy }));
}

/** The cells creatures' rears cover, as entities that only block (for the client's step check). */
export function creatureRearBlockersRuntime(entries: readonly U6EntityEntryRuntime[]): Array<Pick<U6EntityEntryRuntime, "id" | "x" | "y" | "z">> {
  const out: Array<Pick<U6EntityEntryRuntime, "id" | "x" | "y" | "z">> = [];
  for (const e of entries) {
    if (!isCreatureEntityRuntime(e) || isCreatureRemainsEntityRuntime(e) || (e.type | 0) < U6_OBJ_TWO_PART_FIRST || (e.type | 0) > U6_OBJ_HORSE_WITH_RIDER) continue;
    const rear = u6TwoPartRearRuntime(e.frame);
    out.push({ id: e.id, x: e.x + rear.dx, y: e.y + rear.dy, z: e.z });
  }
  return out;
}

/** The creature whose head, rear or (a dragon's) part is on the cell, or null. */
export function creatureEntityAtCellRuntime(entries: readonly U6EntityEntryRuntime[], x: number, y: number, z: number): U6EntityEntryRuntime | null {
  for (const e of entries) {
    if (!isCreatureEntityRuntime(e) || isCreatureRemainsEntityRuntime(e) || e.z !== z) continue;
    if (e.x === x && e.y === y) return e;
  }
  for (const rear of creatureRearBlockersRuntime(entries)) {
    if (rear.z === z && rear.x === x && rear.y === y) return entries.find((e) => e.id === rear.id) ?? null;
  }
  for (const e of entries) {
    if (!isCreatureEntityRuntime(e) || isCreatureRemainsEntityRuntime(e) || e.z !== z || (e.type | 0) !== U6_OBJ_DRAGON || e.frame >= 8) continue;
    if (u6DragonPartsRuntime(e.frame).some((part) => e.x + part.dx === x && e.y + part.dy === y)) return e;
  }
  return null;
}
