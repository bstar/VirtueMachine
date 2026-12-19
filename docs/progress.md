# Multiplayer foundation implementation checkpoint — 2026-10-28

- Account-owned characters resolve all inventory and conversation mutations; movement uses sequenced server commands and server-owned positions.
- Dialogue flags, intro phase, party roster, and grant receipts live in personal character progress. Legacy shared flags remain preserved as migration data.
- Original pickup sources now respawn after five minutes; NPC GIVEOBJ execution creates independent inventory clones under each avatar's script eligibility.
- Original container contents clone independently; player-created contents transfer without duplication.
- SQLite atomically persists accounts, avatars, world object deltas, clocks, NPC schedule positions, and interaction logs. Original JSON files remain migration backups.
- Passwords migrate to salted scrypt hashes; recovery uses expiring single-use tokens and the Account panel provides a reset form.
- Fresh dev setup generates missing real OPL recordings instead of silently selecting the interim synth.

- Use verb (2026-12-01): doors, secret doors, chests and light sources run the original `seg_27a1` handlers in sim-core (`u6_world_use`) behind `POST /api/world/objects/use`, with original console text, "Not now!"/range refusals, receipts, persistence and nearby projection. Chest spilling, traps and keys remain.
- Container search (2026-12-02): opening a chest, and using a barrel or crate, runs `C_27A1_09A1`. The contents spill onto the container's cell in `FindInv` order, and the client prints the exact "Searching here, you find …" line: `C_27A1_0841` counts or articles, `CON_putch` plural markers, ", "/" and " separators. Trapped opens are refused until traps are ported. Fixed a reload bug where a moved baseline object with no holder regained its baseline container key.

