# Legacy vs Modern Deviation Ledger

## Why This Ledger Matters

Undocumented differences become accidental canon.

This ledger keeps architecture honest: every meaningful divergence is labeled, justified, and visible.

It is also a planning tool: known gaps define where not to overfit visual fixes yet.

For TypeScript/runtime extraction specific temporary deviations, see:

- `docs/wiki/24-ts-refactor-non-canonical-tracker.md`

Status tags:

- `faithful`: behavior intended to match legacy semantics
- `intentional-divergence`: modern choice with explicit rationale
- `known-gap`: parity work not complete

## Architecture-Level Deviations

### Separation of Concerns

- Status: `intentional-divergence`
- Legacy: tightly coupled runtime loop
- Modern: split into `sim-core`, `client-web`, `net`
- Rationale: determinism, multiplayer, testability

### Persistence Envelope

- Status: `intentional-divergence`
- Legacy: direct DOS-era save structures
- Modern: versioned, checksummed snapshot envelope
- Rationale: corruption detection and migration safety

## Rendering/Object Deviations

### Overlay Source Scan Window

- Status: `faithful`
- Legacy anchor: `SearchArea(MapX - 5, MapY - 5, MapX + 6, MapY + 6)`
- Modern: uses `viewW+1/viewH+1` source window for object streams

### Spill Composition Rules

- Status: `faithful`
- Legacy anchor: `C_1184_35EA`
- Modern: spill-left/up/up-left from tile flags

### Hidden-Source Overlay Suppression

- Status: `known-gap` (needs exhaustive map-wide confirmation)
- Legacy relation: tied to legacy visibility/open-area logic
- Modern: suppression in composition path to avoid hidden decor bleed

### Same-Cell Tie Ordering

- Status: `intentional-divergence` (bounded)
- Legacy anchor: `C_1184_29C4` comparator semantics
- Modern: `C_1184_29C4` primary compare with deterministic tie stabilization (`sourceArea/sourceIndex/order`)
- Remaining risk: full assoc-chain resolution for non-`LOCXYZ` links is still incomplete in client-side render stream modeling

Observed impact archetype:

- support furniture appears correct
- movable items bunch at right or endpoint cells
- introducing/removing one object appears to "shuffle" neighbors

## Data Provenance Deviations

### Object Baseline Source

- Status: `faithful` (current policy)
- Legacy expectation: canonical world object blocks, not arbitrary mutated save snapshots
- Modern policy: root `objblk??` -> `lzobjblk` extraction -> `savegame` fallback; dungeon levels from `lzdngblk`
- The runtime `objlist` still comes from the source's `savegame/objlist`, not the new game's copy at the end of `lzdngblk`. The two differ
- Notes: this closed major one-cell object parity failures in British’s study / bedroom paths

### Cross-Layer Object Ordering

- Status: `intentional-divergence` (bounded)
- Legacy anchor: `C_1184_29C4` relation semantics
- Modern: comparator semantics are now aligned in client composition, `sim-core` objblk render sort, and net-server active object ordering
- Remaining risk: full assoc-chain resolution (true `GetAssoc` graph) is still not represented end-to-end in modern runtime records

### Interaction Decision Authority

- Status: `faithful` (in-progress closure)
- Legacy intent: one canonical ruleset decides object status transitions
- Modern: net world-object mutations now route through required sim-core compiled interaction bridge (`sim_core_world_interact_bridge`)
- Remaining risk: bridge input currently consumes net-resolved chain accessibility flags; full native assoc traversal in sim-core runtime model is still pending

## Network Authority Deviations

### Server-Authoritative World Objects

- Status: `intentional-divergence`
- Legacy: single-process local authority
- Modern: server baseline + deltas for multi-user environment
- Rationale: consistent multiplayer state

### Server-Authoritative Conversation Sessions

- Status: `faithful`
- Legacy intent: one runtime owns dialogue cursor advancement, talk flags, and branch selection
- Modern: `talk` now starts a server-owned conversation session and topic responses advance against server-held VM/talk-flag state
- Why acceptable now: this removes the prior client/server split on branch authority and makes conversation state deterministic for multiplayer
- Retirement/revision condition: revisit only when the same authority path is moved from extracted JS runtime into the final sim-core/WASM bridge

