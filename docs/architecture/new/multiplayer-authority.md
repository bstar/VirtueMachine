# Multiplayer authority contract

Status: adopted for the account/character, dialogue, movement, and item-lifecycle foundation.

## Product behavior and ownership

The goal is a complete, faithful Ultima VI experience on an account-based multiplayer foundation. Basic shared play already exists. Multiplayer is an architectural constraint for every new mechanic.

| Owner | State |
| --- | --- |
| Account | Authentication, recovery, owned character identities |
| Avatar | Position, movement sequence, dialogue and quest flags, intro phase, party roster, inventory ownership, grant receipts |
| Shared world | Original object availability, respawn deadlines, dropped objects, NPC physical positions and schedules, world clock |
| Connection | Presence/session identity and visual interpolation |
| Conversation session | Owning character, script cursor and transient VM variables |

Quest progression is never inferred from another avatar. Shared NPC talk flags from older saves are preserved as migration data; new personal talk state starts from the original baseline. A fresh character inherits the original baseline party. Existing character IDs and valid saved positions are preserved during migration.

## Original items and NPC grants

- Taking a portable original world object creates a distinct held clone. Its source is unavailable to everybody for exactly 300,000 ms, then becomes available again. The held clone survives that respawn. Gold and chests use the same delay.
- Original contained contents clone with a picked-up container; their baseline parent links remain intact for restoration. Player-created contents transfer to the carried container without duplication. Cloned descendants expire with an expired dropped container.
- Dropped clones retain the previous ten-minute expiration behavior; it is independent of original-source respawns.
- NPC grants execute from `OP_GIVEOBJ` (`seg_1703.c`, four factors) after the script evaluates this avatar's dialogue flags. They create character-owned clones and do not consume shared NPC inventory or start a shared cooldown. Source shape/frame and quality/quantity are preserved; nonstackable quantities produce independent instances.
- Grant receipts are keyed by character, request, NPC, and opcode location. The same request cannot grant twice. A later, separately eligible script execution can grant again; there is no invented once-per-account restriction.
- This does not complete the conversation VM: inventory predicates, item removal, special equipment effects, and other unsupported gameplay opcodes still need canonical rollout coverage. Granting a personal party member currently projects into that character's aggregate inventory.

## Commands and adapters

Every gameplay mutation resolves an authenticated owned character. An account ID is accepted as an alias only when it has exactly one character. Inventory reads and conversation replies enforce the same ownership boundary.

`GET /api/world/avatar?actor_id=ID` returns `{character_id, progress, checkpoint}`. `progress` is versioned and includes `position`, `movement_seq`, `conversation_seq`, `party_members`, `talk_flags`, `quest_flags`, `intro_phase`, `grants`, interaction receipts, and cached conversation replies.

Object interaction requests also accept `request_id`; successful results are persisted as personal receipts, including pickup and conversation start. A retry returns the same result without consuming another source or opening another session.

`POST /api/world/avatar/move` accepts `{actor_id, seq, dx, dy}`. Direction components are integers from -1 to 1, with at least one nonzero component. A new command must be the next sequence. A repeated sequence does not move again. Server collision checks decide the resulting position; both successful and blocked commands consume their sequence.

The browser predicts movement, submits commands in order, reconciles the resulting position, and waits for pending movement before object/conversation operations. Presence coordinates and interaction `actor_x/y/z` are compatibility fields and do not authorize movement. Ghost mode is a local diagnostic camera, not a multiplayer teleport command.

Original interaction routes remain adapters to the C status/containment decisions. Take and put use authoritative range anchors; C enforces adjacent Chebyshev reach on the same floor. Nested container roots determine reach, and another avatar's held container is inaccessible.

Conversation starts and replies accept `request_id`; the browser supplies a UUID. Replies cache their result before committing. The same ID with different session/topic data is rejected. Sessions belong to one character; another account cannot use their IDs. Personal flags, grant receipts, and cached replies persist together. Active cursors are transient: after a server restart, open a new conversation; retries of already committed replies can still return the cached result.

