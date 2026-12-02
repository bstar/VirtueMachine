# Multiplayer authority update

Accounts and multiplayer are required foundations. See [the adopted contract](../../docs/architecture/new/multiplayer-authority.md).

- Durable state is now `data/world.sqlite` (WAL mode); JSON files are imported once and retained as backups.
- Select an owned character using `actor_id` for interactions/movement, `character_id` for presence, and `x-vm-character-id` for personal intro/clock metadata. Account-ID aliases only work with one character.
- `GET /api/world/avatar?actor_id=…` reads personal progress and authoritative position.
- `POST /api/world/doors/state` accepts `{actor_id, target_key, open, request_id?}`. Sim-core validates adjacency and original door/lock frames. Desired state and receipts make retries safe; frame changes persist and reach nearby players through `door_states` / monotonic `door_revision` in the world clock. Server frames replace saved browser door toggles. Avatar collision shares the browser rules, including nonblocking decorative doorframes.
- `POST /api/world/objects/ready` accepts `{actor_id, target_key, ready, request_id?}`: Ready (`C_155D_144B`) a bag object onto the paperdoll or Unready (`C_155D_1738`) a readied one, with the original refusals in `message_text` (`common/u6_equipment.ts`).
- `POST /api/world/objects/use` accepts `{actor_id, target_key, request_id?, wish?, direction?, whom?}` and runs the original Use handler in sim-core (`u6_world_use`) for doors, secret doors, chests, barrels, crates and light sources. It returns `{ok, target, message, message_text, search, found, trap, changed, object_revision}`; `search` means the original then printed "Searching here, you find …", and `found` lists the contents it spilled onto the container's cell, in order. A trapped open springs the trap (`C_27A1_28A3`): `trap` is `{kind, hits}` with each character's damage, poisoning, remaining hit points and severity line, and is null otherwise; food is eaten (`consumed`, and `used_up` when the last of it was deleted); drinks, the rubber duck, the Gargish scroll, beehives, butter churns, wells, fishing poles, fountains, fans, passthroughs, levers, switches, drawbridge cranks, picks and shovels run on the server (`use_household_runtime.ts`, `use_mechanism_runtime.ts`, `use_dig_runtime.ts`) with `message` 17 and their own `message_text`, `inventory_changed` when the caller's inventory changed and `speaks_gargish` from the character's progress; a fountain first answers `prompt: "wish"` with "Make a wish?", and the Use sent again with `wish` (what was typed at "Wish for: ", at most 9 characters) makes the wish; a readied pick or shovel answers `prompt: "direction"` with "Direction:", and the Use sent again with `direction` (0 North round to 7 Northwest) digs that way; a potion answers `prompt: "whom"` with "On whom: ", and the Use sent again with `whom` (`{x, y}`, a cell within 7) gives it to the character standing there (`use_potion_runtime.ts`, `C_27A1_3832`), or returns `whom: null` when no character stands there; a torch is lit into a free hand or put out (`use_torch_runtime.ts`, `C_27A1_2FD1`); a fan turns the world's wind, and every Use returns `wind_dir` as the clock does; "Not now!" and "Out of range!" are ordinary results (`ok: false`, 200), and object types whose handler is not ported yet return 422 `use_not_ported`. Changed frames persist and reach nearby players through the clock's `door_states`; a lever, switch or crank reports the objects it `added` and `removed`, and the clock's `world_objects_revision` tells every client to refetch the objects around it.
- `POST /api/world/actors/use` accepts `{actor_id, npc_id, request_id?}` and runs Use on an actor of the objlist within a step. Only the cow (`C_27A1_36E7`) is ported: an empty bucket becomes a bucket of milk, with the well's strength check. Other actors return 400 `not_usable`.
- `POST /api/world/objects/look` accepts `{actor_id, target_key, request_id?, wish?}` and runs the authoritative half of Look (`C_27A1_0C67`). It returns `{ok, target, weight, readable, search, changed, object_revision}`: the total weight in tenths of a stone, the book qualities read (or null), and the search, `{secret_door, found}` or null. A search can spill a container's contents or reveal a secret door, and those changes persist like Use's.
- `POST /api/world/objects/use-on` accepts `{actor_id, tool_key, target_key, request_id?}` and runs the key and lock pick Use (`C_27A1_2D8E`) through sim-core `u6_world_use_key`. It returns `{ok, stage, tool, tool_used_up, target, message, message_text, newline, changed, object_revision}`. Lock picks break on the server's `OSI_rand` against the character's dexterity; set `VM_SERVER_RNG_SEED` to an integer for a repeatable sequence.
- `POST /api/world/avatar/move` accepts `{actor_id, seq, dx, dy}`. Sequences are contiguous; retries acknowledge current state without moving twice.
- Dialogue requests accept a `request_id`. Replies are cached per avatar so retries cannot execute the cursor or grant twice.
- `POST /api/auth/reset-password` accepts `{username, reset_token, new_password}`; recovery emails deliver a token, never a password.
- Set `VM_NET_ADMIN_USERS` to a comma-separated username list for global world reset/reload, shared snapshot writes, or critical-item maintenance. These mutations are disabled for ordinary player accounts.
- `VM_NET_CHECKPOINT_LIMIT` controls retained authoritative checkpoints (default 256). Account/token/presentation state is persisted atomically but excluded from gameplay hashes.