### Early-Story Intro Compatibility Bridge

- Status: `known-gap`
- Legacy relation: Lord British/Nystul/Dupre early branches depend on the original intro/start-game sequence reaching the right world state
- Modern: client-owned intro shortcut flags were removed; the repo now uses an explicit server-side `intro_state` bridge (`pre_intro`/`post_intro`) because full intro combat/script parity is not complete
- Why acceptable now: early-story dialogue state is at least authoritative and testable instead of being silently faked in the browser
- Retirement/revision condition: remove this bridge once the canonical intro/start-game sequence mutates the same talk/world state directly

### Conversation Presentation Fidelity

- Status: `known-gap`
- Legacy intent: dialogue correctness includes not just branch choice but also the message-window transcript shape the player reads
- Modern: branch authority is now server-owned and several runtime bugs were fixed, but player-facing presentation still needs transcript-level parity for wrapping, blank lines, prompt timing, paging boundaries, and exact `No response.` behavior
- Why acceptable now: authority and talk-state correctness were the higher-risk prerequisite, and those are now materially stronger than before
- Retirement/revision condition: retire this entry when conversation transcript captures for key NPCs match canonical output closely enough to stop carrying presentation-specific exceptions

### NPC Schedule Execution Scope

- Status: `known-gap`
- Legacy anchor: `schedule` pointer table + per-hour/day selection drive NPC day routines across the world
- Modern: the server parses the legacy `schedule` asset, applies legacy selection rules for all valid scheduled NPCs, and exposes server-owned `npc_states` with position/target/action/pose/path metadata. Movement is currently deterministic target stepping, not full legacy resistance/path/action execution. The server clock now defaults to the Ultima VI Online documented cadence of one in-game day per real hour and caps restart catch-up to avoid schedule jumps after downtime.
- Why acceptable now: it proves the original data/routine path can drive visible browser NPC behavior globally without inventing a client-local schedule system, while deferring thief/brawl/combat side effects safely.
- Retirement/revision condition: replace deterministic target stepping with full authoritative legacy pathfinding/action execution, including door/path resistance behavior and supported schedule side effects.

## Open Gaps Requiring Deep Legacy Pass

- full chain-association and contained/inventory relationship effects in render ordering edge cases
- nested container-chain accessibility parity (contained item access when parent containers are moved/owned/invalid) `partially-closed`: server now computes parent-chain diagnostics (`assoc_chain`, `root_anchor_key`, `blocked_by`) and blocks inaccessible contained `take`
- room-wide exhaustive parity sweeps after canonical provenance correction
- complete startup/title flow provenance from `u.exe`/intro path integration

Current instrumentation support:

- server/API object responses now expose assoc-child aggregate metadata (`assoc_child_count`, `assoc_child_0010_count`)
- client hover reports include local + server assoc aggregate signals to speed parity diagnosis before full assoc-graph ordering is implemented
- server/API and client object parse paths now compute and expose a deterministic `legacy_order` rank derived from full raw `objblk` record ordering (including non-LOCXYZ assoc records)
- server interaction responses expose deterministic interaction checkpoints (`seq`, `hash`) so repeated command streams can be compared for authority determinism

## Deviation Policy

When adding a new deviation entry, include:

1. what differs
2. why it differs
3. why that choice is acceptable now
4. what conditions would retire or revise the deviation

Without this, the ledger becomes a bug graveyard instead of an engineering contract.

## Player-Visible Impact

This page predicts where players may still notice mismatch:

- edge-case stack ordering
- hidden/visible transition artifacts
- startup/flow differences outside room rendering

If a bug appears "new," check this ledger first before assuming regression.

## Current Risk Concentration

Highest remaining parity risk is concentrated in:

- same-cell stack ordering under mixed support/background object states
- edge interactions between legacy obscurity overlays and interactable small items
- residual assumptions inherited from pre-canonical baseline data periods
