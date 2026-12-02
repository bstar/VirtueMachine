import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openStateDatabaseRuntime } from "../server_state_store.ts";
import { ServerStateStore, authoritativeStateHashRuntime } from "../server_state_store.ts";
import { normalizeAvatarProgressRuntime, migrateLegacyAvatarRuntime, ownedCharacterRuntime, applyAvatarMoveRuntime, rememberReceiptRuntime, u6GameHourRuntime } from "../avatar_runtime.ts";
import { grantNpcItemRuntime } from "../npc_grant_runtime.ts";
import { applyBaselineTakeCloneRuntime, expireDueWorldObjectLifecycleDeltasRuntime } from "../world_object_policy.ts";
import { buildWorldObjectStateRuntime } from "../world_object_state_runtime.ts";
import { hashPasswordRuntime, verifyPasswordRuntime, migratePasswordRuntime, issuePasswordResetRuntime, resetAccountPasswordRuntime } from "../server_account_runtime.ts";
import type { ServerUserRuntime } from "../server_account_runtime.ts";
import type { WorldObject, WorldObjectStateContainer } from "../world_object_types.ts";
import { buildConversationVmContext } from "../../client-web/conversation/text_runtime.ts";
import { decodeConversationResponseOpcodeAware } from "../../client-web/conversation/vm_runtime.ts";

const a = normalizeAvatarProgressRuntime(null, [0, 4]);
const b = normalizeAvatarProgressRuntime(null, [0, 4]);
a.talk_flags[5] = 2; a.quest_flags.rune = 1;
assert.equal(b.talk_flags[5], 0); assert.equal(b.quest_flags.rune, undefined);
assert.deepEqual([a.drunk_counter, a.speaks_gargish, a.fish_caught_hour], [0, false, -1]);
assert.equal(u6GameHourRuntime({ date_y: 161, date_m: 7, date_d: 4, time_h: 23 }) + 1, u6GameHourRuntime({ date_y: 161, date_m: 7, date_d: 5, time_h: 0 }));
const tipsy = normalizeAvatarProgressRuntime({ drunk_counter: 3, speaks_gargish: true });
assert.deepEqual([tipsy.drunk_counter, tipsy.speaks_gargish], [3, true]);
assert.deepEqual(
  [normalizeAvatarProgressRuntime({ drunk_counter: 0x10000, speaks_gargish: "yes" }).drunk_counter, normalizeAvatarProgressRuntime({ speaks_gargish: "yes" }).speaks_gargish],
  [0xff, false],
  "the counter is clamped to a byte, as DrunkCounter is, and only true teaches Gargish"
);
const migrated = migrateLegacyAvatarRuntime(Buffer.from(JSON.stringify({ world: { map_x: 400, map_y: 401, map_z: 1 } })).toString("base64"), [4], [1, 2, 3]);
assert.deepEqual(migrated.position, { x: 400, y: 401, z: 1 });
assert.deepEqual(migrated.party_members, [1, 2, 3]);
assert.equal(migrated.talk_flags[0], 4);
const characters = [{ character_id: "a", user_id: "u1", progress: a }, { character_id: "b", user_id: "u2", progress: b }];
assert.equal(ownedCharacterRuntime(characters, "u1", "b"), null);
assert.equal(ownedCharacterRuntime(characters, "u1", "u1"), characters[0]);
assert.equal(ownedCharacterRuntime([...characters, { character_id: "c", user_id: "u1" }], "u1", "u1"), null);
assert.equal(applyAvatarMoveRuntime(a, { seq: 1, dx: 1, dy: 0 }, () => true), true);
assert.equal(applyAvatarMoveRuntime(a, { seq: 1, dx: 1, dy: 0 }, () => true), false);
assert.deepEqual(a.position, { x: 308, y: 352, z: 0 });
assert.throws(() => applyAvatarMoveRuntime(a, { seq: 3, dx: 1, dy: 0 }, () => true));
assert.equal(applyAvatarMoveRuntime(a, { seq: 2, dx: 0, dy: 1 }, () => false), false);
assert.equal(a.movement_seq, 2);

const source: WorldObject = { object_key: "rune", source_kind: "baseline", status: 0, type: 245, frame: 0, amount: 1, x: 300, y: 350, z: 0 };
const state: WorldObjectStateContainer = { worldObjects: { active: [source], deltas: { schema_version: 1, moved: {}, removed: {}, spawned: [], respawns: {} } } };
const takeA = applyBaselineTakeCloneRuntime(state, source, "a", { status: 0x10, holder_kind: "npc", holder_id: "a" }, 1000);
assert.equal(takeA.respawn.due_at_ms, 301000);
assert.deepEqual(expireDueWorldObjectLifecycleDeltasRuntime(state, 300999).matured_respawn_keys, []);
assert.deepEqual(expireDueWorldObjectLifecycleDeltasRuntime(state, 301000).matured_respawn_keys, ["rune"]);
const takeB = applyBaselineTakeCloneRuntime(state, source, "b", { status: 0x10, holder_kind: "npc", holder_id: "b" }, 301000);
assert.notEqual(takeA.clone.object_key, takeB.clone.object_key);
assert.equal(takeA.clone.holder_id, "a"); assert.equal(takeB.clone.holder_id, "b");

