# API Endpoint Reference (OpenAPI-Style, Human Readable)

This page is the canonical HTTP API reference for `modern/net/server.ts`.

It is intentionally written like an OpenAPI handbook, but in markdown:

- route-by-route behavior
- auth requirements
- request/response shapes
- error contracts
- side effects and persistence behavior

## Service Overview

- Base URL: `http://127.0.0.1:8081` (default in client)
- Transport: HTTP/1.1 JSON
- CORS: enabled (`*` origin, `GET,POST,PUT,OPTIONS`)
- Auth: bearer token in `Authorization: Bearer <token>`
- Error envelope: `{"error":{"code":"...","message":"..."}}`

## Authentication Model

- Account identity is username-based.
- First login with unknown username auto-creates a user.
- Passwords are plain-text in this prototype (intentionally insecure).
- Token issuance occurs at login and is required for almost all `/api/*` routes except login + recover.
- Re-login prunes prior presence rows for that account to prevent ghost sessions.

## Shared Data and Persistence Files

- `modern/net/data/users.json`
- `modern/net/data/tokens.json`
- `modern/net/data/characters.json`
- `modern/net/data/world_snapshot.json`
- `modern/net/data/world_clock.json`
- `modern/net/data/presence.json`
- `modern/net/data/critical_item_policy.json`
- `modern/net/data/world_object_deltas.json`

Most successful mutating routes call `persistState(state)` and commit changes to disk immediately.

## Conventions

### Content Types

- Request: `application/json` for body-bearing endpoints.
- Response: `application/json; charset=utf-8`.

### Error Semantics

- `400`: malformed input / missing required fields / invalid json.
- `401`: auth failure or credential mismatch.
- `403`: forbidden business rule (for example unverified email recovery).
- `404`: missing record/route.
- `409`: state conflict.
- `410`: expired verification code.
- `502`: upstream email delivery failure.

### Auth Guard

Routes behind auth use `requireUser(state, req, res)` and return:

- `401 auth_required`: missing bearer token.
- `401 auth_invalid`: expired/invalid token or token user missing.

## Schemas (Contracts Directory)

Primary schema files live under `modern/net/contracts/`:

- `api_error.schema.json`
- `auth_login_request.schema.json`
- `auth_login_response.schema.json`
- `character_record.schema.json`
- `world_snapshot_meta.schema.json`
- `world_clock_response.schema.json`
- `world_presence_heartbeat_request.schema.json`
- `world_presence_response.schema.json`
- `critical_item_policy.schema.json`

Note: server responses can include fields beyond some schema files because implementation evolved; server behavior in `modern/net/server.ts` is the final source of truth.

## Endpoint Catalog

## `GET /health`

- Auth: no
- Purpose: service liveness + world clock/object baseline meta.

Response:

- `ok` boolean
- `service`
- `now`
- `tick`
- `email_mode`
- `world_objects` metadata

Side effects:

- advances authoritative clock and persists state.

---

## `POST /api/auth/login`

- Auth: no
- Purpose: login, or explicit account creation with `create: true`.

Request body:

- `username` string (min length 2)
- `password` string (required)
- `create` boolean (optional): register a new account

Behavior:

- without `create`, an unknown username is `401 auth_invalid`, the same response as a wrong password.
- with `create`, an existing username is `409 username_taken`; otherwise the account is created with a salted scrypt hash.
- validates the scrypt password hash for an existing user.
- issues bearer token.
- prunes old presence entries for same user.

Success response:

- `token`
- `user.user_id`
- `user.username`
- `user.email`
- `user.email_verified`

Errors:

- `400 bad_json`
- `400 bad_username`
- `400 bad_password`
- `401 auth_invalid`

---

## `POST /api/auth/set-email`

- Auth: yes
- Purpose: set or replace recovery email.

Request body:

- `email` valid email string

Behavior:

- changing email clears verified state and pending verification.

Success response:

- `user.user_id`
- `user.username`
- `user.email`
- `user.email_verified`