The endpoint notes below describe the earlier prototype; the adopted contract takes precedence where ownership or persistence differs.

# Net Prototype (M5 Seed)

This directory contains the first multiplayer backend seed focused on:

- authenticated user login (stub)
- remote character persistence
- authoritative world snapshot save/load endpoint
- critical quest-item recovery policy scaffold

Authentication note (intentional for this project): passwords are stored in plaintext
to prioritize password recovery over security hardening in the current prototype.
Password recovery now requires:
- a verified recovery email on the account
- username + matching email

Email delivery modes:
- `resend` (default): delivers via Resend API and logs delivery records to `modern/net/data/email_outbox.log`
- `smtp`: delivers via real SMTP and logs delivery records to `modern/net/data/email_outbox.log`
- `log`: writes verification/recovery mail payloads to `modern/net/data/email_outbox.log` (test/dev fallback)

## Run

```bash
bun modern/net/server.ts
```

With dev stack + local secrets file:

```bash
cp .env.local.example .env.local
# edit .env.local with your Resend key/from address
./modern/tools/dev_stack.sh
```

Environment variables:

- `VM_NET_HOST` (default `127.0.0.1`)
- `VM_NET_PORT` (default `8081`)
- `VM_NET_DATA_DIR` (default `modern/net/data`)
- `VM_NET_RUNTIME_DIR` (default auto-detect in `dev_stack.sh`: `../ultima6` if present, else `modern/assets/runtime`; source for map/tile files)
- `VM_NET_OBJECT_BASELINE_DIR` (default `modern/assets/pristine/savegame`; required immutable object baseline source)
- `VM_NET_PRESENCE_TTL_MS` (default `10000`, stale presence reap window)
- `VM_EMAIL_MODE` (`resend`, `smtp`, or `log`, default `resend`)
- `VM_EMAIL_FROM` (default `no-reply@virtuemachine.local`)
- `VM_EMAIL_SMTP_HOST` (default `127.0.0.1`)
- `VM_EMAIL_SMTP_PORT` (default `25`)
- `VM_EMAIL_SMTP_SECURE` (`on`/`off`, default `off`)
- `VM_EMAIL_SMTP_USER` (optional, used with AUTH LOGIN)
- `VM_EMAIL_SMTP_PASS` (optional, used with AUTH LOGIN)
- `VM_EMAIL_SMTP_HELO` (default `localhost`)
- `VM_EMAIL_SMTP_TIMEOUT_MS` (default `10000`)
- `VM_EMAIL_SMTP_REJECT_UNAUTHORIZED` (`on`/`off`, default `on`)
- `VM_EMAIL_RESEND_API_KEY` (required for `resend` mode)
- `VM_EMAIL_RESEND_BASE_URL` (default `https://api.resend.com/emails`)
- `VM_SIM_CORE_INTERACT_BIN` (path to `sim_core_world_interact_bridge`; required unless `VM_SIM_CORE_INTERACT_REQUIRED=off`)
- `VM_SIM_CORE_INTERACT_REQUIRED` (`on`/`off`, default `on`; when `on`, server startup fails if bridge binary is unavailable)
- `VM_SIM_CORE_ASSOC_BIN` (path to `sim_core_assoc_chain_bridge`; required unless `VM_SIM_CORE_ASSOC_REQUIRED=off`)
- `VM_SIM_CORE_ASSOC_BATCH_BIN` (path to `sim_core_assoc_chain_batch_bridge`; required unless `VM_SIM_CORE_ASSOC_REQUIRED=off`)
- `VM_SIM_CORE_ASSOC_REQUIRED` (`on`/`off`, default `on`; when `on`, server startup fails if assoc-chain bridge binary is unavailable)
- `VM_SIM_CORE_WORLD_QUERY_BIN` (path to `sim_core_world_objects_query_bridge`; required unless `VM_SIM_CORE_WORLD_QUERY_REQUIRED=off`)
- `VM_SIM_CORE_WORLD_QUERY_REQUIRED` (`on`/`off`, default `on`; when `on`, server startup fails if world-query bridge binary is unavailable)