`x-vm-character-id` selects personal intro/clock metadata. Runtime profile headers remain compatibility metadata; the mandatory multiplayer availability rules above apply to the shared world, including `canonical_strict`. Future optional extensions must be negotiated as world/session rules, not chosen independently by a player request.

## Persistence, time, and recovery

`world.sqlite` stores versioned logical records in one SQLite transaction using WAL and full synchronous commits. Node uses `node:sqlite`; Bun uses its native `bun:sqlite`, including the pinned Nix shell version. Original JSON files are imported transactionally once and remain untouched as migration backups. Editing them after migration does not change live state. Corrupt JSON prevents migration instead of silently erasing that record.

The transaction includes accounts/tokens, characters and personal progress, object deltas and deadlines, clock, NPC schedule positions, critical policies, and interaction history. Request execution is serialized across async boundaries. Request bodies are buffered before a request joins the queue, and email delivery runs after its request has committed and left the queue, so slow clients or mail servers delay only their own response. On an exception, the in-memory state reloads from the last committed database state. Open conversations, which are not persisted, survive a rollback; only the session the failed request was stepping is closed.

Commands that change gameplay state commit immediately. Polling routes (`/health`, the world clock, presence heartbeats) checkpoint clock and presence progress at most every `VM_NET_CLOCK_PERSIST_MS` (default 5 s, capped at the clock catch-up window), so a restart or rollback replays the unsaved ticks from wall time. Idempotency receipts keep the newest 256 per character (`interaction_receipts`, `conversation_replies`).

Account creation is explicit: `POST /api/auth/login` with `create: true`. A plain login with an unknown username is rejected like a wrong password.

Each request captures a single `now_ms` input. Authoritative checkpoints contain clock, personal avatar state, object deltas, NPC states, and interaction history, with a stable SHA-256 hash. Command records include route, captured time, and gameplay request body. Authentication secrets and legacy presentation snapshots are outside gameplay hashes. The latest 256 checkpoints are retained by default (`VM_NET_CHECKPOINT_LIMIT`); this is a bounded diagnostic/recovery tail, not unlimited recording.

Bootstrap C replay tests and server interaction hashes remain separate diagnostics. The complete live runtime is not yet one C `SimState`: executable replay of every live server command through the final C/WASM runtime remains a later migration step. Current foundation fixtures replay movement/grants/lifecycles with explicit inputs and verify snapshot restoration and transaction rollback.

Passwords migrate to independently salted scrypt hashes. Recovery emails contain a cryptographically random single-use token; only its SHA-256 digest is persisted, with a fifteen-minute expiry. Successful reset revokes existing account tokens. Local legacy JSON backups can still contain their original credentials; they are migration backups, not active authentication records.

Global resets/reloads, critical-item maintenance, and shared snapshot writes require a username configured in `VM_NET_ADMIN_USERS`. Personal snapshots remain compatibility/presentation data; loading them cannot replace authoritative position, party roster, or inventory.

## Next gameplay sequence

Complete connected inventory/equipment and personal dialogue effects, then party mutation, combat and script effects, replacement of the temporary intro bridge, magic, canonical NPC path/action execution, travel/dungeons, and a complete quest playthrough. Preserve the working adapters while moving mechanics into C incrementally. Replacing polling or reorganizing the browser shell is secondary to those ownership boundaries.

### Door state and collision