Errors:

- `400 bad_json`
- `400 bad_email`
- `401 auth_required/auth_invalid`

---

## `POST /api/auth/send-email-verification`

- Auth: yes
- Purpose: send verification code to account recovery email.

Request body:

- empty object allowed

Success response:

- `ok`
- `delivery_id`
- `email`
- `expires_at_ms`

Errors:

- `400 bad_email` (no valid email set)
- `502 email_delivery_failed`
- `401 auth_required/auth_invalid`

---

## `POST /api/auth/verify-email`

- Auth: yes
- Purpose: verify recovery email with short-lived numeric code.

Request body:

- `code` string

Success response:

- `ok`
- `user.user_id`
- `user.username`
- `user.email`
- `user.email_verified` true

Errors:

- `400 bad_json`
- `400 bad_code`
- `409 no_pending_verification`
- `410 verification_expired`
- `401 verification_invalid`
- `401 auth_required/auth_invalid`

---

## `POST /api/auth/change-password`

- Auth: yes
- Purpose: rotate account password.

Request body:

- `old_password` string
- `new_password` string

Success response:

- `ok`
- `user.user_id`
- `user.username`

Errors:

- `400 bad_json`
- `400 bad_old_password`
- `400 bad_new_password`
- `401 auth_invalid` (wrong old password)
- `409 password_unchanged`

---

## `GET /api/auth/recover-password`

- Auth: no
- Purpose: deliver stored plaintext password to verified recovery email.

Query params:

- `username` required
- `email` required and must match verified account email

Success response:

- `user` object
- `delivered` true
- `delivery_id`

Errors:

- `400 bad_username`
- `400 bad_email`
- `404 user_not_found`
- `403 email_unverified`
- `401 email_mismatch`
- `502 email_delivery_failed`

---

## `GET /api/characters`

- Auth: yes
- Purpose: list characters owned by authenticated user.

Success response:

- `characters[]`

Each character includes:

- `character_id`
- `user_id`
- `name`
- `snapshot_meta`

Errors:

- `401 auth_required/auth_invalid`

---

## `POST /api/characters`

- Auth: yes
- Purpose: create a character for authenticated user.

Request body:

- `name` string, min length 2

Success response (`201`):

- `character_id`
- `name`
- `user_id`
- `snapshot_meta`

Errors:

- `400 bad_json`
- `400 bad_character_name`
- `401 auth_required/auth_invalid`

---

## `GET /api/world/critical-items/policy`

- Auth: yes
- Purpose: read critical item maintenance policy.

Success response:

- `critical_item_policy[]`

Errors:

- `401 auth_required/auth_invalid`

---

## `PUT /api/world/critical-items/policy`

- Auth: yes
- Purpose: replace entire critical item policy list.

Request body:

- `critical_item_policy[]`

Success response:

- echoed `critical_item_policy[]`

Errors:

- `400 bad_json`
- `400 bad_policy`
- `401 auth_required/auth_invalid`

---

## `POST /api/world/critical-items/maintenance`

- Auth: yes
- Purpose: execute maintenance pass and emit recovery events.

Request body:

- flexible object; typically includes current tick and world items.

Success response:

- `events[]` (can be empty)

Errors:

- `400 bad_json`
- `401 auth_required/auth_invalid`

---

## `POST /api/world/presence/heartbeat`

- Auth: yes
- Purpose: upsert active session presence row.

Request body:

- `session_id` required (len >= 8)
- `character_name`
- `map_x`, `map_y`, `map_z`
- `facing_dx`, `facing_dy`
- `tick` (client-supplied, server clock still authoritative)
- `mode`

Success response:

- `ok`
- `now`
- `tick` (server authoritative tick)

Side effects:

- updates authoritative clock.
- upserts presence row keyed by `(user_id, session_id)`.
- prunes expired presence rows by TTL.

Errors:

- `400 bad_json`
- `400 bad_session_id`
- `401 auth_required/auth_invalid`

---

## `POST /api/world/presence/leave`