Example (Resend):

```bash
VM_EMAIL_MODE=resend \
VM_EMAIL_FROM=no-reply@yourdomain.com \
VM_EMAIL_RESEND_API_KEY=re_xxxxxxxxxxxxx \
bun modern/net/server.ts
```

Example (real SMTP):

```bash
VM_EMAIL_MODE=smtp \
VM_EMAIL_FROM=no-reply@yourdomain.com \
VM_EMAIL_SMTP_HOST=smtp.yourprovider.com \
VM_EMAIL_SMTP_PORT=465 \
VM_EMAIL_SMTP_SECURE=on \
VM_EMAIL_SMTP_USER=your_smtp_user \
VM_EMAIL_SMTP_PASS=your_smtp_password \
bun modern/net/server.ts
```

## API (Current)

Public:

- `GET /health`
- `GET /api/runtime/contract`
- `POST /api/auth/login` (`create: true` registers a new account; plain login never creates one)
- `POST /api/auth/change-password`
- `GET /api/auth/recover-password?username=<name>&email=<addr>`

Authenticated (Bearer token):

- `POST /api/auth/set-email`
- `POST /api/auth/send-email-verification`
- `POST /api/auth/verify-email`
- `GET /api/characters`
- `POST /api/characters`
- `GET /api/world/snapshot`
- `PUT /api/world/snapshot`
- `POST /api/world/presence/heartbeat`
- `POST /api/world/presence/leave`
- `GET /api/world/presence`
- `GET /api/world/clock`
- `GET /api/world/intro-state`
- `PUT /api/world/intro-state`
- `GET /api/world/critical-items/policy`
- `PUT /api/world/critical-items/policy`
- `POST /api/world/critical-items/maintenance`
- `GET /api/world/objects` (server-authoritative world object query; supports `x,y,z,radius,limit,projection,include_footprint`; includes containment diagnostics: `assoc_chain`, `root_anchor_key`, `blocked_by`)
- `POST /api/world/objects/interact` (authoritative object interaction mutations: `take`, `drop`, `put`, `equip`, `talk`; `talk` returns a server-owned `conversation_session`)
- `POST /api/world/conversation/respond` (authoritative conversation topic submission for an active `conversation_session`)
- `POST /api/world/objects/reset` (reset world object deltas to baseline)
- `POST /api/world/objects/reload-baseline` (reload immutable baseline from `VM_NET_OBJECT_BASELINE_DIR` and clear deltas)

Runtime contract headers (optional, forward-compatibility):

- `x-vm-runtime-profile`: `canonical_strict` or `canonical_plus`
- `x-vm-runtime-extensions`: comma-separated extension ids, or `none`

Current behavior:

