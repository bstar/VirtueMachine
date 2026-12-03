import { netJsonPostInitRuntime } from "./request_runtime.ts";

export type RemotePresencePlayer = object & {
  facing_dx?: unknown;
  facing_dy?: unknown;
  map_x?: unknown;
  map_y?: unknown;
  map_z?: unknown;
  session_id?: unknown;
  user_id?: unknown;
  username?: unknown;
  updated_at_ms?: unknown;
  /** The tile of the vehicle the player rides, or 0 on foot. */
  vehicle_tile?: unknown;
};

export interface WorldClockPayload {
  door_states?: unknown;
  door_revision?: unknown;
  /** Bumped by the server whenever world objects change. */
  world_objects_revision?: unknown;
  tick?: unknown;
  time_m?: unknown;
  time_h?: unknown;
  date_d?: unknown;
  date_m?: unknown;
  date_y?: unknown;
  /** WindDir where the player is: -1 calm, 0..7 from N round to NW. */
  wind_dir?: unknown;
  intro_state?: { phase?: unknown };
  npc_overrides?: unknown;
  npc_states?: unknown;
  /** Lines the world printed to the character as time passed, as `{seq, text}`, oldest first. */
  console?: unknown;
  /** Explosions and cannon shots near the character (`common/world_effects.ts`), and the latest effect's number. */
  effects?: unknown;
  effects_seq?: unknown;
  /** The creatures near the character (`net/creature_runtime.ts`), each `{id, type, frame, x, y, z, mode}`. */
  creatures?: unknown;
  /** A guard has the character and waits on its answer (C_1E0F_3B60). */
  arrest?: unknown;
}

/**
 * The clock's console lines this client has not printed yet. `lastSeq` null
 * means none has been seen this session: the log so far is history, not news,
 * so nothing prints and the newest number is remembered.
 */
export function unseenWorldConsoleLinesRuntime(log: unknown, lastSeq: number | null): { lines: string[]; lastSeq: number | null } {
  const rows = (Array.isArray(log) ? log : [])
    .filter((row): row is { seq: number; text: string } => !!row && typeof row === "object"
      && Number.isInteger((row as { seq?: unknown }).seq) && typeof (row as { text?: unknown }).text === "string");
  const newest = rows.reduce<number | null>((max, row) => (max === null || row.seq > max ? row.seq : max), lastSeq);
  if (lastSeq === null) return { lines: [], lastSeq: newest };
  return { lines: rows.filter((row) => row.seq > lastSeq).sort((a, b) => a.seq - b.seq).map((row) => row.text), lastSeq: newest };
}

export interface PresenceRuntimeJson extends WorldClockPayload {
  ok?: unknown;
  players?: unknown;
}

export type PresenceSessionIdDepsRuntime = {
  getRandomValues?: (<T extends Uint8Array>(array: T) => T) | null;
  nowMs?: (() => number) | null;
  randomUUID?: (() => string) | null;
};

export type AuthoritativeNpcStateRow = object & {
  action?: unknown;
  direction?: unknown;
  mode?: unknown;
  npc_id?: unknown;
  path_status?: unknown;
  pose?: unknown;
  schedule_index?: unknown;
  x?: unknown;
  y?: unknown;
  z?: unknown;
};

export interface AuthoritativeNpcEntityRuntime {
  authoritative?: boolean;
  authoritativeAction?: number;
  authoritativeDirection?: number;
  authoritativeLastX?: number;
  authoritativeLastY?: number;
  authoritativeLastZ?: number;
  authoritativeMode?: number;
  authoritativeMovedAtMs?: number;
  authoritativePathStatus?: string;
  authoritativePose?: string;
  authoritativeScheduleIndex?: number;
  authoritativeUpdatedAtMs?: number;
  homeX?: number;
  homeY?: number;
  id?: number;
  movable?: boolean;
  x?: number;
  y?: number;
  z?: number;
}

export type PresenceCommonDeps = {
  isAuthenticated: () => boolean;
  request: (route: string, init?: RequestInit, auth?: boolean) => Promise<PresenceRuntimeJson | null>;
  resetBackgroundFailures: () => void;
};

export type PresenceHeartbeatSourceRuntime = {
  avatarFacingDx?: unknown;
  avatarFacingDy?: unknown;
  characterName?: unknown;
  mapX?: unknown;
  mapY?: unknown;
  mapZ?: unknown;
  mode?: unknown;
  sessionId?: unknown;
  tick?: unknown;
};

let fallbackPresenceSessionCounterRuntime = 0;

function bytesToHexRuntime(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) {
    out += (b & 0xff).toString(16).padStart(2, "0");
  }
  return out;
}