- Auth: yes
- Purpose: explicitly remove active presence row for a session.

Request body:

- `session_id` required

Success response:

- `ok`
- `removed` composite key string (`user_id:session_id`)

Errors:

- `400 bad_json`
- `400 bad_session_id`
- `401 auth_required/auth_invalid`

---

## `GET /api/world/clock`

- Auth: yes
- Purpose: fetch authoritative world clock.

Success response:

- `tick`
- `time_m`
- `time_h`
- `date_d`
- `date_m`
- `date_y`
- `wind_dir` the wind where the caller stands (`WindDir`): -1 calm, 0..7 the direction it blows from, N round to NW. Calm on dungeon levels 1 to 4. The client prints it on the date line under the map
- `console` the lines the world printed to the caller's character (`x-vm-character-id`) as time passed, `[{seq, text}]` oldest first, the newest 32 kept: "A torch burned out.", "A ring has vanished!", "A cloak has vanished!". The client prints those numbered above the last it printed, then the prompt; on its first poll of a session the log is history and nothing prints
- `world_objects_revision` bumps whenever any world object is added, deleted or moved; the client refetches the objects around it when it changes

Side effects:

- advances clock based on wall time and persists.

Errors:

- `401 auth_required/auth_invalid`

---

## `GET /api/world/presence`

- Auth: yes
- Purpose: list currently active presence rows.

Success response:

- `players[]`

Each player entry includes:

- `user_id`
- `username`
- `session_id`
- `character_name`
- `map_x`, `map_y`, `map_z`
- `facing_dx`, `facing_dy`
- `tick`
- `mode`
- `updated_at_ms`

Side effects:

- prunes expired presence rows, then persists.

Errors:

- `401 auth_required/auth_invalid`

---

## `GET /api/world/objects`

- Auth: yes
- Purpose: query active world objects from baseline + deltas.

Query params:

- `x` optional int
- `y` optional int
- `z` optional int
- `radius` optional int clamped `0..16`
- `limit` optional int clamped `1..200000`
- `projection` optional `anchor|footprint` (default `anchor`)
- `include_footprint` optional boolean-like (`1,true,on`)

Success response:

- `meta` object baseline/delta summary
- `query` normalized query values
- `objects[]` matching objects (with optional `footprint[]`)

Errors:

- `401 auth_required/auth_invalid`

---

## `POST /api/world/objects/look`

- Auth: yes
- Purpose: the server half of Look (`C_27A1_0C67`): an object's weight, the books it reads, and the search a Look within reach makes.

Request body:

- `actor_id` the caller's own avatar
- `target_key` an object on the map, or one held by the caller's character
- `request_id` optional, replays the stored receipt

Success response:

- `target` the looked-at object
- `weight` `GetWeight + Encumbrance`, in tenths of a stone
- `readable` `BOOK.DAT` qualities read, or `null`
- `search` `{secret_door, found[]}`, or `null` when no search ran
- `added[]`, `removed[]` the objects a lever, switch or crank (`C_27A1_4479`, `C_27A1_4672`, `C_27A1_433D`) put on the map, and the keys of those it deleted
- `changed`, `object_revision`

Errors:

- `401 auth_required/auth_invalid`
- `404` when the target is neither on the map nor held by the caller

---

## `POST /api/world/objects/use`

- Auth: yes
- Purpose: the original Use verb for doors, secret doors, chests, barrels, crates, light sources and food (sim-core `u6_world_use`, `seg_27a1`), and on the server for drinks, the rubber duck, the Gargish scroll, beehives, butter churns, wells, fishing poles and fountains (`net/use_household_runtime.ts`) and passthroughs, levers, switches and drawbridge cranks (`net/use_mechanism_runtime.ts`), picks and shovels (`net/use_dig_runtime.ts`), potions (`net/use_potion_runtime.ts`) and torches (`net/use_torch_runtime.ts`).

Request body:

