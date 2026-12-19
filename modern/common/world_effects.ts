/**
 * What other players see happen in the world: an explosion (C_2FC1_10D2),
 * a cannon's shot (C_27A1_3A35), a missile struck in combat (C_2337_0B99) or a magic wind (C_2FC1_11EB). In the original only the one player saw
 * them, as they happened; here the server keeps the latest few, and each
 * client draws those near it that it has not seen, except its own, which its
 * Use result already drew.
 */

import { parseWorldCannonShotRuntime, type WorldCannonShotRuntime } from "./world_use_contract.ts";

/**
 * A missile struck at something (C_2337_0B99): from the attacker to where it
 * came down, within `range`; with a triple crossbow, `more` bolts flying with
 * it to where they came down, on the same level; a boomerang flying `back`
 * to the thrower with this tile once the blow is done (__TryHit's Missiles, attr 1).
 */
export type WorldMissileRuntime = {
  from: { x: number; y: number; z: number }; to: { x: number; y: number; z: number }; tile: number; range: number;
  more?: { x: number; y: number }[]; back?: number;
};

export type WorldEffectBodyRuntime =
  | { kind: "explosion"; at: { x: number; y: number; z: number }; tile: number }
  | { kind: "shot"; shot: WorldCannonShotRuntime }
  | { kind: "missile"; missile: WorldMissileRuntime }
  /** MagicWind's five missiles, from the caster fanned out about `to`. */
  | { kind: "wind"; from: { x: number; y: number; z: number }; to: { x: number; y: number; z: number }; tile: number }
  | { kind: "quake"; at: { x: number; y: number; z: number }; duration: number }
  | { kind: "web"; from: { x: number; y: number; z: number }; to: { x: number; y: number; z: number }; tile: number };

export type WorldEffectRuntime = WorldEffectBodyRuntime & {
  seq: number;
  /** The character whose Use caused it; null when the world did (a powder keg's fuse). */
  by: string | null;
};

/** How many effects the server keeps. */
export const WORLD_EFFECTS_KEPT = 32;

/** How far from a character, in tiles on its level, an effect is sent to it. */
export const WORLD_EFFECT_SIGHT = 12;

/** The cell an effect happens at, for who is near enough to see it. */
export function worldEffectPlaceRuntime(effect: WorldEffectBodyRuntime): { x: number; y: number; z: number } {
  if (effect.kind === "explosion" || effect.kind === "quake") return effect.at;
  if (effect.kind === "wind" || effect.kind === "web") return effect.from;
  return effect.kind === "shot" ? effect.shot.from : effect.missile.from;
}

function parseCell(value: unknown): { x: number; y: number; z: number } | null {
  if (!value || typeof value !== "object") return null;
  const { x, y, z } = value as { x?: unknown; y?: unknown; z?: unknown };
  return [x, y, z].every((n) => Number.isInteger(n)) ? { x: Number(x), y: Number(y), z: Number(z) } : null;
}

/** A missile row, as the server sends it in an effect or an Attack's answer; null when malformed. */
export function parseWorldMissileRuntime(value: unknown): WorldMissileRuntime | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as { from?: unknown; to?: unknown; tile?: unknown; range?: unknown; more?: unknown; back?: unknown };
  const from = parseCell(row.from);
  const to = parseCell(row.to);
  if (!from || !to || !Number.isInteger(row.tile) || !Number.isInteger(row.range)) return null;
  const more = Array.isArray(row.more)
    ? row.more.flatMap((cell: unknown) => {
      const c = cell as { x?: unknown; y?: unknown } | null;
      return c && Number.isInteger(c.x) && Number.isInteger(c.y) ? [{ x: Number(c.x), y: Number(c.y) }] : [];
    })
    : [];
  return {
    from, to, tile: Number(row.tile), range: Number(row.range), ...(more.length ? { more } : {}), ...(Number.isInteger(row.back) ? { back: Number(row.back) } : {})
  };
}

function parseEffect(value: unknown): WorldEffectRuntime | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as { seq?: unknown; by?: unknown; kind?: unknown; at?: unknown; tile?: unknown; shot?: unknown; missile?: unknown };
  if (!Number.isInteger(row.seq)) return null;
  const head = { seq: Number(row.seq), by: typeof row.by === "string" ? row.by : null };
  if (row.kind === "shot") {
    const shot = parseWorldCannonShotRuntime(row.shot);
    return shot ? { ...head, kind: "shot", shot } : null;
  }
  if (row.kind === "missile") {
    const missile = parseWorldMissileRuntime(row.missile);
    return missile ? { ...head, kind: "missile", missile } : null;
  }
  if (row.kind === "wind" || row.kind === "web") {
    const { from, to, tile } = value as { from?: unknown; to?: unknown; tile?: unknown };
    const a = parseCell(from);
    const b = parseCell(to);
    return a && b && Number.isInteger(tile) ? { ...head, kind: row.kind, from: a, to: b, tile: Number(tile) } : null;
  }
  if (row.kind === "quake") {
    const { at, duration } = value as { at?: unknown; duration?: unknown };
    const cell = parseCell(at);
    return cell && Number.isInteger(duration) ? { ...head, kind: "quake", at: cell, duration: Number(duration) } : null;
  }
  if (row.kind === "explosion" && row.at && typeof row.at === "object" && Number.isInteger(row.tile)) {
    const { x, y, z } = row.at as { x?: unknown; y?: unknown; z?: unknown };
    if (![x, y, z].every((n) => Number.isInteger(n))) return null;
    return { ...head, kind: "explosion", at: { x: Number(x), y: Number(y), z: Number(z) }, tile: Number(row.tile) };
  }
  return null;
}

/**
 * The effects a client has yet to draw, in order, and the number it has now
 * seen up to. The first poll only learns the number. A number lower than the
 * one seen means the server started again.
 */
export function unseenWorldEffectsRuntime(rows: unknown, latest: unknown, seen: number | null, own: string):
  { effects: WorldEffectRuntime[]; seen: number | null } {
  if (!Number.isInteger(latest)) return { effects: [], seen };
  const now = Number(latest);
  if (seen === null || now < seen) return { effects: [], seen: now };
  const effects = (Array.isArray(rows) ? rows : [])
    .map(parseEffect)
    .filter((e): e is WorldEffectRuntime => e !== null && e.seq > seen && e.seq <= now && e.by !== own)
    .sort((a, b) => a.seq - b.seq);
  return { effects, seen: now };
}