export function createPresenceSessionIdRuntime(deps: PresenceSessionIdDepsRuntime = {}): string {
  const uuid = deps.randomUUID ? String(deps.randomUUID() || "").trim() : "";
  if (uuid.length >= 8) {
    return uuid;
  }
  if (deps.getRandomValues) {
    const bytes = deps.getRandomValues(new Uint8Array(16));
    const hex = bytesToHexRuntime(bytes);
    if (hex.length >= 32 && /[1-9a-f]/i.test(hex)) {
      return `sess_${hex}`;
    }
  }
  const now = deps.nowMs ? Number(deps.nowMs()) : Date.now();
  fallbackPresenceSessionCounterRuntime = (fallbackPresenceSessionCounterRuntime + 1) >>> 0;
  return `sess_${Math.max(0, Math.floor(Number.isFinite(now) ? now : 0)).toString(36)}_${fallbackPresenceSessionCounterRuntime.toString(36)}`;
}

export function presenceHeartbeatPayloadRuntime(source: PresenceHeartbeatSourceRuntime): {
  session_id: string;
  character_name: string;
  map_x: number;
  map_y: number;
  map_z: number;
  facing_dx: number;
  facing_dy: number;
  tick: number;
  mode: string;
} {
  return {
    session_id: String(source.sessionId || ""),
    character_name: String(source.characterName || "Avatar"),
    map_x: Number(source.mapX) | 0,
    map_y: Number(source.mapY) | 0,
    map_z: Number(source.mapZ) | 0,
    facing_dx: Number(source.avatarFacingDx) | 0,
    facing_dy: Number(source.avatarFacingDy) | 0,
    tick: Number(source.tick) >>> 0,
    mode: String(source.mode || "")
  };
}

export async function performPresenceHeartbeat(
  payload: {
    character_id?: string;
    session_id: string;
    character_name: string;
    map_x: number;
    map_y: number;
    map_z: number;
    facing_dx: number;
    facing_dy: number;
    tick: number;
    mode: string;
  },
  deps: PresenceCommonDeps & { isSessionStarted: () => boolean }
): Promise<void> {
  if (!deps.isAuthenticated() || !deps.isSessionStarted()) {
    return;
  }
  await deps.request("/api/world/presence/heartbeat", netJsonPostInitRuntime(payload), true);
  deps.resetBackgroundFailures();
}

export async function performPresenceLeave(
  sessionId: string,
  deps: PresenceCommonDeps
): Promise<void> {
  if (!deps.isAuthenticated()) {
    return;
  }
  await deps.request("/api/world/presence/leave", netJsonPostInitRuntime({ session_id: sessionId }), true);
  deps.resetBackgroundFailures();
}

export function remotePresencePlayersFromJsonRuntime(rows: unknown): RemotePresencePlayer[] {
  if (!Array.isArray(rows)) {
    return [];
  }
  return rows.filter((row): row is RemotePresencePlayer => !!row && typeof row === "object");
}

export function projectRemotePresencePlayers(
  playersRaw: readonly RemotePresencePlayer[] | null | undefined,
  self: { sessionId: string; userId: string; username: string }
): RemotePresencePlayer[] {
  const players = playersRaw || [];
  const filtered = players.filter((p) => {
    const sameSession = String(p.session_id || "") === String(self.sessionId || "");
    const sameUser = String(p.user_id || "") === String(self.userId || "");
    const sameUsername = String(p.username || "").toLowerCase() === String(self.username || "").toLowerCase();
    return !sameSession && !sameUser && !sameUsername;
  });
  const newestByIdentity = new Map<string, RemotePresencePlayer>();
  for (const p of filtered) {
    const key = String(p.user_id || p.username || p.session_id || "");
    const prev = newestByIdentity.get(key);
    if (!prev || Number(p.updated_at_ms || 0) >= Number(prev.updated_at_ms || 0)) {
      newestByIdentity.set(key, p);
    }
  }
  return [...newestByIdentity.values()];
}

export async function performPresencePoll(
  deps: PresenceCommonDeps & {
    isPollInFlight: () => boolean;
    setPollInFlight: (inFlight: boolean) => void;
    setRemotePlayers: (players: RemotePresencePlayer[]) => void;
    selfIdentity: () => { sessionId: string; userId: string; username: string };
  }
): Promise<void> {
  if (!deps.isAuthenticated()) {
    deps.setRemotePlayers([]);
    return;
  }
  if (deps.isPollInFlight()) {
    return;
  }
  deps.setPollInFlight(true);
  try {
    const out = await deps.request("/api/world/presence", { method: "GET" }, true);
    const players = remotePresencePlayersFromJsonRuntime(out?.players);
    deps.setRemotePlayers(projectRemotePresencePlayers(players, deps.selfIdentity()));
    deps.resetBackgroundFailures();
  } finally {
    deps.setPollInFlight(false);
  }
}