- `actor_id` the caller's own avatar
- `target_key` an object on the map, or one held by the caller's character
- `request_id` optional, replays the stored receipt
- `wish` optional, a fountain's wish: what was typed at "Wish for: " after a Y, at most 9 characters. Without it a fountain asks
- `direction` optional, a pick's or shovel's answer to "Direction:", 0 North round clockwise to 7 Northwest. Without it a readied tool asks; anything else is `400 bad_direction`
- `whom` optional, a potion's answer to "On whom: ": the cell `{x, y}` chosen, on the drinker's level and at most 7 cells away in each axis (`SelectRange`). Without it a potion asks; anything else is `400 bad_whom`

Success response (HTTP 200, also for "Not now!" and "Out of range!" with `ok: false`):

- `target` the object after the use
- `message`, `message_text` the console result ("opened!", "closed!", "<name> is lit.", …); `message` 15 means a trap sprang, 17 that the server wrote the line itself ("You drink it.", "Done", "You need a bucket.", …)
- `search`, `found[]` whether the original searched (`C_27A1_09A1`) and what spilled onto the cell
- `trap` `{kind: "acid"|"poison"|"bomb"|"gas", hits: [{character_id, name, damage, poisoned, killed, hp, severity}]}` when a trapped chest or door opened (`C_27A1_28A3`), otherwise `null`
- `consumed`, `used_up` food was eaten (`C_27A1_5F43`), and the last of it deleted
- `inventory_changed` the caller's inventory gained, lost or changed an object (churn, well, beehive, fountain)
- `prompt` `"wish"` when a fountain asks "Make a wish?" (`message_text`); nothing changed. The client waits for a key and, after a Y, the line typed at "Wish for: ", then sends the Use again with `wish`
- `prompt` `"direction"` when a readied pick or shovel asks "Direction:" (`C_27A1_4FC6`); nothing changed. The client waits for an arrow or keypad key (anything else prints "nowhere." and ends the Use), then sends the Use again with `direction`. The answer's response carries `direction` (`"East."`), the end of the prompt's line, and `message_text`: "Not readied.", "You dig a hole.", "You find a gold nugget.", "You find a water fountain.", "Failed" or "No effect"; what a dig turned up is in `added[]`
- `prompt` `"whom"` when a potion asks "On whom: " (`C_27A1_3832`); nothing changed. The client opens the Use cursor and sends the Use again with `whom`; Esc prints "nothing". The answer's `whom` is `{character_id, name, hp, npc_status, invisible}` for the character standing in the cell, who gets the potion by its frame (awaken, cure, heal 1..30, poison, sleep, protection, invisibility, x-ray), with `lines` the console lines after "On whom: <name>" (`["", "No effect"]`, `["", "Done"]` or none), `show_hit`, `halo`, `xray`, and `consumed` (the potion is deleted). `whom` is `null` when no character stands there; nothing changes, and the client prints the name of the NPC or object it selected and "No effect", or "nothing"
- A torch (`C_27A1_2FD1`): a lit one is deleted with "A torch burned out."; an unlit one, with a hand free, is lit (frame 1, ObjStatus `LIT`, 200 minutes in its quantity) with "Torch is lit.", and readied in a free hand when it came from the bag. Of a stack, one torch is split off first: on the map it is a new lit object in `added` beside the stack, carried it is readied lit. `torch` is the torch lit; `lines` is `["", text]`. With both hands full: "No free hand to hold the torch." and nothing changes
- `wind_dir` the wind where the caller stands after the use, as in the clock; a fan turns it
- `speaks_gargish` true once the character has studied the Gargish scroll; Look then shows Gargish text
- `changed`, `object_revision`

Errors:

- `401 auth_required/auth_invalid`
- `403` when `actor_id` is not the caller's
- `404` when the target is neither on the map nor held by the caller
- `422 use_not_ported` for object types whose handler is not ported

---

## `POST /api/world/objects/ready`

- Auth: yes
- Purpose: Ready (`C_155D_144B`) a bag object onto the paperdoll, or Unready (`C_155D_1738`) a readied one back into the bag. The client sends it for a click on a bag object (not a container) or a paperdoll slot with no command waiting, as `seg_0C9C` does.

