import type { ServerCharacterRuntime } from "./server_account_runtime.ts";
import type { ReplyAuthoritativeConversationPayloadRuntime } from "./conversation_runtime_types.ts";
import { U6_DEFAULT_ACTOR_STATS, normalizeU6ActorStatsRuntime } from "../common/u6_actor_stats.ts";
import type { U6ActorStatsRuntime } from "../common/u6_actor_stats.ts";
import { U6_KARMA_DEFAULT, normalizeU6KarmaRuntime } from "../common/u6_karma.ts";
import { normalizeU6VehicleRuntime, type U6VehicleRuntime } from "../common/u6_vehicle.ts";

export type AvatarProgressRuntime = {
  schema_version: 1;
  intro_phase: "pre_intro" | "post_intro";
  talk_flags: number[];
  quest_flags: Record<string, number>;
  grants: Record<string, string>;
  interaction_receipts: Record<string, { fingerprint: string; payload: Record<string, unknown> }>;
  conversation_replies: Record<string, { session_id: string; typed: string; payload: ReplyAuthoritativeConversationPayloadRuntime }>;
  position: { x: number; y: number; z: number };
  movement_seq: number;
  conversation_seq: number;
  party_members: number[];
  /** The character's own attributes, seeded from the avatar's objlist entry. */
  stats: U6ActorStatsRuntime;
  /** KARMA, seeded from the save's; per character in multiplayer. */
  karma: number;
  /** DrunkCounter, kept per character in multiplayer. */
  drunk_counter: number;
  /** D_2CA8: set by studying the Gargish scroll; Gargish text then shows. Per character in multiplayer. */
  speaks_gargish: boolean;
  /** IsOnQuest (D_2C4A), the conversations' #Q: set when Lord British gives the quest. Per character in multiplayer. */
  on_quest: number;
  /** The skiff or raft the character rides (IN_VEHICLE), whose place is the character's; null on foot. */
  vehicle: U6VehicleRuntime | null;
  /**
   * Skiffs taken aboard a ship, first the newest: the original keeps them in
   * the vehicle actor's inventory, which outlives the ship, so they come
   * back with the next ship boarded. Use of a ship at sea leaves by the first.
   */
  stowed_skiffs: U6VehicleRuntime[];
  /**
   * The horse the character rides (OBJ_1AF), by its head's frame; null on
   * foot. The rear is derived from the frame, a cell behind the way it faces.
   * The horse's own stats are not kept: dismounting makes a fresh horse
   * (EGG_generate), as the original does.
   */
  horse: { frame: number } | null;
  /**
   * CaughtFish, kept per character: the game hour (`u6GameHourRuntime`) of the
   * last catch, or -1. The original clears it whenever the hour changes.
   */
  fish_caught_hour: number;
  /**
   * Lines the world printed to this character on its own, as time passed
   * (C_0A33_1355: "A torch burned out."), numbered so a client prints each
   * once. The newest `AVATAR_CONSOLE_LOG_LIMIT` are kept.
   */
  console_log: AvatarConsoleLineRuntime[];
  /** The number of the last line added to `console_log`. */
  console_seq: number;
};

export type AvatarConsoleLineRuntime = { seq: number; text: string };

export const AVATAR_CONSOLE_LOG_LIMIT = 32;

/** Adds a line the world printed to the character, dropping the oldest past the limit. */
export function pushAvatarConsoleLineRuntime(progress: AvatarProgressRuntime, text: string, limit = AVATAR_CONSOLE_LOG_LIMIT): void {
  progress.console_seq += 1;
  progress.console_log.push({ seq: progress.console_seq, text });
  if (progress.console_log.length > limit) progress.console_log.splice(0, progress.console_log.length - limit);
}

function normalizeConsoleLogRuntime(raw: unknown): AvatarConsoleLineRuntime[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((row): row is AvatarConsoleLineRuntime => !!row && typeof row === "object"
      && Number.isInteger((row as AvatarConsoleLineRuntime).seq) && typeof (row as AvatarConsoleLineRuntime).text === "string")
    .map((row) => ({ seq: row.seq, text: row.text }))
    .slice(-AVATAR_CONSOLE_LOG_LIMIT);
}

/** A number for the current game hour, so a CaughtFish set in it can be told from a stale one. */
export function u6GameHourRuntime(clock: { date_y: number; date_m: number; date_d: number; time_h: number }): number {
  return (((clock.date_y * 13 + clock.date_m) * 32 + clock.date_d) * 24) + clock.time_h;
}

/** Receipts only need to outlive client retries; older ones are dropped beyond this count. */
export const AVATAR_RECEIPT_LIMIT = 256;

/**
 * Stores an idempotency receipt and evicts the oldest entries past `limit`.
 * Re-inserting moves a key to the newest position (object keys keep insertion order).
 */
export function rememberReceiptRuntime<T>(receipts: Record<string, T>, key: string, value: T, limit = AVATAR_RECEIPT_LIMIT): void {
  delete receipts[key];
  receipts[key] = value;
  const keys = Object.keys(receipts);
  for (let i = 0; i < keys.length - limit; i += 1) delete receipts[keys[i]];
}