// GIVEOBJ execution follows the actual selected branch. B need not wait for A.
const give = [0xb9, 1, 0xa7, 0xd4, 245, 0, 0xa7, 0, 0xa7, 1, 0xa7];
const script = new Uint8Array([0xa1, 1, 5, 0xab, 0xa7, ...give, 0xa2, 0xee]);
function runGrant(progress: typeof a, characterId: string, requestId: string) {
  const ctx = buildConversationVmContext({ objNum: 5, talkFlags: progress.talk_flags });
  ctx.giveObject = (pc, owner, type, quality, quantity) => {
    grantNpcItemRuntime(state, progress, { characterId, requestId, npcId: 5, pc, owner, type, quality, quantity });
  };
  decodeConversationResponseOpcodeAware(script, 0, script.length, { vmContext: ctx });
}
// Legacy TST takes NPC number then bit. Neither avatar has eligibility bit 5 yet.
runGrant(b, "b", "ineligible");
assert.equal(Object.keys(b.grants).length, 0);
a.talk_flags[1] = 32; b.talk_flags[1] = 32;
runGrant(a, "a", "request-a"); runGrant(a, "a", "request-a"); runGrant(b, "b", "request-b");
assert.equal(Object.keys(a.grants).length, 1); assert.equal(Object.keys(b.grants).length, 1);
assert.notEqual(Object.values(a.grants)[0], Object.values(b.grants)[0]);
assert.equal(state.worldObjects.active.filter(o => o.source_object_key?.startsWith("npc-")).length, 2);

// Canonical container contents clone; player-created contents transfer without duplicating.
const box: WorldObject = { ...source, object_key: "box", type: 98 };
const child: WorldObject = { ...source, object_key: "child", status: 8, holder_kind: "object", holder_key: "box", holder_id: "box" };
const nested: WorldObject = { ...child, object_key: "nested", holder_key: "child", holder_id: "child" };
state.worldObjects.active.push(box, child, nested);
const takenBox = applyBaselineTakeCloneRuntime(state, box, "a", { status: 16, holder_kind: "npc", holder_id: "a" }, 1000);
assert.equal(child.holder_key, "box"); assert.equal(nested.holder_key, "child");
const childClone = state.worldObjects.active.find(o => o.source_object_key === "child");
assert.equal(childClone?.holder_key, takenBox.clone.object_key);
assert.equal(state.worldObjects.active.find(o => o.source_object_key === "nested")?.holder_key, childClone?.object_key);

const expiredRoot = state.worldObjects.deltas.spawned.find(o => o.object_key === takenBox.clone.object_key);
assert.ok(expiredRoot); expiredRoot.despawn_at_ms = 2000;
const expired = expireDueWorldObjectLifecycleDeltasRuntime(state, 2000);
assert.ok(expired.expired_object_keys.includes(String(childClone?.object_key)));
assert.ok(!state.worldObjects.deltas.spawned.some(o => o.source_object_key === "nested"));
assert.equal(child.holder_key, "box", "expiration never reassigns original baseline children");

// Replaying a saved prefix and command tail must match an uninterrupted run.
type ReplaySnapshot = { avatars: Record<string, typeof a>; deltas: typeof state.worldObjects.deltas; now_ms: number };
type ReplayCommand = { kind: "take" | "grant" | "move" | "advance"; avatar: string; now_ms: number };
const replayCommands: ReplayCommand[] = [
  { kind: "take", avatar: "a", now_ms: 1000 },
  { kind: "grant", avatar: "b", now_ms: 2000 },
  { kind: "move", avatar: "a", now_ms: 3000 },
  { kind: "advance", avatar: "b", now_ms: 301000 },
  { kind: "take", avatar: "b", now_ms: 301001 }
];
function replay(initial: ReplaySnapshot, commands: readonly ReplayCommand[]): ReplaySnapshot {
  const saved: ReplaySnapshot = JSON.parse(JSON.stringify(initial));
  let runtime: WorldObjectStateContainer = { worldObjects: buildWorldObjectStateRuntime({
    baseline: { objects: [source] }, rawDeltas: saved.deltas, nowMs: saved.now_ms,
    terrainType: new Uint8Array(), tileFlags: new Uint8Array(), buildObjectAnchorIndex: () => new Map()
  }) };
  for (const command of commands) {
    const avatar = saved.avatars[command.avatar];
    if (command.kind === "take") {
      const item = runtime.worldObjects.active.find(o => o.object_key === source.object_key);
      assert.ok(item);
      applyBaselineTakeCloneRuntime(runtime, item, command.avatar, { status: 16, holder_kind: "npc", holder_id: command.avatar }, command.now_ms);
    } else if (command.kind === "grant") {
      grantNpcItemRuntime(runtime, avatar, { characterId: command.avatar, requestId: "replay-grant", npcId: 5, pc: 9, owner: 1, type: 245, quality: 0, quantity: 1 });
    } else if (command.kind === "move") {
      applyAvatarMoveRuntime(avatar, { seq: 1, dx: 1, dy: 0 }, () => true);
    } else {
      expireDueWorldObjectLifecycleDeltasRuntime(runtime, command.now_ms);
      runtime = { worldObjects: buildWorldObjectStateRuntime({ baseline: { objects: [source] }, rawDeltas: runtime.worldObjects.deltas,
        nowMs: command.now_ms, terrainType: new Uint8Array(), tileFlags: new Uint8Array(), buildObjectAnchorIndex: () => new Map() }) };
    }
    saved.now_ms = command.now_ms;
  }
  saved.deltas = runtime.worldObjects.deltas;
  return saved;
}
const replayInitial: ReplaySnapshot = { avatars: { a: normalizeAvatarProgressRuntime(null), b: normalizeAvatarProgressRuntime(null) },
  deltas: { schema_version: 1, moved: {}, removed: {}, spawned: [], respawns: {} }, now_ms: 0 };