Request body (`contracts/world_ready_request.schema.json`):

- `actor_id` the caller's own avatar
- `target_key` with `ready: true`, an object in the caller's bag (coord use INVEN); with `ready: false`, one the caller has readied (EQUIP)
- `ready` `true` for Ready, `false` for Unready
- `request_id` optional, replays the stored receipt

Success response (HTTP 200, also for a refusal with `ok: false`):

- `ok` false when nothing changed
- `message_text` the line after the "Ready-"/"Unready-" one, following a blank line, or `""`. Ready: "Can't be readied!" (fits no slot), "Too heavy!" (its weight and what is readied pass ten times STR), "No place to put!" (the slot is full); the amulet of submission is refused silently. Unready: "Magical energy prevents you from removing the amulet." (it stays), "A torch burned out." (a lit torch is deleted)
- `halo` `true` when the invisibility ring or storm cloak went on or came off (the original plays its halo effect); readying the ring makes the character invisible, and unreadying it ends that
- `inventory_changed`, `changed`, `object_revision`

A torch is split off its stack when readied, and goes back onto the bag's torches when unreadied.

Errors:

- `400 bad_ready` when `ready` is not a boolean
- `401 auth_required/auth_invalid`, `403` when `actor_id` is not the caller's
- `404 object_not_found` when the target is not in the caller's bag (Ready) or not readied by the caller (Unready)

The older `equip` verb of `/api/world/objects/interact` keeps the same rules: an object Ready would refuse, or a torch, is `409 ready_refused` with the console text as the message. A readied amulet of submission cannot be dropped or put away (`409 object_stuck`). Dropping a readied lit torch deletes it instead (`C_155D_1666`): the response has `burned_out: true` and `message_text` "A torch burned out.".

A drop lands as `C_27A1_14DA` does. A breakable object (`D_1C12`) dropped more than a step away breaks: the response has `broke: true`, `message_text` "It broke!" and `lines`, and nothing lands (OBJ_1A1 and OBJ_07B land in their broken frame instead). An object dropped on an open container (`D_1C00`, `C_27A1_00A9`) that does not stand on a surface goes into it: `target` comes back with coord use CONTAINED and the container as its holder. A cell that cannot be walked into still takes a drop when it holds a surface (a table) or such a container.

A `drop` may carry `quantity`, the answer to "How many?" (`C_27A1_13BE`) for a counted stack in the bag: 1 to the stack's count, else `400 bad_quantity` (also for an object that is not counted). Less than the whole count splits the stack: `target` is a new object holding the part dropped, with the quality byte kept (QualQuan), and the rest stays held. Interaction responses carry the object's `amount`.

---

## `POST /api/world/actors/use`

- Auth: yes
- Purpose: the Use verb on an actor of the save's objlist (`C_27A1_6179` with an actor selected). Only the cow (`0x1AC`, `C_27A1_36E7`) is ported: it fills an empty bucket in the caller's bag with milk.

Request body:

- `actor_id` the caller's own avatar
- `npc_id` the actor's object number
- `request_id` optional, replays the stored receipt

Success response (HTTP 200, also for "Out of range!" with `ok: false`): `message`, `message_text` ("You need a bucket.", "The bucket of milk is too heavy for you.", "Done"), `inventory_changed`, `changed`, `object_revision`. The actor's place is its schedule's, or the save's for an actor without a schedule.

Errors:

- `401 auth_required/auth_invalid`, `403` when `actor_id` is not the caller's
- `404 actor_not_found` for an object number with no actor
- `400 not_usable` for an actor whose Use handler is not ported

---

## `POST /api/world/objects/use-on`

- Auth: yes
- Purpose: use a key or lock pick on a door or chest (`C_27A1_2D8E`).

Request body:

