import { openStateDatabaseRuntime } from "../server_state_store.ts";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import {
  OBJ_COORD_USE_CONTAINED,
  OBJ_COORD_USE_EQUIP,
  OBJ_COORD_USE_INVEN,
  OBJ_COORD_USE_LOCXYZ,
  OBJ_COORD_USE_MASK,
  u6QuanTypeRuntime
} from "../../common/u6_object_constants.ts";
import { canTakeWorldObject } from "../world_object_policy.ts";
import { u6EquipSlotForTileRuntime } from "../../common/u6_equipment.ts";
import { u6DropHowManyCountRuntime, u6SplitStackAmountsRuntime } from "../../common/u6_drop_quantity.ts";
import { loadTypeWeightMap } from "../world_map_runtime.ts";
import { isU6BreakableTypeRuntime } from "../drop_landing_runtime.ts";
import { loadNpcBaselineRuntime } from "../npc_runtime.ts";

const ROOT = path.resolve(new URL("../../..", import.meta.url).pathname);
const SERVER_TS = path.join(ROOT, "modern/net/server.ts");
const SIM_CORE_INTERACT_BIN = path.join(ROOT, "build", "modern", "sim-core", "sim_core_world_interact_bridge");
const SIM_CORE_ASSOC_BIN = path.join(ROOT, "build", "modern", "sim-core", "sim_core_assoc_chain_bridge");
const SIM_CORE_ASSOC_BATCH_BIN = path.join(ROOT, "build", "modern", "sim-core", "sim_core_assoc_chain_batch_bridge");
const SIM_CORE_WORLD_QUERY_BIN = path.join(ROOT, "build", "modern", "sim-core", "sim_core_world_objects_query_bridge");
const ROOM_HOTSPOT_FIXTURES = path.join(ROOT, "modern", "net", "tests", "fixtures", "room_hotspots.level0.json");
const RUNTIME_DIR = path.join(ROOT, "modern", "assets", "runtime");
const SERVER_NODE_OPTIONS = [
  String(process.env.NODE_OPTIONS || "").trim(),
  "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON"
].filter(Boolean).join(" ");

type ClockNpcStateTestRow = {
  action?: unknown;
  npc_id?: unknown;
  path_status?: unknown;
  pose?: unknown;
  target_x?: unknown;
  target_y?: unknown;
  x?: unknown;
  y?: unknown;
  z?: unknown;
};

type ContractJsonValue = {
  [index: number]: ContractJsonValue;
  [key: string]: ContractJsonValue;
};

type JsonResponseBody = ContractJsonValue | null;

type JsonFetchResult = {
  body: JsonResponseBody;
  status: number;
};

type JsonHeaders = Record<string, string> | null | undefined;

type ContractWorldObjectRow = {
  amount?: unknown;
  dropped_at_ms?: unknown;
  despawn_at_ms?: unknown;
  frame?: unknown;
  holder_kind?: unknown;
  object_key?: unknown;
  source_area?: unknown;
  source_index?: unknown;
  source_object_key?: unknown;
  status?: unknown;
  type?: unknown;
  x?: unknown;
  y?: unknown;
  z?: unknown;
};

type RoomHotspotFixtureRow = {
  center?: {
    x?: unknown;
    y?: unknown;
    z?: unknown;
  };
  frame?: unknown;
  id?: unknown;
  label?: unknown;
  must_exclude?: RoomHotspotFixtureRow[];
  must_include?: RoomHotspotFixtureRow[];
  radius?: unknown;
  type?: unknown;
  x?: unknown;
  y?: unknown;
  z?: unknown;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHealth(baseUrl: string, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while ((Date.now() - start) < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) {
        return;
      }
    } catch (_err) {
      // Keep polling until timeout.
    }
    await sleep(100);
  }
  throw new Error("net server did not become healthy in time");
}

async function rawJsonFetch(baseUrl: string, route: string, init: RequestInit = {}): Promise<JsonFetchResult> {
  const res = await fetch(`${baseUrl}${route}`, init);
  const text = await res.text();
  let body: JsonResponseBody = null;
  try {
    body = text.trim() ? JSON.parse(text) : null;
  } catch (_err) {
    throw new Error(`invalid JSON response for ${route}: ${text}`);
  }
  return { status: res.status, body };
}

function jsonRequestInit(method: "POST" | "PUT", headers: JsonHeaders, body: unknown): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json", ...(headers || {}) },
    body: JSON.stringify(body)
  };
}

function jsonPost(headers: JsonHeaders, body: unknown): RequestInit {
  return jsonRequestInit("POST", headers, body);
}

function jsonPut(headers: JsonHeaders, body: unknown): RequestInit {
  return jsonRequestInit("PUT", headers, body);
}

function coordUseOfStatus(status: unknown): number {
  return (Number(status) & OBJ_COORD_USE_MASK) >>> 0;
}

function isStatus0010(status: unknown): boolean {
  return (Number(status) & 0x10) !== 0;
}

function findObjectByKey(list: unknown, key: unknown): ContractWorldObjectRow | null {
  return (Array.isArray(list) ? list : []).find((o) => String(o?.object_key || "") === String(key || "")) || null;
}

function objectKeyList(list: unknown): string[] {
  return (Array.isArray(list) ? list : []).map((o) => String(o?.object_key || "")).filter(Boolean);
}

function loadRoomHotspotFixtures(): RoomHotspotFixtureRow[] {
  const raw = fs.readFileSync(ROOM_HOTSPOT_FIXTURES, "utf8");
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed?.fixtures) ? parsed.fixtures : [];
}

function objectMatchesExpectation(
  obj: ContractWorldObjectRow | null | undefined,
  exp: RoomHotspotFixtureRow | null | undefined
): boolean {
  if (!obj || !exp) {
    return false;
  }
  if ((Number(obj.x) | 0) !== (Number(exp.x) | 0)) return false;
  if ((Number(obj.y) | 0) !== (Number(exp.y) | 0)) return false;
  if ((Number(obj.z) | 0) !== (Number(exp.z) | 0)) return false;
  if ((Number(obj.type) | 0) !== (Number(exp.type) | 0)) return false;
  if (Object.prototype.hasOwnProperty.call(exp, "frame")) {
    if ((Number(obj.frame) | 0) !== (Number(exp.frame) | 0)) return false;
  }
  return true;
}