- Look (2026-12-02): the Look verb now prints the original console text. That covers counts and articles, plural markers, weight in stones, damage and armour, clocks and sundials, darkness, and actors without a period. Signs and books show their `BOOK.DAT` text, including rune glyphs and hidden Gargish. Looking within reach searches: it spills a bag's or open container's contents and reveals secret doors, through the new `POST /api/world/objects/look`. A shared console writer (`CON_printf`/`CON_putch` port) now produces both the Look text and Use's search line.
- Keys and lock picks (2026-12-02): Use a key or lock pick, then choose a door or chest ("On "), through `POST /api/world/objects/use-on` and sim-core `u6_world_use_key` (`C_27A1_2D8E`, `C_27A1_2A44`, `C_27A1_2BBC`). Keys fit locks of the same quality, picks fit quality 0 and break against dexterity. Characters now carry their original `objlist` attributes, and the server has an `OSI_rand` (seedable with `VM_SERVER_RNG_SEED`).
- Traps (2026-12-02): trapped chests and doors spring acid, poison, a bomb or gas (`C_27A1_28A3`) instead of refusing to open. Bombs and gas use a port of `Explosion`'s 16 missile paths against walls, windows and blocking objects, damage goes through `LooseHP`, and the console prints the trap and each `COMBAT_displaySeverity` line. Only player characters are hit for now.
- Food (2026-12-02): Use on food prints "You eat the food." and uses one up (`C_27A1_5F43`), on the map or from the inventory. The Use cursor now works on any carried object with a ported handler. Get now refuses by weight as the original does, so bread, meat and candles on tables can be taken.
- Household Use (2026-12-02): drinks ("You drink it.", `DrunkCounter`), the rubber duck ("Squeak!"), the Gargish scroll (Look then shows Gargish), the beehive (honey jar to honey), the butter churn (milk to butter and a bucket) and the well (bucket to a bucket of water, with the original strength check) run on the server and persist in the character's inventory and progress. Drunkenness has no effect yet. The fountain asks "Make a wish?" and takes a typed wish at the console; food, mutton, wine, fruit or meat comes true one time in five. Wind is back: the server keeps one wind for the world from the saved game, changes it one game minute in 64 as the original does, and shows calm on dungeon levels 1 to 4; the fan turns it ("You feel a breeze."), and the date and wind line (`DateMsg`) is drawn under the map. The fishing pole catches one fish an hour from water NW, under or SE of the character, keeping the original's diagonal-only search. Passthroughs slide open and shut ("Not now!" when someone stands in the way). Levers and switches raise and lower every portcullis or force field at their markers across the level. Cranks lower and raise drawbridges, building the bridge row by row to the shore as the original does. Fixed: walkers now stop at water and other `TERRAIN_FLAG_02` ground, and a lowered drawbridge carries them across. The clock now carries `world_objects_revision`, so every client refetches nearby objects when another player adds, removes or moves one. Fixed: moving a baseline object no longer drops a frame, amount or type persisted for it earlier.
- Ready, Unready and digging (2026-12-02): clicking a bag object readies it and clicking a paperdoll slot unreadies it, through `POST /api/world/objects/ready` and the original rules (`C_155D_144B`, `C_155D_1738`): slots by tile, both hands for two-handed weapons, ring fingers, "Can't be readied!", "Too heavy!", "No place to put!", the amulet of submission, and torch splitting and burning out. The player's paperdoll and bag grid now come from the server's inventory, with readied objects only on the paperdoll. A readied pick or shovel asks "Direction:" and digs (`C_27A1_4FC6`): the pirates' cave hole, and gold nuggets or a fountain on dungeon dirt. Drop now asks for its object first, as the original does ("Drop-", then the bag or paperdoll, then "How many? " for a stack, then "Location:"); part of a stack is split off on the server, a readied lit torch burns out and the amulet of submission stays on. The older `equip` interact verb keeps Ready's refusals.
- Potions (2026-12-02): Use a potion, then choose someone at "On whom: " (`C_27A1_3832`). The frame decides: orange awakens, red cures poison, yellow heals 1 to 30, green poisons, blue puts to sleep, purple protects, black makes invisible, white gives x-ray vision ("Done"). "No effect" follows for a target already in that state, the potion still used up. The server applies it to the character standing in the chosen cell; NPCs, objects and empty cells print "No effect" or "nothing" and keep the potion. Characters now carry ObjStatus `INVISIBLE`.
- Torches and Drop quantities (2026-12-02): Use a torch to light it into a free hand (one split off a stack) or put it out for good (`C_27A1_2FD1`). Drop asks "How many? " for a stack (`C_27A1_13BE`) and the server splits it; dropping a readied lit torch burns it out. The world clock's rolls (the wind) now have their own seeded stream, which fixed a timing-dependent contract test.
- Time passing (2026-12-02): every game minute, characters in the world run the original status pass (`C_0A33_1355`). Lit torches burn down and out, magic rings and the storm cloak may vanish, a regeneration ring heals, invisibility, protection, the curse, paralysis and sleep wear off, and poison takes hit points. The lines it prints reach the player through the clock's `console` log.
- Throwing and containers (2026-12-02): a breakable object dropped more than a step away breaks ("It broke!"), and one dropped on an open container goes inside it (`C_27A1_14DA`).
- Harmful ground (2026-12-02): webs, swamps, poison, fire and sleep fields and lava strike characters who step on them and each minute they stay (`C_0A33_0FEB`).
- Death and return (2026-12-02): paralyzed, sleeping and dead characters cannot step; a dead Avatar hears KAL LOR and wakes healed in Lord British's castle with its belongings (`C_1E0F_4AFA`, `C_101C_0ACC`). Each player returns on its own and the clock does not jump.
- Light (2026-12-02): a readied lit torch keeps the night at light 4 around its bearer, as in `C_0A33_1355`. Lamps and other light sources now flood their light as `C_1100_0131` does, so it no longer shines through walls. Light at dawn and dusk is no longer cut to 4, and the Avatar's view floods only one cell past the screen. Paralyzed, sleeping and dead characters fail to respond to commands (`D_356A_00DF`).
- Sextant (2026-12-02): Use reads latitude and longitude from Lord British's throne (`C_1944_42AC`), on the surface and in the Gargoyle lands; elsewhere it is "Not usable".
- Runes (2026-12-02): Use a rune of virtue and say its mantra at "Mantra: " beside the shrine's moonstone; the force field falls and the gargoyle eggs within 20 tiles are destroyed ("Done", `C_27A1_4B98`). Elsewhere it is "No effect"; another mantra is "Wrong mantra!". The flash and chord of `C_1944_0085` are not played yet.
- Moongates and levels (2026-12-02): blue moongates rise on the buried moonstones' places while either moon is up, and go when both are down (`C_0A33_121A`). Stepping onto one goes to the moonstone of the phase of the moon nearer the top of the sky, or to the shrine of Spirituality for the ten minutes after midnight (`C_1E0F_184D`). Red gates follow their quality. Moonstones can be buried with Use ("buried." or "Cannot be buried here!"), and taking one back up closes its gate. Ladders (Use) and cave entrances and holes (by stepping) change level by the original's block folding (`C_101C_089E`). The moonstone places are read from the saved game's OBJLIST and persisted with the clock.
- Walking (2026-12-02): the avatar's collision is now the original `C_1E0F_000F` walker rule, on the client and the server alike. An object stops a walker only when its tile's terrain has `TERRAIN_FLAG_02`; a bridge tile (`IsTileBr`) carries it over impassable ground. Before, every multi-tile object and a fixed list of types counted as solid, so beds, fireplaces and cave mouths could not be entered. NPC schedule pathing still uses the old rule.
- Dungeon objects (2026-12-02): the five dungeon levels now have their objects: ladders, entrances, chests, monsters' eggs and the rest. `tools/sync_assets.sh` expands a new game's `lzdngblk` (five object blocks, then the new game's OBJLIST) into `objblkai`..`objblkei`, as the original names them in a saved game. Server and client load them as areas 64 to 68 (keys `a40i…`..`a44i…`). A ladder down from 930,210 lands on level 1's ladder up, which leads back. To add them to an existing runtime folder, rerun the sync, or run `bun modern/tools/extract_lzdngblk.ts <ultima6>/lzdngblk <dir>` and copy the five files into `modern/assets/runtime/savegame` and `modern/assets/pristine/savegame`.
- Orb of the moons (2026-12-02): once its use is learned (talk flag 5, bit 5), Use asks "Where: " and opens a red moongate on a cell within two of the user (`C_27A1_5789`). Where it leads depends on that cell's place around the user: beside the user on its row it leads nowhere, and Lord British's castle is up and to the left. A blocked cell, or one too far, is "Failed", and so is Esc, as the original's cancelled selection is out of reach. On the map the orb is "Not usable". The fade and animation are not shown.
- Telescope (2026-12-02): Use moves the view to the telescope and asks "Direction-" (`C_27A1_5A97`). Given a direction, the view moves that way up to 41 tiles, seeing through walls and darkness, and stops at the first map tile of 0x0FC or above. Then it returns to the user and prints "Done". Any other key prints "nowhere.". The view's "see everything" mode (`D_05E8`) is now in the renderer, ready for Peer and the crystal ball.
- Crystal ball (2026-12-02): Use rolls against INT (`C_27A1_5935`): if OSI_rand(1,30) < (45-INT)/2 the user loses 1-10 HP and the severity line prints. Otherwise it prints the instructions, then asks "At latitude=" and "  longitude=", each up to four characters of degrees and a compass letter (`C_27A1_0205`). An answer outside -44..80 or -37..88 leaves "0" on its line and ends the use. A valid place moves the view there (a quarter of the distance below the surface), seeing everything, with the Wizard Eye (`0x034`) at its centre. The direction keys move it up to 41 times until Esc or a map tile of 0x0FC or above (`C_1944_39A1`), then "Done".
- Peer gem (2026-12-02): Use draws the 40x40 area around the user over the map view, four pixels to a tile (`C_2FC1_1FD6`), and waits for a key; one gem is used up (`C_27A1_319F`). Each tile is a checkerboard of half its pixels in its terrain colour: damaging 12, impassable water 9, other impassable 7, the rest 10. Passable objects draw nothing, actors fill the other half white, and the user is a solid white square. Underground, only what the walk from the user reaches shows (`C_1100_0131`, mode 2). The Peer spell can reuse `common/u6_peer.ts`.
- Balloon plans (2026-12-02): Use checks the user's pack, containers included, for a mammoth silk bag, a balloon basket, a cauldron and a rope (`C_27A1_47F3`). Each part missing prints its own "Missing a ..." line. With all four, they are deleted and a balloon (`0x1A4`) appears where the user stands: "Done!". Flying the balloon is not yet ported.
- Bells (2026-12-02): Using a bell or its pull chain swings every bell in view: the bell's animdata entry is held on each of its four frames for four redraws (`C_27A1_338D`, `GR_4B`, now `U6AnimDataRuntime.pinByBaseTile`). Then it rings with the bell note (`OSI_playWavedNote(2000, 1, 16000, 20000, -1)`, the existing SFX_BELL). A redraw is taken as 50 ms.
- Instruments (2026-12-02): Using an instrument (`0x099`, `0x09C`, `0x09D`, `0x09E`, `0x128`) prints nothing after the name and waits for keys (`C_27A1_335A`). Each digit plays its note of the scale `D_1CEE` through the instrument's own `MUS_0065` sound (`common/u6_instrument.ts`, `buildPcSpeakerInstrumentNoteRuntime`), and the first other key ends it. Notes typed while one sounds wait their turn, as the original's blocking `OSI_playNote` left them in the keyboard buffer. Nuvie's `play_instrument` is a stub, so this follows the decompiled code.
- Vortex cube (2026-12-02): Using the vortex cube (`C_27A1_5FAC`, `common/u6_vortex_cube.ts`) prints "No effect" unless it holds something of every frame 0 to 7 (the original checks frames only), both lenses and the Codex lie in their places by the Shrine of Singularity, and the user is within five tiles of the Codex. Then it prints "The Codex has vanished!". The ending (`C_0903_0A1E`, Nuvie's `ending.lua`) is not ported yet. In a shared world the Codex stays for the other players, so the server changes nothing; what an ending means for a multiplayer world is still to be designed. `IsArmageddon` is never set here, so its "No effect" never happens.
- Cow and actor Use (2026-12-02): Use on an actor goes to a new route, `/api/world/actors/use`, which takes the actor's place from its schedule or the save. The cow (`C_27A1_36E7`) is the well with milk: an empty bucket becomes a bucket of milk if the user can carry it, otherwise "You need a bucket." or "The bucket of milk is too heavy for you.". The client selects a cow standing on the clicked cell before the objects under it. The save holds no cows, though: they hatch from eggs, which the server does not hatch yet, so no cow can be milked until egg hatching is ported. The silver horn (`C_27A1_5BCF`) waits on the same thing, since its silver serpents hatch from eggs it lays.
- Melee combat (2026-12-03): Attack now strikes creatures through `POST /api/world/attack`, a blow for each readied weapon or bare hands, with the original's rolls and console text ("Attack with bare hands-guard.", "Guard barely wounded.", "Guard killed!"). A NEUTRAL creature yells for help (5 karma, the hue and cry) and turns on the attacker; killing one costs 5 karma more. Experience is gained for hostile creatures. Slimes divide, the glass sword shatters, and the dead leave bodies and blood that do not block. Bows, crossbows, slings, wands and thrown spears, axes and daggers fly their missiles, go astray on a miss, use up arrows and bolts, and leave thrown weapons where they land. Other players see the flight. NPC targets and ship cannons are refused as not ported.
- NPC doors (2026-12-02): scheduled NPCs walk through doors that are not locked, as `C_1E0F_000F` lets human NPCs do. Each step closes the door the NPC leaves and opens the one it steps onto, keeping its facing (`C_1E0F_2001` around `MoveObj`). The frames persist and reach players through the clock's `door_states`. The original grants this to MONSTER_4000 classes, whose table is not in the decompiled source. Every scheduled NPC is a humanoid, and Nuvie lets any actor walking to its schedule use doors, so all scheduled NPCs do. NPCs also walk into passthroughs (`OBJ_116`, `OBJ_118`) and slide them as they enter and leave (`C_27A1_5DF2`, silently).
- Powder kegs (2026-12-02): Use lights a keg ("Powder lit!", `C_27A1_3B59`), and three game minutes later it goes off (`Detonate`). The explosion reuses the trap's port of `Explosion` and takes 1 to 60 hit points from each character it reaches. `AfterExplosion` then sets off the kegs around it and blows up doors that are not magically locked, printing "The door is blown up!" to the characters who see it. As in the original, one fuse burns at a time. NPC damage is not ported yet.
- Cannons (2026-12-02): Use fires ("Fire!", `C_27A1_3A35`). The ball flies up to five tiles along the cannon's facing to the first actor, stopping at walls, distant windows and blocking objects, and explodes one tile on if it stops short (`Missiles`' straight-line case, `net/use_cannon_runtime.ts`). The top thing at its last cell takes 1 to 60 hit points (`LooseHP`). That can be a character, or an object whose quantity byte is its hit points: a door can be shot down ("Door broken!"), and a mirror shatters. NPC damage and karma are not ported yet.
- Missiles and explosions drawn (2026-12-02): a port of `Missiles` (`common/u6_missiles.ts`) traces flights pixel by pixel for both the server and the client. The client draws the cannonball and the explosions of cannons, powder kegs and bomb and gas traps over the map view, turned as the original turns them. Each redraw plays the PC speaker's `MUS_0065` missile or explosion sound. Players nearby see them through the clock's `effects`. The cannon now strikes where the original does: an explosion moves `D_EBFE` to its first missile's last tile.
- Karma and stealing (2026-12-02): each character keeps karma, read from the save. Conversation `KARMA+`/`KARMA-` change it and scripts see the variables `TALK_initTalk` sets, with the quest flag kept between talks. Taking an owned object costs karma ("Stealing!!!", or "Stop Thief!!!" before a witness, `C_27A1_18F5`). A shattered mirror costs 10, and death scales experience by karma. Guard arrest and NPC killing are not ported yet.
- Worn magic (2026-12-02): readying the invisibility ring makes its wearer invisible, and taking it off, dropping it or putting it away ends that (`C_155D_144B`, `C_155D_16E7`).

Current contract and remaining gameplay sequence: [multiplayer authority](architecture/new/multiplayer-authority.md).

The older checklists below are historical evidence; their multiplayer deferral and navigation-only descriptions are superseded by this checkpoint.

# Project Progress Checklist

Last Updated: 2026-03-28

## Milestone Status

- `[x]` M0: Documentation Foundation
- `[x]` M1: Deterministic Runtime Skeleton
- `[~]` M2: World State and Persistence Slice
- `[~]` M3: Playable Single-Player Vertical Slice (navigation-only)
- `[~]` M4: Gameplay Parity Expansion
- `[ ]` M5: Multiplayer Prototype
- `[ ]` M6: Hosting Readiness and Public Login

Legend:

- `[x]` complete
- `[~]` in progress
- `[ ]` not started

## Planning Flexibility

This checklist is intentionally mutable.

- Add, remove, split, merge, or reorder tasks when new technical evidence appears.
- Prefer momentum and shipped slice outcomes over strict adherence to prior ordering.
- If a task blocks progress, either reduce scope or defer it and continue on an adjacent slice.
- Record material priority/scope changes in this file so reasoning is preserved.

## Completed (Backfilled)

- `[x]` Established modern repo with legacy submodule provenance and policy guardrails (`e30639d`)
- `[x]` Added pinned-legacy workflow and local asset sync tooling (`f8f6b3f`)
- `[x]` Added Nix flake dev shell for reproducible toolchain (`cd72e63`)
- `[x]` Documented sandbox escalation workflow and assistant policy (`5bdc9d6`)
- `[x]` Implemented deterministic `sim-core` bootstrap with replay hash test (`9ea6f61`)
- `[x]` Ported initial `D_2C4A`-mapped world state into `sim-core` with serialization/hash invariants tests (`0ac9cbe`)
- `[x]` Added live project checklist/status board (`875be3a`)
- `[x]` Added legacy `objlist` compatibility boundary + tests (`2af67ea`)
- `[x]` Added one-command test runner + CI build/test workflow (`4919a2b`)
- `[x]` Built markdown-powered architecture wiki web UI with reference atlas, theme sync, and code-overlay links (`8e0e031`)
- `[x]` Added API/UI realtime synchronization architecture chapter with generated topology/sequence diagrams (`7244757`)
- `[x]` Added dedicated render pipeline flow diagram in rendering deep-dive docs (`7244757`)
- `[x]` Added OpenAPI-style human-readable endpoint reference for the net server (`7244757`)

## 90-Day Plan (Status-Reconciled)

### M2 Foundations

- `[x]` Map/chunk read compatibility (read-only)
- `[x]` Deterministic time/calendar semantics
- `[x]` Persistence API hardening
- `[~]` Shared authority boundary cleanup:
  - remove duplicated client-side decode/logic where sim-core should own it
  - keep deterministic replay/checkpoint behavior stable during migration

### M3 Vertical Slice

- `[x]` Command pipeline + core loop integration
- `[x]` Minimal web client scaffolding
- `[x]` Runtime asset validation + fallback diagnostics
- `[x]` Playable deterministic walkaround demo
- `[~]` Object interaction system parity (container/world/use flows)
- `[~]` Inventory/equipment UX and item transfer rules parity
- `[~]` NPC communication/dialogue system
  - server-authoritative `talk` sessions and NPC talk-flag mutation are active on the net path
  - player-facing message log formatting still needs transcript-level refinement for key early-story conversations
  - checkpoint/status handoff is recorded in `docs/wiki/19-conversation-parity-checkpoint.md`
- `[ ]` Quest mechanics/progression systems
- `[ ]` Magic/casting systems
- `[ ]` Combat systems
- `[~]` NPC pathing and schedule behavior
  - legacy `schedule` asset parsing and hour/day selection are active for all valid scheduled NPCs
  - server-owned `npc_states` now expose position, target, action, mode, direction, pose, and path status for browser rendering
  - full pathfinding/action side-effect parity is still pending beyond deterministic schedule-target stepping and safe activity poses
- `[ ]` Party control semantics and companion command behaviors
- `[ ]` Character progression/stat effects and status-condition gameplay
- `[ ]` Sleep/rest interactions and world-time side effects
- `[ ]` Day/night cycle gameplay effects and presentation parity
- `[ ]` Music system integration and track-state parity
- `[ ]` Sound effects/event audio parity
- `[ ]` Economy/shop interactions and transaction rules
- `[ ]` Scripted world-state triggers (switches, keyed gates, event flags)
- `[ ]` Dungeon traversal semantics (ladders/stairs/level transitions/constraints)
- `[ ]` Boat and other vehicle interaction/navigation behavior
- `[ ]` Full verb-backend parity beyond movement baseline (`attack/cast/drop/move` completion)

### M4 Gameplay Parity Expansion

- `[x]` Static object layer from legacy save data (`objblk`, `objlist`)
- `[x]` Animated tiles (water/fire/wheels) with deterministic phase control
- `[x]` Interaction baseline (avatar mode, door toggle, collision behavior)
- `[~]` Keyboard parity expansion:
  - legacy verb keys mapped and mode-aware target cursor flow wired
  - first-pass target verb backends landed for `look/talk/get/use`
  - command backend parity (`attack/cast/drop/move`) still pending
- `[x]` NPC render + deterministic movement pilot + occlusion guards
- `[x]` Rendering parity hardening (blackout/wall/corner baseline restored):
  - `nuvie` feature-gated path removed
  - legacy-like blackout/wall behavior restored as default renderer path
  - hidden-room wall-adjacent decor suppression restored by source-cell visibility

### M5 Multiplayer

- `[x]` Network-neutral command envelope groundwork
- `[x]` Peer checkpoint hash comparison utility
- `[~]` Auth + remote character persistence contract defined (`docs/architecture/new/multiplayer-state-contract.md`)
- `[~]` Critical quest-item recovery/respawn policy defined for server authority (DEC-0003)
- `[ ]` Live synchronized multiplayer prototype

### M6 Hosting Readiness

- `[ ]` Security hardening checklist complete (auth/rate limit/secrets)
- `[ ]` Backup + restore drill complete for world/player persistence
- `[ ]` Health checks + structured logging + alerting in place
- `[ ]` C/WASM sim-core authority contract active on backend-critical paths
- `[ ]` Pre-deploy deterministic and canonical regression gates enforced
- `[ ]` Staged rollout plan documented (alpha -> invite -> public)

## Rendering Parity Track

### R1: Static Layer Content

- `[x]` Read and render static world object layer
- `[x]` Deterministic ordering rules and debug telemetry
- `[~]` Canonical parity capture set:
  - web captures are present
  - legacy-reference side-by-side set still incomplete

### R2: Occlusion and Boundary Composition

- `[x]` Composition/overlay model unification for render + interaction probes
- `[x]` Fixture-based regression tests for composition semantics
- `[x]` Blackout/wall/corner parity stabilization pass:
  - retained legacy-like blackout logic as single default path
  - removed `nuvie` runtime mode fork
  - fixed hidden-room wall decor leak in composition model

### R3: Interactive Visual State Determinism

- `[x]` World-state-backed door/open-state visuals
- `[ ]` Replay/hash fixture coverage explicitly validating interaction visual transitions

### R4: Tooling and CI Hardening

- `[ ]` Map-sweep validator for unknown/missing sprite coverage
- `[ ]` CI artifact publishing for parity screenshot/diff reports
- `[ ]` Accepted parity-gap ledger for unresolved legacy ambiguities

### R5: Startup/Menu Recreation

- `[x]` In-engine startup/title flow with journey path into throne room
- `[x]` Keyboard + mouse menu navigation with disabled-option feedback
- `[x]` Startup/title provenance documented against decompiled + ScummVM/Nuvie references
- `[x]` Real `titles.shp` + `mainmenu.shp` decode/render path (palette-highlight behavior)
- `[x]` `Q` return-to-title behavior during gameplay
- `[ ]` Pixel-parity screenshot pair (legacy reference vs current startup/menu frame)

### R6: Legacy Cursor Parity

- `[x]` Decode `u6mcga.ptr` via U6 LZW + libN item parsing path
- `[x]` Engine-rendered custom cursor across title and in-session views
- `[x]` Layer-aware cursor composition (world area vs menu/frame area)
- `[x]` Cursor scaling/aspect tuned for current legacy-frame presentation
- `[~]` Final pointer index/mode mapping:
  - visually correct pointer now selected
  - command/mode-specific cursor switching parity still pending

## Current Sprint Focus

- `[x]` Complete startup/menu art parity implementation pass
- `[x]` Complete in-engine legacy cursor integration pass
- `[x]` Resolve blackout wall-render parity and remove Nuvie mode fork
- `[x]` Lock architectural direction for canonical core + feature-gated extension profiles (`DEC-0004`)
- `[ ]` Lock and document C/WASM sim-core authority contract gate before major stack cleanup:
  - define backend authority boundary for simulation-critical state transitions
  - ensure JS net/client remain transport/projection, not gameplay-rule authority
  - require this contract before large TS/Vite/Bun migration slices and multi-server startup orchestration changes
- `[~]` Add mode-aware legacy keyboard parity matrix + target-cursor flow
- `[~]` Add deterministic interaction/state transition tests:
  - completed: canonical status transition matrix (`LOCXYZ/CONTAINED/INVEN/EQUIP`)
  - completed: server interaction lifecycle contract + deterministic checkpoint hash replay
  - completed: sim-core assoc-chain traversal module + bridge wiring for net authority checks
  - completed: sim-core interaction precondition authority for container-block and container-cycle decisions (net now transport-only for these rules)
  - completed: sim-core batch containment diagnostics for `/api/world/objects` (`assoc_chain`, `root_anchor_key`, `blocked_by`) replacing net-side JS chain walker
  - completed: sim-core world-object query selection bridge for `/api/world/objects` (`projection`, `radius`, `limit`, canonical ordering) replacing net-side JS selector
  - in progress: room hotspot regression corpus anchored to level-0 reference map (`modern/net/tests/fixtures/room_hotspots.level0.json`)
  - completed in corpus: virtue room book/key table, British study bench distribution, virtue room plant downshift guard, British study right-wall trio
  - completed: interaction lifecycle regression now asserts canonical `blocked_by` diagnostics for contained-chain blocks
  - next: broaden nested containment fixtures beyond current Virtue room/British study hotspot set
- `[ ]` Capture and archive startup/menu parity screenshot pair (R5)
- `[~]` Start M5 contracts slice (auth + remote saves + critical item recovery policy)
- `[x]` Harden one-command local dev stack teardown/startup reliability:
  - added `modern/tools/stop_dev_stack.sh` for deterministic stale-process cleanup (Vite/web/net)
  - integrated stop helper into `modern/tools/hard_reset_world_state.sh`
  - added package-script alias `bun run dev:stop` for unified dev workflow
  - added explicit `bun` preflight in `modern/tools/dev_stack.sh` so missing-runtime failures are immediate and clear
- `[x]` Harden Vite dev runtime for binary savegame assets:
  - explicit asset/watch exclusions for `modern/assets/{pristine,runtime}/savegame/**`
  - module MIME mapping now includes `.cjs`/`.ts`/`.tsx` to avoid strict module-type failures
- `[x]` Move `talk` onto the authoritative net path:
  - `POST /api/world/objects/interact` now starts server-owned conversation sessions for NPC talk
  - `POST /api/world/conversation/respond` now advances topic selection on the server and persists talk-flag mutation
  - client-owned intro conversation flags were removed from the browser runtime
- `[x]` Add bounded server-side intro phase bridge for castle dialogue:
  - `GET/PUT /api/world/intro-state` now switches authoritative early-story conversation mode between `pre_intro` and `post_intro`
  - `pre_intro` uses intro-compatible talk state for Lord British/Nystul/Dupre without requiring combat/start-sequence parity first
- `[~]` Start the first legacy-schedule pilot:
  - server now parses the original `schedule` asset and selects entries by legacy hour/day rules
  - authoritative clock responses now expose all scheduled NPCs via `npc_states`, with `npc_overrides` retained as a compatibility alias
  - the browser consumes server-owned positions/poses and disables local patrol for scheduled NPCs
  - scheduled NPCs open, pass and close doors (`C_1E0F_2001`); full legacy path resistance and unsupported action side effects still need deeper parity work
- `[~]` Refine canonical conversation presentation:
  - authoritative opening/response lines are now server-sourced
  - remaining work is transcript-quality wrapping/paging/blank-line alignment for Lord British, Nystul, and Dupre
- `[x]` Archive a conversation parity checkpoint before pausing this area:
  - `docs/wiki/19-conversation-parity-checkpoint.md` records what is now authoritative, what fidelity bugs were fixed, and what still blocks canonical parity
  - checkpoint explicitly preserves the temporary nature of the `pre_intro` / `post_intro` bridge so it does not become accidental canon
- `[x]` Harden test-runner CMake configure path for Nix/toolchain churn:
  - shared helper `modern/tools/cmake_configure.sh` now owns stale-cache/generator recovery
  - `modern/tools/test.sh`, `modern/tools/ci_required_tests.sh`, and `modern/tools/dev_stack.sh` now use the shared configure path
  - falls back cleanly to available generator when `ninja` path changes across environments
- `[ ]` Add environmental object collision pass (chairs, beds, tables, furniture)
- `[ ]` Add seated/lying interaction states:
  - avatar can sit in chairs and lie/sleep in beds
  - NPCs can enter sit/sleep states with deterministic pose/state transitions

## UI Parity Harness Program (Mechanics Gate)

Before broad gameplay mechanics expansion, panel/UI parity must be measurable and regression-safe.

Status legend for this section:

- `[x]` complete
- `[~]` in progress
- `[ ]` not started

Slices:

- `[x]` U0: Deterministic UI Parity Mode
  - fixed camera/frame capture mode
  - deterministic sample-state loader (inventory, party, paperdoll, messages)
  - one-command probe runner for panel states (screenshot capture optional)
  - legacy-code-first UI anchor matrix documented and test-guarded (`docs/wiki/17-ui-canonical-legacy-matrix.md`, `modern/tools/extract_legacy_ui_anchors.sh`, `modern/tools/test_legacy_ui_anchors.sh`)
  - canonical avatar probe process added (`Party[active]` with `Party[0]` fallback) in `modern/client-web/ui_probe_contract.ts`
  - deterministic probe fixture committed: `modern/client-web/tests/fixtures/ui_probe.sample.json`
  - one-command parity workflow: `modern/tools/run_ui_parity_workflow.sh` (`--verify`/`--write`)
  - CI-required gate now includes legacy anchor guard + deterministic probe fixture verification
- `[x]` U1: Inventory Panel Canonical Harness
  - slot layout/hitbox baselines wired through shared runtime layout module (`modern/client-web/ui/inventory_paperdoll_layout_runtime.ts`)
  - drag/drop/equip target probe matrix added (inventory<->equip deterministic probe counts)
  - legacy-code-derived structural/layout assertions added in `modern/client-web/tests/ui_inventory_paperdoll_layout_test.ts`
- `[x]` U2: Paperdoll + Equipment Harness
  - canonical slot occupancy semantics extracted to shared runtime (`modern/client-web/ui/paperdoll_equipment_runtime.ts`)
  - pseudo-slot overlap resolution (`SLOT_2HND`, `SLOT_RING`) now renderer/probe/test unified
  - deterministic equipment resolution replay probes added and emitted in `canonical_ui.paperdoll_panel.regression_probe_counts`
  - CI/UI parity workflow now gates paperdoll occupancy via `modern/tools/test_client_web_ui_paperdoll_equipment.sh`
- `[x]` U3: Party Management Harness
  - canonical party ordering/selection extracted to shared runtime (`modern/client-web/ui/party_message_runtime.ts`)
  - digit-key party switch resolution now wired in runtime input path with deterministic rules
  - deterministic party selection replay probes emitted in `canonical_ui.party_panel.regression_probe_counts`
- `[x]` U4: Message Log / Scrollback Harness
  - deterministic message window clipping/order projection extracted to shared runtime (`modern/client-web/ui/message_log_runtime.ts`)
  - explicit scrollback boundary command semantics and replay probes added (`line/page/home/end`)
  - persistence/restore roundtrip probes added and surfaced in `canonical_ui.message_log_panel.regression_probe_counts`
  - canonical-vs-modern formatting boundary documented as canonical ledger text projection + modern debug ledger telemetry separation
- `[x]` U5: Panel Scope Partition (Canonical vs Modern)
  - explicit panel scope contract added (`modern/client-web/ui/panel_scope_runtime.ts`)
  - `ui_probe_contract` now emits `ui_scope` classification metadata
  - user/account management panel remains explicitly `modern_ui` (`account_panel`)
  - CI/parity workflow gate added to fail unclassified or duplicate panel scopes
- `[x]` U6: Canonical Target Resolver Harness
  - overlap-cell world target resolution now uses deterministic order semantics (`legacyOrder/order/index`)
  - talk target overlap selection now excludes avatar and applies deterministic tie-break ordering
  - regression probes/test gate added (`modern/client-web/tests/ui_target_runtime_test.ts`)
  - probe contract now publishes target resolver probe counts under `canonical_runtime.target_resolver`
- `[~]` U7: Mechanics Rollout Harness
  - capability contract baseline added in `modern/client-web/gameplay/mechanics_capability_runtime.ts`
  - probe contract now publishes mechanics capability summary/entries under `canonical_runtime.mechanics_capability`
  - mechanics capability validation now enforces `legacy_anchor` and regression-gate coverage for non-planned entries
  - CI now validates that declared `legacy_anchor` and regression gate paths exist in-repo
  - verb-to-capability contract added in `modern/client-web/gameplay/verb_capability_runtime.ts`
  - probe contract now publishes verb binding summary/entries under `canonical_runtime.mechanics_capability.verb_bindings`
  - probe contract now publishes verb coverage integrity for active interaction capabilities
  - CI gate added for capability matrix invariants (`modern/client-web/tests/ui_mechanics_capability_runtime_test.ts`)
  - CI gate added for verb capability matrix invariants (`modern/client-web/tests/ui_verb_capability_runtime_test.ts`)
  - conversation dialog runtime unit coverage added (`modern/client-web/tests/conversation_dialog_runtime_test.ts`)
  - conversation session fallback now degrades unimplemented opcode paths to canonical `No response.` text (`modern/client-web/tests/conversation_session_runtime_test.ts`)
  - talk-start path now enters canonical conversation shell even when script validation fails (fallback greeting + normal prompt flow, no "Not implemented" ledger leak)
  - parity workflow now runs canonical conversation regression suite as part of `run_ui_parity_workflow.sh`
  - guard test added to block reintroduction of user-facing `Not implemented:` text in client-web conversation flow
  - net contract now asserts unsupported `/api/world/objects/interact` talk verb returns deterministic `bad_verb` until talk is promoted into bridge contract
  - net API contract suite (`modern/tools/test_net_contracts.sh`) is now part of default and CI-required test runners
  - canonical conversation regression now hard-asserts no keyword-list spill/trailer bleed on LB `job`/`orb` and unresolved macro placeholder leakage in opener text
  - canonical Nystul opening regression now guards against unresolved macro/trailer-noise leakage across dynamic state branches
  - conversation script harness now enforces canonical prefix KEY matching semantics (`end` matches `endurance`; shorter tokens rejected)
  - debug chat ledger regression now asserts actor/conv/type metadata formatting and plain-line fallback formatting
  - pending: mechanic-by-mechanic canonical rollout tests (combat, spell resolution, schedule/pathing, quest state progression)

Reference policy for U0-U7:

- canonical authority: legacy decompiled code + verified runtime data semantics
- required evidence: symbol/routine anchors, deterministic probe output, contract assertions
- screenshots are helpful but not required for initial slice completion when source visuals are unavailable

## Known Blockers / Risks

- `[~]` Full canonical title-menu ownership is split across assets/executable paths not entirely represented in released decompiled C source.
- `[x]` Wall/corner/contextual blackout parity hardening pass completed for current default renderer path.
- `[~]` Browser renderer still owns logic that should ultimately be centralized in sim-core authority boundaries.
- `[ ]` Multiplayer remains deferred until rendering/interactions reach stable parity confidence.
- `[~]` Audio parity work is intentionally paused while interaction/collision parity slices are prioritized.

## Deferred Backlog (Intentional Pause)

- `[~]` Audio parity program (paused):
  - OPL backend fidelity work
  - ScummVM/Nuvie reference tuning
  - worklet/runtime hardening after gameplay-interaction slices

## Next Immediate Task

Continue canonical interaction-parity closure before resuming audio:

1. Implement assoc/container-chain traversal semantics for contained items (cycle/missing-parent guards). (`complete`; now sim-core-native + bridged into net interaction authority)
2. Enforce chain-access rules in canonical interaction execution (`take/put/drop/equip`) and expose `blocked_by` diagnostics. (`complete` for server endpoint path)
3. Add deterministic replay/hash fixtures for repeated interaction command streams over nested chains. (`in progress`, lifecycle + reset replay hash checks landed)
4. Add room-level canonical fixture corpus for interaction hotspots (Virtue room / British study stack cases).
5. Only after chain semantics closure: proceed to environmental collision + sit/sleep interaction slice.
6. Add dev-slice spec for LB early-story intro gate (battle-script dependent) but keep it deferred until combat/script compatibility is complete.
6.5. Finalize C/WASM sim-core backend authority contract and make it a prerequisite gate for major architecture cleanup/migration slices.

Then continue R5/R3 closure and M5:

7. Capture startup/title parity screenshots against legacy references.
8. Add deterministic interaction visual-state replay fixtures (doors + sit/sleep states).
9. Continue M5 backend/game-state authority slices.

After these interaction closures, execute UI parity harness slices U0-U5 before major gameplay-system rollout.
- Storm cloak static (2026-12-02): while the player's character wears a storm cloak, the view shows the original's static, 100 grey points scattered anew at each redraw (`SpellFx[13]`, `client-web/ui/storm_cloak_static_runtime.ts`).
- Skiffs and rafts (2026-12-02): Use a skiff or raft beside it to board, and the character moves as the boat by water (`C_27A1_5289`, `C_1E0F_000F`). A skiff is steered and turns to face its way. A raft goes with the wind and the flowing water (`D_181A`). A skiff with a quality needs its deed. Use the boat next to land to leave it, which sets it down where it floats. Aboard, Cast, Get, Drop and Move print "Not while aboard ship!", and other players see the boat. The ship and the balloon come next.
- Steps (2026-12-02): a diagonal step squeezed between two blocked cells is refused, as `C_1E0F_1B0E` does. Past three drinks, half the steps print "Hic!" and stagger a random way, and the drink wears off by one each game hour.
- The balloon (2026-12-02): Use the deflated balloon on the surface or in the Gargoyle lands to inflate it beside you ("Done!", or "No room!") (`C_27A1_49C3`). Board it like a raft. It flies over what does not block fliers, only with the wind, and is too big to pass large objects. Pass drifts a raft or the balloon with the wind. Leave it next to land, or Get it, and it folds up again.
- The ship (2026-12-02): Use any part of a ship to board it, with its deed if its middle has a quality (`C_27A1_5289`, `COMBAT_getHead`). It sails on deep water as one, bow ahead and stern behind, and turns to face its way. Leave it beside land, or at sea by a skiff taken aboard. A skiff can be sailed onto a ship.
- Movement points (2026-12-03): each step's original cost paces the next one (`SubTerrainMov`, `D_180A` by the wind for the ship, `D_1812` by the flow for the skiff, five for the raft and balloon, five more for a diagonal). A round of 500ms gives a character its DEX, so a step on plain ground at DEX 21 takes about 119ms, a swamp or a diagonal longer, and a ship into the wind twice that of a ship running before it. The server holds a step that comes early, and the client paces itself the same way.
- Horses (2026-12-03): horse eggs hatch as players come near, and the horses graze, wander, or shy away from people (`EGG_hatchArea`, `C_1E0F_4E0A`). Use a horse to ride it, which halves step costs, and Use yourself to get off. A new horse is put beside you, or "No room!". Other players see you riding. Other creatures' eggs wait until those creatures are ported.
- Guards (2026-12-03): guard eggs hatch peacekeepers that graze or pace on watch, turning and walking with four frames (`C_1E0F_0664`). A seen theft sends the guards within 32 tiles to arrest the thief and nearby creatures to flee (`C_2337_1B0E`). A guard that reaches the thief asks "Wilt thou come quietly?": Yes goes to the Britain jail without lock picks; No costs karma and turns the guards hostile. Talk to a guard runs the guards' conversation; other creatures give "No response" or "Funny, no response.". The clock does not jump to morning after the jailing.
- Creatures fight back (2026-12-18): creatures in assault pick the nearest foe they can see, choose their best readied weapon, and close in, strike or sidestep as `COMBAT_AI_Assault` does. Their blows wound, poison and kill player characters and other creatures, with arrows, bolts and slings flying as missiles. Guards that are refused an arrest now fight. Creatures cast magic arrow, fireball, lightning, sleep, poison, paralyze and charm as missiles of up to eight cells (`C_1944_12FC`), which fire-proof dragons and drakes shrug off and slugs and corpsers take double, and a sleeper is woken by the next blow that lands; their other spells, wands and thrown weapons are still to come.
- Creature flame wind (2026-12-18): `C_1944_3DB8` with `MagicWind`'s fan (D_19AC), drawn for nearby players as a `wind` world effect; fire field (`C_1944_27AF`) lays OBJ_13D on the opponent's cell when its missile reaches it (`COMBAT_Missile`'s result). Sea serpents hatch: 615 of 943 eggs.
- Wisp teleport (2026-12-18): `__TryHit`'s SPELL_81 with `COMBAT_TryTeleport` about the nearest player; wisps hatch, 622 of 943 eggs.
- Slimes (2026-12-18): `C_1184_0BC1` joins each slime's frame to the slimes on its four sides, redrawn as a round, a hatching or a blow ends; slimes hatch, 653 of 943 eggs.
- Giant spiders (2026-12-18): a creature's web (`C_1944_35EC`) flies `C_2FC1_131E`'s nine missiles about its opponent and, when all reach, lays webs (OBJ_035) on the three by three where `C_1E0F_000F` lets them stand; giant spiders hatch, 675 of 943 eggs.
- Gremlins and slugs (2026-12-18): `__DoHit`'s `IsMonster_SF` and `IsMonster_AC` take one of the foods, or the armour or weapons, its victim holds (`C_2337_1A99`, each later one by a coin's toss) and delete it, "`%s has been robbed!" or "A slug dissolves %s's %s!"; gremlins and slugs hatch, 710 of 943 eggs.
- Cyclopses (2026-12-18): `EGG_generate`'s frame 0x13; each step's `C_1E0F_0664` rolls `CyclopsFlag` (`OSI_rand(2, 4)`), and the round ends with a quake effect that the client draws as `ShakeScreen(n, 1)` with sound 8; cyclopses hatch, 728 of 943 eggs.
- Ghosts and daemons (2026-12-18): `C_1944_4260` (SPELL_80) makes the caster invisible, and an invisible creature is neither drawn (`C_1184`'s pass over the objects) nor seen by other creatures picking a foe (`COMBAT_canSee`), though missiles still strike it (`C_2337_08F1`); `C_1944_2A15`'s fear (SPELL_63) frightens (`AI_FEAR`) each creature within seven of the screen's centre that is not GOOD, fails `COMBAT_TestIntel` and is not `MONSTER_ID`; ghosts and daemons hatch, 761 of 943 eggs.
- Reapers (2026-12-18): `C_1944_34CF`'s insect swarm (SPELL_42) makes eight insects (`EGG_generate`, OBJ_157) about the screen's centre, each placed on the first of eight cells within five it may stand on (else deleted), assaulting on the caster's side; reapers hatch, 778 of 943 eggs.
- Gargoyles (2026-12-18): `EGG_hatches`' `forceGarglGraze` (the amulet of submission held) turns the egg's mode to AI_GRAZE once a gargoyle embryo comes, and a berserk gargoyle is born with twice its STR, DEX and INT; gargoyles hatch, 787 of 943 eggs (winged gargoyles wait on the explosion spell).
- Creature explosion (2026-12-18): `C_1944_256A`'s SPELL_41 flies TIL_189 at the opponent and, only if it reaches, `Explosion` goes off there: `C_1944_1232` on each actor its sixteen missiles reach (actor order), then those on the centre, and `AfterExplosion` sets off kegs and blows up doors; winged gargoyles hatch, 794 of 943 eggs.
- Creature chain bolt and energy wind (2026-12-18): a creature casts energy wind (`C_1944_3DB8`, 1 to 30 to each actor swept, weighed before it is angered) and chain bolt (`C_1944_1038`): the bolt strikes the opponent, then up to six times leaps to the actor nearest the one last struck within four of the centre of the screen (`C_1944_0F02`, ties on a coin's toss, the invisible passed over), stopping when a leap falls short; a chain that could reach a person is not cast. Hydras and dragons still wait on multi-part bodies.
- Two-headed animals (2026-12-18): a two-part animal hatched from a `MUTANT` embryo (`EGG_generate`) keeps a second head for its rear, facing back (frame 2 as it is born, `(frame & 7) ^ 4` as it steps, per `C_1E0F_0664`); the server sends the flag and the client draws it; 808 of 943 eggs can hatch.
- Creature thrown weapons (2026-12-18): a spear, axe or dagger a creature throws beyond reach (`C_2337_0B99`) is taken from it (one in its pack before the one readied) and is lost on an actor it comes down on, or in water or the void with nothing there; else it lands where it fell, owned, and goes with its egg's objects.
- Creature conjure and summon; people hatch (2026-12-18): a creature casts conjure and summon (`C_1944_2BFD`): the conjured creature is rolled (and for summon a daemon made) at the centre of the screen and tried on eight cells within five, on the caster's side, but for a summoned daemon that shrugs the caster off (`COMBAT_TestIntel`, CHAOTIC); fighters, swashbucklers, mages, villagers, merchants, children, jesters, peasants, farmers, musicians, women and cats now hatch; 840 of 943 eggs.
- Dragons (2026-12-18): a dragon's body keeps its head, tail and wings on the four cells about it (`EGG_generate`), framed by D_17CE for its facing; it turns to `dir & 6` as it steps or strikes (`C_1E0F_0664`), and the parts go with it (`C_1184_116D`). A blow or missile on a part strikes the body (`COMBAT_getHead`), but the parts keep no one off their cells, and as a `MONSTER_1000` it fades with them, leaving nothing; the client draws the parts. Their idle flapping and the cost of stepping onto a part (`SubTerrainMov`) wait; 895 of 943 eggs.
- Hydras (2026-12-18): a hydra keeps a tentacle (OBJ_1A9, frame way × 4) on each of the eight cells about it (`EGG_generate`), moved with it (`C_1184_116D`); like a dragon's parts, a tentacle struck strikes the hydra (`COMBAT_getHead`) and keeps no one off its cell, and the hydra fades with them (`MONSTER_1000`). The tentacles' writhing (OtherAnimations) waits; 910 of 943 eggs.
- Winds and explosions strike actors only (2026-12-18): `Explosion` and `MagicWind` keep what is below 0x100, so a horse's or a two-part animal's rear (and a dragon's parts) is passed over, where the port had struck the animal there too.
- Corpsers (2026-12-18): a corpser lies hidden (frame 0, unseen by `COMBAT_canSee` and not struck) until it strikes, opens (frame 1), and closes again as it moves (MoveObj). Its blow drags the victim under (`IsMonster_DR`, "%s dragged under!"): at each of its turns one dragged under is regurgitated if OSI_rand(1, 30) falls under its strength, else loses OSI_rand(1, 15) hit points and the turn (`C_1E0F_0FA9`); a player cries "ARGH!" and cannot be commanded ("fails to respond") meanwhile. The dragged under are unseen by creatures, not drawn, and do not take fright (`C_2337_1B0E`); 917 of 943 eggs.
- The spells' tables (2026-12-18): `common/u6_spells.ts` holds seg_1944's spell names, words of power, circles and reagents, and Cast's rules (C_1944_4926): the spells the readied spellbooks hold (SPELL_RefreshList, quality 0xff for all), the casts the reagents allow (PrintSpellQuantity), what stops a cast in its order (level, magic points, reagents), the reagents taken and the move points spent. Nothing casts with them yet.
- Turning to the mark (2026-12-18): the Avatar turns north, east, south or west toward what it attacks (`__TryHit`'s SetDirection, once in range and armed), on its own screen and through its presence on the others'.
- LOCAL fire fields cleared (2026-12-18): the fire a flask of oil leaves (AddMapObj OBJ_13D, LOCAL) is deleted with the eggs' temporary objects once no player's area holds it (C_1184_19AA); the fields spells lay (status 0) stay.
- Creature missiles on objects (2026-12-18): a creature's missile that strays or falls short onto an object, the dead's remains among them, strikes it untested as a player's does (__DoHit, LooseHP), worn down or broken; the first seen object, else the first of all (C_2337_08F1). A mirror it breaks costs no player karma (multiplayer). An object holding a trap, which C_27A1_28A3 would spring on Party[Active], is not struck yet.
- Blows at the dead (2026-12-18): a creature's remains and blood are map objects in the original (C_1184_1B3A's AddMapObj, newest at the head of its cell), so Attack, or a missile coming down, strikes them as it would any object: the first seen one, else the first of all. Their quantity is 0 (QualQuan(objNum, 0)), so the blow rolls its damage and LooseHP leaves them as they were.
- Ship cannons (2026-12-18): aboard a ship, Attack strikes "with ship cannons": the ship, which readies nothing, is its own weapon (C_2337_27C5), with the Avatar's strength and dexterity (Board's CloneObject), 30 points (its class) at up to five cells, a cannonball (TIL_18F) flying at anything more than a step away. It turns broadside to the mark (`__TryHit`'s SetDirection: its way kept if across the mark's, else a quarter turn), which only steers its next broadside, its frame left as it is (D_17A3 is unset outside a step); a ship's direction is kept from its last step or broadside, its facing's until then. Its own bow or stern names the ship and is tested against it, to no end.
- The boomerang's return (2026-12-18): once a boomerang's blow is struck and told, it flies back from where it came down to the thrower (`__TryHit`'s last Missiles, its base tile, range 100, attr 1), for the thrower and for those who see it.
- Flasks of oil and zu ylem (2026-12-18): both are thrown, even from beside, and one is taken from the first stack carried (`TakeObj`). A flask strikes as any thrown weapon, for 4, and lays a fire field where it came down unless the map tile there is TERRAIN_FLAG_01 (`AddMapObj` OBJ_13D, LOCAL; like other fields it is not yet cleared as the area is left). Zu ylem does no harm: what it comes down on, hit or gone astray, falls asleep unless its class is MONSTER_IS or `COMBAT_TestIntel` lets it shrug it off (`C_1944_0AD0`), the thrower too; nothing is angered, and the test made after the flight rolls to no end.
- The triple crossbow (2026-12-18): it fires as many bolts as are carried, up to three (`TestObj`), at the mark and a cell either side of it along `D_19AC`'s fan, and three bolts are taken from the first stack, or all of it (`C_2337_0B99`). The first bolt is tested, goes astray and strikes as a bow's does; each other strikes what it came down on (`C_2337_08F1`), tested as it comes (an actor, the attacker, or an empty cell is rolled for, an object is hit), each blow before the next bolt's test. Undead take its full damage. A second bolt on an object an earlier one broke finds the cell empty.
- Striking objects (2026-12-18): Attack at a cell with no actor strikes what `C_2337_08F1` picks there, the first object seen (its tile not IsTileIg), else the first of all; with nothing there it names the tile, or "nothing!" in the void (NothingMsg). An object is hit without a test and with no armour; one whose quantity is its hit points (QuanType 0) is worn down, and at no more than the blow breaks ("`%s broken!"): a trap inside springs on the attacker (`C_27A1_28A3`), a mirror turns to its broken frame with the sound of glass and costs 10 karma, and anything else is deleted, what it held falling onto its cell (DeleteObj), as a cannonball's break now does too. Missiles fly at objects and empty cells as well; one that stops short strikes what it came down on without a new test, as `C_2337_0B99` always returns 1.
- Mimics (2026-12-18): a chest (OBJ_062) hatched as a creature, which poisons and charms as a caster and keeps its chest's frame; every one of the world's 943 eggs can hatch now. Using a mimic as a chest is not ported.
- Following creatures (2026-12-18): a creature in AI_FOLLOW that is not in the party, as one cow's egg holds, hatches and is passed over in each creature round, keeping its points, as `C_1E0F_4E0A` passes over the party's followers; struck, it turns on its attacker as any other does. 942 of 943 eggs.
- Striking a tangle vine (2026-12-18): a blow at a vine's piece, which any blow hits and no armour turns, kills the end that left it: "Tangle vine killed!", for no experience; the end lies still where it is (`LooseHP` on OBJ_16E, its qual). A missile at a piece is not ported yet.
- Tangle vines (2026-12-18): a pod hatches with four growing ends about it, north, east, south and west, facing out, of the pod's alignment (`EGG_generate`). An end (AI_TANGLE) strikes, with itself, an opponent within a step one time in two; grows towards one within four one time in four, the longer way first; and grows a random way one time in four, never back the way it faces. As it grows it leaves a piece on the cell it left (OBJ_16E, LOCAL), joining its old facing to the new, and takes a frame of the new way at random (`COMBAT_AI_Tangle`, `__TryGrowVine`, D_1BB8). The original's quirks are kept: having grown towards its opponent it may grow again at random, and a random way equal to its facing is turned about and so refused. 941 of 943 eggs.
- The silver horn (2026-12-18): with a silver serpent about, "Not now!". Otherwise three tries at an egg on the edges of the screen, each of eight cells picked at random, each needing its cell and five about it free for a serpent; each egg is laid as a lasting one on the map (QualQuan(4, 100), chaotic, sure to hatch), holding an embryo of 4 to 8 pieces, and hatches at once. "None generated!" or "Silver snakes are generated!" (`C_27A1_5BCF`).
- Silver serpents (2026-12-18): one serpent hatches from its embryo, however many it holds, its head facing north and its body (the embryo's quantity and one pieces) coiled on its cell and the three south and west of it, the last a tail (`EGG_generate`, D_28A9 to D_28B5). As the head moves, only straight and not back the way it faces (MoveObj, `__TryDiagMove`), it faces the way it went, and the chain is followed by each piece's links (the tiles' TerrainType) to the tail, which comes to the old head's cell as the piece that joins it to the neck, the piece before it the new tail (`C_1184_0CBE`). The pieces are struck for the head (`COMBAT_getHead`); they stop walkers and swimmers by their tiles (TERRAIN_FLAG_02), and a serpent's head is stopped only by a neck (`C_1E0F_000F`). They vanish with it (`MONSTER_1000`); the client draws them; 935 of 943 eggs.
- More eggs (2026-12-18): drakes, squids, mice, insects, gazers, and the reagents, nuggets and spider silk eggs hold now hatch; a gazer's death lets out insects on its cell (`EGG_generate`, assaulting); 550 of the world's 943 eggs can hatch.
- Creature ailments (2026-12-18): creatures keep sleep, paralysis, poison, protection, curse, invisibility and charm as the original keeps any actor's. Their strength, dexterity, intelligence and armour honour them; the paralyzed and the sleeping lose their turns; a sleeper lies in its body's shape until a blow wakes it; a poisoner's blow poisons a creature; and each minute they wear off or bite, as in C_0A33_1355. A player character a creature charms fails to respond until the charm wears off.