Door use follows the same authority boundary as movement. `POST /api/world/doors/state` sends a desired `open` state, owned `actor_id`, stable `target_key`, and optional idempotency `request_id`. Sim-core validates range against the nearest server-computed footprint cell and applies original normal/secret-door frame rules; ordinary Use cannot unlock locked doors. Frame, shape, and tile overrides persist with world object deltas. Nearby players receive frames through the world clock, ordered by a monotonic checkpoint revision. Applying a server frame clears any legacy browser door toggle for that object. Objects that appear, vanish or move (a passthrough sliding, a lever's portcullis, food eaten to the last) bump `world_objects_revision` on the clock; when it changes, each client refetches the objects within 12 tiles and drops runtime entries the server no longer reports (baseline removals arrive through the hidden-objects meta).

Movement follows `C_1E0F_000F` for walkers: ground with `TERRAIN_FLAG_02` (water, cliffs, walls) stops the avatar and NPCs, unless an object tile with `IsTileBr` (TileFlag2 `0x04`, a lowered drawbridge) covers the cell. The port tested terrain `0x04` before, which let everyone walk on water. Swimming, flying and ethereal movers are not modelled yet.

Avatar movement and browser prediction share `modern/common/world_collision_runtime.ts`. NPC movement keeps its separate rules. Decorative doorframes are excluded from closeable-door collision. The regression originated when authoritative avatar movement reused NPC checks while Use still only toggled browser state: locally predicted passage was rejected by a server that still saw a closed door, producing a positional snapback. Castle entrance integration tests now cover opening, traversal, closing, retries, ownership, another player's projection, and restart persistence.

### Use verb (original handlers)

`POST /api/world/objects/use` carries the original Use verb: owned `actor_id`, stable `target_key`, optional `request_id` (same receipt/replay rules as doors). The server resolves the target (on the map, or held directly by the character), finds any "Not now!" blocker on the target cell, and calls sim-core `u6_world_use`, a port of the `seg_27a1.c` dispatcher and handlers:

| Type | Original handler | Behavior |
| --- | --- | --- |
| doors `0x129`–`0x12c` | `C_27A1_2A44` | frames 0–3 open, 4–7 closed (toggle bit 2); 8–11 "locked", 12–15 "magically locked!" |
| secret door `0x14e` | `C_27A1_32FA` | toggles bit 0, prints nothing |
| chest `0x062` | `C_27A1_2BBC` | frame 0↔1 "closed!"/"opened!", then a search after opening; locked frames "No effect"; carried chests "Not usable" |
| barrel `0x0ba`, crate `0x0c0` | `C_27A1_6179` case | frame 1 opens silently, other frames print "Not usable"; both then search |
| fireplace, brazier, candelabra, campfire, candle | `C_27A1_31F6` | toggles bit 0, "<name> is lit." / "<name> is doused."; brazier with frame bit 2 is "Not usable" |
| food `0x05f`, `0x060`, `0x080`–`0x085`, `0x087`, `0x0b4`, `0x0b8`, `0x0d1`, `0x0d2`, `0x109` | `C_27A1_5F43` | "You eat the food."; `SubQuan` one of a counted stack, otherwise `DeleteObj`. On the map within one tile, or carried |
| drinks `0x073`–`0x075` | `C_27A1_4E6F` | "You drink it."; `DeleteObj` and `DrunkCounter++` (per character, in progress) |
| rubber duck `0x0a9` | `C_27A1_60BD` | "Squeak!" and sound 22 (played by the client) |
| Gargish scroll `0x061` | `C_27A1_47E0` | "You study the scroll!"; sets `D_2CA8` (per character `speaks_gargish`) so Look shows `&` Gargish text |
| beehive `0x0b6` | `C_27A1_37D3` | `SetType` of a carried honey jar `0x0b7` (quality 0) to honey `0x0b8`, "Done"; else "You need a honey jar." |
| butter churn `0x0b5` | `C_27A1_376D` | deletes carried milk `0x0b4`, gives butter `0x060` and a bucket `0x0b2`, "Done"; else "You need some milk." |
| well `0x0e9` | `C_27A1_3661` | needs a carried bucket `0x0b2` and `STREN*20 >= WeightInven+WeightEquip+32`; swaps it for a bucket of water `0x0b3`, "Done"; else "You need a bucket." / "The bucket of water is too heavy for you." |
| fishing pole `0x108` | `C_27A1_4D46` | looks for wet terrain NW of, under and SE of the actor only (the original's loop adds its outer index to both coordinates); "You need to stand next to water." when none. Then unless `CaughtFish`, `OSI_rand(0,4)==0` catches: "Got it!" and a fish `0x109`, or "Got it, but can't carry it." when `STREN*20 < WeightInven+WeightEquip+5`; otherwise "Didn't get a fish." `CaughtFish` clears when the game hour changes |
| fan `0x0d4` | `C_27A1_60D6` | "You feel a breeze." The wind turns one step clockwise (calm becomes N), then `C_0A33_1355(0)` rolls `C_0A33_12F6` again, so it may change at once. Every player sees the new wind; see the wind note below |
| fountain `0x0ea` | `C_27A1_4E9B` | "Make a wish?" (straight after the name, no blank line) waits for a key; only Y (upper-cased) goes on to "Wish for: ", a line of up to 9 printable characters (Esc clears it). A case-insensitive match of `D_1D3F` (Food, Mutton, Wine, Fruit, Meat) then `OSI_rand(0,4)==0` gives a portion of meat `0x081`: "You got food." or, when `STREN*20 < WeightInven+WeightEquip+2`, "You got food, but you can't carry it."; a failed roll is "Failed", an unknown wish "No effect". The original's loop runs to 10 over the five-word table and so also compares against whatever strings follow it; only the five words match here. ScummVM swaps "Failed" and "No effect" and lists "Mead"; the original is kept. The first Use returns `prompt: "wish"` and changes nothing; the client asks and sends the wish with a second Use |
| passthroughs `0x116`, `0x118` | `C_27A1_5DF2` | frame 0: `MoveObj` up (`0x116`) or left (`0x118`), frame `|2`, "Open the passthrough."; other frames: "Not now!" when an actor stands on the cell it slides back into, else `MoveObj` back, frame `&1`, "Close the passthrough." Run by the server (`net/use_mechanism_runtime.ts`); the new position reaches other players through `door_states` |
| lever `0x10C`, switch `0x0AE` | `C_27A1_4479`, `C_27A1_4672` | always flip frame bit 0; with nonzero quality, walk every `OBJ_12D` marker of that quality on the level in Link order: a portcullis `0x136` (lever) or force field `0x0AF` (switch) at the marker is deleted, otherwise one is added (lever frame 3 when the marker's frame has bit 1, else 1; switch frame 0). A lever stops at a marker with an actor on it, "can't close the portcullis.", keeping earlier changes. Lines: "Switch the lever, " / "Operate the switch, " then "strange, nothing happened." or "you hear a noise." Added barriers are lasting spawned objects; other players see them through `world_objects_revision` |
| crank `0x120` | `C_27A1_433D`, `C_27A1_3F47` | the bridge tile (`0x10D`) of the crank's quality: from a raised bridge's left tile (frame 6), unless something stands on the first width-2 tiles of a water row, rows of 3, 4s and 5 run south from one row down and one tile right until a landing tile (`D_1D0A`: `0x10`, `0x1C`, `0x20`, `0x2C`, `0xD6`), which gets 0, 1s and 2, "Open the drawbridge."; from a lowered bridge's top-left tile (frame 3), unless anything is on any of its tiles, every row goes and a raised row of 6, 7s and 8 goes one row up and one tile left, "Close the drawbridge."; otherwise "Strange, nothing happened.", "Can't open the drawbridge." or "Can't close the drawbridge.". Deviation, as in ScummVM: the original takes the first bridge tile of that quality anywhere on the level, and every bridge has quality 0, so Serpent's Hold's crank would work Castle British's bridge; the server takes the bridge within 8 tiles of the crank. The chain animation is not shown |
| pick `0x067`, shovel `0x068` | `C_27A1_4FC6` | must be readied, else "Not readied." after a blank line; then "Direction:" waits for an arrow or keypad key (anything else ends with "nowhere."). The cell that way: on the surface, (0x2c3, 0x343) with no hole `0x134` gets one of quality `0x13`, "You dig a hole."; on dirt floors `0x06c`–`0x06f` of levels 1 to 4, `OSI_rand(0,31)==0` gives a fountain `0x0ea` ("You find a water fountain."), else `OSI_rand(0,9)==0` a gold nugget `0x059` ("You find a gold nugget."), else "Failed"; anywhere else "No effect". The first Use returns `prompt: "direction"`; the client asks and sends `direction` with a second Use (`net/use_dig_runtime.ts`) |

Searching (`C_27A1_09A1`) follows an opened chest and every on-map barrel or crate Use. When the container's frame is 0, everything directly inside it except `OBJ_150`/`OBJ_151` moves onto the container's cell, in `FindInv` order (baseline file order, then objects added later). Nested contents stay in their own containers. The response carries `search: true` and the moved objects as `found`. The client prints "Searching here, you find …" from them using `C_27A1_0841`: a count for `QuanType` 4 (gold, whole `Amount`) or 2 (quantity byte, unless lit), the tile's article otherwise. The look strings' `/` and `\` plural markers are rendered from the console's last printed number, as `CON_putch` does. Spilled baseline objects persist as moved deltas.

On-map targets outside `CLOSE_ENOUGH(1)` answer "Out of range!" with HTTP 200 and `ok: false`, as do "Not now!" refusals, so the client prints them like the original console. Unported types return 422 `use_not_ported` and the browser keeps its prior fallback. Changed frames persist as world object deltas and reach nearby players through the clock's `door_states`, which now carries every ported Use type.

`POST /api/world/objects/look` carries the authoritative half of the original Look verb (`C_27A1_0C67`) for objects: owned `actor_id`, `target_key` (on the map, or held by the character), optional `request_id` with the same receipts. It returns `{ok, target, weight, readable, search, changed, object_revision}`:

- `weight` is `GetWeight + Encumbrance` in tenths of a stone. Gold and reagents weigh a tenth of their type weight per unit, stackables multiply by the quantity byte, a lit torch counts as one, 255 means immovable, and every nested object counts.
- `readable` is null unless `C_27A1_06D7` allows reading: signs always, books when carried or within one tile. On the map it lists the nonzero qualities of every object on the cell, as the original loops `FindLoc`; carried, just the object's own.
- `search` runs `C_27A1_09A1` when nothing was read and the object is on the map within one tile. A hidden secret door (`0x14E`, even frame) gets bit 0 set and reports `secret_door: true`. An ignorable object hands the search to the first non-ignorable object on its cell (`C_27A1_0919`). Anything but a closed chest, crate or barrel then spills its direct contents like a Use search; terrain-damage tiles and spellbooks return `search: null`.

The client words the result exactly as the original console does. `legacyLookTextRuntime` covers the `C_27A1_0841` count or article, ". It weighs" / ". They weigh" " %d.%d stones", the damage and armour clauses from the `seg_2337` tables, the readable ":" and `BOOK.DAT` text, the clock and sundial time, the period rules and the search line. Everything goes through `LegacyConsoleWriterRuntime`, a port of `CON_printf`/`CON_putch`: numbers set the plural flag, `/` and `\` markers, `<`/`>` rune font (font codes with bit 7 set, drawn from `u6.ch`), `&` Gargish spans, and `%\`/`%^` rune glyphs. The plural flag persists across commands in `state.consolePlural`, as `D_049D` does. Map tiles, actors and darkness (tiles 0xFF and 0x1BC) are worded on the client with no server call.

`POST /api/world/objects/use-on` carries the key and lock pick Use (`C_27A1_2D8E`): owned `actor_id`, `tool_key` (a key `0x040` or lock pick `0x03F`), `target_key`, optional `request_id`. Both objects must be on the map or held by the character. A tool on the map must be within one tile, as `C_27A1_6179` checks before it asks "On " (`stage: "tool"`, "Out of range!" after a blank line). Then sim-core `u6_world_use_key`, in the original order:

- an on-map target out of reach prints "Out of range!" and anything but a door or chest "No effect", both straight after the target name;
- a lock pick breaks when `OSI_rand(1,30) < (45 - GetDex) / 2`, prints "Key broke." and loses one of its stack (the last one is deleted);
- a key fits a nonzero quality equal to the target's; a lock pick fits quality 0; otherwise "No effect";
- doors (`C_27A1_2A44` with a key): open frames "Can't (Un)lock an opened door", 4–7 "locked!" and 8–11 "unlocked!" (frame `^ 0xc`), 12–15 "magically locked!"; chests (`C_27A1_2BBC`): frame 1 "locked!" → 2, frame 2 "unlocked!" → 1, others "No effect".

It returns `{ok, stage, tool, tool_used_up, target, message, message_text, newline, changed, object_revision}`. A tool that is not a key answers 400 `use_not_key`. The client starts the flow from the Use cursor: clicking a carried key or lock pick in the inventory, or using one on the map, prints "Use-<key>" and opens a second cursor; the target prints "On <name>" and the result, and Esc prints "On nothing".

Characters now carry the original attributes (`progress.stats`: STR, DEX, INT, HP, level, experience, magic, `NPCStatus` and the curse bit), seeded from the baseline `objlist` record of the party leader (actor 1 for the avatar). `GetStr`/`GetDex`/`GetInt` apply the curse penalty and sleep rule from `seg_2337`. The server's `OSI_rand` is `crypto.randomInt`, or a repeatable mulberry32 sequence when `VM_SERVER_RNG_SEED` is set. Deviation: the rolls the passing of time makes (the wind) use a second stream from the same seed. The original has one `OSI_rand`, but its clock moves only between commands; the server's moves with the wall clock, and a shared stream made every seeded roll depend on how many game minutes had passed.

Traps (`C_27A1_28A3`) spring when a trapped chest or door opens (an `OBJ_151` of quality `0x16` inside it). The response's `message` is `TRAP` (15), the frame still changes and a chest is still searched; the trap object is deleted first, so it is never found. `OSI_rand(0,3)` picks the trap:

- 0 acid: "Acid!", the opener loses `OSI_rand(1,20)` hit points;
- 1 poison: "Poison!", the opener is poisoned;
- 2 bomb: "Bomb!", every actor the explosion reaches loses `OSI_rand(1,20)`, drawn in hit order;
- 3 gas: "Gas!", every actor the explosion reaches is poisoned.

`Explosion` (`C_2FC1_10D2`) is ported in `modern/net/trap_runtime.ts`: 16 Bresenham missiles, traced in 16ths of a tile, toward the `D_2BDA`/`D_2BEA` offsets. A path passes a tile that is not `IsTileNos`, or a window next to the centre, and stops at an object whose tile blocks missiles, after collecting the actors before it. Hits are ordered by actor number, then the actors on the centre cell follow. The centre is the trapped object's cell (or the opener's, for a carried chest). Damage goes through `LooseHP`: no more hit points than the damage leaves the character at 0 with the `DEAD` bit. Each hurt actor prints `COMBAT_displaySeverity`'s line ("critical!", "heavily/lightly/barely wounded.", nothing above three quarters of `MaxHP` or at 0). The response carries `trap: {kind, hits: [{character_id, name, damage, poisoned, killed, hp, severity}]}`, and the client prints the heading, a newline and each severity line in place of "opened!".

Known approximations and gaps:

- "Not now!" uses runtime-added objects, NPCs and avatars as cell blockers. Baseline floor tiles and wall decor sharing a door cell are not counted, because the port does not model the original `FindLoc` link order.
- Traps reach player characters only: the server does not model NPC or monster hit points, so they are neither hurt nor ordered among the hits. Characters online and standing in range count, in `state.characters` order as their actor numbers. Poison is recorded in `NPCStatus` but does no harm over time yet, and a character killed by a trap stays at 0 hit points: the avatar death sequence (`C_1E0F_4B6A`) and party reshuffle are not ported. The client has no hit point display fed by the server yet.
- Explosion cell order assumes actors come before other objects in `FindLoc`, so an actor sharing a cell with a missile-blocking object is always hit.
- The console's plural flag (`D_049D`) carries across Look and Use output only. Conversation and other console text do not update it yet.
- Look gaps: the spellbook page view and the actor inventory display (`C_27A1_02D9`) are not shown. Party members other than the avatar are not named by their character names. The `0x4DC`/`0x4DD` retarget to a neighbouring object is not ported, and `FindLoc` cell order (readable texts, the ignorable retarget) uses the server's anchor order. The `*` page pause shows the whole text at once. Gargish text between `&` markers is hidden until the character has studied the Gargish scroll (`D_2CA8`, kept per character).
- Look's reach for searching and reading is measured to the object's nearest footprint cell, not the exact cell clicked.
- Offline Look describes objects from the local object layer: it does not weigh contents and does not search.
- A spilled chest stays open. Its baseline contents follow the server's usual take/respawn policy once picked up (a multiplayer deviation).
- Eating has no effect beyond using the food up, as in the original. An eaten baseline object is removed for good, not respawned like a taken one. Carried objects are used from the inventory with the Use cursor; "Must be in your hand." (another party member's equipped object) does not arise, because each player commands one character.
- Dug objects (the hole, a nugget, a fountain) persist as spawned world objects; the original adds them with `AddObj` as temporary objects that go when their area is reloaded. Other players see them through `world_objects_revision`.
- The household handlers (drinks, duck, scroll, beehive, churn, well, fishing pole, fountain) run in `net/use_household_runtime.ts`, not sim-core, because they work on the character's inventory and progress. `DrunkCounter` and the Gargish flag are per character, not per party. Drunkenness is counted but has no effect yet. `CaughtFish` is per character (the game hour of the catch). Fish from `AddInvObj` go first in the original's inventory chain; here they are appended. The cow (an actor) and the gem are not ported. `FindInvType` here is the character's direct inventory, as in the original; given objects are appended at the end of the inventory, except that `GiveObj` of a counted type (QuanType 2, such as meat) adds one to the first carried, not readied, quality-0 stack below `0x90`, as the original does. Other players keep moving while one stands at the fountain's prompt; the original paused the game.

Wind (`WindDir`, `D_2C53`) is one value for the world, not the party's. The server starts it from the saved game (`OBJLIST` offset `0x1bfa`, `0xff` calm) and rolls `C_0A33_12F6` once a game minute: one roll in 64 changes it to `OSI_rand(0,8)-1`. The original makes the wind calm whenever the party is on dungeon levels 1 to 4; here the world's wind carries on and players on those levels are shown calm, so a player leaving a dungeon finds the surface wind at once instead of calm until the next roll. A fan used on levels 1 to 4 does nothing to the world's wind, as its turn would be calmed straight away there.
- Offline (unauthenticated) play still uses the legacy browser door toggle, which can open locked doors.

Readying (`POST /api/world/objects/ready`, `common/u6_equipment.ts`) follows `C_155D_144B` and `C_155D_1738`. The paperdoll slot comes from the object's tile (`STAT_GetEquipSlot`); two-handed objects take the right hand and mark the left (TIL_185), rings the right finger then the left, and a one-handed object goes to the other hand when its own is full. Ready refuses "Can't be readied!", "Too heavy!" (`TypeWeight` plus everything readied above ten times STR) and "No place to put!"; the amulet of submission is refused silently, as `InsertObj` does outside the scripts. A torch is split off its stack. Unready keeps the amulet on ("Magical energy prevents you from removing the amulet."), deletes a lit torch ("A torch burned out.") and puts an unlit torch back onto the bag's quality-0 torches. The client sends it as `seg_0C9C` does: with no command waiting, a click on a bag object readies it (containers excepted: they would open, which is not ported) and a click on a paperdoll slot unreadies it. The paperdoll and the bag grid (`C_155D_07E0`, `C_155D_0CF5`) are drawn from the server's inventory: readied objects on the paperdoll, the rest in the bag.

Drop now starts as `C_27A1_14DA` does: "Drop-" waits for a click on a bag object or a paperdoll slot, then prints its name and "Location:". A map cell at the first pick prints "Drop-nothing", Esc "Drop-what?". A readied amulet of submission stays on and a readied lit torch burns out (`C_155D_1666`). A counted stack asks "How many? " (`C_27A1_13BE`, up to four characters): Enter on nothing drops all of it, and Esc, anything not a number, 0 or too many end the drop with "How many? 0". The server splits the stack. Offline play keeps the click-selected object.

Potions (`net/use_potion_runtime.ts`) follow `C_27A1_3832`: "On whom: " takes a cell within 7, the frame picks the effect, a target already in that state prints "No effect" and still uses the potion up, and a target not under player control prints "No effect" and keeps it. Every player character counts as under player control, so a potion works on another player's character as on a party member. The server resolves only characters; for an NPC or an object in the cell the client prints the name and "No effect", for an empty cell "nothing", and the server changes nothing. Invisibility is kept with the character's attributes (ObjStatus `INVISIBLE`, beside `CURSED`). The poison and sleep immunities use `D_3522_0242`'s `MONSTER_IP` and `MONSTER_UN` bits by type, as the original does (its comment notes `MONSTER_UN` may be a slip for `MONSTER_IS`); a player character is human and has neither.

Torches (`net/use_torch_runtime.ts`) follow `C_27A1_2FD1`: Use puts out a lit torch for good, or lights an unlit one into a free hand, splitting one off a stack. A lit torch's quantity is the 200 minutes it burns. Torch gaps: the client has no lighting yet, so a lit torch does not light the dark.

As each game minute passes, `C_0A33_1355`'s pass runs over every character in the world (`net/status_minute_runtime.ts`), on the clock's own RNG stream:
- A readied lit torch burns a minute half the time, and burns out at the end.
- An invisibility ring, regeneration ring or storm cloak vanishes on its one-in-1001 roll. A regeneration ring heals a point a minute.
- Invisibility (unless a ring keeps it), protection, the curse, paralysis and sleep wear off on their rolls against INT or STR.
- Poison takes a hit point one minute in eight, unless the character is protected.

A dead character is out of the party and is skipped. Deviation: a player's character only takes part while a session reports it in the world, since an offline character's time does not pass. What the pass prints goes to the character's `console_log` in its progress, which the clock returns. Not run yet: charm, the light radius, the storm cloak's spell, and the world-wide rolls (eruption, powder kegs, spell timers).

Harmful ground (`C_0A33_0FEB`, `TerrainDamage`) strikes a character as it steps onto the cell and again at each game minute it stays there, unless a step already struck since the last minute (`IsSkipSomeTest`). The map tile counts first, then the tiles of objects on the cell. Webs may paralyze ("`%s is stuck in a web!"), swamps poison (readied swamp boots keep it off), poison fields poison, fire, lava and the like take 1-8 or 1-30 hit points, and sleep fields put the character to sleep; protection wards off all of it. The lines go to the console log. Step rolls come from the command stream, minute rolls from the clock's.

Potion gaps: the hit flash (`COMBAT_showHit`), the magical halo, the sleeping shape (`SetTypeUnconscious`) and the white potion's moment of x-ray vision are not drawn; the result's `show_hit`, `halo` and `xray` carry them for when they are. Sleep, poison, protection and invisibility wear off and poison bites as time passes (below); they do not yet hide a character from monsters or stop it moving. Clicking a party portrait to choose the target is not ported.

Readying gaps:

- `InsertObj` links a readied object at the front of the actor's inventory chain, which decides which hand a second weapon shows in after a reload. The server keeps the object's place, so the hands may swap compared with the original.
- Readying the invisibility ring (`0x102`) makes the wearer invisible, and unreadying, dropping or putting it away ends that (`C_155D_144B`, `C_155D_16E7`); `/objects/ready` answers `halo: true` for the ring and the storm cloak. The storm cloak's `SpellFx[13]` and the readied-weapon combat stats are not modelled yet. Drop lands as `C_27A1_14DA` does: a breakable thrown more than a step breaks ("It broke!"; a counted stack loses the count thrown, OBJ_1A1 and OBJ_07B land in their broken frame), and an object dropped on an open container that is not standing on a surface goes inside it. A cell also takes a drop when it holds a surface (a table). The missile flight (`COMBAT_Missile`), which can stop a throw short, is not modelled: the port keeps its five-cell range and the target-cell check.
- The paperdoll in conversation is still drawn by the older first-fit resolver from `objblk` rows, not `C_155D_07E0`, and does not show TIL_185.
- The older `equip` verb of `/objects/interact` keeps Ready's refusals (`409 ready_refused`) but readies a torch only through `/objects/ready`.