function compareLegacyWorldObjectOrder(a: ContractWorldObjectRow, b: ContractWorldObjectRow): number {
  const aUse = coordUseOfStatus(a.status);
  const bUse = coordUseOfStatus(b.status);
  if (aUse !== 0 && bUse === 0) return -1;
  if (bUse !== 0 && aUse === 0) return 1;
  if ((Number(a.y) | 0) !== (Number(b.y) | 0)) return (Number(a.y) | 0) - (Number(b.y) | 0);
  if ((Number(a.x) | 0) !== (Number(b.x) | 0)) return (Number(a.x) | 0) - (Number(b.x) | 0);
  if ((Number(a.z) | 0) !== (Number(b.z) | 0)) return (Number(b.z) | 0) - (Number(a.z) | 0);
  if (isStatus0010(a.status) !== isStatus0010(b.status)) {
    return isStatus0010(a.status) ? -1 : 1;
  }
  if ((Number(a.source_area) | 0) !== (Number(b.source_area) | 0)) {
    return (Number(a.source_area) | 0) - (Number(b.source_area) | 0);
  }
  if ((Number(a.source_index) | 0) !== (Number(b.source_index) | 0)) {
    return (Number(a.source_index) | 0) - (Number(b.source_index) | 0);
  }
  return String(a.object_key || "").localeCompare(String(b.object_key || ""));
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vm-net-test-"));
  const dataDir = path.join(tmp, "data");
  fs.mkdirSync(dataDir, { recursive: true });

  const host = "127.0.0.1";
  const port = 18081;
  const baseUrl = `http://${host}:${port}`;

  let stderr = "";
  let stdout = "";
  let child: ReturnType<typeof spawn> | null = null;

  async function startServer() {
    // Forward runtime flags (e.g. --experimental-strip-types on Node 22) to the server child.
    const runtimeFlags = process.execArgv.filter((arg) => !arg.startsWith("--test"));
    const next = spawn(process.execPath, [...runtimeFlags, SERVER_TS], {
      env: {
        ...process.env,
        VM_NET_ADMIN_USERS: "avatar",
        VM_NET_HOST: host,
        VM_NET_PORT: String(port),
        VM_NET_DATA_DIR: dataDir,
        VM_SIM_CORE_INTERACT_BIN: SIM_CORE_INTERACT_BIN,
        VM_SIM_CORE_ASSOC_BIN: SIM_CORE_ASSOC_BIN,
        VM_SIM_CORE_ASSOC_BATCH_BIN: SIM_CORE_ASSOC_BATCH_BIN,
        VM_SIM_CORE_WORLD_QUERY_BIN: SIM_CORE_WORLD_QUERY_BIN,
        VM_EMAIL_MODE: "log",
        // OSI_rand restarts with every server start: 16 (a pick holds at dex 21), 2 (bomb), 13 damage.
        VM_SERVER_RNG_SEED: "11",
        NODE_OPTIONS: SERVER_NODE_OPTIONS
      },
      stdio: ["ignore", "pipe", "pipe"]
    });
    child = next;
    next.stdout.on("data", (buf) => {
      stdout += String(buf);
    });
    next.stderr.on("data", (buf) => {
      stderr += String(buf);
    });
    try {
      await waitForHealth(baseUrl);
      return next;
    } catch (err) {
      if (next.exitCode === null) {
        next.kill("SIGTERM");
        await new Promise((resolve) => next.once("exit", resolve));
      }
      if (stderr.trim() || stdout.trim()) {
        process.stdout.write(`net test server startup stdout:\n${stdout}\n`);
        process.stdout.write(`net test server startup stderr:\n${stderr}\n`);
      }
      child = null;
      throw err;
    }
  }

  async function stopServer() {
    if (!child) {
      return;
    }
    const stopping = child;
    child = null;
    if (stopping.exitCode !== null) {
      return;
    }
    stopping.kill("SIGTERM");
    await new Promise((resolve) => stopping.once("exit", resolve));
  }

  const fixturePositions = new Map<string, { x: number; y: number; z: number }>();
  async function jsonFetch(apiBase: string, route: string, init: RequestInit = {}): Promise<JsonFetchResult> {
    const body = typeof init.body === "string" ? JSON.parse(init.body) as { verb?: string; target_key?: string; container_key?: string; actor_id?: string; actor_x?: number; actor_y?: number; actor_z?: number } : {};
    const key = body.verb === "put" ? body.container_key : body.target_key;
    const fixture = fixturePositions.get(String(key));
    const position = ((body.verb === "put" || body.verb === "take") && fixture) ||
      ([body.actor_x, body.actor_y, body.actor_z].every(Number.isInteger)
        ? { x: Number(body.actor_x), y: Number(body.actor_y), z: Number(body.actor_z) } : undefined);
    if (route === "/api/world/objects/interact" && body.actor_id && position) {
      // Legacy fixtures authored actor coordinates in requests. Seed the persisted
      // authoritative avatar instead; request coordinates no longer grant movement.
      await stopServer();
      const db = openStateDatabaseRuntime(path.join(dataDir, "world.sqlite"));
      const row = db.prepare("SELECT json FROM records WHERE name='characters.json'").get();
      const chars = JSON.parse(String(row?.json || "[]")) as Array<{ character_id: string; user_id: string; progress: { position: { x: number; y: number; z: number } } }>;
      const character = chars.find(c => c.character_id === body.actor_id) || (chars.length === 1 && chars[0].user_id === body.actor_id ? chars[0] : undefined);
      if (character) character.progress.position = position;
      db.prepare("UPDATE records SET json=? WHERE name='characters.json'").run(JSON.stringify(chars));
      db.close();
      await startServer();
    }
    const result = await rawJsonFetch(apiBase, route, init);
    if (Array.isArray(result.body?.objects)) for (const row of result.body.objects) {
      if (row && typeof row === "object" && row.object_key && coordUseOfStatus(row.status) === 0) {
        fixturePositions.set(String(row.object_key), { x: Number(row.x), y: Number(row.y), z: Number(row.z) });
      }
    }
    return result;
  }

  try {
    await startServer();

    const runtimeContract = await jsonFetch(baseUrl, "/api/runtime/contract", {
      method: "GET"
    });
    assert.equal(runtimeContract.status, 200);
    assert.equal(runtimeContract.body?.runtime_contract?.default_profile, "canonical_strict");
    assert.deepEqual(runtimeContract.body?.runtime_contract?.profiles, ["canonical_plus", "canonical_strict"]);
    assert.equal(runtimeContract.body?.runtime_contract?.extension_header_format, "comma-separated ids or 'none'");

    const unknownLogin = await rawJsonFetch(baseUrl, "/api/auth/login", jsonPost(null, {
      username: "avatar",
      password: "quest123"
    }));
    assert.equal(unknownLogin.status, 401, "plain login must not create an account");
    const login = await jsonFetch(baseUrl, "/api/auth/login", jsonPost(null, {
      username: "avatar",
      password: "quest123",
      create: true
    }));
    assert.equal(login.status, 200);
    assert.equal((await rawJsonFetch(baseUrl, "/api/auth/login", jsonPost(null, {
      username: "avatar",
      password: "quest123",
      create: true
    }))).status, 409, "creating an existing username is refused");
    assert.ok(login.body?.token);
    const token = login.body.token;
    const accountUserId = String(login.body?.user?.user_id || "");
    assert.ok(accountUserId, "login should expose account user id");
    const runtimeHeaders = {
      "x-vm-runtime-profile": "canonical_plus",
      "x-vm-runtime-extensions": "quest_system,housing"
    };
    const authHeaders = {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
      ...runtimeHeaders
    };

    const badLogin = await jsonFetch(baseUrl, "/api/auth/login", jsonPost(null, {
      username: "avatar",
      password: "wrong"
    }));
    assert.equal(badLogin.status, 401);

    const recoveredUnverified = await jsonFetch(baseUrl, "/api/auth/recover-password?username=avatar&email=avatar@example.com", {
      method: "GET"
    });
    assert.equal(recoveredUnverified.status, 403);

    const setEmail = await jsonFetch(baseUrl, "/api/auth/set-email", jsonPost(authHeaders, {
      email: "avatar@example.com"
    }));
    assert.equal(setEmail.status, 200);
    assert.equal(setEmail.body?.user?.email, "avatar@example.com");
    assert.equal(setEmail.body?.user?.email_verified, false);

    const worldObjects = await jsonFetch(baseUrl, "/api/world/objects?x=307&y=347&z=0&radius=0&limit=32", {
      method: "GET",
      headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
    });
    assert.equal(worldObjects.status, 200);
    assert.ok(worldObjects.body?.meta);
    assert.equal(worldObjects.body?.runtime_contract?.profile, "canonical_plus");
    assert.deepEqual(worldObjects.body?.runtime_contract?.extensions, ["housing", "quest_system"]);
    assert.ok(Array.isArray(worldObjects.body?.objects));
    assert.ok(Number.isInteger(worldObjects.body?.meta?.active_count));
    if (worldObjects.body.objects.length > 0) {
      const first = worldObjects.body.objects[0];
      assert.ok(Number.isInteger(Number(first.legacy_order)));
      assert.ok(Number.isInteger(Number(first.assoc_child_count)));
      assert.ok(Number.isInteger(Number(first.assoc_child_0010_count)));
    }

    const worldObjectsDefaultContract = await jsonFetch(baseUrl, "/api/world/objects?x=307&y=347&z=0&radius=0&limit=8", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(worldObjectsDefaultContract.status, 200);
    assert.equal(worldObjectsDefaultContract.body?.runtime_contract?.profile, "canonical_strict");
    assert.deepEqual(worldObjectsDefaultContract.body?.runtime_contract?.extensions, []);

    const worldObjectsSweep = await jsonFetch(baseUrl, "/api/world/objects?x=300&y=353&z=0&radius=12&limit=4096&projection=footprint&include_footprint=1", {
      method: "GET",
      headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
    });
    assert.equal(worldObjectsSweep.status, 200);
    assert.ok(Array.isArray(worldObjectsSweep.body?.objects));
    const sweep = worldObjectsSweep.body.objects;
    for (let i = 1; i < sweep.length; i += 1) {
      const prev = sweep[i - 1];
      const cur = sweep[i];
      assert.ok(
        compareLegacyWorldObjectOrder(prev, cur) <= 0,
        `world object order regression at index ${i - 1}->${i}: ${prev.object_key} then ${cur.object_key}`
      );
    }

    const roomHotspotFixtures = loadRoomHotspotFixtures();
    for (const fixture of roomHotspotFixtures) {
      const cx = Number(fixture?.center?.x) | 0;
      const cy = Number(fixture?.center?.y) | 0;
      const cz = Number(fixture?.center?.z) | 0;
      const radius = Number(fixture?.radius) | 0;
      const sample = await jsonFetch(baseUrl, `/api/world/objects?x=${cx}&y=${cy}&z=${cz}&radius=${radius}&limit=4096`, {
        method: "GET",
        headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
      });
      assert.equal(sample.status, 200, `fixture ${fixture.id}: sample query failed`);
      const objects = Array.isArray(sample.body?.objects) ? sample.body.objects : [];
      for (const req of (fixture.must_include || [])) {
        const found = objects.some((o) => objectMatchesExpectation(o, req));
        assert.equal(
          found,
          true,
          `fixture ${fixture.id}: missing required object ${req.label || `${req.type}@${req.x},${req.y},${req.z}`}`
        );
      }
      for (const deny of (fixture.must_exclude || [])) {
        const found = objects.some((o) => objectMatchesExpectation(o, deny));
        assert.equal(
          found,
          false,
          `fixture ${fixture.id}: forbidden object present ${deny.label || `${deny.type}@${deny.x},${deny.y},${deny.z}`}`
        );
      }
    }

    const anchorSample = await jsonFetch(baseUrl, "/api/world/objects?x=298&y=355&z=0&radius=0&limit=64&projection=anchor", {
      method: "GET",
      headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
    });
    const footprintSample = await jsonFetch(baseUrl, "/api/world/objects?x=298&y=355&z=0&radius=0&limit=64&projection=footprint", {
      method: "GET",
      headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
    });
    assert.equal(anchorSample.status, 200);
    assert.equal(footprintSample.status, 200);
    assert.ok(
      (footprintSample.body?.objects || []).length >= (anchorSample.body?.objects || []).length,
      "footprint projection should include at least anchor projection results at same cell/radius"
    );

    const limitRunA = await jsonFetch(baseUrl, "/api/world/objects?x=300&y=353&z=0&radius=12&limit=5&projection=anchor", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    const limitRunB = await jsonFetch(baseUrl, "/api/world/objects?x=300&y=353&z=0&radius=12&limit=5&projection=anchor", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(limitRunA.status, 200);
    assert.equal(limitRunB.status, 200);
    const limitObjectsA = Array.isArray(limitRunA.body?.objects) ? limitRunA.body.objects as ContractWorldObjectRow[] : [];
    const limitObjectsB = Array.isArray(limitRunB.body?.objects) ? limitRunB.body.objects as ContractWorldObjectRow[] : [];
    const keysA = limitObjectsA.map((o) => String(o.object_key || ""));
    const keysB = limitObjectsB.map((o) => String(o.object_key || ""));
    assert.deepEqual(keysA, keysB, "limited world object query must be deterministic across repeated calls");

    const lifecycleObjects = await jsonFetch(baseUrl, "/api/world/objects?x=300&y=353&z=0&radius=12&limit=4096", {
      method: "GET",
      headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
    });
    assert.equal(lifecycleObjects.status, 200);
    assert.ok(Array.isArray(lifecycleObjects.body?.objects));
    const typeWeights = loadTypeWeightMap(RUNTIME_DIR);
    const targets = lifecycleObjects.body.objects.filter((o) => (
      coordUseOfStatus(o.status) === OBJ_COORD_USE_LOCXYZ
      && canTakeWorldObject(o, typeWeights)
    ));
    assert.ok(targets.length >= 3, "need at least three LOCXYZ objects for interaction lifecycle contract test");
    const targetKey = String(targets[0].object_key || "");
    const containerKey = String(targets[1].object_key || "");
    const accountAliasTargetKey = String(targets[2].object_key || "");
    assert.ok(targetKey && containerKey && targetKey !== containerKey, "target/container keys must be distinct");
    assert.ok(accountAliasTargetKey && accountAliasTargetKey !== targetKey && accountAliasTargetKey !== containerKey, "account alias target key must be distinct");
    const actorX = Number(targets[0].x) | 0;
    const actorY = Number(targets[0].y) | 0;
    const actorZ = Number(targets[0].z) | 0;

    const aliasCharacter = await jsonFetch(baseUrl, "/api/characters", jsonPost(authHeaders, {
      name: "AccountAliasDrop"
    }));
    assert.equal(aliasCharacter.status, 201);
    const aliasCharacterId = String(aliasCharacter.body?.character_id || "");
    assert.ok(aliasCharacterId, "account alias drop test needs a real character id");

    // Real two-account boundary checks deliberately bypass fixture position setup.
    const otherLogin = await rawJsonFetch(baseUrl, "/api/auth/login", jsonPost(null, { username: "other-avatar", password: "other-password", create: true }));
    const otherHeaders = { "content-type": "application/json", authorization: `Bearer ${otherLogin.body?.token}` };
    const otherCreated = await rawJsonFetch(baseUrl, "/api/characters", jsonPost(otherHeaders, { name: "Other Avatar" }));
    const otherCharacterId = String(otherCreated.body?.character_id || "");
    assert.ok(otherCharacterId);
    // Real castle regression: browser-only door state previously caused server snapback.
    async function placeDoorTestActor(x: number, y: number, actorId = aliasCharacterId, z = 0): Promise<void> {
      await stopServer();
      const db = openStateDatabaseRuntime(path.join(dataDir, "world.sqlite"));
      const row = db.prepare("SELECT json FROM records WHERE name='characters.json'").get();
      const characters = JSON.parse(String(row?.json)) as Array<{ character_id: string; progress: { position: { x: number; y: number; z: number }; movement_seq: number } }>;
      const actor = characters.find(c => c.character_id === actorId);
      assert.ok(actor);
      actor.progress.position = { x, y, z };
      actor.progress.movement_seq = 0;
      db.prepare("UPDATE records SET json=? WHERE name='characters.json'").run(JSON.stringify(characters));
      db.close();
      await startServer();
    }
    const doors = [
      { key: "a12i18b", x: 311, y: 360, dx: 1, dy: 0, closed: 7, opened: 3 },
      { key: "a12i187", x: 303, y: 360, dx: -1, dy: 0, closed: 7, opened: 3 },
      { key: "a12i1c2", x: 307, y: 363, dx: 0, dy: 1, closed: 5, opened: 1 }
    ];
    for (const door of doors) {
      await placeDoorTestActor(door.x - door.dx, door.y - door.dy);
      const command = { actor_id: aliasCharacterId, target_key: door.key, open: true, request_id: `door-open-${door.key}` };
      const forged = await rawJsonFetch(baseUrl, "/api/world/doors/state", jsonPost(otherHeaders, command));
      assert.equal(forged.status, 403, "another account cannot operate this avatar");
      const distant = await rawJsonFetch(baseUrl, "/api/world/doors/state", jsonPost(otherHeaders, { ...command, actor_id: otherCharacterId, actor_x: door.x, actor_y: door.y }));
      assert.equal(distant.status, 409, "client-supplied position cannot bypass range");
      const blocked = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(authHeaders, { actor_id: aliasCharacterId, seq: 1, dx: door.dx, dy: door.dy }));
      assert.deepEqual(blocked.body?.progress?.position, { x: door.x - door.dx, y: door.y - door.dy, z: 0 }, "closed door blocks passage");
      const opened = await rawJsonFetch(baseUrl, "/api/world/doors/state", jsonPost(authHeaders, command));
      assert.equal(opened.status, 200, JSON.stringify(opened.body));
      assert.equal(Number(opened.body?.target?.frame), door.opened);
      assert.equal(Number(opened.body?.target?.source_index) >= 0, true, "projection retains baseline identity");
      const replay = await rawJsonFetch(baseUrl, "/api/world/doors/state", jsonPost(authHeaders, command));
      assert.deepEqual(replay.body, opened.body, "retry must replay receipt without toggling door");
      const conflict = await rawJsonFetch(baseUrl, "/api/world/doors/state", jsonPost(authHeaders, { ...command, open: false }));
      assert.equal(conflict.status, 409);
      await stopServer(); await startServer();
      const clock = await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } });
      assert.ok(Array.isArray(clock.body?.door_states));
      assert.equal(Number(clock.body.door_states.find((obj: ContractWorldObjectRow) => obj.object_key === door.key)?.frame), door.opened, "door frame survives restart and reaches clients");
      if (door.x === 311) {
        await placeDoorTestActor(310, 360, otherCharacterId);
        const observerClock = await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...otherHeaders, "x-vm-character-id": otherCharacterId } });
        assert.ok(Array.isArray(observerClock.body?.door_states));
        assert.equal(Number(observerClock.body.door_states.find((obj: ContractWorldObjectRow) => obj.object_key === door.key)?.frame), door.opened, "another nearby account must see the shared open door");
        await placeDoorTestActor(307, 352, otherCharacterId);
      }
      const firstAskedAt = Date.now();
      for (let seq = 2; seq <= 3; seq++) {
        const step = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(authHeaders, { actor_id: aliasCharacterId, seq, dx: door.dx, dy: door.dy }));
        assert.equal(step.status, 200);
        // Movement points: five a step at DEXTE 21 is 119ms of a 500ms round; the server holds the second step.
        if (seq === 3) assert.ok(Date.now() - firstAskedAt >= 119 - 40, "a step asked at once waits for the last to be paid for");
        assert.deepEqual(step.body?.progress?.position, { x: door.x + door.dx * (seq - 2), y: door.y + door.dy * (seq - 2), z: 0 }, "open castle entrance must allow passage despite decorative frame");
      }
      const closed = await rawJsonFetch(baseUrl, "/api/world/doors/state", jsonPost(authHeaders, { ...command, open: false, request_id: `door-close-${door.key}` }));
      assert.equal(closed.status, 200);
      assert.equal(Number(closed.body?.target?.frame), door.closed);
      const blockedReturn = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(authHeaders, { actor_id: aliasCharacterId, seq: 4, dx: -door.dx, dy: -door.dy }));
      assert.deepEqual(blockedReturn.body?.progress?.position, { x: door.x + door.dx, y: door.y + door.dy, z: 0 });
    }

    // Original Use handlers through sim-core (seg_27a1): light sources, door toggles, range, "Not now!".
    const useObject = (headers: Record<string, string>, targetKey: string, requestId: string, actorId = aliasCharacterId) =>
      rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(headers, { actor_id: actorId, target_key: targetKey, request_id: requestId }));
    await placeDoorTestActor(309, 357);
    const doused = await useObject(authHeaders, "a12i166", "use-fireplace-1");
    assert.equal(doused.status, 200, JSON.stringify(doused.body));
    assert.equal(doused.body?.message_text, "fireplace is doused.");
    assert.equal(Number(doused.body?.target?.frame), 2, "dousing clears bit 0 and keeps bit 1");
    assert.deepEqual((await useObject(authHeaders, "a12i166", "use-fireplace-1")).body, doused.body, "retry replays the receipt without toggling");
    assert.equal((await useObject(otherHeaders, "a12i166", "use-fireplace-forged")).status, 403, "another account cannot use with this avatar");
    const relit = await useObject(authHeaders, "a12i166", "use-fireplace-2");
    assert.equal(relit.body?.message_text, "fireplace is lit.");
    assert.equal(Number(relit.body?.target?.frame), 3);
    const lightClock = await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } });
    assert.ok(Array.isArray(lightClock.body?.door_states));
    assert.equal(Number(lightClock.body.door_states.find((obj: ContractWorldObjectRow) => obj.object_key === "a12i166")?.frame), 3, "light frames reach nearby clients");
    const distantBrazier = await useObject(authHeaders, "a12i079", "use-brazier-far");
    assert.equal(distantBrazier.status, 200);
    assert.equal(distantBrazier.body?.ok, false);
    assert.equal(distantBrazier.body?.message_text, "Out of range!");
    assert.equal(Number(distantBrazier.body?.target?.frame), 1, "out of range leaves the brazier lit");
    const doorframe = await useObject(authHeaders, "a12i18c", "use-doorframe");
    assert.equal(doorframe.status, 422);
    assert.equal(doorframe.body?.error?.code, "use_not_ported");

    // Opening a chest searches it and spills the contents onto its cell (C_27A1_2BBC, C_27A1_09A1).
    await placeDoorTestActor(297, 369);
    const chestOpened = await useObject(authHeaders, "a12i266", "use-chest-open");
    assert.equal(chestOpened.status, 200, JSON.stringify(chestOpened.body));
    assert.equal(chestOpened.body?.message_text, "opened!");
    assert.equal(chestOpened.body?.search, true);
    assert.equal(Number(chestOpened.body?.target?.frame), 0);
    const spilled = chestOpened.body?.found;
    assert.ok(Array.isArray(spilled));
    assert.deepEqual(spilled.map((obj: ContractWorldObjectRow) => obj.object_key), ["a12i267", "a12i268", "a12i269"], "FindInv order");
    for (const obj of spilled as ContractWorldObjectRow[]) {
      assert.deepEqual([obj.x, obj.y, obj.z, obj.holder_kind, Number(obj.status) & 0x18], [296, 369, 0, "none", 0]);
    }
    await placeDoorTestActor(297, 369); // restarts the server
    const chestCell = await rawJsonFetch(baseUrl, "/api/world/objects?x=296&y=369&z=0&radius=0&limit=32", { headers: authHeaders });
    assert.ok(Array.isArray(chestCell.body?.objects));
    const cellKeys = chestCell.body.objects.map((obj: ContractWorldObjectRow) => obj.object_key);
    for (const key of ["a12i266", "a12i267", "a12i268", "a12i269"]) assert.ok(cellKeys.includes(key), `${key} stays on the chest's cell`);
    const chestClosed = await useObject(authHeaders, "a12i266", "use-chest-close");
    assert.equal(chestClosed.body?.message_text, "closed!");
    assert.equal(chestClosed.body?.search, false);
    const chestEmpty = await useObject(authHeaders, "a12i266", "use-chest-reopen");
    assert.equal(chestEmpty.body?.search, true);
    assert.deepEqual(chestEmpty.body?.found, [], "an emptied chest finds nothing");
    // Barrels open silently and search too.
    await placeDoorTestActor(319, 351);
    const barrel = await useObject(authHeaders, "a12i0a8", "use-barrel-open");
    assert.equal(barrel.status, 200, JSON.stringify(barrel.body));
    assert.equal(barrel.body?.message_text, "");
    assert.equal(Number(barrel.body?.target?.frame), 0);
    assert.ok(Array.isArray(barrel.body?.found));
    assert.deepEqual(barrel.body.found.map((obj: ContractWorldObjectRow) => obj.object_key), ["a12i0a9"]);
    const barrelAgain = await useObject(authHeaders, "a12i0a8", "use-barrel-again");
    assert.equal(barrelAgain.body?.message_text, "Not usable");
    assert.deepEqual(barrelAgain.body?.found, []);
    // Food is eaten (C_27A1_5F43): one is used up, and the last of it is deleted.
    await placeDoorTestActor(297, 355);
    const eaten = await useObject(authHeaders, "a12i10b", "eat-on-map");
    assert.equal(eaten.status, 200, JSON.stringify(eaten.body));
    assert.equal(eaten.body?.message_text, "You eat the food.");
    assert.deepEqual([eaten.body?.consumed, eaten.body?.used_up, eaten.body?.changed], [true, true, true]);
    assert.deepEqual((await useObject(authHeaders, "a12i10b", "eat-on-map")).body, eaten.body, "retry replays without eating again");
    assert.equal((await useObject(authHeaders, "a12i10b", "eat-again")).status, 404, "nothing is left to eat");
    const eatenCell = await rawJsonFetch(baseUrl, "/api/world/objects?x=298&y=354&z=0&radius=0&limit=32", { headers: authHeaders });
    assert.ok(!(eatenCell.body?.objects as unknown as ContractWorldObjectRow[]).some((obj) => obj.object_key === "a12i10b"));
    await placeDoorTestActor(312, 353);
    const meatTaken = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, { verb: "take", target_key: "a12i0f4", actor_id: aliasCharacterId }));
    assert.equal(meatTaken.status, 200, JSON.stringify(meatTaken.body));
    const heldMeat = String(meatTaken.body?.target?.object_key || "");
    await placeDoorTestActor(330, 380);
    const eatenHeld = await useObject(authHeaders, heldMeat, "eat-carried");
    assert.equal(eatenHeld.body?.message_text, "You eat the food.", "carried food is eaten anywhere");
    assert.equal(eatenHeld.body?.used_up, true);
    // Household handlers run on the server: a drink (C_27A1_4E6F) and a beehive without a jar (C_27A1_37D3).
    await placeDoorTestActor(296, 355);
    const drunk = await useObject(authHeaders, "a12i107", "drink-on-map");
    assert.equal(drunk.status, 200, JSON.stringify(drunk.body));
    assert.equal(drunk.body?.message, 17);
    assert.equal(drunk.body?.message_text, "You drink it.");
    assert.deepEqual([drunk.body?.used_up, drunk.body?.changed], [true, true]);
    assert.deepEqual((await useObject(authHeaders, "a12i107", "drink-on-map")).body, drunk.body, "retry replays without drinking again");
    assert.equal((await useObject(authHeaders, "a12i107", "drink-again")).status, 404);
    await placeDoorTestActor(166, 221);
    const hive = await useObject(authHeaders, "a09i22b", "hive-no-jar");
    assert.equal(hive.status, 200, JSON.stringify(hive.body));
    assert.equal(hive.body?.message_text, "You need a honey jar.");
    assert.deepEqual([hive.body?.changed, hive.body?.inventory_changed], [false, false]);
    await placeDoorTestActor(166, 225);
    assert.equal((await useObject(authHeaders, "a09i22b", "hive-far")).body?.message_text, "Out of range!");
    // Fishing (C_27A1_4D46) looks only NW, under and SE of the actor.
    await placeDoorTestActor(607, 292);
    assert.equal((await useObject(authHeaders, "a14i010", "fish-indoors")).body?.message_text, "You need to stand next to water.");
    const poleTaken = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, { verb: "take", target_key: "a14i010", actor_id: aliasCharacterId }));
    assert.equal(poleTaken.status, 200, JSON.stringify(poleTaken.body));
    const pole = String(poleTaken.body?.target?.object_key || "");
    await placeDoorTestActor(329, 377);
    const fishEast = await useObject(authHeaders, pole, "fish-east");
    assert.equal(fishEast.body?.message_text, "You need to stand next to water.", "water due east is missed, as in the original");
    await placeDoorTestActor(331, 380);
    // The test clock runs a game minute per tick, so the hour can turn between calls.
    const gameHour = async () => Number((await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } })).body?.time_h);
    let catchTry = 0;
    let hourAtCatch = await gameHour();
    let fished = await useObject(authHeaders, pole, `fish-try-${catchTry}`);
    while (String(fished.body?.message_text) === "Didn't get a fish." && catchTry < 60) {
      hourAtCatch = await gameHour();
      fished = await useObject(authHeaders, pole, `fish-try-${++catchTry}`);
    }
    assert.equal(fished.body?.message_text, "Got it!", JSON.stringify(fished.body));
    assert.equal(fished.body?.inventory_changed, true);
    const fishedAgain = await useObject(authHeaders, pole, "fish-again");
    if (hourAtCatch === await gameHour()) assert.equal(fishedAgain.body?.message_text, "Didn't get a fish.", "one fish an hour");
    // Passthroughs (C_27A1_5DF2) slide aside and back, unless someone stands where they close.
    await placeDoorTestActor(325, 400);
    const objectsRevision = async () => (await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } })).body?.world_objects_revision;
    const revisionBefore = await objectsRevision();
    const windAt = async () => (await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } })).body?.wind_dir;
    const surfaceWind = Number(await windAt());
    assert.ok(Number.isInteger(surfaceWind) && surfaceWind >= -1 && surfaceWind <= 7, `the clock reports the wind: ${surfaceWind}`);
    const slid = await useObject(authHeaders, "a1ai0e5", "pass-open");
    assert.notEqual(await objectsRevision(), revisionBefore, "clients learn that nearby objects changed");
    assert.equal(slid.status, 200, JSON.stringify(slid.body));
    assert.equal(slid.body?.message_text, "Open the passthrough.");
    assert.deepEqual([Number(slid.body?.target?.x), Number(slid.body?.target?.y), Number(slid.body?.target?.frame)], [325, 398, 2]);
    assert.equal((await useObject(authHeaders, "a1ai0e5", "pass-too-far")).body?.message_text, "Out of range!", "it slid out of reach");
    await placeDoorTestActor(326, 399);
    const slidBack = await useObject(authHeaders, "a1ai0e5", "pass-close");
    assert.equal(slidBack.body?.message_text, "Close the passthrough.");
    assert.deepEqual([Number(slidBack.body?.target?.y), Number(slidBack.body?.target?.frame)], [399, 0]);
    await useObject(authHeaders, "a1ai0e5", "pass-reopen");
    await placeDoorTestActor(325, 399);
    const blockedPass = await useObject(authHeaders, "a1ai0e5", "pass-blocked");
    assert.deepEqual([blockedPass.body?.ok, blockedPass.body?.message_text, Number(blockedPass.body?.target?.y)], [false, "Not now!", 398], "the move and frame survive a restart");
    // A lever (C_27A1_4479) raises the portcullis at each marker of its quality, then lowers a new one.
    await placeDoorTestActor(303, 384);
    const raised = await useObject(authHeaders, "a12i357", "lever-raise");
    assert.equal(raised.status, 200, JSON.stringify(raised.body));
    assert.equal(raised.body?.message_text, "Switch the lever, you hear a noise.");
    assert.ok((raised.body?.removed as unknown as string[]).includes("a1ai003"), JSON.stringify(raised.body));
    assert.deepEqual((await useObject(authHeaders, "a12i357", "lever-raise")).body, raised.body, "retry replays the receipt");
    const lowered = await useObject(authHeaders, "a12i357", "lever-lower");
    assert.equal(lowered.body?.message_text, "Switch the lever, you hear a noise.");
    assert.equal(Number(lowered.body?.target?.frame), Number(raised.body?.target?.frame) ^ 1, "each pull flips the lever");
    const gates = lowered.body?.added as unknown as ContractWorldObjectRow[];
    assert.ok(gates.some((obj) => Number(obj.type) === 0x136 && Number(obj.x) === 307 && Number(obj.y) === 384 && Number(obj.frame) === 1), JSON.stringify(gates));
    // Castle British's crank (C_27A1_433D) lowers the drawbridge to the shore at y 390, then raises it again.
    await placeDoorTestActor(302, 383);
    const bridgeDown = await useObject(authHeaders, "a1ai001", "crank-lower");
    assert.equal(bridgeDown.status, 200, JSON.stringify(bridgeDown.body));
    assert.equal(bridgeDown.body?.message_text, "Open the drawbridge.");
    assert.ok((bridgeDown.body?.removed as unknown as string[]).includes("a1ai00c"));
    const deck = bridgeDown.body?.added as unknown as ContractWorldObjectRow[];
    assert.equal(deck.length, 35, "four rows over the water and the landing row, seven tiles each");
    assert.ok(deck.some((obj) => Number(obj.x) === 310 && Number(obj.y) === 390 && Number(obj.frame) === 2), JSON.stringify(deck));
    const raisedBridge = await useObject(authHeaders, "a1ai001", "crank-raise");
    assert.equal(raisedBridge.body?.message_text, "Close the drawbridge.");
    const raisedDeck = raisedBridge.body?.added as unknown as ContractWorldObjectRow[];
    assert.deepEqual(raisedDeck.map((obj) => [Number(obj.x), Number(obj.y), Number(obj.frame)]),
      [[303, 385, 6], ...[304, 305, 306, 307, 308, 309].map((x) => [x, 385, 7]), [310, 385, 8]]);
    // Castle British's fountain (C_27A1_4E9B) asks first, then grants food one wish in five.
    const wishAt = (wish: string | undefined, requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use",
      jsonPost(authHeaders, { actor_id: aliasCharacterId, target_key: "a12i2fe", request_id: requestId, ...(wish === undefined ? {} : { wish }) }));
    await placeDoorTestActor(304, 381);
    assert.equal((await wishAt(undefined, "wish-far")).body?.message_text, "Out of range!", "no prompt from afar");
    await placeDoorTestActor(304, 379);
    const asked = await wishAt(undefined, "wish-ask");
    assert.equal(asked.status, 200, JSON.stringify(asked.body));
    assert.deepEqual([asked.body?.message_text, asked.body?.prompt, asked.body?.changed], ["Make a wish?", "wish", false]);
    const unknownWish = await wishAt("gold", "wish-gold");
    assert.deepEqual([unknownWish.body?.message_text, unknownWish.body?.prompt, unknownWish.body?.inventory_changed], ["No effect", undefined, false]);
    let wishTry = 0;
    let granted = await wishAt("fOOD", `wish-food-${wishTry}`);
    while (String(granted.body?.message_text) === "Failed" && wishTry < 80) granted = await wishAt("fOOD", `wish-food-${++wishTry}`);
    assert.deepEqual([granted.body?.message_text, granted.body?.inventory_changed], ["You got food.", true], JSON.stringify(granted.body));

    // Ready (C_155D_144B) and Unready (C_155D_1738), then a readied shovel digs (C_27A1_4FC6).
    const readyObject = (targetKey: string, ready: unknown, requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/ready",
      jsonPost(authHeaders, { actor_id: aliasCharacterId, target_key: targetKey, request_id: requestId, ready }));
    const digWith = (toolKey: string, requestId: string, direction?: number) => rawJsonFetch(baseUrl, "/api/world/objects/use",
      jsonPost(authHeaders, { actor_id: aliasCharacterId, target_key: toolKey, request_id: requestId, ...(direction === undefined ? {} : { direction }) }));
    await placeDoorTestActor(346, 402);
    const shovelTaken = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, { verb: "take", target_key: "a1ai10d", actor_id: aliasCharacterId }));
    assert.equal(shovelTaken.status, 200, JSON.stringify(shovelTaken.body));
    const shovel = String(shovelTaken.body?.target?.object_key || "");
    assert.equal((await digWith(shovel, "dig-unreadied")).body?.message_text, "Not readied.");
    assert.equal((await readyObject(shovel, "yes", "ready-bad-flag")).status, 400);
    assert.equal((await readyObject(shovel, false, "unready-in-bag")).status, 404, "only a readied object can be unreadied");
    const readied = await readyObject(shovel, true, "ready-shovel");
    assert.equal(readied.status, 200, JSON.stringify(readied.body));
    assert.deepEqual([readied.body?.ok, readied.body?.message_text, readied.body?.inventory_changed], [true, "", true]);
    assert.deepEqual((await readyObject(shovel, true, "ready-shovel")).body, readied.body, "retry replays the receipt");
    assert.equal((await readyObject(shovel, true, "ready-again")).status, 404, "a readied object is no longer in the bag");
    const digAsked = await digWith(shovel, "dig-asked");
    assert.deepEqual([digAsked.body?.message_text, digAsked.body?.prompt], ["Direction:", "direction"], `${digAsked.status} ${JSON.stringify(digAsked.body)}`);
    assert.equal((await digWith(shovel, "dig-bad-dir", 9)).status, 400);
    const dug = await digWith(shovel, "dig-east-1", 2);
    assert.equal(dug.status, 200, JSON.stringify(dug.body));
    assert.deepEqual([dug.body?.direction, dug.body?.message_text], ["East.", "No effect"], JSON.stringify(dug.body));
    const unreadied = await readyObject(shovel, false, "unready-shovel");
    assert.deepEqual([unreadied.body?.ok, unreadied.body?.message_text, unreadied.body?.inventory_changed], [true, "", true], JSON.stringify(unreadied.body));
    assert.equal((await digWith(shovel, "dig-after-unready")).body?.message_text, "Not readied.");

    // Use key / lockpick on a door or chest (C_27A1_2D8E with C_27A1_2A44 / C_27A1_2BBC).
    const useOn = (toolKey: string, targetKey: string, requestId: string, headers: Record<string, string> = authHeaders) =>
      rawJsonFetch(baseUrl, "/api/world/objects/use-on", jsonPost(headers, { actor_id: aliasCharacterId, tool_key: toolKey, target_key: targetKey, request_id: requestId }));
    await placeDoorTestActor(297, 356);
    const unlocked = await useOn("a12i139", "a12i15f", "key-unlock");
    assert.equal(unlocked.status, 200, JSON.stringify(unlocked.body));
    assert.equal(unlocked.body?.ok, true);
    assert.equal(unlocked.body?.message_text, "unlocked!");
    assert.equal(unlocked.body?.newline, true);
    assert.equal(Number(unlocked.body?.target?.frame), 7, "frame 11 ^ 0xc");
    assert.equal(unlocked.body?.tool_used_up, false);
    assert.deepEqual((await useOn("a12i139", "a12i15f", "key-unlock")).body, unlocked.body, "retry replays the receipt");
    assert.equal((await useOn("a12i139", "a12i15f", "key-forged", otherHeaders)).status, 403);
    const relocked = await useOn("a12i139", "a12i15f", "key-relock");
    assert.equal(relocked.body?.message_text, "locked!");
    assert.equal(Number(relocked.body?.target?.frame), 11);
    const keyClock = await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } });
    assert.equal(Array.isArray(keyClock.body?.console), true, "the clock carries the character's console log");
    assert.equal(Number((keyClock.body?.door_states as ContractWorldObjectRow[] | undefined)?.find((obj) => obj.object_key === "a12i15f")?.frame), 11, "lock frames reach nearby clients");
    const farLock = await useOn("a12i139", "a12i0c9", "key-far-door");
    assert.equal(farLock.status, 200);
    assert.equal(farLock.body?.ok, false);
    assert.equal(farLock.body?.message_text, "Out of range!");
    assert.equal(farLock.body?.newline, false);
    const notLockable = await useOn("a12i139", "a12i139", "key-on-itself");
    assert.equal(notLockable.body?.message_text, "No effect");
    assert.equal(notLockable.body?.newline, false, "a target that takes no key prints without the blank line");
    const notKey = await useOn("a12i15f", "a12i139", "door-as-tool");
    assert.equal(notKey.status, 400);
    assert.equal(notKey.body?.error?.code, "use_not_key");
    assert.equal((await useOn("missing-object", "a12i15f", "key-missing")).status, 404);
    await placeDoorTestActor(300, 356);
    const farKey = await useOn("a12i139", "a12i15f", "key-out-of-reach");
    assert.equal(farKey.body?.stage, "tool", "the tool's own reach is checked before asking On");
    assert.equal(farKey.body?.message_text, "Out of range!");
    assert.equal(Number(farKey.body?.target?.frame), 11);
    // A lockpick fits only quality-0 locks and breaks on OSI_rand(1,30) < (45 - dex) / 2.
    await placeDoorTestActor(351, 402);
    const picked = await useOn("a1ai13a", "a1ai111", "pick-chest");
    assert.equal(picked.status, 200, JSON.stringify(picked.body));
    assert.equal(picked.body?.message_text, "locked!", "the seeded roll of 16 keeps the pick whole");
    assert.equal(Number(picked.body?.target?.frame), 2);
    assert.equal(picked.body?.tool_used_up, false);
    const pickTaken = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, { verb: "take", target_key: "a1ai13a", actor_id: aliasCharacterId }));
    assert.equal(pickTaken.status, 200, JSON.stringify(pickTaken.body));
    const heldPick = String(pickTaken.body?.target?.object_key || "");
    // A carried pick opens the trapped chest by the castle (C_27A1_28A3 springs instead of "opened!").
    await placeDoorTestActor(294, 351);
    const trapUnlocked = await useOn(heldPick, "a12i0b5", "pick-trapped-chest");
    assert.equal(trapUnlocked.body?.message_text, "unlocked!", JSON.stringify(trapUnlocked.body));
    const sprung = await useObject(authHeaders, "a12i0b5", "open-trapped-chest");
    assert.equal(sprung.status, 200, JSON.stringify(sprung.body));
    assert.equal(sprung.body?.message_text, "", "the trap replaces opened!");
    assert.equal(Number(sprung.body?.target?.frame), 0, "the chest still opens");
    const trap = sprung.body?.trap as { kind?: string; hits?: Array<{ character_id: string; damage: number; hp: number; severity: string; name: string }> } | undefined;
    assert.equal(trap?.kind, "bomb");
    const ownHit = trap?.hits?.find((hit) => hit.character_id === aliasCharacterId);
    assert.ok(ownHit, "the explosion reaches the character beside the chest");
    assert.deepEqual([ownHit.damage, ownHit.hp], [13, 126]);
    assert.equal(ownHit.severity, `${ownHit.name} lightly wounded.`, "126 * 4 / 180 is 2");
    assert.equal(sprung.body?.search, true);
    assert.ok(Array.isArray(sprung.body?.found));
    assert.ok(!(sprung.body.found as ContractWorldObjectRow[]).some((obj) => obj.object_key === "a12i0b6"), "the trap is gone, not spilled");
    await placeDoorTestActor(294, 351); // restarts: the damage and the deleted trap persist
    const reopened = await useObject(authHeaders, "a12i0b5", "close-trapped-chest");
    assert.equal(reopened.body?.message_text, "closed!");
    const reopenedAgain = await useObject(authHeaders, "a12i0b5", "reopen-disarmed-chest");
    assert.equal(reopenedAgain.body?.message_text, "opened!", "a sprung trap does not spring again");
    assert.equal(reopenedAgain.body?.trap, null);
    // The pick's take is an interaction: start the checkpoint chain below from the baseline again.
    assert.equal((await rawJsonFetch(baseUrl, "/api/world/objects/reset", jsonPost(authHeaders, {}))).status, 200);

    // Look (C_27A1_0C67): total weight, readable book qualities and the search, which spills contents.
    const lookObject = (targetKey: string, requestId: string) =>
      rawJsonFetch(baseUrl, "/api/world/objects/look", jsonPost(authHeaders, { actor_id: aliasCharacterId, target_key: targetKey, request_id: requestId }));
    await placeDoorTestActor(298, 366);
    const reagentKeys = ["a12i21a", "a12i21b", "a12i21c", "a12i21d", "a12i21e", "a12i21f", "a12i220", "a12i221"];
    const lookedAt = await lookObject("a12i219", "look-reagents-1");
    assert.equal(lookedAt.status, 200, JSON.stringify(lookedAt.body));
    assert.equal(lookedAt.body?.weight, 10, "its own 2 plus eight reagents weighing a tenth each");
    assert.equal(lookedAt.body?.readable, null);
    assert.equal(lookedAt.body?.changed, true);
    assert.equal(lookedAt.body?.search?.secret_door, false);
    assert.ok(Array.isArray(lookedAt.body?.search?.found));
    assert.deepEqual(lookedAt.body.search.found.map((obj: ContractWorldObjectRow) => obj.object_key), reagentKeys, "FindInv order");
    for (const obj of lookedAt.body.search.found as ContractWorldObjectRow[]) {
      assert.deepEqual([obj.x, obj.y, obj.z, obj.holder_kind], [297, 367, 0, "none"]);
    }
    assert.deepEqual((await lookObject("a12i219", "look-reagents-1")).body, lookedAt.body, "retry replays the receipt");
    const lookedAgain = await lookObject("a12i219", "look-reagents-2");
    assert.equal(lookedAgain.body?.weight, 2, "spilled contents no longer weigh");
    assert.deepEqual(lookedAgain.body?.search?.found, []);
    assert.equal(lookedAgain.body?.changed, false);
    const sign = await lookObject("a12i0cc", "look-sign");
    assert.deepEqual(sign.body?.readable, [99], "signs read from any distance");
    assert.equal(sign.body?.search, null, "reading replaces the search");
    const farBook = await lookObject("a12i137", "look-far-book");
    assert.equal(farBook.body?.readable, null, "books on the map read only within reach");
    assert.equal(farBook.body?.search, null, "nothing out of reach is searched");
    assert.equal((await lookObject("missing-object", "look-missing")).status, 404);

    // A potion (C_27A1_3832) asks "On whom: ", then works on the character standing in the chosen cell.
    const nearCastle = await jsonFetch(baseUrl, "/api/world/objects?x=307&y=360&z=0&radius=48&limit=4096", {
      method: "GET", headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
    });
    const potionRow = (Array.isArray(nearCastle.body?.objects) ? nearCastle.body.objects as ContractWorldObjectRow[] : [])
      .find((obj) => (Number(obj.type) & 0x3ff) === 0x113 && Number(obj.z) === 0);
    assert.ok(potionRow, "a potion lies about Castle British");
    await placeDoorTestActor(Number(potionRow.x), Number(potionRow.y));
    const drinkWith = (potionKey: string, requestId: string, whom?: unknown) => rawJsonFetch(baseUrl, "/api/world/objects/use",
      jsonPost(authHeaders, { actor_id: aliasCharacterId, target_key: potionKey, request_id: requestId, ...(whom === undefined ? {} : { whom }) }));
    const potionTaken = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, { verb: "take", target_key: String(potionRow.object_key), actor_id: aliasCharacterId }));
    assert.equal(potionTaken.status, 200, JSON.stringify(potionTaken.body));
    const potion = String(potionTaken.body?.target?.object_key || "");
    const whomAsked = await drinkWith(potion, "potion-asked");
    assert.deepEqual([whomAsked.body?.message_text, whomAsked.body?.prompt, whomAsked.body?.changed], ["On whom: ", "whom", false], JSON.stringify(whomAsked.body));
    const here = { x: Number(potionRow.x), y: Number(potionRow.y) };
    assert.equal((await drinkWith(potion, "potion-far", { x: here.x + 8, y: here.y })).status, 400, "beyond SelectRange 7");
    assert.equal((await drinkWith(potion, "potion-bad", "self")).status, 400);
    const noOne = await drinkWith(potion, "potion-no-one", { x: here.x + 7, y: here.y });
    assert.deepEqual([noOne.status, noOne.body?.whom, noOne.body?.consumed, noOne.body?.changed], [200, null, false, false], JSON.stringify(noOne.body));
    const potionDrunk = await drinkWith(potion, "potion-drunk", here);
    assert.equal(potionDrunk.status, 200, JSON.stringify(potionDrunk.body));
    const whom = potionDrunk.body?.whom as unknown as Record<string, unknown>;
    assert.deepEqual([whom?.character_id, potionDrunk.body?.consumed, potionDrunk.body?.inventory_changed], [aliasCharacterId, true, true], JSON.stringify(potionDrunk.body));
    if (Number(potionRow.frame) === 7) assert.deepEqual(potionDrunk.body?.lines, ["", "Done"]);
    assert.deepEqual((await drinkWith(potion, "potion-drunk", here)).body, potionDrunk.body, "retry replays the receipt");
    assert.equal((await drinkWith(potion, "potion-again", here)).status, 404, "the potion is gone");

    // Drop's "How many?" (C_27A1_13BE): part of a counted stack is split off where it lands; the rest stays held.
    const stackRow = (Array.isArray(nearCastle.body?.objects) ? nearCastle.body.objects as ContractWorldObjectRow[] : [])
      .find((obj) => Number(obj.z) === 0 && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ
        && canTakeWorldObject({ type: Number(obj.type) }, typeWeights) && (u6DropHowManyCountRuntime({ type: obj.type, amount: obj.amount, status: obj.status }) ?? 0) >= 3);
    assert.ok(stackRow, "a counted stack lies about Castle British");
    await placeDoorTestActor(Number(stackRow.x), Number(stackRow.y));
    const dropAt = { actor_id: aliasCharacterId, actor_x: Number(stackRow.x), actor_y: Number(stackRow.y), actor_z: 0 };
    const stackTaken = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, { verb: "take", target_key: String(stackRow.object_key), ...dropAt }));
    assert.equal(stackTaken.status, 200, JSON.stringify(stackTaken.body));
    const stackKey = String(stackTaken.body?.target?.object_key || "");
    const stackCount = Number(u6DropHowManyCountRuntime({ type: stackRow.type, amount: stackTaken.body?.target?.amount, status: 0x10 }));
    const dropCounted = (quantity: unknown) => rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, { verb: "drop", target_key: stackKey, quantity, ...dropAt }));
    for (const bad of [0, stackCount + 1, 1.5, "x"]) assert.equal((await dropCounted(bad)).status, 400, `bad quantity ${String(bad)}`);
    const partDropped = await dropCounted(1);
    assert.equal(partDropped.status, 200, JSON.stringify(partDropped.body));
    const expected = u6SplitStackAmountsRuntime(stackRow.type, stackTaken.body?.target?.amount, 1);
    assert.notEqual(String(partDropped.body?.target?.object_key), stackKey, "the part dropped is a new object");
    assert.equal(Number(partDropped.body?.target?.amount), expected.dropped);
    // The stack lies on an open container (OBJ_0BC), so the part dropped back on its cell goes inside it (C_27A1_00A9).
    assert.deepEqual([coordUseOfStatus(partDropped.body?.target?.status), String(partDropped.body?.target?.holder_kind)],
      [OBJ_COORD_USE_CONTAINED, "object"], JSON.stringify(partDropped.body?.target));
    const restDropped = await dropCounted(stackCount - 1);
    assert.equal(restDropped.status, 200, JSON.stringify(restDropped.body));
    assert.deepEqual([String(restDropped.body?.target?.object_key), Number(restDropped.body?.target?.amount)], [stackKey, expected.remaining], "all that is left moves whole");

    // Use on a torch (C_27A1_2FD1): lit and readied in a free hand, then dropping it readied burns it out (C_155D_1666).
    const surface = await jsonFetch(baseUrl, "/api/world/objects?z=0&limit=200000", {
      method: "GET", headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
    });
    const torchRow = (Array.isArray(surface.body?.objects) ? surface.body.objects as ContractWorldObjectRow[] : [])
      .find((obj) => (Number(obj.type) & 0x3ff) === 0x05a && Number(obj.z) === 0 && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ
        && !(Number(obj.status) & 0x80));
    assert.ok(torchRow, "an unlit torch lies on the surface");
    await placeDoorTestActor(Number(torchRow.x), Number(torchRow.y));
    const torchAt = { actor_id: aliasCharacterId, actor_x: Number(torchRow.x), actor_y: Number(torchRow.y), actor_z: 0 };
    const torchTaken = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, { verb: "take", target_key: String(torchRow.object_key), ...torchAt }));
    assert.equal(torchTaken.status, 200, JSON.stringify(torchTaken.body));
    const torchKey = String(torchTaken.body?.target?.object_key || "");
    const torchCount = Number(torchTaken.body?.target?.amount) & 0xff;
    const lit = await useObject(authHeaders, torchKey, "torch-lit");
    assert.equal(lit.status, 200, JSON.stringify(lit.body));
    assert.deepEqual([lit.body?.message_text, lit.body?.inventory_changed, lit.body?.changed], ["Torch is lit.", true, true], JSON.stringify(lit.body));
    const litTorch = lit.body?.torch as unknown as ContractWorldObjectRow;
    assert.deepEqual([Number(litTorch?.frame), Number(litTorch?.status) & 0x98, Number(litTorch?.amount) & 0xff], [1, 0x98, 200], "lit, readied, 200 minutes");
    assert.equal(String(litTorch?.object_key) === torchKey, torchCount <= 1, "a stack splits one torch off");
    assert.deepEqual((await useObject(authHeaders, torchKey, "torch-lit")).body, lit.body, "retry replays the receipt");
    const burnedOut = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, { verb: "drop", target_key: String(litTorch?.object_key), ...torchAt }));
    assert.deepEqual([burnedOut.status, burnedOut.body?.burned_out, burnedOut.body?.message_text], [200, true, "A torch burned out."], JSON.stringify(burnedOut.body));
    assert.equal((await useObject(authHeaders, String(litTorch?.object_key), "torch-gone")).status, 404, "the torch is gone");

    // Drop (C_27A1_14DA): a breakable thrown more than a step breaks; one set on an open container goes inside.
    const surfaceRows = Array.isArray(surface.body?.objects) ? surface.body.objects as ContractWorldObjectRow[] : [];
    const breakables = surfaceRows.filter((obj) => isU6BreakableTypeRuntime(obj.type) && Number(obj.z) === 0
      && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && u6QuanTypeRuntime(obj.type) === 0
      && canTakeWorldObject({ type: Number(obj.type) }, typeWeights));
    assert.ok(breakables.length >= 2, "two breakables lie on the surface");
    const takeAt = async (row: ContractWorldObjectRow) => {
      await placeDoorTestActor(Number(row.x), Number(row.y));
      const taken = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "take", target_key: String(row.object_key), actor_id: aliasCharacterId, actor_x: Number(row.x), actor_y: Number(row.y), actor_z: 0
      }));
      assert.equal(taken.status, 200, JSON.stringify(taken.body));
      return String(taken.body?.target?.object_key || "");
    };
    const thrownKey = await takeAt(breakables[0]);
    let thrown: Awaited<ReturnType<typeof rawJsonFetch>> | null = null;
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2]]) {
      const attempt = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "drop", target_key: thrownKey, actor_id: aliasCharacterId,
        drop_x: Number(breakables[0].x) + dx, drop_y: Number(breakables[0].y) + dy, drop_z: 0
      }));
      if (attempt.status === 200) { thrown = attempt; break; }
    }
    assert.ok(thrown, "somewhere two steps away takes the throw");
    const brokeObject = Number(breakables[0].type) & 0x3ff;
    assert.deepEqual([thrown.body?.broke, thrown.body?.message_text], [true, "It broke!"], JSON.stringify(thrown.body));
    if (brokeObject !== 0x1a1 && brokeObject !== 0x07b) {
      assert.equal((await useObject(authHeaders, thrownKey, "thrown-gone")).status, 404, "it is gone");
    }
    const container = surfaceRows.find((obj) => [0x063, 0x0bc, 0x0bf, 0x03e].includes(Number(obj.type) & 0x3ff)
      && Number(obj.z) === 0 && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ);
    assert.ok(container, "a container lies on the surface");
    const keptKey = await takeAt(breakables[1]);
    await placeDoorTestActor(Number(container.x), Number(container.y));
    const intoContainer = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
      verb: "drop", target_key: keptKey, actor_id: aliasCharacterId, drop_x: Number(container.x), drop_y: Number(container.y), drop_z: 0
    }));
    assert.equal(intoContainer.status, 200, JSON.stringify(intoContainer.body));
    if (String(intoContainer.body?.target?.holder_kind) === "object") {
      assert.deepEqual([coordUseOfStatus(intoContainer.body?.target?.status), intoContainer.body?.target?.holder_key],
        [OBJ_COORD_USE_CONTAINED, String(container.object_key)], "dropped into the container");
    } else {
      assert.equal(coordUseOfStatus(intoContainer.body?.target?.status), OBJ_COORD_USE_LOCXYZ, "a container on a surface does not take it");
    }
    // A rune (C_27A1_4B98): its mantra beside the shrine's moonstone takes the force field down and destroys the gargoyle eggs nearby.
    const justiceRune = surfaceRows.find((obj) => (Number(obj.type) & 0x3ff) === 0x0f5 && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ);
    assert.ok(justiceRune, "the rune of justice lies on the surface");
    const runeKey = await takeAt(justiceRune);
    const fieldAtShrine = () => surfaceRows.find((obj) => (Number(obj.type) & 0x3ff) === 0x033 && Number(obj.x) === 295 && Number(obj.y) === 39);
    assert.ok(fieldAtShrine(), "the Justice shrine's force field stands at 295,39");
    await placeDoorTestActor(295, 40);
    const useRune = (requestId: string, mantra?: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: runeKey, request_id: requestId, ...(mantra === undefined ? {} : { mantra })
    }));
    const mantraAsked = await useRune("rune-ask");
    assert.deepEqual([mantraAsked.status, mantraAsked.body?.prompt, mantraAsked.body?.message_text], [200, "mantra", "Mantra: "], JSON.stringify(mantraAsked.body));
    assert.equal((await useRune("rune-wrong", "Ahm")).body?.message_text, "Wrong mantra!");
    const chanted = await useRune("rune-right", "beh");
    assert.equal(chanted.body?.message_text, "Done", JSON.stringify(chanted.body));
    const cleared = (Array.isArray(chanted.body?.removed) ? chanted.body.removed : []) as ContractWorldObjectRow[];
    assert.ok(cleared.some((obj) => String(obj.object_key) === String(fieldAtShrine()?.object_key)), "the force field is gone");
    assert.ok(cleared.some((obj) => String(obj.object_key) === "a02i014"), "the gargoyle egg at 302,51 is gone");
    assert.equal((await useRune("rune-again", "Beh")).body?.message_text, "Done", "the moonstone is still there");
    await placeDoorTestActor(250, 100);
    assert.equal((await useRune("rune-away", "Beh")).body?.message_text, "No effect", "no moonstone beside the user");

    // A ladder (C_101C_089E): down from the surface the world folds by its 32-tile blocks into level 1.
    await placeDoorTestActor(930, 211);
    const climbed = await rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, { actor_id: aliasCharacterId, target_key: "a0fi001", request_id: "ladder-down" }));
    assert.equal(climbed.status, 200, JSON.stringify(climbed.body));
    assert.deepEqual(climbed.body?.position, { x: 234, y: 50, z: 1 }, JSON.stringify(climbed.body));
    // Up the dungeon's ladder there (frame 1, quality 8: the block 16 tiles south) comes back out beside the first.
    const climbedUp = await rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, { actor_id: aliasCharacterId, target_key: "a40i12b", request_id: "ladder-up" }));
    assert.equal(climbedUp.status, 200, JSON.stringify(climbedUp.body));
    assert.deepEqual(climbedUp.body?.position, { x: 930, y: 210, z: 0 }, JSON.stringify(climbedUp.body));
    // A cave entrance (C_1E0F_184D): stepping onto it goes down too.
    await placeDoorTestActor(366, 265);
    const intoCave = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(authHeaders, { actor_id: aliasCharacterId, seq: 1, dx: -1, dy: 0 }));
    assert.equal(intoCave.status, 200, JSON.stringify(intoCave.body));
    assert.deepEqual(intoCave.body?.progress?.position ?? intoCave.body?.position, { x: 93, y: 65, z: 1 }, JSON.stringify(intoCave.body));
    // A moonstone (C_27A1_3425): buried where the user stands, its gate rises there; "buried." follows the name directly.
    const moonstone = surfaceRows.find((obj) => (Number(obj.type) & 0x3ff) === 0x049 && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && Number(obj.z) === 0);
    assert.ok(moonstone, "a moonstone lies on the surface");
    const moonstoneKey = await takeAt(moonstone);
    const buried = await rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, { actor_id: aliasCharacterId, target_key: moonstoneKey, request_id: "moonstone-bury" }));
    assert.equal(buried.status, 200, JSON.stringify(buried.body));
    assert.equal(buried.body?.message_directly, true);
    assert.ok(["buried.", "Cannot be buried here!"].includes(String(buried.body?.message_text)), JSON.stringify(buried.body));
    if (String(buried.body?.message_text) === "buried.") {
      assert.deepEqual([buried.body?.target?.x, buried.body?.target?.y, coordUseOfStatus(buried.body?.target?.status)],
        [Number(moonstone.x), Number(moonstone.y), OBJ_COORD_USE_LOCXYZ], "it lies where the user stands");
    }

    // The orb of the moons (C_27A1_5789). The Avatar's own orb is held by actor 1, so a carried clone becomes one.
    const orbSource = surfaceRows.find((obj) => (Number(obj.type) & 0x3ff) === 0x049 && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ
      && Number(obj.z) === 0 && String(obj.object_key) !== String(moonstone.object_key));
    assert.ok(orbSource, "a second moonstone lies on the surface");
    const orbKey = await takeAt(orbSource);
    await stopServer();
    {
      const db = openStateDatabaseRuntime(path.join(dataDir, "world.sqlite"));
      const persisted = db.prepare("SELECT json FROM records WHERE name='world_object_deltas.json'").get();
      const rawDeltas = JSON.parse(String(persisted?.json)) as { spawned?: Array<Record<string, unknown>> };
      const clone = rawDeltas.spawned?.find((obj) => String(obj.object_key) === orbKey);
      assert.ok(clone, "the carried clone is persisted");
      // No longer the moonstone it was cloned from, so its identity is not repaired from the baseline.
      Object.assign(clone, { type: 0x057, frame: 0, shape_type: 0x057, source_area: 0, source_index: 0 });
      db.prepare("UPDATE records SET json=? WHERE name='world_object_deltas.json'").run(JSON.stringify(rawDeltas));
      db.close();
    }
    await startServer();
    const orbAt = { x: 307, y: 352 };
    await placeDoorTestActor(orbAt.x, orbAt.y);
    const useOrb = (requestId: string, where?: unknown) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: orbKey, request_id: requestId, ...(where === undefined ? {} : { where })
    }));
    const orbAsked = await useOrb("orb-asked");
    assert.deepEqual([orbAsked.status, orbAsked.body?.prompt, orbAsked.body?.message_text], [200, "where", "Where: "], JSON.stringify(orbAsked.body));
    assert.equal((await useOrb("orb-too-far", { x: orbAt.x + 3, y: orbAt.y })).body?.message_text, "Failed", "three away is out of reach");
    assert.equal((await useOrb("orb-beyond", { x: orbAt.x + 8, y: orbAt.y })).status, 400, "beyond the cursor's reach");
    // A gate beside the user, off its row, leads by its place in the 5x5 square (D_171C, D_174E, D_1780).
    const besideGates = [
      { dx: 0, dy: -1, to: { x: 0x133, y: 0x160, z: 0 } }, { dx: 1, dy: 1, to: { x: 0x39b, y: 0x36c, z: 0 } },
      { dx: -1, dy: -1, to: { x: 0x044, y: 0x02d, z: 5 } }, { dx: 0, dy: 1, to: { x: 0x06c, y: 0x0dd, z: 5 } }
    ];
    let opened: (typeof besideGates)[number] | null = null;
    for (const gate of besideGates) {
      const out = await useOrb(`orb-gate-${besideGates.indexOf(gate)}`, { x: orbAt.x + gate.dx, y: orbAt.y + gate.dy });
      assert.equal(out.status, 200, JSON.stringify(out.body));
      if (String(out.body?.message_text) !== "a red moon gate appears.") {
        assert.equal(out.body?.message_text, "Failed");
        continue;
      }
      const added = (Array.isArray(out.body?.added) ? out.body.added : []) as ContractWorldObjectRow[];
      assert.deepEqual(added.map((obj) => [Number(obj.type) & 0x3ff, Number(obj.x), Number(obj.y), (Number(obj.amount) >> 8) & 0xff]),
        [[0x054, orbAt.x + gate.dx, orbAt.y + gate.dy, (gate.dy + 2) * 5 + gate.dx + 3]], JSON.stringify(out.body));
      opened = gate;
      break;
    }
    assert.ok(opened, "a red gate opens beside the user");
    const throughGate = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(authHeaders, { actor_id: aliasCharacterId, seq: 1, dx: opened.dx, dy: opened.dy }));
    assert.equal(throughGate.status, 200, JSON.stringify(throughGate.body));
    assert.deepEqual(throughGate.body?.progress?.position ?? throughGate.body?.position, opened.to, JSON.stringify(throughGate.body));

    // The telescope in Castle British (C_27A1_5A97): "Direction-" from where it stands, then its scan and "Done".
    const useTelescope = (requestId: string, direction?: number) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: "a12i130", request_id: requestId, ...(direction === undefined ? {} : { direction })
    }));
    await placeDoorTestActor(290, 355);
    assert.equal((await useTelescope("telescope-far")).body?.message_text, "Out of range!");
    await placeDoorTestActor(293, 355);
    const telescopeAsked = await useTelescope("telescope-ask");
    assert.deepEqual([telescopeAsked.body?.prompt, telescopeAsked.body?.message_text, telescopeAsked.body?.view],
      ["direction", "Direction-", { x: 292, y: 355, z: 0 }], JSON.stringify(telescopeAsked.body));
    const scanned = await useTelescope("telescope-north", 0);
    assert.deepEqual([scanned.body?.message_text, scanned.body?.telescope], ["Done", { x: 292, y: 355, z: 0, dir: 0 }], JSON.stringify(scanned.body));
    assert.equal((await useTelescope("telescope-bad", 9)).status, 400);

    // A crystal ball (C_27A1_5935): out of reach "Out of range!"; beside it, the INT roll either hurts or asks for a latitude.
    const crystalBall = surfaceRows.find((obj) => (Number(obj.type) & 0x3ff) === 0x09b && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && Number(obj.z) === 0);
    assert.ok(crystalBall, "a crystal ball stands on the surface");
    const useCrystalBall = (requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: String(crystalBall.object_key), request_id: requestId
    }));
    await placeDoorTestActor(Number(crystalBall.x) + 8, Number(crystalBall.y));
    assert.equal((await useCrystalBall("crystal-ball-far")).body?.message_text, "Out of range!");
    await placeDoorTestActor(Number(crystalBall.x) + 1, Number(crystalBall.y));
    const gazed = await useCrystalBall("crystal-ball-gaze");
    assert.equal(gazed.status, 200, JSON.stringify(gazed.body));
    if (String(gazed.body?.prompt) === "latitude") {
      assert.deepEqual(gazed.body?.lines, ["Enter degrees followed by N, S, E or W.", "", "At latitude="], JSON.stringify(gazed.body));
    } else {
      assert.equal(typeof gazed.body?.hp, "number", JSON.stringify(gazed.body));
      assert.ok(String(gazed.body?.message_text).length > 0, JSON.stringify(gazed.body));
    }

    // A bell (C_27A1_338D): out of reach "Out of range!"; beside it, nothing printed and the client swings it.
    const bell = surfaceRows.find((obj) => [0x0ec, 0x1a3].includes(Number(obj.type) & 0x3ff) && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && Number(obj.z) === 0);
    assert.ok(bell, "a bell hangs on the surface");
    const useBell = (requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: String(bell.object_key), request_id: requestId
    }));
    await placeDoorTestActor(Number(bell.x) + 5, Number(bell.y));
    assert.equal((await useBell("bell-far-away")).body?.message_text, "Out of range!");
    await placeDoorTestActor(Number(bell.x), Number(bell.y) + 1);
    const rung = await useBell("bell-rung-near");
    assert.deepEqual([rung.status, rung.body?.message_text, rung.body?.bell], [200, "", true], JSON.stringify(rung.body));

    // An instrument (C_27A1_335A): beside it, nothing printed and the client takes digits as notes.
    const instrument = surfaceRows.find((obj) => [0x099, 0x09c, 0x09d, 0x09e, 0x128].includes(Number(obj.type) & 0x3ff) && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && Number(obj.z) === 0);
    assert.ok(instrument, "an instrument lies on the surface");
    const play = (requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: String(instrument.object_key), request_id: requestId
    }));
    await placeDoorTestActor(Number(instrument.x) + 5, Number(instrument.y));
    assert.equal((await play("instrument-far-away")).body?.message_text, "Out of range!");
    await placeDoorTestActor(Number(instrument.x), Number(instrument.y) + 1);
    const played = await play("instrument-played-near");
    assert.deepEqual([played.status, played.body?.message_text, played.body?.prompt, typeof played.body?.instrument], [200, "", "notes", "number"], JSON.stringify(played.body));

    // A powder keg (C_27A1_3B59): beside it, "Powder lit!" and the fuse burns on the world clock; a lit keg is "No effect".
    const keg = surfaceRows.find((obj) => (Number(obj.type) & 0x3ff) === 0x0df && Number(obj.frame) === 0 && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && Number(obj.z) === 0);
    assert.ok(keg, "an unlit powder keg lies on the surface");
    {
      const useKeg = (requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
        actor_id: aliasCharacterId, target_key: String(keg.object_key), request_id: requestId
      }));
      await placeDoorTestActor(Number(keg.x), Number(keg.y) + 1);
      const lit = await useKeg("powder-keg-lit");
      assert.deepEqual([lit.status, lit.body?.message_text, lit.body?.target?.frame], [200, "Powder lit!", 1], JSON.stringify(lit.body));
      assert.equal((await useKeg("powder-keg-relit")).body?.message_text, "No effect");
    }

    // A cannon (C_27A1_3A35): "Fire!", and the ball's flight along the cannon's facing.
    const cannon = surfaceRows.find((obj) => (Number(obj.type) & 0x3ff) === 0x0dd && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && Number(obj.z) === 0);
    assert.ok(cannon, "a cannon stands on the surface");
    await placeDoorTestActor(Number(cannon.x) + 1, Number(cannon.y) + 1);
    const fired = await rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: String(cannon.object_key), request_id: "cannon-fired-near"
    }));
    assert.deepEqual([fired.status, fired.body?.message_text, fired.body?.shot?.from?.x], [200, "Fire!", Number(cannon.x)], JSON.stringify(fired.body));
    const travelled = Math.abs(Number(fired.body?.shot?.to?.x) - Number(cannon.x)) + Math.abs(Number(fired.body?.shot?.to?.y) - Number(cannon.y));
    assert.ok(travelled >= 1 && travelled <= 6, "the ball flies at most six tiles");
    // Players nearby see the shot on the clock; the shooter's own client drew it already and skips it by `by`.
    const shotClock = await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } });
    const seenShot = (shotClock.body?.effects as Array<{ kind?: string; by?: string; seq?: number }> | undefined)?.find((e) => e.kind === "shot");
    assert.deepEqual([seenShot?.by, seenShot?.seq === shotClock.body?.effects_seq], [aliasCharacterId, true], JSON.stringify(shotClock.body?.effects));

    // A skiff or raft (C_27A1_5289): beside it, Use boards it; aboard, Get is refused and the party moves as
    // the boat by water; Use of the boat next to land sets it down, its hit points its amount and no quality.
    const boat = surfaceRows.find((obj) => [0x19e, 0x19f].includes(Number(obj.type) & 0x3ff) && ((Number(obj.amount) >> 8) & 0xff) === 0
      && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && Number(obj.z) === 0);
    assert.ok(boat, "a skiff or raft with no deed floats on the surface");
    {
      const useAt = (targetKey: string, requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
        actor_id: aliasCharacterId, target_key: targetKey, request_id: requestId
      }));
      await placeDoorTestActor(Number(boat.x) + 5, Number(boat.y));
      assert.equal((await useAt("aboard", "boat-not-aboard")).status, 404, "nothing is ridden yet");
      assert.equal((await useAt(String(boat.object_key), "boat-far-away")).body?.message_text, "Out of range!");
      await placeDoorTestActor(Number(boat.x), Number(boat.y) + 1);
      const boarded = await useAt(String(boat.object_key), "boat-boarded");
      assert.deepEqual([boarded.status, boarded.body?.changed, boarded.body?.vehicle?.type, boarded.body?.position?.x, boarded.body?.position?.y],
        [200, true, Number(boat.type) & 0x3ff, Number(boat.x), Number(boat.y)], JSON.stringify(boarded.body));
      assert.equal(boarded.body?.vehicle?.hp, Number(boat.amount) & 0xff);
      const ridden = await rawJsonFetch(baseUrl, "/api/world/avatar", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } });
      assert.equal(ridden.body?.progress?.vehicle?.type, Number(boat.type) & 0x3ff, JSON.stringify(ridden.body?.progress?.vehicle));
      const anything = surfaceRows.find((obj) => coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && Number(obj.z) === 0 && obj.object_key !== boat.object_key);
      const refused = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "take", target_key: String(anything?.object_key), actor_id: aliasCharacterId, request_id: "boat-get-refused"
      }));
      assert.deepEqual([refused.status, refused.body?.error?.code], [409, "not_while_aboard_ship"], JSON.stringify(refused.body));
      // It boarded from land, so it is next to land: Use sets it down where it floats.
      const left = await useAt("aboard", "boat-left");
      assert.deepEqual([left.status, left.body?.changed, left.body?.vehicle], [200, true, null], JSON.stringify(left.body));
      const setDown = (left.body?.added as ContractWorldObjectRow[] | undefined)?.[0];
      assert.deepEqual([Number(setDown?.type) & 0x3ff, Number(setDown?.x), Number(setDown?.y), Number(setDown?.amount)],
        [Number(boat.type) & 0x3ff, Number(boat.x), Number(boat.y), Number(boat.amount) & 0xff], JSON.stringify(setDown));
    }

    // The actor Use route: unknown and unported actors.
    const actorEntries = loadNpcBaselineRuntime(RUNTIME_DIR).entries;
    const useActor = (requestId: string, npcId: number) => rawJsonFetch(baseUrl, "/api/world/actors/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, npc_id: npcId, request_id: requestId
    }));
    assert.equal((await useActor("actor-not-found", 0x7fff)).status, 404);
    const notCow = actorEntries.find((entry) => (entry.type & 0x3ff) !== 0x1ac);
    assert.ok(notCow, "an actor stands in the save");
    const refusedActor = await useActor("actor-not-usable", notCow.id);
    assert.deepEqual([refusedActor.status, refusedActor.body?.error?.code], [400, "not_usable"], JSON.stringify(refusedActor.body));

    // Horses (`creature_runtime.ts`): the stable egg in Paws (a33i057) is sure to hatch one motionless horse,
    // facing west with its rear to the east, as a player comes into its area. Use mounts it; Use on oneself
    // dismounts, putting a fresh horse in the first free cell about the rider.
    {
      await placeDoorTestActor(409, 796);
      const beat = await rawJsonFetch(baseUrl, "/api/world/presence/heartbeat", jsonPost(authHeaders, {
        character_id: aliasCharacterId, session_id: "horse-session", map_x: 409, map_y: 796, map_z: 0, facing_dx: 0, facing_dy: 1, tick: 1, mode: "avatar"
      }));
      assert.equal(beat.status, 200, JSON.stringify(beat.body));
      const creaturesSeen = async () => (await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } }))
        .body?.creatures as Array<{ id: number; type: number; frame: number; x: number; y: number; z: number; mode: number }> | undefined;
      const hatched = (await creaturesSeen())?.find((c) => c.x === 409 && c.y === 795);
      assert.deepEqual([hatched?.type, hatched?.frame, hatched?.mode], [0x1ae, 6, 0], JSON.stringify(hatched));
      const useCreature = (requestId: string) => rawJsonFetch(baseUrl, "/api/world/actors/use", jsonPost(authHeaders, {
        actor_id: aliasCharacterId, npc_id: Number(hatched?.id), request_id: requestId
      }));
      const mounted = await useCreature("horse-mount");
      assert.deepEqual([mounted.status, mounted.body?.changed, mounted.body?.position?.x, mounted.body?.position?.y, mounted.body?.horse?.frame],
        [200, true, 409, 795, 6], JSON.stringify(mounted.body));
      assert.equal((await creaturesSeen())?.some((c) => c.id === hatched?.id), false, "the horse ridden is off the map");
      assert.equal((await useCreature("horse-mount-gone")).status, 404);
      const rider = await rawJsonFetch(baseUrl, "/api/world/avatar", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } });
      assert.deepEqual(rider.body?.progress?.horse, { frame: 6 });
      const dismounted = await rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
        actor_id: aliasCharacterId, target_key: "aboard", request_id: "horse-dismount"
      }));
      assert.deepEqual([dismounted.status, dismounted.body?.changed, dismounted.body?.horse], [200, true, null], JSON.stringify(dismounted.body));
      const fresh = (await creaturesSeen())?.filter((c) => c.type === 0x1ae && Math.max(Math.abs(c.x - 409), Math.abs(c.y - 795)) === 1) ?? [];
      assert.equal(fresh.length, String(dismounted.body?.message_text) === "\nNo room!\n" ? 0 : 1, JSON.stringify(dismounted.body));
    }

    // The silver horn in the Gargoyle lands (C_27A1_5BCF): eggs on the screen's edges hatch serpents, and while one is about, "Not now!".
    {
      await placeDoorTestActor(72, 193, aliasCharacterId, 5);
      const beat = await rawJsonFetch(baseUrl, "/api/world/presence/heartbeat", jsonPost(authHeaders, {
        character_id: aliasCharacterId, session_id: "horn-session", map_x: 72, map_y: 193, map_z: 5, facing_dx: 0, facing_dy: 1, tick: 1, mode: "avatar"
      }));
      assert.equal(beat.status, 200, JSON.stringify(beat.body));
      const useHorn = (requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
        actor_id: aliasCharacterId, target_key: "a44i253", request_id: requestId
      }));
      const serpents = async () => ((await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } }))
        .body?.creatures as Array<{ type: number; z: number; body?: unknown[] }> | undefined ?? []).filter((c) => c.type === 0x19d);
      const sounded = await useHorn("horn-sounded");
      assert.equal(sounded.status, 200, JSON.stringify(sounded.body));
      if (String(sounded.body?.message_text) === "None generated!") {
        assert.equal((await serpents()).length, 0);
      } else {
        assert.equal(sounded.body?.message_text, "Silver snakes are generated!", JSON.stringify(sounded.body));
        const found = await serpents();
        assert.ok(found.length >= 1 && found.length <= 3 && found.every((c) => c.z === 5 && (c.body?.length ?? 0) >= 5), JSON.stringify(found));
        assert.equal((await useHorn("horn-again")).body?.message_text, "Not now!");
      }
    }

    // Guards (`common/u6_arrest.ts`): the egg at 0x193,0x1a3 is sure to hatch a guard keeping watch north and
    // south (AI_10), facing north at frame 0. No guard has asked anything, so an answer is refused.
    {
      await placeDoorTestActor(403, 421);
      const beat = await rawJsonFetch(baseUrl, "/api/world/presence/heartbeat", jsonPost(authHeaders, {
        character_id: aliasCharacterId, session_id: "guard-session", map_x: 403, map_y: 421, map_z: 0, facing_dx: 0, facing_dy: 1, tick: 1, mode: "avatar"
      }));
      assert.equal(beat.status, 200, JSON.stringify(beat.body));
      const clock = await rawJsonFetch(baseUrl, "/api/world/clock", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } });
      const guards = (clock.body?.creatures as Array<{ id: number; type: number; frame: number; x: number; y: number; mode: number }> | undefined)
        ?.filter((c) => c.type === 0x17e) ?? [];
      assert.deepEqual(guards.map((g) => [g.x, g.y, g.frame, g.mode]), [[403, 419, 0, 0x10]], JSON.stringify(guards));
      assert.equal(clock.body?.arrest, false);
      const answer = await rawJsonFetch(baseUrl, "/api/world/arrest", jsonPost(authHeaders, { actor_id: aliasCharacterId, answer: "Y" }));
      assert.deepEqual([answer.status, answer.body?.error?.code], [409, "no_arrest"], JSON.stringify(answer.body));
      // Talk loads the guards' conversation (LoadConversation's temporary actor case, converse.b 0x67).
      const guardId = Number(guards[0]?.id);
      const talk = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "talk", actor_id: aliasCharacterId, npc_id: guardId, request_id: "guard-talk-1"
      }));
      assert.equal(talk.status, 200, JSON.stringify(talk.body));
      assert.equal(talk.body?.conversation_session?.target_name, "Guard");
      assert.deepEqual(talk.body?.conversation_session?.opening_lines, ["\"Hello. Can I help you with something?\""]);
      // Attack (`combat_runtime.ts`): at oneself, "pass."; at the guard two cells off, out of range; at the cell beside, what is there.
      const attack = (x: number, y: number) => rawJsonFetch(baseUrl, "/api/world/attack", jsonPost(authHeaders, {
        actor_id: aliasCharacterId, x, y, weapon_index: 0
      }));
      const pass = await attack(403, 421);
      assert.equal(pass.status, 200, JSON.stringify(pass.body));
      assert.match(String(pass.body?.text), /^Attack with [^\n]*-pass\.\n$/);
      const far = await attack(403, 419);
      assert.equal(far.status, 200, JSON.stringify(far.body));
      assert.match(String(far.body?.text), /^Attack with [^\n]*-guard\.\n\nOut of range!\n$/);
      const empty = await attack(404, 421);
      assert.equal(empty.status, 200, JSON.stringify(empty.body));
      assert.match(String(empty.body?.text), /^Attack with [^\n]*-[^\n]*(\.|nothing!)\n\n/);
      const later = await rawJsonFetch(baseUrl, "/api/world/attack", jsonPost(authHeaders, { actor_id: aliasCharacterId, x: 403, y: 421, weapon_index: 1 }));
      assert.deepEqual([later.status, later.body?.error?.code], [409, "invalid_weapon"], "a later weapon strikes only after the one before it");
    }

    // Five ropes from the surface, to become the balloon plans and their parts below.
    const ropeRows = surfaceRows.filter((obj) => (Number(obj.type) & 0x3ff) === 0x11c && coordUseOfStatus(obj.status) === OBJ_COORD_USE_LOCXYZ && Number(obj.z) === 0);
    assert.ok(ropeRows.length >= 5, "five ropes lie on the surface");
    const ropeKeys: string[] = [];
    // A sixth, taken first, becomes the deed to ship 5.
    assert.ok(ropeRows.length >= 6, "six ropes lie on the surface");
    const deedKey = await takeAt(ropeRows[5]);
    for (const rope of ropeRows.slice(0, 5)) ropeKeys.push(await takeAt(rope));
    // A peer gem (C_27A1_319F): the orb, carried, becomes a pair of gems. Use shows the peer map round the user and uses one up.
    await stopServer();
    {
      const db = openStateDatabaseRuntime(path.join(dataDir, "world.sqlite"));
      const persisted = db.prepare("SELECT json FROM records WHERE name='world_object_deltas.json'").get();
      const rawDeltas = JSON.parse(String(persisted?.json)) as { spawned?: Array<Record<string, unknown>> };
      const clone = rawDeltas.spawned?.find((obj) => String(obj.object_key) === orbKey);
      assert.ok(clone, "the orb is still carried");
      Object.assign(clone, { type: 0x04d, frame: 0, shape_type: 0x04d, amount: 2 });
      // Plans, a mammoth silk bag, a balloon basket and a cauldron; the fifth stays the rope.
      for (const [i, type] of [0x10e, 0x1a5, 0x1a6, 0x093].entries()) {
        const part = rawDeltas.spawned?.find((obj) => String(obj.object_key) === ropeKeys[i]);
        assert.ok(part, "the carried rope is persisted");
        Object.assign(part, { type, frame: 0, shape_type: type, source_area: 0, source_index: 0 });
      }
      const deed = rawDeltas.spawned?.find((obj) => String(obj.object_key) === deedKey);
      assert.ok(deed, "the sixth rope is persisted");
      Object.assign(deed, { type: 0x095, frame: 0, shape_type: 0x095, amount: 5 << 8, source_area: 0, source_index: 0 });
      db.prepare("UPDATE records SET json=? WHERE name='world_object_deltas.json'").run(JSON.stringify(rawDeltas));
      db.close();
    }
    await startServer();
    const usePeerGem = (requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: orbKey, request_id: requestId
    }));
    const firstPeer = await usePeerGem("peer-gem-first");
    // The user stands where the last rope was taken.
    const actorAt = { x: Number(ropeRows[4].x), y: Number(ropeRows[4].y), z: 0 };
    assert.deepEqual([firstPeer.status, firstPeer.body?.message_text, firstPeer.body?.peer, firstPeer.body?.used_up],
      [200, "", actorAt, false], JSON.stringify(firstPeer.body));
    const lastPeer = await usePeerGem("peer-gem-last");
    assert.deepEqual([lastPeer.body?.peer, lastPeer.body?.used_up], [actorAt, true], JSON.stringify(lastPeer.body));
    assert.equal((await usePeerGem("peer-gem-gone")).status, 404, "the last gem is gone");

    // The balloon plans (C_27A1_47F3): with all four parts carried, they become a balloon where the user stands.
    const builtBalloon = await rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: ropeKeys[0], request_id: "balloon-plans-build"
    }));
    assert.deepEqual([builtBalloon.status, builtBalloon.body?.message_text], [200, ["Done!"]], JSON.stringify(builtBalloon.body));
    const balloonRows = (Array.isArray(builtBalloon.body?.added) ? builtBalloon.body.added : []) as ContractWorldObjectRow[];
    assert.deepEqual(balloonRows.map((obj) => [Number(obj.type) & 0x3ff, Number(obj.x), Number(obj.y), Number(obj.z)]),
      [[0x1a4, actorAt.x, actorAt.y, 0]], JSON.stringify(builtBalloon.body));
    const missingParts = await rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
      actor_id: aliasCharacterId, target_key: ropeKeys[0], request_id: "balloon-plans-again"
    }));
    assert.deepEqual(missingParts.body?.message_text,
      ["Missing a mammoth silk bag.", "Missing a balloon basket.", "Missing a cauldron.", "Missing a rope."], "the four parts are used up; the plans stay");

    // The deflated balloon (C_27A1_49C3) inflates beside the user; boarded, then left next to land, it folds up again.
    {
      const useAt = (targetKey: string, requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
        actor_id: aliasCharacterId, target_key: targetKey, request_id: requestId
      }));
      const inflated = await useAt(String(balloonRows[0].object_key), "balloon-inflate");
      const flying = (inflated.body?.added as ContractWorldObjectRow[] | undefined)?.[0];
      assert.equal(inflated.status, 200, JSON.stringify(inflated.body));
      assert.ok(["Done!", "No room!"].includes(String(inflated.body?.message_text)), JSON.stringify(inflated.body));
      assert.deepEqual([Number(flying?.type) & 0x3ff, Number(flying?.frame) & 0x3f], [0x1a7, 3], JSON.stringify(flying));
      assert.ok(Math.abs(Number(flying?.x) - actorAt.x) <= 1 && Math.abs(Number(flying?.y) - actorAt.y) <= 1, "it stands round the user");
      const boarded = await useAt(String(flying?.object_key), "balloon-board");
      assert.deepEqual([boarded.status, boarded.body?.vehicle?.type], [200, 0x1a7], JSON.stringify(boarded.body));
      const left = await useAt("aboard", "balloon-left");
      const folded = (left.body?.added as ContractWorldObjectRow[] | undefined)?.[0];
      assert.deepEqual([left.status, left.body?.vehicle, Number(folded?.type) & 0x3ff, Number(folded?.frame) & 0x3f],
        [200, null, 0x1a4, 0], JSON.stringify(left.body));
    }

    // A ship (C_27A1_5289): each of its three parts is used by its middle, whose quality names the deed it wants.
    // Boarded, the bow and stern leave the map with it; it moves and turns as one.
    {
      const useAt = (targetKey: string, requestId: string) => rawJsonFetch(baseUrl, "/api/world/objects/use", jsonPost(authHeaders, {
        actor_id: aliasCharacterId, target_key: targetKey, request_id: requestId
      }));
      await placeDoorTestActor(311, 444);
      assert.equal((await useAt("a1ai39c", "ship-deed-wanted")).body?.message_text, "A deed is required.", "the bow's middle wants deed 8");
      await placeDoorTestActor(589, 119);
      assert.equal((await useAt("a04i232", "ship-out-of-range")).body?.message_text, "Out of range!", "a step from the bow is two from the middle");
      await placeDoorTestActor(591, 118);
      const boarded = await useAt("a04i232", "ship-boarded");
      assert.deepEqual([boarded.status, boarded.body?.vehicle, boarded.body?.position],
        [200, { type: 0x19c, frame: 15, hp: 100, parts: { bow: { amount: 150, status: 0 }, stern: { amount: 150, status: 0 } } }, { x: 591, y: 119, z: 0 }],
        JSON.stringify(boarded.body));
      assert.deepEqual(((boarded.body?.removed ?? []) as ContractWorldObjectRow[]).map((obj) => obj.object_key).sort(), ["a04i232", "a04i233", "a04i234"]);
      const avatar = await rawJsonFetch(baseUrl, "/api/world/avatar", { headers: { ...authHeaders, "x-vm-character-id": aliasCharacterId } });
      let seq = Number(avatar.body?.progress?.movement_seq);
      const sail = async (dx: number, dy: number) => {
        seq += 1;
        const moved = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(authHeaders, { actor_id: aliasCharacterId, seq, dx, dy }));
        const p = moved.body?.progress;
        return [p?.position?.x, p?.position?.y, p?.vehicle?.frame];
      };
      // West along the quay, facing west (frame 15); the land to the north stops it; south it turns (frame 13),
      // a diagonal keeps its facing unless it must turn (MACRO_A).
      assert.deepEqual(await sail(-1, 0), [590, 119, 15]);
      assert.deepEqual(await sail(0, -1), [590, 119, 15], "land");
      assert.deepEqual(await sail(0, 1), [590, 120, 13]);
      assert.deepEqual(await sail(1, 1), [591, 121, 13]);
      assert.equal((await useAt("aboard", "ship-at-sea")).body?.message_text, "Only next to land.", "a ship looks only to its sides");
      assert.deepEqual(await sail(-1, 0), [590, 121, 15]);
      assert.deepEqual(await sail(1, -1), [591, 120, 11]);
      assert.deepEqual(await sail(1, -1), [592, 119, 11]);
      // Beside the quay, facing east: it is set down there, its bow ahead and its stern behind.
      const left = await useAt("aboard", "ship-left");
      assert.deepEqual((left.body?.added as ContractWorldObjectRow[] | undefined)?.map((o) => [Number(o.frame), Number(o.x), Number(o.y), Number(o.amount), Number(o.status)]),
        [[11, 592, 119, 100, 1], [3, 593, 119, 150, 0], [19, 591, 119, 150, 0]], JSON.stringify(left.body));
    }

    assert.equal((await rawJsonFetch(baseUrl, "/api/world/objects/reset", jsonPost(authHeaders, {}))).status, 200, "the checkpoint chain below starts from the baseline");

    await placeDoorTestActor(310, 360);
    const useOpened = await useObject(authHeaders, "a12i18b", "use-door-open");
    assert.equal(useOpened.body?.message_text, "opened!");
    assert.equal(Number(useOpened.body?.target?.frame), 3);
    const inDoorway = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(authHeaders, { actor_id: aliasCharacterId, seq: 1, dx: 1, dy: 0 }));
    assert.deepEqual(inDoorway.body?.progress?.position, { x: 311, y: 360, z: 0 });
    const notNow = await useObject(authHeaders, "a12i18b", "use-door-occupied");
    assert.equal(notNow.status, 200);
    assert.equal(notNow.body?.message_text, "Not now!");
    assert.equal(Number(notNow.body?.target?.frame), 3, "a door cannot close on someone standing in it");
    await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(authHeaders, { actor_id: aliasCharacterId, seq: 2, dx: -1, dy: 0 }));
    const useClosed = await useObject(authHeaders, "a12i18b", "use-door-close");
    assert.equal(useClosed.body?.message_text, "closed!");
    assert.equal(Number(useClosed.body?.target?.frame), 7);
    await placeDoorTestActor(307, 352);

    const notOwned = await rawJsonFetch(baseUrl, "/api/world/inventory?actor_id=" + aliasCharacterId, { headers: otherHeaders });
    assert.equal(notOwned.status, 403);
    const forgedActor = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(otherHeaders, { verb: "take", target_key: targetKey, actor_id: aliasCharacterId }));
    assert.equal(forgedActor.status, 403);
    const far = targets.find(o => Math.max(Math.abs(Number(o.x) - 307), Math.abs(Number(o.y) - 352)) > 2);
    assert.ok(far);
    const forgedPosition = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(otherHeaders, {
      verb: "take", target_key: String(far.object_key), actor_id: otherCharacterId, actor_x: Number(far.x), actor_y: Number(far.y), actor_z: Number(far.z)
    }));
    assert.equal(forgedPosition.status, 409);
    assert.equal(forgedPosition.body?.error?.code, "interaction_out_of_range");
    const moved = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(otherHeaders, { actor_id: otherCharacterId, seq: 1, dx: 1, dy: 0 }));
    assert.equal(moved.status, 200);
    const retriedMove = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(otherHeaders, { actor_id: otherCharacterId, seq: 1, dx: 1, dy: 0 }));
    assert.deepEqual(retriedMove.body?.progress, moved.body?.progress);
    const skippedMove = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(otherHeaders, { actor_id: otherCharacterId, seq: 3, dx: 1, dy: 0 }));
    assert.equal(skippedMove.status, 409);
    // No turn while paralyzed: commands fail to respond, steps are used up in place; a dead Avatar returns at its next step.
    async function setOtherStatus(npcStatus: number): Promise<void> {
      await stopServer();
      const db = openStateDatabaseRuntime(path.join(dataDir, "world.sqlite"));
      const row = db.prepare("SELECT json FROM records WHERE name='characters.json'").get();
      const characters = JSON.parse(String(row?.json)) as Array<{ character_id: string; progress: { stats?: { npc_status: number; hp: number } } }>;
      const stats = characters.find(c => c.character_id === otherCharacterId)?.progress.stats;
      assert.ok(stats);
      stats.npc_status = npcStatus;
      if (npcStatus & 0x10) stats.hp = 0;
      db.prepare("UPDATE records SET json=? WHERE name='characters.json'").run(JSON.stringify(characters));
      db.close();
      await startServer();
    }
    await setOtherStatus(0x80 | 0x02);
    const stuckLook = await rawJsonFetch(baseUrl, "/api/world/objects/look", jsonPost(otherHeaders, { actor_id: otherCharacterId, target_key: targetKey }));
    assert.equal(stuckLook.status, 409);
    assert.equal(stuckLook.body?.error?.code, "no_turn");
    assert.match(String(stuckLook.body?.error?.message), /^\S.* fails to respond\.$/);
    const stuckStep = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(otherHeaders, { actor_id: otherCharacterId, seq: 2, dx: 1, dy: 0 }));
    assert.equal(stuckStep.status, 200);
    assert.deepEqual(stuckStep.body?.progress?.position, moved.body?.progress?.position, "a paralyzed character stays put");
    assert.equal(stuckStep.body?.progress?.movement_seq, 2, "the step is used up");
    await setOtherStatus(0x80 | 0x10 | 0x08);
    const returned = await rawJsonFetch(baseUrl, "/api/world/avatar/move", jsonPost(otherHeaders, { actor_id: otherCharacterId, seq: 3, dx: 1, dy: 0 }));
    assert.equal(returned.status, 200);
    assert.deepEqual(returned.body?.progress?.position, { x: 0x133, y: 0x160, z: 0 }, "KAL LOR: back in Lord British's castle");
    assert.equal(returned.body?.progress?.stats?.npc_status, 0x80, "dead and poisoned no more");
    assert.ok(Number(returned.body?.progress?.stats?.hp) > 0);
    const otherIntro = await rawJsonFetch(baseUrl, "/api/world/intro-state", jsonPut(otherHeaders, { character_id: otherCharacterId, phase: "pre_intro" }));
    assert.equal(otherIntro.status, 200);
    const ownIntro = await rawJsonFetch(baseUrl, "/api/world/intro-state", { headers: authHeaders });
    assert.equal(ownIntro.body?.intro_state?.phase, "post_intro");

    const aliasTake = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
      verb: "take",
      target_key: accountAliasTargetKey,
      actor_id: aliasCharacterId,
      actor_x: Number(targets[2].x) | 0,
      actor_y: Number(targets[2].y) | 0,
      actor_z: Number(targets[2].z) | 0
    }));
    assert.equal(aliasTake.status, 200);
    const aliasHeldKey = String(aliasTake.body?.target?.object_key || "");
    assert.ok(aliasHeldKey && aliasHeldKey !== accountAliasTargetKey, "alias take should create a held clone");
    assert.equal(String(aliasTake.body?.target?.holder_id || ""), aliasCharacterId);

    const aliasDropViaAccountId = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
      verb: "drop",
      target_key: aliasHeldKey,
      actor_id: accountUserId,
      actor_x: Number(targets[2].x) | 0,
      actor_y: Number(targets[2].y) | 0,
      actor_z: Number(targets[2].z) | 0
    }));
    assert.equal(aliasDropViaAccountId.status, 200);
    assert.equal(coordUseOfStatus(aliasDropViaAccountId.body?.target?.status), OBJ_COORD_USE_LOCXYZ);
    assert.equal(String(aliasDropViaAccountId.body?.target?.holder_kind || ""), "none");

    async function runInteractionLifecycle() {
      let carriedKey = targetKey;
      const blockedDropWorldObject = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "drop",
        target_key: targetKey,
        actor_id: aliasCharacterId,
        actor_x: actorX,
        actor_y: actorY,
        actor_z: actorZ
      }));
      assert.equal(blockedDropWorldObject.status, 409);
      assert.equal(String(blockedDropWorldObject.body?.error?.code || ""), "object_not_held");

      const missingActorTake = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "take",
        target_key: targetKey,
        actor_x: actorX,
        actor_y: actorY,
        actor_z: actorZ
      }));
      assert.equal(missingActorTake.status, 400);
      assert.equal(String(missingActorTake.body?.error?.code || ""), "bad_actor_id");

      const takeRequestId = crypto.randomUUID();
      const take = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        request_id: takeRequestId,
        verb: "take",
        target_key: targetKey,
        actor_id: aliasCharacterId,
        actor_x: actorX,
        actor_y: actorY,
        actor_z: actorZ
      }));
      assert.equal(take.status, 200);
      const takeRetry = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        request_id: takeRequestId, verb: "take", target_key: targetKey, actor_id: aliasCharacterId,
        actor_x: 999, actor_y: 999, actor_z: 0
      }));
      assert.deepEqual(takeRetry.body, take.body, "a retry must return the same committed pickup without another clone");
      assert.equal(coordUseOfStatus(take.body?.target?.status), OBJ_COORD_USE_INVEN);
      assert.equal(String(take.body?.target?.holder_kind || ""), "npc");
      assert.equal(String(take.body?.target?.holder_id || ""), aliasCharacterId);
      assert.notEqual(String(take.body?.target?.object_key || ""), targetKey, "baseline take should return a cloned inventory object");
      assert.equal(String(take.body?.target?.source_object_key || ""), targetKey);
      assert.equal(String(take.body?.inventory_item?.object_key || ""), String(take.body?.target?.object_key || ""));
      assert.equal(String(take.body?.respawn?.source_object_key || ""), targetKey);
      assert.equal(Number(take.body?.respawn?.respawn_ms), 5 * 60 * 1000);
      assert.ok(Number(take.body?.interaction_checkpoint?.seq) >= 1);
      assert.ok(String(take.body?.interaction_checkpoint?.hash || "").length > 0);
      assert.equal(take.body?.runtime_contract?.profile, "canonical_plus");
      assert.deepEqual(take.body?.runtime_contract?.extensions, ["housing", "quest_system"]);
      carriedKey = String(take.body?.target?.object_key || "");

      const inventoryAfterTake = await jsonFetch(baseUrl, `/api/world/inventory?actor_id=${aliasCharacterId}`, {
        method: "GET",
        headers: authHeaders
      });
      assert.equal(inventoryAfterTake.status, 200);
      assert.ok(
        objectKeyList(inventoryAfterTake.body?.objects).includes(carriedKey),
        "taken clone must appear in actor inventory projection"
      );
      assert.equal(
        findObjectByKey(inventoryAfterTake.body?.objects || [], targetKey),
        null,
        "inventory projection must contain the clone, not the baseline source object"
      );

      const afterTakeObjects = await jsonFetch(baseUrl, `/api/world/objects?x=${actorX}&y=${actorY}&z=${actorZ}&radius=0&limit=64&projection=footprint&include_footprint=1`, {
        method: "GET",
        headers: authHeaders
      });
      assert.equal(afterTakeObjects.status, 200);
      assert.equal(
        findObjectByKey(afterTakeObjects.body?.objects || [], targetKey),
        null,
        "taken baseline source object must be absent from world queries until respawn"
      );
      assert.ok(
        (Array.isArray(afterTakeObjects.body?.meta?.hidden_objects) ? afterTakeObjects.body.meta.hidden_objects as ContractWorldObjectRow[] : [])
          .some((row) => String(row?.object_key || "") === targetKey),
        "taken baseline source object must be advertised as hidden in world-object metadata"
      );

      const equip = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "equip",
        target_key: carriedKey,
        actor_id: aliasCharacterId
      }));
      // C_155D_144B's rules hold for the legacy verb too: an object that fits no slot "Can't be readied!".
      if (u6EquipSlotForTileRuntime(Number(targets[0].tile_id)) === -1) {
        assert.deepEqual([equip.status, equip.body?.error?.code, equip.body?.error?.message], [409, "ready_refused", "Can't be readied!"]);
      } else {
        assert.equal(equip.status, 200);
        assert.equal(coordUseOfStatus(equip.body?.target?.status), OBJ_COORD_USE_EQUIP);
      }

      const clockForNpcTalk = await jsonFetch(baseUrl, "/api/world/clock", {
        method: "GET",
        headers: authHeaders
      });
      assert.equal(clockForNpcTalk.status, 200);
      assert.ok(Array.isArray(clockForNpcTalk.body?.npc_states));
      assert.ok(
        clockForNpcTalk.body.npc_states.length > 3,
        "expected all scheduled NPC state, not only the castle pilot"
      );
      assert.ok(Array.isArray(clockForNpcTalk.body?.npc_overrides));
      assert.equal(
        clockForNpcTalk.body.npc_overrides.length,
        clockForNpcTalk.body.npc_states.length,
        "npc_overrides should remain a compatibility alias for npc_states"
      );
      assert.equal(String(clockForNpcTalk.body?.intro_state?.phase || ""), "post_intro");
      const npcRows = Array.isArray(clockForNpcTalk.body?.npc_states)
        ? clockForNpcTalk.body.npc_states as ClockNpcStateTestRow[]
        : [];
      const lbNpc = npcRows.find((row) => Number(row?.npc_id) === 5);
      assert.ok(lbNpc, "expected Lord British npc state in clock response");
      assert.equal(Number.isInteger(lbNpc.target_x), true, "scheduled NPC should expose target_x");
      assert.equal(Number.isInteger(lbNpc.action), true, "scheduled NPC should expose action");
      assert.equal(typeof lbNpc.pose, "string", "scheduled NPC should expose render pose");
      const geoffreyNpc = npcRows.find((row) => Number(row?.npc_id) === 7);
      assert.ok(geoffreyNpc, "expected Geoffrey npc state in clock response");
      assert.match(
        String(geoffreyNpc.path_status || ""),
        /^(idle|walking|blocked)$/,
        "Geoffrey should expose a supported canonical schedule path status"
      );
      if (String(geoffreyNpc.path_status || "") === "walking") {
        assert.notDeepEqual([Number(geoffreyNpc.x), Number(geoffreyNpc.y)], [Number(geoffreyNpc.target_x), Number(geoffreyNpc.target_y)],
          "walking NPC should have a distinct target");
      }

      const introStateGet = await jsonFetch(baseUrl, "/api/world/intro-state", {
        method: "GET",
        headers: authHeaders
      });
      assert.equal(introStateGet.status, 200);
      assert.equal(String(introStateGet.body?.intro_state?.phase || ""), "post_intro");

      const introStatePre = await jsonFetch(baseUrl, "/api/world/intro-state", jsonPut(authHeaders, {
        phase: "pre_intro"
      }));
      assert.equal(introStatePre.status, 200);
      assert.equal(String(introStatePre.body?.intro_state?.phase || ""), "pre_intro");

      const talkStartIntro = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "talk",
        npc_id: 5,
        actor_id: aliasCharacterId,
        actor_x: Number(lbNpc.x) | 0,
        actor_y: Number(lbNpc.y) | 0,
        actor_z: Number(lbNpc.z) | 0,
        player_name: "Avatar"
      }));
      assert.equal(talkStartIntro.status, 200);
      assert.match(
        String((Array.isArray(talkStartIntro.body?.conversation_session?.opening_lines) ? talkStartIntro.body.conversation_session.opening_lines as unknown[] : []).join(" ")),
        /Compendium/i,
        "pre-intro LB opening should expose the Compendium challenge"
      );

      const introStatePost = await jsonFetch(baseUrl, "/api/world/intro-state", jsonPut(authHeaders, {
        phase: "post_intro"
      }));
      assert.equal(introStatePost.status, 200);
      assert.equal(String(introStatePost.body?.intro_state?.phase || ""), "post_intro");

      const talkStart = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "talk",
        npc_id: 5,
        actor_id: aliasCharacterId,
        actor_x: Number(lbNpc.x) | 0,
        actor_y: Number(lbNpc.y) | 0,
        actor_z: Number(lbNpc.z) | 0,
        player_name: "Avatar"
      }));
      assert.equal(talkStart.status, 200);
      assert.equal(String(talkStart.body?.conversation_session?.target_name || ""), "Lord British");
      assert.ok(Array.isArray(talkStart.body?.conversation_session?.opening_lines));
      assert.ok(String(talkStart.body?.conversation_session?.session_id || "").length > 0);
      assert.doesNotMatch(
        String((Array.isArray(talkStart.body?.conversation_session?.opening_lines) ? talkStart.body.conversation_session.opening_lines as unknown[] : []).join(" ")),
        /\*/,
        "authoritative opening lines should not leak legacy asterisk control markers"
      );

      const foreignReply = await rawJsonFetch(baseUrl, "/api/world/conversation/respond", jsonPost(otherHeaders, {
        session_id: String(talkStart.body?.conversation_session?.session_id || ""), typed: "job", request_id: "foreign-request"
      }));
      assert.equal(foreignReply.status, 403);

      const talkReplyName = await jsonFetch(baseUrl, "/api/world/conversation/respond", jsonPost(authHeaders, {
        session_id: String(talkStart.body?.conversation_session?.session_id || ""),
        typed: "name", request_id: `name-reply-${String(talkStart.body?.conversation_session?.session_id || "")}`
      }));
      assert.equal(talkReplyName.status, 200);
      assert.ok(Array.isArray(talkReplyName.body?.lines));
      assert.match(String((Array.isArray(talkReplyName.body?.lines) ? talkReplyName.body.lines as unknown[] : []).join(" ")), /I am Lord British/i);

      const retriedReply = await rawJsonFetch(baseUrl, "/api/world/conversation/respond", jsonPost(authHeaders, {
        session_id: String(talkStart.body?.conversation_session?.session_id || ""), typed: "name", request_id: `name-reply-${String(talkStart.body?.conversation_session?.session_id || "")}`
      }));
      assert.deepEqual(retriedReply.body, talkReplyName.body);

      const talkReplyJob = await jsonFetch(baseUrl, "/api/world/conversation/respond", jsonPost(authHeaders, {
        session_id: String(talkStart.body?.conversation_session?.session_id || ""),
        typed: "job"
      }));
      assert.equal(talkReplyJob.status, 200);
      assert.match(String((Array.isArray(talkReplyJob.body?.lines) ? talkReplyJob.body.lines as unknown[] : []).join(" ")), /throne of Britannia/i);

      const putCycle = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "put",
        target_key: carriedKey,
        container_key: carriedKey,
        actor_id: aliasCharacterId
      }));
      assert.equal(putCycle.status, 409);
      assert.equal(String(putCycle.body?.error?.code || ""), "interaction_container_cycle");
      assert.equal(
        String(putCycle.body?.error?.blocked_by || ""),
        "",
        "self-cycle rejection should not report unrelated blocker key"
      );

      const put = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "put",
        target_key: carriedKey,
        container_key: containerKey,
        actor_id: aliasCharacterId
      }));
      assert.equal(put.status, 200);
      assert.equal(coordUseOfStatus(put.body?.target?.status), OBJ_COORD_USE_CONTAINED);
      assert.equal(String(put.body?.target?.holder_kind || ""), "object");
      assert.equal(String(put.body?.target?.holder_key || ""), containerKey);
      assert.ok(Array.isArray(put.body?.target?.assoc_chain));
      assert.ok(String(put.body?.target?.root_anchor_key || "").length > 0);

      const takeContainer = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "take",
        target_key: containerKey,
        actor_id: aliasCharacterId,
        actor_x: actorX,
        actor_y: actorY,
        actor_z: actorZ
      }));
      assert.equal(takeContainer.status, 200);
      assert.equal(coordUseOfStatus(takeContainer.body?.target?.status), OBJ_COORD_USE_INVEN);
      assert.equal(String(takeContainer.body?.target?.holder_kind || ""), "npc");
      const carriedContainerKey = String(takeContainer.body?.target?.object_key || "");
      assert.ok(carriedContainerKey && carriedContainerKey !== containerKey, "taken container should be represented by a clone key");

      const blockedTakeContained = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "take",
        target_key: carriedKey,
        actor_id: aliasCharacterId,
        actor_x: actorX,
        actor_y: actorY,
        actor_z: actorZ
      }));
      assert.equal(blockedTakeContained.status, 409);
      assert.equal(blockedTakeContained.body?.error?.code, "interaction_container_blocked");
      assert.equal(
        String(blockedTakeContained.body?.error?.blocked_by || ""),
        `parent-owned:${carriedContainerKey}`,
        "blocked take should surface containing container clone key"
      );

      const dropContainer = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "drop",
        target_key: carriedContainerKey,
        actor_id: aliasCharacterId,
        actor_x: actorX,
        actor_y: actorY,
        actor_z: actorZ
      }));
      assert.equal(dropContainer.status, 200);
      assert.equal(coordUseOfStatus(dropContainer.body?.target?.status), OBJ_COORD_USE_LOCXYZ);

      const takeAgain = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "take",
        target_key: carriedKey,
        actor_id: aliasCharacterId,
        actor_x: actorX,
        actor_y: actorY,
        actor_z: actorZ
      }));
      assert.equal(takeAgain.status, 200);
      assert.equal(coordUseOfStatus(takeAgain.body?.target?.status), OBJ_COORD_USE_INVEN);
      assert.equal(String(takeAgain.body?.target?.holder_kind || ""), "npc");
      assert.equal(Number(takeAgain.body?.target?.despawn_at_ms || 0), 0);
      assert.equal(Number(takeAgain.body?.target?.dropped_at_ms || 0), 0);

      const inventoryAfterTakeAgain = await jsonFetch(baseUrl, `/api/world/inventory?actor_id=${aliasCharacterId}`, {
        method: "GET",
        headers: authHeaders
      });
      assert.equal(inventoryAfterTakeAgain.status, 200);
      assert.ok(
        objectKeyList(inventoryAfterTakeAgain.body?.objects).includes(carriedKey),
        "re-taken dropped clone must return to actor inventory projection"
      );

      const drop = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
        verb: "drop",
        target_key: carriedKey,
        actor_id: aliasCharacterId,
        actor_x: actorX,
        actor_y: actorY,
        actor_z: actorZ
      }));
      assert.equal(drop.status, 200);
      assert.equal(coordUseOfStatus(drop.body?.target?.status), OBJ_COORD_USE_LOCXYZ);
      assert.equal(String(drop.body?.target?.holder_kind || ""), "none");
      assert.ok(Number(drop.body?.target?.dropped_at_ms || 0) > 0);
      assert.equal(
        Number(drop.body?.target?.despawn_at_ms || 0) - Number(drop.body?.target?.dropped_at_ms || 0),
        10 * 60 * 1000
      );
      assert.ok(Number(drop.body?.interaction_checkpoint?.seq) >= 7);
      assert.ok(String(drop.body?.interaction_checkpoint?.hash || "").length > 0);

      const inventoryAfterDrop = await jsonFetch(baseUrl, `/api/world/inventory?actor_id=${aliasCharacterId}`, {
        method: "GET",
        headers: authHeaders
      });
      assert.equal(inventoryAfterDrop.status, 200);
      assert.equal(
        findObjectByKey(inventoryAfterDrop.body?.objects || [], carriedKey),
        null,
        "dropped clone must be removed from actor inventory projection"
      );

      const droppedCellObjects = await jsonFetch(baseUrl, `/api/world/objects?x=${actorX}&y=${actorY}&z=${actorZ}&radius=0&limit=64&projection=footprint&include_footprint=1`, {
        method: "GET",
        headers: authHeaders
      });
      assert.equal(droppedCellObjects.status, 200);
      const droppedClone = findObjectByKey(droppedCellObjects.body?.objects || [], carriedKey);
      assert.ok(droppedClone, "dropped clone must be queryable in the world at its drop cell");
      assert.equal(coordUseOfStatus(droppedClone.status), OBJ_COORD_USE_LOCXYZ);
      assert.equal(String(droppedClone.holder_kind || ""), "none");
      assert.equal(Number(droppedClone.despawn_at_ms || 0), Number(drop.body?.target?.despawn_at_ms || 0));

      return {
        seq: Number(drop.body?.interaction_checkpoint?.seq) | 0,
        hash: String(drop.body?.interaction_checkpoint?.hash || ""),
        carriedKey,
        takeRequestId,
        takeResponse: take.body
      };
    }

    const lifecycleRun1 = await runInteractionLifecycle();

    const worldObjectsAfterLifecycle = await jsonFetch(baseUrl, "/api/world/objects?x=300&y=353&z=0&radius=12&limit=4096", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(worldObjectsAfterLifecycle.status, 200);
    const originalAfter = findObjectByKey(worldObjectsAfterLifecycle.body?.objects, targetKey);
    assert.equal(originalAfter, null, "source object should stay hidden until its respawn timer matures");
    const targetAfter = findObjectByKey(worldObjectsAfterLifecycle.body?.objects, lifecycleRun1.carriedKey);
    assert.ok(targetAfter, "cloned inventory object must remain addressable by object_key after lifecycle");
    assert.equal(coordUseOfStatus(targetAfter.status), OBJ_COORD_USE_LOCXYZ);
    assert.equal(String(targetAfter.holder_kind || ""), "none");
    assert.ok(Number(targetAfter.despawn_at_ms || 0) > Number(targetAfter.dropped_at_ms || 0));

    await stopServer();
    await startServer();

    const worldObjectsAfterRestart = await jsonFetch(baseUrl, "/api/world/objects?x=300&y=353&z=0&radius=12&limit=4096", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(worldObjectsAfterRestart.status, 200);
    assert.equal(
      findObjectByKey(worldObjectsAfterRestart.body?.objects, targetKey),
      null,
      "source object should remain hidden after server restart until its respawn timer matures"
    );
    const cloneAfterRestart = findObjectByKey(worldObjectsAfterRestart.body?.objects, lifecycleRun1.carriedKey);
    assert.ok(cloneAfterRestart, "dropped clone must remain queryable after server restart");
    assert.equal(coordUseOfStatus(cloneAfterRestart.status), OBJ_COORD_USE_LOCXYZ);
    assert.equal(String(cloneAfterRestart.holder_kind || ""), "none");
    assert.equal(String(cloneAfterRestart.source_object_key || ""), targetKey);
    assert.equal(Number(cloneAfterRestart.dropped_at_ms || 0), Number(targetAfter.dropped_at_ms || 0));
    assert.equal(Number(cloneAfterRestart.despawn_at_ms || 0), Number(targetAfter.despawn_at_ms || 0));

    await stopServer();
    {
      const deltasPath = path.join(dataDir, "world_object_deltas.json");
      const db = openStateDatabaseRuntime(path.join(dataDir, "world.sqlite"));
      const persisted = db.prepare("SELECT json FROM records WHERE name='world_object_deltas.json'").get();
      const rawDeltas = JSON.parse(String(persisted?.json)) as Record<string, unknown>;
      const respawns = rawDeltas.respawns && typeof rawDeltas.respawns === "object"
        ? rawDeltas.respawns as Record<string, Record<string, unknown>>
        : {};
      assert.ok(respawns[targetKey], "persisted source respawn timer must exist before maturity regression");
      respawns[targetKey].due_at_ms = 1;
      rawDeltas.respawns = respawns;

      const spawned = Array.isArray(rawDeltas.spawned)
        ? rawDeltas.spawned as Array<Record<string, unknown>>
        : [];
      const persistedDroppedClone = spawned.find((obj) => String(obj.object_key || "") === lifecycleRun1.carriedKey);
      assert.ok(persistedDroppedClone, "persisted dropped clone must exist before maturity regression");
      persistedDroppedClone.despawn_at_ms = 1;
      rawDeltas.spawned = spawned;
      db.prepare("UPDATE records SET json=? WHERE name='world_object_deltas.json'").run(JSON.stringify(rawDeltas));
      db.close();
    }
    await startServer();

    const worldObjectsAfterMaturedTimers = await jsonFetch(baseUrl, "/api/world/objects?x=300&y=353&z=0&radius=12&limit=4096", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(worldObjectsAfterMaturedTimers.status, 200);
    const respawnedSource = findObjectByKey(worldObjectsAfterMaturedTimers.body?.objects, targetKey);
    assert.ok(respawnedSource, "matured persisted respawn timer must restore the source object after restart");
    const persistedPickupRetry = await rawJsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
      request_id: lifecycleRun1.takeRequestId, verb: "take", target_key: targetKey, actor_id: aliasCharacterId
    }));
    assert.deepEqual(persistedPickupRetry.body, lifecycleRun1.takeResponse, "pickup receipts survive restart and source respawn");
    assert.equal(coordUseOfStatus(respawnedSource.status), OBJ_COORD_USE_LOCXYZ);
    assert.equal(
      findObjectByKey(worldObjectsAfterMaturedTimers.body?.objects, lifecycleRun1.carriedKey),
      null,
      "matured persisted dropped-clone despawn timer must remove the clone after restart"
    );
    assert.equal(
      (Array.isArray(worldObjectsAfterMaturedTimers.body?.meta?.hidden_objects) ? worldObjectsAfterMaturedTimers.body.meta.hidden_objects as ContractWorldObjectRow[] : [])
        .some((row) => String(row?.object_key || "") === targetKey),
      false,
      "respawned source must no longer be reported as hidden after timer maturity"
    );
    assert.ok(
      (Array.isArray(worldObjectsAfterMaturedTimers.body?.meta?.expired_objects) ? worldObjectsAfterMaturedTimers.body.meta.expired_objects as unknown[] : [])
        .includes(lifecycleRun1.carriedKey),
      "matured dropped-clone despawn must be exposed in world-object metadata"
    );

    const worldObjectsReset = await jsonFetch(baseUrl, "/api/world/objects/reset", jsonPost(authHeaders, {}));
    assert.equal(worldObjectsReset.status, 200);
    assert.equal(worldObjectsReset.body?.ok, true);
    assert.equal(Number(worldObjectsReset.body?.interaction_checkpoint?.seq), 0);

    const aliasTakeReplay = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
      verb: "take",
      target_key: accountAliasTargetKey,
      actor_id: aliasCharacterId,
      actor_x: Number(targets[2].x) | 0,
      actor_y: Number(targets[2].y) | 0,
      actor_z: Number(targets[2].z) | 0
    }));
    assert.equal(aliasTakeReplay.status, 200);
    const aliasHeldReplayKey = String(aliasTakeReplay.body?.target?.object_key || "");
    assert.ok(aliasHeldReplayKey, "alias replay take should create a held clone");
    const aliasDropReplayViaAccountId = await jsonFetch(baseUrl, "/api/world/objects/interact", jsonPost(authHeaders, {
      verb: "drop",
      target_key: aliasHeldReplayKey,
      actor_id: accountUserId,
      actor_x: Number(targets[2].x) | 0,
      actor_y: Number(targets[2].y) | 0,
      actor_z: Number(targets[2].z) | 0
    }));
    assert.equal(aliasDropReplayViaAccountId.status, 200);

    const lifecycleRun2 = await runInteractionLifecycle();
    assert.equal(lifecycleRun2.seq, lifecycleRun1.seq);
    assert.equal(lifecycleRun2.hash, lifecycleRun1.hash, "interaction checkpoint hash should be deterministic across reset+replay");

    const worldObjectsResetAfterReplay = await jsonFetch(baseUrl, "/api/world/objects/reset", jsonPost(authHeaders, {}));
    assert.equal(worldObjectsResetAfterReplay.status, 200);
    assert.equal(worldObjectsResetAfterReplay.body?.ok, true);

    const sendVerify = await jsonFetch(baseUrl, "/api/auth/send-email-verification", jsonPost(authHeaders, {}));
    assert.equal(sendVerify.status, 200);

    const outboxPath = path.join(dataDir, "email_outbox.log");
    const outboxLines = fs.readFileSync(outboxPath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    assert.ok(outboxLines.length >= 1);
    const verifyMail = JSON.parse(outboxLines[outboxLines.length - 1]);
    const matchCode = String(verifyMail?.body_text || "").match(/(\d{6})/);
    assert.ok(matchCode && matchCode[1], "verification email must contain 6-digit code");
    const verifyCode = matchCode[1];

    const verifyEmail = await jsonFetch(baseUrl, "/api/auth/verify-email", jsonPost(authHeaders, { code: verifyCode }));
    assert.equal(verifyEmail.status, 200);
    assert.equal(verifyEmail.body?.user?.email_verified, true);

    const changePassword = await jsonFetch(baseUrl, "/api/auth/change-password", jsonPost(authHeaders, {
      old_password: "quest123",
      new_password: "quest456"
    }));
    assert.equal(changePassword.status, 200);
    assert.equal(changePassword.body?.ok, true);

    const oldPasswordLogin = await jsonFetch(baseUrl, "/api/auth/login", jsonPost(null, {
      username: "avatar",
      password: "quest123"
    }));
    assert.equal(oldPasswordLogin.status, 401);

    const newPasswordLogin = await jsonFetch(baseUrl, "/api/auth/login", jsonPost(null, {
      username: "avatar",
      password: "quest456"
    }));
    assert.equal(newPasswordLogin.status, 200);

    const recovered = await jsonFetch(baseUrl, "/api/auth/recover-password?username=avatar&email=avatar@example.com", {
      method: "GET"
    });
    assert.equal(recovered.status, 200);
    assert.equal(recovered.body?.delivered, true);

    const createChar = await jsonFetch(baseUrl, "/api/characters", jsonPost(authHeaders, { name: "Avatar" }));
    assert.equal(createChar.status, 201);
    assert.ok(createChar.body?.character_id);
    const characterId = createChar.body.character_id;

    const saveSnapshot = await jsonFetch(baseUrl, `/api/characters/${characterId}/snapshot`, jsonPut(authHeaders, {
      schema_version: 1,
      sim_core_version: "test",
      saved_tick: 42,
      snapshot_base64: Buffer.from(JSON.stringify({
        tick: 42,
        inventory: {
          "0x113:0x00": 1,
          "0x117:0x04": 2
        }
      }), "utf8").toString("base64")
    }));
    assert.equal(saveSnapshot.status, 200);
    assert.equal(saveSnapshot.body?.snapshot_meta?.saved_tick, 42);
    assert.ok(saveSnapshot.body?.snapshot_meta?.snapshot_hash);

    const loadSnapshot = await jsonFetch(baseUrl, `/api/characters/${characterId}/snapshot`, {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(loadSnapshot.status, 200);
    assert.ok(loadSnapshot.body?.snapshot_base64);
    assert.deepEqual(
      JSON.parse(Buffer.from(String(loadSnapshot.body.snapshot_base64), "base64").toString("utf8")).inventory,
      { "0x113:0x00": 1 }
    );

    const heartbeat = await jsonFetch(baseUrl, "/api/world/presence/heartbeat", jsonPost(authHeaders, {
      character_id: characterId,
      session_id: "test-session-1",
      character_name: "Avatar",
      map_x: 307,
      map_y: 347,
      map_z: 0,
      facing_dx: 0,
      facing_dy: 1,
      tick: 42,
      mode: "avatar"
    }));
    assert.equal(heartbeat.status, 200);
    assert.equal(heartbeat.body?.ok, true);
    assert.equal(heartbeat.body?.runtime_contract?.profile, "canonical_plus");
    assert.deepEqual(heartbeat.body?.runtime_contract?.extensions, ["housing", "quest_system"]);

    const heartbeatSecondSession = await jsonFetch(baseUrl, "/api/world/presence/heartbeat", jsonPost(authHeaders, {
      character_id: characterId,
      session_id: "test-session-2",
      character_name: "Avatar",
      map_x: 309,
      map_y: 349,
      map_z: 0,
      facing_dx: 1,
      facing_dy: 0,
      tick: 45,
      mode: "avatar"
    }));
    assert.equal(heartbeatSecondSession.status, 200);
    assert.equal(heartbeatSecondSession.body?.ok, true);
    assert.equal(heartbeatSecondSession.body?.runtime_contract?.profile, "canonical_plus");
    assert.deepEqual(heartbeatSecondSession.body?.runtime_contract?.extensions, ["housing", "quest_system"]);

    const presence = await jsonFetch(baseUrl, "/api/world/presence", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(presence.status, 200);
    assert.ok(Array.isArray(presence.body?.players));
    assert.equal(presence.body.players.length, 1);
    assert.equal(presence.body.players[0]?.username, "avatar");
    assert.equal(presence.body.players[0]?.map_x, 307);
    assert.equal(presence.body.players[0]?.session_id, "test-session-2");
    assert.equal(presence.body.players[0]?.runtime_profile, "canonical_plus");
    assert.deepEqual(presence.body.players[0]?.runtime_extensions, ["housing", "quest_system"]);

    const leave = await jsonFetch(baseUrl, "/api/world/presence/leave", jsonPost(authHeaders, {
      session_id: "test-session-2"
    }));
    assert.equal(leave.status, 200);
    assert.equal(leave.body?.ok, true);

    const presenceAfterLeave = await jsonFetch(baseUrl, "/api/world/presence", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(presenceAfterLeave.status, 200);
    assert.ok(Array.isArray(presenceAfterLeave.body?.players));
    assert.equal(presenceAfterLeave.body.players.length, 0);

    const clock1 = await jsonFetch(baseUrl, "/api/world/clock", {
      method: "GET",
      headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
    });
    assert.equal(clock1.status, 200);
    assert.ok(Number.isInteger(clock1.body?.tick));
    assert.ok(Number.isInteger(clock1.body?.time_h));
    assert.ok(Number.isInteger(clock1.body?.time_m));
    assert.equal(clock1.body?.runtime_contract?.profile, "canonical_plus");
    assert.deepEqual(clock1.body?.runtime_contract?.extensions, ["housing", "quest_system"]);
    await sleep(220);
    const clock2 = await jsonFetch(baseUrl, "/api/world/clock", {
      method: "GET",
      headers: { authorization: `Bearer ${token}`, ...runtimeHeaders }
    });
    assert.equal(clock2.status, 200);
    assert.ok(clock1.body);
    assert.ok(clock2.body);
    assert.ok(clock2.body.tick >= clock1.body.tick);
    assert.ok(Array.isArray(clock2.body?.npc_states));
    assert.ok(clock2.body.npc_states.length > 3);

    const clockDefaultContract = await jsonFetch(baseUrl, "/api/world/clock", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(clockDefaultContract.status, 200);
    assert.equal(clockDefaultContract.body?.runtime_contract?.profile, "canonical_strict");
    assert.deepEqual(clockDefaultContract.body?.runtime_contract?.extensions, []);

    const policy = await jsonFetch(baseUrl, "/api/world/critical-items/policy", {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(policy.status, 200);
    assert.ok(Array.isArray(policy.body?.critical_item_policy));

    const maintenance1 = await jsonFetch(baseUrl, "/api/world/critical-items/maintenance", jsonPost(authHeaders, {
      tick: 1000,
      world_items: []
    }));
    assert.equal(maintenance1.status, 200);
    assert.ok(Array.isArray(maintenance1.body?.events));
    assert.equal(maintenance1.body.events.length, 1);

    const maintenance2 = await jsonFetch(baseUrl, "/api/world/critical-items/maintenance", jsonPost(authHeaders, {
      tick: 1001,
      world_items: []
    }));
    assert.equal(maintenance2.status, 200);
    assert.ok(Array.isArray(maintenance2.body?.events));
    assert.equal(maintenance2.body.events.length, 0);
  } finally {
    await stopServer();
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  if (stderr.trim()) {
    process.stdout.write(`net test server stderr:\n${stderr}\n`);
  }
  process.stdout.write("modern/net server contract test passed\n");
}

main().catch((err) => {
  process.stderr.write(`${err?.stack || err}\n`);
  process.exit(1);
});