const uninterrupted = replay(replayInitial, replayCommands);
const resumed = replay(replay(replayInitial, replayCommands.slice(0, 3)), replayCommands.slice(3));
assert.equal(authoritativeStateHashRuntime(uninterrupted), authoritativeStateHashRuntime(resumed));
assert.equal(uninterrupted.deltas.spawned.filter(o => o.type === 245).length, 3);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vm-foundation-"));
try {
  const file = path.join(tmp, "characters.json");
  fs.writeFileSync(file, JSON.stringify(characters));
  let store = new ServerStateStore(tmp, [file]);
  assert.deepEqual(store.read(file, [], v => v as typeof characters), characters);
  const snapshot = { avatars: characters, objects: state.worldObjects.deltas, tick: 12 };
  const checkpoint = store.commit({ [file]: characters, "objects.json": state.worldObjects.deltas }, snapshot, 12, { now_ms: 2000 });
  store.close();
  // The obsolete JSON file must never override a committed database.
  fs.writeFileSync(file, "[]");
  store = new ServerStateStore(tmp, [file]);
  assert.deepEqual(store.latest()?.state, snapshot);
  assert.equal(store.latest()?.hash, checkpoint.hash);
  const restored = buildWorldObjectStateRuntime({ baseline: { objects: [source, box, child, nested] }, rawDeltas: state.worldObjects.deltas, nowMs: 2000, terrainType: new Uint8Array(), tileFlags: new Uint8Array(), buildObjectAnchorIndex: () => new Map() });
  assert.ok(restored.active.some(o => o.object_key === takeA.clone.object_key));
  assert.equal(restored.deltas.respawns.box.due_at_ms, 301000);
  assert.equal(authoritativeStateHashRuntime({ b: 2, a: [1] }), authoritativeStateHashRuntime({ a: [1], b: 2 }));
  const db = openStateDatabaseRuntime(path.join(tmp, "world.sqlite"));
  db.exec("CREATE TRIGGER reject_bad BEFORE INSERT ON records WHEN NEW.name='bad' BEGIN SELECT RAISE(ABORT, 'injected failure'); END;");
  assert.throws(() => store.commit({ [file]: [], bad: 1 }, { invalid: true }, 13));
  assert.deepEqual(store.read(file, [], v => v as typeof characters), characters);
  assert.equal(store.latest()?.hash, checkpoint.hash);
  db.close(); store.close();
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

const user: ServerUserRuntime = { password_plaintext: "legacy" };
migratePasswordRuntime(user);
assert.equal(user.password_plaintext, undefined); assert.equal(verifyPasswordRuntime(user, "legacy"), true);
assert.notEqual(hashPasswordRuntime("same"), hashPasswordRuntime("same"));
let reset = issuePasswordResetRuntime(user, 1000);
assert.equal(resetAccountPasswordRuntime(user, reset, "new", 901000), false);
reset = issuePasswordResetRuntime(user, 1000);
assert.equal(resetAccountPasswordRuntime(user, "0".repeat(64), "new", 2000), false);
assert.equal(resetAccountPasswordRuntime(user, reset, "new", 2000), true);
assert.equal(resetAccountPasswordRuntime(user, reset, "other", 2001), false);
assert.equal(verifyPasswordRuntime(user, "new"), true);
{
  const receipts: Record<string, number> = {};
  for (let i = 0; i < 5; i += 1) rememberReceiptRuntime(receipts, `request-${i}`, i, 3);
  assert.deepEqual(Object.keys(receipts), ["request-2", "request-3", "request-4"], "oldest receipts are evicted past the limit");
  rememberReceiptRuntime(receipts, "request-2", 9, 3);
  rememberReceiptRuntime(receipts, "request-5", 5, 3);
  assert.deepEqual(receipts, { "request-4": 4, "request-2": 9, "request-5": 5 }, "re-stored receipts become newest");
}
console.log("multiplayer_foundation_test: ok");