export function normalizeAvatarProgressRuntime(
  raw: unknown,
  baselineFlags: readonly unknown[] = [],
  baselineStats: Readonly<U6ActorStatsRuntime> = U6_DEFAULT_ACTOR_STATS,
  baselineKarma: number = U6_KARMA_DEFAULT
): AvatarProgressRuntime {
  const src = raw && typeof raw === "object" ? raw as Partial<AvatarProgressRuntime> : {};
  const flags = Array.isArray(src.talk_flags) ? src.talk_flags : baselineFlags;
  const pos = src.position;
  const scalarMap = (value: unknown): Record<string, number> => Object.fromEntries(
    Object.entries(value && typeof value === "object" ? value : {}).filter(([, v]) => typeof v === "number" && Number.isFinite(v))
  );
  return {
    schema_version: 1,
    intro_phase: src.intro_phase === "pre_intro" ? "pre_intro" : "post_intro",
    talk_flags: Array.from({ length: 256 }, (_, i) => Number(flags[i] || 0) & 255),
    quest_flags: scalarMap(src.quest_flags),
    grants: Object.fromEntries(Object.entries(src.grants && typeof src.grants === "object" ? src.grants : {}).filter(([, v]) => typeof v === "string")),
    interaction_receipts: src.interaction_receipts && typeof src.interaction_receipts === "object" ? src.interaction_receipts : {},
    conversation_replies: src.conversation_replies && typeof src.conversation_replies === "object" ? src.conversation_replies : {},
    position: pos && [pos.x, pos.y, pos.z].every(Number.isInteger) ? { x: pos.x, y: pos.y, z: pos.z } : { x: 307, y: 352, z: 0 },
    movement_seq: Math.max(0, Number(src.movement_seq) || 0),
    conversation_seq: Math.max(0, Number(src.conversation_seq) || 0),
    party_members: Array.isArray(src.party_members) ? src.party_members.filter(Number.isInteger) : [1],
    stats: normalizeU6ActorStatsRuntime(src.stats, baselineStats),
    karma: normalizeU6KarmaRuntime(src.karma, baselineKarma),
    drunk_counter: Number.isInteger(src.drunk_counter) ? Math.max(0, Math.min(0xff, Number(src.drunk_counter))) : 0,
    speaks_gargish: src.speaks_gargish === true,
    on_quest: Number.isInteger(src.on_quest) ? Number(src.on_quest) & 0xff : 0,
    vehicle: normalizeU6VehicleRuntime(src.vehicle),
    stowed_skiffs: Array.isArray(src.stowed_skiffs)
      ? src.stowed_skiffs.map(normalizeU6VehicleRuntime).filter((v): v is U6VehicleRuntime => v !== null)
      : [],
    horse: src.horse && typeof src.horse === "object" && Number.isInteger(src.horse.frame) ? { frame: Number(src.horse.frame) & 7 } : null,
    fish_caught_hour: Number.isInteger(src.fish_caught_hour) ? Number(src.fish_caught_hour) : -1,
    console_log: normalizeConsoleLogRuntime(src.console_log),
    console_seq: Number.isInteger(src.console_seq) ? Math.max(0, Number(src.console_seq)) : 0
  };
}

/** Old client snapshots are used once, during local save migration, never as commands. */
export function migrateLegacyAvatarRuntime(
  snapshot: unknown,
  baselineFlags: readonly unknown[],
  baselineParty: readonly number[] = [1],
  baselineStats: Readonly<U6ActorStatsRuntime> = U6_DEFAULT_ACTOR_STATS,
  baselineKarma: number = U6_KARMA_DEFAULT
): AvatarProgressRuntime {
  const progress = normalizeAvatarProgressRuntime(null, baselineFlags, baselineStats, baselineKarma);
  progress.party_members = baselineParty.length ? [...baselineParty] : [1];
  if (typeof snapshot !== "string" || !snapshot) return progress;
  try {
    const value = JSON.parse(Buffer.from(snapshot, "base64").toString("utf8")) as { world?: { map_x?: unknown; map_y?: unknown; map_z?: unknown } };
    const w = value.world;
    if (w && [w.map_x, w.map_y, w.map_z].every(Number.isInteger)
        && Number(w.map_x) >= 0 && Number(w.map_x) < 1024 && Number(w.map_y) >= 0 && Number(w.map_y) < 1024
        && Number(w.map_z) >= 0 && Number(w.map_z) <= 5) {
      progress.position = { x: Number(w.map_x), y: Number(w.map_y), z: Number(w.map_z) };
    }
  } catch { /* Missing/older snapshot formats retain the original starting position. */ }
  return progress;
}

export function ownedCharacterRuntime(characters: readonly ServerCharacterRuntime[], userId: string, requested: unknown): ServerCharacterRuntime | null {
  const id = String(requested || "");
  const own = characters.filter(c => c.user_id === userId);
  // Account IDs remain a compatibility alias only when selection is unambiguous.
  if (!id || id === userId) return own.length === 1 ? own[0] : null;
  return own.find(c => c.character_id === id) || null;
}

export function applyAvatarMoveRuntime(progress: AvatarProgressRuntime, command: { seq: number; dx: number; dy: number }, canStep: (x: number, y: number, z: number) => boolean): boolean {
  if (command.seq <= progress.movement_seq) return false;
  if (command.seq !== progress.movement_seq + 1 || !Number.isInteger(command.dx) || !Number.isInteger(command.dy)
      || Math.abs(command.dx) > 1 || Math.abs(command.dy) > 1 || (!command.dx && !command.dy)) throw new Error("invalid_move_command");
  const { x, y, z } = progress.position;
  progress.movement_seq = command.seq;
  if (!canStep(x + command.dx, y + command.dy, z)) return false;
  progress.position = { x: x + command.dx, y: y + command.dy, z };
  return true;
}