/** A server's WindDir, or calm from one that sends none. */
function windDirOrCalm(raw: unknown): number {
  const dir = Number(raw);
  return Number.isInteger(dir) && dir >= -1 && dir <= 7 ? dir : -1;
}

export function applyAuthoritativeWorldClockToSim(
  clock: WorldClockPayload | null | undefined,
  setTickAndClock: (next: {
    tick: number;
    time_m: number;
    time_h: number;
    date_d: number;
    date_m: number;
    date_y: number;
    wind_dir: number;
  }) => void
): void {
  if (!clock || typeof clock !== "object") {
    return;
  }
  setTickAndClock({
    tick: Number(clock.tick) >>> 0,
    time_m: Number(clock.time_m) >>> 0,
    time_h: Number(clock.time_h) >>> 0,
    date_d: Number(clock.date_d) >>> 0,
    date_m: Number(clock.date_m) >>> 0,
    date_y: Number(clock.date_y) >>> 0,
    wind_dir: windDirOrCalm(clock.wind_dir)
  });
}

export function authoritativeWorldClockExtrasRuntime(
  clock: WorldClockPayload | null | undefined,
  currentIntroPhase: unknown
): {
  introPhase: string;
  npcRows: unknown;
} {
  const record = clock && typeof clock === "object" ? clock : {};
  return {
    introPhase: String(record.intro_state?.phase || currentIntroPhase || "post_intro"),
    npcRows: Array.isArray(record.npc_states) ? record.npc_states : record.npc_overrides
  };
}

export function authoritativeNpcStateRowsFromJsonRuntime(rows: unknown): AuthoritativeNpcStateRow[] {
  if (!Array.isArray(rows)) {
    return [];
  }
  return rows.filter((row): row is AuthoritativeNpcStateRow => !!row && typeof row === "object");
}

export function applyAuthoritativeNpcStatesRuntime(
  entries: Iterable<AuthoritativeNpcEntityRuntime> | null | undefined,
  rows: readonly AuthoritativeNpcStateRow[] | null | undefined,
  nowMs: number
): number {
  if (!entries) {
    return 0;
  }
  const authoritativeRows = rows || [];
  const byId = new Map(authoritativeRows.map((row) => [Number(row?.npc_id) | 0, row]));
  let applied = 0;
  for (const entity of entries) {
    const row = byId.get(Number(entity.id) | 0);
    if (!row) {
      continue;
    }
    const nextX = Number(row.x) | 0;
    const nextY = Number(row.y) | 0;
    const nextZ = Number(row.z) | 0;
    const hadAuthoritativePosition = Number.isFinite(entity.authoritativeLastX)
      && Number.isFinite(entity.authoritativeLastY)
      && Number.isFinite(entity.authoritativeLastZ);
    const moved = hadAuthoritativePosition
      && ((Number(entity.authoritativeLastX) | 0) !== nextX
        || (Number(entity.authoritativeLastY) | 0) !== nextY
        || (Number(entity.authoritativeLastZ) | 0) !== nextZ);
    entity.x = nextX;
    entity.y = nextY;
    entity.z = nextZ;
    entity.homeX = nextX;
    entity.homeY = nextY;
    entity.authoritative = true;
    entity.authoritativeLastX = nextX;
    entity.authoritativeLastY = nextY;
    entity.authoritativeLastZ = nextZ;
    entity.authoritativeUpdatedAtMs = nowMs;
    if (moved || !Number.isFinite(entity.authoritativeMovedAtMs)) {
      entity.authoritativeMovedAtMs = nowMs;
    }
    entity.movable = false;
    entity.authoritativeAction = Number(row.action) & 0xff;
    entity.authoritativeMode = Number(row.mode ?? row.action) & 0xff;
    entity.authoritativeDirection = Number(row.direction ?? 4) & 0x07;
    entity.authoritativePose = String(row.pose || "").trim().toLowerCase();
    entity.authoritativePathStatus = String(row.path_status || "").trim().toLowerCase();
    entity.authoritativeScheduleIndex = Number(row.schedule_index) | 0;
    applied += 1;
  }
  return applied;
}

export async function performWorldClockPoll(
  deps: PresenceCommonDeps & {
    isPollInFlight: () => boolean;
    setPollInFlight: (inFlight: boolean) => void;
    applyClock: (clock: WorldClockPayload | null) => void;
  }
): Promise<void> {
  if (!deps.isAuthenticated()) {
    return;
  }
  if (deps.isPollInFlight()) {
    return;
  }
  deps.setPollInFlight(true);
  try {
    const out = await deps.request("/api/world/clock", { method: "GET" }, true);
    deps.applyClock(out);
    deps.resetBackgroundFailures();
  } finally {
    deps.setPollInFlight(false);
  }
}