- `actor_id` the caller's own avatar
- `tool_key` a key (`0x040`) or lock pick (`0x03F`), on the map within one tile or held by the caller's character
- `target_key` an object on the map, or one held by the caller's character
- `request_id` optional, replays the stored receipt

Success response (HTTP 200, also for "Out of range!" with `ok: false`):

- `stage` `"tool"` when the tool itself was out of reach, otherwise `"target"`
- `tool`, `target` the objects after the use
- `tool_used_up` true when the last lock pick of a stack broke
- `message`, `message_text` the console result ("locked!", "unlocked!", "Key broke.", "No effect", …)
- `newline` whether the original prints a blank line before the result
- `changed`, `object_revision`

Errors:

- `400 use_not_key` when the tool is not a key or lock pick
- `401 auth_required/auth_invalid`
- `403` when `actor_id` is not the caller's
- `404 object_not_found` when either object is neither on the map nor held by the caller

---

## `POST /api/world/objects/reset`

- Auth: yes
- Purpose: discard object deltas and rebuild from pristine baseline.

Success response:

- `ok`
- `reset_at`
- `meta`

Errors:

- `401 auth_required/auth_invalid`

---

## `POST /api/world/objects/reload-baseline`

- Auth: yes
- Purpose: reload object baseline and clear deltas (same operational outcome as reset path).

Success response:

- `ok`
- `reloaded_at`
- `meta`

Errors:

- `401 auth_required/auth_invalid`

---

## `GET /api/world/snapshot`

- Auth: yes
- Purpose: get global world snapshot payload + metadata.

Success response:

- `snapshot_meta`
- `snapshot_base64` (nullable)
- `updated_at`

Errors:

- `401 auth_required/auth_invalid`

---

## `PUT /api/world/snapshot`

- Auth: yes
- Purpose: set global world snapshot payload.

Request body:

- `snapshot_base64` required
- `schema_version` optional (default 1)
- `sim_core_version` optional
- `saved_tick` optional

Success response:

- `snapshot_meta` (includes computed hash)
- `updated_at`

Errors:

- `400 bad_json`
- `400 bad_snapshot`
- `401 auth_required/auth_invalid`

---

## `GET /api/characters/{character_id}/snapshot`

- Auth: yes
- Purpose: get per-character snapshot payload + metadata.

Path params:

- `character_id` UUID-like string.

Success response:

- `character_id`
- `snapshot_meta`
- `snapshot_base64`

Errors:

- `404 character_not_found`
- `401 auth_required/auth_invalid`

---

## `PUT /api/characters/{character_id}/snapshot`

- Auth: yes
- Purpose: set per-character snapshot payload.

Path params:

- `character_id`

Request body:

- `snapshot_base64` required
- `schema_version` optional
- `sim_core_version` optional
- `saved_tick` optional

Success response:

- `character_id`
- `snapshot_meta`

Errors:

- `400 bad_json`
- `400 bad_snapshot`
- `404 character_not_found`
- `401 auth_required/auth_invalid`

---

## Route Not Found

Any unmatched route returns:

- `404 not_found`

## Client Mapping (Where UI Calls These)

Primary call sites in `modern/client-web/app.ts`:

- `netRequest(...)` common fetch wrapper
- `netLogin()`
- `netSaveSnapshot()`
- `netLoadSnapshot()`
- `netPollWorldClock()`
- `netPollPresence()`
- `netSendPresenceHeartbeat()`
- `netRunCriticalMaintenance()`
- account management helpers (`netSetEmail`, `netVerifyEmail`, etc.)

## Operational Notes

- Realtime is tick-scheduled polling + heartbeat, not websocket push.
- The server can advance world clock on read paths (`/health`, `/api/world/clock`, heartbeat path).
- Presence freshness depends on heartbeat cadence and server-side TTL pruning.
- Snapshot payloads are opaque base64 full-state blobs; metadata hash is SHA-256 of payload text.

## Security Caveat (Prototype)

This service intentionally uses insecure password handling during architecture work.

- Do not use real credentials.
- Do not expose this service publicly without hardening.