- If omitted/invalid, server defaults to `canonical_strict` with no extensions.
- `GET /api/world/clock`, `GET /api/world/objects`, and `POST /api/world/objects/interact` echo normalized runtime metadata as `runtime_contract`.
- `POST /api/world/presence/heartbeat` echoes normalized runtime metadata as `runtime_contract`.
- `GET /api/world/presence` includes per-player `runtime_profile` and `runtime_extensions`.
- `GET /api/runtime/contract` exposes server-supported profile ids and default/fallback behavior.

Clock note:
- `/api/world/clock` is authoritative server time/tick.
- connected clients are expected to sync local world time/date from this endpoint.
- `/api/world/clock` includes `intro_state` so clients/debug tools can see whether early-story conversation bridging is in `pre_intro` or `post_intro`.
- `/api/world/clock` now carries `npc_states` for server-owned scheduled NPC positions and activity metadata; `npc_overrides` remains as a compatibility alias for older browser code.
- Scheduled NPC clock cadence is configurable with `VM_NET_TICK_MS`, `VM_NET_TICKS_PER_MINUTE`, and `VM_NET_CLOCK_CATCHUP_MAX_MS`. Defaults follow the Ultima VI Online reference cadence of one in-game day per real hour and cap restart catch-up so NPCs do not leap through schedule transitions after server downtime.

World object authority note:
- server loads baseline world objects from `VM_NET_OBJECT_BASELINE_DIR` (`objblk??` + `objlist`) and uses runtime `basetile` for tile mapping
- deltas are persisted in `modern/net/data/world_object_deltas.json`
- use `/api/world/objects` for explicit server truth during parity debugging
- client and server must use the same object baseline provenance; mismatched `objblk??` sources can make the server hide one key while the renderer draws a shifted sibling key
- baseline pickup creates an `inv:<source_key>:<actor_id>:<seq>` spawned clone, hides the baseline source via `removed` + `respawns`, and keeps the clone independently persistent
- dropped inventory clones remain visible spawned objects even while their baseline `source_object_key` is hidden; they receive a dropped-clone despawn timer
- held inventory clones should have inventory coord-use, a non-empty holder id, a distinct `source_object_key`, and no drop/despawn timers
- interaction responses include `interaction_checkpoint` (`seq`, `hash`) so repeated command streams can be replay-checked for determinism
- contained-item `take` operations enforce chain accessibility via sim-core assoc-chain traversal (cycle/missing-parent/parent-owned blocks reported via `blocked_by`)
- `GET /api/world/objects` containment diagnostics (`assoc_chain`, `root_anchor_key`, `blocked_by`) are produced by sim-core batch assoc-chain analysis (no net-side JS chain walker)
- `GET /api/world/objects` query selection (`projection`, `radius`, `limit`, canonical ordering) is produced by sim-core world-query bridge (no net-side JS selector)
 - `projection=anchor` filters by legacy anchor cells
 - `projection=footprint` filters by occupied footprint cells (double-width/height expansion)

Conversation authority note:
- `talk` no longer relies on client-owned topic flags or browser-side branch authority.
- the server loads conversation archives, opens a session keyed by `session_id`, and owns `talkFlags` mutation for the active save/runtime state.
- `POST /api/world/conversation/respond` advances the same session cursor and returns canonical response lines plus the next cursor metadata.
- `PUT /api/world/intro-state` provides the bounded early-story compatibility bridge: `pre_intro` forces Lord British/Nystul/Dupre conversation sessions to read intro-compatible talk state without mutating the persisted save talk flags; `post_intro` resumes the normal saved-world branch.

NPC runtime note:
- the server now loads legacy NPC runtime arrays from `savegame/objlist` and the original `schedule` asset.
- current schedule coverage includes all valid scheduled NPCs with deterministic target stepping and safe render poses.
- unsupported schedule actions such as thief/brawl are reported in metadata and do not trigger side effects until the corresponding gameplay systems have parity coverage.

## Contracts

Machine-readable schema stubs are in `modern/net/contracts/`.

## Test

```bash
bun modern/net/tests/server_contract_test.ts
```

Or via tooling wrapper:

```bash
./modern/tools/test_net_contracts.sh
```
Reset canonical world save (clears shared world snapshot + active presence):

```bash
./modern/tools/reset_world_save.sh
```
